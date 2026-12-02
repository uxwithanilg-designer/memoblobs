-- MOMOBLOBS accounts, scores and blog (Cloudflare D1). Applied by `node scripts/deploy-worker.mjs` before each deploy
-- (`wrangler d1 migrations apply momoblobs --remote`); locally with `--local`.

-- players who signed in (Google, Facebook). Country, region and city come from Cloudflare's network, not from the player.
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  email TEXT,
  email_verified INTEGER NOT NULL DEFAULT 0,
  avatar TEXT,
  provider TEXT NOT NULL,
  country TEXT,
  region TEXT,
  city TEXT,
  timezone TEXT,
  language TEXT,
  device TEXT,
  role TEXT NOT NULL DEFAULT 'player',
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  login_count INTEGER NOT NULL DEFAULT 1,
  plays INTEGER NOT NULL DEFAULT 0,
  play_seconds INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX users_created ON users (created_at);
CREATE INDEX users_seen ON users (last_seen_at);
CREATE INDEX users_country ON users (country);
CREATE INDEX users_email ON users (email);

-- the sign-in accounts linked to a player (one per provider)
CREATE TABLE identities (
  provider TEXT NOT NULL,
  subject TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  email TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (provider, subject)
);
CREATE INDEX identities_user ON identities (user_id);

-- signed-in browsers: id is the SHA-256 of the cookie's token (the token itself is never stored)
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,
  device TEXT,
  country TEXT
);
CREATE INDEX sessions_user ON sessions (user_id);

-- each player's totals and best per game (leaderboards read best_score)
CREATE TABLE game_stats (
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  plays INTEGER NOT NULL DEFAULT 0,
  play_seconds INTEGER NOT NULL DEFAULT 0,
  coins INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  best_score INTEGER,
  best_level INTEGER,
  last_played_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, game)
);
CREATE INDEX game_stats_board ON game_stats (game, best_score DESC);
CREATE INDEX game_stats_recent ON game_stats (last_played_at);

-- every score a signed-in player reported
CREATE TABLE scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  game TEXT NOT NULL,
  score INTEGER NOT NULL,
  level INTEGER,
  mode TEXT,
  won INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX scores_game ON scores (game, score DESC);
CREATE INDEX scores_user ON scores (user_id, created_at DESC);
CREATE INDEX scores_time ON scores (created_at);

-- a copy of the player's saved progress (their browser's game saves), so it follows them to another device
CREATE TABLE saves (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  size INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- blog posts. status 'published' with published_at in the future = scheduled
CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  seo_title TEXT,
  description TEXT,
  focus_keyword TEXT,
  body TEXT NOT NULL DEFAULT '',
  cover_url TEXT,
  cover_alt TEXT,
  category TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  games TEXT NOT NULL DEFAULT '[]',
  faq TEXT NOT NULL DEFAULT '[]',
  canonical TEXT,
  noindex INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',
  author TEXT,
  author_id TEXT,
  words INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  published_at INTEGER
);
CREATE INDEX posts_live ON posts (status, published_at DESC);
CREATE INDEX posts_category ON posts (category);

-- pictures uploaded for the blog (the files are in R2 under blog/)
CREATE TABLE media (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  url TEXT NOT NULL,
  alt TEXT,
  width INTEGER,
  height INTEGER,
  bytes INTEGER,
  type TEXT,
  created_at INTEGER NOT NULL,
  created_by TEXT
);
CREATE INDEX media_time ON media (created_at DESC);
