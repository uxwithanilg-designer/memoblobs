"use client";
// Overview: the numbers at a glance — players (new and active), plays, play time, coins, scores, posts; sign-ups per day
// for the last 30 days; where players come from (flag, country, calling code); how they sign in; their devices; the
// most played games; the newest players.
import { useEffect, useState } from "react";
import { Clock, Coins, Gamepad2, Newspaper, Trophy, UserPlus, Users, Activity } from "lucide-react";
import { loadCatalog } from "@/lib/catalog-data";
import { countryName, dialCode } from "@/lib/countries";
import { Flag } from "@/components/account/Flag";
import { ago, api, compact, duration, num, titleOf, type AdminUser } from "./lib";

type Data = {
  /** the last 30 days (filled in when the data arrives) */
  days: { day: number; n: number }[];
  totals: { users: number; plays: number; secs: number; coins: number; newToday: number; new7: number; new30: number; active1: number; active7: number; scoresToday: number; postsLive: number; postsDraft: number };
  perDay: { d: number; n: number }[];
  countries: { country: string | null; n: number }[];
  providers: { provider: string; n: number }[];
  devices: { device: string | null; n: number }[];
  games: { game: string; players: number; plays: number; secs: number; best: number | null }[];
  recent: AdminUser[];
};

export function useGameTitles() {
  const [titles, setTitles] = useState<Map<string, string>>();
  useEffect(() => { loadCatalog().then(({ games }) => setTitles(new Map(games.map((g) => [g.slug, g.title])))).catch(() => {}); }, []);
  return titles;
}

