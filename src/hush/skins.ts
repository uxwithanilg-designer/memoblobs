// Hushwater — what you wear: a raincoat (or a hoodie, a wetsuit…) and the colour of the glowstick in your hand. The
// glowstick's colour is the light you carry through the dark rooms. Bought with the pearls you pick up on the way.
export interface Skin { id: string; name: string; coat: string; trim: string; glow: string; cost: number; style: "coat" | "hood" | "suit" }

export const SKINS: Skin[] = [
  { id: "drift", name: "Drifter", coat: "#e8a030", trim: "#5a3a20", glow: "#7affc8", cost: 0, style: "coat" },
  { id: "tide", name: "Tide Blue", coat: "#2a7ad8", trim: "#e8f0f8", glow: "#7ad8ff", cost: 60, style: "hood" },
  { id: "ember", name: "Ember", coat: "#d84a3a", trim: "#2a1a18", glow: "#ffb04a", cost: 90, style: "coat" },
  { id: "moss", name: "Mossback", coat: "#4a8a4a", trim: "#d8e8b0", glow: "#c8ff5a", cost: 120, style: "hood" },
  { id: "lilac", name: "Lilac", coat: "#9a6ad8", trim: "#f0e8ff", glow: "#ff7af0", cost: 150, style: "coat" },
  { id: "diver", name: "Night Diver", coat: "#2a2e3a", trim: "#ffcf3a", glow: "#ffe24a", cost: 200, style: "suit" },
  { id: "coral", name: "Coral", coat: "#ff7a6a", trim: "#fff0d8", glow: "#5affe8", cost: 240, style: "hood" },
  { id: "frost", name: "Frost", coat: "#d8ecf8", trim: "#5a8ab0", glow: "#a8e8ff", cost: 280, style: "coat" },
  { id: "lantern", name: "Lantern", coat: "#ffcf3a", trim: "#3a2a18", glow: "#ff8a2a", cost: 330, style: "coat" },
  { id: "abyss", name: "Abyss", coat: "#1a2a4a", trim: "#3ae0ff", glow: "#3ae0ff", cost: 400, style: "suit" },
  { id: "rose", name: "Rose Gold", coat: "#e8a8a0", trim: "#c8823a", glow: "#ffd0e0", cost: 480, style: "hood" },
  { id: "ghost", name: "Pale Ghost", coat: "#f4f4f0", trim: "#8a8a90", glow: "#ffffff", cost: 600, style: "coat" },
];
export const skinById = (id: string) => SKINS.find((s) => s.id === id) ?? SKINS[0];
