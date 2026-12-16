// Afterhum — the flashlights in the shop, bought with memories. Each throws its beam a different way: further, wider,
// or lasting longer on a battery, and in its own colour.
export interface Light { id: string; name: string; cost: number; range: number; beam: number; battery: number; col: string; blurb: string }
export const LIGHTS: Light[] = [
  { id: "pocket", name: "Pocket Torch", cost: 0, range: 1, beam: 1, battery: 1, col: "#ffe2b0", blurb: "Cheap and warm." },
  { id: "keychain", name: "Keyring LED", cost: 40, range: 1.15, beam: 0.95, battery: 1.1, col: "#f4f8ff", blurb: "Reaches a little further." },
  { id: "camcorder", name: "Camcorder Lamp", cost: 90, range: 1, beam: 1.3, battery: 1.15, col: "#e8ffe0", blurb: "A wide, soft glow." },
  { id: "dynamo", name: "Wind-up Dynamo", cost: 160, range: 1.05, beam: 1.05, battery: 1.5, col: "#ffc890", blurb: "Runs for ages." },
  { id: "tactical", name: "Tactical Beam", cost: 260, range: 1.35, beam: 0.85, battery: 1.15, col: "#d8ecff", blurb: "A long, cold beam." },
  { id: "lantern", name: "Camp Lantern", cost: 380, range: 1.2, beam: 1.2, battery: 1.25, col: "#fff0c8", blurb: "Wide and far." },
  { id: "uv", name: "Night-Shift Lamp", cost: 540, range: 1.3, beam: 1.25, battery: 1.45, col: "#e0e8ff", blurb: "Bright and lasting." },
  { id: "sun", name: "Daylight Spot", cost: 760, range: 1.45, beam: 1.35, battery: 1.7, col: "#fffbe0", blurb: "A little piece of outside." },
];
export const lightById = (id: string) => LIGHTS.find((l) => l.id === id) ?? LIGHTS[0];
