// Throttle Isles — the riders, the bikes and the garage. Ten pixel riders (each with a helmet, colours and a perk), ten
// bikes (a dirt bike to start, then an enduro, a supermoto, a sport bike, a chopper, a café racer, a scooter, a trials
// bike, a rally raider and a hoverbike), and seven garage upgrades bought with the coins on the road. Riders and bikes
// join by themselves when you reach their stage, or can be bought early.

export type RiderId = "dash" | "kiko" | "rocco" | "zip" | "luna" | "blaze" | "frost" | "volt" | "ranger" | "ace";
export type HelmetStyle = "full" | "open" | "cat" | "bubble" | "flame" | "cyber" | "horns" | "crest";
export interface RiderLook { skin: string; hair: string; helmet: string; helmet2: string; visor: string; style: HelmetStyle; jacket: string; jacket2: string; pants: string; boots: string; gloves: string; big?: number }
export interface Rider {
  id: RiderId; name: string; title: string; blurb: string; unlockAt: number; price: number; look: RiderLook; bike: BikeId;
  perk: { text: string; magnet?: number; nitroFill?: number; nitroTime?: number; jump?: number; grip?: number; speed?: number; fuel?: number; trick?: number; land?: number };
}
export const RIDERS: Rider[] = [
  { id: "dash", name: "Dash", title: "Rookie", blurb: "Got his licence yesterday. Already bored of roads on the ground.", unlockAt: 1, price: 0, bike: "dirt",
    perk: { text: "Balanced — lands a little easier", land: 1.15 },
    look: { skin: "#F2C8A0", hair: "#3A2A1E", helmet: "#E8343A", helmet2: "#FFFFFF", visor: "#1E2A3A", style: "full", jacket: "#2E2E3A", jacket2: "#E8343A", pants: "#3A4A7A", boots: "#1E1E24", gloves: "#E8343A" } },
  { id: "kiko", name: "Kiko", title: "Coin Cat", blurb: "Never met a coin she didn't want. Cat ears on the helmet, obviously.", unlockAt: 4, price: 1500, bike: "scooter",
    perk: { text: "Coins fly to her from further away", magnet: 1.8 },
    look: { skin: "#F4D8C0", hair: "#E86AA8", helmet: "#FF9AC8", helmet2: "#FFFFFF", visor: "#2A1A3A", style: "cat", jacket: "#F4F4F4", jacket2: "#FF6AA8", pants: "#5A4A8A", boots: "#F4F4F4", gloves: "#FF6AA8" } },
  { id: "rocco", name: "Rocco", title: "Old Hand", blurb: "Forty years on two wheels. Lands anything, anywhere.", unlockAt: 10, price: 3500, bike: "chopper",
    perk: { text: "Heavy and steady: much safer landings", land: 1.45 },
    look: { skin: "#D8A07A", hair: "#6A3A1E", helmet: "#2A2A30", helmet2: "#C8A83A", visor: "#8AC8E8", style: "open", jacket: "#6A3A1E", jacket2: "#C8A83A", pants: "#2E3A5A", boots: "#3A2A1E", gloves: "#3A2A1E", big: 1.12 } },
  { id: "zip", name: "Zip", title: "Sparkplug", blurb: "Built her own nitro out of a fire extinguisher. It mostly works.", unlockAt: 18, price: 6000, bike: "moto",
    perk: { text: "Nitro fills 35% faster", nitroFill: 1.35 },
    look: { skin: "#8A5A3A", hair: "#16161E", helmet: "#FFD23F", helmet2: "#2E2E3A", visor: "#3AF0FF", style: "full", jacket: "#3E9A3A", jacket2: "#FFD23F", pants: "#2E2E3A", boots: "#FFD23F", gloves: "#2E2E3A" } },
  { id: "luna", name: "Luna", title: "Moon Jumper", blurb: "Learned to ride in low gravity. Up here she barely touches the road.", unlockAt: 28, price: 9000, bike: "trials",
    perk: { text: "Jumps 25% higher", jump: 1.25 },
    look: { skin: "#F2D0B8", hair: "#B8A8FF", helmet: "#F0F0F4", helmet2: "#8A6AE8", visor: "#3AF0FF", style: "bubble", jacket: "#F0F0F4", jacket2: "#8A6AE8", pants: "#E0E0EA", boots: "#8A6AE8", gloves: "#8A6AE8" } },
  { id: "blaze", name: "Blaze", title: "Hothead", blurb: "Flames on the helmet, flames on the exhaust, flames on the road.", unlockAt: 40, price: 13000, bike: "rally",
    perk: { text: "Nitro lasts 40% longer", nitroTime: 1.4 },
    look: { skin: "#E8C09A", hair: "#C8342E", helmet: "#2A2A30", helmet2: "#FF6A2A", visor: "#FFB060", style: "flame", jacket: "#C8342E", jacket2: "#FFB060", pants: "#2A2A30", boots: "#2A2A30", gloves: "#FF6A2A" } },
  { id: "frost", name: "Frost", title: "Ice Queen", blurb: "Rides ice roads like they're dry tarmac. Show-off.", unlockAt: 55, price: 18000, bike: "enduro",
    perk: { text: "Grips on ice and mud", grip: 1.6 },
    look: { skin: "#F4E4D8", hair: "#E8F4FF", helmet: "#8AD8F4", helmet2: "#FFFFFF", visor: "#2A4A7A", style: "crest", jacket: "#3A6AA8", jacket2: "#BFF4FF", pants: "#E8F0F8", boots: "#3A6AA8", gloves: "#BFF4FF" } },
  { id: "volt", name: "Volt", title: "Speed Freak", blurb: "Tuned everything. Top speed is the only number he reads.", unlockAt: 75, price: 24000, bike: "sport",
    perk: { text: "6% higher top speed", speed: 1.06 },
    look: { skin: "#E8C8B0", hair: "#16161E", helmet: "#16161E", helmet2: "#7CFF4F", visor: "#7CFF4F", style: "cyber", jacket: "#16161E", jacket2: "#7CFF4F", pants: "#2A2A30", boots: "#16161E", gloves: "#7CFF4F" } },
  { id: "ranger", name: "Ranger", title: "Long Hauler", blurb: "Packs two jerry cans and a sandwich for every ride.", unlockAt: 100, price: 32000, bike: "rally",
    perk: { text: "Fuel lasts 40% longer", fuel: 1.4 },
    look: { skin: "#6A4A32", hair: "#16161E", helmet: "#5A6A3A", helmet2: "#C8B87A", visor: "#3A3A2A", style: "open", jacket: "#5A6A3A", jacket2: "#C8B87A", pants: "#4A5A32", boots: "#3A2A1E", gloves: "#3A2A1E" } },
  { id: "ace", name: "Ace", title: "Stunt Legend", blurb: "Twelve world records, all of them upside down.", unlockAt: 140, price: 45000, bike: "hover",
    perk: { text: "Tricks pay double", trick: 2 },
    look: { skin: "#F2C8A0", hair: "#FFD23F", helmet: "#D8A83A", helmet2: "#FFFFFF", visor: "#1E1E2A", style: "horns", jacket: "#F4F4F4", jacket2: "#D8A83A", pants: "#D8A83A", boots: "#F4F4F4", gloves: "#D8A83A" } },
];
const RB = new Map(RIDERS.map((r) => [r.id, r] as const));
export const riderOf = (id: RiderId) => RB.get(id) ?? RIDERS[0];

