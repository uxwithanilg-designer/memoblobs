"use client";
// The portal frame around every site page ("arena" look):
//   - computers: a side panel (greeting, menu groups with game counts, the app card) that folds away, and a top bar
//     (logo when the panel is folded, page name, tabs, search, coins, profile);
//   - phones: a top bar, a slide-in drawer with the same panel, and an app-style bottom bar with a raised random-game
//     button in the middle.
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bookmark, Box, ChevronDown, Dices, Download, Flame, Gamepad2, House, LayoutGrid, Menu, PanelLeftClose, Search, Sparkles,
  UserRound, X,
} from "lucide-react";
import { AppIcon, Logo } from "@/components/brand/Logo";
import { CoinPill } from "@/components/brand/CoinPill";
import { SearchDialog } from "@/components/layout/SearchDialog";
import { ALL_PAGES, CATEGORY_ICON, FOOTER_LINKS, NAV_MAIN, NAV_ME, type NavItem } from "@/components/layout/nav";
import { CATEGORIES } from "@/lib/game-index";
import { categoryHref, goToGame } from "@/lib/catalog";
import { loadCatalog } from "@/lib/catalog-data";
import { AVATARS, useHydrated, useProfile } from "@/lib/store";
import { SITE } from "@/lib/site";
import { audio } from "@/lib/audio";
import { canSignIn, loginHref, startAccount, useAccount } from "@/lib/account";

type SbState = "auto" | "open" | "closed";
const SB_KEY = "momoblobs-sidebar";
const sbSub = (cb: () => void) => { window.addEventListener("momoblobs-sb", cb); window.addEventListener("storage", cb); return () => { window.removeEventListener("momoblobs-sb", cb); window.removeEventListener("storage", cb); }; };
const sbGet = (): SbState => { try { const v = localStorage.getItem(SB_KEY); return v === "open" || v === "closed" ? v : "auto"; } catch { return "auto"; } };

const isActive = (path: string, href: string) => (href === "/" || href === "/games" ? path === href : path === href || path.startsWith(`${href}/`));

/** the page's name for the top bar */
function pageName(path: string) {
  if (path === "/") return "Home";
  if (path.startsWith("/games/")) return "Game";
  if (path.startsWith("/c/")) {
    const id = path.split("/")[2];
    return id === "3d" ? "3D games" : `${CATEGORIES.find((c) => c.id === id)?.label ?? "Category"} games`;
  }
  if (path === "/categories") return "Explore";
  if (path === "/blog" || path.startsWith("/blog/") || path === "/blog-post") return "Blog";
  return ALL_PAGES.find((p) => p.href === path)?.label ?? "MOMOBLOBS";
}

const TOP_TABS = [
  { href: "/", label: "Home", icon: House },
  { href: "/new", label: "New", icon: Sparkles },
  { href: "/top", label: "Top picks", icon: Flame },
  { href: "/c/3d", label: "3D", icon: Box },
  { href: "/games", label: "All games", icon: Gamepad2 },
];

function Avatar({ size = 36, ring = true }: { size?: number; ring?: boolean }) {
  const ok = useHydrated();
  const id = useProfile((s) => s.avatar);
  const me = useAccount((s) => s.me);
  // signed in: the account's own photo (Google / Facebook), else its initial
  if (me) {
    return (
      <span className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#ff9a3c] to-[#ff3d7f] font-display font-bold text-white ${ring ? "ring-2 ring-[#ffc21a]/70" : ""}`} style={{ width: size, height: size, fontSize: size * 0.42 }}>
        {me.avatar
          ? <img src={me.avatar} alt="" width={size} height={size} referrerPolicy="no-referrer" className="size-full object-cover" />
          : me.name.slice(0, 1).toUpperCase()}
      </span>
    );
  }
  const a = AVATARS.find((x) => x.id === (ok ? id : "momo")) ?? AVATARS[0];
  return (
    <span className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#3b4a7a] to-[#1b2540] ${ring ? "ring-2 ring-[#ffc21a]/70" : ""}`} style={{ width: size, height: size }}>
      <Image src={a.src} alt="" width={size * 2} height={size * 2} className="h-[115%] w-[115%] object-contain pt-1" />
    </span>
  );
}

