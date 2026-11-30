"use client";
// Gin Rummy Lounge — a professional Gin Rummy table against the computer (Easy, Medium, Hard), with every standard
// rule and the Oklahoma, Straight Gin and Hollywood variants. The Lounge Circuit is 1200 named tables across twelve
// lounges (then endless remixes), each a full match with a bonus mission; Quick Match sets up any opponent and rules.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3, BookOpen, Check, ChevronRight, Crown, Lock, Medal, Palette, Play, RotateCcw, Settings2, Sparkles, Swords, Trophy, X } from "lucide-react";
import { CoinIcon } from "@/components/brand/CoinPill";
import { usePlayer } from "@/components/player/PlayerContext";
import { useProfile } from "@/lib/store";
import { audio } from "@/lib/audio";
import { cdn } from "@/lib/cdn";
import { NEXT } from "@/lib/preload";
import { track as analytics } from "@/lib/analytics";
import { DEFAULT_RULES, GAME_BONUS, MODE_LABEL, newMatch, type HandResult, type MatchState, type Mode, type Rules } from "../rules";
import { DESIGNED, LOUNGES, OPPONENTS, TABLES_PER_LOUNGE, loungeIndex, tableOf, type MissionId, type TableDef } from "../circuit";
import type { Level } from "../ai";
import { freshTrack, useGin, useGinHydrated, type MissionTrack, type Saved, type SortMode, type Stats } from "../save";
import { GIN_SFX, LOBBY, TABLE_TRACKS, UI_SOUNDS, play, sfxName, trackName } from "../sound";
import { stopThinking } from "../brain";
import Table, { type TableMeta } from "./Table";
import { BACKS, CardBack, CardDefs, MiniCard } from "./CardArt";
import { GIN_CSS } from "./styles";

const LEVELS: Level[] = ["easy", "medium", "hard"];
const LV_LABEL: Record<Level, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
const QUICK_OPP: Record<Level, string[]> = { easy: ["nora", "theo", "iris"], medium: ["clara", "marcus", "leo", "june"], hard: ["victor", "lena", "dmitri", "samuel"] };
const quickCoins = (lv: Level, r: Rules) => Math.round({ easy: 15, medium: 30, hard: 50 }[lv] * (r.target / 100) * (r.mode === "hollywood" ? 2 : 1));

interface Challenge { id: string; text: string; coins: number; done: (s: Stats, cleared: number) => boolean; prog?: (s: Stats, cleared: number) => [number, number] }
const CHALLENGES: Challenge[] = [
  { id: "win1", text: "Win your first match", coins: 50, done: (s) => s.matchWins >= 1 },
  { id: "gin1", text: "Score your first Gin", coins: 60, done: (s) => s.gins >= 1 },
  { id: "under1", text: "Undercut a knock", coins: 60, done: (s) => s.undercuts >= 1 },
  { id: "medium", text: "Beat a Medium player", coins: 100, done: (s) => s.byLevel.medium.w >= 1 },
  { id: "streak5", text: "Win 5 hands in a row", coins: 120, done: (s) => s.bestStreak >= 5, prog: (s) => [Math.min(5, s.bestStreak), 5] },
  { id: "okla", text: "Win an Oklahoma match", coins: 120, done: (s) => (s.modes.oklahoma ?? 0) >= 1 },
  { id: "straight", text: "Win a Straight Gin match", coins: 120, done: (s) => (s.modes.straight ?? 0) >= 1 },
  { id: "gin10", text: "Score 10 Gins", coins: 150, done: (s) => s.gins >= 10, prog: (s) => [Math.min(10, s.gins), 10] },
  { id: "under5", text: "Undercut 5 knocks", coins: 150, done: (s) => s.undercuts >= 5, prog: (s) => [Math.min(5, s.undercuts), 5] },
  { id: "big1", text: "Score a Big Gin", coins: 200, done: (s) => s.bigGins >= 1 },
  { id: "holly", text: "Win a Hollywood match", coins: 200, done: (s) => (s.modes.hollywood ?? 0) >= 1 },
  { id: "win10", text: "Win 10 matches", coins: 200, done: (s) => s.matchWins >= 10, prog: (s) => [Math.min(10, s.matchWins), 10] },
  { id: "hard", text: "Beat a Hard player", coins: 250, done: (s) => s.byLevel.hard.w >= 1 },
  { id: "shut", text: "Win a match with a shutout", coins: 250, done: (s) => s.shutouts >= 1 },
  { id: "hands100", text: "Win 100 hands", coins: 300, done: (s) => s.handWins >= 100, prog: (s) => [Math.min(100, s.handWins), 100] },
  { id: "gin50", text: "Score 50 Gins", coins: 500, done: (s) => s.gins >= 50, prog: (s) => [Math.min(50, s.gins), 50] },
  { id: "hard10", text: "Beat Hard players 10 times", coins: 600, done: (s) => s.byLevel.hard.w >= 10, prog: (s) => [Math.min(10, s.byLevel.hard.w), 10] },
  { id: "win50", text: "Win 50 matches", coins: 600, done: (s) => s.matchWins >= 50, prog: (s) => [Math.min(50, s.matchWins), 50] },
  ...LOUNGES.map((l, i) => ({ id: `lounge-${l.id}`, text: `Clear ${l.name}`, coins: 300 + i * 50, done: (_: Stats, c: number) => c >= (i + 1) * TABLES_PER_LOUNGE, prog: (_: Stats, c: number) => [Math.max(0, Math.min(TABLES_PER_LOUNGE, c - i * TABLES_PER_LOUNGE)), TABLES_PER_LOUNGE] as [number, number] })),
];

