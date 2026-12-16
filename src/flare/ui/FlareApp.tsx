"use client";
// Flarepoint Heroes — the app shell, made for phones first. A title screen over a live match (your hero fighting by
// itself while the camera circles), with your four heroes to pick from, your main gun, the skin shop (try a skin on the
// live hero before you buy it), your coins and the settings (look speed, auto-fire, aim assist). Then the HUD: the
// score and the clock, what this match asks, a marker on what you're fighting for, the kill feed, your health, your
// ammo, your two powers and the Flare meter that earns you cards. Left thumb moves (a floating stick), drag the right
// side to look; hold FIRE to shoot (drag on it to aim at the same time), SCOPE aims down the sights, JUMP, the two
// power buttons, RELOAD, SWAP and CARD. Keys: WASD moves, the mouse looks (click to lock it), left button fires,
// right button scopes, Space jumps, Q and E are your powers, R reloads, X or the wheel swaps, F flips a card.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play, Settings2 } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { ARENAS } from "../arenas";
import { GUNS, HEROES, PRIMARY, SKINS, heroById, skinById, type GunId, type HeroId, type Skin } from "../gear";
import { assistFor, useFlarepoint, useFlarepointHydrated } from "../save";
import { FL_SFX, FlSession, flSound, type Banner, type Feed, type Hud, type Pop } from "../session";
import { MODE_ICON, MODE_NAME, MODE_TIP, MUT_NAME, bossName, goalText, ordinal, stageDef } from "../stages";

const FONT = `"Segoe UI", "SF Pro Rounded", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`;
const DISPLAY = `"Arial Black", "Segoe UI Black", "SF Pro Display", system-ui, "Helvetica Neue", Arial, sans-serif`;
const PANEL = "rounded-[12px] border border-white/35 bg-[#101a3a]/60 backdrop-blur-[3px]";
const OUT = "0 2px 0 rgba(10,14,40,0.6), 0 0 2px rgba(10,14,40,0.95)";
const GOLD = "#ffd23a";
const ALLY = "#3aa8ff", RIVAL = "#ff5a4a";
const TIPS: Record<string, { icon: string; text: string }> = {
  move: { icon: "👆", text: "Left thumb moves, drag the right side to look. Hold FIRE to shoot — you can drag on it to aim too." },
  scope: { icon: "🎯", text: "Scoped in: steadier shots and a closer view, but you move slower." },
  card: { icon: "🃏", text: "Your Flare meter filled a card! Tap CARD to turn it over for a perk that lasts the match." },
  down: { icon: "↩️", text: "Taken down! You're back at your base in a few seconds. Fight with your team — together you win." },
  pad: { icon: "⏫", text: "Jump pads throw you up onto the rooftops — great spots to shoot from." },
  relic: { icon: "💎", text: "Carry relics to the glowing altar in the middle. Get taken down and you drop them all!" },
  laser: { icon: "🔴", text: "The Warden's laser sweeps low — JUMP right over it." },
  rings: { icon: "⭕", text: "Red rings on the ground are rockets about to land — get out of them!" },
  wave: { icon: "💥", text: "Shockwave! Jump just as the glowing ring reaches you." },
};

