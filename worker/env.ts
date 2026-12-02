// What the MOMOBLOBS Worker is given by Cloudflare (wrangler.jsonc, and the secrets set in the dashboard).
export interface Env {
  /** the static site (out/) */
  ASSETS: Fetcher;
  /** accounts, scores and blog posts */
  DB: D1Database;
  /** the game-files bucket; blog pictures go under blog/ */
  BUCKET: R2Bucket;

  SITE_URL: string;
  ASSET_BASE: string;
  /** where uploaded blog pictures are served from: the bucket's public domain (default ASSET_BASE); on localhost the
   * Worker's own /media/ (the local bucket has no public address) */
  MEDIA_BASE?: string;

  // secrets (Cloudflare dashboard → Workers → momoblobs → Settings → Variables and Secrets). A missing provider just
  // isn't offered.
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  FACEBOOK_APP_ID?: string;
  FACEBOOK_APP_SECRET?: string;
  /** signs session cookies and sign-in state: a long random string (32+ characters) */
  SESSION_SECRET?: string;
  /** comma-separated emails that may open /admin (signed in with a verified email) */
  ADMIN_EMAILS?: string;
  /** "1" only in .dev.vars: a test sign-in on localhost (never offered on the real site) */
  DEV_LOGIN?: string;
}

export type User = {
  id: string;
  handle: string;
  name: string;
  email: string | null;
  email_verified: number;
  avatar: string | null;
  provider: string;
  country: string | null;
  region: string | null;
  city: string | null;
  timezone: string | null;
  language: string | null;
  device: string | null;
  role: string;
  status: string;
  created_at: number;
  last_seen_at: number;
  login_count: number;
  plays: number;
  play_seconds: number;
  coins: number;
};
