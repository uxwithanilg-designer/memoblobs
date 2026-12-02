// Stickman Neonstrike's stickmen. Every fighter — the hero, the enemies, freed hostages, shadow clones and the giant
// bosses — is a jointed 3D stick figure: a head, a torso, two-part arms and legs with round joints, a glowing visor,
// and the weapons in their hands (neon blades with axe, hammer or scythe heads, guns, energy shields). Poses are worked
// out every frame from the action (idle guard, running, jumping, falling, three-step sword combos, shooting along an
// aim, dashing, punching, throwing, blocking, taking a hit, winding up, stunned, flying a jetpack, kneeling in a cage,
// cheering), with the feet planted on the ground. When a fighter is knocked out the joints turn into a ragdoll (verlet
// points held by the bones) that tumbles, bounces on the ground and then glitches away. Everything draws as four
// instanced meshes; nothing is allocated per frame.
import * as THREE from "three";

export enum A { idle, run, jump, fall, slash, shoot, hit, windup, dash, stun, throwing, punch, block, fly, land, kneel, cheer }
/** joints: head, neck, hip, far elbow, far hand, near elbow, near hand, far knee, far foot, near knee, near foot */
const NJ = 11;
const BONES: [number, number][] = [[1, 2], [1, 3], [3, 4], [1, 5], [5, 6], [2, 7], [7, 8], [2, 9], [9, 10]];
const FAR = [false, true, true, false, false, true, true, false, false]; // which bones are on the far side
const REST: number[] = []; // bone rest lengths at scale 1 (+ head-neck), filled below
const UA = 0.38, FA = 0.36, TH = 0.47, SH = 0.47, TORSO = 0.56;

export type WeaponHead = "none" | "axe" | "hammer" | "scythe" | "spear";
export interface Fig {
  used: boolean; x: number; y: number; z: number; face: number; scale: number;
  body: THREE.Color; glow: THREE.Color; anim: A; t: number; u: number; combo: number; aim: number; cyc: number; lean: number;
  grounded: boolean; blade: number; bladeLen: number; head: WeaponHead; gun: number; shield: boolean; jet: boolean;
  flash: number; red: number; alpha: number; rag: boolean; ragT: number; p: Float32Array; q: Float32Array; thick: number; dim: number;
  /** world position of the blade tip and hand (for trails and hits) */
  tipX: number; tipY: number; handX: number; handY: number; gunX: number; gunY: number; gunA: number;
}

const m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), pp = new THREE.Vector3(), ss = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1), Q0 = new THREE.Quaternion(), tc = new THREE.Color();
const L = new Float32Array(NJ * 2); // local joints for the pose being built

/** the body shader: the instance colour, a little of it glowing, and a neon rim light from the world's colour */
function bodyMaterial(rim: THREE.Color) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.12 });
  const u = { uRim: { value: rim }, uGlow: { value: 0.2 } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uRim; uniform float uGlow;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  float rimK = pow(1.0 - abs(normal.z), 2.2);\n  totalEmissiveRadiance += diffuseColor.rgb * uGlow + uRim * rimK * 0.75;");
  };
  m.customProgramCacheKey = () => "stick-body";
  return { m, u };
}

