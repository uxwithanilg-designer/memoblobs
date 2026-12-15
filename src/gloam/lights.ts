// Gloamwick Manor — the lanterns in the shop, bought with moon shards. Each throws its beam a different way: further,
// wider, or lasting longer on a battery, and in its own colour.
export interface Light { id: string; name: string; cost: number; range: number; beam: number; battery: number; col: string; blurb: string }
export const LIGHTS: Light[] = [
  { id: "oil", name: "Oil Lamp", cost: 0, range: 1, beam: 1, battery: 1, col: "#ffd9a0", blurb: "Warm and steady." },
  { id: "brass", name: "Brass Torch", cost: 40, range: 1.15, beam: 0.95, battery: 1.1, col: "#fff0d0", blurb: "Reaches a little further." },
  { id: "moth", name: "Moth Lantern", cost: 90, range: 1, beam: 1.3, battery: 1.15, col: "#e8ffd8", blurb: "A wide, soft glow." },
  { id: "ember", name: "Ember Wick", cost: 160, range: 1.05, beam: 1.05, battery: 1.5, col: "#ffb070", blurb: "Burns for ages." },
  { id: "frost", name: "Frost Beam", cost: 260, range: 1.35, beam: 0.85, battery: 1.15, col: "#cfe6ff", blurb: "A long, cold beam." },
  { id: "rose", name: "Rose Glass", cost: 380, range: 1.2, beam: 1.2, battery: 1.25, col: "#ffc8d8", blurb: "Wide and far." },
  { id: "moon", name: "Moonstone", cost: 540, range: 1.3, beam: 1.25, battery: 1.45, col: "#d8e4ff", blurb: "Silver light that lasts." },
  { id: "sun", name: "Sunlantern", cost: 760, range: 1.45, beam: 1.35, battery: 1.7, col: "#fff6c8", blurb: "Daylight in a jar." },
];
export const lightById = (id: string) => LIGHTS.find((l) => l.id === id) ?? LIGHTS[0];
