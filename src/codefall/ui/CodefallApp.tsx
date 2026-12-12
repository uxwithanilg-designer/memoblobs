"use client";
// Codefall Racer — the app shell, made for phones first: a title screen over a live race (a bot rides the road behind
// it) with PLAY / CONTINUE and the garage, then the race HUD: your place (or shards, the clock, the deletes, the
// wave, the Sentinel's core), the stage and its mode, a progress line with every rider's dot, a speedometer, and a
// big OVERCLOCK button that fills as you draft in light trails. Drag anywhere to steer; swipe up (or tap the button,
// or Space / W / ↑) to OVERCLOCK. Banners name each stage as it starts by itself; screen effects for hits, boosts, the
// system failure glitch and the dive into the code between stages.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { SKINS, type Skin } from "../bikes";
import { assistFor, useCodefall, useCodefallHydrated } from "../save";
import { CF_SFX, CfSession, cfSound, type Banner, type Hud } from "../session";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, goalText, stageDef, worldLabel } from "../stages";
import { DESIGNED, WORLDS } from "../worlds";

const MONO = `"Cascadia Code", "SF Mono", ui-monospace, Menlo, Consolas, "Roboto Mono", monospace`;
const PANEL = "rounded-xl border border-white/15 bg-black/55 backdrop-blur-[3px]";
const glow = (c: string, k = 1) => `0 0 ${6 * k}px ${c}, 0 0 ${16 * k}px ${c}`;
const TIPS: Record<string, { icon: string; text: string }> = {
  draft: { icon: "〰️", text: "Drafting! Riding in a light trail makes you faster and charges OVERCLOCK." },
  oc: { icon: "⚡", text: "OVERCLOCK is ready: tap the button or swipe up. You smash through blocks and take down rivals." },
  boss: { icon: "👁️", text: "Sentinel: dodge the falling blocks and lasers. When its core glows gold, OVERCLOCK and ride into it." },
  hurt: { icon: "💔", text: "Every crash costs a heart. Lose them all and the stage restarts. Grab the floating hearts to refill (up to 5)." },
  turbo: { icon: "🟡", text: "Turbo ring! Fly through the gold rings for your biggest boost." },
};

/** a light bike drawn in its colours (garage and title) */
function BikeIcon({ skin, size = 64 }: { skin: Skin; size?: number }) {
  const c = skin.col, f = skin.frame;
  const rw = f === "orb" ? 15 : 12, ry = f === "orb" ? 25 : 28;
  return (
    <svg width={size} height={size * 0.6} viewBox="0 0 100 60" aria-hidden style={{ filter: `drop-shadow(0 0 4px ${c})` }}>
      {f !== "hover" ? <><circle cx={22} cy={60 - ry} r={rw} fill="#05070a" stroke={c} strokeWidth={3} /><circle cx={78} cy={60 - ry} r={rw} fill="#05070a" stroke={c} strokeWidth={3} /></> :
        <><ellipse cx={22} cy={50} rx={15} ry={4} fill={c} opacity={0.8} /><ellipse cx={78} cy={50} rx={15} ry={4} fill={c} opacity={0.8} /></>}
      <path d={f === "blade" ? "M8 34 L40 22 L70 20 L94 30 L88 38 L12 40 Z" : f === "brute" ? "M10 28 L36 18 L72 18 L92 26 L92 38 L10 40 Z" : "M8 32 L36 20 L72 20 L94 30 L90 38 L10 40 Z"} fill="#0b0e14" stroke={c} strokeWidth={2.5} strokeLinejoin="round" />
      <path d="M36 22 L50 10 L62 12 L66 20" fill="none" stroke={skin.col2} strokeWidth={2.5} strokeLinecap="round" />
      <line x1={14} y1={33} x2={86} y2={31} stroke={c} strokeWidth={2} />
    </svg>
  );
}

