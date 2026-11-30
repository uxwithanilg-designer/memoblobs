"use client";
// The card table: one hand after another until the match is decided. Cards are 52 absolutely-placed elements whose
// transforms come from ./layout; CSS transitions do the dealing, drawing, sliding and flipping, so nothing runs per
// frame. You play by tapping (tap a card to lift it, tap it again or the pile to discard) or by dragging (a card onto
// the pile, the top discard or the deck into your hand, or a card along your hand to rearrange it), or with the keys.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownUp, Lightbulb, ListOrdered, X } from "lucide-react";
import { byRank, bySuit, label, longLabel, rng, valueOf, type Card, type Side } from "../cards";
import { arrange, type Meld } from "../melds";
import {
  MODE_LABEL, bigGin as callBigGin, canBigGin, canDiscard, canDrawPile, canGinWith, canKnockWith, deadwoodAfter, deal, discard as doDiscard,
  drawPile, drawStock, grandTotal, knock as doKnock, passUpcard, scoreHand, takeUpcard, top, type HandResult, type HandState, type MatchState,
} from "../rules";
import type { Hint, Level } from "../ai";
import type { Mission, Opponent } from "../circuit";
import { think } from "../brain";
import { play, Playlist } from "../sound";
import type { MissionTrack, Saved, SortMode, Speed } from "../save";
import { CardBack, CardDefs, CardFace } from "./CardArt";
import { geometry, handLayout, meldCards, oppLayout, pileLayout, spreadLayout, stockLayout, type Pos } from "./layout";

export interface TableMeta { title: string; sub: string; opp: Opponent; level: Level; felt: [string, string]; rail: string; accent: string; music: string; mission: Mission | null }
type Ui = "deal" | "play" | "show" | "sheet";
interface Show { r: HandResult; step: number; after: MatchState; hand: HandState }
const LEVEL_TAG: Record<Level, string> = { easy: "Easy", medium: "Medium", hard: "Hard" };
const MELD_COL = ["#e9c46a", "#5ec4b6", "#b08cf0", "#f08a6c"];
const THINK: Record<Speed, [number, number]> = { relaxed: [1100, 700], normal: [700, 450], fast: [320, 200] };
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function sortHand(cards: Card[], mode: SortMode | "custom", prev: Card[]): { order: Card[]; groups: Map<Card, number> | null } {
  if (mode === "custom") {
    const keep = prev.filter((c) => cards.includes(c));
    for (const c of cards) if (!keep.includes(c)) keep.push(c);
    return { order: keep, groups: null };
  }
  if (mode === "suit") return { order: [...cards].sort(bySuit), groups: null };
  if (mode === "rank") return { order: [...cards].sort(byRank), groups: null };
  const a = arrange(cards);
  const melds = [...a.melds].sort((x, y) => (x.kind === y.kind ? Math.min(...x.cards) - Math.min(...y.cards) : x.kind === "run" ? -1 : 1));
  const order: Card[] = [];
  const groups = new Map<Card, number>();
  melds.forEach((m, i) => { for (const c of meldCards(m)) { order.push(c); groups.set(c, i); } });
  for (const c of [...a.deadwood].sort(byRank)) { order.push(c); groups.set(c, -1); }
  return { order, groups };
}

