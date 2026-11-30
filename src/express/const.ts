// Shared sizes for Runaway Toy Express (metres). The game draws in the train's frame: +z is towards the locomotive,
// the car roofs are at DECK, and the three lanes run along the roofs. Screen-left is +x.
export const LANE = 1.35;
export const laneX = (l: number) => -l * LANE;
export const DECK = 4;
/** the space between two coupled cars (a normal step across) */
export const GAP = 1.3;
/** how far ahead the train and the obstacles are built, and how far behind they're kept */
export const AHEAD = 230, BEHIND = 30;
/** Rivet's body */
export const HERO_W = 0.34, HERO_H = 1.55, SLIDE_H = 0.7;
/** jumping */
export const JUMP_V = 9.6, GRAVITY = 27;
/** the highest step up onto the next car that Rivet hops by himself */
export const STEP_UP = 0.8;

export type CarType = "box" | "flat" | "tank" | "cattle" | "gondola" | "coach" | "mail" | "crane" | "caboose" | "tender" | "loco";
export const CAR_LEN: Record<CarType, number> = { box: 13.2, flat: 13.2, tank: 12, cattle: 13.2, gondola: 12, coach: 15, mail: 14, crane: 13.2, caboose: 10, tender: 9, loco: 16 };
/** the walkable roof height of each car (the locomotive has none: it's the finish) */
export const CAR_DECK: Record<CarType, number> = { box: DECK, flat: DECK, tank: DECK, cattle: 3.5, gondola: 3.6, coach: 4.2, mail: DECK, crane: DECK, caboose: DECK, tender: 3.7, loco: 5.18 };
