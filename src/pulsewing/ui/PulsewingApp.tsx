"use client";
// Pulsewing GP — the app shell, made for phones first: a title screen over a live race (a bot flies the circuit behind
// it) with RACE / CONTINUE and the garage, then the race HUD: your place (or points, the clock, the knockout timer,
// the meltdown behind you, the Titan's core), the lap and a progress line with every ship's dot, your hull bars, a
// speedometer, two barrel-roll buttons and a big BOOST button ringed by its three energy cells. Drag anywhere to steer;
// flick left or right to roll, flick up to boost (or use the buttons, or A / D, Q / E, Space). Banners name each stage
// as it starts by itself; screen effects for hits, boosts, perfect rolls, lightning and the climb into the sky
// between stages.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { SKINS, type Skin } from "../ships";
import { assistFor, usePulsewing, usePulsewingHydrated } from "../save";
import { PW_SFX, PwSession, pwSound, type Banner, type Hud } from "../session";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, goalText, stageDef, worldLabel } from "../stages";
import { DESIGNED, WORLDS } from "../worlds";

const FONT = `"Segoe UI", "SF Pro Display", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`;
const PANEL = "rounded-[14px] border border-white/15 bg-[#060a14]/60 backdrop-blur-[3px]";
const glow = (c: string, k = 1) => `0 0 ${6 * k}px ${c}, 0 0 ${16 * k}px ${c}`;
const CUT = "polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%)";
const TIPS: Record<string, { icon: string; text: string }> = {
  boost: { icon: "⚡", text: "Energy cell charged! Tap BOOST (or flick up) to spend one for a burst of speed." },
  slip: { icon: "〰️", text: "Slipstream! Flying right behind a rival fills your energy faster." },
  roll: { icon: "🌀", text: "Barrel roll: a quick side dash. While spinning you pass through lasers and mines, and roll into rivals to knock them away." },
  hull: { icon: "🛡️", text: "Every crash costs a hull bar. Lose them all and the stage restarts. Fly through the green rings to repair (up to 5)." },
  strip: { icon: "💠", text: "Energy strip! Fly along it to charge up quickly." },
  titan: { icon: "🐉", text: "Titan: dodge its lasers, rocks and mines. When its core drops to the track and glows gold, BOOST into it." },
};

/** a hover-jet seen from above, in its livery (garage and title) */
function ShipIcon({ skin, size = 64 }: { skin: Skin; size?: number }) {
  const c = skin.col, c2 = skin.col2, g = skin.glow;
  const body: Record<Skin["hull"], string> = {
    falcon: "M50 4 L60 40 L92 62 L92 70 L60 64 L56 82 L44 82 L40 64 L8 70 L8 62 L40 40 Z",
    manta: "M50 6 L66 38 L96 66 L94 74 L62 66 L54 84 L46 84 L38 66 L6 74 L4 66 L34 38 Z",
    striker: "M50 2 L57 46 L84 58 L84 66 L58 66 L56 86 L44 86 L42 66 L16 66 L16 58 L43 46 Z",
    vortex: "M50 8 L62 30 L88 46 L80 76 L58 70 L50 88 L42 70 L20 76 L12 46 L38 30 Z",
    raptor: "M50 2 L58 34 L96 54 L90 62 L62 58 L58 86 L42 86 L38 58 L10 62 L4 54 L42 34 Z",
    comet: "M50 4 C62 20 66 40 78 56 L88 74 L60 70 L54 86 L46 86 L40 70 L12 74 L22 56 C34 40 38 20 50 4 Z",
  };
  return (
    <svg width={size} height={size} viewBox="0 0 100 92" aria-hidden style={{ filter: `drop-shadow(0 0 4px ${g})` }}>
      <path d={body[skin.hull]} fill={c} stroke={c2} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M50 14 L55 36 L50 44 L45 36 Z" fill="#0b1020" stroke={c2} strokeWidth={1.5} />
      <ellipse cx={43} cy={84} rx={4} ry={5} fill={g} /><ellipse cx={57} cy={84} rx={4} ry={5} fill={g} />
      <line x1={50} y1={48} x2={50} y2={76} stroke={c2} strokeWidth={2} />
    </svg>
  );
}

