"use client";
// Wobble Wheels — a 2D jelly-car driving game. Drive a squishy car across big tracks: gas, brake, and tip the car in
// the air to land on your wheels. Ramps over gaps, hills, ice, bounce pads, boost pads, platform hops, red spikes and
// red ceilings; checkpoints split every track, coins buy new cars. 1000 designed stages across twenty worlds (each
// with its own scenery and music), a long finale every fifty, then endless remixes — every stage driven by a bot first.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Chewy, Racing_Sans_One } from "next/font/google";
import { ArrowLeft, Check, ChevronRight, Lock, Play, RotateCcw, Star, Trophy, X } from "lucide-react";
import { CoinIcon } from "@/components/brand/CoinPill";
import { usePlayer } from "@/components/player/PlayerContext";
import { useProfile } from "@/lib/store";
import { audio, type MusicName, type Sound } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { DESIGNED, STAGES_PER_WORLD, WORLDS, passOf, worldIndex, worldOf, type StageDef } from "../track";
import { getStage, prepareStage } from "../factory";
import { useWobble, useWobbleHydrated } from "../save";
import { SKINS, type Skin } from "./skins";
import { WobbleScene, type SceneEvent, type SceneSound } from "./Scene";
import { WBL_CSS } from "./styles";

const chewy = Chewy({ weight: "400", subsets: ["latin"], variable: "--font-chewy", display: "swap" });
const racing = Racing_Sans_One({ weight: "400", subsets: ["latin"], variable: "--font-racing", display: "swap" });

export const WOBBLE_SFX = ["land", "bounce", "boost", "crash", "coin", "checkpoint", "finish", "respawn", "win", "star", "world", "open", "buy", "go"] as const;
type Sfx = (typeof WOBBLE_SFX)[number];
const sfxName = (k: Sfx) => `a:wobble_${k}` as Sound;
const music = (k: string) => `a:wobble_${k}_${k === "title" ? "calm" : "action"}` as MusicName;
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } };
const fmtT = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
interface Run { coins: number; crashes: number; cps: number; time: number; prog: number; over: boolean }
interface Result { stage: number; stars: number; time: number; best: number; coins: number; worldDone: boolean; profile: number }

