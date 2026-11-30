import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ChevronRight, Gamepad2, Keyboard, ListOrdered, MessageCircleQuestion, Monitor, Play, Smartphone } from "lucide-react";
import { GameStage } from "@/components/game/GameStage";
import { GameRow } from "@/components/home/GameRow";
import { GameListItem } from "@/components/ui/GameTile";
import { JsonLd } from "@/components/JsonLd";
import { CATEGORY_ICON } from "@/components/layout/nav";
import { CATEGORIES, CHARACTERS, GAMES, getGame } from "@/lib/games";
import { ROW_SIZE, categoryHref, is3D, playHref, posterOf } from "@/lib/catalog";
import { inCategory, similarTo, toCard } from "@/lib/lists";
import { abs, absAsset } from "@/lib/site";
import { seoOf } from "@/lib/seo";

export function generateStaticParams() {
  return GAMES.map((g) => ({ slug: g.slug }));
}

export async function generateMetadata({ params }: PageProps<"/games/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const g = getGame(slug);
  if (!g) return {};
  const live = g.status === "live";
  const seo = seoOf(g);
  const title = !live ? `${g.title} — Coming Soon` : seo.title;
  const og = live ? absAsset(`/games/${g.slug}/og.jpg`) : "/og.jpg";
  const social = `${title} | MOMOBLOBS`;
  return {
    title,
    description: seo.description,
    keywords: [g.title, ...seo.keywords, "free online game", "MOMOBLOBS"],
    alternates: { canonical: `/games/${g.slug}` },
    robots: live ? { index: true, follow: true, "max-image-preview": "large" } : { index: false, follow: true },
    openGraph: {
      type: "website", siteName: "MOMOBLOBS", title: social, description: seo.description, url: `/games/${g.slug}`,
      images: [{ url: og, width: 1200, height: 630, alt: `${g.title} — ${g.tagline}` }],
    },
    twitter: { card: "summary_large_image", title: social, description: seo.description, images: [{ url: og, alt: g.title }] },
  };
}

