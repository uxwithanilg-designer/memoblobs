"use client";
// Skydart — the app shell, made for phones first: a title screen over a live flight (a paper plane glides the course
// behind it) with FLY / CONTINUE and the hangar, then the flight HUD: the big number for this stage (the clock, rings,
// glints, your place in a race, the dragon's runes), the course progress bar, your hearts, the storm closing in or the
// dragon's paper tearing, your speed, and a big BOOST button ringed by your gust meter. Touch anywhere and drag to fly
// (a stick appears under your thumb: left / right to turn, up to climb, down to dive). Keys: WASD / arrows, Shift or
// Space to boost. Banners name each stage as it starts by itself; little pop-ups for rings, close calls and hits; screen
// effects for crashes, wind streams, lightning and the climb into the clouds between stages.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { FOLDS } from "../models";
import { PLANES, type PlaneModel } from "../planes";
import { assistFor, useSkydart, useSkydartHydrated } from "../save";
import { SD_SFX, SdSession, sdSound, type Banner, type Hud, type Pop } from "../session";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, goalText, stageDef, worldLabel } from "../stages";
import { DESIGNED, WORLDS } from "../worlds";

const FONT = `"Segoe UI", "SF Pro Display", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`;
const PANEL = "rounded-[14px] border border-white/20 bg-[#0a1424]/55 backdrop-blur-[3px]";
const glow = (c: string, k = 1) => `0 0 ${6 * k}px ${c}, 0 0 ${16 * k}px ${c}`;
const SKY = "#3ab8ff";
const TIPS: Record<string, { icon: string; text: string }> = {
  stick: { icon: "🕹️", text: "Drag up to climb, down to dive, left and right to turn. Diving speeds you up — climbing slows you down." },
  boost: { icon: "💨", text: "Gust orbs fill your BOOST meter. Hold BOOST for a burst of speed." },
  ring: { icon: "⭕", text: "Every ring flings you forward. Chain them for a streak!" },
  crash: { icon: "❤️", text: "Hitting something crumples your plane and costs a heart. Pink hearts on the course give one back." },
  walls: { icon: "🪨", text: "Scraping the walls or the ground slows you down. Stay in the open air." },
  wind: { icon: "🌀", text: "Wind streams carry you fast and fill your boost. Follow the swirling ribbons!" },
  draft: { icon: "⬆️", text: "Updrafts lift your plane. Use them to climb without losing speed." },
  stall: { icon: "⚠️", text: "Too slow and your plane stalls. Dive to pick up speed again." },
  bolt: { icon: "⚡", text: "A red ring on the ground means lightning is about to strike there. Steer clear!" },
  fire: { icon: "🔥", text: "The dragon breathes fireballs back at you. Slide sideways to dodge them." },
  storm: { icon: "🌪️", text: "The storm is right behind you. Keep diving and boosting — climbing slows you down!" },
};

/** a paper plane seen from above, in its paper (hangar and title) */
function PlaneIcon({ p, size = 64 }: { p: PlaneModel; size?: number }) {
  const F = FOLDS[p.fold];
  const sc = 40 / Math.max(F.L, 1);
  const pt = (x: number, z: number) => `${50 + x * sc * 1.1},${50 - z * sc}`;
  const right = F.outline.map(([x, z]) => pt(x, z)).join(" ");
  const left = F.outline.map(([x, z]) => pt(-x, z)).join(" ");
  const tail = F.tail ? F.tail.map(([x, z]) => pt(x, z)).join(" ") : null;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={{ filter: "drop-shadow(0 3px 2px rgba(0,0,0,0.35))" }}>
      {tail && <polygon points={tail} fill={p.col2} />}
      <polygon points={right} fill={p.col} stroke="#00000033" strokeWidth={0.8} />
      <polygon points={left} fill={p.col} stroke="#00000033" strokeWidth={0.8} opacity={0.92} />
      <line x1={50} y1={50 - F.outline[0][1] * sc} x2={50} y2={50 + F.L * 0.45 * sc} stroke={p.col2} strokeWidth={3} strokeLinecap="round" />
      <polygon points={F.outline.slice(1, 3).map(([x, z]) => pt(x * 0.85, z)).join(" ") + ` ${pt(0.05, F.outline[F.outline.length - 1][1])}`} fill={p.col2} opacity={0.35} />
    </svg>
  );
}
function Stat({ label, k, col }: { label: string; k: number; col: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-11 text-left text-[9px] font-bold tracking-wider text-white/60">{label}</span>
      <span className="h-[5px] flex-1 overflow-hidden rounded-full bg-white/15"><span className="block h-full rounded-full" style={{ width: `${Math.round(Math.max(0.08, Math.min(1, k)) * 100)}%`, background: col }} /></span>
    </div>
  );
}