export default function Table({ saved, meta, back, sort: sort0, hints, speed, paused, onSave, onEnd, onSort, onHand }: {
  saved: Saved; meta: TableMeta; back: string; sort: SortMode; hints: boolean; speed: Speed; paused: boolean;
  onSave: (s: Saved) => void; onEnd: (s: Saved) => void; onSort: (s: SortMode) => void; onHand: (r: HandResult) => void;
}) {
  const rules = saved.rules;
  const [ms, setMs] = useState<MatchState>(saved.match);
  const [hs, setHs] = useState<HandState | null>(saved.hand);
  const [order, setOrder] = useState<Card[]>(saved.order);
  const [track, setTrack] = useState<MissionTrack>(saved.track);
  // a match that ended before you closed its score sheet reopens on the sheet
  const [ui, setUi] = useState<Ui>(saved.hand ? "play" : saved.match.over ? "sheet" : "deal");
  const [dealStage, setDealStage] = useState(saved.hand ? 2 : 0);
  const [sortMode, setSortMode] = useState<SortMode | "custom">(sort0);
  const [sel, setSel] = useState<Card | null>(null);
  const [knockMode, setKnockMode] = useState(false);
  const [hint, setHint] = useState<Hint | null>(null);
  const [bubble, setBubble] = useState<{ text: string; id: number } | null>(null);
  const [show, setShow] = useState<Show | null>(null);
  const [toast, setToast] = useState("");
  const [fresh, setFresh] = useState<Card | null>(null);
  const [thinking, setThinking] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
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
  useEffect(() => { if (!bubble) return; const t = setTimeout(() => setBubble(null), 2200); return () => clearTimeout(t); }, [bubble]);
  useEffect(() => { if (fresh === null) return; const t = setTimeout(() => setFresh(null), 1400); return () => clearTimeout(t); }, [fresh]);
  const say = useCallback((text: string) => setBubble({ text, id: Math.random() }), []);

  // ---------------------------------------------------------------- size
  useLayoutEffect(() => {
    const el = host.current; if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSize({ W: Math.round(r.width), H: Math.round(r.height) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const g = useMemo(() => (size.W ? geometry(size.W, size.H) : null), [size]);

  // ---------------------------------------------------------------- persistence: every change is saved (a finished hand is already scored)
  const savedRef = useRef(saved);

  // ---------------------------------------------------------------- music
  useEffect(() => {
    playlist.current = new Playlist(meta.music);
    playlist.current.next();
    const t = setInterval(() => playlist.current?.tick(), 5000);
    return () => clearInterval(t);
  }, [meta.music]);

  // ---------------------------------------------------------------- hands
  const relayout = useCallback((cards: Card[], mode: SortMode | "custom", prev: Card[]) => sortHand(cards, mode, prev), []);
  const startHand = useCallback(() => {
    const m = msRef.current;
    if (m.over) return;
    const h = deal(rules, m.dealer, rng((Date.now() ^ (Math.random() * 1e9)) >>> 0));
    handNo.current++;
    setShow(null); setSel(null); setKnockMode(false); setHint(null); setSheetOpen(false);
    setHs(h); hsRef.current = h;
    setOrder([]);
    if (sortMode === "custom") setSortMode("melds");
    setUi("deal"); setDealStage(0);
    if (m.hands.length > 0) playlist.current?.next();
    play("shuffle", { gain: 0.55 });
    for (let i = 0; i < 21; i++) play(i === 20 ? "flip" : "deal", { gain: 0.32, delay: 0.55 + i * 0.075, pan: i % 2 ? -0.2 : 0.2, rate: 0.95 + (i % 5) * 0.03 });
    requestAnimationFrame(() => requestAnimationFrame(() => { if (alive.current) setDealStage(1); }));
    setTimeout(() => { if (!alive.current) return; setDealStage(2); setUi("play"); }, 550 + 21 * 75 + 500);
  }, [rules, sortMode]);
  useEffect(() => { if (!saved.hand && !saved.match.over) startHand(); /* first hand */ }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // your hand's order follows your cards (`order` is your own arrangement, used when you've dragged cards around)
  const mine = hs?.hands[0];
  const sorted = useMemo(() => (mine ? relayout(mine, sortMode, order) : { order: [], groups: null }), [mine, sortMode, order, relayout]);
  useEffect(() => {
    onSave({ ...savedRef.current, match: ms, hand: hs && hs.phase !== "over" ? hs : null, order: sorted.order, track });
  }, [ms, hs, sorted, track, onSave]);
  const arr = useMemo(() => (mine ? arrange(mine) : null), [mine]);
  const meldOf = useMemo(() => {
    const m = new Map<Card, number>();
    arr?.melds.forEach((x, i) => x.cards.forEach((c) => m.set(c, i)));
    return m;
  }, [arr]);
  const best = useMemo(() => {
    if (!hs || hs.phase !== "discard" || hs.turn !== 0) return null;
    let b: { c: Card; dw: number } | null = null;
    for (const c of hs.hands[0]) { if (c === hs.took) continue; const dw = deadwoodAfter(hs, 0, c); if (!b || dw < b.dw) b = { c, dw }; }
    return b;
  }, [hs]);

  // ---------------------------------------------------------------- results
  const finish = useCallback((h: HandState) => {
    const r = h.result!;
    const before = msRef.current;
    const after = scoreHand(before, r, h.dealer);
    setMs(after); msRef.current = after;
    onHand(r);
    setTrack((t) => {
      const n = { ...t };
      if (r.winner === 0) {
        n.streak = t.streak + 1; n.maxStreak = Math.max(t.maxStreak, n.streak);
        if (r.kind === "gin" || r.kind === "biggin") n.gins++;
        if (r.kind === "undercut") n.undercuts++;
        if (r.kind === "knock" && r.kDw <= 3) n.lowKnock = true;
        if (r.points >= 40) n.bigHand = true;
      } else if (r.winner === 1) { n.streak = 0; if (r.kind === "undercut") n.undercutAgainst++; }
      return n;
    });
    setShow({ r, step: 0, after, hand: h });
    setUi("show"); setSel(null); setKnockMode(false); setHint(null);
    const mineWon = r.winner === 0;
    if (r.kind === "draw") { play("dead", { gain: 0.5 }); say("A draw — no score."); }
    play("flip", { gain: 0.45, delay: 0.15 });
    const lays = r.layoffs.length;
    const t1 = 900, t2 = t1 + (lays ? 300 + lays * 380 : 0) + 250;
    setTimeout(() => { if (!alive.current) return; setShow((s) => (s ? { ...s, step: 1 } : s)); for (let i = 0; i < lays; i++) play("layoff", { gain: 0.45, delay: 0.1 + i * 0.38 }); }, t1);
    setTimeout(() => {
      if (!alive.current) return;
      setShow((s) => (s ? { ...s, step: 2 } : s));
      if (r.kind === "gin") play("gin", { gain: 0.75 });
      else if (r.kind === "biggin") play("biggin", { gain: 0.8 });
      else if (r.kind === "undercut") play("undercut", { gain: 0.7 });
      if (r.winner !== null) play(mineWon ? "win" : "lose", { gain: 0.55, delay: r.kind === "knock" ? 0 : 1.1 });
      if (r.winner === 1) say(r.kind === "undercut" ? "Undercut." : r.kind === "gin" ? "Gin — sorry!" : "My hand.");
      else if (r.winner === 0) say(r.kind === "undercut" ? "You got me." : "Well played.");
    }, t2);
  }, [say, onHand]);

  // ---------------------------------------------------------------- the computer's turn
  useEffect(() => {
    if (ui !== "play" || !hs || hs.turn !== 1 || hs.phase === "over" || busy.current || paused) return;
    busy.current = true;
    const h0 = hs, my = handNo.current;
    const [thinkMs, actMs] = THINK[speed];
    const stale = () => !alive.current || hsRef.current !== h0 || handNo.current !== my;
    (async () => {
      setThinking(true);
      const t0 = performance.now();
      const seed = (Math.random() * 2 ** 31) | 0;
      const ask = { rules, hand: h0, me: 1 as Side, level: meta.level, seed };
      const ans = await think({ ...ask, kind: h0.phase === "offer" ? "offer" : h0.phase === "draw" ? "draw" : "play" });
      const wait = (h0.phase === "discard" ? thinkMs : actMs) - (performance.now() - t0);
      if (wait > 0) await sleep(wait);
      if (stale() || pausedRef.current) return;
      setThinking(false);
      let h = h0;
      if (h0.phase === "offer") {
        if (ans.take) { h = takeUpcard(h0, 1); play("pick", { gain: 0.5, pan: 0.1 }); say("I'll take that."); }
        else { h = passUpcard(h0, 1); say("Pass."); }
      } else if (h0.phase === "draw") {
        if (ans.draw === "pile" && canDrawPile(h0)) { h = drawPile(h0, 1); play("pick", { gain: 0.5 }); say(`I'll take the ${label(top(h0)!)}.`); }
        else { h = drawStock(h0, 1); play("pick", { gain: 0.42, rate: 1.06 }); }
      } else {
        const p = ans.play!;
        if (p.kind === "biggin") { h = callBigGin(rules, h0, 1); say("Big Gin!"); }
        else if (p.kind === "gin" || p.kind === "knock") {
          h = doKnock(rules, h0, 1, p.card);
          play("knock", { gain: 0.75 });
          say(h.result?.kind === "gin" ? "Gin!" : `Knock — ${arrange(h.hands[1]).dw}.`);
        } else {
          h = doDiscard(h0, 1, p.card); play("drop", { gain: 0.55, delay: 0.25 });
          if (h.phase !== "over") play("turn", { gain: 0.25, delay: 0.6 });
        }
      }
      setHs(h); hsRef.current = h;
      if (h.phase === "over") setTimeout(() => { if (alive.current) finish(h); }, h.result?.kind === "draw" ? 650 : 750);
    })().catch(() => { /* a stale turn */ }).finally(() => { busy.current = false; if (alive.current) setThinking(false); });
  }, [ui, hs, paused, rules, meta.level, speed, say, finish]);

  // ---------------------------------------------------------------- your moves
  const myTurn = !!hs && ui === "play" && hs.turn === 0 && hs.phase !== "over" && !paused;
  const deny = (msg: string) => { play("deny", { gain: 0.4 }); setToast(msg); };
  const afterMine = useCallback((h: HandState) => { setHs(h); hsRef.current = h; setHint(null); setSel(null); setKnockMode(false); if (h.phase === "over") setTimeout(() => { if (alive.current) finish(h); }, 700); }, [finish]);
  const toSheet = useCallback(() => { play("click", { gain: 0.4 }); setUi("sheet"); }, []);
  const meldCount = (cards: Card[]) => arrange(cards).melds.reduce((s, m) => s + m.cards.length, 0);

  const draw = useCallback((src: "stock" | "pile") => {
    const h = hsRef.current;
    if (!h || !myTurn) return;
    if (h.phase === "offer") {
      if (src === "pile") { const n = takeUpcard(h, 0); setFresh(h.pile[h.pile.length - 1]); play("pick", { gain: 0.55 }); if (meldCount(n.hands[0]) > meldCount(h.hands[0])) play("snap", { gain: 0.5, delay: 0.35 }); afterMine(n); }
      else deny("Take the up-card or pass");
      return;
    }
    if (h.phase !== "draw") return deny(h.phase === "discard" ? "Discard a card first" : "Wait for your turn");
    if (src === "pile" && !canDrawPile(h)) return deny("After two passes the first draw comes from the deck");
    const n = src === "stock" ? drawStock(h, 0) : drawPile(h, 0);
    const got = n.hands[0][n.hands[0].length - 1];
    setFresh(got);
    play("pick", { gain: 0.55, rate: src === "stock" ? 1.05 : 1 });
    if (meldCount(n.hands[0]) > meldCount(h.hands[0])) play("snap", { gain: 0.5, delay: 0.38 });
    afterMine(n);
  }, [myTurn, afterMine]);
  const pass = useCallback(() => { const h = hsRef.current; if (!h || !myTurn || h.phase !== "offer") return; play("click", { gain: 0.4 }); afterMine(passUpcard(h, 0)); }, [myTurn, afterMine]);

  const throwCard = useCallback((c: Card, asKnock = knockMode) => {
    const h = hsRef.current;
    if (!h || !myTurn) return;
    if (h.phase !== "discard") return deny(h.phase === "offer" ? "Take the up-card or pass" : "Draw a card first");
    if (c === h.took) return deny("You can't throw back the card you just took");
    if (!canDiscard(h, 0, c)) return;
    if (asKnock) {
      if (!canKnockWith(h, 0, c) && !canGinWith(h, 0, c)) return deny(h.limit === 0 ? "Only Gin ends this hand" : `That leaves more than ${h.limit} deadwood`);
      const n = doKnock(rules, h, 0, c);
      play("knock", { gain: 0.75 });
      afterMine(n);
      return;
    }
    const n = doDiscard(h, 0, c);
    play("drop", { gain: 0.55 });
    afterMine(n);
  }, [myTurn, knockMode, rules, afterMine]);

  const pressKnock = useCallback(() => {
    const h = hsRef.current;
    if (!h || !myTurn || h.phase !== "discard") return;
    if (sel !== null && (canKnockWith(h, 0, sel) || canGinWith(h, 0, sel))) return throwCard(sel, true);
    play("click", { gain: 0.4 });
    setKnockMode((k) => !k);
  }, [myTurn, sel, throwCard]);
  const pressGin = useCallback(() => {
    const h = hsRef.current;
    if (!h || !myTurn || h.phase !== "discard") return;
    if (canBigGin(rules, h, 0)) { play("knock", { gain: 0.6 }); afterMine(callBigGin(rules, h, 0)); return; }
    const c = sel !== null && canGinWith(h, 0, sel) ? sel : h.hands[0].filter((x) => canGinWith(h, 0, x)).sort((a, b) => valueOf(b) - valueOf(a))[0];
    if (c === undefined) return deny("No Gin yet");
    throwCard(c, true);
  }, [myTurn, rules, sel, throwCard, afterMine]);
  const askHint = useCallback(async () => {
    const h = hsRef.current;
    if (!h || !myTurn) return;
    play("hint", { gain: 0.4 });
    const a = await think({ kind: "hint", rules, hand: h, me: 0, level: "hard", seed: 1 });
    if (hsRef.current !== h || !a.hint) return;
    setHint(a.hint); setToast(a.hint.text);
    if (a.hint.card !== undefined && (a.hint.kind === "discard" || a.hint.kind === "knock" || a.hint.kind === "gin")) setSel(a.hint.card);
  }, [myTurn, rules]);
  const cycleSort = useCallback(() => {
    const next: SortMode = sortMode === "melds" ? "suit" : sortMode === "suit" ? "rank" : "melds";
    setSortMode(next); onSort(next); play("slide", { gain: 0.4 });
  }, [sortMode, onSort]);

  // ---------------------------------------------------------------- QA / clip autoplay (dev only): the Hard player takes your seat
  const [auto, setAuto] = useState(false);
  const autoBusy = useRef(false);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __ginTable?: unknown }).__ginTable = {
      auto: (on = true) => setAuto(on), state: () => ({ ui, hand: hsRef.current, match: msRef.current }),
      // put a hand on the table as it is (for the key art)
      load: (h: HandState) => { setShow(null); setHs(h); hsRef.current = h; setDealStage(2); setUi("play"); },
    };
  }, [ui]);
  useEffect(() => {
    if (!auto || !myTurn || !hs || autoBusy.current) return;
    autoBusy.current = true;
    const h0 = hs;
    (async () => {
      await sleep(THINK[speed][1] + 250);
      if (hsRef.current !== h0) return;
      const kind = h0.phase === "offer" ? "offer" : h0.phase === "draw" ? "draw" : "play";
      const a = await think({ kind, rules, hand: h0, me: 0, level: "hard", seed: (Math.random() * 1e9) | 0 });
      if (hsRef.current !== h0) return;
      if (kind === "offer") { if (a.take) draw("pile"); else pass(); return; }
      if (kind === "draw") { draw(a.draw === "pile" ? "pile" : "stock"); return; }
      const p = a.play!;
      if (p.kind === "biggin" || p.kind === "gin") { pressGin(); return; }
      setSel(p.card);
      await sleep(420);
      if (hsRef.current !== h0) return;
      throwCard(p.card, p.kind === "knock");
    })().finally(() => { autoBusy.current = false; });
  }, [auto, myTurn, hs, speed, rules, draw, pass, pressGin, throwCard]);
  useEffect(() => {
    if (!auto || ui !== "sheet") return;
    const t = setTimeout(() => { if (ms.over) onEnd({ ...savedRef.current, match: ms, hand: null, order: [], track }); else startHand(); }, 1400);
    return () => clearTimeout(t);
  }, [auto, ui, ms, track, onEnd, startHand]);

  // keys: Space/D draw, T take, P pass, ←/→ pick a card, Enter discard, K knock, G gin, H hint, S sort
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const h = hsRef.current;
      if (!h || ui !== "play") return;
      const k = e.key.toLowerCase();
      const list = sorted.order;
      if (k === " " || k === "d") { e.preventDefault(); if (h.phase === "offer") pass(); else draw("stock"); }
      else if (k === "t") draw("pile");
      else if (k === "p") { if (h.phase === "offer") pass(); }
      else if (k === "arrowleft" || k === "arrowright") {
        e.preventDefault();
        const i = sel === null ? (k === "arrowleft" ? list.length : -1) : list.indexOf(sel);
        const j = Math.max(0, Math.min(list.length - 1, i + (k === "arrowleft" ? -1 : 1)));
        setSel(list[j]); play("select", { gain: 0.25 });
      } else if (k === "enter") { if (sel !== null) throwCard(sel); }
      else if (k === "k") pressKnock();
      else if (k === "g") pressGin();
      else if (k === "h") void askHint();
      else if (k === "s") cycleSort();
      else if (/^[0-9]$/.test(k)) { const i = k === "0" ? 9 : Number(k) - 1; if (list[i] !== undefined) { setSel(list[i]); play("select", { gain: 0.25 }); } }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ui, sorted, sel, draw, pass, throwCard, pressKnock, pressGin, askHint, cycleSort]);

  // ---------------------------------------------------------------- pointer: tap + drag
  const drag = useRef<{ c: Card; src: "hand" | "stock" | "pile"; x0: number; y0: number; on: boolean; id: number } | null>(null);
  const zoneOf = (x: number, y: number): "pile" | "hand" | "stock" | null => {
    if (!g) return null;
    const r = host.current!.getBoundingClientRect();
    const px = x - r.left, py = y - r.top;
    if (Math.abs(px - g.pile.x) < g.cw * 0.95 && Math.abs(py - g.pile.y) < g.ch * 0.8) return "pile";
    if (Math.abs(px - g.stock.x) < g.cw * 0.8 && Math.abs(py - g.stock.y) < g.ch * 0.7) return "stock";
    if (py > g.handY - g.ch * 0.9) return "hand";
    return null;
  };
  const onDown = (e: React.PointerEvent) => {
    if (!hs || ui !== "play") return;
    const t = (e.target as HTMLElement).closest("[data-card]") as HTMLElement | null;
    if (!t) return;
    const c = Number(t.dataset.card);
    const src: "hand" | "stock" | "pile" | null = hs.hands[0].includes(c) ? "hand" : hs.deck[hs.deck.length - 1] === c ? "stock" : top(hs) === c ? "pile" : null;
    if (!src) return;
    drag.current = { c, src, x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || !g) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on && dx * dx + dy * dy < 81) return;
    if (!d.on) {
      if (!myTurn) { drag.current = null; return; }
      if (d.src !== "hand" && hs?.phase !== "draw" && !(hs?.phase === "offer" && d.src === "pile")) { drag.current = null; return; }
      d.on = true;
    }
    const el = els.current.get(d.c);
    if (!el) return;
    el.style.transition = "none";
    el.style.zIndex = "999";
    el.style.transform = `translate(${dx}px, ${dy}px) ${tf.current.get(d.c) ?? ""}`;
  };
  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const el = els.current.get(d.c);
    const restore = () => { if (el) { el.style.transition = ""; el.style.zIndex = ""; el.style.transform = tf.current.get(d.c) ?? ""; } };
    if (!d.on) { restore(); tap(d.c, d.src); return; }
    const z = zoneOf(e.clientX, e.clientY);
    restore();
    if (d.src === "hand") {
      if (z === "pile") { throwCard(d.c); return; }
      if (z === "hand" && g && mine) {
        // rearrange: drop between the cards under the pointer
        const r = host.current!.getBoundingClientRect();
        const px = e.clientX - r.left;
        const list = sorted.order.filter((x) => x !== d.c);
        let at = list.length;
        for (let i = 0; i < list.length; i++) { const el2 = els.current.get(list[i]); const b = el2?.getBoundingClientRect(); if (b && px < b.left + b.width / 2 - r.left) { at = i; break; } }
        list.splice(at, 0, d.c);
        setOrder(list); setSortMode("custom"); play("slide", { gain: 0.4 });
      }
      return;
    }
    if (z === "hand") draw(d.src === "stock" ? "stock" : "pile");
  };
  const tap = (c: Card, src: "hand" | "stock" | "pile") => {
    if (!hs) return;
    if (src === "stock") { if (myTurn) { if (hs.phase === "offer") deny("Take the up-card or pass"); else draw("stock"); } return; }
    if (src === "pile") {
      if (!myTurn) return;
      if (hs.phase === "discard" && sel !== null) { throwCard(sel); return; }
      draw("pile");
      return;
    }
    if (!myTurn) { setSel(sel === c ? null : c); play("select", { gain: 0.2 }); return; }
    if (hs.phase === "discard" && (sel === c || knockMode)) { throwCard(c); return; }
    setSel(sel === c ? null : c); play("select", { gain: 0.25 });
  };

  // ---------------------------------------------------------------- positions
  const pos = useMemo(() => {
    const out = new Map<Card, Pos>();
    if (!g || !hs) return out;
    const showing = ui === "show" && show;
    if (showing) {
      const r = show.r, k = r.knocker;
      stockLayout(g, hs.deck, out, true);
      pileLayout(g, hs.pile, out, r.down, true);
      if (r.down !== null) out.set(r.down, { x: g.W - g.cw * 0.45, y: g.H * 0.5 - 6, r: 90, s: 0.6, face: false, z: 160 });
      if (k === null) {
        spreadLayout(g, [hs.hands[1]], g.rows[0], out, 400);
        spreadLayout(g, [sortHand(hs.hands[0], "melds", []).order], g.rows[1], out, 450);
      } else {
        const d = k === 0 ? 1 : 0;
        const kGroups = (show.step >= 1 ? r.extended : r.kMelds).map((m: Meld) => meldCards(m));
        const dLoose = show.step >= 1 ? r.dDead : [...r.dDead, ...r.layoffs.map((x) => x.card)];
        const kRow = k === 0 ? g.rows[1] : g.rows[0], dRow = d === 0 ? g.rows[1] : g.rows[0];
        spreadLayout(g, [...kGroups, r.kDead], kRow, out, 400);
        spreadLayout(g, [...r.dMelds.map(meldCards), dLoose], dRow, out, 460);
      }
      return out;
    }
    const gather = ui === "deal" && dealStage === 0;
    if (gather) {
      // everything waits in the deck, then deals out
      const all = [...hs.deck, ...hs.pile, ...hs.hands[0], ...hs.hands[1]];
      stockLayout(g, all, out);
      return out;
    }
    stockLayout(g, hs.deck, out);
    pileLayout(g, hs.pile, out, null);
    oppLayout(g, hs.hands[1], out);
    handLayout(g, sorted.order, sortMode === "melds" ? sorted.groups : null, sel, out);
    return out;
  }, [g, hs, ui, show, dealStage, sorted, sortMode, sel]);

  // the transforms (kept for dragging: a dragged card goes back to its place from here)
  const tfs = useMemo(() => {
    const m = new Map<Card, string>();
    if (!g) return m;
    for (const [c, p] of pos) m.set(c, `translate3d(${(p.x - g.cw / 2).toFixed(1)}px, ${(p.y - g.ch / 2).toFixed(1)}px, 0) rotate(${p.r.toFixed(2)}deg) scale(${p.s})`);
    return m;
  }, [pos, g]);
  useEffect(() => { tf.current = tfs; }, [tfs]);

  // lay-offs slide over one after another
  const layDelay = useMemo(() => new Map<Card, number>((show?.r.layoffs ?? []).map((l, i) => [l.card, 100 + i * 380])), [show]);

  // deal order (for the dealing delays)
  const dealDelay = useMemo(() => {
    const m = new Map<Card, number>();
    if (!hs || ui !== "deal") return m;
    const first: Side = hs.dealer === 0 ? 1 : 0;
    for (let i = 0; i < 10; i++) { m.set(hs.hands[first][i], (i * 2) * 75); m.set(hs.hands[hs.dealer][i], (i * 2 + 1) * 75); }
    m.set(hs.upcard, 20 * 75);
    return m;
  }, [hs, ui]);

  // ---------------------------------------------------------------- render
  const deep = (c: Card) => !!hs && ((hs.deck.indexOf(c) >= 0 && hs.deck.indexOf(c) < hs.deck.length - 2) || (hs.pile.indexOf(c) >= 0 && hs.pile.indexOf(c) < hs.pile.length - 3));
  const known = (c: Card) => !!hs && (hs.hands[0].includes(c) || hs.pile.includes(c) || (ui === "show" && !!show));
  const m0 = ms.cols[0];
  const tot = grandTotal(ms);
  const k0 = hs && hs.phase === "discard" && hs.turn === 0;
  const canK = !!(k0 && hs && hs.limit > 0 && best && best.dw <= hs.limit && best.dw > 0);
  const canG = !!(k0 && hs && best && best.dw === 0);
  const canBG = !!(k0 && hs && canBigGin(rules, hs, 0));
  const status = (() => {
    if (!hs) return "";
    if (ui === "deal") return "Dealing…";
    if (ui !== "play") return "";
    if (hs.turn === 1) return thinking ? `${meta.opp.name.split(" ")[0]} is thinking…` : `${meta.opp.name.split(" ")[0]}'s turn`;
    if (hs.phase === "offer") return `Take the ${label(top(hs)!)} or pass`;
    if (hs.phase === "draw") return hs.stockOnly ? "Draw from the deck" : `Draw from the deck or take the ${label(top(hs)!)}`;
    if (knockMode) return "Pick the card to discard face down";
    return sel !== null ? (sel === hs.took ? "You just took that card" : "Tap it again (or the pile) to discard") : "Discard a card";
  })();
  const limitText = !hs ? "" : hs.limit === 0 ? "Gin only" : `Knock ≤ ${hs.limit}`;
  const dwNow = arr?.dw ?? 0;

  return (
    <div className="gin-table" style={{ ["--f1" as string]: meta.felt[0], ["--f2" as string]: meta.felt[1], ["--rail" as string]: meta.rail, ["--acc" as string]: meta.accent }}>
      <CardDefs />
      <div className="gin-felt" aria-hidden />
      {/* top bar: opponent + score */}
      <div className="gin-top">
        <div className="gin-opp">
          <span className="gin-mono" style={{ background: meta.opp.color }}>{meta.opp.initials}</span>
          <span className="min-w-0">
            <b className="block truncate">{meta.opp.name}</b>
            <span className={`gin-lv gin-lv-${meta.level}`}>{LEVEL_TAG[meta.level]}</span>
          </span>
          {thinking && <span className="gin-dots" aria-label="thinking"><i /><i /><i /></span>}
          <AnimatePresence>{bubble && <motion.span key={bubble.id} className="gin-bubble" initial={{ opacity: 0, y: -6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}>{bubble.text}</motion.span>}</AnimatePresence>
        </div>
        <button type="button" className="gin-score" onClick={() => { play("click", { gain: 0.35 }); setSheetOpen(true); }} aria-label="Score sheet">
          <span><small>You</small><b>{ms.cols.length > 1 ? tot[0] : m0.score[0]}</b></span>
          <span className="gin-score-sep" />
          <span><small>{meta.opp.name.split(" ")[0]}</small><b>{ms.cols.length > 1 ? tot[1] : m0.score[1]}</b></span>
          <em>{MODE_LABEL[rules.mode]} · to {rules.target}</em>
        </button>
      </div>

      <div ref={host} className={`gin-play ${ui === "deal" && dealStage === 0 ? "gin-instant" : ""}`} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
        {g && hs && (
          <>
            <div className="gin-slot" style={{ left: g.stock.x - g.cw / 2, top: g.stock.y - g.ch / 2, width: g.cw, height: g.ch, opacity: ui === "show" ? 0 : 1 }}><span>Deck {hs.deck.length}</span></div>
            <div className={`gin-slot gin-slot-pile ${myTurn && hs.phase === "discard" && sel !== null ? "gin-slot-hot" : ""}`} style={{ left: g.pile.x - g.cw / 2, top: g.pile.y - g.ch / 2, width: g.cw, height: g.ch, opacity: ui === "show" ? 0 : 1 }} />
            {ui !== "show" && <div className="gin-limit" style={{ left: g.pile.x, top: g.pile.y - g.ch / 2 - 24 }}>{limitText}{hs.double ? " · ♠ ×2" : ""}</div>}
            {Array.from({ length: 52 }, (_, c) => {
              const p = pos.get(c);
              if (!p) return null;
              const t = tfs.get(c) ?? "";
              const inHand = !!hs.hands[0].includes(c) && ui !== "show";
              const grp = inHand ? meldOf.get(c) : undefined;
              const face = p.face && known(c);
              const dim = inHand && knockMode && !!hs && !(canKnockWith(hs, 0, c) || canGinWith(hs, 0, c));
              const cls = ["gin-card", inHand && c === sel ? "is-sel" : "", inHand && c === fresh ? "is-new" : "", hint?.card === c ? "is-hint" : "", dim ? "is-dim" : "", deep(c) ? "is-deep" : "", ui === "show" && show && show.step >= 2 && (show.r.kDead.includes(c) || show.r.dDead.includes(c)) ? "is-dead" : ""].join(" ");
              return <CardEl key={c} c={c} cls={cls} w={g.cw} h={g.ch} t={t} z={p.z} delay={ui === "deal" && dealStage === 1 ? dealDelay.get(c) ?? 0 : ui === "show" && show?.step === 1 ? layDelay.get(c) ?? -1 : -1} face={face} back={back} bar={grp === undefined ? "" : MELD_COL[grp % MELD_COL.length]} bind={bindEl} />;
            })}
            {ui === "show" && show && <ShowLabels g={g} show={show} oppName={meta.opp.name} />}
            {ui === "play" && !g.portrait && <p className="gin-status gin-status-float" style={{ top: g.handY - g.ch / 2 - 30 }}>{status}</p>}
          </>
        )}
      {/* the action bar */}
      {g && hs && ui === "play" && (
        <div className={`gin-bar-row ${g.portrait ? "gin-bar-port" : ""}`} style={g.portrait ? { bottom: g.H - (g.handY - g.ch / 2) + g.ch * 0.22 + 6 } : { top: g.pile.y - 22 }}>
          <div className="gin-tools">
            {hints && <button type="button" className="gin-icon" onClick={() => void askHint()} disabled={!myTurn} aria-label="Hint"><Lightbulb className="size-5" /></button>}
            <button type="button" className="gin-icon" onClick={cycleSort} aria-label="Sort"><ArrowDownUp className="size-5" /><small>{sortMode === "custom" ? "Mine" : sortMode === "melds" ? "Melds" : sortMode === "suit" ? "Suit" : "Rank"}</small></button>
            <span className={`gin-dw ${dwNow <= (hs.limit || 0) && dwNow > 0 ? "gin-dw-ok" : ""} ${dwNow === 0 ? "gin-dw-gin" : ""}`}><small>Deadwood</small><b>{dwNow}</b>{best && hs.hands[0].length === 11 && <em>→ {best.dw}</em>}</span>
          </div>
          {g.portrait && <p className="gin-status">{status}</p>}
          <div className="gin-acts">
            {myTurn && hs.phase === "offer" && (<>
              <button type="button" className="gin-btn gin-btn-gold" onClick={() => draw("pile")}>Take {label(top(hs)!)}</button>
              <button type="button" className="gin-btn" onClick={pass}>Pass</button>
            </>)}
            {canBG && <button type="button" className="gin-btn gin-btn-gin" onClick={pressGin}>Big Gin!</button>}
            {canG && !canBG && <button type="button" className="gin-btn gin-btn-gin" onClick={pressGin}>Gin!</button>}
            {canK && <button type="button" className={`gin-btn gin-btn-gold ${knockMode ? "gin-btn-on" : ""}`} onClick={pressKnock}>{knockMode ? "Cancel" : `Knock (${best!.dw})`}</button>}
          </div>
        </div>
      )}
      </div>

      <AnimatePresence>{toast && <motion.div key={toast} className="gin-toast" style={{ x: "-50%" }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{toast}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {ui === "show" && show && show.step >= 2 && (
          <ResultBanner key="res" r={show.r} oppName={meta.opp.name} after={show.after} compact={!!g && g.H < 560} onNext={toSheet} />
        )}
        {(ui === "sheet" || sheetOpen) && (
          <ScoreSheet key="sheet" ms={ms} oppName={meta.opp.name} title={meta.title} live={sheetOpen && ui !== "sheet"}
            onClose={() => { play("click", { gain: 0.4 }); if (sheetOpen && ui !== "sheet") setSheetOpen(false); else if (ms.over) onEnd({ ...savedRef.current, match: ms, hand: null, order: [], track }); else startHand(); }} />
        )}
      </AnimatePresence>
    </div>
  );
}

/** one card on the table (memoised: a move re-renders only the cards that change) */
const CardEl = memo(function CardEl({ c, cls, w, h, t, z, delay, face, back, bar, bind }: { c: Card; cls: string; w: number; h: number; t: string; z: number; delay: number; face: boolean; back: string; bar: string; bind: (c: Card, el: HTMLDivElement | null) => void }) {
  const ref = useCallback((el: HTMLDivElement | null) => bind(c, el), [bind, c]);
  return (
    <div ref={ref} data-card={c} className={cls} style={{ width: w, height: h, transform: t, zIndex: z, transitionDelay: delay >= 0 ? `${delay}ms` : undefined }} aria-label={face ? longLabel(c) : "card"}>
      <div className={`gin-flip ${face ? "up" : ""}`}>
        <div className="gin-face gin-front">{face && <CardFace c={c} />}</div>
        <div className="gin-face gin-back"><CardBack back={back} /></div>
      </div>
      {bar && <i className="gin-bar" style={{ background: bar }} />}
    </div>
  );
});

function ShowLabels({ g, show, oppName }: { g: ReturnType<typeof geometry>; show: Show; oppName: string }) {
  const r = show.r;
  if (r.kind === "draw") return <div className="gin-showtag" style={{ left: g.W / 2, top: (g.rows[0] + g.rows[1]) / 2 }}>Draw — two cards left in the deck</div>;
  const k = r.knocker!, kTop = k === 1;
  const lab = (who: Side, dw: number, role: string) => `${who === 0 ? "You" : oppName.split(" ")[0]} · ${role} · deadwood ${dw}`;
  const kRole = r.kind === "gin" ? "Gin" : r.kind === "biggin" ? "Big Gin" : "Knocked";
  const dRole = r.kind === "gin" || r.kind === "biggin" ? "no lay-offs" : r.layoffs.length ? `laid off ${r.layoffs.length}` : "defends";
  const y0 = g.rows[0] - (g.ch * g.showS) / 2 - 14, y1 = g.rows[1] + (g.ch * g.showS) / 2 + 14;
  return (
    <>
      <div className="gin-showtag" style={{ left: g.W / 2, top: y0 }}>{kTop ? lab(1, r.kDw, kRole) : lab(1, r.dDw, dRole)}</div>
      <div className="gin-showtag" style={{ left: g.W / 2, top: y1 }}>{kTop ? lab(0, r.dDw, dRole) : lab(0, r.kDw, kRole)}</div>
    </>
  );
}

function ResultBanner({ r, oppName, after, compact, onNext }: { r: HandResult; oppName: string; after: MatchState; compact: boolean; onNext: () => void }) {
  const opp = oppName.split(" ")[0];
  const you = r.winner === 0;
  const head = r.kind === "draw" ? "Draw" : r.kind === "gin" ? (r.knocker === 0 ? "Gin!" : `${opp} goes Gin`) : r.kind === "biggin" ? (r.knocker === 0 ? "Big Gin!" : `${opp}: Big Gin`) : r.kind === "undercut" ? (you ? "Undercut!" : `${opp} undercuts you`) : r.knocker === 0 ? "You knocked" : `${opp} knocked`;
  useEffect(() => { const t = setTimeout(onNext, 3600); return () => clearTimeout(t); }, [onNext]);
  return (
    <motion.div className="gin-result" style={{ x: "-50%", y: "-50%" }} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: "spring", damping: 18 }}>
      <p className={`gin-result-h ${r.kind === "gin" || r.kind === "biggin" ? "gin-shine" : ""}`}>{head}</p>
      {r.winner !== null && <p className="gin-result-p">{you ? "You" : opp} +{r.points}</p>}
      {!compact && <ul>{r.lines.map((l, i) => <li key={i}><span>{l.label}</span><b>{l.pts}</b></li>)}</ul>}
      <button type="button" className="gin-btn gin-btn-gold" onClick={onNext}>{after.over ? "Match result" : "Score sheet"}</button>
    </motion.div>
  );
}

