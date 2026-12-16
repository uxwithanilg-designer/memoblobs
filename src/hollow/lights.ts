// Hollowmere Grand — the cameras in the shop, bought with silver. Each one's flash works a little differently: more
// charges, a faster recharge, or a flash that reaches further (it stuns from further away and photographs anomalies
// from further off), and each throws its little lamp in its own colour.
export interface Light { id: string; name: string; cost: number; charges: number; recharge: number; reach: number; col: string; blurb: string }
export const LIGHTS: Light[] = [
  { id: "box", name: "Box Camera", cost: 0, charges: 2, recharge: 11, reach: 1, col: "#ffd9a0", blurb: "Two flashes, slow to recharge." },
  { id: "folding", name: "Folding Bellows", cost: 40, charges: 2, recharge: 9.5, reach: 1.05, col: "#fff0d0", blurb: "Recharges a little faster." },
  { id: "press", name: "Press Camera", cost: 90, charges: 2, recharge: 10, reach: 1.25, col: "#e8ffd8", blurb: "A long, bright flash." },
  { id: "twin", name: "Twin-Lens", cost: 160, charges: 3, recharge: 11, reach: 1.05, col: "#ffb070", blurb: "Holds three flashes." },
  { id: "frost", name: "Frost Reflex", cost: 260, charges: 3, recharge: 9, reach: 1.15, col: "#cfe6ff", blurb: "Three flashes, quick to refill." },
  { id: "rose", name: "Rose Instant", cost: 380, charges: 3, recharge: 8.5, reach: 1.3, col: "#ffc8d8", blurb: "Far and fast." },
  { id: "moon", name: "Moonlit Rangefinder", cost: 540, charges: 4, recharge: 9, reach: 1.25, col: "#d8e4ff", blurb: "Four silver flashes." },
  { id: "sun", name: "Sunburst Pro", cost: 760, charges: 4, recharge: 7.5, reach: 1.45, col: "#fff6c8", blurb: "Daylight in your hands." },
];
export const lightById = (id: string) => LIGHTS.find((l) => l.id === id) ?? LIGHTS[0];
