// Lanternlost — the 20 floors of the halls. Every world has its own floor (damp carpet, pool tiles, concrete, wood,
// moss, linoleum, a checker mall floor, metal grates, a neon arcade carpet, white void tiles), its own walls (old
// wallpaper, tiles, office panels, concrete with a yellow stripe, green school lockers, server racks, velvet), the
// colour of its lamps, how dark it is and how much the lamps flicker, how its floor plan is built (cell size, how many
// rooms open into each other, how many long halls, how many loops), what stands in its rooms (wall stubs, cubicles,
// pillars, pools, planters, lockers, shelves, machines, seats, belts), the hazard on its floor (puddles, sparking
// wires, trains, steam vents, ice, conveyor belts), the dust in its air, the thing that walks it and the others that
// join it later, where you can hide, and its music. Stages 1–1000 walk through them 50 at a time; after that the
// remix stages mix two worlds (one's look and music with the other's floor plan and what walks it).

export type FloorKind = "carpet" | "tile" | "concrete" | "wood" | "pool" | "moss" | "lino" | "checker" | "grate" | "neon" | "void";
export type WallKind = "paper" | "tile" | "panel" | "concrete" | "lockers" | "racks" | "wood" | "glass" | "neon" | "velvet" | "metal" | "void";
export type Layout = "stubs" | "pools" | "cubicles" | "pillars" | "planters" | "lockers" | "doors" | "racks" | "pits" | "plants" | "machines" | "platform" | "beds" | "cabins" | "shelves" | "baths" | "seats" | "belts" | "mixed";
export type Hazard = "none" | "puddle" | "sparks" | "train" | "steam" | "ice" | "conveyor";
export type MonKind = "hummer" | "grinner" | "skitter" | "mimic" | "drifter" | "echo" | "watcher" | "howler" | "warden";
export type Motes = "dust" | "spores" | "snow" | "steam" | "sparks" | "static" | "bubbles";
export type Band = "hum" | "vapor" | "lofi" | "synth" | "musicbox" | "lounge" | "chip" | "metal" | "choir" | "glass" | "strings" | "drone";
export type Mode = "min" | "phr" | "loc" | "dim" | "whole" | "hmin" | "dor" | "maj" | "lyd";

export interface World {
  name: string;
  floor: FloorKind; floorCol: [string, string];
  wall: WallKind; wallTop: string; wallFace: [string, string]; trim: string;
  /** the lamps' colour, how dark the unlit halls are (0..1), share of rooms with a lamp burning, how much they flicker */
  lamp: string; dark: number; litK: number; flicker: number;
  /** the floor plan: cell size in tiles, chance two rooms open into one, share of hall cells, extra loops */
  cell: number; merge: number; hall: number; braid: number;
  layout: Layout; hazard: Hazard; motes: Motes;
  /** what walks this floor, and what joins it on later stages */
  main: MonKind; extra: MonKind[];
  /** where you can hide here */
  nook: string;
  band: Band; mode: Mode; root: number; bpm: number;
  /** the boss of this world */
  boss: string;
}

export const PER_WORLD = 50;
export const DESIGNED = 1000;

