"use client";
// The login page: the logo and the sign-in options in the middle of the screen, nothing else. Coming back from Google /
// Facebook goes to ?return= (the game or page the player was on).
import { useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, LogOut } from "lucide-react";
import { AppIcon } from "@/components/brand/Logo";
import { FromBuBird } from "@/components/brand/BuBird";
import { ProviderButtons } from "@/components/account/SignIn";
import { signOut, startAccount, useAccount } from "@/lib/account";

const ERRORS: Record<string, string> = {
  cancelled: "Sign-in was cancelled — pick an option to try again.",
  expired: "That took a little too long. Please try again.",
  failed: "We couldn't sign you in. Please try again.",
  banned: "This account can't sign in. Contact us if you think that's a mistake.",
  unavailable: "That sign-in option isn't available right now.",
};

const safe = (v: string | null) => (v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/login") ? v : "/");

export function LoginClient() {
  const sp = useSearchParams();
  const back = safe(sp.get("return"));
  const error = ERRORS[sp.get("error") ?? ""] ?? null;
  const { status, me, providers } = useAccount();
  useEffect(() => { startAccount(); }, []);

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(40rem 26rem at 50% 18%, rgb(255 122 26 / 0.22), transparent 70%), radial-gradient(46rem 30rem at 70% 90%, rgb(124 58 237 / 0.22), transparent 70%)" }} />
      <div aria-hidden className="login-grid pointer-events-none absolute inset-x-0 bottom-0 h-[42%] opacity-30" />

      <div className="relative w-full max-w-[400px] text-center">
        <Link href="/" aria-label="MOMOBLOBS home" className="mx-auto flex w-max flex-col items-center gap-4">
          <AppIcon size={84} className="login-icon shadow-[0_22px_50px_-14px_rgb(255_90_60/0.8)]" />
          <span>
            <span className="block font-display text-[34px] leading-none font-bold tracking-[0.03em]">
              <span className="bg-gradient-to-b from-[#ffe46b] to-[#ff7a1a] bg-clip-text text-transparent">MOMO</span><span className="text-white">BLOBS</span>
            </span>
            <span className="mt-2 block"><FromBuBird size={11} /></span>
          </span>
        </Link>

        <div className="mt-8 rounded-[24px] border border-white/10 bg-[#0f1729]/80 p-6 text-left shadow-[0_40px_80px_-40px_rgb(0_0_0/0.9)] backdrop-blur-md sm:p-7">
          {status === "in" && me ? (
            <>
              <p className="text-center text-sm font-semibold text-white/55">You&apos;re signed in as</p>
              <div className="mt-3 flex items-center justify-center gap-3">
                <span className="grid size-12 place-items-center overflow-hidden rounded-full bg-gradient-to-b from-[#ff9a3c] to-[#ff3d7f] font-display text-xl font-bold">
                  {me.avatar ? <img src={me.avatar} alt="" referrerPolicy="no-referrer" className="size-full object-cover" /> : me.name.slice(0, 1)}
                </span>
                <span className="min-w-0 text-left">
                  <span className="block truncate font-display text-lg font-bold">{me.name}</span>
                  {me.email && <span className="block truncate text-xs text-white/50">{me.email}</span>}
                </span>
              </div>
              <a href={back} className="btn-y btn-lg mt-6 w-full">Continue <ArrowRight className="size-5" /></a>
              <button onClick={() => void signOut()} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl font-bold text-white/70 transition hover:bg-white/[0.06] hover:text-white"><LogOut className="size-4" /> Sign out</button>
            </>
          ) : (
            <>
              <h1 className="text-center font-display text-[26px] leading-tight font-bold">Sign in</h1>
              <p className="mt-1.5 text-center text-sm text-white/60">Save your scores, coins and progress, climb the leaderboards — and get ready for multiplayer.</p>
              {error && <p role="alert" className="mt-4 rounded-xl border border-[#ff6f91]/30 bg-[#ff6f91]/10 px-3 py-2.5 text-center text-sm font-semibold text-[#ffb3c4]">{error}</p>}
              <div className="mt-5"><ProviderButtons providers={providers} back={back} /></div>
              <div className="my-4 flex items-center gap-3 text-xs font-semibold text-white/35"><span className="h-px flex-1 bg-white/10" />or<span className="h-px flex-1 bg-white/10" /></div>
              <a href={back} className="flex h-12 w-full items-center justify-center rounded-xl border border-white/12 font-bold text-white/85 transition hover:bg-white/[0.06] hover:text-white">Play as guest</a>
            </>
          )}
        </div>
        <p className="mt-5 text-xs leading-relaxed text-white/40">
          Every game is free to play without an account. By signing in you agree to our <a href="/terms" className="underline hover:text-white/70">Terms</a> and <a href="/privacy" className="underline hover:text-white/70">Privacy Policy</a>.
        </p>
      </div>
    </main>
  );
}
