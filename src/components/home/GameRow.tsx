"use client";
// A titled row of game tiles that scrolls sideways (arrow buttons beside the title on computers, swipe on phones).
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { GameCard } from "@/lib/game-index";
import { GameTile } from "@/components/ui/GameTile";
import { PAGE_SIZE } from "@/lib/catalog";
import { listOf, useCatalog, type ListName } from "@/lib/catalog-data";

/** a section header: an uppercase title with a line about it, then arrows and "See all" on the right */
export function RowTitle({ title, sub, href, icon, tick, children }: { title: string; sub?: string; href?: string; icon?: React.ReactNode; tick?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-end gap-3 px-0.5">
      {icon && <span className="mb-0.5 hidden size-10 shrink-0 place-items-center rounded-xl border border-[var(--line)] bg-white/[0.04] sm:grid" style={tick ? { boxShadow: `inset 0 -2px 0 ${tick}` } : undefined}>{icon}</span>}
      <div className="min-w-0 flex-1">
        <h2 className="sec-title truncate text-white">{title}</h2>
        {sub && <p className="mt-1 truncate text-[13px] font-medium text-white/50">{sub}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {children}
        {href && (
          <Link href={href} className="group flex h-8 items-center gap-0.5 rounded-[9px] border border-[var(--line)] bg-white/[0.04] pr-1.5 pl-2.5 font-display text-[12.5px] font-semibold text-white/75 transition hover:bg-white/[0.09] hover:text-white">
            See all <ChevronRight className="size-4 transition group-hover:translate-x-0.5" />
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * A sideways row of tiles; `ranked` = a Top 10 with big outlined numbers beside the cards.
 * `list` + `total`: the row holds the whole list. The page comes with the first cards (server-built pages stay small
 * however many games there are); scrolling towards the end loads the browser's games list and the rest join the row.
 */
export function GameRow({ title, sub, games, href, icon, priority = false, variant = "card", ranked = false, tick, list, total = 0, exclude }: { title: string; sub?: string; games: GameCard[]; href?: string; icon?: React.ReactNode; priority?: boolean; variant?: "card" | "wide"; ranked?: boolean; tick?: string; list?: ListName; total?: number; exclude?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: false, r: true });
  const more = !!list && total > games.length;
  const [want, setWant] = useState(false);
  const catalog = useCatalog(want);
  const full = more && list && catalog ? listOf(catalog, list).filter((g) => g.slug !== exclude) : null;
  const shown = full && full.length > games.length ? full : games;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = () => setEdge({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    // the visitor scrolled to a screen and a half from the end: bring in the rest of the list (only on a real scroll,
    // so a page view alone never loads the games list)
    const scrolled = () => {
      on();
      if (more && el.scrollLeft > 4 && el.scrollLeft + el.clientWidth > el.scrollWidth - el.clientWidth * 1.5) setWant(true);
    };
    const raf = requestAnimationFrame(on);
    el.addEventListener("scroll", scrolled, { passive: true });
    window.addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("scroll", scrolled); window.removeEventListener("resize", on); };
  }, [more, shown.length]);
  const go = (d: number) => {
    const el = box.current;
    if (d > 0 && more) setWant(true);
    if (el) el.scrollBy({ left: d * el.clientWidth * 0.85, behavior: "smooth" });
  };
  if (!games.length) return null;
  return (
    <section className="relative">
      <RowTitle title={title} sub={sub} href={href} icon={icon} tick={tick}>
        <span className="hidden gap-1.5 md:flex">
          <button onClick={() => go(-1)} disabled={!edge.l} aria-label="Scroll left" className="arrow-btn"><ChevronLeft className="size-4" /></button>
          <button onClick={() => go(1)} disabled={!edge.r} aria-label="Scroll right" className="arrow-btn"><ChevronRight className="size-4" /></button>
        </span>
      </RowTitle>
      <div ref={box} className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pt-2 pb-5 sm:-mx-6 sm:scroll-px-6 sm:px-6 sm:gap-4">
        {shown.map((g, i) => ranked ? (
          <div key={g.slug} className="flex w-[66%] shrink-0 snap-start items-end xs:w-[56%] sm:w-[42%] md:w-[33%] lg:w-[27%] 2xl:w-[21%]" style={{ "--acc": g.accent } as React.CSSProperties}>
            <span aria-hidden className="rank-num -mr-3 shrink-0 self-center text-[84px] sm:-mr-4 sm:text-[104px]">{i + 1}</span>
            <div className="relative min-w-0 flex-1"><GameTile g={g} variant={variant} priority={priority && i < 4} /></div>
          </div>
        ) : (
          <div key={g.slug} className={`shrink-0 snap-start ${variant === "wide" ? "w-[64%] xs:w-[54%] sm:w-[40%] md:w-[31%] lg:w-[24%] 2xl:w-[19%]" : "w-[47%] xs:w-[42%] sm:w-[31%] md:w-[24%] lg:w-[19.4%] 2xl:w-[16%]"}`}>
            <GameTile g={g} variant={variant} priority={priority && i < 4} />
          </div>
        ))}
      </div>
    </section>
  );
}

/** a plain responsive grid of tiles (category pages, search results) */
export function GameGrid({ games, priority = false }: { games: GameCard[]; priority?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
      {games.map((g, i) => <GameTile key={g.slug} g={g} priority={priority && i < 6} />)}
    </div>
  );
}

/**
 * A list page's grid (/games, /new, /top, /c/<category>): the first page of games comes with the page (built on the
 * server, so search engines see it); "Show more" loads the browser's games list and adds a page at a time.
 */
export function GameGridMore({ games, total, list, priority = false }: { games: GameCard[]; total: number; list: ListName; priority?: boolean }) {
  const [shown, setShown] = useState(games.length);
  const [want, setWant] = useState(false);
  const catalog = useCatalog(want);
  const all = catalog ? listOf(catalog, list) : null;
  const visible = all && shown > games.length ? all.slice(0, shown) : games;
  const left = Math.max(0, (all?.length ?? total) - visible.length);
  return (
    <>
      <GameGrid games={visible} priority={priority} />
      {left > 0 && (
        <div className="mt-7 flex justify-center">
          <button onClick={() => { setWant(true); setShown((n) => Math.max(n, visible.length) + PAGE_SIZE); }} className="btn-g">
            {want && !catalog ? "Loading…" : "Show more games"} <span className="text-white/45">({left})</span>
          </button>
        </div>
      )}
    </>
  );
}
