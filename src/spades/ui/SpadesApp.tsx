"use client";
// Spades Night — a professional Spades club against the computer: you and your partner against two opponents (Easy,
// Medium or Hard), with every standard rule — Nil, Blind Nil with the card swap, bags and the bag penalty, breaking
// spades, the 2♣ lead, the −200 mercy rule, 10-for-200 — and the Solo, Whiz, Mirror and Suicide variants. The club
// ladder is 1200 named tables across twelve clubs (then endless remixes), each a full match with a bonus mission;
// Quick match sets up any table and house rules.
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
import { cardOf } from "../cards";
import { DEFAULT_RULES, MODE_LABEL, bid, deal, look, newMatch, swap, swapper, teamOf, type MatchState, type Mode, type Rules, type TeamResult } from "../rules";
import { chooseBid, chooseSwap, type Level } from "../ai";
import { CLUBS, DESIGNED, PER_CLUB, PLAYERS, tableOf, type MissionId, type Player, type TableDef } from "../circuit";
import { useSpades, useSpadesHydrated, type Saved, type Stats } from "../save";
import { LOBBY, SPADES_SFX, TABLE_TRACKS, UI_SOUNDS, play, sfxName, trackName } from "../sound";
import Table, { type TableMeta } from "./Table";
import { BACKS, CardBack, CardDefs, MiniCard } from "./CardArt";
import { SPADES_CSS } from "./styles";

const LEVELS: Level[] = ["easy", "medium", "hard"];
const LV_LABEL: Record<Level, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
const MODES: Mode[] = ["partners", "solo", "whiz", "mirror", "suicide"];
const MODE_TEXT: Record<Mode, string> = {
  partners: "Classic Spades: you and the player opposite against the other two. Bid 1–13 or Nil.",
  solo: "Cutthroat: everyone plays for themselves and scores alone.",
  whiz: "Bid exactly the number of spades you hold — or Nil. No Blind Nil.",
  mirror: "Your bid is always the number of spades you hold (none = Nil).",
  suicide: "In each team one partner must bid Nil and the other at least 4.",
};
const YOU: Player = { id: "you", name: "You", initials: "You", color: "#c47a45" };
const byId = (id: string) => PLAYERS.find((p) => p.id === id) ?? PLAYERS[0];
const quickCoins = (lv: Level, r: Rules) => Math.round({ easy: 20, medium: 35, hard: 60 }[lv] * Math.max(0.6, r.target / 500) * (r.mode === "solo" ? 1.2 : 1));

interface Challenge { id: string; text: string; coins: number; done: (s: Stats, cleared: number) => boolean; prog?: (s: Stats, cleared: number) => [number, number] }
const CHALLENGES: Challenge[] = [
  { id: "win1", text: "Win your first match", coins: 50, done: (s) => s.matchWins >= 1 },
  { id: "nil1", text: "Make a Nil", coins: 60, done: (s) => s.nilsMade >= 1 },
  { id: "set1", text: "Set the other side", coins: 60, done: (s) => s.setThem >= 1 },
  { id: "medium", text: "Beat Medium opponents", coins: 100, done: (s) => s.byLevel.medium.w >= 1 },
  { id: "streak5", text: "Make your bid 5 hands in a row", coins: 120, done: (s) => s.bestStreak >= 5, prog: (s) => [Math.min(5, s.bestStreak), 5] },
  { id: "whiz", text: "Win a Whiz match", coins: 120, done: (s) => (s.modes.whiz ?? 0) >= 1 },
  { id: "mirror", text: "Win a Mirror match", coins: 120, done: (s) => (s.modes.mirror ?? 0) >= 1 },
  { id: "suicide", text: "Win a Suicide match", coins: 150, done: (s) => (s.modes.suicide ?? 0) >= 1 },
  { id: "solo", text: "Win a Solo (cutthroat) match", coins: 150, done: (s) => (s.modes.solo ?? 0) >= 1 },
  { id: "big", text: "Score 150 or more in one hand", coins: 150, done: (s) => s.bestHand >= 150 },
  { id: "blind1", text: "Make a Blind Nil", coins: 200, done: (s) => s.blindMade >= 1 },
  { id: "nil10", text: "Make 10 Nils", coins: 200, done: (s) => s.nilsMade >= 10, prog: (s) => [Math.min(10, s.nilsMade), 10] },
  { id: "win10", text: "Win 10 matches", coins: 200, done: (s) => s.matchWins >= 10, prog: (s) => [Math.min(10, s.matchWins), 10] },
  { id: "hands100", text: "Play 100 hands", coins: 200, done: (s) => s.hands >= 100, prog: (s) => [Math.min(100, s.hands), 100] },
  { id: "hard", text: "Beat Hard opponents", coins: 250, done: (s) => s.byLevel.hard.w >= 1 },
  { id: "set25", text: "Set the other side 25 times", coins: 300, done: (s) => s.setThem >= 25, prog: (s) => [Math.min(25, s.setThem), 25] },
  { id: "hard10", text: "Beat Hard opponents 10 times", coins: 600, done: (s) => s.byLevel.hard.w >= 10, prog: (s) => [Math.min(10, s.byLevel.hard.w), 10] },
  { id: "win50", text: "Win 50 matches", coins: 600, done: (s) => s.matchWins >= 50, prog: (s) => [Math.min(50, s.matchWins), 50] },
  ...CLUBS.map((l, i) => ({ id: `club-${l.id}`, text: `Clear ${l.name}`, coins: 300 + i * 50, done: (_: Stats, c: number) => c >= (i + 1) * PER_CLUB, prog: (_: Stats, c: number) => [Math.max(0, Math.min(PER_CLUB, c - i * PER_CLUB)), PER_CLUB] as [number, number] })),
];

