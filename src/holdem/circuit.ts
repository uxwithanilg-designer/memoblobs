// Neon Ace Hold'em — the Casino Tour: 12 casinos × 100 named Sit & Go tournaments (1200), then endless remix events.
// Each event is one table with named rivals at a level, a size (heads-up to six players), a blind speed, a betting
// structure and a bonus mission. It starts gentle (Easy rivals, three-handed hyper turbos) and ramps up slowly: Medium
// rivals from the 2nd casino, six-handed tables from the 3rd, Pot-Limit and Fixed-Limit events from the 4th, Hard
// rivals from the 5th, deep-stack main events later. Every 10th event is the casino's Main Event.
import { rng } from "./cards";
import type { Limit } from "./rules";
import type { Level, Speed } from "./table";

export interface Rival { id: string; name: string; initials: string; color: string }
export interface Casino { id: string; name: string; felt: [string, string]; neon: string; music: string }
export type MissionId = "win" | "flush" | "straight" | "boat" | "ko2" | "bigpot" | "bluff" | "comeback" | "quick" | "nolose";
export interface Mission { id: MissionId; text: string; coins: number }
export interface EventDef { n: number; name: string; casino: Casino; rivals: Rival[]; levels: Level[]; seats: number; speed: Speed; limit: Limit; mission: Mission; coins: number; main: boolean; remix: boolean }

const R = (id: string, name: string, color: string): Rival => ({ id, name, initials: name.split(" ").map((w) => w[0]).join("").slice(0, 2), color });
export const RIVALS: Rival[] = [
  R("vince", "Vince Calloway", "#c0392b"), R("mara", "Mara Quinn", "#8e44ad"), R("dex", "Dex Holloway", "#2e86de"), R("lola", "Lola Santos", "#e84393"),
  R("hank", "Hank Rivera", "#d35400"), R("suki", "Suki Tanaka", "#16a085"), R("rex", "Rex Malone", "#2c3e50"), R("gwen", "Gwen Ashford", "#27ae60"),
  R("ozzy", "Ozzy Park", "#f39c12"), R("nina", "Nina Volkov", "#6c5ce7"), R("cash", "Cassius Bell", "#b33771"), R("ruby", "Ruby Lane", "#e17055"),
  R("ty", "Ty Okafor", "#00a8a8"), R("bea", "Bea Lindqvist", "#636e72"), R("sal", "Sal Moretti", "#1e3799"), R("ivy", "Ivy Delgado", "#c44569"),
  R("jax", "Jax Thornton", "#079992"), R("pearl", "Pearl Huang", "#a55eea"), R("milo", "Milo Grant", "#3b5998"), R("zoe", "Zoe Fontaine", "#ff6b81"),
  R("ace", "Augie Ross", "#2d3436"), R("kat", "Kat Navarro", "#e1a95f"), R("leon", "Leon Mbeki", "#00b894"), R("dot", "Dottie Kerr", "#fd79a8"),
];

export const CASINOS: Casino[] = [
  { id: "cactus", name: "Cactus Room", felt: ["#1f5f4a", "#0b2a20"], neon: "#7dffb3", music: "exotica" },
  { id: "copper", name: "Copper Canyon Club", felt: ["#6b3a1f", "#2e170b"], neon: "#ffb36b", music: "chacha" },
  { id: "lantern", name: "Lucky Lantern", felt: ["#7a1f2b", "#360b12"], neon: "#ff6b8a", music: "mambo" },
  { id: "oasis", name: "Neon Oasis", felt: ["#1d3f7a", "#0b1a3a"], neon: "#5ee7ff", music: "synth" },
  { id: "velvet", name: "Velvet Rope Lounge", felt: ["#4a1d6b", "#1f0b30"], neon: "#d58bff", music: "bigband" },
  { id: "dunes", name: "Diamond Dunes", felt: ["#6b5a1d", "#2e260b"], neon: "#ffe36b", music: "spy" },
  { id: "moon", name: "Moonlight Hall", felt: ["#203a5a", "#0b1828"], neon: "#a9d6ff", music: "disco" },
  { id: "ruby", name: "Ruby Crown", felt: ["#6e0f2a", "#2c0410"], neon: "#ff4d6d", music: "tension" },
  { id: "sapphire", name: "Sapphire Sky Room", felt: ["#123f6e", "#06182e"], neon: "#6bb8ff", music: "exotica" },
  { id: "comet", name: "Golden Comet", felt: ["#5a4410", "#241a04"], neon: "#ffd24d", music: "bigband" },
  { id: "marquee", name: "Midnight Marquee", felt: ["#26264f", "#0d0d24"], neon: "#ff7ae6", music: "synth" },
  { id: "palace", name: "Ace High Palace", felt: ["#1a1a22", "#08080c"], neon: "#ffd98a", music: "tension" },
];
export const PER_CASINO = 100;
export const DESIGNED = CASINOS.length * PER_CASINO;

