"use client";
// The Spades table: one hand after another until the match is decided. Cards are 52 absolutely-placed elements whose
// transforms come from ./layout; CSS transitions do the dealing, playing, trick sweeps and flips, so nothing runs per
// frame. You bid from the panel, then play by tapping a card (or dragging it onto the table), or with the keys.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { History, Lightbulb, ListOrdered, X } from "lucide-react";
import { SPADES, SUIT_NAME, handOrder, label, rankOf, rng, suitOf, type Card, type Seat } from "../cards";
import {
  BLIND_NIL, MODE_LABEL, addHand, bid as doBid, blindPossible, deal, legalBids, legalPlays, look, partnered, playCard, scoreHand, swap as doSwap,
  swapper, teamOf, teamsOf, winning, type Bid, type HandState, type MatchState, type TeamResult,
} from "../rules";
import { chooseBid, chooseBlind, choosePlay, chooseSwap, hintBid, hintPlay, type Hint, type Level } from "../ai";
import type { Mission, Player } from "../circuit";
import { play, Playlist } from "../sound";
import type { Saved, Speed } from "../save";
import { CardBack, CardFace, MiniCard } from "./CardArt";
import { deckPos, fanLayout, geometry, handLayout, trickPos, wonPos, type Pos } from "./layout";

export interface TableMeta { title: string; sub: string; players: Player[]; levels: Level[]; felt: [string, string]; accent: string; music: string; mission: Mission | null }
type Ui = "deal" | "play" | "show" | "sheet";
interface Show { results: TeamResult[]; after: MatchState; hand: HandState }
const LEVEL_TAG: Record<Level, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
const PACE: Record<Speed, { bid: number; play: number; hold: number }> = { relaxed: { bid: 1100, play: 950, hold: 1350 }, normal: { bid: 750, play: 620, hold: 1000 }, fast: { bid: 380, play: 320, hold: 650 } };
const PAN = [0, -0.45, 0, 0.45];
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const bidText = (b: Bid | null) => (!b ? "" : b.blind ? "Blind Nil" : b.nil ? "Nil" : `${b.n}`);
const first = (p: Player) => p.name.split(" ")[0];
/** who acts now: the bidder or player, or the one who must pass two cards */
const actor = (h: HandState): Seat | null => (h.phase === "bid" || h.phase === "play" ? h.turn : h.phase === "exchange" ? swapper(h) : null);