export default function SkydartApp(props: { slug: string; title: string }) {
  void props;
  const ready = useSkydartHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useSkydart();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [hangar, setHangar] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [hint, setHint] = useState(false);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const sess = useRef<SdSession | null>(null);
  const drag = useRef<{ x0: number; y0: number; id: number } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Folding the paper");
    void audio.preload(SD_SFX.map(sdSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = useSkydart.getState();
    if (st.tips.includes(key) || sess.current?.isAuto || screenRef.current !== "game") return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useSkydart.getState();
    const planeIdx = () => Math.max(0, PLANES.findIndex((p) => p.id === useSkydart.getState().plane));
    const s = new SdSession(host.current, {
      stage: st.stage, title: true,
      plane: planeIdx,
      assist: (n) => assistFor(n),
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onPop: (p) => setPops((l) => [...l.slice(-2), p]),
      onBars: (k) => { const h = `${Math.round(k * 7)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, glints, rings) => {
        if (sess.current?.isAuto) return;
        useSkydart.getState().cleared(def.n, glints, rings, def.type === "boss");
        useProfile.getState().earnCoins(Math.round(glints / 5));
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: (def, glints) => { if (!sess.current?.isAuto) useSkydart.getState().failed(def.n, glints); },
      onStageStart: (def) => {
        setTip(null); setPops([]);
        if (sess.current?.isAuto) return;
        if (def.n === 1) setHint(true);
        showTip(`t:${def.type}`, TYPE_TIP[def.type], 6200);
      },
      onTip: (key) => { const t = TIPS[key]; if (t) showTip(key, t, 300); },
      onFlash: (kind) => {
        if (kind === "climb") {
          const el = sky.current, W = WORLDS[sess.current?.def.w ?? 0];
          if (el) { el.style.background = `radial-gradient(ellipse at 50% 120%, #ffffff 0%, ${W.sky[1]} 55%, ${W.sky[0]} 100%)`; el.animate([{ opacity: 0, transform: "translateY(60%)" }, { opacity: 1, transform: "translateY(0)", offset: 0.55 }, { opacity: 1, transform: "translateY(0)", offset: 0.8 }, { opacity: 0, transform: "translateY(0)" }], { duration: 1700, easing: "ease-in-out" }); }
          return;
        }
        if (kind === "lightning") { white.current?.animate([{ opacity: 0 }, { opacity: 0.5 }, { opacity: 0.1 }, { opacity: 0.35 }, { opacity: 0 }], { duration: 420, easing: "linear" }); return; }
        const el = flash.current; if (!el) return;
        el.style.boxShadow = kind === "boost" ? "inset 0 0 80px rgba(160,230,255,0.6)" : kind === "ring" ? "inset 0 0 70px rgba(255,210,60,0.45)" : kind === "fail" ? "inset 0 0 180px rgba(0,0,0,0.85), inset 0 0 60px rgba(255,40,30,0.6)" : "inset 0 0 100px rgba(255,40,30,0.8)";
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: kind === "boost" ? 450 : kind === "ring" ? 350 : kind === "fail" ? 1600 : 600, easing: "ease-out" });
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready, showTip]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 6500); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { if (!hint) return; const t = window.setTimeout(() => setHint(false), 14000); return () => window.clearTimeout(t); }, [hint]);
  useEffect(() => { if (!pops.length) return; const t = window.setTimeout(() => setPops((l) => l.slice(1)), 1400); return () => window.clearTimeout(t); }, [pops]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.load(useSkydart.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setHint(false); setPops([]);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(sdSound("select"), { gain: 0.6 });
    const st = useSkydart.getState();
    st.started();
    setHangar(false);
    setScreen("game");
    s.start(st.stage);
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; audio.play(sdSound("select"), { gain: 0.6 }); s.start(s.def.n); } },
      { id: "title", label: "Title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: a floating stick under your thumb
  const R = 58;
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    if (drag.current) return;
    drag.current = { x0: e.clientX, y0: e.clientY, id: e.pointerId };
    setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current, s = sess.current;
    if (!d || !s || d.id !== e.pointerId) return;
    let dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    // the stick follows a thumb that slides too far
    const l = Math.hypot(dx, dy);
    if (l > R * 1.5) { const k = (l - R * 1.5) / l; d.x0 += dx * k; d.y0 += dy * k; dx = e.clientX - d.x0; dy = e.clientY - d.y0; }
    const sx = Math.max(-1, Math.min(1, dx / R)), sy = Math.max(-1, Math.min(1, -dy / R));
    const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.2);
    s.stick(curve(sx), curve(sy));
    setStick({ x: d.x0, y: d.y0, dx: Math.max(-R, Math.min(R, dx)), dy: Math.max(-R, Math.min(R, dy)) });
    if (hint && l > 30) setHint(false);
  };
  const onUp = (e: React.PointerEvent) => { if (drag.current?.id === e.pointerId) { drag.current = null; sess.current?.release(); setStick(null); } };
  useEffect(() => {
    const held = new Set<string>();
    const apply = () => {
      const l = held.has("l"), r = held.has("r"), u = held.has("u"), d = held.has("d");
      sess.current?.keys(l && !r ? -1 : r && !l ? 1 : 0, u && !d ? 1 : d && !u ? -1 : 0);
    };
    const map = (k: string) => (k === "ArrowLeft" || k === "a" || k === "A" ? "l" : k === "ArrowRight" || k === "d" || k === "D" ? "r" : k === "ArrowUp" || k === "w" || k === "W" ? "u" : k === "ArrowDown" || k === "s" || k === "S" ? "d" : "");
    const kd = (e: KeyboardEvent) => {
      if (screenRef.current !== "game") return;
      if (e.key === " " || e.key === "Shift") { e.preventDefault(); sess.current?.keyBoostOn(true); return; }
      const k = map(e.key); if (!k) return; e.preventDefault(); held.add(k); apply();
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Shift") { sess.current?.keyBoostOn(false); return; }
      const k = map(e.key); if (!k) return; held.delete(k); apply();
    };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); };
  }, []);
  const holdDown = (e: React.PointerEvent) => { e.stopPropagation(); try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ } sess.current?.boost(true); try { navigator.vibrate?.(12); } catch { /* ok */ } };
  const holdUp = (e: React.PointerEvent) => { e.stopPropagation(); sess.current?.boost(false); };

  const stageN = save.stage;
  const def = stageDef(stageN);
  const W = WORLDS[def.w];
  const plane = PLANES.find((k) => k.id === save.plane) ?? PLANES[0];
  const playing = screen === "game" && hud;
  const acc = hud ? WORLDS[stageDef(hud.n).w].glint : W.glint;
  const hidden = hud ? hud.phase === "intro" || hud.phase === "climb" : true;

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-[#0a1424] text-white" style={{ fontFamily: FONT }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 60%, rgba(0,10,30,0.4) 100%)" }} />
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={white} className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: 0, mixBlendMode: "screen" }} />
      <div ref={sky} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-black" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-black" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && !hangar && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(4,16,40,0.62) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0) 52%, rgba(4,12,30,0.85) 100%)" }}>
          <div className="mt-10 flex flex-col items-center">
            <p className="text-[11px] font-bold tracking-[0.42em] text-white/85">MOMOBLOBS</p>
            <h1 className="mt-2 font-black italic leading-[0.86] tracking-tight" style={{ fontSize: "clamp(56px,16vw,118px)", transform: "skewX(-7deg)" }}>
              <span className="block bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(180deg, #ffffff 0%, #e8f6ff 38%, #7ad0ff 70%, #2a7ad8 100%)", filter: "drop-shadow(0 0 10px rgba(80,180,255,0.55)) drop-shadow(0 4px 0 #0a2a5a)" }}>SKYDART</span>
            </h1>
            <p className="mt-2 rounded-full bg-white px-4 py-0.5 text-[14px] font-black italic tracking-[0.28em] text-[#1a5ab8]" style={{ boxShadow: "0 3px 0 #0a2a5a" }}>PAPER PLANE FLIGHT 3D</p>
            <p className="mt-3 max-w-xs text-[13px] leading-snug text-white/95" style={{ textShadow: "0 1px 3px #000" }}>Fold, glide and dart through 20 worlds: breezy meadows, red canyons, ice caves, palm isles, neon rooftops and dragon skies. 1000+ stages, then endless remix.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-2.5">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`} style={{ borderColor: `${W.glint}88` }}>
              <p className="text-[11px] font-bold tracking-[0.16em]" style={{ color: W.glint }}>{stageN > DESIGNED ? "ENDLESS REMIX" : `WORLD ${def.w + 1} / ${WORLDS.length}`}</p>
              <p className="text-[21px] font-black italic leading-tight">{worldLabel(def)}</p>
              <p className="mt-0.5 text-[12px] text-white/85">{TYPE_ICON[def.type]} Stage {stageN} · {TYPE_NAME[def.type]}{def.type === "boss" ? ` · ${def.bossName}` : ""}</p>
              <p className="mt-0.5 truncate text-[11px] text-white/65">{goalText(def)}</p>
            </div>
            <button type="button" onClick={play} className="relative flex w-full items-center justify-center gap-3 rounded-[18px] px-6 py-3 transition active:scale-[0.98]" style={{ background: "linear-gradient(180deg, #ffffff, #d8f0ff)", boxShadow: `0 5px 0 #1a5ab8, ${glow(SKY, 0.7)}` }}>
              <Play className="size-7 fill-[#1a5ab8] text-[#1a5ab8]" />
              <span className="text-left leading-tight text-[#0a2a5a]">
                <span className="block text-[30px] font-black italic leading-none tracking-wide">{stageN > 1 ? "CONTINUE" : "FLY!"}</span>
                <span className="block text-[12px] font-bold text-[#0a2a5a]/70">Stage {stageN}{save.failStage === stageN && save.fails > 1 ? " · course opens up" : ""}</span>
              </span>
            </button>
            <div className="flex w-full gap-2">
              <button type="button" onClick={() => { audio.ensure(); audio.play(sdSound("tap"), { gain: 0.5 }); setHangar(true); }} className={`flex flex-1 items-center justify-center gap-1.5 px-3 py-1 text-[13px] font-black italic tracking-wide ${PANEL}`}>
                <PlaneIcon p={plane} size={40} /> HANGAR
              </button>
              <div className={`flex flex-1 flex-col items-center justify-center px-3 py-1.5 text-[11px] ${PANEL}`}>
                <span className="font-bold text-[#ffe07a]">💎 {save.glints.toLocaleString("en-US")} glints</span>
                <span className="text-white/75">Best stage {save.best}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- hangar */}
      {screen === "title" && hangar && (
        <div className="absolute inset-0 flex flex-col bg-[#081428]/85 px-3 backdrop-blur-sm" style={{ paddingTop: "max(70px, calc(env(safe-area-inset-top) + 62px))", paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <p className="text-[26px] font-black italic leading-none tracking-wider" style={{ textShadow: glow(SKY, 0.5) }}>HANGAR</p>
            <p className="text-[14px] font-bold text-[#ffe07a]">💎 {save.glints.toLocaleString("en-US")}</p>
          </div>
          <div className="grid flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pb-2">
            {PLANES.map((k) => {
              const own = save.owned.includes(k.id), on = save.plane === k.id, can = save.glints >= k.cost;
              return (
                <button key={k.id} type="button" onClick={() => {
                  audio.ensure();
                  if (own) { useSkydart.getState().fly(k.id); audio.play(sdSound("select"), { gain: 0.5 }); }
                  else if (useSkydart.getState().buy(k.id, k.cost)) audio.play(sdSound("buy"), { gain: 0.6 });
                  else audio.play(sdSound("tap"), { gain: 0.4 });
                }} className={`flex flex-col items-center gap-1 px-2 py-2 ${PANEL}`} style={{ borderColor: on ? SKY : undefined, boxShadow: on ? glow(SKY, 0.45) : undefined }}>
                  <PlaneIcon p={k} size={70} />
                  <span className="text-[13px] font-black italic">{k.name}</span>
                  <div className="flex w-full flex-col gap-[3px] px-1">
                    <Stat label="SPEED" k={(k.speed - 0.9) / 0.28} col="#3ab8ff" />
                    <Stat label="GLIDE" k={(k.glide - 0.9) / 0.35} col="#7affa0" />
                    <Stat label="TURN" k={(k.turn - 0.9) / 0.35} col="#ffb02e" />
                    <Stat label="BOOST" k={(k.boost - 2.3) / 1.6} col="#ff7ad0" />
                  </div>
                  <span className="text-[11px] font-semibold" style={{ color: on ? SKY : own ? "#ffffffaa" : can ? "#ffe07a" : "#ffffff55" }}>{on ? "FLYING" : own ? "TAP TO FLY" : `💎 ${k.cost.toLocaleString("en-US")}`}</span>
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-2 text-center text-[11px] text-white/65">{plane.blurb} Clear stages to collect glints — rings, hearts left and dragons pay more.</p>
          <button type="button" onClick={() => { audio.play(sdSound("tap"), { gain: 0.5 }); setHangar(false); }} className="w-full rounded-[16px] py-3 text-[18px] font-black italic tracking-wide text-[#0a2a5a]" style={{ background: "linear-gradient(180deg, #ffffff, #d8f0ff)", boxShadow: "0 4px 0 #1a5ab8" }}>DONE</button>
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
                  <p className="min-w-0 truncate text-[11px] font-bold text-white/90">{hud.typeIcon} {hud.typeName}</p>
                </div>
                <div className="relative mt-1.5 h-[6px] overflow-hidden rounded-full bg-white/15">
                  <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${hud.prog * 100}%`, background: `linear-gradient(90deg, ${acc}aa, ${acc})`, boxShadow: `0 0 6px ${acc}` }} />
                  {hud.storm >= 0 && <span className="absolute inset-y-0 left-0 rounded-full bg-[#ff4a3a]/70" style={{ width: `${Math.max(0, hud.prog - (1 - hud.storm) * 0.08) * 100}%` }} />}
                </div>
                <p className="mt-1 truncate text-[10px] text-white/75">{hud.world}{hud.remix ? " · REMIX" : ""} · {hud.goal}</p>
              </div>
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col items-start gap-1.5">
                <Hearts n={hud.hearts} />
                {hud.boss && <BossBar boss={hud.boss} col={stageDef(hud.n).bossCol[0]} />}
                {hud.storm >= 0 && <StormBar k={hud.storm} />}
              </div>
              <div className={`flex items-center gap-1 px-2.5 py-1 text-[12px] font-black tabular-nums ${PANEL}`} style={{ color: "#ffe07a" }}>💎 {hud.glints}{hud.glintGoal ? <span className="text-white/60">/{hud.glintGoal}</span> : null}</div>
            </div>
            {hud.stalled && hud.phase === "play" && (
              <p className="self-center rounded-full bg-[#ff9a1a]/85 px-3 py-0.5 text-[12px] font-black italic tracking-wider" style={{ animation: "sdPulse 0.5s ease-in-out infinite" }}>⚠ STALL — DIVE!</p>
            )}
          </div>
          {/* pop-ups */}
          <div className="pointer-events-none absolute inset-x-0 top-[34%] flex flex-col items-center gap-1">
            {pops.map((p) => (
              <p key={p.id} className={`font-black italic tracking-wide ${p.big ? "text-[clamp(22px,6.5vw,32px)]" : "text-[clamp(15px,4.4vw,20px)]"}`} style={{ color: p.color, textShadow: `0 2px 0 rgba(0,0,0,0.55), ${glow(p.color, 0.35)}`, animation: "sdPop 1.4s ease-out forwards" }}>{p.text}</p>
            ))}
          </div>
          {/* speed and BOOST */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between px-3 transition-opacity duration-500" style={{ paddingBottom: "max(14px, calc(env(safe-area-inset-bottom) + 8px))", opacity: hidden ? 0 : 1 }}>
            <div className="flex flex-col items-start">
              <p className="text-[38px] font-black italic leading-none tabular-nums" style={{ color: hud.boosting ? "#bfe8ff" : "#ffffff", textShadow: glow(hud.boosting || hud.inWind ? "#3ab8ff" : "#0a2a5a", 0.6) }}>{hud.kmh}</p>
              <p className="mt-0.5 text-[10px] font-black italic text-white/75">KM/H{hud.inWind ? " · WIND STREAM" : ""}</p>
            </div>
            <button type="button" aria-label="Boost" onPointerDown={holdDown} onPointerUp={holdUp} onPointerCancel={() => sess.current?.boost(false)} onLostPointerCapture={() => sess.current?.boost(false)} onContextMenu={(e) => e.preventDefault()}
              className="pointer-events-auto relative grid size-[92px] place-items-center rounded-full bg-[#0a1424]/60 active:scale-95"
              style={{ boxShadow: hud.gust > 0.15 ? `${glow("#7ad8ff", hud.boosting ? 1.1 : 0.55)}, inset 0 0 18px #7ad8ff55` : "0 0 0 1px rgba(255,255,255,0.18)" }}>
              <svg className="absolute inset-0" viewBox="0 0 92 92" aria-hidden>
                <circle cx={46} cy={46} r={40} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={7} />
                <circle cx={46} cy={46} r={40} fill="none" stroke={hud.gust > 0.2 ? "#7ad8ff" : "#ff8a5a"} strokeWidth={7} strokeLinecap="round" strokeDasharray={`${hud.gust * 251.3} 251.3`} transform="rotate(-90 46 46)" style={{ filter: "drop-shadow(0 0 4px #7ad8ff)" }} />
              </svg>
              <span className="relative text-center leading-none">
                <span className="block text-[26px]">💨</span>
                <span className="block text-[10px] font-black italic tracking-wider" style={{ color: hud.gust > 0.03 ? "#ffffff" : "rgba(255,255,255,0.55)" }}>{hud.boosting ? "BOOST!" : "BOOST"}</span>
              </span>
            </button>
          </div>
          {stick && hud.phase === "play" && (
            <div className="pointer-events-none absolute" style={{ left: stick.x - R, top: stick.y - R, width: R * 2, height: R * 2 }}>
              <div className="absolute inset-0 rounded-full border-2 border-white/35 bg-white/10" />
              <div className="absolute left-1/2 top-[6%] -translate-x-1/2 text-[9px] font-black tracking-wider text-white/55">▲ CLIMB</div>
              <div className="absolute bottom-[6%] left-1/2 -translate-x-1/2 text-[9px] font-black tracking-wider text-white/55">DIVE ▼</div>
              <div className="absolute size-[44px] rounded-full bg-white/80" style={{ left: R - 22 + stick.dx, top: R - 22 + stick.dy, boxShadow: "0 0 10px rgba(255,255,255,0.6)" }} />
            </div>
          )}
          {hint && hud.phase === "play" && !tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-8 text-center" style={{ bottom: "max(150px, calc(env(safe-area-inset-bottom) + 142px))" }}>
              <div className="text-3xl" style={{ animation: "sdSwipe 2s ease-in-out infinite" }}>👆</div>
              <p className="mt-1 text-[13px] font-bold leading-relaxed text-white" style={{ textShadow: "0 1px 3px #000" }}>Touch and drag to fly: up climbs, down dives<br />Dive for speed · hold 💨 to boost</p>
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
          <div key={banner.id} className="pointer-events-none absolute inset-x-0 top-[30%] text-center" style={{ animation: `sdCount ${banner.dur}s ease-out forwards` }}>
            <p className="font-black italic leading-none" style={{ fontSize: "clamp(84px,28vw,170px)", color: "#ffffff", textShadow: `${glow(banner.color, 1.3)}, 0 6px 0 rgba(10,30,70,0.6)`, transform: "skewX(-7deg)" }}>{banner.title}</p>
          </div>
        ) : (
          <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "26%" : banner.kind === "info" ? "max(150px, 22%)" : "21%", animation: `sdBanner ${banner.dur}s ease-out forwards` }}>
            <div className={`relative w-full overflow-hidden rounded-[18px] ${banner.kind === "info" ? "max-w-xs px-5 py-2" : "max-w-md px-6 py-3"}`} style={{ background: "linear-gradient(180deg, rgba(8,24,52,0.86), rgba(8,20,44,0.74))", border: `2px solid ${banner.color}`, boxShadow: `0 0 18px ${banner.color}55` }}>
              <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: `linear-gradient(90deg, transparent, ${banner.color}44, transparent)`, animation: "sdSweep 1.2s ease-out 1" }} />
              <p className={`relative font-black italic leading-[0.95] tracking-tight ${banner.kind === "info" ? "text-[clamp(20px,6vw,30px)]" : "text-[clamp(30px,9.5vw,54px)]"}`} style={{ color: "#ffffff", textShadow: glow(banner.color, 0.8), transform: "skewX(-6deg)", animation: banner.kind === "fail" ? "sdShake 0.3s steps(3) 3" : undefined }}>{banner.title}</p>
              {banner.sub2 && <p className={`relative mt-1 font-bold ${banner.kind === "info" ? "text-[12px]" : "text-[13px]"}`} style={{ color: banner.color }}>{banner.sub2}</p>}
              {banner.sub && <p className={`relative mt-0.5 font-semibold text-white/92 ${banner.kind === "info" ? "text-[11px]" : "text-[13px]"}`}>{banner.sub}</p>}
            </div>
          </div>
        )
      )}
      <style>{`@keyframes sdBanner { 0% { opacity: 0; transform: translateY(-24px) scale(0.92); } 8% { opacity: 1; transform: translateY(3px) scale(1.02); } 14% { transform: translateY(0) scale(1); } 86% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; transform: translateY(-16px); } }
@keyframes sdCount { 0% { opacity: 0; transform: scale(1.8); } 18% { opacity: 1; transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: scale(0.85); } }
@keyframes sdPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes sdPop { 0% { opacity: 0; transform: translateY(14px) scale(0.7); } 14% { opacity: 1; transform: translateY(0) scale(1.08); } 24% { transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-26px); } }
@keyframes sdSweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(320%); } }
@keyframes sdShake { 0% { transform: translateX(-3px) skewX(-6deg); } 50% { transform: translateX(3px) skewX(-6deg); } 100% { transform: translateX(0) skewX(-6deg); } }
@keyframes sdSwipe { 0%, 100% { transform: translate(-30px, 18px) rotate(-8deg); } 25% { transform: translate(0, -22px); } 50% { transform: translate(30px, 18px) rotate(8deg); } 75% { transform: translate(0, 30px); } }`}</style>
    </div>
  );
}

