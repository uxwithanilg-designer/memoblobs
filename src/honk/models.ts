// Honk Out — the cast and the kit: the twenty vehicle types (how many cells long and how many seats), the passenger
// looks, building styles, trees and street things the districts are dressed with. The models themselves are built
// from smooth shapes in src/honk/shapes.ts.
export type VType = "mini" | "tuktuk" | "sedan" | "taxi" | "police" | "sport" | "jeep" | "hatch" | "pickup" | "van" | "ambulance" | "icecream" | "tractor" | "limo" | "bus" | "school" | "truck" | "fire" | "garbage" | "camper";
export const VSPEC: Record<VType, { len: 1 | 2 | 3; seats: number; name: string }> = {
  mini: { len: 1, seats: 2, name: "Mini" }, tuktuk: { len: 1, seats: 2, name: "Tuk-tuk" },
  sedan: { len: 2, seats: 4, name: "Sedan" }, taxi: { len: 2, seats: 4, name: "Taxi" }, police: { len: 2, seats: 4, name: "Police car" }, sport: { len: 2, seats: 3, name: "Sports car" },
  jeep: { len: 2, seats: 4, name: "Jeep" }, hatch: { len: 2, seats: 4, name: "Hatchback" }, pickup: { len: 2, seats: 3, name: "Pickup" }, van: { len: 2, seats: 6, name: "Van" },
  ambulance: { len: 2, seats: 4, name: "Ambulance" }, icecream: { len: 2, seats: 4, name: "Ice-cream van" }, tractor: { len: 2, seats: 2, name: "Tractor" },
  limo: { len: 3, seats: 6, name: "Limo" }, bus: { len: 3, seats: 8, name: "Bus" }, school: { len: 3, seats: 8, name: "School bus" }, truck: { len: 3, seats: 6, name: "Truck" },
  fire: { len: 3, seats: 6, name: "Fire truck" }, garbage: { len: 3, seats: 6, name: "Garbage truck" }, camper: { len: 3, seats: 6, name: "Camper" },
};
export type PStyle = "kid" | "adult" | "granny" | "worker" | "tourist" | "robot" | "elf" | "witch" | "astro" | "chef" | "cowboy" | "beanie" | "cap" | "bun" | "punk" | "king";
export type BStyle = "house" | "shop" | "tower" | "apartment" | "cabin" | "adobe" | "pagoda" | "castle" | "barn" | "lighthouse" | "neon" | "dome" | "hut" | "spooky" | "ginger";
export type TreeKind = "round" | "pine" | "palm" | "blossom" | "autumn" | "snow" | "cactus" | "dead" | "candy" | "crystal";
export type PropKind = "lamp" | "bench" | "hydrant" | "cone" | "barrier" | "bush" | "flowers" | "trash" | "mailbox" | "fountain" | "pumpkin" | "snowman" | "umbrella" | "crate" | "planter" | "sign";
