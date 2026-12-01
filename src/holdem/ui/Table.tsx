"use client";
// The poker table: one hand after another until the game is decided. Cards are absolutely placed elements whose
// transforms come from ./layout; CSS transitions do the dealing, folding, board cards and flips, and the chips slide
// into the pot and out to the winners — nothing runs per frame. You act with the buttons (fold, check or call, bet or
// raise with the slider and the pot-size presets) or with the keys.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, History, Lightbulb, X } from "lucide-react";
import { label, rng, type Card } from "../cards";
import { bestFive, catOf, evaluate, handName } from "../eval";
import { LIMIT_LABEL, act, legal, potTotal, type HandState, type Move } from "../rules";
import { blindsOf, deal, handsToNext, nextBlinds, settle, vpipOf, type Game } from "../table";
import { decide, hint as askHint, type Hint } from "../ai";
import type { Mission } from "../circuit";
import { play, Playlist } from "../sound";
import type { Pace, Saved, Track } from "../save";
import { CardBack, CardFace, ChipStack, DealerButton, Emblem } from "./CardArt";
import { geometry, type Geo } from "./layout";

export interface TableMeta { title: string; sub: string; felt: [string, string]; neon: string; music: string; mission: Mission | null; emblem: string }
type Ui = "deal" | "play" | "show" | "wait";
interface Label { text: string; kind: string; id: number }
interface Shown { lines: { text: string; you: boolean }[]; winners: number[]; best: Card[]; big: boolean }
const PACE: Record<Pace, { act: number; street: number; show: number }> = { relaxed: { act: 1100, street: 900, show: 4200 }, normal: { act: 720, street: 650, show: 3300 }, fast: { act: 360, street: 380, show: 2300 } };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const fmt = (n: number) => n.toLocaleString("en-US");

export interface HandSummary { n: number; lines: string[]; you: number }