/** the big number on the left: what this stage is about */
function MainChip({ hud, acc }: { hud: Hud; acc: string }) {
  let big = `${Math.round(hud.prog * 100)}%`, small = "COURSE", col = "#ffffff", warn = false;
  if (hud.clock >= 0) { big = `${hud.clock}`; small = "SEC LEFT"; col = hud.clockLow ? "#ff6a5a" : "#ffffff"; warn = hud.clockLow; }
  if (hud.rings) { big = `${hud.rings.got}/${hud.rings.goal}`; small = `RINGS · ${hud.rings.total - hud.rings.got - hud.rings.missed} LEFT`; col = hud.rings.got >= hud.rings.goal ? "#7affa0" : "#ffd23a"; }
  if (hud.glintGoal) { big = `${hud.glints}`; small = `/ ${hud.glintGoal} GLINTS`; col = hud.glints >= hud.glintGoal ? "#7affa0" : "#ffe07a"; }
  if (hud.field) { big = `P${hud.place}`; small = `/ ${hud.field}`; col = hud.place <= 1 ? "#7affa0" : "#ffffff"; }
  if (hud.boss) { big = `${hud.boss.max - hud.boss.hp}/${hud.boss.max}`; small = "RUNES"; col = "#ffb0ff"; }
  if (hud.storm >= 0) { big = `${Math.round(hud.prog * 100)}%`; small = "ESCAPE"; col = hud.storm > 0.7 ? "#ff6a5a" : "#ffffff"; warn = hud.storm > 0.7; }
  return (
    <div className={`flex shrink-0 flex-col items-center justify-center px-2.5 py-1 ${PANEL}`} style={{ borderColor: `${acc}88`, minWidth: 78, animation: warn ? "sdPulse 0.5s ease-in-out infinite" : undefined }}>
      <p key={big} className="text-[27px] font-black italic leading-none tabular-nums" style={{ color: col, textShadow: glow(col, 0.4), animation: "sdPulse 0.3s ease-out 1" }}>{big}</p>
      <p className="max-w-[96px] truncate text-[9px] font-black italic text-white/75">{small}</p>
    </div>
  );
}
/** your hearts: five slots, the last one beating */
function Hearts({ n }: { n: number }) {
  const last = useRef(n), [fx, setFx] = useState<{ k: "lose" | "gain"; id: number } | null>(null);
  useEffect(() => { if (n !== last.current) setFx({ k: n < last.current ? "lose" : "gain", id: Date.now() }); last.current = n; }, [n]);
  return (
    <div key={fx?.id ?? 0} className={`flex items-center gap-[3px] px-2 py-[5px] ${PANEL}`} style={{ borderColor: n <= 1 ? "#ff4a6a" : undefined, animation: fx?.k === "lose" ? "sdShake 0.12s linear 3" : fx?.k === "gain" ? "sdPulse 0.35s ease-out 1" : undefined }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="text-[15px] leading-none" style={{ opacity: i < n ? 1 : 0.22, filter: i < n ? "drop-shadow(0 0 4px #ff3a6a)" : "grayscale(1)", animation: i === n - 1 && n <= 1 ? "sdPulse 0.7s ease-in-out infinite" : undefined }}>❤️</span>
      ))}
    </div>
  );
}
/** the Origami Dragon's paper: tears with every rune */
function BossBar({ boss, col }: { boss: { name: string; hp: number; max: number }; col: string }) {
  return (
    <div className={`flex items-center gap-1.5 px-2 py-[5px] ${PANEL}`} style={{ borderColor: `${col}88` }}>
      <span className="text-[13px] leading-none">🐉</span>
      <span className="max-w-[90px] truncate text-[10px] font-black italic" style={{ color: col }}>{boss.name}</span>
      <span className="relative h-[8px] w-[86px] overflow-hidden rounded-[3px] bg-white/15">
        <span className="absolute inset-y-0 left-0 rounded-[3px] transition-[width] duration-300" style={{ width: `${(boss.hp / boss.max) * 100}%`, background: col, boxShadow: `0 0 6px ${col}` }} />
      </span>
    </div>
  );
}
/** the storm behind you: fills up as it closes in */
function StormBar({ k }: { k: number }) {
  const col = k > 0.7 ? "#ff3a2a" : k > 0.4 ? "#ffb02e" : "#9ad0ff";
  return (
    <div className={`flex items-center gap-1.5 px-2 py-[5px] ${PANEL}`} style={{ borderColor: `${col}88`, animation: k > 0.7 ? "sdPulse 0.5s ease-in-out infinite" : undefined }}>
      <span className="text-[13px] leading-none">🌪️</span>
      <span className="relative h-[8px] w-[96px] overflow-hidden rounded-[3px] bg-white/15">
        <span className="absolute inset-y-0 left-0 rounded-[3px] transition-[width] duration-200" style={{ width: `${k * 100}%`, background: col, boxShadow: `0 0 6px ${col}` }} />
      </span>
      <span className="text-[9px] font-black text-white/75">{k > 0.7 ? "CLOSE!" : "BEHIND"}</span>
    </div>
  );
}