const KIND: Record<string, string> = { knock: "Knock", gin: "Gin", biggin: "Big Gin", undercut: "Undercut", draw: "Draw" };
export function ScoreSheet({ ms, oppName, title, live, onClose }: { ms: MatchState; oppName: string; title: string; live: boolean; onClose: () => void }) {
  const opp = oppName.split(" ")[0];
  const hw = ms.cols.length > 1;
  return (
    <motion.div className="gin-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={live ? onClose : undefined}>
      <motion.div className="gin-sheet" initial={{ y: 40 }} animate={{ y: 0 }} exit={{ y: 40 }} onClick={(e) => e.stopPropagation()}>
        <div className="gin-sheet-head">
          <span><small>{title}</small><b><ListOrdered className="mr-1 inline size-5" />Score sheet</b></span>
          {live && <button type="button" className="gin-x" onClick={onClose} aria-label="Close"><X className="size-5" /></button>}
        </div>
        <div className="gin-sheet-body">
          <table className="gin-tbl">
            <thead><tr><th>#</th><th>Hand</th>{hw ? ms.cols.map((_, i) => <th key={i}>G{i + 1}</th>) : null}<th>You</th><th>{opp}</th></tr></thead>
            <tbody>
              {ms.hands.length === 0 && <tr><td colSpan={hw ? 7 : 4} className="opacity-60">No hands yet</td></tr>}
              {ms.hands.map((h) => (
                <tr key={h.n}>
                  <td>{h.n}</td><td>{KIND[h.kind]}</td>
                  {hw ? ms.cols.map((_, i) => <td key={i}>{h.cols.includes(i) ? "●" : ""}</td>) : null}
                  <td>{h.winner === 0 ? `+${h.points}` : ""}</td><td>{h.winner === 1 ? `+${h.points}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="gin-cols">
            {ms.cols.map((c, i) => {
              const t = ms.totals[i];
              return (
                <div key={i} className="gin-col">
                  <p className="gin-col-h">{hw ? `Game ${i + 1}` : "Game"} {c.done ? <em>{c.winner === 0 ? "won" : "lost"}</em> : <em>to {ms.rules.target}</em>}</p>
                  <div className="gin-col-row"><span>Points</span><b>{c.score[0]}</b><b>{c.score[1]}</b></div>
                  <div className="gin-col-row"><span>Hands won</span><b>{c.boxes[0]}</b><b>{c.boxes[1]}</b></div>
                  {t && <>
                    <div className="gin-col-row"><span>Game bonus</span><b>{t.winner === 0 ? `+${t.bonus}` : ""}</b><b>{t.winner === 1 ? `+${t.bonus}` : ""}</b></div>
                    <div className="gin-col-row"><span>Box bonus (25 each)</span><b>+{t.boxes[0] * 25}</b><b>+{t.boxes[1] * 25}</b></div>
                    {t.shutout && <div className="gin-col-row"><span>Shutout ×2</span><b>{t.winner === 0 ? "×2" : ""}</b><b>{t.winner === 1 ? "×2" : ""}</b></div>}
                    <div className="gin-col-row gin-col-tot"><span>Total</span><b>{t.total[0]}</b><b>{t.total[1]}</b></div>
                  </>}
                </div>
              );
            })}
          </div>
        </div>
        <button type="button" className="gin-btn gin-btn-gold w-full" onClick={onClose}>{live ? "Back to the table" : ms.over ? "Match result" : "Next hand"}</button>
      </motion.div>
    </motion.div>
  );
}
