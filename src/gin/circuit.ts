// Gin Rummy Lounge — the circuit: 12 lounges × 100 named tables (1200), then endless remix tables. Every table is a
// full match against a named opponent with its own level, mode, target and a bonus mission; every 10th table is the
// lounge host's Showdown. It starts gentle (Easy, Classic, to 100) and ramps slowly: Oklahoma joins in the 2nd lounge,
// Straight Gin in the 3rd, Hollywood in the 4th; Medium players take over from the 2nd lounge and Hard from the 5th,
// with longer matches (150 / 250, Hollywood) at the Showdowns.
import { rng } from "./cards";
import type { Level } from "./ai";
import { DEFAULT_RULES, type Mode, type Rules } from "./rules";

export interface Opponent { id: string; name: string; initials: string; color: string; style: string }
export interface Lounge { id: string; name: string; blurb: string; felt: [string, string]; rail: string; accent: string; host: string; regulars: string[]; music: string }
export type MissionId = "gin" | "undercut" | "clean" | "streak3" | "low" | "margin" | "shutout" | "quick" | "twogins" | "bigwin";
export interface Mission { id: MissionId; text: string; coins: number }
export interface TableDef {
  n: number;
  name: string;
  lounge: Lounge;
  opponent: Opponent;
  level: Level;
  rules: Rules;
  showdown: boolean;
  remix: boolean;
  mission: Mission;
  coins: number;
}

const O = (id: string, name: string, color: string, style: string): Opponent => ({ id, name, initials: name.split(" ").map((w) => w[0]).join("").slice(0, 2), color, style });
export const OPPONENTS: Record<string, Opponent> = Object.fromEntries([
  O("nora", "Nora Bell", "#2f8f6b", "Friendly regular"), O("theo", "Theo Park", "#3a7bd5", "Plays it loose"), O("iris", "Iris Lane", "#b0568f", "Loves a long run"),
  O("marcus", "Marcus Reed", "#c0703a", "Quick knocker"), O("clara", "Clara Voss", "#6a5acd", "Steady hands"), O("leo", "Leo Hart", "#2b9aa0", "Hunts for Gin"),
  O("ada", "Ada Quinn", "#a8433f", "Patient"), O("felix", "Felix Moreau", "#4f7d2f", "Collects sets"), O("june", "June Okafor", "#d08a1e", "Sharp memory"),
  O("hugo", "Hugo Lind", "#3c5a9a", "Cool under pressure"), O("mira", "Mira Santos", "#c2456e", "Undercut artist"), O("owen", "Owen Blake", "#5d6d7e", "By the book"),
  O("vera", "Vera Kline", "#8e44ad", "Reads the discards"), O("sol", "Sol Navarro", "#d35400", "Bold knocker"), O("nadia", "Nadia Petrov", "#16a085", "Never feeds you"),
  O("arthur", "Arthur Grey", "#7f8c8d", "Old-school pro"), O("lena", "Lena Fischer", "#2980b9", "Counts every card"), O("rafael", "Rafael Cruz", "#c0392b", "Plays for Gin"),
  O("ines", "Inès Laurent", "#9b59b6", "Elegant and exact"), O("victor", "Victor Hale", "#34495e", "The house champion"), O("kai", "Kai Mori", "#1abc9c", "Calm and quick"),
  O("elena", "Elena Rossi", "#e67e22", "Fierce closer"), O("samuel", "Samuel Adler", "#2c3e50", "Tournament veteran"), O("yara", "Yara Haddad", "#c5367a", "Fearless"),
  O("dmitri", "Dmitri Volk", "#4a6274", "Ice cold"), O("grace", "Grace Whitlock", "#b8860b", "The Crown's dealer"),
].map((o) => [o.id, o]));

