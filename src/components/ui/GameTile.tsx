import Image from "next/image";
import { Play } from "lucide-react";
import type { GameCard } from "@/lib/game-index";
import { categoryLabel as catLabel, gameHref, is3D, isNew, previewOf, thumbOf } from "@/lib/catalog";
import { cdn } from "@/lib/cdn";

// Game pages are plain pages (one file each): tiles link to them with <a>, not next/link (see gameHref).
// A tile with a gameplay clip carries data-pv + a [data-pv-box]: PreviewPlayer plays the clip there on hover (computers)
// or when a phone stops scrolling on it. Styles: .gcard* in globals.css.

function Badges({ g, small = false }: { g: GameCard; small?: boolean }) {
  const fresh = isNew(g), three = is3D(g);
  if (!fresh && !three) return null;
  const pill = `rounded-md font-display tracking-wide shadow-[0_2px_10px_rgb(0_0_0/0.45)] ${small ? "px-1.5 py-px text-[10px]" : "px-2 py-0.5 text-[11px]"}`;
  return (
    <span className="pointer-events-none absolute top-2 left-2 z-[2] flex gap-1">
      {fresh && <span className={`${pill} bg-lime text-[#0b2a00]`}>NEW</span>}
      {three && <span className={`${pill} bg-[#6d4aff] text-white`}>3D</span>}
    </span>
  );
}

/** the play chip that slides in on hover (and while the clip plays on phones) */
function PlayChip({ big = false }: { big?: boolean }) {
  return (
    <span className={`gcard-play pointer-events-none absolute z-[2] flex items-center gap-1 rounded-full bg-sun font-display text-ink ${big ? "right-4 bottom-4 px-4 py-2 text-base" : "right-2 bottom-2 px-2.5 py-1 text-[12px]"}`}>
      <Play className={`${big ? "size-4" : "size-3"} fill-current`} /> PLAY
    </span>
  );
}

/**
 * A game card.
 * - "card" (default): the cover art on top and the title + category below — taller, readable on phones with no hover.
 * - "wide": a 16:9 tile with the title over a soft fade (continue-playing rows, small spaces).
 * - "feature" (or `big`): a large tile that fills its cell, title, tagline and a play button over the art.
 */
export function GameTile({ g, big = false, variant, priority = false, sizes, className = "" }: { g: GameCard; big?: boolean; variant?: "card" | "wide" | "feature"; priority?: boolean; sizes?: string; className?: string }) {
  const v = variant ?? (big ? "feature" : "card");
  const accent = g.accent ?? "#ffd25a";
  const clip = previewOf(g);
  const pv = clip ? { "data-pv": cdn(clip) } : {};
  const vars = { "--acc": accent, "--acc2": g.accent2 ?? accent } as React.CSSProperties;
  if (v === "card") {
    return (
      <a href={gameHref(g)} aria-label={g.title} style={vars} {...pv} className={`gcard tile group relative flex flex-col ${className}`}>
        <span data-pv-box className="gcard-media relative block aspect-[16/10] overflow-hidden">
          <Image
            src={thumbOf(g)}
            alt={`${g.title} game`}
            fill
            priority={priority}
            sizes={sizes ?? "(max-width: 640px) 46vw, (max-width: 1024px) 30vw, 18vw"}
            className="gcard-img object-cover"
          />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-1/3 bg-gradient-to-t from-[#120a26]/90 to-transparent" />
          <Badges g={g} />
          <PlayChip />
          {clip && <span className="gcard-bar pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[3px]" />}
        </span>
        <span className="relative flex min-h-[3.1rem] items-center gap-2 px-2.5 pt-2 pb-2">
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[14.5px] leading-tight font-bold text-white sm:text-[15px]">{g.title}</span>
            <span className="mt-0.5 flex items-center gap-1.5 truncate text-[11.5px] font-semibold text-faint">
              <span className="size-1.5 shrink-0 rounded-full shadow-[0_0_6px_var(--acc)]" style={{ background: accent }} />{catLabel(g)}{is3D(g) ? " · 3D" : ""}
            </span>
          </span>
        </span>
      </a>
    );
  }
  if (v === "wide") {
    return (
      <a href={gameHref(g)} aria-label={g.title} style={vars} {...pv} className={`gcard gcard-wide tile group relative block aspect-video ${className}`}>
        <span data-pv-box className="gcard-media absolute inset-0 overflow-hidden">
          <Image src={thumbOf(g)} alt={`${g.title} game`} fill priority={priority} sizes={sizes ?? "(max-width: 640px) 60vw, 22vw"} className="gcard-img object-cover" />
          <span className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pt-8 pb-2">
            <span className="block truncate pr-14 text-sm font-bold text-white drop-shadow">{g.title}</span>
          </span>
          <Badges g={g} small />
          <PlayChip />
          {clip && <span className="gcard-bar pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[3px]" />}
        </span>
      </a>
    );
  }
  // feature
  return (
    <a href={gameHref(g)} aria-label={g.title} style={vars} {...pv} className={`gcard gcard-feature tile group relative block min-h-[200px] ${className}`}>
      <span data-pv-box className="gcard-media absolute inset-0 overflow-hidden">
        {/* the whole cover over a soft blurred copy of itself, so a tall cell never crops the art's logo */}
        <Image src={thumbOf(g)} alt="" fill sizes="30vw" className="scale-125 object-cover opacity-55 blur-2xl" />
        <span className="absolute inset-x-0 top-0 bottom-[22%] sm:bottom-[24%]">
          <Image src={thumbOf(g)} alt={`${g.title} game`} fill priority={priority} sizes={sizes ?? "(max-width: 768px) 92vw, 45vw"} className="gcard-img object-contain object-center drop-shadow-[0_18px_30px_rgb(0_0_0/0.55)]" />
        </span>
        <span className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] bg-gradient-to-t from-[#0b0619] via-[#0b0619]/80 to-transparent px-4 pt-14 pb-4 sm:px-5">
          <span className="flex items-end gap-3 pr-24">
            <span className="min-w-0 flex-1">
              <span className="mb-1.5 flex items-center gap-1.5 font-display text-[11px] tracking-[0.14em] text-sun"><span className="live-dot" /> FEATURED</span>
              <span className="block truncate font-display text-2xl leading-none text-white drop-shadow sm:text-[34px]">{g.title}</span>
              <span className="mt-1 block truncate text-sm font-medium text-white/80">{g.short}</span>
            </span>
          </span>
        </span>
        <Badges g={g} />
        <PlayChip big />
        {clip && <span className="gcard-bar pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[3px]" />}
      </span>
    </a>
  );
}

/** a compact list row: a small thumbnail, the title and its category (the game page's side list) */
export function GameListItem({ g }: { g: GameCard }) {
  return (
    <a href={gameHref(g)} className="group flex items-center gap-3 rounded-2xl p-1.5 pr-3 transition hover:bg-white/[0.06]">
      <span className="relative block aspect-video w-[118px] shrink-0 overflow-hidden rounded-xl ring-1 ring-white/[0.07]">
        <Image src={thumbOf(g)} alt="" fill sizes="118px" className="object-cover transition-transform duration-500 group-hover:scale-[1.08]" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[14.5px] leading-tight font-bold text-white">{g.title}</span>
        <span className="mt-0.5 block truncate text-xs text-faint">{catLabel(g)}{is3D(g) ? " · 3D" : ""}{isNew(g) ? " · New" : ""}</span>
      </span>
    </a>
  );
}