export function Overview() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const titles = useGameTitles();
  useEffect(() => {
    api<Omit<Data, "days">>("/overview").then((x) => {
      const today = Math.floor(Date.now() / 86400000) * 86400;
      const days = Array.from({ length: 30 }, (_, i) => { const day = today - (29 - i) * 86400; return { day, n: x.perDay.find((p) => p.d === day)?.n ?? 0 }; });
      setD({ ...x, days });
    }).catch((e: Error) => setErr(e.message));
  }, []);
  if (err) return <p className="text-[#ffb3c4]">{err}</p>;
  if (!d) return <Skeleton />;
  const t = d.totals;
  const days = d.days;
  const max = Math.max(1, ...days.map((x) => x.n));
  const totalC = d.countries.reduce((s, c) => s + c.n, 0) || 1;
  return (
    <div className="grid gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="kicker text-[#ffc21a]">Dashboard</p><h1 className="h-arena text-3xl">Overview</h1></div>
        <a href="/api/admin/users.csv" className="btn-g btn-sm">Download players (CSV)</a>
      </header>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Stat icon={Users} label="Players" value={num(t.users)} tone="#ffc21a" />
        <Stat icon={UserPlus} label="New today" value={num(t.newToday)} sub={`${num(t.new7)} this week`} tone="#4ff0d6" />
        <Stat icon={Activity} label="Active today" value={num(t.active1)} sub={`${num(t.active7)} this week`} tone="#2fb2ff" />
        <Stat icon={Gamepad2} label="Plays" value={compact(t.plays)} tone="#ff8a3d" />
        <Stat icon={Clock} label="Play time" value={duration(t.secs)} tone="#b08cff" />
        <Stat icon={Coins} label="Coins earned" value={compact(t.coins)} tone="#ffd43b" />
        <Stat icon={Trophy} label="Scores today" value={num(t.scoresToday)} tone="#ff6f91" />
        <Stat icon={Newspaper} label="Blog posts" value={num(t.postsLive)} sub={`${num(t.postsDraft)} drafts`} tone="#7fd0ff" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Card title="New players · last 30 days" right={`${num(t.new30)} total`}>
          <div className="flex h-44 items-end gap-[3px]">
            {days.map((x) => (
              <div key={x.day} className="group relative flex-1" style={{ height: "100%" }}>
                <div className="absolute inset-x-0 bottom-0 rounded-t-[4px] bg-gradient-to-t from-[#ff7a1a] to-[#ffd43b] opacity-85 transition group-hover:opacity-100" style={{ height: `${Math.max(x.n ? 4 : 1.5, (x.n / max) * 100)}%`, opacity: x.n ? undefined : 0.15 }} />
                <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 -translate-x-1/2 rounded-md bg-black/90 px-2 py-1 text-[11px] font-bold whitespace-nowrap opacity-0 group-hover:opacity-100">
                  {new Date(x.day * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}: {x.n}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-white/40"><span>30 days ago</span><span>Today</span></div>
        </Card>
        <Card title="Countries" right={`${d.countries.length} countries`}>
          <ul className="grid max-h-56 gap-1.5 overflow-y-auto pr-1">
            {d.countries.map((c) => (
              <li key={c.country ?? "?"} className="grid grid-cols-[auto_1fr_auto] items-center gap-2.5 text-sm">
                <Flag code={c.country} />
                <span className="min-w-0">
                  <span className="flex items-baseline gap-1.5"><span className="truncate font-semibold">{countryName(c.country)}</span><span className="text-[11px] text-white/40">{c.country ?? ""} {dialCode(c.country)}</span></span>
                  <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><span className="block h-full rounded-full bg-[#2fb2ff]" style={{ width: `${(c.n / totalC) * 100}%` }} /></span>
                </span>
                <span className="text-sm font-bold tabular-nums">{num(c.n)}</span>
              </li>
            ))}
            {!d.countries.length && <li className="text-sm text-white/45">No players yet.</li>}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Sign-in method">
          <Bars rows={d.providers.map((p) => ({ label: p.provider[0].toUpperCase() + p.provider.slice(1), n: p.n }))} color="#ff8a3d" />
        </Card>
        <Card title="Devices">
          <Bars rows={d.devices.map((x) => ({ label: x.device ?? "Unknown", n: x.n }))} color="#b08cff" />
        </Card>
        <Card title="Newest players" right={<a href="#/players" className="text-xs font-bold text-[#ffc21a]">All players →</a>}>
          <ul className="grid gap-2">
            {d.recent.map((u) => (
              <li key={u.id}>
                <a href={`#/players/${u.id}`} className="flex items-center gap-2.5 rounded-lg p-1 hover:bg-white/[0.04]">
                  <Face u={u} size={30} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{u.name}</span><span className="flex items-center gap-1.5 text-[11px] text-white/40"><Flag code={u.country} size={11} /> {countryName(u.country)} · {u.provider}</span></span>
                  <span className="text-[11px] text-white/40">{ago(u.created_at)}</span>
                </a>
              </li>
            ))}
            {!d.recent.length && <li className="text-sm text-white/45">No players yet.</li>}
          </ul>
        </Card>
      </div>

      <Card title="Most played games (signed-in players)">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-sm">
            <thead><tr className="text-left text-[11px] tracking-wider text-white/40 uppercase"><th className="py-2">Game</th><th>Players</th><th>Plays</th><th>Play time</th><th>Best score</th></tr></thead>
            <tbody>
              {d.games.map((g) => (
                <tr key={g.game} className="border-t border-white/[0.06]">
                  <td className="py-2 font-semibold"><a href={`/games/${g.game}`} target="_blank" rel="noreferrer" className="hover:text-[#ffc21a]">{titleOf(g.game, titles)}</a></td>
                  <td className="tabular-nums">{num(g.players)}</td><td className="tabular-nums">{num(g.plays)}</td><td>{duration(g.secs)}</td><td className="tabular-nums">{g.best == null ? "—" : num(g.best)}</td>
                </tr>
              ))}
              {!d.games.length && <tr><td colSpan={5} className="py-3 text-white/45">No games played by signed-in players yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function Face({ u, size = 32 }: { u: { name: string; avatar: string | null }; size?: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#ff9a3c] to-[#ff3d7f] font-display font-bold" style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {u.avatar ? <img src={u.avatar} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : u.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Card({ title, right, children, className = "" }: { title?: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`panel p-4 sm:p-5 ${className}`}>
      {(title || right) && <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-display text-[15px] font-bold">{title}</h2>{typeof right === "string" ? <span className="text-xs text-white/45">{right}</span> : right}</div>}
      {children}
    </section>
  );
}

function Stat({ icon: Icon, label, value, sub, tone }: { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; label: string; value: string; sub?: string; tone: string }) {
  return (
    <div className="panel p-3.5">
      <Icon className="size-[18px]" style={{ color: tone }} />
      <p className="mt-2 font-display text-[22px] leading-none font-bold tabular-nums">{value}</p>
      <p className="mt-1 text-[11px] font-semibold tracking-wide text-white/45 uppercase">{label}</p>
      {sub && <p className="mt-0.5 text-[11px] text-white/35">{sub}</p>}
    </div>
  );
}

function Bars({ rows, color }: { rows: { label: string; n: number }[]; color: string }) {
  const total = rows.reduce((s, r) => s + r.n, 0) || 1;
  if (!rows.length) return <p className="text-sm text-white/45">Nothing yet.</p>;
  return (
    <ul className="grid gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="text-sm">
          <div className="flex justify-between gap-2"><span className="truncate font-semibold">{r.label}</span><span className="text-white/55 tabular-nums">{num(r.n)} · {Math.round((r.n / total) * 100)}%</span></div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.06]"><div className="h-full rounded-full" style={{ width: `${(r.n / total) * 100}%`, background: color }} /></div>
        </li>
      ))}
    </ul>
  );
}

function Skeleton() {
  return <div className="grid gap-4">{[0, 1, 2].map((i) => <div key={i} className="panel h-32 animate-pulse" />)}</div>;
}