function useGreeting() {
  const ok = useHydrated();
  if (!ok) return "Welcome";
  const h = new Date().getHours();
  return h < 5 ? "Good night" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function Nick({ className = "" }: { className?: string }) {
  const ok = useHydrated();
  const name = useProfile((s) => s.nickname);
  const me = useAccount((s) => s.me);
  return <span className={className}>{me ? me.name : ok ? name : "Player"}</span>;
}

/** signed out, with sign-in switched on: a Sign in button for the top bar */
function SignInButton({ className = "" }: { className?: string }) {
  const status = useAccount((s) => s.status);
  const providers = useAccount((s) => s.providers);
  if (status !== "out" || !canSignIn(providers)) return null;
  return <a href={loginHref()} onClick={(e) => { e.currentTarget.href = loginHref(); }} className={`btn-y btn-sm ${className}`}>Sign in</a>;
}

function Item({ item, path, count, onNav }: { item: NavItem; path: string; count?: number; onNav?: () => void }) {
  const on = isActive(path, item.href);
  const Icon = item.icon;
  const inner = (
    <>
      <Icon className="sb-ico size-[18px] shrink-0 text-white/50 transition-colors group-hover:text-white/85" strokeWidth={2.2} />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {count != null && <span className="rounded-md bg-white/[0.06] px-1.5 py-px text-[11px] font-bold text-white/55 tabular-nums">{count}</span>}
    </>
  );
  const cls = "sb-item group flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-semibold text-white/68 transition-colors hover:bg-white/[0.045] hover:text-white";
  // pages the Worker makes (the blog) are plain links: the in-app router has no data files for them
  if (item.plain) return <a href={item.href} onClick={onNav} aria-current={on ? "page" : undefined} className={cls}>{inner}</a>;
  return <Link href={item.href} onClick={onNav} aria-current={on ? "page" : undefined} className={cls}>{inner}</Link>;
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <p className="kicker px-3 pt-4 pb-1.5 text-[10.5px] text-white/35">{label}</p>
      {children}
    </div>
  );
}

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** the side panel: greeting card, the menu in groups, the app card and the small print (memo: opening and closing the
 * panel doesn't re-render its long menu) */
const PanelBody = memo(function PanelBody({ path, counts, onNav, install, installHelp }: { path: string; counts: Record<string, number>; onNav?: () => void; install: () => void; installHelp: boolean }) {
  const hello = useGreeting();
  const cats: NavItem[] = CATEGORIES.map((c) => ({ href: categoryHref(c.id), label: c.label, ...CATEGORY_ICON[c.id] }));
  return (
    <div className="flex min-h-full flex-col px-3 pb-4">
      <Link href="/profile" onClick={onNav} className="group mt-3 flex items-center gap-3 rounded-2xl p-2.5 transition hover:bg-white/[0.04]">
        <Avatar size={46} />
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-white/50">{hello}</span>
          <Nick className="block truncate font-display text-[17px] leading-tight font-bold text-white" />
        </span>
      </Link>
      <div className="mt-1 flex items-center gap-2 px-2.5"><CoinPill compact /></div>

      <Group label="Navigation">{NAV_MAIN.map((i) => <Item key={i.href} item={i} path={path} count={counts[i.href]} onNav={onNav} />)}</Group>
      <Group label="Categories">{cats.map((i) => <Item key={i.href} item={i} path={path} count={counts[i.href]} onNav={onNav} />)}</Group>
      <Group label="You">{NAV_ME.map((i) => <Item key={i.href} item={i} path={path} count={counts[i.href]} onNav={onNav} />)}</Group>

      {/* the app card (like a membership card) */}
      <div className="relative mt-6 overflow-hidden rounded-2xl border border-[#2fb2ff]/25 bg-gradient-to-b from-[#123a5c] to-[#14223a] p-4">
        <span className="pointer-events-none absolute -top-10 -right-8 size-28 rounded-full bg-[#2fb2ff]/25 blur-2xl" />
        <AppIcon size={34} className="relative ring-1 ring-white/20" />
        <p className="relative mt-3 font-display text-[15px] leading-tight font-bold text-white">Play MOMOBLOBS like an app</p>
        <p className="relative mt-1 text-xs leading-snug text-white/60">
          {installHelp ? "iPhone: Share → Add to Home Screen. Android: browser menu → Install app." : "Full screen, one tap away on your home screen."}
        </p>
        <button onClick={install} className="btn-c btn-sm relative mt-3 w-full"><Download className="size-4" /> Get the app</button>
      </div>

      <div className="mt-5 px-2">
        <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[12.5px] font-medium text-white/40">
          {FOOTER_LINKS.map((l) => <Link key={l.href} href={l.href} onClick={onNav} className="hover:text-white">{l.label}</Link>)}
        </div>
        <div className="mt-3 flex gap-2 text-[12px] font-semibold">
          <a href={SITE.social.youtube} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white/[0.05] px-2.5 py-1 text-white/65 hover:bg-white/10 hover:text-white">YouTube</a>
          <a href={SITE.social.instagram} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-white/[0.05] px-2.5 py-1 text-white/65 hover:bg-white/10 hover:text-white">Instagram</a>
        </div>
        <p className="mt-3 text-[11px] text-white/30">© MOMOBLOBS</p>
      </div>
    </div>
  );
});

export function AppShell({ children, counts = {} }: { children: React.ReactNode; counts?: Record<string, number> }) {
  const path = usePathname();
  const sb = useSyncExternalStore(sbSub, sbGet, () => "auto" as SbState);
  const [drawer, setDrawer] = useState(false);
  const [search, setSearch] = useState(false);
  const [bip, setBip] = useState<BIP | null>(null);
  const [installHelp, setInstallHelp] = useState(false);

  // opening / closing the side panel: the panel slides (CSS), and the page is laid out once at its new width and then
  // slid into place from where it was (a transform: no layout on every frame, so it stays smooth on a busy page)
  const mainRef = useRef<HTMLElement>(null);
  const padBefore = useRef<number | null>(null);
  const toggleSb = () => {
    if (mainRef.current) padBefore.current = parseFloat(getComputedStyle(mainRef.current).paddingLeft) || 0;
    const wide = window.matchMedia("(min-width: 1280px)").matches && !window.location.pathname.startsWith("/games/");
    const shownOpen = sb === "open" || (sb === "auto" && wide);
    try { localStorage.setItem(SB_KEY, shownOpen ? "closed" : "open"); } catch { /* storage blocked */ }
    window.dispatchEvent(new Event("momoblobs-sb"));
  };
  const menu = () => (window.matchMedia("(min-width: 1024px)").matches ? toggleSb() : setDrawer(true));

  // site pages are silent: whatever game music was playing stops when a site page shows
  useEffect(() => { audio.stopMusic(0.3); }, [path]);
  // who is signed in (asks the Worker only when the browser has signed in before)
  useEffect(() => { startAccount(); }, []);

  // close the drawer when the route changes
  const [lastPath, setLastPath] = useState(path);
  if (lastPath !== path) { setLastPath(path); setDrawer(false); }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest?.("input,textarea,[contenteditable]");
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); setSearch(true); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  useEffect(() => {
    document.documentElement.style.overflow = drawer ? "hidden" : "";
    return () => { document.documentElement.style.overflow = ""; };
  }, [drawer]);
  // "Get the app": the browser's own install prompt where it offers one, else how to add it by hand
  useEffect(() => {
    const on = (e: Event) => { e.preventDefault(); setBip(e as BIP); };
    window.addEventListener("beforeinstallprompt", on);
    return () => window.removeEventListener("beforeinstallprompt", on);
  }, []);
  const install = useCallback(async () => {
    if (bip) { await bip.prompt(); await bip.userChoice.catch(() => null); setBip(null); } else setInstallHelp(true);
  }, [bip]);

  // a random game: the games list loads on the first press (it isn't part of the site's code)
  const random = useCallback(() => {
    loadCatalog().then(({ games }) => { if (games.length) goToGame(games[Math.floor(Math.random() * games.length)]); }).catch(() => {});
  }, []);

  // game pages fold the panel away (unless the player opened it) so the game gets the room
  const gamePage = path.startsWith("/games/");
  const panelOpen = (gamePage && sb === "auto" ? "closed" : sb);
  useLayoutEffect(() => {
    const m = mainRef.current, before = padBefore.current;
    padBefore.current = null;
    if (!m || before === null || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const d = before - (parseFloat(getComputedStyle(m).paddingLeft) || 0);
    if (d) m.animate([{ transform: `translateX(${d}px)` }, { transform: "translateX(0)" }], { duration: 320, easing: "cubic-bezier(0.22, 0.8, 0.24, 1)" });
  }, [panelOpen]);
  return (
    <div data-sb={panelOpen} className="app">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-xl focus:bg-sun focus:px-4 focus:py-2 focus:font-bold focus:text-ink">Skip to content</a>

      {/* ── computers: the side panel */}
      <aside aria-label="Side menu" className="app-panel no-scrollbar fixed inset-y-0 left-0 z-40 w-[var(--panel-w)] flex-col overflow-y-auto border-r border-[var(--line)] bg-[#0f1828]">
        <div className="flex h-[4.25rem] shrink-0 items-center gap-2 border-b border-[var(--line)] px-4">
          <Logo size={30} byline />
          <button onClick={toggleSb} aria-label="Hide menu" title="Hide menu" className="ml-auto grid size-8 place-items-center rounded-lg text-white/45 transition hover:bg-white/[0.06] hover:text-white"><PanelLeftClose className="size-[18px]" /></button>
        </div>
        <PanelBody path={path} counts={counts} install={install} installHelp={installHelp} />
      </aside>

      {/* ── top bar */}
      <header className="app-top fixed top-0 right-0 z-30 border-b border-[var(--line)] bg-[#0b1120]/88 backdrop-blur-xl" style={{ paddingTop: "var(--safe-top)" }}>
        <div className="flex h-[4.25rem] items-center gap-2 px-3 sm:gap-3 lg:px-5">
          <button onClick={menu} aria-label="Menu" className="icon-btn lg:hidden"><Menu className="size-5" /></button>
          {panelOpen !== "open" && (
            <button onClick={menu} aria-label="Show menu" title="Menu" className={`icon-btn hidden lg:grid ${panelOpen === "auto" ? "xl:hidden" : ""}`}><Menu className="size-5" /></button>
          )}
          <Logo size={30} byline className={panelOpen === "open" ? "lg:hidden" : panelOpen === "auto" ? "xl:hidden" : ""} />
          <p className="ml-2 hidden min-w-0 items-center gap-2 font-display text-[13px] font-semibold text-white/45 lg:flex">
            <span className="truncate">MOMOBLOBS</span><span className="text-white/25">›</span><span className="truncate text-white/90">{pageName(path)}</span>
          </p>

          <nav aria-label="Sections" className="tabs mx-auto hidden 2xl:inline-flex">
            {TOP_TABS.map((t) => (
              <Link key={t.href} href={t.href} aria-current={isActive(path, t.href) ? "page" : undefined} className="tab"><t.icon className="size-4" />{t.label}</Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 2xl:ml-0">
            <button onClick={() => setSearch(true)} className="hidden h-10 w-56 items-center gap-2.5 rounded-xl border border-[var(--line)] bg-white/[0.035] px-3.5 text-sm font-medium text-white/45 transition hover:bg-white/[0.07] hover:text-white/70 md:flex xl:w-64">
              <Search className="size-4" /><span className="flex-1 text-left">Search games…</span>
              <kbd className="rounded-md bg-white/[0.07] px-1.5 py-0.5 font-sans text-[10.5px] font-bold text-white/45">Ctrl K</kbd>
            </button>
            <button onClick={() => setSearch(true)} aria-label="Search" className="icon-btn md:hidden"><Search className="size-5" /></button>
            <button onClick={random} aria-label="Random game" title="Random game" className="icon-btn hidden md:grid"><Dices className="size-5" /></button>
            <Link href="/saved" aria-label="Saved games" title="Saved games" className="icon-btn hidden md:grid"><Bookmark className="size-5" /></Link>
            <CoinPill compact />
            <SignInButton className="hidden sm:inline-flex" />
            <Link href="/profile" aria-label="My profile" className="hidden items-center gap-2 rounded-xl py-1 pr-2 pl-1 transition hover:bg-white/[0.06] lg:flex">
              <Avatar size={34} />
              <Nick className="max-w-[9rem] truncate font-display text-sm font-bold text-white" />
              <ChevronDown className="size-4 text-white/45" />
            </Link>
            <Link href="/profile" aria-label="My profile" className="lg:hidden"><Avatar size={34} /></Link>
          </div>
        </div>
      </header>

      {/* ── phone drawer */}
      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-[70] lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/65" onClick={() => setDrawer(false)} />
            <motion.aside
              initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 420, damping: 40 }}
              className="no-scrollbar absolute top-0 bottom-0 left-0 w-[86vw] max-w-[320px] overflow-y-auto border-r border-[var(--line)] bg-[#0f1828] shadow-2xl"
              style={{ paddingTop: "var(--safe-top)", paddingBottom: "var(--safe-bottom)" }}
            >
              <div className="flex h-16 items-center gap-2 border-b border-[var(--line)] px-4">
                <Logo size={30} byline />
                <button onClick={() => setDrawer(false)} aria-label="Close menu" className="icon-btn ml-auto"><X className="size-5" /></button>
              </div>
              <PanelBody path={path} counts={counts} onNav={() => setDrawer(false)} install={install} installHelp={installHelp} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── page */}
      <main id="main" ref={mainRef} className="app-main">
        {children}
      </main>

      {/* ── phone bottom bar: a raised random-game button in the middle */}
      <nav aria-label="Tabs" className="fixed inset-x-0 bottom-0 z-50 lg:hidden" style={{ paddingBottom: "var(--safe-bottom)" }}>
        <div className="relative mx-auto max-w-lg">
          <div className="absolute inset-0 rounded-t-[22px] border-t border-[var(--line)] bg-[#0f1828]/96 shadow-[0_-12px_30px_-12px_rgb(0_0_0/0.7)] backdrop-blur-xl" />
          <div className="relative grid h-[4.25rem] grid-cols-5 items-stretch px-1">
            {[
              { href: "/", label: "Home", icon: House },
              { href: "/categories", label: "Explore", icon: LayoutGrid },
              null,
              { href: "/saved", label: "Saved", icon: Bookmark },
              { href: "/profile", label: "Me", icon: UserRound },
            ].map((t, k) => {
              if (!t) {
                return (
                  <div key="mid" className="relative flex justify-center">
                    <button onClick={random} aria-label="Play a random game" className="absolute -top-5 grid size-14 place-items-center rounded-full bg-gradient-to-br from-[#ffd43b] to-[#ff7a1a] text-[#2a1000] shadow-[0_10px_24px_-8px_rgb(255_196_26/0.9),0_0_0_5px_#0b1120] transition active:scale-95">
                      <Dices className="size-6" strokeWidth={2.4} />
                    </button>
                    <span className="mt-auto mb-2 text-[10.5px] font-bold text-white/55">Random</span>
                  </div>
                );
              }
              const Icon = t.icon;
              const on = isActive(path, t.href);
              return (
                <Link key={k} href={t.href} aria-current={on ? "page" : undefined} className="relative flex flex-col items-center justify-center gap-1 active:scale-95">
                  {on && <motion.span layoutId="tab-dot" className="absolute top-0 h-[3px] w-8 rounded-b-full bg-[#ffc21a]" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                  <Icon className={`size-[22px] ${on ? "text-[#ffc21a]" : "text-white/55"}`} strokeWidth={on ? 2.5 : 2} />
                  <span className={`text-[10.5px] font-bold ${on ? "text-white" : "text-white/50"}`}>{t.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>

      <SearchDialog open={search} onClose={() => setSearch(false)} />
    </div>
  );
}
