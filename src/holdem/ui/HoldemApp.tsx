"use client";
// Neon Ace Hold'em — Texas Hold'em against computer players (Easy, Medium, Hard) in a neon Las Vegas card room, with
// the full rules: blinds and antes, No-Limit, Pot-Limit and Fixed-Limit betting, all-ins and side pots, split pots and
// showdowns. Play the Casino Tour (1200 named Sit & Go events across twelve casinos, then endless remixes), a quick
// Sit & Go (heads-up to six players), a cash game with rebuys, or the daily tournament.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3, BookOpen, CalendarDays, Check, ChevronRight, Crown, Lock, Medal, Palette, Play, RotateCcw, Settings2, Sparkles, Swords, Trophy, Wallet, X } from "lucide-react";
import { CoinIcon } from "@/components/brand/CoinPill";
import { usePlayer } from "@/components/player/PlayerContext";
import { useProfile } from "@/lib/store";
import { audio } from "@/lib/audio";
import { cdn } from "@/lib/cdn";
import { NEXT } from "@/lib/preload";
import { track as analytics } from "@/lib/analytics";
import { cardOf, rng } from "../cards";
import { catOf } from "../eval";
import { LIMIT_LABEL, type HandState, type Limit } from "../rules";
import { SPEEDS, newGame, type Game, type Level, type Player, type Speed } from "../table";
import { CASINOS, DESIGNED, PER_CASINO, RIVALS, eventOf, type EventDef, type MissionId, type Rival } from "../circuit";
import { freshTrack, useHoldem, useHoldemHydrated, type Saved, type Stats, type Track } from "../save";
import { HOLDEM_SFX, LOBBY, TABLE_TRACKS, UI_SOUNDS, play, sfxName, trackName } from "../sound";
import Table, { RanksSheet, type TableMeta } from "./Table";
import { ArtDefs, BACKS, CardBack, EMBLEMS, Emblem, MiniCard } from "./CardArt";
import { HOLDEM_CSS } from "./styles";

const LEVELS: Level[] = ["easy", "medium", "hard"];
const LV_LABEL: Record<Level, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
const LV_TEXT: Record<Level, string> = { easy: "Loose players who call too much and bluff rarely.", medium: "Solid players: good starting hands, honest bets, the right price to call.", hard: "Sharp players: position, reads, value bets and bluffs, all-in-or-fold when short." };
const today = () => new Date().toISOString().slice(0, 10);
const fmt = (n: number) => n.toLocaleString("en-US");
const ordinal = (k: number) => `${k}${k === 1 ? "st" : k === 2 ? "nd" : k === 3 ? "rd" : "th"}`;
const sngCoins = (lv: Level, seats: number, speed: Speed) => Math.round({ easy: 25, medium: 45, hard: 80 }[lv] * (0.5 + seats / 12) * (speed === "deep" ? 1.3 : speed === "hyper" ? 0.8 : 1));

interface Challenge { id: string; text: string; coins: number; done: (s: Stats, cleared: number) => boolean; prog?: (s: Stats, cleared: number) => [number, number] }
const CHALLENGES: Challenge[] = [
  { id: "win1", text: "Win your first tournament", coins: 60, done: (s) => s.wins >= 1 },
  { id: "hands25", text: "Win 25 hands", coins: 60, done: (s) => s.handsWon >= 25, prog: (s) => [Math.min(25, s.handsWon), 25] },
  { id: "flush", text: "Win a hand with a flush", coins: 60, done: (s) => s.flushes >= 1 },
  { id: "boat", text: "Win a hand with a full house", coins: 100, done: (s) => s.boats >= 1 },
  { id: "medium", text: "Win a tournament against Medium players", coins: 100, done: (s) => s.byLevel.medium.w >= 1 },
  { id: "ko10", text: "Knock out 10 players", coins: 120, done: (s) => s.kos >= 10, prog: (s) => [Math.min(10, s.kos), 10] },
  { id: "main", text: "Win a Main Event", coins: 150, done: (s) => s.mains >= 1 },
  { id: "pl", text: "Win a Pot-Limit tournament", coins: 120, done: (s) => (s.limits.pl ?? 0) >= 1 },
  { id: "fl", text: "Win a Fixed-Limit tournament", coins: 120, done: (s) => (s.limits.fl ?? 0) >= 1 },
  { id: "quads", text: "Win a hand with four of a kind", coins: 200, done: (s) => s.quads >= 1 },
  { id: "hard", text: "Win a tournament against Hard players", coins: 250, done: (s) => s.byLevel.hard.w >= 1 },
  { id: "cash1k", text: "Make 1,000 chips profit at the cash tables", coins: 200, done: (s) => s.cashProfit >= 1000, prog: (s) => [Math.max(0, Math.min(1000, s.cashProfit)), 1000] },
  { id: "sd50", text: "Win 50 showdowns", coins: 250, done: (s) => s.showdownsWon >= 50, prog: (s) => [Math.min(50, s.showdownsWon), 50] },
  { id: "win10", text: "Win 10 tournaments", coins: 300, done: (s) => s.wins >= 10, prog: (s) => [Math.min(10, s.wins), 10] },
  { id: "royal", text: "Win with a Royal Flush", coins: 500, done: (s) => s.royal >= 1 },
  { id: "hard10", text: "Win 10 tournaments against Hard players", coins: 600, done: (s) => s.byLevel.hard.w >= 10, prog: (s) => [Math.min(10, s.byLevel.hard.w), 10] },
  ...CASINOS.map((c, i) => ({ id: `casino-${c.id}`, text: `Clear ${c.name}`, coins: 300 + i * 50, done: (_: Stats, cl: number) => cl >= (i + 1) * PER_CASINO, prog: (_: Stats, cl: number) => [Math.max(0, Math.min(PER_CASINO, cl - i * PER_CASINO)), PER_CASINO] as [number, number] })),
];

function missionDone(id: MissionId, t: Track, won: boolean): boolean {
  if (!won) return false;
  switch (id) {
    case "win": return t.bestPot >= 10;
    case "flush": return t.flush;
    case "straight": return t.straight;
    case "boat": return t.boat;
    case "ko2": return t.kos >= 2;
    case "bigpot": return t.bestPot >= 40;
    case "bluff": return t.bluff;
    case "comeback": return t.shortest;
    case "quick": return t.hands <= 40;
    case "nolose": return t.worstLoss <= 0.5;
  }
}