/** did the finished match meet its bonus mission? (team 0 is you, with your partner) */
function missionDone(id: MissionId, m: MatchState): boolean {
  if (m.winner !== 0) return false;
  const mine = m.hands.map((h) => h.results.find((t) => t.seats.includes(0))!);
  switch (id) {
    case "nil": return mine.some((t) => t.nils.some((n) => n.made));
    case "noset": return !mine.some((t) => t.set);
    case "margin": return m.scores[0] - Math.max(...m.scores.slice(1)) >= 150;
    case "nobags": return !mine.some((t) => t.lines.some((l) => l.label.includes("penalty")));
    case "setthem": return m.hands.some((h) => h.results.some((t) => !t.seats.includes(0) && t.set));
    case "quick": return m.hands.length <= 8;
    case "exact": return mine.filter((t) => t.bid > 0 && t.won === t.bid).length >= 2;
  }
}

function newSaved(kind: Saved["kind"], table: number, level: Level, partnerLevel: Level, rules: Rules, cast: [string, string, string], room: number): Saved {
  return { kind, table, level, partnerLevel, rules, cast, room, match: newMatch(rules, Math.floor(Math.random() * 4) as 0 | 1 | 2 | 3), hand: null, started: Date.now() };
}
function quickCast(): [string, string, string] {
  const ids = PLAYERS.map((p) => p.id);
  for (let k = ids.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [ids[k], ids[j]] = [ids[j], ids[k]]; }
  return [ids[0], ids[1], ids[2]];
}
function metaOf(s: Saved): TableMeta {
  const club = s.kind === "club" ? tableOf(s.table).club : CLUBS[Math.max(0, Math.min(CLUBS.length - 1, s.room))];
  const d = s.kind === "club" ? tableOf(s.table) : null;
  const [p, w, e] = s.cast.map(byId);
  const solo = s.rules.mode === "solo";
  return {
    title: d ? `Table ${s.table} · ${d.name}` : "Quick match", sub: club.name,
    players: [YOU, w, p, e], levels: [s.level, s.level, solo ? s.level : s.partnerLevel, s.level],
    felt: club.felt, accent: club.accent, music: club.music, mission: d ? d.mission : null,
  };
}

interface Result { saved: Saved; won: boolean; coins: number; mission: boolean | null; missionCoins: number; next: TableDef | null }
type Sheet = "" | "quick" | "clubs" | "challenges" | "stats" | "backs" | "rules" | "settings";

