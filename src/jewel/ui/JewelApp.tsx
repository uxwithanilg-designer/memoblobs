"use client";
// Starjewel Blocks — a jewel block puzzle with goals. Drag bevelled jewel pieces onto an 8×8 board; full rows and
// columns shatter. Every stage starts with a pattern of jewels and a set of goals — collect the stars, collect
// jewels of a colour, crack the ice, smash the stones, defuse the bombs — and a fixed number of pieces. Pieces left
// at the end burst into a Jewel Rush bonus. Boosters: hammer (smash one cell), shuffle (a new tray), +5 pieces.
// 1000 designed stages across twenty galaxies (each with its own sky and music), then endless remixes; every stage is
// played by a bot first to set its piece count. Phone-app flow: home → stage → result → next.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bungee } from "next/font/google";
import { ArrowLeft, ChevronRight, Lightbulb, Play, RotateCcw, Star, Trophy, X } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { useProfile } from "@/lib/store";
import { audio, type MusicName, type Sound } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { cloneBoard, fitsAnywhere, N, place, shapeOf, STONE, type Board } from "../board";
import {
  DESIGNED, JEWELS, JEWEL_NAMES, PRAISE, STAGES_PER_WORLD, WORLDS, botPick, buildStage, deal, dealDiff, freshProgress, goalHave, goalsDone,
  paramsOf, passOf, progressAfter, scoreMove, starsFor, worldIndex, worldOf, type Goal, type Piece, type Progress, type StageDef,
} from "../stage";
import { useJewel, useJewelHydrated, type Booster } from "../save";
import { rngFrom } from "../../sudoku/rng";
import { JewelBoard, type BoardHandle } from "./Board";
import { SJW_CSS } from "./styles";

const bungee = Bungee({ weight: "400", subsets: ["latin"], variable: "--font-bungee", display: "swap" });

export const JEWEL_SFX = ["pick", "place", "back", "clear1", "clear2", "clear3", "combo", "star", "ice", "stone", "tick", "boom", "defuse", "goal", "win", "lose", "rush", "open", "hammer", "shuffle", "ding", "deal"] as const;
type Sfx = (typeof JEWEL_SFX)[number];
const sfxName = (k: Sfx) => `a:jewel_${k}` as Sound;
const music = (k: string) => `a:jewel_${k}_${k === "title" ? "calm" : "action"}` as MusicName;
const buzz = (ms: number) => { try { navigator.vibrate?.(ms); } catch { /* no haptics */ } };
const PRICE: Record<Booster, number> = { hammer: 120, shuffle: 80, extra: 150 };

interface Run { board: Board; tray: (Piece | null)[]; prog: Progress; used: number; deals: number; combo: number; miss: number; extra: number }
type Phase = "intro" | "play" | "rush" | "won" | "lost";
interface Result { stage: number; stars: number; score: number; gems: number; best: number; worldDone: boolean }

