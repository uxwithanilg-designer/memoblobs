"use client";
// Players: everyone who signed in, with their country (flag, name, code and calling code), city, device, sign-in method,
// when they joined and were last seen, plays, play time and coins. Search, filter, sort, page through, download as CSV,
// and open one player for the full picture (accounts, devices, every game, recent scores) — ban, unban, make admin.
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Ban, Download, Search, ShieldCheck, X } from "lucide-react";
import { countryName, dialCode } from "@/lib/countries";
import { Flag } from "@/components/account/Flag";
import { ago, api, dateTime, duration, num, titleOf, day, type AdminUser, go } from "./lib";
import { Card, Face, useGameTitles } from "./Overview";

type List = { total: number; page: number; size: number; users: AdminUser[] };
type Detail = {
  user: AdminUser;
  identities: { provider: string; email: string | null; created_at: number }[];
  sessions: { device: string | null; country: string | null; created_at: number; last_used_at: number; expires_at: number }[];
  games: { game: string; plays: number; play_seconds: number; coins: number; wins: number; best_score: number | null; best_level: number | null; last_played_at: number }[];
  scores: { game: string; score: number; level: number | null; mode: string | null; won: number | null; created_at: number }[];
  save: { size: number; updated_at: number } | null;
};

const COLS: { key: string; label: string; sort?: string }[] = [
  { key: "player", label: "Player", sort: "name" },
  { key: "country", label: "Country", sort: "country" },
  { key: "provider", label: "Sign-in" },
  { key: "device", label: "Device" },
  { key: "joined", label: "Joined", sort: "joined" },
  { key: "seen", label: "Last seen", sort: "seen" },
  { key: "plays", label: "Plays", sort: "plays" },
  { key: "time", label: "Play time", sort: "time" },
  { key: "coins", label: "Coins", sort: "coins" },
];