export default function SpadesApp({ slug }: { slug: string; title: string }) {
  const ready = useSpadesHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused } = usePlayer();
  // narrow subscriptions: the table saves on every move, and that must not re-render the whole app
  const back = useSpades((x) => x.back), hints = useSpades((x) => x.hints), speed = useSpades((x) => x.speed), oneTap = useSpades((x) => x.oneTap), lowFirst = useSpades((x) => x.lowFirst);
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
    loadRef.current(0.4, "Dimming the club lights");
    void audio.preload(UI_SOUNDS.map(sfxName), [LOBBY]);
    void audio.playMusic(LOBBY);
    // the table's sounds and first tracks download while you look at the lobby
    void audio.preload(SPADES_SFX.map(sfxName), [], undefined, NEXT);
    audio.warmMusic([trackName(TABLE_TRACKS[0]), trackName(TABLE_TRACKS[1])]);
  }, []);
  useEffect(() => { if (ready) setLoading(null); }, [ready, setLoading]);
  useEffect(() => { setInRound(screen === "table"); setImmersive(screen === "table"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(""), 2600); return () => clearTimeout(t); }, [banner]);
  useEffect(() => {
    const want = new URLSearchParams(window.location.search).get("mode");
    if (want === "easy" || want === "medium" || want === "hard") {
      // the game page's Easy / Medium / Hard buttons: a quick match at that level, ready to deal
      const q = useSpades.getState().quick;
      useSpades.getState().setQuick({ ...q, level: want });
      setSheet("quick"); // eslint-disable-line react-hooks/set-state-in-effect
    }
  }, []);

  // ---------------------------------------------------------------- matches
  const open = useCallback((s: Saved, announce?: string) => {
    useSpades.getState().save(s);
    setActive(s); setResult(null); setSheet(""); setTableKey((k) => k + 1);
    setScreen("table");
    if (announce) setBanner(announce);
    play("click", { gain: 0.45 });
    analytics("spades_start", { kind: s.kind, table: s.table, level: s.level, mode: s.rules.mode });
  }, []);
  const playTable = useCallback((n: number) => {
    const d = tableOf(n);
    open(newSaved("club", n, d.level, d.partnerLevel, d.rules, [d.partner.id, d.opps[0].id, d.opps[1].id], 0), `Table ${n} · ${d.name}`);
  }, [open]);
  const playQuick = useCallback(() => {
    const q = useSpades.getState().quick;
    const cast = quickCast();
    open(newSaved("quick", 0, q.level, q.partnerLevel, q.rules, cast, q.room), q.rules.mode === "solo" ? "Quick match · Solo" : `Quick match with ${byId(cast[0]).name.split(" ")[0]}`);
  }, [open]);
  const toLobby = useCallback(() => {
    setScreen("home"); setActive(null); setResult(null);
    void audio.playMusic(LOBBY, 1);
  }, []);
  const restart = useCallback(() => {
    const s = active ?? useSpades.getState().current;
    if (!s) return;
    open(newSaved(s.kind, s.table, s.level, s.partnerLevel, s.rules, s.cast, s.room));
  }, [active, open]);
  useEffect(() => {
    if (screen !== "table") { setMenu([]); return; }
    setMenu([{ id: "restart", label: "Restart match", icon: "↻", onSelect: restart }, { id: "lobby", label: "Main menu", icon: "♠", onSelect: toLobby }]);
  }, [screen, setMenu, restart, toLobby]);

  const onSave = useCallback((s: Saved) => { useSpades.getState().save(s); }, []);
  const onHand = useCallback((results: TeamResult[]) => {
    const r0 = results.find((t) => t.seats.includes(0))!;
    useSpades.getState().record((st) => {
      st.hands++;
      if (r0.bid > 0) { if (r0.set) { st.sets++; st.streak = 0; } else { st.made++; st.streak++; st.bestStreak = Math.max(st.bestStreak, st.streak); } }
      for (const n of r0.nils) if (n.seat === 0) { st.nils++; if (n.made) st.nilsMade++; if (n.blind) { st.blindNils++; if (n.made) st.blindMade++; } }
      st.bags += r0.bags;
      if (r0.lines.some((l) => l.label.includes("penalty"))) st.penalties++;
      if (results.some((t) => t.team !== r0.team && t.set)) st.setThem++;
      st.points += r0.points; st.bestHand = Math.max(st.bestHand, r0.points);
      return st;
    });
  }, []);
  const onEnd = useCallback((s: Saved) => {
    const m = s.match, won = m.winner === teamOf(s.rules, 0);
    const st = useSpades.getState();
    st.record((x) => {
      x.matches++; x.byLevel[s.level].p++;
      if (won) { x.matchWins++; x.byLevel[s.level].w++; x.modes[s.rules.mode] = (x.modes[s.rules.mode] ?? 0) + 1; }
      return x;
    });
    let coins = 0, mission: boolean | null = null, missionCoins = 0, next: TableDef | null = null;
    if (s.kind === "club") {
      const d = tableOf(s.table);
      mission = missionDone(d.mission.id, m);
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
    analytics("spades_end", { kind: s.kind, table: s.table, won, level: s.level, mode: s.rules.mode });
  }, []);

  // dev-only hook for the card clip recorder and QA
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __spades?: unknown }).__spades = {
      start: (n = 1) => playTable(n), quick: () => playQuick(), screen: () => screen, state: () => useSpades.getState().current,
      speed: (v: "relaxed" | "normal" | "fast") => useSpades.getState().set({ speed: v }), stats: () => useSpades.getState().stats, result: () => result,
      rules: (r: Partial<Rules>, level?: Level) => { const q = useSpades.getState().quick; useSpades.getState().setQuick({ ...q, level: level ?? q.level, rules: { ...q.rules, ...r } }); },
      load: (s: Saved) => open(s),
      // a club table whose first hand is already dealt and bid (the Hard player bids for you): straight to the tricks
      demo: (n = 14) => {
        const d = tableOf(n);
        const s = newSaved("club", n, d.level, d.partnerLevel, d.rules, [d.partner.id, d.opps[0].id, d.opps[1].id], 0);
        let h = deal(s.match.dealer, Math.random);
        const lv: Level[] = ["hard", d.level, d.partnerLevel, d.level];
        while (h.phase === "bid" || h.phase === "exchange") {
          if (h.phase === "bid") { const t = h.turn; h = bid(s.rules, look(h, t), t, chooseBid(s.rules, h, t, lv[t], Math.random), s.match.scores); }
          else { const w = swapper(h)!; h = swap(s.rules, h, w, chooseSwap(h, w, h.swaps[0].step === 0)); }
        }
        open({ ...s, hand: h });
      },
    };
  }, [playTable, playQuick, open, screen, result]);

  const meta = useMemo(() => (active ? metaOf(active) : null), [active]);
  return (
    <div className="spd-root">
      <style>{SPADES_CSS}{`.spd-felt{--felt-img:url("${cdn("/games/spades-night/felt.webp")}")}`}</style>
      <CardDefs />
      {screen === "home" && (
        <Lobby ready={ready} onTable={playTable} onResume={(s) => open(s)} onQuick={() => { play("click", { gain: 0.4 }); setSheet("quick"); }} onSheet={(x) => { play("click", { gain: 0.4 }); setSheet(x); }} />
      )}
      {screen === "table" && active && meta && (
        <Table key={tableKey} saved={active} meta={meta} back={back} hints={hints} speed={speed} oneTap={oneTap} lowFirst={lowFirst} paused={paused}
          onSave={onSave} onEnd={onEnd} onHand={onHand} />
      )}
      {screen === "result" && result && (
        <ResultScreen r={result} onNext={() => result.next && playTable(result.next.n)} onRetry={() => { const s = result.saved; if (s.kind === "club") playTable(s.table); else open(newSaved("quick", 0, s.level, s.partnerLevel, s.rules, quickCast(), s.room)); }} onHome={toLobby} />
      )}
      <AnimatePresence>
        {sheet === "quick" && <QuickSheet key="q" onClose={() => setSheet("")} onPlay={() => { setSheet(""); playQuick(); }} />}
        {sheet === "clubs" && <ClubsSheet key="l" onClose={() => setSheet("")} onPlay={(n) => { setSheet(""); playTable(n); }} />}
        {sheet === "challenges" && <ChallengesSheet key="c" onClose={() => setSheet("")} />}
        {sheet === "stats" && <StatsSheet key="s" onClose={() => setSheet("")} />}
        {sheet === "backs" && <BacksSheet key="b" onClose={() => setSheet("")} />}
        {sheet === "rules" && <RulesSheet key="r" onClose={() => setSheet("")} />}
        {sheet === "settings" && <SettingsSheet key="t" onClose={() => setSheet("")} />}
        {banner && <motion.div key={banner} className="spd-banner" style={{ x: "-50%", y: "-50%" }} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>{banner}</motion.div>}
      </AnimatePresence>
      <span className="hidden" data-slug={slug} />
    </div>
  );
}

