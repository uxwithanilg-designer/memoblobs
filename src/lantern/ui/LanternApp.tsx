"use client";
// Lanternlost — the app shell, made for phones first: a title screen over a live floor of the halls (Wren and her
// lantern walk the dark behind it) with PLAY / CONTINUE, the lantern shop and the Field Journal, then the HUD: the
// stage and what it asks, your hearts, the lantern's battery and your breath, flares, keycards, tokens, a minimap of
// what you've seen and an arrow to where you're going once you know. Put your thumb down anywhere to walk (a little
// to sneak, further to walk); hold SPRINT to run, tap FLARE to stun what's close, HIDE when you stand by a hiding
// place. Keys: WASD / arrows, Shift sprint, C sneak, E / Space hide, Q flare.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { LANTERNS, assistFor, lanternById, useLantern, useLanternHydrated } from "../save";
import { LN_SFX, LnSession, lnSound, type Banner, type Hud, type Pop } from "../session";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, goalText, stageDef, worldLabel } from "../stages";
import { KEY_COL } from "../render";
import { DESIGNED, MON_NAME, MON_NOTE, WORLDS, type MonKind } from "../worlds";

const FONT = `"Segoe UI", "SF Pro Display", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`;
const MONO = `"Cascadia Mono", "SF Mono", Consolas, "Courier New", monospace`;
const PANEL = "rounded-[14px] border border-white/15 bg-[#0c0b08]/60 backdrop-blur-[3px]";
const glow = (c: string, k = 1) => `0 0 ${6 * k}px ${c}, 0 0 ${16 * k}px ${c}`;
const AMBER = "#ffcf5a";
const MON_ICON: Record<MonKind, string> = { hummer: "💡", grinner: "😁", skitter: "🕷️", mimic: "✨", drifter: "👻", echo: "👣", watcher: "👁️", howler: "🐺", warden: "🔦" };
const MON_ORDER: MonKind[] = ["hummer", "skitter", "grinner", "mimic", "drifter", "watcher", "howler", "echo", "warden"];
const TIPS: Record<string, { icon: string; text: string }> = {
  move: { icon: "👆", text: "Put your thumb down anywhere and slide to walk — a little to sneak quietly. Hold SPRINT to run." },
  hide: { icon: "🚪", text: "Hidden! It can't find you in here — unless it saw you get in. Wait until it wanders off." },
  sneak: { icon: "🤫", text: "It heard you. Sprinting is loud — slide your thumb just a little to sneak in silence." },
  chase: { icon: "🏃", text: "RUN! Break its line of sight round a corner, then hide — or flare it when it gets close." },
  charge: { icon: "👁️", text: "The Warden charges in a straight line. Step sideways at the last moment and it slams into the wall." },
  flare: { icon: "🧨", text: "Flares stun everything close for a few seconds. You carry up to three between floors." },
  battery: { icon: "🔋", text: "Your lantern is fading. Batteries lie around the floor — grab one before it goes dark." },
  safe: { icon: "🏮", text: "Safe lamp! If something catches you, you'll wake up at the last one you passed." },
};