const YOU = (): Omit<Player, "stack" | "busted" | "place" | "buyins"> => ({ id: "you", name: "You", initials: "You", color: "#ffd24d", level: "you" });
const asPlayer = (r: Rival, level: Level): Omit<Player, "stack" | "busted" | "place" | "buyins"> => ({ id: r.id, name: r.name, initials: r.initials, color: r.color, level });
function pickRivals(k: number, rand: () => number): Rival[] {
  const pool = [...RIVALS], out: Rival[] = [];
  for (let i = 0; i < k; i++) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return out;
}
function newSaved(kind: Saved["kind"], game: Game, event: number, room: number, day = ""): Saved {
  return { kind, event, day, room, game, hand: null, before: game.players.map((p) => p.stack), track: freshTrack(), started: Date.now() };
}
function dailyEvent(day: string): { rivals: Rival[]; levels: Level[]; casino: number } {
  const r = rng(Number(day.replace(/-/g, "")) * 31 + 7);
  const rivals = pickRivals(5, r);
  return { rivals, levels: rivals.map((_, i) => (i < 2 ? "hard" : r() < 0.5 ? "hard" : "medium")), casino: Math.floor(r() * CASINOS.length) };
}
function metaOf(s: Saved, emblem: string): TableMeta {
  const e = s.kind === "tour" ? eventOf(s.event) : null;
  const casino = e ? e.casino : CASINOS[Math.max(0, Math.min(CASINOS.length - 1, s.room))];
  const title = e ? `Event ${s.event} · ${e.name}` : s.kind === "cash" ? `Cash game · ${casino.name}` : s.kind === "daily" ? `Daily tournament · ${s.day}` : `Sit & Go · ${casino.name}`;
  return { title, sub: casino.name, felt: casino.felt, neon: casino.neon, music: casino.music, mission: e ? e.mission : null, emblem };
}

interface Result { saved: Saved; place: number; won: boolean; coins: number; mission: boolean | null; missionCoins: number; next: EventDef | null; profit: number; left: boolean }
type Sheet = "" | "sng" | "cash" | "casinos" | "challenges" | "stats" | "style" | "rules" | "settings";

