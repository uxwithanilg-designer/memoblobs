# Accounts, scores, admin dashboard and blog

MOMOBLOBS stays a static site. A small Worker script (`worker/`) answers only a few paths, set in `wrangler.jsonc` →
`assets.run_worker_first`:

- `/auth/*` — sign-in;
- `/api/*` — accounts, scores, saves, admin;
- `/blog`, `/blog/*`, `/blog-sitemap.xml` — the blog.

Every other request is a static file, served free without the script. Data lives in a D1 database (`momoblobs`).
Blog pictures go to the R2 bucket under `blog/`, served from `assets.momoblobs.com`.

Signing in is **optional**: every game plays the same without an account.

## One-time setup (the owner does this; never put these values in the code or in chat)

### 1. Cloudflare: the database

1. Go to **Cloudflare dashboard → Storage & Databases → D1 → Create database**.
2. Name it `momoblobs` (location: automatic).
3. Copy its **Database ID** into `wrangler.jsonc` → `d1_databases[0].database_id`, replacing `SET-ME-D1-DATABASE-ID`.
   The ID is not a secret.

Until that ID is in, `npm run deploy` publishes the static site alone, as before, so game deploys never wait on this.

### 2. Cloudflare: the deploy token

1. Go to **My Profile → API Tokens**, find the token saved in GitHub as `CLOUDFLARE_API_TOKEN`, and choose **Edit**.
2. Add the permission **Account · D1 · Edit**, so each deploy can apply new database migrations.

### 3. Google sign-in (Gmail)

1. Go to **Google Cloud Console → APIs & Services → OAuth consent screen** and set up:
   - **User type:** External;
   - **App name:** MOMOBLOBS, the logo, and a support email;
   - **App domain:** `https://momoblobs.com`, `https://momoblobs.com/privacy` and `https://momoblobs.com/terms`;
   - **Scopes:** `openid`, `email`, `profile`.

   Then publish the app (status "In production").
2. Go to **Credentials → Create credentials → OAuth client ID** and set:
   - **Type:** Web application;
   - **Authorized JavaScript origin:** `https://momoblobs.com`;
   - **Authorized redirect URI:** `https://momoblobs.com/auth/google/callback`.

   Keep the **Client ID** and **Client secret** for step 5.

### 4. Facebook sign-in (optional)

Instagram has no sign-in for ordinary users any more: since December 2024 its login works only for business and creator
accounts. Facebook Login covers Meta accounts.

1. Go to **developers.facebook.com → My Apps → Create app**, choose type **Consumer**, and add **Facebook Login**.
2. In **Facebook Login → Settings**, set:
   - **Valid OAuth Redirect URI:** `https://momoblobs.com/auth/facebook/callback`;
   - **Client OAuth login:** on;
   - **Web OAuth login:** on.
3. In **App settings → Basic**, fill in:
   - **Privacy policy URL:** `https://momoblobs.com/privacy`;
   - **Terms URL:** `https://momoblobs.com/terms`;
   - **User data deletion:** choose "Data deletion instructions URL" and enter `https://momoblobs.com/privacy#accounts`;
   - the app icon and a category.
4. Switch the app to **Live**.

   Keep the **App ID** and **App secret** for step 5.

A provider without its secrets just isn't offered on the site.

### 5. The Worker's secrets

Go to **Cloudflare dashboard → Workers & Pages → momoblobs → Settings → Variables and Secrets**. Add each as type
**Secret**:

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | from step 3 |
| `GOOGLE_CLIENT_SECRET` | from step 3 |
| `FACEBOOK_APP_ID` | from step 4 |
| `FACEBOOK_APP_SECRET` | from step 4 |
| `SESSION_SECRET` | a long random string (40+ characters), e.g. from a password manager's generator |
| `ADMIN_EMAILS` | the Google/Facebook email(s) that may open `/admin`, comma separated |

Secrets stay in Cloudflare across deploys. After the next deploy:

- `/login` shows the buttons;
- the owner signs in with an `ADMIN_EMAILS` account and opens `/admin`.

## What's where

| Part | Files |
|---|---|
| Worker entry, routing | `worker/index.ts` |
| Sign-in (Google, Facebook, local test), sessions | `worker/auth.ts` |
| Player API: `/api/me`, `/api/events`, `/api/leaderboard`, `/api/save`, `/api/token` | `worker/api.ts` |
| Admin API: overview, players, CSV, posts, picture upload | `worker/admin.ts` |
| Blog pages, RSS, sitemap (fills the static shells `/blog` and `/blog-post`) | `worker/blog.ts` |
| Database tables | `migrations/*.sql` (applied by `scripts/deploy-worker.mjs`) |
| Blog Markdown (shared by the Worker and the editor preview) | `src/lib/blog-md.ts` |
| Account state, sign-in links, game events in the browser | `src/lib/account.ts` |
| Login page, admin dashboard | `src/app/(arena)/login`, `src/app/(arena)/admin`, `src/components/admin/*` |
| Sign-in offer before a game, provider buttons | `src/components/account/SignIn.tsx` |

## How scores reach the database

For signed-in players only, events are batched in the browser (`src/lib/account.ts`) and sent to `POST /api/events`
every 20 s and when the page is hidden. These are reported for every game, with no per-game code:

- **round starts and play time:** from the player (`GamePlayer`);
- **coins earned:** `useProfile().earnCoins`;
- **arcade scores:** `arcadeClear`;
- **Momo Shuffle rounds:** `recordRound`.

A game reports its own score with:

```ts
usePlayer().reportScore(score, { level, mode, won })
```

The best score per game is the leaderboard (`GET /api/leaderboard?game=<slug>`).

## Rules for changes

- **Blog links:** link to the blog with a plain `<a href="/blog">` (or `/blog/<slug>`), never `next/link`. The in-app
  router only has the empty shells.
- **Database changes:** a new table or column goes in a **new** migration file
  (`migrations/0002_….sql`). Never edit a migration that has already run.
- **Secrets:** secrets go only in the Cloudflare dashboard. `.dev.vars` (local, not committed) is for `wrangler dev`.
- **Free plan:** keep the Worker cheap.
  - Signed-out visitors don't call it for "who am I" (the `mb_in` cookie says whether to ask).
  - Events are batched.
  - Static pages never run it.
- **Multiplayer:** a game server (e.g. a Durable Object) checks the player with the pass from `GET /api/token`, an HS256
  JWT signed with `SESSION_SECRET`, audience `momoblobs-play`, valid 15 minutes.

## Trying it locally

```powershell
npm run build:static
```

```powershell
npm run dev:worker
```

Then open http://localhost:8787. The first run writes `.dev.vars`, which:

- turns on a **Test sign-in** button (localhost only, never on the real site);
- makes `admin@example.test` an admin.

The database and bucket are local copies in `.wrangler/`.
