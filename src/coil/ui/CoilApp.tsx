"use client";
// Coilfeast — the app shell: a title screen over the live 3D table (pick a skin, unlock more with coins, then
// PLAY / CONTINUE), and the in-game HUD made for phones: the stage goal with its progress bar, hearts, the match clock,
// the leaderboard, team totals, the boss's health, power-up timers, a drag-anywhere joystick, a big BOOST button with
// its energy ring, the edge arrow to the goal, the danger glow and the big centre banners (3-2-1, GO!, STAGE CLEAR!,
// STAGE N STARTED). Stages flow into each other with no menus; the stage you are on is saved, so you carry on from
// there next time.
import { useCallback, useEffect, useRef, useState } from "react";
import { Lock, Play, Zap } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { useCoil, useCoilHydrated } from "../save";
import { COIL_SFX, CoilSession, coilSound, type Banner, type Hud } from "../session";
import { PLAYER_SKINS, SKINS, type Skin } from "../skins";
import { KIND_INFO, stageDef } from "../stages";
import { DESIGNED, WORLDS } from "../worlds";

const FONT = `var(--font-fredoka), "Fredoka", "Baloo 2", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const STICK_MAX = 48;

/** a little picture of a skin: a curled snake of glossy beads */
function SkinSwatch({ skin, size = 96, locked = false }: { skin: Skin; size?: number; locked?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = size * dpr; c.height = size * dpr;
    const x = c.getContext("2d")!;
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, size, size);
    const n = 26, cols = skin.cols;
    const colAt = (i: number) => {
      switch (skin.pattern) {
        case "stripes": return cols[Math.floor(i / 2) % cols.length];
        case "bands": return cols[Math.floor(i / 4) % cols.length];
        case "spots": return i % 5 === 2 ? cols[1 % cols.length] : cols[0];
        case "zigzag": return cols[i % 2];
        case "tips": return i < 3 ? cols[1 % cols.length] : cols[0];
        case "rainbow": return cols[Math.floor(i / 2) % cols.length];
        case "gradient": return cols[Math.min(cols.length - 1, Math.floor((i / n) * cols.length))];
        default: return cols[0];
      }
    };
    const pts: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const t = i / n, a = 0.6 + t * 4.6, rr = size * (0.36 - t * 0.2);
      pts.push([size / 2 + Math.cos(a) * rr, size / 2 + Math.sin(a) * rr * 0.9, size * (0.1 - t * 0.045)]);
    }
    if (locked) x.filter = "grayscale(1) brightness(0.45)";
    for (let i = n - 1; i >= 0; i--) {
      const [px, py, r] = pts[i];
      const g = x.createRadialGradient(px - r * 0.35, py - r * 0.4, r * 0.1, px, py, r);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.25, colAt(i)); g.addColorStop(1, shade(colAt(i), 0.6));
      x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill();
    }
    const [hx, hy, hr] = pts[0];
    for (const s of [-1, 1]) {
      x.fillStyle = skin.eye; x.beginPath(); x.arc(hx + s * hr * 0.45, hy - hr * 0.2, hr * 0.34, 0, 7); x.fill();
      x.fillStyle = skin.pupil; x.beginPath(); x.arc(hx + s * hr * 0.45 + hr * 0.08, hy - hr * 0.15, hr * 0.17, 0, 7); x.fill();
    }
  }, [skin, size, locked]);
  return <canvas ref={ref} style={{ width: size, height: size }} />;
}
function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return `rgb(${r},${g},${b})`;
}

export default function CoilApp(props: { slug: string; title: string }) {
  void props;
  const ready = useCoilHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useCoil();
  const coins = useProfile((s) => s.coins);
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [bannerKey, setBannerKey] = useState(0);
  const [pick, setPick] = useState(save.skin);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const stickEl = useRef<HTMLDivElement>(null), knobEl = useRef<HTMLDivElement>(null);
  const [stickOn, setStickOn] = useState(false);
  const moveStick = (x: number, y: number, kx: number, ky: number) => {
    const s = stickEl.current, k = knobEl.current; if (!s || !k) return;
    s.style.transform = `translate(${x - 55}px, ${y - 55}px)`;
    k.style.transform = `translate(${kx}px, ${ky}px)`;
  };
  const host = useRef<HTMLDivElement>(null);
  const sess = useRef<CoilSession | null>(null);
  const touchId = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0 });
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Setting the table");
    void audio.preload(COIL_SFX.map(coilSound));
    void audio.stopMusic();
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useCoil.getState();
    setPick(st.skin);
    const s = new CoilSession(host.current, {
      skin: st.skin, stage: st.stage, title: true, hearts: st.hearts, fails: st.fails,
      onHud: (h) => setHud(h),
      onBanner: (b) => { setBanner(b ? { ...b } : null); if (b) setBannerKey((k) => k + 1); },
      onClear: (def, takedowns, c, hearts) => {
        useCoil.getState().cleared(def.n, takedowns, !!def.boss, hearts);
        useProfile.getState().earnCoins(c);
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: () => useCoil.getState().failed(),
      onStageStart: (def) => {
        setTip(null);
        const seen = useCoil.getState().tips;
        if (!seen.includes(def.kind)) {
          useCoil.getState().sawTip(def.kind);
          window.setTimeout(() => setTip({ icon: KIND_INFO[def.kind].icon, text: KIND_INFO[def.kind].tip }), 4300);
        }
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 5600); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.setBoost(false); s.setAim(null);
    s.load(useCoil.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null);
  }, []);
  const owned = save.owned.includes(pick);
  const skin = SKINS[pick];
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(coilSound("select"), { gain: 0.6 });
    const st = useCoil.getState();
    if (st.owned.includes(pick)) st.setSkin(pick);
    st.started();
    s.setSkin(useCoil.getState().skin);
    s.hearts = useCoil.getState().hearts;
    s.start(useCoil.getState().stage);
    setScreen("game");
  }, [pick]);
  const buy = () => {
    if (owned || skin.price < 0) return;
    if (!useProfile.getState().spendCoins(skin.price)) { audio.play(coilSound("warn"), { gain: 0.5 }); return; }
    useCoil.getState().own(pick);
    audio.ensure();
    audio.play(coilSound("unlock"), { gain: 0.7 });
  };
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (s) s.start(s.def.n); } },
      { id: "skins", label: "Skins & title", icon: "🐍", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: drag anywhere to steer, hold BOOST
  const onDown = (e: React.PointerEvent) => {
    const s = sess.current; if (!s || screenRef.current !== "game") return;
    if (e.pointerType === "mouse") { if (e.button === 0) s.setBoost(true); return; }
    if (touchId.current !== null) return;
    touchId.current = e.pointerId;
    origin.current = { x: e.clientX, y: e.clientY };
    setStickOn(true); moveStick(e.clientX, e.clientY, 0, 0);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = sess.current; if (!s || screenRef.current !== "game") return;
    if (e.pointerType === "mouse") { s.aimAt(e.clientX, e.clientY); return; }
    if (e.pointerId !== touchId.current) return;
    let dx = e.clientX - origin.current.x, dy = e.clientY - origin.current.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) s.setAim(Math.atan2(dy, dx));
    if (d > STICK_MAX) { const k = (d - STICK_MAX) / d; origin.current.x += dx * k; origin.current.y += dy * k; dx = e.clientX - origin.current.x; dy = e.clientY - origin.current.y; }
    moveStick(origin.current.x, origin.current.y, dx, dy);
  };
  const onUp = (e: React.PointerEvent) => {
    const s = sess.current; if (!s) return;
    if (e.pointerType === "mouse") { s.setBoost(false); return; }
    if (e.pointerId !== touchId.current) return;
    touchId.current = null;
    setStickOn(false);
  };

  const stageN = save.stage;
  const def = stageDef(stageN);
  const W = WORLDS[def.world];
  const pct = hud ? (hud.kind === "arena" ? 1 - Math.min(1, Math.max(0, (hud.rank - 1) / Math.max(1, hud.total - 1))) : hud.kind === "royale" ? 1 : Math.min(1, hud.progress / Math.max(1, hud.target))) : 0;
  const wide = typeof window !== "undefined" && window.innerWidth > 720;
  const bars = hud ? hud.phase === "intro" || hud.phase === "count" || hud.phase === "clear" || hud.phase === "warp" : false;
  const progressText = hud ? (hud.kind === "arena" ? `#${hud.rank} of ${hud.total}` : hud.kind === "royale" ? `${hud.left} left` : hud.kind === "boss" ? "" : `${hud.progress}/${hud.target}`) : "";

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-[#1a1020] text-white" style={{ fontFamily: FONT }}>
      <style>{`
        @keyframes coil-pop { 0% { transform: scale(0.4); opacity: 0 } 18% { transform: scale(1.12); opacity: 1 } 28% { transform: scale(1) } 85% { opacity: 1 } 100% { transform: scale(1.04); opacity: 0 } }
        @keyframes coil-count { 0% { transform: scale(2.2); opacity: 0 } 25% { transform: scale(1); opacity: 1 } 80% { opacity: 1 } 100% { transform: scale(0.8); opacity: 0 } }
        @keyframes coil-slide { 0% { transform: translateY(-24px); opacity: 0 } 15% { transform: translateY(0); opacity: 1 } 85% { opacity: 1 } 100% { opacity: 0 } }
        @keyframes coil-shine { 0% { background-position: -200% 0 } 100% { background-position: 200% 0 } }
        @keyframes coil-bob { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-6px) } }
      `}</style>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(20,8,24,0.38) 100%)" }} />
      {/* danger glow: near the rim, outside the zone, a crash */}
      {hud && hud.danger > 0.02 && <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 ${60 + hud.danger * 80}px rgba(255,40,70,${Math.min(0.75, hud.danger * 0.8)})` }} />}
      {/* letterbox bars for the cinematic shots */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-black transition-[height] duration-500" style={{ height: bars ? "7vh" : 0 }} />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black transition-[height] duration-500" style={{ height: bars ? "7vh" : 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(16px, env(safe-area-inset-top))", paddingBottom: "max(14px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(26,12,32,0.72) 0%, rgba(26,12,32,0.05) 32%, rgba(26,12,32,0.1) 55%, rgba(26,12,32,0.9) 100%)" }}>
          <div className="mt-5 flex flex-col items-center">
            <p className="text-[11px] font-semibold tracking-[0.4em] text-[#ffd84a]">MOMOBLOBS</p>
            <h1 className="mt-1 font-bold leading-[0.85] tracking-tight" style={{ fontSize: "clamp(50px,15vw,104px)", color: "#ffffff", textShadow: "0 5px 0 #ff5a8a, 0 10px 0 #7a1a4a, 0 14px 28px rgba(0,0,0,0.45)" }}>COIL<span style={{ color: "#ffd84a", textShadow: "0 5px 0 #e07a1a, 0 10px 0 #7a3a0a, 0 14px 28px rgba(0,0,0,0.45)" }}>FEAST</span></h1>
            <p className="mt-3 rounded-full bg-white/15 px-4 py-1 text-[13px] font-semibold tracking-[0.2em] text-white/95">SNAKE ARENA 3D</p>
            <p className="mt-2 max-w-xs text-sm font-medium text-white/80">Slither, feast and out-grow every rival on 20 giant tables — 1000 stages, then an endless remix.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-3">
            <div className="w-full rounded-3xl border border-white/15 bg-[#1a1020]/80 p-3 shadow-[0_10px_30px_rgba(0,0,0,0.4)]">
              <div className="flex items-center justify-between px-1 text-xs font-semibold text-white/70">
                <span>Your snake</span>
                <span className="rounded-full bg-[#ffd84a]/20 px-2 py-0.5 text-[#ffd84a]"><span className="inline-block size-3 rounded-full bg-gradient-to-b from-[#ffe46a] to-[#e0a020] align-[-1px] shadow-[inset_0_-1px_0_rgba(0,0,0,0.25)]" /> {coins}</span>
              </div>
              <div className="mt-1 flex items-center gap-3">
                <div style={{ animation: "coil-bob 2.4s ease-in-out infinite" }}><SkinSwatch skin={skin} size={92} locked={!owned} /></div>
                <div className="min-w-0 flex-1 text-left">
                  <p className="truncate text-xl font-bold" style={{ color: owned ? skin.cols[0] : "#c8b8d8" }}>{skin.name}</p>
                  {owned ? <p className="text-xs font-medium text-white/60">{pick === save.skin ? "Wearing it" : "Tap PLAY to wear it"}</p>
                    : <button type="button" onClick={buy} className={`mt-1 rounded-full px-3 py-1.5 text-sm font-bold shadow-[0_3px_0_rgba(0,0,0,0.35)] active:translate-y-0.5 ${coins >= skin.price ? "bg-[#ffd84a] text-[#3a1a0e]" : "bg-white/15 text-white/60"}`}>Unlock · <span className="inline-block size-3 rounded-full bg-gradient-to-b from-[#ffe46a] to-[#e0a020] align-[-1px] shadow-[inset_0_-1px_0_rgba(0,0,0,0.25)]" /> {skin.price}</button>}
                </div>
              </div>
              <div className="mt-2 flex gap-1.5 overflow-x-auto pb-1" style={{ scrollbarWidth: "none" }}>
                {SKINS.slice(0, PLAYER_SKINS).map((s, i) => {
                  const own = save.owned.includes(i);
                  return (
                    <button key={s.id} type="button" aria-label={s.name} onClick={() => { audio.ensure(); audio.play(coilSound("tap"), { gain: 0.4 }); setPick(i); }}
                      className={`relative shrink-0 rounded-2xl p-0.5 transition ${i === pick ? "bg-[#ffd84a]" : "bg-white/10"}`}>
                      <SkinSwatch skin={s} size={44} locked={!own} />
                      {!own && <Lock className="absolute bottom-1 right-1 size-3 text-white/80" />}
                    </button>
                  );
                })}
              </div>
            </div>
            <button type="button" disabled={!owned} onClick={play} className="flex w-full items-center justify-center gap-3 rounded-3xl bg-gradient-to-b from-[#ffe46a] to-[#ffb82a] px-6 py-4 text-[#3a1a0e] shadow-[0_6px_0_#b8601a,0_14px_30px_rgba(0,0,0,0.35)] transition active:translate-y-1 active:shadow-[0_2px_0_#b8601a] disabled:opacity-50">
              {owned ? <Play className="size-8 fill-current" /> : <Lock className="size-6" />}
              <span className="text-left leading-tight">
                <span className="block text-[26px] font-bold">{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-xs font-semibold opacity-80">Stage {stageN}{stageN > DESIGNED ? " · Endless remix" : ""} · {W.name} · {KIND_INFO[def.kind].icon} {KIND_INFO[def.kind].label}</span>
              </span>
            </button>
            <p className="text-[11px] font-medium text-white/60">Best stage {save.best} · {save.takedowns} takedowns · Drag to steer · Hold BOOST</p>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {screen === "game" && hud && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5" style={{ paddingTop: `max(8px, env(safe-area-inset-top))` }}>
            <div className="flex items-start gap-2 pr-11">
              <div className="flex flex-col gap-1">
                <div className="rounded-xl bg-black/45 px-2.5 py-0.5 text-[13px] font-bold leading-tight text-[#ffd84a]">STAGE {hud.n}{hud.remix ? " · REMIX" : ""}</div>
                <div className="flex gap-0.5 rounded-xl bg-black/45 px-1.5 py-1">
                  {Array.from({ length: Math.max(3, hud.hearts) }, (_, i) => <span key={i} className={`text-[13px] leading-none ${i < hud.hearts ? "" : "opacity-25 grayscale"}`}>❤️</span>)}
                </div>
                <div className="rounded-xl bg-black/45 px-2 py-0.5 text-[12px] font-bold tabular-nums text-white/90">🐍 {hud.len}</div>
              </div>
              <div className="mx-auto min-w-0 max-w-[440px] flex-1 rounded-2xl bg-black/50 px-2.5 py-1.5">
                <div className="flex items-center gap-1.5 text-[13px] font-semibold leading-tight">
                  <span className="text-base leading-none">{hud.kindIcon}</span>
                  <span className="truncate">{hud.goalText}</span>
                </div>
                {hud.kind !== "boss" && hud.kind !== "team" && (
                  <div className="mt-1 flex items-center gap-1.5">
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-gradient-to-r from-[#7affc9] to-[#3ad8a0] transition-[width] duration-150" style={{ width: `${pct * 100}%` }} /></div>
                    <span className="text-xs font-bold tabular-nums text-[#7affc9]">{progressText}</span>
                  </div>
                )}
                {hud.team && (
                  <div className="mt-1 flex items-center gap-1 text-[11px] font-bold tabular-nums">
                    <span className="text-[#6ac8ff]">{hud.team[0]}</span>
                    <div className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-[#3ab0ff]" style={{ width: `${(hud.team[0] / Math.max(1, hud.team[0] + hud.team[1])) * 100}%` }} /><div className="h-full flex-1 bg-[#ff4a5a]" /></div>
                    <span className="text-[#ff7a8a]">{hud.team[1]}</span>
                  </div>
                )}
                <div className="mt-0.5 flex items-center justify-between text-[11px] font-bold">
                  <span className="truncate text-white/55">{hud.world}</span>
                  {(hud.kind === "arena" || hud.kind === "team") && <span className={`tabular-nums ${hud.clock <= 10 ? "text-[#ff6a7a]" : "text-white/85"}`}>⏱ {hud.clock}s</span>}
                </div>
                {hud.plate && (hud.plate.contested && hud.plate.inside ? <p className="text-[11px] font-bold text-[#ff8a5a]">A rival is on the plate — push them off!</p> : !hud.plate.inside ? <p className="text-[11px] font-bold text-[#ffd84a]">Get on the golden plate 👑</p> : null)}
                {hud.outside && <p className="text-[11px] font-bold text-[#ff6a9a]">Outside the zone — shrinking!</p>}
              </div>
            </div>
            {hud.boss && (
              <div className="mx-auto w-[min(88%,360px)] rounded-2xl bg-black/55 px-2.5 py-1">
                <p className="text-center text-xs font-bold text-[#ff6a7a]">💀 {hud.boss.name.toUpperCase()}</p>
                <div className="mt-0.5 flex gap-0.5">{Array.from({ length: hud.boss.max }, (_, i) => <div key={i} className={`h-2 flex-1 rounded-full ${i < hud.boss!.hp ? "bg-[#ff4a5a]" : "bg-white/15"}`} />)}</div>
              </div>
            )}
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap gap-1">
                {hud.powers.map((p) => <span key={p.kind} className="rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tabular-nums text-[#1a1020]" style={{ background: p.col }}>{p.kind} {Math.ceil(p.t)}</span>)}
              </div>
              <div className="rounded-2xl bg-black/45 px-2 py-1 text-[11px] font-semibold leading-snug">
                {hud.leaders.slice(0, wide ? 5 : 3).map((l, i) => <div key={i} className={`flex justify-between gap-3 tabular-nums ${l.me ? "text-[#ffd84a]" : l.team === 1 ? "text-[#8ad8ff]" : l.team === 2 ? "text-[#ff9aa8]" : "text-white/85"}`}><span className="max-w-[78px] truncate">{l.me ? `${hud.rank}.` : `${i + 1}.`} {l.name}</span><span>{l.len}</span></div>)}
              </div>
            </div>
          </div>

          {/* the arrow on the screen edge to the goal */}
          {hud.pointer && (
            <div className="pointer-events-none absolute" style={{ left: hud.pointer.x - 22, top: hud.pointer.y - 22, width: 44, height: 44 }}>
              <div className="absolute inset-0 grid place-items-center rounded-full text-lg" style={{ background: "rgba(0,0,0,0.5)", border: `2px solid ${hud.pointer.col}` }}>{hud.pointer.icon}</div>
              <div className="absolute left-1/2 top-1/2" style={{ transform: `translate(-50%,-50%) rotate(${hud.pointer.a}rad) translateX(30px)`, width: 0, height: 0, borderTop: "8px solid transparent", borderBottom: "8px solid transparent", borderLeft: `12px solid ${hud.pointer.col}` }} />
            </div>
          )}

          {/* boost */}
          <div className="absolute" style={{ right: "max(18px, env(safe-area-inset-right))", bottom: "max(26px, env(safe-area-inset-bottom))" }}>
            <button type="button" aria-label="Boost"
              onPointerDown={(e) => { e.stopPropagation(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); sess.current?.setBoost(true); }}
              onPointerUp={(e) => { e.stopPropagation(); sess.current?.setBoost(false); }}
              onPointerCancel={() => sess.current?.setBoost(false)}
              className={`relative grid size-[86px] place-items-center rounded-full text-[#3a1a0e] shadow-[0_5px_0_#9a4a10,0_10px_24px_rgba(0,0,0,0.4)] active:translate-y-1 ${hud.boosting ? "bg-[#fff2a0]" : "bg-gradient-to-b from-[#ffe46a] to-[#ffaa2a]"}`}>
              <svg className="absolute inset-[-9px] -rotate-90" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="6" /><circle cx="50" cy="50" r="46" fill="none" stroke="#7affc9" strokeWidth="6" strokeLinecap="round" strokeDasharray={`${hud.energy * 289} 289`} /></svg>
              <span className="flex flex-col items-center text-[12px] font-bold leading-none"><Zap className="mb-0.5 size-7 fill-current" />BOOST</span>
            </button>
          </div>

          <div ref={stickEl} className="pointer-events-none absolute left-0 top-0" style={{ width: 110, height: 110, display: stickOn ? "block" : "none" }}>
            <div className="absolute inset-0 rounded-full border-2 border-white/40 bg-white/10" />
            <div ref={knobEl} className="absolute size-12 rounded-full bg-gradient-to-b from-[#9affd9] to-[#3ad8a0] shadow-[0_3px_8px_rgba(0,0,0,0.4)]" style={{ left: 31, top: 31 }} />
          </div>
          {hud.n <= 2 && !stickOn && !tip && hud.phase === "play" && (
            <p className="pointer-events-none absolute inset-x-0 text-center text-sm font-semibold text-white/85" style={{ bottom: "max(136px, calc(env(safe-area-inset-bottom) + 124px))", textShadow: "0 2px 6px rgba(0,0,0,0.6)" }}>Drag anywhere to steer · hold BOOST to dash</p>
          )}
          {tip && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-6" style={{ bottom: "max(134px, calc(env(safe-area-inset-bottom) + 122px))", animation: "coil-slide 5.6s ease-out both" }}>
              <div className="flex max-w-sm items-center gap-2 rounded-2xl bg-black/70 px-3 py-2 text-sm font-semibold shadow-[0_6px_20px_rgba(0,0,0,0.4)]"><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}

      {/* ---------------------------------------------------------------- the big banners */}
      {screen === "game" && banner && (
        <div key={bannerKey} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-4 text-center" style={{ top: banner.kind === "count" ? "34%" : "24%", animation: `${banner.kind === "count" ? "coil-count" : "coil-pop"} ${banner.dur}s ease-out both` }}>
          {banner.sub2 && <p className="mb-1 rounded-full bg-black/45 px-3 py-0.5 text-[13px] font-semibold tracking-wide text-white/90">{banner.sub2}</p>}
          <h2 className="font-bold leading-none tracking-tight" style={{ fontSize: banner.kind === "count" ? "clamp(90px,28vw,170px)" : "clamp(38px,11vw,82px)", color: banner.color, textShadow: "0 4px 0 rgba(0,0,0,0.45), 0 10px 30px rgba(0,0,0,0.5)", backgroundImage: banner.kind === "clear" || banner.kind === "start" ? `linear-gradient(100deg, ${banner.color} 40%, #ffffff 50%, ${banner.color} 60%)` : undefined, backgroundSize: "200% 100%", WebkitBackgroundClip: banner.kind === "clear" || banner.kind === "start" ? "text" : undefined, WebkitTextFillColor: banner.kind === "clear" || banner.kind === "start" ? "transparent" : undefined, animation: banner.kind === "clear" || banner.kind === "start" ? "coil-shine 1.6s linear infinite" : undefined }}>{banner.title}</h2>
          {banner.sub && <p className="mt-2 max-w-md rounded-2xl bg-black/50 px-3 py-1 text-[15px] font-semibold text-white">{banner.sub}</p>}
        </div>
      )}
    </div>
  );
}