function missionDone(id: MissionId, m: MatchState, t: MissionTrack): boolean {
  if (m.winner !== 0) return false;
  const net = m.totals.reduce((a, x) => a + x.total[0] - x.total[1], 0);
  switch (id) {
    case "gin": return t.gins >= 1;
    case "twogins": return t.gins >= 2;
    case "undercut": return t.undercuts >= 1;
    case "clean": return t.undercutAgainst === 0;
    case "streak3": return t.maxStreak >= 3;
    case "low": return t.lowKnock;
    case "margin": return net >= 100;
    case "shutout": return m.totals.some((x) => x.winner === 0 && x.shutout);
    case "quick": return m.hands.filter((h) => h.winner !== null).length <= 6;
    case "bigwin": return t.bigHand;
  }
}

function newSaved(kind: Saved["kind"], table: number, level: Level, rules: Rules, opp: string): Saved {
  return { kind, table, level, rules, opp, match: newMatch(rules, Math.random() < 0.5 ? 0 : 1), hand: null, order: [], track: freshTrack(), started: Date.now() };
}

function metaOf(s: Saved, quickRoom: number): TableMeta {
  if (s.kind === "circuit") {
    const d = tableOf(s.table);
    return { title: `Table ${s.table} · ${d.name}`, sub: d.lounge.name, opp: d.opponent, level: d.level, felt: d.lounge.felt, rail: d.lounge.rail, accent: d.lounge.accent, music: d.lounge.music, mission: d.mission };
  }
  const l = LOUNGES[Math.max(0, Math.min(LOUNGES.length - 1, quickRoom))];
  return { title: "Quick match", sub: l.name, opp: OPPONENTS[s.opp] ?? OPPONENTS.clara, level: s.level, felt: l.felt, rail: l.rail, accent: l.accent, music: l.music, mission: null };
}

interface Result { saved: Saved; won: boolean; coins: number; mission: boolean | null; missionCoins: number; next: TableDef | null }
type Sheet = "" | "quick" | "lounges" | "challenges" | "stats" | "backs" | "rules" | "settings";

