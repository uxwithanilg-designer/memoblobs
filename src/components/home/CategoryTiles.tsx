// Category tiles: the square tiles under the home hero (QuickTiles) and the big category cards (home "Explore by
// category" and the Explore page). Each category has its own 3D art (public/brand/cats/<id>.webp, made by
// scripts/art/cat_icons) that floats gently (.cat3d in globals.css).
import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { CATEGORIES } from "@/lib/game-index";
import { MOODS, categoryHref } from "@/lib/catalog";
import { GAMES_3D, NEW_GAMES, inCategory } from "@/lib/lists";

/** the 3D art of a list: "3d", "new" or a category id */
const art = (id: string, small = false) => `/brand/cats/${id}${small ? "-sm" : ""}.webp`;
const glowOf = (id: string) => (id === "3d" ? "#5b4bff" : id === "new" ? "#13a37a" : MOODS.find((m) => m.href === categoryHref(id))?.from ?? "#2e4f9e");

const LISTS = () => [
  { id: "3d", href: "/c/3d", label: "3D games", count: GAMES_3D.length },
  { id: "new", href: "/new", label: "New", count: NEW_GAMES.length },
  ...CATEGORIES.map((c) => ({ id: c.id as string, href: categoryHref(c.id), label: c.label, count: inCategory(c.id).length })),
];

/** the row of square tiles under the home hero: the category's 3D art over a colour glow, the name in caps */
export function QuickTiles() {
  return (
    <nav aria-label="Categories" className="no-scrollbar -mx-4 flex gap-2.5 overflow-x-auto px-4 pt-1 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-6 lg:px-0 2xl:grid-cols-12">
      {LISTS().map((t, k) => (
        <Link key={t.href} href={t.href}
          className="group relative flex h-[118px] w-[100px] shrink-0 flex-col items-center justify-end overflow-hidden rounded-2xl border border-[var(--line)] px-1.5 pb-2.5 transition duration-300 hover:-translate-y-1 hover:border-white/25 lg:w-auto"
          style={{ background: `radial-gradient(90% 70% at 50% 22%, ${glowOf(t.id)}b0, transparent 72%), linear-gradient(180deg, #1b2640, #121a2c)` }}>
          <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
          <span className="absolute top-1 transition duration-300 group-hover:scale-110">
            <Image src={art(t.id, true)} alt="" width={256} height={256} className="cat3d size-[74px] object-contain" style={{ animationDelay: `${-k * 0.37}s` }} />
          </span>
          <span className="relative block w-full truncate text-center font-display text-[12px] font-bold tracking-wide text-white uppercase">{t.label}</span>
          <span className="relative text-[10.5px] font-semibold text-white/45">{t.count} games</span>
        </Link>
      ))}
    </nav>
  );
}

/** every category as a card with its 3D art (home "Explore by category" and the Explore page) */
export function CategoryTiles() {
  const cards = LISTS().filter((t) => t.id !== "new");
  // categories first, 3D last (as before)
  const ordered = [...cards.filter((t) => t.id !== "3d"), ...cards.filter((t) => t.id === "3d")];
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 2xl:grid-cols-6">
      {ordered.map((t, k) => {
        const glow = glowOf(t.id);
        return (
          <Link key={t.href} href={t.href}
            className="group relative flex h-52 flex-col overflow-hidden rounded-[20px] border border-[var(--line)] transition duration-300 hover:-translate-y-1 hover:border-white/25 hover:shadow-[0_22px_44px_-18px_rgb(0_0_0/0.9)] sm:h-56"
            style={{ background: `radial-gradient(85% 70% at 50% 32%, ${glow}c0, transparent 70%), linear-gradient(180deg, #1a2540, #111a2b)` }}>
            <span aria-hidden className="hero-stripes pointer-events-none absolute inset-0 opacity-70" />
            <span className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
            {/* the 3D art, floating */}
            <span className="relative grid flex-1 place-items-center pt-2 transition duration-500 group-hover:scale-[1.08] group-hover:-rotate-3">
              <Image src={art(t.id)} alt="" width={512} height={512} sizes="(max-width: 640px) 40vw, 180px" className="cat3d size-[124px] object-contain sm:size-[140px]" style={{ animationDelay: `${-k * 0.53}s` }} />
            </span>
            <span className="relative flex items-center gap-2.5 bg-gradient-to-t from-[#0b1120]/90 to-transparent px-3.5 pt-6 pb-3.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-display text-[16px] leading-tight font-bold text-white uppercase">{t.label}</span>
                <span className="block text-xs font-semibold text-white/55">{t.count} games</span>
              </span>
              <span className="grid size-8 shrink-0 place-items-center rounded-[9px] bg-gradient-to-br from-[#ffd43b] to-[#ff7a1a] text-[#2a1000] transition duration-300 group-hover:translate-x-0.5"><ChevronRight className="size-4" /></span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}
