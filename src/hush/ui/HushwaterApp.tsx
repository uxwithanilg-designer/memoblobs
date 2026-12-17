"use client";
// Hushwater — the app shell, made for phones first: a title screen over a live crossing (a runner hopping across the
// flooded room by itself while the camera drifts round it) with PLAY / CONTINUE, the skin shop (try a raincoat on the
// live runner before you buy it), look speed and sprint settings, and your pearls; then the HUD: the stage and what it
// asks, a chip for the goal (valves, the rising water, the lights, your catches), your breaths, stamina and pearls, a
// dark vignette that closes in as the Murk gets near. Thumb the left side to walk (push it all the way to sprint), drag
// the right side to look; the big JUMP button jumps, FLARE / GLOW / LEAP show up when you carry them. In a Hunt you are
// the Murk: GRAB, DASH, ECHO and hold LISTEN. Keys: WASD / arrows walk, Shift sprints, Space jumps, F flare, G glow,
// Q leap; in a Hunt Space / F grabs, Q dashes, E echoes, hold R listens. The mouse locks to the game and looks.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { assistFor, useHushwater, useHushwaterHydrated } from "../save";
import { HU_SFX, HwSession, huSound, type Banner, type Hud, type Pop } from "../session";
import { SKINS, skinById, type Skin } from "../skins";
import { KIND_ICON, KIND_NAME, KIND_TIP, goalText, stageDef, worldLabel } from "../stages";
import { WORLDS } from "../worlds";

const FONT = `"Segoe UI", "SF Pro Rounded", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`;
const DISPLAY = `"Arial Rounded MT Bold", "Segoe UI Black", "SF Pro Rounded", system-ui, "Helvetica Neue", Arial, sans-serif`;
const PANEL = "rounded-[14px] border border-white/35 bg-[#06202c]/55 backdrop-blur-[4px]";
const OUT = "0 2px 0 rgba(0,10,20,0.6), 0 0 3px rgba(0,10,20,0.9)";
const PEARL = "#ffe8d8";
const AQUA = "#5ae8ff";
const TIPS: Record<string, { icon: string; text: string }> = {
  move: { icon: "👆", text: "Left thumb walks — push it all the way to sprint. Drag the right side to look. JUMP jumps tile to tile." },
  huntmove: { icon: "👁️", text: "You're the Murk. Left thumb swims, the right side looks. GRAB anyone close to the water." },
  water: { icon: "🌊", text: "In the water it always finds you. Swim to the nearest low edge and you climb out by yourself." },
  sink: { icon: "🟩", text: "Green tiles sink a moment after you land — keep moving!" },
  glass: { icon: "🧊", text: "Glass tiles crack and shatter under you. Don't stop on them." },
  float: { icon: "🛟", text: "Mats bob and drift. Jump on as one comes by." },
  board: { icon: "🤸", text: "Diving boards launch you high and far. Aim before you run off the end!" },
  valve: { icon: "🔧", text: "Stand on the valve to turn it. Turn them all and the gate over the slide lifts." },
  peek: { icon: "👀", text: "Eyes in the fog… it's watching. Keep your feet dry." },
  hear: { icon: "👂", text: "It heard you. Splashes and swimming are loud — sprinting on wet tiles too." },
  dark: { icon: "🔦", text: "Lights out. Your glowstick is all you have — and it can hear you better in the dark." },
  deep: { icon: "🔴", text: "A red ring under your tile means it's about to slam it. Jump off!" },
  flare: { icon: "🔥", text: "FLARE throws a burning flare ahead — the Murk can't stand it and swims off." },
  glow: { icon: "💡", text: "GLOW lets you see its eyes through walls and fog for a while." },
  leap: { icon: "⤴", text: "LEAP makes your next jump a huge one." },
  listen: { icon: "👂", text: "Hold LISTEN: you stop still and hear every footstep — the runners light up." },
};

