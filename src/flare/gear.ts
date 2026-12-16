// Flarepoint Heroes — the heroes, their two powers, the guns and the Flare cards.
// Four heroes, each with a throw (Q) and a move (E): Brix the bruiser (a Boom Jar that bursts where it lands, and a
// Hammer Slam for anyone too close), Sora the quick one (a Star Blade that slows whoever it cuts, and a Dash Cut through
// a line of rivals), Rook the hunter (a Hatchet that marks its target through the walls, and a Grapple hook up onto the
// rooftops) and Nova the tinkerer (a Shock Orb that stuns, and a Blink a few metres ahead behind a little shield).
// Eight guns (rifle, burst rifle, SMG, shotgun, sniper, light machine gun, hand cannon, and the golden Sunspark that
// only appears at the top of the Gun Ladder). The Flare meter fills while you play the objective and take rivals down;
// at three marks a card turns up for you to flip: a perk for the rest of the match.

export type HeroId = "brix" | "sora" | "rook" | "nova";
export type GunId = "ranger" | "striker" | "hornet" | "thunder" | "longshot" | "brute" | "cannon" | "sunspark";
export type ThrowKind = "jar" | "star" | "hatchet" | "orb";
export type MoveKind = "slam" | "dash" | "grapple" | "blink";
export type CardId = "swift" | "spring" | "mender" | "deepmag" | "quickhands" | "leech" | "overcharge" | "titan" | "ember";

export interface Hero {
  id: HeroId; name: string; role: string; blurb: string;
  hp: number; speed: number;
  /** body colours: suit, armour plates, skin, visor/eyes */
  suit: string; plate: string; skin: string; visor: string;
  q: { kind: ThrowKind; name: string; icon: string; cd: number; dmg: number; r: number; desc: string };
  e: { kind: MoveKind; name: string; icon: string; cd: number; dmg: number; desc: string };
  gun: GunId;
}
export const HEROES: Hero[] = [
  { id: "brix", name: "Brix", role: "Bruiser", blurb: "Big, tough and loud. Throws a Boom Jar and slams the hammer down on anyone close.",
    hp: 200, speed: 0.94, suit: "#3a3f4a", plate: "#ff8a2a", skin: "#e8b48a", visor: "#2a2a30",
    q: { kind: "jar", name: "Boom Jar", icon: "💥", cd: 10, dmg: 80, r: 3.6, desc: "A lobbed jar that bursts where it lands" },
    e: { kind: "slam", name: "Hammer Slam", icon: "🔨", cd: 7, dmg: 65, desc: "Smash the ground in front of you, knocking rivals back" },
    gun: "brute" },
  { id: "sora", name: "Sora", role: "Striker", blurb: "Fast on her feet. Her Star Blade slows rivals and her Dash Cut slices straight through them.",
    hp: 150, speed: 1.1, suit: "#2a3a4a", plate: "#2ad0c0", skin: "#f0c8a0", visor: "#ff4a8a",
    q: { kind: "star", name: "Star Blade", icon: "✴️", cd: 6, dmg: 42, r: 0, desc: "A fast spinning blade that slows whoever it hits" },
    e: { kind: "dash", name: "Dash Cut", icon: "💨", cd: 8, dmg: 55, desc: "Dash ahead, cutting every rival you pass" },
    gun: "hornet" },
  { id: "rook", name: "Rook", role: "Hunter", blurb: "A tracker from the high passes. His Hatchet marks rivals through walls; his Grapple takes the rooftops.",
    hp: 170, speed: 1.0, suit: "#3a4a32", plate: "#9ad04a", skin: "#c8946a", visor: "#ffd23a",
    q: { kind: "hatchet", name: "Hatchet", icon: "🪓", cd: 8, dmg: 68, r: 0, desc: "A heavy throw that marks its target through walls" },
    e: { kind: "grapple", name: "Grapple", icon: "🪝", cd: 9, dmg: 0, desc: "Hook onto a rooftop or ledge and zip up to it" },
    gun: "longshot" },
  { id: "nova", name: "Nova", role: "Tinkerer", blurb: "Gadgets for everything. Her Shock Orb stuns a crowd and her Blink pops her out of trouble.",
    hp: 155, speed: 1.03, suit: "#3a2a4a", plate: "#b06aff", skin: "#a8785a", visor: "#3ae0ff",
    q: { kind: "orb", name: "Shock Orb", icon: "⚡", cd: 9, dmg: 36, r: 3.3, desc: "A lobbed orb that stuns everyone near where it pops" },
    e: { kind: "blink", name: "Blink", icon: "✨", cd: 7, dmg: 0, desc: "Blink a few metres ahead behind a little shield" },
    gun: "ranger" },
];
export const heroById = (id: string): Hero => HEROES.find((h) => h.id === id) ?? HEROES[0];

