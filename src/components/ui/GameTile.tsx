import Image from "next/image";
import { Play } from "lucide-react";
import type { GameCard } from "@/lib/game-index";
import { CATEGORY_ICON } from "@/components/layout/nav";
import { categoryLabel as catLabel, gameHref, is3D, isNew, playHref, previewOf, thumbOf } from "@/lib/catalog";
import { cdn } from "@/lib/cdn";

// Game pages are plain pages (one file each): tiles link to them with <a>, not next/link (see gameHref).
// A tile with a gameplay clip carries data-pv + a [data-pv-box]: PreviewPlayer plays the clip there on hover (computers)
// or when a phone stops scrolling on it. Styles: .gcard* in globals.css.

function Tags({ g, small = false }: { g: GameCard; small?: boolean }) {
  const fresh = isNew(g), three = is3D(g);
  if (!fresh && !three) return null;
  return (
    <span className={`pointer-events-none absolute z-[2] flex gap-1 ${small ? "top-2 right-2" : "top-2.5 right-2.5"}`}>
      {fresh && <span className="tag tag-new">New</span>}
      {three && <span className="tag tag-3d">3D</span>}
    </span>
  );
}

/** the game's category on the cover (top left), with its icon */
function CatTag({ g }: { g: GameCard }) {
  const meta = CATEGORY_ICON[g.category as keyof typeof CATEGORY_ICON];
  const Icon = meta?.icon;
  return (
    <span className="tag pointer-events-none absolute top-2.5 left-2.5 z-[2]">
      {Icon && <Icon className="size-3" style={{ color: meta.color }} />}{catLabel(g)}
    </span>
  );
}

/** the play chip that slides in on hover (and while the clip plays on phones) */
function PlayChip({ big = false }: { big?: boolean }) {
  return (
    <span className={`gcard-play pointer-events-none absolute z-[3] flex items-center gap-1 rounded-lg bg-gradient-to-br from-[#ffd43b] to-[#ff7a1a] font-display font-bold text-[#2a1000] uppercase ${big ? "right-4 bottom-4 px-4 py-2 text-[15px]" : "right-2 bottom-2 px-2.5 py-1 text-[11.5px]"}`}>
      <Play className={`${big ? "size-4" : "size-3"} fill-current`} /> Play
    </span>
  );
}

/**
 * A game card.
 * - "card" (default): the cover in a rounded frame (category, 3D and NEW tags on it), then the category line, the
 *   title, a line about the game and Play / Details buttons — the whole card opens the game's page.
 * - "wide": a 16:9 tile with the title over a soft fade (continue-playing rows, Top 10, small spaces).
 * - "feature" (or `big`): a large tile that fills its cell, title, tagline and a play chip over the art.
 */