export default function Table({ saved, meta, back, hints, speed, oneTap, lowFirst, paused, onSave, onEnd, onHand }: {
  saved: Saved; meta: TableMeta; back: string; hints: boolean; speed: Speed; oneTap: boolean; lowFirst: boolean; paused: boolean;
  onSave: (s: Saved) => void; onEnd: (s: Saved) => void; onHand: (r: TeamResult[], h: HandState, after: MatchState) => void;
}) {
  const rules = saved.rules;
  const solo = !partnered(rules);
  const [ms, setMs] = useState<MatchState>(saved.match);
  const [hs, setHs] = useState<HandState | null>(saved.hand);
  // a match that ended before you closed its score sheet reopens on the sheet
  const [ui, setUi] = useState<Ui>(saved.hand ? "play" : saved.match.over ? "sheet" : "deal");
  const [dealStage, setDealStage] = useState(saved.hand ? 2 : 0);
  const [hold, setHold] = useState<number | null>(null);
  const [scored, setScored] = useState(false);
  const [sel, setSel] = useState<Card[]>([]);
  const [hint, setHint] = useState<Hint | null>(null);
  const [bubbles, setBubbles] = useState<({ text: string; id: number } | null)[]>([null, null, null, null]);
  const [show, setShow] = useState<Show | null>(null);
  const [toast, setToast] = useState("");
  const [got, setGot] = useState<Card[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);
  const [size, setSize] = useState({ W: 0, H: 0 });
  const host = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<Card, HTMLDivElement>());
  const tf = useRef(new Map<Card, string>());
  const bindEl = useCallback((c: Card, el: HTMLDivElement | null) => { if (el) els.current.set(c, el); else els.current.delete(c); }, []);
  const hsRef = useRef(hs), msRef = useRef(ms), busy = useRef(false), pausedRef = useRef(paused), alive = useRef(true), handNo = useRef(0);
  const playlist = useRef<Playlist | null>(null);
  useEffect(() => { hsRef.current = hs; }, [hs]);
  useEffect(() => { msRef.current = ms; }, [ms]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!got.length) return; const t = setTimeout(() => setGot([]), 3200); return () => clearTimeout(t); }, [got]);
  useEffect(() => { if (!lastOpen) return; const t = setTimeout(() => setLastOpen(false), 3200); return () => clearTimeout(t); }, [lastOpen]);
  const say = useCallback((s: Seat, text: string) => {
    const id = Math.random();
    setBubbles((b) => { const n = [...b]; n[s] = { text, id }; return n; });
    setTimeout(() => { if (alive.current) setBubbles((b) => (b[s]?.id === id ? Object.assign([...b], { [s]: null }) : b)); }, 1900);
  }, []);
  const names = useMemo(() => meta.players.map(first), [meta.players]);

  // ---------------------------------------------------------------- size
  useLayoutEffect(() => {
    const el = host.current; if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSize({ W: Math.round(r.width), H: Math.round(r.height) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const g = useMemo(() => (size.W ? geometry(size.W, size.H) : null), [size]);

  // ---------------------------------------------------------------- music
  useEffect(() => {
    playlist.current = new Playlist(meta.music);
    playlist.current.next();
    const t = setInterval(() => playlist.current?.tick(), 5000);
    return () => clearInterval(t);
  }, [meta.music]);

  // ---------------------------------------------------------------- persistence (a scored hand isn't saved again)
  const savedRef = useRef(saved);
  useEffect(() => { onSave({ ...savedRef.current, match: ms, hand: hs && !scored ? hs : null }); }, [ms, hs, scored, onSave]);

  // ---------------------------------------------------------------- hands
  const startHand = useCallback(() => {
    const m = msRef.current;
    if (m.over) return;
    const h = deal(m.dealer, rng((Date.now() ^ (Math.random() * 1e9)) >>> 0));
    handNo.current++;
    setShow(null); setSel([]); setHint(null); setSheetOpen(false); setHold(null); setScored(false); setGot([]);
    setHs(h); hsRef.current = h;
    setUi("deal"); setDealStage(0);
    if (m.hands.length > 0) playlist.current?.next();
    play("shuffle", { gain: 0.55 });
    for (let i = 0; i < 52; i += 2) play("deal", { gain: 0.26, delay: 0.5 + i * 0.028, pan: PAN[(i + 1 + m.dealer) % 4], rate: 0.95 + (i % 5) * 0.03 });
    requestAnimationFrame(() => requestAnimationFrame(() => { if (alive.current) setDealStage(1); }));
    setTimeout(() => { if (!alive.current) return; setDealStage(2); setUi("play"); }, 500 + 52 * 28 + 450);
  }, []);
  useEffect(() => { if (!saved.hand && !saved.match.over) startHand(); /* first hand */ }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** the hand is over: score it and show the result */
  const finish = useCallback((h: HandState) => {
    const before = msRef.current;
    const results = scoreHand(rules, h, before.bags);
    const after = addHand(before, h);
    setMs(after); msRef.current = after; setScored(true);
    onHand(results, h, after);
    setShow({ results, after, hand: h });
    setUi("show"); setSel([]); setHint(null);
    const mine = results.find((t) => t.seats.includes(0))!;
    const nils = results.flatMap((t) => t.nils);
    nils.forEach((n, i) => play(n.made ? "nilmade" : "nilfail", { gain: 0.55, delay: 0.2 + i * 0.5 }));
    const d = 0.25 + nils.length * 0.5;
    if (mine.bid > 0) play(mine.set ? "set" : "made", { gain: 0.6, delay: d });
    if (results.some((t) => t.lines.some((l) => l.label.includes("penalty")))) play("bagpen", { gain: 0.55, delay: d + 0.6 });
    const best = Math.max(...results.map((t) => t.points));
    play(mine.points === best ? "win" : "lose", { gain: 0.45, delay: d + 1.1 });
  }, [rules, onHand]);
  useEffect(() => { if (saved.hand && saved.hand.phase === "over") setTimeout(() => { if (alive.current) finish(saved.hand!); }, 400); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** a new hand state after anyone's move: sounds, broken spades, the trick sweep and the end of the hand */
  const advance = useCallback((h0: HandState, h: HandState, who: Seat, c: Card | null) => {
    setHs(h); hsRef.current = h;
    if (h.phase !== h0.phase) setSel([]);
    if (c !== null) {
      const led = h0.trick.length ? suitOf(h0.trick[0].card) : suitOf(c);
      const trump = suitOf(c) === SPADES && led !== SPADES;
      play(trump ? "trump" : "play", { gain: trump ? 0.6 : 0.5, pan: PAN[who], rate: 0.96 + Math.random() * 0.08 });
      if (!h0.broken && h.broken && rules.breakSpades) { play("broken", { gain: 0.5, delay: 0.15 }); setToast(trump ? `${who === 0 ? "You" : names[who]} trumped — spades are broken!` : "Spades are broken!"); }
      if (h.trickNo > h0.trickNo) {
        const t = h0.trickNo, w = h.last!.winner;
        setHold(t);
        const nilBust = h.bids[w]?.nil && h.tricks[w] === 1;
        setTimeout(() => {
          if (!alive.current) return;
          setHold((x) => (x === t ? null : x));
          play("collect", { gain: 0.45, pan: PAN[w] });
          if (nilBust) { play("nilfail", { gain: 0.5, delay: 0.1 }); setToast(`${w === 0 ? "Your" : `${names[w]}'s`} Nil is broken`); }
          const team = solo ? [0] : [0, 2];
          const contract = team.reduce((a: number, s) => a + (h.bids[s]!.nil ? 0 : h.bids[s]!.n), 0);
          const won = team.reduce((a: number, s) => a + (h.bids[s]!.nil ? 0 : h.tricks[s]), 0);
          if (team.includes(w) && contract > 0 && won === contract && !h.bids[w]!.nil) { play("made", { gain: 0.35, delay: 0.15 }); if (h.phase !== "over") setToast(solo ? "Bid made — careful with bags now" : "Contract made — now duck the bags"); }
          if (h.phase === "over") setTimeout(() => { if (alive.current) finish(h); }, 450);
        }, PACE[speed].hold);
      }
    }
  }, [rules, names, solo, speed, finish]);

  // ---------------------------------------------------------------- the computer players
  useEffect(() => {
    if (ui !== "play" || !hs || hold !== null || busy.current || paused || hs.phase === "over") return;
    const s = actor(hs);
    if (s === null || s === 0) return;
    busy.current = true;
    const h0 = hs, my = handNo.current;
    const lv = meta.levels[s];
    (async () => {
      await sleep(hs.phase === "play" ? PACE[speed].play * (0.75 + Math.random() * 0.5) : PACE[speed].bid);
      if (!alive.current || hsRef.current !== h0 || handNo.current !== my || pausedRef.current) return;
      const scores = msRef.current.scores;
      if (h0.phase === "bid") {
        if (chooseBlind(rules, h0, s, scores, lv, Math.random)) { const h = doBid(rules, h0, s, BLIND_NIL, scores); play("nil", { gain: 0.55, pan: PAN[s] }); say(s, "Blind Nil!"); advance(h0, h, s, null); return; }
        const b = chooseBid(rules, h0, s, lv, Math.random);
        const h = doBid(rules, look(h0, s), s, b, scores);
        play(b.nil ? "nil" : "bid", { gain: 0.5, pan: PAN[s] }); say(s, b.nil ? "Nil!" : `${b.n}`);
        advance(h0, h, s, null);
      } else if (h0.phase === "exchange") {
        const step0 = h0.swaps[0].step === 0;
        const cards = chooseSwap(h0, s, step0);
        const h = doSwap(rules, h0, s, cards);
        play("swap", { gain: 0.5, pan: PAN[s] });
        if ((s + 2) % 4 === 0) { setGot(cards); setToast(`${names[s]} passed you ${cards.map(label).join(" ")}`); }
        else say(s, step0 ? "Two for you" : "Here you go");
        advance(h0, h, s, null);
      } else {
        const c = choosePlay(rules, h0, s, lv, Math.random);
        advance(h0, playCard(rules, h0, s, c), s, c);
      }
    })().catch(() => { /* a stale turn */ }).finally(() => { busy.current = false; });
  }, [ui, hs, hold, paused, rules, meta.levels, speed, names, say, advance]);

  // ---------------------------------------------------------------- your moves
  const live = !!hs && ui === "play" && hold === null && !paused && hs.phase !== "over";
  const myTurn = live && actor(hs!) === 0;
  const legal = useMemo(() => (myTurn && hs!.phase === "play" ? legalPlays(rules, hs!, 0) : []), [myTurn, hs, rules]);
  const scores = ms.scores;
  // while you may still bid Blind Nil, your cards stay face down
  const blindChance = !!hs && blindPossible(rules, hs, 0, scores);
  const deny = useCallback((msg: string) => { play("deny", { gain: 0.4 }); setToast(msg); }, []);

  const placeBid = useCallback((b: Bid) => {
    const h = hsRef.current;
    if (!h || !myTurn || h.phase !== "bid") return;
    const sc = msRef.current.scores;
    const n = b.blind ? doBid(rules, h, 0, BLIND_NIL, sc) : doBid(rules, look(h, 0), 0, b, sc);
    play(b.nil ? "nil" : "bid", { gain: 0.55 });
    setHint(null);
    advance(h, n, 0, null);
  }, [myTurn, rules, advance]);
  const showCards = useCallback(() => { const h = hsRef.current; if (!h) return; play("pick", { gain: 0.5 }); setHs(look(h, 0)); }, []);
  const giveTwo = useCallback((cards: Card[]) => {
    const h = hsRef.current;
    if (!h || !myTurn || h.phase !== "exchange" || cards.length !== 2) return;
    play("swap", { gain: 0.55 });
    setSel([]);
    advance(h, doSwap(rules, h, 0, cards), 0, null);
  }, [myTurn, rules, advance]);
  const playMine = useCallback((c: Card) => {
    const h = hsRef.current;
    if (!h || !myTurn || h.phase !== "play") return;
    const ok = legalPlays(rules, h, 0);
    if (!ok.includes(c)) {
      if (h.trick.length) return deny(`Follow suit: play a ${SUIT_NAME[suitOf(h.trick[0].card)].toLowerCase().replace(/s$/, "")}`);
      if (rules.twoClubs && h.trickNo === 0) return deny("The 2♣ leads the first trick");
      return deny("Spades aren't broken yet — lead another suit");
    }
    setSel([]); setHint(null);
    advance(h, playCard(rules, h, 0, c), 0, c);
  }, [myTurn, rules, advance, deny]);
  const askHint = useCallback(() => {
    const h = hsRef.current;
    if (!h || !myTurn) return;
    play("hint", { gain: 0.4 });
    if (h.phase === "bid") { const x = hintBid(rules, look(h, 0), 0, Math.random); setHint(x); setToast(x.text); return; }
    if (h.phase === "exchange") {
      const cards = chooseSwap(h, 0, h.swaps[0].step === 0);
      setSel(cards); setToast(h.swaps[0].step === 0 ? "Pass your two most dangerous cards (high spades first)." : "Pass your two lowest cards — they help a Nil.");
      return;
    }
    const x = hintPlay(rules, h, 0, Math.random);
    setHint(x); setToast(x.text);
    if (!oneTap && x.card !== undefined) setSel([x.card]);
  }, [myTurn, rules, oneTap]);

  // ---------------------------------------------------------------- QA / clip autoplay (dev only): the Hard player takes your seat
  const [auto, setAuto] = useState(false);
  const autoBusy = useRef(false);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __spadesTable?: unknown }).__spadesTable = { auto: (on = true) => setAuto(on), state: () => ({ ui, hand: hsRef.current, match: msRef.current }) };
  }, [ui]);
  useEffect(() => {
    if (!auto || !myTurn || !hs || autoBusy.current) return;
    autoBusy.current = true;
    const h0 = hs;
    (async () => {
      await sleep(PACE[speed].play + 200);
      if (hsRef.current !== h0) return;
      if (h0.phase === "bid") { if (blindChance) showCards(); else placeBid(chooseBid(rules, look(h0, 0), 0, "hard", Math.random)); return; }
      if (h0.phase === "exchange") { giveTwo(chooseSwap(h0, 0, h0.swaps[0].step === 0)); return; }
      const c = choosePlay(rules, h0, 0, "hard", Math.random);
      setSel([c]); await sleep(260);
      if (hsRef.current === h0) playMine(c);
    })().finally(() => { autoBusy.current = false; });
  }, [auto, myTurn, hs, speed, rules, blindChance, showCards, placeBid, giveTwo, playMine]);

  // ---------------------------------------------------------------- your hand's order
  const mine = hs?.hands[0];
  const order = useMemo(() => (mine ? [...mine].sort((a, b) => (lowFirst ? suitOf(a) - suitOf(b) || rankOf(a) - rankOf(b) : handOrder(a, b))) : []), [mine, lowFirst]);

  // keys: ←/→ choose a card, Enter/Space play it, H hint, L last trick, 1–9 / 0 (=10) / N bid, B Blind Nil
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const h = hsRef.current;
      if (!h || ui !== "play") return;
      const k = e.key.toLowerCase();
      if (k === "h") { askHint(); return; }
      if (k === "l") { if (h.last) { play("click", { gain: 0.3 }); setLastOpen((x) => !x); } return; }
      if (!myTurn) return;
      if (h.phase === "bid") {
        if (blindChance) { if (k === "b") placeBid(BLIND_NIL); else if (k === "enter" || k === " ") { e.preventDefault(); showCards(); } return; }
        const opts = legalBids(rules, h, 0);
        const want = k === "n" ? opts.find((b) => b.nil) : /^[0-9]$/.test(k) ? opts.find((b) => !b.nil && b.n === (k === "0" ? 10 : Number(k))) : undefined;
        if (want) placeBid(want);
        return;
      }
      const list = order;
      if (k === "arrowleft" || k === "arrowright") {
        e.preventDefault();
        const cur = sel.length ? list.indexOf(sel[sel.length - 1]) : k === "arrowleft" ? list.length : -1;
        const j = Math.max(0, Math.min(list.length - 1, cur + (k === "arrowleft" ? -1 : 1)));
        setSel(h.phase === "exchange" ? [...sel.slice(-1), list[j]].filter((x, i, a) => a.indexOf(x) === i).slice(-2) : [list[j]]);
        play("select", { gain: 0.25 });
      } else if (k === "enter" || k === " ") {
        e.preventDefault();
        if (h.phase === "exchange") { if (sel.length === 2) giveTwo(sel); }
        else if (sel.length) playMine(sel[sel.length - 1]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ui, myTurn, rules, order, sel, blindChance, askHint, placeBid, showCards, giveTwo, playMine]);

  // ---------------------------------------------------------------- pointer: tap + drag a card onto the table
  const drag = useRef<{ c: Card; x0: number; y0: number; on: boolean; id: number } | null>(null);
  const onDown = (e: React.PointerEvent) => {
    if (!hs || ui !== "play") return;
    const t = (e.target as HTMLElement).closest("[data-card]") as HTMLElement | null;
    if (!t) return;
    const c = Number(t.dataset.card);
    if (!hs.hands[0].includes(c)) return;
    drag.current = { c, x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId };
    try { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); } catch { /* a pointer that's already gone */ }
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !g) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on && dx * dx + dy * dy < 81) return;
    if (!d.on) { if (!myTurn || hsRef.current?.phase !== "play") { drag.current = null; return; } d.on = true; }
    const el = els.current.get(d.c);
    if (!el) return;
    el.style.transition = "none"; el.style.zIndex = "999";
    el.style.transform = `translate(${dx}px, ${dy}px) ${tf.current.get(d.c) ?? ""}`;
  };
  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const el = els.current.get(d.c);
    const restore = () => { if (el) { el.style.transition = ""; el.style.zIndex = ""; el.style.transform = tf.current.get(d.c) ?? ""; } };
    if (!d.on) { restore(); tap(d.c); return; }
    const r = host.current!.getBoundingClientRect();
    const up = g && e.clientY - r.top < g.handTop - g.ch * 0.15;
    if (up && legal.includes(d.c)) { if (el) { el.style.transition = ""; el.style.zIndex = ""; } playMine(d.c); return; }
    restore();
    if (up) playMine(d.c); // says why it can't go
  };
  const tap = (c: Card) => {
    const h = hsRef.current;
    if (!h) return;
    if (h.phase === "exchange" && myTurn) {
      setSel((s) => (s.includes(c) ? s.filter((x) => x !== c) : [...s, c].slice(-2)));
      play("select", { gain: 0.3 });
      return;
    }
    if (!myTurn || h.phase !== "play") { setSel(sel[0] === c ? [] : [c]); play("select", { gain: 0.2 }); return; }
    if (oneTap || sel[0] === c) { playMine(c); return; }
    setSel([c]); play("select", { gain: 0.3 });
  };

  // ---------------------------------------------------------------- positions
  const winners = useMemo(() => {
    const w: Seat[] = [];
    if (!hs) return w;
    for (let t = 0; t < hs.trickNo; t++) w.push(winning(hs.played.filter((p) => p.trick === t).map((p) => ({ seat: p.seat, card: p.card })))!.seat);
    return w;
  }, [hs]);
  const faceUpMine = !blindChance;
  const pos = useMemo(() => {
    const out = new Map<Card, Pos>();
    if (!g || !hs) return out;
    if (ui === "deal" && dealStage === 0) {
      const all = [0, 1, 2, 3].flatMap((s) => hs.hands[s]);
      all.forEach((c, i) => out.set(c, deckPos(g, i)));
      return out;
    }
    handLayout(g, order, ui === "play" ? sel : [], out, faceUpMine);
    for (const s of [1, 2, 3] as Seat[]) fanLayout(g, s, hs.hands[s], out);
    hs.played.forEach((p, i) => {
      if (p.trick === hs.trickNo || p.trick === hold) out.set(p.card, trickPos(g, p.seat, p.card, i));
      else out.set(p.card, wonPos(g, winners[p.trick], p.card, i));
    });
    return out;
  }, [g, hs, ui, dealStage, order, sel, hold, winners, faceUpMine]);
  const tfs = useMemo(() => {
    const m = new Map<Card, string>();
    if (!g) return m;
    for (const [c, p] of pos) m.set(c, `translate3d(${(p.x - g.cw / 2).toFixed(1)}px, ${(p.y - g.ch / 2).toFixed(1)}px, 0) rotate(${p.r.toFixed(2)}deg) scale(${p.s})`);
    return m;
  }, [pos, g]);
  useEffect(() => { tf.current = tfs; }, [tfs]);
  const dealDelay = useMemo(() => {
    const m = new Map<Card, number>();
    if (!hs || ui !== "deal") return m;
    const start = (hs.dealer + 1) % 4;
    for (let s = 0; s < 4; s++) hs.hands[s].forEach((c, j) => m.set(c, (j * 4 + ((s - start + 4) % 4)) * 28));
    return m;
  }, [hs, ui]);

  // ---------------------------------------------------------------- render
  const holdWin = hold !== null && hs?.last ? hs.last.plays.find((p) => p.seat === hs.last!.winner)?.card : undefined;
  const status = (() => {
    if (!hs) return "";
    if (ui === "deal") return "Dealing…";
    if (ui !== "play" || hs.phase === "over") return "";
    if (hold !== null) return `${hs.last!.winner === 0 ? "You take" : `${names[hs.last!.winner]} takes`} the trick`;
    const a = actor(hs);
    if (a !== 0) {
      if (hs.phase === "bid") return `${names[a!]} is bidding…`;
      if (hs.phase === "exchange") return `${names[a!]} is passing two cards…`;
      return `${names[a!]} to play`;
    }
    if (hs.phase === "bid") return blindChance ? "Bid Blind Nil before you look?" : "Your bid";
    if (hs.phase === "exchange") return hs.swaps[0].step === 0 ? `Pick 2 cards to pass to ${names[2]}` : `Pick 2 cards to give back to ${names[2]}`;
    if (!hs.trick.length) return hs.trickNo === 0 && rules.twoClubs ? "You lead the 2♣" : "Your lead";
    const led = suitOf(hs.trick[0].card);
    return hs.hands[0].some((c) => suitOf(c) === led) ? `Follow suit — ${SUIT_NAME[led].toLowerCase()}` : "You're out of that suit: trump or throw off";
  })();
  const teams = teamsOf(rules);
  const teamName = (t: number) => solo ? (t === 0 ? "You" : names[t]) : t === 0 ? `You & ${names[2]}` : `${names[1]} & ${names[3]}`;

  return (
    <div className="spd-table" style={{ ["--f1" as string]: meta.felt[0], ["--f2" as string]: meta.felt[1], ["--acc" as string]: meta.accent }}>
      <div className="spd-felt" aria-hidden />
      {/* the score board */}
      <div className="spd-top">
        <button type="button" className="spd-board" onClick={() => { play("click", { gain: 0.35 }); setSheetOpen(true); }} aria-label="Score sheet">
          {teams.map((seats, t) => {
            const b = hs ? seats.reduce((a: number, s) => a + (hs.bids[s] && !hs.bids[s]!.nil ? hs.bids[s]!.n : 0), 0) : 0;
            const w = hs ? seats.reduce((a: number, s) => a + hs.tricks[s], 0) : 0;
            const bidDone = hs ? seats.every((s) => hs.bids[s]) : false;
            return (
              <span key={t} className={`spd-board-row ${t === 0 ? "is-us" : ""}`}>
                <em>{teamName(t)}</em>
                <b>{ms.scores[t]}</b>
                <small>{[rules.bags ? `${ms.bags[t]} bag${ms.bags[t] === 1 ? "" : "s"}` : "", hs && hs.phase !== "bid" ? `won ${w} of ${bidDone ? b : "–"}` : ""].filter(Boolean).join(" · ")}</small>
              </span>
            );
          })}
          <span className="spd-board-foot">{MODE_LABEL[rules.mode]} · to {rules.target}{hs && hs.phase === "play" && rules.breakSpades ? ` · ♠ ${hs.broken ? "broken" : "not broken"}` : ""}</span>
        </button>
      </div>

      <div ref={host} className={`spd-play ${ui === "deal" && dealStage === 0 ? "spd-instant" : ""}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
        {g && hs && (
          <>
            <div className={`spd-ring ${myTurn && hs.phase === "play" ? "is-hot" : ""}`} style={{ left: g.cx, top: g.cy, width: g.ringW, height: g.ringH }} />
            {Array.from({ length: 52 }, (_, c) => {
              const p = pos.get(c);
              if (!p) return null;
              const inHand = hs.hands[0].includes(c);
              const dim = inHand && myTurn && hs.phase === "play" && !legal.includes(c);
              const cls = ["spd-card", inHand && sel.includes(c) ? "is-sel" : "", inHand && got.includes(c) ? "is-new" : "", hint?.card === c ? "is-hint" : "", dim ? "is-dim" : "", p.gone ? "is-gone" : "", c === holdWin ? "is-win" : ""].join(" ");
              const delay = ui === "deal" && dealStage === 1 ? dealDelay.get(c) ?? 0 : p.gone ? 0 : -1;
              return <CardEl key={c} c={c} cls={cls} w={g.cw} h={g.ch} t={tfs.get(c) ?? ""} z={p.z} delay={delay} face={p.face} back={back} bind={bindEl} />;
            })}
            {/* the players */}
            {([0, 1, 2, 3] as Seat[]).map((s) => {
              const b = g.badge[s];
              const pl = meta.players[s];
              const bd = hs.bids[s];
              const turnNow = ui === "play" && hold === null && hs.phase !== "over" && actor(hs) === s;
              const nilBroken = bd?.nil && hs.tricks[s] > 0;
              return (
                <div key={s} className={`spd-seat spd-seat-${b.align} ${turnNow ? "is-turn" : ""} ${s === 0 ? "is-you" : ""}`} style={{ left: b.x, top: b.y }}>
                  <span className="spd-mono" style={{ background: pl.color }}>{s === 0 ? "You" : pl.initials}{hs.dealer === s && <i className="spd-dealer" title="Dealer">D</i>}</span>
                  <span className="spd-seat-txt">
                    <b>{s === 0 ? "You" : names[s]}{s !== 0 && <span className={`spd-lv spd-lv-${meta.levels[s]}`}>{LEVEL_TAG[meta.levels[s]]}</span>}</b>
                    <span className="spd-seat-bid">
                      {bd ? <em className={bd.nil ? (nilBroken ? "is-bust" : "is-nil") : ""}>{bd.nil ? bidText(bd) : `Bid ${bd.n}`}</em> : hs.phase === "bid" ? <em className="opacity-60">{turnNow ? "bidding…" : "—"}</em> : null}
                      {hs.phase !== "bid" && <strong>Won {hs.tricks[s]}</strong>}
                    </span>
                  </span>
                  <AnimatePresence>{bubbles[s] && <motion.span key={bubbles[s]!.id} className={`spd-bubble spd-bubble-${s}`} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>{bubbles[s]!.text}</motion.span>}</AnimatePresence>
                </div>
              );
            })}
            {ui === "play" && <p className={`spd-status ${g.portrait ? "spd-status-port" : ""}`} style={{ top: g.statusY, left: g.W / 2 }}>{status}</p>}
          </>
        )}

        {/* tools */}
        {g && hs && ui === "play" && (
          <div className="spd-tools" style={{ top: g.toolsY }}>
            {hints && <button type="button" className="spd-icon" onClick={askHint} disabled={!myTurn} aria-label="Hint"><Lightbulb className="size-5" /></button>}
            <button type="button" className="spd-icon" onClick={() => { play("click", { gain: 0.3 }); setLastOpen((x) => !x); }} disabled={!hs.last} aria-label="Last trick"><History className="size-5" /></button>
          </div>
        )}
      </div>

      {/* bidding */}
      <AnimatePresence>
        {g && hs && myTurn && hs.phase === "bid" && (
          blindChance
            ? <BlindAsk key="blind" behind={Math.max(...scores.filter((_, i) => i !== teamOf(rules, 0))) - scores[teamOf(rules, 0)]} onBlind={() => placeBid(BLIND_NIL)} onLook={showCards} />
            : <BidPanel key="bid" h={hs} options={legalBids(rules, hs, 0)} hint={hint?.bid ?? null} partner={solo ? null : { name: names[2], bid: hs.bids[2] }} mode={rules.mode} onBid={placeBid} />
        )}
        {g && hs && myTurn && hs.phase === "exchange" && (
          <motion.div key="swap" className="spd-swapbar" style={{ x: "-50%" }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <span>{sel.length}/2 chosen</span>
            <button type="button" className="spd-btn spd-btn-gold" disabled={sel.length !== 2} onClick={() => giveTwo(sel)}>Pass to {names[2]}</button>
          </motion.div>
        )}
        {lastOpen && hs?.last && (
          <motion.div key="last" className="spd-last" style={{ x: "-50%" }} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} onClick={() => setLastOpen(false)}>
            <small>Last trick · {hs.last.winner === 0 ? "you" : names[hs.last.winner]} took it</small>
            <div>{hs.last.plays.map((p) => <span key={p.card} className={p.seat === hs.last!.winner ? "is-win" : ""}><MiniCard c={p.card} w={40} /><em>{p.seat === 0 ? "You" : names[p.seat]}</em></span>)}</div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>{toast && <motion.div key={toast} className="spd-toast" style={{ x: "-50%" }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{toast}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {ui === "show" && show && (
          <HandResult key="res" show={show} teamName={teamName} names={names} auto={auto} onNext={() => { play("click", { gain: 0.4 }); setUi("sheet"); }} />
        )}
        {(ui === "sheet" || sheetOpen) && (
          <ScoreSheet key="sheet" ms={ms} teamName={teamName} title={meta.title} live={sheetOpen && ui !== "sheet"} auto={auto && ui === "sheet"}
            onClose={() => { play("click", { gain: 0.4 }); if (sheetOpen && ui !== "sheet") setSheetOpen(false); else if (ms.over) onEnd({ ...savedRef.current, match: ms, hand: null }); else startHand(); }} />
        )}
      </AnimatePresence>
    </div>
  );
}

/** one card on the table (memoised: a move re-renders only the cards that change) */
const CardEl = memo(function CardEl({ c, cls, w, h, t, z, delay, face, back, bind }: { c: Card; cls: string; w: number; h: number; t: string; z: number; delay: number; face: boolean; back: string; bind: (c: Card, el: HTMLDivElement | null) => void }) {
  const ref = useCallback((el: HTMLDivElement | null) => bind(c, el), [bind, c]);
  return (
    <div ref={ref} data-card={c} className={cls} style={{ width: w, height: h, transform: t, zIndex: z, transitionDelay: delay >= 0 ? `${delay}ms` : undefined }} aria-label={face ? label(c) : "card"}>
      <div className={`spd-flip ${face ? "up" : ""}`}>
        <div className="spd-face spd-front">{face && <CardFace c={c} />}</div>
        <div className="spd-face spd-back"><CardBack back={back} /></div>
      </div>
    </div>
  );
});

function BlindAsk({ behind, onBlind, onLook }: { behind: number; onBlind: () => void; onLook: () => void }) {
  return (
    <motion.div className="spd-panel spd-bidpanel" style={{ x: "-50%", y: "-50%" }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <p className="spd-panel-h">Blind Nil?</p>
      <p className="text-[13px] opacity-85">Your side is {behind} behind. Bid Blind Nil before you look at your cards: take no tricks for <b>+200</b>, or lose 200. You and your partner then swap two cards.</p>
      <div className="mt-3 flex justify-center gap-2">
        <button type="button" className="spd-btn spd-btn-nil" onClick={onBlind}>Blind Nil</button>
        <button type="button" className="spd-btn spd-btn-gold" onClick={onLook}>Show my cards</button>
      </div>
    </motion.div>
  );
}

function BidPanel({ h, options, hint, partner, mode, onBid }: { h: HandState; options: Bid[]; hint: Bid | null; partner: { name: string; bid: Bid | null } | null; mode: string; onBid: (b: Bid) => void }) {
  const can = (n: number) => options.some((b) => !b.nil && b.n === n);
  const nil = options.find((b) => b.nil && !b.blind);
  const sum = h.bids.reduce((a, b) => a + (b && !b.nil ? b.n : 0), 0);
  const note = mode === "whiz" ? "Whiz: bid the number of spades you hold, or Nil." : mode === "mirror" ? "Mirror: your bid is the number of spades you hold." : mode === "suicide" ? (options.every((b) => b.nil) ? "Suicide: your partner bid — you must go Nil." : options.some((b) => b.nil) ? "Suicide: one of you bids Nil, the other at least 4." : "Suicide: your partner is Nil — bid at least 4.") : "";
  return (
    <motion.div className="spd-panel spd-bidpanel" style={{ x: "-50%", y: "-50%" }} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
      <p className="spd-panel-h">Your bid</p>
      <p className="text-[12px] opacity-80">{partner ? (partner.bid ? `${partner.name} bid ${bidText(partner.bid)}` : `${partner.name} bids after you`) : "Everyone for themselves"} · table total {sum}{note ? <><br />{note}</> : null}</p>
      <div className="spd-bidgrid">
        {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" disabled={!can(n)} className={hint && !hint.nil && hint.n === n ? "is-hint" : ""} onClick={() => onBid({ n, nil: false, blind: false })}>{n}</button>
        ))}
        <button type="button" disabled={!nil} className={`spd-nilbtn ${hint?.nil ? "is-hint" : ""}`} onClick={() => nil && onBid(nil)}>Nil</button>
      </div>
    </motion.div>
  );
}

function HandResult({ show, teamName, names, auto, onNext }: { show: Show; teamName: (t: number) => string; names: string[]; auto: boolean; onNext: () => void }) {
  useEffect(() => { if (!auto) return; const t = setTimeout(onNext, 2600); return () => clearTimeout(t); }, [auto, onNext]);
  const h = show.hand;
  return (
    <motion.div className="spd-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="spd-sheet spd-handres" initial={{ y: 30, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 30 }}>
        <p className="spd-panel-h text-center">Hand {show.after.hands.length}</p>
        <div className="grid gap-2 sm:grid-cols-2">
          {show.results.map((t) => (
            <div key={t.team} className={`spd-res ${t.seats.includes(0) ? "is-us" : ""}`}>
              <p className="spd-res-h"><b>{teamName(t.team)}</b><strong className={t.points >= 0 ? "text-[#9ff0c8]" : "text-[#ff9b8f]"}>{t.points >= 0 ? "+" : ""}{t.points}</strong></p>
              <p className="text-[11.5px] opacity-75">{t.seats.map((s) => `${s === 0 ? "You" : names[s]}: ${bidText(h.bids[s])} bid, took ${h.tricks[s]}`).join(" · ")}</p>
              <ul>{t.lines.map((l, i) => <li key={i}><span>{l.label}</span><b>{l.pts > 0 ? "+" : ""}{l.pts}</b></li>)}</ul>
              <p className="spd-res-tot"><span>Total</span><b>{show.after.scores[t.team]}</b></p>
            </div>
          ))}
        </div>
        <button type="button" className="spd-btn spd-btn-gold w-full" onClick={onNext}>{show.after.over ? "Final score" : "Score sheet"}</button>
      </motion.div>
    </motion.div>
  );
}

export function ScoreSheet({ ms, teamName, title, live, auto, onClose }: { ms: MatchState; teamName: (t: number) => string; title: string; live: boolean; auto: boolean; onClose: () => void }) {
  useEffect(() => { if (!auto) return; const t = setTimeout(onClose, 1800); return () => clearTimeout(t); }, [auto, onClose]);
  const n = ms.scores.length;
  const run = ms.scores.map(() => 0);
  return (
    <motion.div className="spd-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={live ? onClose : undefined}>
      <motion.div className="spd-sheet" initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()}>
        <div className="spd-sheet-head">
          <span><small>{title}</small><b><ListOrdered className="mr-1 inline size-5" />Score sheet</b></span>
          {live && <button type="button" className="spd-x" onClick={onClose} aria-label="Close"><X className="size-5" /></button>}
        </div>
        <div className="spd-sheet-body">
          <table className="spd-tbl">
            <thead><tr><th>#</th>{ms.scores.map((_, t) => <th key={t}>{teamName(t)}</th>)}</tr></thead>
            <tbody>
              {ms.hands.length === 0 && <tr><td colSpan={n + 1} className="opacity-60">No hands yet</td></tr>}
              {ms.hands.map((hd, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  {hd.results.map((t) => {
                    run[t.team] += t.points;
                    const nil = t.nils.map((x) => `${x.blind ? "BN" : "N"}${x.made ? "✓" : "✗"}`).join(" ");
                    return <td key={t.team}><span className="opacity-70">{t.bid ? `${t.won}/${t.bid}` : ""}{nil ? ` ${nil}` : ""}</span> <b className={t.points < 0 ? "text-[#ff9b8f]" : ""}>{t.points >= 0 ? "+" : ""}{t.points}</b> <em>{run[t.team]}</em></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="spd-totals">
            {ms.scores.map((s, t) => (
              <div key={t} className={`spd-total ${ms.winner === t ? "is-win" : ""}`}><span>{teamName(t)}</span><b>{s}</b><small>{ms.rules.bags ? `${ms.bags[t]} bags carried` : ""}</small></div>
            ))}
          </div>
          <p className="mt-2 text-center text-[11.5px] opacity-65">{MODE_LABEL[ms.rules.mode]} to {ms.rules.target}{ms.rules.mercy ? " · a side at −200 loses" : ""}{ms.rules.bags ? " · every 10 bags −100" : ""}</p>
        </div>
        <button type="button" className="spd-btn spd-btn-gold w-full" onClick={onClose}>{live ? "Back to the table" : ms.over ? "Match result" : "Next hand"}</button>
      </motion.div>
    </motion.div>
  );
}
