"use client";
// The player's own page (arena look): a profile header — avatar with a trophy badge, name, facts, stats and actions —
// then tabs over the avatar picker, the Momo Shuffle stats, more pages and "start over".
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { ChevronRight, Flame, Gift, Pencil, Play, RotateCcw, Settings, Target, Timer, Trophy } from "lucide-react";
import { AVATARS, TROPHIES, dayStreak, emptyStats, useHydrated, useProfile } from "@/lib/store";
import { CoinIcon } from "@/components/brand/CoinPill";
import { ALL_PAGES } from "@/components/layout/nav";
import { toast } from "@/components/ui/Toaster";
import { playHref } from "@/lib/catalog";
import { AccountCard } from "@/components/account/AccountCard";

export function ProfileClient() {
  const ok = useHydrated();
  const p = useProfile();
  const [edit, setEdit] = useState(false);
  const [name, setName] = useState("");
  const [confirm, setConfirm] = useState(false);
  const st = p.games["momo-shuffle"] ?? emptyStats();
  const av = AVATARS.find((a) => a.id === p.avatar) ?? AVATARS[0];

  if (!ok) return <div className="h-96 animate-pulse rounded-[24px] bg-white/5" />;
  const trophies = Object.keys(p.trophies).length;
  const streak = dayStreak(p.playDays);

  return (
    <div className="grid gap-5">
      {/* the profile header */}
      <section className="relative isolate overflow-hidden rounded-[24px] border border-[var(--line)] p-5 sm:p-8"
        style={{ background: "radial-gradient(70% 140% at 0% 0%, rgb(255 194 26 / 0.16), transparent 60%), radial-gradient(60% 120% at 100% 100%, rgb(124 58 237 / 0.3), transparent 60%), linear-gradient(115deg, #121a2e, #1a1840)" }}>
        <div aria-hidden className="hero-stripes absolute inset-0 -z-10" />
        <div className="relative flex flex-col items-center gap-6 text-center sm:flex-row sm:items-center sm:text-left">
          <div className="relative shrink-0">
            <div className="grid size-32 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#3b4a7a] to-[#1b2540] ring-4 ring-[#ffc21a]/80 shadow-[0_20px_40px_-14px_rgb(0_0_0/0.9)] sm:size-36">
              <Image src={av.src} alt={av.label} width={240} height={240} className="h-[112%] w-[112%] object-contain pt-3" />
            </div>
            <span title="Trophies" className="absolute right-0 bottom-1 grid size-10 place-items-center rounded-full bg-gradient-to-br from-[#ffd43b] to-[#ff7a1a] font-display text-lg font-bold text-[#2a1000] ring-4 ring-[#121a2e]">{trophies}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="kicker text-[#ffc21a]">Player profile</p>
            {edit ? (
              <form
                className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:justify-start"
                onSubmit={(e) => { e.preventDefault(); p.setNickname(name); setEdit(false); toast({ title: "Name saved!", icon: "✏️", tone: "mint" }); }}
              >
                <input autoFocus value={name} maxLength={16} onChange={(e) => setName(e.target.value)} aria-label="Player name" className="h-12 w-60 rounded-xl border border-[#ffc21a]/60 bg-[#0b1120]/70 px-4 font-display text-2xl font-bold outline-none" />
                <button className="btn-y">Save</button>
              </form>
            ) : (
              <h1 className="h-arena mt-2 text-[clamp(32px,5vw,56px)] text-white">{p.nickname}</h1>
            )}
            <p className="mt-2 text-[15px] text-white/65">
              Player since {new Date(p.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })} · <Flame className="inline size-4 text-[#ff8a3d]" /> {streak} day streak
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-x-6 gap-y-3 sm:justify-start">
              <div className="flex items-center gap-2.5"><span className="grid size-10 place-items-center rounded-xl bg-white/[0.07] ring-1 ring-white/10"><CoinIcon size={22} /></span><span><span className="stat-n block">{p.coins.toLocaleString()}</span><span className="stat-l block">Coins</span></span></div>
              <div className="flex items-center gap-2.5"><span className="grid size-10 place-items-center rounded-xl bg-white/[0.07] text-[#ffc21a] ring-1 ring-white/10"><Trophy className="size-5" /></span><span><span className="stat-n block">{trophies}/{TROPHIES.length}</span><span className="stat-l block">Trophies</span></span></div>
              <div className="flex items-center gap-2.5"><span className="grid size-10 place-items-center rounded-xl bg-white/[0.07] text-[#ff8a3d] ring-1 ring-white/10"><Flame className="size-5" /></span><span><span className="stat-n block">{streak}</span><span className="stat-l block">Day streak</span></span></div>
            </div>
            <div className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-start">
              <button onClick={() => { setName(p.nickname); setEdit(true); }} aria-label="Change name" title="Change name" className="btn-y btn-icon"><Pencil className="size-5" /></button>
              <Link href="/rewards" aria-label="Rewards" title="Rewards" className="btn-c btn-icon"><Gift className="size-5" /></Link>
              <Link href="/settings" className="btn-g"><Settings className="size-4" /> Settings</Link>
            </div>
          </div>
        </div>
      </section>

      <AccountCard />

      <nav aria-label="On this page" className="no-scrollbar -mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="tabs">
          <a href="#avatar" className="tab on">Avatar</a>
          <a href="#stats" className="tab">Stats</a>
          <a href="#more" className="tab">More</a>
        </div>
      </nav>

      <section id="avatar" className="panel scroll-mt-24 p-5 sm:p-6">
        <h2 className="sec-title text-white">Pick your avatar</h2>
        <p className="mt-1 text-[13px] font-medium text-white/50">It shows in the menu and on your profile</p>
        <div role="radiogroup" aria-label="Avatar" className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-6">
          {AVATARS.map((a) => (
            <button key={a.id} role="radio" aria-checked={p.avatar === a.id} onClick={() => p.setAvatar(a.id)} className={`flex flex-col items-center rounded-2xl border p-2.5 transition ${p.avatar === a.id ? "border-[#ffc21a] bg-[#ffc21a]/12" : "border-[var(--line)] bg-white/[0.03] hover:bg-white/[0.07]"}`}>
              <Image src={a.src} alt="" width={120} height={120} className="size-16 object-contain drop-shadow-lg" />
              <span className="mt-1 font-display text-xs font-bold">{a.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section id="stats" className="panel scroll-mt-24 p-5 sm:p-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="sec-title text-white">Momo Shuffle stats</h2>
            <p className="mt-1 text-[13px] font-medium text-white/50">Your rounds, finds and levels</p>
          </div>
          <Link href={playHref("momo-shuffle", { mode: st.lastDifficulty })} className="btn-y btn-sm"><Play className="size-4 fill-current" /> Play</Link>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            [Target, "Rounds", st.rounds], [Trophy, "Finds", st.correct], [Timer, "Minutes", Math.round(st.seconds / 60)], [CoinIcon, "Coins won", st.coinsEarned],
          ].map(([I, l, v]) => {
            const Icon = I as typeof Target;
            return (
              <div key={l as string} className="panel-2 p-3.5">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-white/50"><Icon className="size-4" /> {l as string}</p>
                <p className="stat-n mt-2 text-3xl">{(v as number).toLocaleString()}</p>
              </div>
            );
          })}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {(["easy", "medium", "hard"] as const).map((d, i) => (
            <div key={d} className="rounded-2xl border border-[var(--line)] p-4" style={{ background: `linear-gradient(135deg, ${["#2FA866", "#F2B544", "#E8504F"][i]}38, #141c2e 80%)` }}>
              <p className="font-display text-xl font-bold capitalize">{d} <span className="text-sm text-white/45">· {[3, 4, 6][i]} cups</span></p>
              <p className="mt-1 text-white/60">Level <b className="text-white">{st.level[d]}</b> (best {st.maxLevel[d]}) · Streak <b className="text-white">{st.bestStreak[d]}</b></p>
            </div>
          ))}
        </div>
      </section>

      <section id="more" className="panel scroll-mt-24 overflow-hidden">
        <h2 className="sec-title px-5 pt-5 text-white">More</h2>
        <ul className="mt-3 divide-y divide-[rgb(148_163_205/0.1)]">
          {ALL_PAGES.filter((x) => ["/settings", "/rewards", "/characters", "/parents", "/help", "/about"].includes(x.href)).map((x) => (
            <li key={x.href}>
              <Link href={x.href} className="flex items-center gap-3 px-5 py-4 transition hover:bg-white/[0.04]">
                <span className="grid size-10 place-items-center rounded-xl border border-[var(--line)] bg-white/[0.04] text-xl">{x.emoji}</span>
                <span className="flex-1"><span className="block font-display font-bold">{x.label}</span><span className="text-sm text-white/50">{x.desc}</span></span>
                <ChevronRight className="size-5 text-white/40" />
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-[20px] border border-[#ff4d6d]/30 bg-[#ff4d6d]/[0.07] p-5">
        <h2 className="sec-title !text-xl text-white">Start over</h2>
        <p className="mt-1 text-sm text-white/60">Erase coins, levels, trophies and cup skins saved on this device. This can&apos;t be undone.</p>
        {confirm ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => { p.resetProgress(); setConfirm(false); toast({ title: "Progress reset", icon: "🧽" }); }} className="btn-y btn-sm !bg-none !bg-[#ff4d6d] !text-white">Yes, erase everything</button>
            <button onClick={() => setConfirm(false)} className="btn-g btn-sm">Keep my progress</button>
          </div>
        ) : (
          <button onClick={() => setConfirm(true)} className="btn-g btn-sm mt-3"><RotateCcw className="size-4" /> Reset progress</button>
        )}
      </section>
    </div>
  );
}