export default function CodefallApp(props: { slug: string; title: string }) {
  void props;
  const ready = useCodefallHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useCodefall();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [garage, setGarage] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [hint, setHint] = useState(false);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const glitch = useRef<HTMLDivElement>(null);
  const rain = useRef<HTMLCanvasElement>(null);
  const sess = useRef<CfSession | null>(null);
  const drag = useRef<{ x: number; y: number; t: number; id: number; boosted: boolean } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Compiling the grid");
    void audio.preload(CF_SFX.map(cfSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = useCodefall.getState();
    if (st.tips.includes(key) || sess.current?.isAuto || screenRef.current !== "game") return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  const codeRain = useCallback((color: string) => {
    const c = rain.current; if (!c) return;
    const w = (c.width = c.clientWidth), h = (c.height = c.clientHeight);
    const g = c.getContext("2d"); if (!g) return;
    const cols = Math.ceil(w / 16), y = Array.from({ length: cols }, () => -Math.random() * h * 0.6);
    const chars = "01アイウエオカキクケコサシスセソ<>/{}#$%ABCDEF";
    const t0 = performance.now();
    c.style.opacity = "1";
    const step = (now: number) => {
      const k = (now - t0) / 1250;
      g.fillStyle = `rgba(0,0,0,${k < 0.55 ? 0.12 : 0.3})`; g.fillRect(0, 0, w, h);
      g.font = `700 16px ${MONO}`;
      for (let i = 0; i < cols; i++) {
        y[i] += 22 + (i % 5) * 4;
        g.fillStyle = "#ffffff"; g.fillText(chars[(Math.random() * chars.length) | 0], i * 16, y[i]);
        g.fillStyle = color; g.fillText(chars[(Math.random() * chars.length) | 0], i * 16, y[i] - 18);
      }
      c.style.opacity = String(k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4));
      if (k < 1) requestAnimationFrame(step); else { g.clearRect(0, 0, w, h); c.style.opacity = "0"; }
    };
    g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(0, 0, w, h);
    requestAnimationFrame(step);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useCodefall.getState();
    const s = new CfSession(host.current, {
      stage: st.stage, title: true,
      skin: () => SKINS.find((k) => k.id === useCodefall.getState().skin) ?? SKINS[0],
      assist: (n) => assistFor(n),
      hearts: () => useCodefall.getState().hearts,
      onHearts: (n) => { if (!sess.current?.isAuto) useCodefall.getState().setHearts(n); },
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onBars: (k) => { const h = `${Math.round(k * 7)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, bits, takedowns) => {
        if (sess.current?.isAuto) return;
        useCodefall.getState().cleared(def.n, bits, takedowns, def.type === "boss");
        useProfile.getState().earnCoins(Math.round(bits / 4));
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: (def, bits, takedowns) => { if (!sess.current?.isAuto) useCodefall.getState().failed(def.n, bits, takedowns); },
      onStageStart: (def) => {
        setTip(null);
        if (sess.current?.isAuto) return;
        if (def.n === 1) setHint(true);
        showTip(`t:${def.type}`, TYPE_TIP[def.type], 5600);
      },
      onTip: (key) => { const t = TIPS[key]; if (t) showTip(key, t, 300); },
      onFlash: (kind) => {
        if (kind === "dive") { codeRain(WORLDS[sess.current?.def.w ?? 0].code); return; }
        if (kind === "glitch") { glitch.current?.animate([{ opacity: 1 }, { opacity: 0.85 }, { opacity: 1 }, { opacity: 0 }], { duration: 1400, easing: "steps(6)" }); }
        const el = flash.current; if (!el) return;
        el.style.boxShadow = kind === "boost" ? "inset 0 0 70px rgba(200,255,255,0.55)" : `inset 0 0 ${kind === "glitch" ? 150 : 90}px rgba(255,30,70,0.85)`;
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: kind === "boost" ? 420 : kind === "glitch" ? 1400 : 650, easing: "ease-out" });
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready, showTip, codeRain]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 6500); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { if (!hint) return; const t = window.setTimeout(() => setHint(false), 12000); return () => window.clearTimeout(t); }, [hint]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.load(useCodefall.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setHint(false);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(cfSound("select"), { gain: 0.6 });
    const st = useCodefall.getState();
    st.started();
    setGarage(false);
    setScreen("game");
    s.start(st.stage);
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; audio.play(cfSound("select"), { gain: 0.6 }); s.start(s.def.n); } },
      { id: "title", label: "Title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: drag to steer, swipe up to OVERCLOCK
  const boost = useCallback(() => { if (sess.current?.boost()) try { navigator.vibrate?.(30); } catch { /* ok */ } }, []);
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, boosted: false };
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current, s = sess.current;
    if (!d || !s || d.id !== e.pointerId) return;
    s.steer(e.clientX - d.x);
    d.x = e.clientX;
    // a quick flick upwards
    const up = d.y - e.clientY;
    if (!d.boosted && up > 60 && performance.now() - d.t < 380) { d.boosted = true; boost(); }
    if (performance.now() - d.t > 380) { d.y = e.clientY; d.t = performance.now(); }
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
      const d = dirOf(e.key); if (!d) return; e.preventDefault(); held.add(d); apply();
    };
    const ku = (e: KeyboardEvent) => { const d = dirOf(e.key); if (!d) return; held.delete(d); apply(); };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); };
  }, [boost]);

  const stageN = save.stage;
  const def = stageDef(stageN);
  const W = WORLDS[def.w];
  const skin = SKINS.find((k) => k.id === save.skin) ?? SKINS[0];
  const playing = screen === "game" && hud;
  const edge = hud ? WORLDS[stageDef(hud.n).w].edge : W.edge;

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-black text-white" style={{ fontFamily: MONO }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(0,0,0,0.45) 100%)" }} />
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={glitch} className="pointer-events-none absolute inset-0" style={{ opacity: 0, background: "repeating-linear-gradient(0deg, rgba(255,40,80,0.16) 0 2px, rgba(0,0,0,0) 2px 5px), linear-gradient(90deg, rgba(255,0,60,0.12), rgba(0,255,255,0.08))", mixBlendMode: "screen" }} />
      <canvas ref={rain} className="pointer-events-none absolute inset-0 h-full w-full" style={{ opacity: 0 }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-black" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-black" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && !garage && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0.05) 52%, rgba(0,0,0,0.9) 100%)" }}>
          <div className="mt-10 flex flex-col items-center">
            <p className="text-[11px] font-bold tracking-[0.42em] text-white/80">MOMOBLOBS</p>
            <h1 className="mt-2 font-black italic leading-[0.84] tracking-tight" style={{ fontSize: "clamp(58px,17vw,120px)", transform: "skewX(-6deg)" }}>
              <span className="block" style={{ color: "#eafff0", textShadow: glow(W.code, 1.4), animation: "cfFlicker 5s infinite" }}>CODE</span>
              <span className="block" style={{ color: "#eafff0", textShadow: glow(W.code, 1.4) }}>FALL</span>
              <span className="mt-1 block text-[0.42em] tracking-[0.3em]" style={{ color: "#bff8ff", textShadow: glow("#2ee6ff") }}>RACER</span>
            </h1>
            <p className="mt-3 text-[12px] font-bold tracking-[0.28em]" style={{ color: W.code }}>NEON BIKE RACING 3D</p>
            <p className="mt-2 max-w-xs text-[13px] leading-snug text-white/90" style={{ textShadow: "0 1px 3px #000" }}>Race light bikes on a road that rains down out of the code. Draft in light trails, OVERCLOCK through rivals, outrun the collapse. 20 worlds, 1000+ stages, then endless remix.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-2.5">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`} style={{ borderColor: `${W.edge}66` }}>
              <p className="text-[11px] font-bold tracking-[0.16em]" style={{ color: W.edge }}>{stageN > DESIGNED ? "ENDLESS REMIX" : `WORLD ${def.w + 1} / ${WORLDS.length}`}</p>
              <p className="text-[21px] font-black leading-tight">{worldLabel(def)}</p>
              <p className="mt-0.5 text-[12px] text-white/80">{TYPE_ICON[def.type]} Stage {stageN} · {TYPE_NAME[def.type]}{def.type === "boss" ? ` · ${def.bossName}` : ""}</p>
              <p className="mt-0.5 truncate text-[11px] text-white/60">{goalText(def)}</p>
            </div>
            <button type="button" onClick={play} className="relative flex w-full items-center justify-center gap-3 rounded-2xl border-2 bg-black/70 px-6 py-3 transition active:scale-[0.98]" style={{ borderColor: W.edge, boxShadow: `${glow(W.edge, 0.9)}, inset 0 0 18px ${W.edge}55` }}>
              <Play className="size-7 fill-current" style={{ color: W.edge }} />
              <span className="text-left leading-tight">
                <span className="block text-[30px] font-black italic leading-none tracking-wide" style={{ color: "#ffffff", textShadow: glow(W.edge, 0.7) }}>{stageN > 1 ? "CONTINUE" : "RACE"}</span>
                <span className="block text-[12px] font-semibold text-white/80">Stage {stageN}{save.failStage === stageN && save.fails > 1 ? " · rivals ease off" : ""}</span>
              </span>
            </button>
            <div className="flex w-full gap-2">
              <button type="button" onClick={() => { audio.ensure(); audio.play(cfSound("tap"), { gain: 0.5 }); setGarage(true); }} className={`flex flex-1 items-center justify-center gap-2 px-3 py-2 text-[13px] font-bold ${PANEL}`}>
                <BikeIcon skin={skin} size={38} /> GARAGE
              </button>
              <div className={`flex flex-1 flex-col items-center justify-center px-3 py-1.5 text-[11px] ${PANEL}`}>
                <span className="font-bold text-[#ffd23a]">◆ {save.bits.toLocaleString("en-US")} bits</span>
                <span className="text-white/70">Best stage {save.best}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- garage */}
      {screen === "title" && garage && (
        <div className="absolute inset-0 flex flex-col bg-black/80 px-3 backdrop-blur-sm" style={{ paddingTop: "max(70px, calc(env(safe-area-inset-top) + 62px))", paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <p className="text-[24px] font-black italic leading-none tracking-wider" style={{ textShadow: glow("#2ee6ff", 0.6) }}>GARAGE</p>
            <p className="text-[14px] font-bold text-[#ffd23a]">◆ {save.bits.toLocaleString("en-US")} bits</p>
          </div>
          <div className="grid flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pb-2">
            {SKINS.map((k) => {
              const own = save.owned.includes(k.id), on = save.skin === k.id, can = save.bits >= k.cost;
              return (
                <button key={k.id} type="button" onClick={() => {
                  audio.ensure();
                  if (own) { useCodefall.getState().ride(k.id); audio.play(cfSound("select"), { gain: 0.5 }); }
                  else if (useCodefall.getState().buy(k.id, k.cost)) audio.play(cfSound("win"), { gain: 0.5 });
                  else audio.play(cfSound("tap"), { gain: 0.4 });
                }} className={`flex flex-col items-center gap-1 px-2 py-2.5 ${PANEL}`} style={{ borderColor: on ? k.col : undefined, boxShadow: on ? glow(k.col, 0.5) : undefined }}>
                  <BikeIcon skin={k} size={86} />
                  <span className="text-[13px] font-bold">{k.name}</span>
                  <span className="text-[11px] font-semibold" style={{ color: on ? k.col : own ? "#ffffffaa" : can ? "#ffd23a" : "#ffffff55" }}>{on ? "RIDING" : own ? "TAP TO RIDE" : `◆ ${k.cost.toLocaleString("en-US")}`}</span>
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-2 text-center text-[11px] text-white/60">Win races to earn bits. Shards, takedowns and podiums pay more.</p>
          <button type="button" onClick={() => { audio.play(cfSound("tap"), { gain: 0.5 }); setGarage(false); }} className="w-full rounded-2xl border-2 bg-black/70 py-3 text-[18px] font-black italic tracking-wide" style={{ borderColor: skin.col, boxShadow: glow(skin.col, 0.6) }}>DONE</button>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {playing && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5 transition-opacity duration-500" style={{ paddingTop: "max(8px, env(safe-area-inset-top))", opacity: hud.phase === "intro" || hud.phase === "dive" ? 0 : 1 }}>
            <div className="flex items-stretch gap-2 pr-11">
              <MainChip hud={hud} edge={edge} />
              <div className={`min-w-0 max-w-[440px] flex-1 px-2.5 py-1.5 ${PANEL}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[13px] font-black" style={{ color: edge }}>STAGE {hud.n}</p>
                  <p className="min-w-0 truncate text-[11px] font-semibold text-white/80">{hud.typeIcon} {hud.typeName}</p>
                </div>
                <div className="relative mt-1.5 h-[6px] rounded-full bg-white/12">
                  <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${hud.prog * 100}%`, background: edge, boxShadow: glow(edge, 0.4) }} />
                  {hud.dots.map((d, i) => (
                    <span key={i} className="absolute top-1/2 rounded-full" style={{ left: `${d.p * 100}%`, width: d.me ? 10 : 7, height: d.me ? 10 : 7, transform: "translate(-50%,-50%)", background: d.me ? "#ffffff" : d.col, boxShadow: d.me ? glow("#ffffff", 0.5) : `0 0 4px ${d.col}`, zIndex: d.me ? 2 : 1 }} />
                  ))}
                  <span className="absolute -top-[3px] right-0 h-3 w-[3px] rounded bg-white" />
                </div>
                <p className="mt-1 truncate text-[10px] text-white/70">{hud.world}{hud.remix ? " · REMIX" : ""}</p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <Hearts n={hud.hearts} max={hud.maxHearts} />
              <ModeChip hud={hud} />
            </div>
          </div>
          {/* speed and OVERCLOCK */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between px-3 transition-opacity duration-500" style={{ paddingBottom: "max(14px, calc(env(safe-area-inset-bottom) + 8px))", opacity: hud.phase === "intro" || hud.phase === "dive" ? 0 : 1 }}>
            <div className="flex flex-col items-start">
              <p className="text-[38px] font-black italic leading-none tabular-nums" style={{ color: hud.oc > 0 ? "#ffffff" : "#e8fbff", textShadow: glow(hud.oc > 0 ? "#ffffff" : edge, 0.6) }}>{hud.kmh}</p>
              <div className="mt-1 flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-white/70">KM/H</span>
                <span className="flex gap-[2px]">{Array.from({ length: 10 }, (_, i) => <span key={i} className="h-2.5 w-[5px] rounded-[1px]" style={{ background: i < hud.speedK * 10 ? (i > 7 ? "#ff4a6a" : i > 5 ? "#ffd23a" : edge) : "rgba(255,255,255,0.14)" }} />)}</span>
              </div>
              {hud.drafting && <p className="mt-1 text-[11px] font-bold tracking-widest" style={{ color: "#bfefff", textShadow: glow("#2ee6ff", 0.4) }}>〰 DRAFTING</p>}
            </div>
            <button type="button" aria-label="Overclock" onPointerDown={(e) => { e.stopPropagation(); boost(); }}
              className="pointer-events-auto relative grid size-[88px] place-items-center rounded-full bg-black/60 active:scale-95"
              style={{ boxShadow: hud.ocReady ? `${glow("#ffffff", 1)}, inset 0 0 20px ${edge}` : hud.oc > 0 ? glow(edge, 1) : "0 0 0 1px rgba(255,255,255,0.15)", animation: hud.ocReady ? "cfPulse 0.8s ease-in-out infinite" : undefined }}>
              <svg className="absolute inset-0" viewBox="0 0 88 88" aria-hidden>
                <circle cx={44} cy={44} r={39} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={6} />
                <circle cx={44} cy={44} r={39} fill="none" stroke={hud.oc > 0 ? "#ffffff" : edge} strokeWidth={6} strokeLinecap="round" strokeDasharray={`${(hud.oc > 0 ? hud.oc : hud.meter) * 245} 245`} transform="rotate(-90 44 44)" style={{ filter: `drop-shadow(0 0 4px ${edge})` }} />
              </svg>
              <span className="relative text-center leading-none">
                <span className="block text-[24px]">⚡</span>
                <span className="block text-[9px] font-black tracking-wider" style={{ color: hud.ocReady || hud.oc > 0 ? "#ffffff" : "rgba(255,255,255,0.6)" }}>{hud.oc > 0 ? "ACTIVE" : hud.ocReady ? "SWIPE ↑" : "OVERCLOCK"}</span>
              </span>
            </button>
          </div>
          {hint && hud.phase === "play" && !tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-8 text-center" style={{ bottom: "max(130px, calc(env(safe-area-inset-bottom) + 122px))" }}>
              <div className="text-3xl" style={{ animation: "cfSwipe 1.6s ease-in-out infinite" }}>👆</div>
              <p className="mt-1 text-[13px] font-bold leading-relaxed text-white" style={{ textShadow: "0 1px 3px #000" }}>Drag left and right to steer<br />Ride in light trails to charge ⚡</p>
            </div>
          )}
          {tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-5" style={{ bottom: "max(122px, calc(env(safe-area-inset-bottom) + 114px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3.5 py-2.5 text-[12px] font-semibold leading-snug ${PANEL}`} style={{ borderColor: `${edge}88` }}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        banner.kind === "count" ? (
          <div key={banner.id} className="pointer-events-none absolute inset-x-0 top-[30%] text-center" style={{ animation: `cfCount ${banner.dur}s ease-out forwards` }}>
            <p className="font-black italic leading-none" style={{ fontSize: "clamp(90px,30vw,170px)", color: "#ffffff", textShadow: glow(banner.color, 1.6) }}>{banner.title}</p>
          </div>
        ) : (
          <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "26%" : banner.kind === "info" ? "max(122px, 17%)" : "21%", animation: `cfBanner ${banner.dur}s ease-out forwards` }}>
            <div className={`relative w-full overflow-hidden rounded-2xl border-2 bg-black/70 backdrop-blur-[3px] ${banner.kind === "info" ? "max-w-xs px-3 py-2" : "max-w-md px-4 py-3"}`} style={{ borderColor: banner.color, boxShadow: `${glow(banner.color, 0.7)}, inset 0 0 22px ${banner.color}44` }}>
              <div className="pointer-events-none absolute inset-0 opacity-30" style={{ background: "repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0 1px, transparent 1px 4px)" }} />
              <p className={`relative font-black italic leading-[0.95] tracking-tight ${banner.kind === "info" ? "text-[clamp(20px,6vw,30px)]" : "text-[clamp(30px,9.5vw,54px)]"}`} style={{ color: "#ffffff", textShadow: glow(banner.color, 0.9), animation: banner.kind === "fail" ? "cfShake 0.3s steps(3) 3" : undefined }}>{banner.title}</p>
              {banner.sub2 && <p className={`relative mt-1 font-bold ${banner.kind === "info" ? "text-[12px]" : "text-[13px]"}`} style={{ color: banner.color }}>{banner.sub2}</p>}
              {banner.sub && <p className={`relative mt-0.5 font-semibold text-white/90 ${banner.kind === "info" ? "text-[11px]" : "text-[13px]"}`}>{banner.sub}</p>}
            </div>
          </div>
        )
      )}
      <style>{`@keyframes cfBanner { 0% { opacity: 0; transform: translateY(-12px) scale(0.94); clip-path: inset(0 0 100% 0); } 8% { opacity: 1; transform: translateY(0) scale(1.03); clip-path: inset(0 0 0 0); } 14% { transform: scale(1); } 86% { opacity: 1; } 100% { opacity: 0; transform: translateY(6px); } }
@keyframes cfCount { 0% { opacity: 0; transform: scale(1.8); } 18% { opacity: 1; transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: scale(0.85); } }
@keyframes cfPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes cfFlicker { 0%, 92%, 100% { opacity: 1; } 93% { opacity: 0.4; } 94% { opacity: 1; } 96% { opacity: 0.6; } }
@keyframes cfShake { 0% { transform: translateX(-3px); } 50% { transform: translateX(3px); } 100% { transform: translateX(0); } }
@keyframes cfSwipe { 0%, 100% { transform: translateX(-34px) rotate(-8deg); } 50% { transform: translateX(34px) rotate(8deg); } }`}</style>
    </div>
  );
}

/** the big number on the left: your place, or what this mode is about */
function MainChip({ hud, edge }: { hud: Hud; edge: string }) {
  let big = `P${hud.place}`, small = `/ ${hud.field}`, col = hud.place === 1 ? "#ffd23a" : "#ffffff";
  if (hud.type === "heist") { big = `${hud.bits}`; small = `/ ${hud.target} ◆`; col = hud.bits >= hud.target ? "#7affa0" : "#ffd23a"; }
  if (hud.type === "boss" && hud.boss) { big = `${hud.boss.hp}`; small = "CORE"; col = hud.boss.vuln ? "#ffd23a" : "#ff4a6a"; }
  if (hud.type === "pursuit" && hud.rival) { big = `${Math.max(0, hud.rival.gap)}m`; small = "GAP"; col = hud.rival.gap < 30 ? "#7affa0" : "#ffffff"; }
  return (
    <div className={`flex shrink-0 flex-col items-center justify-center px-2.5 py-1 ${PANEL}`} style={{ borderColor: `${edge}66`, minWidth: 74 }}>
      <p key={big} className="text-[28px] font-black italic leading-none tabular-nums" style={{ color: col, textShadow: glow(col, 0.5), animation: "cfPulse 0.3s ease-out 1" }}>{big}</p>
      <p className="text-[10px] font-bold text-white/70">{small}</p>
    </div>
  );
}
/** the mode's own readout: the clock, the next delete, the wave behind you, the Sentinel's core, the duel gap */
/** the hearts row: lose them all and the stage ends; the row shakes when you lose one and pops when you gain one */
function Hearts({ n, max }: { n: number; max: number }) {
  const last = useRef(n), [fx, setFx] = useState<{ k: "lose" | "gain"; id: number } | null>(null);
  useEffect(() => {
    if (n !== last.current) { setFx({ k: n < last.current ? "lose" : "gain", id: Date.now() }); last.current = n; }
  }, [n]);
  const low = n <= 1;
  return (
    <div key={fx?.id ?? 0} className={`flex items-center gap-[3px] self-start px-2 py-[5px] ${PANEL}`} style={{ borderColor: low ? "#ff4f8b" : "#ff4f8b44", animation: fx?.k === "lose" ? "cfShake 0.12s linear 3" : fx?.k === "gain" ? "cfPulse 0.35s ease-out 1" : low ? "cfPulse 0.8s ease-in-out infinite" : undefined }}>
      {Array.from({ length: max }, (_, i) => (
        <svg key={i} viewBox="0 0 24 22" width={i < n ? 17 : 13} height={i < n ? 16 : 12} aria-hidden="true" style={{ filter: i < n ? "drop-shadow(0 0 4px #ff4f8b)" : undefined, opacity: i < n ? 1 : 0.35 }}>
          <path d="M12 21 C 9 18, 1 13.5, 1 7.2 C 1 3.6, 3.7 1, 7 1 C 9.2 1, 11 2.3, 12 4.1 C 13 2.3, 14.8 1, 17 1 C 20.3 1, 23 3.6, 23 7.2 C 23 13.5, 15 18, 12 21 Z" fill={i < n ? "#ff4f8b" : "none"} stroke={i < n ? "#ffd0e0" : "#ffffff"} strokeWidth={i < n ? 1.2 : 1.6} />
        </svg>
      ))}
    </div>
  );
}
function ModeChip({ hud }: { hud: Hud }) {
  const chip = (content: React.ReactNode, col = "#ffffff", warn = false) => (
    <div className={`flex items-center gap-1.5 self-start px-2.5 py-1 text-[12px] font-bold tabular-nums ${PANEL}`} style={{ borderColor: warn ? "#ff4a6a" : `${col}55`, color: col, animation: warn ? "cfPulse 0.5s ease-in-out infinite" : undefined }}>{content}</div>
  );
  if (hud.clock >= 0) return chip(<>⏱ {hud.clock.toFixed(1)}s</>, hud.clock < 5 ? "#ff6a7a" : "#7affff", hud.clock < 5);
  if (hud.del >= 0) return chip(<>⛔ DELETE IN {hud.del}s{hud.delMe ? " · YOU'RE LAST!" : ""}</>, hud.delMe ? "#ff6a7a" : "#ffffff", hud.delMe && hud.del <= 3);
  if (hud.wave >= 0) return chip(<>🌋 COLLAPSE {hud.wave}m BEHIND</>, hud.wave < 50 ? "#ff6a7a" : "#ffb070", hud.wave < 40);
  if (hud.boss) return chip(<><span>👁 {hud.boss.name}</span><span className="flex gap-1">{Array.from({ length: hud.boss.max }, (_, i) => <span key={i} className="h-2 w-4 rounded-sm" style={{ background: i < hud.boss!.hp ? (hud.boss!.vuln ? "#ffd23a" : "#ff4a6a") : "rgba(255,255,255,0.15)" }} />)}</span>{hud.boss.vuln ? <span className="text-[#ffd23a]">CORE OPEN!</span> : null}</>, "#ff8a9a");
  if (hud.type === "duel" && hud.rival) return chip(<>⚔️ {hud.rival.name} {hud.rival.gap > 0 ? `${hud.rival.gap}m ahead` : `${-hud.rival.gap}m behind`}</>, hud.rival.gap > 0 ? "#ff8a9a" : "#7affa0");
  if (hud.type === "pursuit" && hud.rival) return chip(<>🎯 Catch {hud.rival.name} · OVERCLOCK into them</>, "#ffb070");
  if (hud.type === "heist") return chip(<>💠 Collect shards · {hud.goal}</>, "#ffd23a");
  return chip(<>🏁 {hud.goal}</>, "#ffffff");
}