export const WORLDS: World[] = [
  { name: "Yellow Halls", floor: "carpet", floorCol: ["#8c7c3c", "#7f6f33"], wall: "paper", wallTop: "#e2d27a", wallFace: ["#cdbb5e", "#bba84f"], trim: "#6a5a2a",
    lamp: "#fff3c4", dark: 0.9, litK: 0.85, flicker: 0.3, cell: 6, merge: 0.35, hall: 0.15, braid: 0.3, layout: "stubs", hazard: "puddle", motes: "dust",
    main: "hummer", extra: ["skitter", "grinner", "mimic"], nook: "cabinet", band: "hum", mode: "loc", root: 45, bpm: 64, boss: "THE NIGHT MANAGER" },
  { name: "Pool Rooms", floor: "pool", floorCol: ["#dcf0f2", "#c4e2e8"], wall: "tile", wallTop: "#eef8fa", wallFace: ["#d0e8ee", "#bcdde4"], trim: "#7ab8c8",
    lamp: "#dafcff", dark: 0.86, litK: 0.9, flicker: 0.1, cell: 7, merge: 0.5, hall: 0.1, braid: 0.35, layout: "pools", hazard: "puddle", motes: "bubbles",
    main: "drifter", extra: ["mimic", "skitter", "hummer"], nook: "changing booth", band: "glass", mode: "dor", root: 52, bpm: 70, boss: "THE LIFEGUARD" },
  { name: "Office Maze", floor: "carpet", floorCol: ["#4c5464", "#444b5a"], wall: "panel", wallTop: "#bcc0c8", wallFace: ["#9ca2ac", "#8c929c"], trim: "#5a606a",
    lamp: "#eaf4ff", dark: 0.9, litK: 0.75, flicker: 0.4, cell: 6, merge: 0.55, hall: 0.15, braid: 0.35, layout: "cubicles", hazard: "sparks", motes: "dust",
    main: "hummer", extra: ["watcher", "skitter", "grinner"], nook: "filing cabinet", band: "lofi", mode: "dor", root: 50, bpm: 78, boss: "THE SUPERVISOR" },
  { name: "Parking Deck", floor: "concrete", floorCol: ["#4c4c4a", "#434341"], wall: "concrete", wallTop: "#7e7e7a", wallFace: ["#62625e", "#565652"], trim: "#d8b83a",
    lamp: "#ffeab2", dark: 0.93, litK: 0.6, flicker: 0.5, cell: 8, merge: 0.7, hall: 0.05, braid: 0.4, layout: "pillars", hazard: "none", motes: "dust",
    main: "howler", extra: ["watcher", "hummer", "skitter"], nook: "parked car", band: "metal", mode: "phr", root: 41, bpm: 84, boss: "THE ATTENDANT" },
  { name: "Dead Mall", floor: "checker", floorCol: ["#dcd4c8", "#3c3836"], wall: "panel", wallTop: "#e6bccc", wallFace: ["#cc9cb0", "#bc8ea2"], trim: "#5ad8c8",
    lamp: "#ffdaf2", dark: 0.88, litK: 0.8, flicker: 0.3, cell: 7, merge: 0.6, hall: 0.2, braid: 0.3, layout: "planters", hazard: "puddle", motes: "dust",
    main: "mimic", extra: ["grinner", "hummer", "watcher"], nook: "photo booth", band: "vapor", mode: "maj", root: 53, bpm: 72, boss: "THE MALL COP" },
  { name: "Night School", floor: "lino", floorCol: ["#aca494", "#9e9686"], wall: "lockers", wallTop: "#82a890", wallFace: ["#5c8c70", "#507e64"], trim: "#dcd4b4",
    lamp: "#f2ffe2", dark: 0.9, litK: 0.7, flicker: 0.4, cell: 6, merge: 0.3, hall: 0.35, braid: 0.3, layout: "lockers", hazard: "none", motes: "dust",
    main: "grinner", extra: ["hummer", "howler", "skitter"], nook: "locker", band: "musicbox", mode: "min", root: 57, bpm: 76, boss: "THE HALL MONITOR" },
  { name: "Hotel Corridors", floor: "carpet", floorCol: ["#6c2024", "#5c1a1e"], wall: "paper", wallTop: "#ccac7c", wallFace: ["#aa845c", "#9a724e"], trim: "#dcb45c",
    lamp: "#ffdaa4", dark: 0.9, litK: 0.75, flicker: 0.2, cell: 6, merge: 0.15, hall: 0.5, braid: 0.25, layout: "doors", hazard: "none", motes: "dust",
    main: "hummer", extra: ["drifter", "watcher", "grinner"], nook: "linen closet", band: "lounge", mode: "dor", root: 48, bpm: 88, boss: "THE CONCIERGE" },
  { name: "Server Basement", floor: "grate", floorCol: ["#2c3634", "#242c2a"], wall: "racks", wallTop: "#3e4e4c", wallFace: ["#283230", "#202a28"], trim: "#3aff8a",
    lamp: "#8cffca", dark: 0.94, litK: 0.55, flicker: 0.5, cell: 6, merge: 0.4, hall: 0.25, braid: 0.3, layout: "racks", hazard: "sparks", motes: "static",
    main: "skitter", extra: ["watcher", "hummer", "mimic"], nook: "rack cabinet", band: "synth", mode: "phr", root: 46, bpm: 96, boss: "THE SYSADMIN" },
  { name: "Pastel Playroom", floor: "carpet", floorCol: ["#eabaca", "#daaaba"], wall: "paper", wallTop: "#bcdcf4", wallFace: ["#9cc4e4", "#8cb4d4"], trim: "#ffe28c",
    lamp: "#fff2fa", dark: 0.88, litK: 0.8, flicker: 0.2, cell: 6, merge: 0.45, hall: 0.15, braid: 0.35, layout: "pits", hazard: "none", motes: "dust",
    main: "grinner", extra: ["mimic", "drifter", "skitter"], nook: "play tunnel", band: "musicbox", mode: "whole", root: 60, bpm: 80, boss: "THE BALLOON KEEPER" },
  { name: "Overgrown Atrium", floor: "moss", floorCol: ["#3c5c36", "#34522e"], wall: "glass", wallTop: "#7e9e7e", wallFace: ["#5c7c5e", "#507052"], trim: "#aadc9a",
    lamp: "#daffca", dark: 0.9, litK: 0.7, flicker: 0.1, cell: 7, merge: 0.6, hall: 0.1, braid: 0.35, layout: "plants", hazard: "puddle", motes: "spores",
    main: "skitter", extra: ["drifter", "howler", "grinner"], nook: "hedge", band: "glass", mode: "dor", root: 55, bpm: 68, boss: "THE GROUNDSKEEPER" },
  { name: "Laundromat", floor: "tile", floorCol: ["#ccc4b4", "#bcb4a4"], wall: "tile", wallTop: "#dce4ec", wallFace: ["#accadc", "#9cbacc"], trim: "#ff8c5c",
    lamp: "#f2faff", dark: 0.88, litK: 0.8, flicker: 0.45, cell: 6, merge: 0.5, hall: 0.2, braid: 0.3, layout: "machines", hazard: "puddle", motes: "bubbles",
    main: "drifter", extra: ["mimic", "hummer", "skitter"], nook: "big dryer", band: "lofi", mode: "dor", root: 50, bpm: 74, boss: "THE LAUNDRESS" },
  { name: "Last Subway", floor: "concrete", floorCol: ["#5c5852", "#504c46"], wall: "tile", wallTop: "#ccc4a4", wallFace: ["#aca484", "#9c9474"], trim: "#3c8cdc",
    lamp: "#ffeac2", dark: 0.92, litK: 0.6, flicker: 0.4, cell: 7, merge: 0.55, hall: 0.25, braid: 0.3, layout: "platform", hazard: "train", motes: "dust",
    main: "howler", extra: ["hummer", "skitter", "watcher"], nook: "ticket booth", band: "metal", mode: "loc", root: 43, bpm: 92, boss: "THE CONDUCTOR" },
  { name: "Night Ward", floor: "lino", floorCol: ["#7caaa2", "#6c9a90"], wall: "tile", wallTop: "#dceae4", wallFace: ["#b2cec6", "#a2beb6"], trim: "#5cdab2",
    lamp: "#e2fff6", dark: 0.92, litK: 0.6, flicker: 0.55, cell: 6, merge: 0.3, hall: 0.35, braid: 0.3, layout: "beds", hazard: "sparks", motes: "dust",
    main: "skitter", extra: ["grinner", "watcher", "drifter"], nook: "curtain bay", band: "drone", mode: "dim", root: 46, bpm: 60, boss: "THE MATRON" },
  { name: "Snow Lodge", floor: "wood", floorCol: ["#6c4c32", "#60422a"], wall: "wood", wallTop: "#eaf2fa", wallFace: ["#8c6242", "#7c5636"], trim: "#cceaff",
    lamp: "#ffe2b4", dark: 0.9, litK: 0.75, flicker: 0.1, cell: 7, merge: 0.4, hall: 0.2, braid: 0.3, layout: "cabins", hazard: "ice", motes: "snow",
    main: "howler", extra: ["drifter", "grinner", "hummer"], nook: "ski locker", band: "glass", mode: "dor", root: 59, bpm: 70, boss: "THE INNKEEPER" },
  { name: "Neon Arcade", floor: "neon", floorCol: ["#1c1232", "#180e2a"], wall: "neon", wallTop: "#2e1e4e", wallFace: ["#20143a", "#1a1030"], trim: "#ff3ada",
    lamp: "#caa2ff", dark: 0.93, litK: 0.7, flicker: 0.6, cell: 6, merge: 0.55, hall: 0.15, braid: 0.35, layout: "machines", hazard: "sparks", motes: "static",
    main: "mimic", extra: ["watcher", "grinner", "howler"], nook: "arcade booth", band: "chip", mode: "min", root: 52, bpm: 112, boss: "THE PRIZE KEEPER" },
  { name: "Endless Library", floor: "wood", floorCol: ["#4c3622", "#402e1c"], wall: "wood", wallTop: "#6e4e2e", wallFace: ["#4e341c", "#422c16"], trim: "#dcb46c",
    lamp: "#ffda92", dark: 0.92, litK: 0.65, flicker: 0.2, cell: 7, merge: 0.5, hall: 0.15, braid: 0.3, layout: "shelves", hazard: "none", motes: "dust",
    main: "drifter", extra: ["skitter", "watcher", "grinner"], nook: "reading nook", band: "choir", mode: "phr", root: 48, bpm: 62, boss: "THE ARCHIVIST" },
  { name: "Steam Baths", floor: "tile", floorCol: ["#3c6c76", "#34606a"], wall: "tile", wallTop: "#bcdcdc", wallFace: ["#8cb4b8", "#7ca4a8"], trim: "#eaca8c",
    lamp: "#d2f2ff", dark: 0.9, litK: 0.7, flicker: 0.15, cell: 7, merge: 0.5, hall: 0.15, braid: 0.35, layout: "baths", hazard: "steam", motes: "steam",
    main: "skitter", extra: ["drifter", "mimic", "howler"], nook: "sauna stall", band: "glass", mode: "phr", root: 50, bpm: 66, boss: "THE BATH KEEPER" },
  { name: "Empty Cinema", floor: "carpet", floorCol: ["#3c101a", "#320c16"], wall: "velvet", wallTop: "#5c1c26", wallFace: ["#3c0c16", "#320a12"], trim: "#eac262",
    lamp: "#ffd2a2", dark: 0.94, litK: 0.55, flicker: 0.3, cell: 8, merge: 0.6, hall: 0.15, braid: 0.3, layout: "seats", hazard: "none", motes: "dust",
    main: "grinner", extra: ["mimic", "watcher", "hummer"], nook: "velvet curtain", band: "strings", mode: "hmin", root: 50, bpm: 72, boss: "THE PROJECTIONIST" },
  { name: "Conveyor Factory", floor: "grate", floorCol: ["#4c4842", "#423e38"], wall: "metal", wallTop: "#8c867a", wallFace: ["#6c665c", "#605a50"], trim: "#ffb22e",
    lamp: "#ffda92", dark: 0.92, litK: 0.65, flicker: 0.4, cell: 7, merge: 0.5, hall: 0.2, braid: 0.3, layout: "belts", hazard: "conveyor", motes: "sparks",
    main: "hummer", extra: ["howler", "skitter", "watcher"], nook: "crate stack", band: "metal", mode: "loc", root: 41, bpm: 100, boss: "THE FOREMAN" },
  { name: "The Void Lobby", floor: "void", floorCol: ["#dadada", "#cacaca"], wall: "void", wallTop: "#f2f2f2", wallFace: ["#bababa", "#aaaaaa"], trim: "#ff2a3a",
    lamp: "#ffffff", dark: 0.95, litK: 0.5, flicker: 0.7, cell: 6, merge: 0.4, hall: 0.25, braid: 0.35, layout: "mixed", hazard: "sparks", motes: "static",
    main: "hummer", extra: ["grinner", "skitter", "drifter", "howler", "mimic", "watcher"], nook: "white door", band: "choir", mode: "loc", root: 42, bpm: 64, boss: "THE LOBBY ITSELF" },
];