function H2({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return <h2 className="sec-title mb-4 flex items-center gap-2.5 text-white"><span className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-[var(--line)] bg-white/[0.04]">{icon}</span>{children}</h2>;
}

async function GameDetail({ params }: { params: PageProps<"/games/[slug]">["params"] }) {
  const { slug } = await params;
  const g = getGame(slug);
  if (!g) notFound();
  const live = g.status === "live";
  const next = similarTo(g, 14);
  const main = CATEGORIES.find((c) => c.id === g.category)!;
  const released = g.released ? new Date(`${g.released}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric" }) : "2026";
  const seo = seoOf(g);

  const ld = live && {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": ["VideoGame", "SoftwareApplication"],
        "@id": abs(`/games/${g.slug}#game`),
        name: g.title,
        url: abs(`/games/${g.slug}`),
        alternateName: seo.title,
        description: g.description,
        abstract: seo.description,
        keywords: seo.keywords.join(", "),
        image: [absAsset(g.hero), absAsset(posterOf(g)), absAsset(`/games/${g.slug}/og.jpg`)],
        thumbnailUrl: absAsset(g.hero),
        ...(g.shots.length ? { screenshot: g.shots.map(absAsset) } : {}),
        genre: [main.label, ...(is3D(g) ? ["3D"] : [])],
        author: { "@id": abs("/#org") },
        dateModified: seo.updated,
        mainEntityOfPage: abs(`/games/${g.slug}`),
        gamePlatform: ["Web browser", "iOS", "Android", "Windows", "macOS"],
        applicationCategory: "GameApplication",
        operatingSystem: "Any (web browser)",
        playMode: "SinglePlayer",
        inLanguage: "en",
        isAccessibleForFree: true,
        character: (g.slug === "momo-shuffle" ? ["Momo", "Kranky", "Tiki"] : [CHARACTERS.find((c) => c.id === g.host)?.name ?? (g.host ? g.host[0].toUpperCase() + g.host.slice(1) : "Momo")]).map((n) => ({ "@type": "Person", name: n })),
        publisher: { "@id": abs("/#org") },
        datePublished: g.released,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD", availability: "https://schema.org/InStock" },
        potentialAction: { "@type": "PlayAction", target: abs(playHref(g)) },
      },
      { "@type": "HowTo", name: `How to play ${g.title}`, step: g.howTo.map((h, i) => ({ "@type": "HowToStep", position: i + 1, name: h.title, text: h.text })) },
      { "@type": "FAQPage", mainEntity: g.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Games", item: abs("/games") },
          { "@type": "ListItem", position: 2, name: `${main.label} games`, item: abs(categoryHref(main.id)) },
          { "@type": "ListItem", position: 3, name: g.title, item: abs(`/games/${g.slug}`) },
        ],
      },
    ],
  };

  const facts: [string, string][] = [
    ["Developer", "MOMOBLOBS"],
    ["Released", released],
    ["Technology", is3D(g) ? "3D · WebGL" : "HTML5"],
    ["Platforms", "Browser (desktop, mobile, tablet)"],
    ["Controls", g.controls.some((c) => /swipe|tap/i.test(c.keys)) ? "Keyboard, mouse and touch" : "Mouse, keyboard and touch"],
    ["Price", "Free"],
  ];
  const { icon: CatIcon, color: catColor } = CATEGORY_ICON[g.category];
  const tabs = [
    { id: "about", label: "Overview" },
    { id: "how", label: "How to play" },
    { id: "controls", label: "Controls" },
    ...(g.modes.length > 1 ? [{ id: "modes", label: "Modes" }] : []),
    ...(g.faq.length ? [{ id: "faq", label: "FAQ" }] : []),
  ];
  const stats: [string, string][] = [
    [main.label, "Category"],
    [is3D(g) ? "3D" : "2D", is3D(g) ? "WebGL graphics" : "HTML5 game"],
    [String(Math.max(1, g.modes.length)), g.modes.length > 1 ? "Game modes" : "Game mode"],
    ["Free", "No download"],
  ];

  return (
    <div className="page">
      {ld && <JsonLd data={ld} />}
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 font-display text-[13px] font-semibold text-white/40">
        <Link href="/games" className="hover:text-white">Games</Link>
        <ChevronRight className="size-3.5" />
        <Link href={categoryHref(main.id)} className="hover:text-white">{main.label}</Link>
        <ChevronRight className="size-3.5" />
        <span className="text-white/80">{g.title}</span>
      </nav>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-5">
          {live ? <GameStage game={toCard(g)} /> : (
            <div className="panel grid aspect-video place-items-center text-center">
              <div><p className="h-arena text-3xl">{g.title}</p><p className="mt-2 text-white/60">Coming soon</p></div>
            </div>
          )}

          {/* the game's header: box art, name, facts, actions */}
          <header className="relative isolate overflow-hidden rounded-[24px] border border-[var(--line)] p-5 sm:p-7"
            style={{ background: `radial-gradient(70% 140% at 0% 0%, ${g.accent}30, transparent 60%), radial-gradient(60% 120% at 100% 100%, ${g.accent2 ?? g.accent}26, transparent 60%), linear-gradient(115deg, #121a2e, #17183a)` }}>
            <div aria-hidden className="hero-stripes absolute inset-0 -z-10" />
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              {live && (
                <div className="relative hidden aspect-[2/3] w-40 shrink-0 overflow-hidden rounded-2xl shadow-[0_24px_50px_-18px_rgb(0_0_0/0.9)] ring-2 ring-white/15 sm:block lg:w-44">
                  <Image src={posterOf(g)} alt={`${g.title} poster`} fill sizes="176px" className="object-cover" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={categoryHref(g.category)} className="tag hover:bg-white/10"><CatIcon className="size-3.5" style={{ color: catColor }} />{main.label}</Link>
                  {is3D(g) && <Link href="/c/3d" className="tag tag-3d">3D</Link>}
                  <span className="tag !px-1.5" title="Computers"><Monitor className="size-3.5" /></span>
                  <span className="tag !px-1.5" title="Phones and tablets"><Smartphone className="size-3.5" /></span>
                </div>
                <h1 className="h-arena mt-3 text-[clamp(30px,4.4vw,54px)] text-white" style={{ textShadow: `0 4px 30px ${g.accent}55` }}>{g.title}</h1>
                <p className="mt-2 max-w-2xl text-[16px] text-white/70">{g.tagline}</p>
                <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {stats.map(([n, l]) => (
                    <div key={l} className="rounded-xl border border-white/[0.08] bg-[#0b1120]/45 px-3.5 py-2.5">
                      <div className="stat-n truncate text-lg">{n}</div>
                      <div className="stat-l mt-1 truncate">{l}</div>
                    </div>
                  ))}
                </div>
                {live && (
                  <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
                    <Link href={playHref(g)} className="btn-y btn-play col-span-2 sm:col-span-1"><Play className="size-4 fill-current" /> Play full screen</Link>
                    <a href="#how" className="btn-c"><ListOrdered className="size-4" /> How to play</a>
                    <Link href={categoryHref(main.id)} className="btn-g">More {main.label.toLowerCase()} <span className="text-white/45">{inCategory(g.category).length}</span></Link>
                  </div>
                )}
              </div>
            </div>
          </header>

          {/* tabs: jump to a section */}
          <nav aria-label="On this page" className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <div className="tabs">
              {tabs.map((t, k) => <a key={t.id} href={`#${t.id}`} className={`tab ${k === 0 ? "on" : ""}`}>{t.label}</a>)}
            </div>
          </nav>

          <section id="about" className="panel scroll-mt-24 p-5 sm:p-7">
            <H2 icon={<Gamepad2 className="size-5 text-[#ffc21a]" />}>About {g.title}</H2>
            <p className="max-w-4xl text-[15.5px] leading-relaxed text-white/65">{g.description}</p>
            <ul aria-label={`${g.title} tags`} className="mt-5 flex flex-wrap gap-1.5">
              {seo.keywords.map((k) => (
                <li key={k} className="rounded-lg border border-[var(--line)] bg-white/[0.03] px-2.5 py-1 text-xs font-semibold text-white/50">{k}</li>
              ))}
            </ul>
          </section>

          <section id="how" className="panel scroll-mt-24 p-5 sm:p-7">
            <H2 icon={<ListOrdered className="size-5 text-[#4ff0d6]" />}>How to play</H2>
            <ol className="grid gap-3 sm:grid-cols-2">
              {g.howTo.map((h, i) => (
                <li key={h.title} className="panel-2 flex gap-3.5 p-4">
                  <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-gradient-to-br from-[#ffd43b] to-[#ff7a1a] font-display text-lg font-bold text-[#2a1000]">{i + 1}</span>
                  <span><span className="block font-display font-bold text-white">{h.title}</span><span className="mt-1 block text-sm leading-relaxed text-white/60">{h.text}</span></span>
                </li>
              ))}
            </ol>
          </section>

          <section id="controls" className="panel scroll-mt-24 p-5 sm:p-7">
            <H2 icon={<Keyboard className="size-5 text-[#7fb4ff]" />}>Controls</H2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {g.controls.map((c) => (
                <li key={c.keys + c.action} className="panel-2 flex items-center justify-between gap-3 px-4 py-3">
                  <span className="text-sm text-white/65">{c.action}</span>
                  <kbd className="shrink-0 rounded-md border border-white/10 bg-[#0b1120] px-2 py-1 font-display text-xs font-bold text-[#ffd84a]">{c.keys}</kbd>
                </li>
              ))}
            </ul>
          </section>

          {g.modes.length > 1 && (
            <section id="modes" className="panel scroll-mt-24 p-5 sm:p-7">
              <H2 icon={<Play className="size-5 text-[#ff8a3d]" />}>Game modes</H2>
              <div className="grid gap-3 sm:grid-cols-3">
                {g.modes.map((m) => (
                  <Link key={m.id} href={playHref(g, { mode: m.id })} className="group rounded-2xl border border-[var(--line)] p-4 transition hover:-translate-y-0.5 hover:border-white/25" style={{ background: `linear-gradient(150deg, ${m.color}38, #141c2e 75%)` }}>
                    <p className="font-display text-lg font-bold text-white uppercase">{m.label}</p>
                    <p className="mt-1 text-sm text-white/60">{m.desc}</p>
                    <span className="mt-3 inline-flex items-center gap-1 font-display text-sm font-bold text-[#ffd84a]">Play {m.label} <ChevronRight className="size-4 transition group-hover:translate-x-0.5" /></span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {g.faq.length > 0 && (
            <section id="faq" className="panel scroll-mt-24 p-5 sm:p-7">
              <H2 icon={<MessageCircleQuestion className="size-5 text-[#ff6f91]" />}>Questions</H2>
              <div className="grid gap-2">
                {g.faq.map((f) => (
                  <details key={f.q} className="group panel-2 px-4 py-3 open:bg-[#1f2a42]">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-display font-semibold text-white">
                      <h3>{f.q}</h3>
                      <span className="grid size-6 shrink-0 place-items-center rounded-md bg-white/10 text-sm transition group-open:rotate-45 group-open:bg-[#ffc21a] group-open:text-[#2a1000]">+</span>
                    </summary>
                    <p className="mt-2 text-sm leading-relaxed text-white/60">{f.a}</p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* phones and tablets: play next comes after the game's details */}
          <div className="xl:hidden"><GameRow title="Play next" sub="More games you might like" games={next} /></div>
        </div>

        {/* game info + play next */}
        <aside className="hidden xl:block">
          <div className="sticky top-[5.25rem] grid gap-4">
            <div className="panel p-4">
              <p className="sec-title !text-[15px] text-white">Game info</p>
              <dl className="mt-3 grid gap-px overflow-hidden rounded-xl bg-white/[0.06]">
                {facts.map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 bg-[#141c2e] px-3.5 py-2.5">
                    <dt className="text-xs font-semibold text-white/45">{k}</dt>
                    <dd className="truncate text-right text-[13px] font-semibold text-white">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="panel p-3">
              <p className="sec-title px-2 pt-1 pb-2 !text-[15px] text-white">Play next</p>
              <div className="grid gap-0.5">
                {next.slice(0, 8).map((x) => <GameListItem key={x.slug} g={x} />)}
              </div>
            </div>
          </div>
        </aside>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-8">
        <GameRow title={`More ${main.label.toLowerCase()} games`} sub={main.blurb} href={categoryHref(main.id)} games={inCategory(main.id).filter((x) => x.slug !== g.slug).slice(0, ROW_SIZE)} list={`c:${main.id}`} total={inCategory(main.id).length - 1} exclude={g.slug} />
      </div>
    </div>
  );
}

export default function GamePage({ params }: PageProps<"/games/[slug]">) {
  return (
    <Suspense fallback={<div className="page"><div className="aspect-video w-full animate-pulse rounded-[22px] bg-white/[0.04] xl:w-[calc(100%-360px)]" /></div>}>
      <GameDetail params={params} />
    </Suspense>
  );
}