export type BikeId = "dirt" | "enduro" | "moto" | "sport" | "chopper" | "cafe" | "scooter" | "trials" | "rally" | "hover";
export interface Bike { id: BikeId; name: string; desc: string; color: string; color2: string; speed: number; accel: number; grip: number; jump: number; fuel: number; nitro: number; unlockAt: number; price: number }
export const BIKES: Bike[] = [
  { id: "dirt", name: "Dirt Kid", desc: "Light, bouncy, forgiving.", color: "#E8343A", color2: "#F4F4F4", speed: 25, accel: 10, grip: 1, jump: 1, fuel: 1, nitro: 1, unlockAt: 1, price: 0 },
  { id: "scooter", name: "Zoomer", desc: "Tiny wheels, big attitude, quick off the line.", color: "#FF9AC8", color2: "#FFFFFF", speed: 24, accel: 12.5, grip: 1.05, jump: 0.95, fuel: 1.25, nitro: 1, unlockAt: 3, price: 900 },
  { id: "enduro", name: "Trailblazer", desc: "Knobbly tyres that bite on ice and mud.", color: "#FF8A2A", color2: "#2E2E3A", speed: 26, accel: 10.5, grip: 1.3, jump: 1.05, fuel: 1.1, nitro: 1, unlockAt: 8, price: 2200 },
  { id: "moto", name: "Supermoto", desc: "Road tyres on a dirt frame. Sharp in the turns.", color: "#3A6FD0", color2: "#FFD23F", speed: 27, accel: 11, grip: 1.15, jump: 1, fuel: 1, nitro: 1.1, unlockAt: 15, price: 3800 },
  { id: "chopper", name: "Iron Horse", desc: "Long, low and steady. Lands like a sofa.", color: "#2A2A30", color2: "#C8A83A", speed: 27.5, accel: 9, grip: 1, jump: 0.92, fuel: 1.3, nitro: 1.15, unlockAt: 24, price: 5600 },
  { id: "trials", name: "Hopper", desc: "Springs for legs. Jumps like a grasshopper.", color: "#7CC84A", color2: "#2A2A30", speed: 25.5, accel: 11.5, grip: 1.1, jump: 1.25, fuel: 0.95, nitro: 1, unlockAt: 33, price: 7400 },
  { id: "cafe", name: "Café Racer", desc: "Old-school and quick. Tank full of charm.", color: "#3E9A5A", color2: "#E8E0C8", speed: 28.5, accel: 10.5, grip: 1.05, jump: 1, fuel: 1.1, nitro: 1.1, unlockAt: 45, price: 9800 },
  { id: "rally", name: "Dune Raider", desc: "Big tank, big suspension, goes forever.", color: "#C8A83A", color2: "#3A3A44", speed: 28, accel: 10.5, grip: 1.2, jump: 1.1, fuel: 1.6, nitro: 1.1, unlockAt: 60, price: 12500 },
  { id: "sport", name: "Redline", desc: "Fastest thing with wheels up here.", color: "#16161E", color2: "#7CFF4F", speed: 31, accel: 12, grip: 1.1, jump: 1, fuel: 0.9, nitro: 1.2, unlockAt: 80, price: 16000 },
  { id: "hover", name: "Skyglider", desc: "No wheels at all. Floats, glides, flies (a bit).", color: "#F0F0F4", color2: "#3AF0FF", speed: 30, accel: 12.5, grip: 1.3, jump: 1.3, fuel: 1.2, nitro: 1.3, unlockAt: 120, price: 22000 },
];
const BB = new Map(BIKES.map((b) => [b.id, b] as const));
export const bikeOf = (id: BikeId) => BB.get(id) ?? BIKES[0];

