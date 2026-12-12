"use client";
// Rustbowl Derby — the app shell, made for phones first: a title screen over a live derby (bots smash it out behind
// it) with SMASH / CONTINUE and the garage, then the match HUD: the big number for this event (rivals left, your place,
// wrecks, crown seconds, the survival clock, the Juggernaut's armour), every rival's health as a row of pips, your
// car's health bar, a radar with the cars around you (red when one is lining you up), the clock / crown / bomb
// readouts, your speed, and two buttons: a big NITRO button ringed by the tank and a REVERSE button. Touch anywhere
// and drag to steer (a stick appears under your thumb; pull down to back up); the gas is on by itself. Keys: WASD /
// arrows, Shift or Space for nitro. Banners name each stage as it starts by itself; screen effects for hits, boosts,
// takedowns, lightning and the rise into the sky between stages.
import { useCallback, useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { useProfile } from "@/lib/store";
import { CARS, type CarModel } from "../cars";
import { assistFor, useRustbowl, useRustbowlHydrated } from "../save";
import { RB_SFX, RbSession, rbSound, type Banner, type Hud } from "../session";
import { TYPE_ICON, TYPE_NAME, TYPE_TIP, goalText, stageDef, worldLabel } from "../stages";
import { DESIGNED, WORLDS } from "../worlds";

const FONT = `"Segoe UI", "SF Pro Display", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif`;
const PANEL = "rounded-[12px] border border-white/15 bg-[#0c0806]/62 backdrop-blur-[3px]";
const glow = (c: string, k = 1) => `0 0 ${6 * k}px ${c}, 0 0 ${16 * k}px ${c}`;
const CUT = "polygon(10px 0, 100% 0, calc(100% - 10px) 100%, 0 100%)";
const RUST = "#ff8a1a";
const TIPS: Record<string, { icon: string; text: string }> = {
  steer: { icon: "🕹️", text: "The gas is on by itself. Drag left and right to steer. Pull your thumb down (or hold ⟲) to back up." },
  front: { icon: "🛡️", text: "Your front bumper is your weapon: hits there hurt you least. Ram rivals in their sides and back!" },
  sides: { icon: "⚠️", text: "Your sides and back are weak. Don't let rivals T-bone you — keep your nose pointed at them." },
  "p:repair": { icon: "🔧", text: "Repair kit! Green crates fix your car. Grab them when you're smoking." },
  "p:nitro": { icon: "⚡", text: "Nitro refill! Hold NITRO for a burst of speed — the faster you hit, the more it hurts." },
  "p:armor": { icon: "🛡", text: "Armor! For a few seconds you take less than half the damage." },
  "p:power": { icon: "💥", text: "Power ram! For a few seconds every hit you land does double damage." },
  "h:fire": { icon: "🔥", text: "Fire vents flash before they blast. Shove rivals onto them!" },
  "h:crusher": { icon: "⬛", text: "The crusher flashes red before it slams down. Get out — or push someone under it." },
  "h:spikes": { icon: "📌", text: "Spike strips shred your tyres and slow you down. Steer around them." },
  "h:ball": { icon: "⚫", text: "The wrecking ball swings across the arena. Time your run!" },
  "h:rock": { icon: "🪨", text: "Falling rocks: a red ring shows where each one will land." },
  "h:oil": { icon: "🛢️", text: "Oil slicks spin you out. Ease off the steering until you're through." },
  ring: { icon: "🔥", text: "Ring of fire: the flames close in. Stay inside — and push rivals into them." },
  boss: { icon: "🦖", text: "The Juggernaut lines you up, then charges. Dodge sideways so it hits the wall — then slam its glowing back." },
};

/** a derby car seen from above, in its paint (garage and title) */
function CarIcon({ car, size = 64 }: { car: CarModel; size?: number }) {
  const L = car.len / 5.4, W = car.wid / 2.2;
  const w = 44 * W, h = 86 * L, x = 50 - w / 2, y = 50 - h / 2;
  const cab = car.body === "pickup" ? 0.42 : car.body === "van" ? 0.75 : car.body === "wagon" ? 0.62 : car.body === "hatch" ? 0.5 : 0.46;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
      {[0, 1].map((s) => [0.2, 0.78].map((k) => <rect key={`${s}${k}`} x={s ? x + w - 3 : x - 5} y={y + h * k - 7} width={8} height={14} rx={2} fill="#141414" />))}
      <rect x={x} y={y} width={w} height={h} rx={9} fill={car.col} stroke="#1a1a1a" strokeWidth={2} />
      <rect x={x + w * 0.42} y={y + 2} width={w * 0.16} height={h - 4} fill={car.col2} opacity={0.85} />
      <rect x={x + 5} y={y + h * 0.24} width={w - 10} height={h * cab} rx={5} fill="#1c2a36" stroke={car.col2} strokeWidth={1.5} />
      <rect x={x + 7} y={y + h * 0.26} width={w - 14} height={h * 0.1} rx={2} fill="#6a8aa0" opacity={0.7} />
      <rect x={x + 3} y={y - 2} width={w - 6} height={5} rx={2} fill="#c8ccd4" />
      <rect x={x + 3} y={y + h - 3} width={w - 6} height={5} rx={2} fill="#3a3a3a" />
      <circle cx={x + 7} cy={y + 4} r={2.5} fill="#fff6c8" /><circle cx={x + w - 7} cy={y + 4} r={2.5} fill="#fff6c8" />
    </svg>
  );
}
/** a stat bar in the garage */
function Stat({ label, k, col }: { label: string; k: number; col: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="w-11 text-left text-[9px] font-bold tracking-wider text-white/55">{label}</span>
      <span className="h-[5px] flex-1 overflow-hidden rounded-full bg-white/12"><span className="block h-full rounded-full" style={{ width: `${Math.round(Math.max(0.08, Math.min(1, k)) * 100)}%`, background: col }} /></span>
    </div>
  );
}