function Bar({ k, col, w = 70, warn = false }: { k: number; col: string; w?: number; warn?: boolean }) {
  return (
    <span className="relative inline-block h-[7px] overflow-hidden rounded-full bg-white/15" style={{ width: w, animation: warn ? "lnPulse 0.6s ease-in-out infinite" : undefined }}>
      <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(1, k)) * 100}%`, background: col, boxShadow: `0 0 5px ${col}` }} />
    </span>
  );
}

export default function LanternApp(props: { slug: string; title: string }) {
  void props;
  const ready = useLanternHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useLantern();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [panel, setPanel] = useState<"" | "shop" | "journal">("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [meet, setMeet] = useState<MonKind | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [sprinting, setSprinting] = useState(false);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const mini = useRef<HTMLCanvasElement>(null);
  const sess = useRef<LnSession | null>(null);
  const moveP = useRef<{ x0: number; y0: number; id: number } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Switching on the lights");
    void audio.preload(LN_SFX.map(lnSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = useLantern.getState();
    if (st.tips.includes(key) || sess.current?.isAuto || screenRef.current !== "game") return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useLantern.getState();
    const s = new LnSession(host.current, {
      stage: st.stage, title: true,
      lantern: () => useLantern.getState().lantern,
      hearts: () => useLantern.getState().hearts,
      flares: () => useLantern.getState().flares,
      assist: (n) => assistFor(n),
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onPop: (p) => { if (p.text) setPops((l) => [...l.slice(-2), p]); },
      onBars: (k) => { const h = `${Math.round(k * 7)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, tokens, hearts, flares, caught) => {
        if (sess.current?.isAuto) return;
        useLantern.getState().cleared(def.n, tokens, hearts, flares, def.type === "boss", caught);
        useProfile.getState().earnCoins(Math.round(tokens / 3));
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: (def, tokens, caught) => { if (!sess.current?.isAuto) useLantern.getState().failed(def.n, tokens, caught); },
      onStageStart: (def) => {
        setTip(null); setPops([]);
        if (sess.current?.isAuto) return;
        showTip(`t:${def.type}`, TYPE_TIP[def.type], 5600);
      },
      onTip: (key) => { const t = TIPS[key]; if (t) showTip(key, t, key === "move" ? 900 : 300); },
      onMeet: (k) => { if (sess.current?.isAuto || screenRef.current !== "game") return; if (useLantern.getState().met(k)) { setMeet(k); audio.play(lnSound("journal"), { gain: 0.5 }); } },
      onFlash: (kind) => {
        if (kind === "escape") { white.current?.animate([{ opacity: 0 }, { opacity: 0.85 }, { opacity: 0 }], { duration: 900, easing: "ease-out" }); return; }
        if (kind === "flare") { white.current?.animate([{ opacity: 0 }, { opacity: 0.55 }, { opacity: 0 }], { duration: 650, easing: "ease-out" }); return; }
        const el = flash.current; if (!el) return;
        el.style.boxShadow = kind === "caught" ? "inset 0 0 220px rgba(0,0,0,0.95), inset 0 0 90px rgba(200,0,0,0.75)" : kind === "seen" ? "inset 0 0 120px rgba(255,30,20,0.6)" : "inset 0 0 110px rgba(255,30,30,0.8)";
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: kind === "caught" ? 2000 : kind === "seen" ? 700 : 900, easing: "ease-out" });
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready, showTip]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 7000); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { if (!meet) return; const t = window.setTimeout(() => setMeet(null), 7500); return () => window.clearTimeout(t); }, [meet]);
  useEffect(() => { if (!pops.length) return; const t = window.setTimeout(() => setPops((l) => l.slice(1)), 1500); return () => window.clearTimeout(t); }, [pops]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);
  // the minimap
  useEffect(() => {
    if (screen !== "game") return;
    const id = window.setInterval(() => {
      const c = mini.current, s = sess.current; if (!c || !s) return;
      const box = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(box.width * dpr)) { c.width = Math.round(box.width * dpr); c.height = Math.round(box.height * dpr); }
      const g = c.getContext("2d"); if (!g) return;
      s.drawMap(g, c.width, c.height);
    }, 160);
    return () => window.clearInterval(id);
  }, [screen]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.load(useLantern.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setPops([]); setMeet(null); setStick(null); setSprinting(false); s.sprint(false); s.stick(0, 0);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(lnSound("select"), { gain: 0.6 });
    const st = useLantern.getState();
    st.started();
    setPanel("");
    setScreen("game");
    s.start(st.stage);
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; audio.play(lnSound("select"), { gain: 0.6 }); s.start(s.def.n); } },
      { id: "title", label: "Title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: a floating stick wherever your thumb lands
  const R = 54;
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game" || moveP.current) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ }
    moveP.current = { x0: e.clientX, y0: e.clientY, id: e.pointerId };
    setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 });
  };
  const onMove = (e: React.PointerEvent) => {
    const s = sess.current, m = moveP.current;
    if (!s || !m || m.id !== e.pointerId) return;
    let dx = e.clientX - m.x0, dy = e.clientY - m.y0;
    const l = Math.hypot(dx, dy);
    // the ring follows a thumb that slides away
    if (l > R * 1.2) { const k = (l - R * 1.2) / l; m.x0 += dx * k; m.y0 += dy * k; dx = e.clientX - m.x0; dy = e.clientY - m.y0; }
    const d = Math.hypot(dx, dy), k = Math.min(1, d / R), ang = Math.atan2(dy, dx);
    // a small dead zone, then a gentle curve so a light touch sneaks and a firm push walks
    const kk = k < 0.12 ? 0 : 0.12 + ((k - 0.12) / 0.88) * 0.88;
    s.stick(Math.cos(ang) * kk, Math.sin(ang) * kk);
    setStick({ x: m.x0, y: m.y0, dx: Math.cos(ang) * Math.min(R, d), dy: Math.sin(ang) * Math.min(R, d) });
  };
  const onUp = (e: React.PointerEvent) => {
    if (moveP.current?.id === e.pointerId) { moveP.current = null; sess.current?.stick(0, 0); setStick(null); }
  };
  useEffect(() => {
    const held = new Set<string>();
    const apply = () => {
      const l = held.has("l"), r = held.has("r"), u = held.has("u"), d = held.has("d");
      sess.current?.keys(l && !r ? -1 : r && !l ? 1 : 0, d && !u ? 1 : u && !d ? -1 : 0, held.has("run"), held.has("sneak"));
    };
    const map = (k: string) => (k === "ArrowLeft" || k === "a" || k === "A" ? "l" : k === "ArrowRight" || k === "d" || k === "D" ? "r" : k === "ArrowUp" || k === "w" || k === "W" ? "u" : k === "ArrowDown" || k === "s" || k === "S" ? "d" : k === "Shift" ? "run" : k === "c" || k === "C" || k === "Control" ? "sneak" : "");
    const kd = (e: KeyboardEvent) => {
      if (screenRef.current !== "game") return;
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "e" || e.key === "E" || e.key === " ") { e.preventDefault(); if (!e.repeat) sess.current?.act(); return; }
      if (e.key === "q" || e.key === "Q") { e.preventDefault(); if (!e.repeat) sess.current?.flare(); return; }
      const k = map(e.key); if (!k) return; e.preventDefault(); held.add(k); apply();
    };
    const ku = (e: KeyboardEvent) => { const k = map(e.key); if (!k) return; held.delete(k); apply(); };
    const blur = () => { held.clear(); apply(); };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); window.removeEventListener("blur", blur); };
  }, []);
  const press = (e: React.PointerEvent, k: "act" | "flare") => {
    e.stopPropagation(); e.preventDefault();
    if (k === "act") sess.current?.act(); else sess.current?.flare();
    try { navigator.vibrate?.(10); } catch { /* ok */ }
  };
  const sprint = (e: React.PointerEvent, on: boolean) => {
    e.stopPropagation(); e.preventDefault();
    if (on) { try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ } try { navigator.vibrate?.(8); } catch { /* ok */ } }
    sess.current?.sprint(on); setSprinting(on);
  };

  const stageN = save.stage;
  const def = stageDef(stageN);
  const W = WORLDS[def.w];
  const lamp = lanternById(save.lantern);
  const playing = screen === "game" && hud;
  const acc = hud ? WORLDS[stageDef(hud.n).w].lamp : W.lamp;
  const hiddenHud = hud ? hud.phase === "intro" || hud.phase === "escape" || hud.phase === "clear" : true;

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-[#070605] text-white" style={{ fontFamily: FONT, touchAction: "none" }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      {/* the edges of the dark; red and pulsing as something closes in */}
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 52%, rgba(0,0,0,0.55) 100%)" }} />
      {playing && hud.threat > 0.05 && hud.phase === "play" && (
        <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 ${70 + hud.threat * 120}px rgba(160,0,0,${0.2 + hud.threat * 0.45})`, animation: `lnBeat ${Math.max(0.4, 1 - hud.threat * 0.6)}s ease-in-out infinite` }} />
      )}
      {/* the old VHS look of the halls: grain and faint scanlines */}
      <div className="pointer-events-none absolute inset-0 opacity-[0.06] mix-blend-overlay" style={{ backgroundImage: "repeating-radial-gradient(circle at 17% 32%, #fff 0, #000 1px, #fff 2px)", animation: "lnGrain 0.4s steps(3) infinite" }} />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "repeating-linear-gradient(180deg, #000 0px, #000 1px, transparent 2px, transparent 4px)" }} />
      {playing && hud.hidden && (
        <div className="pointer-events-none absolute inset-0 flex items-end justify-center" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 22%, rgba(4,3,2,0.92) 62%)" }}>
          <p className="mb-[34vh] rounded-full bg-black/60 px-4 py-1 text-[13px] font-black tracking-[0.3em] text-white/85">HIDING</p>
        </div>
      )}
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={white} className="pointer-events-none absolute inset-0 bg-[#fff6dc]" style={{ opacity: 0, mixBlendMode: "screen" }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-black transition-[height] duration-300" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-black transition-[height] duration-300" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && !panel && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(8,6,2,0.78) 0%, rgba(0,0,0,0) 36%, rgba(0,0,0,0) 50%, rgba(6,5,3,0.9) 100%)" }}>
          <div className="mt-10 flex flex-col items-center">
            <p className="text-[11px] font-bold tracking-[0.42em] text-white/80">MOMOBLOBS</p>
            <h1 className="mt-2 leading-[0.86]">
              <span className="block font-black tracking-[0.02em] bg-clip-text text-transparent" style={{ fontSize: "clamp(40px,12.5vw,98px)", backgroundImage: "linear-gradient(180deg, #fffbe8 0%, #ffe48a 42%, #e8a032 78%, #7a4a10 100%)", filter: "drop-shadow(0 0 14px rgba(255,190,60,0.45)) drop-shadow(0 4px 0 #1a1004)" }}>LANTERNLOST</span>
            </h1>
            <p className="mt-3 rounded-[4px] border border-[#ffe48a]/50 bg-black/55 px-3 py-0.5 text-[12px] font-black tracking-[0.32em] text-[#ffe48a]" style={{ fontFamily: MONO }}>▶ LIMINAL HALLS ESCAPE</p>
            <p className="mt-3 max-w-xs text-[13px] leading-snug text-white/90" style={{ textShadow: "0 1px 3px #000" }}>You slipped through the wall into the endless back halls. Carry your lantern, find what wakes the lift, hide from what hums in the dark — and ride up to the next floor. 20 strange worlds, 1000+ stages, then endless remix.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-2.5">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`} style={{ borderColor: `${W.lamp}66` }}>
              <p className="text-[11px] font-bold tracking-[0.16em]" style={{ color: W.lamp, fontFamily: MONO }}>{stageN > DESIGNED ? "ENDLESS REMIX" : `LEVEL ${def.w + 1} / ${WORLDS.length}`}</p>
              <p className="text-[21px] font-black leading-tight">{worldLabel(def)}</p>
              <p className="mt-0.5 text-[12px] text-white/85">{TYPE_ICON[def.type]} Stage {stageN} · {TYPE_NAME[def.type]}{def.type === "boss" ? ` · ${def.bossName}` : ""}</p>
              <p className="mt-0.5 truncate text-[11px] text-white/65">{goalText(def)}</p>
            </div>
            <button type="button" onClick={play} className="relative flex w-full items-center justify-center gap-3 rounded-[18px] px-6 py-3 transition active:scale-[0.98]" style={{ background: "linear-gradient(180deg, #fff2b8, #f0b23a)", boxShadow: `0 5px 0 #7a4a10, ${glow("#ffb83a", 0.6)}` }}>
              <Play className="size-7 fill-[#3a2406] text-[#3a2406]" />
              <span className="text-left leading-tight text-[#2a1804]">
                <span className="block text-[30px] font-black leading-none tracking-wide">{stageN > 1 ? "CONTINUE" : "PLAY"}</span>
                <span className="block text-[12px] font-bold text-[#2a1804]/70">Stage {stageN} · {"❤".repeat(save.hearts)} · 🧨×{save.flares}{save.failStage === stageN && save.fails > 1 ? " · the halls go easier" : ""}</span>
              </span>
            </button>
            <div className="flex w-full gap-2">
              <button type="button" onClick={() => { audio.ensure(); audio.play(lnSound("tap"), { gain: 0.5 }); setPanel("shop"); }} className={`flex flex-1 items-center justify-center gap-1.5 px-2 py-2 text-[13px] font-black tracking-wide ${PANEL}`}>
                <LanternIcon col={lamp.col} size={28} /> LANTERNS
              </button>
              <button type="button" onClick={() => { audio.ensure(); audio.play(lnSound("tap"), { gain: 0.5 }); setPanel("journal"); }} className={`flex flex-1 items-center justify-center gap-1.5 px-2 py-2 text-[13px] font-black tracking-wide ${PANEL}`}>
                <span className="text-[20px]">📓</span> JOURNAL <span className="text-[11px] text-white/60">{save.journal.length}/9</span>
              </button>
            </div>
            <div className={`flex w-full items-center justify-between px-4 py-1.5 text-[12px] ${PANEL}`}>
              <span className="font-bold" style={{ color: AMBER }}>◈ {save.tokens.toLocaleString("en-US")} tokens</span>
              <span className="text-white/75">Best stage {save.best}</span>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- the lantern shop */}
      {screen === "title" && panel === "shop" && (
        <div className="absolute inset-0 flex flex-col bg-[#0a0805]/90 px-3 backdrop-blur-sm" style={{ paddingTop: "max(70px, calc(env(safe-area-inset-top) + 62px))", paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <p className="text-[26px] font-black leading-none tracking-wider" style={{ textShadow: glow("#ffb83a", 0.5) }}>LANTERNS</p>
            <p className="text-[14px] font-bold" style={{ color: AMBER }}>◈ {save.tokens.toLocaleString("en-US")}</p>
          </div>
          <div className="grid flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pb-2">
            {LANTERNS.map((k) => {
              const own = save.owned.includes(k.id), on = save.lantern === k.id, can = save.tokens >= k.cost;
              return (
                <button key={k.id} type="button" onClick={() => {
                  audio.ensure();
                  if (own) { useLantern.getState().carry(k.id); audio.play(lnSound("select"), { gain: 0.5 }); }
                  else if (useLantern.getState().buy(k.id, k.cost)) audio.play(lnSound("buy"), { gain: 0.6 });
                  else audio.play(lnSound("tap"), { gain: 0.4 });
                }} className={`flex flex-col items-center gap-1 px-2 py-2 ${PANEL}`} style={{ borderColor: on ? AMBER : undefined, boxShadow: on ? glow(AMBER, 0.4) : undefined }}>
                  <span className="grid size-[56px] place-items-center rounded-full" style={{ background: `radial-gradient(circle, ${k.col}55 0%, transparent 70%)` }}><LanternIcon col={k.col} size={48} /></span>
                  <span className="text-[13px] font-black">{k.name}</span>
                  <div className="flex w-full flex-col gap-[3px] px-1 text-[9px] font-bold text-white/60">
                    <span className="flex items-center justify-between">REACH <Bar k={(k.range - 0.9) / 0.55} col="#ffd890" w={64} /></span>
                    <span className="flex items-center justify-between">WIDTH <Bar k={(k.cone - 0.8) / 0.6} col="#ffb070" w={64} /></span>
                    <span className="flex items-center justify-between">BATTERY <Bar k={(k.battery - 0.9) / 0.85} col="#7affc8" w={64} /></span>
                  </div>
                  <span className="text-[11px] font-semibold" style={{ color: on ? AMBER : own ? "#ffffffaa" : can ? AMBER : "#ffffff55" }}>{on ? "CARRYING" : own ? "TAP TO CARRY" : `◈ ${k.cost.toLocaleString("en-US")}`}</span>
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-2 text-center text-[11px] text-white/65">{lamp.blurb} Pick up tokens on every floor — Wardens pay more.</p>
          <button type="button" onClick={() => { audio.play(lnSound("tap"), { gain: 0.5 }); setPanel(""); }} className="w-full rounded-[16px] py-3 text-[18px] font-black tracking-wide text-[#2a1804]" style={{ background: "linear-gradient(180deg, #fff2b8, #f0b23a)", boxShadow: "0 4px 0 #7a4a10" }}>DONE</button>
        </div>
      )}

      {/* ---------------------------------------------------------------- the field journal */}
      {screen === "title" && panel === "journal" && (
        <div className="absolute inset-0 flex flex-col bg-[#0a0805]/92 px-3 backdrop-blur-sm" style={{ paddingTop: "max(70px, calc(env(safe-area-inset-top) + 62px))", paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <p className="text-[26px] font-black leading-none tracking-wider" style={{ textShadow: glow("#ffb83a", 0.5) }}>FIELD JOURNAL</p>
            <p className="text-[13px] font-bold text-white/70">{save.journal.length}/9 met</p>
          </div>
          <div className="flex flex-1 flex-col gap-2 overflow-y-auto pb-2">
            {MON_ORDER.map((k) => {
              const met = save.journal.includes(k);
              return (
                <div key={k} className={`flex items-start gap-3 px-3 py-2 text-left ${PANEL}`} style={{ opacity: met ? 1 : 0.55 }}>
                  <span className="grid size-[44px] shrink-0 place-items-center rounded-full bg-black/40 text-[24px]" style={{ filter: met ? undefined : "grayscale(1) brightness(0.4)" }}>{MON_ICON[k]}</span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-black">{met ? MON_NAME[k] : "???"}</span>
                    <span className="block text-[11px] leading-snug text-white/75">{met ? MON_NOTE[k] : "You haven't met this one yet. Keep going down the halls."}</span>
                  </span>
                </div>
              );
            })}
          </div>
          <button type="button" onClick={() => { audio.play(lnSound("tap"), { gain: 0.5 }); setPanel(""); }} className="w-full rounded-[16px] py-3 text-[18px] font-black tracking-wide text-[#2a1804]" style={{ background: "linear-gradient(180deg, #fff2b8, #f0b23a)", boxShadow: "0 4px 0 #7a4a10" }}>DONE</button>
        </div>
      )}

      {/* ---------------------------------------------------------------- HUD */}
      {playing && (
        <>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-1.5 px-2.5 transition-opacity duration-500" style={{ paddingTop: "max(8px, env(safe-area-inset-top))", opacity: hiddenHud ? 0 : 1 }}>
            <div className="flex items-stretch gap-2 pr-11">
              <TaskChip hud={hud} acc={acc} />
              <div className={`min-w-0 max-w-[440px] flex-1 px-2.5 py-1.5 ${PANEL}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <p className="truncate text-[13px] font-black" style={{ color: acc, fontFamily: MONO }}>STAGE {hud.n}</p>
                  <p className="min-w-0 truncate text-[11px] font-bold text-white/90">{hud.typeIcon} {hud.typeName}</p>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-white/90">{hud.open ? "✦ The lift is open — go!" : hud.goal}</p>
                <p className="truncate text-[10px] text-white/60">{hud.world}{hud.remix ? " · REMIX" : ""}{hud.boss ? ` · ${hud.boss}` : ""}</p>
              </div>
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col items-start gap-1.5">
                <Hearts n={hud.hearts} />
                <div className={`flex items-center gap-1.5 px-2 py-[5px] text-[10px] font-black ${PANEL}`}>
                  <span className="text-[12px]">🏮</span>
                  <Bar k={hud.battery} col={hud.battery < 0.2 ? "#ff5a3a" : "#ffe08a"} w={62} warn={hud.battery < 0.15} />
                </div>
                <div className={`flex items-center gap-1.5 px-2 py-[5px] text-[10px] font-black ${PANEL}`}>
                  <span className="text-[12px]">💨</span>
                  <Bar k={hud.stamina} col={hud.tired ? "#ff8a5a" : "#9ad0ff"} w={62} />
                </div>
                <div className={`flex items-center gap-2 px-2 py-[4px] text-[12px] font-black ${PANEL}`}>
                  <span style={{ color: AMBER }}>◈ {hud.tokens}</span>
                  {hud.keys.length > 0 && (
                    <span className="flex items-center gap-[3px]">
                      {hud.keys.map((k, i) => <span key={i} className="inline-block h-[10px] w-[15px] rounded-[2px]" style={{ background: k ? KEY_COL[i % KEY_COL.length] : "transparent", border: `1.5px solid ${KEY_COL[i % KEY_COL.length]}`, boxShadow: k ? `0 0 5px ${KEY_COL[i % KEY_COL.length]}` : undefined }} />)}
                    </span>
                  )}
                </div>
              </div>
              <div className={`overflow-hidden p-1 ${PANEL}`} style={{ borderColor: `${acc}55` }}>
                <canvas ref={mini} className="block size-[92px]" aria-hidden />
              </div>
            </div>
            {hud.dark && hud.type === "blackout" && <p className="self-center rounded-full bg-[#2a1a04]/85 px-3 py-0.5 text-[12px] font-black tracking-wider" style={{ color: "#ffd890", animation: "lnPulse 0.9s ease-in-out infinite" }}>⚡ POWER OUT</p>}
          </div>
          {/* the way to go, once you know it */}
          {hud.arrow !== null && hud.phase === "play" && (
            <div className="pointer-events-none absolute left-1/2 top-1/2" style={{ transform: `translate(-50%, -50%) rotate(${hud.arrow}rad) translateX(86px)` }}>
              <svg width={34} height={34} viewBox="0 0 34 34" aria-hidden style={{ filter: `drop-shadow(0 0 6px ${hud.open ? "#5aff7a" : AMBER})`, animation: "lnNudge 0.9s ease-in-out infinite" }}>
                <path d="M6 6 L30 17 L6 28 L12 17 Z" fill={hud.open ? "#5aff7a" : AMBER} stroke="#000" strokeOpacity={0.5} strokeWidth={1.5} />
              </svg>
            </div>
          )}
          {/* pop-ups */}
          <div className="pointer-events-none absolute inset-x-0 top-[34%] flex flex-col items-center gap-1 px-4 text-center">
            {pops.map((p) => (
              <p key={p.id} className={`font-black tracking-wide ${p.big ? "text-[clamp(20px,6vw,30px)]" : "text-[clamp(14px,4.2vw,19px)]"}`} style={{ color: p.color, textShadow: `0 2px 0 rgba(0,0,0,0.7), ${glow(p.color, 0.3)}`, animation: "lnPop 1.5s ease-out forwards" }}>{p.text}</p>
            ))}
          </div>
          {/* the buttons */}
          <div className="pointer-events-none absolute bottom-0 right-0 flex flex-col items-end gap-2.5 px-3 transition-opacity duration-500" style={{ paddingBottom: "max(18px, calc(env(safe-area-inset-bottom) + 12px))", opacity: hiddenHud ? 0 : 1 }}>
            <div className="flex items-end gap-2.5">
              {hud.action && (
                <button type="button" aria-label={hud.action} onPointerDown={(e) => press(e, "act")} onContextMenu={(e) => e.preventDefault()}
                  className="pointer-events-auto grid size-[72px] place-items-center rounded-full transition active:scale-95"
                  style={{ background: "radial-gradient(circle, rgba(140,255,170,0.3), rgba(10,20,12,0.75))", boxShadow: `${glow("#7aff9a", 0.55)}, inset 0 0 14px #7aff9a55`, animation: hud.action === "HIDE" ? "lnPulse 1s ease-in-out infinite" : undefined }}>
                  <span className="text-center leading-none"><span className="block text-[24px]">{hud.action === "HIDE" ? "🚪" : "🏃"}</span><span className="mt-0.5 block text-[11px] font-black tracking-wider">{hud.action}</span></span>
                </button>
              )}
              <button type="button" aria-label="Flare" onPointerDown={(e) => press(e, "flare")} onContextMenu={(e) => e.preventDefault()}
                className="pointer-events-auto relative grid size-[62px] place-items-center rounded-full bg-[#140a06]/70 transition active:scale-95"
                style={{ boxShadow: hud.flares > 0 ? glow("#ff7a3a", 0.45) : "0 0 0 1px rgba(255,255,255,0.18)", opacity: hud.flares > 0 ? 1 : 0.45 }}>
                <span className="text-center leading-none"><span className="block text-[22px]">🧨</span><span className="block text-[9px] font-black tracking-wider">FLARE</span></span>
                <span className="absolute -right-1 -top-1 grid size-[20px] place-items-center rounded-full bg-[#ff7a3a] text-[11px] font-black text-black">{hud.flares}</span>
              </button>
            </div>
            <button type="button" aria-label="Sprint" onPointerDown={(e) => sprint(e, true)} onPointerUp={(e) => sprint(e, false)} onPointerCancel={(e) => sprint(e, false)} onLostPointerCapture={() => { sess.current?.sprint(false); setSprinting(false); }} onContextMenu={(e) => e.preventDefault()}
              className="pointer-events-auto relative grid size-[96px] place-items-center rounded-full transition"
              style={{ transform: sprinting ? "scale(0.94)" : undefined, background: sprinting ? "radial-gradient(circle, rgba(154,208,255,0.45), rgba(10,16,30,0.8))" : "radial-gradient(circle, rgba(154,208,255,0.16), rgba(10,12,18,0.65))", boxShadow: sprinting ? `${glow("#9ad0ff", 0.7)}` : "0 0 0 1.5px rgba(154,208,255,0.45)", opacity: hud.tired ? 0.5 : 1 }}>
              <svg className="absolute inset-0" viewBox="0 0 96 96" aria-hidden>
                <circle cx={48} cy={48} r={44} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={4} />
                <circle cx={48} cy={48} r={44} fill="none" stroke={hud.tired ? "#ff8a5a" : "#9ad0ff"} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${hud.stamina * 276.5} 276.5`} transform="rotate(-90 48 48)" />
              </svg>
              <span className="relative text-center leading-none"><span className="block text-[28px]">🏃</span><span className="mt-0.5 block text-[12px] font-black tracking-wider">{hud.tired ? "TIRED" : "SPRINT"}</span></span>
            </button>
          </div>
          {stick && hud.phase === "play" && (
            <div className="pointer-events-none absolute" style={{ left: stick.x - R, top: stick.y - R, width: R * 2, height: R * 2 }}>
              <div className="absolute inset-0 rounded-full border-2 border-white/30 bg-white/[0.07]" />
              <div className="absolute inset-[30%] rounded-full border border-dashed border-white/20" />
              <div className="absolute size-[44px] rounded-full bg-white/75" style={{ left: R - 22 + stick.dx, top: R - 22 + stick.dy, boxShadow: "0 0 10px rgba(255,220,140,0.55)" }} />
            </div>
          )}
          {!stick && hud.phase === "play" && hud.n <= 2 && !hud.auto && (
            <div className="pointer-events-none absolute flex flex-col items-center text-center" style={{ left: "9%", bottom: "max(120px, calc(env(safe-area-inset-bottom) + 110px))", opacity: 0.75, animation: "lnPulse 1.4s ease-in-out infinite" }}>
              <div className="grid size-[92px] place-items-center rounded-full border-2 border-dashed border-white/40 text-[11px] font-bold text-white/75">SLIDE<br />TO WALK</div>
            </div>
          )}
          {meet && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-4" style={{ bottom: "max(200px, calc(env(safe-area-inset-bottom) + 192px))", animation: "lnCard 7.5s ease-out forwards" }}>
              <div className={`flex max-w-sm items-start gap-3 px-3.5 py-2.5 ${PANEL}`} style={{ borderColor: "#ff6a5a99", background: "rgba(20,8,6,0.82)" }}>
                <span className="grid size-[42px] shrink-0 place-items-center rounded-full bg-black/50 text-[24px]">{MON_ICON[meet]}</span>
                <span className="min-w-0">
                  <span className="block text-[10px] font-black tracking-[0.2em] text-[#ff8a6a]">NEW IN YOUR JOURNAL</span>
                  <span className="block text-[15px] font-black">{MON_NAME[meet]}</span>
                  <span className="block text-[11px] leading-snug text-white/85">{MON_NOTE[meet]}</span>
                </span>
              </div>
            </div>
          )}
          {tip && !meet && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-5" style={{ bottom: "max(214px, calc(env(safe-area-inset-bottom) + 206px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3.5 py-2.5 text-[12px] font-semibold leading-snug ${PANEL}`} style={{ borderColor: `${acc}88` }}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "24%" : banner.kind === "info" ? "max(170px, 24%)" : "19%", animation: `lnBanner ${banner.dur}s ease-out forwards` }}>
          <div className={`relative w-full overflow-hidden rounded-[10px] ${banner.kind === "info" ? "max-w-xs px-5 py-2" : "max-w-md px-6 py-3"}`} style={{ background: "linear-gradient(180deg, rgba(14,11,4,0.9), rgba(8,6,3,0.8))", border: `2px solid ${banner.color}`, boxShadow: `0 0 22px ${banner.color}44` }}>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: `linear-gradient(90deg, transparent, ${banner.color}33, transparent)`, animation: "lnSweep 1.4s ease-out 1" }} />
            <div className="pointer-events-none absolute inset-0 opacity-20" style={{ backgroundImage: "repeating-linear-gradient(180deg, #000 0px, #000 1px, transparent 2px, transparent 4px)" }} />
            <p className={`relative font-black leading-[0.95] tracking-wide ${banner.kind === "info" ? "text-[clamp(19px,5.6vw,28px)]" : "text-[clamp(28px,9vw,50px)]"}`} style={{ color: "#fffbe8", textShadow: glow(banner.color, 0.7), animation: banner.kind === "fail" ? "lnShake 0.3s steps(3) 3" : banner.kind === "start" ? "lnGlitch 0.5s steps(2) 1" : undefined }}>{banner.title}</p>
            {banner.sub2 && <p className={`relative mt-1 font-bold ${banner.kind === "info" ? "text-[12px]" : "text-[13px]"}`} style={{ color: banner.color, fontFamily: MONO }}>{banner.sub2}</p>}
            {banner.sub && <p className={`relative mt-0.5 font-semibold text-white/90 ${banner.kind === "info" ? "text-[11px]" : "text-[13px]"}`}>{banner.sub}</p>}
          </div>
        </div>
      )}
      <style>{`@keyframes lnBanner { 0% { opacity: 0; transform: translateY(-20px) scale(0.94); } 8% { opacity: 1; transform: translateY(2px) scale(1.02); } 14% { transform: translateY(0) scale(1); } 86% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; transform: translateY(-14px); } }
@keyframes lnPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes lnBeat { 0%, 100% { opacity: 0.75; } 15% { opacity: 1; } 30% { opacity: 0.8; } 45% { opacity: 1; } }
@keyframes lnPop { 0% { opacity: 0; transform: translateY(14px) scale(0.7); } 14% { opacity: 1; transform: translateY(0) scale(1.06); } 24% { transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-24px); } }
@keyframes lnSweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(320%); } }
@keyframes lnShake { 0% { transform: translateX(-3px); } 50% { transform: translateX(3px); } 100% { transform: translateX(0); } }
@keyframes lnGlitch { 0% { transform: translateX(-4px) skewX(-6deg); opacity: 0.6; } 50% { transform: translateX(3px) skewX(4deg); } 100% { transform: none; opacity: 1; } }
@keyframes lnNudge { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(6px); } }
@keyframes lnCard { 0% { opacity: 0; transform: translateY(16px); } 6% { opacity: 1; transform: translateY(0); } 90% { opacity: 1; } 100% { opacity: 0; } }
@keyframes lnGrain { 0% { background-position: 0 0; } 33% { background-position: 13px 7px; } 66% { background-position: -9px 11px; } 100% { background-position: 5px -6px; } }`}</style>
    </div>
  );
}

