"use client";
// Bubble Siege — a bubble shooter where the cannon sits in the middle and the bubble storm closes in from every side.
// Aim anywhere, match three to pop, cut bubbles loose from the walls to drop them, free the stars and hold the storm
// back from the danger ring. 1000 designed stages across twenty worlds (each with its own colours and music), a boss
// every ten (survive the waves, then clear the storm), then endless remixes. Rainbow meter and Blast boosters.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Passion_One, Rubik_Bubbles } from "next/font/google";
import { ArrowLeft, ChevronRight, Play, RotateCcw, Star, Trophy, X } from "lucide-react";
import { CoinIcon } from "@/components/brand/CoinPill";
import { usePlayer } from "@/components/player/PlayerContext";
import { useProfile } from "@/lib/store";
import { audio, type MusicName, type Sound } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { BLAST, EMPTY, RAINBOW, STONE, cloneGrid, pressure, valid } from "../engine";
import { botShot, goalLeft, loadSpecial, METER, newGame, shoot, swap, type Game } from "../play";
import { DESIGNED, STAGES_PER_WORLD, WORLDS, passOf, worldIndex, worldOf, type StageDef } from "../stage";
import { getStage, prepareStage } from "../factory";
import { useSiege, useSiegeHydrated } from "../save";
import { SiegeScene, type SceneSound } from "./Scene";
import { SGE_CSS } from "./styles";

const bubbles = Rubik_Bubbles({ weight: "400", subsets: ["latin"], variable: "--font-bubbles", display: "swap" });
const passion = Passion_One({ weight: ["700", "900"], subsets: ["latin"], variable: "--font-passion", display: "swap" });

export const SIEGE_SFX = ["shoot", "place", "pop", "drop", "star", "bomb", "wave", "swap", "rainbow", "blast", "warn", "win", "lose", "open", "combo"] as const;
type Sfx = (typeof SIEGE_SFX)[number];
const sfxName = (k: Sfx) => `a:siege_${k}` as Sound;
const music = (k: string) => `a:siege_${k}_${k === "title" ? "calm" : "action"}` as MusicName;
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } };
const TIPS: Record<string, [string, string]> = {
  stars: ["Free the stars", "Golden stars are trapped in glass bubbles. Pop a match right next to one, or cut it loose from the walls, to free it."],
  bombs: ["Bombs", "Pop a match next to a bomb and it blows up everything around it."],
  stones: ["Stones", "Stones can't be popped — but cut them loose from the walls and they drop away."],
  boss: ["Storm finale", "Survive the storm's waves, then clear the board. The last few stragglers pop on their own."],
  remix: ["Endless storms", "You've finished all 1000 designed stages! From here every stage is a fresh remix — forever."],
};
const goalText = (d: StageDef) => d.goal.k === "pop" ? `Pop ${d.goal.n} bubbles` : d.goal.k === "stars" ? `Free ${d.goal.n} star${d.goal.n === 1 ? "" : "s"}` : `Survive ${d.goal.waves} waves, then clear the storm`;