export default function WobbleApp({ slug }: { slug: string; title: string }) {
  const ready = useWobbleHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const skin = useWobble((s) => s.skin);
  const [screen, setScreen] = useState<"home" | "game">("home");
  const [def, setDef] = useState<StageDef | null>(null);
  const [run, setRunState] = useState<Run | null>(null);
  const [phase, setPhase] = useState<"ready" | "play" | "done">("ready");
  const [result, setResult] = useState<Result | null>(null);
  const [sheet, setSheet] = useState<"" | "help" | "garage">("");
  const [pops, setPops] = useState<{ id: number; text: string }[]>([]);
  const [pads, setPads] = useState({ gas: false, brake: false, back: false, fwd: false });
  const [loadingStage, setLoadingStage] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<WobbleScene | null>(null);
  const runRef = useRef<Run | null>(null), defRef = useRef<StageDef | null>(null);
  const popId = useRef(0), keys = useRef({ gas: false, brake: false, back: false, fwd: false }), touch = useRef({ gas: false, brake: false, back: false, fwd: false });
  const stateRef = useRef({ sheet: "", paused: false, phase: "ready", result: false });
  const goRef = useRef<() => void>(() => undefined);
  useEffect(() => { defRef.current = def; }, [def]);
  useEffect(() => { stateRef.current = { sheet, paused, phase, result: !!result }; }, [sheet, paused, phase, result]);
  const setRun = useCallback((r: Run) => { runRef.current = r; setRunState(r); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Pumping up the jelly");
    void audio.preload(WOBBLE_SFX.map(sfxName), [music("title")]);
    void audio.playMusic(music("title"));
    audio.warmMusic([music(worldOf(useWobble.getState().stage).music)]);
    prepareStage(useWobble.getState().stage);
  }, []);
  useEffect(() => { if (ready) setLoading(null); }, [ready, setLoading]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sceneRef.current?.setSkin(skin); }, [skin]);
  const sfx = useCallback((k: Sfx, o: { rate?: number; gain?: number; delay?: number } = {}) => {
    audio.play(sfxName(k), { gain: o.gain ?? 0.55, rate: o.rate, delay: o.delay, reverb: 0.12, duck: k === "win" || k === "world" || k === "crash" });
  }, []);
  const pop = useCallback((text: string) => { const id = ++popId.current; setPops((p) => [...p.slice(-2), { id, text }]); setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 1100); }, []);

  // ---------------------------------------------------------------- input: keys and touch pads feed the scene
  const applyInput = useCallback(() => {
    const k = keys.current, t = touch.current, sc = sceneRef.current; if (!sc) return;
    const gas = (k.gas || t.gas ? 1 : 0) - (k.brake || t.brake ? 1 : 0), tilt = (k.fwd || t.fwd ? 1 : 0) - (k.back || t.back ? 1 : 0);
    sc.input = { gas, tilt };
  }, []);
  useEffect(() => {
    if (screen !== "game") return;
    const map: Record<string, keyof typeof keys.current> = { ArrowUp: "gas", KeyW: "gas", ArrowDown: "brake", KeyS: "brake", ArrowLeft: "back", KeyA: "back", ArrowRight: "fwd", KeyD: "fwd" };
    const down = (e: KeyboardEvent) => { const m = map[e.code]; if (!m) return; e.preventDefault(); keys.current[m] = true; applyInput(); if (stateRef.current.phase === "ready" && !stateRef.current.sheet) goRef.current(); };
    const up = (e: KeyboardEvent) => { const m = map[e.code]; if (!m) return; keys.current[m] = false; applyInput(); };
    window.addEventListener("keydown", down); window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [screen, applyInput]);
  const press = (k: keyof typeof touch.current, on: boolean) => { touch.current[k] = on; setPads({ ...touch.current }); applyInput(); };

  // ---------------------------------------------------------------- scene events
  const onEvent = (e: SceneEvent) => {
    const r0 = runRef.current, d = defRef.current; if (!r0 || !d || r0.over) return;
    if (e.e === "progress") { setRun({ ...r0, prog: e.f, time: e.time }); return; }
    if (e.e === "coin") { setRun({ ...r0, coins: r0.coins + 1 }); return; }
    if (e.e === "checkpoint") { setRun({ ...r0, cps: e.n }); pop("Checkpoint!"); buzz(20); return; }
    if (e.e === "crash") {
      setRun({ ...r0, crashes: r0.crashes + 1 }); pop(e.why === "red" ? "Ouch!" : e.why === "flip" ? "Flipped!" : "Whoops!"); buzz(90);
      setTimeout(() => { if (!runRef.current?.over) sceneRef.current?.respawn(); }, 900);
      return;
    }
    if (e.e === "finish") {
      const r = { ...r0, time: e.time, prog: 1, over: true }; setRun(r); setPhase("done"); buzz(40);
      const stars = e.time <= d.par * 1.12 ? 3 : e.time <= d.par * 1.4 ? 2 : 1;
      const profile = 5 + stars * 3 + (d.boss ? 20 : 0);
      const coins = r.coins * 5 + stars * 20;
      useProfile.getState().earnCoins(profile);
      const best = Math.min(useWobble.getState().best[d.stage] ?? Infinity, e.time);
      useWobble.getState().win(d.stage, stars, e.time, coins);
      const worldDone = d.stage % STAGES_PER_WORLD === 0;
      setTimeout(() => { setResult({ stage: d.stage, stars, time: e.time, best, coins, worldDone, profile }); sfx(worldDone ? "world" : "win", { gain: 0.8 }); for (let k = 0; k < stars; k++) sfx("star", { delay: 0.5 + k * 0.28, gain: 0.5, rate: 1 + k * 0.08 }); }, 1800);
      track("wobble_clear", { stage: d.stage, stars });
    }
  };
  const evRef = useRef(onEvent);
  useEffect(() => { evRef.current = onEvent; });

  useLayoutEffect(() => {
    if (screen !== "game" || !host.current) return;
    const sc = new WobbleScene(host.current, {
      canPlay: () => { const s = stateRef.current; return !s.sheet && !s.paused && s.phase === "play"; },
      event: (e) => evRef.current(e),
      sound: (s: SceneSound, n = 0) => {
        if (s === "land") sfx("land", { gain: Math.min(0.7, 0.2 + n * 0.03), rate: 0.9 + Math.random() * 0.2 });
        else if (s === "coin") sfx("coin", { gain: 0.35, rate: 0.95 + Math.random() * 0.15 });
        else sfx(s as Sfx, { gain: 0.6 });
      },
    });
    sceneRef.current = sc;
    return () => { sc.dispose(); sceneRef.current = null; };
  }, [screen, sfx]);

  // ---------------------------------------------------------------- stages
  const start = useCallback(async (stage: number) => {
    setLoadingStage(true);
    let d: StageDef;
    try { d = await getStage(stage); } finally { setLoadingStage(false); }
    defRef.current = d; setDef(d);
    setRun({ coins: 0, crashes: 0, cps: 0, time: 0, prog: 0, over: false });
    setResult(null); setSheet(""); setPhase("ready"); setPops([]);
    setScreen("game");
    setTimeout(() => sceneRef.current?.load(d.track, worldOf(stage), useWobble.getState().skin), 30);
    void audio.playMusic(music(worldOf(stage).music));
    audio.warmMusic([music(worldOf(stage + STAGES_PER_WORLD).music)]);
    prepareStage(stage + 1);
    if (!useWobble.getState().seenHelp) setSheet("help");
    track("wobble_start", { stage });
  }, [setRun]);
  const go = () => { if (stateRef.current.phase !== "ready") return; setPhase("play"); stateRef.current.phase = "play"; sceneRef.current?.start(); sfx("go", { gain: 0.6 }); };
  useEffect(() => { goRef.current = go; });
  const restart = () => { const d = defRef.current; if (d) void start(d.stage); };
  const next = useCallback(() => { const r = result; if (r) void start(r.stage + 1); }, [result, start]);
  const leave = () => { sceneRef.current?.stop(); setScreen("home"); setResult(null); setSheet(""); void audio.playMusic(music("title")); };

  // QA / card clip hook (dev only)
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __wobble?: unknown }).__wobble = {
      start: (stage: number) => { useWobble.getState().sawHelp(); void start(stage); }, go: () => go(), phase: () => stateRef.current.phase, def: () => defRef.current, run: () => runRef.current,
      bot: (on: boolean) => { if (sceneRef.current) sceneRef.current.auto = on; }, scene: () => sceneRef.current,
    };
  });

  const stage = def?.stage ?? 1;
  const w = worldOf(screen === "game" ? stage : useWobble.getState().stage);
  const inS = ((stage - 1) % STAGES_PER_WORLD) + 1;
  return (
    <div className={`wbl-root ${chewy.variable} ${racing.variable}`} style={{ ["--s1" as string]: w.sky[0], ["--s2" as string]: w.sky[1] }}>
      <style>{WBL_CSS}</style>
      {screen === "home" && <Home ready={ready} onPlay={(s) => void start(s)} onGarage={() => setSheet("garage")} />}

      {screen === "game" && def && run && (
        <div className="absolute inset-0 z-[2]" onPointerDown={() => { if (phase === "ready" && !sheet && sceneRef.current?.skipIntro() === false) go(); }}>
          <div ref={host} className="wbl-stage" />
          <AnimatePresence>{pops.map((p) => <motion.span key={p.id} className="wbl-pop left-1/2 top-[30%] text-[34px]" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 1.2, 1], opacity: [0, 1, 1, 0], y: -24 }} transition={{ duration: 1.1 }}>{p.text}</motion.span>)}</AnimatePresence>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 pt-[calc(max(env(safe-area-inset-top),10px)+4px)] pr-[64px] pl-3">
            <button type="button" aria-label="Back" onClick={leave} className="wbl-round pointer-events-auto size-10 shrink-0"><ArrowLeft className="size-5" /></button>
            <div className="min-w-0 flex-1">
              <p className="wbl-time">{fmtT(run.time)}</p>
              <p className="text-[11px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.6)]">Level {stage} · {w.name}{passOf(stage) ? " · Remix" : ""}{def.boss ? " · Finale" : ""} · {inS}/{STAGES_PER_WORLD}</p>
            </div>
            <span className="wbl-chip"><CoinIcon size={16} /> {run.coins}</span>
            <span className="wbl-chip">💥 {run.crashes}</span>
            <button type="button" aria-label="Restart" onClick={restart} className="wbl-round pointer-events-auto size-10 shrink-0"><RotateCcw className="size-5" /></button>
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-[calc(max(env(safe-area-inset-top),10px)+58px)] flex justify-center px-6">
            <div className="wbl-prog w-full max-w-md">
              <b style={{ width: `${run.prog * 100}%` }} />
              {def.track.checkpoints.map((x, k) => <i key={k} style={{ left: `${((x - def.track.start) / (def.track.finish - def.track.start)) * 100}%`, background: k < run.cps ? "#3ad05a" : "#ffffff" }} />)}
              <u style={{ left: `${run.prog * 100}%` }}>🚗</u>
            </div>
          </div>
          {phase !== "done" && (
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between px-4 pb-[calc(env(safe-area-inset-bottom)+16px)]" onPointerDown={(e) => e.stopPropagation()}>
              <div className="flex gap-3">
                <Pad label="◀" cls="brake" on={pads.brake} set={(v) => press("brake", v)} aria="Brake / reverse" />
                <Pad label="▶" cls="gas" on={pads.gas} set={(v) => press("gas", v)} aria="Gas" />
              </div>
              <div className="flex gap-3">
                <Pad label="⟲" cls="" on={pads.back} set={(v) => press("back", v)} aria="Tip back" />
                <Pad label="⟳" cls="" on={pads.fwd} set={(v) => press("fwd", v)} aria="Tip forward" />
              </div>
            </div>
          )}
          {phase === "ready" && !sheet && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
              <motion.div className="wbl-card w-full max-w-sm px-6 py-5 text-center" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 14, delay: 0.6 }}>
                <p className="text-xs font-extrabold tracking-widest uppercase opacity-60">Level {stage}{def.boss ? " · World finale" : ""} · {Math.round(def.track.finish)} m</p>
                <p className="wbl-display mt-1 text-[30px] leading-tight">Drive to the flag!</p>
                <p className="mt-1 text-sm font-bold opacity-70">{def.track.checkpoints.length} checkpoints · beat {fmtT(def.par * 1.12)} for 3 stars</p>
                <span className="wbl-btn wbl-cta mt-4 inline-flex items-center gap-2 px-8 py-3 text-xl"><Play className="size-5 fill-current" /> Tap to start</span>
              </motion.div>
            </div>
          )}
        </div>
      )}

      {loadingStage && <div className="absolute inset-0 z-30 grid place-items-center bg-black/10"><div className="flex flex-col items-center gap-3"><div className="h-12 w-12 animate-spin rounded-full border-[5px] border-white/60 border-t-[#ff3a4a]" /><p className="wbl-display text-lg text-white drop-shadow">Building the track…</p></div></div>}

      <AnimatePresence>
        {sheet === "help" && (
          <Sheet key="help" title="How to drive" onClose={() => { useWobble.getState().sawHelp(); setSheet(""); }}>
            <ul className="grid gap-2 text-[15px]">
              <li>▶ <b>Gas</b> and ◀ <b>brake / reverse</b> (↑ ↓ or W S).</li>
              <li>⟲ ⟳ <b>Tip the car</b> in the air to land on your wheels (← → or A D).</li>
              <li>🟥 Red spikes, red bars and red lava, falling off the track or landing on your roof send you back to the last checkpoint.</li>
              <li>🟨 Bounce pads throw you high, 🟦 boost pads fire you forward, ❄️ ice is slippery.</li>
              <li>🏁 Reach the flag fast for 3 stars. Coins buy new cars.</li>
            </ul>
            <button type="button" className="wbl-btn wbl-cta mt-5 w-full py-3 text-lg" onClick={() => { useWobble.getState().sawHelp(); setSheet(""); }}>Let&apos;s roll!</button>
          </Sheet>
        )}
        {sheet === "garage" && <Garage key="garage" onClose={() => setSheet("")} onBuy={() => sfx("buy", { gain: 0.7 })} />}
        {result && <ClearSheet key={`clear-${result.stage}`} r={result} onNext={next} onHome={leave} onRetry={restart} />}
      </AnimatePresence>
      <span className="hidden" data-slug={slug} />
    </div>
  );
}

