// The admin dashboard's helpers: calling /api/admin, moving between its pages, and formatting numbers, times and durations.

/** the dashboard's pages live in the address's #hash: go("players/u_123") */
export const go = (to: string) => { window.location.hash = `/${to}`; };

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const r = await fetch(`/api/admin${path}`, {
    credentials: "same-origin",
    cache: "no-store",
    ...rest,
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
  });
  if (!r.ok) {
    let msg = `Request failed (${r.status})`;
    try { msg = ((await r.json()) as { error?: string }).error ?? msg; } catch { /* not JSON */ }
    throw new ApiError(r.status, msg);
  }
  return (await r.json()) as T;
}

export const num = (n: number | null | undefined) => (n ?? 0).toLocaleString("en-US");
export const compact = (n: number | null | undefined) => Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n ?? 0);

export function duration(secs: number | null | undefined): string {
  const s = secs ?? 0;
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 48 ? `${h}h ${m % 60}m` : `${Math.floor(h / 24)}d ${h % 24}h`;
}

export function ago(t: number | null | undefined): string {
  if (!t) return "—";
  const d = Math.floor(Date.now() / 1000) - t;
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  if (d < 86400 * 30) return `${Math.floor(d / 86400)} d ago`;
  return day(t);
}

export const day = (t: number | null | undefined) => (t ? new Date(t * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const dateTime = (t: number | null | undefined) => (t ? new Date(t * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

/** a game's title from its slug, when the catalog isn't loaded: "voxel-vanguard" → "Voxel Vanguard" */
export const titleOf = (slug: string, titles?: Map<string, string>) => titles?.get(slug) ?? slug.split("-").map((w) => w[0]?.toUpperCase() + w.slice(1)).join(" ");

export type AdminUser = {
  id: string; handle: string; name: string; email: string | null; email_verified: number; avatar: string | null; provider: string;
  country: string | null; region: string | null; city: string | null; timezone: string | null; language: string | null; device: string | null;
  role: string; status: string; created_at: number; last_seen_at: number; login_count: number; plays: number; play_seconds: number; coins: number;
};

export type Post = {
  id: string; slug: string; title: string; seo_title: string | null; description: string | null; focus_keyword: string | null; body: string;
  cover_url: string | null; cover_alt: string | null; category: string | null; tags: string; games: string; faq: string; canonical: string | null;
  noindex: number; status: string; author: string | null; words: number; created_at: number; updated_at: number; published_at: number | null;
};

export type Media = { id: string; key: string; url: string; alt: string | null; width: number | null; height: number | null; bytes: number | null; type: string | null; created_at: number };

/** a picture for the blog: resized (at most 1920 px wide) and turned into WebP in the browser, then sent to R2 */
export async function uploadPicture(file: File, alt = ""): Promise<Media> {
  let body: Blob = file;
  let type = file.type;
  let width = 0, height = 0;
  if (file.type !== "image/gif") {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1920 / bmp.width);
    width = Math.round(bmp.width * scale);
    height = Math.round(bmp.height * scale);
    const c = document.createElement("canvas");
    c.width = width; c.height = height;
    c.getContext("2d")!.drawImage(bmp, 0, 0, width, height);
    const webp = await new Promise<Blob | null>((res) => c.toBlob(res, "image/webp", 0.86));
    if (webp && webp.type === "image/webp") { body = webp; type = "image/webp"; }
  }
  const r = await api<{ media: Media }>("/media", {
    method: "POST",
    body,
    headers: { "content-type": type, "x-file-name": encodeURIComponent(file.name), "x-alt": encodeURIComponent(alt), "x-width": String(width), "x-height": String(height) },
  });
  return r.media;
}