export default function GinApp({ slug }: { slug: string; title: string }) {
  const ready = useGinHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  // narrow subscriptions: the table saves on every move, and that must not re-render the whole app
  const back = useGin((x) => x.back), sort = useGin((x) => x.sort), hints = useGin((x) => x.hints), speed = useGin((x) => x.speed), nextTable = useGin((x) => x.table);
  const [screen, setScreen] = useState<"home" | "table" | "result">("home");
  const [active, setActive] = useState<Saved | null>(null);
  const [sheet, setSheet] = useState<Sheet>("");
  const [result, setResult] = useState<Result | null>(null);
  const [banner, setBanner] = useState("");
  const [room, setRoom] = useState(0);
  const [tableKey, setTableKey] = useState(0);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.4, "Brushing the felt");
    void audio.preload(UI_SOUNDS.map(sfxName), [LOBBY]);
    void audio.playMusic(LOBBY);
    // the table's sounds and first tracks download while you look at the lobby
    void audio.preload(GIN_SFX.map(sfxName), [], undefined, NEXT);
    audio.warmMusic([trackName(TABLE_TRACKS[0]), trackName(TABLE_TRACKS[1])]);
    return () => { stopThinking(); };
  }, []);
  useEffect(() => { if (ready) setLoading(null); }, [ready, setLoading]);
  useEffect(() => { setInRound(screen === "table"); setImmersive(screen === "table"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(""), 2600); return () => clearTimeout(t); }, [banner]);
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("mode");
    if (want === "easy" || want === "medium" || want === "hard") {
      // the game page's Easy / Medium / Hard buttons: a quick match at that level, ready to deal
      useGin.getState().setQuick({ ...useGin.getState().quick, level: want });
      setSheet("quick"); // eslint-disable-line react-hooks/set-state-in-effect
    }
  }, []);
  const unlockedRooms = Math.min(LOUNGES.length, loungeIndex(Math.max(1, nextTable)) + 1);

  // ---------------------------------------------------------------- matches
  const open = useCallback((s: Saved, announce?: string) => {
    useGin.getState().save(s);
    setActive(s); setResult(null); setSheet(""); setTableKey((k) => k + 1);
    setScreen("table");
    if (announce) setBanner(announce);
    play("click", { gain: 0.45 });
    analytics("gin_start", { kind: s.kind, table: s.table, level: s.level, mode: s.rules.mode });
  }, []);
  const playTable = useCallback((n: number) => {
    const d = tableOf(n);
    open(newSaved("circuit", n, d.level, d.rules, d.opponent.id), `Table ${n} · ${d.name} started!`);
  }, [open]);
  const playQuick = useCallback(() => {
    const q = useGin.getState().quick;
    const pool = QUICK_OPP[q.level];
    const opp = pool[Math.floor(Math.random() * pool.length)];
    open(newSaved("quick", 0, q.level, q.rules, opp), `Quick match vs ${OPPONENTS[opp].name}`);
  }, [open]);
  const toLobby = useCallback(() => {
    stopThinking();
    setScreen("home"); setActive(null); setResult(null);
    void audio.playMusic(LOBBY, 1);
  }, []);
  const restart = useCallback(() => {
    const s = active ?? useGin.getState().current;
    if (!s) return;
    open(newSaved(s.kind, s.table, s.level, s.rules, s.opp));
  }, [active, open]);
  useEffect(() => {
    if (screen !== "table") { setMenu([]); return; }
    setMenu([{ id: "restart", label: "Restart match", icon: "↻", onSelect: restart }, { id: "lobby", label: "Main menu", icon: "♣", onSelect: toLobby }]);
  }, [screen, setMenu, restart, toLobby]);

  const onSave = useCallback((s: Saved) => { useGin.getState().save(s); }, []);
  const onHand = useCallback((r: HandResult) => {
    useGin.getState().record((st) => {
      st.hands++;
      if (r.winner === 0) {
        st.handWins++; st.points += r.points; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak);
        if (r.kind === "gin") st.gins++;
        if (r.kind === "biggin") { st.gins++; st.bigGins++; }
        if (r.kind === "knock") st.knocks++;
        if (r.kind === "undercut") st.undercuts++;
      } else if (r.winner === 1) { st.streak = 0; if (r.kind === "undercut") st.undercutAgainst++; }
      return st;
    });
  }, []);
  const onEnd = useCallback((s: Saved) => {
    const m = s.match, won = m.winner === 0;
    const st = useGin.getState();
    st.record((x) => {
      x.matches++; x.byLevel[s.level].p++;
      if (won) { x.matchWins++; x.byLevel[s.level].w++; x.modes[s.rules.mode] = (x.modes[s.rules.mode] ?? 0) + 1; if (m.totals.some((t) => t.winner === 0 && t.shutout)) x.shutouts++; }
      return x;
    });
    let coins = 0, mission: boolean | null = null, missionCoins = 0, next: TableDef | null = null;
    if (s.kind === "circuit") {
      const d = tableOf(s.table);
      mission = missionDone(d.mission.id, m, s.track);
      if (won) { coins = d.coins; if (mission) missionCoins = d.mission.coins; st.clearTable(s.table); next = tableOf(s.table + 1); }
      else coins = 5;
    } else coins = won ? quickCoins(s.level, s.rules) : 5;
    useProfile.getState().earnCoins(coins + missionCoins);
    st.save(null);
    setResult({ saved: s, won, coins, mission, missionCoins, next });
    setScreen("result");
    play(won ? "match" : "matchlose", { gain: 0.7 });
    if (coins + missionCoins > 0) play("coin", { gain: 0.5, delay: 1.2 });
    void audio.playMusic(LOBBY, 1.5);
    analytics("gin_end", { kind: s.kind, table: s.table, won, level: s.level });
  }, []);
  const onSort = useCallback((x: SortMode) => useGin.getState().setSort(x), []);

  // dev-only hook for the card clip recorder and QA
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __gin?: unknown }).__gin = {
      start: (n = 1) => playTable(n), quick: () => playQuick(), screen: () => screen, state: () => useGin.getState().current,
      speed: (v: "relaxed" | "normal" | "fast") => useGin.getState().setSpeed(v), stats: () => useGin.getState().stats, result: () => result,
      rules: (r: Partial<Rules>, level?: Level) => { const q = useGin.getState().quick; useGin.getState().setQuick({ ...q, level: level ?? q.level, rules: { ...q.rules, ...r } }); },
    };
  }, [playTable, playQuick, screen, result]);

  const meta = useMemo(() => (active ? metaOf(active, room) : null), [active, room]);
  return (
    <div className="gin-root">
      <style>{GIN_CSS}{`.gin-felt{--felt-img:url("${cdn("/games/gin-rummy-lounge/felt.webp")}")}`}</style>
      <CardDefs />
      {screen === "home" && (
        <Lobby ready={ready} onTable={playTable} onResume={(s) => open(s)} onQuick={() => { play("click", { gain: 0.4 }); setSheet("quick"); }} onSheet={(x) => { play("click", { gain: 0.4 }); setSheet(x); }} />
      )}
      {screen === "table" && active && meta && (
        <Table key={tableKey} saved={active} meta={meta} back={back} sort={sort} hints={hints} speed={speed} paused={paused}
          onSave={onSave} onEnd={onEnd} onSort={onSort} onHand={onHand} />
      )}
      {screen === "result" && result && (
        <ResultScreen r={result} onNext={() => result.next && playTable(result.next.n)} onRetry={() => { const s = result.saved; if (s.kind === "circuit") playTable(s.table); else open(newSaved("quick", 0, s.level, s.rules, s.opp)); }} onHome={toLobby} />
      )}
      <AnimatePresence>
        {sheet === "quick" && <QuickSheet key="q" rooms={unlockedRooms} room={room} setRoom={setRoom} onClose={() => setSheet("")} onPlay={() => { setSheet(""); playQuick(); }} />}
        {sheet === "lounges" && <LoungesSheet key="l" onClose={() => setSheet("")} onPlay={(n) => { setSheet(""); playTable(n); }} />}
        {sheet === "challenges" && <ChallengesSheet key="c" onClose={() => setSheet("")} />}
        {sheet === "stats" && <StatsSheet key="s" onClose={() => setSheet("")} />}
        {sheet === "backs" && <BacksSheet key="b" onClose={() => setSheet("")} />}
        {sheet === "rules" && <RulesSheet key="r" onClose={() => setSheet("")} />}
        {sheet === "settings" && <SettingsSheet key="t" onClose={() => setSheet("")} />}
        {banner && <motion.div key={banner} className="gin-banner" style={{ x: "-50%", y: "-50%" }} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>{banner}</motion.div>}
      </AnimatePresence>
      <span className="hidden" data-slug={slug} />
    </div>
  );
}