export class Figures {
  figs: Fig[] = [];
  private bones: THREE.InstancedMesh; private balls: THREE.InstancedMesh; private boxes: THREE.InstancedMesh; private glows: THREE.InstancedMesh;
  private body: ReturnType<typeof bodyMaterial>;
  private glowMat: THREE.MeshBasicMaterial;
  constructor(scene: THREE.Scene, private max: number, rim: THREE.Color) {
    if (!REST.length) { for (const [a, b] of BONES) REST.push(a === 1 && b === 2 ? TORSO : a === 1 ? UA : b === 4 || b === 6 ? FA : a === 2 ? TH : SH); REST.push(0.27); }
    this.body = bodyMaterial(rim);
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const mk = (g: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow: boolean) => {
      const im = new THREE.InstancedMesh(g, mat, n); im.count = 0; im.frustumCulled = false; im.castShadow = shadow;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.setColorAt(0, tc.setRGB(1, 1, 1)); im.instanceColor!.setUsage(THREE.DynamicDrawUsage); scene.add(im); return im;
    };
    this.bones = mk(new THREE.CylinderGeometry(1, 1, 1, 7, 1).translate(0, 0.5, 0), this.body.m, max * 9, true);
    this.balls = mk(new THREE.IcosahedronGeometry(1, 1), this.body.m, max * 12, true);
    this.boxes = mk(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), this.body.m, max * 2, true);
    this.glows = mk(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), this.glowMat, max * 4, false);
    this.glows.renderOrder = 4;
    for (let i = 0; i < max; i++) this.figs.push(blank());
  }
  setRim(hex: string) { this.body.u.uRim.value.set(hex); }
  /** a fresh stickman standing at x, y */
  add(x: number, y: number, z: number, scale: number, body: string, glow: string): Fig | null {
    const f = this.figs.find((k) => !k.used); if (!f) return null;
    f.used = true; f.x = x; f.y = y; f.z = z; f.face = 1; f.scale = scale; f.body.set(body); f.glow.set(glow);
    f.anim = A.idle; f.t = Math.random() * 3; f.u = 0; f.combo = 0; f.aim = Math.PI / 2; f.cyc = 0; f.lean = 0; f.grounded = true;
    f.blade = 0; f.bladeLen = 1.2; f.head = "none"; f.gun = 0; f.shield = false; f.jet = false; f.flash = 0; f.red = 0; f.alpha = 1; f.rag = false; f.ragT = 0; f.thick = 1; f.dim = 1;
    this.pose(f);
    return f;
  }
  free(f: Fig) { f.used = false; }
  clear() { for (const f of this.figs) f.used = false; }

  /** knock a fighter out: its joints fly with this push and spin, then tumble as a ragdoll */
  ragdoll(f: Fig, vx: number, vy: number, spin = 1) {
    if (f.rag) return;
    this.pose(f);
    f.rag = true; f.ragT = 0; f.flash = 0.12;
    const P = f.p, Q = f.q, dt = 1 / 60;
    for (let j = 0; j < NJ; j++) {
      const up = (P[j * 2 + 1] - f.y) / (1.8 * f.scale); // the upper body spins further
      Q[j * 2] = P[j * 2] - (vx + spin * up * 3 * Math.sign(vx || 1)) * dt;
      Q[j * 2 + 1] = P[j * 2 + 1] - (vy + (Math.random() - 0.5) * 2) * dt;
    }
  }
  /** move the ragdolls and age the fighters */
  update(dt: number, ground: (x: number) => number) {
    for (const f of this.figs) {
      if (!f.used) continue;
      f.t += dt; if (f.flash > -1) f.flash -= dt; if (f.red > 0) f.red -= dt;
      if (!f.rag) { this.pose(f); continue; }
      f.ragT += dt;
      const steps = Math.min(3, Math.max(1, Math.round(dt * 60)));
      for (let st = 0; st < steps; st++) this.verlet(f, ground);
      f.x = f.p[4]; f.y = f.p[5];
      f.alpha = f.ragT < 2.2 ? 1 : Math.max(0, 1 - (f.ragT - 2.2) / 0.5);
    }
  }
  private verlet(f: Fig, ground: (x: number) => number) {
    {
      const P = f.p, Q = f.q, g = 26 / 3600, s = f.scale;
      for (let j = 0; j < NJ; j++) {
        const i = j * 2, x = P[i], y = P[i + 1];
        const vx = (x - Q[i]) * 0.992, vy = (y - Q[i + 1]) * 0.992;
        Q[i] = x; Q[i + 1] = y; P[i] = x + vx; P[i + 1] = y + vy - g;
      }
      for (let it = 0; it < 3; it++) {
        for (let b = 0; b <= BONES.length; b++) {
          const [a, c] = b < BONES.length ? BONES[b] : [0, 1];
          const rest = REST[b] * s, ax = P[a * 2], ay = P[a * 2 + 1], cx = P[c * 2], cy = P[c * 2 + 1];
          const dx = cx - ax, dy = cy - ay, d = Math.sqrt(dx * dx + dy * dy) || 1e-4, k = ((d - rest) / d) * 0.5;
          P[a * 2] += dx * k; P[a * 2 + 1] += dy * k; P[c * 2] -= dx * k; P[c * 2 + 1] -= dy * k;
        }
        for (let j = 0; j < NJ; j++) {
          const i = j * 2, gy = ground(P[i]) + (j === 0 ? 0.2 : 0.06) * s;
          if (P[i + 1] < gy) { P[i + 1] = gy; const vx = P[i] - Q[i]; Q[i] = P[i] - vx * 0.55; Q[i + 1] = P[i + 1] + (P[i + 1] - Q[i + 1]) * 0.25; }
        }
      }
    }
  }

  /** work out the joints for the fighter's action */
  pose(f: Fig) {
    const F = f.face, t = f.t, u = f.u;
    let lean = 0.08, la = 0.26, lk = 0.2, ra = -0.2, rk = 0.24, ns = 0.7, ne = 1.1, fs = -0.1, fe = 0.9, hipH = 0.95, grip = 0.6, tilt = 0;
    const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
    switch (f.anim) {
      case A.idle: { const b = Math.sin(t * 2.4) * 0.03; lean = 0.08 + b; la = 0.3; lk = 0.22; ra = -0.24; rk = 0.28; ns = 0.75 + b; ne = 1.15; fs = -0.05; fe = 0.95 + b; break; }
      case A.run: {
        const c = f.cyc, sn = Math.sin(c), cs = Math.cos(c);
        lean = 0.32; la = 0.85 * sn; ra = -0.85 * sn; lk = 0.25 + 1.2 * Math.max(0, cs); rk = 0.25 + 1.2 * Math.max(0, -cs);
        ns = 0.55 + 0.25 * sn; ne = 1.35; fs = 0.75 * -sn; fe = 1.0; hipH = 0.95 + 0.05 * Math.abs(cs); tilt = 0.08; break;
      }
      case A.jump: lean = 0.18; la = 1.0; lk = 1.7; ra = -0.15; rk = 0.9; ns = 1.7; ne = 0.7; fs = -1.0; fe = 0.7; break;
      case A.fall: lean = 0.05; la = 0.45; lk = 0.5; ra = -0.25; rk = 0.35; ns = 2.1; ne = 0.4; fs = -1.6; fe = 0.4; break;
      case A.land: lean = 0.35; la = 0.95; lk = 1.5; ra = -0.45; rk = 1.3; ns = 0.9; ne = 1.2; fs = -0.6; fe = 1.0; break;
      case A.slash: {
        const e = ease(u * 1.6);
        if (f.combo === 0) { ns = -2.6 + 4.2 * e; ne = 0.25; lean = -0.12 + 0.55 * e; la = 0.75; lk = 0.45; ra = -0.65; rk = 0.3; }
        else if (f.combo === 1) { ns = 1.7 - 3.5 * e; ne = 0.2; lean = 0.4 - 0.45 * e; la = 0.55; lk = 0.35; ra = -0.7; rk = 0.5; }
        else { ns = 3.4 - 2.7 * e; ne = 0.15; lean = -0.25 + 0.85 * e; la = 1.05; lk = 0.9; ra = -0.75; rk = 0.35; }
        fs = -0.9 + 0.4 * e; fe = 0.6; grip = 0.2; tilt = 0.1 * e; break;
      }
      case A.shoot: lean = 0.1; la = 0.35; lk = 0.25; ra = -0.3; rk = 0.25; ns = 0.65; ne = 1.2; break;
      case A.hit: { const k = 1 - ease(u); lean = -0.5 * k; ns = 2.3 * k + 0.4; ne = 0.4; fs = 2.0 * k - 0.3; fe = 0.5; la = 0.5 * k + 0.1; lk = 0.3; ra = -0.6 * k; rk = 0.5; tilt = -0.3 * k; break; }
      case A.windup: lean = -0.28; la = 0.55; lk = 0.45; ra = -0.55; rk = 0.35; ns = f.blade ? -2.7 : -1.3; ne = f.blade ? 0.5 : 1.9; fs = 0.6; fe = 0.9; grip = 0.3; break;
      case A.dash: lean = 0.9; la = 1.15; lk = 0.25; ra = -0.95; rk = 0.7; ns = -1.4; ne = 0.25; fs = -1.1; fe = 0.3; grip = 0.15; break;
      case A.stun: lean = Math.sin(t * 7) * 0.2 - 0.12; ns = 0.15; ne = 0.3; fs = -0.1; fe = 0.3; la = 0.2; ra = -0.1; rk = 0.5; lk = 0.4; tilt = Math.sin(t * 5) * 0.4; break;
      case A.throwing: { const e = ease(u * 1.4); ns = -2.3 + 3.8 * e; ne = 0.5 - 0.4 * e; lean = -0.2 + 0.5 * e; la = 0.6; ra = -0.5; break; }
      case A.punch: { const e = u < 0.4 ? ease(u / 0.4) : 1 - ease((u - 0.4) / 0.6) * 0.7; ns = 0.4 + 1.15 * e; ne = 2.0 - 1.9 * e; lean = 0.1 + 0.35 * e; la = 0.6; lk = 0.3; ra = -0.55; rk = 0.25; fs = 1.0; fe = 1.8; break; }
      case A.block: lean = 0.12; hipH = 0.86; la = 0.55; lk = 0.6; ra = -0.45; rk = 0.55; ns = 1.45; ne = 0.45; fs = 0.3; fe = 1.4; break;
      case A.fly: lean = 0.25; la = 0.25 + Math.sin(t * 3) * 0.1; lk = 0.6; ra = -0.1; rk = 0.5; ns = 1.4; ne = 0.2; fs = 1.2; fe = 0.5; break;
      case A.kneel: hipH = 0.55; lean = 0.05; la = 1.5; lk = 2.4; ra = -0.3; rk = 2.0; ns = 2.6 + Math.sin(t * 6) * 0.3; ne = 0.3; fs = 2.4 - Math.sin(t * 6) * 0.3; fe = 0.3; break;
      case A.cheer: lean = -0.05; la = 0.3; ra = -0.3; ns = 2.9 + Math.sin(t * 8) * 0.15; ne = 0.1; fs = 2.5; fe = 0.5; grip = 0.1; break;
    }
    if (f.gun && f.anim !== A.slash && f.anim !== A.dash && f.anim !== A.hit && f.anim !== A.stun && f.anim !== A.kneel) {
      // the gun arm points along the aim (angle from straight down towards the front)
      if (f.gun === 2) { fs = f.aim; fe = 0.04; } else { ns = f.aim; ne = 0.04; }
    }
    lean += f.lean;
    // build the joints with the hip at (0, hipH), x towards the front
    const sl = Math.sin(lean), cl = Math.cos(lean);
    L[4] = 0; L[5] = hipH;
    L[2] = sl * TORSO; L[3] = hipH + cl * TORSO;
    L[0] = L[2] + Math.sin(lean + tilt) * 0.27; L[1] = L[3] + Math.cos(lean + tilt) * 0.27;
    const limb = (j0: number, j1: number, j2: number, a: number, k: number, l1: number, l2: number) => {
      L[j1 * 2] = L[j0 * 2] + Math.sin(a) * l1; L[j1 * 2 + 1] = L[j0 * 2 + 1] - Math.cos(a) * l1;
      L[j2 * 2] = L[j1 * 2] + Math.sin(a + k) * l2; L[j2 * 2 + 1] = L[j1 * 2 + 1] - Math.cos(a + k) * l2;
    };
    limb(1, 3, 4, fs, fe, UA, FA); limb(1, 5, 6, ns, ne, UA, FA);
    limb(2, 7, 8, la, -lk, TH, SH); limb(2, 9, 10, ra, -rk, TH, SH);
    // planted: the lowest foot touches the ground
    let sh = 0;
    if (f.grounded) sh = -Math.min(L[17], L[21]);
    const s = f.scale, P = f.p;
    for (let j = 0; j < NJ; j++) { P[j * 2] = f.x + L[j * 2] * F * s; P[j * 2 + 1] = f.y + (L[j * 2 + 1] + sh) * s; }
    // the blade, from the near hand
    const fa = ns + ne, ba = fa + grip * (f.anim === A.slash ? 1 : 1.6);
    f.handX = P[12]; f.handY = P[13];
    f.tipX = f.handX + Math.sin(ba) * F * f.bladeLen * s; f.tipY = f.handY - Math.cos(ba) * f.bladeLen * s;
    const ga = f.gun === 2 ? fs + fe : fa, gh = f.gun === 2 ? 8 : 12;
    f.gunA = ga; f.gunX = P[gh] + Math.sin(ga) * F * 0.5 * s; f.gunY = P[gh + 1] - Math.cos(ga) * 0.5 * s;
  }

  /** write every fighter into the instanced meshes */
  draw() {
    let nb = 0, nj = 0, nx = 0, ng = 0;
    const B = this.bones, J = this.balls, X = this.boxes, G = this.glows;
    for (const f of this.figs) {
      if (!f.used || f.alpha <= 0) continue;
      const s = f.scale * f.thick * (f.alpha < 1 ? f.alpha : 1), P = f.p, z = f.z;
      const r = 0.075 * s, rt = 0.095 * s;
      // colours: hit flash goes white, wind-up goes red
      tc.copy(f.body);
      if (f.flash > 0) tc.lerp(WHITE, 0.7); else if (f.red > 0) tc.lerp(RED, 0.6);
      tc.multiplyScalar(f.dim);
      for (let b = 0; b < BONES.length; b++) {
        const [a, c] = BONES[b];
        const ax = P[a * 2], ay = P[a * 2 + 1], dx = P[c * 2] - ax, dy = P[c * 2 + 1] - ay, len = Math.sqrt(dx * dx + dy * dy) || 0.001;
        const zz = z + (b === 0 ? 0 : FAR[b] ? -0.11 : 0.11) * f.scale * f.face;
        qq.setFromAxisAngle(Z, Math.atan2(-dx, dy));
        m4.compose(pp.set(ax, ay, zz), qq, ss.set(b === 0 ? rt : r, len, b === 0 ? rt : r));
        B.setMatrixAt(nb, m4); B.setColorAt(nb, FAR[b] ? tc2.copy(tc).multiplyScalar(0.72) : tc); nb++;
      }
      for (let j = 0; j < NJ; j++) {
        const far = j === 3 || j === 4 || j === 7 || j === 8;
        const zz = z + (j <= 2 ? 0 : far ? -0.11 : 0.11) * f.scale * f.face;
        const rr = j === 0 ? 0.21 * s : j === 1 || j === 2 ? rt : r * 1.05;
        m4.compose(pp.set(P[j * 2], P[j * 2 + 1], zz), Q0, ss.set(rr, rr, rr));
        J.setMatrixAt(nj, m4); J.setColorAt(nj, far ? tc2.copy(tc).multiplyScalar(0.72) : tc); nj++;
      }
      // the visor across the face
      const hx = P[0], hy = P[1];
      qq.setFromAxisAngle(Z, f.face > 0 ? -Math.PI / 2 : Math.PI / 2);
      m4.compose(pp.set(hx + f.face * 0.04 * s, hy + 0.035 * s, z), qq, ss.set(0.06 * s, 0.17 * s, 0.44 * s));
      G.setMatrixAt(ng, m4); G.setColorAt(ng, tc2.copy(f.glow).multiplyScalar(f.alpha)); ng++;
      // the blade (and its head)
      if (f.blade) {
        const dx = f.tipX - f.handX, dy = f.tipY - f.handY, len = Math.sqrt(dx * dx + dy * dy) || 0.001, ang = Math.atan2(-dx, dy);
        qq.setFromAxisAngle(Z, ang);
        m4.compose(pp.set(f.handX, f.handY, z + 0.16 * f.scale), qq, ss.set(0.075 * s, len, 0.05 * s));
        G.setMatrixAt(ng, m4); G.setColorAt(ng, tc2.copy(f.glow).multiplyScalar(1.4 * f.alpha)); ng++;
        if (f.head !== "none") {
          const hw = f.head === "hammer" ? 0.55 : f.head === "axe" ? 0.45 : f.head === "scythe" ? 0.85 : 0.22, hh = f.head === "hammer" ? 0.36 : f.head === "scythe" ? 0.09 : f.head === "axe" ? 0.34 : 0.3;
          qq.setFromAxisAngle(Z, ang + (f.head === "spear" ? 0 : Math.PI / 2) * (f.head === "scythe" ? f.face : 1));
          m4.compose(pp.set(f.tipX - dx / len * hh * 0.4 * s, f.tipY - dy / len * hh * 0.4 * s, z + 0.16 * f.scale), qq, ss.set(hh * s, hw * s, 0.08 * s));
          G.setMatrixAt(ng, m4); G.setColorAt(ng, tc2.copy(f.glow).multiplyScalar(1.2 * f.alpha)); ng++;
        }
      }
      // the gun
      if (f.gun) {
        const hj = f.gun === 2 ? 4 : 6;
        qq.setFromAxisAngle(Z, Math.atan2(-Math.sin(f.gunA) * f.face, -Math.cos(f.gunA)));
        m4.compose(pp.set(P[hj * 2], P[hj * 2 + 1], z + (f.gun === 2 ? -0.18 : 0.18) * f.scale), qq, ss.set(0.12 * s, 0.55 * s, 0.12 * s));
        X.setMatrixAt(nx, m4); X.setColorAt(nx, tc2.set(0x1a1e28)); nx++;
      }
      // the energy shield
      if (f.shield) {
        qq.setFromAxisAngle(Z, 0);
        m4.compose(pp.set(P[12] + f.face * 0.12 * s, P[13] - 0.55 * s, z + 0.25 * f.scale), qq, ss.set(0.09 * s, 1.15 * s, 0.7 * s));
        G.setMatrixAt(ng, m4); G.setColorAt(ng, tc2.copy(f.glow).multiplyScalar(0.55 * f.alpha)); ng++;
      }
      // the jetpack
      if (f.jet) {
        m4.compose(pp.set(P[2] - f.face * 0.2 * s, P[3] - 0.45 * s, z - 0.1), Q0, ss.set(0.22 * s, 0.4 * s, 0.3 * s));
        X.setMatrixAt(nx, m4); X.setColorAt(nx, tc2.set(0x2a3040)); nx++;
      }
    }
    B.count = nb; J.count = nj; X.count = nx; G.count = ng;
    B.instanceMatrix.needsUpdate = true; J.instanceMatrix.needsUpdate = true; X.instanceMatrix.needsUpdate = true; G.instanceMatrix.needsUpdate = true;
    if (nb) B.instanceColor!.needsUpdate = true; if (nj) J.instanceColor!.needsUpdate = true; if (nx) X.instanceColor!.needsUpdate = true; if (ng) G.instanceColor!.needsUpdate = true;
  }
  dispose() {
    for (const m of [this.bones, this.balls, this.boxes, this.glows]) { m.geometry.dispose(); m.dispose(); m.removeFromParent(); }
    this.body.m.dispose(); this.glowMat.dispose();
  }
}
const WHITE = new THREE.Color(1, 1, 1), RED = new THREE.Color(1, 0.15, 0.1), tc2 = new THREE.Color();
function blank(): Fig {
  return {
    used: false, x: 0, y: 0, z: 0, face: 1, scale: 1, body: new THREE.Color(), glow: new THREE.Color(), anim: A.idle, t: 0, u: 0, combo: 0, aim: 0, cyc: 0, lean: 0,
    grounded: true, blade: 0, bladeLen: 1.2, head: "none", gun: 0, shield: false, jet: false, flash: 0, red: 0, alpha: 1, rag: false, ragT: 0,
    p: new Float32Array(NJ * 2), q: new Float32Array(NJ * 2), thick: 1, dim: 1, tipX: 0, tipY: 0, handX: 0, handY: 0, gunX: 0, gunY: 0, gunA: 0,
  };
}