export default function FlareApp(props: { slug: string; title: string }) {
  void props;
  const ready = useFlarepointHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore, goLandscape } = usePlayer();
  const save = useFlarepoint();
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [sheet, setSheet] = useState<"" | "skins" | "settings">("");
  const [trying, setTrying] = useState<string | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [feed, setFeed] = useState<Feed[]>([]);
  const [hurts, setHurts] = useState<{ ang: number; id: number }[]>([]);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [fireOn, setFireOn] = useState(false);
  const [locked, setLocked] = useState(false);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const dmgRef = useRef<HTMLDivElement>(null);
  const sess = useRef<FlSession | null>(null);
  const moveP = useRef<{ x0: number; y0: number; id: number } | null>(null);
  const lookP = useRef<{ lx: number; ly: number; id: number } | null>(null);
  const fireP = useRef<{ lx: number; ly: number; id: number } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);
  const tryRef = useRef(trying); useEffect(() => { tryRef.current = trying; }, [trying]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Lighting the arena");
    void audio.preload(FL_SFX.map(flSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = useFlarepoint.getState();
    if (st.tips.includes(key) || sess.current?.isAuto || screenRef.current !== "game") return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useFlarepoint.getState();
    const heroOf = () => { const t = tryRef.current; return t ? skinById(t).hero : useFlarepoint.getState().hero; };
    const s = new FlSession(host.current, {
      stage: st.stage, title: true,
      hero: heroOf,
      skin: () => tryRef.current ?? useFlarepoint.getState().wear[heroOf()] ?? heroOf(),
      gun: () => useFlarepoint.getState().gun,
      assist: (n) => assistFor(n),
      sens: () => useFlarepoint.getState().sens,
      autoFire: () => touch && useFlarepoint.getState().autoFire,
      aimAssist: () => touch && useFlarepoint.getState().aimAssist,
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onPop: (p) => setPops((l) => [...l.slice(-2), p]),
      onFeed: (f) => setFeed((l) => [...l.slice(-3), f]),
      onHit: (head, kill, dmg) => {
        const el = marker.current;
        if (el) { el.style.setProperty("--mc", kill ? "#ff4a3a" : head ? GOLD : "#ffffff"); el.animate([{ opacity: 1, transform: "rotate(45deg) scale(1.25)" }, { opacity: 0, transform: "rotate(45deg) scale(1)" }], { duration: kill ? 420 : 220, easing: "ease-out" }); }
        const d = dmgRef.current;
        if (d) {
          const n = document.createElement("span");
          n.textContent = String(dmg); n.className = "fp-dmg"; n.style.color = head ? GOLD : "#ffffff";
          n.style.left = `${(Math.random() - 0.5) * 50}px`;
          d.appendChild(n); window.setTimeout(() => n.remove(), 650);
        }
      },
      onHurt: (ang) => setHurts((l) => [...l.slice(-2), { ang, id: Date.now() + Math.random() }]),
      onBars: (k) => { const h = `${Math.round(k * 7)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, coins, kills) => {
        if (sess.current?.isAuto) return;
        useFlarepoint.getState().cleared(def.n, coins, kills, def.mode === "boss");
        useProfile.getState().earnCoins(Math.round(coins / 4));
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: (def, coins) => { if (!sess.current?.isAuto) useFlarepoint.getState().failed(def.n, coins); },
      onStageStart: (def) => {
        setTip(null); setPops([]); setFeed([]); setHurts([]);
        if (sess.current?.isAuto) return;
        showTip(`m:${def.mode}`, { icon: MODE_ICON[def.mode], text: MODE_TIP[def.mode] }, 6500);
      },
      onTip: (key) => { const t = TIPS[key]; if (t) showTip(key, t, key === "move" ? 900 : 200); },
      onFlash: (kind) => {
        if (kind === "win" || kind === "white") { white.current?.animate([{ opacity: 0 }, { opacity: 0.5 }, { opacity: 0 }], { duration: 700, easing: "ease-out" }); return; }
        flash.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: "ease-out" });
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready, showTip, touch]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 7500); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { if (!pops.length) return; const t = window.setTimeout(() => setPops((l) => l.slice(1)), 1500); return () => window.clearTimeout(t); }, [pops]);
  useEffect(() => { if (!feed.length) return; const t = window.setTimeout(() => setFeed((l) => l.slice(1)), 4500); return () => window.clearTimeout(t); }, [feed]);
  useEffect(() => { if (!hurts.length) return; const t = window.setTimeout(() => setHurts((l) => l.slice(1)), 900); return () => window.clearTimeout(t); }, [hurts]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); if (paused && document.pointerLockElement) document.exitPointerLock(); }, [paused]);
  // the title screen: the live hero wears what you pick (or the skin you're trying on)
  useEffect(() => { sess.current?.setLoadout(); }, [trying, save.hero, save.wear]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    if (document.pointerLockElement) document.exitPointerLock();
    s.load(useFlarepoint.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setPops([]); setFeed([]); setFireOn(false);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(flSound("select"), { gain: 0.6 });
    if (touch) void goLandscape().catch(() => undefined);
    const st = useFlarepoint.getState();
    st.started();
    setSheet(""); setTrying(null);
    setScreen("game");
    s.start(st.stage);
  }, [touch, goLandscape]);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; audio.play(flSound("select"), { gain: 0.6 }); s.start(s.def.n); } },
      { id: "title", label: "Heroes & title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- touch: left part moves (a floating stick), the rest looks
  const R = 56;
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game") return;
    const s = sess.current; if (!s) return;
    if (e.pointerType === "mouse") {
      // the mouse: click to lock it to the game (then it looks); left button fires, right button scopes
      const el = host.current;
      if (el && document.pointerLockElement !== el) { try { void (el.requestPointerLock as () => Promise<void> | void)?.call(el); } catch { /* not here: drag to look */ } }
      if (e.button === 0) { s.fire(true); setFireOn(true); } else if (e.button === 2) s.ads(true);
      lookP.current = { lx: e.clientX, ly: e.clientY, id: e.pointerId };
      return;
    }
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ }
    const left = e.clientX < window.innerWidth * (window.innerWidth > window.innerHeight ? 0.42 : 0.5);
    if (left && !moveP.current) { moveP.current = { x0: e.clientX, y0: e.clientY, id: e.pointerId }; setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); }
    else if (!lookP.current) lookP.current = { lx: e.clientX, ly: e.clientY, id: e.pointerId };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = sess.current; if (!s) return;
    if (e.pointerType === "mouse") {
      if (document.pointerLockElement === host.current) s.look(e.movementX, e.movementY, true);
      else if (e.buttons) { const L = lookP.current; if (L) { s.look(e.clientX - L.lx, e.clientY - L.ly, true); L.lx = e.clientX; L.ly = e.clientY; } }
      return;
    }
    const m = moveP.current;
    if (m && m.id === e.pointerId) {
      let dx = e.clientX - m.x0, dy = e.clientY - m.y0;
      const l = Math.hypot(dx, dy);
      if (l > R * 1.25) { const k = (l - R * 1.25) / l; m.x0 += dx * k; m.y0 += dy * k; dx = e.clientX - m.x0; dy = e.clientY - m.y0; }
      const k = Math.min(1, Math.hypot(dx, dy) / R), ang = Math.atan2(dy, dx);
      s.stick(Math.cos(ang) * k, -Math.sin(ang) * k);
      setStick({ x: m.x0, y: m.y0, dx: Math.cos(ang) * Math.min(R, Math.hypot(dx, dy)), dy: Math.sin(ang) * Math.min(R, Math.hypot(dx, dy)) });
      return;
    }
    const L = lookP.current;
    if (L && L.id === e.pointerId) { s.look(e.clientX - L.lx, e.clientY - L.ly); L.lx = e.clientX; L.ly = e.clientY; }
  };
  const onUp = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") { if (e.button === 0) { sess.current?.fire(false); setFireOn(false); } else if (e.button === 2) sess.current?.ads(false); lookP.current = null; return; }
    if (moveP.current?.id === e.pointerId) { moveP.current = null; sess.current?.stick(0, 0); setStick(null); }
    if (lookP.current?.id === e.pointerId) lookP.current = null;
  };
  // the FIRE button: hold to shoot, and drag on it to aim at the same time
  const fireDown = (e: React.PointerEvent) => {
    e.stopPropagation(); e.preventDefault();
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ }
    fireP.current = { lx: e.clientX, ly: e.clientY, id: e.pointerId };
    sess.current?.fire(true); setFireOn(true);
  };
  const fireMove = (e: React.PointerEvent) => { const f = fireP.current; if (!f || f.id !== e.pointerId) return; e.stopPropagation(); sess.current?.look(e.clientX - f.lx, e.clientY - f.ly); f.lx = e.clientX; f.ly = e.clientY; };
  const fireUp = (e: React.PointerEvent) => { if (fireP.current?.id !== e.pointerId) return; e.stopPropagation(); fireP.current = null; sess.current?.fire(false); setFireOn(false); };
  const tapBtn = (e: React.PointerEvent, f: (s: FlSession) => void) => { e.stopPropagation(); e.preventDefault(); const s = sess.current; if (s) f(s); try { navigator.vibrate?.(8); } catch { /* ok */ } };

  // ---------------------------------------------------------------- keys and the mouse
  useEffect(() => {
    const held = new Set<string>();
    const apply = () => { const l = held.has("l"), r = held.has("r"), u = held.has("u"), d = held.has("d"); sess.current?.keys(l && !r ? -1 : r && !l ? 1 : 0, u && !d ? 1 : d && !u ? -1 : 0); };
    const map = (k: string) => (k === "ArrowLeft" || k === "a" || k === "A" ? "l" : k === "ArrowRight" || k === "d" || k === "D" ? "r" : k === "ArrowUp" || k === "w" || k === "W" ? "u" : k === "ArrowDown" || k === "s" || k === "S" ? "d" : "");
    const kd = (e: KeyboardEvent) => {
      if (screenRef.current !== "game") return;
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      const s = sess.current; if (!s) return;
      const k = e.key.toLowerCase();
      if (e.key === " " || e.code === "Space") { e.preventDefault(); e.stopPropagation(); if (!e.repeat) s.jump(); return; }
      if (!e.repeat) {
        if (k === "q") { s.power("q"); return; }
        if (k === "e") { s.power("e"); return; }
        if (k === "r") { s.reload(); return; }
        if (k === "x" || k === "1" || k === "2") { s.swap(); return; }
        if (k === "f") { s.flip(); return; }
        if (k === "shift" || k === "z") { s.ads(); return; }
      }
      const m = map(e.key); if (!m) return; e.preventDefault(); held.add(m); apply();
    };
    const ku = (e: KeyboardEvent) => { if (e.key === " ") { e.preventDefault(); e.stopPropagation(); return; } const m = map(e.key); if (!m) return; held.delete(m); apply(); };
    const blur = () => { held.clear(); apply(); sess.current?.fire(false); setFireOn(false); };
    const wheel = (e: WheelEvent) => { if (screenRef.current === "game" && document.pointerLockElement && Math.abs(e.deltaY) > 20) sess.current?.swap(); };
    const lock = () => setLocked(!!document.pointerLockElement);
    window.addEventListener("keydown", kd, true); window.addEventListener("keyup", ku, true); window.addEventListener("blur", blur);
    window.addEventListener("wheel", wheel, { passive: true }); document.addEventListener("pointerlockchange", lock);
    return () => { window.removeEventListener("keydown", kd, true); window.removeEventListener("keyup", ku, true); window.removeEventListener("blur", blur); window.removeEventListener("wheel", wheel); document.removeEventListener("pointerlockchange", lock); };
  }, []);

  const stageN = save.stage;
  const def = stageDef(stageN);
  const A = ARENAS[def.a];
  const playing = screen === "game" && hud;
  const acc = hud ? hud.acc : A.accent;
  const hiddenHud = hud ? hud.phase === "intro" || hud.phase === "clear" || hud.phase === "fail" : true;
  const heroNow = trying ? skinById(trying).hero : save.hero;
  const H = heroById(heroNow);
  const wearing = skinById(trying ?? save.wear[heroNow] ?? heroNow);
  const pick = (h: HeroId) => { audio.ensure(); audio.play(flSound("select"), { gain: 0.5 }); setTrying(null); useFlarepoint.getState().pickHero(h); };

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-[#1a2a5a] text-white" style={{ fontFamily: FONT }}>
      <div ref={host} className="absolute inset-0" style={{ cursor: screen === "game" && !touch ? (locked ? "none" : "crosshair") : undefined }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 60%, rgba(8,12,40,0.35) 100%)" }} />
      {playing && hud.alive && hud.hp < hud.maxHp * 0.3 && hud.phase === "play" && !hud.auto && (
        <div className="pointer-events-none absolute inset-0" style={{ boxShadow: "inset 0 0 110px rgba(255,30,50,0.55)", animation: "fpBeat 0.9s ease-in-out infinite" }} />
      )}
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0, boxShadow: "inset 0 0 120px rgba(255,30,40,0.7)" }} />
      <div ref={white} className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: 0 }} />
      {/* the sniper's scope */}
      {playing && hud.scope && hud.phase === "play" && (
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(circle at center, transparent 0, transparent min(38vw,38vh), rgba(4,6,14,0.97) calc(min(38vw,38vh) + 2px))" }}>
          <div className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-black/80" /><div className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-black/80" />
          <div className="absolute left-1/2 top-1/2 size-[6px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ff3a2a]" />
        </div>
      )}
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-[#060a1c]" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-[#060a1c]" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && !sheet && (
        <div className="fp-title absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(14px, env(safe-area-inset-top))", paddingBottom: "max(14px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(10,16,50,0.62) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 46%, rgba(8,12,40,0.86) 100%)" }}>
          <div className="fp-logo mt-11 flex flex-col items-center">
            <p className="text-[10px] font-bold tracking-[0.42em] text-white/90" style={{ textShadow: OUT }}>MOMOBLOBS</p>
            <Logo />
            <p className="mt-1.5 rounded-[6px] border-2 border-white/85 bg-[#ff4a2a] px-3 py-0.5 text-[11px] font-black italic tracking-[0.28em]" style={{ boxShadow: "0 3px 0 #8a1a0a" }}>HERO ARENA 3D</p>
          </div>
          <div className="fp-menu flex w-full max-w-[400px] flex-col items-center gap-2">
            {/* heroes */}
            <div className="grid w-full grid-cols-4 gap-1.5">
              {HEROES.map((h) => {
                const on = heroNow === h.id;
                return (
                  <button key={h.id} type="button" onClick={() => pick(h.id)} className="flex flex-col items-center rounded-[12px] border-2 px-0.5 pb-1 pt-1.5 transition active:scale-95" style={{ borderColor: on ? h.plate : "rgba(255,255,255,0.22)", background: on ? `linear-gradient(180deg, ${h.plate}55, rgba(16,26,58,0.75))` : "rgba(16,26,58,0.55)", boxShadow: on ? `0 0 16px ${h.plate}66` : undefined }}>
                    <HeroFace skin={skinById(save.wear[h.id] ?? h.id)} hero={h.id} size={46} />
                    <span className="mt-0.5 text-[13px] font-black leading-none" style={{ textShadow: OUT }}>{h.name}</span>
                    <span className="text-[9px] font-bold uppercase tracking-wider text-white/70">{h.role}</span>
                  </button>
                );
              })}
            </div>
            <div className={`w-full px-3 py-2 text-left ${PANEL}`} style={{ borderColor: `${H.plate}99` }}>
              <p className="fp-desc text-[11px] leading-snug text-white/90"><b style={{ color: H.plate }}>{H.q.icon} {H.q.name}</b> {H.q.desc.toLowerCase()} · <b style={{ color: H.plate }}>{H.e.icon} {H.e.name}</b> {H.e.desc.toLowerCase()}</p>
              <div className="mt-1.5 flex gap-1 overflow-x-auto pb-0.5">
                {PRIMARY.map((g) => {
                  const G = GUNS[g], open = G.unlock <= save.best, on = save.gun === g;
                  return (
                    <button key={g} type="button" disabled={!open} onClick={() => { audio.ensure(); audio.play(flSound("swap"), { gain: 0.5 }); useFlarepoint.getState().pickGun(g as GunId); }} className="shrink-0 rounded-[8px] border px-1.5 py-1 text-[10px] font-black leading-tight" style={{ borderColor: on ? GOLD : "rgba(255,255,255,0.25)", background: on ? "rgba(255,210,58,0.2)" : "rgba(255,255,255,0.06)", opacity: open ? 1 : 0.45 }}>
                      <span className="block text-[13px]">{open ? G.icon : "🔒"}</span>{G.name}<span className="block text-[8px] font-bold text-white/60">{open ? G.kind : `Stage ${G.unlock}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className={`w-full px-3 py-2 text-left ${PANEL}`} style={{ borderColor: `${A.accent}cc` }}>
              <p className="text-[10px] font-black tracking-[0.16em]" style={{ color: A.accent, textShadow: OUT }}>{def.remix ? "ENDLESS REMIX" : `ARENA ${def.a + 1} / ${ARENAS.length}`} · STAGE {stageN}</p>
              <p className="text-[19px] font-black leading-tight" style={{ fontFamily: DISPLAY, textShadow: OUT }}>{A.name}</p>
              <p className="mt-0.5 truncate text-[12px] font-semibold text-white/90">{MODE_ICON[def.mode]} {MODE_NAME[def.mode]}{def.mode === "boss" ? ` · ${bossName(def.boss)}` : ""} — {goalText(def)}</p>
              {def.mutators.length > 0 && <p className="truncate text-[11px] font-bold text-[#ffb03a]">{def.mutators.map((m) => MUT_NAME[m]).join(" · ")}</p>}
            </div>
            <button type="button" onClick={play} className="relative flex w-full items-center justify-center gap-3 rounded-[18px] border-[3px] border-white px-6 py-2.5 transition active:translate-y-[3px] active:scale-[0.99]" style={{ background: "linear-gradient(180deg, #ffd04a, #ff7a1a)", boxShadow: "0 6px 0 #a83a00, 0 10px 24px rgba(0,0,0,0.3)" }}>
              <Play className="size-8 fill-[#4a1400] text-[#4a1400]" />
              <span className="text-left leading-tight text-[#4a1400]">
                <span className="block text-[30px] font-black italic leading-none tracking-wide" style={{ fontFamily: DISPLAY }}>{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[12px] font-bold text-[#4a1400]/80">Stage {stageN} · {H.name} · {GUNS[save.gun].name}{save.failStage === stageN && save.fails > 1 ? " · a little easier" : ""}</span>
              </span>
            </button>
            <div className="flex w-full gap-2">
              <button type="button" onClick={() => { audio.ensure(); audio.play(flSound("tap"), { gain: 0.5 }); setSheet("skins"); }} className={`flex flex-1 items-center justify-center gap-2 px-3 py-1.5 text-[14px] font-black tracking-wide ${PANEL}`} style={{ textShadow: OUT }}>
                <HeroFace skin={wearing} hero={heroNow} size={28} /> SKINS
              </button>
              <div className={`flex flex-1 flex-col items-center justify-center px-3 py-1 text-[11px] ${PANEL}`}>
                <span className="flex items-center gap-1 font-black text-[#ffe066]" style={{ textShadow: OUT }}><Coin size={13} /> {save.coins.toLocaleString("en-US")} coins</span>
                <span className="font-semibold text-white/85">Best stage {save.best} · {save.kills.toLocaleString("en-US")} takedowns</span>
              </div>
              <button type="button" aria-label="Settings" onClick={() => { audio.ensure(); audio.play(flSound("tap"), { gain: 0.5 }); setSheet("settings"); }} className={`grid w-12 shrink-0 place-items-center ${PANEL}`}><Settings2 className="size-5" /></button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- the skin shop (the live hero wears what you tap) */}
      {screen === "title" && sheet === "skins" && (
        <div className="absolute inset-x-0 bottom-0 flex max-h-[64%] flex-col rounded-t-[22px] border-t-2 border-white/60 bg-[#0e1838]/90 px-3 pt-3 backdrop-blur-md" style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <div>
              <p className="text-[22px] font-black italic leading-none tracking-wide" style={{ fontFamily: DISPLAY, textShadow: OUT }}>SKINS</p>
              <p className="text-[11px] text-white/75">{wearing.name} · {heroById(wearing.hero).role}</p>
            </div>
            <p className="flex items-center gap-1 text-[15px] font-black text-[#ffe066]"><Coin size={16} /> {save.coins.toLocaleString("en-US")}</p>
          </div>
          <div className="grid flex-1 grid-cols-3 content-start gap-2 overflow-y-auto pb-2 sm:grid-cols-4">
            {SKINS.map((k) => {
              const own = save.owned.includes(k.id), on = save.wear[k.hero] === k.id && save.hero === k.hero, look = wearing.id === k.id, can = save.coins >= k.cost;
              return (
                <button key={k.id} type="button" onClick={() => {
                  audio.ensure();
                  if (own) { useFlarepoint.getState().wearSkin(k.hero, k.id); setTrying(null); audio.play(flSound("select"), { gain: 0.5 }); }
                  else if (look && trying === k.id && useFlarepoint.getState().buy(k.id, k.cost)) { useFlarepoint.getState().wearSkin(k.hero, k.id); setTrying(null); audio.play(flSound("buy"), { gain: 0.6 }); }
                  else { setTrying(k.id); audio.play(flSound("tap"), { gain: 0.4 }); }
                }} className="flex flex-col items-center gap-0.5 rounded-[12px] border-2 px-1 py-2 transition active:scale-95" style={{ borderColor: on ? GOLD : look ? "#ffffff" : "rgba(255,255,255,0.22)", background: on ? "rgba(255,210,58,0.16)" : "rgba(255,255,255,0.06)" }}>
                  <HeroFace skin={k} hero={k.hero} size={48} />
                  <span className="text-[11px] font-black leading-tight">{k.name}</span>
                  <span className="text-[10px] font-bold" style={{ color: on ? GOLD : own ? "#ffffffaa" : look ? (can ? "#7aff9a" : "#ff9a9a") : can ? "#ffe066" : "#ffffff66" }}>
                    {on ? "WEARING" : own ? "TAP TO WEAR" : look && can ? "TAP TO BUY" : <span className="inline-flex items-center gap-0.5"><Coin size={10} /> {k.cost.toLocaleString("en-US")}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-2 text-center text-[11px] text-white/70">Tap a skin to try it on. Coins come from matches — Warden fights pay the most.</p>
          <button type="button" onClick={() => { audio.play(flSound("tap"), { gain: 0.5 }); setSheet(""); setTrying(null); }} className="w-full rounded-[14px] border-2 border-white py-2.5 text-[18px] font-black italic tracking-wide text-[#4a1400]" style={{ background: "linear-gradient(180deg, #ffd04a, #ff7a1a)", boxShadow: "0 4px 0 #a83a00" }}>DONE</button>
        </div>
      )}
      {/* ---------------------------------------------------------------- settings */}
      {screen === "title" && sheet === "settings" && (
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-2.5 rounded-t-[22px] border-t-2 border-white/60 bg-[#0e1838]/92 px-4 pt-4 backdrop-blur-md" style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <p className="text-[22px] font-black italic leading-none tracking-wide" style={{ fontFamily: DISPLAY, textShadow: OUT }}>SETTINGS</p>
          <div className={`flex items-center justify-between px-3 py-2 ${PANEL}`}>
            <span className="text-[14px] font-bold">Look speed</span>
            <span className="flex items-center gap-2">
              <button type="button" className="grid size-9 place-items-center rounded-full border border-white/50 text-[20px] font-black" onClick={() => useFlarepoint.getState().set({ sens: Math.max(0.4, Math.round((save.sens - 0.1) * 10) / 10) })}>−</button>
              <span className="w-10 text-center text-[16px] font-black tabular-nums">{save.sens.toFixed(1)}</span>
              <button type="button" className="grid size-9 place-items-center rounded-full border border-white/50 text-[20px] font-black" onClick={() => useFlarepoint.getState().set({ sens: Math.min(2.5, Math.round((save.sens + 0.1) * 10) / 10) })}>+</button>
            </span>
          </div>
          <Toggle label="Auto-fire (touch)" sub="Shoots by itself when a rival is in your sights" on={save.autoFire} set={(v) => useFlarepoint.getState().set({ autoFire: v })} />
          <Toggle label="Aim assist (touch)" sub="Your sights drift a little towards nearby rivals" on={save.aimAssist} set={(v) => useFlarepoint.getState().set({ aimAssist: v })} />
          <p className="text-center text-[11px] text-white/65">Keyboard and mouse: WASD move · mouse looks · click fires · right-click scopes · Space jumps · Q / E powers · R reload · X swap · F card</p>
          <button type="button" onClick={() => { audio.play(flSound("tap"), { gain: 0.5 }); setSheet(""); }} className="w-full rounded-[14px] border-2 border-white py-2.5 text-[18px] font-black italic tracking-wide text-[#4a1400]" style={{ background: "linear-gradient(180deg, #ffd04a, #ff7a1a)", boxShadow: "0 4px 0 #a83a00" }}>DONE</button>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {playing && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col items-center gap-1 px-2 transition-opacity duration-500" style={{ paddingTop: "max(6px, env(safe-area-inset-top))", opacity: hiddenHud ? 0 : 1 }}>
            <ScoreBar hud={hud} />
            <p className="max-w-[92vw] truncate rounded-full bg-[#0a1030]/55 px-2.5 py-[2px] text-[10px] font-bold text-white/90">STAGE {hud.n} · {hud.modeIcon} {hud.modeName} · {hud.arena}{hud.remix ? " · REMIX" : ""}{hud.muts ? ` · ${hud.muts}` : ""}</p>
          </div>
          {/* kill feed */}
          <div className="pointer-events-none absolute right-2 flex flex-col items-end gap-[3px]" style={{ top: "max(76px, calc(env(safe-area-inset-top) + 70px))", opacity: hiddenHud ? 0 : 1 }}>
            {feed.map((f) => (
              <p key={f.id} className="flex items-center gap-1 rounded-[6px] px-1.5 py-[2px] text-[11px] font-bold" style={{ background: f.me ? "rgba(255,210,58,0.28)" : "rgba(8,12,36,0.55)", animation: "fpFeed 0.25s ease-out" }}>
                <span style={{ color: f.kc }}>{f.killer}</span><span className="text-white/80">{f.head ? "🎯" : "✖"}</span><span style={{ color: f.vc }}>{f.victim}</span>
              </p>
            ))}
          </div>
          {/* crosshair, hit marker and damage numbers */}
          {hud.phase === "play" && hud.alive && !hud.scope && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="relative size-[34px]">
                <span className="absolute left-1/2 top-0 h-[9px] w-[2px] -translate-x-1/2 rounded bg-white shadow-[0_0_2px_#000]" style={{ transform: `translate(-50%, ${hud.ads ? 5 : 0}px)` }} />
                <span className="absolute bottom-0 left-1/2 h-[9px] w-[2px] -translate-x-1/2 rounded bg-white shadow-[0_0_2px_#000]" style={{ transform: `translate(-50%, ${hud.ads ? -5 : 0}px)` }} />
                <span className="absolute left-0 top-1/2 h-[2px] w-[9px] -translate-y-1/2 rounded bg-white shadow-[0_0_2px_#000]" style={{ transform: `translate(${hud.ads ? 5 : 0}px, -50%)` }} />
                <span className="absolute right-0 top-1/2 h-[2px] w-[9px] -translate-y-1/2 rounded bg-white shadow-[0_0_2px_#000]" style={{ transform: `translate(${hud.ads ? -5 : 0}px, -50%)` }} />
                <span className="absolute left-1/2 top-1/2 size-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />
                <div ref={marker} className="fp-marker absolute inset-[3px]" style={{ opacity: 0 }} />
              </div>
            </div>
          )}
          <div ref={dmgRef} className="pointer-events-none absolute left-1/2 top-[calc(50%-34px)] h-0 w-0" />
          {hurts.map((h) => (
            <div key={h.id} className="pointer-events-none absolute left-1/2 top-1/2 size-[min(62vw,62vh)]" style={{ transform: `translate(-50%,-50%) rotate(${-h.ang}rad)`, animation: "fpHurt 0.9s ease-out forwards" }}>
              <div className="absolute left-1/2 top-0 h-[16px] w-[34%] -translate-x-1/2 rounded-[50%]" style={{ background: "radial-gradient(ellipse at 50% 0%, rgba(255,40,40,0.95), rgba(255,40,40,0) 70%)" }} />
            </div>
          ))}
          {/* the objective marker */}
          {hud.obj && hud.phase === "play" && <ObjMarker o={hud.obj} />}
          {/* pop-ups */}
          <div className="pointer-events-none absolute inset-x-0 top-[24%] flex flex-col items-center gap-1 px-4 text-center">
            {pops.map((p) => (
              <p key={p.id} className={`font-black italic tracking-wide ${p.big ? "text-[clamp(17px,4.6vw,26px)]" : "text-[clamp(13px,3.6vw,17px)]"}`} style={{ color: p.color, fontFamily: DISPLAY, textShadow: "0 3px 0 rgba(10,14,40,0.65), 0 0 3px rgba(10,14,40,0.95)", animation: "fpPop 1.5s ease-out forwards" }}>{p.text}</p>
            ))}
          </div>
          {/* taken down */}
          {!hud.alive && hud.phase === "play" && (
            <div className="pointer-events-none absolute inset-x-0 top-[58%] flex flex-col items-center text-center">
              <p className="text-[clamp(18px,5vw,28px)] font-black italic" style={{ fontFamily: DISPLAY, color: RIVAL, textShadow: OUT }}>TAKEN DOWN BY {hud.killer.toUpperCase()}</p>
              <p className="mt-1 rounded-full bg-[#0a1030]/70 px-3 py-0.5 text-[13px] font-black">Back in {hud.back}…</p>
            </div>
          )}
          {/* health, ammo, flare */}
          <div className={`fp-hp pointer-events-none absolute left-2 flex flex-col gap-1 transition-opacity duration-500 ${touch ? "touch" : ""}`} style={{ bottom: touch ? "max(8px, env(safe-area-inset-bottom))" : "max(14px, env(safe-area-inset-bottom))", opacity: hiddenHud || !hud.alive ? 0 : 1 }}>
            <div className={`flex items-center gap-2 px-2 py-1 ${PANEL}`}>
              <span className="text-[16px] font-black tabular-nums" style={{ color: hud.hp < hud.maxHp * 0.3 ? "#ff5a4a" : "#ffffff", textShadow: OUT }}>✚ {hud.hp}</span>
              <span className="relative inline-block h-[9px] w-[clamp(90px,24vw,170px)] overflow-hidden rounded-full bg-white/20">
                <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-200" style={{ width: `${(hud.hp / hud.maxHp) * 100}%`, background: hud.hp > hud.maxHp * 0.5 ? "linear-gradient(90deg,#3aff8a,#7affc0)" : hud.hp > hud.maxHp * 0.25 ? "#ffd23a" : "#ff4a3a" }} />
                {hud.shield > 0 && <span className="absolute inset-y-0 left-0 rounded-full bg-[#7ad8ff]/80" style={{ width: `${Math.min(100, (hud.shield / hud.maxHp) * 100)}%` }} />}
              </span>
              <span className="text-[14px] font-black tabular-nums" style={{ color: hud.mag === 0 ? "#ff5a4a" : "#ffffff", textShadow: OUT }}>{hud.reload > 0 ? "⟳" : `${hud.mag}`}<span className="text-[10px] text-white/60">/{hud.magMax}</span></span>
            </div>
            <div className="flex items-center gap-1 self-center">
              <span className="text-[9px] font-black tracking-wider text-[#ffb03a]" style={{ textShadow: OUT }}>FLARE</span>
              {[0, 1, 2].map((i) => (
                <span key={i} className="relative inline-block h-[6px] w-[34px] overflow-hidden rounded-full bg-white/20">
                  <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${i < hud.marks ? 100 : i === hud.marks ? hud.flare * 100 : 0}%`, background: "linear-gradient(90deg,#ff7a1a,#ffd04a)" }} />
                </span>
              ))}
              {hud.cards.length > 0 && <span className="ml-1 text-[12px]">{hud.cards.join("")}</span>}
            </div>
          </div>
          {!touch && (
            <div className="pointer-events-none absolute right-3 flex flex-col items-end gap-1 text-right transition-opacity" style={{ bottom: "max(14px, env(safe-area-inset-bottom))", opacity: hiddenHud || !hud.alive ? 0 : 1 }}>
              <p className="text-[12px] font-black" style={{ textShadow: OUT }}>{hud.gunIcon} {hud.gun}{hud.canSwap ? <span className="text-white/55"> · X: {hud.gun2}</span> : null}</p>
              <p className="flex gap-2 text-[12px] font-black" style={{ textShadow: OUT }}>
                <span style={{ opacity: hud.q >= 1 ? 1 : 0.5 }}>Q {hud.qIcon} {hud.q >= 1 ? hud.qName : `${Math.round(hud.q * 100)}%`}</span>
                <span style={{ opacity: hud.e >= 1 ? 1 : 0.5 }}>E {hud.eIcon} {hud.e >= 1 ? hud.eName : `${Math.round(hud.e * 100)}%`}</span>
                {hud.ready > 0 && <span className="text-[#ffd23a]" style={{ animation: "fpPulse 0.8s ease-in-out infinite" }}>F 🃏 CARD</span>}
              </p>
              {!locked && hud.phase === "play" && <p className="rounded-full bg-[#0a1030]/70 px-2 py-0.5 text-[11px] font-bold text-white/85">Click the game to aim with the mouse</p>}
            </div>
          )}
          {/* touch buttons */}
          {touch && (
            <div className="pointer-events-none absolute inset-0 transition-opacity duration-500" style={{ opacity: hiddenHud || !hud.alive ? 0 : 1 }}>
              <div className={`fp-btn fire ${fireOn ? "on" : ""}`} style={{ right: "max(18px, env(safe-area-inset-right))", bottom: "max(22px, env(safe-area-inset-bottom))" }} onPointerDown={fireDown} onPointerMove={fireMove} onPointerUp={fireUp} onPointerCancel={fireUp} onContextMenu={(e) => e.preventDefault()}>
                <span className="ic">{hud.gunIcon}</span>{hud.reload > 0 ? "···" : "FIRE"}
              </div>
              <div className={`fp-btn ${hud.ads ? "on2" : ""}`} style={{ right: "max(120px, calc(env(safe-area-inset-right) + 102px))", bottom: "max(92px, calc(env(safe-area-inset-bottom) + 72px))", width: 56, height: 56 }} onPointerDown={(e) => tapBtn(e, (s) => s.ads())}><span className="ic" style={{ fontSize: 17 }}>◎</span>{hud.sniper ? "SCOPE" : "AIM"}</div>
              <div className="fp-btn" style={{ right: "max(124px, calc(env(safe-area-inset-right) + 106px))", bottom: "max(16px, env(safe-area-inset-bottom))", width: 60, height: 60 }} onPointerDown={(e) => tapBtn(e, (s) => s.jump())}><span className="ic">⤒</span>JUMP</div>
              <div className={`fp-btn pow ${hud.q >= 1 ? "ready" : ""}`} style={{ right: "max(20px, env(safe-area-inset-right))", bottom: "max(136px, calc(env(safe-area-inset-bottom) + 116px))", ["--p" as string]: hud.q, ["--rc" as string]: "#ffb03a" } as React.CSSProperties} onPointerDown={(e) => tapBtn(e, (s) => s.power("q"))}><i className="ring" /><span className="ic">{hud.qIcon}</span>{hud.qName.split(" ")[0].toUpperCase()}</div>
              <div className={`fp-btn pow ${hud.e >= 1 ? "ready" : ""}`} style={{ right: "max(86px, calc(env(safe-area-inset-right) + 68px))", bottom: "max(160px, calc(env(safe-area-inset-bottom) + 140px))", ["--p" as string]: hud.e, ["--rc" as string]: "#3ae0ff" } as React.CSSProperties} onPointerDown={(e) => tapBtn(e, (s) => s.power("e"))}><i className="ring" /><span className="ic">{hud.eIcon}</span>{hud.eName.split(" ")[0].toUpperCase()}</div>
              <div className="fp-btn small" style={{ right: "max(190px, calc(env(safe-area-inset-right) + 172px))", bottom: "max(20px, env(safe-area-inset-bottom))" }} onPointerDown={(e) => tapBtn(e, (s) => s.reload())}><span className="ic" style={{ fontSize: 14 }}>⟳</span>RELOAD</div>
              {hud.canSwap && <div className="fp-btn small" style={{ right: "max(186px, calc(env(safe-area-inset-right) + 168px))", bottom: "max(80px, calc(env(safe-area-inset-bottom) + 60px))" }} onPointerDown={(e) => tapBtn(e, (s) => s.swap())}><span className="ic" style={{ fontSize: 14 }}>⇄</span>SWAP</div>}
              {hud.ready > 0 && <div className="fp-btn card" style={{ right: "max(22px, env(safe-area-inset-right))", bottom: "max(206px, calc(env(safe-area-inset-bottom) + 186px))" }} onPointerDown={(e) => tapBtn(e, (s) => s.flip())}><span className="ic">🃏</span>CARD</div>}
            </div>
          )}
          {stick && hud.phase === "play" && (
            <div className="pointer-events-none absolute" style={{ left: stick.x - R, top: stick.y - R, width: R * 2, height: R * 2 }}>
              <div className="absolute inset-0 rounded-full border-[3px] border-white/50 bg-white/[0.1]" />
              <div className="absolute size-[48px] rounded-full border-2 border-white bg-white/80" style={{ left: R - 24 + stick.dx, top: R - 24 + stick.dy, boxShadow: "0 3px 8px rgba(0,0,0,0.25)" }} />
            </div>
          )}
          {touch && !stick && hud.phase === "play" && hud.n <= 2 && !hud.auto && (
            <div className="pointer-events-none absolute flex flex-col items-center text-center" style={{ left: "8%", bottom: "max(70px, calc(env(safe-area-inset-bottom) + 60px))", opacity: 0.75 }}>
              <div className="grid size-[88px] place-items-center rounded-full border-[3px] border-dashed border-white/70 text-[12px] font-black text-white" style={{ textShadow: OUT, animation: "fpPulse 1.6s ease-in-out infinite" }}>MOVE</div>
            </div>
          )}
          {tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-5" style={{ top: "max(132px, calc(env(safe-area-inset-top) + 126px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3 py-2 text-[12px] font-semibold leading-snug ${PANEL}`} style={{ borderColor: `${acc}cc`, background: "rgba(10,16,50,0.8)" }}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "20%" : banner.kind === "info" ? "max(120px, 22%)" : "16%", animation: `fpBanner ${banner.dur}s ease-out forwards` }}>
          <div className={`relative w-full overflow-hidden rounded-[14px] border-[3px] ${banner.kind === "info" ? "max-w-xs px-5 py-2" : "max-w-md px-6 py-3"}`} style={{ background: "linear-gradient(180deg, rgba(20,28,70,0.94), rgba(8,12,40,0.9))", borderColor: banner.color, boxShadow: `0 6px 0 rgba(6,8,30,0.5), 0 0 30px ${banner.color}66`, transform: "skewX(-6deg)" }}>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.22), transparent)", animation: "fpSweep 1.3s ease-out 1" }} />
            <p className={`relative font-black italic leading-[0.95] tracking-wide ${banner.kind === "info" ? "text-[clamp(20px,5.6vw,28px)]" : "text-[clamp(26px,8vw,46px)]"}`} style={{ fontFamily: DISPLAY, color: "#ffffff", textShadow: `0 3px 0 ${banner.color}, 0 5px 0 rgba(6,8,30,0.6)`, animation: banner.kind === "fail" ? "fpShake 0.3s steps(3) 3" : undefined }}>{banner.title}</p>
            {banner.sub2 && <p className={`relative mt-1.5 font-black ${banner.kind === "info" ? "text-[12px]" : "text-[13px]"}`} style={{ color: banner.color }}>{banner.sub2}</p>}
            {banner.sub && <p className={`relative mt-0.5 font-semibold text-white ${banner.kind === "info" ? "text-[11px]" : "text-[13px]"}`}>{banner.sub}</p>}
          </div>
        </div>
      )}
      <style>{`@keyframes fpBanner { 0% { opacity: 0; transform: translateY(-24px) scale(0.9); } 8% { opacity: 1; transform: translateY(3px) scale(1.04); } 14% { transform: translateY(0) scale(1); } 86% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; transform: translateY(-16px); } }
@keyframes fpPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes fpBeat { 0%, 100% { opacity: 0.65; } 50% { opacity: 1; } }
@keyframes fpPop { 0% { opacity: 0; transform: translateY(14px) scale(0.6); } 14% { opacity: 1; transform: translateY(0) scale(1.1); } 24% { transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-26px); } }
@keyframes fpSweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(320%); } }
@keyframes fpShake { 0% { transform: translateX(-4px); } 50% { transform: translateX(4px); } 100% { transform: translateX(0); } }
@keyframes fpFeed { 0% { opacity: 0; transform: translateX(20px); } 100% { opacity: 1; transform: translateX(0); } }
@keyframes fpHurt { 0% { opacity: 1; } 100% { opacity: 0; } }
@keyframes fpDmg { 0% { opacity: 1; transform: translate(-50%, 0) scale(1.2); } 100% { opacity: 0; transform: translate(-50%, -30px) scale(0.9); } }
@keyframes fpFlame { 0%, 100% { filter: brightness(1); } 50% { filter: brightness(1.18); } }
.fp-dmg { position: absolute; font: 900 15px ${DISPLAY}; text-shadow: 0 2px 0 rgba(0,0,0,0.6); animation: fpDmg 0.65s ease-out forwards; white-space: nowrap; }
.fp-marker::before, .fp-marker::after { content: ""; position: absolute; left: 50%; top: 50%; width: 22px; height: 3px; background: var(--mc, #fff); transform: translate(-50%, -50%); box-shadow: 0 0 2px #000; }
.fp-marker::after { width: 3px; height: 22px; }
.fp-marker { transform: rotate(45deg); }
.fp-btn { position: absolute; pointer-events: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; border-radius: 9999px; border: 2.5px solid rgba(255,255,255,0.8); background: radial-gradient(circle at 50% 35%, rgba(70,90,150,0.62), rgba(14,20,50,0.62)); color: #fff; font: 900 10px ${FONT}; letter-spacing: 0.06em; touch-action: none; user-select: none; -webkit-user-select: none; transition: transform 0.08s; }
.fp-btn:active { transform: scale(0.9); }
.fp-btn .ic { font-size: 21px; line-height: 1; margin-bottom: 1px; }
.fp-btn.fire { width: 92px; height: 92px; font-size: 13px; border-color: #fff; background: radial-gradient(circle at 50% 35%, #ff8a4a, #d8361a); box-shadow: 0 5px 0 #7a1a0a, 0 8px 20px rgba(0,0,0,0.3); }
.fp-btn.fire .ic { font-size: 28px; }
.fp-btn.fire.on { transform: scale(0.93); background: radial-gradient(circle at 50% 35%, #ffb07a, #ff4a1a); }
.fp-btn.on2 { background: radial-gradient(circle at 50% 35%, #ffe07a, #c88a1a); border-color: #ffd23a; }
.fp-btn.small { width: 46px; height: 46px; font-size: 8px; }
.fp-btn.pow { width: 58px; height: 58px; font-size: 8.5px; opacity: 0.75; }
.fp-btn.pow.ready { opacity: 1; border-color: var(--rc); box-shadow: 0 0 14px var(--rc); }
.fp-btn.pow .ring { position: absolute; inset: -4px; border-radius: 9999px; background: conic-gradient(var(--rc) calc(var(--p) * 360deg), rgba(255,255,255,0.12) 0); -webkit-mask: radial-gradient(circle, transparent 62%, #000 64%); mask: radial-gradient(circle, transparent 62%, #000 64%); }
.fp-btn.card { width: 58px; height: 58px; background: radial-gradient(circle at 50% 35%, #ffe07a, #e88a1a); border-color: #fff; animation: fpPulse 0.8s ease-in-out infinite; color: #4a1400; }
.fp-hp.touch { left: 50%; transform: translateX(-50%); }
@media (orientation: portrait) { .fp-hp.touch { left: 8px; transform: none; bottom: auto !important; top: calc(max(6px, env(safe-area-inset-top)) + 64px); } }
@media (orientation: landscape) and (min-aspect-ratio: 13/10) { .fp-title { flex-direction: row; align-items: flex-end; justify-content: space-between; gap: 14px; background: linear-gradient(90deg, rgba(8,12,40,0) 38%, rgba(8,12,40,0.72) 100%), linear-gradient(180deg, rgba(10,16,50,0.5) 0%, rgba(0,0,0,0) 28%) !important; padding-top: max(52px, env(safe-area-inset-top)) !important; padding-left: max(18px, env(safe-area-inset-left)); padding-right: max(18px, env(safe-area-inset-right)); } .fp-logo { margin-top: 0; align-self: flex-start; } .fp-menu { max-width: 400px; max-height: 100%; overflow-y: auto; } }
@media (orientation: landscape) and (max-height: 560px) { .fp-logo { transform: scale(0.78); transform-origin: top left; } .fp-menu { gap: 6px; zoom: 0.8; } .fp-desc { display: none; } .fp-hp.touch { flex-direction: column-reverse; } }
@media (orientation: landscape) and (max-height: 420px) { .fp-menu { zoom: 0.74; } }`}</style>
    </div>
  );
}

/** a gold coin (drawn, so it shows the same everywhere) */
function Coin({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className="inline-block shrink-0">
      <circle cx={10} cy={10} r={9} fill="#ffd23a" stroke="#b8860b" strokeWidth={2} />
      <circle cx={10} cy={10} r={5.2} fill="none" stroke="#fff3a8" strokeWidth={1.6} />
    </svg>
  );
}
function Toggle({ label, sub, on, set }: { label: string; sub: string; on: boolean; set: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => { audio.play(flSound("tap"), { gain: 0.5 }); set(!on); }} className={`flex items-center justify-between gap-3 px-3 py-2 text-left ${PANEL}`}>
      <span><span className="block text-[14px] font-bold">{label}</span><span className="block text-[11px] text-white/65">{sub}</span></span>
      <span className="relative inline-block h-[26px] w-[46px] shrink-0 rounded-full transition" style={{ background: on ? "#3ad06a" : "rgba(255,255,255,0.22)" }}>
        <span className="absolute top-[3px] size-[20px] rounded-full bg-white transition-all" style={{ left: on ? 23 : 3 }} />
      </span>
    </button>
  );
}
/** the logo: a flame-bright word with a hard shadow */
function Logo() {
  return (
    <h1 className="mt-1 flex flex-col items-center leading-[0.86]" aria-label="Flarepoint Heroes" style={{ fontFamily: DISPLAY }}>
      <span className="block font-black italic tracking-tight" style={{ fontSize: "clamp(38px,12vw,76px)", background: "linear-gradient(180deg,#fff6c0 0%,#ffd04a 38%,#ff7a1a 72%,#e8361a 100%)", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", WebkitTextStroke: "2px #3a0e04", filter: "drop-shadow(0 4px 0 #3a0e04) drop-shadow(0 0 18px rgba(255,120,30,0.55))", animation: "fpFlame 2.4s ease-in-out infinite" }}>FLAREPOINT</span>
      <span className="block font-black italic tracking-[0.18em] text-white" style={{ fontSize: "clamp(22px,7vw,44px)", WebkitTextStroke: "1.5px #0e1838", filter: "drop-shadow(0 3px 0 #0e1838)" }}>HEROES</span>
    </h1>
  );
}
/** a hero's face: helmet, visor and shoulders in the skin's colours, with each hero's own touch */
function HeroFace({ skin, hero, size }: { skin: Skin; hero: HeroId; size: number }) {
  const H = heroById(hero);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className="shrink-0">
      <circle cx={50} cy={50} r={48} fill={`${skin.plate}33`} stroke={`${skin.plate}aa`} strokeWidth={3} />
      <path d="M12 100 Q14 70 50 68 Q86 70 88 100Z" fill={skin.suit} />
      <path d="M24 100 Q28 78 50 76 Q72 78 76 100Z" fill={skin.plate} />
      {hero === "sora" && <path d="M30 70 Q50 82 70 70 L74 78 Q50 92 26 78Z" fill={skin.visor} />}
      {hero === "rook" && <path d="M22 62 Q20 18 50 14 Q80 18 78 62 Q70 44 50 42 Q30 44 22 62Z" fill={skin.suit} />}
      <rect x={hero === "brix" ? 24 : 28} y={20} width={hero === "brix" ? 52 : 44} height={hero === "brix" ? 50 : 48} rx={hero === "nova" ? 20 : 15} fill={skin.plate} stroke="rgba(0,0,0,0.25)" strokeWidth={2} />
      <rect x={hero === "brix" ? 30 : 33} y={36} width={hero === "brix" ? 40 : 34} height={24} rx={9} fill={H.skin} />
      <rect x={hero === "brix" ? 28 : 31} y={36} width={hero === "brix" ? 44 : 38} height={11} rx={5.5} fill={skin.visor} />
      <rect x={hero === "brix" ? 32 : 35} y={38} width={10} height={3} rx={1.5} fill="rgba(255,255,255,0.65)" />
      <path d="M44 54 Q50 58 56 54" stroke="#2a1a1a" strokeWidth={2.6} fill="none" strokeLinecap="round" />
      {hero === "nova" && <><line x1={64} y1={22} x2={72} y2={8} stroke={skin.suit} strokeWidth={3} /><circle cx={72} cy={8} r={4.5} fill={skin.visor} /></>}
      {hero === "brix" && <rect x={42} y={14} width={16} height={10} rx={3} fill={skin.suit} />}
    </svg>
  );
}
function ScoreBar({ hud }: { hud: Hud }) {
  const t = hud.time, clock = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  const low = t <= 20 || hud.overtime;
  const mid = (
    <div className="flex min-w-[66px] flex-col items-center justify-center rounded-[8px] bg-[#0a1030]/80 px-2 py-0.5">
      <span className="text-[16px] font-black leading-none tabular-nums" style={{ color: low ? "#ff5a4a" : "#ffffff", animation: low ? "fpPulse 0.8s ease-in-out infinite" : undefined }}>{hud.overtime ? "OT " : ""}{clock}</span>
      <span className="text-[9px] font-bold text-white/70">{hud.modeIcon} {hud.target > 1 ? `TO ${hud.target}` : hud.modeName.toUpperCase()}</span>
    </div>
  );
  const team = (v: number, col: string, side: "l" | "r") => (
    <div className="flex min-w-[64px] flex-col items-center rounded-[8px] px-2 py-0.5" style={{ background: `${col}cc`, transform: `skewX(${side === "l" ? -8 : 8}deg)` }}>
      <span className="text-[20px] font-black leading-none tabular-nums" style={{ fontFamily: DISPLAY, textShadow: OUT }}>{v}</span>
      <span className="relative mt-0.5 inline-block h-[3px] w-[52px] overflow-hidden rounded-full bg-black/30"><span className="absolute inset-y-0 rounded-full bg-white" style={{ width: `${Math.min(100, (v / Math.max(1, hud.target)) * 100)}%`, [side === "l" ? "left" : "right"]: 0 }} /></span>
    </div>
  );
  if (hud.mode === "ffa" || hud.mode === "ladder") {
    return (
      <div className="flex items-stretch gap-1.5">
        <div className="flex min-w-[64px] flex-col items-center rounded-[8px] px-2 py-0.5" style={{ background: hud.place <= hud.places ? "#2aa860cc" : "#d8761acc" }}>
          <span className="text-[18px] font-black leading-none" style={{ fontFamily: DISPLAY, textShadow: OUT }}>{ordinal(hud.place)}</span>
          <span className="text-[9px] font-bold">NEED TOP {hud.places}</span>
        </div>
        {mid}
        <div className="flex min-w-[64px] flex-col items-center justify-center rounded-[8px] bg-[#0a1030]/80 px-2 py-0.5 text-[11px] font-black leading-tight">
          {hud.mode === "ladder" ? <><span>GUN {Math.min(hud.rung + 1, hud.rungs)}/{hud.rungs}</span><span className="text-[9px] text-white/70">{hud.rungK}/2 · TOP {hud.lead + 1}</span></> : <><span>✖ {hud.kills}</span><span className="text-[9px] text-white/70">LEADER {Math.max(hud.lead, hud.kills)}</span></>}
        </div>
      </div>
    );
  }
  if (hud.mode === "cart" || hud.mode === "hold") {
    return (
      <div className="flex items-stretch gap-1.5">
        {mid}
        <div className="flex w-[clamp(140px,40vw,260px)] flex-col justify-center rounded-[8px] bg-[#0a1030]/80 px-2 py-1">
          <span className="text-[10px] font-black" style={{ color: hud.cartState === "contest" ? "#ffd23a" : hud.mode === "cart" ? ALLY : RIVAL }}>🛒 {hud.mode === "cart" ? "YOUR CART" : "THEIR CART"} · {hud.cartState === "move" ? "MOVING" : hud.cartState === "contest" ? "CONTESTED" : hud.cartState === "back" ? "ROLLING BACK" : "STOPPED"}</span>
          <span className="relative mt-1 inline-block h-[7px] w-full overflow-hidden rounded-full bg-white/20"><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${hud.cart * 100}%`, background: hud.mode === "cart" ? ALLY : RIVAL }} /></span>
        </div>
      </div>
    );
  }
  if (hud.mode === "boss") {
    return (
      <div className="flex items-stretch gap-1.5">
        {mid}
        <div className="flex w-[clamp(150px,46vw,300px)] flex-col justify-center rounded-[8px] bg-[#0a1030]/80 px-2 py-1">
          <span className="text-[10px] font-black text-[#ffb03a]">🤖 {hud.bossName.toUpperCase()} · PHASE {hud.bossPhase}</span>
          <span className="relative mt-1 inline-block h-[8px] w-full overflow-hidden rounded-full bg-white/20"><span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-200" style={{ width: `${hud.boss * 100}%`, background: "linear-gradient(90deg,#ff3a2a,#ffb03a)" }} /></span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-stretch gap-1.5">
      {team(hud.us, ALLY, "l")}
      {mid}
      {team(hud.them, RIVAL, "r")}
      {hud.mode === "point" && <span className="self-center rounded-full px-1.5 py-0.5 text-[10px] font-black" style={{ background: hud.zone === 1 ? ALLY : hud.zone === -1 ? RIVAL : hud.zone === 2 ? "#d8a01a" : "rgba(10,16,48,0.7)" }}>🔥{hud.zone === 1 ? " OURS" : hud.zone === -1 ? " THEIRS" : hud.zone === 2 ? " ⚔️" : ""}</span>}
      {hud.mode === "relic" && hud.carry > 0 && <span className="self-center rounded-full bg-[#0a1030]/80 px-1.5 py-0.5 text-[10px] font-black">💎×{hud.carry}</span>}
    </div>
  );
}
/** what you're fighting for: an icon over it on screen, or pinned to the edge pointing at it */
function ObjMarker({ o }: { o: NonNullable<Hud["obj"]> }) {
  let x = o.x, y = o.y;
  const off = !o.front || x < 0.06 || x > 0.94 || y < 0.12 || y > 0.86;
  if (!o.front) { x = 1 - x; y = 0.86; }
  x = Math.min(0.94, Math.max(0.06, x)); y = Math.min(0.86, Math.max(0.14, y));
  return (
    <div className="pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ left: `${x * 100}%`, top: `${y * 100}%`, opacity: 0.92 }}>
      <span className="grid size-[30px] place-items-center rounded-full border-2 text-[15px]" style={{ borderColor: o.col, background: "rgba(10,16,48,0.6)", boxShadow: `0 0 10px ${o.col}` }}>{o.icon}</span>
      <span className="mt-0.5 text-[10px] font-black" style={{ color: o.col, textShadow: OUT }}>{off ? "◀ " : ""}{o.d}m</span>
    </div>
  );
}
