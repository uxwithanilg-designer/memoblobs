import { Box, Flame, LayoutGrid, Sparkles } from "lucide-react";
import { GameRow, RowTitle } from "@/components/home/GameRow";
import { AppCard, ContinueRow, SavedRow } from "@/components/home/HomeClient";
import { HeroSlider, type HeroSlide } from "@/components/home/HeroSlider";
import { CategoryTiles, QuickTiles } from "@/components/home/CategoryTiles";
import { JsonLd } from "@/components/JsonLd";
import { CATEGORY_ICON } from "@/components/layout/nav";
import { CATEGORIES } from "@/lib/categories";
import { getGame } from "@/lib/games";
import { ALL_PLAYABLE, GAMES_3D, HERO_GAMES, NEW_GAMES, TOP_PICKS, inCategory } from "@/lib/lists";
import { ROW_SIZE, categoryHref, gameHref, posterOf } from "@/lib/catalog";

const FAQ = [
  { q: "What is MOMOBLOBS?", a: "MOMOBLOBS is a free games website with 3D runners, racing games, action games and quick brain games, starring Momo the orange clay blob and the clay crew from the MOMOBLOBS videos." },
  { q: "Are the games free?", a: "Yes. Every MOMOBLOBS game is free to play in the browser, with no sign-up and nothing to download." },
  { q: "Do the games work on phones and tablets?", a: "Yes. Every game works on iPhone, iPad and Android phones and tablets as well as laptops and desktop computers. Add the site to your home screen for a full-screen app feel, or scan the QR code on any game page to open it on your phone." },
  { q: "How is my progress saved?", a: "Coins, levels, trophies, saved games and settings are kept in your browser on your own device. There is no account to make." },
  { q: "Which game should I play first?", a: "Try Kiko's Jungle Quest or Momo Dash for a big 3D run, Nitro Rush for racing, or Momo Shuffle for a quick brain challenge." },
];

export default function Home() {
  // the hero: the owner's fixed set of 3D games (HERO_SLUGS), with each one's box art and number of modes
  const slides: HeroSlide[] = HERO_GAMES.map((g) => ({ g, poster: posterOf(g), modes: getGame(g.slug)?.modes.length ?? 1 }));
  // every game sits in exactly one category, so these rows never show the same game twice
  const catRows = CATEGORIES.map((c) => ({ c, games: inCategory(c.id) })).filter((r) => r.games.length > 0);
  return (
    <div className="page grid grid-cols-1 gap-9 sm:gap-11">
      <JsonLd data={{ "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }} />
      <h1 className="sr-only">MOMOBLOBS — free online games</h1>

      <div className="grid min-w-0 grid-cols-1 gap-5">
        <HeroSlider slides={slides} />
        <QuickTiles />
      </div>

      <ContinueRow />

      <GameRow title="Featured games" sub="Hand-picked games to jump into right now" href="/top" games={TOP_PICKS} list="top" total={ALL_PLAYABLE.length} priority tick="#ffc21a" icon={<Flame className="size-5 text-[#ff8a3d]" />} />
      <GameRow title="New games" sub="Fresh releases, newest first" href="/new" games={NEW_GAMES.slice(0, 16)} list="new" total={NEW_GAMES.length} tick="#3ee08f" icon={<Sparkles className="size-5 text-[#3ee08f]" />} />
      <GameRow title="3D games" sub="Big 3D runners, racers, shooters and adventures" href="/c/3d" games={GAMES_3D.slice(0, ROW_SIZE)} list="3d" total={GAMES_3D.length} tick="#a99bff" icon={<Box className="size-5 text-[#a99bff]" />} />
      <AppCard />
      <SavedRow />

      {catRows.map(({ c, games }) => {
        const { icon: Icon, color } = CATEGORY_ICON[c.id];
        return <GameRow key={c.id} title={`${c.label} games`} sub={c.blurb} href={categoryHref(c.id)} games={games.slice(0, ROW_SIZE)} list={`c:${c.id}`} total={games.length} tick={color} icon={<Icon className="size-5" style={{ color }} />} />;
      })}

      <section>
        <RowTitle title="Explore by category" sub="Every kind of game in one place" href="/categories" tick="#ff6f91" icon={<LayoutGrid className="size-5 text-[#ffc21a]" />} />
        <CategoryTiles />
      </section>

      {/* about */}
      <section className="panel relative grid gap-6 overflow-hidden p-5 sm:p-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="pointer-events-none absolute -top-24 -left-16 size-72 rounded-full bg-[#7c3aed]/20 blur-3xl" />
        <div className="relative">
          <p className="kicker text-[#ffc21a]">About MOMOBLOBS</p>
          <h2 className="h-arena mt-2 text-3xl text-white sm:text-[40px]">Free online games at <span className="text-[#ffc21a]">MOMOBLOBS</span></h2>
          <div className="mt-4 grid gap-3 text-[15px] leading-relaxed text-white/65">
            <p>MOMOBLOBS has {ALL_PLAYABLE.length} free games you can play instantly in your browser — no download, no sign-up. Run through 300 jungle places in <a className="font-semibold text-[#ffd84a] hover:underline" href={gameHref("kiko-jungle-quest")}>Kiko&apos;s Jungle Quest</a>, dash across twelve worlds in <a className="font-semibold text-[#ffd84a] hover:underline" href={gameHref("momo-dash")}>Momo Dash</a>, race 30+ cars in <a className="font-semibold text-[#ffd84a] hover:underline" href={gameHref("nitro-rush")}>Nitro Rush</a> or lead a giant crowd in <a className="font-semibold text-[#ffd84a] hover:underline" href={gameHref("blob-brigade")}>Blob Brigade</a>.</p>
            <p>Every game is made in-house with our own clay characters — Momo, Kranky, Tiki and friends — and works on phones, tablets and computers. Your coins, trophies and saved games stay on your device.</p>
          </div>
          <div className="mt-6 grid grid-cols-3 gap-2 sm:max-w-md">
            {[[ALL_PLAYABLE.length, "Games"], [GAMES_3D.length, "In 3D"], ["Free", "To play"]].map(([n, l]) => (
              <div key={l as string} className="panel-2 px-3 py-3 text-center"><div className="stat-n text-2xl">{n}</div><div className="stat-l mt-1">{l}</div></div>
            ))}
          </div>
        </div>
        <div className="relative grid content-start gap-2">
          {FAQ.map((f) => (
            <details key={f.q} className="group panel-2 px-4 py-3 open:bg-[#1f2a42]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-display font-semibold text-white">
                {f.q}
                <span className="grid size-6 shrink-0 place-items-center rounded-md bg-white/10 text-sm transition group-open:rotate-45 group-open:bg-[#ffc21a] group-open:text-[#2a1000]">+</span>
              </summary>
              <p className="mt-2 text-sm leading-relaxed text-white/60">{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