// ---------------------------------------------------------------- lobby
function Lobby({ ready, onTable, onResume, onQuick, onSheet }: { ready: boolean; onTable: (n: number) => void; onResume: (s: Saved) => void; onQuick: () => void; onSheet: (s: Sheet) => void }) {
  const gin = useGin();
  const coins = useProfile((s) => s.coins);
  const n = gin.table, d = tableOf(n), li = loungeIndex(n);
  const cur = gin.current;
  const inLounge = n > DESIGNED ? 0 : ((n - 1) % TABLES_PER_LOUNGE) + 1;
  const claimable = CHALLENGES.filter((c) => !gin.claimed.includes(c.id) && c.done(gin.stats, gin.cleared)).length;
  const curMeta = cur ? (cur.kind === "circuit" ? `Table ${cur.table} · ${tableOf(cur.table).name}` : `Quick match · ${LV_LABEL[cur.level]}`) : "";
  return (
    <div className="gin-scroll" style={{ ["--f1" as string]: d.lounge.felt[0], ["--f2" as string]: d.lounge.felt[1] }}>
      <div className="gin-wrap">
        <h1 className="sr-only">Gin Rummy Lounge — play Gin Rummy online against the computer</h1>
        <div className="gin-hero">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="gin-logo text-[clamp(40px,9vw,72px)]"><small>The</small>Gin Rummy<br /><span className="text-[.62em] text-[#e9c46a]">Lounge</span></p>
              <p className="mt-2 max-w-md text-[14px] leading-snug opacity-85">Classic tournament Gin against sharp computer players — knock, go Gin and climb twelve lounges.</p>
            </div>
            <div className="flex items-end gap-1 pb-1" aria-hidden>
              {[25, 24, 23, 22].map((c, i) => <span key={c} style={{ transform: `rotate(${(i - 1.5) * 8}deg) translateY(${Math.abs(i - 1.5) * 5}px)` }}><MiniCard c={c + 13} w={54} /></span>)}
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-[1.3fr_1fr]">
            <div className="gin-panel p-4">
              <p className="gin-kicker">{n > DESIGNED ? "Endless remix tables" : `${d.lounge.name} · table ${inLounge} of ${TABLES_PER_LOUNGE}`}</p>
              <p className="gin-h2 mt-1 leading-tight">Table {n} · {d.name}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                <span className="gin-mono !h-7 !w-7 !text-xs" style={{ background: d.opponent.color }}>{d.opponent.initials}</span>
                <b>{d.opponent.name}</b><span className={`gin-lv gin-lv-${d.level}`}>{LV_LABEL[d.level]}</span>
                <span className="gin-chip">{MODE_LABEL[d.rules.mode]}</span><span className="gin-chip">to {d.rules.target}</span>
                {d.showdown && <span className="gin-chip !bg-[#e9c46a33]"><Crown className="size-3" /> Showdown</span>}
              </div>
              <p className="mt-2 text-[13px] opacity-85"><Medal className="mr-1 inline size-4 text-[#e9c46a]" />Bonus: {d.mission.text} (+{d.mission.coins})</p>
              <div className="mt-3 gin-prog"><b style={{ width: `${n > DESIGNED ? 100 : ((inLounge - 1) / TABLES_PER_LOUNGE) * 100}%` }} /></div>
              <div className="mt-4 flex flex-wrap gap-2">
                {cur ? (
                  <>
                    <button type="button" className="gin-btn gin-btn-gold inline-flex items-center gap-2" disabled={!ready} onClick={() => onResume(cur)}><Play className="size-4 fill-current" /> Continue</button>
                    <button type="button" className="gin-btn inline-flex items-center gap-2" disabled={!ready} onClick={() => { useGin.getState().save(null); onTable(n); }}><RotateCcw className="size-4" /> Table {n}</button>
                  </>
                ) : <button type="button" className="gin-btn gin-btn-gold inline-flex items-center gap-2 !px-7 !text-lg" disabled={!ready} onClick={() => onTable(n)}><Play className="size-5 fill-current" /> Play table {n}</button>}
              </div>
              {cur && <p className="mt-2 text-[12px] opacity-70">In progress: {curMeta}</p>}
            </div>
            <button type="button" className="gin-tile" onClick={onQuick}>
              <span className="gin-kicker"><Swords className="mr-1 inline size-4" />Quick match</span>
              <span className="gin-h2">Pick your game</span>
              <span className="text-[13px] opacity-80">Easy, Medium or Hard opponent · Classic, Oklahoma, Straight Gin or Hollywood · to 100, 150 or 250 · your house rules.</span>
              <span className="mt-auto inline-flex items-center gap-1 text-[13px] font-bold text-[#e9c46a]">Set up a table <ChevronRight className="size-4" /></span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Tile icon={Crown} title="Lounges" text={`${li >= LOUNGES.length ? 12 : li + 1} of 12 open`} onClick={() => onSheet("lounges")} />
          <Tile icon={Trophy} title="Challenges" text={claimable ? `${claimable} reward${claimable > 1 ? "s" : ""} to claim` : `${gin.claimed.length} of ${CHALLENGES.length} done`} hot={claimable > 0} onClick={() => onSheet("challenges")} />
          <Tile icon={BarChart3} title="Stats" text={`${gin.stats.matchWins} wins · ${gin.stats.gins} Gins`} onClick={() => onSheet("stats")} />
          <Tile icon={Palette} title="Card backs" text={`${gin.backs.length} of ${BACKS.length} owned`} onClick={() => onSheet("backs")} />
          <Tile icon={BookOpen} title="Rules" text="Every rule and variant" onClick={() => onSheet("rules")} />
          <Tile icon={Settings2} title="Table settings" text={`Sort by ${gin.sort} · ${gin.speed}`} onClick={() => onSheet("settings")} />
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[12px] opacity-60"><CoinIcon size={16} /> {coins.toLocaleString()} coins · progress is saved on this device</p>
      </div>
    </div>
  );
}