/** a camping lantern, its glass glowing in the lantern's colour */
function LanternIcon({ col, size = 40 }: { col: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={{ filter: `drop-shadow(0 0 6px ${col})` }}>
      <path d="M36 16 Q50 2 64 16" fill="none" stroke="#c8c0a8" strokeWidth={4} strokeLinecap="round" />
      <rect x={32} y={16} width={36} height={9} rx={3} fill="#3a4a3a" />
      <rect x={34} y={25} width={32} height={46} rx={6} fill={col} opacity={0.88} />
      <ellipse cx={50} cy={50} rx={7} ry={12} fill="#fffbe8" />
      <path d="M34 36 H66 M34 60 H66" stroke="#2a3a2a" strokeWidth={3} opacity={0.7} />
      <rect x={30} y={71} width={40} height={10} rx={3} fill="#3a4a3a" />
    </svg>
  );
}
/** the big chip on the left: what this stage is about */
function TaskChip({ hud, acc }: { hud: Hud; acc: string }) {
  let big = `${hud.got}/${hud.need}`, small = hud.typeName.toUpperCase(), col = "#ffffff", warn = false;
  if (hud.type === "holdout") { big = hud.holdLeft > 0 ? `${hud.holdLeft}` : "GO!"; small = hud.holdLeft > 0 ? "SEC TO THE LIFT" : "THE LIFT IS HERE"; col = hud.holdLeft > 0 ? "#ffd890" : "#7aff9a"; }
  if (hud.type === "chase") { big = "RUN"; small = "TO THE LIFT"; col = "#ff6a5a"; warn = true; }
  if (hud.open) { col = "#7aff9a"; if (hud.type !== "holdout") { big = "✦"; small = "LIFT OPEN"; } }
  return (
    <div className={`flex shrink-0 flex-col items-center justify-center px-2.5 py-1 ${PANEL}`} style={{ borderColor: `${acc}77`, minWidth: 78, animation: warn ? "lnPulse 0.6s ease-in-out infinite" : undefined }}>
      <p key={big} className="text-[26px] font-black leading-none tabular-nums" style={{ color: col, fontFamily: MONO, textShadow: glow(col, 0.35), animation: "lnPulse 0.3s ease-out 1" }}>{big}</p>
      <p className="max-w-[96px] truncate text-[9px] font-black text-white/70">{small}</p>
    </div>
  );
}
function Hearts({ n }: { n: number }) {
  const last = useRef(n), [fx, setFx] = useState<{ k: "lose" | "gain"; id: number } | null>(null);
  useEffect(() => { if (n !== last.current) setFx({ k: n < last.current ? "lose" : "gain", id: Date.now() }); last.current = n; }, [n]);
  return (
    <div key={fx?.id ?? 0} className={`flex items-center gap-[3px] px-2 py-[5px] ${PANEL}`} style={{ borderColor: n <= 1 ? "#ff4a6a" : undefined, animation: fx?.k === "lose" ? "lnShake 0.12s linear 3" : fx?.k === "gain" ? "lnPulse 0.35s ease-out 1" : undefined }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="text-[14px] leading-none" style={{ opacity: i < n ? 1 : 0.2, filter: i < n ? "drop-shadow(0 0 4px #ff3a6a)" : "grayscale(1)", animation: i === n - 1 && n <= 1 ? "lnPulse 0.7s ease-in-out infinite" : undefined }}>❤️</span>
      ))}
    </div>
  );
}
