"use client";
// Ashkeep — the app shell, made for phones first: a title screen over a live walk through the dungeon (a lantern
// moving through the torchlit halls behind it) with ENTER / CONTINUE and the lantern shop, then the HUD: the stage and
// what it asks, your hearts, your lantern's oil and your breath, what you've found (old keys, rune scrolls, cogs,
// relics, gold crowns), the count to the bell. Thumb the left half to walk (push far to run, a little to sneak), drag
// the right half to look round; the big button does what's in front of you (HIDE, SEARCH, CLOSE a door, LEAVE a hiding
// place, turn the RUNE SEAL), 🔥 FLARE burns a gulp of oil and drives back whatever stands close in your light, the
// lantern button shutters your light, 👁 SENSE shows what you need through the walls, 🗺 the map of the rooms you've
// seen. Keys: WASD / arrows, Shift run, C / Ctrl sneak, E / Space action, F flare, L / Q light, R sense, Tab map;
// drag the mouse to look. The screen darkens and pulses red as something closes in, flashes red when a trap bites,
// and hiding shows the slats of the armoire or the dark under the bunk.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { LIGHTS, lightById } from "../lights";
import { assistFor, useAshkeep, useAshkeepHydrated } from "../save";
import { AK_SFX, AkSession, akSound, type Banner, type Hud, type KeypadInfo, type MapData, type Pop } from "../session";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, goalText, stageDef, worldLabel } from "../stages";
import { SYMBOLS } from "../symbols";
import { DESIGNED, WORLDS } from "../worlds";

const FONT = `"Segoe UI", "SF Pro Display", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`;
const SERIF = `"Cinzel", "Trajan Pro", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Times New Roman", serif`;
const PANEL = "rounded-[12px] border border-[#c8a060]/30 bg-[#0e0a06]/66 backdrop-blur-[3px]";
const glow = (c: string, k = 1) => `0 0 ${6 * k}px ${c}, 0 0 ${16 * k}px ${c}`;
const GOLD = "#ffe27a";
const TIPS: Record<string, { icon: string; text: string }> = {
  move: { icon: "👆", text: "Left thumb walks — push far to run, a little to sneak. Drag the right side to look around." },
  hide: { icon: "🚪", text: "Hidden! It can't find you here — unless it saw you get in. Wait until its steps fade." },
  sense: { icon: "👁", text: "SENSE shows what you need (gold), traps (amber) and what hunts you (red) through the walls, for a moment." },
  chase: { icon: "🏃", text: "RUN! Break its line of sight, shut doors behind you — or FLARE your lantern in its face." },
  sneak: { icon: "🤫", text: "It heard you. Running and doors are loud — sneak (push the stick a little) to stay quiet." },
  knight: { icon: "🛡️", text: "The Hollow Knights only move when nobody looks. Keep your eyes (and your light) on one — walk right up to it and it falls apart." },
  gnawer: { icon: "🐀", text: "The Gnawer is blind. It hunts by sound — sneak past it and it never knows you're there." },
  locked: { icon: "🔒", text: "Locked doors open by themselves once you carry their key. SENSE shows where it is." },
  note: { icon: "📜", text: "Every rune scroll shows a rune and a number. The rune seal by the Great Gate asks for them in order." },
  battery: { icon: "🛢️", text: "Your lantern is running dry. Oil flasks lie about the dungeon; shutter it under the torches to save oil." },
  flare: { icon: "🔥", text: "FLARE burns a gulp of oil: whatever stands close in your light recoils and runs. It needs a while to come back." },
  trap_spike: { icon: "⚠️", text: "Spike floors: the grate rattles, then the spikes shoot up. Cross right after they sink back down." },
  trap_blade: { icon: "⚔️", text: "Swinging blades: wait for one to swing past the middle, then dash under it." },
  trap_plate: { icon: "🎯", text: "Dart plates: step on one and darts fly across from the wall. Keep moving — or step around the stone slab." },
  trap_gate: { icon: "⛓️", text: "Falling gates: when the gate rattles in its arch, it's about to slam down. Go through while it's up." },
};

function Sym({ i, size = 22, col }: { i: number; size?: number; col?: string }) {
  const s = SYMBOLS[i];
  return <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden><path d={s.d} fill={col ?? s.col} fillRule={s.evenodd ? "evenodd" : "nonzero"} /></svg>;
}
function Bar({ k, col, w = 70, warn = false }: { k: number; col: string; w?: number; warn?: boolean }) {
  return (
    <span className="relative inline-block h-[7px] overflow-hidden rounded-full bg-white/15" style={{ width: w, animation: warn ? "akPulse 0.6s ease-in-out infinite" : undefined }}>
      <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-300" style={{ width: `${Math.max(0, Math.min(1, k)) * 100}%`, background: col, boxShadow: `0 0 5px ${col}` }} />
    </span>
  );
}

