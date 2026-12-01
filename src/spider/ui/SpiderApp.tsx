"use client";
// Silkweb Spider Solitaire — classic Spider (1, 2 or 4 suits) and Spiderette, with every rule option (mixed-suit runs,
// dealing onto empty columns), unlimited undo and smart hints. Every level and every "winnable deal" is a deal the
// solver has won. 1200 named levels across twelve rooms (then endless remixes), a daily deal, stats per mode,
// challenges with coins and card backs.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3, BookOpen, CalendarDays, Check, ChevronRight, Lock, Medal, Palette, Play, RotateCcw, Settings2, Sparkles, Swords, Trophy, X } from "lucide-react";
import { CoinIcon } from "@/components/brand/CoinPill";
import { usePlayer } from "@/components/player/PlayerContext";
import { useProfile, today } from "@/lib/store";
import { audio } from "@/lib/audio";
import { cdn } from "@/lib/cdn";
import { NEXT } from "@/lib/preload";
import { track as analytics } from "@/lib/analytics";
import { DEFAULT_RULES, deal, type Game, type Rules, type Suits, type Variant } from "../rules";
import { DESIGNED, PER_ROOM, ROOMS, bankList, dailyOf, levelOf, modeKey, transformSteps, winnableDeal, type Bank, type Level } from "../levels";
import { decodeSteps, type Step } from "../solver";
import { freshMode, useSpider, useSpiderHydrated, type ModeStats, type SavedGame, type Track } from "../save";
import { LOBBY, SPIDER_SFX, TABLE_TRACKS, UI_SOUNDS, play, sfxName, trackName } from "../sound";
import Board, { type BoardMeta, type WinInfo } from "./Board";
import { BACKS, CardBack, CardDefs, CardFace } from "./CardArt";
import { SPIDER_CSS } from "./styles";

const SUITS: Suits[] = [1, 2, 4];
const SUIT_WORD: Record<Suits, string> = { 1: "1 suit", 2: "2 suits", 4: "4 suits" };
const modeName = (r: Pick<Rules, "variant" | "suits">) => `${r.variant === "spider" ? "Spider" : "Spiderette"} · ${SUIT_WORD[r.suits]}`;
const quickCoins = (r: Rules) => Math.round(({ 1: 15, 2: 30, 4: 60 } as const)[r.suits] * (r.variant === "spiderette" ? 0.8 : 1));
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

interface Challenge { id: string; text: string; coins: number; done: (st: Record<string, ModeStats>, cleared: number, days: number) => boolean }
const total = (st: Record<string, ModeStats>, f: (m: ModeStats) => number) => Object.values(st).reduce((a, m) => a + f(m), 0);
const CHALLENGES: Challenge[] = [
  { id: "w1", text: "Win your first game", coins: 50, done: (s) => total(s, (m) => m.won) >= 1 },
  { id: "w2", text: "Win with two suits", coins: 100, done: (s) => (s["spider-2"]?.won ?? 0) + (s["spiderette-2"]?.won ?? 0) >= 1 },
  { id: "ette", text: "Win a game of Spiderette", coins: 100, done: (s) => total({ a: s["spiderette-1"] ?? freshMode(), b: s["spiderette-2"] ?? freshMode(), c: s["spiderette-4"] ?? freshMode() }, (m) => m.won) >= 1 },
  { id: "w4", text: "Win with four suits", coins: 300, done: (s) => (s["spider-4"]?.won ?? 0) + (s["spiderette-4"]?.won ?? 0) >= 1 },
  { id: "w10", text: "Win 10 games", coins: 150, done: (s) => total(s, (m) => m.won) >= 10 },
  { id: "streak3", text: "Win 3 games in a row", coins: 150, done: (s) => Object.values(s).some((m) => m.bestStreak >= 3) },
  { id: "runs100", text: "Complete 100 runs", coins: 200, done: (s) => total(s, (m) => m.runs) >= 100 },
  { id: "fast", text: "Win a game in under 5 minutes", coins: 150, done: (s) => Object.values(s).some((m) => m.bestTime > 0 && m.bestTime < 300) },
  { id: "daily7", text: "Win 7 daily deals", coins: 250, done: (_s, _c, d) => d >= 7 },
  { id: "w50", text: "Win 50 games", coins: 500, done: (s) => total(s, (m) => m.won) >= 50 },
  { id: "w4x10", text: "Win 10 games with four suits", coins: 800, done: (s) => (s["spider-4"]?.won ?? 0) >= 10 },
  ...ROOMS.map((r, i) => ({ id: `room-${r.id}`, text: `Clear the ${r.name}`, coins: 250 + i * 50, done: (_s: Record<string, ModeStats>, c: number) => c >= (i + 1) * PER_ROOM })),
];