export default function SiegeApp({ slug }: { slug: string; title: string }) {
  const ready = useSiegeHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const blasts = useSiege((s) => s.blasts);
  const [screen, setScreen] = useState<"home" | "game">("home");
  const [def, setDef] = useState<StageDef | null>(null);
  const [game, setGameState] = useState<Game | null>(null);
  const [phase, setPhase] = useState<"ready" | "play" | "done">("ready");
  const [sheet, setSheet] = useState<"" | "lose" | "help" | "tip">("");
  const [tipKey, setTipKey] = useState("");
  const [result, setResult] = useState<{ stage: number; stars: number; score: number; coins: number; worldDone: boolean; gift: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingStage, setLoadingStage] = useState(false);
  const [pops, setPops] = useState<{ id: number; text: string }[]>([]);
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SiegeScene | null>(null);
  const gameRef = useRef<Game | null>(null), defRef = useRef<StageDef | null>(null), lastRes = useRef<ReturnType<typeof shoot>["res"] | null>(null);
  const popId = useRef(0), botOn = useRef(false);
  const stateRef = useRef({ sheet: "", paused: false, phase: "ready", busy: false, result: false });
  useEffect(() => { defRef.current = def; }, [def]);
  useEffect(() => { stateRef.current = { sheet, paused, phase, busy, result: !!result }; }, [sheet, paused, phase, busy, result]);
  const setGame = useCallback((g: Game) => { gameRef.current = g; setGameState(g); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Brewing the storm");
    void audio.preload(SIEGE_SFX.map(sfxName), [music("title")]);
    void audio.playMusic(music("title"));
    audio.warmMusic([music(worldOf(useSiege.getState().stage).music)]);
    prepareStage(useSiege.getState().stage);
  }, []);
  useEffect(() => { if (ready) setLoading(null); }, [ready, setLoading]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  const sfx = useCallback((k: Sfx, o: { rate?: number; gain?: number; delay?: number } = {}) => {
    audio.play(sfxName(k), { gain: o.gain ?? 0.55, rate: o.rate, delay: o.delay, reverb: 0.16, duck: k === "win" || k === "lose" });
  }, []);
  const pop = useCallback((text: string) => { const id = ++popId.current; setPops((p) => [...p.slice(-3), { id, text }]); setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 1200); }, []);

  // ---------------------------------------------------------------- shooting
  const fire = useCallback((angle: number) => {
    const g = gameRef.current, sc = sceneRef.current, s = stateRef.current;
    if (!g || !sc || s.phase !== "play" || s.sheet || s.paused || s.busy || sc.busy) return;
    const before = cloneGrid(g.grid);
    const { game: g2, res } = shoot(g, angle);
    if (g.cur === RAINBOW) sfx("rainbow", { gain: 0.6 }); else if (g.cur === BLAST) sfx("blast", { gain: 0.7 });
    lastRes.current = res;
    setGame(g2); setBusy(true); stateRef.current.busy = true;
    sc.play(res, before, cloneGrid(g2.grid));
  }, [setGame, sfx]);
  const landed = () => {
    const g = gameRef.current, res = lastRes.current, sc = sceneRef.current, d = defRef.current;
    setBusy(false); stateRef.current.busy = false;
    if (!g || !res || !sc || !d) return;
    sc.setLoaded(g.cur, g.nxt);
    const p = pressure(g.grid); sc.setPressure(p);
    if (p > 0.75 && !res.lose) sfx("warn", { gain: 0.35 });
    const cleared = res.out.popped.length + res.out.dropped.length;
    if (cleared >= 8) { pop(cleared >= 15 ? `Storm breaker! ×${cleared}` : `Nice! ×${cleared}`); sfx("combo", { rate: 1 + Math.min(0.5, cleared / 40) }); buzz(25); }
    if (res.rainbowReady) pop("Rainbow ready!");
    if (res.lose) {
      setPhase("done"); sc.lose(); buzz(140);
      setTimeout(() => { setSheet("lose"); sfx("lose", { gain: 0.6 }); }, 1300);
      return;
    }
    if (res.win) {
      setPhase("done");
      const left: number[] = []; for (let i = 0; i < g.grid.length; i++) if (valid(i) && g.grid[i] !== EMPTY && g.grid[i] !== STONE) left.push(i);
      sc.win(left); sfx("win", { gain: 0.8 }); buzz(40);
      const stars = g.fired <= d.par * 1.6 ? 3 : g.fired <= d.par * 2.6 ? 2 : 1;
      const coins = 6 + stars * 4 + (d.boss ? 20 : 0);
      useProfile.getState().earnCoins(coins);
      useSiege.getState().win(d.stage, stars, g.popped);
      let gift = ""; if (d.boss) { useSiege.getState().giveBlast(1); gift = "+1 Blast"; }
      const worldDone = d.stage % STAGES_PER_WORLD === 0;
      setTimeout(() => setResult({ stage: d.stage, stars, score: g.score, coins, worldDone, gift }), 1700);
      track("siege_clear", { stage: d.stage, stars });
    }
  };
  const landRef = useRef(landed);
  useEffect(() => { landRef.current = landed; });

  const doSwap = useCallback(() => { const g = gameRef.current; if (!g || stateRef.current.busy) return; const g2 = swap(g); setGame(g2); sceneRef.current?.setLoaded(g2.cur, g2.nxt); sfx("swap", { gain: 0.4 }); }, [setGame, sfx]);
  const doRainbow = () => { const g = gameRef.current; if (!g || g.meter < METER || g.cur >= RAINBOW || busy) return; const g2 = { ...loadSpecial(g, RAINBOW), meter: 0 }; setGame(g2); sceneRef.current?.setLoaded(g2.cur, g2.nxt); sfx("rainbow", { gain: 0.5, rate: 1.2 }); };
  const doBlast = () => { const g = gameRef.current; if (!g || g.cur >= RAINBOW || busy || !useSiege.getState().useBlast()) return; const g2 = loadSpecial(g, BLAST); setGame(g2); sceneRef.current?.setLoaded(g2.cur, g2.nxt); sfx("blast", { gain: 0.5, rate: 1.2 }); };

  useLayoutEffect(() => {
    if (screen !== "game" || !host.current) return;
    const sc = new SiegeScene(host.current, {
      canAim: () => { const s = stateRef.current; return s.phase === "play" && !s.sheet && !s.paused && !s.busy; },
      fire: (a) => fire(a), swap: () => doSwap(), landed: () => landRef.current(),
      sound: (s: SceneSound, n = 0) => {
        if (s === "pop") sfx("pop", { gain: 0.55, rate: 0.95 + Math.min(0.4, n * 0.02) });
        else if (s === "drop") sfx("drop", { gain: 0.5, rate: 1 + Math.min(0.3, n * 0.01) });
        else if (s === "place") sfx("place", { gain: 0.3, rate: 0.9 + Math.random() * 0.2 });
        else if (s === "shoot") sfx("shoot", { gain: 0.4, rate: 0.95 + Math.random() * 0.1 });
        else sfx(s as Sfx, { gain: 0.55 });
      },
    });
    sceneRef.current = sc;
    const key = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); fire(aimRef.current); }
      else if (e.code === "ArrowLeft" || e.code === "ArrowRight") { e.preventDefault(); aimRef.current += e.code === "ArrowLeft" ? 0.06 : -0.06; sc.setAim(aimRef.current); }
      else if (e.code === "KeyS" || e.code === "KeyX") doSwap();
    };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); sc.dispose(); sceneRef.current = null; };
  }, [screen, fire, doSwap, sfx]);
  const aimRef = useRef(Math.PI / 2);

  // ---------------------------------------------------------------- stages
  const start = useCallback(async (stage: number) => {
    setLoadingStage(true);
    let d: StageDef;
    try { d = await getStage(stage); } finally { setLoadingStage(false); }
    defRef.current = d; setDef(d);
    const g = newGame(d); setGame(g);
    setResult(null); setSheet(""); setPhase("ready"); setBusy(false); setPops([]);
    setScreen("game");
    setTimeout(() => { const sc = sceneRef.current; if (!sc) return; sc.setWorld(worldOf(stage)); sc.setGrid(cloneGrid(g.grid)); sc.setLoaded(g.cur, g.nxt); sc.setPressure(pressure(g.grid)); }, 30);
    void audio.playMusic(music(worldOf(stage).music));
    audio.warmMusic([music(worldOf(stage + STAGES_PER_WORLD).music)]);
    prepareStage(stage + 1);
    const tips = useSiege.getState().tips;
    const has: Record<string, boolean> = { remix: stage > DESIGNED, boss: d.boss, stars: d.goal.k === "stars" || d.grid.some((v) => v === 11), bombs: d.grid.some((v) => v === 12), stones: d.grid.some((v) => v === STONE) };
    const tip = ["remix", "boss", "stars", "bombs", "stones"].find((k) => has[k] && !tips.includes(k)) ?? "";
    if (!useSiege.getState().seenHelp) setSheet("help"); else if (tip) { setTipKey(tip); setSheet("tip"); }
    track("siege_start", { stage });
  }, [setGame]);
  const go = () => { setPhase("play"); stateRef.current.phase = "play"; sfx("open", { gain: 0.5 }); };
  const restart = () => { const d = defRef.current; if (d) void start(d.stage); };
  const next = useCallback(() => { const r = result; if (r) void start(r.stage + 1); }, [result, start]);
  const leave = () => { setScreen("home"); setResult(null); setSheet(""); void audio.playMusic(music("title")); };

  // QA / card clip hook (dev only): the bot aims with the solver and fires
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __siege?: unknown }).__siege = {
      start: (stage: number) => { useSiege.getState().sawHelp(); void start(stage); }, go: () => go(), phase: () => stateRef.current.phase, def: () => defRef.current, game: () => gameRef.current,
      bot: (on: boolean) => { botOn.current = on; }, scene: () => sceneRef.current,
    };
  });
  useEffect(() => {
    if (screen !== "game") return;
    const id = setInterval(() => {
      if (!botOn.current) return;
      const s = stateRef.current, g = gameRef.current, sc = sceneRef.current;
      if (!g || !sc || s.busy || sc.busy || s.phase !== "play" || s.sheet) return;
      const a = botShot(g); sc.setAim(a); aimRef.current = a;
      setTimeout(() => fire(a), 380);
    }, 1150);
    return () => clearInterval(id);
  }, [screen, fire]);

  const stage = def?.stage ?? 1;
  const w = worldOf(screen === "game" ? stage : useSiege.getState().stage);
  const inS = ((stage - 1) % STAGES_PER_WORLD) + 1;
  const toWave = game ? game.waveEvery - (game.fired % game.waveEvery) : 0;
  const danger = game ? pressure(game.grid) : 0;
  const wavesOver = !!game && game.goal.k === "clear" && game.waves >= game.goal.waves;
  return (
    <div className={`sge-root ${bubbles.variable} ${passion.variable}`} style={{ ["--b1" as string]: w.bg[0], ["--b2" as string]: w.bg[1] }}>
      <style>{SGE_CSS}</style>
      <div className="sge-bokeh" aria-hidden>{[0, 1, 2, 3, 4, 5, 6].map((i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, bottom: `-${20 + i * 5}%`, width: 30 + (i % 3) * 34, height: 30 + (i % 3) * 34, animationDuration: `${16 + i * 4}s`, animationDelay: `${-i * 3}s` }} />)}</div>
      {screen === "home" && <Home ready={ready} onPlay={(s) => void start(s)} />}

      {screen === "game" && def && game && (
        <div className="absolute inset-0 z-[2]">
          <div ref={host} className="sge-stage" />
          <div className="sge-danger" style={{ ["--d" as string]: String(Math.max(0, danger - 0.45) * 0.9) }} />
          <AnimatePresence>{pops.map((p) => <motion.span key={p.id} className="sge-pop left-1/2 top-[28%] text-[30px]" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 1.2, 1], opacity: [0, 1, 1, 0], y: -30 }} transition={{ duration: 1.2 }}>{p.text}</motion.span>)}</AnimatePresence>
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 pt-[calc(max(env(safe-area-inset-top),10px)+4px)] pr-[64px] pl-3">
            <button type="button" aria-label="Back" onClick={leave} className="sge-round pointer-events-auto size-10 shrink-0"><ArrowLeft className="size-5" /></button>
            <div className="min-w-0 flex-1">
              <p className="sge-score">{game.score.toLocaleString()}</p>
              <p className="text-[11px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.5)]">Level {stage} · {w.name}{passOf(stage) ? " · Remix" : ""} · {inS}/{STAGES_PER_WORLD}</p>
            </div>
            <button type="button" aria-label="Restart" onClick={restart} className="sge-round pointer-events-auto size-10 shrink-0"><RotateCcw className="size-5" /></button>
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-[calc(max(env(safe-area-inset-top),10px)+52px)] flex flex-wrap items-center justify-center gap-2 px-3">
            <span className="sge-chip">{def.goal.k === "pop" ? "🔵" : def.goal.k === "stars" ? "⭐" : "🌪️"} {def.goal.k === "clear" ? (wavesOver ? "Clear the storm!" : `${game.waves}/${def.goal.waves} waves`) : `${goalLeft(game)} to go`}</span>
            {!wavesOver && <span className="sge-chip !py-1.5 text-[11px]">🌪️ <span className="sge-pips">{Array.from({ length: game.waveEvery }, (_, i) => <i key={i} className={i < game.waveEvery - toWave ? "on" : ""} />)}</span></span>}
          </div>
          <div className="pointer-events-none absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+14px)] flex items-end justify-between px-4">
            <button type="button" aria-label="Rainbow bubble" onClick={doRainbow} className={`sge-orb pointer-events-auto ${game.meter >= METER ? "ready" : "off"}`} style={{ background: "radial-gradient(circle at 35% 30%,#fff,#ffb0e8 60%,#b07aff)" }}>
              <span className="sge-meter" style={{ ["--p" as string]: `${(game.meter / METER) * 100}%` }} />🌈
            </button>
            <p className="mb-2 rounded-full bg-black/25 px-3 py-1 text-[11px] font-extrabold text-white">Tap the cannon to swap</p>
            <button type="button" aria-label="Blast bubble" onClick={doBlast} className={`sge-orb pointer-events-auto ${blasts ? "" : "off"}`} style={{ background: "radial-gradient(circle at 35% 30%,#fff,#ffb05a 60%,#e8502a)" }}>💥<span className="n">{blasts}</span></button>
          </div>
          {phase === "ready" && !sheet && (
            <div className="absolute inset-0 grid place-items-center p-6">
              <motion.button type="button" onClick={go} className="sge-card w-full max-w-sm px-6 py-5 text-center" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 14, delay: 0.4 }}>
                <p className="text-xs font-extrabold tracking-widest uppercase opacity-60">Level {stage}{def.boss ? " · Storm finale" : ""}</p>
                <p className="sge-display mt-1 text-[30px] leading-tight">{goalText(def)}</p>
                <p className="mt-1 text-sm font-bold opacity-70">A storm wave every {def.waveEvery} shots — keep the bubbles out of the ring!</p>
                <span className="sge-btn sge-cta mt-4 inline-flex items-center gap-2 px-8 py-3 text-xl"><Play className="size-5 fill-current" /> Tap to start</span>
              </motion.button>
            </div>
          )}
        </div>
      )}

      {loadingStage && <div className="absolute inset-0 z-30 grid place-items-center bg-black/10"><div className="flex flex-col items-center gap-3"><div className="h-12 w-12 animate-spin rounded-full border-[5px] border-white/60 border-t-[#3a8aff]" /><p className="sge-display text-lg text-white drop-shadow">Brewing the storm…</p></div></div>}

      <AnimatePresence>
        {sheet === "lose" && !result && (
          <Sheet key="lose" title="The storm broke through!" onClose={() => undefined}>
            <p className="opacity-80">A bubble reached the danger ring. Pop the bubbles closest to the cannon first, and cut big chunks loose from the walls.</p>
            <div className="mt-4 grid gap-2">
              <button type="button" className="sge-btn sge-cta flex items-center justify-center gap-2 py-3 text-lg" onClick={restart}><RotateCcw className="size-5" /> Try again</button>
              <button type="button" className="sge-btn sge-soft py-2.5" onClick={leave}>Home</button>
            </div>
          </Sheet>
        )}
        {sheet === "help" && (
          <Sheet key="help" title="How to play" onClose={() => { useSiege.getState().sawHelp(); setSheet(""); }}>
            <ul className="grid gap-2 text-[15px]">
              <li>🎯 <b>Aim</b> anywhere around the cannon and <b>release</b> (or click) to shoot.</li>
              <li>🔵 Three or more of a colour <b>pop</b>. Bubbles cut loose from the walls <b>drop</b> away.</li>
              <li>🌪️ Every few shots a <b>storm wave</b> pushes new bubbles in from every side.</li>
              <li>⭕ Never let a bubble land inside the <b>danger ring</b> around the cannon.</li>
              <li>🔄 Tap the cannon to swap bubbles. Fill the 🌈 meter for a rainbow bubble.</li>
            </ul>
            <button type="button" className="sge-btn sge-cta mt-5 w-full py-3 text-lg" onClick={() => { useSiege.getState().sawHelp(); setSheet(""); }}>Let&apos;s pop!</button>
          </Sheet>
        )}
        {sheet === "tip" && tipKey && (
          <Sheet key={`tip-${tipKey}`} title={TIPS[tipKey][0]} onClose={() => { useSiege.getState().sawTip(tipKey); setSheet(""); }}>
            <p>{TIPS[tipKey][1]}</p>
            <button type="button" className="sge-btn sge-cta mt-5 w-full py-3 text-lg" onClick={() => { useSiege.getState().sawTip(tipKey); setSheet(""); }}>Got it</button>
          </Sheet>
        )}
        {result && <ClearSheet key={`clear-${result.stage}`} r={result} onNext={next} onHome={leave} />}
      </AnimatePresence>
      <span className="hidden" data-slug={slug} />
    </div>
  );
}

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div className="absolute inset-0 z-40 flex items-end justify-center bg-[#2a2050]/40 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="sge-card max-h-[88%] w-full max-w-md overflow-y-auto !rounded-b-none p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:!rounded-b-[24px]" initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between"><h2 className="sge-display text-2xl">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-black/5"><X className="size-5" /></button></div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function ClearSheet({ r, onNext, onHome }: { r: { stage: number; stars: number; score: number; coins: number; worldDone: boolean; gift: string }; onNext: () => void; onHome: () => void }) {
  const [left, setLeft] = useState(r.worldDone ? 7 : 5);
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => { if (left === 1) onNext(); setLeft((x) => x - 1); }, 1000); return () => clearTimeout(t); }, [left, onNext]);
  const s = worldOf(r.stage), ns = worldOf(r.stage + 1);
  return (
    <motion.div className="absolute inset-0 z-40 grid place-items-center bg-[#2a2050]/40 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="sge-card w-full max-w-sm overflow-hidden text-center" initial={{ scale: 0.8, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 16 }}>
        <div className="px-5 pt-5 pb-4 text-white" style={{ background: "linear-gradient(140deg,#7ad0ff,#3a8aff 55%,#7a4aff)" }}>
          <div className="flex justify-center gap-1">{[0, 1, 2].map((i) => <motion.span key={i} initial={{ scale: 0, rotate: -40 }} animate={{ scale: i < r.stars ? 1 : 0.8, rotate: 0 }} transition={{ delay: 0.4 + i * 0.25, type: "spring" }}><Star className={`size-10 ${i < r.stars ? "fill-[#fff3a0] text-white" : "fill-white/40 text-white/60"}`} /></motion.span>)}</div>
          <h2 className="sge-display mt-1 text-3xl drop-shadow">{r.worldDone ? "World cleared!" : "Storm cleared!"}</h2>
          <p className="mt-1 text-sm font-bold opacity-90">{r.worldDone ? `${s.name} done — next: ${ns.name}` : `${s.name} · ${((r.stage - 1) % STAGES_PER_WORLD) + 1} of ${STAGES_PER_WORLD} · ${r.score.toLocaleString()} points`}</p>
        </div>
        <div className="px-5 py-4">
          <p className="flex flex-wrap items-center justify-center gap-3 text-sm font-bold"><span className="flex items-center gap-1"><CoinIcon size={18} /> +{r.coins}</span>{r.gift && <span className="rounded-full bg-[#ffd34a]/50 px-2 py-0.5">🎁 {r.gift}</span>}</p>
          <div className="mt-4 grid gap-2">
            <button type="button" className="sge-btn sge-cta flex items-center justify-center gap-2 py-3 text-lg" onClick={onNext}>Level {r.stage + 1}{left > 0 ? ` in ${left}` : ""} <ChevronRight className="size-5" /></button>
            <button type="button" className="sge-btn sge-soft py-2.5" onClick={onHome}>Home</button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Title() {
  const [hop, setHop] = useState(0);
  const cols: [string, string][] = [["#ff8a8a", "#e8203a"], ["#8ad0ff", "#2a6ae8"], ["#a8ff8a", "#2ab84a"], ["#fff08a", "#ffb01a"], ["#e0a8ff", "#8a3ae8"], ["#ffb0e0", "#ff3a9a"]];
  return (
    <div className="sge-title" role="img" aria-label="Bubble Siege" onPointerDown={() => setHop((h) => h + 1)}>
      <div className="sge-bub">{[..."BUBBLE"].map((ch, i) => <span key={`${i}-${hop}`} data-t={ch} style={{ ["--a" as string]: cols[i][0], ["--b" as string]: cols[i][1], animationDelay: `${i * 0.07}s, ${0.8 + i * 0.18}s` }}>{ch}</span>)}</div>
      <div className="sge-sie">{[..."SIEGE"].map((ch, i) => <span key={`${i}-${hop}`} data-t={ch} style={{ animationDelay: `${0.5 + i * 0.07}s` }}>{ch}</span>)}</div>
      <svg className="sge-bolt" viewBox="0 0 24 36" aria-hidden><path d="M14 0 L2 20 H11 L8 36 L22 13 H13 Z" fill="#ffe45a" stroke="#2a2050" strokeWidth="2" strokeLinejoin="round" /></svg>
    </div>
  );
}

function Home({ ready, onPlay }: { ready: boolean; onPlay: (stage: number) => void }) {
  const save = useSiege();
  const stage = save.stage, w = worldOf(stage), wi = worldIndex(stage), remix = passOf(stage) > 0, at = (stage - 1) % STAGES_PER_WORLD;
  return (
    <div className="sge-scroll">
      <div className="mx-auto max-w-3xl px-4 pt-[calc(max(env(safe-area-inset-top),14px)+58px)] pb-16">
        <div className="grid grid-cols-3 gap-2">
          {[[Play, String(stage), "Level"], [Star, String(save.totalStars), "Stars"], [Trophy, save.popped.toLocaleString(), "Popped"]].map(([I, v, k]) => {
            const Icon = I as typeof Star;
            return <div key={k as string} className="sge-card flex items-center gap-2 !rounded-[18px] px-3 py-2.5 !shadow-none"><Icon className="size-6 shrink-0 text-[#3a8aff]" /><span className="min-w-0"><span className="sge-display block truncate text-xl leading-none">{ready ? (v as string) : "–"}</span><span className="text-[10px] font-extrabold tracking-wider uppercase opacity-60">{k as string}</span></span></div>;
          })}
        </div>
        <h1 className="sr-only">Bubble Siege — center cannon bubble shooter</h1>
        <Title />
        <p className="mx-auto max-w-lg text-center text-[14px] leading-snug font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.35)]">The bubble storm closes in from every side. Aim anywhere, pop three of a colour, cut chunks loose from the walls — and hold the storm back from your cannon.</p>
        <div className="sge-card relative mt-3 overflow-hidden p-5">
          <p className="text-xs font-extrabold tracking-widest uppercase opacity-60">🌪️ {w.name}{remix ? " · Remix" : ""}</p>
          <p className="sge-display mt-1 text-5xl leading-none">Level {stage}</p>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-black/10"><div className="h-full rounded-full" style={{ width: `${(at / STAGES_PER_WORLD) * 100}%`, background: "linear-gradient(90deg,#7ad0ff,#7a4aff)" }} /></div>
          <p className="mt-1 text-[11px] font-bold opacity-60">{at} of {STAGES_PER_WORLD} stages in this world</p>
          <div className="mt-2 flex gap-1">{w.colours.map((c) => <span key={c} className="size-5 rounded-full border-2 border-white shadow" style={{ background: `radial-gradient(circle at 35% 30%, #fff, ${c} 55%)` }} />)}</div>
          <button type="button" onClick={() => onPlay(stage)} className="sge-btn sge-cta mt-4 inline-flex items-center gap-2 px-9 py-3.5 text-2xl"><Play className="size-6 fill-current" /> Play</button>
        </div>
        <div className="mt-6 flex items-end justify-between"><h2 className="sge-display text-[24px] leading-none text-white drop-shadow">The worlds</h2><span className="text-xs font-bold text-white drop-shadow">{STAGES_PER_WORLD} stages each · never ending</span></div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WORLDS.map((s, i) => {
            const done = remix || Math.floor((stage - 1) / STAGES_PER_WORLD) > i, now = i === wi;
            return (
              <div key={s.id} className={`rounded-2xl border-[3px] p-3 shadow-md ${done || now ? "" : "opacity-60"}`} style={{ borderColor: now ? "#ffe45a" : "#fff", background: `linear-gradient(160deg, ${s.bg[1]}, ${s.bg[0]})`, color: "#fff", textShadow: "0 1px 2px rgba(0,0,0,.45)" }}>
                <p className="text-[13px] font-extrabold">{s.name}</p>
                <div className="mt-1 flex gap-0.5">{s.colours.slice(0, 6).map((c) => <span key={c} className="size-3 rounded-full" style={{ background: c }} />)}</div>
                <p className="mt-1 text-[11px] font-bold opacity-95">{now ? `stage ${at + 1} of ${STAGES_PER_WORLD}` : done ? "★ cleared" : `from level ${i * STAGES_PER_WORLD + 1}`}</p>
              </div>
            );
          })}
        </div>
        <div className="sge-card mt-6 grid gap-1.5 p-4 text-[14px]">
          <p className="sge-display text-lg">How it works</p>
          <p>🎯 The cannon is in the middle — shoot in any direction. Match three to pop; bubbles cut loose from the walls drop.</p>
          <p>🌪️ Every few shots a storm wave pushes new bubbles in from every side. Keep them out of the danger ring.</p>
          <p>⭐ Free the stars, blow up the bombs, cut the stones loose. Fill the 🌈 meter for a rainbow bubble; 💥 Blast clears a whole patch.</p>
          <p>🌍 1000 stages across twenty worlds, a storm finale every ten, then endless remixes. Every stage is played through by a solver first.</p>
        </div>
        <p className="mt-6 text-center text-[11px] font-bold text-white/80 drop-shadow">Progress is saved on this device and joins the global ranking when MOMOBLOBS sign-in arrives.</p>
      </div>
    </div>
  );
}
