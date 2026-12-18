// The game lists server-built pages show (home rows, top picks, new games, categories, "play next"), as game cards.
// Server code only: it reads the full src/lib/games.ts. Browser code gets the same lists from /data/catalog.json
// (src/lib/catalog-data.ts), which scripts/gen-game-index.mjs writes from these.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { GAMES, LIVE_GAMES, type Game } from "./games";
import type { Category } from "./categories";
import { is3D } from "./catalog";
import { CARD_KEYS, type GameCard } from "./game-types";

/** hand-picked order for "Top picks" and the default sort (best and biggest first) */
const PICKS = [
  "orbi-gp", "rollo-rush", "momo-jelly-jam", "kiko-jungle-quest", "momo-escape", "momo-dash", "nitro-rush", "blob-brigade", "sky-roll", "momo-boing", "momo-shuffle", "drift-kings", "moto-rush",
  "highway-heat", "whack-a-gloop", "fish-watch", "turbo-dash", "maze-munch", "spot-the-sneak", "memory-bridge", "count-fast",
];
const listed = new Map(GAMES.map((g, i) => [g.slug, i]));
const rank = (g: Game) => { const i = PICKS.indexOf(g.slug); return i < 0 ? PICKS.length + (listed.get(g.slug) ?? 0) : i; };
const newestFirst = [...LIVE_GAMES].sort((a, b) => (b.released ?? "").localeCompare(a.released ?? "") || rank(a) - rank(b));
const NEW_DAY = newestFirst[0]?.released;
/** NEW badge: everything from the latest release day */
export const isNewGame = (g: { released?: string }) => !!NEW_DAY && g.released === NEW_DAY;

/** a game as a card: only what tiles, rows and search need (keeps pages and the browser's list small) */
export function toCard(g: Game): GameCard {
  const card = {} as Record<string, unknown>;
  for (const k of CARD_KEYS) if (g[k] !== undefined) card[k] = g[k];
  if (isNewGame(g)) card.isNew = true;
  if (hasPreview(g.slug)) card.preview = true;
  return card as GameCard;
}
/**
 * a gameplay clip for the card (scripts/art/record_previews.py). GitHub Actions checks out the code without the game
 * files (.github/workflows/deploy.yml), so the clips git has count as well as the ones on disk (new, not yet committed).
 */
let clips: Set<string> | null = null;
function hasPreview(slug: string) {
  if (!clips) {
    clips = new Set();
    const r = spawnSync("git", ["ls-tree", "-r", "--name-only", "HEAD", "--", "public/games"], { encoding: "utf8", maxBuffer: 1 << 26 });
    if (r.status === 0) for (const p of r.stdout.split("\n")) { const m = /^public\/games\/([^/]+)\/preview\.mp4$/.exec(p.trim()); if (m) clips.add(m[1]); }
  }
  return clips.has(slug) || existsSync(join(process.cwd(), "public", "games", slug, "preview.mp4"));
}

export const ALL_PLAYABLE: GameCard[] = [...LIVE_GAMES].sort((a, b) => rank(a) - rank(b)).map(toCard);
export const TOP_PICKS = ALL_PLAYABLE.slice(0, 12);
export const NEW_GAMES: GameCard[] = newestFirst.map(toCard);
export const GAMES_3D = ALL_PLAYABLE.filter(is3D);
/**
 * The home hero slider: a fixed set of 3D games the owner picked, in this order. A new game doesn't push into it (it
 * shows in the New games row); change this list by hand to change the hero.
 */
export const HERO_SLUGS = [
  "thunderback", "brinefire-corsairs", "umbra-legion", "afterglow-drive", "boulevard-blitz", "vaultstrike", "grinjack-chase", "route-rumble", "ribbon-rush", "sunfang-run", "hushwater", "flarepoint-heroes", "coilfeast", "blockbound", "ashkeep", "afterhum", "hollowmere-grand", "lanternlost", "cliffhanger-coach", "tankjack-city", "valet-vendetta", "featherbolt-wars", "gloamwick-manor", "skydart-flight", "siren-strike", "wishwater-isles", "rustbowl-derby", "pulsewing-gp", "codefall-racer", "emberwood-nights", "finleys-reef-rescue", "sinkhole-havoc", "moonblade-ninja", "blockshot-rivals", "stormblade-royale", "cubeland-commando", "stickman-cube-hunter", "stickman-neonstrike", "throttle-isles", "last-block-standing", "horde-breakers", "skybrawl-aces", "jetstorm-squadron", "getaway-gunner", "blockfire-raiders", "runaway-toy-express", "voxel-vanguard", "cube-clash", "treasure-smash", "wake-racers", "sky-roll", "highway-heat",
  "blockstorm", "crumble-crew", "obby-bike-blaster", "nitro-rush",
];
/** the hero: the owner's picks in their order — 3D games and, when the owner adds one, 2D games too */
export const HERO_GAMES: GameCard[] = HERO_SLUGS.map((s) => ALL_PLAYABLE.find((g) => g.slug === s)).filter((g): g is GameCard => !!g);
/** a category's games: the latest release first (a new game is seen at once, not at the end of its row), then the usual order */
export const newFirst = <T extends { isNew?: boolean }>(l: T[]) => [...l.filter((g) => g.isNew), ...l.filter((g) => !g.isNew)];
export const inCategory = (c: Category) => newFirst(ALL_PLAYABLE.filter((g) => g.category === c));

/** "Play next" picks for a game: same category first, then the top picks */
export function similarTo(g: { slug: string; category: string }, n = 12) {
  const same = ALL_PLAYABLE.filter((x) => x.slug !== g.slug && x.category === g.category);
  const rest = ALL_PLAYABLE.filter((x) => x.slug !== g.slug && x.category !== g.category);
  return [...same, ...rest].slice(0, n);
}