export default function AshkeepApp(props: { slug: string; title: string }) {
  void props;
  const ready = useAshkeepHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useAshkeep();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [shop, setShop] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [pops, setPops] = useState<Pop[]>([]);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [keypad, setKeypad] = useState<KeypadInfo | null>(null);
  const [mapOn, setMapOn] = useState(false);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const ripple = useRef<HTMLDivElement>(null);
  const sess = useRef<AkSession | null>(null);
  const moveP = useRef<{ x0: number; y0: number; id: number } | null>(null);
  const lookP = useRef<{ lx: number; ly: number; id: number; mouse: boolean } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Lighting the torches");
    void audio.preload(AK_SFX.map(akSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = useAshkeep.getState();
    if (st.tips.includes(key) || sess.current?.isAuto || screenRef.current !== "game") return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useAshkeep.getState();
    const s = new AkSession(host.current, {
      stage: st.stage, title: true,
      light: () => useAshkeep.getState().light,
      hearts: () => useAshkeep.getState().hearts,
      assist: (n) => assistFor(n),
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onPop: (p) => setPops((l) => [...l.slice(-2), p]),
      onBars: (k) => { const h = `${Math.round(k * 8)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, shards, hearts, caught) => {
        if (sess.current?.isAuto) return;
        useAshkeep.getState().cleared(def.n, shards, hearts, def.type === "boss", caught);
        useProfile.getState().earnCoins(Math.round(shards / 3));
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: (def, shards, caught) => { if (!sess.current?.isAuto) useAshkeep.getState().failed(def.n, shards, caught); },
      onStageStart: (def) => {
        setTip(null); setPops([]); setMapOn(false);
        if (sess.current?.isAuto) return;
        showTip(`t:${def.type}`, TYPE_TIP[def.type], 6500);
      },
      onTip: (key) => { const t = TIPS[key]; if (t) showTip(key, t, key === "move" ? 900 : 300); },
      seenTip: (key) => useAshkeep.getState().tips.includes(key),
      onKeypad: (on) => setKeypad(on ? sess.current?.keypad() ?? null : null),
      onFlash: (kind) => {
        if (kind === "lightning") { white.current?.animate([{ opacity: 0 }, { opacity: 0.35 }, { opacity: 0.05 }, { opacity: 0.25 }, { opacity: 0 }], { duration: 480, easing: "linear" }); return; }
        if (kind === "escape") { white.current?.animate([{ opacity: 0 }, { opacity: 0.9 }, { opacity: 0 }], { duration: 900, easing: "ease-out" }); return; }
        if (kind === "sense") { ripple.current?.animate([{ opacity: 0.9, transform: "scale(0.2)" }, { opacity: 0, transform: "scale(2.4)" }], { duration: 900, easing: "ease-out" }); return; }
        const el = flash.current; if (!el) return;
        el.style.boxShadow = kind === "caught" ? "inset 0 0 220px rgba(0,0,0,0.95), inset 0 0 90px rgba(200,0,0,0.75)" : kind === "seen" ? "inset 0 0 120px rgba(255,30,20,0.6)" : kind === "flare" ? "inset 0 0 160px rgba(255,140,40,0.75)" : "inset 0 0 130px rgba(255,20,20,0.9)";
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: kind === "caught" ? 2000 : kind === "seen" ? 700 : kind === "flare" ? 600 : 900, easing: "ease-out" });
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
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.load(useAshkeep.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setPops([]); setKeypad(null); setMapOn(false);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(akSound("select"), { gain: 0.6 });
    const st = useAshkeep.getState();
    st.started();
    setShop(false);
    setScreen("game");
    s.start(st.stage);
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; audio.play(akSound("select"), { gain: 0.6 }); s.start(s.def.n); } },
      { id: "title", label: "Title screen", icon: "🏠", onSelect: () => { setPaused(false); toTitle(); } },
    ]);
  }, [screen, setMenu, setPaused, toTitle]);

  // ---------------------------------------------------------------- input: left half walks (a floating stick), right half looks
  const R = 56;
  const onDown = (e: React.PointerEvent) => {
    if (screenRef.current !== "game") return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const left = e.pointerType !== "mouse" && e.clientX < window.innerWidth * 0.45;
    try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ }
    if (left && !moveP.current) { moveP.current = { x0: e.clientX, y0: e.clientY, id: e.pointerId }; setStick({ x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); }
    else if (!lookP.current) lookP.current = { lx: e.clientX, ly: e.clientY, id: e.pointerId, mouse: e.pointerType === "mouse" };
  };
  const onMove = (e: React.PointerEvent) => {
    const s = sess.current; if (!s) return;
    const m = moveP.current;
    if (m && m.id === e.pointerId) {
      let dx = e.clientX - m.x0, dy = e.clientY - m.y0;
      const l = Math.hypot(dx, dy);
      // the ring follows a thumb that slides away
      if (l > R * 1.25) { const k = (l - R * 1.25) / l; m.x0 += dx * k; m.y0 += dy * k; dx = e.clientX - m.x0; dy = e.clientY - m.y0; }
      const k = Math.min(1, Math.hypot(dx, dy) / R);
      const ang = Math.atan2(dy, dx);
      s.stick(Math.cos(ang) * k, -Math.sin(ang) * k);
      setStick({ x: m.x0, y: m.y0, dx: Math.cos(ang) * Math.min(R, Math.hypot(dx, dy)), dy: Math.sin(ang) * Math.min(R, Math.hypot(dx, dy)) });
      return;
    }
    const L = lookP.current;
    if (L && L.id === e.pointerId) { s.look(e.clientX - L.lx, e.clientY - L.ly, L.mouse); L.lx = e.clientX; L.ly = e.clientY; }
  };
  const onUp = (e: React.PointerEvent) => {
    if (moveP.current?.id === e.pointerId) { moveP.current = null; sess.current?.stick(0, 0); setStick(null); }
    if (lookP.current?.id === e.pointerId) lookP.current = null;
  };
  useEffect(() => {
    const held = new Set<string>();
    const apply = () => {
      const l = held.has("l"), r = held.has("r"), u = held.has("u"), d = held.has("d");
      sess.current?.keys(l && !r ? -1 : r && !l ? 1 : 0, u && !d ? 1 : d && !u ? -1 : 0, held.has("run"), held.has("sneak"));
    };
    const map = (k: string) => (k === "ArrowLeft" || k === "a" || k === "A" ? "l" : k === "ArrowRight" || k === "d" || k === "D" ? "r" : k === "ArrowUp" || k === "w" || k === "W" ? "u" : k === "ArrowDown" || k === "s" || k === "S" ? "d" : k === "Shift" ? "run" : k === "c" || k === "C" || k === "Control" ? "sneak" : "");
    const kd = (e: KeyboardEvent) => {
      if (screenRef.current !== "game") return;
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (e.key === "e" || e.key === "E" || e.key === " ") { e.preventDefault(); if (!e.repeat) sess.current?.act(); return; }
      if (e.key === "l" || e.key === "L" || e.key === "q" || e.key === "Q") { e.preventDefault(); if (!e.repeat) sess.current?.toggleLight(); return; }
      if (e.key === "r" || e.key === "R") { e.preventDefault(); if (!e.repeat) sess.current?.sense(); return; }
      if (e.key === "f" || e.key === "F") { e.preventDefault(); if (!e.repeat) sess.current?.flare(); return; }
      if (e.key === "Tab") { e.preventDefault(); if (!e.repeat) setMapOn((v) => !v); return; }
      const k = map(e.key); if (!k) return; e.preventDefault(); held.add(k); apply();
    };
    const ku = (e: KeyboardEvent) => { const k = map(e.key); if (!k) return; held.delete(k); apply(); };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); };
  }, []);
  const press = (e: React.PointerEvent, k: "act" | "light" | "sense" | "map" | "flare") => {
    e.stopPropagation(); e.preventDefault();
    const s = sess.current;
    if (k === "act") s?.act(); else if (k === "light") s?.toggleLight(); else if (k === "sense") s?.sense(); else if (k === "flare") s?.flare();
    else { audio.play(akSound("tap"), { gain: 0.4 }); setMapOn((v) => !v); }
    try { navigator.vibrate?.(10); } catch { /* ok */ }
  };
  const getSess = useCallback(() => sess.current, []);

  const stageN = save.stage;
  const def = stageDef(stageN);
  const W = WORLDS[def.w];
  const lamp = lightById(save.light);
  const playing = screen === "game" && hud;
  const acc = hud ? WORLDS[stageDef(hud.n).w].lamp : W.lamp;
  const hiddenHud = hud ? hud.phase === "intro" || hud.phase === "escape" || hud.phase === "clear" : true;

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-[#0a0904] text-white" style={{ fontFamily: FONT }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      {/* the dark at the edges; red and pulsing as something closes in */}
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 48%, rgba(0,0,0,0.62) 100%)" }} />
      {playing && hud.threat > 0.05 && (
        <div className="pointer-events-none absolute inset-0" style={{ boxShadow: `inset 0 0 ${80 + hud.threat * 120}px rgba(150,0,0,${0.25 + hud.threat * 0.45})`, animation: `akBeat ${Math.max(0.4, 1 - hud.threat * 0.6)}s ease-in-out infinite` }} />
      )}
      {/* a warm smoky edge, like torchlight on old stone */}
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at 50% 110%, rgba(255,110,30,0.10) 0%, rgba(0,0,0,0) 55%)" }} />
      {/* hiding: the slats of the armoire, the underside of the bunk, the crack under a tomb's lid */}
      {playing && hud.hidden && (
        <div className="pointer-events-none absolute inset-0">
          {hud.hidden === "wardrobe" ? (
            <div className="absolute inset-0" style={{ background: "repeating-linear-gradient(180deg, rgba(8,4,2,0.97) 0px, rgba(14,8,4,0.97) 26px, rgba(0,0,0,0.0) 26px, rgba(0,0,0,0.0) 38px)", maskImage: "radial-gradient(ellipse at center, transparent 0%, black 70%)" }} />
          ) : (
            <div className="absolute inset-0" style={{ background: hud.hidden === "coffin" ? "linear-gradient(180deg, #050302 0%, #050302 42%, transparent 46%, transparent 56%, #050302 60%, #050302 100%)" : "linear-gradient(180deg, #0a0604 0%, #0a0604 38%, rgba(0,0,0,0.3) 44%, transparent 50%)" }} />
          )}
        </div>
      )}
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={white} className="pointer-events-none absolute inset-0 bg-[#e8eeff]" style={{ opacity: 0, mixBlendMode: "screen" }} />
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"><div ref={ripple} className="size-[60vmin] rounded-full" style={{ opacity: 0, border: "3px solid #ffc84a", boxShadow: "0 0 30px #ffc84a, inset 0 0 30px #ffc84a" }} /></div>
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-black" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-black" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && !shop && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(6,2,4,0.72) 0%, rgba(0,0,0,0) 36%, rgba(0,0,0,0) 50%, rgba(6,3,6,0.9) 100%)" }}>
          <div className="mt-10 flex flex-col items-center">
            <p className="text-[11px] font-bold tracking-[0.42em] text-white/80">MOMOBLOBS</p>
            <h1 className="mt-2 leading-[0.86]" style={{ fontFamily: SERIF }}>
              <span className="block font-black tracking-[0.08em]" style={{ fontSize: "clamp(44px,13.5vw,104px)", color: "#f4dc9c", textShadow: "0 0 26px rgba(255,140,40,0.55), 0 2px 0 #8a5a1a, 0 5px 0 #2a1404, 0 8px 18px rgba(0,0,0,0.8)", animation: "akFlick 4s ease-in-out infinite" }}>ASHKEEP</span>
            </h1>
            <div className="mt-3 flex items-center gap-2">
              <span className="h-px w-8 bg-gradient-to-r from-transparent to-[#e8c070]" />
              <p className="text-[12px] font-bold tracking-[0.34em] text-[#ffd890]" style={{ fontFamily: SERIF, textShadow: "0 1px 3px #000" }}>DUNGEON ESCAPE 3D</p>
              <span className="h-px w-8 bg-gradient-to-l from-transparent to-[#e8c070]" />
            </div>
            <p className="mt-3 max-w-xs text-[13px] leading-snug text-white/90" style={{ textShadow: "0 1px 3px #000" }}>You wake in the gaol under the Ashkeep with a tallow torch and a pounding head. Find the old keys and the rune scrolls, slip past the spikes and blades, hide when something hunts — flare your lantern when it gets too close — and reach the Great Gate. 20 depths, 1000+ stages, then endless remix.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-2.5">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`} style={{ borderColor: `${W.lamp}66` }}>
              <p className="text-[11px] font-bold tracking-[0.16em]" style={{ color: W.lamp, fontFamily: SERIF }}>{stageN > DESIGNED ? "ENDLESS REMIX" : `DEPTH ${def.w + 1} / ${WORLDS.length}`}</p>
              <p className="text-[21px] font-black leading-tight" style={{ fontFamily: SERIF }}>{worldLabel(def)}</p>
              <p className="mt-0.5 text-[12px] text-white/85">{TYPE_ICON[def.type]} Stage {stageN} · {TYPE_NAME[def.type]}{def.type === "boss" ? ` · ${def.bossName}` : ""}</p>
              <p className="mt-0.5 truncate text-[11px] text-white/65">{goalText(def)}</p>
            </div>
            <button type="button" onClick={play} className="relative flex w-full items-center justify-center gap-3 rounded-[18px] px-6 py-3 transition active:scale-[0.98]" style={{ background: "linear-gradient(180deg, #ffe6a8, #d89a3a)", boxShadow: `0 5px 0 #5a3410, ${glow("#ff9a3a", 0.55)}` }}>
              <Play className="size-7 fill-[#2a1404] text-[#2a1404]" />
              <span className="text-left leading-tight text-[#2a1404]">
                <span className="block text-[30px] font-black leading-none tracking-wide" style={{ fontFamily: SERIF }}>{stageN > 1 ? "CONTINUE" : "ENTER"}</span>
                <span className="block text-[12px] font-bold text-[#2a1404]/70">Stage {stageN} · {"❤".repeat(save.hearts)}{save.failStage === stageN && save.fails > 1 ? " · the dungeon goes easier" : ""}</span>
              </span>
            </button>
            <div className="flex w-full gap-2">
              <button type="button" onClick={() => { audio.ensure(); audio.play(akSound("tap"), { gain: 0.5 }); setShop(true); }} className={`flex flex-1 items-center justify-center gap-1.5 px-3 py-2 text-[13px] font-black tracking-wide ${PANEL}`}>
                <LanternIcon col={lamp.col} size={30} /> LANTERNS
              </button>
              <div className={`flex flex-1 flex-col items-center justify-center px-3 py-1.5 text-[11px] ${PANEL}`}>
                <span className="font-bold text-[#ffd84a]">● {save.shards.toLocaleString("en-US")} crowns</span>
                <span className="text-white/75">Best stage {save.best}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- the lantern shop */}
      {screen === "title" && shop && (
        <div className="absolute inset-0 flex flex-col bg-[#0c0804]/88 px-3 backdrop-blur-sm" style={{ paddingTop: "max(70px, calc(env(safe-area-inset-top) + 62px))", paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <p className="text-[24px] font-black leading-none tracking-wider text-[#f4dc9c]" style={{ fontFamily: SERIF, textShadow: glow("#ff9a3a", 0.45) }}>LANTERNS</p>
            <p className="text-[14px] font-bold text-[#ffd84a]">● {save.shards.toLocaleString("en-US")}</p>
          </div>
          <div className="grid flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pb-2">
            {LIGHTS.map((k) => {
              const own = save.owned.includes(k.id), on = save.light === k.id, can = save.shards >= k.cost;
              return (
                <button key={k.id} type="button" onClick={() => {
                  audio.ensure();
                  if (own) { useAshkeep.getState().carry(k.id); audio.play(akSound("select"), { gain: 0.5 }); }
                  else if (useAshkeep.getState().buy(k.id, k.cost)) audio.play(akSound("buy"), { gain: 0.6 });
                  else audio.play(akSound("tap"), { gain: 0.4 });
                }} className={`flex flex-col items-center gap-1 px-2 py-2 ${PANEL}`} style={{ borderColor: on ? GOLD : undefined, boxShadow: on ? glow(GOLD, 0.4) : undefined }}>
                  <span className="grid size-[58px] place-items-center rounded-full" style={{ background: `radial-gradient(circle, ${k.col}55 0%, transparent 70%)` }}><LanternIcon col={k.col} size={50} /></span>
                  <span className="text-[13px] font-black" style={{ fontFamily: SERIF }}>{k.name}</span>
                  <div className="flex w-full flex-col gap-[3px] px-1 text-[9px] font-bold text-white/60">
                    <span className="flex items-center justify-between">REACH <Bar k={(k.range - 0.9) / 0.6} col="#ffd890" w={64} /></span>
                    <span className="flex items-center justify-between">WIDTH <Bar k={(k.beam - 0.8) / 0.6} col="#ffb070" w={64} /></span>
                    <span className="flex items-center justify-between">OIL <Bar k={(k.battery - 0.9) / 0.85} col="#ffb040" w={64} /></span>
                  </div>
                  <span className="text-[11px] font-semibold" style={{ color: on ? GOLD : own ? "#ffffffaa" : can ? "#ffd84a" : "#ffffff55" }}>{on ? "CARRYING" : own ? "TAP TO CARRY" : `● ${k.cost.toLocaleString("en-US")}`}</span>
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-2 text-center text-[11px] text-white/65">{lamp.blurb} Pick up gold crowns (●) as you escape — the Warden&apos;s stages pay more.</p>
          <button type="button" onClick={() => { audio.play(akSound("tap"), { gain: 0.5 }); setShop(false); }} className="w-full rounded-[16px] py-3 text-[18px] font-black tracking-wide text-[#2a1404]" style={{ background: "linear-gradient(180deg, #ffe6a8, #d89a3a)", boxShadow: "0 4px 0 #5a3410" }}>DONE</button>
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
                  <p className="truncate text-[13px] font-black" style={{ color: acc, fontFamily: SERIF }}>STAGE {hud.n}</p>
                  <p className="min-w-0 truncate text-[11px] font-bold text-white/90">{hud.typeIcon} {hud.typeName}</p>
                </div>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-white/90">{hud.open ? "♛ The Great Gate is open — go!" : hud.goal}</p>
                <p className="truncate text-[10px] text-white/60">{hud.world}{hud.remix ? " · REMIX" : ""}{hud.boss ? ` · ${hud.boss}` : ""}</p>
              </div>
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col items-start gap-1.5">
                <Hearts n={hud.hearts} />
                <div className={`flex items-center gap-1.5 px-2 py-[5px] text-[10px] font-black ${PANEL}`}>
                  <span style={{ opacity: hud.light ? 1 : 0.4 }}><LanternIcon col={lamp.col} size={15} /></span>
                  <Bar k={hud.battery} col={hud.battery < 0.2 ? "#ff5a3a" : "#ffc060"} w={62} warn={hud.battery < 0.15} />
                </div>
                <div className={`flex items-center gap-1.5 px-2 py-[5px] text-[10px] font-black ${PANEL}`}>
                  <span className="text-[12px]">💨</span>
                  <Bar k={hud.stamina} col={hud.tired ? "#ff8a5a" : "#9ad0ff"} w={62} />
                </div>
              </div>
              <Found hud={hud} />
            </div>
            {hud.lightsOut && <p className="self-center rounded-full bg-[#5a0a0a]/85 px-3 py-0.5 text-[12px] font-black tracking-wider" style={{ animation: "akPulse 0.6s ease-in-out infinite" }}>THE TORCHES ARE OUT</p>}
          </div>
          {/* pop-ups */}
          <div className="pointer-events-none absolute inset-x-0 top-[36%] flex flex-col items-center gap-1 px-4 text-center">
            {pops.map((p) => (
              <p key={p.id} className={`font-black tracking-wide ${p.big ? "text-[clamp(20px,6vw,30px)]" : "text-[clamp(14px,4.2vw,19px)]"}`} style={{ color: p.color, fontFamily: p.big ? SERIF : FONT, textShadow: `0 2px 0 rgba(0,0,0,0.7), ${glow(p.color, 0.3)}`, animation: "akPop 1.5s ease-out forwards" }}>{p.text}</p>
            ))}
          </div>
          {/* the buttons */}
          <div className="pointer-events-none absolute bottom-0 right-0 flex flex-col items-end gap-2.5 px-3 transition-opacity duration-500" style={{ paddingBottom: "max(18px, calc(env(safe-area-inset-bottom) + 12px))", opacity: hiddenHud ? 0 : 1 }}>
            <div className="flex items-end gap-2.5">
              <RoundBtn label="MAP" icon="🗺️" size={48} onDown={(e) => press(e, "map")} />
              <RoundBtn label={hud.light ? "LIGHT" : "DARK"} icon={<LanternIcon col={hud.light ? lamp.col : "#6a6a6a"} size={22} />} size={52} dim={!hud.light} onDown={(e) => press(e, "light")} />
              <RoundBtn label="FLARE" icon="🔥" size={62} ring={hud.flare} col="#ff8a3a" onDown={(e) => press(e, "flare")} />
            </div>
            <div className="flex items-end gap-2.5">
              <RoundBtn label="SENSE" icon="👁️" size={58} ring={hud.sense} col="#ffc84a" onDown={(e) => press(e, "sense")} />
              <button type="button" aria-label={hud.action || "Action"} onPointerDown={(e) => press(e, "act")} onContextMenu={(e) => e.preventDefault()}
                className="pointer-events-auto grid size-[92px] place-items-center rounded-full transition active:scale-95"
                style={{ opacity: hud.action ? 1 : 0.35, background: hud.action ? "radial-gradient(circle, rgba(255,190,100,0.32), rgba(16,10,4,0.74))" : "rgba(14,10,6,0.55)", boxShadow: hud.action ? `${glow(GOLD, 0.6)}, inset 0 0 16px ${GOLD}55` : "0 0 0 1px rgba(255,255,255,0.18)" }}>
                <span className="text-center leading-none">
                  <span className="block text-[28px]">{hud.actionKind === "hide" ? "🚪" : hud.actionKind === "unhide" ? "🏃" : hud.actionKind === "search" ? "🔍" : hud.actionKind === "close" ? "🚪" : hud.actionKind === "code" ? "📜" : "✋"}</span>
                  <span className="mt-0.5 block text-[11px] font-black tracking-wider">{hud.action || "USE"}</span>
                </span>
              </button>
            </div>
          </div>
          {stick && hud.phase === "play" && (
            <div className="pointer-events-none absolute" style={{ left: stick.x - R, top: stick.y - R, width: R * 2, height: R * 2 }}>
              <div className="absolute inset-0 rounded-full border-2 border-white/30 bg-white/[0.07]" />
              <div className="absolute size-[46px] rounded-full bg-[#ffe8c0]/75" style={{ left: R - 23 + stick.dx, top: R - 23 + stick.dy, boxShadow: "0 0 10px rgba(255,180,100,0.5)" }} />
            </div>
          )}
          {!stick && hud.phase === "play" && hud.n <= 2 && !hud.auto && (
            <div className="pointer-events-none absolute flex flex-col items-center text-center" style={{ left: "10%", bottom: "max(120px, calc(env(safe-area-inset-bottom) + 110px))", opacity: 0.75 }}>
              <div className="grid size-[90px] place-items-center rounded-full border-2 border-dashed border-white/35 text-[11px] font-bold text-white/70">WALK</div>
            </div>
          )}
          {tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex justify-center px-5" style={{ bottom: "max(214px, calc(env(safe-area-inset-bottom) + 206px))" }}>
              <div className={`flex max-w-sm items-center gap-2 px-3.5 py-2.5 text-[12px] font-semibold leading-snug ${PANEL}`} style={{ borderColor: `${acc}88` }}><span className="text-xl">{tip.icon}</span>{tip.text}</div>
            </div>
          )}
          {mapOn && <MapView get={getSess} acc={acc} onClose={() => setMapOn(false)} />}
          {keypad && <Keypad info={keypad} onCode={(d) => sess.current?.code(d) ?? false} onClose={() => { sess.current?.closeKeypad(); }} />}
        </>
      )}
      {/* stage banners */}
      {banner && screen === "game" && (
        <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "24%" : banner.kind === "info" ? "max(150px, 22%)" : "20%", animation: `akBanner ${banner.dur}s ease-out forwards` }}>
          <div className={`relative w-full overflow-hidden rounded-[14px] ${banner.kind === "info" ? "max-w-xs px-5 py-2" : "max-w-md px-6 py-3"}`} style={{ background: "linear-gradient(180deg, rgba(24,16,8,0.92), rgba(10,7,4,0.82))", border: `2px solid ${banner.color}`, boxShadow: `0 0 22px ${banner.color}44, inset 0 0 0 1px rgba(255,220,160,0.08)` }}>
            <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: `linear-gradient(90deg, transparent, ${banner.color}33, transparent)`, animation: "akSweep 1.4s ease-out 1" }} />
            <p className={`relative font-black leading-[0.95] tracking-wide ${banner.kind === "info" ? "text-[clamp(19px,5.6vw,28px)]" : "text-[clamp(28px,9vw,50px)]"}`} style={{ fontFamily: SERIF, color: "#fff4d8", textShadow: `0 2px 0 rgba(0,0,0,0.75), ${glow(banner.color, 0.6)}`, animation: banner.kind === "fail" ? "akShake 0.3s steps(3) 3" : undefined }}>{banner.title}</p>
            {banner.sub2 && <p className={`relative mt-1 font-bold ${banner.kind === "info" ? "text-[12px]" : "text-[13px]"}`} style={{ color: banner.color }}>{banner.sub2}</p>}
            {banner.sub && <p className={`relative mt-0.5 font-semibold text-white/90 ${banner.kind === "info" ? "text-[11px]" : "text-[13px]"}`}>{banner.sub}</p>}
          </div>
        </div>
      )}
      <style>{`@keyframes akBanner { 0% { opacity: 0; transform: translateY(-20px) scale(0.94); } 8% { opacity: 1; transform: translateY(2px) scale(1.02); } 14% { transform: translateY(0) scale(1); } 86% { opacity: 1; transform: translateY(0); } 100% { opacity: 0; transform: translateY(-14px); } }
@keyframes akPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes akBeat { 0%, 100% { opacity: 0.75; } 15% { opacity: 1; } 30% { opacity: 0.8; } 45% { opacity: 1; } }
@keyframes akPop { 0% { opacity: 0; transform: translateY(14px) scale(0.7); } 14% { opacity: 1; transform: translateY(0) scale(1.06); } 24% { transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: translateY(-24px); } }
@keyframes akSweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(320%); } }
@keyframes akShake { 0% { transform: translateX(-3px); } 50% { transform: translateX(3px); } 100% { transform: translateX(0); } }
@keyframes akFlick { 0%, 100% { opacity: 1; } 40% { opacity: 0.93; } 43% { opacity: 1; } 70% { opacity: 0.96; } }`}</style>
    </div>
  );
}

/** a lantern: an iron cage round a glass chimney, its flame in the light's colour */
function LanternIcon({ col, size = 40 }: { col: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden style={{ filter: `drop-shadow(0 0 ${size / 8}px ${col})` }}>
      <path d="M38 14 A12 12 0 0 1 62 14" fill="none" stroke="#5a5048" strokeWidth={5} />
      <path d="M30 26 L70 26 L64 18 L36 18 Z" fill="#3a3430" />
      <rect x={34} y={26} width={32} height={50} rx={4} fill={col} opacity={0.85} />
      <path d="M50 36 C58 48 60 56 50 66 C40 56 42 48 50 36 Z" fill="#fff8e0" />
      <rect x={30} y={26} width={5} height={52} fill="#3a3430" /><rect x={65} y={26} width={5} height={52} fill="#3a3430" />
      <rect x={47.5} y={26} width={5} height={50} fill="#3a3430" opacity={0.5} />
      <path d="M26 78 L74 78 L68 88 L32 88 Z" fill="#3a3430" />
    </svg>
  );
}
function RoundBtn({ label, icon, size, onDown, ring, col = "#ffffff", dim = false }: { label: string; icon: React.ReactNode; size: number; onDown: (e: React.PointerEvent) => void; ring?: number; col?: string; dim?: boolean }) {
  const r = size / 2 - 4, c = 2 * Math.PI * r, ready = ring === undefined || ring >= 1;
  return (
    <button type="button" aria-label={label} onPointerDown={onDown} onContextMenu={(e) => e.preventDefault()} className="pointer-events-auto relative grid place-items-center rounded-full bg-[#100a06]/62 transition active:scale-95"
      style={{ width: size, height: size, boxShadow: ready && ring !== undefined ? glow(col, 0.45) : "0 0 0 1px rgba(255,255,255,0.18)", opacity: dim ? 0.6 : 1 }}>
      {ring !== undefined && (
        <svg className="absolute inset-0" viewBox={`0 0 ${size} ${size}`} aria-hidden>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={4} />
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={ready ? col : "#8a8a8a"} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${Math.min(1, ring) * c} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        </svg>
      )}
      <span className="relative text-center leading-none">
        <span className="flex justify-center" style={{ fontSize: size * 0.36 }}>{icon}</span>
        <span className="block text-[8px] font-black tracking-wider text-white/85">{label}</span>
      </span>
    </button>
  );
}
/** the big chip on the left: what this stage is about */
function TaskChip({ hud, acc }: { hud: Hud; acc: string }) {
  let big = `${hud.got}/${hud.need}`, small = hud.typeName.toUpperCase(), col = "#ffffff", warn = false;
  if (hud.type === "survive") { big = hud.dawn > 0 ? `${hud.dawn}` : "🔔"; small = hud.dawn > 0 ? "SEC TO THE BELL" : "GET OUT!"; col = hud.dawn > 0 ? "#ffe890" : "#7aff9a"; }
  if (hud.type === "chase") { big = "RUN"; small = "TO THE GATE"; col = "#ff6a5a"; warn = true; }
  if (hud.type === "echo") { big = hud.music ? "✓" : "🔔"; small = hud.music ? "GET OUT!" : "LISTEN"; col = hud.music ? "#7aff9a" : "#e0e8ff"; }
  if (hud.open) { col = "#7aff9a"; if (hud.type !== "survive" && hud.type !== "echo") { big = "♛"; small = "GATE OPEN"; } }
  return (
    <div className={`flex shrink-0 flex-col items-center justify-center px-2.5 py-1 ${PANEL}`} style={{ borderColor: `${acc}77`, minWidth: 78, animation: warn ? "akPulse 0.6s ease-in-out infinite" : undefined }}>
      <p key={big} className="text-[26px] font-black leading-none tabular-nums" style={{ color: col, fontFamily: SERIF, textShadow: glow(col, 0.35), animation: "akPulse 0.3s ease-out 1" }}>{big}</p>
      <p className="max-w-[96px] truncate text-[9px] font-black text-white/70">{small}</p>
    </div>
  );
}
/** what you carry: old keys, the rune scrolls you've read, cogs, relics, gold crowns */
function Found({ hud }: { hud: Hud }) {
  return (
    <div className={`flex max-w-[56vw] flex-wrap items-center justify-end gap-x-2 gap-y-1 px-2 py-[5px] text-[12px] font-black ${PANEL}`}>
      {hud.keysNeed > 0 && <span style={{ color: "#ffd23a" }}>🗝️ {hud.keys}/{hud.keysNeed}</span>}
      {hud.notes.length > 0 && hud.notes.map((n, i) => (
        <span key={i} className="flex items-center gap-0.5" style={{ opacity: n.got ? 1 : 0.35 }}><Sym i={n.sym} size={14} />{n.got ? n.dig : "?"}</span>
      ))}
      {hud.fuses > 0 && <span style={{ color: "#e0b860" }}>⚙️×{hud.fuses}</span>}
      {hud.masks > 0 && <span style={{ color: "#f0d070" }}>🏺×{hud.masks}</span>}
      <span style={{ color: "#ffd84a" }}>● {hud.shards}</span>
    </div>
  );
}
function Hearts({ n }: { n: number }) {
  const last = useRef(n), [fx, setFx] = useState<{ k: "lose" | "gain"; id: number } | null>(null);
  useEffect(() => { if (n !== last.current) setFx({ k: n < last.current ? "lose" : "gain", id: Date.now() }); last.current = n; }, [n]);
  return (
    <div key={fx?.id ?? 0} className={`flex items-center gap-[3px] px-2 py-[5px] ${PANEL}`} style={{ borderColor: n <= 1 ? "#ff4a6a" : undefined, animation: fx?.k === "lose" ? "akShake 0.12s linear 3" : fx?.k === "gain" ? "akPulse 0.35s ease-out 1" : undefined }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <span key={i} className="text-[14px] leading-none" style={{ opacity: i < n ? 1 : 0.2, filter: i < n ? "drop-shadow(0 0 4px #ff3a6a)" : "grayscale(1)", animation: i === n - 1 && n <= 1 ? "akPulse 0.7s ease-in-out infinite" : undefined }}>❤️</span>
      ))}
    </div>
  );
}
/** the map of the rooms you've been in */
function MapView({ get, acc, onClose }: { get: () => AkSession | null; acc: string; onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const c = cv.current, s = get(); if (!c || !s) return;
      const m: MapData = s.map();
      const box = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(box.width * dpr)) { c.width = Math.round(box.width * dpr); c.height = Math.round(box.height * dpr); }
      const g = c.getContext("2d")!;
      const u = Math.min(c.width / (m.W + 2), c.height / (m.H + 2)), ox = (c.width - u * m.W) / 2, oy = (c.height - u * m.H) / 2;
      g.clearRect(0, 0, c.width, c.height);
      for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
        const i = y * m.W + x, rm = m.room[i];
        if (m.t[i] === 0) continue;
        const vis = rm >= 0 ? m.visited[rm] : false;
        if (!vis && m.t[i] !== 2) continue;
        g.fillStyle = m.t[i] === 2 ? "#8a7050" : "#3a3228";
        if (m.t[i] === 2 && !vis) continue;
        g.fillRect(ox + x * u, oy + y * u, u + 0.5, u + 0.5);
      }
      for (const d of m.doors) { g.fillStyle = d.barred ? "#5a2a2a" : d.lock ? "#ffd23a" : "#b89a70"; g.fillRect(ox + d.x * u + u * 0.2, oy + d.y * u + u * 0.2, u * 0.6, u * 0.6); }
      if (m.exit) { g.fillStyle = m.open ? "#7aff9a" : "#ff4a3a"; g.beginPath(); g.arc(ox + (m.exit.x + 0.5) * u, oy + (m.exit.y + 0.5) * u, u * 0.7, 0, Math.PI * 2); g.fill(); }
      // you
      g.save(); g.translate(ox + m.px * u, oy + m.py * u); g.rotate(-m.yaw); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -u * 0.9); g.lineTo(u * 0.55, u * 0.6); g.lineTo(-u * 0.55, u * 0.6); g.closePath(); g.fill(); g.restore();
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [get]);
  return (
    <div className="pointer-events-auto absolute inset-x-3 top-[18%] bottom-[30%] flex flex-col rounded-[16px] border bg-[#0c0804]/86 p-2 backdrop-blur-sm" style={{ borderColor: `${acc}66` }} onPointerDown={(e) => { e.stopPropagation(); onClose(); }}>
      <p className="text-center text-[12px] font-black tracking-[0.2em]" style={{ color: acc, fontFamily: SERIF }}>MAP · tap to close</p>
      <canvas ref={cv} className="mt-1 w-full flex-1" />
      <p className="text-center text-[10px] text-white/60">Only the rooms you&apos;ve seen · 🟡 locked · <span style={{ color: "#7aff9a" }}>●</span> the Great Gate</p>
    </div>
  );
}
/** the rune seal: turn each rune stone to its number, in order */
function Keypad({ info, onCode, onClose }: { info: KeypadInfo; onCode: (d: number[]) => boolean; onClose: () => void }) {
  const [dig, setDig] = useState<number[]>([]);
  const [bad, setBad] = useState(0);
  const n = info.syms.length;
  const press = (d: number) => {
    audio.play(akSound("keypad"), { gain: 0.4, rate: 0.9 + d * 0.03 });
    const next = [...dig, d].slice(0, n);
    setDig(next);
    if (next.length === n) {
      window.setTimeout(() => {
        const ok = onCode(next);
        if (!ok) { setBad((b) => b + 1); setDig([]); }
      }, 220);
    }
  };
  return (
    <div className="pointer-events-auto absolute inset-0 flex items-end justify-center bg-black/55 px-3" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom))" }} onPointerDown={(e) => e.stopPropagation()}>
      <div key={bad} className="w-full max-w-sm rounded-[18px] border border-[#c8a060]/50 bg-gradient-to-b from-[#3a342c] to-[#16120e] p-3 shadow-2xl" style={{ animation: bad ? "akShake 0.12s linear 3" : undefined }}>
        <p className="text-center text-[16px] font-black tracking-[0.22em] text-[#ffd890]" style={{ fontFamily: SERIF }}>RUNE SEAL</p>
        <div className="mt-2 flex justify-center gap-2">
          {info.syms.map((sym, i) => (
            <div key={i} className="flex w-[52px] flex-col items-center rounded-[10px] border border-[#c8a860]/40 bg-black/40 py-1.5">
              <Sym i={SYMBOLS.indexOf(sym)} size={26} />
              <span className="mt-0.5 text-[22px] font-black tabular-nums" style={{ color: i < dig.length ? "#fff" : "#ffffff44", fontFamily: SERIF }}>{i < dig.length ? dig[i] : "·"}</span>
              <span className="text-[9px] text-white/50">{info.known[i] >= 0 ? `scroll: ${info.known[i]}` : "no scroll"}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
            <button key={d} type="button" onPointerDown={(e) => { e.stopPropagation(); press(d); }} className="rounded-[10px] bg-gradient-to-b from-[#d8ccb0] to-[#8a7e68] py-2.5 text-[20px] font-black text-[#1a140c] active:scale-95" style={{ fontFamily: SERIF }}>{d}</button>
          ))}
        </div>
        <div className="mt-2 flex gap-2">
          <button type="button" onPointerDown={(e) => { e.stopPropagation(); setDig([]); }} className="flex-1 rounded-[10px] border border-white/20 py-2 text-[13px] font-black">CLEAR</button>
          <button type="button" onPointerDown={(e) => { e.stopPropagation(); onClose(); }} className="flex-1 rounded-[10px] border border-white/20 py-2 text-[13px] font-black">STEP BACK</button>
        </div>
        <p className="mt-1.5 text-center text-[10px] text-white/55">A wrong rune is loud — it will hear.</p>
      </div>
    </div>
  );
}