export function GameTile({ g, big = false, variant, priority = false, sizes, className = "" }: { g: GameCard; big?: boolean; variant?: "card" | "wide" | "feature"; priority?: boolean; sizes?: string; className?: string }) {
  const v = variant ?? (big ? "feature" : "card");
  const accent = g.accent ?? "#ffd25a";
  const clip = previewOf(g);
  const pv = clip ? { "data-pv": cdn(clip) } : {};
  const vars = { "--acc": accent, "--acc2": g.accent2 ?? accent } as React.CSSProperties;
  if (v === "card") {
    return (
      <div style={vars} {...pv} className={`gcard tile group flex h-full flex-col ${className}`}>
        <span data-pv-box className="gcard-media relative block aspect-[16/10] overflow-hidden">
          <Image
            src={thumbOf(g)}
            alt={`${g.title} game`}
            fill
            priority={priority}
            sizes={sizes ?? "(max-width: 640px) 46vw, (max-width: 1024px) 30vw, 18vw"}
            className="gcard-img object-cover"
          />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-1/3 bg-gradient-to-t from-[#0b1120]/80 to-transparent" />
          <CatTag g={g} />
          <Tags g={g} />
          <PlayChip />
          {clip && <span className="gcard-bar pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[3px]" />}
        </span>
        <span className="flex flex-1 flex-col px-1 pt-2.5 pb-1 sm:px-1.5">
          <a href={gameHref(g)} className="gcard-link block truncate font-display text-[15px] leading-tight font-bold text-white sm:text-base">{g.title}</a>
          <span className="mt-1 hidden text-[12.5px] leading-[1.15rem] text-white/55 sm:line-clamp-2">{g.short}</span>
          <span className="gcard-btns mt-auto flex items-center gap-1.5 pt-2.5 sm:pt-3">
            <a href={playHref(g)} className="btn-y btn-sm flex-1 sm:flex-none" aria-label={`Play ${g.title}`}><Play className="size-3.5 fill-current" /> Play</a>
            <a href={gameHref(g)} className="btn-g btn-sm hidden sm:inline-flex" tabIndex={-1} aria-hidden>Details</a>
          </span>
        </span>
      </div>
    );
  }
  if (v === "wide") {
    return (
      <a href={gameHref(g)} aria-label={g.title} style={vars} {...pv} className={`gcard gcard-wide tile group relative block aspect-video ${className}`}>
        <span data-pv-box className="gcard-media absolute inset-0 overflow-hidden">
          <Image src={thumbOf(g)} alt={`${g.title} game`} fill priority={priority} sizes={sizes ?? "(max-width: 640px) 60vw, 22vw"} className="gcard-img object-cover" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] bg-gradient-to-t from-[#0b1120]/95 via-[#0b1120]/50 to-transparent px-3 pt-10 pb-2.5">
            <span className="block truncate pr-14 font-display text-[15px] font-bold text-white drop-shadow">{g.title}</span>
            <span className="block truncate text-[11px] font-semibold tracking-wide text-white/55 uppercase">{catLabel(g)}</span>
          </span>
          <Tags g={g} small />
          <PlayChip />
          {clip && <span className="gcard-bar pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[3px]" />}
        </span>
      </a>
    );
  }
  // feature
  return (
    <a href={gameHref(g)} aria-label={g.title} style={vars} {...pv} className={`gcard gcard-feature tile group relative block min-h-[220px] ${className}`}>
      <span data-pv-box className="gcard-media absolute inset-0 overflow-hidden">
        <Image src={thumbOf(g)} alt={`${g.title} game`} fill priority={priority} sizes={sizes ?? "(max-width: 768px) 92vw, 45vw"} className="gcard-img object-cover" />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] bg-gradient-to-t from-[#0b1120] via-[#0b1120]/75 to-transparent px-4 pt-20 pb-4 sm:px-5 sm:pb-5">
          <span className="mb-2 flex items-center gap-1.5"><span className="tag tag-y"><span className="live-dot !bg-[#1d1400]" /> Featured</span><span className="tag">{catLabel(g)}</span></span>
          <span className="block truncate pr-24 font-display text-2xl leading-none font-bold text-white uppercase drop-shadow sm:text-[32px]">{g.title}</span>
          <span className="mt-1.5 block truncate pr-24 text-sm font-medium text-white/75">{g.short}</span>
        </span>
        <Tags g={g} />
        <PlayChip big />
        {clip && <span className="gcard-bar pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[3px]" />}
      </span>
    </a>
  );
}

/** a compact list row: a small thumbnail, the title and its category (the game page's side list) */
export function GameListItem({ g }: { g: GameCard }) {
  return (
    <a href={gameHref(g)} className="group flex items-center gap-3 rounded-xl p-1.5 pr-3 transition hover:bg-white/[0.05]">
      <span className="relative block aspect-video w-[112px] shrink-0 overflow-hidden rounded-lg ring-1 ring-white/[0.08]">
        <Image src={thumbOf(g)} alt="" fill sizes="112px" className="object-cover transition-transform duration-500 group-hover:scale-[1.08]" />
      </span>
      <span className="min-w-0">
        <span className="block truncate font-display text-[14.5px] leading-tight font-bold text-white">{g.title}</span>
        <span className="mt-1 flex flex-wrap gap-1">
          <span className="text-[11px] font-semibold tracking-wide text-white/45 uppercase">{catLabel(g)}</span>
          {is3D(g) && <span className="text-[11px] font-bold text-[#a99bff]">· 3D</span>}
          {isNew(g) && <span className="text-[11px] font-bold text-[#3ee08f]">· NEW</span>}
        </span>
      </span>
    </a>
  );
}
