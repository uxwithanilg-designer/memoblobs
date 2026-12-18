"use client";
// Picks the right engine for a game. Used by the full-screen /play?g=<slug> page and by the player on the game page.
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import type { Game, GameCard } from "@/lib/game-index";
import type { Difficulty } from "@/lib/store";
import { ARCADE_MODULES } from "@/arcade/registry";
import { audio } from "@/lib/audio";
import { soundFamily } from "@/lib/catalog";
import { thinNetwork } from "@/lib/preload";
import { loadGame } from "@/lib/catalog-data";
import type { GameCtor } from "@/arcade/ArcadeHost";
import type { CastId } from "@/arcade/engine";

const MomoShuffle = dynamic(() => import("@/games/momo-shuffle/MomoShuffle"), { ssr: false });
const RacingApp = dynamic(() => import("@/racing/ui/RacingApp"), { ssr: false });
const BrigadeApp = dynamic(() => import("@/crowd/ui/BrigadeApp"), { ssr: false });
const BoingApp = dynamic(() => import("@/boing/ui/BoingApp"), { ssr: false });
const DashApp = dynamic(() => import("@/dash/ui/DashApp"), { ssr: false });
const KikoApp = dynamic(() => import("@/jungle/ui/KikoApp"), { ssr: false });
const RollApp = dynamic(() => import("@/roll/ui/RollApp"), { ssr: false });
const EscapeApp = dynamic(() => import("@/escape/ui/EscapeApp"), { ssr: false });
const ClaylandApp = dynamic(() => import("@/clayland/ui/ClaylandApp"), { ssr: false });
const SlurpApp = dynamic(() => import("@/slurp/ui/SlurpApp"), { ssr: false });
const VineApp = dynamic(() => import("@/vine/ui/VineApp"), { ssr: false });
const JellyApp = dynamic(() => import("@/jelly/ui/JellyApp"), { ssr: false });
const RushApp = dynamic(() => import("@/rush/ui/RushApp"), { ssr: false });
const SudokuApp = dynamic(() => import("@/sudoku/ui/SudokuApp"), { ssr: false });
const OrbiApp = dynamic(() => import("@/orbi/ui/OrbiApp"), { ssr: false });
const TrailApp = dynamic(() => import("@/trail/ui/TrailApp"), { ssr: false });
const QuiltApp = dynamic(() => import("@/quilt/ui/QuiltApp"), { ssr: false });
const GlowApp = dynamic(() => import("@/glow/ui/GlowApp"), { ssr: false });
const CrownApp = dynamic(() => import("@/crown/ui/CrownApp"), { ssr: false });
const TideApp = dynamic(() => import("@/tide/ui/TideApp"), { ssr: false });
const MoonvialApp = dynamic(() => import("@/vial/ui/MoonvialApp"), { ssr: false });
const TreatApp = dynamic(() => import("@/treat/ui/TreatApp"), { ssr: false });
const SproutApp = dynamic(() => import("@/sprout/ui/SproutApp"), { ssr: false });
const RelicApp = dynamic(() => import("@/relic/ui/RelicApp"), { ssr: false });
const BreezeApp = dynamic(() => import("@/breeze/ui/BreezeApp"), { ssr: false });
const PicnicApp = dynamic(() => import("@/picnic/ui/PicnicApp"), { ssr: false });
const JadeApp = dynamic(() => import("@/jade/ui/JadeApp"), { ssr: false });
const NovaApp = dynamic(() => import("@/nova/ui/NovaApp"), { ssr: false });
const MarbleApp = dynamic(() => import("@/marble/ui/MarbleApp"), { ssr: false });
const SagaApp = dynamic(() => import("@/saga/ui/SagaApp"), { ssr: false });
const RoverApp = dynamic(() => import("@/rover/ui/RoverApp"), { ssr: false });
const HaulApp = dynamic(() => import("@/haul/ui/HaulApp"), { ssr: false });
const RumbleApp = dynamic(() => import("@/rumble/ui/RumbleApp"), { ssr: false });
const GizmoApp = dynamic(() => import("@/gizmo/ui/GizmoApp"), { ssr: false });
const WakeApp = dynamic(() => import("@/wake/ui/WakeApp"), { ssr: false });
const StormApp = dynamic(() => import("@/storm/ui/StormApp"), { ssr: false });
const ClashApp = dynamic(() => import("@/clash/ui/ClashApp"), { ssr: false });
const CrumbleApp = dynamic(() => import("@/crumble/ui/CrumbleApp"), { ssr: false });
const VanguardApp = dynamic(() => import("@/vanguard/ui/VanguardApp"), { ssr: false });
const MelonApp = dynamic(() => import("@/melon/ui/MelonApp"), { ssr: false });
const UnveilApp = dynamic(() => import("@/unveil/ui/UnveilApp"), { ssr: false });
const PupsApp = dynamic(() => import("@/pups/ui/PupsApp"), { ssr: false });
const PlankApp = dynamic(() => import("@/plank/ui/PlankApp"), { ssr: false });
const SplashApp = dynamic(() => import("@/splash/ui/SplashApp"), { ssr: false });
const RopeApp = dynamic(() => import("@/rope/ui/RopeApp"), { ssr: false });
const BandApp = dynamic(() => import("@/band/ui/BandApp"), { ssr: false });
const TacApp = dynamic(() => import("@/tac/ui/TacApp"), { ssr: false });
const BeadApp = dynamic(() => import("@/bead/ui/BeadApp"), { ssr: false });
const WiggleApp = dynamic(() => import("@/wiggle/ui/WiggleApp"), { ssr: false });
const PedalApp = dynamic(() => import("@/pedal/ui/PedalApp"), { ssr: false });
const TroveApp = dynamic(() => import("@/trove/ui/TroveApp"), { ssr: false });
const RaidApp = dynamic(() => import("@/raid/ui/RaidApp"), { ssr: false });
const GetawayApp = dynamic(() => import("@/getaway/ui/GetawayApp"), { ssr: false });
const SkyriftApp = dynamic(() => import("@/skyrift/ui/SkyriftApp"), { ssr: false });
const FlutterApp = dynamic(() => import("@/flutter/ui/FlutterApp"), { ssr: false });
const HarvestApp = dynamic(() => import("@/harvest/ui/HarvestApp"), { ssr: false });
const ChopApp = dynamic(() => import("@/chop/ui/ChopApp"), { ssr: false });
const GinApp = dynamic(() => import("@/gin/ui/GinApp"), { ssr: false });
const SpiderApp = dynamic(() => import("@/spider/ui/SpiderApp"), { ssr: false });
const SpadesApp = dynamic(() => import("@/spades/ui/SpadesApp"), { ssr: false });
const HoldemApp = dynamic(() => import("@/holdem/ui/HoldemApp"), { ssr: false });
const ExpressApp = dynamic(() => import("@/express/ui/ExpressApp"), { ssr: false });
const JetApp = dynamic(() => import("@/jet/ui/JetApp"), { ssr: false });
const BrawlApp = dynamic(() => import("@/brawl/ui/BrawlApp"), { ssr: false });
const StandApp = dynamic(() => import("@/stand/ui/StandApp"), { ssr: false });
const NightsApp = dynamic(() => import("@/nights/ui/NightsApp"), { ssr: false });
const IslesApp = dynamic(() => import("@/isles/ui/IslesApp"), { ssr: false });
const CommandoApp = dynamic(() => import("@/commando/ui/CommandoApp"), { ssr: false });
const RivalsApp = dynamic(() => import("@/rivals/ui/RivalsApp"), { ssr: false });
const MoonApp = dynamic(() => import("@/moon/ui/MoonApp"), { ssr: false });
const FinleyApp = dynamic(() => import("@/finley/ui/ReefApp"), { ssr: false });
const SugarApp = dynamic(() => import("@/sugar/ui/SugarApp"), { ssr: false });
const SinkApp = dynamic(() => import("@/sink/ui/SinkApp"), { ssr: false });
const WishApp = dynamic(() => import("@/wish/ui/WishApp"), { ssr: false });
const SirenApp = dynamic(() => import("@/siren/ui/SirenApp"), { ssr: false });
const TankjackApp = dynamic(() => import("@/tankjack/ui/TankjackApp"), { ssr: false });
const BoltApp = dynamic(() => import("@/bolt/ui/BoltApp"), { ssr: false });
const ValetApp = dynamic(() => import("@/valet/ui/ValetApp"), { ssr: false });
const FangApp = dynamic(() => import("@/fang/ui/FangApp"), { ssr: false });
const ThunderApp = dynamic(() => import("@/thunder/ui/ThunderApp"), { ssr: false });
const VaultApp = dynamic(() => import("@/vault/ui/VaultApp"), { ssr: false });
const BurrowApp = dynamic(() => import("@/burrow/ui/BurrowApp"), { ssr: false });
const ReefApp = dynamic(() => import("@/reef/ui/ReefApp"), { ssr: false });
const HonkApp = dynamic(() => import("@/honk/ui/HonkApp"), { ssr: false });
const OrbitApp = dynamic(() => import("@/orbit/ui/OrbitApp"), { ssr: false });
const CodefallApp = dynamic(() => import("@/codefall/ui/CodefallApp"), { ssr: false });
const PulsewingApp = dynamic(() => import("@/pulsewing/ui/PulsewingApp"), { ssr: false });
const RustbowlApp = dynamic(() => import("@/rustbowl/ui/RustbowlApp"), { ssr: false });
const SkydartApp = dynamic(() => import("@/skydart/ui/SkydartApp"), { ssr: false });
const GloamApp = dynamic(() => import("@/gloam/ui/GloamApp"), { ssr: false });
const CoachApp = dynamic(() => import("@/coach/ui/CoachApp"), { ssr: false });
const RibbonApp = dynamic(() => import("@/ribbon/ui/RibbonApp"), { ssr: false });
const GrinApp = dynamic(() => import("@/grin/ui/GrinApp"), { ssr: false });
const BrineApp = dynamic(() => import("@/brine/ui/BrineApp"), { ssr: false });
const UmbraApp = dynamic(() => import("@/umbra/ui/UmbraApp"), { ssr: false });
const RouteApp = dynamic(() => import("@/route/ui/RouteApp"), { ssr: false });
const BlvdApp = dynamic(() => import("@/blvd/ui/BlvdApp"), { ssr: false });
const AfterApp = dynamic(() => import("@/after/ui/AfterApp"), { ssr: false });
const LanternApp = dynamic(() => import("@/lantern/ui/LanternApp"), { ssr: false });
const BlockboundApp = dynamic(() => import("@/bound/ui/BlockboundApp"), { ssr: false });
const FlareApp = dynamic(() => import("@/flare/ui/FlareApp"), { ssr: false });
const HushwaterApp = dynamic(() => import("@/hush/ui/HushwaterApp"), { ssr: false });
const CoilApp = dynamic(() => import("@/coil/ui/CoilApp"), { ssr: false });
const AfterhumApp = dynamic(() => import("@/hum/ui/AfterhumApp"), { ssr: false });
const AshkeepApp = dynamic(() => import("@/keep/ui/AshkeepApp"), { ssr: false });
const HollowApp = dynamic(() => import("@/hollow/ui/HollowApp"), { ssr: false });
const CubecakeApp = dynamic(() => import("@/cubecake/ui/CubecakeApp"), { ssr: false });
const BladeApp = dynamic(() => import("@/blade/ui/BladeApp"), { ssr: false });
const HordeApp = dynamic(() => import("@/horde/ui/HordeApp"), { ssr: false });
const StickApp = dynamic(() => import("@/stick/ui/StickApp"), { ssr: false });
const HuntApp = dynamic(() => import("@/hunt/ui/HuntApp"), { ssr: false });
const TwinkleApp = dynamic(() => import("@/twinkle/ui/TwinkleApp"), { ssr: false });
const SiegeApp = dynamic(() => import("@/siege/ui/SiegeApp"), { ssr: false });
const WobbleApp = dynamic(() => import("@/wobble/ui/WobbleApp"), { ssr: false });
const MossApp = dynamic(() => import("@/moss/ui/MossApp"), { ssr: false });
const ArcadeHost = dynamic(() => import("@/arcade/ArcadeHost").then((m) => m.ArcadeHost), { ssr: false });