export default function JewelApp({ slug }: { slug: string; title: string }) {
  const ready = useJewelHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const [screen, setScreen] = useState<"home" | "game">("home");
  const [def, setDef] = useState<StageDef | null>(null);
  const [run, setRunState] = useState<Run | null>(null);
  const [phase, setPhaseState] = useState<Phase>("intro");
  const [lostWhy, setLostWhy] = useState<"moves" | "room" | "boom">("moves");
  const [result, setResult] = useState<Result | null>(null);
  const [hammer, setHammer] = useState(false);
  const [hint, setHint] = useState<{ slot: number; r: number; c: number } | null>(null);
  const [rushLeft, setRushLeft] = useState(0);
  const [pops, setPops] = useState<{ id: number; text: string }[]>([]);
  const [help, setHelp] = useState(false);
  const boardRef = useRef<BoardHandle>(null);
  const runRef = useRef<Run | null>(null), defRef = useRef<StageDef | null>(null), phaseRef = useRef<Phase>("intro");
  const popId = useRef(0);
  const autoRef = useRef(false);
  useEffect(() => { defRef.current = def; }, [def]);
  const setRun = useCallback((r: Run) => { runRef.current = r; setRunState(r); }, []);
  const setPhase = useCallback((p: Phase) => { phaseRef.current = p; setPhaseState(p); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Polishing the jewels");
    void audio.preload(JEWEL_SFX.map(sfxName), [music("title")]);
    void audio.playMusic(music("title"));
    audio.warmMusic([music(worldOf(useJewel.getState().stage).music)]);
  }, []);
  useEffect(() => { if (ready) setLoading(null); }, [ready, setLoading]);
  useEffect(() => { setInRound(screen === "game"); setImmersive(screen === "game"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  const sfx = useCallback((k: Sfx, o: { col?: number; rate?: number; gain?: number; delay?: number } = {}) => {
    const pan = o.col !== undefined ? ((o.col / (N - 1)) * 2 - 1) * 0.75 : 0;
    audio.play(sfxName(k), { gain: o.gain ?? 0.55, pan, rate: o.rate, delay: o.delay, reverb: 0.2, duck: k === "win" || k === "boom" || k === "lose" });
  }, []);
  const pop = useCallback((text: string) => { const id = ++popId.current; setPops((p) => [...p.slice(-2), { id, text }]); setTimeout(() => setPops((p) => p.filter((q) => q.id !== id)), 1300); }, []);

  // ---------------------------------------------------------------- dealing
  const want = (d: StageDef, p: Progress) => d.goals.filter((g) => g.k === "color" && goalHave(g, p) < g.n).map((g) => (g as { c: number }).c);
  const dealFor = useCallback((d: StageDef, board: Board, k: number, used: number, prog: Progress) => deal(board, rngFrom(`${d.seed}:deal:${k}`), dealDiff(paramsOf(d.stage).k, used), d.ncol, want(d, prog)), []);

  // ---------------------------------------------------------------- stages
  const start = useCallback((stage: number) => {
    const d = buildStage(stage);
    defRef.current = d; setDef(d);
    const prog = freshProgress();
    setRun({ board: cloneBoard(d.board), tray: dealFor(d, d.board, 0, 0, prog), prog, used: 0, deals: 1, combo: 0, miss: 0, extra: 0 });
    setResult(null); setHammer(false); setHint(null); setPops([]); setRushLeft(0);
    setPhase("intro");
    setScreen("game");
    setTimeout(() => boardRef.current?.intro(), 40);
    void audio.playMusic(music(worldOf(stage).music));
    audio.warmMusic([music(worldOf(stage + STAGES_PER_WORLD).music)]);
    sfx("open", { gain: 0.5 });
    if (!useJewel.getState().seenHelp) setHelp(true);
    track("jewel_start", { stage });
  }, [dealFor, setRun, setPhase, sfx]);
  const begin = useCallback(() => { if (phaseRef.current === "intro") setPhase("play"); }, [setPhase]);
  useEffect(() => { if (phase !== "intro" || help) return; const t = setTimeout(begin, 2600); return () => clearTimeout(t); }, [phase, help, begin]);
  const leave = () => { setScreen("home"); setResult(null); autoRef.current = false; void audio.playMusic(music("title")); };

  // ---------------------------------------------------------------- winning: the Jewel Rush, then the result
  const finishWin = useCallback((r: Run) => {
    const d = defRef.current!;
    setPhase("rush");
    const left = Math.max(0, d.moves + r.extra - r.used);
    setRushLeft(left);
    sfx("goal", { gain: 0.7 });
    pop("Goals complete!");
    let k = 0, score = r.prog.score;
    const tick = () => {
      if (k < left) {
        k++; score += 120; setRushLeft(left - k);
        boardRef.current?.sparkle(k % 3, "+120");
        sfx("rush", { rate: 1 + Math.min(0.6, k * 0.03), gain: 0.45 });
        setTimeout(tick, Math.max(70, 190 - k * 6));
        return;
      }
      const used = r.used, stars = starsFor(d, used);
      const gems = 10 + stars * 6 + Math.min(40, left * 2) + (d.big ? 15 : 0) + (d.boss ? 40 : 0);
      const best = Math.max(useJewel.getState().best[d.stage] ?? 0, score);
      useJewel.getState().win(d.stage, stars, score, gems);
      useProfile.getState().earnCoins(4 + stars * 3 + (d.boss ? 20 : 0));
      const worldDone = d.stage % STAGES_PER_WORLD === 0;
      setResult({ stage: d.stage, stars, score, gems, best, worldDone });
      setPhase("won");
      sfx("win", { gain: 0.8 });
      for (let q = 0; q < stars; q++) sfx("ding", { delay: 0.5 + q * 0.28, gain: 0.5, rate: 1 + q * 0.08 });
      track("jewel_clear", { stage: d.stage, stars, used });
    };
    setTimeout(tick, 900);
  }, [pop, setPhase, sfx]);
  const lose = useCallback((why: "moves" | "room" | "boom") => {
    setLostWhy(why); setPhase("lost"); autoRef.current = false;
    sfx(why === "boom" ? "boom" : "lose", { gain: 0.7 });
    track("jewel_fail", { stage: defRef.current?.stage ?? 0, why });
  }, [setPhase, sfx]);

  // ---------------------------------------------------------------- a move
  const onPlace = useCallback((slot: number, rr: number, cc: number) => {
    const r0 = runRef.current, d = defRef.current;
    if (!r0 || !d || phaseRef.current !== "play" || paused) return;
    const p = r0.tray[slot];
    if (!p) return;
    const board = cloneBoard(r0.board);
    const res = place(board, p.shape, p.color, rr, cc);
    const lines = res.rows.length + res.cols.length;
    let combo = r0.combo, miss = r0.miss;
    if (lines) { combo += 1; miss = 0; } else if (++miss >= 3) combo = 0;
    const points = scoreMove(res.placed.length, lines, lines ? combo : 0, res);
    const prog = progressAfter(r0.prog, res, points);
    const tray = r0.tray.slice(); tray[slot] = null;
    const r: Run = { ...r0, board, tray, prog, used: r0.used + 1, combo, miss };
    // sounds and feel
    const s = shapeOf(p.shape), col = cc + s.w / 2;
    sfx("place", { col, gain: 0.5, rate: 1.1 - Math.min(0.3, s.size * 0.03) });
    buzz(lines ? 30 : 8);
    if (lines) {
      sfx(lines >= 3 ? "clear3" : lines === 2 ? "clear2" : "clear1", { col, gain: 0.72, delay: 0.03 });
      if (combo > 1) sfx("combo", { col, gain: 0.5, rate: Math.min(1.7, 0.9 + combo * 0.09), delay: 0.12 });
    }
    res.stars.forEach((i, k) => sfx("star", { col: i % N, delay: 0.1 + k * 0.08, gain: 0.55, rate: 1 + k * 0.06 }));
    if (res.iceCracked.length) sfx("ice", { col, gain: 0.55, delay: 0.06 });
    if (res.stoneHit.length || res.stoneBroken.length) sfx("stone", { col, gain: 0.6, delay: 0.05, rate: res.stoneBroken.length ? 0.9 : 1.1 });
    if (res.bombsDefused.length) sfx("defuse", { gain: 0.6, delay: 0.1 });
    const praise = res.allClear ? "All clear!" : lines >= 2 || combo >= 3 ? PRAISE[Math.min(PRAISE.length - 1, lines + Math.floor(combo / 2))] : "";
    boardRef.current?.burst(res, lines ? points : 0, praise, lines ? combo : 0);
    // goals met just now
    d.goals.forEach((g) => { if (goalHave(g, r0.prog) < g.n && goalHave(g, prog) >= g.n) { sfx("goal", { delay: 0.25, gain: 0.5 }); } });
    setHint(null);
    if (res.boom >= 0) { setRun(r); boardRef.current?.boom(res.boom); buzz(200); setTimeout(() => lose("boom"), 700); return; }
    if (board.bomb.some((x) => x > 0 && x <= 3)) sfx("tick", { gain: 0.45, delay: 0.2 });
    if (goalsDone(d.goals, prog)) { setRun(r); finishWin(r); return; }
    if (r.used >= d.moves + r.extra) { setRun(r); setTimeout(() => lose("moves"), 650); return; }
    if (tray.every((x) => !x)) { r.tray = dealFor(d, board, r.deals, r.used, prog); r.deals += 1; sfx("deal", { gain: 0.3, delay: 0.18 }); }
    setRun(r);
  }, [paused, sfx, finishWin, lose, dealFor, setRun]);

  // no room for any piece in the tray
  const stuck = screen === "game" && phase === "play" && !!run && run.tray.some(Boolean) && !run.tray.some((x) => x && fitsAnywhere(run.board, shapeOf(x.shape)));
  useEffect(() => {
    if (!stuck) return;
    const t = setTimeout(() => { boardRef.current?.shake(12); lose("room"); }, 700);
    return () => clearTimeout(t);
  }, [stuck, lose]);

  // ---------------------------------------------------------------- boosters
  const takeBooster = (k: Booster): boolean => {
    const st = useJewel.getState();
    if (st.useBooster(k)) return true;
    if (st.spend(PRICE[k])) return true;
    pop("Not enough gems");
    return false;
  };
  const doShuffle = () => {
    const r0 = runRef.current, d = defRef.current;
    if (!r0 || !d || (phaseRef.current !== "play" && phaseRef.current !== "lost")) return;
    if (!takeBooster("shuffle")) return;
    const fresh = dealFor(d, r0.board, r0.deals + 100, r0.used, r0.prog);
    setRun({ ...r0, tray: r0.tray.map((x, k) => (x || phaseRef.current === "lost" ? fresh[k] : null)), deals: r0.deals + 1 });
    if (phaseRef.current === "lost") setPhase("play");
    sfx("shuffle", { gain: 0.6 }); setHint(null);
  };
  const doExtra = () => {
    const r0 = runRef.current;
    if (!r0 || !takeBooster("extra")) return;
    setRun({ ...r0, extra: r0.extra + 5 });
    if (phaseRef.current === "lost") setPhase("play");
    sfx("goal", { gain: 0.55 }); pop("+5 pieces!");
  };
  const onTap = (i: number) => {
    const r0 = runRef.current, d = defRef.current;
    if (!r0 || !d || !hammer) return;
    if (!r0.board.color[i]) { setHammer(false); return; }
    if (!takeBooster("hammer")) { setHammer(false); return; }
    const b = cloneBoard(r0.board), prog: Progress = { ...r0.prog, color: { ...r0.prog.color } };
    if (b.ice[i]) { b.ice[i]--; prog.ice++; sfx("ice", { col: i % N }); }
    else if (b.color[i] === STONE) { b.color[i] = 0; b.hp[i] = 0; prog.stone++; sfx("stone", { col: i % N }); }
    else {
      const c = b.color[i]; prog.color[c] = (prog.color[c] ?? 0) + 1;
      if (b.star[i]) { prog.star++; b.star[i] = 0; sfx("star", { col: i % N }); }
      if (b.bomb[i]) { prog.bomb++; b.bomb[i] = 0; sfx("defuse"); }
      b.color[i] = 0;
    }
    sfx("hammer", { col: i % N, gain: 0.7 });
    boardRef.current?.burst({ placed: [i], rows: [], cols: [], cleared: [{ i, color: r0.board.color[i] }], stars: [], iceCracked: [], stoneHit: [], stoneBroken: [], bombsDefused: [], boom: -1, allClear: false }, 0, "", 0);
    boardRef.current?.shake(8);
    setHammer(false);
    const r = { ...r0, board: b, prog };
    setRun(r);
    if (goalsDone(d.goals, prog)) finishWin(r);
  };
  const showHint = () => {
    const r0 = runRef.current, d = defRef.current;
    if (!r0 || !d || phaseRef.current !== "play") return;
    setHint(botPick(r0.board, r0.tray, d.goals, r0.prog));
    sfx("ding", { gain: 0.35 });
  };

  // ---------------------------------------------------------------- the bot (QA hook and the card clip)
  const botStep = useCallback(() => {
    const r0 = runRef.current, d = defRef.current;
    if (!r0 || !d) return false;
    if (phaseRef.current === "intro") { begin(); return true; }
    if (phaseRef.current !== "play") return false;
    const m = botPick(r0.board, r0.tray, d.goals, r0.prog);
    if (!m) return false;
    onPlace(m.slot, m.r, m.c);
    return true;
  }, [begin, onPlace]);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __jewel?: unknown }).__jewel = {
      start: (stage: number) => { useJewel.getState().sawHelp(); setHelp(false); start(stage); }, step: () => botStep(), auto: (on: boolean) => { autoRef.current = on; },
      phase: () => phaseRef.current, def: () => defRef.current, run: () => runRef.current, next: () => { const d = defRef.current; if (d) start(d.stage + 1); },
    };
  });
  useEffect(() => {
    if (screen !== "game") return;
    const t = setInterval(() => { if (autoRef.current) botStep(); }, 650);
    return () => clearInterval(t);
  }, [screen, botStep]);

  const stage = def?.stage ?? 1;
  const w = worldOf(screen === "game" ? stage : useJewel.getState().stage);
  const inS = ((stage - 1) % STAGES_PER_WORLD) + 1;
  const left = def && run ? def.moves + run.extra - run.used : 0;
  const fits = run ? run.tray.map((x) => !!x && fitsAnywhere(run.board, shapeOf(x.shape))) : [];
  return (
    <div className={`sjw-root ${bungee.variable}`} style={{ ["--s1" as string]: w.sky[0], ["--s2" as string]: w.sky[1], ["--s3" as string]: w.sky[2], ["--neb" as string]: w.neb }}>
      <style>{SJW_CSS}</style>
      <div className="sjw-sky sjw-tw" /><div className="sjw-sky b" /><div className="sjw-neb" />
      {screen === "home" && <Home ready={ready} onPlay={start} />}

      {screen === "game" && def && run && (
        <div className="absolute inset-0 z-[2] flex flex-col">
          {/* top bar */}
          <div className="flex items-start gap-2 px-3 pt-[calc(max(env(safe-area-inset-top),10px)+4px)] pr-[64px]">
            <button type="button" aria-label="Back" onClick={leave} className="sjw-round size-10 shrink-0"><ArrowLeft className="size-5" /></button>
            <div className="min-w-0 flex-1">
              <p className="sjw-display truncate text-[17px] leading-tight drop-shadow">Level {stage}</p>
              <p className="truncate text-[11px] font-extrabold opacity-80">{w.name}{passOf(stage) ? " · Remix" : ""}{def.boss ? " · Finale" : def.big ? " · Big stage" : ""} · {inS}/{STAGES_PER_WORLD}</p>
            </div>
            <span className="sjw-chip text-[13px]">✦ {run.prog.score.toLocaleString()}</span>
            <button type="button" aria-label="Restart" onClick={() => start(stage)} className="sjw-round size-10 shrink-0"><RotateCcw className="size-5" /></button>
          </div>
          {/* goals and pieces left */}
          <div className="mx-auto mt-2 flex w-full max-w-[560px] items-center gap-2 px-3">
            <div className={`sjw-moves ${left <= 5 ? "low" : ""}`}><b>{phase === "rush" ? rushLeft : phase === "won" ? 0 : left}</b><span className="text-[9px] font-extrabold tracking-wider uppercase">pieces</span></div>
            <div className="flex flex-1 flex-wrap justify-center gap-1.5">
              {def.goals.map((g, k) => <GoalChip key={k} g={g} have={goalHave(g, run.prog)} />)}
            </div>
          </div>
          {/* board and tray */}
          <div className="relative min-h-0 flex-1">
            <JewelBoard ref={boardRef} board={run.board} tray={run.tray} accent={w.accent} font={`${bungee.style.fontFamily}, system-ui, sans-serif`} locked={phase !== "play" || paused || hammer} fits={fits} hint={hint}
              tapMode={hammer} onTap={onTap} onPlace={onPlace} onPick={() => sfx("pick", { gain: 0.4 })} onDrop={(ok) => { if (!ok) sfx("back", { gain: 0.35 }); }} />
            <AnimatePresence>{pops.map((p) => <motion.span key={p.id} className="sjw-pop left-1/2 top-[38%] text-[30px]" initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 1.2, 1], opacity: [0, 1, 1, 0], y: -20 }} transition={{ duration: 1.3 }}>{p.text}</motion.span>)}</AnimatePresence>
            {hammer && <p className="pointer-events-none absolute inset-x-0 top-1 text-center text-sm font-extrabold drop-shadow">🔨 Tap a block to smash it</p>}
          </div>
          {/* boosters */}
          <div className="flex items-center justify-center gap-3 px-3 pt-1 pb-[calc(env(safe-area-inset-bottom)+12px)]">
            <BoosterBtn k="hammer" icon="🔨" on={hammer} onClick={() => { if (phase === "play") setHammer((h) => !h); }} />
            <BoosterBtn k="shuffle" icon="🔀" onClick={doShuffle} />
            <BoosterBtn k="extra" icon="➕" onClick={doExtra} />
            <button type="button" aria-label="Hint" onClick={showHint} className="sjw-booster"><Lightbulb className="size-6 text-[#ffe45a]" /></button>
          </div>

          {/* the stage intro card */}
          <AnimatePresence>
            {phase === "intro" && !help && (
              <motion.div key="intro" className="absolute inset-0 z-30 grid place-items-center bg-[#0a0830]/45 p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={begin}>
                <motion.div className="sjw-panel w-full max-w-sm px-6 py-5 text-center" initial={{ scale: 0.7, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 1.1, opacity: 0 }} transition={{ type: "spring", damping: 13 }}>
                  <p className="text-xs font-extrabold tracking-widest uppercase opacity-70">{w.name}{def.boss ? " · Galaxy finale" : def.big ? " · Big stage" : ""}</p>
                  <p className="sjw-display mt-1 text-[34px] leading-tight">Level {stage}</p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2">{def.goals.map((g, k) => <GoalChip key={k} g={g} have={0} big />)}</div>
                  <p className="mt-3 text-sm font-bold opacity-80">in {def.moves} pieces</p>
                  <span className="sjw-btn sjw-cta mt-4 inline-flex items-center gap-2 px-8 py-3 text-lg"><Play className="size-5 fill-current" /> Go!</span>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      <AnimatePresence>
        {help && (
          <Sheet key="help" title="How to play" onClose={() => { useJewel.getState().sawHelp(); setHelp(false); }}>
            <ul className="grid gap-2 text-[15px]">
              <li>🧩 Drag pieces onto the board. Fill a whole <b>row or column</b> and it shatters.</li>
              <li>🎯 Finish every goal before you run out of <b>pieces</b>: ⭐ stars, 💎 jewel colours, ❄️ ice, 🧱 stones, 💣 bombs.</li>
              <li>❄️ Ice takes one clear per layer. 🧱 Stones need one clear per dot. 💣 Bombs tick down every piece — clear their line before they hit zero!</li>
              <li>🔨 Hammer smashes one block, 🔀 Shuffle deals a new tray, ➕ gives 5 more pieces. 💡 shows a good move.</li>
              <li>✨ Pieces you don&apos;t need burst into a Jewel Rush bonus.</li>
            </ul>
            <button type="button" className="sjw-btn sjw-cta mt-5 w-full py-3 text-lg" onClick={() => { useJewel.getState().sawHelp(); setHelp(false); }}>Let&apos;s play!</button>
          </Sheet>
        )}
        {phase === "lost" && screen === "game" && def && (
          <LostSheet key="lost" why={lostWhy} onExtra={doExtra} onShuffle={doShuffle} onRetry={() => start(def.stage)} onHome={leave} />
        )}
        {result && phase === "won" && <ClearSheet key={`clear-${result.stage}`} r={result} onNext={() => start(result.stage + 1)} onHome={leave} onRetry={() => start(result.stage)} />}
      </AnimatePresence>
      <span className="hidden" data-slug={slug} />
    </div>
  );
}