export default function Table({ saved, meta, back, pace, fourColor, helper, hints, autoNext, paused, onSave, onEnd, onHand }: {
  saved: Saved; meta: TableMeta; back: string; pace: Pace; fourColor: boolean; helper: boolean; hints: boolean; autoNext: boolean; paused: boolean;
  onSave: (s: Saved) => void; onEnd: (s: Saved, left?: boolean) => void; onHand: (h: HandState, before: number[], game: Game) => void;
}) {
  const [game, setGame] = useState<Game>(saved.game);
  const [hs, setHs] = useState<HandState | null>(saved.hand);
  const [before, setBefore] = useState<number[]>(saved.before);
  const [track, setTrack] = useState<Track>(saved.track);
  const [ui, setUi] = useState<Ui>(saved.hand ? (saved.hand.over ? "show" : "play") : "wait");
  const [dealStage, setDealStage] = useState(saved.hand ? 2 : 0);
  const [boardShown, setBoardShown] = useState(saved.hand ? saved.hand.board.length : 0);
  const [exposedShown, setExposedShown] = useState(!!saved.hand?.exposed);
  const [sweep, setSweep] = useState<{ amounts: number[]; go: boolean } | null>(null);
  const [award, setAward] = useState<{ amounts: number[]; go: boolean } | null>(null);
  const [shown, setShown] = useState<Shown | null>(null);
  const [labels, setLabels] = useState<(Label | null)[]>(saved.game.players.map(() => null));
  const [toast, setToast] = useState("");
  const [raiseTo, setRaiseTo] = useState(0);
  const [hint, setHint] = useState<Hint | null>(null);
  const [sheet, setSheet] = useState<"" | "history" | "ranks">("");
  const [history, setHistory] = useState<HandSummary[]>([]);
  const [rebuy, setRebuy] = useState(false);
  const [auto, setAuto] = useState(false);
  const [size, setSize] = useState({ W: 0, H: 0 });
  const host = useRef<HTMLDivElement>(null);
  const hsRef = useRef(hs), gameRef = useRef(game), busy = useRef(false), pausedRef = useRef(paused), alive = useRef(true), handNo = useRef(0), beforeRef = useRef(before), trackRef = useRef(track);
  const playlist = useRef<Playlist | null>(null);
  // the hand-flow steps call each other through refs (they're declared below)
  const revealRef = useRef<((h0: HandState, h: HandState, quick?: boolean) => Promise<void>) | null>(null);
  const finishRef = useRef<((h: HandState) => void) | null>(null);
  useEffect(() => { hsRef.current = hs; }, [hs]);
  useEffect(() => { gameRef.current = game; }, [game]);
  useEffect(() => { beforeRef.current = before; }, [before]);
  useEffect(() => { trackRef.current = track; }, [track]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2600); return () => clearTimeout(t); }, [toast]);
  const n = game.players.length;

  // ---------------------------------------------------------------- size
  useLayoutEffect(() => {
    const el = host.current; if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSize({ W: Math.round(r.width), H: Math.round(r.height) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const g = useMemo<Geo | null>(() => (size.W ? geometry(size.W, size.H, n) : null), [size, n]);

  // ---------------------------------------------------------------- music
  useEffect(() => {
    playlist.current = new Playlist(meta.music);
    playlist.current.next();
    const t = setInterval(() => playlist.current?.tick(), 5000);
    return () => clearInterval(t);
  }, [meta.music]);

  // ---------------------------------------------------------------- persistence: the hand is saved until its chips are
  // settled into the game, so closing the tab during a showdown can't undo it
  const savedRef = useRef(saved);
  const resumedOver = useRef(!!saved.hand?.over);
  useEffect(() => { onSave({ ...savedRef.current, game, hand: hs, before, track }); }, [game, hs, before, track, onSave]);

  // ---------------------------------------------------------------- hands
  const startHand = useCallback(() => {
    const gm = gameRef.current;
    if (gm.over) return;
    if (gm.kind === "cash" && gm.players[0].stack <= 0) { setRebuy(true); return; }
    const h = deal(gm, rng((Date.now() ^ (Math.random() * 1e9)) >>> 0));
    handNo.current++;
    const st = gm.players.map((p) => (p.busted ? 0 : p.stack));
    setBefore(st); beforeRef.current = st;
    setHs(h); hsRef.current = h;
    setShown(null); setAward(null); setSweep(null); setHint(null); setExposedShown(false);
    setLabels(gm.players.map(() => null));
    setBoardShown(0); setUi("deal"); setDealStage(0);
    if (gm.handNo > 0 && gm.handNo % 4 === 0) playlist.current?.next();
    const alivePl = gm.players.filter((p) => !p.busted && p.stack > 0).length;
    if (gm.kind !== "cash" && alivePl === 2 && gm.players.length > 2) playlist.current?.final();
    play("shuffle", { gain: 0.5 });
    const inHand = h.seats.filter((s) => s.inHand).length;
    for (let k = 0; k < inHand * 2; k++) play("deal", { gain: 0.3, delay: 0.45 + k * 0.07, rate: 0.95 + (k % 4) * 0.03 });
    // the blinds go in with a little chip sound
    play("chip", { gain: 0.3, delay: 0.3 });
    requestAnimationFrame(() => requestAnimationFrame(() => { if (alive.current) setDealStage(1); }));
    setTimeout(() => { if (!alive.current) return; setDealStage(2); setUi("play"); if (h.over || h.exposed) void revealRef.current?.(h, h, true); }, 450 + inHand * 2 * 70 + 450);
  }, []);
  useEffect(() => {
    if (!saved.hand) { const t = setTimeout(() => startHand(), 300); return () => clearTimeout(t); }
    if (saved.hand.over) { const t = setTimeout(() => finishRef.current?.(saved.hand!), 300); return () => clearTimeout(t); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- the end of a hand
  const finishHand = useCallback((h: HandState) => {
    const gm = gameRef.current, bf = beforeRef.current;
    const res = h.result!;
    const names = gm.players.map((p, i) => (i === 0 ? "You" : p.name.split(" ")[0]));
    const lines: Shown["lines"] = [];
    const winners = new Set<number>();
    let best: Card[] = [];
    res.pots.forEach((p, k) => {
      if (p.returned) return;
      p.winners.forEach((w) => winners.add(w));
      const who = p.winners.map((w) => names[w]).join(" & ");
      const potName = res.pots.filter((x) => !x.returned).length > 1 ? (k === 0 ? "the main pot" : "a side pot") : "the pot";
      const verb = p.winners.length === 1 && p.winners[0] === 0 ? "win" : p.winners.length > 1 ? "split" : "wins";
      const hand = res.uncontested || p.score === 0 && p.eligible.length === 1 ? "" : ` with ${handName(p.score)}`;
      lines.push({ text: `${who} ${verb} ${potName} (${fmt(p.amount)})${hand}`, you: p.winners.includes(0) });
      if (!res.uncontested && !best.length && p.winners.length) { const w = p.winners[0]; best = bestFive([...h.seats[w].cards, ...h.board]); }
    });
    const big = res.pots.some((p) => !p.returned && p.amount >= blindsOf(gm).bb * 40);
    setShown({ lines, winners: [...winners], best, big });
    setUi("show");
    const won = res.won[0] > 0 && res.pots.some((p) => !p.returned && p.winners.includes(0));
    if (!res.uncontested) play("flip", { gain: 0.45 });
    play(won ? (big ? "bigwin" : "win") : h.seats[0].inHand && !h.seats[0].folded ? "lose" : "collect", { gain: won ? 0.6 : 0.45, delay: res.uncontested ? 0.1 : 0.6 });
    // the pots slide to their winners
    const amounts = h.seats.map((_, i) => res.won[i]);
    setAward({ amounts, go: false });
    setTimeout(() => { if (alive.current) setAward((a) => (a ? { ...a, go: true } : a)); }, res.uncontested ? 250 : 900);
    // the mission tracker and the history
    const sc0 = res.scores[0];
    const t: Track = { ...trackRef.current, hands: trackRef.current.hands + 1 };
    const myWin = res.pots.filter((p) => !p.returned && p.winners.includes(0)).reduce((a, p) => a + p.amount / p.winners.length, 0);
    if (myWin > 0) {
      t.bestPot = Math.max(t.bestPot, myWin / blindsOf(gm).bb);
      if (sc0 !== null && !res.uncontested) { const c = catOf(sc0); if (c >= 5) t.flush = true; if (c >= 4) t.straight = true; if (c >= 6) t.boat = true; }
      if (res.uncontested && h.board.length >= 3 && h.log.some((a) => a.seat === 0 && (a.kind === "bet" || a.kind === "raise") && a.street !== "preflop")) t.bluff = true;
    }
    if (sc0 !== null && catOf(sc0) >= 6) t.boat = true;
    const lost = bf[0] - h.seats[0].stack;
    if (bf[0] > 0) t.worstLoss = Math.max(t.worstLoss, lost / bf[0]);
    t.kos += h.seats.filter((s, i) => i !== 0 && bf[i] > 0 && s.stack === 0 && res.won[0] > 0).length;
    const st = h.seats.map((s, i) => (gm.players[i].busted ? Infinity : s.stack));
    if (h.seats[0].stack > 0 && h.seats[0].stack === Math.min(...st.filter((x) => x > 0))) t.shortest = true;
    setTrack(t); trackRef.current = t;
    if (!resumedOver.current) onHand(h, bf, gm); // a hand finished before a reload was counted then
    resumedOver.current = false;
    setHistory((hh) => [{ n: gm.handNo + 1, lines: summary(h, gm), you: res.won[0] - (bf[0] - h.seats[0].stack + res.won[0]) }, ...hh].slice(0, 25));
  }, [onHand]);

  useEffect(() => { finishRef.current = finishHand; }, [finishHand]);

  /** after the hand: move the chips into the game, then the next hand (or the end) */
  const nextHand = useCallback(() => {
    const h = hsRef.current;
    if (!h || !h.over) return;
    const prev = gameRef.current;
    const gm = settle(prev, h, beforeRef.current);
    setGame(gm); gameRef.current = gm;
    setHs(null); hsRef.current = null;
    const newlyOut = gm.out.filter((i) => !prev.out.includes(i));
    const msgs: string[] = [];
    if (newlyOut.length) { play("bust", { gain: 0.5 }); msgs.push(newlyOut.map((i) => (i === 0 ? "You're out" : `${gm.players[i].name.split(" ")[0]} is out (${ordinal(gm.players[i].place)})`)).join(" · ")); }
    if (gm.level > prev.level && !gm.over) { play("blinds", { gain: 0.5, delay: 0.3 }); msgs.push(`Blinds up: ${fmt(blindsOf(gm).sb)}/${fmt(blindsOf(gm).bb)}${blindsOf(gm).ante ? ` · ante ${fmt(blindsOf(gm).ante)}` : ""}`); }
    if (msgs.length) setToast(msgs.join(" — "));
    if (gm.over) { setTimeout(() => { if (alive.current) onEnd({ ...savedRef.current, game: gm, hand: null, before: gm.players.map((p) => p.stack), track: trackRef.current }); }, 900); return; }
    setUi("wait");
    setTimeout(() => { if (alive.current) startHand(); }, 500);
  }, [onEnd, startHand]);

  // the next hand comes by itself after a moment (or when you press the button)
  useEffect(() => {
    if (ui !== "show" || !autoNext || paused || sheet) return;
    const t = setTimeout(nextHand, PACE[pace].show);
    return () => clearTimeout(t);
  }, [ui, autoNext, paused, sheet, pace, nextHand]);

  /** show what a move changed: chips into the pot at the end of a street, then the new board cards */
  const reveal = useCallback(async (h0: HandState, h: HandState, quick = false) => {
    const my = handNo.current;
    const stale = () => !alive.current || handNo.current !== my;
    const p = PACE[pace];
    const streetEnded = h.board.length > h0.board.length || (h.over && !quick) || h.street !== h0.street;
    if (streetEnded && !quick) {
      // every bet of the street slides into the pot
      const st = h0.street;
      const amounts = h.seats.map((_, i) => h.log.filter((a) => a.seat === i && a.street === st && a.kind !== "ante").reduce((s, a) => s + a.amount, 0));
      if (amounts.some((x) => x > 0)) {
        setSweep({ amounts, go: false });
        await sleep(60); if (stale()) return;
        setSweep({ amounts, go: true });
        play("collect", { gain: 0.4 });
        await sleep(420); if (stale()) return;
      }
      setSweep(null);
    }
    if (h.exposed) { setExposedShown(true); play("allin", { gain: 0.45 }); await sleep(quick ? 200 : 700); if (stale()) return; }
    // the board, a street at a time (slower when everyone's all-in: let it breathe)
    let shownNow = h0.board.length;
    while (shownNow < h.board.length) {
      const nextLen = shownNow === 0 ? 3 : shownNow + 1;
      await sleep(h.exposed ? p.street + 500 : p.street); if (stale()) return;
      for (let k = shownNow; k < nextLen; k++) play("flip", { gain: 0.4, delay: (k - shownNow) * 0.12 });
      shownNow = nextLen;
      setBoardShown(nextLen);
    }
    setLabels((ls) => (h.street !== h0.street ? ls.map((l, i) => (l && h.seats[i].allIn ? l : l && l.kind === "fold" ? l : null)) : ls));
    if (h.over) { await sleep(h.result?.uncontested ? 250 : 500); if (stale()) return; finishHand(h); }
  }, [pace, finishHand]);
  const busyReveal = useRef(false);
  useEffect(() => { revealRef.current = reveal; }, [reveal]);

  /** a move by anyone */
  const advance = useCallback((h0: HandState, h: HandState, who: number, m: Move) => {
    setHs(h); hsRef.current = h;
    const a = h.log[h.log.length - 1];
    const allIn = a && a.seat === who && a.allIn;
    const text = m.kind === "fold" ? "Fold" : m.kind === "check" ? "Check" : allIn ? "All-in" : m.kind === "call" ? `Call ${fmt(a.amount)}` : `${a.kind === "bet" ? "Bet" : "Raise to"} ${fmt(a.to)}`;
    setLabels((ls) => { const x = [...ls]; x[who] = { text, kind: allIn ? "allin" : m.kind, id: Math.random() }; return x; });
    const pan = who === 0 ? 0 : (who / n) * 1.2 - 0.6;
    if (m.kind === "fold") play("fold", { gain: 0.45, pan });
    else if (m.kind === "check") play("check", { gain: 0.5, pan });
    else if (allIn) play("allin", { gain: 0.5, pan });
    else play(m.kind === "call" ? "chip" : "bet", { gain: 0.5, pan });
    setHint(null);
    if (h.board.length !== h0.board.length || h.over || h.street !== h0.street) {
      busyReveal.current = true;
      void reveal(h0, h).finally(() => { busyReveal.current = false; });
    }
  }, [n, reveal]);

  // ---------------------------------------------------------------- the computer players
  const settled = !!hs && boardShown === hs.board.length && !sweep;
  useEffect(() => {
    if (ui !== "play" || !hs || hs.over || hs.turn < 0 || hs.turn === 0 && !auto || !settled || busy.current || paused) return;
    busy.current = true;
    const h0 = hs, my = handNo.current, s = hs.turn;
    const gm = gameRef.current;
    const lv = s === 0 ? "hard" : (gm.players[s].level as "easy" | "medium" | "hard");
    const outOfIt = h0.seats[0].folded || !h0.seats[0].inHand || h0.seats[0].allIn;
    (async () => {
      const t0 = performance.now();
      const d = decide(h0, s, { level: lv, tournament: gm.kind !== "cash", rand: Math.random, vpip: vpipOf(gm) });
      const wait = (outOfIt ? PACE[pace].act * 0.45 : PACE[pace].act * (0.7 + Math.random() * 0.6)) - (performance.now() - t0);
      if (wait > 0) await sleep(wait);
      if (!alive.current || hsRef.current !== h0 || handNo.current !== my || pausedRef.current) return;
      advance(h0, act(h0, s, d.move), s, d.move);
    })().catch(() => {
      // never let a failed decision freeze the table: make the safest legal move instead
      try {
        const h = hsRef.current;
        if (h && h === h0 && !h.over && h.turn === s) { const L2 = legal(h, s); const m: Move = L2.check ? { kind: "check" } : L2.call > 0 ? { kind: "call" } : { kind: "fold" }; advance(h, act(h, s, m), s, m); }
      } catch { /* a stale turn */ }
    }).finally(() => { busy.current = false; });
  }, [ui, hs, settled, paused, pace, advance, auto]);

  // ---------------------------------------------------------------- your moves
  const myTurn = !!hs && ui === "play" && !hs.over && hs.turn === 0 && settled && !paused;
  const L = useMemo(() => (myTurn && hs ? legal(hs, 0) : null), [myTurn, hs]);
  useEffect(() => { if (L) setRaiseTo(L.minTo); }, [L]); // eslint-disable-line react-hooks/set-state-in-effect
  useEffect(() => { if (myTurn) play("turn", { gain: 0.3 }); }, [myTurn]);
  const mine = useCallback((m: Move) => {
    const h = hsRef.current;
    if (!h || h.turn !== 0 || h.over) return;
    try { advance(h, act(h, 0, m), 0, m); } catch (e) { play("deny", { gain: 0.4 }); setToast((e as Error).message); }
  }, [advance]);
  const pot = hs ? potTotal(hs) : 0;
  const presets = useMemo(() => {
    if (!L || !hs || !L.raise) return [];
    const toCall = L.call, out: { label: string; to: number }[] = [];
    const add = (lb: string, to: number) => {
      const t = Math.round(Math.max(L.minTo, Math.min(L.maxTo, to)));
      const name = t >= L.allInTo ? "All-in" : t >= L.maxTo && hs.limit === "pl" ? "Pot" : lb;
      if (!out.some((o) => o.to === t)) out.push({ label: name, to: t });
    };
    if (hs.limit === "fl") return [{ label: L.betWord === "bet" ? "Bet" : "Raise", to: L.minTo }];
    add("Min", L.minTo);
    add("½ Pot", hs.current + (pot + toCall) * 0.5);
    add("¾ Pot", hs.current + (pot + toCall) * 0.75);
    add("Pot", hs.current + pot + toCall);
    if (hs.limit === "nl") add("All-in", L.allInTo);
    return out;
  }, [L, hs, pot]);
  const doRaise = useCallback((to: number) => mine({ kind: "raise", to }), [mine]);
  const showHint = useCallback(() => {
    const h = hsRef.current;
    if (!h || h.turn !== 0 || h.over) return;
    play("hint", { gain: 0.4 });
    const x = askHint(h, 0, Math.random);
    setHint(x); setToast(x.text);
    if (x.move.kind === "raise") setRaiseTo(x.move.to);
  }, []);

  // ---------------------------------------------------------------- QA / clip autoplay (dev only): the Hard player takes your seat
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __holdemTable?: unknown }).__holdemTable = { auto: (on = true) => setAuto(on), state: () => ({ ui, hand: hsRef.current, game: gameRef.current }), next: () => nextHand() };
  }, [ui, nextHand]);
  useEffect(() => { if (auto && ui === "show") { const t = setTimeout(nextHand, 2200); return () => clearTimeout(t); } }, [auto, ui, nextHand]);

  // keys: F fold, C / Space check or call, R raise, A all-in, ↑ ↓ raise size, H hint
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "h") { showHint(); return; }
      if (k === "n" && ui === "show") { nextHand(); return; }
      if (!L) return;
      if (k === "f" && L.fold) mine({ kind: "fold" });
      else if (k === "c" || k === " ") { e.preventDefault(); mine(L.check ? { kind: "check" } : { kind: "call" }); }
      else if ((k === "r" || k === "enter") && L.raise) doRaise(raiseTo || L.minTo);
      else if (k === "a" && L.raise && L.maxTo === L.allInTo) doRaise(L.allInTo);
      else if ((k === "arrowup" || k === "arrowdown") && L.raise) { e.preventDefault(); const st = Math.max(1, blindsOf(gameRef.current).bb / 2); setRaiseTo((v) => Math.max(L.minTo, Math.min(L.maxTo, (v || L.minTo) + (k === "arrowup" ? st : -st)))); play("slide", { gain: 0.2 }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [L, ui, raiseTo, mine, doRaise, showHint, nextHand]);

  // ---------------------------------------------------------------- render
  const bl = blindsOf(game);
  const nb = nextBlinds(game);
  const players = game.players;
  const names = players.map((p, i) => (i === 0 ? "You" : p.name.split(" ")[0]));
  const showAll = ui === "show" && !!hs?.result && !hs.result.uncontested;
  const faceUp = (seat: number) => seat === 0 || ((exposedShown || showAll) && !!hs && !hs.seats[seat].folded);
  const myScore = hs && hs.seats[0].inHand && hs.seats[0].cards.length === 2 ? evaluate([...hs.seats[0].cards, ...hs.board.slice(0, boardShown)]) : null;
  const left = players.filter((p) => !p.busted && p.stack > 0).length;
  const shownStack = (i: number) => {
    if (!hs) return players[i].stack;
    const won = hs.over && hs.result ? hs.result.won[i] : 0;
    return hs.seats[i].stack - (award && !award.go ? won : 0) - (hs.over && !award ? won : 0);
  };
  const potShown = hs ? (hs.over ? (award?.go ? 0 : hs.result!.won.reduce((a, b) => a + b, 0)) : pot - hs.seats.reduce((a, s) => a + s.bet, 0) - (sweep && !sweep.go ? sweep.amounts.reduce((a, b) => a + b, 0) : 0)) : 0;
  const cards: { c: Card; x: number; y: number; r: number; s: number; face: boolean; z: number; gone: boolean; win: boolean; dim: boolean; delay: number }[] = [];
  if (g && hs) {
    const deckAt = (k: number) => ({ x: g.deck.x, y: g.deck.y, r: 0, s: 0.55, face: false, z: 5 + k, gone: false, win: false, dim: false, delay: -1 });
    const winSet = new Set(shown?.best ?? []);
    let k = 0;
    const order: number[] = [];
    for (let j = 1; j <= n; j++) { const i = (hs.button + j) % n; if (hs.seats[i].inHand) order.push(i); }
    hs.seats.forEach((s, i) => {
      if (!s.inHand) return;
      s.cards.forEach((c, j) => {
        const dealIdx = j * order.length + order.indexOf(i);
        if (dealStage === 0) { cards.push({ c, ...deckAt(k++) }); return; }
        const sg = g.seats[i];
        const mineSeat = i === 0;
        const sc = mineSeat ? g.mineS : sg.holeS;
        const off = (j - 0.5) * g.cw * sc * (mineSeat ? 0.72 : 0.42);
        const folded = s.folded;
        const win = !!shown && winSet.has(c) && shown.winners.includes(i);
        cards.push({
          c, x: folded && !mineSeat ? g.muck.x : sg.hole.x + off, y: folded && !mineSeat ? g.muck.y : sg.hole.y + (mineSeat ? 0 : Math.abs(j - 0.5) * 2), r: (j - 0.5) * (mineSeat ? 7 : 10),
          s: folded && !mineSeat ? 0.4 : sc, face: faceUp(i) && !(folded && !mineSeat), z: (mineSeat ? 300 : 200) + i * 3 + j, gone: folded && !mineSeat, win,
          dim: (mineSeat && folded) || (!!shown && shown.best.length > 0 && !win && !folded), delay: dealStage === 1 ? dealIdx * 70 : -1,
        });
      });
    });
    hs.board.forEach((c, j) => {
      if (j >= boardShown) { cards.push({ c, ...deckAt(40 + j), gone: true }); return; }
      const win = winSet.has(c);
      cards.push({ c, x: g.board[j].x, y: g.board[j].y, r: 0, s: 1, face: true, z: 100 + j, gone: false, win, dim: !!shown && shown.best.length > 0 && !win, delay: -1 });
    });
  }
  const seatLabel = (i: number) => labels[i];
  const yourTurnWords = L ? (L.check ? "Check" : `Call ${fmt(L.call)}`) : "";

  return (
    <div className="hld-table" style={{ ["--f1" as string]: meta.felt[0], ["--f2" as string]: meta.felt[1], ["--neon" as string]: meta.neon }}>
      <div className="hld-room" aria-hidden />
      <div className="hld-top">
        <div className="hld-info">
          <b>{meta.title}</b>
          <span>{LIMIT_LABEL[game.limit]} · Blinds {fmt(bl.sb)}/{fmt(bl.bb)}{bl.ante ? ` · ante ${fmt(bl.ante)}` : ""}{game.kind === "sng" && nb ? ` · up in ${handsToNext(game)}` : ""}{game.kind === "sng" ? ` · ${left} of ${n} left` : ""}</span>
        </div>
      </div>
      <div ref={host} className="hld-play">
        {g && (
          <>
            <div className="hld-felt" style={{ left: g.felt.cx - g.felt.rx, top: g.felt.cy - g.felt.ry, width: g.felt.rx * 2, height: g.felt.ry * 2 }}>
              <div className="hld-felt-logo">NEON ACE</div>
            </div>
            <div className="hld-deck" style={{ left: g.deck.x, top: g.deck.y, width: g.cw * 0.55, height: g.ch * 0.55 }}><CardBack back={back} /></div>
            {hs && <div className="hld-pot" style={{ left: g.pot.x, top: g.pot.y }}>{potShown > 0 && <ChipStack amount={potShown} size={20} />}{(hs.over ? potShown : pot) > 0 && <b>Pot {fmt(hs.over ? potShown : pot)}</b>}</div>}
            {/* the cards */}
            {cards.map((x) => <CardEl key={x.c} c={x.c} w={g.cw} h={g.ch} t={`translate3d(${(x.x - g.cw / 2).toFixed(1)}px, ${(x.y - g.ch / 2).toFixed(1)}px, 0) rotate(${x.r}deg) scale(${x.s})`} z={x.z} face={x.face} back={back} four={fourColor} cls={`hld-card ${x.gone ? "is-gone" : ""} ${x.win ? "is-win" : ""} ${x.dim ? "is-dim" : ""}`} delay={x.delay} />)}
            {/* bets in front of each player */}
            {hs && !hs.over && hs.seats.map((s, i) => s.bet > 0 && !(sweep && sweep.go) ? (
              <div key={`b${i}`} className="hld-bet" style={{ left: g.seats[i].bet.x, top: g.seats[i].bet.y }}><ChipStack amount={s.bet} size={18} /><b>{fmt(s.bet)}</b></div>
            ) : null)}
            {sweep && sweep.amounts.map((a, i) => a > 0 ? <div key={`s${i}`} className="hld-fly" style={{ left: sweep.go ? g.pot.x : g.seats[i].bet.x, top: sweep.go ? g.pot.y : g.seats[i].bet.y, opacity: sweep.go ? 0 : 1 }}><ChipStack amount={a} size={18} /></div> : null)}
            {award && award.amounts.map((a, i) => a > 0 ? <div key={`a${i}`} className="hld-fly hld-fly-slow" style={{ left: award.go ? g.seats[i].x : g.pot.x, top: award.go ? g.seats[i].y - 20 : g.pot.y, opacity: award.go ? 0 : 1 }}><ChipStack amount={a} size={22} /></div> : null)}
            {/* the dealer button */}
            {hs && <div className="hld-dealer" style={{ left: g.seats[hs.button].button.x, top: g.seats[hs.button].button.y }}><DealerButton size={Math.max(20, g.cw * 0.34)} /></div>}
            {/* the players */}
            {players.map((p, i) => {
              const sg = g.seats[i];
              const s = hs?.seats[i];
              const turn = !!hs && !hs.over && hs.turn === i && ui === "play";
              const out = p.busted || (!s?.inHand && !!hs);
              const lb = seatLabel(i);
              const winner = !!shown && shown.winners.includes(i);
              return (
                <div key={i} className={`hld-seat hld-seat-${sg.side} ${turn ? "is-turn" : ""} ${s?.folded ? "is-folded" : ""} ${out ? "is-out" : ""} ${winner ? "is-winner" : ""} ${i === 0 ? "is-you" : ""}`} style={{ left: sg.x, top: sg.y }}>
                  <span className="hld-av">{i === 0 ? <Emblem id={meta.emblem} /> : <span className="hld-mono" style={{ background: p.color }}>{p.initials}</span>}</span>
                  <span className="hld-seat-txt">
                    <b>{names[i]}{i !== 0 && p.level !== "you" && <i className={`hld-lv hld-lv-${p.level}`}>{p.level === "easy" ? "E" : p.level === "medium" ? "M" : "H"}</i>}</b>
                    <em>{p.busted ? (p.place ? ordinal(p.place) : "Out") : s?.allIn && !hs?.over ? "All-in" : fmt(shownStack(i))}</em>
                  </span>
                  {turn && i !== 0 && <span className="hld-think"><i /><i /><i /></span>}
                  <AnimatePresence>{lb && !hs?.over && <motion.span key={lb.id} className={`hld-act hld-act-${lb.kind}`} initial={{ opacity: 0, y: 4, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}>{lb.text}</motion.span>}</AnimatePresence>
                  {showAll && hs?.result?.scores[i] != null && !hs.seats[i].folded && <span className={`hld-handname ${winner ? "is-win" : ""}`}>{handName(hs.result.scores[i]!)}</span>}
                </div>
              );
            })}
            {/* your hand's name */}
            {helper && myScore !== null && hs && !hs.seats[0].folded && ui !== "deal" && <div className="hld-mine" style={{ left: g.mine.x, top: g.mine.y - g.ch * g.mineS * 0.5 - 16 }}>{handName(myScore)}</div>}
          </>
        )}
      </div>

      {/* the action bar */}
      {g && hs && (
        <div className={`hld-bar ${g.portrait ? "hld-bar-port" : ""}`}>
          <div className="hld-tools">
            {hints && <button type="button" className="hld-icon" onClick={showHint} disabled={!myTurn} aria-label="Hint"><Lightbulb className="size-5" /></button>}
            <button type="button" className="hld-icon" onClick={() => { play("click", { gain: 0.3 }); setSheet("history"); }} aria-label="Hand history"><History className="size-5" /></button>
            <button type="button" className="hld-icon" onClick={() => { play("click", { gain: 0.3 }); setSheet("ranks"); }} aria-label="Hand rankings"><BookOpen className="size-5" /></button>
          </div>
          {L ? (
            <div className="hld-acts">
              {L.raise && hs.limit !== "fl" && (
                <div className="hld-raise">
                  <div className="hld-presets">{presets.map((p) => <button key={p.label} type="button" className={raiseTo === p.to ? "is-on" : ""} onClick={() => { play("select", { gain: 0.25 }); setRaiseTo(p.to); }}>{p.label}</button>)}</div>
                  <input type="range" min={L.minTo} max={L.maxTo} step={Math.max(1, Math.round(bl.bb / 2))} value={Math.max(L.minTo, Math.min(L.maxTo, raiseTo || L.minTo))} onChange={(e) => setRaiseTo(Number(e.target.value))} aria-label="Raise amount" />
                </div>
              )}
              <div className="hld-btns">
                {L.fold && <button type="button" className="hld-btn hld-btn-fold" onClick={() => mine({ kind: "fold" })}>Fold</button>}
                <button type="button" className={`hld-btn hld-btn-call ${hint?.move.kind === "call" || hint?.move.kind === "check" ? "is-hint" : ""}`} onClick={() => mine(L.check ? { kind: "check" } : { kind: "call" })}>{yourTurnWords}{L.call > 0 && L.call >= hs.seats[0].stack ? " (all-in)" : ""}</button>
                {L.raise && <button type="button" className={`hld-btn hld-btn-raise ${hint?.move.kind === "raise" ? "is-hint" : ""}`} onClick={() => doRaise(hs.limit === "fl" ? L.minTo : Math.max(L.minTo, Math.min(L.maxTo, raiseTo || L.minTo)))}>
                  {(hs.limit === "fl" ? L.minTo : raiseTo) >= L.allInTo ? "All-in" : `${L.betWord === "bet" ? "Bet" : "Raise to"} ${fmt(hs.limit === "fl" ? L.minTo : Math.max(L.minTo, Math.min(L.maxTo, raiseTo || L.minTo)))}`}
                </button>}
              </div>
            </div>
          ) : ui === "show" ? (
            <div className="hld-acts"><div className="hld-btns"><button type="button" className="hld-btn hld-btn-call" onClick={() => { play("click", { gain: 0.35 }); nextHand(); }}>Next hand</button></div></div>
          ) : (
            <p className="hld-wait">{hs.seats[0].folded ? "You folded — watching the hand" : !hs.over && hs.turn > 0 ? `${names[hs.turn]} to act…` : ""}</p>
          )}
        </div>
      )}

      {/* who won */}
      <AnimatePresence>
        {ui === "show" && shown && shown.lines.length > 0 && (
          <motion.div key="won" className={`hld-result ${shown.lines.some((l) => l.you) ? "is-you" : ""}`} style={{ x: "-50%", top: g ? g.board[0].y + g.ch * 0.5 + 12 : undefined }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {shown.lines.map((l, i) => <p key={i} className={l.you ? "is-you" : ""}>{l.text}</p>)}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast} className="hld-toast" style={{ x: "-50%" }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{toast}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet === "history" && <HistorySheet key="h" items={history} onClose={() => setSheet("")} />}
        {sheet === "ranks" && <RanksSheet key="r" four={fourColor} onClose={() => setSheet("")} />}
        {rebuy && (
          <motion.div key="rb" className="hld-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="hld-sheet !w-[min(380px,100%)] text-center">
              <p className="hld-sheet-title">Out of chips</p>
              <p className="text-[14px] opacity-85">Buy back in for {fmt(game.start)} chips, or leave the table.</p>
              <div className="mt-3 flex justify-center gap-2">
                <button type="button" className="hld-btn hld-btn-call" onClick={() => { const gm = { ...gameRef.current, players: gameRef.current.players.map((p, i) => (i === 0 ? { ...p, stack: gameRef.current.start, buyins: p.buyins + 1 } : p)) }; setGame(gm); gameRef.current = gm; setRebuy(false); play("chip", { gain: 0.5 }); setTimeout(startHand, 300); }}>Rebuy</button>
                <button type="button" className="hld-btn hld-btn-fold" onClick={() => { setRebuy(false); onEnd({ ...savedRef.current, game: gameRef.current, hand: null, before: gameRef.current.players.map((p) => p.stack), track: trackRef.current }, true); }}>Leave</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const ordinal = (k: number) => `${k}${k === 1 ? "st" : k === 2 ? "nd" : k === 3 ? "rd" : "th"}`;

/** a short history of a hand (for the hand history sheet) */
function summary(h: HandState, gm: Game): string[] {
  const nm = (i: number) => (i === 0 ? "You" : gm.players[i].name.split(" ")[0]);
  const out: string[] = [];
  out.push(`Your cards: ${h.seats[0].cards.map(label).join(" ")}${h.board.length ? ` · Board: ${h.board.map(label).join(" ")}` : ""}`);
  let st = "";
  const acts: string[] = [];
  for (const a of h.log) {
    if (a.kind === "ante") continue;
    if (a.street !== st) { if (acts.length) out.push(`${st[0].toUpperCase()}${st.slice(1)}: ${acts.join(", ")}`); acts.length = 0; st = a.street; }
    acts.push(a.kind === "sb" ? `${nm(a.seat)} posts ${fmt(a.amount)}` : a.kind === "bb" ? `${nm(a.seat)} posts ${fmt(a.amount)}` : a.kind === "fold" ? `${nm(a.seat)} folds` : a.kind === "check" ? `${nm(a.seat)} checks` : a.kind === "call" ? `${nm(a.seat)} calls ${fmt(a.amount)}` : `${nm(a.seat)} ${a.kind === "bet" ? "bets" : "raises to"} ${fmt(a.to)}${a.allIn ? " (all-in)" : ""}`);
  }
  if (acts.length) out.push(`${st[0].toUpperCase()}${st.slice(1)}: ${acts.join(", ")}`);
  const r = h.result!;
  if (!r.uncontested) for (const i of r.showdown) out.push(`${nm(i)} shows ${h.seats[i].cards.map(label).join(" ")} — ${handName(r.scores[i]!)}`);
  r.pots.forEach((p) => { if (!p.returned) out.push(`${p.winners.map(nm).join(" & ")} ${p.winners.length > 1 ? "split" : p.winners[0] === 0 ? "win" : "wins"} ${fmt(p.amount)}`); });
  return out;
}

/** one card (memoised: a move re-renders only the cards that change) */
const CardEl = memo(function CardEl({ c, w, h, t, z, face, back, four, cls, delay }: { c: Card; w: number; h: number; t: string; z: number; face: boolean; back: string; four: boolean; cls: string; delay: number }) {
  return (
    <div data-card={c} className={cls} style={{ width: w, height: h, transform: t, zIndex: z, transitionDelay: delay >= 0 ? `${delay}ms` : undefined }} aria-label={face ? label(c) : "card"}>
      <div className={`hld-flip ${face ? "up" : ""}`}>
        <div className="hld-face hld-front">{face && <CardFace c={c} four={four} />}</div>
        <div className="hld-face hld-back"><CardBack back={back} /></div>
      </div>
    </div>
  );
});

function HistorySheet({ items, onClose }: { items: HandSummary[]; onClose: () => void }) {
  return (
    <motion.div className="hld-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="hld-sheet" initial={{ y: 30 }} animate={{ y: 0 }} exit={{ y: 30 }} onClick={(e) => e.stopPropagation()}>
        <div className="hld-sheet-head"><b className="hld-sheet-title">Hand history</b><button type="button" className="hld-x" onClick={onClose} aria-label="Close"><X className="size-5" /></button></div>
        <div className="hld-sheet-body grid gap-2">
          {!items.length && <p className="opacity-60">No hands played yet.</p>}
          {items.map((it) => (
            <div key={it.n} className="rounded-xl bg-white/[.05] px-3 py-2 text-[12.5px] leading-snug">
              <p className="mb-1 font-bold">Hand {it.n}</p>
              {it.lines.map((l, i) => <p key={i} className="opacity-85">{l}</p>)}
            </div>
          ))}
        </div>
      </motion.div>
    </motion.div>
  );
}

const RANKS: [string, string, Card[]][] = [
  ["Royal Flush", "A, K, Q, J, 10 of one suit", [12, 11, 10, 9, 8]],
  ["Straight Flush", "Five in a row, one suit", [33, 32, 31, 30, 29]],
  ["Four of a Kind", "Four cards of one rank", [7, 20, 33, 46, 3]],
  ["Full House", "Three of a kind and a pair", [11, 24, 37, 4, 17]],
  ["Flush", "Five of one suit", [51, 47, 45, 42, 40]],
  ["Straight", "Five in a row (A-2-3-4-5 counts)", [8, 20, 32, 44, 4]],
  ["Three of a Kind", "Three cards of one rank", [5, 18, 31, 12, 41]],
  ["Two Pair", "Two different pairs", [10, 23, 2, 15, 37]],
  ["One Pair", "Two cards of one rank", [12, 25, 9, 33, 43]],
  ["High Card", "None of the above: the highest card plays", [12, 37, 22, 46, 1]],
];
export function RanksSheet({ four, onClose }: { four: boolean; onClose: () => void }) {
  return (
    <motion.div className="hld-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="hld-sheet" initial={{ y: 30 }} animate={{ y: 0 }} exit={{ y: 30 }} onClick={(e) => e.stopPropagation()}>
        <div className="hld-sheet-head"><b className="hld-sheet-title">Hand rankings</b><button type="button" className="hld-x" onClick={onClose} aria-label="Close"><X className="size-5" /></button></div>
        <div className="hld-sheet-body grid gap-1.5">
          {RANKS.map(([nm, txt, cs], i) => (
            <div key={nm} className="flex items-center gap-3 rounded-xl bg-white/[.05] px-3 py-1.5">
              <b className="w-5 text-[13px] opacity-60">{i + 1}</b>
              <span className="flex gap-0.5">{cs.map((c) => <span key={c} className="hld-mini" style={{ width: 24, height: 33.6 }}><CardFace c={c} four={four} /></span>)}</span>
              <span className="min-w-0"><b className="block text-[14px]">{nm}</b><span className="text-[11.5px] opacity-70">{txt}</span></span>
            </div>
          ))}
          <p className="px-1 text-[12px] opacity-70">You make the best five-card hand from your two cards and the five on the board. Equal hands split the pot; the kickers (the unpaired cards) decide close hands.</p>
        </div>
      </motion.div>
    </motion.div>
  );
}
