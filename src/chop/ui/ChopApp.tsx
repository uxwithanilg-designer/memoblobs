"use client";
// Chop Hop — a 3D knife-flipping slicing game. Tap to make a chef's knife jump and flip along a long countertop track;
// land it tip first to stick, slice fruit, vegetables, food and cash for coins, hop over pink crystal spikes and gaps,
// and land the final flip on the biggest multiplier pad you dare (×2 … ×50). 1000 designed stages across twenty worlds
// (each with its own scenery and music), every 10th a bonus cash run, then endless remixes. Coins buy new knives.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bungee, Titan_One } from "next/font/google";
import { ArrowLeft, Check, ChevronRight, Heart, Lock, Play, RotateCcw, Star, Swords, Trophy, X } from "lucide-react";
import { CoinIcon } from "@/components/brand/CoinPill";
import { usePlayer } from "@/components/player/PlayerContext";
import { useProfile } from "@/lib/store";
import { audio, type MusicName, type Sound } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { DESIGNED, STAGES_PER_WORLD, WORLDS, passOf, starsOf, worldIndex, worldOf, type StageDef } from "../stage";
import { getStage, prepareStage } from "../factory";
import { useChop, useChopHydrated } from "../save";
import { KNIVES, type KnifeSkin } from "./models";
import { ChopScene, type SceneEvent, type SceneSound } from "./Scene";
import { CHP_CSS } from "./styles";

// title type: blocky candy CHOP, round bouncing HOP
const blockFont = Bungee({ weight: "400", subsets: ["latin"], variable: "--font-bungee", display: "swap" });
const roundFont = Titan_One({ weight: "400", subsets: ["latin"], variable: "--font-titan", display: "swap" });

export const CHOP_SFX = ["flip", "air", "slice", "stick", "clank", "spike", "fall", "pad", "line", "cash", "win", "lose", "star", "world", "open", "buy"] as const;
type Sfx = (typeof CHOP_SFX)[number];
const sfxName = (k: Sfx) => `a:chop_${k}` as Sound;
const music = (k: string) => `a:chop_${k}_${k === "title" ? "calm" : "action"}` as MusicName;
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } };
const EMOJI: Record<string, string> = { apple: "🍎", orange: "🍊", lemon: "🍋", watermelon: "🍉", banana: "🍌", strawberry: "🍓", pineapple: "🍍", kiwi: "🥝", peach: "🍑", plum: "🟣", mango: "🥭", coconut: "🥥", carrot: "🥕", tomato: "🍅", eggplant: "🍆", cucumber: "🥒", corn: "🌽", pepper: "🌶️", broccoli: "🥦", onion: "🧅", pumpkin: "🎃", beet: "🔴", cheese: "🧀", burger: "🍔", donut: "🍩", cake: "🎂", bread: "🍞", sushi: "🍣", soap: "🧼", cash: "💵", goldbar: "🪙", pizza: "🍕", melonslice: "🍉", cupcake: "🧁" };
const TIPS: Record<string, [string, string]> = {
  spikes: ["Pink spikes!", "Touching a pink crystal spike ends the run. Hop over them — and under the ones hanging from above (one tap, no double hop)."],
  bonus: ["Bonus run!", "A track full of cash and gold bars. No spikes — and if you fall, you keep everything you sliced."],
  divide: ["Watch the pads", "From here some finish pads DIVIDE your coins (÷2). Aim past them for the big multipliers."],
  remix: ["Endless hops", "You've finished all 1000 designed stages! From here every stage is a fresh remix — forever."],
};
interface Run { coins: number; sliced: number; revived: number; over: "" | "win" | "lose"; why: string }
interface Pop { id: number; x: number; y: number; text: string; big: boolean }
interface Result { stage: number; stars: number; coins: number; mult: number; total: number; worldDone: boolean; profile: number; bonus: boolean }

