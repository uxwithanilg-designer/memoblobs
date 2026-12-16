// Ashkeep — the lanterns in the shop, bought with the gold crowns you find. Each throws its light a different way:
// further, wider, or burning longer on a flask of oil, and in its own colour.
export interface Light { id: string; name: string; cost: number; range: number; beam: number; battery: number; col: string; blurb: string }
export const LIGHTS: Light[] = [
  { id: "tallow", name: "Tallow Torch", cost: 0, range: 1, beam: 1, battery: 1, col: "#ffd090", blurb: "Smoky and warm." },
  { id: "pitch", name: "Pitch Torch", cost: 40, range: 1.15, beam: 0.95, battery: 1.1, col: "#ffc070", blurb: "Burns a little brighter." },
  { id: "tin", name: "Tin Lantern", cost: 90, range: 1, beam: 1.3, battery: 1.15, col: "#ffe8b8", blurb: "A wide, soft glow." },
  { id: "hooded", name: "Hooded Lantern", cost: 160, range: 1.05, beam: 1.05, battery: 1.5, col: "#ffcc88", blurb: "Sips its oil for ages." },
  { id: "brass", name: "Brass Lantern", cost: 260, range: 1.35, beam: 0.85, battery: 1.15, col: "#fff0cc", blurb: "A long, focused beam." },
  { id: "ember", name: "Ember Lamp", cost: 380, range: 1.2, beam: 1.2, battery: 1.25, col: "#ffb878", blurb: "Wide and far." },
  { id: "dragon", name: "Dragonglass Lamp", cost: 540, range: 1.3, beam: 1.25, battery: 1.45, col: "#d8e8ff", blurb: "Cold blue fire that lasts." },
  { id: "sunstone", name: "Sunstone", cost: 760, range: 1.45, beam: 1.35, battery: 1.7, col: "#fffbe0", blurb: "A little piece of daylight." },
];
export const lightById = (id: string) => LIGHTS.find((l) => l.id === id) ?? LIGHTS[0];