export const MON_NAME: Record<MonKind, string> = {
  hummer: "The Hummer", grinner: "The Grinner", skitter: "The Skitter", mimic: "The Mimic", drifter: "The Drifter", echo: "Your Echo", watcher: "The Watcher", howler: "The Howlers", warden: "The Warden",
};
/** the Field Journal: what each thing is and how to live through it */
export const MON_NOTE: Record<MonKind, string> = {
  hummer: "A tall shape with a buzzing tube of light for a head. It walks the halls, sees far down a straight corridor and hears you run. Break its line of sight and hide.",
  grinner: "Only a grin in the dark. It moves when your lantern is not on it — turn and face it, and it freezes. Walk right up to it and it melts back into the dark.",
  skitter: "Blind, quick and many-legged. It hunts by sound alone: sprinting is loud, a slow sneak is silent. It loses you fast once you go quiet.",
  mimic: "It sits on the floor pretending to be a glimmer — its glow pulses a little too red. Get close and it bites, then chases you for a few seconds.",
  drifter: "A pale sheet that drifts through walls, slowly, always towards you. Your lantern pushes it back; a flare sends it away.",
  echo: "Your own shadow, walking your exact path a few seconds behind you. Don't stop, don't double back. A flare makes it wait.",
  watcher: "An eye in the wall that sweeps its gaze. It can't touch you — but if it sees you it calls everything on the floor to where you stand.",
  howler: "Lean hounds that hunt in pairs. Very fast, but they tire: outlast a sprint, then they pant and you can slip away.",
  warden: "The keeper of this floor: huge, with a lamp that sees far. When it sees you it charges in a straight line — step aside and it slams into the wall.",
};
