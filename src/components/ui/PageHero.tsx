import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { JsonLd } from "@/components/JsonLd";
import { abs } from "@/lib/site";

export function Breadcrumbs({ items }: { items: { name: string; href: string }[] }) {
  const all = [{ name: "Home", href: "/" }, ...items];
  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 font-display text-[13px] font-semibold text-white/40">
        {all.map((b, i) => (
          <span key={b.href} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3.5" />}
            {i < all.length - 1 ? <Link href={b.href} className="hover:text-text">{b.name}</Link> : <span className="text-muted" aria-current="page">{b.name}</span>}
          </span>
        ))}
      </nav>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: all.map((b, i) => ({ "@type": "ListItem", position: i + 1, name: b.name, item: abs(b.href) })),
        }}
      />
    </>
  );
}

/** iOS-style large title header used on inner pages */
export function PageHero({
  title, kicker, intro, art, crumbs, children,
}: { title: string; kicker?: string; intro?: React.ReactNode; art?: { src: string; w: number; h: number }; crumbs?: { name: string; href: string }[]; children?: React.ReactNode }) {
  return (
    <section className="relative mx-auto max-w-7xl px-4 pt-5 pb-7 sm:px-6 lg:pt-7">
      {crumbs && <Breadcrumbs items={crumbs} />}
      <div className="relative isolate flex items-end gap-4 overflow-hidden rounded-[24px] border border-[var(--line)] p-5 sm:p-8"
        style={{ background: "radial-gradient(70% 140% at 0% 0%, rgb(255 194 26 / 0.14), transparent 60%), radial-gradient(60% 120% at 100% 100%, rgb(124 58 237 / 0.22), transparent 60%), linear-gradient(115deg, #121a2e, #17183a)" }}>
        <div aria-hidden className="hero-stripes absolute inset-0 -z-10" />
        <div className="relative min-w-0 flex-1">
          {kicker && <p className="kicker mb-2 text-[#ffc21a]">{kicker}</p>}
          <h1 className="h-arena text-[clamp(28px,4.4vw,52px)] text-white">{title}</h1>
          {intro && <div className="mt-3 max-w-2xl text-[16px] text-white/65">{intro}</div>}
          {children}
        </div>
        {art && (
          <Image src={art.src} alt="" width={art.w} height={art.h} priority className="pointer-events-none relative -mb-3 hidden w-28 shrink-0 object-contain drop-shadow-[0_20px_30px_rgb(0_0_0/0.6)] sm:block lg:w-40" />
        )}
      </div>
    </section>
  );
}

export function SectionTitle({ title, kicker, action }: { title: string; kicker?: string; action?: { href: string; label: string } }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div>
        {kicker && <p className="kicker mb-1.5 text-[#ffc21a]">{kicker}</p>}
        <h2 className="sec-title text-white">{title}</h2>
      </div>
      {action && (
        <Link href={action.href} className="flex h-8 shrink-0 items-center gap-0.5 rounded-[9px] border border-[var(--line)] bg-white/[0.04] pr-1.5 pl-2.5 font-display text-[12.5px] font-semibold text-white/75 transition hover:bg-white/[0.09] hover:text-white">
          {action.label} <ChevronRight className="size-4" />
        </Link>
      )}
    </div>
  );
}