export default function RustbowlApp(props: { slug: string; title: string }) {
  void props;
  const ready = useRustbowlHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, setPaused, reportScore } = usePlayer();
  const save = useRustbowl();
  const [screen, setScreen] = useState<"title" | "game">("title");
  const [garage, setGarage] = useState(false);
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [tip, setTip] = useState<{ icon: string; text: string } | null>(null);
  const [hint, setHint] = useState(false);
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const barTop = useRef<HTMLDivElement>(null), barBot = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const white = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const sess = useRef<RbSession | null>(null);
  const drag = useRef<{ x0: number; y0: number; id: number } | null>(null);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);

  // ---------------------------------------------------------------- boot (once; the player's callbacks live in refs)
  const scoreRef = useRef(reportScore); useEffect(() => { scoreRef.current = reportScore; }, [reportScore]);
  const loadingRef = useRef(setLoading); useEffect(() => { loadingRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadingRef.current(0.4, "Welding the bumpers");
    void audio.preload(RB_SFX.map(rbSound));
    void audio.stopMusic();
  }, []);
  const showTip = useCallback((key: string, t: { icon: string; text: string }, delay: number) => {
    const st = useRustbowl.getState();
    if (st.tips.includes(key) || sess.current?.isAuto || screenRef.current !== "game") return;
    st.sawTip(key);
    window.setTimeout(() => setTip(t), delay);
  }, []);
  useEffect(() => {
    if (!ready || !host.current || sess.current) return;
    const st = useRustbowl.getState();
    const carIdx = () => Math.max(0, CARS.findIndex((c) => c.id === useRustbowl.getState().car));
    const s = new RbSession(host.current, {
      stage: st.stage, title: true,
      car: carIdx,
      assist: (n) => assistFor(n),
      onHud: (h) => setHud(h),
      onBanner: (b) => setBanner(b),
      onBars: (k) => { const h = `${Math.round(k * 7)}vh`; if (barTop.current) barTop.current.style.height = h; if (barBot.current) barBot.current.style.height = h; },
      onClear: (def, cash, takedowns) => {
        if (sess.current?.isAuto) return;
        useRustbowl.getState().cleared(def.n, cash, takedowns, def.type === "boss");
        useProfile.getState().earnCoins(Math.round(cash / 5));
        scoreRef.current(def.n, { level: def.n, won: true });
      },
      onFail: (def, cash) => { if (!sess.current?.isAuto) useRustbowl.getState().failed(def.n, cash); },
      onStageStart: (def) => {
        setTip(null);
        if (sess.current?.isAuto) return;
        if (def.n === 1) setHint(true);
        showTip(`t:${def.type}`, TYPE_TIP[def.type], 6200);
      },
      onTip: (key) => { const t = TIPS[key]; if (t) showTip(key, t, 300); },
      onFlash: (kind) => {
        if (kind === "climb") {
          const el = sky.current, W = WORLDS[sess.current?.def.w ?? 0];
          if (el) { el.style.background = `linear-gradient(0deg, ${W.sky[2]} 0%, ${W.sky[1]} 45%, #ffffff 100%)`; el.animate([{ opacity: 0, transform: "translateY(60%)" }, { opacity: 1, transform: "translateY(0)", offset: 0.55 }, { opacity: 1, transform: "translateY(0)", offset: 0.8 }, { opacity: 0, transform: "translateY(0)" }], { duration: 1700, easing: "ease-in-out" }); }
          return;
        }
        if (kind === "lightning") { white.current?.animate([{ opacity: 0 }, { opacity: 0.5 }, { opacity: 0.1 }, { opacity: 0.35 }, { opacity: 0 }], { duration: 420, easing: "linear" }); return; }
        const el = flash.current; if (!el) return;
        el.style.boxShadow = kind === "boost" ? "inset 0 0 80px rgba(120,200,255,0.55)" : kind === "takedown" ? "inset 0 0 90px rgba(255,190,40,0.7)" : kind === "fail" ? "inset 0 0 180px rgba(0,0,0,0.9), inset 0 0 60px rgba(255,40,30,0.7)" : "inset 0 0 100px rgba(255,40,30,0.8)";
        el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: kind === "boost" ? 420 : kind === "fail" ? 1600 : 600, easing: "ease-out" });
      },
    });
    sess.current = s;
    loadingRef.current(null);
    return () => { s.dispose(); sess.current = null; };
  }, [ready, showTip]);
  useEffect(() => { if (!tip) return; const t = window.setTimeout(() => setTip(null), 6500); return () => window.clearTimeout(t); }, [tip]);
  useEffect(() => { if (!hint) return; const t = window.setTimeout(() => setHint(false), 14000); return () => window.clearTimeout(t); }, [hint]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sess.current?.pause(paused); }, [paused]);

  const toTitle = useCallback(() => {
    const s = sess.current; if (!s) return;
    s.load(useRustbowl.getState().stage, true);
    setScreen("title"); setHud(null); setBanner(null); setTip(null); setHint(false);
  }, []);
  const play = useCallback(() => {
    const s = sess.current; if (!s) return;
    audio.ensure();
    audio.play(rbSound("select"), { gain: 0.6 });
    const st = useRustbowl.getState();
    st.started();
    setGarage(false);
    setScreen("game");
    s.start(st.stage);
  }, []);
  useEffect(() => {
    if (screen !== "game") { setMenu([]); return; }
    setMenu([
      { id: "restart", label: "Restart stage", icon: "🔄", onSelect: () => { setPaused(false); const s = sess.current; if (!s) return; audio.play(rbSound("select"), { gain: 0.6 }); s.start(s.def.n); } },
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
    if (l > R * 1.6) { const k = (l - R * 1.6) / l; d.x0 += dx * k; d.y0 += dy * k; dx = e.clientX - d.x0; dy = e.clientY - d.y0; }
    const sx = Math.max(-1, Math.min(1, dx / R));
    s.stick(Math.sign(sx) * Math.pow(Math.abs(sx), 1.15), dy > R * 0.75);
    setStick({ x: d.x0, y: d.y0, dx: Math.max(-R, Math.min(R, dx)), dy: Math.max(-R, Math.min(R, dy)) });
    if (hint && Math.abs(dx) > 30) setHint(false);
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
  /** buttons you hold down: reverse and nitro */
  const press = (k: "reverse" | "boost", on: boolean) => sess.current?.[k](on);
  const holdDown = (e: React.PointerEvent, k: "reverse" | "boost") => { e.stopPropagation(); try { (e.target as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ok */ } press(k, true); try { navigator.vibrate?.(12); } catch { /* ok */ } };
  const holdUp = (e: React.PointerEvent, k: "reverse" | "boost") => { e.stopPropagation(); press(k, false); };

  const stageN = save.stage;
  const def = stageDef(stageN);
  const W = WORLDS[def.w];
  const car = CARS.find((k) => k.id === save.car) ?? CARS[0];
  const playing = screen === "game" && hud;
  const acc = hud ? WORLDS[stageDef(hud.n).w].accent : W.accent;
  const hidden = hud ? hud.phase === "intro" || hud.phase === "climb" : true;

  return (
    <div className="absolute inset-0 overflow-hidden select-none bg-black text-white" style={{ fontFamily: FONT }}>
      <div ref={host} className="absolute inset-0" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={(e) => e.preventDefault()} />
      <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(0,0,0,0.45) 100%)" }} />
      <div ref={flash} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={white} className="pointer-events-none absolute inset-0 bg-white" style={{ opacity: 0, mixBlendMode: "screen" }} />
      <div ref={sky} className="pointer-events-none absolute inset-0" style={{ opacity: 0 }} />
      <div ref={barTop} className="pointer-events-none absolute inset-x-0 top-0 bg-black" style={{ height: 0 }} />
      <div ref={barBot} className="pointer-events-none absolute inset-x-0 bottom-0 bg-black" style={{ height: 0 }} />

      {/* ---------------------------------------------------------------- title */}
      {screen === "title" && ready && !garage && (
        <div className="absolute inset-0 flex flex-col items-center justify-between px-4 text-center" style={{ paddingTop: "max(18px, env(safe-area-inset-top))", paddingBottom: "max(16px, env(safe-area-inset-bottom))", background: "linear-gradient(180deg, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0) 34%, rgba(0,0,0,0.05) 52%, rgba(0,0,0,0.88) 100%)" }}>
          <div className="mt-10 flex flex-col items-center">
            <p className="text-[11px] font-bold tracking-[0.42em] text-white/80">MOMOBLOBS</p>
            <h1 className="mt-2 font-black italic leading-[0.86] tracking-tight" style={{ fontSize: "clamp(54px,15.5vw,116px)", transform: "skewX(-8deg)" }}>
              <span className="block bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(180deg, #fff4e0 0%, #ffb24a 42%, #b8420e 78%, #6a1e06 100%)", filter: "drop-shadow(0 0 10px rgba(255,120,30,0.5)) drop-shadow(0 4px 0 #2a0c02)" }}>RUSTBOWL</span>
            </h1>
            <p className="mt-1.5 rounded-sm bg-[#ffd23a] px-4 py-0.5 text-[24px] font-black italic tracking-[0.32em] text-black" style={{ clipPath: CUT, boxShadow: "0 3px 0 #6a4a00" }}>DERBY</p>
            <p className="mt-3 text-[12px] font-bold tracking-[0.26em] text-[#ffc88a]">DEMOLITION CAR CRASH 3D</p>
            <p className="mt-2 max-w-xs text-[13px] leading-snug text-white/90" style={{ textShadow: "0 1px 3px #000" }}>Ram, crumple and wreck your way through 20 arenas: dust bowls, mud pits, scrapyards, rooftops and a volcano. Last car running wins. 1000+ stages, then endless remix.</p>
          </div>
          <div className="flex w-full max-w-sm flex-col items-center gap-2.5">
            <div className={`w-full px-4 py-2.5 text-left ${PANEL}`} style={{ borderColor: `${W.accent}77` }}>
              <p className="text-[11px] font-bold tracking-[0.16em]" style={{ color: W.accent }}>{stageN > DESIGNED ? "ENDLESS REMIX" : `ARENA ${def.w + 1} / ${WORLDS.length}`}</p>
              <p className="text-[21px] font-black italic leading-tight">{worldLabel(def)}</p>
              <p className="mt-0.5 text-[12px] text-white/80">{TYPE_ICON[def.type]} Stage {stageN} · {TYPE_NAME[def.type]}{def.type === "boss" ? ` · ${def.bossName}` : ""}</p>
              <p className="mt-0.5 truncate text-[11px] text-white/60">{goalText(def)}</p>
            </div>
            <button type="button" onClick={play} className="relative flex w-full items-center justify-center gap-3 px-6 py-3 transition active:scale-[0.98]" style={{ clipPath: "polygon(16px 0, 100% 0, calc(100% - 16px) 100%, 0 100%)", background: "linear-gradient(90deg, #ff6a1a, #ffb02e)", boxShadow: glow(RUST, 0.8) }}>
              <Play className="size-7 fill-black text-black" />
              <span className="text-left leading-tight text-black">
                <span className="block text-[30px] font-black italic leading-none tracking-wide">{stageN > 1 ? "CONTINUE" : "SMASH!"}</span>
                <span className="block text-[12px] font-bold text-black/75">Stage {stageN}{save.failStage === stageN && save.fails > 1 ? " · rivals ease off" : ""}</span>
              </span>
            </button>
            <div className="flex w-full gap-2">
              <button type="button" onClick={() => { audio.ensure(); audio.play(rbSound("tap"), { gain: 0.5 }); setGarage(true); }} className={`flex flex-1 items-center justify-center gap-1.5 px-3 py-1 text-[13px] font-black italic tracking-wide ${PANEL}`}>
                <CarIcon car={car} size={38} /> GARAGE
              </button>
              <div className={`flex flex-1 flex-col items-center justify-center px-3 py-1.5 text-[11px] ${PANEL}`}>
                <span className="font-bold text-[#ffd23a]">⚙ {save.cash.toLocaleString("en-US")} scrap</span>
                <span className="text-white/70">Best stage {save.best}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------- garage */}
      {screen === "title" && garage && (
        <div className="absolute inset-0 flex flex-col bg-[#0a0604]/85 px-3 backdrop-blur-sm" style={{ paddingTop: "max(70px, calc(env(safe-area-inset-top) + 62px))", paddingBottom: "max(14px, env(safe-area-inset-bottom))" }}>
          <div className="flex items-end justify-between px-1 pb-2">
            <p className="text-[26px] font-black italic leading-none tracking-wider" style={{ textShadow: glow(RUST, 0.5) }}>GARAGE</p>
            <p className="text-[14px] font-bold text-[#ffd23a]">⚙ {save.cash.toLocaleString("en-US")} scrap</p>
          </div>
          <div className="grid flex-1 grid-cols-2 content-start gap-2 overflow-y-auto pb-2">
            {CARS.map((k) => {
              const own = save.owned.includes(k.id), on = save.car === k.id, can = save.cash >= k.cost;
              return (
                <button key={k.id} type="button" onClick={() => {
                  audio.ensure();
                  if (own) { useRustbowl.getState().drive(k.id); audio.play(rbSound("select"), { gain: 0.5 }); }
                  else if (useRustbowl.getState().buy(k.id, k.cost)) audio.play(rbSound("pick_armor"), { gain: 0.5 });
                  else audio.play(rbSound("tap"), { gain: 0.4 });
                }} className={`flex flex-col items-center gap-1 px-2 py-2 ${PANEL}`} style={{ borderColor: on ? RUST : undefined, boxShadow: on ? glow(RUST, 0.45) : undefined }}>
                  <CarIcon car={k} size={70} />
                  <span className="text-[13px] font-black italic">{k.name}</span>
                  <div className="flex w-full flex-col gap-[3px] px-1">
                    <Stat label="SPEED" k={(k.top - 24) / 11} col="#3ab8ff" />
                    <Stat label="WEIGHT" k={(k.mass - 0.7) / 1.05} col="#ffb02e" />
                    <Stat label="ARMOR" k={(k.hp / k.armor - 80) / 160} col="#3aff7a" />
                  </div>
                  <span className="text-[11px] font-semibold" style={{ color: on ? RUST : own ? "#ffffffaa" : can ? "#ffd23a" : "#ffffff55" }}>{on ? "DRIVING" : own ? "TAP TO DRIVE" : `⚙ ${k.cost.toLocaleString("en-US")}`}</span>
                </button>
              );
            })}
          </div>
          <p className="px-2 pb-2 text-center text-[11px] text-white/60">{car.blurb} Win stages to earn scrap — takedowns and Juggernauts pay more.</p>
          <button type="button" onClick={() => { audio.play(rbSound("tap"), { gain: 0.5 }); setGarage(false); }} className="w-full py-3 text-[18px] font-black italic tracking-wide text-black" style={{ clipPath: "polygon(14px 0, 100% 0, calc(100% - 14px) 100%, 0 100%)", background: "linear-gradient(90deg, #ff6a1a, #ffb02e)" }}>DONE</button>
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
                  <p className="min-w-0 truncate text-[11px] font-bold text-white/85">{hud.laps > 1 ? `LAP ${hud.lap}/${hud.laps}` : `${hud.typeIcon} ${hud.typeName}`}</p>
                </div>
                <div className="mt-1 flex flex-wrap gap-[3px]">
                  {hud.pips.map((p, i) => (
                    <span key={i} className="relative h-[7px] overflow-hidden rounded-[2px] bg-white/12" style={{ width: p.boss ? 54 : 16, opacity: p.alive ? 1 : 0.35 }}>
                      <span className="absolute inset-y-0 left-0" style={{ width: `${p.alive ? p.hp * 100 : 0}%`, background: p.boss ? "#ff4a3a" : p.col }} />
                      {!p.alive && <span className="absolute inset-0 grid place-items-center text-[7px] font-black leading-none text-white/80">✕</span>}
                    </span>
                  ))}
                </div>
                <p className="mt-1 truncate text-[10px] text-white/70">{hud.world}{hud.remix ? " · REMIX" : ""} · {hud.goal}</p>
              </div>
            </div>
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-col items-start gap-1.5">
                <HealthBar hp={hud.hp} low={hud.hpLow} armor={hud.armor} power={hud.power} />
                <ModeChip hud={hud} />
              </div>
              <Radar hud={hud} />
            </div>
            {hud.hunted && hud.phase === "play" && (
              <p className="self-center rounded-full bg-[#ff2e2e]/80 px-3 py-0.5 text-[12px] font-black italic tracking-wider" style={{ animation: "rbPulse 0.5s ease-in-out infinite" }}>⚠ INCOMING!</p>
            )}
          </div>
          {/* speed, reverse and NITRO */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between px-3 transition-opacity duration-500" style={{ paddingBottom: "max(14px, calc(env(safe-area-inset-bottom) + 8px))", opacity: hidden ? 0 : 1 }}>
            <div className="flex flex-col items-start">
              <p className="text-[38px] font-black italic leading-none tabular-nums" style={{ color: hud.boosting ? "#bfe8ff" : "#fff4e8", textShadow: glow(hud.boosting ? "#3ab8ff" : acc, 0.5) }}>{hud.kmh}</p>
              <p className="mt-0.5 text-[10px] font-black italic text-white/70">KM/H{hud.reverse ? " · REVERSE" : ""}</p>
            </div>
            <div className="flex items-end gap-2.5">
              <button type="button" aria-label="Reverse" onPointerDown={(e) => holdDown(e, "reverse")} onPointerUp={(e) => holdUp(e, "reverse")} onPointerCancel={() => press("reverse", false)} onLostPointerCapture={() => press("reverse", false)} onContextMenu={(e) => e.preventDefault()}
                className="pointer-events-auto grid size-[60px] place-items-center rounded-full bg-[#0c0806]/65 active:scale-90"
                style={{ boxShadow: hud.reverse ? "0 0 0 2px #ffffff, 0 0 12px #ffffff88" : "0 0 0 1.5px rgba(255,255,255,0.3)" }}>
                <span className="text-center leading-none"><span className="block text-[22px]">⟲</span><span className="block text-[8px] font-black tracking-wider text-white/75">REVERSE</span></span>
              </button>
              <button type="button" aria-label="Nitro" onPointerDown={(e) => holdDown(e, "boost")} onPointerUp={(e) => holdUp(e, "boost")} onPointerCancel={() => press("boost", false)} onLostPointerCapture={() => press("boost", false)} onContextMenu={(e) => e.preventDefault()}
                className="pointer-events-auto relative grid size-[92px] place-items-center rounded-full bg-[#0c0806]/65 active:scale-95"
                style={{ boxShadow: hud.fuel > 0.2 ? `${glow("#3ab8ff", hud.boosting ? 1.1 : 0.55)}, inset 0 0 18px #3ab8ff55` : "0 0 0 1px rgba(255,255,255,0.15)" }}>
                <svg className="absolute inset-0" viewBox="0 0 92 92" aria-hidden>
                  <circle cx={46} cy={46} r={40} fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth={7} />
                  <circle cx={46} cy={46} r={40} fill="none" stroke={hud.fuel > 0.25 ? "#3ab8ff" : "#ff6a3a"} strokeWidth={7} strokeLinecap="round" strokeDasharray={`${hud.fuel * 251.3} 251.3`} transform="rotate(-90 46 46)" style={{ filter: "drop-shadow(0 0 4px #3ab8ff)" }} />
                </svg>
                <span className="relative text-center leading-none">
                  <span className="block text-[26px]">🔥</span>
                  <span className="block text-[10px] font-black italic tracking-wider" style={{ color: hud.fuel > 0.05 ? "#ffffff" : "rgba(255,255,255,0.55)" }}>{hud.boosting ? "NITRO!" : "NITRO"}</span>
                </span>
              </button>
            </div>
          </div>
          {stick && hud.phase === "play" && (
            <div className="pointer-events-none absolute" style={{ left: stick.x - R, top: stick.y - R, width: R * 2, height: R * 2 }}>
              <div className="absolute inset-0 rounded-full border-2 border-white/30 bg-black/15" />
              <div className="absolute left-1/2 top-[78%] -translate-x-1/2 text-[9px] font-black tracking-wider text-white/45">⟲</div>
              <div className="absolute size-[44px] rounded-full bg-white/70" style={{ left: R - 22 + stick.dx, top: R - 22 + stick.dy, boxShadow: "0 0 10px rgba(255,255,255,0.5)" }} />
            </div>
          )}
          {hint && hud.phase === "play" && !tip && !hud.auto && (
            <div className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-8 text-center" style={{ bottom: "max(150px, calc(env(safe-area-inset-bottom) + 142px))" }}>
              <div className="text-3xl" style={{ animation: "rbSwipe 1.6s ease-in-out infinite" }}>👆</div>
              <p className="mt-1 text-[13px] font-bold leading-relaxed text-white" style={{ textShadow: "0 1px 3px #000" }}>Touch and drag left / right to steer<br />Ram rivals with your front · hold 🔥 for nitro</p>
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
          <div key={banner.id} className="pointer-events-none absolute inset-x-0 top-[30%] text-center" style={{ animation: `rbCount ${banner.dur}s ease-out forwards` }}>
            <p className="font-black italic leading-none" style={{ fontSize: "clamp(84px,28vw,170px)", color: "#ffffff", textShadow: `${glow(banner.color, 1.4)}, 0 6px 0 rgba(0,0,0,0.5)`, transform: "skewX(-8deg)" }}>{banner.title}</p>
          </div>
        ) : (
          <div key={banner.id} className="pointer-events-none absolute inset-x-0 flex flex-col items-center px-3 text-center" style={{ top: banner.kind === "clear" ? "26%" : banner.kind === "info" ? "max(150px, 22%)" : "21%", animation: `rbBanner ${banner.dur}s ease-out forwards` }}>
            <div className={`relative w-full overflow-hidden ${banner.kind === "info" ? "max-w-xs px-5 py-2" : "max-w-md px-6 py-3"}`} style={{ clipPath: "polygon(18px 0, 100% 0, calc(100% - 18px) 100%, 0 100%)", background: "linear-gradient(90deg, rgba(16,8,4,0.85), rgba(16,8,4,0.72))", borderTop: `3px solid ${banner.color}`, borderBottom: `3px solid ${banner.color}` }}>
              <div className="pointer-events-none absolute inset-y-0 left-0 w-1/3" style={{ background: `linear-gradient(90deg, ${banner.color}44, transparent)`, animation: "rbSweep 1.2s ease-out 1" }} />
              <p className={`relative font-black italic leading-[0.95] tracking-tight ${banner.kind === "info" ? "text-[clamp(20px,6vw,30px)]" : "text-[clamp(30px,9.5vw,54px)]"}`} style={{ color: "#ffffff", textShadow: glow(banner.color, 0.8), transform: "skewX(-6deg)", animation: banner.kind === "fail" ? "rbShake 0.3s steps(3) 3" : undefined }}>{banner.title}</p>
              {banner.sub2 && <p className={`relative mt-1 font-bold ${banner.kind === "info" ? "text-[12px]" : "text-[13px]"}`} style={{ color: banner.color }}>{banner.sub2}</p>}
              {banner.sub && <p className={`relative mt-0.5 font-semibold text-white/90 ${banner.kind === "info" ? "text-[11px]" : "text-[13px]"}`}>{banner.sub}</p>}
            </div>
          </div>
        )
      )}
      <style>{`@keyframes rbBanner { 0% { opacity: 0; transform: translateX(-40px) skewX(-8deg); } 8% { opacity: 1; transform: translateX(4px) skewX(0); } 14% { transform: translateX(0); } 86% { opacity: 1; transform: translateX(0); } 100% { opacity: 0; transform: translateX(40px); } }
@keyframes rbCount { 0% { opacity: 0; transform: scale(1.8); } 18% { opacity: 1; transform: scale(1); } 75% { opacity: 1; } 100% { opacity: 0; transform: scale(0.85); } }
@keyframes rbPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.07); } }
@keyframes rbSweep { 0% { transform: translateX(-100%); } 100% { transform: translateX(320%); } }
@keyframes rbShake { 0% { transform: translateX(-3px) skewX(-6deg); } 50% { transform: translateX(3px) skewX(-6deg); } 100% { transform: translateX(0) skewX(-6deg); } }
@keyframes rbSwipe { 0%, 100% { transform: translateX(-34px) rotate(-8deg); } 50% { transform: translateX(34px) rotate(8deg); } }`}</style>
    </div>
  );
}

/** the big number on the left: what this event is about */
function MainChip({ hud, acc }: { hud: Hud; acc: string }) {
  let big = `${hud.left}`, small = "LEFT", col = hud.left <= 1 ? "#ffd23a" : "#ffffff";
  if (hud.type === "race") { big = `P${hud.place}`; small = `/ ${hud.field + 1}`; col = hud.place <= Math.max(1, hud.target) ? "#7affa0" : "#ffffff"; }
  if (hud.type === "hunt") { big = `${hud.takedowns}/${hud.target}`; small = "WRECKS"; col = "#ffd23a"; }
  if (hud.type === "crown" && hud.crown) { big = `${Math.floor(hud.crown.me)}`; small = `/ ${hud.target} SEC`; col = hud.crown.owner === "me" ? "#ffd23a" : "#ffffff"; }
  if (hud.type === "survive") { big = `${hud.clock}`; small = "SEC LEFT"; col = hud.clock <= 10 ? "#7affa0" : "#ffffff"; }
  if (hud.type === "boss" && hud.boss) { big = `${Math.round(hud.boss.hp * 100)}%`; small = "ARMOR"; col = hud.boss.stun ? "#ffd23a" : "#ff6a5a"; }
  if (hud.type === "duel" && hud.rival) { big = `${Math.round(hud.rival.hp * 100)}%`; small = hud.rival.name; col = "#ff8a6a"; }
  return (
    <div className={`flex shrink-0 flex-col items-center justify-center px-2.5 py-1 ${PANEL}`} style={{ borderColor: `${acc}77`, minWidth: 76 }}>
      <p key={big} className="text-[27px] font-black italic leading-none tabular-nums" style={{ color: col, textShadow: glow(col, 0.4), animation: "rbPulse 0.3s ease-out 1" }}>{big}</p>
      <p className="max-w-[80px] truncate text-[10px] font-black italic text-white/70">{small}</p>
    </div>
  );
}
/** your car's health: green → orange → red, shaking when you take a big hit */
function HealthBar({ hp, low, armor, power }: { hp: number; low: boolean; armor: boolean; power: boolean }) {
  const last = useRef(hp), [fx, setFx] = useState<{ k: "lose" | "gain"; id: number } | null>(null);
  useEffect(() => {
    if (Math.abs(hp - last.current) > 0.06) setFx({ k: hp < last.current ? "lose" : "gain", id: Date.now() });
    last.current = hp;
  }, [hp]);
  const col = hp < 0.25 ? "#ff3a2a" : hp < 0.5 ? "#ffb02e" : "#3aff7a";
  return (
    <div key={fx?.id ?? 0} className={`flex items-center gap-1.5 px-2 py-[5px] ${PANEL}`} style={{ borderColor: `${col}66`, animation: fx?.k === "lose" ? "rbShake 0.12s linear 3" : fx?.k === "gain" ? "rbPulse 0.35s ease-out 1" : low ? "rbPulse 0.7s ease-in-out infinite" : undefined }}>
      <span className="text-[12px] leading-none">🔧</span>
      <span className="relative h-[10px] w-[112px] overflow-hidden rounded-[3px] bg-white/12">
        <span className="absolute inset-y-0 left-0 rounded-[3px] transition-[width] duration-200" style={{ width: `${hp * 100}%`, background: `linear-gradient(90deg, ${col}, ${col}cc)`, boxShadow: `0 0 6px ${col}` }} />
        {[0.25, 0.5, 0.75].map((k) => <span key={k} className="absolute inset-y-0 w-px bg-black/40" style={{ left: `${k * 100}%` }} />)}
      </span>
      <span className="w-8 text-right text-[11px] font-black tabular-nums" style={{ color: col }}>{Math.round(hp * 100)}%</span>
      {armor && <span className="rounded bg-[#ffd23a] px-1 text-[9px] font-black text-black">🛡</span>}
      {power && <span className="rounded bg-[#ff4a2a] px-1 text-[9px] font-black text-white">💥×2</span>}
    </div>
  );
}
/** the event's own readout: the clock, the crown race, the bomb, the Juggernaut, the ring of fire */
function ModeChip({ hud }: { hud: Hud }) {
  const chip = (content: React.ReactNode, col = "#ffffff", warn = false) => (
    <div className={`flex items-center gap-1.5 px-2.5 py-1 text-[12px] font-bold tabular-nums ${PANEL}`} style={{ borderColor: warn ? "#ff4a3a" : `${col}55`, color: col, animation: warn ? "rbPulse 0.5s ease-in-out infinite" : undefined }}>{content}</div>
  );
  if (hud.bomb) return chip(<>💣 {hud.bomb.me ? "YOU HAVE IT!" : hud.bomb.name} · {hud.bomb.t.toFixed(1)}s</>, hud.bomb.me ? "#ff6a5a" : "#ffd27a", hud.bomb.me);
  if (hud.type === "bomb") return chip(<>💣 The bomb is coming…</>, "#ffd27a");
  if (hud.crown) return chip(<>👑 YOU {hud.crown.me.toFixed(0)}s · {hud.crown.bestName || "—"} {hud.crown.best.toFixed(0)}s{hud.crown.owner === "me" ? " · SCORING" : hud.crown.owner === "rival" ? " · TAKE IT BACK!" : ""}</>, hud.crown.owner === "me" ? "#ffd23a" : "#ffffff", hud.crown.best > hud.target - 4);
  if (hud.type === "hunt") return chip(<>⏱ {hud.clock}s · wreck {Math.max(0, hud.target - hud.takedowns)} more</>, hud.clock < 12 ? "#ff6a5a" : "#ffffff", hud.clock < 12);
  if (hud.type === "survive") return chip(<>⏱ Survive {hud.clock}s · {hud.left} on you</>, "#7affff");
  if (hud.boss) return chip(<>🦖 {hud.boss.name}{hud.boss.stun ? " · STUNNED! HIT ITS BACK" : hud.boss.charging ? " · CHARGING!" : ""}</>, hud.boss.stun ? "#ffd23a" : "#ff8a7a", hud.boss.charging);
  if (hud.ring) return chip(<>🔥 RING OF FIRE · stay inside</>, "#ff8a3a", true);
  if (hud.type === "race") return chip(<>🏁 Top {hud.target} to win · shove them into walls</>, "#ffffff");
  return chip(<>💥 {hud.left} rival{hud.left === 1 ? "" : "s"} still running</>, "#ffffff");
}
/** a radar turned with your car: rivals as dots, red when one is lining you up */
function Radar({ hud }: { hud: Hud }) {
  const S = 84, c = S / 2;
  const col: Record<string, string> = { car: "#ffffff", boss: "#ff3a2a", hunter: "#ff3a2a", bomb: "#ff9a2a", pick: "#3aff7a", zone: "#ffd23a", target: "#ffd23a" };
  return (
    <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} className="shrink-0" aria-hidden style={{ filter: "drop-shadow(0 1px 3px rgba(0,0,0,0.6))" }}>
      <circle cx={c} cy={c} r={c - 1} fill="rgba(12,8,6,0.62)" stroke="rgba(255,255,255,0.22)" />
      <circle cx={c} cy={c} r={(c - 1) * 0.5} fill="none" stroke="rgba(255,255,255,0.1)" />
      <line x1={c} y1={3} x2={c} y2={S - 3} stroke="rgba(255,255,255,0.08)" />
      <line x1={3} y1={c} x2={S - 3} y2={c} stroke="rgba(255,255,255,0.08)" />
      {hud.radar.map((b, i) => {
        const x = c + b.x * (c - 5), y = c + b.y * (c - 5);
        if (b.k === "zone") return <circle key={i} cx={x} cy={y} r={7} fill="rgba(255,210,58,0.25)" stroke="#ffd23a" strokeWidth={1.5} />;
        if (b.k === "pick") return <rect key={i} x={x - 2.5} y={y - 2.5} width={5} height={5} fill={col.pick} />;
        return <circle key={i} cx={x} cy={y} r={b.k === "boss" ? 5.5 : 3.6} fill={col[b.k]} stroke={b.k === "hunter" ? "#ffffff" : "none"} strokeWidth={1} />;
      })}
      <path d={`M ${c} ${c - 6} L ${c + 4.5} ${c + 5} L ${c} ${c + 2.5} L ${c - 4.5} ${c + 5} Z`} fill="#3ad8ff" />
    </svg>
  );
}