function Tile({ icon: Icon, title, text, onClick, hot }: { icon: typeof Crown; title: string; text: string; onClick: () => void; hot?: boolean }) {
  return (
    <button type="button" className="gin-tile relative" onClick={onClick}>
      <Icon className="size-6 text-[#e9c46a]" />
      <span className="text-[16px] font-bold">{title}</span>
      <span className="text-[12px] opacity-75">{text}</span>
      {hot && <span className="absolute top-3 right-3 size-3 rounded-full bg-[#ff6b5e] shadow-[0_0_10px_#ff6b5e]" />}
    </button>
  );
}

function Sheet({ title, kicker, children, onClose, wide }: { title: string; kicker?: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <motion.div className="gin-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="gin-sheet" style={wide ? { width: "min(760px,100%)" } : undefined} initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()}>
        <div className="gin-sheet-head">
          <span>{kicker && <small>{kicker}</small>}<b>{title}</b></span>
          <button type="button" className="gin-x" onClick={() => { play("click", { gain: 0.35 }); onClose(); }} aria-label="Close"><X className="size-5" /></button>
        </div>
        <div className="gin-sheet-body">{children}</div>
      </motion.div>
    </motion.div>
  );
}

function Seg<T extends string | number | boolean>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="gin-seg">{options.map(([v, l]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => { play("select", { gain: 0.3 }); onChange(v); }}>{l}</button>)}</div>;
}

function QuickSheet({ rooms, room, setRoom, onClose, onPlay }: { rooms: number; room: number; setRoom: (n: number) => void; onClose: () => void; onPlay: () => void }) {
  const q = useGin((s) => s.quick);
  const set = (p: Partial<Rules>) => useGin.getState().setQuick({ ...q, rules: { ...q.rules, ...p } });
  const r = q.rules;
  return (
    <Sheet title="Quick match" kicker="Set up a table" onClose={onClose}>
      <div className="grid gap-4 text-[14px]">
        <Row label="Opponent"><Seg value={q.level} options={LEVELS.map((l) => [l, LV_LABEL[l]])} onChange={(v) => useGin.getState().setQuick({ ...q, level: v })} /></Row>
        <p className="-mt-2 text-[12px] opacity-70">{q.level === "easy" ? "A relaxed player who makes simple mistakes." : q.level === "medium" ? "Melds well, discards safely and knocks sensibly." : "Tracks every card, avoids feeding you, times the knock and dodges undercuts."}</p>
        <Row label="Game"><Seg value={r.mode} options={(["classic", "oklahoma", "straight", "hollywood"] as Mode[]).map((m) => [m, MODE_LABEL[m]])} onChange={(v) => set({ mode: v })} /></Row>
        <p className="-mt-2 text-[12px] opacity-70">{{ classic: "Knock with 10 or less deadwood.", oklahoma: "The up-card sets the knock limit (an Ace means Gin only); a spade up-card doubles the hand.", straight: "No knocking — only Gin ends a hand.", hollywood: "Three games scored at once: your 1st win counts in game 1, the 2nd in games 1–2, then in all three." }[r.mode]}</p>
        <Row label="Play to"><Seg value={r.target} options={[[100, "100"], [150, "150"], [250, "250"]]} onChange={(v) => set({ target: v })} /></Row>
        <Row label="Gin bonus"><Seg value={r.ginBonus} options={[[25, "25"], [20, "20"]]} onChange={(v) => set({ ginBonus: v })} /></Row>
        <Row label="Undercut bonus"><Seg value={r.undercutBonus} options={[[25, "25"], [20, "20"], [10, "10"]]} onChange={(v) => set({ undercutBonus: v })} /></Row>
        <Row label="Big Gin (+31)"><Seg value={r.bigGin} options={[[true, "On"], [false, "Off"]]} onChange={(v) => set({ bigGin: v })} /></Row>
        <Row label="Next dealer"><Seg value={r.dealer} options={[["alternate", "Alternate"], ["loser", "Loser deals"]]} onChange={(v) => set({ dealer: v })} /></Row>
        <Row label="Room">
          <div className="gin-seg">{LOUNGES.slice(0, rooms).map((l, i) => <button key={l.id} type="button" aria-pressed={i === room} onClick={() => { play("select", { gain: 0.3 }); setRoom(i); }}><span className="mr-1 inline-block size-3 rounded-full align-middle" style={{ background: l.felt[0] }} />{l.name.replace(/^The /, "")}</button>)}</div>
        </Row>
        <div className="flex items-center justify-between gap-3">
          <button type="button" className="gin-btn" onClick={() => useGin.getState().setQuick({ ...q, rules: { ...DEFAULT_RULES } })}>Standard rules</button>
          <button type="button" className="gin-btn gin-btn-gold inline-flex items-center gap-2" onClick={onPlay}><Play className="size-4 fill-current" /> Deal · <CoinIcon size={16} />{quickCoins(q.level, r)}</button>
        </div>
      </div>
    </Sheet>
  );
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-1.5"><span className="gin-kicker">{label}</span>{children}</div>;
}