function missionMet(lv: Level, g: Game, t: Track): boolean {
  const m = lv.mission;
  switch (m.id) {
    case "moves": return g.moves <= m.target;
    case "noundo": return t.undos === 0;
    case "nohint": return t.hints === 0;
    case "time": return t.seconds <= m.target;
    case "score": return g.score >= m.target;
  }
}

interface Result { saved: SavedGame; win: WinInfo; coins: number; mission: boolean | null; missionCoins: number; next: Level | null; level: Level | null }
type Sheet = "" | "quick" | "rooms" | "stats" | "challenges" | "backs" | "rules" | "settings";

export default function SpiderApp({ slug }: { slug: string; title: string }) {
  const ready = useSpiderHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const back = useSpider((s) => s.back), highlight = useSpider((s) => s.highlight), autoTap = useSpider((s) => s.autoTap), timerOn = useSpider((s) => s.timer);
  const [bank, setBank] = useState<Bank>({});
  const [bankReady, setBankReady] = useState(false);
  const [screen, setScreen] = useState<"home" | "table" | "result">("home");
  const [active, setActive] = useState<SavedGame | null>(null);
  const [sol, setSol] = useState<Step[] | null>(null);
  const [sheet, setSheet] = useState<Sheet>("");
  const [result, setResult] = useState<Result | null>(null);
  const [banner, setBanner] = useState("");
  const [boardKey, setBoardKey] = useState(0);

  // ---------------------------------------------------------------- boot: sounds, music, the deal bank
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.4, "Spinning the web");
    void audio.preload(UI_SOUNDS.map(sfxName), [LOBBY]);
    void audio.playMusic(LOBBY);
    void audio.preload(SPIDER_SFX.map(sfxName), [], undefined, NEXT);
    audio.warmMusic([trackName(TABLE_TRACKS[0]), trackName(TABLE_TRACKS[1])]);
    let live = true;
    const done = (b: Bank) => { if (live) { setBank(b); setBankReady(true); } };
    const t = setTimeout(() => done({}), 6000); // never hold the lobby up: without the bank, deals are random
    fetch(cdn("/games/silkweb-spider-solitaire/deals.json")).then((r) => (r.ok ? r.json() : {})).then((b: Bank) => { clearTimeout(t); done(b); }).catch(() => { clearTimeout(t); done({}); });
    return () => { live = false; clearTimeout(t); };
  }, []);
  useEffect(() => { if (ready && bankReady) setLoading(null); }, [ready, bankReady, setLoading]);
  useEffect(() => { setInRound(screen === "table"); setImmersive(screen === "table"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(""), 2600); return () => clearTimeout(t); }, [banner]);
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("mode");
    const suits = want === "easy" ? 1 : want === "medium" ? 2 : want === "hard" ? 4 : 0;
    if (suits) { useSpider.getState().setQuick({ ...useSpider.getState().quick, suits: suits as Suits }); setSheet("quick"); } // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  // ---------------------------------------------------------------- games
  const open = useCallback((s: SavedGame, steps: Step[] | null, announce?: string, fresh = true) => {
    const st = useSpider.getState();
    if (fresh) {
      // leaving an unfinished game ends its mode's winning streak
      const was = st.current;
      if (was && was !== s && was.game.moves > 0) st.record(modeKey(was.game.rules), (m) => ({ ...m, streak: 0 }));
      st.record(modeKey(s.game.rules), (m) => ({ ...m, played: m.played + 1 }));
    }
    st.save(s);
    setActive(s); setSol(steps); setResult(null); setSheet(""); setBoardKey((k) => k + 1);
    setScreen("table");
    if (announce) setBanner(announce);
    play("shuffle", { gain: 0.5 });
    analytics("spider_start", { kind: s.kind, level: s.level, mode: modeKey(s.game.rules) });
  }, []);
  const solutionFor = useCallback((r: Rules, pick: number, v: number): Step[] | null => {
    const list = bankList(bank, modeKey(r));
    if (!list.length) return null;
    const d = list[((pick % list.length) + list.length) % list.length] as { s: number; n: number; p?: string };
    return d.p ? transformSteps(deal(r, d.s), v, decodeSteps(d.p)) : null;
  }, [bank]);
  const playLevel = useCallback((n: number) => {
    const lv = levelOf(n, bank);
    const { game, par } = winnableDeal(lv.rules, bank, lv.pick, lv.v);
    open({ kind: "level", level: n, day: "", game, start: game, history: [], track: { undos: 0, hints: 0, seconds: 0 }, par }, solutionFor(lv.rules, lv.pick, lv.v), `Level ${n} · ${lv.name}`);
  }, [bank, open, solutionFor]);
  const playQuick = useCallback(() => {
    const st = useSpider.getState();
    const r = st.quick;
    const pick = Math.floor(Math.random() * 1e6), v = 1 + Math.floor(Math.random() * 1e6);
    const w = st.winnable && bankList(bank, modeKey(r)).length;
    const { game, par } = w ? winnableDeal(r, bank, pick, v) : { game: deal(r, (Math.random() * 2 ** 31) | 0), par: null };
    const g0 = { ...game, rules: { ...r } };
    open({ kind: "quick", level: 0, day: "", game: g0, start: g0, history: [], track: { undos: 0, hints: 0, seconds: 0 }, par }, w ? solutionFor(r, pick, v) : null, modeName(r));
  }, [bank, open, solutionFor]);
  const playDaily = useCallback(() => {
    const day = today(), d = dailyOf(day, bank);
    const { game, par } = winnableDeal(d.rules, bank, d.pick, d.v);
    open({ kind: "daily", level: 0, day, game, start: game, history: [], track: { undos: 0, hints: 0, seconds: 0 }, par }, solutionFor(d.rules, d.pick, d.v), `Daily deal · ${day}`);
  }, [bank, open, solutionFor]);
  const toLobby = useCallback(() => { setScreen("home"); setActive(null); setResult(null); void audio.playMusic(LOBBY, 1); }, []);
  const restart = useCallback(() => {
    const s = useSpider.getState().current ?? active; if (!s?.start) return;
    // the same deal from the start
    open({ ...s, game: s.start, history: [], track: { undos: 0, hints: 0, seconds: 0 } }, sol, "Restarted", false);
  }, [active, open, sol]);
  const newGame = useCallback(() => {
    const s = active; if (!s) return;
    if (s.kind === "level") playLevel(s.level); else if (s.kind === "daily") playDaily(); else playQuick();
  }, [active, playLevel, playDaily, playQuick]);
  useEffect(() => {
    if (screen !== "table") { setMenu([]); return; }
    setMenu([{ id: "restart", label: "Restart this deal", icon: "↻", onSelect: restart }, { id: "new", label: "New game", icon: "✦", onSelect: newGame }, { id: "lobby", label: "Main menu", icon: "♠", onSelect: toLobby }]);
  }, [screen, setMenu, restart, newGame, toLobby]);

  const onSave = useCallback((s: SavedGame) => useSpider.getState().save(s), []);
  const onWin = useCallback((w: WinInfo) => {
    const s = useSpider.getState().current ?? active;
    if (!s) return;
    const st = useSpider.getState();
    const key = modeKey(w.game.rules);
    st.record(key, (m) => {
      const streak = m.streak + 1;
      return { ...m, won: m.won + 1, streak, bestStreak: Math.max(m.bestStreak, streak), runs: m.runs + w.game.done.length,
        bestScore: Math.max(m.bestScore, w.game.score), fewestMoves: m.fewestMoves ? Math.min(m.fewestMoves, w.game.moves) : w.game.moves,
        bestTime: m.bestTime ? Math.min(m.bestTime, w.track.seconds) : w.track.seconds };
    });
    let coins = 0, mission: boolean | null = null, missionCoins = 0, next: Level | null = null, level: Level | null = null;
    if (s.kind === "level") {
      const lv = levelOf(s.level, bank);
      level = lv;
      mission = missionMet(lv, w.game, w.track);
      coins = lv.coins; if (mission) missionCoins = lv.mission.coins;
      st.clearLevel(s.level);
      next = levelOf(s.level + 1, bank);
    } else if (s.kind === "daily") { coins = 60; st.wonDaily(s.day); }
    else coins = quickCoins(w.game.rules);
    useProfile.getState().earnCoins(coins + missionCoins);
    st.save(null);
    setResult({ saved: s, win: w, coins, mission, missionCoins, next, level });
    setScreen("result");
    play("coin", { gain: 0.5, delay: 0.6 });
    void audio.playMusic(LOBBY, 1.5);
    analytics("spider_win", { kind: s.kind, level: s.level, mode: key, moves: w.game.moves });
  }, [active, bank]);

  // dev-only hooks for QA and the card clip recorder
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __spider?: unknown }).__spider = {
      start: (n = 1) => playLevel(n), quick: () => playQuick(), daily: () => playDaily(), screen: () => screen, state: () => useSpider.getState().current, bank: () => bank,
      rules: (r: Partial<Rules>) => useSpider.getState().setQuick({ ...useSpider.getState().quick, ...r }),
    };
  }, [playLevel, playQuick, playDaily, screen, bank]);

  const meta = useMemo((): BoardMeta | null => {
    if (!active) return null;
    if (active.kind === "level") {
      const lv = levelOf(active.level, bank);
      return { title: `Level ${active.level} · ${lv.name}`, sub: lv.room.name, felt: lv.room.felt, accent: lv.room.accent, music: lv.room.music, mission: lv.mission.text };
    }
    const room = ROOMS[active.kind === "daily" ? 2 : 0];
    return { title: active.kind === "daily" ? `Daily deal · ${active.day}` : "Quick game", sub: "", felt: room.felt, accent: room.accent, music: room.music, mission: null };
  }, [active, bank]);

  return (
    <div className="spi-root">
      <style>{SPIDER_CSS}{`.spi-felt{--sheen:url("${cdn("/games/silkweb-spider-solitaire/sheen.webp")}")}`}</style>
      <CardDefs />
      {screen === "home" && <Lobby ready={ready && bankReady} bank={bank} onLevel={playLevel} onResume={(s) => open(s, null, undefined, false)} onQuick={() => { play("click", { gain: 0.4 }); setSheet("quick"); }} onDaily={playDaily} onSheet={(x) => { play("click", { gain: 0.4 }); setSheet(x); }} />}
      {screen === "table" && active && meta && (
        <Board key={boardKey} saved={active} meta={meta} back={back} highlight={highlight} autoTap={autoTap} timerOn={timerOn} paused={paused} onSave={onSave} onWin={onWin} onNew={newGame} sol={sol} />
      )}
      {screen === "result" && result && <ResultScreen r={result} onNext={() => result.next && playLevel(result.next.n)} onAgain={() => { if (result.saved.kind === "quick") playQuick(); else if (result.saved.kind === "daily") toLobby(); else playLevel(result.saved.level); }} onHome={toLobby} />}
      <AnimatePresence>
        {sheet === "quick" && <QuickSheet key="q" bank={bank} onClose={() => setSheet("")} onPlay={() => { setSheet(""); playQuick(); }} />}
        {sheet === "rooms" && <RoomsSheet key="r" onClose={() => setSheet("")} onPlay={(n) => { setSheet(""); playLevel(n); }} />}
        {sheet === "stats" && <StatsSheet key="s" onClose={() => setSheet("")} />}
        {sheet === "challenges" && <ChallengesSheet key="c" onClose={() => setSheet("")} />}
        {sheet === "backs" && <BacksSheet key="b" onClose={() => setSheet("")} />}
        {sheet === "rules" && <RulesSheet key="u" onClose={() => setSheet("")} />}
        {sheet === "settings" && <SettingsSheet key="t" onClose={() => setSheet("")} />}
        {banner && <motion.div key={banner} className="spi-banner" style={{ x: "-50%", y: "-50%" }} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>{banner}</motion.div>}
      </AnimatePresence>
      <span className="hidden" data-slug={slug} />
    </div>
  );
}

