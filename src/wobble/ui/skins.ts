// Wobble Wheels car skins (bought with the coins collected on the tracks).
export interface Skin { id: string; name: string; price: number; body: string; rim: string; stripe?: string }
export const SKINS: Skin[] = [
  { id: "cherry", name: "Cherry Jelly", price: 0, body: "#ff4a5a", rim: "#ffd23a" },
  { id: "lime", name: "Lime Jelly", price: 300, body: "#7ad83a", rim: "#ffffff" },
  { id: "berry", name: "Berry Blue", price: 600, body: "#3a7aff", rim: "#ffd23a", stripe: "#ffffff" },
  { id: "grape", name: "Grape Fizz", price: 1000, body: "#9a5aff", rim: "#5ae8ff" },
  { id: "orange", name: "Orange Pop", price: 1500, body: "#ff8a1a", rim: "#ffffff", stripe: "#1e1e2a" },
  { id: "mint", name: "Mint Racer", price: 2200, body: "#3ae0b0", rim: "#ff5aa0" },
  { id: "bubble", name: "Bubblegum", price: 3000, body: "#ff8ad0", rim: "#ffffff", stripe: "#ffd23a" },
  { id: "lemon", name: "Lemon Zoom", price: 4000, body: "#ffe03a", rim: "#3a3a4a", stripe: "#ff4a5a" },
  { id: "night", name: "Night Rider", price: 5500, body: "#2a2a4a", rim: "#5ae8ff", stripe: "#ff3aa8" },
  { id: "gold", name: "Golden Wobble", price: 8000, body: "#ffc83a", rim: "#ffffff", stripe: "#c87a00" },
];
