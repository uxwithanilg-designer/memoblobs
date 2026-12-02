"use client";
// The admin dashboard (/admin): one static page; everything comes from /api/admin, which only answers admins (an email
// in the Worker's ADMIN_EMAILS secret, signed in with Google / Facebook). Pages: Overview, Players, Blog, Media —
// switched with the address's #hash, so it stays a single file on the site.
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ExternalLink, Image as ImageIcon, LayoutDashboard, LogOut, Newspaper, PenSquare, Users } from "lucide-react";
import { AppIcon } from "@/components/brand/Logo";
import { ProviderButtons } from "@/components/account/SignIn";
import { signOut, startAccount, useAccount } from "@/lib/account";
import { api, ApiError } from "./lib";
import { Overview } from "./Overview";
import { Players } from "./Players";
import { Posts } from "./Posts";
import { PostEditor } from "./PostEditor";
import { MediaLibrary } from "./MediaLibrary";

const hashSub = (cb: () => void) => { window.addEventListener("hashchange", cb); return () => window.removeEventListener("hashchange", cb); };
const hashGet = () => window.location.hash.replace(/^#\/?/, "");

const NAV = [
  { to: "", label: "Overview", icon: LayoutDashboard },
  { to: "players", label: "Players", icon: Users },
  { to: "posts", label: "Blog posts", icon: Newspaper },
  { to: "posts/new", label: "New post", icon: PenSquare },
  { to: "media", label: "Media", icon: ImageIcon },
];

type Gate = { state: "loading" } | { state: "out" } | { state: "denied"; email: string | null } | { state: "ok"; name: string; email: string | null; avatar: string | null };

export function AdminApp() {
  const route = useSyncExternalStore(hashSub, hashGet, () => "");
  const [gate, setGate] = useState<Gate>({ state: "loading" });
  const providers = useAccount((s) => s.providers);
  const me = useAccount((s) => s.me);

  useEffect(() => {
    startAccount();
    let live = true;
    api<{ name: string; email: string | null; avatar: string | null }>("/me")
      .then((m) => { if (live) setGate({ state: "ok", ...m }); })
      .catch((e) => {
        if (!live) return;
        if (e instanceof ApiError && e.status === 403) setGate({ state: "denied", email: useAccount.getState().me?.email ?? null });
        else setGate({ state: "out" });
      });
    return () => { live = false; };
  }, []);

  if (gate.state === "loading") return <Center><p className="text-white/50">Opening the dashboard…</p></Center>;
  if (gate.state === "out" || gate.state === "denied") {
    return (
      <Center>
        <div className="w-full max-w-[380px] rounded-[24px] border border-white/10 bg-[#0f1729] p-7 text-center">
          <AppIcon size={56} className="mx-auto" />
          <h1 className="mt-4 font-display text-2xl font-bold">MOMOBLOBS Admin</h1>
          {gate.state === "out" ? (
            <>
              <p className="mt-1.5 text-sm text-white/55">Sign in with the admin account.</p>
              <div className="mt-5"><ProviderButtons providers={providers} back="/admin" size="md" /></div>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-white/60">{gate.email ?? me?.name ?? "This account"} isn&apos;t an admin.</p>
              <button onClick={async () => { await signOut(); setGate({ state: "out" }); }} className="btn-g btn-sm mt-5">Sign in with another account</button>
            </>
          )}
          <Link href="/" className="mt-4 block text-xs text-white/40 hover:text-white/70">← Back to MOMOBLOBS</Link>
        </div>
      </Center>
    );
  }

  const [page, id] = route.split("/");
  const active = route.startsWith("posts/") && route !== "posts/new" ? "posts" : route.split("/")[0] === "players" ? "players" : route;
  return (
    <div className="min-h-dvh lg:pl-[236px]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[236px] flex-col border-r border-[var(--line)] bg-[#0f1828] lg:flex">
        <a href="#/" className="flex h-16 items-center gap-2.5 border-b border-[var(--line)] px-5">
          <AppIcon size={30} />
          <span className="font-display text-[15px] leading-none font-bold">MOMOBLOBS<span className="mt-1 block text-[11px] font-semibold tracking-[0.14em] text-[#ffc21a]">ADMIN</span></span>
        </a>
        <nav className="grid gap-0.5 p-3">
          {NAV.map((n) => (
            <a key={n.to} href={`#/${n.to}`} aria-current={active === n.to ? "page" : undefined}
              className={`flex h-10 items-center gap-3 rounded-xl px-3 text-[14px] font-semibold transition ${active === n.to ? "bg-white/[0.08] text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white"}`}>
              <n.icon className={`size-[18px] ${active === n.to ? "text-[#ffc21a]" : ""}`} /> {n.label}
            </a>
          ))}
        </nav>
        <div className="mt-auto grid gap-1 border-t border-[var(--line)] p-3">
          <a href="/blog" target="_blank" rel="noreferrer" className="flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] font-semibold text-white/55 hover:bg-white/[0.04] hover:text-white"><ExternalLink className="size-4" /> View the blog</a>
          <Link href="/" className="flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] font-semibold text-white/55 hover:bg-white/[0.04] hover:text-white"><ExternalLink className="size-4" /> View the site</Link>
          <div className="mt-2 flex items-center gap-2.5 rounded-xl bg-white/[0.04] p-2.5">
            <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#ff9a3c] to-[#ff3d7f] font-display font-bold">
              {gate.avatar ? <img src={gate.avatar} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : gate.name.slice(0, 1)}
            </span>
            <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-bold">{gate.name}</span><span className="block truncate text-[11px] text-white/45">{gate.email}</span></span>
            <button onClick={async () => { await signOut(); setGate({ state: "out" }); }} aria-label="Sign out" title="Sign out" className="grid size-8 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"><LogOut className="size-4" /></button>
          </div>
        </div>
      </aside>

      {/* phones: the menu as tabs along the top */}
      <nav className="no-scrollbar sticky top-0 z-30 flex gap-1 overflow-x-auto border-b border-[var(--line)] bg-[#0f1828]/95 px-3 py-2 backdrop-blur lg:hidden">
        {NAV.map((n) => (
          <a key={n.to} href={`#/${n.to}`} className={`flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-[13px] font-semibold ${active === n.to ? "bg-white/[0.1] text-white" : "text-white/60"}`}><n.icon className="size-4" />{n.label}</a>
        ))}
      </nav>

      <main className="mx-auto max-w-[1400px] p-4 sm:p-6 lg:p-8">
        {page === "" && <Overview />}
        {page === "players" && <Players openId={id ?? null} />}
        {page === "posts" && !id && <Posts />}
        {page === "posts" && id && <PostEditor key={id} id={id === "new" ? null : id} />}
        {page === "media" && <MediaLibrary />}
      </main>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-dvh place-items-center p-4">{children}</main>;
}
