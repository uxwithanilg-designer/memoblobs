import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { GameCard } from "@/lib/game-index";
import { thumbOf } from "@/lib/catalog";

/** the header of a list page: breadcrumb, then an arena banner — icon, big title, game count, a line about it and a
 * fan of three of the list's own covers */
export function ListHeader({ title, icon, color = "#FFD25A", count, blurb, crumb = true, games = [] }: { title: string; icon: React.ReactNode; color?: string; count?: number; blurb?: string; crumb?: boolean; games?: GameCard[] }) {
  const fan = games.slice(0, 3);
  return (
    <header className="mb-7">
      {crumb && (
        <nav aria-label="Breadcrumb" className="mb-3 flex items-center gap-1 font-display text-[13px] font-semibold text-white/40">
          <Link href="/" className="hover:text-white">Home</Link><ChevronRight className="size-3.5" /><span className="text-white/80">{title}</span>
        </nav>
      )}
      <div className="relative isolate flex min-h-[148px] items-center gap-5 overflow-hidden rounded-[24px] border border-[var(--line)] p-5 sm:min-h-[180px] sm:p-8"
        style={{ background: `radial-gradient(70% 140% at 0% 0%, ${color}33, transparent 60%), radial-gradient(60% 120% at 100% 100%, #7c3aed33, transparent 60%), linear-gradient(115deg, #121a2e, #17183a)` }}>
        <div aria-hidden className="hero-stripes absolute inset-0 -z-10" />
        <span className="relative grid size-14 shrink-0 place-items-center rounded-2xl border border-white/10 sm:size-[72px]" style={{ background: `linear-gradient(180deg, ${color}30, ${color}10)`, color, boxShadow: `0 16px 34px -18px ${color}` }}>{icon}</span>
        <div className="relative min-w-0 flex-1">
          <h1 className="h-arena text-[clamp(28px,4.2vw,48px)] text-white">{title}</h1>
          {(count != null || blurb) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {count != null && <span className="tag tag-y">{count} games</span>}
              {blurb && <span className="text-[14.5px] text-white/65">{blurb}</span>}
            </div>
          )}
        </div>
        {fan.length > 0 && (
          <div aria-hidden className="relative mr-4 hidden h-[118px] w-[260px] shrink-0 lg:block">
            {fan.map((g, k) => (
              <span key={g.slug} className={`absolute block aspect-video w-[170px] overflow-hidden rounded-xl shadow-[0_18px_34px_-12px_rgb(0_0_0/0.9)] ring-1 ring-white/20 ${["top-0 left-[45px] z-10", "top-5 left-0 -rotate-[8deg]", "top-5 right-0 rotate-[8deg]"][k]}`}>
                <Image src={thumbOf(g)} alt="" fill sizes="170px" className="object-cover" />
              </span>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