export type UpgradeId = "engine" | "accel" | "grip" | "jump" | "tank" | "nitro" | "magnet";
export const UPGRADES: { id: UpgradeId; name: string; icon: string; max: number; per: string }[] = [
  { id: "engine", name: "Big Bore Engine", icon: "🏍️", max: 20, per: "+1.5% top speed" },
  { id: "accel", name: "Lightweight Gears", icon: "⚙️", max: 20, per: "+4% acceleration" },
  { id: "grip", name: "Sticky Tyres", icon: "🛞", max: 15, per: "+5% grip" },
  { id: "jump", name: "Spring Forks", icon: "🦘", max: 15, per: "+3% jump" },
  { id: "tank", name: "Long-Range Tank", icon: "⛽", max: 20, per: "+8% fuel" },
  { id: "nitro", name: "Twin Nitro", icon: "🔥", max: 20, per: "+6% nitro" },
  { id: "magnet", name: "Coin Magnet", icon: "🧲", max: 15, per: "+8% pull range" },
];
export type Levels = Record<UpgradeId, number>;
export const NO_LEVELS: Levels = { engine: 0, accel: 0, grip: 0, jump: 0, tank: 0, nitro: 0, magnet: 0 };
export const upgradeCost = (id: UpgradeId, lv: number) => Math.round((id === "engine" ? 260 : 200) * Math.pow(1.28, lv) / 10) * 10;

export interface Stats { top: number; accel: number; grip: number; jump: number; fuelRate: number; nitroTime: number; nitroFill: number; magnet: number; trick: number; land: number }
export function statsFor(rider: RiderId, bike: BikeId, L: Levels): Stats {
  const r = riderOf(rider).perk, b = bikeOf(bike);
  return {
    top: b.speed * (1 + L.engine * 0.015) * (r.speed ?? 1),
    accel: b.accel * (1 + L.accel * 0.04),
    grip: b.grip * (1 + L.grip * 0.05) * (r.grip ?? 1),
    jump: 7.4 * b.jump * (1 + L.jump * 0.03) * (r.jump ?? 1),
    fuelRate: 1 / (b.fuel * (1 + L.tank * 0.08) * (r.fuel ?? 1)),
    nitroTime: 2.4 * b.nitro * (1 + L.nitro * 0.06) * (r.nitroTime ?? 1),
    nitroFill: r.nitroFill ?? 1,
    magnet: 2.2 * (1 + L.magnet * 0.08) * (r.magnet ?? 1),
    trick: r.trick ?? 1,
    land: r.land ?? 1,
  };
}