// ---------------------------------------------------------------- lobby
function Faces({ ps }: { ps: Player[] }) {
  return <span className="spd-faces">{ps.map((p) => <span key={p.id} className="spd-mono" style={{ background: p.color }}>{p.initials}</span>)}</span>;
}
function Lobby({ ready, onTable, onResume, onQuick, onSheet }: { ready: boolean; onTable: (n: number) => void; onResume: (s: Saved) => void; onQuick: () => void; onSheet: (s: Sheet) => void }) {
  const sp = useSpades();
  const coins = useProfile((s) => s.coins);
  const n = sp.table, d = tableOf(n);
  const ci = Math.min(CLUBS.length - 1, Math.floor((Math.min(n, DESIGNED) - 1) / PER_CLUB));
  const cur = sp.current;
  const inClub = n > DESIGNED ? 0 : ((n - 1) % PER_CLUB) + 1;
  const claimable = CHALLENGES.filter((c) => !sp.claimed.includes(c.id) && c.done(sp.stats, sp.cleared)).length;
  const curMeta = cur ? (cur.kind === "club" ? `Table ${cur.table} · ${tableOf(cur.table).name}` : `Quick match · ${LV_LABEL[cur.level]}`) : "";
  const solo = d.rules.mode === "solo";
  return (
    <div className="spd-scroll" style={{ ["--f1" as string]: d.club.felt[0], ["--f2" as string]: d.club.felt[1] }}>
      <div className="spd-wrap">
        <h1 className="sr-only">Spades Night — play Spades online with a partner against the computer</h1>
        <div className="spd-hero">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="spd-logo text-[clamp(44px,10vw,80px)]"><small>The card club</small>Spades<br /><span className="text-[.6em] text-[#f0b48a]">Night</span></p>
              <p className="mt-2 max-w-md text-[14px] leading-snug opacity-85">Classic partnership Spades with sharp computer players — bid, go Nil, break spades, dodge the bags and climb twelve clubs.</p>
            </div>
            <div className="flex items-end gap-1 pb-1" aria-hidden>
              {[14, 13, 12, 11].map((r, i) => <span key={r} style={{ transform: `rotate(${(i - 1.5) * 8}deg) translateY(${Math.abs(i - 1.5) * 5}px)` }}><MiniCard c={cardOf(0, r)} w={56} /></span>)}
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-[1.3fr_1fr]">
            <div className="spd-pnl p-4">
              <p className="spd-kicker">{n > DESIGNED ? "Endless remix tables" : `${d.club.name} · table ${inClub} of ${PER_CLUB}`}</p>
              <p className="spd-h2 mt-1 leading-tight">Table {n} · {d.name}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[13px]">
                {!solo && <><Faces ps={[d.partner]} /><span>Partner <b>{d.partner.name.split(" ")[0]}</b> <span className={`spd-lv spd-lv-${d.partnerLevel}`}>{LV_LABEL[d.partnerLevel]}</span></span><span className="opacity-60">vs</span></>}
                <Faces ps={solo ? [d.partner, d.opps[0], d.opps[1]] : [d.opps[0], d.opps[1]]} />
                <span>{solo ? "Three rivals" : `${d.opps[0].name.split(" ")[0]} & ${d.opps[1].name.split(" ")[0]}`} <span className={`spd-lv spd-lv-${d.level}`}>{LV_LABEL[d.level]}</span></span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="spd-chip">{MODE_LABEL[d.rules.mode]}</span><span className="spd-chip">to {d.rules.target}</span>
                {d.rules.twoClubs && <span className="spd-chip">2♣ leads</span>}{d.rules.tenFor200 && <span className="spd-chip">10 for 200</span>}
                {d.name.endsWith("Showdown") && <span className="spd-chip !bg-[#f0b48a33]"><Crown className="size-3" /> Showdown</span>}
              </div>
              <p className="mt-2 text-[13px] opacity-85"><Medal className="mr-1 inline size-4 text-[#f0b48a]" />Bonus: {d.mission.text} (+{d.mission.coins})</p>
              <div className="mt-3 spd-prog"><b style={{ width: `${n > DESIGNED ? 100 : ((inClub - 1) / PER_CLUB) * 100}%` }} /></div>
              <div className="mt-4 flex flex-wrap gap-2">
                {cur ? (
                  <>
                    <button type="button" className="spd-btn spd-btn-gold inline-flex items-center gap-2" disabled={!ready} onClick={() => onResume(cur)}><Play className="size-4 fill-current" /> Continue</button>
                    <button type="button" className="spd-btn inline-flex items-center gap-2" disabled={!ready} onClick={() => { useSpades.getState().save(null); onTable(n); }}><RotateCcw className="size-4" /> Table {n}</button>
                  </>
                ) : <button type="button" className="spd-btn spd-btn-gold inline-flex items-center gap-2 !px-7 !text-lg" disabled={!ready} onClick={() => onTable(n)}><Play className="size-5 fill-current" /> Play table {n}</button>}
              </div>
              {cur && <p className="mt-2 text-[12px] opacity-70">In progress: {curMeta}</p>}
            </div>
            <button type="button" className="spd-tile" onClick={onQuick}>
              <span className="spd-kicker"><Swords className="mr-1 inline size-4" />Quick match</span>
              <span className="spd-h2">Set your table</span>
              <span className="text-[13px] opacity-80">Easy, Medium or Hard players · Partners, Solo, Whiz, Mirror or Suicide · to 250, 300, 500 or 1000 · your house rules.</span>
              <span className="mt-auto inline-flex items-center gap-1 text-[13px] font-bold text-[#f0b48a]">Set up a table <ChevronRight className="size-4" /></span>
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Tile icon={Crown} title="Clubs" text={`${Math.min(12, ci + 1)} of 12 open`} onClick={() => onSheet("clubs")} />
          <Tile icon={Trophy} title="Challenges" text={claimable ? `${claimable} reward${claimable > 1 ? "s" : ""} to claim` : `${sp.claimed.length} of ${CHALLENGES.length} done`} hot={claimable > 0} onClick={() => onSheet("challenges")} />
          <Tile icon={BarChart3} title="Stats" text={`${sp.stats.matchWins} wins · ${sp.stats.nilsMade} Nils`} onClick={() => onSheet("stats")} />
          <Tile icon={Palette} title="Card backs" text={`${sp.backs.length} of ${BACKS.length} owned`} onClick={() => onSheet("backs")} />
          <Tile icon={BookOpen} title="Rules" text="Every rule and variant" onClick={() => onSheet("rules")} />
          <Tile icon={Settings2} title="Table settings" text={`${sp.oneTap ? "One-tap play" : "Tap twice to play"} · ${sp.speed}`} onClick={() => onSheet("settings")} />
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-[12px] opacity-60"><CoinIcon size={16} /> {coins.toLocaleString()} coins · progress is saved on this device</p>
      </div>
    </div>
  );
}

