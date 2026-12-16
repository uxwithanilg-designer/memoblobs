// Blockbound — Kubo's looks in the skin shop, bought with the coins you pick up on the courses. Each is a body colour,
// a face patch, a scarf and something on top.
export type Hat = "none" | "sprout" | "cap" | "crown" | "horns" | "phones" | "flower" | "antenna" | "tophat" | "halo" | "ears" | "star";
export interface Skin { id: string; name: string; cost: number; body: string; face: string; scarf: string; hat: Hat; hatCol: string; blurb: string }
export const SKINS: Skin[] = [
  { id: "kubo", name: "Kubo", cost: 0, body: "#ffb23a", face: "#fff1d6", scarf: "#e83a4a", hat: "sprout", hatCol: "#5ad04a", blurb: "The original, with a little sprout." },
  { id: "minty", name: "Minty", cost: 60, body: "#5ae0b0", face: "#effff8", scarf: "#2a7aff", hat: "cap", hatCol: "#2a7aff", blurb: "Cool as a mint, cap on backwards." },
  { id: "berry", name: "Berry", cost: 140, body: "#ff6aa0", face: "#fff0f6", scarf: "#7a3aff", hat: "flower", hatCol: "#ffe14a", blurb: "Sweet, with a flower to match." },
  { id: "sky", name: "Skyhop", cost: 240, body: "#5ab4ff", face: "#eef8ff", scarf: "#ffd23a", hat: "phones", hatCol: "#2a2a3a", blurb: "Jumps to the beat." },
  { id: "toast", name: "Toasty", cost: 360, body: "#e8a060", face: "#fff4e0", scarf: "#7a4a2a", hat: "tophat", hatCol: "#2a2028", blurb: "Warm, crisp and very proper." },
  { id: "volt", name: "Volt", cost: 500, body: "#f4e83a", face: "#fffde8", scarf: "#1a1a2a", hat: "antenna", hatCol: "#ff4a3a", blurb: "Buzzing with energy." },
  { id: "ember", name: "Ember", cost: 680, body: "#ff5a2a", face: "#ffe8d8", scarf: "#3a1a1a", hat: "horns", hatCol: "#fff0e0", blurb: "Hot-headed, little horns." },
  { id: "frost", name: "Frosty", cost: 880, body: "#c8ecff", face: "#ffffff", scarf: "#3a8aff", hat: "ears", hatCol: "#c8ecff", blurb: "Soft as fresh snow." },
  { id: "grape", name: "Grape", cost: 1120, body: "#9a5aff", face: "#f4ecff", scarf: "#5affb0", hat: "star", hatCol: "#ffe14a", blurb: "A star on top, always." },
  { id: "noir", name: "Noir", cost: 1400, body: "#3a3a4e", face: "#d8d8e8", scarf: "#ff3a6a", hat: "cap", hatCol: "#ff3a6a", blurb: "Sleek and quick in the dark." },
  { id: "angel", name: "Halo", cost: 1750, body: "#fff4e0", face: "#ffffff", scarf: "#ffd23a", hat: "halo", hatCol: "#ffe14a", blurb: "Floats a little higher. (Not really.)" },
  { id: "royal", name: "Royal", cost: 2200, body: "#3a5aff", face: "#eef2ff", scarf: "#ffd23a", hat: "crown", hatCol: "#ffd23a", blurb: "The crown of the sky courses." },
];
export const skinById = (id: string) => SKINS.find((k) => k.id === id) ?? SKINS[0];