function LoungesSheet({ onClose, onPlay }: { onClose: () => void; onPlay: (n: number) => void }) {
  const gin = useGin();
  const cur = loungeIndex(gin.table);
  return (
    <Sheet title="The lounges" kicker="1200 tables · then endless remixes" onClose={onClose} wide>
      <div className="grid gap-2 sm:grid-cols-2">
        {LOUNGES.map((l, i) => {
          const open = i <= cur, done = gin.cleared >= (i + 1) * TABLES_PER_LOUNGE;
          const at = Math.max(0, Math.min(TABLES_PER_LOUNGE, gin.cleared - i * TABLES_PER_LOUNGE));
          const host = OPPONENTS[l.host];
          return (
            <div key={l.id} className={`rounded-2xl border p-3 ${open ? "" : "opacity-55"}`} style={{ borderColor: `${l.accent}66`, background: `radial-gradient(ellipse 90% 120% at 20% 0%, ${l.felt[0]}, ${l.felt[1]})` }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="gin-serif text-[17px] font-bold" style={{ color: l.accent }}>{l.name}</p>
                  <p className="text-[12px] opacity-85">{l.blurb}</p>
                </div>
                {done ? <Check className="size-5 shrink-0 text-[#8fe3d6]" /> : open ? null : <Lock className="size-4 shrink-0" />}
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[12px]"><span className="gin-mono !h-6 !w-6 !text-[10px]" style={{ background: host.color }}>{host.initials}</span> Host: {host.name}</p>
              <div className="mt-2 gin-prog"><b style={{ width: `${at}%` }} /></div>
              <div className="mt-2 flex items-center justify-between text-[12px]">
                <span>{at} / {TABLES_PER_LOUNGE} tables</span>
                {open && !done && i === cur && <button type="button" className="gin-btn gin-btn-gold !min-h-8 !px-3 !text-[13px]" onClick={() => onPlay(gin.table)}>Table {gin.table}</button>}
              </div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function ChallengesSheet({ onClose }: { onClose: () => void }) {
  const gin = useGin();
  return (
    <Sheet title="Challenges" kicker="Earn coins" onClose={onClose}>
      <div className="grid gap-2">
        {CHALLENGES.map((c) => {
          const claimed = gin.claimed.includes(c.id), done = c.done(gin.stats, gin.cleared);
          const pr = c.prog?.(gin.stats, gin.cleared);
          return (
            <div key={c.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.04] px-3 py-2">
              <Trophy className={`size-5 shrink-0 ${done ? "text-[#e9c46a]" : "opacity-40"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{c.text}</p>
                {pr && !done && <div className="mt-1 gin-prog"><b style={{ width: `${(pr[0] / pr[1]) * 100}%` }} /></div>}
              </div>
              {claimed ? <span className="gin-chip"><Check className="size-3" /> Done</span>
                : done ? <button type="button" className="gin-btn gin-btn-gold !min-h-9 !px-3 !text-[13px] inline-flex items-center gap-1" onClick={() => { useGin.getState().claim(c.id); useProfile.getState().earnCoins(c.coins); play("coin", { gain: 0.6 }); }}><CoinIcon size={15} />+{c.coins}</button>
                : <span className="inline-flex items-center gap-1 text-[12px] opacity-70"><CoinIcon size={14} />{c.coins}</span>}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function StatsSheet({ onClose }: { onClose: () => void }) {
  const s = useGin((x) => x.stats);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
  const rows: [string, string | number][] = [
    ["Matches won", `${s.matchWins} / ${s.matches} (${pct(s.matchWins, s.matches)})`], ["Hands won", `${s.handWins} / ${s.hands} (${pct(s.handWins, s.hands)})`],
    ["Gins", s.gins], ["Big Gins", s.bigGins], ["Knocks won", s.knocks], ["Undercuts made", s.undercuts], ["Undercut against you", s.undercutAgainst],
    ["Shutouts", s.shutouts], ["Best hand streak", s.bestStreak], ["Points scored", s.points.toLocaleString()],
    ...LEVELS.map((l) => [`vs ${LV_LABEL[l]}`, `${s.byLevel[l].w} / ${s.byLevel[l].p} won`] as [string, string]),
  ];
  return (
    <Sheet title="Your stats" kicker="On this device" onClose={onClose}>
      <div className="grid gap-1">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 rounded-lg bg-white/[.04] px-3 py-1.5 text-[14px]"><span className="opacity-80">{k}</span><b>{v}</b></div>)}</div>
    </Sheet>
  );
}

function BacksSheet({ onClose }: { onClose: () => void }) {
  const gin = useGin();
  const coins = useProfile((s) => s.coins);
  return (
    <Sheet title="Card backs" kicker={`${coins.toLocaleString()} coins`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BACKS.map((b) => {
          const own = gin.backs.includes(b.id), on = gin.back === b.id;
          return (
            <div key={b.id} className={`flex flex-col items-center gap-2 rounded-2xl border p-3 ${on ? "border-[#e9c46a]" : "border-white/10"}`}>
              <span className="gin-mini" style={{ width: 70, height: 98 }}><CardBack back={b.id} /></span>
              <p className="text-center text-[13px] font-semibold">{b.name}</p>
              {own ? <button type="button" className={`gin-btn !min-h-9 !px-3 !text-[13px] ${on ? "gin-btn-gold" : ""}`} onClick={() => { useGin.getState().equip(b.id); play("select", { gain: 0.35 }); }}>{on ? "In use" : "Use"}</button>
                : <button type="button" className="gin-btn !min-h-9 !px-3 !text-[13px] inline-flex items-center gap-1" onClick={() => { if (useProfile.getState().spendCoins(b.price)) { useGin.getState().own(b.id); useGin.getState().equip(b.id); play("coin", { gain: 0.6 }); } else play("deny", { gain: 0.4 }); }}><CoinIcon size={15} />{b.price}</button>}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function SettingsSheet({ onClose }: { onClose: () => void }) {
  const gin = useGin();
  return (
    <Sheet title="Table settings" onClose={onClose}>
      <div className="grid gap-4">
        <Row label="Arrange my hand"><Seg value={gin.sort} options={[["melds", "Group melds"], ["suit", "By suit"], ["rank", "By rank"]]} onChange={(v) => gin.setSort(v)} /></Row>
        <Row label="Hint button"><Seg value={gin.hints} options={[[true, "Show"], [false, "Hide"]]} onChange={(v) => gin.setHints(v)} /></Row>
        <Row label="Opponent speed"><Seg value={gin.speed} options={[["relaxed", "Relaxed"], ["normal", "Normal"], ["fast", "Fast"]]} onChange={(v) => gin.setSpeed(v)} /></Row>
        <p className="text-[12px] opacity-70">Keys: Space / D draw · T take the discard · P pass · ← → choose a card (or 1–0) · Enter discard · K knock · G Gin · H hint · S sort · Esc pause.</p>
      </div>
    </Sheet>
  );
}

function R({ h, children }: { h: string; children: React.ReactNode }) {
  return <div className="rounded-xl bg-white/[.04] px-3 py-2"><p className="gin-serif text-[16px] font-bold text-[#f3d98b]">{h}</p><div className="mt-1 grid gap-1 text-[13.5px] leading-snug opacity-90">{children}</div></div>;
}
function RulesSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="How to play Gin Rummy" kicker="Standard tournament rules" onClose={onClose} wide>
      <div className="grid gap-2">
        <R h="The cards"><p>One 52-card deck, no jokers. Aces are low (1 point), Jack, Queen and King are 10, the rest are worth their number.</p></R>
        <R h="The deal"><p>Each player gets 10 cards; the 21st card is turned face up to start the discard pile. The deal alternates (or the loser deals, if you choose); after a drawn hand the same dealer deals again.</p></R>
        <R h="The first card"><p>The non-dealer may take the face-up card. If they pass, the dealer may take it. If both pass, the non-dealer draws from the deck.</p></R>
        <R h="Your turn"><p>Draw the top card of the deck or the top discard, then discard one card. You can&apos;t throw back the card you just picked up from the discard pile.</p></R>
        <R h="Melds"><p>A set is 3 or 4 cards of the same rank. A run is 3 or more cards in a row of one suit — A-2-3 counts, Q-K-A doesn&apos;t. Each card counts in one meld only; the game always finds the arrangement with the least deadwood. Cards outside melds are deadwood.</p></R>
        <R h="Knocking"><p>With 10 or less deadwood you may knock (you don&apos;t have to — you can play on for Gin). Discard face down and lay out your melds. Your opponent lays out theirs and lays off cards on your melds — including chains that extend a run that was already extended.</p><p>You score the difference in deadwood. If your opponent&apos;s deadwood is equal or lower, it&apos;s an <b>undercut</b>: they score the difference plus 25.</p></R>
        <R h="Gin and Big Gin"><p><b>Gin</b> — all 10 cards melded: +25 plus your opponent&apos;s deadwood, and they can&apos;t lay off. <b>Big Gin</b> — all 11 cards melded after you draw: +31 plus their deadwood, no discard needed.</p></R>
        <R h="A drawn hand"><p>When only two cards are left in the deck and nobody has knocked, the hand is a draw and nobody scores.</p></R>
        <R h="The match"><p>The first to 100 (or 150 / 250) wins the game and gets a {GAME_BONUS}-point game bonus. Each player also gets 25 points for every hand they won (the box bonus). If the loser scored nothing, it&apos;s a <b>shutout</b> and the winner&apos;s total is doubled.</p></R>
        <R h="Variants"><p><b>Oklahoma</b>: the first face-up card sets the knock limit (an Ace means Gin only), and a spade face-up card doubles the hand. <b>Straight Gin</b>: no knocking — only Gin ends a hand. <b>Hollywood</b>: three games at once — your first win scores in game 1, your second in games 1 and 2, then in all three; each game ends at the target and the match ends when all three are done.</p></R>
        <R h="House rules"><p>In Quick match you can set the Gin bonus (20 or 25), the undercut bonus (10, 20 or 25), Big Gin on or off, the target and who deals next.</p></R>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- the match result
function ResultScreen({ r, onNext, onRetry, onHome }: { r: Result; onNext: () => void; onRetry: () => void; onHome: () => void }) {
  const s = r.saved, m = s.match;
  const d = s.kind === "circuit" ? tableOf(s.table) : null;
  const opp = d ? d.opponent : OPPONENTS[s.opp];
  const [left, setLeft] = useState(r.won && r.next ? 8 : 0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => { if (left === 1) onNext(); setLeft((x) => x - 1); }, 1000);
    return () => clearTimeout(t);
  }, [left, onNext]);
  const tot = m.totals.reduce<[number, number]>((a, t) => [a[0] + t.total[0], a[1] + t.total[1]], [0, 0]);
  return (
    <div className="gin-scroll">
      <div className="gin-wrap">
        <motion.div className="gin-hero text-center" style={{ ["--f1" as string]: d?.lounge.felt[0] ?? "#167a52", ["--f2" as string]: d?.lounge.felt[1] ?? "#0b4a31" }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <p className="gin-kicker">{d ? `Table ${s.table} · ${d.name}` : "Quick match"} · {MODE_LABEL[s.rules.mode]}</p>
          <p className={`gin-logo mt-2 text-[clamp(34px,8vw,56px)] ${r.won ? "gin-shine" : ""}`}>{r.won ? "You win the match" : `${opp.name.split(" ")[0]} wins the match`}</p>
          <p className="mt-2 text-[15px] opacity-85">Final score {tot[0]} – {tot[1]} against {opp.name} ({LV_LABEL[s.level]})</p>
          <div className="mx-auto mt-4 grid max-w-xl gap-2 text-left">
            {m.totals.map((t, i) => (
              <div key={i} className="gin-panel flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[13px]">
                <b>{m.totals.length > 1 ? `Game ${i + 1}` : "Game"} · {t.winner === 0 ? "won" : "lost"}</b>
                <span>Points {t.points[0]}–{t.points[1]} · bonus +{t.bonus} · boxes {t.boxes[0]}–{t.boxes[1]}{t.shutout ? " · shutout ×2" : ""}</span>
                <b className="text-[#f3d98b]">{t.total[0]} – {t.total[1]}</b>
              </div>
            ))}
            {d && (
              <div className="gin-panel flex items-center justify-between gap-2 px-4 py-2 text-[13px]">
                <span><Medal className="mr-1 inline size-4 text-[#e9c46a]" />Bonus mission: {d.mission.text}</span>
                <b className={r.mission ? "text-[#8fe3d6]" : "opacity-60"}>{r.mission ? `✓ +${r.missionCoins}` : "✗"}</b>
              </div>
            )}
          </div>
          <p className="mt-4 inline-flex items-center gap-2 text-[22px] font-bold"><CoinIcon size={26} /> +{r.coins + r.missionCoins}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {r.won && r.next ? (
              <button type="button" className="gin-btn gin-btn-gold inline-flex items-center gap-2 !text-lg" onClick={onNext}><Sparkles className="size-5" /> Table {r.next.n} · {r.next.name}{left > 0 ? ` in ${left}` : ""}</button>
            ) : (
              <button type="button" className="gin-btn gin-btn-gold inline-flex items-center gap-2 !text-lg" onClick={onRetry}><RotateCcw className="size-5" /> {s.kind === "circuit" ? "Try again" : "Rematch"}</button>
            )}
            <button type="button" className="gin-btn" onClick={onHome}>Lobby</button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