export default function HoldemApp({ slug }: { slug: string; title: string }) {
  const ready = useHoldemHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  const back = useHoldem((x) => x.back), emblem = useHoldem((x) => x.emblem), pace = useHoldem((x) => x.pace), fourColor = useHoldem((x) => x.fourColor), helper = useHoldem((x) => x.helper), hints = useHoldem((x) => x.hints), autoNext = useHoldem((x) => x.autoNext);
  const [screen, setScreen] = useState<"home" | "table" | "result">("home");
  const [active, setActive] = useState<Saved | null>(null);
  const [sheet, setSheet] = useState<Sheet>("");
  const [result, setResult] = useState<Result | null>(null);
  const [banner, setBanner] = useState("");
  const [tableKey, setTableKey] = useState(0);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.4, "Racking the chips");
    void audio.preload(UI_SOUNDS.map(sfxName), [LOBBY]);
    void audio.playMusic(LOBBY);
    void audio.preload(HOLDEM_SFX.map(sfxName), [], undefined, NEXT);
    audio.warmMusic([trackName(TABLE_TRACKS[0]), trackName(TABLE_TRACKS[1])]);
  }, []);
  useEffect(() => { if (ready) setLoading(null); }, [ready, setLoading]);
  useEffect(() => { setInRound(screen === "table"); setImmersive(screen === "table"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(""), 2600); return () => clearTimeout(t); }, [banner]);
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("mode");
    if (want === "easy" || want === "medium" || want === "hard") {
      // the game page's Easy / Medium / Hard buttons: a Sit & Go at that level, ready to deal
      const q = useHoldem.getState().sng;
      useHoldem.getState().setSng({ ...q, level: want });
      setSheet("sng"); // eslint-disable-line react-hooks/set-state-in-effect
    }
  }, []);

  // ---------------------------------------------------------------- games
  const open = useCallback((s: Saved, announce?: string) => {
    useHoldem.getState().save(s);
    setActive(s); setResult(null); setSheet(""); setTableKey((k) => k + 1);
    setScreen("table");
    if (announce) setBanner(announce);
    play("click", { gain: 0.45 });
    analytics("holdem_start", { kind: s.kind, event: s.event, limit: s.game.limit, seats: s.game.players.length });
  }, []);
  const playEvent = useCallback((n: number) => {
    const e = eventOf(n);
    const game = newGame("sng", e.limit, e.speed, [YOU(), ...e.rivals.map((r, i) => asPlayer(r, e.levels[i]))]);
    open(newSaved("tour", game, n, CASINOS.indexOf(e.casino)), `Event ${n} · ${e.name}`);
  }, [open]);
  const playSng = useCallback(() => {
    const q = useHoldem.getState().sng;
    const rivals = pickRivals(q.seats - 1, Math.random);
    open(newSaved("sng", newGame("sng", q.limit, q.speed, [YOU(), ...rivals.map((r) => asPlayer(r, q.level))]), 0, q.room), `Sit & Go · ${q.seats} players`);
  }, [open]);
  const playCash = useCallback(() => {
    const q = useHoldem.getState().cash;
    const rivals = pickRivals(q.seats - 1, Math.random);
    open(newSaved("cash", newGame("cash", q.limit, "standard", [YOU(), ...rivals.map((r) => asPlayer(r, q.level))], Math.random, { sb: q.bb / 2, bb: q.bb, ante: 0 }), 0, q.room), `Cash game · ${fmt(q.bb / 2)}/${fmt(q.bb)}`);
  }, [open]);
  const playDaily = useCallback(() => {
    const day = today(), d = dailyEvent(day);
    open(newSaved("daily", newGame("sng", "nl", "turbo", [YOU(), ...d.rivals.map((r, i) => asPlayer(r, d.levels[i]))], rng(Number(day.replace(/-/g, "")))), 0, d.casino, day), "Daily tournament");
  }, [open]);
  const toLobby = useCallback(() => { setScreen("home"); setActive(null); setResult(null); void audio.playMusic(LOBBY, 1); }, []);

  const onSave = useCallback((s: Saved) => { useHoldem.getState().save(s); }, []);
  const onHand = useCallback((h: HandState, before: number[]) => {
    const r = h.result!;
    useHoldem.getState().record((st) => {
      if (!h.seats[0].inHand) return st;
      st.hands++;
      const won = r.pots.some((p) => !p.returned && p.winners.includes(0));
      if (won) st.handsWon++;
      const pot = r.pots.filter((p) => !p.returned && p.winners.includes(0)).reduce((a, p) => a + p.amount, 0);
      st.biggestPot = Math.max(st.biggestPot, pot);
      if (r.showdown.includes(0)) {
        st.showdowns++;
        if (won) {
          st.showdownsWon++;
          const sc = r.scores[0]!, c = catOf(sc);
          if (c === 8 && ((sc >> 16) & 15) === 14) st.royal++;
          if (c === 7) st.quads++;
          if (c === 6) st.boats++;
          if (c === 5) st.flushes++;
          if (c === 4) st.straights++;
        }
      }
      if (won) st.kos += h.seats.filter((s, i) => i !== 0 && before[i] > 0 && s.stack === 0).length;
      return st;
    });
  }, []);
  const onEnd = useCallback((s: Saved, left = false) => {
    const g = s.game, me = g.players[0];
    const st = useHoldem.getState();
    let coins = 0, mission: boolean | null = null, missionCoins = 0, next: EventDef | null = null, place = me.busted ? me.place : 1, profit = 0;
    const won = !me.busted && (g.kind === "cash" ? false : g.winner === 0);
    if (g.kind === "cash") {
      profit = me.stack - g.start * me.buyins;
      coins = Math.max(0, Math.min(120, Math.floor(profit / (g.structure.levels[0].bb * 5))));
      place = 0;
      st.record((x) => { x.cashProfit += profit; return x; });
    } else {
      const lv = (g.players.slice(1).map((p) => p.level).sort((a, b) => LEVELS.indexOf(b as Level) - LEVELS.indexOf(a as Level))[0] ?? "easy") as Level;
      st.record((x) => {
        x.games++; x.byLevel[lv].p++;
        if (won) { x.wins++; x.byLevel[lv].w++; x.limits[g.limit] = (x.limits[g.limit] ?? 0) + 1; if (s.kind === "tour" && eventOf(s.event).main) x.mains++; }
        if (place <= 2 && g.players.length >= 4) x.cashes++;
        return x;
      });
      if (s.kind === "tour") {
        const e = eventOf(s.event);
        mission = missionDone(e.mission.id, s.track, won);
        if (won) { coins = e.coins; if (mission) missionCoins = e.mission.coins; st.clearEvent(s.event); next = eventOf(s.event + 1); }
        else coins = place === 2 && g.players.length >= 4 ? Math.round(e.coins * 0.4) : 5;
      } else if (s.kind === "daily") {
        const first = st.daily[s.day] === undefined;
        coins = first ? (place === 1 ? 150 : place === 2 ? 60 : place === 3 ? 25 : 10) : 5;
        st.dailyDone(s.day, place);
      } else {
        const base = sngCoins(g.players[1]?.level as Level ?? "medium", g.players.length, g.speed);
        coins = won ? base : place === 2 && g.players.length >= 4 ? Math.round(base * 0.4) : 5;
      }
    }
    // emblems for Main Event wins
    const mains = useHoldem.getState().stats.mains;
    for (const e of EMBLEMS) if (e.win && mains >= e.win) st.own("emblem", e.id);
    useProfile.getState().earnCoins(coins + missionCoins);
    st.save(null);
    setResult({ saved: s, place, won, coins, mission, missionCoins, next, profit, left });
    setScreen("result");
    play(won ? "champion" : g.kind === "cash" ? (profit > 0 ? "win" : "out") : "out", { gain: 0.7 });
    if (coins + missionCoins > 0) play("coin", { gain: 0.5, delay: 1.3 });
    void audio.playMusic(LOBBY, 1.5);
    analytics("holdem_end", { kind: s.kind, event: s.event, place, won });
  }, []);

  const leave = useCallback(() => {
    const s = useHoldem.getState().current;
    if (s && s.kind === "cash") { onEnd({ ...s, hand: null }, true); return; }
    toLobby();
  }, [onEnd, toLobby]);
  useEffect(() => {
    if (screen !== "table") { setMenu([]); return; }
    const cash = active?.kind === "cash";
    setMenu([{ id: "leave", label: cash ? "Leave the table (cash out)" : "Main menu", icon: cash ? "$" : "♠", onSelect: leave }]);
  }, [screen, active, setMenu, leave]);

  // dev-only hook for the clip recorder and QA
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __holdem?: unknown }).__holdem = {
      start: (n = 1) => playEvent(n), sng: () => playSng(), cash: () => playCash(), daily: () => playDaily(), screen: () => screen, state: () => useHoldem.getState().current,
      pace: (v: "relaxed" | "normal" | "fast") => useHoldem.getState().set({ pace: v }), stats: () => useHoldem.getState().stats, result: () => result, load: (s: Saved) => open(s),
      setup: (q: Partial<{ level: Level; seats: number; speed: Speed; limit: Limit; room: number }>) => useHoldem.getState().setSng({ ...useHoldem.getState().sng, ...q }),
    };
  }, [playEvent, playSng, playCash, playDaily, open, screen, result]);

  const meta = useMemo(() => (active ? metaOf(active, emblem) : null), [active, emblem]);
  return (
    <div className="hld-root">
      <style>{HOLDEM_CSS}{`.hld-felt{--felt-img:url("${cdn("/games/neon-ace-holdem/felt.webp")}")}`}</style>
      <ArtDefs />
      {screen === "home" && <Lobby ready={ready} onEvent={playEvent} onResume={(s) => open(s)} onDaily={playDaily} onSheet={(x) => { play("click", { gain: 0.4 }); setSheet(x); }} />}
      {screen === "table" && active && meta && (
        <Table key={tableKey} saved={active} meta={meta} back={back} pace={pace} fourColor={fourColor} helper={helper} hints={hints} autoNext={autoNext} paused={paused}
          onSave={onSave} onEnd={onEnd} onHand={onHand} />
      )}
      {screen === "result" && result && (
        <ResultScreen r={result} onNext={() => result.next && playEvent(result.next.n)} onRetry={() => { const s = result.saved; if (s.kind === "tour") playEvent(s.event); else if (s.kind === "cash") playCash(); else if (s.kind === "daily") playDaily(); else playSng(); }} onHome={toLobby} />
      )}
      <AnimatePresence>
        {sheet === "sng" && <SngSheet key="q" onClose={() => setSheet("")} onPlay={() => { setSheet(""); playSng(); }} />}
        {sheet === "cash" && <CashSheet key="c" onClose={() => setSheet("")} onPlay={() => { setSheet(""); playCash(); }} />}
        {sheet === "casinos" && <CasinosSheet key="l" onClose={() => setSheet("")} onPlay={(n) => { setSheet(""); playEvent(n); }} />}
        {sheet === "challenges" && <ChallengesSheet key="ch" onClose={() => setSheet("")} />}
        {sheet === "stats" && <StatsSheet key="s" onClose={() => setSheet("")} />}
        {sheet === "style" && <StyleSheet key="b" onClose={() => setSheet("")} />}
        {sheet === "rules" && <RulesSheet key="r" onClose={() => setSheet("")} />}
        {sheet === "settings" && <SettingsSheet key="t" onClose={() => setSheet("")} />}
        {banner && <motion.div key={banner} className="hld-banner" style={{ x: "-50%", y: "-50%" }} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>{banner}</motion.div>}
      </AnimatePresence>
      <span className="hidden" data-slug={slug} />
    </div>
  );
}