function GoalIcon({ g, size = 22 }: { g: Goal; size?: number }) {
  if (g.k === "color" || g.k === "stone") { const [m, l, d] = JEWELS[g.k === "color" ? g.c : STONE]; return <span aria-label={g.k === "color" ? JEWEL_NAMES[g.c] : "Stone"} style={{ width: size, height: size, borderRadius: 5, background: `linear-gradient(135deg,${l},${m} 55%,${d})`, boxShadow: "inset 0 2px 0 rgba(255,255,255,.5),inset 0 -2px 0 rgba(0,0,0,.25)" }} />; }
  const e = { star: "⭐", ice: "❄️", bomb: "💣", score: "✦" }[g.k];
  return <span style={{ fontSize: size * 0.9, lineHeight: 1 }}>{e}</span>;
}
function GoalChip({ g, have, big }: { g: Goal; have: number; big?: boolean }) {
  const done = have >= g.n, rest = Math.max(0, g.n - have);
  return (
    <motion.div className={`sjw-goal ${done ? "done" : ""}`} animate={done ? { scale: [1, 1.2, 1] } : {}} transition={{ duration: 0.4 }}>
      <GoalIcon g={g} size={big ? 28 : 22} />
      <b>{done ? "✓" : g.k === "score" ? rest.toLocaleString() : rest}</b>
    </motion.div>
  );
}
function BoosterBtn({ k, icon, on, onClick }: { k: Booster; icon: string; on?: boolean; onClick: () => void }) {
  const n = useJewel((s) => s.boosters[k] ?? 0);
  return (
    <button type="button" aria-label={k} onClick={onClick} className={`sjw-booster ${on ? "on" : ""}`}>
      {icon}<i>{n > 0 ? n : `💎${PRICE[k]}`}</i>
    </button>
  );
}

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <motion.div className="absolute inset-0 z-40 flex items-end justify-center bg-[#0a0830]/55 sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="sjw-panel max-h-[88%] w-full max-w-md overflow-y-auto !rounded-b-none p-5 pb-[calc(env(safe-area-inset-bottom)+20px)] sm:!rounded-b-[22px]" initial={{ y: 60 }} animate={{ y: 0 }} exit={{ y: 60 }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between"><h2 className="sjw-display text-2xl">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-white/10"><X className="size-5" /></button></div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function LostSheet({ why, onExtra, onShuffle, onRetry, onHome }: { why: "moves" | "room" | "boom"; onExtra: () => void; onShuffle: () => void; onRetry: () => void; onHome: () => void }) {
  const t = why === "boom" ? ["Boom!", "A bomb went off. Clear a bomb's row or column before its count hits zero."] : why === "room" ? ["No room!", "None of the pieces fit. Shuffle for a new tray, or try again."] : ["Out of pieces!", "So close — take 5 more pieces, or try again."];
  return (
    <motion.div className="absolute inset-0 z-40 grid place-items-center bg-[#0a0830]/55 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="sjw-panel w-full max-w-sm p-5 text-center" initial={{ scale: 0.8, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 15 }}>
        <p className="text-5xl">{why === "boom" ? "💥" : why === "room" ? "🧱" : "⏳"}</p>
        <h2 className="sjw-display mt-1 text-3xl">{t[0]}</h2>
        <p className="mt-1 text-sm font-bold opacity-80">{t[1]}</p>
        <div className="mt-4 grid gap-2">
          {why === "moves" && <button type="button" className="sjw-btn sjw-cta2 py-3 text-lg" onClick={onExtra}>➕ 5 more pieces</button>}
          {why === "room" && <button type="button" className="sjw-btn sjw-cta2 py-3 text-lg" onClick={onShuffle}>🔀 Shuffle the tray</button>}
          <button type="button" className="sjw-btn sjw-cta py-3 text-lg" onClick={onRetry}>Try again</button>
          <button type="button" className="sjw-btn sjw-soft py-2.5" onClick={onHome}>Home</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function ClearSheet({ r, onNext, onHome, onRetry }: { r: Result; onNext: () => void; onHome: () => void; onRetry: () => void }) {
  const [left, setLeft] = useState(r.worldDone ? 9 : 7);
  useEffect(() => { if (left <= 0) return; const t = setTimeout(() => { if (left === 1) onNext(); setLeft((x) => x - 1); }, 1000); return () => clearTimeout(t); }, [left, onNext]);
  const s = worldOf(r.stage), ns = worldOf(r.stage + 1);
  return (
    <motion.div className="absolute inset-0 z-40 grid place-items-center bg-[#0a0830]/55 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="sjw-panel w-full max-w-sm overflow-hidden text-center" initial={{ scale: 0.75, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: "spring", damping: 14 }}>
        <div className="px-5 pt-5 pb-4" style={{ background: `linear-gradient(140deg, ${s.sky[2]}, ${s.sky[1]} 60%, ${s.sky[0]})` }}>
          <div className="flex justify-center gap-1">{[0, 1, 2].map((i) => <motion.span key={i} initial={{ scale: 0, rotate: -50 }} animate={{ scale: i < r.stars ? (i === 1 ? 1.25 : 1) : 0.8, rotate: 0 }} transition={{ delay: 0.4 + i * 0.28, type: "spring" }}><Star className={`size-11 ${i < r.stars ? "fill-[#ffe45a] text-[#fff8c0]" : "fill-white/25 text-white/50"}`} /></motion.span>)}</div>
          <h2 className="sjw-display mt-1 text-3xl drop-shadow">{r.worldDone ? "Galaxy cleared!" : "Stage clear!"}</h2>
          <p className="mt-1 text-sm font-bold opacity-90">{r.worldDone ? `${s.name} done — next: ${ns.name}` : `${s.name} · ${((r.stage - 1) % STAGES_PER_WORLD) + 1} of ${STAGES_PER_WORLD}`}</p>
        </div>
        <div className="px-5 py-4">
          <p className="sjw-display text-4xl">{r.score.toLocaleString()}</p>
          <p className="text-xs font-bold opacity-70">best {r.best.toLocaleString()}</p>
          <p className="mt-2 text-sm font-extrabold">💎 +{r.gems} gems</p>
          <div className="mt-4 grid gap-2">
            <button type="button" className="sjw-btn sjw-cta flex items-center justify-center gap-2 py-3 text-lg" onClick={onNext}>Level {r.stage + 1}{left > 0 ? ` in ${left}` : ""} <ChevronRight className="size-5" /></button>
            <div className="grid grid-cols-2 gap-2"><button type="button" className="sjw-btn sjw-soft py-2.5" onClick={onRetry}>Replay</button><button type="button" className="sjw-btn sjw-soft py-2.5" onClick={onHome}>Home</button></div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

const TILE_COLS: [string, string, string][] = [JEWELS[1], JEWELS[2], JEWELS[3], JEWELS[4], JEWELS[5], JEWELS[6], JEWELS[7], JEWELS[1], JEWELS[3]].map(([m, l, d]) => [l, m, d]);
function Title() {
  const [hop, setHop] = useState(0);
  return (
    <div className="sjw-title" role="img" aria-label="Starjewel Blocks" onPointerDown={() => setHop((h) => h + 1)}>
      <div className="sjw-tiles">{[..."STARJEWEL"].map((ch, i) => <span key={`${i}-${hop}`} className="sjw-tile" style={{ ["--l" as string]: TILE_COLS[i][0], ["--m" as string]: TILE_COLS[i][1], ["--d" as string]: TILE_COLS[i][2], animationDelay: `${i * 0.06}s` }}>{ch}</span>)}</div>
      <div className="sjw-blocks" key={`b-${hop}`}>BLOCKS</div>
    </div>
  );
}

function Home({ ready, onPlay }: { ready: boolean; onPlay: (stage: number) => void }) {
  const save = useJewel();
  const stage = save.stage, w = worldOf(stage), wi = worldIndex(stage), remix = passOf(stage) > 0, at = (stage - 1) % STAGES_PER_WORLD;
  return (
    <div className="sjw-scroll">
      <div className="mx-auto max-w-3xl px-4 pt-[calc(max(env(safe-area-inset-top),14px)+58px)] pb-16">
        <div className="grid grid-cols-3 gap-2">
          {([[Play, String(stage), "Level"], [Star, String(save.totalStars), "Stars"], [Trophy, save.gems.toLocaleString(), "Gems"]] as const).map(([Icon, v, k]) => (
            <div key={k} className="sjw-panel flex items-center gap-2 !rounded-[16px] px-3 py-2.5"><Icon className="size-6 shrink-0 text-[#ffe45a]" /><span className="min-w-0"><span className="sjw-display block truncate text-lg leading-none">{ready ? v : "–"}</span><span className="text-[10px] font-extrabold tracking-wider uppercase opacity-70">{k}</span></span></div>
          ))}
        </div>
        <h1 className="sr-only">Starjewel Blocks — jewel block puzzle with goals</h1>
        <Title />
        <p className="mx-auto max-w-lg text-center text-[14px] leading-snug font-bold opacity-90">Drag jewel blocks onto the board, shatter full rows and columns, and finish every goal — stars, jewel colours, ice, stones and ticking bombs — before your pieces run out.</p>
        <div className="sjw-panel relative mt-4 overflow-hidden p-5">
          <p className="text-xs font-extrabold tracking-widest uppercase opacity-75">🌌 {w.name}{remix ? " · Remix" : ""}</p>
          <p className="sjw-display mt-1 text-5xl leading-none">Level {stage}</p>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{ width: `${(at / STAGES_PER_WORLD) * 100}%`, background: `linear-gradient(90deg,#ffe45a,${w.accent})` }} /></div>
          <p className="mt-1 text-[11px] font-bold opacity-70">{at} of {STAGES_PER_WORLD} stages in this galaxy{(stage % 10 === 0) ? " · big stage next!" : ""}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => onPlay(stage)} className="sjw-btn sjw-cta inline-flex items-center gap-2 px-9 py-3.5 text-2xl"><Play className="size-6 fill-current" /> Play</button>
            <span className="ml-auto flex gap-2 text-sm font-extrabold">{(["hammer", "shuffle", "extra"] as const).map((k) => <span key={k} className="sjw-chip">{k === "hammer" ? "🔨" : k === "shuffle" ? "🔀" : "➕"} {save.boosters[k] ?? 0}</span>)}</span>
          </div>
        </div>
        <div className="mt-6 flex items-end justify-between"><h2 className="sjw-display text-[20px] leading-none">The galaxies</h2><span className="text-xs font-bold opacity-75">{STAGES_PER_WORLD} stages each · never ending</span></div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WORLDS.map((s, i) => {
            const done = remix || Math.floor((stage - 1) / STAGES_PER_WORLD) > i, now = i === wi;
            return (
              <div key={s.id} className={`relative overflow-hidden rounded-2xl border-2 p-3 shadow-md ${done || now ? "" : "opacity-55"}`} style={{ borderColor: now ? "#ffe45a" : "rgba(255,255,255,.25)", background: `radial-gradient(90% 70% at 70% 20%, ${s.sky[2]}, ${s.sky[1]} 45%, ${s.sky[0]})` }}>
                <span className="absolute top-2 right-2 h-3 w-3 rotate-45 rounded-[3px]" style={{ background: s.accent, boxShadow: `0 0 10px ${s.accent}` }} />
                <p className="text-[13px] font-extrabold">{s.name}</p>
                <p className="mt-5 text-[11px] font-bold opacity-85">{now ? `stage ${at + 1} of ${STAGES_PER_WORLD}` : done ? "★ cleared" : `from level ${i * STAGES_PER_WORLD + 1}`}</p>
              </div>
            );
          })}
        </div>
        <div className="sjw-panel mt-6 grid gap-1.5 p-4 text-[14px]">
          <p className="sjw-display text-base">How it works</p>
          <p>🧩 Drag pieces onto the 8×8 board — full rows and columns shatter. Pieces never rotate.</p>
          <p>🎯 Every stage has goals and a set number of pieces. Leftover pieces burst into a Jewel Rush bonus.</p>
          <p>📈 It gets harder every stage: busier boards, thicker ice, tougher stones, faster bombs, more colours and fewer spare pieces.</p>
          <p>🌌 {DESIGNED} designed stages across twenty galaxies, a big stage every ten, a finale every fifty — then endless remixes. Every stage is played by a bot first, so each one can be won.</p>
        </div>
        <p className="mt-6 text-center text-[11px] font-bold opacity-60">Progress is saved on this device.</p>
      </div>
    </div>
  );
}
