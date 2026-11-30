"use client";
// Blade Harvest — a 3D fruit and vegetable slicing game. Produce is tossed up in front of a sunset orchard market; swipe
// to slice it in half, chain several in one swipe for combos, and never touch a thorn bomb. Every stage has a goal
// (slice N produce, N of one kind, or a score) and arrives one by one: 1000 designed stages across twenty markets and
// orchards (each with its own produce, colours and music), then endless remixes. Boosters: Frost (slow time) and
// Shield (survive one bomb).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bangers, Luckiest_Guy } from "next/font/google";
import { ArrowLeft, ChevronRight, Play, RotateCcw, Shield, Snowflake, Star, Trophy, X } from "lucide-react";
import { CoinIcon } from "@/components/brand/CoinPill";
import { usePlayer } from "@/components/player/PlayerContext";
import { useProfile } from "@/lib/store";
import { cdn } from "@/lib/cdn";
import { audio, type MusicName, type Sound } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { isFood, pointsOf, type Goal } from "../engine";
import { DESIGNED, NAMES, STAGES_PER_WORLD, WORLDS, passOf, worldOf, type StageDef } from "../stage";
import { getStage, prepareStage } from "../factory";
import { useHarvest, useHarvestHydrated } from "../save";
import { HarvestScene, type SceneEvent, type SceneSound } from "./Scene";
import { HRV_CSS } from "./styles";

// title type: a slanted comic-steel face for BLADE, a chunky juicy face for HARVEST
const bladeFont = Bangers({ weight: "400", subsets: ["latin"], variable: "--font-blade", display: "swap" });
const juiceFont = Luckiest_Guy({ weight: "400", subsets: ["latin"], variable: "--font-juice", display: "swap" });

export const HARVEST_SFX = ["whoosh", "slice", "splat", "toss", "bomb", "fuse", "frost", "frenzy", "gold", "combo", "win", "lose", "star", "world", "open"] as const;
type Sfx = (typeof HARVEST_SFX)[number];
const sfxName = (k: Sfx) => `a:harvest_${k}` as Sound;
const music = (k: string) => `a:harvest_${k}_${k === "title" ? "calm" : "action"}` as MusicName;
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } };
const EMOJI: Record<string, string> = { apple: "🍎", orange: "🍊", lemon: "🍋", watermelon: "🍉", banana: "🍌", strawberry: "🍓", pineapple: "🍍", kiwi: "🥝", peach: "🍑", plum: "🟣", mango: "🥭", coconut: "🥥", carrot: "🥕", tomato: "🍅", eggplant: "🍆", cucumber: "🥒", corn: "🌽", pepper: "🌶️", broccoli: "🥦", onion: "🧅", pumpkin: "🎃", beet: "🔴" };
const TIPS: Record<string, [string, string]> = {
  bombs: ["Thorn bombs!", "Dark spiky thorn bombs end the stage if your blade touches them. Swipe around them."],
  specials: ["Specials", "Slice an ice fruit to slow time, a golden pumpkin five times for big points, and a basket for a burst of fruit."],
  boss: ["Market finale", "The last stage of every market is a long one. Reach the goal to move on to the next market."],
  remix: ["Endless harvest", "You've finished all 1000 designed stages! From here every stage is a fresh remix — forever."],
};
interface Run { score: number; sliced: number; kinds: Record<string, number>; missed: number; missedKind: number; helped: number; over: "" | "win" | "lose"; why: string }
interface Pop { id: number; x: number; y: number; text: string; big: boolean }
const goalText = (g: Goal) => g.k === "slice" ? `Slice ${g.n} pieces of produce` : g.k === "kind" ? `Slice ${g.n} ${NAMES[g.kind]}` : `Score ${g.n.toLocaleString()} points`;
const goalHave = (g: Goal, r: Run) => g.k === "slice" ? r.sliced : g.k === "kind" ? r.kinds[g.kind] ?? 0 : r.score;

