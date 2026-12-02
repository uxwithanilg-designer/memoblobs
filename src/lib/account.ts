// Player accounts in the browser: who is signed in, which sign-in buttons exist, and the game events (plays, play time,
// coins, scores) sent to the Worker for signed-in players. Signing in is optional: every game plays the same without it.
//
// Cheap by design: a signed-out visitor never calls the Worker for "who am I" (the readable mb_in cookie says whether to
// ask), the sign-in buttons are cached for a few hours, and events go out in batches (every 20 s, and when the page is
// hidden or closed).
import { create } from "zustand";

export type Me = {
  id: string; handle: string; name: string; avatar: string | null; email: string | null; country: string | null;
  provider: string; joined: number; coins: number; plays: number; admin: boolean;
};
export type Providers = { google: boolean; facebook: boolean; dev: boolean };
export type GameEvent =
  | { t: "start"; g: string }
  | { t: "play"; g: string; s: number }
  | { t: "coins"; g?: string; n: number }
  | { t: "score"; g: string; score: number; level?: number; mode?: string; won?: boolean };

type AccountState = {
  /** unknown until checked; "out" also when accounts aren't switched on for the site */
  status: "unknown" | "in" | "out";
  me: Me | null;
  /** the sign-in buttons on offer; null until known; all false when accounts aren't switched on */
  providers: Providers | null;
};

export const useAccount = create<AccountState>(() => ({ status: "unknown", me: null, providers: null }));

const PROV_KEY = "momoblobs:auth-providers";
const ME_KEY = "momoblobs:me";
const hinted = () => typeof document !== "undefined" && /(?:^|;\s*)mb_in=1(?:;|$)/.test(document.cookie);

/** any sign-in button to show? */
export const canSignIn = (p: Providers | null) => Boolean(p && (p.google || p.facebook || p.dev));

let started = false;
/** check once per page: called by the site frame, the player and the login page */
export function startAccount() {
  if (started || typeof window === "undefined") return;
  started = true;
  void loadProviders();
  if (!hinted()) { useAccount.setState({ status: "out", me: null }); return; }
  try {
    const cached = JSON.parse(sessionStorage.getItem(ME_KEY) ?? "null") as { at: number; me: Me } | null;
    if (cached && Date.now() - cached.at < 5 * 60_000) { useAccount.setState({ status: "in", me: cached.me }); return; }
  } catch { /* no session storage */ }
  void refreshMe();
}

export async function refreshMe(): Promise<Me | null> {
  try {
    const r = await fetch("/api/me", { credentials: "same-origin", cache: "no-store" });
    if (r.ok) {
      const { user } = (await r.json()) as { user: Me };
      useAccount.setState({ status: "in", me: user });
      try { sessionStorage.setItem(ME_KEY, JSON.stringify({ at: Date.now(), me: user })); } catch { /* fine */ }
      return user;
    }
  } catch { /* offline */ }
  useAccount.setState({ status: "out", me: null });
  try { sessionStorage.removeItem(ME_KEY); } catch { /* fine */ }
  return null;
}

async function loadProviders() {
  try {
    const cached = JSON.parse(localStorage.getItem(PROV_KEY) ?? "null") as { at: number; p: Providers } | null;
    if (cached && Date.now() - cached.at < 6 * 3600_000) { useAccount.setState({ providers: cached.p }); return; }
  } catch { /* no storage */ }
  let p: Providers = { google: false, facebook: false, dev: false };
  try {
    const r = await fetch("/api/providers");
    // the static site alone (accounts not switched on yet) answers 404: no sign-in anywhere
    if (r.ok && (r.headers.get("content-type") ?? "").includes("json")) p = (await r.json()) as Providers;
  } catch { /* offline: no buttons this time */ }
  useAccount.setState({ providers: p });
  try { localStorage.setItem(PROV_KEY, JSON.stringify({ at: Date.now(), p })); } catch { /* fine */ }
}

/** where a sign-in button goes: the provider, then back to this page (or `back`) */
export function signInHref(provider: keyof Providers, back?: string): string {
  const here = back ?? (typeof window !== "undefined" ? window.location.pathname + window.location.search : "/");
  return `/auth/${provider}?return=${encodeURIComponent(here)}`;
}

/** the login page, coming back here afterwards */
export function loginHref(back?: string): string {
  const here = back ?? (typeof window !== "undefined" ? window.location.pathname + window.location.search : "/");
  return `/login?return=${encodeURIComponent(here)}`;
}

export async function signOut() {
  flushEvents();
  try { await fetch("/auth/logout", { method: "POST", credentials: "same-origin" }); } catch { /* the cookie is cleared below anyway */ }
  try { sessionStorage.removeItem(ME_KEY); } catch { /* fine */ }
  useAccount.setState({ status: "out", me: null });
}

export async function renameMe(name: string): Promise<boolean> {
  const r = await fetch("/api/me", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
  if (!r.ok) return false;
  const { user } = (await r.json()) as { user: Me };
  useAccount.setState({ me: user });
  try { sessionStorage.setItem(ME_KEY, JSON.stringify({ at: Date.now(), me: user })); } catch { /* fine */ }
  return true;
}

export async function deleteAccount(): Promise<boolean> {
  const r = await fetch("/api/me", { method: "DELETE" });
  if (!r.ok) return false;
  try { sessionStorage.removeItem(ME_KEY); } catch { /* fine */ }
  useAccount.setState({ status: "out", me: null });
  return true;
}

// ---------- game events (signed-in players only)

const queue: GameEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let current: string | null = null;
let wired = false;

/** the game being played right now (set by the player), so coins earned can be counted per game */
export function setCurrentGame(slug: string | null) { current = slug; }
export const currentGame = () => current;

export function reportEvent(e: GameEvent) {
  if (useAccount.getState().status !== "in") return;
  queue.push(e);
  if (!wired && typeof window !== "undefined") {
    wired = true;
    window.addEventListener("pagehide", () => flushEvents(true));
    document.addEventListener("visibilitychange", () => { if (document.hidden) flushEvents(true); });
  }
  if (queue.length >= 60) flushEvents();
  else if (!timer) timer = setTimeout(() => flushEvents(), 20_000);
}

/** a game's score (the player and the shared stores call this; any game can too) */
export function reportScore(game: string, score: number, o: { level?: number; mode?: string; won?: boolean } = {}) {
  if (!Number.isFinite(score)) return;
  reportEvent({ t: "score", g: game, score: Math.max(0, Math.round(score)), ...o });
}

export function flushEvents(leaving = false) {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length) return;
  const body = JSON.stringify({ events: queue.splice(0, 200) });
  // text/plain keeps the beacon a simple request; the Worker reads the body as JSON either way
  if (leaving && navigator.sendBeacon?.("/api/events", new Blob([body], { type: "text/plain;charset=UTF-8" }))) return;
  void fetch("/api/events", { method: "POST", headers: { "content-type": "application/json" }, body, keepalive: true, credentials: "same-origin" }).catch(() => {});
}
