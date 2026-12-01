// Spades Night — the club ladder: 12 clubs × 100 named tables (1200), then endless remix tables. Each table is a full
// match with a named partner and two named opponents at a level, a mode, a target and a bonus mission. It starts
// gentle (Easy opponents, classic Partners to 300) and ramps slowly: Medium players from the 2nd club, the
// variants (Whiz, Mirror, Suicide, Solo) from the 3rd, Hard opponents from the 5th, longer matches (500, 1000) later.
import { rng } from "./cards";
import type { Level } from "./ai";
import { DEFAULT_RULES, type Mode, type Rules } from "./rules";

export interface Player { id: string; name: string; initials: string; color: string }
export interface Club { id: string; name: string; felt: [string, string]; accent: string; music: string }
export type MissionId = "nil" | "noset" | "margin" | "nobags" | "setthem" | "quick" | "exact";
export interface Mission { id: MissionId; text: string; coins: number }
export interface TableDef { n: number; name: string; club: Club; partner: Player; opps: [Player, Player, Player?]; level: Level; partnerLevel: Level; rules: Rules; mission: Mission; coins: number; remix: boolean }

const P = (id: string, name: string, color: string): Player => ({ id, name, initials: name.split(" ").map((w) => w[0]).join("").slice(0, 2), color });
export const PLAYERS: Player[] = [
  P("dana", "Dana Brooks", "#c0392b"), P("omar", "Omar Haddad", "#2e86de"), P("lucia", "Lucia Ferri", "#8e44ad"), P("kwame", "Kwame Mensah", "#16a085"),
  P("ruth", "Ruth Calder", "#d35400"), P("sam", "Sam Ortega", "#2c3e50"), P("ivy", "Ivy Chen", "#e84393"), P("felix", "Felix Grant", "#27ae60"),
  P("nadia", "Nadia Petrova", "#6c5ce7"), P("theo", "Theo Laurent", "#e17055"), P("asha", "Asha Rao", "#00a8a8"), P("max", "Max Becker", "#636e72"),
  P("zara", "Zara Okoye", "#b33771"), P("leo", "Leo Moreau", "#3b5998"), P("mina", "Mina Park", "#f39c12"), P("jonas", "Jonas Berg", "#1e3799"),
  P("carmen", "Carmen Vidal", "#c44569"), P("eli", "Eli Novak", "#079992"), P("grace", "Grace Wu", "#a55eea"), P("victor", "Victor Hale", "#2d3436"),
];
export const PARTNER_DEFAULT = PLAYERS[1];

export const CLUBS: Club[] = [
  { id: "corner", name: "Corner Table", felt: ["#7a1f2b", "#3d0b14"], accent: "#f0b48a", music: "soul" },
  { id: "porch", name: "Back Porch", felt: ["#5c3a21", "#2c1a0d"], accent: "#ffd29a", music: "porch" },
  { id: "jukebox", name: "Jukebox Hall", felt: ["#1f3f6e", "#0d1f3c"], accent: "#9fd0ff", music: "groove" },
  { id: "velvet", name: "Velvet Booth", felt: ["#5e1d4f", "#2e0b26"], accent: "#ffb3e2", music: "motown" },
  { id: "rooftop", name: "Rooftop Lights", felt: ["#1d4d4a", "#0b2523"], accent: "#9ff0dd", music: "highlife" },
  { id: "parlor", name: "Brass Parlor", felt: ["#6b4a14", "#33220a"], accent: "#ffd98a", music: "organ" },
  { id: "harbor", name: "Harbor Club", felt: ["#203a5a", "#0e1c2e"], accent: "#a9d6ff", music: "acid" },
  { id: "ember", name: "Ember Room", felt: ["#7a2e12", "#3a1307"], accent: "#ffbf8f", music: "soul" },
  { id: "midnight", name: "Midnight Lounge", felt: ["#26264f", "#111127"], accent: "#c9c3ff", music: "groove" },
  { id: "garden", name: "Garden Terrace", felt: ["#2c4a24", "#14230f"], accent: "#cff0a0", music: "highlife" },
  { id: "crown", name: "Crown Room", felt: ["#3a1020", "#17060c"], accent: "#ffd27a", music: "motown" },
  { id: "aces", name: "Hall of Aces", felt: ["#1c1c22", "#0a0a0d"], accent: "#f2d38a", music: "acid" },
];
export const PER_CLUB = 100;
export const DESIGNED = CLUBS.length * PER_CLUB;