export default function HarvestApp({ slug }: { slug: string; title: string }) {
  const ready = useHarvestHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const boosters = useHarvest((s) => s.boosters);
  const [screen, setScreen] = useState<"home" | "game">("home");
  const [def, setDef] = useState<StageDef | null>(null);
  const [run, setRunState] = useState<Run | null>(null);
  const [phase, setPhase] = useState<"ready" | "play" | "done">("ready");
  const [result, setResult] = useState<{ stage: number; stars: number; coins: number; worldDone: boolean; gift: string; score: number } | null>(null);
  const [sheet, setSheet] = useState<"" | "lose" | "help" | "tip">("");
  const [tipKey, setTipKey] = useState("");
  const [pops, setPops] = useState<Pop[]>([]);
  const [flash, setFlash] = useState(0);
  const [frost, setFrost] = useState(false);
  const [shieldOn, setShieldOn] = useState(false);
  const [loadingStage, setLoadingStage] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HarvestScene | null>(null);
  const runRef = useRef<Run | null>(null), defRef = useRef<StageDef | null>(null);
  const shieldRef = useRef(false);
  const popId = useRef(0);
  const stateRef = useRef({ result: false, sheet: "", paused: false, phase: "ready" });
  useEffect(() => { defRef.current = def; }, [def]);
  useEffect(() => { stateRef.current = { result: !!result, sheet, paused, phase }; }, [result, sheet, paused, phase]);
  useEffect(() => { shieldRef.current = shieldOn; }, [shieldOn]);
  const setRun = useCallback((r: Run) => { runRef.current = r; setRunState(r); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Sharpening the blade");
    void audio.preload(HARVEST_SFX.map(sfxName), [music("title")]);
    void audio.playMusic(music("title"));
    audio.warmMusic([music(worldOf(useHarvest.getState().stage).music)]);
    prepareStage(useHarvest.getState().stage);
  }, []);
  useEffect(() => { if (ready) setLoading(null); }, [ready, setLoading]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  const sfx = useCallback((k: Sfx, o: { x?: number; rate?: number; gain?: number; delay?: number } = {}) => {
    audio.play(sfxName(k), { gain: o.gain ?? 0.6, pan: o.x ?? 0, rate: o.rate, delay: o.delay, reverb: 0.16, duck: k === "win" || k === "world" || k === "bomb" });
  }, []);
  const pop = useCallback((wx: number, wy: number, text: string, big = false) => {
    const sc = sceneRef.current, r = host.current?.getBoundingClientRect(); if (!sc || !r) return;
    const p = sc.screenOf(wx, wy);
    const id = ++popId.current;
    setPops((ps) => [...ps.slice(-6), { id, x: p.x, y: p.y, text, big }]);
    setTimeout(() => setPops((ps) => ps.filter((q) => q.id !== id)), 900);
  }, []);

  // ---------------------------------------------------------------- endings
  const win = useCallback((r: Run) => {
    const d = defRef.current!;
    sceneRef.current?.outro();
    const ratio = r.score / Math.max(1, d.best);
    const stars = r.helped ? Math.min(2, ratio >= 0.6 ? 2 : 1) : ratio >= 0.8 ? 3 : ratio >= 0.6 ? 2 : 1;
    const coins = 6 + stars * 4 + Math.round(r.sliced / 5) + (d.boss ? 25 : d.showcase ? 10 : 0);
    useProfile.getState().earnCoins(coins);
    useHarvest.getState().win(d.stage, stars, r.sliced);
    let gift = "";
    const give = useHarvest.getState().giveBooster;
    if (d.boss) { give("frost", 2); give("shield", 2); gift = "+2 Frost · +2 Shields"; }
    else if (d.showcase) { give("frost", 1); gift = "+1 Frost"; }
    else if (d.stage % 10 === 0) { give(d.stage % 20 === 0 ? "shield" : "frost", 1); gift = d.stage % 20 === 0 ? "+1 Shield" : "+1 Frost"; }
    const worldDone = d.stage % STAGES_PER_WORLD === 0;
    setTimeout(() => {
      setResult({ stage: d.stage, stars, coins, worldDone, gift, score: r.score });
      sfx(worldDone ? "world" : "win", { gain: 0.8 });
      for (let k = 0; k < stars; k++) sfx("star", { delay: 0.55 + k * 0.28, gain: 0.5, rate: 1 + k * 0.08 });
    }, 1400);
    track("harvest_clear", { stage: d.stage, stars });
  }, [sfx]);
  const lose = useCallback((r: Run, why: string, delay: number) => {
    const done = { ...r, over: "lose" as const, why };
    setRun(done); setPhase("done"); sceneRef.current?.stop();
    setTimeout(() => { setSheet("lose"); sfx("lose", { gain: 0.6 }); }, delay);
  }, [setRun, sfx]);

  // ---------------------------------------------------------------- scene events
  const onEvent = (e: SceneEvent) => {
    const d = defRef.current, r0 = runRef.current; if (!d || !r0 || r0.over) return;
    const g = d.wave.goal;
    if (e.e === "slice") {
      const mult = e.combo >= 3 ? e.combo : 1;
      const pts = e.kind === "gold" && (e.hits ?? 0) < 5 ? 10 : pointsOf(e.kind) * mult;
      const kinds = { ...r0.kinds, [e.kind]: (r0.kinds[e.kind] ?? 0) + (e.kind === "gold" && (e.hits ?? 0) < 5 ? 0 : 1) };
      const r = { ...r0, score: r0.score + pts, sliced: r0.sliced + (isFood(e.kind) && !(e.kind === "gold" && (e.hits ?? 0) < 5) ? 1 : 0), kinds };
      setRun(r); buzz(8);
      pop(e.x, e.y + 0.6, `+${pts}`);
      if (goalHave(g, r) >= g.n) { const w = { ...r, over: "win" as const, why: "" }; setRun(w); setPhase("done"); win(w); }
      return;
    }
    if (e.e === "combo") { pop(e.x, e.y + 1.2, `Combo x${e.n}!`, true); buzz(25); return; }
    if (e.e === "miss") {
      const counts = g.k !== "kind" || e.kind === g.kind;
      const r = { ...r0, missed: r0.missed + 1, missedKind: r0.missedKind + (counts ? 1 : 0) };
      setRun(r);
      // the goal is out of reach once more have fallen than it can spare
      if (g.k !== "score" && r.missedKind > d.wave.misses) lose(r, `Too many ${g.k === "kind" ? NAMES[g.kind] : "pieces"} fell — the goal can't be reached now.`, 500);
      return;
    }
    if (e.e === "bomb") { setFlash((f) => f + 1); buzz(120); lose(r0, "Your blade touched a thorn bomb!", 1500); return; }
    if (e.e === "frost") { setFrost(true); setTimeout(() => setFrost(false), 4500); return; }
    if (e.e === "frenzy") { pop(0, 2, "Frenzy!", true); return; }
    if (e.e === "end") { if (goalHave(g, r0) < g.n) lose(r0, "The stage ended before the goal was reached.", 300); }
  };
  const evRef = useRef(onEvent);
  useEffect(() => { evRef.current = onEvent; });

  useLayoutEffect(() => {
    if (screen !== "game" || !host.current) return;
    const sc = new HarvestScene(host.current, {
      canPlay: () => { const s = stateRef.current; return !s.result && !s.sheet && !s.paused && s.phase === "play"; },
      event: (e) => evRef.current(e),
      shield: () => { if (!shieldRef.current) return false; shieldRef.current = false; setShieldOn(false); return true; },
      sound: (s: SceneSound, pan: number, n = 0) => {
        if (s === "slice") sfx("slice", { x: pan, gain: 0.55, rate: 0.92 + Math.random() * 0.18 });
        else if (s === "combo") sfx("combo", { x: pan, gain: 0.7, rate: 1 + Math.min(0.5, n * 0.06) });
        else if (s === "gold") sfx("gold", { x: pan, gain: 0.6, rate: 1 + n * 0.08 });
        else sfx(s as Sfx, { x: pan, gain: s === "whoosh" ? 0.25 : s === "toss" ? 0.2 : s === "splat" ? 0.3 : 0.6 });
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
    setRun({ score: 0, sliced: 0, kinds: {}, missed: 0, missedKind: 0, helped: 0, over: "", why: "" });
    setResult(null); setSheet(""); setPhase("ready"); setFrost(false); setShieldOn(false); setPops([]);
    setScreen("game");
    // build the stage's produce and compile its shaders behind the goal card
    setTimeout(() => sceneRef.current?.load(d.wave), 60);
    const w = worldOf(stage);
    void audio.playMusic(music(w.music));
    audio.warmMusic([music(worldOf(stage + STAGES_PER_WORLD).music)]);
    prepareStage(stage + 1);
    const tips = useHarvest.getState().tips;
    const has: Record<string, boolean> = { remix: stage > DESIGNED, boss: d.boss, bombs: d.wave.throws.some((t) => t.kind === "bomb"), specials: d.wave.throws.some((t) => t.kind === "frost" || t.kind === "gold" || t.kind === "frenzy") };
    const tip = ["remix", "boss", "bombs", "specials"].find((k) => has[k] && !tips.includes(k)) ?? "";
    if (!useHarvest.getState().seenHelp) setSheet("help"); else if (tip) { setTipKey(tip); setSheet("tip"); }
    track("harvest_start", { stage });
  }, [setRun]);
  const go = () => {
    const d = defRef.current, sc = sceneRef.current; if (!d || !sc) return;
    setPhase("play"); stateRef.current.phase = "play";
    sc.start(d.wave); sfx("open", { gain: 0.5 });
  };
  const doRestart = () => { const d = defRef.current; if (d) void start(d.stage); };
  const doFrost = () => {
    const r = runRef.current; if (!r || phase !== "play" || r.over) return;
    if (!useHarvest.getState().useBooster("frost")) return;
    setRun({ ...r, helped: r.helped + 1 }); sceneRef.current?.frostNow(5000); setFrost(true); setTimeout(() => setFrost(false), 5000);
  };
  const doShield = () => {
    const r = runRef.current; if (!r || r.over || shieldOn) return;
    if (!useHarvest.getState().useBooster("shield")) return;
    setRun({ ...r, helped: r.helped + 1 }); setShieldOn(true); sfx("frost", { gain: 0.5 });
  };

  // QA / card clip hook (dev only)
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __harvest?: unknown }).__harvest = {
      def: () => defRef.current, run: () => runRef.current, start: (stage: number) => void start(stage), go: () => go(),
      bot: (on: boolean) => { if (sceneRef.current) sceneRef.current.bot = on; }, items: () => sceneRef.current?.liveItems() ?? [],
      busy: () => false, scene: () => sceneRef.current, phase: () => stateRef.current.phase,
    };
  });

  const leave = () => { sceneRef.current?.stop(); setScreen("home"); setResult(null); setSheet(""); void audio.playMusic(music("title")); };
  const next = useCallback(() => { const r = result; if (r) void start(r.stage + 1); }, [result, start]);

  const stage = def?.stage ?? 1;
  const w = worldOf(screen === "game" ? stage : useHarvest.getState().stage);
  const inS = ((stage - 1) % STAGES_PER_WORLD) + 1;
  const goal = def?.wave.goal;
  const have = goal && run ? Math.min(goal.n, goalHave(goal, run)) : 0;
  const spare = def && run && goal && goal.k !== "score" ? Math.max(0, def.wave.misses - run.missedKind) : null;
  return (
    <div className={`hrv-root ${bladeFont.variable} ${juiceFont.variable}`} style={{ ["--s1" as string]: w.sky[0], ["--s2" as string]: w.sky[1], ["--s3" as string]: w.sky[2], ["--paint" as string]: "#ff6a3a" }}>
      <style>{HRV_CSS}</style>
      <div className="hrv-bg" aria-hidden style={{ ["--bg-wide" as string]: `url(${cdn("/games/blade-harvest/bg.webp")})`, ["--bg-tall" as string]: `url(${cdn("/games/blade-harvest/bg-tall.webp")})` }} />
      <div className="hrv-tint" aria-hidden />

      {screen === "home" && <Home ready={ready} onPlay={(st) => void start(st)} />}

      {screen === "game" && def && run && goal && (
        <div className="absolute inset-0 z-[2] flex flex-col">
          <div className="relative min-h-0 flex-1">
            <div ref={host} className="hrv-stage" />
            {pops.map((p) => <motion.span key={p.id} className="hrv-pop" style={{ left: p.x, top: p.y, fontSize: p.big ? 34 : 22 }} initial={{ scale: 0.4, opacity: 0, y: 0 }} animate={{ scale: 1, opacity: [0, 1, 1, 0], y: -40 }} transition={{ duration: 0.9 }}>{p.text}</motion.span>)}
            {frost && <div className="hrv-frost" />}
            <AnimatePresence>{flash > 0 && run.over === "lose" && <motion.div key={flash} className="hrv-flash" initial={{ opacity: 0.9 }} animate={{ opacity: 0 }} transition={{ duration: 1.2 }} />}</AnimatePresence>
            {/* the HUD floats over the play area */}
            <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start gap-2 pt-[calc(max(env(safe-area-inset-top),10px)+4px)] pr-[64px] pl-3">
              <button type="button" aria-label="Back" onClick={leave} className="hrv-amber pointer-events-auto grid size-10 shrink-0 place-items-center"><ArrowLeft className="size-5" /></button>
              <div className="min-w-0 flex-1">
                <p className="hrv-score">{run.score.toLocaleString()}</p>
                <p className="text-[11px] font-bold opacity-90 drop-shadow">Level {stage} · {w.name}{passOf(stage) ? " · Remix" : ""} · {inS}/{STAGES_PER_WORLD}</p>
              </div>
              <button type="button" aria-label="Restart" onClick={doRestart} className="hrv-amber pointer-events-auto grid size-10 shrink-0 place-items-center"><RotateCcw className="size-5" /></button>
            </div>
            <div className="pointer-events-none absolute inset-x-0 top-[calc(max(env(safe-area-inset-top),10px)+60px)] flex flex-col items-center gap-1.5">
              <span className="hrv-goal">{goal.k === "kind" ? EMOJI[goal.kind] : goal.k === "score" ? "⭐" : "🧺"} {goal.k === "score" ? `${have.toLocaleString()} / ${goal.n.toLocaleString()}` : `${have} / ${goal.n}`}<span className="hrv-goalbar"><b style={{ width: `${(have / goal.n) * 100}%` }} /></span></span>
              {spare !== null && <span className="text-[11px] font-extrabold drop-shadow">{spare} can still fall</span>}
            </div>
            {phase === "ready" && !sheet && (
              <div className="absolute inset-0 grid place-items-center p-6">
                <motion.button type="button" onClick={go} className="hrv-start w-full max-w-sm px-6 py-6 text-center" initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", damping: 14 }}>
                  <p className="text-xs font-extrabold tracking-widest uppercase opacity-80">Level {stage}{def.boss ? " · Finale" : def.showcase ? " · Long round" : ""}</p>
                  <p className="hrv-display mt-1 text-3xl leading-tight">{goalText(goal)}</p>
                  <p className="mt-2 text-sm font-bold opacity-85">{def.wave.throws.some((t) => t.kind === "bomb") ? "Don't touch the thorn bombs!" : "Swipe through the produce to slice it."}</p>
                  <span className="hrv-btn hrv-cta mt-4 inline-flex items-center gap-2 px-8 py-3 text-xl"><Play className="size-5 fill-current" /> Tap to start</span>
                </motion.button>
              </div>
            )}
            <div className="pointer-events-none absolute right-3 bottom-[max(env(safe-area-inset-bottom),12px)] flex flex-col gap-3">
              <button type="button" aria-label="Frost" className={`hrv-orb pointer-events-auto ${frost ? "on" : ""}`} style={{ background: "linear-gradient(180deg,#8ad8ff,#3a8ae0)" }} onClick={doFrost}><Snowflake className="size-7" /><span className="hrv-badge">{boosters.frost}</span></button>
              <button type="button" aria-label="Shield" className={`hrv-orb pointer-events-auto ${shieldOn ? "on" : ""}`} style={{ background: "linear-gradient(180deg,#ffd86a,#e8902a)" }} onClick={doShield}><Shield className="size-7" /><span className="hrv-badge">{boosters.shield}</span></button>
            </div>
          </div>
        </div>
      )}

      {loadingStage && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/20">
          <div className="flex flex-col items-center gap-3"><div className="h-12 w-12 animate-spin rounded-full border-[5px] border-white/50 border-t-[var(--paint)]" /><p className="hrv-display text-lg drop-shadow">Filling the baskets…</p></div>
        </div>
      )}

      <AnimatePresence>
        {sheet === "lose" && !result && (
          <Sheet key="lose" title={run?.why.includes("bomb") ? "Boom!" : "Not this time!"} onClose={() => undefined}>
            <p className="opacity-85">{run?.why}</p>
            <div className="mt-4 grid gap-2"><button type="button" className="hrv-btn hrv-cta hrv-shine py-3 text-lg" onClick={doRestart}><RotateCcw className="mr-1 inline size-5" /> Try again</button></div>
          </Sheet>
        )}
        {sheet === "help" && (
          <Sheet key="help" title="How to play" onClose={() => { useHarvest.getState().sawHelp(); setSheet(""); }}>
            <ul className="grid gap-2 text-[15px]">
              <li>👆 Swipe across the screen to slice the fruits and vegetables flying up.</li>
              <li>⚡ Slice three or more in one swipe for a combo — big points and a slow-motion moment.</li>
              <li>💣 Never touch a dark thorn bomb: it ends the stage.</li>
              <li>🎯 Reach the stage&apos;s goal before the produce runs out. Frost slows time, a Shield survives one bomb.</li>
            </ul>
            <button type="button" className="hrv-btn hrv-cta mt-5 w-full py-3 text-lg" onClick={() => { useHarvest.getState().sawHelp(); setSheet(""); }}>Let&apos;s slice</button>
          </Sheet>
        )}
        {sheet === "tip" && tipKey && (
          <Sheet key={`tip-${tipKey}`} title={TIPS[tipKey][0]} onClose={() => { useHarvest.getState().sawTip(tipKey); setSheet(""); }}>
            <p>{TIPS[tipKey][1]}</p>
            <button type="button" className="hrv-btn hrv-cta mt-5 w-full py-3 text-lg" onClick={() => { useHarvest.getState().sawTip(tipKey); setSheet(""); }}>Got it</button>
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
    <motion.div className="absolute inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="hrv-sheet w-full max-w-md !rounded-b-none p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:!rounded-b-[26px]" initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="hrv-display text-2xl">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-black/5"><X className="size-5" /></button>
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function ClearSheet({ r, onNext, onHome }: { r: { stage: number; stars: number; coins: number; worldDone: boolean; gift: string; score: number }; onNext: () => void; onHome: () => void }) {
  const [left, setLeft] = useState(r.worldDone ? 7 : 5);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => { if (left === 1) onNext(); setLeft((x) => x - 1); }, 1000);
    return () => clearTimeout(t);
  }, [left, onNext]);
  const s = worldOf(r.stage), ns = worldOf(r.stage + 1);
  return (
    <motion.div className="absolute inset-0 z-40 grid place-items-center bg-black/40 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="hrv-sheet w-full max-w-sm overflow-hidden text-center" initial={{ scale: 0.8, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 16 }}>
        <div className="hrv-head px-5 pt-5 pb-4">
          <div className="flex justify-center gap-1">
            {[0, 1, 2].map((i) => (
              <motion.span key={i} initial={{ scale: 0, rotate: -40 }} animate={{ scale: i < r.stars ? 1 : 0.8, rotate: 0 }} transition={{ delay: 0.5 + i * 0.28, type: "spring" }}>
                <Star className={`size-10 ${i < r.stars ? "fill-[#fff3a0] text-white" : "fill-white/40 text-white/60"}`} />
              </motion.span>
            ))}
          </div>
          <h2 className="hrv-display mt-1 text-3xl drop-shadow">{r.worldDone ? "Market complete!" : "Harvest done!"}</h2>
          <p className="mt-1 text-sm font-bold opacity-90">{r.worldDone ? `${s.name} done — next: ${ns.name}` : `${s.name} · ${((r.stage - 1) % STAGES_PER_WORLD) + 1} of ${STAGES_PER_WORLD} · ${r.score.toLocaleString()} points`}</p>
        </div>
        <div className="px-5 py-4">
          <p className="mt-1 flex flex-wrap items-center justify-center gap-3 text-sm font-bold"><span className="flex items-center gap-1"><CoinIcon size={18} /> +{r.coins}</span>{r.gift && <span className="rounded-full bg-[#ffd34a]/50 px-2 py-0.5">🎁 {r.gift}</span>}</p>
          <div className="mt-4 grid gap-2">
            <button type="button" className="hrv-btn hrv-cta hrv-shine flex items-center justify-center gap-2 py-3 text-lg" onClick={onNext}>Level {r.stage + 1}{left > 0 ? ` in ${left}` : ""} <ChevronRight className="size-5" /></button>
            <button type="button" className="hrv-btn hrv-soft py-2.5" onClick={onHome}>Home</button>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Title() {
  const [hop, setHop] = useState(0);
  // each HARVEST letter is a fruit: light top, deep bottom
  const fruit: [string, string][] = [["#ffd0a0", "#ff5a1a"], ["#ffb0b8", "#e8203a"], ["#fff2a0", "#ffb000"], ["#d8ff9a", "#3aa82a"], ["#ffc0e0", "#e8287a"], ["#ffd0a0", "#ff7a10"], ["#c8f0ff", "#7a3ad8"]];
  return (
    <div className="hrv-title" role="img" aria-label="Blade Harvest" onPointerDown={() => setHop((h) => h + 1)}>
      <div className="hrv-blade" key={`b${hop}`}>
        <span className="hrv-bl hrv-bl-a" data-t="BLADE">BLADE</span>
        <span className="hrv-bl hrv-bl-b" data-t="BLADE">BLADE</span>
        <i className="hrv-slash" />
        {["#ff3a3a", "#ffb01a", "#7ad03a", "#ff5aa0", "#ffd23a"].map((c, i) => <b key={i} className="hrv-spray" style={{ ["--c" as string]: c, ["--dx" as string]: `${0.5 + i * 0.28}em`, ["--dy" as string]: `${(i % 2 ? -1 : 1) * (0.2 + i * 0.12)}em`, animationDelay: `${0.95 + i * 0.03}s` }} />)}
      </div>
      <div className="hrv-juice">{[..."HARVEST"].map((ch, i) => <span key={`${i}-${hop}`} data-t={ch} style={{ ["--a" as string]: fruit[i][0], ["--b" as string]: fruit[i][1], animationDelay: `${1.05 + i * 0.06}s, ${2 + i * 0.18}s` }}>{ch}</span>)}</div>
    </div>
  );
}

function Home({ ready, onPlay }: { ready: boolean; onPlay: (stage: number) => void }) {
  const save = useHarvest();
  const stage = save.stage, w = worldOf(stage);
  const wi = Math.floor((stage - 1) / STAGES_PER_WORLD) % WORLDS.length;
  const remix = passOf(stage) > 0;
  const at = (stage - 1) % STAGES_PER_WORLD;
  return (
    <div className="hrv-scroll">
      <div className="mx-auto max-w-3xl px-4 pt-[calc(max(env(safe-area-inset-top),14px)+58px)] pb-16">
        <div className="grid grid-cols-3 gap-2">
          {[[Play, String(stage), "Level"], [Star, String(save.totalStars), "Stars"], [Trophy, String(save.sliced), "Sliced"]].map(([I, v, k]) => {
            const Icon = I as typeof Star;
            return (
              <div key={k as string} className="hrv-sheet flex items-center gap-2 !rounded-[18px] px-3 py-2.5 !shadow-none">
                <Icon className="size-6 shrink-0 text-[#ff6a3a]" />
                <span className="min-w-0"><span className="hrv-display block truncate text-xl leading-none">{ready ? (v as string) : "–"}</span><span className="text-[10px] font-extrabold tracking-wider uppercase opacity-60">{k as string}</span></span>
              </div>
            );
          })}
        </div>
        <h1 className="sr-only">Blade Harvest — 3D fruit and vegetable slicing game</h1>
        <Title />
        <p className="max-w-lg text-center text-[14px] leading-snug font-bold drop-shadow sm:mx-auto">Swipe to slice flying fruits and vegetables in juicy 3D — chain combos, dodge the thorn bombs and hit every stage&apos;s goal.</p>

        <div className="hrv-sheet hrv-shine relative mt-3 overflow-hidden p-5">
          <p className="text-xs font-extrabold tracking-widest uppercase opacity-70">🧺 {w.name}{remix ? " · Remix" : ""}</p>
          <p className="hrv-display mt-1 text-5xl leading-none">Level {stage}</p>
          <div className="hrv-bar mt-3"><b style={{ width: `${Math.round((at / STAGES_PER_WORLD) * 100)}%` }} /></div>
          <p className="mt-1 text-[11px] font-bold opacity-70">{at} of {STAGES_PER_WORLD} stages at this market · {w.produce.map((p) => EMOJI[p]).join(" ")}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => onPlay(stage)} className="hrv-btn hrv-cta inline-flex items-center gap-2 px-9 py-3.5 text-2xl"><Play className="size-6 fill-current" /> Play</button>
          </div>
        </div>

        <div className="mt-6 flex items-end justify-between">
          <h2 className="hrv-display text-[24px] leading-none drop-shadow">The markets</h2>
          <span className="text-xs font-bold drop-shadow">{STAGES_PER_WORLD} stages each · never ending</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WORLDS.map((s, i) => {
            const done = Math.floor((stage - 1) / STAGES_PER_WORLD) > i || remix, now = i === wi;
            return (
              <div key={s.id} className={`rounded-2xl border-[3px] p-3 shadow-md ${done || now ? "" : "opacity-55 grayscale-[.4]"}`} style={{ borderColor: now ? "#ffd23a" : "rgba(255,255,255,.4)", background: `linear-gradient(180deg, ${s.sky[0]}, ${s.sky[1]} 60%, ${s.sky[2]})`, color: "#fff", textShadow: "0 1px 2px rgba(0,0,0,.5)" }}>
                <p className="text-[13px] font-extrabold">{s.name}</p>
                <p className="text-[11px] font-bold opacity-95">{s.produce.slice(0, 5).map((p) => EMOJI[p]).join("")}</p>
                <p className="text-[11px] font-bold opacity-90">{now ? `stage ${((stage - 1) % STAGES_PER_WORLD) + 1} of ${STAGES_PER_WORLD}` : done ? "★ complete" : `from level ${i * STAGES_PER_WORLD + 1}`}</p>
              </div>
            );
          })}
        </div>
        <div className="hrv-sheet mt-6 grid gap-1.5 p-4 text-[14px]">
          <p className="hrv-display text-lg">How it works</p>
          <p>👆 Swipe to slice. Three or more in one swipe is a combo — with a slow-motion close-up.</p>
          <p>💣 Thorn bombs end the stage. Ice fruit slows time, golden pumpkins need five cuts, baskets burst with fruit.</p>
          <p>🎯 Every stage has a goal. 1000 stages across twenty markets and orchards, then endless remixes.</p>
        </div>
        <p className="mt-6 text-center text-[11px] font-bold opacity-75 drop-shadow">Progress is saved on this device and joins the global ranking when MOMOBLOBS sign-in arrives.</p>
      </div>
    </div>
  );
}
