"use client";
// A titled row of game tiles that scrolls sideways (arrow buttons on desktop, swipe on phones).
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { GameCard } from "@/lib/game-index";
import { GameTile } from "@/components/ui/GameTile";
import { PAGE_SIZE } from "@/lib/catalog";
import { listOf, useCatalog, type ListName } from "@/lib/catalog-data";

export function RowTitle({ title, href, icon, tick }: { title: string; href?: string; icon?: React.ReactNode; tick?: string }) {
  return (
    <div className="mb-4 flex items-center gap-2.5 px-0.5">
      {icon && <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-b from-white/[0.12] to-white/[0.03] shadow-[0_6px_16px_-8px_rgb(0_0_0/0.8)] ring-1 ring-white/[0.1]">{icon}</span>}
      <h2 className="row-title min-w-0 truncate font-display text-xl tracking-wide text-white sm:text-[26px]" style={tick ? ({ "--tick": tick } as React.CSSProperties) : undefined}>{title}</h2>
      {href && (
        <Link href={href} className="group ml-auto flex shrink-0 items-center gap-0.5 rounded-full bg-white/[0.06] py-1.5 pr-2 pl-3 text-[13px] font-bold text-white/80 ring-1 ring-white/[0.06] transition hover:bg-white/[0.12] hover:text-white">
          See all <ChevronRight className="size-4 transition group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}

/** a sideways row of tiles; `ranked` = a Top 10 with big outlined numbers beside the cards */
export function GameRow({ title, games, href, icon, priority = false, variant = "card", ranked = false, tick }: { title: string; games: GameCard[]; href?: string; icon?: React.ReactNode; priority?: boolean; variant?: "card" | "wide"; ranked?: boolean; tick?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ l: false, r: true });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = () => setEdge({ l: el.scrollLeft > 4, r: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
    const raf = requestAnimationFrame(on);
    el.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); el.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, []);
  const go = (d: number) => { const el = box.current; if (el) el.scrollBy({ left: d * el.clientWidth * 0.85, behavior: "smooth" }); };
  if (!games.length) return null;
  const arrow = "absolute top-0 bottom-0 z-20 hidden w-12 items-center justify-center bg-gradient-to-r opacity-0 transition group-hover/row:opacity-100 md:flex";
  return (
    <section className="group/row relative">
      <RowTitle title={title} href={href} icon={icon} tick={tick} />
      <div className="relative">
        <div ref={box} className="no-scrollbar -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-4 px-4 pt-2 pb-4 sm:-mx-6 sm:scroll-px-6 sm:px-6 sm:gap-4">
          {games.map((g, i) => ranked ? (
            <div key={g.slug} className="flex w-[62%] shrink-0 snap-start items-end xs:w-[54%] sm:w-[40%] md:w-[31%] lg:w-[25%] 2xl:w-[20.5%]" style={{ "--acc": g.accent } as React.CSSProperties}>
              <span aria-hidden className="rank-num -mr-3 shrink-0 self-center text-[88px] sm:-mr-4 sm:text-[112px]">{i + 1}</span>
              <div className="relative min-w-0 flex-1"><GameTile g={g} variant={variant} priority={priority && i < 4} /></div>
            </div>
          ) : (
            <div key={g.slug} className={`shrink-0 snap-start ${variant === "wide" ? "w-[62%] xs:w-[52%] sm:w-[38%] md:w-[30%] lg:w-[23%] 2xl:w-[18.6%]" : "w-[45%] xs:w-[41%] sm:w-[30%] md:w-[23%] lg:w-[18.6%] 2xl:w-[15.5%]"}`}>
              <GameTile g={g} variant={variant} priority={priority && i < 4} />
            </div>
          ))}
        </div>
        {edge.l && <button onClick={() => go(-1)} aria-label="Scroll left" className={`${arrow} -left-4 from-[#0b0619] to-transparent sm:-left-6`}><span className="grid size-9 place-items-center rounded-full bg-white/90 text-ink shadow-lg"><ChevronLeft className="size-5" /></span></button>}
        {edge.r && <button onClick={() => go(1)} aria-label="Scroll right" className={`${arrow} -right-4 from-transparent to-[#0b0619] sm:-right-6`}><span className="grid size-9 place-items-center rounded-full bg-white/90 text-ink shadow-lg"><ChevronRight className="size-5" /></span></button>}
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
        <div className="mt-6 flex justify-center">
          <button
            onClick={() => { setWant(true); setShown((n) => Math.max(n, visible.length) + PAGE_SIZE); }}
            className="rounded-full bg-white/[0.08] px-6 py-3 font-bold text-white ring-1 ring-white/[0.08] transition hover:bg-white/[0.14] active:scale-95"
          >
            {want && !catalog ? "Loading…" : `Show more games`} <span className="text-faint">({left})</span>
          </button>
        </div>
      )}
    </>
  );
}