export function Players({ openId }: { openId: string | null }) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState("");
  const [provider, setProvider] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("joined");
  const [dir, setDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<List | null>(null);
  const [countries, setCountries] = useState<{ country: string | null; n: number }[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => { const t = setTimeout(() => { setQuery(q); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { api<{ countries: { country: string | null; n: number }[] }>("/overview").then((o) => setCountries(o.countries)).catch(() => {}); }, []);
  const params = useMemo(() => new URLSearchParams({ q: query, country, provider, status, sort, dir, page: String(page), size: "50" }).toString(), [query, country, provider, status, sort, dir, page]);
  const load = useCallback(() => { api<List>(`/users?${params}`).then((d) => { setData(d); setErr(""); }).catch((e: Error) => setErr(e.message)); }, [params]);
  useEffect(() => { load(); }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.size)) : 1;
  const sortBy = (s?: string) => { if (!s) return; if (sort === s) setDir(dir === "asc" ? "desc" : "asc"); else { setSort(s); setDir("desc"); } setPage(1); };
  const sel = "h-10 rounded-xl border border-[var(--line)] bg-[#131b2d] px-3 text-sm font-semibold text-white/85 outline-none focus:border-[#ffc21a]/60";

  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="kicker text-[#ffc21a]">Signed-in players</p><h1 className="h-arena text-3xl">Players {data && <span className="text-white/40">· {num(data.total)}</span>}</h1></div>
        <a href="/api/admin/users.csv" className="btn-g btn-sm"><Download className="size-4" /> Download CSV</a>
      </header>
      <div className="flex flex-wrap gap-2">
        <label className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, email, handle or id…" className={`${sel} w-full pl-9`} />
        </label>
        <select value={country} onChange={(e) => { setCountry(e.target.value); setPage(1); }} className={sel} aria-label="Country">
          <option value="">All countries</option>
          {countries.filter((c) => c.country).map((c) => <option key={c.country} value={c.country!}>{countryName(c.country)} · {c.country} ({c.n})</option>)}
        </select>
        <select value={provider} onChange={(e) => { setProvider(e.target.value); setPage(1); }} className={sel} aria-label="Sign-in method">
          <option value="">Any sign-in</option><option value="google">Google</option><option value="facebook">Facebook</option><option value="dev">Test</option>
        </select>
        <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={sel} aria-label="Status">
          <option value="">Any status</option><option value="active">Active</option><option value="banned">Banned</option>
        </select>
      </div>
      {err && <p className="text-[#ffb3c4]">{err}</p>}
      <Card className="!p-0 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-sm">
            <thead className="bg-white/[0.03]">
              <tr className="text-left text-[11px] tracking-wider text-white/45 uppercase">
                {COLS.map((c) => (
                  <th key={c.key} className="px-3 py-2.5 first:pl-4">
                    {c.sort ? (
                      <button onClick={() => sortBy(c.sort)} className="inline-flex items-center gap-1 uppercase hover:text-white">
                        {c.label}{sort === c.sort && (dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                      </button>
                    ) : c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data?.users.map((u) => (
                <tr key={u.id} onClick={() => go(`players/${u.id}`)} className="cursor-pointer border-t border-white/[0.05] transition hover:bg-white/[0.03]">
                  <td className="py-2.5 pr-3 pl-4">
                    <span className="flex items-center gap-2.5">
                      <Face u={u} size={32} />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 font-semibold">{u.name}{u.status === "banned" && <span className="tag !bg-[#ff4d6d]/20 !text-[#ff8fa3]">Banned</span>}{u.role === "admin" && <span className="tag tag-y">Admin</span>}</span>
                        <span className="block max-w-[220px] truncate text-[11px] text-white/45">{u.email ?? `@${u.handle}`}</span>
                      </span>
                    </span>
                  </td>
                  <td className="px-3"><span className="flex items-center gap-2"><Flag code={u.country} size={16} /><span><span className="block font-semibold">{countryName(u.country)}</span><span className="text-[11px] text-white/40">{u.country ?? ""} {dialCode(u.country)}{u.city ? ` · ${u.city}` : ""}</span></span></span></td>
                  <td className="px-3 capitalize">{u.provider}</td>
                  <td className="px-3 text-white/70">{u.device ?? "—"}</td>
                  <td className="px-3 text-white/70" title={dateTime(u.created_at)}>{day(u.created_at)}</td>
                  <td className="px-3 text-white/70" title={dateTime(u.last_seen_at)}>{ago(u.last_seen_at)}</td>
                  <td className="px-3 tabular-nums">{num(u.plays)}</td>
                  <td className="px-3">{duration(u.play_seconds)}</td>
                  <td className="px-3 tabular-nums">{num(u.coins)}</td>
                </tr>
              ))}
              {data && !data.users.length && <tr><td colSpan={COLS.length} className="px-4 py-8 text-center text-white/45">No players match.</td></tr>}
              {!data && <tr><td colSpan={COLS.length} className="px-4 py-8 text-center text-white/45">Loading…</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
      {pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="btn-g btn-sm disabled:opacity-40">← Previous</button>
          <span className="text-white/60">Page {page} of {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)} className="btn-g btn-sm disabled:opacity-40">Next →</button>
        </div>
      )}
      {openId && <PlayerPanel id={openId} onClose={() => go("players")} onChanged={load} />}
    </div>
  );
}

function PlayerPanel({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const titles = useGameTitles();
  useEffect(() => { api<Detail>(`/users/${id}`).then(setD).catch((e: Error) => setErr(e.message)); }, [id]);
  const change = async (b: { status?: string; role?: string }, confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    try { setD(await api<Detail>(`/users/${id}`, { method: "POST", json: b })); onChanged(); } catch (e) { alert((e as Error).message); } finally { setBusy(false); }
  };
  const u = d?.user;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/55" onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} className="no-scrollbar h-full w-full max-w-[560px] overflow-y-auto border-l border-[var(--line)] bg-[#0f1729] p-5 sm:p-6">
        <button onClick={onClose} aria-label="Close" className="float-right grid size-9 place-items-center rounded-full text-white/60 hover:bg-white/10"><X className="size-5" /></button>
        {err && <p className="text-[#ffb3c4]">{err}</p>}
        {!u && !err && <p className="text-white/50">Loading…</p>}
        {u && d && (
          <>
            <div className="flex items-center gap-3.5">
              <Face u={u} size={58} />
              <div className="min-w-0">
                <h2 className="truncate font-display text-xl font-bold">{u.name}</h2>
                <p className="truncate text-sm text-white/55">@{u.handle} · {u.email ?? "no email"}{u.email && !u.email_verified ? " (unconfirmed)" : ""}</p>
                <p className="mt-1 flex flex-wrap gap-1.5">{u.status === "banned" && <span className="tag !bg-[#ff4d6d]/20 !text-[#ff8fa3]">Banned</span>}{u.role === "admin" && <span className="tag tag-y">Admin</span>}<span className="tag capitalize">{u.provider}</span></p>
              </div>
            </div>
            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Field k="Country" v={`${countryName(u.country)} ${u.country ? `(${u.country})` : ""}`} />
              <Field k="Calling code" v={dialCode(u.country) || "—"} />
              <Field k="Region / city" v={[u.region, u.city].filter(Boolean).join(" · ") || "—"} />
              <Field k="Time zone" v={u.timezone ?? "—"} />
              <Field k="Language" v={u.language ?? "—"} />
              <Field k="Device" v={u.device ?? "—"} />
              <Field k="Joined" v={dateTime(u.created_at)} />
              <Field k="Last seen" v={`${ago(u.last_seen_at)}`} />
              <Field k="Sign-ins" v={num(u.login_count)} />
              <Field k="Plays · time" v={`${num(u.plays)} · ${duration(u.play_seconds)}`} />
              <Field k="Coins earned" v={num(u.coins)} />
              <Field k="Saved progress" v={d.save ? `${Math.round(d.save.size / 1024)} KB · ${ago(d.save.updated_at)}` : "—"} />
              <Field k="Player id" v={u.id} />
              <Field k="Accounts" v={d.identities.map((i) => i.provider).join(", ")} />
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              {u.status === "banned"
                ? <button disabled={busy} onClick={() => change({ status: "active" }, `Let ${u.name} sign in again?`)} className="btn-c btn-sm">Unban</button>
                : <button disabled={busy} onClick={() => change({ status: "banned" }, `Ban ${u.name}? They're signed out everywhere and can't sign in again.`)} className="btn-g btn-sm !text-[#ff8fa3]"><Ban className="size-4" /> Ban player</button>}
              {u.role === "admin"
                ? <button disabled={busy} onClick={() => change({ role: "player" }, `Remove ${u.name}'s admin access?`)} className="btn-g btn-sm">Remove admin</button>
                : <button disabled={busy} onClick={() => change({ role: "admin" }, `Make ${u.name} an admin? They can see every player and edit the blog.`)} className="btn-g btn-sm"><ShieldCheck className="size-4" /> Make admin</button>}
            </div>

            <h3 className="mt-7 mb-2 font-display font-bold">Games ({d.games.length})</h3>
            <div className="overflow-x-auto rounded-xl border border-white/[0.06]">
              <table className="w-full text-sm">
                <thead className="bg-white/[0.03] text-left text-[11px] tracking-wider text-white/45 uppercase"><tr><th className="px-3 py-2">Game</th><th>Plays</th><th>Time</th><th>Best</th><th>Level</th><th className="pr-3">Last</th></tr></thead>
                <tbody>
                  {d.games.map((g) => (
                    <tr key={g.game} className="border-t border-white/[0.05]"><td className="px-3 py-2 font-semibold">{titleOf(g.game, titles)}</td><td>{num(g.plays)}</td><td>{duration(g.play_seconds)}</td><td>{g.best_score == null ? "—" : num(g.best_score)}</td><td>{g.best_level ?? "—"}</td><td className="pr-3 text-white/50">{ago(g.last_played_at)}</td></tr>
                  ))}
                  {!d.games.length && <tr><td colSpan={6} className="px-3 py-3 text-white/45">No games yet.</td></tr>}
                </tbody>
              </table>
            </div>

            <h3 className="mt-6 mb-2 font-display font-bold">Recent scores</h3>
            <ul className="grid gap-1 text-sm">
              {d.scores.map((s, i) => <li key={i} className="flex justify-between gap-2 border-b border-white/[0.05] py-1.5"><span className="truncate">{titleOf(s.game, titles)}{s.mode ? <span className="text-white/40"> · {s.mode}</span> : ""}</span><span className="tabular-nums">{num(s.score)}{s.level != null ? <span className="text-white/40"> · L{s.level}</span> : ""} <span className="text-white/40">· {ago(s.created_at)}</span></span></li>)}
              {!d.scores.length && <li className="text-white/45">No scores yet.</li>}
            </ul>

            <h3 className="mt-6 mb-2 font-display font-bold">Signed-in devices</h3>
            <ul className="grid gap-1 text-sm">
              {d.sessions.map((s, i) => <li key={i} className="flex justify-between gap-2 border-b border-white/[0.05] py-1.5"><span className="flex items-center gap-2"><Flag code={s.country} size={12} /> {s.device ?? "Unknown device"}</span><span className="text-white/45">used {ago(s.last_used_at)}</span></li>)}
              {!d.sessions.length && <li className="text-white/45">Not signed in anywhere right now.</li>}
            </ul>
          </>
        )}
      </aside>
    </div>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return <div className="min-w-0"><dt className="text-[11px] font-semibold tracking-wide text-white/40 uppercase">{k}</dt><dd className="truncate font-semibold" title={v}>{v}</dd></div>;
}
