// Dressing an island: the village around the wish tree (houses in the island's style, the snack shack, lamps, benches,
// flower beds, villagers), the lighthouse on the hill, the pier with its dock reaching out over the water, fields on the
// farm, a grove of big trees, ruins, beach umbrellas, boats and shells, and plants scattered over every meadow — all
// kept off the paths and the zones' play floors. Returns the landmarks the phases use.
import type { Island } from "./islands";
import { houseModel } from "./models";
import { mulberry, type Terrain, type Zone } from "./terrain";
import type { World } from "./world";

export interface Landmarks {
  tree: { x: number; z: number; y: number }; cafe: { x: number; z: number; y: number; ry: number }; light: { x: number; z: number; y: number };
  dockEnd: { x: number; z: number; y: number; ang: number }; houses: { x: number; z: number; y: number; ry: number; slot: number }[];
}
const pickC = (R: () => number, a: string[]) => a[Math.floor(R() * a.length) % a.length];

export function dressIsland(world: World, T: Terrain, isl: Island, seed: number, lite: boolean): Landmarks {
  const R = mulberry(seed * 13 + 5);
  const zone = (t: Zone["tag"]) => T.zones.find((z) => z.tag === t)!;
  const v = zone("village"), hill = zone("hill"), pier = zone("pier");
  const H = (x: number, z: number) => T.height(x, z);
  // the wish tree in the middle of the village, the snack shack beside it
  const tree = { x: v.x, z: v.z, y: H(v.x, v.z) };
  world.batch("wishtree", 1).add(tree.x, tree.y - 0.2, tree.z, R() * 6, 1, isl.id === "ember" ? "#FF8A5A" : isl.id === "frost" ? "#BFEFFF" : isl.id === "crystal" ? "#C8A8FF" : isl.id === "candy" ? "#FFB0E0" : "#7ADA6A", undefined, undefined);
  world.batch("wishtree").color(0, undefined, undefined, undefined);
  world.addCol(tree.x, tree.z, 2.2, 12);
  const ca = Math.atan2(-v.z, -v.x) + 0.6, cr = 11;
  const cafe = { x: v.x + Math.cos(ca) * cr, z: v.z + Math.sin(ca) * cr, y: 0, ry: -ca - Math.PI / 2 };
  cafe.y = H(cafe.x, cafe.z);
  world.batch("cafe", 1).add(cafe.x, cafe.y, cafe.z, Math.atan2(v.x - cafe.x, v.z - cafe.z), 1, pickC(R, isl.houseB), pickC(R, isl.houseB));
  cafe.ry = Math.atan2(v.x - cafe.x, v.z - cafe.z);
  world.addCol(cafe.x - Math.sin(cafe.ry) * 1.0, cafe.z - Math.cos(cafe.ry) * 1.0, 2.6, 4);
  // houses in a loose ring, doors toward the tree
  const houses: Landmarks["houses"] = [], hb = world.batch(houseModel(isl.house), 24), nH = lite ? 8 : 11;
  for (let i = 0; i < nH; i++) {
    const a = (i / nH) * Math.PI * 2 + R() * 0.2, r = 17 + R() * 6, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r;
    if (Math.hypot(x - cafe.x, z - cafe.z) < 7 || T.pathDist(x, z) < 3.5 || H(x, z) < 0.6) continue;
    const y = H(x, z), ry = Math.atan2(v.x - x, v.z - z), s = 0.85 + R() * 0.3;
    houses.push({ x, z, y, ry, slot: hb.add(x, y - 0.1, z, ry, s, pickC(R, isl.houseA), pickC(R, isl.houseB)) });
    world.addCol(x, z, 2.3 * s, 5);
  }
  const lampB = world.batch(isl.id === "blossom" ? "lantern" : "lamp", 24), benchB = world.batch("bench", 12), flowerB = world.batch("flowers", 260);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.3, x = v.x + Math.cos(a) * 9, z = v.z + Math.sin(a) * 9; if (Math.hypot(x - cafe.x, z - cafe.z) > 4) { lampB.add(x, H(x, z), z, a); world.addCol(x, z, 0.3, 3); } }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + 0.9, x = v.x + Math.cos(a) * 6.5, z = v.z + Math.sin(a) * 6.5; if (Math.hypot(x - cafe.x, z - cafe.z) > 5) benchB.add(x, H(x, z), z, -a + Math.PI / 2); }
  for (let i = 0; i < 26; i++) { const a = R() * 6.28, r = 3.2 + R() * 1.4; flowerB.add(v.x + Math.cos(a) * r, H(v.x + Math.cos(a) * r, v.z + Math.sin(a) * r), v.z + Math.sin(a) * r, R() * 6, 1, pickC(R, isl.houseB), pickC(R, isl.villagers)); }
  // the lighthouse on the hill
  const la = Math.atan2(hill.z, hill.x), light = { x: hill.x + Math.cos(la) * 9, z: hill.z + Math.sin(la) * 9, y: 0 };
  light.y = H(light.x, light.z);
  world.batch("lighthouse", 1).add(light.x, light.y - 0.2, light.z, 0, 1);
  world.addCol(light.x, light.z, 2.1, 14);
  // the pier: dock planks from the zone out over the water
  const pa = pier.ang, db = world.batch("dock", 12);
  let dx = pier.x + Math.cos(pa) * 6, dz = pier.z + Math.sin(pa) * 6, endY = 0.9;
  for (let k = 0; k < 9; k++) { const y = Math.max(0.75, Math.min(1.6, H(dx, dz) + 0.25)); endY = y; db.add(dx, y, dz, -pa + Math.PI / 2, 1); dx += Math.cos(pa) * 3.9; dz += Math.sin(pa) * 3.9; }
  const dockEnd = { x: dx - Math.cos(pa) * 3.9, z: dz - Math.sin(pa) * 3.9, y: endY + 0.1, ang: pa };
  world.batch("barrel", 40).add(dockEnd.x + Math.cos(pa + 1.6) * 1.1, dockEnd.y, dockEnd.z + Math.sin(pa + 1.6) * 1.1, 0, 0.7);
  world.batch("rowboat", 10).add(dockEnd.x + Math.cos(pa - 1.57) * 3.2, -0.1, dockEnd.z + Math.sin(pa - 1.57) * 3.2, -pa, 1, pickC(R, isl.houseB));
  // fields on the farm, trees in the grove, stones in the ruins, umbrellas on the beach
  const farm = zone("farm"), grove = zone("grove"), ruins = zone("ruins"), beach = zone("beach"), cove = zone("cove");
  const plantIds = isl.plants, bigIds = isl.big;
  const cropId = isl.id === "harvest" ? "wheat" : isl.id === "candy" ? "gumdrop" : isl.id === "frost" ? "snowrock" : isl.id === "ember" ? "lavarock" : isl.id === "crystal" ? "glowshroom" : isl.id === "cloud" ? "sunflower" : "pumpkin";
  const cropB = world.batch(cropId, 120);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 9; j++) { const fa = farm.ang + Math.PI / 2, ox = Math.cos(fa) * (j - 4) * 2.2 + Math.cos(farm.ang) * (i * 2.4 + 12), oz = Math.sin(fa) * (j - 4) * 2.2 + Math.sin(farm.ang) * (i * 2.4 + 12); const x = farm.x + ox, z = farm.z + oz; if (H(x, z) > 0.8 && T.pathDist(x, z) > 2) cropB.add(x, H(x, z), z, R() * 6, 0.9 + R() * 0.3, "#FF8A2A", "#FFC23A"); }
  const millId = isl.props.includes("windmill") ? "windmill" : isl.props.includes("ferris") ? "ferris" : isl.props.includes("crane") ? "crane" : null;
  if (millId) { const x = farm.x + Math.cos(farm.ang) * 22, z = farm.z + Math.sin(farm.ang) * 22; if (H(x, z) > 0.8) { world.batch(millId, 2).add(x, H(x, z), z, -farm.ang + Math.PI / 2, 1, isl.houseB[1]); world.addCol(x, z, 1.4, 8); } }
  const propIds = isl.props;
  const scatterProps = (zz: Zone, n: number, ids: string[], rmin: number, rmax: number) => {
    for (let i = 0; i < n; i++) {
      const id = ids[Math.floor(R() * ids.length)], a = R() * 6.28, r = rmin + R() * (rmax - rmin), x = zz.x + Math.cos(a) * r, z = zz.z + Math.sin(a) * r;
      const y = H(x, z); if (y < 0.3 && id !== "rowboat" && id !== "canoe" && id !== "buoy") continue;
      if (T.pathDist(x, z) < 2.2 || !world.free(x, z, 1.2)) continue;
      world.batch(id, 40).add(x, id === "rowboat" || id === "canoe" ? Math.max(-0.1, y) : y, z, R() * 6.28, 0.9 + R() * 0.25, pickC(R, isl.houseB), pickC(R, isl.villagers));
      if (id !== "rowboat" && id !== "canoe" && id !== "umbrella" && id !== "balloons" && id !== "kite") world.addCol(x, z, 0.55, 2);
    }
  };
  scatterProps(beach, 7, propIds.slice(0, 3), 14, 24); scatterProps(cove, 6, propIds.slice(0, 4), 14, 24); scatterProps(ruins, 6, propIds.slice(2, 6), 13, 22); scatterProps(farm, 5, propIds.slice(1, 5), 14, 22);
  if (isl.id === "mango" || isl.id === "keep") for (let i = 0; i < 6; i++) { const a = R() * 6.28, r = 14 + R() * 8, x = ruins.x + Math.cos(a) * r, z = ruins.z + Math.sin(a) * r; if (H(x, z) > 0.6 && world.free(x, z, 1.5)) { world.batch(isl.id === "keep" ? "junkpile" : "ruin", 30).add(x, H(x, z), z, R() * 6); world.addCol(x, z, 1.1, 3); } }
  for (let i = 0; i < 8; i++) { const a = R() * 6.28, r = 16 + R() * 8, x = grove.x + Math.cos(a) * r, z = grove.z + Math.sin(a) * r; if (H(x, z) > 0.8 && world.free(x, z, 2)) { const id = bigIds[Math.floor(R() * bigIds.length)]; world.batch(id, 160).add(x, H(x, z), z, R() * 6, 1 + R() * 0.4, pickC(R, [isl.grass2, isl.grass, isl.houseB[0]])); world.addCol(x, z, 0.9, 6); } }
  // plants over every meadow, beach and slope (not on paths, zone floors or under water)
  const nBig = lite ? 110 : 170, nSmall = lite ? 420 : 720;
  const tint = (id: string) => id === "blossom" ? pickC(R, ["#FFB8D0", "#FFC8DC", "#FFA8C8"]) : id === "autumntree" ? pickC(R, ["#FF9A3A", "#E8602A", "#FFC23A"]) : id === "cottontree" || id === "cloudpuff" ? pickC(R, ["#FFC2E0", "#C2E8FF", "#FFFFFF", "#FFF0B0"]) : id === "lollipop" ? pickC(R, ["#FF5A8A", "#5AC8FF", "#FFD23A", "#A87AFF"]) : id === "neonpalm" ? pickC(R, ["#FF3AC8", "#3AF2FF", "#7AFF5A"]) : pickC(R, [isl.grass2, isl.grass, "#4AA83E"]);
  for (let i = 0, tries = 0; i < nBig && tries < nBig * 8; tries++) {
    const a = R() * 6.28, r = Math.sqrt(R()) * T.R0 * 1.05, x = Math.cos(a) * r, z = Math.sin(a) * r, y = H(x, z);
    if (y < 0.7 || T.zoneCore(x, z) > 0.05 || T.pathDist(x, z) < 3 || !world.free(x, z, 2.2)) continue;
    const id = y > 1.2 ? bigIds[Math.floor(R() * bigIds.length)] : (isl.big.includes("palm") || isl.big.includes("palmbent") ? (R() < 0.5 ? "palm" : "palmbent") : bigIds[0]);
    world.batch(id, 220).add(x, y - 0.1, z, R() * 6.28, 0.8 + R() * 0.55, tint(id), pickC(R, isl.houseB)); world.addCol(x, z, id.includes("palm") ? 0.5 : 0.85, 6); i++;
  }
  for (let i = 0, tries = 0; i < nSmall && tries < nSmall * 4; tries++) {
    const a = R() * 6.28, r = Math.sqrt(R()) * T.R0 * 1.08, x = Math.cos(a) * r, z = Math.sin(a) * r, y = H(x, z);
    if (y < 0.25 || T.pathDist(x, z) < 1.6) continue;
    const core = T.zoneCore(x, z), id = plantIds[Math.floor(R() * plantIds.length)];
    const big = id === "rock" || id === "bush" || id === "ashbush" || id === "iceblock" || id === "snowrock" || id === "lavarock" || id === "crystal" || id === "crystalpink" || id === "crystalred" || id === "obsidian" || id === "junkpile" || id === "tirestack" || id === "glowshroom" || id === "cottontree" || id === "jungletree" || id === "bamboo" || id === "palm" || id === "palmbent" || id === "blossom" || id === "autumntree" || id === "snowpine" || id === "deadtree" || id === "lollipop" || id === "cloudpuff" || id === "neonpalm" || id === "candycane" || id === "lantern" || id === "lamp" || id === "rainbow";
    if (big && (core > 0.05 || !world.free(x, z, 1.4))) continue;
    if (!big && core > 0.6 && R() < 0.7) continue;
    if (y < 0.8 && big && !id.includes("palm")) continue;
    world.batch(id, id === "grass" || id === "flowers" ? 400 : 160).add(x, y - 0.05, z, R() * 6.28, 0.75 + R() * 0.5, id === "flowers" ? pickC(R, isl.villagers) : id === "rock" || id === "snowrock" ? isl.rock : tint(id), id === "flowers" ? pickC(R, isl.houseB) : pickC(R, isl.houseB));
    if (big) world.addCol(x, z, id === "rock" || id === "bush" ? 0.8 : 0.6, 2.5); i++;
  }
  // shells and starfish on every beach
  const shellB = world.batch("shellpile", 60);
  for (let i = 0; i < (lite ? 30 : 50); i++) { const a = R() * 6.28, rc = T.coast(a) * (0.9 + R() * 0.06), x = Math.cos(a) * rc, z = Math.sin(a) * rc, y = H(x, z); if (y > 0.05 && y < 0.9) shellB.add(x, y, z, R() * 6, 0.8 + R() * 0.6); }
  return { tree, cafe, light, dockEnd, houses };
}