export default function HushwaterApp(props: { slug: string; title: string }) {
  void props;
  const ready = useHushwaterHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useHushwater();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [sheet, setSheet] = useState<"" | "shop" | "settings">("");
  const [trying, setTrying] = useState<string | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [listening, setListening] = useState(false);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const dark = useRef<HTMLDivElement>(null);
  const sess = useRef<HwSession | null>(null);
  const moveP = useRef<{ x0: number; y0: number; id: number } | null>(null);
  const lookP = useRef<{ lx: number; ly: number; id: number } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Filling the pools");
    void audio.preload(HU_SFX.map(huSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = useHushwater.getState();
    if (st.tips.includes(key) || sess.current?.isAuto || screenRef.current !== "game") return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useHushwater.getState();
    const s = new HwSession(host.current, {
      stage: st.stage, title: true,
      skin: () => useHushwater.getState().skin,
      sens: () => useHushwater.getState().sens,
      autoSprint: () => false,
      assist: (n) => assistFor(n),
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onPop: (p) => setPops((l) => [...l.slice(-2), p]),
      onBars: (k) => { const h = `${Math.round(k * 7)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, pearls) => {
        if (sess.current?.isAuto) return;
        useHushwater.getState().cleared(def.n, pearls, def.kind);
        useProfile.getState().earnCoins(Math.round(pearls / 4));
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: (def, pearls) => { if (!sess.current?.isAuto) useHushwater.getState().failed(def.n, pearls); },
      onCaught: () => { if (!sess.current?.isAuto) useHushwater.getState().gotCaught(); },
      onStageStart: (def) => {
        setTip(null); setPops([]); setListening(false);
        if (sess.current?.isAuto) return;
        showTip(`k:${def.kind}`, { icon: KIND_ICON[def.kind], text: KIND_TIP[def.kind] }, 6200);
      },
      onTip: (key) => { const t = TIPS[key]; if (t) showTip(key, t, key === "move" || key === "huntmove" ? 900 : 200); },
      onFlash: (kind) => {
        if (kind === "win" || kind === "white") { white.current?.animate([{ opacity: 0 }, { opacity: kind === "white" ? 0.9 : 0.4 }, { opacity: 0 }], { duration: kind === "white" ? 600 : 800, easing: "ease-out" }); return; }
        if (kind === "dark") { dark.current?.animate([{ opacity: 0.85 }, { opacity: 0 }], { duration: 900, easing: "ease-out" }); return; }
        flash.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: "ease-out" });
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready, showTip]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 7000); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { if (!pops.length) return; const t = window.setTimeout(() => setPops((l) => l.slice(1)), 1500); return () => window.clearTimeout(t); }, [pops]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); if (paused && document.pointerLockElement) document.exitPointerLock(); }, [paused]);
  // the shop: the live runner wears the skin you're looking at
  useEffect(() => { sess.current?.setSkin(trying ?? save.skin); }, [trying, save.skin]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    if (document.pointerLockElement) document.exitPointerLock();
    s.load(useHushwater.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setPops([]); setListening(false);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(huSound("select"), { gain: 0.6 });
    const st = useHushwater.getState();
    st.started();
    setSheet(""); setTrying(null);
    setScreen("game");
    s.start(st.stage);
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; audio.play(huSound("select"), { gain: 0.6 }); s.start(s.def.n); } },
      { id: "title", label: "Title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- touch: the left part walks (a floating stick), the rest looks
  const R = 56;
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game") return;
    const s = sess.current; if (!s) return;
    if (e.pointerType === "mouse") {
      const el = host.current;
      if (el && document.pointerLockElement !== el) { try { void (el.requestPointerLock as () => Promise<void> | void)?.call(el); } catch { /* not here: drag to look */ } }
      else if (e.button === 0 && s.s.hunt) s.grab();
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
      const k = Math.min(1, Math.hypot(dx, dy) / R);
      const ang = Math.atan2(dy, dx);
      s.stick(Math.cos(ang) * k, -Math.sin(ang) * k);
      setStick({ x: m.x0, y: m.y0, dx: Math.cos(ang) * Math.min(R, Math.hypot(dx, dy)), dy: Math.sin(ang) * Math.min(R, Math.hypot(dx, dy)) });
      return;
    }
    const L = lookP.current;
    if (L && L.id === e.pointerId) { s.look(e.clientX - L.lx, e.clientY - L.ly); L.lx = e.clientX; L.ly = e.clientY; }
  };
  const onUp = (e: React.PointerEvent) => {
    if (moveP.current?.id === e.pointerId) { moveP.current = null; sess.current?.stick(0, 0); setStick(null); }
    if (lookP.current?.id === e.pointerId) lookP.current = null;
  };
  useEffect(() => {
    const held = new Set<string>();
    const apply = () => {
      const l = held.has("l"), r = held.has("r"), u = held.has("u"), d = held.has("d");
      sess.current?.keys(l && !r ? -1 : r && !l ? 1 : 0, u && !d ? 1 : d && !u ? -1 : 0, held.has("sprint"));
      const li = held.has("listen"); sess.current?.listen(li); setListening(li);
    };
    const map = (k: string) => (k === "ArrowLeft" || k === "a" || k === "A" ? "l" : k === "ArrowRight" || k === "d" || k === "D" ? "r" : k === "ArrowUp" || k === "w" || k === "W" ? "u" : k === "ArrowDown" || k === "s" || k === "S" ? "d" : k === "Shift" ? "sprint" : k === "r" || k === "R" || k === "Control" ? "listen" : "");
    const kd = (e: KeyboardEvent) => {
      if (screenRef.current !== "game") return;
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      const s = sess.current; if (!s) return;
      const hunt = s.s.hunt;
      if (e.key === " " || e.code === "Space") { e.preventDefault(); e.stopPropagation(); if (!e.repeat) { if (hunt && s.phase === "play") s.grab(); else s.jump(); } return; }
      if (!e.repeat) {
        const k = e.key.toLowerCase();
        if (hunt) {
          if (k === "f") { e.preventDefault(); s.grab(); return; }
          if (k === "q") { e.preventDefault(); s.dash(); return; }
          if (k === "e") { e.preventDefault(); s.echo(); return; }
        } else {
          if (k === "f") { e.preventDefault(); s.flare(); return; }
          if (k === "g") { e.preventDefault(); s.glow(); return; }
          if (k === "q" || k === "e") { e.preventDefault(); s.leap(); return; }
        }
      }
      const k = map(e.key); if (!k) return; e.preventDefault(); held.add(k); apply();
    };
    const ku = (e: KeyboardEvent) => { if (e.key === " ") { e.preventDefault(); e.stopPropagation(); return; } const k = map(e.key); if (!k) return; held.delete(k); apply(); };
    const blur = () => { held.clear(); apply(); };
    window.addEventListener("keydown", kd, true); window.addEventListener("keyup", ku, true); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", kd, true); window.removeEventListener("keyup", ku, true); window.removeEventListener("blur", blur); };
  }, []);
  const press = (e: React.PointerEvent, k: "jump" | "flare" | "glow" | "leap" | "grab" | "dash" | "echo") => {
    e.stopPropagation(); e.preventDefault();
    const s = sess.current; if (!s) return;
    s[k]();
    try { navigator.vibrate?.(8); } catch { /* ok */ }
  };
  const listenDown = (e: React.PointerEvent) => { e.stopPropagation(); e.preventDefault(); try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ } sess.current?.listen(true); setListening(true); };
  const listenUp = (e: React.PointerEvent) => { e.stopPropagation(); sess.current?.listen(false); setListening(false); };

  const stageN = save.stage;
  const def = stageDef(stageN);
  const W = WORLDS[def.w];
  const playing = screen === "game" && hud;
  const acc = hud ? hud.acc : W.accent;
  const hiddenHud = hud ? hud.phase === "intro" || hud.phase === "clear" || hud.phase === "caught" : true;
  const wearing = skinById(trying ?? save.skin);
  const danger = playing && hud.phase === "play" && !hud.auto ? (hud.hunt ? 0 : hud.danger) : 0;

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-[#04121a] text-white" style={{ fontFamily: FONT }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(0,12,20,0.45) 100%)" }} />
      {/* it's close: the edges close in, darker and colder */}
      <div className="pointer-events-none absolute inset-0 transition-opacity duration-300" style={{ opacity: danger, background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 38%, rgba(0,10,18,0.85) 100%)" }} />
      {playing && hud.danger > 0.65 && hud.phase === "play" && !hud.hunt && !hud.auto && (
        <div className="pointer-events-none absolute inset-0" style={{ boxShadow: "inset 0 0 110px rgba(200,20,40,0.42)", animation: "hwBeat 0.8s ease-in-out infinite" }} />
      )}
      {playing && hud.wet && hud.phase === "play" && (
        <div className="pointer-events-none absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(40,140,180,0.08), rgba(10,60,90,0.28))" }} />
      )}
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0, boxShadow: "inset 0 0 140px rgba(200,20,40,0.8)", background: "rgba(40,0,10,0.25)" }} />
      <div ref={dark} className="pointer-events-none absolute inset-0 bg-[#00080c]" style={{ opacity: 0 }} />
      <div ref={white} className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: 0 }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-black" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-black" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && !sheet && (
        <div className="hw-title absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(0,20,30,0.72) 0%, rgba(0,0,0,0) 36%, rgba(0,0,0,0) 50%, rgba(0,14,22,0.86) 100%)" }}>
          <div className="hw-head mt-8 flex flex-col items-center">
            <p className="text-[11px] font-bold tracking-[0.42em] text-white/80" style={{ textShadow: OUT }}>MOMOBLOBS</p>
            <Logo />
            <p className="mt-1 rounded-full border border-[#5ae8ff]/80 bg-[#0a3a4a]/80 px-4 py-0.5 text-[11px] font-black tracking-[0.32em] text-[#bff6ff]" style={{ boxShadow: "0 0 18px rgba(90,232,255,0.35)" }}>FLOODED ESCAPE 3D</p>
            <p className="hw-desc mt-3 max-w-xs text-[13px] font-semibold leading-snug text-white/95" style={{ textShadow: OUT }}>Cross the flooded halls tile by tile — and never touch the water. Something is under it, and it hears every splash. 20 flooded worlds, 1000+ stages, then endless remix. Sometimes, you are the thing in the water.</p>
          </div>
          <div className="hw-menu flex w-full max-w-sm flex-col items-center gap-2.5">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`} style={{ borderColor: `${W.accent}aa` }}>
              <p className="text-[11px] font-black tracking-[0.16em]" style={{ color: W.accent, textShadow: OUT }}>{def.remix ? "ENDLESS REMIX" : `WORLD ${def.w + 1} / ${WORLDS.length}`}</p>
              <p className="text-[21px] font-black leading-tight" style={{ fontFamily: DISPLAY, textShadow: OUT }}>{worldLabel(def)}</p>
              <p className="mt-0.5 text-[12px] font-semibold text-white/90">{KIND_ICON[def.kind]} Stage {stageN} · {KIND_NAME[def.kind]}{def.kind === "deep" ? ` · ${def.boss}` : ""}</p>
              <p className="mt-0.5 truncate text-[11px] text-white/70">{goalText(def)}</p>
            </div>
            <button type="button" onClick={play} className="relative flex w-full items-center justify-center gap-3 rounded-[20px] border-2 border-[#bff6ff] px-6 py-3 transition active:translate-y-[3px] active:scale-[0.99]" style={{ background: "linear-gradient(180deg, #7af0ff, #1aa8d8)", boxShadow: "0 6px 0 #0a5a7a, 0 10px 30px rgba(90,232,255,0.3)" }}>
              <Play className="size-8 fill-[#02303e] text-[#02303e]" />
              <span className="text-left leading-tight text-[#02303e]">
                <span className="block text-[32px] font-black leading-none tracking-wide" style={{ fontFamily: DISPLAY }}>{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[12px] font-bold text-[#02303e]/75">Stage {stageN}{save.failStage === stageN && save.fails > 1 ? " · it's a little slower now" : ""}</span>
              </span>
            </button>
            <div className="flex w-full gap-2">
              <button type="button" onClick={() => { audio.ensure(); audio.play(huSound("tap"), { gain: 0.5 }); setSheet("shop"); }} className={`flex flex-1 items-center justify-center gap-2 px-3 py-2 text-[14px] font-black tracking-wide ${PANEL}`} style={{ textShadow: OUT }}>
                <SkinFace skin={skinById(save.skin)} size={30} /> SKINS
              </button>
              <div className={`flex flex-[1.2] flex-col items-center justify-center px-3 py-1.5 text-[11px] ${PANEL}`}>
                <span className="flex items-center gap-1 font-black" style={{ color: PEARL, textShadow: OUT }}><PearlIcon size={13} /> {save.pearls.toLocaleString("en-US")} pearls</span>
                <span className="font-semibold text-white/80">Best stage {save.best}</span>
              </div>
              <button type="button" aria-label="Settings" onClick={() => { audio.ensure(); audio.play(huSound("tap"), { gain: 0.5 }); setSheet("settings"); }} className={`grid w-12 place-items-center text-[20px] ${PANEL}`}>⚙</button>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- the skin shop (a sheet; the live runner above wears what you tap) */}
      {screen === "title" && sheet === "shop" && (
        <div className="absolute inset-x-0 bottom-0 flex max-h-[62%] flex-col rounded-t-[24px] border-t border-white/50 bg-[#05202c]/90 px-3 pt-3 backdrop-blur-md" style={{ paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <div>
              <p className="text-[24px] font-black leading-none tracking-wide" style={{ fontFamily: DISPLAY, textShadow: OUT }}>SKINS</p>
              <p className="text-[11px] text-white/70">{wearing.name} — {wearing.style === "coat" ? "raincoat" : wearing.style === "hood" ? "hoodie" : "wetsuit"}</p>
            </div>
            <p className="flex items-center gap-1 text-[15px] font-black" style={{ color: PEARL }}><PearlIcon size={16} /> {save.pearls.toLocaleString("en-US")}</p>
          </div>
          <div className="grid flex-1 grid-cols-3 content-start gap-2 overflow-y-auto pb-2 sm:grid-cols-4">
            {SKINS.map((k) => {
              const own = save.owned.includes(k.id), on = save.skin === k.id, look = (trying ?? save.skin) === k.id, can = save.pearls >= k.cost;
              return (
                <button key={k.id} type="button" onClick={() => {
                  audio.ensure();
                  if (own) { useHushwater.getState().wear(k.id); setTrying(null); audio.play(huSound("select"), { gain: 0.5 }); }
                  else if (look && useHushwater.getState().buy(k.id, k.cost)) { setTrying(null); audio.play(huSound("buy"), { gain: 0.6 }); }
                  else { setTrying(k.id); audio.play(huSound("tap"), { gain: 0.4 }); }
                }} className="flex flex-col items-center gap-0.5 rounded-[14px] border px-1 py-2 transition active:scale-95" style={{ borderColor: on ? AQUA : look ? "#ffffff" : "rgba(255,255,255,0.22)", background: on ? "rgba(90,232,255,0.14)" : "rgba(255,255,255,0.05)" }}>
                  <SkinFace skin={k} size={50} />
                  <span className="text-[12px] font-black">{k.name}</span>
                  <span className="text-[10px] font-bold" style={{ color: on ? AQUA : own ? "#ffffffaa" : look ? (can ? "#7aff9a" : "#ff9a9a") : can ? PEARL : "#ffffff66" }}>
                    {on ? "WEARING" : own ? "TAP TO WEAR" : look && can ? "TAP TO BUY" : <span className="inline-flex items-center gap-0.5"><PearlIcon size={10} /> {k.cost.toLocaleString("en-US")}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-2 text-center text-[11px] text-white/65">Tap a skin to try it on. Pearls come from the stages — the Deep pays the most.</p>
          <button type="button" onClick={() => { audio.play(huSound("tap"), { gain: 0.5 }); setSheet(""); setTrying(null); }} className="w-full rounded-[16px] border-2 border-[#bff6ff] py-3 text-[18px] font-black tracking-wide text-[#02303e]" style={{ background: "linear-gradient(180deg, #7af0ff, #1aa8d8)", boxShadow: "0 4px 0 #0a5a7a" }}>DONE</button>
        </div>
      )}
      {/* ---------------------------------------------------------------- settings */}
      {screen === "title" && sheet === "settings" && (
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-3 rounded-t-[24px] border-t border-white/50 bg-[#05202c]/92 px-4 pt-4 backdrop-blur-md" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }}>
          <p className="text-[22px] font-black tracking-wide" style={{ fontFamily: DISPLAY }}>SETTINGS</p>
          <label className="flex flex-col gap-1.5 text-[13px] font-bold">
            <span className="flex justify-between"><span>Look speed</span><span className="text-white/70">{save.sens.toFixed(1)}×</span></span>
            <input type="range" min={0.4} max={2.2} step={0.1} value={save.sens} onChange={(e) => useHushwater.getState().set({ sens: Number(e.target.value) })} className="w-full accent-[#5ae8ff]" />
          </label>
          <p className="text-[12px] leading-snug text-white/70">Walk with the left thumb; push it all the way to sprint (stamina refills when you stop). On a keyboard, hold Shift to sprint.</p>
          <button type="button" onClick={() => { audio.play(huSound("tap"), { gain: 0.5 }); setSheet(""); }} className="w-full rounded-[16px] border-2 border-[#bff6ff] py-3 text-[18px] font-black tracking-wide text-[#02303e]" style={{ background: "linear-gradient(180deg, #7af0ff, #1aa8d8)", boxShadow: "0 4px 0 #0a5a7a" }}>DONE</button>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {playing && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5 transition-opacity duration-500" style={{ paddingTop: "max(8px, env(safe-area-inset-top))", opacity: hiddenHud ? 0 : 1 }}>
            <div className="flex items-stretch gap-2 pr-11">
              <GoalChip hud={hud} acc={acc} />
              <div className={`min-w-0 max-w-[440px] flex-1 px-2.5 py-1.5 ${PANEL}`} style={{ borderColor: `${acc}99` }}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[14px] font-black" style={{ color: acc, fontFamily: DISPLAY, textShadow: OUT }}>STAGE {hud.n}</p>
                  <p className="min-w-0 truncate text-[11px] font-bold text-white">{hud.kindIcon} {hud.kindName}</p>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-white">{hud.valves > 0 && hud.gate && !hud.hunt ? "🔓 The gate is open — to the slide!" : hud.goal}</p>
                <p className="truncate text-[10px] text-white/65">{hud.world}{hud.twist ? ` · ${hud.twist}` : ""}</p>
              </div>
            </div>
            <div className="flex items-start justify-between gap-2">
              {hud.hunt ? <Catches hud={hud} /> : <Breaths n={hud.breaths} max={hud.maxBreaths} />}
              {!hud.hunt && (
                <div className={`flex items-center gap-1 px-2.5 py-[5px] text-[13px] font-black ${PANEL}`} style={{ color: PEARL, textShadow: OUT }}><PearlIcon size={14} /> {hud.pearls}<span className="text-[10px] text-white/55">/{hud.pearlsAll}</span></div>
              )}
            </div>
          </div>
          {/* the middle of the screen: a small dot, and stamina when you're using it */}
          {hud.phase === "play" && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <div className="size-[5px] rounded-full bg-white/70" style={{ boxShadow: "0 0 4px rgba(0,0,0,0.8)" }} />
            </div>
          )}
          {!hud.hunt && hud.phase === "play" && hud.stam < 0.99 && (
            <div className="pointer-events-none absolute left-1/2 top-[58%] h-[5px] w-[110px] -translate-x-1/2 overflow-hidden rounded-full bg-black/40">
              <div className="h-full rounded-full transition-[width] duration-150" style={{ width: `${hud.stam * 100}%`, background: hud.stam < 0.25 ? "#ff8a5a" : AQUA }} />
            </div>
          )}
          {/* pop-ups */}
          <div className="pointer-events-none absolute inset-x-0 top-[29%] flex flex-col items-center gap-1 px-4 text-center">
            {pops.map((p) => (
              <p key={p.id} className={`font-black tracking-wide ${p.big ? "text-[clamp(18px,5.6vw,28px)]" : "text-[clamp(14px,4.2vw,19px)]"}`} style={{ color: p.color, fontFamily: DISPLAY, textShadow: "0 3px 0 rgba(0,10,20,0.6), 0 0 4px rgba(0,10,20,0.95)", animation: "hwPop 1.5s ease-out forwards" }}>{p.text}</p>
            ))}
          </div>
          {/* the buttons */}
          <div className="pointer-events-none absolute bottom-0 right-0 flex items-end gap-3 px-3 transition-opacity duration-500" style={{ paddingBottom: "max(20px, calc(env(safe-area-inset-bottom) + 14px))", opacity: hiddenHud ? 0 : 1 }}>
            {hud.hunt ? (
              <>
                <div className="flex flex-col items-end gap-3">
                  <RoundBtn label="ECHO" icon="〰" ready={hud.echo} color="#7a8aff" onDown={(e) => press(e, "echo")} />
                  <button type="button" aria-label="Listen" onPointerDown={listenDown} onPointerUp={listenUp} onPointerCancel={listenUp} onLostPointerCapture={listenUp} onContextMenu={(e) => e.preventDefault()}
                    className="pointer-events-auto grid size-[64px] place-items-center rounded-full border-2 transition"
                    style={{ borderColor: listening ? "#ffe8a0" : "rgba(255,255,255,0.7)", background: listening ? "radial-gradient(circle, #ffe8a0, #b88a3a)" : "radial-gradient(circle, rgba(60,80,110,0.8), rgba(10,20,40,0.8))", transform: listening ? "scale(0.94)" : undefined }}>
                    <span className="text-center leading-none"><span className="block text-[20px]">👂</span><span className="mt-0.5 block text-[9px] font-black tracking-wider">LISTEN</span></span>
                  </button>
                </div>
                <div className="flex flex-col items-end gap-3">
                  <RoundBtn label="DASH" icon="»" ready={hud.dash} color="#3ae0ff" onDown={(e) => press(e, "dash")} />
                  <button type="button" aria-label="Grab" onPointerDown={(e) => press(e, "grab")} onContextMenu={(e) => e.preventDefault()}
                    className="pointer-events-auto grid size-[100px] place-items-center rounded-full border-[3px] transition active:scale-90"
                    style={{ borderColor: hud.canGrab ? "#ffe8ff" : "rgba(255,255,255,0.75)", background: hud.canGrab ? "radial-gradient(circle at 50% 35%, #e8a0ff, #8a2ad8)" : "radial-gradient(circle at 50% 35%, rgba(150,90,200,0.75), rgba(50,20,90,0.8))", boxShadow: hud.canGrab ? "0 0 30px rgba(200,120,255,0.75)" : "0 5px 0 rgba(30,10,60,0.6)", animation: hud.canGrab ? "hwPulse 0.6s ease-in-out infinite" : undefined }}>
                    <span className="text-center leading-none"><span className="block text-[32px]">🫳</span><span className="block text-[13px] font-black tracking-wider">GRAB</span></span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="flex flex-col items-end gap-2.5">
                  {hud.leaps > 0 && <RoundBtn label="LEAP" icon="⤴" count={hud.leaps} color="#ffcf3a" onDown={(e) => press(e, "leap")} />}
                  {hud.glows > 0 && <RoundBtn label="GLOW" icon="💡" count={hud.glows} color="#5ae8ff" onDown={(e) => press(e, "glow")} />}
                  {hud.flares > 0 && <RoundBtn label="FLARE" icon="🔥" count={hud.flares} color="#ff6a3a" onDown={(e) => press(e, "flare")} />}
                </div>
                <button type="button" aria-label="Jump" onPointerDown={(e) => press(e, "jump")} onContextMenu={(e) => e.preventDefault()}
                  className="pointer-events-auto grid size-[100px] place-items-center rounded-full border-[3px] border-[#bff6ff] transition active:scale-90"
                  style={{ background: "radial-gradient(circle at 50% 35%, #8af4ff, #1a8ac0)", boxShadow: "0 5px 0 #0a4a6a, 0 8px 22px rgba(0,0,0,0.3)" }}>
                  <span className="text-center leading-none"><span className="block text-[34px] font-black">⤒</span><span className="block text-[13px] font-black tracking-wider">JUMP</span></span>
                </button>
              </>
            )}
          </div>
          {stick && hud.phase === "play" && (
            <div className="pointer-events-none absolute" style={{ left: stick.x - R, top: stick.y - R, width: R * 2, height: R * 2 }}>
              <div className="absolute inset-0 rounded-full border-2 bg-white/[0.08]" style={{ borderColor: Math.hypot(stick.dx, stick.dy) > R * 0.93 ? AQUA : "rgba(255,255,255,0.5)" }} />
              <div className="absolute size-[48px] rounded-full border-2 border-white bg-white/80" style={{ left: R - 24 + stick.dx, top: R - 24 + stick.dy, boxShadow: "0 3px 8px rgba(0,0,0,0.3)" }} />
              {Math.hypot(stick.dx, stick.dy) > R * 0.93 && !hud.hunt && <p className="absolute inset-x-0 -top-5 text-center text-[10px] font-black tracking-wider" style={{ color: AQUA, textShadow: OUT }}>SPRINT</p>}
            </div>
          )}
          {!stick && hud.phase === "play" && hud.n <= 2 && !hud.auto && (
            <div className="pointer-events-none absolute flex flex-col items-center text-center" style={{ left: "9%", bottom: "max(110px, calc(env(safe-area-inset-bottom) + 100px))", opacity: 0.8 }}>
              <div className="grid size-[96px] place-items-center rounded-full border-2 border-dashed border-white/70 text-[12px] font-black text-white" style={{ textShadow: OUT, animation: "hwPulse 1.6s ease-in-out infinite" }}>WALK</div>
            </div>
          )}
          {tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-5" style={{ bottom: "max(150px, calc(env(safe-area-inset-bottom) + 144px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3.5 py-2.5 text-[12px] font-semibold leading-snug ${PANEL}`} style={{ borderColor: `${acc}aa`, background: "rgba(4,24,34,0.82)" }}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "22%" : "19%", animation: `hwBanner ${banner.dur}s ease-out forwards` }}>
          <div className="relative w-full max-w-md overflow-hidden rounded-[16px] border-2 px-6 py-3" style={{ background: "linear-gradient(180deg, rgba(6,40,56,0.9), rgba(2,16,24,0.88))", borderColor: banner.color, boxShadow: `0 0 34px ${banner.color}55` }}>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: "linear-gradient(90deg, transparent, rgba(190,246,255,0.18), transparent)", animation: "hwSweep 1.4s ease-out 1" }} />
            <p className="relative text-[clamp(26px,8.2vw,46px)] font-black leading-[0.95] tracking-wide" style={{ fontFamily: DISPLAY, color: "#ffffff", textShadow: `0 0 18px ${banner.color}, 0 3px 0 rgba(0,10,20,0.7)`, animation: banner.kind === "fail" ? "hwShake 0.3s steps(3) 3" : undefined }}>{banner.title}</p>
            {banner.sub2 && <p className="relative mt-1.5 text-[13px] font-black" style={{ color: banner.color }}>{banner.sub2}</p>}
            {banner.sub && <p className="relative mt-0.5 text-[13px] font-semibold text-white">{banner.sub}</p>}
          </div>
        </div>
      )}
      <style>{`@keyframes hwBanner { 0% { opacity: 0; transform: translateY(-20px) scale(0.92); filter: blur(4px); } 9% { opacity: 1; transform: translateY(2px) scale(1.03); filter: blur(0); } 15% { transform: translateY(0) scale(1); } 86% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; transform: translateY(-14px); } }
@keyframes hwPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.06); } }
@keyframes hwBeat { 0%, 100% { opacity: 0.55; } 50% { opacity: 1; } }
@keyframes hwPop { 0% { opacity: 0; transform: translateY(14px) scale(0.7); } 14% { opacity: 1; transform: translateY(0) scale(1.08); } 24% { transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-24px); } }
@keyframes hwSweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(320%); } }
@keyframes hwShake { 0% { transform: translateX(-4px); } 50% { transform: translateX(4px); } 100% { transform: translateX(0); } }
@keyframes hwRipple { 0%, 100% { transform: scaleY(-1) translateY(-2px) skewX(0deg); opacity: 0.28; } 50% { transform: scaleY(-1) translateY(-4px) skewX(6deg); opacity: 0.18; } }
@media (orientation: landscape) and (min-aspect-ratio: 13/10) { .hw-title { flex-direction: row; align-items: flex-end; justify-content: space-between; gap: 14px; background: linear-gradient(90deg, rgba(0,20,30,0.55) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,0) 55%, rgba(0,14,22,0.8) 100%) !important; padding-top: max(56px, env(safe-area-inset-top)) !important; padding-left: max(18px, env(safe-area-inset-left)); padding-right: max(18px, env(safe-area-inset-right)); } .hw-head { margin-top: 0; align-self: flex-start; align-items: flex-start; text-align: left; } .hw-menu { max-width: 380px; max-height: 100%; overflow-y: auto; } }
@media (orientation: landscape) and (max-height: 560px) { .hw-head h1, .hw-head p[aria-hidden] { font-size: 56px !important; } .hw-menu { gap: 6px; zoom: 0.82; } .hw-desc { display: none; } }
@media (orientation: landscape) and (max-height: 420px) { .hw-menu { zoom: 0.74; } }`}</style>
    </div>
  );
}

/** a pearl (drawn, so it shows the same everywhere) */
function PearlIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden className="inline-block shrink-0">
      <defs><radialGradient id="hwp" cx="35%" cy="30%" r="70%"><stop offset="0%" stopColor="#ffffff" /><stop offset="55%" stopColor="#f4e4dc" /><stop offset="100%" stopColor="#b8a4b8" /></radialGradient></defs>
      <circle cx={10} cy={10} r={8.5} fill="url(#hwp)" />
      <circle cx={7} cy={6.5} r={2.2} fill="#ffffff" opacity={0.9} />
    </svg>
  );
}
/** the logo: the word and its reflection in still water underneath */
function Logo() {
  return (
    <div className="relative mt-2 flex flex-col items-center" aria-label="Hushwater">
      <h1 className="font-black leading-none tracking-[0.06em]" style={{ fontFamily: DISPLAY, fontSize: "clamp(40px,13vw,92px)", color: "#e8fbff", textShadow: "0 0 24px rgba(90,232,255,0.55), 0 3px 0 #0a5a7a, 0 6px 0 rgba(0,20,30,0.6)" }}>HUSHWATER</h1>
      <p aria-hidden className="font-black leading-none tracking-[0.06em]" style={{ fontFamily: DISPLAY, fontSize: "clamp(40px,13vw,92px)", color: "#5ae8ff", filter: "blur(1.5px)", maskImage: "linear-gradient(180deg, rgba(0,0,0,0.8), transparent 70%)", WebkitMaskImage: "linear-gradient(180deg, rgba(0,0,0,0.8), transparent 70%)", animation: "hwRipple 3.2s ease-in-out infinite", marginTop: "-0.12em", height: "0.62em", overflow: "hidden" }}>HUSHWATER</p>
    </div>
  );
}
/** a skin: the hooded head and shoulders, the glowstick */
function SkinFace({ skin, size }: { skin: Skin; size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      <defs><radialGradient id={`g-${skin.id}`} cx="50%" cy="50%" r="50%"><stop offset="0%" stopColor={skin.glow} stopOpacity={0.9} /><stop offset="100%" stopColor={skin.glow} stopOpacity={0} /></radialGradient></defs>
      <circle cx={76} cy={70} r={22} fill={`url(#g-${skin.id})`} />
      <path d="M18 96 Q18 64 50 62 Q82 64 82 96 Z" fill={skin.coat} stroke="rgba(0,0,0,0.3)" strokeWidth={2} />
      <path d="M26 52 Q26 18 50 16 Q74 18 74 52 Q74 66 50 68 Q26 66 26 52 Z" fill={skin.style === "hood" ? skin.coat : skin.style === "suit" ? skin.coat : skin.trim} stroke="rgba(0,0,0,0.3)" strokeWidth={2} />
      <ellipse cx={50} cy={46} rx={15} ry={17} fill="#e8b896" />
      {skin.style === "suit" ? <rect x={33} y={36} width={34} height={11} rx={5} fill="#1a2a3a" stroke={skin.trim} strokeWidth={2} /> : <><circle cx={44} cy={45} r={2.6} fill="#1a1a2a" /><circle cx={56} cy={45} r={2.6} fill="#1a1a2a" /></>}
      <path d="M45 55 Q50 58 55 55" stroke="#1a1a2a" strokeWidth={2} fill="none" strokeLinecap="round" />
      <rect x={71} y={58} width={7} height={26} rx={3.5} fill={skin.glow} transform="rotate(18 74 71)" />
    </svg>
  );
}
/** the chip on the left: what this stage is about */
function GoalChip({ hud, acc }: { hud: Hud; acc: string }) {
  let big = "", small = "", col = "#ffffff", warn = false;
  switch (hud.kind) {
    case "valves": big = `${hud.valvesOn}/${hud.valves}`; small = hud.gate ? "GATE OPEN" : "🔧 VALVES"; col = hud.gate ? "#7aff9a" : "#ff8a5a"; break;
    case "flood": big = `${Math.round(hud.flood * 100)}%`; small = "🌧️ WATER UP"; col = hud.flood > 0.6 ? "#ff8a5a" : AQUA; warn = hud.flood > 0.75; break;
    case "dark": big = hud.dark ? "🔦" : "💡"; small = hud.dark ? "LIGHTS OUT" : "LIGHTS ON"; col = hud.dark ? "#ffcf3a" : "#ffffff"; warn = hud.dark; break;
    case "hunt": big = `${hud.caught}/${hud.need}`; small = "🫳 CAUGHT"; col = "#c87aff"; break;
    case "deep": big = "🌑"; small = "THE DEEP"; col = "#ff5a4a"; warn = hud.danger > 0.6; break;
    case "chase": big = "⚠"; small = "IT'S BEHIND"; col = "#ff5a4a"; warn = true; break;
    case "current": big = "🌀"; small = "CURRENT"; col = AQUA; break;
    default: big = "🌊"; small = "STAY DRY"; col = AQUA;
  }
  return (
    <div className={`flex shrink-0 flex-col items-center justify-center px-2.5 py-1 ${PANEL}`} style={{ borderColor: `${acc}aa`, minWidth: 80, animation: warn ? "hwPulse 0.8s ease-in-out infinite" : undefined }}>
      <p key={big} className="text-[24px] font-black leading-none tabular-nums" style={{ color: col, fontFamily: DISPLAY, textShadow: OUT, animation: "hwPulse 0.3s ease-out 1" }}>{big}</p>
      <p className="max-w-[96px] truncate text-[9px] font-black text-white/85">{small}</p>
    </div>
  );
}
function Breaths({ n, max }: { n: number; max: number }) {
  const last = useRef(n), [fx, setFx] = useState<{ k: "lose" | "gain"; id: number } | null>(null);
  useEffect(() => { if (n !== last.current) setFx({ k: n < last.current ? "lose" : "gain", id: Date.now() }); last.current = n; }, [n]);
  return (
    <div key={fx?.id ?? 0} className={`flex items-center gap-[4px] px-2 py-[5px] ${PANEL}`} style={{ borderColor: n <= 1 ? "#ff4a6a" : undefined, animation: fx?.k === "lose" ? "hwShake 0.12s linear 3" : undefined }}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className="inline-block size-[14px] rounded-full border" style={{ borderColor: i < n ? "#bff6ff" : "rgba(255,255,255,0.25)", background: i < n ? "radial-gradient(circle at 35% 30%, #ffffff, #5ae8ff 60%, #1a6a8a)" : "transparent", animation: i === n - 1 && n <= 1 ? "hwPulse 0.7s ease-in-out infinite" : undefined }} />
      ))}
      <span className="ml-0.5 text-[9px] font-black tracking-wider text-white/70">BREATHS</span>
    </div>
  );
}
function Catches({ hud }: { hud: Hud }) {
  return (
    <div className={`flex items-center gap-2 px-2.5 py-[5px] text-[12px] font-black ${PANEL}`} style={{ textShadow: OUT }}>
      <span style={{ color: "#c87aff" }}>🫳 {hud.caught}/{hud.need}</span>
      <span className="text-white/80">🏃 {hud.left} left</span>
      <span style={{ color: hud.escapes - hud.escaped <= 1 ? "#ff8a5a" : "#ffffffaa" }}>🛝 {hud.escaped}/{hud.escapes}</span>
    </div>
  );
}
function RoundBtn({ label, icon, color, count, ready, onDown }: { label: string; icon: string; color: string; count?: number; ready?: number; onDown: (e: React.PointerEvent) => void }) {
  const off = ready !== undefined && ready < 1;
  return (
    <button type="button" aria-label={label} onPointerDown={onDown} onContextMenu={(e) => e.preventDefault()}
      className="pointer-events-auto relative grid size-[64px] place-items-center overflow-hidden rounded-full border-2 border-white/75 transition active:scale-90"
      style={{ background: `radial-gradient(circle at 50% 35%, ${color}cc, ${color}55)`, opacity: off ? 0.6 : 1 }}>
      {off && <span className="absolute inset-x-0 bottom-0 bg-black/45" style={{ height: `${(1 - (ready ?? 1)) * 100}%` }} />}
      <span className="relative text-center leading-none"><span className="block text-[20px]">{icon}</span><span className="mt-0.5 block text-[9px] font-black tracking-wider">{label}</span></span>
      {count !== undefined && <span className="absolute right-0.5 top-0.5 grid size-[18px] place-items-center rounded-full bg-white text-[10px] font-black text-[#02303e]">{count}</span>}
    </button>
  );
}
