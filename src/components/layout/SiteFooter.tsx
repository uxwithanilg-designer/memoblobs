import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { BUBIRD_URL, BuBirdLogo } from "@/components/brand/BuBird";
import { CATEGORIES } from "@/lib/game-index";
import { categoryHref } from "@/lib/catalog";
import { FOOTER_LINKS } from "@/components/layout/nav";
import { SITE } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-[var(--line)] bg-[#0c1322]">
      <div className="mx-auto grid max-w-[1680px] gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo size={38} byline />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/55">
            Free online games made by MOMOBLOBS — 3D runners, racing, action and brain games starring Momo and the clay crew. Play instantly in your browser on any phone, tablet or computer.
          </p>
          <div className="mt-4 flex gap-2 text-sm font-semibold">
            <a href={SITE.social.youtube} target="_blank" rel="noopener noreferrer" className="btn-g btn-sm">YouTube</a>
            <a href={SITE.social.instagram} target="_blank" rel="noopener noreferrer" className="btn-g btn-sm">Instagram</a>
          </div>
          <a href={BUBIRD_URL} target="_blank" rel="noopener noreferrer" aria-label="MOMOBLOBS is made by BuBird — visit bubird.com"
            className="group mt-6 inline-flex items-center gap-3 rounded-2xl border border-[var(--line)] bg-white/[0.03] px-4 py-3 transition hover:border-[#5B9BFF]/50 hover:bg-white/[0.06]">
            <span className="text-[11px] font-bold tracking-[0.16em] text-faint uppercase">from</span>
            <BuBirdLogo height={24} className="transition group-hover:scale-[1.03]" />
          </a>
        </div>
        <div>
          <p className="kicker mb-4 text-[#ffc21a]">Categories</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            {CATEGORIES.map((c) => <li key={c.id}><Link href={categoryHref(c.id)} className="font-medium text-white/60 transition hover:text-white">{c.label} games</Link></li>)}
          </ul>
        </div>
        <div>
          <p className="kicker mb-4 text-[#ffc21a]">MOMOBLOBS</p>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
            <li><Link href="/games" className="font-medium text-white/60 transition hover:text-white">All games</Link></li>
            <li><Link href="/characters" className="font-medium text-white/60 transition hover:text-white">Characters</Link></li>
            {FOOTER_LINKS.map((l) => <li key={l.href}><Link href={l.href} className="font-medium text-white/60 transition hover:text-white">{l.label}</Link></li>)}
          </ul>
        </div>
      </div>
      <div className="border-t border-[var(--line)] px-4 py-4 text-center text-xs text-white/40 sm:px-6">
        © MOMOBLOBS · {SITE.tagline} · from{" "}
        <a href={BUBIRD_URL} target="_blank" rel="noopener noreferrer" className="font-bold text-white/80 hover:text-white"><span className="text-[#5B9BFF]">Bu</span>Bird</a>
      </div>
    </footer>
  );
}