/** each engine's code (the same chunks the players below load) */
const ENGINE_CODE: Record<string, () => Promise<unknown>> = {
  momo: () => import("@/games/momo-shuffle/MomoShuffle"),
  racing: () => import("@/racing/ui/RacingApp"),
  brigade: () => import("@/crowd/ui/BrigadeApp"),
  boing: () => import("@/boing/ui/BoingApp"),
  dash: () => import("@/dash/ui/DashApp"),
  jungle: () => import("@/jungle/ui/KikoApp"),
  roll: () => import("@/roll/ui/RollApp"),
  escape: () => import("@/escape/ui/EscapeApp"),
  clayland: () => import("@/clayland/ui/ClaylandApp"),
  slurp: () => import("@/slurp/ui/SlurpApp"),
  vine: () => import("@/vine/ui/VineApp"),
  jelly: () => import("@/jelly/ui/JellyApp"),
  rush: () => import("@/rush/ui/RushApp"),
  sudoku: () => import("@/sudoku/ui/SudokuApp"),
  orbi: () => import("@/orbi/ui/OrbiApp"),
  trail: () => import("@/trail/ui/TrailApp"),
  quilt: () => import("@/quilt/ui/QuiltApp"),
  glow: () => import("@/glow/ui/GlowApp"),
  crown: () => import("@/crown/ui/CrownApp"),
  tide: () => import("@/tide/ui/TideApp"),
  vial: () => import("@/vial/ui/MoonvialApp"),
  treat: () => import("@/treat/ui/TreatApp"),
  sprout: () => import("@/sprout/ui/SproutApp"),
  relic: () => import("@/relic/ui/RelicApp"),
  breeze: () => import("@/breeze/ui/BreezeApp"),
  picnic: () => import("@/picnic/ui/PicnicApp"),
  jade: () => import("@/jade/ui/JadeApp"),
  nova: () => import("@/nova/ui/NovaApp"),
  marble: () => import("@/marble/ui/MarbleApp"),
  saga: () => import("@/saga/ui/SagaApp"),
  rover: () => import("@/rover/ui/RoverApp"),
  haul: () => import("@/haul/ui/HaulApp"),
  rumble: () => import("@/rumble/ui/RumbleApp"),
  gizmo: () => import("@/gizmo/ui/GizmoApp"),
  wake: () => import("@/wake/ui/WakeApp"),
  storm: () => import("@/storm/ui/StormApp"),
  clash: () => import("@/clash/ui/ClashApp"),
  crumble: () => import("@/crumble/ui/CrumbleApp"),
  vanguard: () => import("@/vanguard/ui/VanguardApp"),
  melon: () => import("@/melon/ui/MelonApp"),
  unveil: () => import("@/unveil/ui/UnveilApp"),
  pups: () => import("@/pups/ui/PupsApp"),
  plank: () => import("@/plank/ui/PlankApp"),
  splash: () => import("@/splash/ui/SplashApp"),
  rope: () => import("@/rope/ui/RopeApp"),
  band: () => import("@/band/ui/BandApp"),
  tac: () => import("@/tac/ui/TacApp"),
  bead: () => import("@/bead/ui/BeadApp"),
  wiggle: () => import("@/wiggle/ui/WiggleApp"),
  pedal: () => import("@/pedal/ui/PedalApp"),
  trove: () => import("@/trove/ui/TroveApp"),
  raid: () => import("@/raid/ui/RaidApp"),
  getaway: () => import("@/getaway/ui/GetawayApp"),
  skyrift: () => import("@/skyrift/ui/SkyriftApp"),
  flutter: () => import("@/flutter/ui/FlutterApp"),
  harvest: () => import("@/harvest/ui/HarvestApp"),
  chop: () => import("@/chop/ui/ChopApp"),
  gin: () => import("@/gin/ui/GinApp"),
  spider: () => import("@/spider/ui/SpiderApp"),
  spades: () => import("@/spades/ui/SpadesApp"),
  holdem: () => import("@/holdem/ui/HoldemApp"),
  express: () => import("@/express/ui/ExpressApp"),
  jet: () => import("@/jet/ui/JetApp"),
  brawl: () => import("@/brawl/ui/BrawlApp"),
  stand: () => import("@/stand/ui/StandApp"),
  nights: () => import("@/nights/ui/NightsApp"),
  isles: () => import("@/isles/ui/IslesApp"),
  commando: () => import("@/commando/ui/CommandoApp"),
  rivals: () => import("@/rivals/ui/RivalsApp"),
  moon: () => import("@/moon/ui/MoonApp"),
  finley: () => import("@/finley/ui/ReefApp"),
  sugar: () => import("@/sugar/ui/SugarApp"),
  sink: () => import("@/sink/ui/SinkApp"),
  wish: () => import("@/wish/ui/WishApp"),
  siren: () => import("@/siren/ui/SirenApp"),
  tankjack: () => import("@/tankjack/ui/TankjackApp"),
  bolt: () => import("@/bolt/ui/BoltApp"),
  valet: () => import("@/valet/ui/ValetApp"),
  fang: () => import("@/fang/ui/FangApp"),
  thunder: () => import("@/thunder/ui/ThunderApp"),
  vault: () => import("@/vault/ui/VaultApp"),
  burrow: () => import("@/burrow/ui/BurrowApp"),
  reef: () => import("@/reef/ui/ReefApp"),
  honk: () => import("@/honk/ui/HonkApp"),
  orbit: () => import("@/orbit/ui/OrbitApp"),
  codefall: () => import("@/codefall/ui/CodefallApp"),
  pulsewing: () => import("@/pulsewing/ui/PulsewingApp"),
  rustbowl: () => import("@/rustbowl/ui/RustbowlApp"),
  skydart: () => import("@/skydart/ui/SkydartApp"),
  gloam: () => import("@/gloam/ui/GloamApp"),
  coach: () => import("@/coach/ui/CoachApp"),
  ribbon: () => import("@/ribbon/ui/RibbonApp"),
  grin: () => import("@/grin/ui/GrinApp"),
  brine: () => import("@/brine/ui/BrineApp"),
  umbra: () => import("@/umbra/ui/UmbraApp"),
  route: () => import("@/route/ui/RouteApp"),
  blvd: () => import("@/blvd/ui/BlvdApp"),
  after: () => import("@/after/ui/AfterApp"),
  lantern: () => import("@/lantern/ui/LanternApp"),
  bound: () => import("@/bound/ui/BlockboundApp"),
  flare: () => import("@/flare/ui/FlareApp"),
  hush: () => import("@/hush/ui/HushwaterApp"),
  coil: () => import("@/coil/ui/CoilApp"),
  hum: () => import("@/hum/ui/AfterhumApp"),
  keep: () => import("@/keep/ui/AshkeepApp"),
  hollow: () => import("@/hollow/ui/HollowApp"),
  cubecake: () => import("@/cubecake/ui/CubecakeApp"),
  blade: () => import("@/blade/ui/BladeApp"),
  horde: () => import("@/horde/ui/HordeApp"),
  stick: () => import("@/stick/ui/StickApp"),
  hunt: () => import("@/hunt/ui/HuntApp"),
  twinkle: () => import("@/twinkle/ui/TwinkleApp"),
  siege: () => import("@/siege/ui/SiegeApp"),
  wobble: () => import("@/wobble/ui/WobbleApp"),
  arcade: () => import("@/arcade/ArcadeHost"),
  moss: () => import("@/moss/ui/MossApp"),
};