function Tile({ icon: Icon, title, text, onClick, hot }: { icon: typeof Crown; title: string; text: string; onClick: () => void; hot?: boolean }) {
  return (
    <button type="button" className="spd-tile relative" onClick={onClick}>
      <Icon className="size-6 text-[#f0b48a]" />
      <span className="text-[16px] font-bold">{title}</span>
      <span className="text-[12px] opacity-75">{text}</span>
      {hot && <span className="absolute top-3 right-3 size-3 rounded-full bg-[#ff6b5e] shadow-[0_0_10px_#ff6b5e]" />}
    </button>
  );
}

function Sheet({ title, kicker, children, onClose, wide }: { title: string; kicker?: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <motion.div className="spd-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="spd-sheet" style={wide ? { width: "min(760px,100%)" } : undefined} initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()}>
        <div className="spd-sheet-head">
          <span>{kicker && <small>{kicker}</small>}<b>{title}</b></span>
          <button type="button" className="spd-x" onClick={() => { play("click", { gain: 0.35 }); onClose(); }} aria-label="Close"><X className="size-5" /></button>
        </div>
        <div className="spd-sheet-body">{children}</div>
      </motion.div>
    </motion.div>
  );
}

function Seg<T extends string | number | boolean>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return <div className="spd-seg">{options.map(([v, l]) => <button key={String(v)} type="button" aria-pressed={v === value} onClick={() => { play("select", { gain: 0.3 }); onChange(v); }}>{l}</button>)}</div>;
}
function Row({ label, children, note }: { label: string; children: React.ReactNode; note?: string }) {
  return <div className="grid gap-1.5"><span className="spd-kicker">{label}</span>{children}{note && <p className="text-[12px] opacity-70">{note}</p>}</div>;
}
const ON_OFF: [boolean, string][] = [[true, "On"], [false, "Off"]];