export default function PulsewingApp(props: { slug: string; title: string }) {
  void props;
  const ready = usePulsewingHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = usePulsewing();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [garage, setGarage] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [hint, setHint] = useState(false);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const sess = useRef<PwSession | null>(null);
  const drag = useRef<{ x: number; y: number; t: number; x0: number; id: number; done: boolean } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Fuelling the hover-jets");
    void audio.preload(PW_SFX.map(pwSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = usePulsewing.getState();
    if (st.tips.includes(key) || sess.current?.isAuto || screenRef.current !== "game") return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = usePulsewing.getState();
    const s = new PwSession(host.current, {
      stage: st.stage, title: true,
      skin: () => SKINS.find((k) => k.id === usePulsewing.getState().skin) ?? SKINS[0],
      assist: (n) => assistFor(n),
      hull: () => usePulsewing.getState().hull,
      onHull: (n) => { if (!sess.current?.isAuto) usePulsewing.getState().setHull(n); },
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onBars: (k) => { const h = `${Math.round(k * 7)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, credits, knocks, perfects) => {
        if (sess.current?.isAuto) return;
        usePulsewing.getState().cleared(def.n, credits, knocks, perfects, def.type === "titan");
        useProfile.getState().earnCoins(Math.round(credits / 4));
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: (def, credits) => { if (!sess.current?.isAuto) usePulsewing.getState().failed(def.n, credits); },
      onStageStart: (def) => {
        setTip(null);
        if (sess.current?.isAuto) return;
        if (def.n === 1) setHint(true);
        showTip(`t:${def.type}`, TYPE_TIP[def.type], 5600);
      },
      onTip: (key) => { const t = TIPS[key]; if (t) showTip(key, t, 300); },
      onFlash: (kind) => {
        if (kind === "climb") {
          const el = sky.current, W = WORLDS[sess.current?.def.w ?? 0];
          if (el) { el.style.background = `linear-gradient(0deg, ${W.sky[2]} 0%, ${W.sky[1]} 45%, #ffffff 100%)`; el.animate([{ opacity: 0, transform: "translateY(60%)" }, { opacity: 1, transform: "translateY(0)", offset: 0.55 }, { opacity: 1, transform: "translateY(0)", offset: 0.8 }, { opacity: 0, transform: "translateY(0)" }], { duration: 1700, easing: "ease-in-out" }); }
          return;
        }
        if (kind === "lightning") { white.current?.animate([{ opacity: 0 }, { opacity: 0.55 }, { opacity: 0.1 }, { opacity: 0.4 }, { opacity: 0 }], { duration: 420, easing: "linear" }); return; }
        const el = flash.current; if (!el) return;
        el.style.boxShadow = kind === "boost" ? "inset 0 0 80px rgba(170,240,255,0.6)" : kind === "perfect" ? "inset 0 0 90px rgba(255,210,58,0.75)" : kind === "fail" ? "inset 0 0 180px rgba(0,0,0,0.9), inset 0 0 60px rgba(255,40,60,0.7)" : "inset 0 0 100px rgba(255,40,60,0.85)";
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: kind === "boost" ? 420 : kind === "fail" ? 1600 : 650, easing: "ease-out" });
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready, showTip]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 6500); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { if (!hint) return; const t = window.setTimeout(() => setHint(false), 12000); return () => window.clearTimeout(t); }, [hint]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.load(usePulsewing.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setHint(false);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(pwSound("select"), { gain: 0.6 });
    const st = usePulsewing.getState();
    st.started();
    setGarage(false);
    setScreen("game");
    s.start(st.stage);
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; audio.play(pwSound("select"), { gain: 0.6 }); s.start(s.def.n); } },
      { id: "title", label: "Title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: drag to steer, flick to roll or boost
  const boost = useCallback(() => { if (sess.current?.boost()) try { navigator.vibrate?.(30); } catch { /* ok */ } }, []);
  const roll = useCallback((dir: number) => { if (sess.current?.roll(dir)) try { navigator.vibrate?.(18); } catch { /* ok */ } }, []);
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), x0: e.clientX, id: e.pointerId, done: false };
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current, s = sess.current;
    if (!d || !s || d.id !== e.pointerId) return;
    s.steer(e.clientX - d.x);
    d.x = e.clientX;
    const dt = performance.now() - d.t;
    // a quick flick: up boosts, sideways rolls
    if (!d.done && dt < 220) {
      const up = d.y - e.clientY, side = e.clientX - d.x0;
      if (up > 60 && up > Math.abs(side)) { d.done = true; boost(); }
      else if (Math.abs(side) > 80) { d.done = true; roll(Math.sign(side)); }
    }
    if (dt > 260) { d.y = e.clientY; d.x0 = e.clientX; d.t = performance.now(); d.done = false; }
    if (hint && Math.abs(e.movementX) > 0) setHint(false);
  };
  const onUp = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) drag.current = null; };
  useEffect(() => {
    const dirOf = (k: string) => (k === "ArrowLeft" || k === "a" || k === "A" ? -1 : k === "ArrowRight" || k === "d" || k === "D" ? 1 : 0);
    const held = new Set<number>();
    const apply = () => sess.current?.key(held.has(-1) && !held.has(1) ? -1 : held.has(1) && !held.has(-1) ? 1 : 0);
    const kd = (e: KeyboardEvent) => {
      if (screenRef.current !== "game") return;
      if (e.key === " " || e.key === "w" || e.key === "W" || e.key === "ArrowUp") { e.preventDefault(); if (!e.repeat) boost(); return; }
      if (e.key === "q" || e.key === "Q" || e.key === "e" || e.key === "E") { e.preventDefault(); if (!e.repeat) roll(e.key === "q" || e.key === "Q" ? -1 : 1); return; }
      const d = dirOf(e.key); if (!d) return; e.preventDefault(); held.add(d); apply();
    };
    const ku = (e: KeyboardEvent) => { const d = dirOf(e.key); if (!d) return; held.delete(d); apply(); };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); };
  }, [boost, roll]);

  const stageN = save.stage;
  const def = stageDef(stageN);
  const W = WORLDS[def.w];
  const skin = SKINS.find((k) => k.id === save.skin) ?? SKINS[0];
  const playing = screen === "game" && hud;
  const acc = hud ? WORLDS[stageDef(hud.n).w].accent : W.accent;
  const hidden = hud ? hud.phase === "intro" || hud.phase === "climb" : true;

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-black text-white" style={{ fontFamily: FONT }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 60%, rgba(0,0,0,0.42) 100%)" }} />
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={white} className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: 0, mixBlendMode: "screen" }} />
      <div ref={sky} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-black" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-black" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && !garage && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(0,0,0,0.66) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0.05) 52%, rgba(0,0,0,0.88) 100%)" }}>
          <div className="mt-10 flex flex-col items-center">
            <p className="text-[11px] font-bold tracking-[0.42em] text-white/80">MOMOBLOBS</p>
            <h1 className="mt-2 font-black italic leading-[0.86] tracking-tight" style={{ fontSize: "clamp(56px,16vw,118px)", transform: "skewX(-8deg)" }}>
              <span className="block bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(180deg, #ffffff 0%, #ffe7a8 45%, #ff8a1a 100%)", filter: "drop-shadow(0 0 10px rgba(255,138,26,0.6)) drop-shadow(0 3px 0 #3a1400)" }}>PULSE</span>
              <span className="block bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(180deg, #ffffff 0%, #bff4ff 45%, #1fb8ff 100%)", filter: "drop-shadow(0 0 10px rgba(31,184,255,0.6)) drop-shadow(0 3px 0 #002a40)" }}>WING</span>
            </h1>
            <p className="mt-1 rounded-sm bg-[#ff8a1a] px-3 py-0.5 text-[20px] font-black italic tracking-[0.3em] text-black" style={{ clipPath: CUT }}>GP</p>
            <p className="mt-3 text-[12px] font-bold tracking-[0.28em] text-[#9fe8ff]">ANTI-GRAVITY RACING 3D</p>
            <p className="mt-2 max-w-xs text-[13px] leading-snug text-white/90" style={{ textShadow: "0 1px 3px #000" }}>Fly hover-jets over lava, ice and neon. Barrel-roll through spiral gates, boost through green arches, ride the walls and out-fly the pack. 20 worlds, 1000+ stages, then endless remix.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-2.5">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`} style={{ borderColor: `${W.accent}77` }}>
              <p className="text-[11px] font-bold tracking-[0.16em]" style={{ color: W.accent }}>{stageN > DESIGNED ? "ENDLESS REMIX" : `WORLD ${def.w + 1} / ${WORLDS.length}`}</p>
              <p className="text-[21px] font-black italic leading-tight">{worldLabel(def)}</p>
              <p className="mt-0.5 text-[12px] text-white/80">{TYPE_ICON[def.type]} Stage {stageN} · {TYPE_NAME[def.type]}{def.type === "titan" ? ` · ${def.bossName}` : ""}</p>
              <p className="mt-0.5 truncate text-[11px] text-white/60">{goalText(def)}</p>
            </div>
            <button type="button" onClick={play} className="relative flex w-full items-center justify-center gap-3 px-6 py-3 transition active:scale-[0.98]" style={{ clipPath: "polygon(16px 0, 100% 0, calc(100% - 16px) 100%, 0 100%)", background: "linear-gradient(90deg, #ff8a1a, #ffb62e)", boxShadow: glow("#ff8a1a", 0.8) }}>
              <Play className="size-7 fill-black text-black" />
              <span className="text-left leading-tight text-black">
                <span className="block text-[30px] font-black italic leading-none tracking-wide">{stageN > 1 ? "CONTINUE" : "RACE"}</span>
                <span className="block text-[12px] font-bold text-black/75">Stage {stageN}{save.failStage === stageN && save.fails > 1 ? " · rivals ease off" : ""}</span>
              </span>
            </button>
            <div className="flex w-full gap-2">
              <button type="button" onClick={() => { audio.ensure(); audio.play(pwSound("tap"), { gain: 0.5 }); setGarage(true); }} className={`flex flex-1 items-center justify-center gap-2 px-3 py-1.5 text-[13px] font-black italic tracking-wide ${PANEL}`}>
                <ShipIcon skin={skin} size={34} /> GARAGE
              </button>
              <div className={`flex flex-1 flex-col items-center justify-center px-3 py-1.5 text-[11px] ${PANEL}`}>
                <span className="font-bold text-[#ffd23a]">◈ {save.credits.toLocaleString("en-US")} credits</span>
                <span className="text-white/70">Best stage {save.best}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- garage */}
      {screen === "title" && garage && (
        <div className="absolute inset-0 flex flex-col bg-[#03060c]/85 px-3 backdrop-blur-sm" style={{ paddingTop: "max(70px, calc(env(safe-area-inset-top) + 62px))", paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <p className="text-[26px] font-black italic leading-none tracking-wider" style={{ textShadow: glow("#ff8a1a", 0.5) }}>HANGAR</p>
            <p className="text-[14px] font-bold text-[#ffd23a]">◈ {save.credits.toLocaleString("en-US")} credits</p>
          </div>
          <div className="grid flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pb-2">
            {SKINS.map((k) => {
              const own = save.owned.includes(k.id), on = save.skin === k.id, can = save.credits >= k.cost;
              return (
                <button key={k.id} type="button" onClick={() => {
                  audio.ensure();
                  if (own) { usePulsewing.getState().fly(k.id); audio.play(pwSound("select"), { gain: 0.5 }); }
                  else if (usePulsewing.getState().buy(k.id, k.cost)) audio.play(pwSound("win"), { gain: 0.5 });
                  else audio.play(pwSound("tap"), { gain: 0.4 });
                }} className={`flex flex-col items-center gap-1 px-2 py-2.5 ${PANEL}`} style={{ borderColor: on ? k.glow : undefined, boxShadow: on ? glow(k.glow, 0.5) : undefined }}>
                  <ShipIcon skin={k} size={80} />
                  <span className="text-[13px] font-black italic">{k.name}</span>
                  <span className="text-[11px] font-semibold" style={{ color: on ? k.glow : own ? "#ffffffaa" : can ? "#ffd23a" : "#ffffff55" }}>{on ? "FLYING" : own ? "TAP TO FLY" : `◈ ${k.cost.toLocaleString("en-US")}`}</span>
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-2 text-center text-[11px] text-white/60">Win races to earn credits. Perfect rolls, knocks and first places pay more.</p>
          <button type="button" onClick={() => { audio.play(pwSound("tap"), { gain: 0.5 }); setGarage(false); }} className="w-full py-3 text-[18px] font-black italic tracking-wide text-black" style={{ clipPath: "polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%)", background: "linear-gradient(90deg, #ff8a1a, #ffb62e)" }}>DONE</button>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {playing && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5 transition-opacity duration-500" style={{ paddingTop: "max(8px, env(safe-area-inset-top))", opacity: hidden ? 0 : 1 }}>
            <div className="flex items-stretch gap-2 pr-11">
              <MainChip hud={hud} acc={acc} />
              <div className={`min-w-0 max-w-[440px] flex-1 px-2.5 py-1.5 ${PANEL}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[13px] font-black italic" style={{ color: acc }}>STAGE {hud.n}</p>
                  <p className="min-w-0 truncate text-[11px] font-bold text-white/85">{hud.laps > 1 ? `LAP ${Math.min(hud.lap, hud.laps)}/${hud.laps}` : `${hud.typeIcon} ${hud.typeName}`}</p>
                </div>
                <div className="relative mt-1.5 h-[6px] rounded-full bg-white/12">
                  <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${hud.prog * 100}%`, background: `linear-gradient(90deg, ${acc}, #ffffff)` }} />
                  {Array.from({ length: Math.max(0, hud.laps - 1) }, (_, i) => <span key={`l${i}`} className="absolute -top-[2px] h-[10px] w-[2px] bg-white/40" style={{ left: `${((i + 1) / hud.laps) * 100}%` }} />)}
                  {hud.dots.map((d, i) => (
                    <span key={i} className="absolute top-1/2 rounded-full" style={{ left: `${d.p * 100}%`, width: d.me ? 10 : 7, height: d.me ? 10 : 7, transform: "translate(-50%,-50%)", background: d.me ? "#ffffff" : d.col, boxShadow: d.me ? glow("#ffffff", 0.5) : `0 0 4px ${d.col}`, zIndex: d.me ? 2 : 1 }} />
                  ))}
                  <span className="absolute -top-[3px] right-0 h-3 w-[3px] rounded bg-white" />
                </div>
                <p className="mt-1 truncate text-[10px] text-white/70">{hud.world}{hud.remix ? " · REMIX" : ""} · {hud.typeName}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <HullBars n={hud.hull} max={hud.maxHull} />
              <ModeChip hud={hud} />
            </div>
          </div>
          {/* speed, roll and BOOST */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between px-3 transition-opacity duration-500" style={{ paddingBottom: "max(14px, calc(env(safe-area-inset-bottom) + 8px))", opacity: hidden ? 0 : 1 }}>
            <div className="flex flex-col items-start">
              <p className="text-[40px] font-black italic leading-none tabular-nums" style={{ color: hud.boosting ? "#ffffff" : "#f2f8ff", textShadow: glow(hud.boosting ? "#ffffff" : acc, 0.55) }}>{hud.kmh}</p>
              <div className="mt-1 flex items-center gap-1.5">
                <span className="text-[10px] font-black italic text-white/70">KM/H</span>
                <span className="flex gap-[2px]">{Array.from({ length: 10 }, (_, i) => <span key={i} className="h-2.5 w-[5px] -skew-x-12 rounded-[1px]" style={{ background: i < hud.speedK * 10 ? (i > 7 ? "#ff4a5a" : i > 5 ? "#ffd23a" : acc) : "rgba(255,255,255,0.14)" }} />)}</span>
              </div>
              {hud.slip && <p className="mt-1 text-[11px] font-black italic tracking-widest" style={{ color: "#bfefff", textShadow: glow("#2ee6ff", 0.4) }}>〰 SLIPSTREAM</p>}
            </div>
            <div className="flex items-end gap-2.5">
              <div className="flex flex-col gap-2">
                {[-1, 1].map((dir) => (
                  <button key={dir} type="button" aria-label={dir < 0 ? "Roll left" : "Roll right"} onPointerDown={(e) => { e.stopPropagation(); roll(dir); }}
                    className="pointer-events-auto grid size-[52px] place-items-center rounded-full bg-[#060a14]/65 active:scale-90"
                    style={{ boxShadow: hud.rollReady ? `0 0 0 2px #ff6ad8aa, 0 0 12px #ff6ad866` : "0 0 0 1px rgba(255,255,255,0.15)", opacity: hud.rollReady ? 1 : 0.55 }}>
                    <span className="text-[22px] leading-none" style={{ transform: dir < 0 ? "scaleX(-1)" : undefined, color: "#ffd0f4" }}>⟳</span>
                  </button>
                ))}
              </div>
              <button type="button" aria-label="Boost" onPointerDown={(e) => { e.stopPropagation(); boost(); }}
                className="pointer-events-auto relative grid size-[92px] place-items-center rounded-full bg-[#060a14]/65 active:scale-95"
                style={{ boxShadow: hud.cells >= 1 ? `${glow(acc, hud.cells >= 3 ? 1 : 0.6)}, inset 0 0 18px ${acc}66` : "0 0 0 1px rgba(255,255,255,0.15)", animation: hud.cells >= 3 && !hud.boosting ? "pwPulse 0.8s ease-in-out infinite" : undefined }}>
                <svg className="absolute inset-0" viewBox="0 0 92 92" aria-hidden>
                  {[0, 1, 2].map((k) => {
                    const a0 = -90 + k * 120 + 4, a1 = a0 + 112, fill = Math.max(0, Math.min(1, hud.energy * 3 - k));
                    const arc = (from: number, to: number) => { const r = 40, p = (a: number) => [46 + r * Math.cos((a * Math.PI) / 180), 46 + r * Math.sin((a * Math.PI) / 180)]; const [x0, y0] = p(from), [x1, y1] = p(to); return `M ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1}`; };
                    return (
                      <g key={k}>
                        <path d={arc(a0, a1)} fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth={7} strokeLinecap="round" />
                        {fill > 0.01 && <path d={arc(a0, a0 + (a1 - a0) * fill)} fill="none" stroke={fill >= 1 ? acc : "#9ab0c8"} strokeWidth={7} strokeLinecap="round" style={{ filter: fill >= 1 ? `drop-shadow(0 0 4px ${acc})` : undefined }} />}
                      </g>
                    );
                  })}
                </svg>
                <span className="relative text-center leading-none">
                  <span className="block text-[26px]">⚡</span>
                  <span className="block text-[10px] font-black italic tracking-wider" style={{ color: hud.cells >= 1 ? "#ffffff" : "rgba(255,255,255,0.55)" }}>{hud.boosting ? "BOOST!" : `BOOST ×${hud.cells}`}</span>
                </span>
              </button>
            </div>
          </div>
          {hint && hud.phase === "play" && !tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-8 text-center" style={{ bottom: "max(150px, calc(env(safe-area-inset-bottom) + 142px))" }}>
              <div className="text-3xl" style={{ animation: "pwSwipe 1.6s ease-in-out infinite" }}>👆</div>
              <p className="mt-1 text-[13px] font-bold leading-relaxed text-white" style={{ textShadow: "0 1px 3px #000" }}>Drag left and right to steer<br />Flick sideways to barrel-roll · ⚡ to boost</p>
            </div>
          )}
          {tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-5" style={{ bottom: "max(142px, calc(env(safe-area-inset-bottom) + 134px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3.5 py-2.5 text-[12px] font-semibold leading-snug ${PANEL}`} style={{ borderColor: `${acc}88` }}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        banner.kind === "count" ? (
          <div key={banner.id} className="pointer-events-none absolute inset-x-0 top-[30%] text-center" style={{ animation: `pwCount ${banner.dur}s ease-out forwards` }}>
            <p className="font-black italic leading-none" style={{ fontSize: "clamp(90px,30vw,170px)", color: "#ffffff", textShadow: `${glow(banner.color, 1.4)}, 0 6px 0 rgba(0,0,0,0.5)`, transform: "skewX(-8deg)" }}>{banner.title}</p>
          </div>
        ) : (
          <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "26%" : banner.kind === "info" ? "max(122px, 17%)" : "21%", animation: `pwBanner ${banner.dur}s ease-out forwards` }}>
            <div className={`relative w-full overflow-hidden ${banner.kind === "info" ? "max-w-xs px-5 py-2" : "max-w-md px-6 py-3"}`} style={{ clipPath: "polygon(18px 0, 100% 0, calc(100% - 18px) 100%, 0 100%)", background: `linear-gradient(90deg, rgba(4,8,16,0.82), rgba(4,8,16,0.7))`, borderTop: `3px solid ${banner.color}`, borderBottom: `3px solid ${banner.color}` }}>
              <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: `linear-gradient(90deg, ${banner.color}44, transparent)`, animation: "pwSweep 1.2s ease-out 1" }} />
              <p className={`relative font-black italic leading-[0.95] tracking-tight ${banner.kind === "info" ? "text-[clamp(20px,6vw,30px)]" : "text-[clamp(30px,9.5vw,54px)]"}`} style={{ color: "#ffffff", textShadow: glow(banner.color, 0.8), transform: "skewX(-6deg)", animation: banner.kind === "fail" ? "pwShake 0.3s steps(3) 3" : undefined }}>{banner.title}</p>
              {banner.sub2 && <p className={`relative mt-1 font-bold ${banner.kind === "info" ? "text-[12px]" : "text-[13px]"}`} style={{ color: banner.color }}>{banner.sub2}</p>}
              {banner.sub && <p className={`relative mt-0.5 font-semibold text-white/90 ${banner.kind === "info" ? "text-[11px]" : "text-[13px]"}`}>{banner.sub}</p>}
            </div>
          </div>
        )
      )}
      <style>{`@keyframes pwBanner { 0% { opacity: 0; transform: translateX(-40px) skewX(-8deg); } 8% { opacity: 1; transform: translateX(4px) skewX(0); } 14% { transform: translateX(0); } 86% { opacity: 1; transform: translateX(0); } 100% { opacity: 0; transform: translateX(40px); } }
@keyframes pwCount { 0% { opacity: 0; transform: scale(1.8); } 18% { opacity: 1; transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: scale(0.85); } }
@keyframes pwPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes pwSweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(320%); } }
@keyframes pwShake { 0% { transform: translateX(-3px) skewX(-6deg); } 50% { transform: translateX(3px) skewX(-6deg); } 100% { transform: translateX(0) skewX(-6deg); } }
@keyframes pwSwipe { 0%, 100% { transform: translateX(-34px) rotate(-8deg); } 50% { transform: translateX(34px) rotate(8deg); } }`}</style>
    </div>
  );
}

/** the big number on the left: your place, or what this mode is about */
function MainChip({ hud, acc }: { hud: Hud; acc: string }) {
  let big = `P${hud.place}`, small = `/ ${hud.field}`, col = hud.place === 1 ? "#ffd23a" : "#ffffff";
  if (hud.type === "rings") { big = `${hud.score}`; small = `/ ${hud.target} PTS`; col = hud.score >= hud.target ? "#7affa0" : "#ffd23a"; }
  if (hud.type === "titan" && hud.boss) { big = `${hud.boss.hp}`; small = "CORE"; col = hud.boss.vuln ? "#ffd23a" : "#ff4a5a"; }
  if (hud.type === "rush") { big = `${Math.ceil(Math.max(0, hud.clock))}`; small = "SEC"; col = hud.clock < 5 ? "#ff6a7a" : "#7affff"; }
  return (
    <div className={`flex shrink-0 flex-col items-center justify-center px-2.5 py-1 ${PANEL}`} style={{ borderColor: `${acc}77`, minWidth: 76 }}>
      <p key={big} className="text-[29px] font-black italic leading-none tabular-nums" style={{ color: col, textShadow: glow(col, 0.45), animation: "pwPulse 0.3s ease-out 1" }}>{big}</p>
      <p className="text-[10px] font-black italic text-white/70">{small}</p>
    </div>
  );
}
/** the hull bars: lose them all and the stage restarts; the row shakes when you lose one and pops when you gain one */
function HullBars({ n, max }: { n: number; max: number }) {
  const last = useRef(n), [fx, setFx] = useState<{ k: "lose" | "gain"; id: number } | null>(null);
  useEffect(() => {
    if (n !== last.current) { setFx({ k: n < last.current ? "lose" : "gain", id: Date.now() }); last.current = n; }
  }, [n]);
  const low = n <= 1, col = low ? "#ff4a5a" : n <= 2 ? "#ffb02e" : "#3aff8a";
  return (
    <div key={fx?.id ?? 0} className={`flex items-center gap-1 self-start px-2 py-[6px] ${PANEL}`} style={{ borderColor: `${col}66`, animation: fx?.k === "lose" ? "pwShake 0.12s linear 3" : fx?.k === "gain" ? "pwPulse 0.35s ease-out 1" : low ? "pwPulse 0.8s ease-in-out infinite" : undefined }}>
      <span className="mr-0.5 text-[12px] leading-none">🛡️</span>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className="h-[11px] w-[13px] -skew-x-[18deg] rounded-[2px]" style={{ background: i < n ? col : "rgba(255,255,255,0.12)", boxShadow: i < n ? `0 0 6px ${col}` : undefined }} />
      ))}
    </div>
  );
}
/** the mode's own readout: the clock, the knockout timer, the meltdown behind you, the Titan's core, the duel gap */
function ModeChip({ hud }: { hud: Hud }) {
  const chip = (content: React.ReactNode, col = "#ffffff", warn = false) => (
    <div className={`flex items-center gap-1.5 self-start px-2.5 py-1 text-[12px] font-bold tabular-nums ${PANEL}`} style={{ borderColor: warn ? "#ff4a5a" : `${col}55`, color: col, animation: warn ? "pwPulse 0.5s ease-in-out infinite" : undefined }}>{content}</div>
  );
  if (hud.clock >= 0) return chip(<>⏱ {hud.clock.toFixed(1)}s · checkpoints add time</>, hud.clock < 5 ? "#ff6a7a" : "#7affff", hud.clock < 5);
  if (hud.ko >= 0) return chip(<>⛔ {hud.ko <= 9 ? `KNOCKOUT IN ${hud.ko}s` : "Last place is out each lap"}{hud.koMe ? " · YOU'RE LAST!" : ""}</>, hud.koMe ? "#ff6a7a" : "#ffffff", hud.koMe && hud.ko <= 3);
  if (hud.wave >= 0) return chip(<>🌋 MELTDOWN {hud.wave}m BEHIND</>, hud.wave < 60 ? "#ff6a7a" : "#ffb070", hud.wave < 45);
  if (hud.boss) return chip(<><span>🐉 {hud.boss.name}</span><span className="flex gap-1">{Array.from({ length: hud.boss.max }, (_, i) => <span key={i} className="h-2 w-4 -skew-x-12 rounded-sm" style={{ background: i < hud.boss!.hp ? (hud.boss!.vuln ? "#ffd23a" : "#ff4a5a") : "rgba(255,255,255,0.15)" }} />)}</span>{hud.boss.vuln ? <span className="text-[#ffd23a]">CORE OPEN!</span> : null}</>, "#ff8a9a");
  if (hud.type === "duel" && hud.rival) return chip(<>⚔️ {hud.rival.name} {hud.rival.gap > 0 ? `${hud.rival.gap}m ahead` : `${-hud.rival.gap}m behind`}</>, hud.rival.gap > 0 ? "#ff8a9a" : "#7affa0");
  if (hud.type === "rings") return chip(<>💫 Arches, perfect rolls and orbs score</>, "#ffd23a");
  return chip(<>🏁 {hud.goal}</>, "#ffffff");
}