export const LOUNGES: Lounge[] = [
  { id: "emerald", name: "The Emerald Room", blurb: "A friendly first table under green-shaded lamps.", felt: ["#167a52", "#0b4a31"], rail: "#4a2a17", accent: "#e8c36a", host: "nora", regulars: ["theo", "iris", "nora"], music: "smoky" },
  { id: "harbor", name: "Harbor Club", blurb: "Sea air, brass portholes and quick knocks.", felt: ["#1f5a8a", "#0f3354"], rail: "#3b2a1e", accent: "#f0c75e", host: "marcus", regulars: ["clara", "leo", "theo"], music: "bossa" },
  { id: "copper", name: "Copper Lantern", blurb: "Warm lamplight, copper rails, steady players.", felt: ["#8a4a2a", "#55291a"], rail: "#2b1a10", accent: "#ffcf7a", host: "ada", regulars: ["felix", "june", "clara"], music: "ballad" },
  { id: "indigo", name: "Indigo Lounge", blurb: "Late-night jazz and three games at once.", felt: ["#3b3b8f", "#20205a"], rail: "#1c1430", accent: "#9fd3ff", host: "hugo", regulars: ["mira", "owen", "june"], music: "waltz" },
  { id: "rose", name: "Rose Terrace", blurb: "Open-air tables where the undercuts bloom.", felt: ["#8c2a40", "#561525"], rail: "#2a1414", accent: "#ffc2cf", host: "mira", regulars: ["vera", "sol", "felix"], music: "shuffle" },
  { id: "silver", name: "Silver Fox Club", blurb: "Slate felt, silver trays, sharp memories.", felt: ["#3e5560", "#22323a"], rail: "#15191c", accent: "#d6e2ea", host: "vera", regulars: ["nadia", "arthur", "owen"], music: "smoky" },
  { id: "library", name: "Midnight Library", blurb: "Quiet tables between the bookshelves.", felt: ["#0f5d62", "#073a3e"], rail: "#2d1d12", accent: "#f2d38a", host: "lena", regulars: ["arthur", "rafael", "nadia"], music: "ballad" },
  { id: "palm", name: "Palm Court", blurb: "Ceiling fans, cane chairs and bold knockers.", felt: ["#4d6b2e", "#2c4118"], rail: "#3a2814", accent: "#f7e08c", host: "sol", regulars: ["ines", "kai", "rafael"], music: "bossa" },
  { id: "amber", name: "The Amber Hall", blurb: "Long matches in a grand old hall.", felt: ["#7a5418", "#4a320b"], rail: "#24170a", accent: "#ffd98a", host: "rafael", regulars: ["elena", "kai", "ines"], music: "waltz" },
  { id: "orchid", name: "Velvet Orchid", blurb: "Plum velvet and players who never feed you.", felt: ["#5e2a66", "#371640"], rail: "#1f0f22", accent: "#f1c6ff", host: "ines", regulars: ["samuel", "yara", "elena"], music: "shuffle" },
  { id: "atrium", name: "Grand Atrium", blurb: "Under the glass dome, the best in the circuit.", felt: ["#1f4a9c", "#112a60"], rail: "#1a1a22", accent: "#ffe08a", host: "samuel", regulars: ["dmitri", "yara", "victor"], music: "smoky" },
  { id: "crown", name: "The Crown Salon", blurb: "Black felt, gold trim — the champions' room.", felt: ["#26282c", "#0f1012"], rail: "#0a0a0a", accent: "#e9c46a", host: "victor", regulars: ["grace", "dmitri", "samuel"], music: "ballad" },
];
export const TABLES_PER_LOUNGE = 100;
export const DESIGNED = LOUNGES.length * TABLES_PER_LOUNGE;

const ADJ = ["Velvet", "Midnight", "Silver", "Quiet", "Golden", "Lucky", "Smoky", "Crimson", "Ivory", "Amber", "Cobalt", "Satin", "Hidden", "Gentle", "Bold", "Silent", "Royal", "Copper", "Dusky", "Twilight", "Paper", "Brass", "Marble", "Linen", "Cedar", "Scarlet", "Opal", "Frosted", "Distant", "Lantern"];
const NOUN = ["Ace", "Knock", "Run", "Gambit", "Spread", "Draw", "Deal", "Ledger", "Overture", "Waltz", "Encore", "Sonata", "Cipher", "Pattern", "Promise", "Signal", "Riddle", "Mirror", "Compass", "Harbor", "Garden", "Lantern", "Melody", "Shuffle", "Cascade", "Ribbon", "Crown", "Anchor", "Verse", "Echo", "Orbit", "Parlor", "Rhythm", "Ember", "Satchel", "Quartet", "Tempo", "Fable", "Voyage", "Nocturne"];