export default function ChopApp({ slug }: { slug: string; title: string }) {
  const ready = useChopHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const skin = useChop((s) => s.skin);
  const [screen, setScreen] = useState<"home" | "game">("home");
  const [def, setDef] = useState<StageDef | null>(null);
  const [run, setRunState] = useState<Run | null>(null);
  const [phase, setPhase] = useState<"ready" | "play" | "done">("ready");
  const [result, setResult] = useState<Result | null>(null);
  const [sheet, setSheet] = useState<"" | "lose" | "help" | "tip" | "shop">("");
  const [tipKey, setTipKey] = useState("");
  const [pops, setPops] = useState<Pop[]>([]);
  const [flash, setFlash] = useState(0);
  const [prog, setProg] = useState(0);
  const [moved, setMoved] = useState(false);
  const [loadingStage, setLoadingStage] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ChopScene | null>(null);
  const runRef = useRef<Run | null>(null), defRef = useRef<StageDef | null>(null);
  const popId = useRef(0);
  const stateRef = useRef({ result: false, sheet: "", paused: false, phase: "ready" });
  useEffect(() => { defRef.current = def; }, [def]);
  useEffect(() => { stateRef.current = { result: !!result, sheet, paused, phase }; }, [result, sheet, paused, phase]);
  const setRun = useCallback((r: Run) => { runRef.current = r; setRunState(r); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Sharpening the knife");
    void audio.preload(CHOP_SFX.map(sfxName), [music("title")]);
    void audio.playMusic(music("title"));
    audio.warmMusic([music(worldOf(useChop.getState().stage).id)]);
    prepareStage(useChop.getState().stage);
  }, []);
  useEffect(() => { if (ready) setLoading(null); }, [ready, setLoading]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { sceneRef.current?.setSkin(skin); }, [skin]);

  const sfx = useCallback((k: Sfx, o: { x?: number; rate?: number; gain?: number; delay?: number } = {}) => {
    audio.play(sfxName(k), { gain: o.gain ?? 0.6, pan: o.x ?? 0, rate: o.rate, delay: o.delay, reverb: 0.14, duck: k === "win" || k === "world" || k === "spike" });
  }, []);
  const pop = useCallback((wx: number, wy: number, text: string, big = false) => {
    const sc = sceneRef.current; if (!sc) return;
    const p = sc.screenOf(wx, wy);
    const id = ++popId.current;
    setPops((ps) => [...ps.slice(-7), { id, x: p.x, y: p.y, text, big }]);
    setTimeout(() => setPops((ps) => ps.filter((q) => q.id !== id)), big ? 1300 : 800);
  }, []);

  // ---------------------------------------------------------------- endings
  const finish = useCallback((r: Run, mult: number, fell: boolean) => {
    const d = defRef.current!;
    const stars = fell ? 1 : r.revived ? Math.min(2, starsOf(r.sliced, d.level.items)) : starsOf(r.sliced, d.level.items);
    const total = Math.max(1, Math.round(r.coins * mult));
    const profile = 5 + stars * 3 + (d.boss ? 20 : d.long ? 8 : 0);
    useProfile.getState().earnCoins(profile);
    useChop.getState().win(d.stage, stars, r.sliced, total);
    const worldDone = d.stage % STAGES_PER_WORLD === 0;
    setTimeout(() => {
      setResult({ stage: d.stage, stars, coins: r.coins, mult, total, worldDone, profile, bonus: d.bonus });
      sfx(worldDone ? "world" : "win", { gain: 0.8 });
      for (let k = 0; k < stars; k++) sfx("star", { delay: 0.6 + k * 0.28, gain: 0.5, rate: 1 + k * 0.08 });
    }, fell ? 900 : 1500);
    track("chop_clear", { stage: d.stage, stars, mult });
  }, [sfx]);

  // ---------------------------------------------------------------- scene events
  const onEvent = (e: SceneEvent) => {
    const d = defRef.current, r0 = runRef.current; if (!d || !r0 || r0.over) return;
    if (e.e === "progress") { setProg(e.f); return; }
    if (e.e === "slice") {
      setRun({ ...r0, coins: r0.coins + e.coins, sliced: r0.sliced + 1 }); buzz(6);
      pop(e.x, e.y, `+${e.coins}`, e.coins >= 40);
      return;
    }
    if (e.e === "line") { pop(0, 0, "", false); return; }
    if (e.e === "finish") {
      const w = { ...r0, over: "win" as const, why: "" }; setRun(w); setPhase("done"); setProg(1);
      const ks = sceneRef.current?.knifeState();
      if (ks) pop(ks.x, ks.y + 1.6, e.mult < 1 ? `÷${Math.round(1 / e.mult)}` : `×${e.mult}!`, true);
      buzz(40);
      finish(w, e.mult, false);
      return;
    }
    if (e.e === "dead") {
      buzz(e.why === "spike" ? 140 : 60);
      if (d.bonus) { const w = { ...r0, over: "win" as const, why: "" }; setRun(w); setPhase("done"); finish(w, 1, true); return; }
      if (e.why === "spike") setFlash((f) => f + 1);
      const l = { ...r0, over: "lose" as const, why: e.why === "spike" ? "The knife hit a pink spike!" : "The knife fell off the track!" };
      setRun(l); setPhase("done");
      setTimeout(() => { setSheet("lose"); sfx("lose", { gain: 0.55 }); }, e.why === "spike" ? 1100 : 900);
    }
  };
  const evRef = useRef(onEvent);
  useEffect(() => { evRef.current = onEvent; });

  useLayoutEffect(() => {
    if (screen !== "game" || !host.current) return;
    const sc = new ChopScene(host.current, {
      canPlay: () => { const s = stateRef.current; return !s.result && !s.sheet && !s.paused && s.phase === "play"; },
      event: (e) => evRef.current(e),
      sound: (s: SceneSound, pan: number, n = 0) => {
        if (s === "slice") sfx("slice", { x: pan, gain: 0.55, rate: 0.9 + Math.random() * 0.22 });
        else if (s === "pad") sfx("pad", { gain: 0.8, rate: n >= 1 ? 1 + Math.min(0.5, Math.log2(Math.max(1, n)) * 0.08) : 0.75 });
        else if (s === "stick") sfx("stick", { gain: 0.5, rate: 0.92 + Math.random() * 0.16 });
        else if (s === "flip") sfx("flip", { gain: 0.4, rate: 0.95 + Math.random() * 0.1 });
        else if (s === "air") sfx("air", { gain: 0.35, rate: 1.05 + Math.random() * 0.1 });
        else if (s === "clank") sfx("clank", { gain: 0.35, rate: 0.9 + Math.random() * 0.25 });
        else sfx(s as Sfx, { x: pan, gain: 0.6 });
      },
    });
    sceneRef.current = sc;
    const key = (e: KeyboardEvent) => { if (e.code === "Space" || e.code === "ArrowUp") { e.preventDefault(); sc.tapNow(); } };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); sc.dispose(); sceneRef.current = null; };
  }, [screen, sfx]);

  // ---------------------------------------------------------------- stages
  const start = useCallback(async (stage: number) => {
    setLoadingStage(true);
    let d: StageDef;
    try { d = await getStage(stage); } finally { setLoadingStage(false); }
    defRef.current = d; setDef(d);
    setRun({ coins: 0, sliced: 0, revived: 0, over: "", why: "" });
    setResult(null); setSheet(""); setPhase("ready"); setPops([]); setProg(0); setMoved(false);
    setScreen("game");
    setTimeout(() => sceneRef.current?.load(d.level, worldOf(stage), useChop.getState().skin), 40);
    void audio.playMusic(music(worldOf(stage).id));
    audio.warmMusic([music(worldOf(stage + STAGES_PER_WORLD).id)]);
    prepareStage(stage + 1);
    const tips = useChop.getState().tips;
    const has: Record<string, boolean> = { remix: stage > DESIGNED, bonus: d.bonus, divide: d.level.boxes.some((b) => b.k === "pad" && (b.mult ?? 1) < 1), spikes: d.level.boxes.some((b) => b.k === "spike") };
    const tip = ["remix", "bonus", "divide", "spikes"].find((k) => has[k] && !tips.includes(k)) ?? "";
    if (!useChop.getState().seenHelp) setSheet("help"); else if (tip) { setTipKey(tip); setSheet("tip"); }
    track("chop_start", { stage });
  }, [setRun]);
  const go = () => {
    const d = defRef.current, sc = sceneRef.current; if (!d || !sc) return;
    setPhase("play"); stateRef.current.phase = "play";
    sc.start(); sfx("open", { gain: 0.5 });
  };
  const doRestart = () => { const d = defRef.current; if (d) void start(d.stage); };
  const doRevive = () => {
    const r = runRef.current; if (!r || r.revived) return;
    setRun({ ...r, revived: 1, over: "", why: "" }); setSheet(""); setPhase("play"); stateRef.current = { ...stateRef.current, sheet: "", phase: "play" };
    sceneRef.current?.revive();
  };

  // QA / card clip hook (dev only)
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __chop?: unknown }).__chop = {
      def: () => defRef.current, run: () => runRef.current, start: (stage: number) => void start(stage), go: () => go(),
      bot: (on: boolean) => { if (sceneRef.current) sceneRef.current.bot = on; }, knife: () => sceneRef.current?.knifeState(),
      busy: () => false, scene: () => sceneRef.current, phase: () => stateRef.current.phase,
    };
  });

  const leave = () => { sceneRef.current?.stop(); setScreen("home"); setResult(null); setSheet(""); void audio.playMusic(music("title")); };
  const next = useCallback(() => { const r = result; if (r) void start(r.stage + 1); }, [result, start]);

  const stage = def?.stage ?? 1;
  const w = worldOf(screen === "game" ? stage : useChop.getState().stage);
  const inS = ((stage - 1) % STAGES_PER_WORLD) + 1;
  const g1 = w.ground, g2 = w.ground;
  return (
    <div className={`chp-root ${blockFont.variable} ${roundFont.variable}`} style={{ ["--s1" as string]: w.sky[0], ["--s2" as string]: w.sky[1], ["--g1" as string]: g1, ["--g2" as string]: g2 }}>
      <style>{CHP_CSS}</style>
      {screen === "home" && (
        <>
          <div className="chp-clouds" aria-hidden>{[0, 1, 2, 3, 4].map((i) => <i key={i} style={{ top: `${8 + i * 15}%`, width: 90 + (i % 3) * 40, animationDuration: `${38 + i * 9}s`, animationDelay: `${-i * 11}s` }} />)}</div>
          <div className="chp-hills" aria-hidden />
          <Home ready={ready} onPlay={(st) => void start(st)} onShop={() => setSheet("shop")} />
        </>
      )}

      {screen === "game" && def && run && (
        <div className="absolute inset-0 z-[2]" onPointerDown={() => { if (!moved && phase === "play") setMoved(true); }}>
          <div ref={host} className="chp-stage" />
          {pops.map((p) => p.text && <motion.span key={p.id} className="chp-pop" style={{ left: p.x, top: p.y, fontSize: p.big ? 46 : 24 }} initial={{ scale: 0.3, opacity: 0, y: 0 }} animate={{ scale: p.big ? [0.3, 1.25, 1] : 1, opacity: [0, 1, 1, 0], y: p.big ? -30 : -46 }} transition={{ duration: p.big ? 1.3 : 0.8 }}>{p.text}</motion.span>)}
          <AnimatePresence>{flash > 0 && run.over === "lose" && <motion.div key={flash} className="chp-flash" initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 1.2 }} />}</AnimatePresence>
          {/* the HUD floats over the 3D view */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center gap-2 pt-[calc(max(env(safe-area-inset-top),10px)+4px)] pr-[64px] pl-3">
            <button type="button" aria-label="Back" onClick={leave} className="chp-round pointer-events-auto grid size-10 shrink-0 place-items-center"><ArrowLeft className="size-5" /></button>
            <span className="chp-chip"><CoinIcon size={18} /> {run.coins.toLocaleString()}</span>
            <span className="min-w-0 flex-1" />
            <button type="button" aria-label="Restart" onClick={doRestart} className="chp-round pointer-events-auto grid size-10 shrink-0 place-items-center"><RotateCcw className="size-5" /></button>
          </div>
          <div className="pointer-events-none absolute inset-x-0 top-[calc(max(env(safe-area-inset-top),10px)+58px)] flex flex-col items-center gap-1 px-6">
            <div className="chp-prog w-full max-w-md"><b style={{ width: `${prog * 100}%` }} /><i style={{ left: `${prog * 100}%` }}>🔪</i></div>
            <p className="text-[12px] font-extrabold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.6)]">Level {stage} · {w.name}{passOf(stage) ? " · Remix" : ""}{def.bonus ? " · BONUS" : ""} · {inS}/{STAGES_PER_WORLD}</p>
          </div>
          {phase === "play" && !moved && prog < 0.02 && <p className="chp-tap">Tap to jump &amp; flip!</p>}
          {phase === "ready" && !sheet && (
            <div className="absolute inset-0 grid place-items-end justify-center p-5 pb-[calc(env(safe-area-inset-bottom)+28px)]">
              <motion.button type="button" onClick={go} className="chp-card w-full max-w-sm px-6 py-5 text-center" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", damping: 15, delay: 0.3 }}>
                <p className="text-xs font-extrabold tracking-widest uppercase opacity-60">Level {stage}{def.boss ? " · World finale" : def.bonus ? " · Bonus run" : def.long ? " · Long track" : ""}</p>
                <p className="chp-display mt-1 text-[28px] leading-tight">{def.bonus ? "Slice all the cash!" : "Flip to the finish!"}</p>
                <p className="mt-1 text-sm font-bold opacity-75">{def.level.items} things to slice · land on {def.level.boxes.some((b) => b.k === "pad" && b.mult === 50) ? "×50" : "a big pad"} for a huge bonus</p>
                <span className="chp-btn chp-cta mt-4 inline-flex items-center gap-2 px-8 py-3 text-xl"><Play className="size-5 fill-current" /> Tap to start</span>
              </motion.button>
            </div>
          )}
        </div>
      )}

      {loadingStage && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/10">
          <div className="flex flex-col items-center gap-3"><div className="h-12 w-12 animate-spin rounded-full border-[5px] border-white/60 border-t-[#ff4a9a]" /><p className="chp-display text-lg text-white drop-shadow">Laying the track…</p></div>
        </div>
      )}

      <AnimatePresence>
        {sheet === "lose" && !result && (
          <Sheet key="lose" title={run?.why.includes("spike") ? "Ouch, spikes!" : "Off the edge!"} onClose={() => undefined}>
            <p className="opacity-80">{run?.why} You had <b>{run?.coins ?? 0}</b> coins on this run.</p>
            <div className="mt-4 grid gap-2">
              {!run?.revived && <button type="button" className="chp-btn chp-cta2 chp-shine flex items-center justify-center gap-2 py-3 text-lg" onClick={doRevive}><Heart className="size-5 fill-current" /> Second chance</button>}
              <button type="button" className="chp-btn chp-cta flex items-center justify-center gap-2 py-3 text-lg" onClick={doRestart}><RotateCcw className="size-5" /> Try again</button>
              <button type="button" className="chp-btn chp-soft py-2.5" onClick={leave}>Home</button>
            </div>
          </Sheet>
        )}
        {sheet === "help" && (
          <Sheet key="help" title="How to play" onClose={() => { useChop.getState().sawHelp(); setSheet(""); }}>
            <ul className="grid gap-2 text-[15px]">
              <li>👆 <b>Tap</b> to make the knife jump and flip. Tap again in the air to hop higher and further.</li>
              <li>🔪 Land <b>tip first</b> to stick into the track. Handle first, it bounces off.</li>
              <li>🍉 Everything the knife passes through is sliced — every slice is coins.</li>
              <li>💎 Pink spikes and falling off the track end the run.</li>
              <li>🎯 Past the finish, land on a pad: ×2 … ×50 your coins!</li>
            </ul>
            <button type="button" className="chp-btn chp-cta mt-5 w-full py-3 text-lg" onClick={() => { useChop.getState().sawHelp(); setSheet(""); }}>Let&apos;s chop!</button>
          </Sheet>
        )}
        {sheet === "tip" && tipKey && (
          <Sheet key={`tip-${tipKey}`} title={TIPS[tipKey][0]} onClose={() => { useChop.getState().sawTip(tipKey); setSheet(""); }}>
            <p>{TIPS[tipKey][1]}</p>
            <button type="button" className="chp-btn chp-cta mt-5 w-full py-3 text-lg" onClick={() => { useChop.getState().sawTip(tipKey); setSheet(""); }}>Got it</button>
          </Sheet>
        )}
        {sheet === "shop" && <Shop key="shop" onClose={() => setSheet("")} onBuy={() => sfx("buy", { gain: 0.7 })} />}
        {result && <ClearSheet key={`clear-${result.stage}`} r={result} onNext={next} onHome={leave} />}
      </AnimatePresence>
      <span className="hidden" data-slug={slug} />
    </div>
  );
}

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div className="absolute inset-0 z-40 flex items-end justify-center bg-[#24203a]/40 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="chp-card max-h-[88%] w-full max-w-md overflow-y-auto !rounded-b-none p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:!rounded-b-[26px]" initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="chp-display text-2xl">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-black/5"><X className="size-5" /></button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function ClearSheet({ r, onNext, onHome }: { r: Result; onNext: () => void; onHome: () => void }) {
  const [left, setLeft] = useState(r.worldDone ? 8 : 6);
  const [shown, setShown] = useState(r.coins);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => { if (left === 1) onNext(); setLeft((x) => x - 1); }, 1000);
    return () => clearTimeout(t);
  }, [left, onNext]);
  // the coins count up to the multiplied total
  useEffect(() => {
    let raf = 0; const t0 = performance.now() + 500;
    const tick = (now: number) => { const u = Math.max(0, Math.min(1, (now - t0) / 900)); setShown(Math.round(r.coins + (r.total - r.coins) * (1 - Math.pow(1 - u, 3)))); if (u < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [r.coins, r.total]);
  const s = worldOf(r.stage), ns = worldOf(r.stage + 1);
  return (
    <motion.div className="absolute inset-0 z-40 grid place-items-center bg-[#24203a]/40 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="chp-card w-full max-w-sm overflow-hidden text-center" initial={{ scale: 0.8, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 16 }}>
        <div className="chp-head px-5 pt-5 pb-4">
          <div className="flex justify-center gap-1">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} initial={{ scale: 0, rotate: -40 }} animate={{ scale: i < r.stars ? 1 : 0.8, rotate: 0 }} transition={{ delay: 0.5 + i * 0.28, type: "spring" }}>
                <Star className={`size-10 ${i < r.stars ? "fill-[#fff3a0] text-white" : "fill-white/40 text-white/60"}`} />
              </motion.span>
            ))}
          </div>
          <h2 className="chp-display mt-1 text-3xl drop-shadow">{r.worldDone ? "World complete!" : r.bonus ? "Bonus banked!" : "Clean chop!"}</h2>
          <p className="mt-1 text-sm font-bold opacity-90">{r.worldDone ? `${s.name} done — next: ${ns.name}` : `${s.name} · ${((r.stage - 1) % STAGES_PER_WORLD) + 1} of ${STAGES_PER_WORLD}`}</p>
        </div>
        <div className="px-5 py-4">
          <div className="flex items-center justify-center gap-3">
            <span className="flex items-center gap-1 text-lg font-extrabold"><CoinIcon size={20} /> {r.coins}</span>
            <motion.span className="chp-mult text-4xl" initial={{ scale: 0 }} animate={{ scale: [0, 1.4, 1] }} transition={{ delay: 0.3, duration: 0.5 }}>{r.mult < 1 ? `÷${Math.round(1 / r.mult)}` : `×${r.mult}`}</motion.span>
          </div>
          <p className="chp-display mt-1 flex items-center justify-center gap-2 text-4xl"><CoinIcon size={30} /> {shown.toLocaleString()}</p>
          <p className="mt-1 text-xs font-bold opacity-60">banked for new knives · +{r.profile} MOMOBLOBS coins</p>
          <div className="mt-4 grid gap-2">
            <button type="button" className="chp-btn chp-cta chp-shine flex items-center justify-center gap-2 py-3 text-lg" onClick={onNext}>Level {r.stage + 1}{left > 0 ? ` in ${left}` : ""} <ChevronRight className="size-5" /></button>
            <button type="button" className="chp-btn chp-soft py-2.5" onClick={onHome}>Home</button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