function QuickSheet({ onClose, onPlay }: { onClose: () => void; onPlay: () => void }) {
  const sp = useSpades();
  const q = sp.quick;
  const cleared = sp.cleared;
  const rooms = Math.min(CLUBS.length, Math.floor(cleared / PER_CLUB) + 1);
  const set = (p: Partial<Rules>) => useSpades.getState().setQuick({ ...q, rules: { ...q.rules, ...p } });
  const r = q.rules;
  const nilModes = r.mode !== "mirror";
  return (
    <Sheet title="Quick match" kicker="Set up a table" onClose={onClose} wide>
      <div className="grid gap-4 text-[14px] sm:grid-cols-2">
        <Row label="Opponents" note={q.level === "easy" ? "Relaxed players who bid loosely and sometimes waste a card." : q.level === "medium" ? "Count their tricks, cover a Nil partner and duck bags." : "Track every card and void, hunt your Nil, set you when they can."}>
          <Seg value={q.level} options={LEVELS.map((l) => [l, LV_LABEL[l]])} onChange={(v) => useSpades.getState().setQuick({ ...q, level: v })} />
        </Row>
        <Row label="Your partner"><Seg value={q.partnerLevel} options={LEVELS.map((l) => [l, LV_LABEL[l]])} onChange={(v) => useSpades.getState().setQuick({ ...q, partnerLevel: v })} /></Row>
        <div className="sm:col-span-2"><Row label="Game" note={MODE_TEXT[r.mode]}><Seg value={r.mode} options={MODES.map((m) => [m, MODE_LABEL[m]])} onChange={(v) => set({ mode: v, target: v === "solo" && r.target > 500 ? 500 : r.target })} /></Row></div>
        <Row label="Play to"><Seg value={r.target} options={[[250, "250"], [300, "300"], [500, "500"], [1000, "1000"]]} onChange={(v) => set({ target: v })} /></Row>
        <Row label="Bags" note="Every 10 overtricks cost 100 points."><Seg value={r.bags} options={ON_OFF} onChange={(v) => set({ bags: v })} /></Row>
        {nilModes && <Row label="Nil bids"><Seg value={r.nil} options={ON_OFF} onChange={(v) => set({ nil: v })} /></Row>}
        {nilModes && r.mode !== "whiz" && <Row label="Blind Nil" note="Allowed when your side is 100 or more behind."><Seg value={r.blindNil && r.nil} options={ON_OFF} onChange={(v) => set({ blindNil: v })} /></Row>}
        {r.mode !== "solo" && r.blindNil && r.nil && r.mode !== "whiz" && r.mode !== "mirror" && <Row label="Blind Nil card swap" note="The Blind Nil player and partner swap two cards."><Seg value={r.exchange} options={ON_OFF} onChange={(v) => set({ exchange: v })} /></Row>}
        {r.mode !== "solo" && <Row label="Failed Nil tricks" note="Where the tricks of a broken Nil go."><Seg value={r.nilCounts} options={[[false, "Bags"], [true, "Count for partner"]]} onChange={(v) => set({ nilCounts: v })} /></Row>}
        <Row label="Breaking spades" note="No spade leads until one has been played on another suit."><Seg value={r.breakSpades} options={ON_OFF} onChange={(v) => set({ breakSpades: v })} /></Row>
        <Row label="First lead"><Seg value={r.twoClubs} options={[[false, "Dealer's left"], [true, "2♣ leads"]]} onChange={(v) => set({ twoClubs: v })} /></Row>
        <Row label="Mercy rule" note="A side at −200 loses the match."><Seg value={r.mercy} options={ON_OFF} onChange={(v) => set({ mercy: v })} /></Row>
        <Row label="10 for 200" note="A contract of 10 or more scores double."><Seg value={r.tenFor200} options={ON_OFF} onChange={(v) => set({ tenFor200: v })} /></Row>
        <div className="sm:col-span-2"><Row label="Club">
          <div className="spd-seg">{CLUBS.slice(0, rooms).map((l, i) => <button key={l.id} type="button" aria-pressed={i === q.room} onClick={() => { play("select", { gain: 0.3 }); useSpades.getState().setQuick({ ...q, room: i }); }}><span className="mr-1 inline-block size-3 rounded-full align-middle" style={{ background: l.felt[0] }} />{l.name}</button>)}</div>
        </Row></div>
        <div className="flex items-center justify-between gap-3 sm:col-span-2">
          <button type="button" className="spd-btn" onClick={() => useSpades.getState().setQuick({ ...q, rules: { ...DEFAULT_RULES } })}>Standard rules</button>
          <button type="button" className="spd-btn spd-btn-gold inline-flex items-center gap-2" onClick={onPlay}><Play className="size-4 fill-current" /> Deal · <CoinIcon size={16} />{quickCoins(q.level, r)}</button>
        </div>
      </div>
    </Sheet>
  );
}

