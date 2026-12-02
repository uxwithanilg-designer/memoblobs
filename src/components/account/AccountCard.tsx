"use client";
// The profile page's account card. Signed out: sign in to save scores (when sign-in is on). Signed in: the account
// (photo, name, email, country), the games saved with it (plays, time, best score), rename, sign out, delete.
import { useEffect, useState } from "react";
import { Cloud, LogOut, Pencil, Trash2 } from "lucide-react";
import { ProviderButtons } from "@/components/account/SignIn";
import { canSignIn, deleteAccount, renameMe, signOut, startAccount, useAccount } from "@/lib/account";
import { loadCatalog } from "@/lib/catalog-data";
import { countryName } from "@/lib/countries";
import { Flag } from "@/components/account/Flag";
import { toast } from "@/components/ui/Toaster";

type Stat = { game: string; plays: number; play_seconds: number; best_score: number | null; best_level: number | null; last_played_at: number };

const time = (s: number) => (s < 3600 ? `${Math.max(1, Math.round(s / 60))} min` : `${(s / 3600).toFixed(1)} h`);

export function AccountCard() {
  const { status, me, providers } = useAccount();
  const [stats, setStats] = useState<Stat[] | null>(null);
  const [titles, setTitles] = useState<Map<string, string>>(new Map());
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState("");
  useEffect(() => { startAccount(); }, []);
  useEffect(() => {
    if (status !== "in") return;
    fetch("/api/me/stats").then((r) => (r.ok ? r.json() : { games: [] })).then((d: { games: Stat[] }) => setStats(d.games)).catch(() => setStats([]));
    loadCatalog().then(({ games }) => setTitles(new Map(games.map((g) => [g.slug, g.title])))).catch(() => {});
  }, [status]);

  if (status === "unknown" || (status === "out" && !canSignIn(providers))) return null;
  if (status === "out" || !me) {
    return (
      <section className="panel flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0 flex-1">
          <p className="kicker text-[#2fb2ff]"><Cloud className="mr-1 inline size-3.5" /> Your account</p>
          <h2 className="mt-1 font-display text-xl font-bold">Save your scores to an account</h2>
          <p className="mt-1 text-sm text-white/60">Sign in to keep your best scores, plays and coins with you on any device — and get ready for multiplayer. Playing as a guest works too.</p>
        </div>
        <div className="w-full sm:w-[300px]"><ProviderButtons providers={providers} size="md" /></div>
      </section>
    );
  }
  const save = async () => { if (await renameMe(name)) { setEdit(false); toast({ title: "Name saved", icon: "✏️", tone: "mint" }); } };
  const remove = async () => {
    if (!window.confirm("Delete your MOMOBLOBS account? Your saved scores and records on the server are erased for good. Progress on this device stays.")) return;
    if (await deleteAccount()) toast({ title: "Account deleted", icon: "👋", tone: "plain" });
  };
  return (
    <section className="panel p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-4">
        <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#ff9a3c] to-[#ff3d7f] font-display text-2xl font-bold ring-2 ring-[#ffc21a]/70">
          {me.avatar ? <img src={me.avatar} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : me.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="kicker text-[#4ff0d6]"><Cloud className="mr-1 inline size-3.5" /> Signed in · scores saved</p>
          {edit ? (
            <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="mt-1 flex gap-2">
              <input autoFocus value={name} maxLength={24} onChange={(e) => setName(e.target.value)} aria-label="Display name" className="h-10 w-56 rounded-xl border border-[#ffc21a]/60 bg-[#0b1120]/70 px-3 font-display text-lg font-bold outline-none" />
              <button className="btn-y btn-sm">Save</button>
            </form>
          ) : (
            <h2 className="mt-1 flex items-center gap-2 font-display text-xl font-bold">{me.name}<button onClick={() => { setName(me.name); setEdit(true); }} aria-label="Change display name" className="grid size-7 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"><Pencil className="size-3.5" /></button></h2>
          )}
          <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-white/55">@{me.handle}{me.email ? ` · ${me.email}` : ""} · <Flag code={me.country} size={12} /> {countryName(me.country)} · via {me.provider[0].toUpperCase() + me.provider.slice(1)}</p>
        </div>
        <div className="flex gap-2">
          {me.admin && <a href="/admin" className="btn-c btn-sm">Admin</a>}
          <button onClick={() => void signOut()} className="btn-g btn-sm"><LogOut className="size-4" /> Sign out</button>
        </div>
      </div>
      <h3 className="mt-6 mb-2 font-display font-bold">Your games</h3>
      {stats === null ? <p className="text-sm text-white/45">Loading…</p> : stats.length ? (
        <ul className="grid gap-2 sm:grid-cols-2">
          {stats.slice(0, 8).map((s) => (
            <li key={s.game} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] px-3 py-2.5 text-sm">
              <a href={`/games/${s.game}`} className="truncate font-semibold hover:text-[#ffc21a]">{titles.get(s.game) ?? s.game}</a>
              <span className="shrink-0 text-white/55">{s.best_score != null ? <><b className="text-white">{s.best_score.toLocaleString()}</b> best · </> : null}{s.plays} plays · {time(s.play_seconds)}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-sm text-white/45">Play a game — your plays and best scores show up here.</p>}
      <button onClick={() => void remove()} className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-white/40 hover:text-[#ff8fa3]"><Trash2 className="size-3.5" /> Delete my account</button>
    </section>
  );
}