export interface Gun {
  id: GunId; name: string; kind: string; icon: string;
  dmg: number; head: number; /** shots a second */ rate: number; mag: number; reload: number;
  /** spread in degrees: hip fire, aimed, how much each shot adds, the most it reaches */
  spread: number; ads: number; bloom: number; maxSpread: number;
  pellets: number; burst: number; /** damage falls from 100% at near to fall at far (m) */ near: number; far: number; fall: number;
  recoil: number; zoom: number; move: number; auto: boolean; range: number;
  /** stage you unlock it on (0: from the start) */
  unlock: number;
  col: string;
}
export const GUNS: Record<GunId, Gun> = {
  ranger: { id: "ranger", name: "Ranger", kind: "Rifle", icon: "🔫", dmg: 21, head: 1.6, rate: 10, mag: 30, reload: 1.6, spread: 2.2, ads: 0.6, bloom: 0.32, maxSpread: 5, pellets: 1, burst: 0, near: 24, far: 55, fall: 0.62, recoil: 0.55, zoom: 1.35, move: 1, auto: true, range: 90, unlock: 0, col: "#3a3e48" },
  striker: { id: "striker", name: "Striker", kind: "Burst rifle", icon: "🎯", dmg: 27, head: 1.7, rate: 3.2, mag: 24, reload: 1.8, spread: 1.6, ads: 0.35, bloom: 0.25, maxSpread: 3.6, pellets: 1, burst: 3, near: 28, far: 60, fall: 0.65, recoil: 0.7, zoom: 1.5, move: 1, auto: true, range: 95, unlock: 5, col: "#2a4a6a" },
  hornet: { id: "hornet", name: "Hornet", kind: "SMG", icon: "🐝", dmg: 14, head: 1.5, rate: 15, mag: 40, reload: 1.5, spread: 2.8, ads: 1.4, bloom: 0.28, maxSpread: 6, pellets: 1, burst: 0, near: 12, far: 32, fall: 0.5, recoil: 0.4, zoom: 1.2, move: 1.06, auto: true, range: 60, unlock: 3, col: "#e8b02a" },
  thunder: { id: "thunder", name: "Thunder", kind: "Shotgun", icon: "💢", dmg: 12, head: 1.4, rate: 1.25, mag: 6, reload: 2.2, spread: 6.5, ads: 4.5, bloom: 0, maxSpread: 6.5, pellets: 9, burst: 0, near: 6, far: 18, fall: 0.3, recoil: 2.6, zoom: 1.15, move: 1.02, auto: false, range: 40, unlock: 8, col: "#8a3a2a" },
  longshot: { id: "longshot", name: "Longshot", kind: "Sniper", icon: "🔭", dmg: 92, head: 2.2, rate: 0.9, mag: 5, reload: 2.4, spread: 6, ads: 0, bloom: 0, maxSpread: 6, pellets: 1, burst: 0, near: 200, far: 300, fall: 1, recoil: 3.2, zoom: 3.2, move: 0.95, auto: false, range: 200, unlock: 12, col: "#3a5a3a" },
  brute: { id: "brute", name: "Brute", kind: "Light machine gun", icon: "🛞", dmg: 17, head: 1.5, rate: 11, mag: 75, reload: 3.0, spread: 2.8, ads: 1.1, bloom: 0.2, maxSpread: 5.5, pellets: 1, burst: 0, near: 22, far: 50, fall: 0.6, recoil: 0.65, zoom: 1.3, move: 0.92, auto: true, range: 85, unlock: 16, col: "#4a4a3a" },
  cannon: { id: "cannon", name: "Hand Cannon", kind: "Pistol", icon: "🔫", dmg: 44, head: 1.8, rate: 3, mag: 8, reload: 1.4, spread: 1.6, ads: 0.5, bloom: 0.9, maxSpread: 4, pellets: 1, burst: 0, near: 20, far: 45, fall: 0.6, recoil: 1.8, zoom: 1.3, move: 1.05, auto: false, range: 80, unlock: 0, col: "#5a5a66" },
  sunspark: { id: "sunspark", name: "Sunspark", kind: "Golden pistol", icon: "🌟", dmg: 250, head: 1, rate: 1.6, mag: 3, reload: 1.2, spread: 0.6, ads: 0.2, bloom: 0, maxSpread: 0.6, pellets: 1, burst: 0, near: 200, far: 300, fall: 1, recoil: 2.2, zoom: 1.4, move: 1.08, auto: false, range: 120, unlock: 999, col: "#ffcf3a" },
};
export const PRIMARY: GunId[] = ["ranger", "hornet", "striker", "thunder", "longshot", "brute"];
/** the Gun Ladder: each takedown moves you one rung up; a takedown with the Sunspark wins */
export const LADDER: GunId[] = ["ranger", "hornet", "thunder", "striker", "brute", "longshot", "cannon", "sunspark"];