function ClubsSheet({ onClose, onPlay }: { onClose: () => void; onPlay: (n: number) => void }) {
  const sp = useSpades();
  const cur = Math.min(CLUBS.length - 1, Math.floor((Math.min(sp.table, DESIGNED) - 1) / PER_CLUB));
  return (
    <Sheet title="The clubs" kicker="1200 tables · then endless remixes" onClose={onClose} wide>
      <div className="grid gap-2 sm:grid-cols-2">
        {CLUBS.map((l, i) => {
          const open = i <= cur, done = sp.cleared >= (i + 1) * PER_CLUB;
          const at = Math.max(0, Math.min(PER_CLUB, sp.cleared - i * PER_CLUB));
          const t = tableOf(i * PER_CLUB + 1);
          return (
            <div key={l.id} className={`rounded-2xl border p-3 ${open ? "" : "opacity-55"}`} style={{ borderColor: `${l.accent}66`, background: `radial-gradient(ellipse 90% 120% at 20% 0%, ${l.felt[0]}, ${l.felt[1]})` }}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="spd-serif text-[18px] font-bold" style={{ color: l.accent }}>{l.name}</p>
                  <p className="text-[12px] opacity-85">Tables {i * PER_CLUB + 1}–{(i + 1) * PER_CLUB} · {i === 0 ? "Easy players, classic Partners" : i < 2 ? "Easy and Medium players" : i < 4 ? "Medium players, the variants arrive" : i < 6 ? "Hard players join" : "Hard players, long matches"}</p>
                </div>
                {done ? <Check className="size-5 shrink-0 text-[#9ff0c8]" /> : open ? null : <Lock className="size-4 shrink-0" />}
              </div>
              <p className="mt-2 flex items-center gap-1.5 text-[12px]"><Faces ps={[t.partner]} /> Partner: {t.partner.name}</p>
              <div className="mt-2 spd-prog"><b style={{ width: `${at}%` }} /></div>
              <div className="mt-2 flex items-center justify-between text-[12px]">
                <span>{at} / {PER_CLUB} tables</span>
                {open && !done && i === cur && <button type="button" className="spd-btn spd-btn-gold !min-h-8 !px-3 !text-[13px]" onClick={() => onPlay(sp.table)}>Table {sp.table}</button>}
              </div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function ChallengesSheet({ onClose }: { onClose: () => void }) {
  const sp = useSpades();
  return (
    <Sheet title="Challenges" kicker="Earn coins" onClose={onClose}>
      <div className="grid gap-2">
        {CHALLENGES.map((c) => {
          const claimed = sp.claimed.includes(c.id), done = c.done(sp.stats, sp.cleared);
          const pr = c.prog?.(sp.stats, sp.cleared);
          return (
            <div key={c.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.04] px-3 py-2">
              <Trophy className={`size-5 shrink-0 ${done ? "text-[#f0b48a]" : "opacity-40"}`} />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{c.text}</p>
                {pr && !done && <div className="mt-1 spd-prog"><b style={{ width: `${(pr[0] / pr[1]) * 100}%` }} /></div>}
              </div>
              {claimed ? <span className="spd-chip"><Check className="size-3" /> Done</span>
                : done ? <button type="button" className="spd-btn spd-btn-gold !min-h-9 !px-3 !text-[13px] inline-flex items-center gap-1" onClick={() => { useSpades.getState().claim(c.id); useProfile.getState().earnCoins(c.coins); play("coin", { gain: 0.6 }); }}><CoinIcon size={15} />+{c.coins}</button>
                : <span className="inline-flex items-center gap-1 text-[12px] opacity-70"><CoinIcon size={14} />{c.coins}</span>}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function StatsSheet({ onClose }: { onClose: () => void }) {
  const s = useSpades((x) => x.stats);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
  const rows: [string, string | number][] = [
    ["Matches won", `${s.matchWins} / ${s.matches} (${pct(s.matchWins, s.matches)})`], ["Hands played", s.hands], ["Bids made", `${s.made} / ${s.made + s.sets} (${pct(s.made, s.made + s.sets)})`],
    ["Times you were set", s.sets], ["Times you set them", s.setThem], ["Nils made", `${s.nilsMade} / ${s.nils}`], ["Blind Nils made", `${s.blindMade} / ${s.blindNils}`],
    ["Bags taken", s.bags], ["Bag penalties", s.penalties], ["Best bid streak", s.bestStreak], ["Best hand", s.bestHand], ["Points scored", s.points.toLocaleString()],
    ...LEVELS.map((l) => [`vs ${LV_LABEL[l]}`, `${s.byLevel[l].w} / ${s.byLevel[l].p} won`] as [string, string]),
  ];
  return (
    <Sheet title="Your stats" kicker="On this device" onClose={onClose}>
      <div className="grid gap-1">{rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3 rounded-lg bg-white/[.04] px-3 py-1.5 text-[14px]"><span className="opacity-80">{k}</span><b>{v}</b></div>)}</div>
    </Sheet>
  );
}

function BacksSheet({ onClose }: { onClose: () => void }) {
  const sp = useSpades();
  const coins = useProfile((s) => s.coins);
  return (
    <Sheet title="Card backs" kicker={`${coins.toLocaleString()} coins`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {BACKS.map((b) => {
          const own = sp.backs.includes(b.id), on = sp.back === b.id;
          return (
            <div key={b.id} className={`flex flex-col items-center gap-2 rounded-2xl border p-3 ${on ? "border-[#f0b48a]" : "border-white/10"}`}>
              <span className="spd-mini" style={{ width: 70, height: 98 }}><CardBack back={b.id} /></span>
              <p className="text-center text-[13px] font-semibold">{b.name}</p>
              {own ? <button type="button" className={`spd-btn !min-h-9 !px-3 !text-[13px] ${on ? "spd-btn-gold" : ""}`} onClick={() => { useSpades.getState().equip(b.id); play("select", { gain: 0.35 }); }}>{on ? "In use" : "Use"}</button>
                : <button type="button" className="spd-btn !min-h-9 !px-3 !text-[13px] inline-flex items-center gap-1" onClick={() => { if (useProfile.getState().spendCoins(b.price)) { useSpades.getState().own(b.id); useSpades.getState().equip(b.id); play("coin", { gain: 0.6 }); } else play("deny", { gain: 0.4 }); }}><CoinIcon size={15} />{b.price}</button>}
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

function SettingsSheet({ onClose }: { onClose: () => void }) {
  const sp = useSpades();
  return (
    <Sheet title="Table settings" onClose={onClose}>
      <div className="grid gap-4">
        <Row label="Playing a card"><Seg value={sp.oneTap} options={[[true, "One tap"], [false, "Tap twice"]]} onChange={(v) => sp.set({ oneTap: v })} /></Row>
        <Row label="Arrange my hand"><Seg value={sp.lowFirst} options={[[false, "High to low"], [true, "Low to high"]]} onChange={(v) => sp.set({ lowFirst: v })} /></Row>
        <Row label="Hint button"><Seg value={sp.hints} options={[[true, "Show"], [false, "Hide"]]} onChange={(v) => sp.set({ hints: v })} /></Row>
        <Row label="Table speed"><Seg value={sp.speed} options={[["relaxed", "Relaxed"], ["normal", "Normal"], ["fast", "Fast"]]} onChange={(v) => sp.set({ speed: v })} /></Row>
        <p className="text-[12px] opacity-70">Keys: ← → choose a card · Enter or Space play it · 1–9 and 0 (=10) bid · N Nil · B Blind Nil · H hint · L last trick · Esc pause.</p>
      </div>
    </Sheet>
  );
}

function R({ h, children }: { h: string; children: React.ReactNode }) {
  return <div className="rounded-xl bg-white/[.04] px-3 py-2"><p className="spd-serif text-[16px] font-bold text-[#ffd9b4]">{h}</p><div className="mt-1 grid gap-1 text-[13.5px] leading-snug opacity-90">{children}</div></div>;
}
function RulesSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="How to play Spades" kicker="Standard partnership rules" onClose={onClose} wide>
      <div className="grid gap-2">
        <R h="The players"><p>Four players: you and the player opposite are partners against the two others. One 52-card deck; Aces are high (A K Q J 10 … 2). Spades are always trumps.</p></R>
        <R h="The deal"><p>All 13 cards each, one at a time clockwise. The deal moves one seat to the left every hand.</p></R>
        <R h="Bidding"><p>Starting on the dealer&apos;s left, everyone bids once: how many tricks they expect to take, from 1 to 13. Your bid and your partner&apos;s add up to your side&apos;s <b>contract</b>.</p><p><b>Nil</b> means you will take no tricks at all. It&apos;s scored on its own: +100 if you take none, −100 if you take one; your partner&apos;s bid stands alone.</p><p><b>Blind Nil</b>: when your side is 100 or more behind, you may bid Nil before looking at your cards: +200 or −200. Then you pass your partner two cards and your partner passes you two back.</p></R>
        <R h="Playing"><p>The player on the dealer&apos;s left leads the first trick (or whoever holds the 2♣, if that option is on). You must follow the suit that was led if you can. If you can&apos;t, play any card — a spade trumps the trick.</p><p>The highest spade wins the trick; with no spade in it, the highest card of the suit led wins. The winner leads the next trick.</p><p><b>Breaking spades</b>: you can&apos;t lead a spade until a spade has been played on another suit — unless you hold nothing but spades.</p></R>
        <R h="Scoring"><p><b>Made</b>: if your side takes at least its contract, you score 10 points per trick bid, plus 1 point for every extra trick (a <b>bag</b>).</p><p><b>Set</b>: if you take fewer, you lose 10 points per trick bid.</p><p><b>Bags</b>: every 10 bags you collect cost 100 points (the count carries over from hand to hand).</p><p>A failed Nil&apos;s tricks count as bags for its side (or, as an option, toward the partner&apos;s bid).</p></R>
        <R h="Winning"><p>The first side to reach the target (500, or 250 / 300 / 1000) with the higher score wins. If both pass it, the higher score wins; a tie plays another hand. With the mercy rule, a side that falls to −200 loses.</p></R>
        <R h="Variants"><p><b>Solo</b> (cutthroat): no partners — everyone bids, plays and scores alone. <b>Whiz</b>: bid exactly the number of spades you hold, or Nil. <b>Mirror</b>: your bid is the number of spades you hold. <b>Suicide</b>: in each partnership one player must bid Nil and the other at least 4. <b>10 for 200</b> (option): a contract of 10 or more scores double — and loses double when set.</p></R>
        <R h="Tips"><p>Count sure winners (Aces, protected Kings, high spades) and the tricks your short suits can trump. Cover a Nil partner by playing high when they&apos;re in danger. Once your contract is made, duck under to avoid bags — unless you can set the other side.</p></R>
      </div>
    </Sheet>
  );
}

// ---------------------------------------------------------------- the match result
function ResultScreen({ r, onNext, onRetry, onHome }: { r: Result; onNext: () => void; onRetry: () => void; onHome: () => void }) {
  const s = r.saved, m = s.match;
  const d = s.kind === "club" ? tableOf(s.table) : null;
  const meta = metaOf(s);
  const [left, setLeft] = useState(r.won && r.next ? 8 : 0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => { if (left === 1) onNext(); setLeft((x) => x - 1); }, 1000);
    return () => clearTimeout(t);
  }, [left, onNext]);
  const solo = s.rules.mode === "solo";
  const names = meta.players.map((p) => p.name.split(" ")[0]);
  const teamName = (t: number) => solo ? (t === 0 ? "You" : names[t]) : t === 0 ? `You & ${names[2]}` : `${names[1]} & ${names[3]}`;
  const head = r.won ? (solo ? "You win the match" : "You and your partner win") : `${teamName(m.winner ?? 1)} win${solo ? "s" : ""} the match`;
  return (
    <div className="spd-scroll">
      <div className="spd-wrap">
        <motion.div className="spd-hero text-center" style={{ ["--f1" as string]: meta.felt[0], ["--f2" as string]: meta.felt[1] }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <p className="spd-kicker">{d ? `Table ${s.table} · ${d.name}` : "Quick match"} · {MODE_LABEL[s.rules.mode]} to {s.rules.target}</p>
          <p className={`spd-logo mt-2 text-[clamp(32px,7.5vw,54px)] ${r.won ? "spd-shine" : ""}`}>{head}</p>
          <div className="mx-auto mt-4 grid max-w-xl gap-2 text-left">
            {m.scores.map((sc, t) => (
              <div key={t} className={`spd-pnl flex items-center justify-between gap-2 px-4 py-2 text-[14px] ${m.winner === t ? "!border-[#ffe08a]" : ""}`}>
                <b className="inline-flex items-center gap-1.5">{teamName(t)}{m.winner === t && <Trophy className="size-4 text-[#ffe08a]" />}</b>
                <span className="opacity-75">{m.bags[t]} bags carried</span>
                <b className="text-[20px] text-[#ffd9b4]">{sc}</b>
              </div>
            ))}
            <p className="text-center text-[12.5px] opacity-75">{m.hands.length} hands · {LV_LABEL[s.level]} opponents</p>
            {d && (
              <div className="spd-pnl flex items-center justify-between gap-2 px-4 py-2 text-[13px]">
                <span><Medal className="mr-1 inline size-4 text-[#f0b48a]" />Bonus mission: {d.mission.text}</span>
                <b className={r.mission ? "text-[#9ff0c8]" : "opacity-60"}>{r.mission ? `✓ +${r.missionCoins}` : "✗"}</b>
              </div>
            )}
          </div>
          <p className="mt-4 inline-flex items-center gap-2 text-[22px] font-bold"><CoinIcon size={26} /> +{r.coins + r.missionCoins}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            {r.won && r.next ? (
              <button type="button" className="spd-btn spd-btn-gold inline-flex items-center gap-2 !text-lg" onClick={onNext}><Sparkles className="size-5" /> Table {r.next.n} · {r.next.name}{left > 0 ? ` in ${left}` : ""}</button>
            ) : (
              <button type="button" className="spd-btn spd-btn-gold inline-flex items-center gap-2 !text-lg" onClick={onRetry}><RotateCcw className="size-5" /> {s.kind === "club" ? "Try again" : "Rematch"}</button>
            )}
            <button type="button" className="spd-btn" onClick={onHome}>Lobby</button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