/** the glowing arc a blade leaves behind as it swings: a ribbon between the hand and the tip over the last frames */
export class Trail {
  mesh: THREE.Mesh; private n: number; private pos: Float32Array; private alpha: Float32Array; private k = 0; private live = 0;
  constructor(scene: THREE.Scene, n = 14) {
    this.n = n;
    this.pos = new Float32Array(n * 2 * 3); this.alpha = new Float32Array(n * 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("alpha", new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    const idx: number[] = []; for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: { uC: { value: new THREE.Color(0x5af0ff) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
      vertexShader: "attribute float alpha; varying float vA; void main(){ vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
      fragmentShader: "uniform vec3 uC; varying float vA; void main(){ gl_FragColor = vec4(uC * (0.6 + vA), vA * 0.85); }",
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  color(hex: THREE.Color) { (this.mesh.material as THREE.ShaderMaterial).uniforms.uC.value.copy(hex); }
  /** add the hand and tip this frame (on = swinging) */
  push(on: boolean, hx: number, hy: number, tx: number, ty: number, z: number) {
    if (on) this.live = 0.12; else this.live -= 1 / 60;
    // shift down
    const P = this.pos, Al = this.alpha;
    for (let i = this.n - 1; i > 0; i--) { for (let c = 0; c < 6; c++) P[i * 6 + c] = P[(i - 1) * 6 + c]; Al[i * 2] = Al[(i - 1) * 2] * 0.82; Al[i * 2 + 1] = Al[(i - 1) * 2 + 1] * 0.82; }
    // the inner edge sits a little up the blade from the hand
    const ix = hx + (tx - hx) * 0.3, iy = hy + (ty - hy) * 0.3;
    P[0] = ix; P[1] = iy; P[2] = z; P[3] = tx; P[4] = ty; P[5] = z;
    const a = this.live > 0 ? 1 : 0; Al[0] = a * 0.15; Al[1] = a;
    this.k++;
    const g = this.mesh.geometry; (g.attributes.position as THREE.BufferAttribute).needsUpdate = true; (g.attributes.alpha as THREE.BufferAttribute).needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.removeFromParent(); }
}