export interface Card { id: CardId; tier: 1 | 2 | 3; name: string; icon: string; desc: string; col: string }
export const CARDS: Card[] = [
  { id: "swift", tier: 1, name: "Swift", icon: "👟", desc: "Run 14% faster", col: "#3ad0ff" },
  { id: "spring", tier: 1, name: "Spring", icon: "🦘", desc: "Jump again in mid-air", col: "#7ae05a" },
  { id: "mender", tier: 1, name: "Mender", icon: "💚", desc: "Heal sooner and faster", col: "#3aff8a" },
  { id: "deepmag", tier: 2, name: "Deep Mag", icon: "📦", desc: "50% more in every magazine", col: "#ffb03a" },
  { id: "quickhands", tier: 2, name: "Quick Hands", icon: "✋", desc: "Reload 40% faster", col: "#ffd23a" },
  { id: "leech", tier: 2, name: "Leech", icon: "🩸", desc: "Heal a quarter of the damage you deal", col: "#ff5a7a" },
  { id: "overcharge", tier: 3, name: "Overcharge", icon: "⚡", desc: "Powers recharge twice as fast", col: "#b06aff" },
  { id: "titan", tier: 3, name: "Titan", icon: "🛡️", desc: "40 more health", col: "#3a8aff" },
  { id: "ember", tier: 3, name: "Ember Rounds", icon: "🔥", desc: "Every shot does 20% more damage", col: "#ff6a2a" },
];
export const cardById = (id: string) => CARDS.find((c) => c.id === id)!;
/** the Flare it takes to reach each card mark */
export const FLARE_MARKS = [110, 280, 520];

export interface Skin { id: string; hero: HeroId; name: string; cost: number; suit: string; plate: string; visor: string }
export const SKINS: Skin[] = [
  { id: "brix", hero: "brix", name: "Brix", cost: 0, suit: "#3a3f4a", plate: "#ff8a2a", visor: "#2a2a30" },
  { id: "brix-lava", hero: "brix", name: "Magma Brix", cost: 220, suit: "#2a1a1a", plate: "#ff3a1a", visor: "#ffb02a" },
  { id: "brix-frost", hero: "brix", name: "Frost Brix", cost: 420, suit: "#e8f0ff", plate: "#5ac8ff", visor: "#1a3a6a" },
  { id: "sora", hero: "sora", name: "Sora", cost: 0, suit: "#2a3a4a", plate: "#2ad0c0", visor: "#ff4a8a" },
  { id: "sora-bloom", hero: "sora", name: "Bloom Sora", cost: 220, suit: "#fff0f6", plate: "#ff7ab8", visor: "#3a2a5a" },
  { id: "sora-night", hero: "sora", name: "Night Sora", cost: 420, suit: "#14141e", plate: "#7a5aff", visor: "#3affe0" },
  { id: "rook", hero: "rook", name: "Rook", cost: 0, suit: "#3a4a32", plate: "#9ad04a", visor: "#ffd23a" },
  { id: "rook-desert", hero: "rook", name: "Dune Rook", cost: 220, suit: "#c8a070", plate: "#8a5a2a", visor: "#3ae0ff" },
  { id: "rook-gold", hero: "rook", name: "Golden Rook", cost: 520, suit: "#3a3020", plate: "#ffcf3a", visor: "#ff5a3a" },
  { id: "nova", hero: "nova", name: "Nova", cost: 0, suit: "#3a2a4a", plate: "#b06aff", visor: "#3ae0ff" },
  { id: "nova-candy", hero: "nova", name: "Candy Nova", cost: 220, suit: "#ffe8f4", plate: "#3ad0a0", visor: "#ff5ab0" },
  { id: "nova-chrome", hero: "nova", name: "Chrome Nova", cost: 520, suit: "#c8ccd8", plate: "#3a4a6a", visor: "#ff8a2a" },
];
export const skinById = (id: string) => SKINS.find((s) => s.id === id) ?? SKINS[0];
export const BOT_NAMES = ["Ace", "Blaze", "Bolt", "Cinder", "Dex", "Echo", "Fable", "Flint", "Ghost", "Hex", "Ivy", "Jinx", "Kade", "Lumen", "Mako", "Nyx", "Onyx", "Pike", "Quill", "Rex", "Rune", "Sable", "Tango", "Uma", "Vega", "Wisp", "Xeno", "Yuki", "Zed", "Juno", "Kiro", "Lark", "Moss", "Nero", "Pax", "Rift"];