// ---------------------------------------------------------------- lobby
function Faces({ ps }: { ps: Rival[] }) {
  return <span className="hld-faces">{ps.map((p) => <span key={p.id} className="hld-mono" style={{ background: p.color }}>{p.initials}</span>)}</span>;
}
function Lobby({ ready, onEvent, onResume, onDaily, onSheet }: { ready: boolean; onEvent: (n: number) => void; onResume: (s: Saved) => void; onDaily: () => void; onSheet: (s: Sheet) => void }) {
  const st = useHoldem();
  const coins = useProfile((s) => s.coins);
  const n = st.event, e = eventOf(n);
  const ci = Math.min(CASINOS.length - 1, Math.floor((Math.min(n, DESIGNED) - 1) / PER_CASINO));
  const cur = st.current;
  const inCasino = n > DESIGNED ? 0 : ((n - 1) % PER_CASINO) + 1;
  const claimable = CHALLENGES.filter((c) => !st.claimed.includes(c.id) && c.done(st.stats, st.cleared)).length;
  const curText = cur ? (cur.kind === "tour" ? `Event ${cur.event} · ${eventOf(cur.event).name}` : cur.kind === "cash" ? "Cash game" : cur.kind === "daily" ? "Daily tournament" : "Sit & Go") : "";
  const day = today(), dailyPlace = st.daily[day];
  return (
    <div className="hld-scroll" style={{ ["--f1" as string]: e.casino.felt[0], ["--f2" as string]: e.casino.felt[1], ["--neon" as string]: e.casino.neon }}>
      <div className="hld-wrap">
        <h1 className="sr-only">Neon Ace Hold&apos;em — play Texas Hold&apos;em poker online against the computer</h1>
        <div className="hld-hero">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="hld-kicker">Texas Hold&apos;em · Las Vegas style</p>
              <p className="hld-logo mt-1 text-[clamp(42px,9.5vw,78px)]">NEON <span>ACE</span><br /><span className="text-[.55em] !text-[#ffd24d] [text-shadow:0_0_16px_rgba(255,210,77,.7)]">HOLD&apos;EM</span></p>
              <p className="mt-2 max-w-md text-[14px] leading-snug opacity-85">Sit down with sharp computer players, read the table, bluff, go all-in — and win your way up the Strip, casino by casino.</p>
            </div>
            <div className="flex items-end gap-1 pb-1" aria-hidden>
              {[cardOf(0, 14), cardOf(1, 14), cardOf(3, 13), cardOf(2, 13)].map((c, i) => <span key={c} style={{ transform: `rotate(${(i - 1.5) * 9}deg) translateY(${Math.abs(i - 1.5) * 5}px)` }}><MiniCard c={c} w={54} four={st.fourColor} /></span>)}
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-[1.35fr_1fr]">
            <div className="hld-pnl p-4">
              <p className="hld-kicker">{n > DESIGNED ? "Endless remix events" : `Casino Tour · ${e.casino.name} · event ${inCasino} of ${PER_CASINO}`}</p>
              <p className="hld-h2 mt-1 leading-tight">Event {n} · {e.name}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                <Faces ps={e.rivals} />
                <span>{e.seats === 2 ? `Heads-up vs ${e.rivals[0].name}` : `${e.seats} players`}</span>
                <span className={`hld-lv hld-lv-${e.levels[0]} !inline-flex !w-auto px-2 !h-5`}>{LV_LABEL[e.levels[0]]}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="hld-chip">{LIMIT_LABEL[e.limit]}</span><span className="hld-chip">{SPEEDS[e.speed].label}</span>
                {e.main && <span className="hld-chip !bg-[#ffd24d33]"><Crown className="size-3" /> Main Event</span>}
              </div>
              <p className="mt-2 text-[13px] opacity-85"><Medal className="mr-1 inline size-4 text-[#ffd24d]" />Bonus: {e.mission.text} (+{e.mission.coins})</p>
              <div className="mt-3 hld-prog"><b style={{ width: `${n > DESIGNED ? 100 : ((inCasino - 1) / PER_CASINO) * 100}%` }} /></div>
              <div className="mt-4 flex flex-wrap gap-2">
                {cur ? (
                  <>
                    <button type="button" className="hld-btn hld-gold inline-flex items-center gap-2" disabled={!ready} onClick={() => onResume(cur)}><Play className="size-4 fill-current" /> Continue</button>
                    {cur.kind === "tour" && <button type="button" className="hld-btn hld-plain inline-flex items-center gap-2" disabled={!ready} onClick={() => { useHoldem.getState().save(null); onEvent(n); }}><RotateCcw className="size-4" /> Event {n}</button>}
                  </>
                ) : <button type="button" className="hld-btn hld-gold inline-flex items-center gap-2 !px-7 !text-lg" disabled={!ready} onClick={() => onEvent(n)}><Play className="size-5 fill-current" /> Play event {n}</button>}
              </div>
              {cur && <p className="mt-2 text-[12px] opacity-70">In progress: {curText}</p>}
            </div>
            <div className="grid gap-3">
              <button type="button" className="hld-tile" onClick={() => onSheet("sng")}>
                <span className="hld-kicker"><Swords className="mr-1 inline size-4" />Sit &amp; Go</span>
                <span className="text-[13px] opacity-85">Heads-up to six players · Turbo, Hyper or Deep · No-Limit, Pot-Limit or Fixed-Limit</span>
                <span className="mt-auto inline-flex items-center gap-1 text-[13px] font-bold text-[#ffd24d]">Set up a tournament <ChevronRight className="size-4" /></span>
              </button>
              <button type="button" className="hld-tile" onClick={() => onSheet("cash")}>
                <span className="hld-kicker"><Wallet className="mr-1 inline size-4" />Cash game</span>
                <span className="text-[13px] opacity-85">Fixed blinds, rebuys, leave whenever you like — your profit turns into coins.</span>
              </button>
            </div>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Tile icon={CalendarDays} title="Daily tournament" text={dailyPlace ? `Today: ${ordinal(dailyPlace)}` : "Six players · bonus coins"} hot={!dailyPlace} onClick={onDaily} />
          <Tile icon={Crown} title="Casinos" text={`${Math.min(12, ci + 1)} of 12 open`} onClick={() => onSheet("casinos")} />
          <Tile icon={Trophy} title="Challenges" text={claimable ? `${claimable} reward${claimable > 1 ? "s" : ""} to claim` : `${st.claimed.length} of ${CHALLENGES.length} done`} hot={claimable > 0} onClick={() => onSheet("challenges")} />
          <Tile icon={BarChart3} title="Stats" text={`${st.stats.wins} wins · ${st.stats.handsWon} hands`} onClick={() => onSheet("stats")} />
          <Tile icon={Palette} title="Emblems & backs" text={`${st.emblems.length} emblems · ${st.backs.length} backs`} onClick={() => onSheet("style")} />
          <Tile icon={BookOpen} title="Rules" text="How to play · hand rankings" onClick={() => onSheet("rules")} />
          <Tile icon={Settings2} title="Table settings" text={`${st.pace} · ${st.fourColor ? "4-colour" : "2-colour"} deck`} onClick={() => onSheet("settings")} />
          <div className="hld-tile items-center justify-center !flex-row gap-2"><span className="block size-12 overflow-hidden rounded-full"><Emblem id={st.emblem} /></span><span className="text-[12px] opacity-80">Your emblem<br /><b className="text-[14px] opacity-100">{EMBLEMS.find((x) => x.id === st.emblem)?.name}</b></span></div>
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[12px] opacity-60"><CoinIcon size={16} /> {coins.toLocaleString()} coins · play-money chips only · progress is saved on this device</p>
      </div>
    </div>
  );
}