/** a small drawing of a knife skin */
export function KnifeIcon({ k, size = 64 }: { k: KnifeSkin; size?: number }) {
  const wide = k.shape === "cleaver" ? 26 : k.shape === "katana" || k.shape === "laser" ? 8 : k.shape === "fillet" ? 9 : 15;
  return (
    <svg viewBox="0 0 100 40" width={size} height={size * 0.4} aria-hidden>
      <defs><linearGradient id={`kb-${k.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffffff" /><stop offset=".45" stopColor={k.blade} /><stop offset="1" stopColor={k.blade} /></linearGradient></defs>
      <rect x="4" y="16" width="38" height="11" rx="5" fill={k.handle} stroke="#24203a" strokeWidth="2.2" />
      <circle cx="14" cy="21.5" r="1.6" fill="#e0e4e8" /><circle cx="26" cy="21.5" r="1.6" fill="#e0e4e8" />
      <rect x="40" y="13" width="5" height="17" rx="1.5" fill="#c8d0d8" stroke="#24203a" strokeWidth="2" />
      <path d={k.shape === "cleaver" ? `M45 ${30 - wide} L96 ${30 - wide} L96 30 L45 30 Z` : `M45 15 L86 15 Q97 16 97 20 Q88 ${15 + wide} 66 ${15 + wide} L45 ${15 + wide} Z`} fill={`url(#kb-${k.id})`} stroke="#24203a" strokeWidth="2.2" strokeLinejoin="round" />
      {k.glow && <path d={`M47 17 L84 17`} stroke={k.glow} strokeWidth="2" opacity=".7" />}
    </svg>
  );
}

function Shop({ onClose, onBuy }: { onClose: () => void; onBuy: () => void }) {
  const bank = useChop((s) => s.bank), owned = useChop((s) => s.owned), skin = useChop((s) => s.skin);
  return (
    <Sheet title="Knives" onClose={onClose}>
      <p className="mb-3 flex items-center gap-1.5 text-sm font-extrabold"><CoinIcon size={18} /> {bank.toLocaleString()} <span className="font-bold opacity-60">coins banked from your runs</span></p>
      <div className="grid grid-cols-3 gap-2">
        {KNIVES.map((k) => {
          const has = owned.includes(k.id), on = skin === k.id, can = bank >= k.price;
          return (
            <button key={k.id} type="button" className={`chp-knife ${on ? "on" : ""} ${has ? "" : "locked"}`} onClick={() => { if (has) useChop.getState().equip(k.id); else if (useChop.getState().buy(k.id, k.price)) onBuy(); }}>
              <KnifeIcon k={k} size={78} />
              <span className="text-[11px] leading-tight font-extrabold">{k.name}</span>
              <span className={`flex items-center gap-1 text-[11px] font-extrabold ${has ? "text-[#2aa85a]" : can ? "text-[#ff4a9a]" : "opacity-50"}`}>{on ? <><Check className="size-3.5" /> In hand</> : has ? "Use" : <>{can ? <CoinIcon size={13} /> : <Lock className="size-3" />} {k.price.toLocaleString()}</>}</span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

function Title() {
  const [hop, setHop] = useState(0);
  const cols: [string, string][] = [["#a8f0ff", "#2a9ae8"], ["#d8ffa8", "#3ab84a"], ["#fff2a0", "#ff9a1a"]];
  const k = KNIVES[1];
  return (
    <div className="chp-title" role="img" aria-label="Chop Hop" onPointerDown={() => setHop((h) => h + 1)}>
      <div className="chp-chop">{[..."CHOP"].map((ch, i) => <span key={`${i}-${hop}`} data-t={ch} style={{ animationDelay: `${i * 0.08}s` }}>{ch}</span>)}</div>
      <div className="chp-hop">{[..."HOP"].map((ch, i) => <span key={`${i}-${hop}`} data-t={ch} style={{ ["--a" as string]: cols[i][0], ["--b" as string]: cols[i][1], animationDelay: `${0.45 + i * 0.1}s, ${1 + i * 0.16}s` }}>{ch}</span>)}</div>
      <div className="chp-fly" aria-hidden><div className="absolute top-[4%] left-1/2 h-[140px] w-[230px] -translate-x-1/2"><KnifeIcon k={k} size={64} /></div></div>
    </div>
  );
}

function Home({ ready, onPlay, onShop }: { ready: boolean; onPlay: (stage: number) => void; onShop: () => void }) {
  const save = useChop();
  const stage = save.stage, w = worldOf(stage);
  const wi = worldIndex(stage);
  const remix = passOf(stage) > 0;
  const at = (stage - 1) % STAGES_PER_WORLD;
  const knife = KNIVES.find((k) => k.id === save.skin) ?? KNIVES[0];
  return (
    <div className="chp-scroll">
      <div className="mx-auto max-w-3xl px-4 pt-[calc(max(env(safe-area-inset-top),14px)+58px)] pb-16">
        <div className="grid grid-cols-3 gap-2">
          {[[Play, String(stage), "Level"], [Star, String(save.totalStars), "Stars"], [Trophy, save.bank.toLocaleString(), "Coins"]].map(([I, v, k]) => {
            const Icon = I as typeof Star;
            return (
              <div key={k as string} className="chp-card flex items-center gap-2 !rounded-[18px] px-3 py-2.5 !shadow-none">
                <Icon className="size-6 shrink-0 text-[#ff4a9a]" />
                <span className="min-w-0"><span className="chp-display block truncate text-xl leading-none">{ready ? (v as string) : "–"}</span><span className="text-[10px] font-extrabold tracking-wider uppercase opacity-60">{k as string}</span></span>
              </div>
            );
          })}
        </div>
        <h1 className="sr-only">Chop Hop — 3D knife flip slicing game</h1>
        <Title />
        <p className="mx-auto max-w-lg text-center text-[14px] leading-snug font-bold text-[#24203a]/80">Tap to flip a chef&apos;s knife along the track — slice fruit, food and cash, hop the pink spikes and land the big multiplier.</p>

        <div className="chp-card chp-shine relative mt-3 overflow-hidden p-5">
          <p className="text-xs font-extrabold tracking-widest uppercase opacity-60">🔪 {w.name}{remix ? " · Remix" : ""}</p>
          <p className="chp-display mt-1 text-5xl leading-none">Level {stage}</p>
          <div className="chp-bar mt-3"><b style={{ width: `${Math.round((at / STAGES_PER_WORLD) * 100)}%` }} /></div>
          <p className="mt-1 text-[11px] font-bold opacity-60">{at} of {STAGES_PER_WORLD} stages in this world · {w.items.map((p) => EMOJI[p]).join(" ")}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => onPlay(stage)} className="chp-btn chp-cta inline-flex items-center gap-2 px-9 py-3.5 text-2xl"><Play className="size-6 fill-current" /> Play</button>
            <button type="button" onClick={onShop} className="chp-btn chp-cta2 inline-flex items-center gap-2 px-5 py-3 text-lg"><Swords className="size-5" /> Knives</button>
            <span className="ml-auto hidden sm:block"><KnifeIcon k={knife} size={96} /></span>
          </div>
        </div>

        <div className="mt-6 flex items-end justify-between">
          <h2 className="chp-display text-[24px] leading-none">The worlds</h2>
          <span className="text-xs font-bold opacity-70">{STAGES_PER_WORLD} stages each · never ending</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WORLDS.map((s, i) => {
            const done = (!remix && Math.floor((stage - 1) / STAGES_PER_WORLD) > i) || remix, now = i === wi;
            return (
              <div key={s.id} className={`rounded-2xl border-[3px] p-3 shadow-md ${done || now ? "" : "opacity-60 grayscale-[.35]"}`} style={{ borderColor: now ? "#ff4a9a" : "#fff", background: `linear-gradient(180deg, ${s.sky[0]}, ${s.sky[1]} 70%, ${s.ground})`, color: s.night ? "#fff" : "#24203a" }}>
                <p className="text-[13px] font-extrabold">{s.name}</p>
                <p className="text-[12px] font-bold">{s.items.slice(0, 5).map((p) => EMOJI[p]).join("")}</p>
                <p className="text-[11px] font-bold opacity-80">{now ? `stage ${at + 1} of ${STAGES_PER_WORLD}` : done ? "★ complete" : `from level ${i * STAGES_PER_WORLD + 1}`}</p>
              </div>
            );
          })}
        </div>
        <div className="chp-card mt-6 grid gap-1.5 p-4 text-[14px]">
          <p className="chp-display text-lg">How it works</p>
          <p>👆 One tap: the knife jumps and does one forward flip. Tap again mid-air for a bigger hop.</p>
          <p>🔪 Tip first, it sticks. Handle first, it bounces. Everything it passes through gets sliced.</p>
          <p>💎 Pink spikes and gaps end the run. Past the finish, the pad you land on multiplies your coins.</p>
          <p>🌍 1000 stages across twenty worlds — a bonus cash run every ten — then endless remixes. Every stage is tested to be beatable.</p>
        </div>
        <p className="mt-6 text-center text-[11px] font-bold opacity-60">Progress is saved on this device and joins the global ranking when MOMOBLOBS sign-in arrives.</p>
      </div>
    </div>
  );
}
