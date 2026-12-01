"use client";
// The Spider table: 104 (or 52) absolutely placed cards whose transforms come from ./layout; CSS transitions do the
// dealing, sliding, flipping and the runs flying home, so nothing runs per frame. Drag a card (and the run under it)
// onto another column, or tap it and it goes to the best place. Tap the stock to deal a row.
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Lightbulb, Undo2 } from "lucide-react";
import {
  afterUndo, bestTarget, canMove, dealError, dealRow, hint as findHint, isRun, isWon, label, move, movable, runStart, runsToWin,
  type Card, type Game, type Hint,
} from "../rules";
import { play, Playlist } from "../sound";
import type { Step } from "../solver";
import type { SavedGame, Track } from "../save";
import { CardBack, CardDefs, CardFace } from "./CardArt";
import { PILE_S, colX, doneSpan, geometry, layoutColumns, layoutDone, layoutStock, steps, stockSpan, type Pos } from "./layout";

export interface BoardMeta { title: string; sub: string; felt: [string, string]; accent: string; music: string; mission: string | null }
export interface WinInfo { game: Game; track: Track }
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const SUITS_LABEL = { 1: "1 suit", 2: "2 suits", 4: "4 suits" } as const;

export default function Board({ saved, meta, back, highlight, autoTap, timerOn, paused, onSave, onWin, onNew, sol }: {
  saved: SavedGame; meta: BoardMeta; back: string; highlight: boolean; autoTap: boolean; timerOn: boolean; paused: boolean;
  onSave: (s: SavedGame) => void; onWin: (w: WinInfo) => void; onNew: () => void; sol: Step[] | null;
}) {
  const [game, setGame] = useState<Game>(saved.game);
  const [hist, setHist] = useState<Game[]>(saved.history);
  const [track, setTrack] = useState<Track>(saved.track);
  const [hintNow, setHintNow] = useState<Hint | null>(null);
  const [toast, setToast] = useState("");
  const [stuck, setStuck] = useState(false);
  const [won, setWon] = useState(isWon(saved.game));
  const [shake, setShake] = useState<number | null>(null);
  const [fly, setFly] = useState<Set<Card>>(new Set());
  const [dealt, setDealt] = useState<Map<Card, number>>(new Map());
  const [size, setSize] = useState({ W: 0, H: 0 });
  const host = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<Card, HTMLDivElement>());
  const tf = useRef(new Map<Card, string>());
  const gameRef = useRef(game), alive = useRef(true), pausedRef = useRef(paused), histRef = useRef(hist), trackRef = useRef(track);
  useEffect(() => { gameRef.current = game; }, [game]);
  useEffect(() => { histRef.current = hist; }, [hist]);
  useEffect(() => { trackRef.current = track; }, [track]);
  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(""), 2400); return () => clearTimeout(t); }, [toast]);
  useEffect(() => { if (!hintNow) return; const t = setTimeout(() => setHintNow(null), 2600); return () => clearTimeout(t); }, [hintNow]);
  useEffect(() => { if (shake === null) return; const t = setTimeout(() => setShake(null), 400); return () => clearTimeout(t); }, [shake]);

  useLayoutEffect(() => {
    const el = host.current; if (!el) return;
    const ro = new ResizeObserver(() => { const r = el.getBoundingClientRect(); setSize({ W: Math.round(r.width), H: Math.round(r.height) }); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const g = useMemo(() => (size.W ? geometry(size.W, size.H, game.cols.length) : null), [size, game.cols.length]);

  // music: a new track for each game, and on through a long one
  useEffect(() => {
    const p = new Playlist(meta.music);
    p.next();
    const t = setInterval(() => p.tick(), 5000);
    return () => clearInterval(t);
  }, [meta.music]);

  // the clock (only while you play)
  useEffect(() => {
    if (won) return;
    const t = setInterval(() => { if (!pausedRef.current && gameRef.current.moves > 0 && document.visibilityState === "visible") setTrack((x) => ({ ...x, seconds: x.seconds + 1 })); }, 1000);
    return () => clearInterval(t);
  }, [won]);

  // every change is saved
  const savedRef = useRef(saved);
  useEffect(() => { onSave({ ...savedRef.current, game, history: hist.slice(-60), track }); }, [game, hist, track, onSave]);

  // ---------------------------------------------------------------- actions
  const after = useCallback((prev: Game, next: Game, completed: number) => {
    const h = [...histRef.current, prev].slice(-400);
    setHist(h); histRef.current = h;
    setGame(next); gameRef.current = next;
    setHintNow(null);
    if (completed) {
      const fresh = next.done.slice(next.done.length - completed).flat();
      setFly(new Set(fresh));
      setTimeout(() => { if (alive.current) setFly(new Set()); }, 1400);
      play("run", { gain: 0.6, delay: 0.15 });
    }
    if (isWon(next)) {
      setWon(true);
      play("win", { gain: 0.75, delay: 0.9 });
      setTimeout(() => { if (alive.current) onWin({ game: next, track: trackRef.current }); }, 2600);
    } else if (findHint(next).kind === "none") setStuck(true);
  }, [onWin]);

  const doMove = useCallback((from: number, idx: number, to: number) => {
    const g0 = gameRef.current;
    if (!canMove(g0, from, idx, to)) { play("deny", { gain: 0.4 }); setShake(from); return false; }
    const r = move(g0, from, idx, to);
    play("place", { gain: 0.55, rate: 0.95 + Math.random() * 0.1 });
    if (r.flipped) play("flip", { gain: 0.45, delay: 0.16 });
    after(g0, r.game, r.completed);
    return true;
  }, [after]);
  const doDeal = useCallback(() => {
    const g0 = gameRef.current;
    if (won) return;
    const err = dealError(g0);
    if (err) { play("deny", { gain: 0.4 }); setToast(err); return; }
    const r = dealRow(g0);
    const m = new Map<Card, number>();
    const n = Math.min(g0.cols.length, g0.stock.length);
    for (let k = 0; k < n; k++) m.set(g0.stock[g0.stock.length - 1 - k], k * 55);
    setDealt(m);
    setTimeout(() => { if (alive.current) setDealt(new Map()); }, 900);
    for (let k = 0; k < n; k++) play("deal", { gain: 0.32, delay: k * 0.055, rate: 0.95 + (k % 4) * 0.04 });
    after(g0, r.game, r.completed);
  }, [after, won]);
  const undo = useCallback(() => {
    if (won) return;
    const h = histRef.current;
    if (!h.length) { play("deny", { gain: 0.4 }); setToast("Nothing to undo"); return; }
    const prev = h[h.length - 1];
    const next = afterUndo(prev, gameRef.current);
    const rest = h.slice(0, -1);
    setHist(rest); histRef.current = rest;
    setGame(next); gameRef.current = next;
    setTrack((t) => ({ ...t, undos: t.undos + 1 }));
    setStuck(false); setHintNow(null);
    play("undo", { gain: 0.5 });
  }, [won]);
  const showHint = useCallback(() => {
    if (won) return;
    const h = findHint(gameRef.current);
    setTrack((t) => ({ ...t, hints: t.hints + 1 }));
    if (h.kind === "none") { play("deny", { gain: 0.4 }); setToast("No moves left — try Undo"); setStuck(true); return; }
    play("hint", { gain: 0.45 });
    setHintNow(h);
    setToast(h.kind === "deal" ? "Deal a new row from the stock" : h.move.why);
  }, [won]);
  const tapCard = useCallback((col: number, k: number) => {
    const g0 = gameRef.current;
    const up = g0.cols[col].up;
    if (k < 0 || !isRun(up, k)) { play("deny", { gain: 0.35 }); setShake(col); return; }
    if (!autoTap) { play("select", { gain: 0.3 }); return; }
    const to = bestTarget(g0, col, k);
    if (to === null) { play("deny", { gain: 0.35 }); setShake(col); return; }
    doMove(col, k, to);
  }, [autoTap, doMove]);

  // QA / card clip (dev only): play the deal's proven solution from the start, one step at a time
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    (window as unknown as { __spiderBoard?: unknown }).__spiderBoard = {
      game: () => gameRef.current,
      auto: (ms = 650, from = 0) => {
        if (!sol) return false;
        let i = from;
        const step = () => {
          if (!alive.current || i >= sol.length) return;
          const st = sol[i++];
          if (st.kind === "deal") doDeal(); else doMove(st.from, st.idx, st.to);
          timer = setTimeout(step, st.kind === "deal" ? ms + 500 : ms);
        };
        step();
        return sol.length;
      },
      stop: () => { if (timer) clearTimeout(timer); },
    };
    return () => { if (timer) clearTimeout(timer); };
  }, [sol, doDeal, doMove]);

  // keys: Space/D deal, U or Ctrl+Z undo, H hint, 1–0 play a column's run
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || paused) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); undo(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (k === " " || k === "d") { e.preventDefault(); doDeal(); }
      else if (k === "u" || k === "backspace") undo();
      else if (k === "h") showHint();
      else if (/^[0-9]$/.test(k)) { const c = k === "0" ? 9 : Number(k) - 1; const up = gameRef.current.cols[c]?.up; if (up?.length) tapCard(c, runStart(up)); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, doDeal, undo, showHint, tapCard]);

  // ---------------------------------------------------------------- where each card is
  const where = useMemo(() => {
    const m = new Map<Card, { col: number; k: number; up: boolean }>();
    game.cols.forEach((c, i) => { c.down.forEach((x, k) => m.set(x, { col: i, k, up: false })); c.up.forEach((x, k) => m.set(x, { col: i, k, up: true })); });
    return m;
  }, [game]);
  const pos = useMemo(() => {
    const out = new Map<Card, Pos>();
    if (!g) return out;
    layoutStock(g, game.stock, game.cols.length, out);
    layoutDone(g, game.done, out);
    layoutColumns(g, game, out);
    return out;
  }, [g, game]);
  const tfs = useMemo(() => {
    const m = new Map<Card, string>();
    if (!g) return m;
    for (const [c, p] of pos) m.set(c, `translate3d(${(p.x - g.cw / 2).toFixed(1)}px, ${(p.y - g.ch / 2).toFixed(1)}px, 0) scale(${p.s})`);
    return m;
  }, [pos, g]);
  useEffect(() => { tf.current = tfs; }, [tfs]);
  const movers = useMemo(() => (highlight && !won ? movable(game) : new Set<string>()), [game, highlight, won]);
  const hintCards = useMemo(() => {
    const s = new Set<Card>();
    if (hintNow?.kind === "move") { const m = hintNow.move; game.cols[m.from].up.slice(m.idx).forEach((c) => s.add(c)); const t = game.cols[m.to].up; if (t.length) s.add(t[t.length - 1]); }
    return s;
  }, [hintNow, game]);

  // ---------------------------------------------------------------- pointer: tap + drag
  const drag = useRef<{ col: number; k: number; cards: Card[]; x0: number; y0: number; on: boolean; id: number } | null>(null);
  const bindEl = useCallback((c: Card, el: HTMLDivElement | null) => { if (el) els.current.set(c, el); else els.current.delete(c); }, []);
  const colAt = (px: number) => {
    if (!g) return -1;
    let best = -1, bd = Infinity;
    for (let i = 0; i < game.cols.length; i++) { const d = Math.abs(colX(g, i) - px); if (d < bd) { bd = d; best = i; } }
    return bd <= (g.cw + g.gap) * 0.75 ? best : -1;
  };
  const onDown = (e: React.PointerEvent) => {
    if (won || paused || !g) return;
    const t = (e.target as HTMLElement).closest("[data-card]") as HTMLElement | null;
    if (!t) return;
    const c = Number(t.dataset.card);
    if (game.stock.includes(c)) { doDeal(); return; }
    const w = where.get(c);
    if (!w) return;
    if (!w.up) { play("deny", { gain: 0.3 }); setShake(w.col); return; }
    const cards = game.cols[w.col].up.slice(w.k);
    drag.current = { col: w.col, k: w.k, cards, x0: e.clientX, y0: e.clientY, on: false, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.on && dx * dx + dy * dy < 64) return;
    if (!d.on) {
      if (!isRun(game.cols[d.col].up, d.k)) { drag.current = null; play("deny", { gain: 0.35 }); setShake(d.col); return; }
      d.on = true; play("pick", { gain: 0.4 });
    }
    d.cards.forEach((c, i) => {
      const el = els.current.get(c);
      if (!el) return;
      el.style.transition = "none"; el.style.zIndex = String(900 + i);
      el.style.transform = `translate(${dx}px, ${dy}px) ${tf.current.get(c) ?? ""}`;
    });
  };
  const endDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const restore = () => d.cards.forEach((c) => { const el = els.current.get(c); if (el) { el.style.transition = ""; el.style.zIndex = ""; el.style.transform = tf.current.get(c) ?? ""; } });
    if (!d.on) { restore(); tapCard(d.col, d.k); return; }
    const r = host.current!.getBoundingClientRect();
    const to = colAt(e.clientX - r.left);
    restore();
    if (to < 0 || to === d.col) { play("place", { gain: 0.3, rate: 1.2 }); return; }
    doMove(d.col, d.k, to);
  };

  // ---------------------------------------------------------------- render
  const all = useMemo(() => [...game.stock, ...game.done.flat(), ...game.cols.flatMap((c) => [...c.down, ...c.up])], [game]);
  const doneDeals = Math.ceil(game.stock.length / game.cols.length);
  const r = game.rules;
  return (
    <div className={`spi-table ${won ? "spi-won" : ""}`} style={{ ["--f1" as string]: meta.felt[0], ["--f2" as string]: meta.felt[1], ["--acc" as string]: meta.accent }}>
      <CardDefs />
      <div className="spi-felt" aria-hidden />
      <div className="spi-top">
        <div className="spi-title">
          <b>{meta.title}</b>
          <span>{r.variant === "spider" ? "Spider" : "Spiderette"} · {SUITS_LABEL[r.suits]}{r.mixed ? " · mixed runs" : ""}{r.emptyDeal ? " · relaxed deal" : ""}</span>
          {meta.mission && !won && <span className="spi-mis">★ {meta.mission}</span>}
        </div>
        <div className="spi-stats">
          <span><small>Score</small><b>{game.score}</b></span>
          <span><small>Moves</small><b>{game.moves}</b></span>
          {timerOn && <span><small>Time</small><b>{fmt(track.seconds)}</b></span>}
          <span><small>Runs</small><b>{game.done.length}/{runsToWin(r)}</b></span>
        </div>
      </div>
      <div ref={host} className="spi-play" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={endDrag} onPointerCancel={endDrag}>
        {g && (
          <>
            {game.cols.map((c, i) => (
              <div key={i} className={`spi-slot ${shake === i ? "spi-shake" : ""} ${hintNow?.kind === "move" && hintNow.move.to === i && !c.up.length ? "spi-slot-hint" : ""}`} style={{ left: colX(g, i) - g.cw / 2, top: g.top, width: g.cw, height: g.ch }} />
            ))}
            {(() => {
              const w = g.cw * PILE_S, h = g.ch * PILE_S, sp = stockSpan(g, doneDeals), fp = doneSpan(g, runsToWin(r));
              return (
                <>
                  <div className={`spi-stock-slot ${hintNow?.kind === "deal" ? "spi-slot-hint" : ""}`} onClick={() => doDeal()} role="button" aria-label={`Deal a row (${doneDeals} left)`}
                    style={g.side ? { left: g.stock.x - w / 2, top: g.stock.y - h / 2 - sp, width: w, height: h + sp } : { left: g.stock.x - w / 2 - sp, top: g.stock.y - h / 2, width: w + sp, height: h }}>{!game.stock.length && <span>Stock empty</span>}</div>
                  <div className="spi-found-slot" style={g.side ? { left: g.found.x - w / 2, top: g.found.y - h / 2 - fp, width: w, height: h + fp } : { left: g.found.x - w / 2, top: g.found.y - h / 2, width: w + fp, height: h }} />
                </>
              );
            })()}
            {all.map((c) => {
              const p = pos.get(c);
              if (!p) return null;
              const w = where.get(c);
              const start = w?.up ? movers.has(`${w.col}:${w.k}`) : false;
              const delay = dealt.get(c) ?? (fly.has(c) ? 60 + (12 - ((c & 15) - 1)) * 45 : -1);
              const cls = ["spi-card", start ? "is-movable" : "", hintCards.has(c) ? "is-hint" : "", shake !== null && w?.col === shake ? "spi-shake" : ""].join(" ");
              return <CardEl key={c} c={c} cls={cls} w={g.cw} h={g.ch} t={tfs.get(c) ?? ""} z={fly.has(c) ? 500 + p.z : p.z} delay={delay} face={p.face} back={back} bind={bindEl} />;
            })}
            <span className="spi-count" style={g.side ? { left: g.stock.x, top: g.stock.y - g.ch * PILE_S / 2 - stockSpan(g, doneDeals) - 18 } : { left: g.stock.x, top: g.stock.y + g.ch * PILE_S / 2 + 4 }}>{doneDeals ? `${doneDeals} deal${doneDeals > 1 ? "s" : ""}` : ""}</span>
          </>
        )}
      </div>
      <div className={`spi-bar ${g?.side ? "spi-bar-side" : ""}`} style={g ? (g.side ? { right: 10 + (g.gutter - 56) / 2, top: "50%" } : { bottom: 8 + (g.band - 56) / 2 }) : undefined}>
        <button type="button" className="spi-btn" onClick={undo} disabled={won || !hist.length} aria-label="Undo"><Undo2 className="size-5" /><span>Undo</span></button>
        <button type="button" className="spi-btn" onClick={showHint} disabled={won} aria-label="Hint"><Lightbulb className="size-5" /><span>Hint</span></button>
      </div>
      <AnimatePresence>{toast && <motion.div key={toast} className="spi-toast" style={{ x: "-50%" }} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{toast}</motion.div>}</AnimatePresence>
      <AnimatePresence>
        {stuck && !won && (
          <motion.div key="stuck" className="spi-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="spi-panel">
              <p className="spi-h">No moves left</p>
              <p className="spi-p">There is nothing left to move and nothing to deal. Step back with Undo and try another way, or start a new game.</p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                <button type="button" className="spi-btn spi-btn-main" onClick={() => { setStuck(false); undo(); }}>Undo</button>
                <button type="button" className="spi-btn" onClick={() => { setStuck(false); onNew(); }}>New game</button>
                <button type="button" className="spi-btn" onClick={() => setStuck(false)}>Look at the table</button>
              </div>
            </div>
          </motion.div>
        )}
        {won && (
          <motion.div key="won" className="spi-winbanner" style={{ x: "-50%", y: "-50%" }} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.8, type: "spring", damping: 14 }}>
            <p className="spi-h spi-shine">All runs complete!</p>
            <p className="spi-p">Score {game.score} · {game.moves} moves · {fmt(track.seconds)}</p>
          </motion.div>
        )}
      </AnimatePresence>
      <span className="hidden" aria-live="polite">{hintNow?.kind === "move" ? `Hint: move ${label(game.cols[hintNow.move.from].up[hintNow.move.idx])}` : ""}</span>
    </div>
  );
}

const CardEl = memo(function CardEl({ c, cls, w, h, t, z, delay, face, back, bind }: { c: Card; cls: string; w: number; h: number; t: string; z: number; delay: number; face: boolean; back: string; bind: (c: Card, el: HTMLDivElement | null) => void }) {
  const ref = useCallback((el: HTMLDivElement | null) => bind(c, el), [bind, c]);
  return (
    <div ref={ref} data-card={c} className={cls} style={{ width: w, height: h, transform: t, zIndex: z, transitionDelay: delay >= 0 ? `${delay}ms` : undefined }} aria-label={face ? label(c) : "face-down card"}>
      <div className={`spi-flip ${face ? "up" : ""}`}>
        <div className="spi-face spi-front">{face && <CardFace c={c} />}</div>
        <div className="spi-face spi-back"><CardBack back={back} /></div>
      </div>
    </div>
  );
});
export { steps };