// ---------------------------------------------------------------- lobby
function Lobby({ ready, bank, onLevel, onResume, onQuick, onDaily, onSheet }: { ready: boolean; bank: Bank; onLevel: (n: number) => void; onResume: (s: SavedGame) => void; onQuick: () => void; onDaily: () => void; onSheet: (s: Sheet) => void }) {
  const sp = useSpider();
  const coins = useProfile((s) => s.coins);
  const n = sp.level, lv = levelOf(n, bank), cur = sp.current;
  const inRoom = n > DESIGNED ? 0 : ((n - 1) % PER_ROOM) + 1;
  const day = today(), dailyDone = !!sp.daily[day];
  const claimable = CHALLENGES.filter((c) => !sp.claimed.includes(c.id) && c.done(sp.stats, sp.cleared, Object.keys(sp.daily).length)).length;
  const wins = total(sp.stats, (m) => m.won);
  return (
    <div className="spi-scroll" style={{ ["--f1" as string]: lv.room.felt[0], ["--f2" as string]: lv.room.felt[1] }}>
      <div className="spi-wrap">
        <h1 className="sr-only">Silkweb Spider Solitaire — play Spider Solitaire online with 1, 2 or 4 suits</h1>
        <div className="spi-hero">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="spi-logo text-[clamp(38px,8.5vw,68px)]"><small>Silkweb</small>Spider<br />Solitaire</p>
              <p className="mt-2 max-w-md text-[14px] leading-snug opacity-85">Build King-to-Ace runs, clear the web, and climb 1200 levels — every deal proven winnable.</p>
            </div>
            <div className="flex items-end pb-1" aria-hidden>
              {[13, 12, 11, 10, 9].map((r, i) => <span key={r} style={{ transform: `translateY(${i * 9}px)`, marginLeft: i ? -26 : 0 }} className="spi-mini"><span style={{ display: "block", width: 46, height: 64 }}><CardFace c={(1 << 4) | r} /></span></span>)}
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-[1.3fr_1fr]">
            <div className="spi-glass p-4">
              <p className="spi-kicker">{n > DESIGNED ? "Endless remix levels" : `${lv.room.name} · level ${inRoom} of ${PER_ROOM}`}</p>
              <p className="spi-h2 mt-1 leading-tight">Level {n} · {lv.name}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                <span className="spi-chip">{modeName(lv.rules)}</span>
                <span className="spi-chip"><Check className="size-3" /> Winnable deal</span>
                <span className="spi-chip"><CoinIcon size={13} /> {lv.coins}</span>
              </div>
              <p className="mt-2 text-[13px] opacity-85"><Medal className="mr-1 inline size-4 text-[#ffe9a8]" />Bonus: {lv.mission.text} (+{lv.mission.coins})</p>
              <div className="mt-3 spi-prog"><b style={{ width: `${n > DESIGNED ? 100 : ((inRoom - 1) / PER_ROOM) * 100}%` }} /></div>
              <div className="mt-4 flex flex-wrap gap-2">
                {cur ? (
                  <>
                    <button type="button" className="spi-btn spi-btn-main" disabled={!ready} onClick={() => onResume(cur)}><Play className="size-4 fill-current" /> Continue</button>
                    <button type="button" className="spi-btn" disabled={!ready} onClick={() => { useSpider.getState().save(null); onLevel(n); }}><RotateCcw className="size-4" /> Level {n}</button>
                  </>
                ) : <button type="button" className="spi-btn spi-btn-main !px-7 !text-lg" disabled={!ready} onClick={() => onLevel(n)}><Play className="size-5 fill-current" /> Play level {n}</button>}
              </div>
              {cur && <p className="mt-2 text-[12px] opacity-70">In progress: {cur.kind === "level" ? `Level ${cur.level}` : cur.kind === "daily" ? "Daily deal" : "Quick game"} · {modeName(cur.game.rules)} · {cur.game.done.length} runs done</p>}
            </div>
            <div className="grid gap-3">
              <button type="button" className="spi-tile" onClick={onQuick}>
                <span className="spi-kicker"><Swords className="mr-1 inline size-4" />Quick game</span>
                <span className="text-[13px] opacity-85">1, 2 or 4 suits · Spider or Spiderette · winnable deals · mixed runs or relaxed dealing.</span>
                <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[#9fd3ff]">Set up a game <ChevronRight className="size-4" /></span>
              </button>
              <button type="button" className="spi-tile" onClick={() => ready && onDaily()}>
                <span className="spi-kicker"><CalendarDays className="mr-1 inline size-4" />Daily deal</span>
                <span className="text-[13px] opacity-85">{dailyDone ? "Won today — come back tomorrow for a new one." : "Today's two-suit deal, the same for everyone."}</span>
                <span className="inline-flex items-center gap-1 text-[13px] font-bold text-[#9fd3ff]">{dailyDone ? "Play it again" : "Play today's deal"} <ChevronRight className="size-4" /></span>
              </button>
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Tile icon={Sparkles} title="Levels" text={`${Math.min(12, Math.floor((Math.min(n, DESIGNED) - 1) / PER_ROOM) + 1)} of 12 rooms open`} onClick={() => onSheet("rooms")} />
          <Tile icon={Trophy} title="Challenges" text={claimable ? `${claimable} reward${claimable > 1 ? "s" : ""} to claim` : `${sp.claimed.length} of ${CHALLENGES.length} done`} hot={claimable > 0} onClick={() => onSheet("challenges")} />
          <Tile icon={BarChart3} title="Stats" text={`${wins} wins`} onClick={() => onSheet("stats")} />
          <Tile icon={Palette} title="Card backs" text={`${sp.backs.length} of ${BACKS.length} owned`} onClick={() => onSheet("backs")} />
          <Tile icon={BookOpen} title="Rules" text="How Spider is played" onClick={() => onSheet("rules")} />
          <Tile icon={Settings2} title="Settings" text="Highlights, tap to move, timer" onClick={() => onSheet("settings")} />
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[12px] opacity-60"><CoinIcon size={16} /> {coins.toLocaleString()} coins · progress is saved on this device</p>
      </div>
    </div>
  );
}

function Tile({ icon: Icon, title, text, onClick, hot }: { icon: typeof Trophy; title: string; text: string; onClick: () => void; hot?: boolean }) {
  return (
    <button type="button" className="spi-tile relative" onClick={onClick}>
      <Icon className="size-6 text-[#9fd3ff]" />
      <span className="text-[16px] font-bold">{title}</span>
      <span className="text-[12px] opacity-75">{text}</span>
      {hot && <span className="absolute top-3 right-3 size-3 rounded-full bg-[#ff6b5e] shadow-[0_0_10px_#ff6b5e]" />}
    </button>
  );
}

function Sheet({ title, kicker, children, onClose, wide }: { title: string; kicker?: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <motion.div className="spi-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="spi-sheet" style={wide ? { width: "min(760px,100%)" } : undefined} initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()}>
        <div className="spi-sheet-head"><span>{kicker && <small>{kicker}</small>}<b>{title}</b></span><button type="button" className="spi-x" onClick={() => { play("click", { gain: 0.35 }); onClose(); }} aria-label="Close"><X className="size-5" /></button></div>
        <div className="spi-body">{children}</div>
      </motion.div>
    </motion.div>
  );
}
function Seg<T extends string | number | boolean>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="spi-seg">{options.map(([v, l]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => { play("select", { gain: 0.3 }); onChange(v); }}>{l}</button>)}</div>;
}
function Row({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return <div className="grid gap-1.5"><span className="spi-kicker">{label}</span>{children}{note && <span className="text-[12px] opacity-70">{note}</span>}</div>;
}

function QuickSheet({ bank, onClose, onPlay }: { bank: Bank; onClose: () => void; onPlay: () => void }) {
  const q = useSpider((s) => s.quick), winnable = useSpider((s) => s.winnable);
  const set = (p: Partial<Rules>) => useSpider.getState().setQuick({ ...q, ...p });
  const has = bankList(bank, modeKey(q)).length > 0;
  return (
    <Sheet title="Quick game" kicker="Set up a deal" onClose={onClose}>
      <div className="grid gap-4 text-[14px]">
        <Row label="Suits" note={q.suits === 1 ? "Easy: every card is a spade." : q.suits === 2 ? "Medium: spades and hearts." : "Hard: all four suits."}><Seg value={q.suits} options={SUITS.map((s) => [s, SUIT_WORD[s]])} onChange={(v) => set({ suits: v })} /></Row>
        <Row label="Game" note={q.variant === "spider" ? "Two decks, ten columns, five deals, eight runs." : "One deck, seven columns dealt like Klondike, four runs."}><Seg value={q.variant} options={[["spider", "Spider"], ["spiderette", "Spiderette"]] as [Variant, string][]} onChange={(v) => set({ variant: v })} /></Row>
        <Row label="Deals" note={winnable ? (has ? "Every deal has been solved — it can be won." : "No proven deals for this mode yet: a random deal.") : "Any shuffle — some can't be won."}><Seg value={winnable} options={[[true, "Winnable only"], [false, "Random"]]} onChange={(v) => useSpider.getState().setWinnable(v)} /></Row>
        <Row label="Completing runs" note="Classic: a King-to-Ace run must be one suit. Mixed: any suits complete a run."><Seg value={q.mixed} options={[[false, "One suit (classic)"], [true, "Mixed suits"]]} onChange={(v) => set({ mixed: v })} /></Row>
        <Row label="Dealing" note="Classic: every column needs a card before you deal. Relaxed: deal any time."><Seg value={q.emptyDeal} options={[[false, "Classic"], [true, "Relaxed"]]} onChange={(v) => set({ emptyDeal: v })} /></Row>
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="spi-btn" onClick={() => useSpider.getState().setQuick({ ...DEFAULT_RULES })}>Classic rules</button>
          <button type="button" className="spi-btn spi-btn-main" onClick={onPlay}><Play className="size-4 fill-current" /> Deal · <CoinIcon size={16} />{quickCoins(q)}</button>
        </div>
      </div>
    </Sheet>
  );
}

function RoomsSheet({ onClose, onPlay }: { onClose: () => void; onPlay: (n: number) => void }) {
  const sp = useSpider();
  const cur = Math.min(ROOMS.length - 1, Math.floor((Math.min(sp.level, DESIGNED) - 1) / PER_ROOM));
  return (
    <Sheet title="The rooms" kicker="1200 levels · then endless remixes" onClose={onClose} wide>
      <div className="grid gap-2 sm:grid-cols-2">
        {ROOMS.map((r, i) => {
          const open = i <= cur, done = sp.cleared >= (i + 1) * PER_ROOM;
          const at = Math.max(0, Math.min(PER_ROOM, sp.cleared - i * PER_ROOM));
          const mode = i === 0 ? "1 suit" : i === 1 ? "1 suit · Spiderette" : i < 6 ? "1–2 suits" : "2–4 suits";
          return (
            <div key={r.id} className={`rounded-2xl border p-3 ${open ? "" : "opacity-55"}`} style={{ borderColor: `${r.accent}55`, background: `radial-gradient(ellipse 90% 120% at 20% 0%, ${r.felt[0]}, ${r.felt[1]})` }}>
              <div className="flex items-start justify-between gap-2">
                <div><p className="spi-serif text-[17px] font-bold" style={{ color: r.accent }}>{r.name}</p><p className="text-[12px] opacity-80">{mode}</p></div>
                {done ? <Check className="size-5 text-[#9fe0c8]" /> : open ? null : <Lock className="size-4" />}
              </div>
              <div className="mt-2 spi-prog"><b style={{ width: `${at}%` }} /></div>
              <div className="mt-2 flex items-center justify-between text-[12px]">
                <span>{at} / {PER_ROOM} levels</span>
                {open && !done && i === cur && <button type="button" className="spi-btn spi-btn-main !min-h-8 !px-3 !text-[13px]" onClick={() => onPlay(sp.level)}>Level {sp.level}</button>}
              </div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function StatsSheet({ onClose }: { onClose: () => void }) {
  const stats = useSpider((s) => s.stats);
  const rows = (["spider-1", "spider-2", "spider-4", "spiderette-1", "spiderette-2", "spiderette-4"] as const).map((k) => [k, { ...freshMode(), ...(stats[k] ?? {}) }] as const);
  return (
    <Sheet title="Your stats" kicker="On this device" onClose={onClose} wide>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]" style={{ borderCollapse: "collapse" }}>
          <thead><tr className="text-[10px] tracking-wider uppercase opacity-70"><th className="p-1.5 text-left">Mode</th><th>Played</th><th>Won</th><th>Win %</th><th>Best score</th><th>Fewest moves</th><th>Best time</th><th>Streak</th></tr></thead>
          <tbody>
            {rows.map(([k, m]) => {
              const [v, s] = k.split("-");
              return (
                <tr key={k} className="border-t border-white/10 text-center">
                  <td className="p-1.5 text-left">{modeName({ variant: v as Variant, suits: Number(s) as Suits })}</td>
                  <td>{m.played}</td><td>{m.won}</td><td>{m.played ? `${Math.round((m.won / m.played) * 100)}%` : "–"}</td>
                  <td>{m.bestScore || "–"}</td><td>{m.fewestMoves || "–"}</td><td>{m.bestTime ? fmt(m.bestTime) : "–"}</td><td>{m.streak} (best {m.bestStreak})</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Sheet>
  );
}

function ChallengesSheet({ onClose }: { onClose: () => void }) {
  const sp = useSpider();
  const days = Object.keys(sp.daily).length;
  return (
    <Sheet title="Challenges" kicker="Earn coins" onClose={onClose}>
      <div className="grid gap-2">
        {CHALLENGES.map((c) => {
          const claimed = sp.claimed.includes(c.id), done = c.done(sp.stats, sp.cleared, days);
          return (
            <div key={c.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.04] px-3 py-2">
              <Trophy className={`size-5 shrink-0 ${done ? "text-[#ffe9a8]" : "opacity-40"}`} />
              <p className="min-w-0 flex-1 text-[14px] font-semibold">{c.text}</p>
              {claimed ? <span className="spi-chip"><Check className="size-3" /> Done</span>
                : done ? <button type="button" className="spi-btn spi-btn-main !min-h-9 !px-3 !text-[13px]" onClick={() => { useSpider.getState().claim(c.id); useProfile.getState().earnCoins(c.coins); play("coin", { gain: 0.6 }); }}><CoinIcon size={15} />+{c.coins}</button>
                : <span className="inline-flex items-center gap-1 text-[12px] opacity-70"><CoinIcon size={14} />{c.coins}</span>}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function BacksSheet({ onClose }: { onClose: () => void }) {
  const sp = useSpider();
  const coins = useProfile((s) => s.coins);
  return (
    <Sheet title="Card backs" kicker={`${coins.toLocaleString()} coins`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {BACKS.map((b) => {
          const own = sp.backs.includes(b.id), on = sp.back === b.id;
          return (
            <div key={b.id} className={`flex flex-col items-center gap-2 rounded-2xl border p-3 ${on ? "border-[#9fd3ff]" : "border-white/10"}`}>
              <span className="spi-mini" style={{ width: 70, height: 98 }}><CardBack back={b.id} /></span>
              <p className="text-center text-[13px] font-semibold">{b.name}</p>
              {own ? <button type="button" className={`spi-btn !min-h-9 !px-3 !text-[13px] ${on ? "spi-btn-main" : ""}`} onClick={() => { useSpider.getState().equip(b.id); play("select", { gain: 0.35 }); }}>{on ? "In use" : "Use"}</button>
                : <button type="button" className="spi-btn !min-h-9 !px-3 !text-[13px]" onClick={() => { if (useProfile.getState().spendCoins(b.price)) { useSpider.getState().own(b.id); useSpider.getState().equip(b.id); play("coin", { gain: 0.6 }); } else play("deny", { gain: 0.4 }); }}><CoinIcon size={15} />{b.price}</button>}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function SettingsSheet({ onClose }: { onClose: () => void }) {
  const sp = useSpider();
  return (
    <Sheet title="Settings" onClose={onClose}>
      <div className="grid gap-4">
        <Row label="Highlight movable cards"><Seg value={sp.highlight} options={[[true, "On"], [false, "Off"]]} onChange={(v) => sp.set({ highlight: v })} /></Row>
        <Row label="Tap a card" note="It moves to the best place by itself (drag works either way)."><Seg value={sp.autoTap} options={[[true, "Moves it"], [false, "Does nothing"]]} onChange={(v) => sp.set({ autoTap: v })} /></Row>
        <Row label="Timer"><Seg value={sp.timer} options={[[true, "Show"], [false, "Hide"]]} onChange={(v) => sp.set({ timer: v })} /></Row>
        <p className="text-[12px] opacity-70">Keys: Space / D deal · U or Ctrl+Z undo · H hint · 1–0 move a column&apos;s run · Esc pause.</p>
      </div>
    </Sheet>
  );
}

function RB({ h, children }: { h: string; children: React.ReactNode }) {
  return <div className="rounded-xl bg-white/[.04] px-3 py-2"><p className="spi-serif text-[16px] font-bold text-[#e6f0ff]">{h}</p><div className="mt-1 grid gap-1 text-[13.5px] leading-snug opacity-90">{children}</div></div>;
}
function RulesSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="How to play Spider Solitaire" kicker="Classic rules" onClose={onClose} wide>
      <div className="grid gap-2">
        <RB h="The goal"><p>Build eight runs from King down to Ace in one suit. Each finished run leaves the table; clear all eight to win.</p></RB>
        <RB h="The deal"><p>Two decks (104 cards) in 1, 2 or 4 suits. Ten columns: the first four get six cards, the other six get five, with only the last card face up. The other 50 cards wait in the stock.</p></RB>
        <RB h="Moving cards"><p>Put any face-up card on a card one rank higher — of any suit. Several cards can move together only when they form a run of one suit in order (like 9♥ 8♥ 7♥). Any card or run can go into an empty column. Nothing goes on an Ace.</p><p>When a face-down card is uncovered, it turns face up.</p></RB>
        <RB h="Dealing"><p>Tap the stock to deal one card face up onto every column. You can&apos;t deal while a column is empty — fill it first (the Relaxed option in Quick game allows it).</p></RB>
        <RB h="Completing runs"><p>A full King-to-Ace run of one suit at the end of a column is lifted off the table straight away — even when a dealt card finishes it. With the Mixed suits option, any King-to-Ace run in order completes.</p></RB>
        <RB h="Score"><p>You start with 500. Every move and every deal costs 1 point, so does every Undo, and every finished run earns 100.</p></RB>
        <RB h="Spiderette"><p>One deck, seven columns dealt 1 to 7 like Klondike, 24 cards in the stock dealt seven at a time (the last three go on the first three columns), and four runs to finish.</p></RB>
        <RB h="Help"><p>Undo as often as you like. A hint shows the best move it can find (or tells you to deal). Cards that can move are outlined. Every level, daily deal and &quot;winnable&quot; quick game is a deal our solver has won, so a win is always possible.</p></RB>
      </div>
    </Sheet>
  );
}

function ResultScreen({ r, onNext, onAgain, onHome }: { r: Result; onNext: () => void; onAgain: () => void; onHome: () => void }) {
  const s = r.saved, g = r.win.game;
  const lv = r.level;
  const [left, setLeft] = useState(r.next ? 8 : 0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => { if (left === 1) onNext(); setLeft((x) => x - 1); }, 1000);
    return () => clearTimeout(t);
  }, [left, onNext]);
  return (
    <div className="spi-scroll">
      <div className="spi-wrap">
        <motion.div className="spi-hero text-center" style={{ ["--f1" as string]: lv?.room.felt[0] ?? "#1f4f7a", ["--f2" as string]: lv?.room.felt[1] ?? "#0f2a45" }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <p className="spi-kicker">{s.kind === "level" ? `Level ${s.level}${lv ? ` · ${lv.name}` : ""}` : s.kind === "daily" ? `Daily deal · ${s.day}` : "Quick game"} · {modeName(g.rules)}</p>
          <p className="spi-logo spi-shine mt-2 text-[clamp(34px,8vw,56px)]">You cleared the web</p>
          <div className="mx-auto mt-4 grid max-w-md grid-cols-3 gap-2">
            {[["Score", String(g.score)], ["Moves", String(g.moves)], ["Time", fmt(r.win.track.seconds)]].map(([k, v]) => (
              <div key={k} className="spi-glass px-3 py-2"><p className="text-[10px] tracking-wider uppercase opacity-70">{k}</p><p className="text-[22px] font-bold">{v}</p></div>
            ))}
          </div>
          {lv && (
            <div className="spi-glass mx-auto mt-3 flex max-w-md items-center justify-between gap-2 px-4 py-2 text-[13px]">
              <span><Medal className="mr-1 inline size-4 text-[#ffe9a8]" />Bonus: {lv.mission.text}</span>
              <b className={r.mission ? "text-[#9fe0c8]" : "opacity-60"}>{r.mission ? `✓ +${r.missionCoins}` : "✗"}</b>
            </div>
          )}
          <p className="mt-4 inline-flex items-center gap-2 text-[22px] font-bold"><CoinIcon size={26} /> +{r.coins + r.missionCoins}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {r.next ? <button type="button" className="spi-btn spi-btn-main !text-lg" onClick={onNext}><Sparkles className="size-5" /> Level {r.next.n} · {r.next.name}{left > 0 ? ` in ${left}` : ""}</button>
              : <button type="button" className="spi-btn spi-btn-main !text-lg" onClick={onAgain}><RotateCcw className="size-5" /> {s.kind === "daily" ? "Lobby" : "New deal"}</button>}
            <button type="button" className="spi-btn" onClick={onHome}>Lobby</button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