function Tile({ icon: Icon, title, text, onClick, hot }: { icon: typeof Crown; title: string; text: string; onClick: () => void; hot?: boolean }) {
  return (
    <button type="button" className="hld-tile relative" onClick={onClick}>
      <Icon className="size-6 text-[#ffd24d]" />
      <span className="text-[15px] font-bold">{title}</span>
      <span className="text-[12px] opacity-75">{text}</span>
      {hot && <span className="absolute top-3 right-3 size-3 rounded-full bg-[#ff4fd8] shadow-[0_0_10px_#ff4fd8]" />}
    </button>
  );
}

function Sheet({ title, kicker, children, onClose, wide }: { title: string; kicker?: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <motion.div className="hld-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="hld-sheet" style={wide ? { width: "min(780px,100%)" } : undefined} initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()}>
        <div className="hld-sheet-head">
          <span>{kicker && <small>{kicker}</small>}<b className="hld-sheet-title">{title}</b></span>
          <button type="button" className="hld-x" onClick={() => { play("click", { gain: 0.35 }); onClose(); }} aria-label="Close"><X className="size-5" /></button>
        </div>
        <div className="hld-sheet-body">{children}</div>
      </motion.div>
    </motion.div>
  );
}
function Seg<T extends string | number | boolean>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="hld-seg">{options.map(([v, l]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => { play("select", { gain: 0.3 }); onChange(v); }}>{l}</button>)}</div>;
}
function Row({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return <div className="grid gap-1.5"><span className="hld-kicker">{label}</span>{children}{note && <p className="text-[12px] opacity-70">{note}</p>}</div>;
}
function RoomRow({ room, onRoom }: { room: number; onRoom: (i: number) => void }) {
  const cleared = useHoldem((s) => s.cleared);
  const rooms = Math.min(CASINOS.length, Math.floor(cleared / PER_CASINO) + 1);
  return <Row label="Casino"><div className="hld-seg">{CASINOS.slice(0, rooms).map((c, i) => <button key={c.id} type="button" aria-pressed={i === room} onClick={() => { play("select", { gain: 0.3 }); onRoom(i); }}><span className="mr-1 inline-block size-3 rounded-full align-middle" style={{ background: c.felt[0], boxShadow: `0 0 6px ${c.neon}` }} />{c.name}</button>)}</div></Row>;
}
const LIMITS: [Limit, string][] = [["nl", "No-Limit"], ["pl", "Pot-Limit"], ["fl", "Fixed-Limit"]];
const LIMIT_TEXT: Record<Limit, string> = { nl: "Bet or raise any amount up to all your chips.", pl: "Raise at most the size of the pot.", fl: "Fixed bet sizes: one small bet before the turn, two after — a bet and three raises a round." };

function SngSheet({ onClose, onPlay }: { onClose: () => void; onPlay: () => void }) {
  const q = useHoldem((s) => s.sng);
  const set = (p: Partial<typeof q>) => useHoldem.getState().setSng({ ...q, ...p });
  return (
    <Sheet title="Sit & Go" kicker="Set up a tournament" onClose={onClose} wide>
      <div className="grid gap-4 text-[14px] sm:grid-cols-2">
        <Row label="Opponents" note={LV_TEXT[q.level]}><Seg value={q.level} options={LEVELS.map((l) => [l, LV_LABEL[l]])} onChange={(v) => set({ level: v })} /></Row>
        <Row label="Players" note={q.seats === 2 ? "Heads-up: just you and one opponent." : `You and ${q.seats - 1} opponents.`}><Seg value={q.seats} options={[[2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"]]} onChange={(v) => set({ seats: v })} /></Row>
        <Row label="Speed" note={SPEEDS[q.speed].text}><Seg value={q.speed} options={(["hyper", "turbo", "standard", "deep"] as Speed[]).map((s) => [s, SPEEDS[s].label])} onChange={(v) => set({ speed: v })} /></Row>
        <Row label="Betting" note={LIMIT_TEXT[q.limit]}><Seg value={q.limit} options={LIMITS} onChange={(v) => set({ limit: v })} /></Row>
        <div className="sm:col-span-2"><RoomRow room={q.room} onRoom={(i) => set({ room: i })} /></div>
        <div className="flex items-center justify-end gap-3 sm:col-span-2">
          <button type="button" className="hld-btn hld-gold inline-flex items-center gap-2" onClick={onPlay}><Play className="size-4 fill-current" /> Deal · <CoinIcon size={16} />{sngCoins(q.level, q.seats, q.speed)}</button>
        </div>
      </div>
    </Sheet>
  );
}
function CashSheet({ onClose, onPlay }: { onClose: () => void; onPlay: () => void }) {
  const q = useHoldem((s) => s.cash);
  const set = (p: Partial<typeof q>) => useHoldem.getState().setCash({ ...q, ...p });
  return (
    <Sheet title="Cash game" kicker="Fixed blinds · rebuys" onClose={onClose} wide>
      <div className="grid gap-4 text-[14px] sm:grid-cols-2">
        <Row label="Opponents" note={LV_TEXT[q.level]}><Seg value={q.level} options={LEVELS.map((l) => [l, LV_LABEL[l]])} onChange={(v) => set({ level: v })} /></Row>
        <Row label="Players"><Seg value={q.seats} options={[[2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"]]} onChange={(v) => set({ seats: v })} /></Row>
        <Row label="Blinds" note={`You buy in for ${fmt(q.bb * 100)} chips (100 big blinds).`}><Seg value={q.bb} options={[[20, "10/20"], [100, "50/100"], [400, "200/400"], [2000, "1K/2K"]]} onChange={(v) => set({ bb: v })} /></Row>
        <Row label="Betting" note={LIMIT_TEXT[q.limit]}><Seg value={q.limit} options={LIMITS} onChange={(v) => set({ limit: v })} /></Row>
        <div className="sm:col-span-2"><RoomRow room={q.room} onRoom={(i) => set({ room: i })} /></div>
        <p className="text-[12px] opacity-70 sm:col-span-2">Leave the table from the menu any time: every 5 big blinds of profit become a coin (up to 120).</p>
        <div className="flex items-center justify-end sm:col-span-2"><button type="button" className="hld-btn hld-gold inline-flex items-center gap-2" onClick={onPlay}><Play className="size-4 fill-current" /> Take a seat</button></div>
      </div>
    </Sheet>
  );
}

function CasinosSheet({ onClose, onPlay }: { onClose: () => void; onPlay: (n: number) => void }) {
  const st = useHoldem();
  const cur = Math.min(CASINOS.length - 1, Math.floor((Math.min(st.event, DESIGNED) - 1) / PER_CASINO));
  return (
    <Sheet title="The Casino Tour" kicker="1200 events · then endless remixes" onClose={onClose} wide>
      <div className="grid gap-2 sm:grid-cols-2">
        {CASINOS.map((c, i) => {
          const open = i <= cur, done = st.cleared >= (i + 1) * PER_CASINO;
          const at = Math.max(0, Math.min(PER_CASINO, st.cleared - i * PER_CASINO));
          return (
            <div key={c.id} className={`rounded-2xl border p-3 ${open ? "" : "opacity-55"}`} style={{ borderColor: `${c.neon}66`, background: `radial-gradient(ellipse 90% 120% at 20% 0%, ${c.felt[0]}, ${c.felt[1]})` }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[17px] font-black" style={{ color: c.neon, textShadow: `0 0 10px ${c.neon}88` }}>{c.name}</p>
                  <p className="text-[12px] opacity-85">Events {i * PER_CASINO + 1}–{(i + 1) * PER_CASINO} · {i === 0 ? "Easy players, three-handed" : i === 1 ? "Easy and Medium, four-handed" : i < 3 ? "Six-handed tables" : i < 4 ? "Pot-Limit and Fixed-Limit arrive" : i < 6 ? "Hard players join" : "Hard players, deep Main Events"}</p>
                </div>
                {done ? <Check className="size-5 shrink-0 text-[#7dffb3]" /> : open ? null : <Lock className="size-4 shrink-0" />}
              </div>
              <div className="mt-2 hld-prog"><b style={{ width: `${at}%` }} /></div>
              <div className="mt-2 flex items-center justify-between text-[12px]">
                <span>{at} / {PER_CASINO} events</span>
                {open && !done && i === cur && <button type="button" className="hld-btn hld-gold !min-h-8 !min-w-0 !px-3 !text-[13px]" onClick={() => onPlay(st.event)}>Event {st.event}</button>}
              </div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function ChallengesSheet({ onClose }: { onClose: () => void }) {
  const st = useHoldem();
  return (
    <Sheet title="Challenges" kicker="Earn coins" onClose={onClose}>
      <div className="grid gap-2">
        {CHALLENGES.map((c) => {
          const claimed = st.claimed.includes(c.id), done = c.done(st.stats, st.cleared);
          const pr = c.prog?.(st.stats, st.cleared);
          return (
            <div key={c.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.04] px-3 py-2">
              <Trophy className={`size-5 shrink-0 ${done ? "text-[#ffd24d]" : "opacity-40"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{c.text}</p>
                {pr && !done && <div className="mt-1 hld-prog"><b style={{ width: `${(pr[0] / pr[1]) * 100}%` }} /></div>}
              </div>
              {claimed ? <span className="hld-chip"><Check className="size-3" /> Done</span>
                : done ? <button type="button" className="hld-btn hld-gold !min-h-9 !min-w-0 !px-3 !text-[13px] inline-flex items-center gap-1" onClick={() => { useHoldem.getState().claim(c.id); useProfile.getState().earnCoins(c.coins); play("coin", { gain: 0.6 }); }}><CoinIcon size={15} />+{c.coins}</button>
                : <span className="inline-flex items-center gap-1 text-[12px] opacity-70"><CoinIcon size={14} />{c.coins}</span>}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function StatsSheet({ onClose }: { onClose: () => void }) {
  const s = useHoldem((x) => x.stats);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
  const rows: [string, string | number][] = [
    ["Tournaments won", `${s.wins} / ${s.games} (${pct(s.wins, s.games)})`], ["In the money (top 2)", s.cashes], ["Main Events won", s.mains],
    ["Hands played", fmt(s.hands)], ["Hands won", `${fmt(s.handsWon)} (${pct(s.handsWon, s.hands)})`], ["Showdowns won", `${s.showdownsWon} / ${s.showdowns}`],
    ["Biggest pot", fmt(s.biggestPot)], ["Players knocked out", s.kos], ["Cash game profit", fmt(s.cashProfit)],
    ["Straights · Flushes", `${s.straights} · ${s.flushes}`], ["Full houses · Quads", `${s.boats} · ${s.quads}`], ["Royal flushes", s.royal],
    ...LEVELS.map((l) => [`vs ${LV_LABEL[l]}`, `${s.byLevel[l].w} / ${s.byLevel[l].p} won`] as [string, string]),
  ];
  return (
    <Sheet title="Your stats" kicker="On this device" onClose={onClose}>
      <div className="grid gap-1">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 rounded-lg bg-white/[.04] px-3 py-1.5 text-[14px]"><span className="opacity-80">{k}</span><b>{v}</b></div>)}</div>
    </Sheet>
  );
}

function StyleSheet({ onClose }: { onClose: () => void }) {
  const st = useHoldem();
  const coins = useProfile((s) => s.coins);
  const buy = (kind: "back" | "emblem", id: string, price: number) => { if (useProfile.getState().spendCoins(price)) { st.own(kind, id); st.equip(kind, id); play("coin", { gain: 0.6 }); } else play("deny", { gain: 0.4 }); };
  return (
    <Sheet title="Emblems & card backs" kicker={`${coins.toLocaleString()} coins`} onClose={onClose} wide>
      <p className="hld-kicker mb-2">Your emblem</p>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {EMBLEMS.map((e) => {
          const own = st.emblems.includes(e.id), on = st.emblem === e.id;
          return (
            <div key={e.id} className={`flex flex-col items-center gap-1.5 rounded-2xl border p-2 ${on ? "border-[#ffd24d]" : "border-white/10"}`}>
              <span className="block size-14 overflow-hidden rounded-full"><Emblem id={e.id} /></span>
              <p className="text-center text-[11.5px] font-semibold leading-tight">{e.name}</p>
              {own ? <button type="button" className={`hld-btn !min-h-8 !min-w-0 !px-3 !text-[12px] ${on ? "hld-gold" : "hld-plain"}`} onClick={() => { st.equip("emblem", e.id); play("select", { gain: 0.35 }); }}>{on ? "In use" : "Use"}</button>
                : e.win ? <span className="text-center text-[11px] opacity-70"><Lock className="mr-0.5 inline size-3" />Win {e.win} Main Events</span>
                : <button type="button" className="hld-btn hld-plain !min-h-8 !min-w-0 !px-3 !text-[12px] inline-flex items-center gap-1" onClick={() => buy("emblem", e.id, e.price)}><CoinIcon size={13} />{e.price}</button>}
            </div>
          );
        })}
      </div>
      <p className="hld-kicker mt-4 mb-2">Card backs</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BACKS.map((b) => {
          const own = st.backs.includes(b.id), on = st.back === b.id;
          return (
            <div key={b.id} className={`flex flex-col items-center gap-2 rounded-2xl border p-3 ${on ? "border-[#ffd24d]" : "border-white/10"}`}>
              <span className="hld-mini" style={{ width: 64, height: 90 }}><CardBack back={b.id} /></span>
              <p className="text-center text-[13px] font-semibold">{b.name}</p>
              {own ? <button type="button" className={`hld-btn !min-h-9 !min-w-0 !px-3 !text-[13px] ${on ? "hld-gold" : "hld-plain"}`} onClick={() => { st.equip("back", b.id); play("select", { gain: 0.35 }); }}>{on ? "In use" : "Use"}</button>
                : <button type="button" className="hld-btn hld-plain !min-h-9 !min-w-0 !px-3 !text-[13px] inline-flex items-center gap-1" onClick={() => buy("back", b.id, b.price)}><CoinIcon size={15} />{b.price}</button>}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function SettingsSheet({ onClose }: { onClose: () => void }) {
  const st = useHoldem();
  return (
    <Sheet title="Table settings" onClose={onClose}>
      <div className="grid gap-4">
        <Row label="Table speed"><Seg value={st.pace} options={[["relaxed", "Relaxed"], ["normal", "Normal"], ["fast", "Fast"]]} onChange={(v) => st.set({ pace: v })} /></Row>
        <Row label="Deck" note="A four-colour deck shows diamonds in blue and clubs in green, so suits never get mixed up."><Seg value={st.fourColor} options={[[false, "Two colours"], [true, "Four colours"]]} onChange={(v) => st.set({ fourColor: v })} /></Row>
        <Row label="Show my hand's name"><Seg value={st.helper} options={[[true, "On"], [false, "Off"]]} onChange={(v) => st.set({ helper: v })} /></Row>
        <Row label="Hint button"><Seg value={st.hints} options={[[true, "Show"], [false, "Hide"]]} onChange={(v) => st.set({ hints: v })} /></Row>
        <Row label="Next hand"><Seg value={st.autoNext} options={[[true, "Deals by itself"], [false, "Press Next hand"]]} onChange={(v) => st.set({ autoNext: v })} /></Row>
        <p className="text-[12px] opacity-70">Keys: F fold · C or Space check / call · R or Enter raise · ↑ ↓ raise size · A all-in · H hint · N next hand · Esc pause.</p>
      </div>
    </Sheet>
  );
}

function R({ h, children }: { h: string; children: React.ReactNode }) {
  return <div className="rounded-xl bg-white/[.04] px-3 py-2"><p className="text-[15px] font-black text-[#ffe08a]">{h}</p><div className="mt-1 grid gap-1 text-[13.5px] leading-snug opacity-90">{children}</div></div>;
}
function RulesSheet({ onClose }: { onClose: () => void }) {
  const [ranks, setRanks] = useState(false);
  const four = useHoldem((s) => s.fourColor);
  if (ranks) return <RanksSheet four={four} onClose={() => setRanks(false)} />;
  return (
    <Sheet title="How to play Texas Hold'em" kicker="The full rules" onClose={onClose} wide>
      <div className="grid gap-2">
        <button type="button" className="hld-btn hld-gold !min-h-10" onClick={() => setRanks(true)}>See the hand rankings</button>
        <R h="The aim"><p>Win chips. Each hand, you make the best five-card hand from your two private cards (hole cards) and five shared cards on the board — or make everyone else fold.</p></R>
        <R h="Blinds and the button"><p>The dealer button moves one player to the left each hand. The next player posts the small blind and the one after the big blind, so there&apos;s something to play for. Heads-up, the button posts the small blind. In tournaments the blinds go up every few hands, and later levels add an ante that everyone posts.</p></R>
        <R h="The betting rounds"><p><b>Preflop</b>: two cards each; the player left of the big blind acts first (heads-up, the button). <b>Flop</b>: three board cards. <b>Turn</b>: a fourth. <b>River</b>: a fifth. After the flop, the first player still in left of the button acts first. A card is burned before each street.</p><p>On your turn: <b>fold</b> (give up the hand), <b>check</b> (pass, if nobody has bet), <b>call</b> (match the bet), or <b>bet / raise</b>. A round ends when everyone still in has matched the last bet.</p></R>
        <R h="Bet sizes"><p><b>No-Limit</b>: a bet is at least the big blind, a raise at least as big as the last bet or raise, and you can always go all-in. <b>Pot-Limit</b>: the most you can raise is the size of the pot after your call. <b>Fixed-Limit</b>: bets and raises are one small bet (the big blind) before the turn and two after; a round allows a bet and three raises.</p><p>An all-in raise smaller than a full raise doesn&apos;t re-open the betting: players who already acted can only call or fold.</p></R>
        <R h="All-in and side pots"><p>If you can&apos;t match a bet, you can call all-in for what you have. You can win only what you matched from each player; the rest goes into a side pot between the players who put more in. A bet nobody calls comes back to the bettor.</p></R>
        <R h="The showdown"><p>When the betting is done on the river, the hands are shown and the best five-card hand wins the pot (each side pot goes to the best hand among the players in it). Equal hands split the pot; an odd chip goes to the first winner left of the button. If everyone else folds, the last player wins without showing. When nobody can bet any more because players are all-in, the hands are turned face up and the rest of the board is dealt.</p></R>
        <R h="Tournaments and cash games"><p>In a <b>Sit &amp; Go</b> everyone starts with the same chips; when you run out you&apos;re out, and the last player with chips wins. The top two are paid in bigger tables. In a <b>cash game</b> the blinds never change and you can buy back in or leave with your chips any time.</p></R>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- the result
function ResultScreen({ r, onNext, onRetry, onHome }: { r: Result; onNext: () => void; onRetry: () => void; onHome: () => void }) {
  const s = r.saved, g = s.game;
  const e = s.kind === "tour" ? eventOf(s.event) : null;
  const casino = e ? e.casino : CASINOS[Math.max(0, Math.min(CASINOS.length - 1, s.room))];
  const [left, setLeft] = useState(r.won && r.next ? 8 : 0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => { if (left === 1) onNext(); setLeft((x) => x - 1); }, 1000);
    return () => clearTimeout(t);
  }, [left, onNext]);
  const cash = g.kind === "cash";
  const head = cash ? (r.profit > 0 ? `You cash out +${fmt(r.profit)}` : r.profit < 0 ? `You leave down ${fmt(-r.profit)}` : "You leave even") : r.won ? "You win the tournament!" : `You finish ${ordinal(r.place)}`;
  const order = [...g.players.map((p, i) => ({ p, i }))].sort((a, b) => (a.p.place || 1) - (b.p.place || 1) || b.p.stack - a.p.stack);
  return (
    <div className="hld-scroll">
      <div className="hld-wrap">
        <motion.div className="hld-hero text-center" style={{ ["--f1" as string]: casino.felt[0], ["--f2" as string]: casino.felt[1], ["--neon" as string]: casino.neon }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <p className="hld-kicker">{e ? `Event ${s.event} · ${e.name}` : cash ? `Cash game · ${casino.name}` : s.kind === "daily" ? "Daily tournament" : `Sit & Go · ${casino.name}`} · {LIMIT_LABEL[g.limit]}</p>
          <p className={`hld-logo mt-2 text-[clamp(30px,7vw,52px)] ${r.won || r.profit > 0 ? "hld-shine" : ""}`}>{head}</p>
          {!cash && (
            <div className="mx-auto mt-4 grid max-w-md gap-1.5 text-left">
              {order.map(({ p, i }) => (
                <div key={i} className={`hld-pnl flex items-center justify-between gap-2 px-4 py-1.5 text-[14px] ${i === 0 ? "!border-[#ffd24d]" : ""}`}>
                  <b className="w-10">{ordinal(p.busted ? p.place : 1)}</b>
                  <span className="flex-1">{i === 0 ? "You" : p.name}</span>
                  {!p.busted && <span className="opacity-75">{fmt(p.stack)}</span>}
                </div>
              ))}
            </div>
          )}
          {e && (
            <div className="hld-pnl mx-auto mt-3 flex max-w-md items-center justify-between gap-2 px-4 py-2 text-left text-[13px]">
              <span><Medal className="mr-1 inline size-4 text-[#ffd24d]" />Bonus: {e.mission.text}</span>
              <b className={r.mission ? "text-[#7dffb3]" : "opacity-60"}>{r.mission ? `✓ +${r.missionCoins}` : "✗"}</b>
            </div>
          )}
          <p className="mt-4 inline-flex items-center gap-2 text-[22px] font-bold"><CoinIcon size={26} /> +{r.coins + r.missionCoins}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {r.won && r.next ? (
              <button type="button" className="hld-btn hld-gold inline-flex items-center gap-2 !text-lg" onClick={onNext}><Sparkles className="size-5" /> Event {r.next.n} · {r.next.name}{left > 0 ? ` in ${left}` : ""}</button>
            ) : (
              <button type="button" className="hld-btn hld-gold inline-flex items-center gap-2 !text-lg" onClick={onRetry}><RotateCcw className="size-5" /> {s.kind === "tour" ? "Try again" : cash ? "New table" : "Play again"}</button>
            )}
            <button type="button" className="hld-btn hld-plain" onClick={onHome}>Lobby</button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