const MISSIONS: Record<MissionId, Omit<Mission, "id">> = {
  nil: { text: "Make a Nil (or Blind Nil)", coins: 40 },
  noset: { text: "Never get set", coins: 30 },
  margin: { text: "Win by 150 points or more", coins: 35 },
  nobags: { text: "Never take a bag penalty", coins: 25 },
  setthem: { text: "Set the other team at least once", coins: 30 },
  quick: { text: "Win in 8 hands or fewer", coins: 35 },
  exact: { text: "Make your contract exactly (no bags) twice", coins: 30 },
};
export const missionOf = (id: MissionId): Mission => ({ id, ...MISSIONS[id] });
const ADJ = ["Ace", "Midnight", "Lucky", "Smooth", "Silver", "Velvet", "Brass", "Golden", "Quiet", "Bold", "Cool", "Neon", "Royal", "Low", "High", "Easy", "Sharp", "Steady", "Copper", "Blue"];
const NOUN = ["Trick", "Bid", "Book", "Trump", "Lead", "Spade", "Deal", "Groove", "Hand", "Run", "Table", "Partner", "Shuffle", "Break", "Count", "Set", "Signal", "Card", "Call", "Draw", "Stack", "Turn", "Round", "Riff", "Chord", "Beat", "Tune", "Move", "Play", "Finesse", "Cut", "Raise", "Ruff", "Bag", "Nil", "Point", "Win", "Note", "Step", "Swing", "Twist", "Echo", "Glow", "Spark", "Rush", "Line", "Edge", "Crown", "Ladder", "Lane", "Lamp", "Pulse", "Stride", "Vibe", "Wave", "Shine", "Cue", "Ring", "Charm", "Hook"];

const LV: Level[] = ["easy", "medium", "hard"];
export function tableOf(n: number): TableDef {
  const remix = n > DESIGNED;
  const r = rng(n * 48271 + 3);
  const ci = remix ? Math.floor(r() * CLUBS.length) : Math.floor((n - 1) / PER_CLUB);
  const i = ((n - 1) % PER_CLUB) + 1;
  const C = remix ? 12 : ci + 1;
  const showdown = i % 10 === 0;
  let lv = C === 1 ? (showdown && i >= 50 ? 1 : 0) : C <= 2 ? (i % 2 ? 0 : 1) : C <= 4 ? (showdown ? 2 : 1) : C <= 6 ? (i % 3 === 0 ? 1 : 2) : 2;
  if (remix) lv = 2;
  let mode: Mode = "partners";
  if (C >= 3) {
    const pool: Mode[] = ["partners", "partners", "whiz", "partners", "mirror", "partners", "suicide", "partners", "solo"];
    mode = remix ? pool[Math.floor(r() * pool.length)] : pool[(i + ci) % pool.length];
    if (showdown) mode = "partners";
  }
  let target: Rules["target"] = C === 1 ? 300 : 500;
  if (showdown && C >= 6) target = 1000;
  if (mode === "solo") target = 300;
  const rules: Rules = { ...DEFAULT_RULES, mode, target, twoClubs: C >= 4 && i % 7 === 0, tenFor200: C >= 5 && i % 9 === 0 };
  const pick = (k: number) => PLAYERS[(n * 7 + k * 5 + ci * 3) % PLAYERS.length];
  const partner = PLAYERS[(ci * 2 + Math.floor(i / 25)) % PLAYERS.length];
  const opps: [Player, Player, Player?] = [pick(1), pick(2)];
  if (opps[0].id === partner.id) opps[0] = PLAYERS[(PLAYERS.indexOf(partner) + 3) % PLAYERS.length];
  if (opps[1].id === partner.id || opps[1].id === opps[0].id) opps[1] = PLAYERS[(PLAYERS.indexOf(opps[0]) + 5) % PLAYERS.length];
  const ids: MissionId[] = mode === "mirror" || mode === "whiz" ? ["noset", "margin", "nobags", "setthem", "quick", "exact"] : ["nil", "noset", "margin", "nobags", "setthem", "quick", "exact"];
  const mission = missionOf(ids[Math.floor(r() * ids.length)]);
  const k = ((n - 1) * 7919) % (ADJ.length * NOUN.length);
  const name = showdown ? `${CLUBS[ci].name} Showdown` : `${ADJ[k % ADJ.length]} ${NOUN[Math.floor(k / ADJ.length) % NOUN.length]}`;
  const coins = Math.round((30 + 15 * lv + (target - 300) / 20) * (showdown ? 1.5 : 1));
  return { n, name: remix ? `Remix · ${name}` : name, club: CLUBS[ci], partner, opps, level: LV[lv], partnerLevel: LV[Math.max(1, lv)], rules, mission, coins, remix };
}
