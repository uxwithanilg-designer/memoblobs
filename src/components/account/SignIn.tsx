"use client";
// Sign-in UI shared by the login page, the offer before a game and the profile page: the provider buttons, and the
// offer itself (save your scores and progress — or play as a guest; signing in is never needed to play).
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Trophy, Cloud, Users, X } from "lucide-react";
import { AppIcon } from "@/components/brand/Logo";
import { canSignIn, signInHref, useAccount, type Providers } from "@/lib/account";

function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="size-5 shrink-0" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 38.2 44 33 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

function FacebookF() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="#fff" />
      <path fill="#1877F2" d="M13.4 24v-8.4h2.8l.4-3.3h-3.2v-2.1c0-.9.3-1.6 1.6-1.6h1.7V5.7c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3v2.4H7.2v3.3H10V24z" />
    </svg>
  );
}

/** the sign-in buttons on offer (Google, Facebook; a test button only on localhost) */
export function ProviderButtons({ providers, back, size = "lg" }: { providers: Providers | null; back?: string; size?: "lg" | "md" }) {
  const h = size === "lg" ? "h-[52px] text-[15px]" : "h-11 text-sm";
  const base = `flex w-full items-center justify-center gap-3 rounded-xl px-4 font-bold transition hover:brightness-105 active:scale-[0.98] ${h}`;
  if (!providers) return <div className="grid gap-2.5"><div className={`${base} animate-pulse bg-white/10`} /><div className={`${base} animate-pulse bg-white/5`} /></div>;
  return (
    <div className="grid gap-2.5">
      {providers.google && <a href={signInHref("google", back)} className={`${base} bg-white text-[#1f1f1f] shadow-[0_8px_24px_-12px_rgb(255_255_255/0.5)]`}><GoogleG /> Continue with Google</a>}
      {providers.facebook && <a href={signInHref("facebook", back)} className={`${base} bg-[#1877F2] text-white shadow-[0_8px_24px_-12px_rgb(24_119_242/0.8)]`}><FacebookF /> Continue with Facebook</a>}
      {providers.dev && <a href={signInHref("dev", back)} className={`${base} border border-dashed border-white/25 bg-white/[0.04] text-white/80`}>Test sign-in (this computer only)</a>}
      {!canSignIn(providers) && <p className="text-center text-sm text-white/55">Sign-in isn&apos;t switched on yet — you can still play every game as a guest.</p>}
    </div>
  );
}

// ---------- the offer before a game

const SNOOZE = "momoblobs:signin-snooze";
const OFFERED = "momoblobs:signin-offered";
const today = () => new Date().toISOString().slice(0, 10);

/** offer sign-in now? (signed out, sign-in on, not snoozed today, not just offered for this game) */
export function shouldOffer(slug: string): boolean {
  const { status, providers } = useAccount.getState();
  if (status !== "out" || !canSignIn(providers)) return false;
  try {
    if (localStorage.getItem(SNOOZE) === today()) return false;
    const o = JSON.parse(sessionStorage.getItem(OFFERED) ?? "null") as { slug: string; at: number } | null;
    if (o && o.slug === slug && Date.now() - o.at < 3 * 60_000) return false;
  } catch { /* no storage: offer */ }
  return true;
}

export function markOffered(slug: string) {
  try { sessionStorage.setItem(OFFERED, JSON.stringify({ slug, at: Date.now() })); } catch { /* fine */ }
}

export function SignInOffer({ open, title, back, onGuest }: { open: boolean; title?: string; back?: string; onGuest: () => void }) {
  const providers = useAccount((s) => s.providers);
  const [snooze, setSnooze] = useState(false);
  const guest = () => {
    if (snooze) { try { localStorage.setItem(SNOOZE, today()); } catch { /* fine */ } }
    onGuest();
  };
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-[#050912]/75 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          role="dialog" aria-modal="true" aria-labelledby="signin-offer-title" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); guest(); } }}>
          <motion.div initial={{ y: 24, scale: 0.96, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="relative w-full max-w-[420px] overflow-hidden rounded-[24px] border border-white/10 bg-[#0f1729] p-6 text-white shadow-[0_40px_80px_-30px_rgb(0_0_0/0.9)] sm:p-7">
            <span className="pointer-events-none absolute -top-24 left-1/2 size-56 -translate-x-1/2 rounded-full bg-[#ff7a1a]/25 blur-3xl" />
            <button onClick={guest} aria-label="Close" className="absolute top-3 right-3 grid size-9 place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"><X className="size-5" /></button>
            <div className="relative flex flex-col items-center text-center">
              <AppIcon size={58} className="shadow-[0_12px_30px_-8px_rgb(255_90_60/0.7)]" />
              <h2 id="signin-offer-title" className="mt-4 font-display text-2xl leading-tight font-bold">Save your scores{title ? ` in ${title}` : ""}</h2>
              <p className="mt-1.5 text-sm text-white/60">Sign in to keep your best scores and coins with you on every device.</p>
              <ul className="mt-4 grid w-full gap-2 text-left text-[13px] text-white/75">
                <li className="flex items-center gap-2.5"><Trophy className="size-4 text-[#ffc21a]" /> Climb the leaderboards with your best scores</li>
                <li className="flex items-center gap-2.5"><Cloud className="size-4 text-[#2fb2ff]" /> Your plays, coins and records saved to your account</li>
                <li className="flex items-center gap-2.5"><Users className="size-4 text-[#ff6f91]" /> Ready for multiplayer games, coming soon</li>
              </ul>
            </div>
            <div className="relative mt-5"><ProviderButtons providers={providers} back={back} /></div>
            <button onClick={guest} className="relative mt-3 h-11 w-full rounded-xl font-bold text-white/80 transition hover:bg-white/[0.06] hover:text-white">Play as guest</button>
            <label className="relative mt-2 flex cursor-pointer items-center justify-center gap-2 text-xs text-white/45">
              <input type="checkbox" checked={snooze} onChange={(e) => setSnooze(e.target.checked)} className="accent-[#ff9a1f]" /> Don&apos;t ask again today
            </label>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