const MISSIONS: Record<MissionId, Omit<Mission, "id">> = {
  gin: { text: "Score a Gin", coins: 25 },
  undercut: { text: "Undercut your opponent once", coins: 30 },
  clean: { text: "Never get undercut", coins: 20 },
  streak3: { text: "Win 3 hands in a row", coins: 30 },
  low: { text: "Knock with 3 or less deadwood", coins: 25 },
  margin: { text: "Win the match by 100 points or more", coins: 35 },
  shutout: { text: "Win with a shutout", coins: 60 },
  quick: { text: "Win in 6 hands or fewer", coins: 35 },
  twogins: { text: "Score two Gins", coins: 45 },
  bigwin: { text: "Win a hand worth 40+ points", coins: 30 },
};
export const missionOf = (id: MissionId): Mission => ({ id, ...MISSIONS[id] });

const LV: Level[] = ["easy", "medium", "hard"];

/** table n (1-based): its name, lounge, opponent, level, rules and mission */
export function tableOf(n: number): TableDef {
  const remix = n > DESIGNED;
  const r = rng(n * 2654435761 + 97);
  const li = remix ? Math.floor(r() * LOUNGES.length) : Math.floor((n - 1) / TABLES_PER_LOUNGE);
  const lounge = LOUNGES[li];
  const i = remix ? ((n - 1) % TABLES_PER_LOUNGE) + 1 : n - li * TABLES_PER_LOUNGE;
  const showdown = i % 10 === 0;
  const L = remix ? 12 : li + 1;
  // level: gentle start, slow ramp
  let lv: number;
  if (L === 1) lv = showdown && i >= 50 ? 1 : 0;
  else if (L === 2) lv = showdown ? (i === 100 ? 2 : 1) : i <= 40 ? (i % 2) : 1;
  else if (L === 3) lv = showdown && i >= 50 ? 2 : 1;
  else if (L === 4) lv = showdown ? 2 : i > 50 && i % 2 === 0 ? 2 : 1;
  else if (L <= 6) lv = showdown ? 2 : i % 3 === 0 ? 1 : 2;
  else lv = 2;
  // mode
  let mode: Mode = "classic";
  if (L === 2 && !showdown && i % 5 === 3) mode = "oklahoma";
  else if (L === 3) mode = (["classic", "oklahoma", "classic", "straight"] as Mode[])[i % 4];
  else if (L >= 4) {
    const pool: Mode[] = ["classic", "oklahoma", "classic", "straight", "classic", "oklahoma", "hollywood"];
    mode = remix ? pool[Math.floor(r() * pool.length)] : pool[(i + li) % pool.length];
    if (showdown && L >= 4 && i % 20 === 0) mode = "hollywood";
  }
  // target: longer matches as the circuit goes on
  let target: Rules["target"] = 100;
  if (mode !== "hollywood") {
    if (showdown && L >= 3) target = L >= 6 ? 250 : 150;
    else if (L >= 5 && i % 4 === 1) target = 150;
    else if (L >= 9 && i % 6 === 2) target = 250;
  }
  const rules: Rules = { ...DEFAULT_RULES, mode, target };
  const opp = OPPONENTS[showdown ? lounge.host : lounge.regulars[(i + Math.floor(i / 7)) % lounge.regulars.length]];
  // mission
  const early: MissionId[] = ["gin", "clean", "low", "bigwin", "streak3", "undercut"];
  const later: MissionId[] = ["gin", "clean", "low", "bigwin", "streak3", "undercut", "quick", "margin", "twogins"];
  const pool = L <= 2 ? early : later;
  let mid = pool[Math.floor(r() * pool.length)];
  if (showdown && L >= 3 && i % 30 === 0) mid = "shutout";
  if (mode === "straight" && (mid === "low" || mid === "undercut")) mid = "gin";
  if (mode === "hollywood" && mid === "quick") mid = "streak3";
  const k = ((n - 1) * 7919) % 1200;
  const name = showdown ? `${lounge.name.replace(/^The /, "")} Showdown` : `${ADJ[k % ADJ.length]} ${NOUN[Math.floor(k / ADJ.length) % NOUN.length]}`;
  const coins = Math.round((30 + 15 * lv + (target - 100) / 5 + (mode === "hollywood" ? 40 : 0)) * (showdown ? 1.5 : 1));
  return { n, name: remix ? `Remix · ${name}` : name, lounge, opponent: opp, level: LV[lv], rules, showdown, remix, mission: missionOf(mid), coins };
}

export const loungeIndex = (n: number) => (n > DESIGNED ? LOUNGES.length : Math.floor((n - 1) / TABLES_PER_LOUNGE));