const warmed = new Set<string>();
/**
 * Called on a game's page while the player looks at it: the game's code and its menu music + sounds download in
 * the background, so pressing Play opens the game almost at once. Skipped on Save-Data / 2G connections.
 */
export function warmGame(g: GameCard) {
  const slug = g.slug;
  if (warmed.has(slug) || thinNetwork()) return;
  warmed.add(slug);
  const engine = slug === "momo-shuffle" ? "momo" : g.engine ?? "arcade";
  void ENGINE_CODE[engine]?.().catch(() => {});
  if (engine === "arcade") void ARCADE_MODULES[slug]?.().catch(() => {});
  // the player's own data for this game (/games/<slug>/game.json), so the player opens without waiting for it
  void loadGame(slug).catch(() => {});
  audio.warmFamily(soundFamily(g), "menu");
}

function Arcade({ g }: { g: Game }) {
  const slug = g.slug;
  const [Ctor, setCtor] = useState<GameCtor | null>(null);
  useEffect(() => {
    let alive = true;
    ARCADE_MODULES[slug]?.().then((m) => { if (alive) setCtor(() => m.default); });
    return () => { alive = false; };
  }, [slug]);
  return Ctor ? <ArcadeHost game={g} Ctor={Ctor} host={(g.host ?? "momo") as CastId} /> : null;
}