const MISSIONS: Record<MissionId, Omit<Mission, "id">> = {
  win: { text: "Win a pot of 10 big blinds or more", coins: 20 },
  flush: { text: "Win a hand with a flush or better", coins: 40 },
  straight: { text: "Win a hand with a straight or better", coins: 35 },
  boat: { text: "Make a full house or better", coins: 60 },
  ko2: { text: "Knock out two players", coins: 40 },
  bigpot: { text: "Win a pot of 40 big blinds or more", coins: 40 },
  bluff: { text: "Win a pot with a bet nobody calls after the flop", coins: 30 },
  comeback: { text: "Win after being the shortest stack", coins: 50 },
  quick: { text: "Win the event in 40 hands or fewer", coins: 40 },
  nolose: { text: "Never lose more than half your chips in one hand", coins: 40 },
};
export const missionOf = (id: MissionId): Mission => ({ id, ...MISSIONS[id] });
const ADJ = ["Lucky", "Golden", "Neon", "Silver", "Midnight", "High", "Royal", "Velvet", "Desert", "Electric", "Crystal", "Wild", "Big", "Diamond", "Starlight", "Copper", "Blue", "Ruby", "Jackpot", "Grand"];
const NOUN = ["Flush", "River", "Turn", "Flop", "Showdown", "Bluff", "Ante", "Blind", "Pot", "Shuffle", "Ace", "Kicker", "Straight", "Pair", "Raise", "Stack", "Chip", "Deal", "Nuts", "Draw", "Button", "Rail", "Cowboy", "Queen", "Jack", "Seven", "Dice", "Spade", "Heart", "Club", "Diamond", "Classic", "Open", "Cup", "Derby", "Challenge", "Invitational", "Shootout", "Duel", "Series", "Masters", "Trophy", "Gala", "Night", "Rumble", "Sprint", "Marathon", "Crown", "Jamboree", "Fiesta"];

const pickLevels = (seats: number, lv: number, r: () => number): Level[] => {
  const L: Level[] = ["easy", "medium", "hard"];
  return Array.from({ length: seats - 1 }, (_, k) => {
    // a table mixes the event's level with one step below it, more of the level as the tour goes on
    const base = lv, low = Math.max(0, lv - 1);
    return L[k === 0 || r() < 0.65 ? base : low];
  });
};

export function eventOf(n: number): EventDef {
  const remix = n > DESIGNED;
  const r = rng(n * 7919 + 17);
  const ci = remix ? Math.floor(r() * CASINOS.length) : Math.floor((n - 1) / PER_CASINO);
  const i = ((n - 1) % PER_CASINO) + 1;
  const C = remix ? 12 : ci + 1;
  const main = i % 10 === 0;
  // the size of the table: three-handed at first, heads-up duels now and then, six-handed from the 3rd casino
  let seats = C === 1 ? (i % 4 === 0 ? 2 : 3) : C === 2 ? (i % 5 === 0 ? 2 : 4) : i % 7 === 0 ? 2 : i % 3 === 0 ? 5 : 6;
  if (main) seats = C <= 2 ? 4 : 6;
  if (remix) seats = 2 + Math.floor(r() * 5);
  let lv = C === 1 ? 0 : C <= 2 ? (i % 3 === 0 ? 1 : 0) : C <= 4 ? 1 : C <= 6 ? (i % 2 ? 2 : 1) : 2;
  if (main && C >= 2) lv = Math.min(2, lv + 1);
  if (remix) lv = 2;
  const speed: Speed = main ? (C >= 6 ? "deep" : "standard") : C === 1 ? "hyper" : (["turbo", "hyper", "standard", "turbo"] as Speed[])[(i + ci) % 4];
  let limit: Limit = "nl";
  if (C >= 4 && !main) limit = i % 6 === 1 ? "pl" : i % 6 === 4 ? "fl" : "nl";
  const pool = [...RIVALS];
  const rivals: Rival[] = [];
  for (let k = 0; k < seats - 1; k++) rivals.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
  const ids: MissionId[] = seats === 2 ? ["win", "flush", "straight", "bigpot", "bluff", "quick", "nolose"] : ["win", "flush", "straight", "boat", "ko2", "bigpot", "bluff", "comeback", "quick", "nolose"];
  const mission = missionOf(ids[Math.floor(r() * ids.length)]);
  const k = ((n - 1) * 7907) % (ADJ.length * NOUN.length);
  const name = main ? `${CASINOS[ci].name} Main Event` : `${ADJ[k % ADJ.length]} ${NOUN[Math.floor(k / ADJ.length) % NOUN.length]}`;
  const coins = Math.round((25 + 15 * lv + seats * 5) * (main ? 2 : 1) * (speed === "deep" ? 1.3 : 1));
  return { n, name: remix ? `Remix · ${name}` : name, casino: CASINOS[ci], rivals, levels: pickLevels(seats, lv, r), seats, speed, limit, mission, coins, main, remix };
}