function Pad({ label, cls, on, set, aria }: { label: string; cls: string; on: boolean; set: (v: boolean) => void; aria: string }) {
  return (
    <button type="button" aria-label={aria} className={`wbl-pad ${cls} ${on ? "on" : ""}`}
      onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); set(true); }}
      onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onLostPointerCapture={() => set(false)} onContextMenu={(e) => e.preventDefault()}>
      {label}
    </button>
  );
}

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div className="absolute inset-0 z-40 flex items-end justify-center bg-[#24203a]/40 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="wbl-card max-h-[88%] w-full max-w-md overflow-y-auto !rounded-b-none p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:!rounded-b-[24px]" initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between"><h2 className="wbl-display text-2xl">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-black/5"><X className="size-5" /></button></div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function ClearSheet({ r, onNext, onHome, onRetry }: { r: Result; onNext: () => void; onHome: () => void; onRetry: () => void }) {
  const [left, setLeft] = useState(r.worldDone ? 8 : 6);
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => { if (left === 1) onNext(); setLeft((x) => x - 1); }, 1000); return () => clearTimeout(t); }, [left, onNext]);
  const s = worldOf(r.stage), ns = worldOf(r.stage + 1);
  return (
    <motion.div className="absolute inset-0 z-40 grid place-items-center bg-[#24203a]/40 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="wbl-card w-full max-w-sm overflow-hidden text-center" initial={{ scale: 0.8, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 16 }}>
        <div className="px-5 pt-5 pb-4 text-white" style={{ background: "linear-gradient(140deg,#ffb05a,#ff3a4a 60%,#b03a8a)" }}>
          <div className="flex justify-center gap-1">{[0, 1, 2].map((i) => <motion.span key={i} initial={{ scale: 0, rotate: -40 }} animate={{ scale: i < r.stars ? 1 : 0.8, rotate: 0 }} transition={{ delay: 0.4 + i * 0.25, type: "spring" }}><Star className={`size-10 ${i < r.stars ? "fill-[#fff3a0] text-white" : "fill-white/40 text-white/60"}`} /></motion.span>)}</div>
          <h2 className="wbl-display mt-1 text-3xl drop-shadow">{r.worldDone ? "World cleared!" : "Finish!"}</h2>
          <p className="mt-1 text-sm font-bold opacity-90">{r.worldDone ? `${s.name} done — next: ${ns.name}` : `${s.name} · ${((r.stage - 1) % STAGES_PER_WORLD) + 1} of ${STAGES_PER_WORLD}`}</p>
        </div>
        <div className="px-5 py-4">
          <p className="wbl-display text-4xl">{fmtT(r.time)}</p>
          <p className="text-xs font-bold opacity-60">best {fmtT(r.best)}</p>
          <p className="mt-2 flex items-center justify-center gap-3 text-sm font-bold"><span className="flex items-center gap-1"><CoinIcon size={18} /> +{r.coins} for cars</span><span className="opacity-60">+{r.profile} MOMOBLOBS coins</span></p>
          <div className="mt-4 grid gap-2">
            <button type="button" className="wbl-btn wbl-cta flex items-center justify-center gap-2 py-3 text-lg" onClick={onNext}>Level {r.stage + 1}{left > 0 ? ` in ${left}` : ""} <ChevronRight className="size-5" /></button>
            <div className="grid grid-cols-2 gap-2"><button type="button" className="wbl-btn wbl-soft py-2.5" onClick={onRetry}>Race again</button><button type="button" className="wbl-btn wbl-soft py-2.5" onClick={onHome}>Home</button></div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/** a small drawing of a car skin */
export function CarIcon({ s, size = 72 }: { s: Skin; size?: number }) {
  return (
    <svg viewBox="0 0 100 64" width={size} height={size * 0.64} aria-hidden>
      <path d="M94 42 L95 30 Q76 26 72 25 L62 12 Q60 9 56 9 L36 9 Q32 9 30 12 L22 26 Q8 28 5 32 L5 42 Q5 46 10 46 L90 46 Q94 46 94 42 Z" fill={s.body} stroke="#24203a" strokeWidth="3" strokeLinejoin="round" />
      <path d="M33 13 L49 13 L49 26 L25 26 Z" fill="#c8f0ff" stroke="#24203a" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M53 13 L59 13 Q60 13 61 15 L68 26 L53 26 Z" fill="#c8f0ff" stroke="#24203a" strokeWidth="2.5" strokeLinejoin="round" />
      {s.stripe && <rect x="8" y="34" width="84" height="4" fill={s.stripe} />}
      <ellipse cx="91" cy="32" rx="3" ry="2.5" fill="#fff6b0" stroke="#24203a" strokeWidth="1.5" />
      <ellipse cx="7" cy="33" rx="2.5" ry="2.5" fill="#ff3a3a" stroke="#24203a" strokeWidth="1.5" />
      {[26, 74].map((x) => <g key={x}><circle cx={x} cy="48" r="11" fill="#1e1e2a" /><circle cx={x} cy="48" r="5" fill={s.rim} /></g>)}
    </svg>
  );
}
function Garage({ onClose, onBuy }: { onClose: () => void; onBuy: () => void }) {
  const bank = useWobble((s) => s.bank), owned = useWobble((s) => s.owned), skin = useWobble((s) => s.skin);
  return (
    <Sheet title="Garage" onClose={onClose}>
      <p className="mb-3 flex items-center gap-1.5 text-sm font-extrabold"><CoinIcon size={18} /> {bank.toLocaleString()} <span className="font-bold opacity-60">coins from your races</span></p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {SKINS.map((k) => {
          const has = owned.includes(k.id), on = skin === k.id, can = bank >= k.price;
          return (
            <button key={k.id} type="button" className={`wbl-car ${on ? "on" : ""} ${has ? "" : "locked"}`} onClick={() => { if (has) useWobble.getState().equip(k.id); else if (useWobble.getState().buy(k.id, k.price)) onBuy(); }}>
              <CarIcon s={k} size={84} />
              <span className="text-[12px] font-extrabold">{k.name}</span>
              <span className={`flex items-center gap-1 text-[11px] font-extrabold ${has ? "text-[#2aa85a]" : can ? "text-[#ff3a4a]" : "opacity-50"}`}>{on ? <><Check className="size-3.5" /> Driving</> : has ? "Use" : <>{can ? <CoinIcon size={13} /> : <Lock className="size-3" />} {k.price.toLocaleString()}</>}</span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

function Title() {
  const [hop, setHop] = useState(0);
  const cols: [string, string][] = [["#ff9a9a", "#e8203a"], ["#ffd08a", "#ff7a1a"], ["#fff29a", "#ffc01a"], ["#b8ff9a", "#2ab84a"], ["#9ad8ff", "#2a7aff"], ["#e0b0ff", "#8a3ae8"]];
  return (
    <div className="wbl-title" role="img" aria-label="Wobble Wheels" onPointerDown={() => setHop((h) => h + 1)}>
      <div className="wbl-wob">{[..."WOBBLE"].map((ch, i) => <span key={`${i}-${hop}`} data-t={ch} style={{ ["--a" as string]: cols[i][0], ["--b" as string]: cols[i][1], animationDelay: `${i * 0.07}s, ${0.7 + i * 0.12}s` }}>{ch}</span>)}</div>
      <div className="wbl-whe"><i className="wbl-streak" />{[..."WHEELS"].map((ch, i) => <span key={`${i}-${hop}`} data-t={ch} style={{ animationDelay: `${0.45 + i * 0.05}s` }}>{ch}</span>)}</div>
    </div>
  );
}

function Home({ ready, onPlay, onGarage }: { ready: boolean; onPlay: (stage: number) => void; onGarage: () => void }) {
  const save = useWobble();
  const stage = save.stage, w = worldOf(stage), wi = worldIndex(stage), remix = passOf(stage) > 0, at = (stage - 1) % STAGES_PER_WORLD;
  const car = SKINS.find((k) => k.id === save.skin) ?? SKINS[0];
  return (
    <div className="wbl-scroll">
      <div className="mx-auto max-w-3xl px-4 pt-[calc(max(env(safe-area-inset-top),14px)+58px)] pb-16">
        <div className="grid grid-cols-3 gap-2">
          {[[Play, String(stage), "Level"], [Star, String(save.totalStars), "Stars"], [Trophy, save.bank.toLocaleString(), "Coins"]].map(([I, v, k]) => {
            const Icon = I as typeof Star;
            return <div key={k as string} className="wbl-card flex items-center gap-2 !rounded-[18px] px-3 py-2.5 !shadow-none"><Icon className="size-6 shrink-0 text-[#ff3a4a]" /><span className="min-w-0"><span className="wbl-display block truncate text-xl leading-none">{ready ? (v as string) : "–"}</span><span className="text-[10px] font-extrabold tracking-wider uppercase opacity-60">{k as string}</span></span></div>;
          })}
        </div>
        <h1 className="sr-only">Wobble Wheels — jelly car driving game</h1>
        <Title />
        <p className="mx-auto max-w-lg text-center text-[14px] leading-snug font-bold text-[#24203a]/80">A hard one: drive a squishy jelly car over lava gaps, narrow slabs, spikes and ice — tip it in the air to land on your wheels, never touch the red, and never land on your roof.</p>
        <div className="wbl-card relative mt-3 overflow-hidden p-5">
          <p className="text-xs font-extrabold tracking-widest uppercase opacity-60">🏁 {w.name}{remix ? " · Remix" : ""}</p>
          <p className="wbl-display mt-1 text-5xl leading-none">Level {stage}</p>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-black/10"><div className="h-full rounded-full" style={{ width: `${(at / STAGES_PER_WORLD) * 100}%`, background: "linear-gradient(90deg,#ffd23a,#ff3a4a)" }} /></div>
          <p className="mt-1 text-[11px] font-bold opacity-60">{at} of {STAGES_PER_WORLD} tracks in this world</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => onPlay(stage)} className="wbl-btn wbl-cta inline-flex items-center gap-2 px-9 py-3.5 text-2xl"><Play className="size-6 fill-current" /> Drive</button>
            <button type="button" onClick={onGarage} className="wbl-btn wbl-cta2 inline-flex items-center gap-2 px-5 py-3 text-lg">🚗 Garage</button>
            <span className="ml-auto hidden sm:block"><CarIcon s={car} size={110} /></span>
          </div>
        </div>
        <div className="mt-6 flex items-end justify-between"><h2 className="wbl-display text-[24px] leading-none">The worlds</h2><span className="text-xs font-bold opacity-70">{STAGES_PER_WORLD} tracks each · never ending</span></div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WORLDS.map((s, i) => {
            const done = remix || Math.floor((stage - 1) / STAGES_PER_WORLD) > i, now = i === wi;
            return (
              <div key={s.id} className={`overflow-hidden rounded-2xl border-[3px] shadow-md ${done || now ? "" : "opacity-60"}`} style={{ borderColor: now ? "#ff3a4a" : "#fff", background: `linear-gradient(180deg, ${s.sky[0]}, ${s.sky[1]} 60%, ${s.top} 60%, ${s.top} 68%, ${s.ground} 68%)` }}>
                <div className="p-3" style={{ color: "#24203a" }}>
                  <p className="text-[13px] font-extrabold" style={{ color: ["city", "moon", "lava", "night", "crystal", "volcano"].includes(s.id) ? "#fff" : "#24203a" }}>{s.name}</p>
                  <p className="mt-6 text-[11px] font-bold text-white drop-shadow">{now ? `track ${at + 1} of ${STAGES_PER_WORLD}` : done ? "★ cleared" : `from level ${i * STAGES_PER_WORLD + 1}`}</p>
                </div>
              </div>
            );
          })}
        </div>
        <div className="wbl-card mt-6 grid gap-1.5 p-4 text-[14px]">
          <p className="wbl-display text-lg">How it works</p>
          <p>▶ Gas, ◀ brake, ⟲ ⟳ tip the car in the air. Land on your wheels — the jelly soaks up the bumps.</p>
          <p>🟥 Red ends the run: you restart from the last checkpoint. Bounce pads, boost pads and ice change how you drive.</p>
          <p>🌍 1000 big tracks across twenty worlds, a long finale in each, then endless remixes — every track driven by a bot first.</p>
        </div>
        <p className="mt-6 text-center text-[11px] font-bold opacity-60">Progress is saved on this device and joins the global ranking when MOMOBLOBS sign-in arrives. {DESIGNED} designed tracks.</p>
      </div>
    </div>
  );
}