export function GameView({ game: g, mode }: { game: Game; mode?: Difficulty }) {
  const slug = g.slug;
  if (slug === "momo-shuffle") return <MomoShuffle initialMode={mode} />;
  switch (g.engine) {
    case "racing": return <RacingApp slug={slug} title={g.title} />;
    case "brigade": return <BrigadeApp slug={slug} title={g.title} />;
    case "boing": return <BoingApp slug={slug} title={g.title} />;
    case "dash": return <DashApp slug={slug} title={g.title} />;
    case "jungle": return <KikoApp slug={slug} title={g.title} />;
    case "roll": return <RollApp slug={slug} title={g.title} />;
    case "escape": return <EscapeApp slug={slug} title={g.title} />;
    case "clayland": return <ClaylandApp slug={slug} title={g.title} />;
    case "slurp": return <SlurpApp slug={slug} title={g.title} />;
    case "vine": return <VineApp slug={slug} title={g.title} />;
    case "jelly": return <JellyApp slug={slug} title={g.title} />;
    case "rush": return <RushApp slug={slug} title={g.title} />;
    case "sudoku": return <SudokuApp slug={slug} title={g.title} />;
    case "orbi": return <OrbiApp slug={slug} title={g.title} />;
    case "trail": return <TrailApp slug={slug} title={g.title} />;
    case "quilt": return <QuiltApp slug={slug} title={g.title} />;
    case "glow": return <GlowApp slug={slug} title={g.title} />;
    case "crown": return <CrownApp slug={slug} title={g.title} />;
    case "tide": return <TideApp slug={slug} title={g.title} />;
    case "vial": return <MoonvialApp slug={slug} title={g.title} />;
    case "treat": return <TreatApp slug={slug} title={g.title} />;
    case "sprout": return <SproutApp slug={slug} title={g.title} />;
    case "relic": return <RelicApp slug={slug} title={g.title} />;
    case "breeze": return <BreezeApp slug={slug} title={g.title} />;
    case "picnic": return <PicnicApp slug={slug} title={g.title} />;
    case "jade": return <JadeApp slug={slug} title={g.title} />;
    case "nova": return <NovaApp slug={slug} title={g.title} />;
    case "marble": return <MarbleApp slug={slug} title={g.title} />;
    case "saga": return <SagaApp slug={slug} title={g.title} />;
    case "rover": return <RoverApp slug={slug} title={g.title} />;
    case "haul": return <HaulApp slug={slug} title={g.title} />;
    case "rumble": return <RumbleApp slug={slug} title={g.title} />;
    case "gizmo": return <GizmoApp slug={slug} title={g.title} />;
    case "wake": return <WakeApp slug={slug} title={g.title} />;
    case "storm": return <StormApp slug={slug} title={g.title} />;
    case "clash": return <ClashApp slug={slug} title={g.title} />;
    case "crumble": return <CrumbleApp slug={slug} title={g.title} />;
    case "vanguard": return <VanguardApp slug={slug} title={g.title} />;
    case "melon": return <MelonApp slug={slug} title={g.title} />;
    case "unveil": return <UnveilApp slug={slug} title={g.title} />;
    case "pups": return <PupsApp slug={slug} title={g.title} />;
    case "plank": return <PlankApp slug={slug} title={g.title} />;
    case "splash": return <SplashApp slug={slug} title={g.title} />;
    case "rope": return <RopeApp slug={slug} title={g.title} />;
    case "band": return <BandApp slug={slug} title={g.title} />;
    case "tac": return <TacApp slug={slug} title={g.title} />;
    case "bead": return <BeadApp slug={slug} title={g.title} />;
    case "wiggle": return <WiggleApp slug={slug} title={g.title} />;
    case "pedal": return <PedalApp slug={slug} title={g.title} />;
    case "trove": return <TroveApp slug={slug} title={g.title} />;
    case "raid": return <RaidApp slug={slug} title={g.title} />;
    case "getaway": return <GetawayApp slug={slug} title={g.title} />;
    case "skyrift": return <SkyriftApp slug={slug} title={g.title} />;
    case "flutter": return <FlutterApp slug={slug} title={g.title} />;
    case "harvest": return <HarvestApp slug={slug} title={g.title} />;
    case "chop": return <ChopApp slug={slug} title={g.title} />;
    case "gin": return <GinApp slug={slug} title={g.title} />;
    case "spider": return <SpiderApp slug={slug} title={g.title} />;
    case "spades": return <SpadesApp slug={slug} title={g.title} />;
    case "holdem": return <HoldemApp slug={slug} title={g.title} />;
    case "express": return <ExpressApp slug={slug} title={g.title} />;
    case "jet": return <JetApp slug={slug} title={g.title} />;
    case "brawl": return <BrawlApp slug={slug} title={g.title} />;
    case "stand": return <StandApp slug={slug} title={g.title} />;
    case "nights": return <NightsApp slug={slug} title={g.title} />;
    case "isles": return <IslesApp slug={slug} title={g.title} />;
    case "commando": return <CommandoApp slug={slug} title={g.title} />;
    case "rivals": return <RivalsApp slug={slug} title={g.title} />;
    case "moon": return <MoonApp slug={slug} title={g.title} />;
    case "finley": return <FinleyApp slug={slug} title={g.title} />;
    case "sugar": return <SugarApp slug={slug} title={g.title} />;
    case "sink": return <SinkApp slug={slug} title={g.title} />;
    case "wish": return <WishApp slug={slug} title={g.title} />;
    case "siren": return <SirenApp slug={slug} title={g.title} />;
    case "tankjack": return <TankjackApp slug={slug} title={g.title} />;
    case "bolt": return <BoltApp slug={slug} title={g.title} />;
    case "valet": return <ValetApp slug={slug} title={g.title} />;
    case "fang": return <FangApp slug={slug} title={g.title} />;
    case "thunder": return <ThunderApp slug={slug} title={g.title} />;
    case "vault": return <VaultApp slug={slug} title={g.title} />;
    case "burrow": return <BurrowApp slug={slug} title={g.title} />;
    case "reef": return <ReefApp slug={slug} title={g.title} />;
    case "honk": return <HonkApp slug={slug} title={g.title} />;
    case "orbit": return <OrbitApp slug={slug} title={g.title} />;
    case "codefall": return <CodefallApp slug={slug} title={g.title} />;
    case "pulsewing": return <PulsewingApp slug={slug} title={g.title} />;
    case "rustbowl": return <RustbowlApp slug={slug} title={g.title} />;
    case "skydart": return <SkydartApp slug={slug} title={g.title} />;
    case "gloam": return <GloamApp slug={slug} title={g.title} />;
    case "coach": return <CoachApp slug={slug} title={g.title} />;
    case "ribbon": return <RibbonApp slug={slug} title={g.title} />;
    case "grin": return <GrinApp slug={slug} title={g.title} />;
    case "brine": return <BrineApp slug={slug} title={g.title} />;
    case "umbra": return <UmbraApp slug={slug} title={g.title} />;
    case "route": return <RouteApp slug={slug} title={g.title} />;
    case "blvd": return <BlvdApp slug={slug} title={g.title} />;
    case "after": return <AfterApp slug={slug} title={g.title} />;
    case "lantern": return <LanternApp slug={slug} title={g.title} />;
    case "bound": return <BlockboundApp slug={slug} title={g.title} />;
    case "flare": return <FlareApp slug={slug} title={g.title} />;
    case "hush": return <HushwaterApp slug={slug} title={g.title} />;
    case "coil": return <CoilApp slug={slug} title={g.title} />;
    case "hum": return <AfterhumApp slug={slug} title={g.title} />;
    case "keep": return <AshkeepApp slug={slug} title={g.title} />;
    case "hollow": return <HollowApp slug={slug} title={g.title} />;
    case "cubecake": return <CubecakeApp slug={slug} title={g.title} />;
    case "blade": return <BladeApp slug={slug} title={g.title} />;
    case "horde": return <HordeApp slug={slug} title={g.title} />;
    case "stick": return <StickApp slug={slug} title={g.title} />;
    case "hunt": return <HuntApp slug={slug} title={g.title} />;
    case "twinkle": return <TwinkleApp slug={slug} title={g.title} />;
    case "siege": return <SiegeApp slug={slug} title={g.title} />;
    case "wobble": return <WobbleApp slug={slug} title={g.title} />;
    case "moss": return <MossApp slug={slug} title={g.title} />;
    default: return <Arcade g={g} />;
  }
}
