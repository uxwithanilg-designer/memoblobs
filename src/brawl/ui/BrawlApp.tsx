"use client";
// Skybrawl Aces: the screens around the air brawl — the home over the circling plane (the stage card: its name, sky,
// rounds, ace and boss, where you left off), the HUD (health and turbo, hearts, power-up rings, the live standings,
// the kill feed, the round card and its progress, the ace and boss bars, coins and gun power; the sights, markers,
// names and arrows are drawn by the game), the thumb controls (a floating stick; FIRE, ROCKET with its lock ring,
// BOMB, TURBO, FLIP and ROLL), the banners that say "Stage … started!", every round and every boss with no pages in
// between, the Hangar (planes, guns, rockets, bombs, upgrades, restock), the map of skies, help and the controls
// tutorial for phones and computers.
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Map as MapIcon, Play, HelpCircle, X, Lock, Check, ArrowUp, Plane, Crosshair, Rocket, Bomb, Flame, Shield, Magnet, Zap, Users, Wrench, Gauge, Keyboard, RotateCw, Undo2, Trophy, Swords } from "lucide-react";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud, type PowerId } from "../game";
import { stagePlan, whereOf, stageLabel, KIND_TITLE, type StagePlan } from "../stages";
import { DESIGNED_STAGES, STAGES_PER_SKY, SKIES, skyOf } from "../skies";
import { BOMBS, GUNS, MAX_UP, PLANES, ROCKETS, UPGRADES, frameOf, planeOf, upCost, type Plane as PlaneT, type BombId, type RocketId } from "../gear";
import { useBrawl, useBrawlHydrated, MAX_LIVES, RESTOCK_PRICE, START_LIVES } from "../save";
import { BRAWL_SOUNDS, UI_SOUNDS, sfx } from "../sound";
import { BrawlMusic } from "../music";
import { BRAWL_CSS } from "./styles";

type Sheet = "" | "hangar" | "skies" | "help";
interface Banner { id: number; big: string; sub?: string; color?: string; ms: number }
interface Feed { id: number; text: string; cls: string }

// ---------------------------------------------------------------- icons (SVG: emoji differ between devices)
function CoinIcon({ size = 18 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#C8860A" /><circle cx="12" cy="12" r="9" fill="#FFCB30" /><path d="M12 6.5l1.7 3.6 3.9.4-2.9 2.6.8 3.9-3.5-2-3.5 2 .8-3.9-2.9-2.6 3.9-.4z" fill="#FFF2A8" /></svg>;
}
function Heart({ size = 18, on = true }: { size?: number; on?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.2-8-11a4.6 4.6 0 0 1 8-3 4.6 4.6 0 0 1 8 3c0 5.8-8 11-8 11z" fill={on ? "#FF4A6A" : "rgba(255,255,255,.18)"} stroke={on ? "#FFC0CC" : "none"} strokeWidth="1.2" /></svg>;
}
/** a plane seen from above, in its paint */
function PlaneIcon({ p, size = 44 }: { p: PlaneT; size?: number }) {
  const fr = frameOf(p.frame), jet = fr.props === 0, bi = p.frame === "sparrow" || p.frame === "finch";
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      {jet ? <path d="M24 3l3 12 15 12v4l-15-4-1 9 5 4v3l-7-2-7 2v-3l5-4-1-9-15 4v-4l15-12z" fill={p.a} stroke="#0A1430" strokeWidth="1.4" />
        : <>
          <rect x="3" y="17" width="42" height="8" rx="4" fill={p.a} stroke="#0A1430" strokeWidth="1.4" />
          {bi && <rect x="6" y="21" width="36" height="5" rx="2.5" fill={p.a} stroke="#0A1430" strokeWidth="1.2" opacity=".85" />}
          <rect x="20.5" y="6" width="7" height="34" rx="3.5" fill={p.a} stroke="#0A1430" strokeWidth="1.4" />
          <rect x="15" y="36" width="18" height="5" rx="2.5" fill={p.b} stroke="#0A1430" strokeWidth="1.2" />
          <circle cx="9" cy="21" r="2.6" fill={p.b} /><circle cx="39" cy="21" r="2.6" fill={p.b} />
          <rect x="14" y="3.5" width="20" height="2.4" rx="1.2" fill="#CFCFCF" opacity=".8" />
        </>}
      <ellipse cx="24" cy={jet ? 18 : 16} rx="2.4" ry="3.4" fill="#5AB8E8" />
    </svg>
  );
}
function Wings() {
  return <svg viewBox="0 0 120 50" aria-hidden="true"><path d="M60 14c-6 0-9 4-9 4L4 10l8 9 37 8v4l-17 6 3 4 24-6 24 6 3-4-17-6v-4l37-8 8-9-47 8s-3-4-9-4z" fill="#FFD44A" stroke="#10214A" strokeWidth="3" strokeLinejoin="round" /><circle cx="60" cy="24" r="6" fill="#FF5A4A" stroke="#10214A" strokeWidth="2.5" /></svg>;
}
const POWER_ICON: Record<PowerId, React.ReactNode> = {
  rapid: <Zap className="size-4" fill="#FFE04A" stroke="none" />, fire: <Flame className="size-4" fill="#FF6A2A" stroke="none" />, shield: <Shield className="size-4" fill="#5AB8FF" stroke="#E8F6FF" strokeWidth={1.5} />,
  turbo: <Gauge className="size-4" stroke="#4AF0E0" strokeWidth={2.6} />, magnet: <Magnet className="size-4" stroke="#FF5A8A" strokeWidth={2.6} />, wingmen: <Users className="size-4" stroke="#B88AFF" strokeWidth={2.6} />,
};
const POWER_COL: Record<PowerId, string> = { rapid: "#FFE04A", fire: "#FF6A2A", shield: "#5AB8FF", turbo: "#4AF0E0", magnet: "#FF5A8A", wingmen: "#B88AFF" };
const PICK_NAME: Record<string, string> = { repair: "Repaired!", life: "Extra life!", rockets: "Rockets +4", bombs: "Bombs +3", rapid: "Rapid fire!", fire: "Fire rounds — double damage!", shield: "Bubble shield!", turbo: "Endless turbo!", magnet: "Coin magnet!", wingmen: "Wingmen on the way!" };
const STREAK: Record<number, string> = { 2: "Double takedown!", 3: "Triple takedown!", 4: "Quad takedown!", 5: "Five in a row!", 7: "Seven! Sky ace!", 10: "Ten! Legend of the sky!" };
const RAR: Record<string, string> = { common: "#8AA0C0", rare: "#4AA8FF", epic: "#B86AFF", legendary: "#FFB020" };
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;

export default function BrawlApp({ slug }: { slug: string; title: string }) {
  const ready = useBrawlHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, goLandscape } = usePlayer();
  const save = useBrawl();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [warn, setWarn] = useState<{ id: number; text: string } | null>(null);
  const [feed, setFeed] = useState<Feed[]>([]);
  const [hurt, setHurt] = useState(0);
  const [tut, setTut] = useState<"" | "first" | "help">("");
  const [stick, setStick] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const [btn, setBtn] = useState({ fire: false, turbo: false });
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const coinsRef = useRef(0);
  const screenRef = useRef(screen);
  useEffect(() => { screenRef.current = screen; }, [screen]);
  const [touchDevice] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  // the keyboard strip shows for the first seconds of flying, then gets out of the way
  const [keysHint, setKeysHint] = useState(true);
  useEffect(() => {
    if (screen !== "play") return;
    const t = window.setTimeout(() => setKeysHint(false), 15000);
    return () => window.clearTimeout(t);
  }, [screen]);
  const [gameReady, setGameReady] = useState(false);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 1900) => { const id = Math.random(); setBanner({ id, big, sub, color, ms }); setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms); }, []);
  const toastIt = useCallback((text: string, color = "#EAF2FF") => { const id = Math.random(); setToast({ id, text, color }); setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1800); }, []);
  const warnIt = useCallback((text: string) => { const id = Math.random(); setWarn({ id, text }); setTimeout(() => setWarn((w) => (w?.id === id ? null : w)), 1300); }, []);
  const feedIt = useCallback((text: string, cls: string) => { const id = Math.random(); setFeed((f) => [...f.slice(-3), { id, text, cls }]); setTimeout(() => setFeed((f) => f.filter((x) => x.id !== id)), 5200); }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => { loadRef.current(0.3, "Fuelling the planes"); void audio.preload(UI_SOUNDS); void audio.preload(BRAWL_SOUNDS); void audio.stopMusic(0.2); }, []);
  const music = useRef<BrawlMusic | null>(null);
  useEffect(() => { const m = new BrawlMusic(); music.current = m; m.hangar(skyOf(stagePlan(useBrawl.getState().stage).sky).band.style); return () => { m.dispose(); music.current = null; }; }, []);
  const tune = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    const b = skyOf(g.plan.sky).band, boss = g.plan.rounds[g.roundI].kind === "boss";
    music.current?.play({ style: b.style, bpm: b.bpm + ((g.stage * 3) % 7) - 3 + (boss ? 6 : 0), root: b.root + ((g.stage * 5) % 7) - 3, seed: g.stage * 97 + g.roundI * 13, heat: boss ? 2 : 1 });
  }, []);

  const onEvent = useCallback((e: GameEvent) => {
    const playing = screenRef.current === "play";
    switch (e.k) {
      case "stage": {
        const p = stagePlan(e.n);
        const big = e.restart ? `${stageLabel(e.n)} — again!` : e.fresh ? `${stageLabel(e.n)} started!` : `Back to ${stageLabel(e.n)}`;
        setTimeout(() => say(big, `${p.name} · ${whereOf(p)} · ${e.rounds} rounds`, "#FFD44A", 3000), 150);
        break;
      }
      case "round": tune(); setTimeout(() => say(`Round ${e.no}: ${KIND_TITLE[e.kind]}`, e.hint, e.kind === "boss" ? "#FF7A6A" : e.kind === "ace" ? "#FFD44A" : "#8AE0FF", 2700), e.no === 1 ? 3300 : 250); break;
      case "roundDone": toastIt(e.field > 1 ? `Round ${e.no} won! ${ordinal(e.place)} of ${e.field} · +${e.coins}` : `Round ${e.no} won! +${e.coins}`, "#7AF0C8"); break;
      case "stageDone": say("Stage complete!", `${e.name} · +${e.coins} coins · the next stage starts by itself`, "#FFD44A", 3400); useProfile.getState().earnCoins(10 + Math.floor(e.n / 20)); track("brawl_clear", { stage: e.n }); break;
      case "fail": say(e.why, "The round starts over", "#FF6A6A", 2600); break;
      case "down": setHurt((h) => h + 1); say(e.lives > 0 ? "Shot down!" : "Shot down — no lives left", e.lives > 0 ? `${e.lives} ${e.lives === 1 ? "life" : "lives"} left` : "", "#FF6A6A", 2000); break;
      case "boss": toastIt(`${e.name} is here!`, "#FF8A7A"); break;
      case "bossDown": say(`${e.name} is going down!`, "", "#FFD44A", 2600); break;
      case "ace": toastIt(`${e.name} has joined the fight!`, "#FFD44A"); break;
      case "aceDown": say(`${e.name} shot down!`, "The ace is out of the sky", "#FFD44A", 2600); break;
      case "warn": if (!e.text) setHurt((h) => h + 1); else warnIt(e.text); break;
      case "pickup": if (e.what !== "coin") toastIt(PICK_NAME[e.what] ?? "", e.what === "life" ? "#FF8AA0" : POWER_COL[e.what as PowerId] ?? "#EAF2FF"); break;
      case "kill": if (STREAK[e.streak]) toastIt(STREAK[e.streak], "#FFD44A"); break;
      case "feed": if (playing) feedIt(e.you === 1 ? `You shot down ${e.b}` : e.you === 2 ? "You crashed!" : e.b === "crashed" ? `${e.a} crashed` : `${e.a} shot down ${e.b}`, e.you === 1 ? "you" : e.you === 2 ? "me" : ""); break;
      case "radio": toastIt(e.text); break;
    }
  }, [say, toastIt, warnIt, feedIt, tune]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useBrawl.getState();
    coinsRef.current = s.coins;
    let flush: ReturnType<typeof setTimeout> | null = null;
    const g = new Game(host.current, {
      stage: s.stage, round: s.round, lives: s.lives || START_LIVES, coins: s.coins, plane: s.plane, gun: s.gun, rocket: s.rocket, bomb: s.bomb, rockets: s.rockets, bombs: s.bombs, upgrades: { ...s.upgrades },
      onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e),
      onCoins: (n) => { coinsRef.current = n; if (!flush) flush = setTimeout(() => { flush = null; useBrawl.getState().setCoins(coinsRef.current); }, 900); },
      onLives: (n) => useBrawl.getState().setLives(n),
      onAmmo: (r, b) => useBrawl.getState().setAmmo(r, b),
      onCheckpoint: (stage, round) => useBrawl.getState().checkpoint(stage, round),
      onKills: (n) => useBrawl.getState().setKills(n),
    });
    g.kills = s.kills;
    gameRef.current = g;
    g.load(s.stage, s.round, "attract");
    g.start();
    loadRef.current(null);
    setGameReady(true);
    return () => { if (flush) { clearTimeout(flush); useBrawl.getState().setCoins(coinsRef.current); } g.dispose(); gameRef.current = null; setGameReady(false); };
  }, [ready]);

  useEffect(() => { const g = gameRef.current; if (!g) return; if (paused || tut) { g.stop(); g.setStick(0, 0); g.setFire(false); g.setTurbo(false); if (paused) music.current?.pause(); } else { g.start(); music.current?.resume(); } }, [paused, tut]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);

  // ---------------------------------------------------------------- flow
  const go = useCallback(() => { const g = gameRef.current; if (!g) return; setSheet(""); setFeed([]); setScreen("play"); g.play(); }, []);
  const play = useCallback(() => { sfx("tap"); if (touchDevice) void goLandscape(); if (!useBrawl.getState().tutorial) { setSheet(""); setTut("first"); return; } go(); }, [go, goLandscape, touchDevice]);
  const tutDone = useCallback(() => { const first = tut === "first"; useBrawl.getState().sawTutorial(); setTut(""); if (first) go(); }, [tut, go]);
  const home = useCallback(() => { const g = gameRef.current; setScreen("home"); if (g) { const s = useBrawl.getState(); g.load(s.stage, s.round, "attract"); music.current?.hangar(skyOf(g.plan.sky).band.style); } }, []);
  const refreshGear = useCallback(() => {
    const s = useBrawl.getState(), g = gameRef.current; if (!g) return;
    g.setLoadout({ gun: s.gun, rocket: s.rocket, bomb: s.bomb, upgrades: { ...s.upgrades } });
    g.rockets = s.rockets; g.bombs = s.bombs;
    if (g.opts.plane !== s.plane) g.setPlane(s.plane);
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "restart", label: "Restart this round", onSelect: () => gameRef.current?.restartRound() },
      { id: "controls", label: "Controls", onSelect: () => setTut("help") },
      { id: "home", label: "Hangar", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  // ---------------------------------------------------------------- the stick
  const stickRef = useRef<{ id: number; ox: number; oy: number } | null>(null);
  const R = 58;
  const stickDown = useCallback((e: React.PointerEvent<HTMLElement>) => {
    e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId);
    const r = (e.currentTarget.closest(".sb-root") as HTMLElement).getBoundingClientRect();
    stickRef.current = { id: e.pointerId, ox: e.clientX - r.left, oy: e.clientY - r.top };
    setStick({ x: stickRef.current.ox, y: stickRef.current.oy, dx: 0, dy: 0 });
  }, []);
  const stickMove = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const s = stickRef.current; if (!s || s.id !== e.pointerId) return;
    const r = (e.currentTarget.closest(".sb-root") as HTMLElement).getBoundingClientRect();
    let dx = e.clientX - r.left - s.ox, dy = e.clientY - r.top - s.oy; const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
    gameRef.current?.setStick(dx / R, -dy / R);
    setStick({ x: s.ox, y: s.oy, dx, dy });
  }, []);
  const stickUp = useCallback((e: React.PointerEvent<HTMLElement>) => { const s = stickRef.current; if (!s || s.id !== e.pointerId) return; stickRef.current = null; gameRef.current?.setStick(0, 0); setStick(null); }, []);
  // the thumb buttons: one handler on their panel reads which button was pressed (data-act). Fire and Turbo are
  // held: the finger that pressed one keeps it (pointer capture), so two thumbs can hold both at once
  const holds = useRef(new Map<number, "fire" | "turbo">());
  const setHold = (a: "fire" | "turbo", v: boolean) => {
    const g = gameRef.current;
    if (a === "fire") g?.setFire(v); else g?.setTurbo(v);
    setBtn((b) => ({ ...b, [a]: v }));
  };
  const actDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-act]");
    if (!el) return;
    e.preventDefault(); e.stopPropagation();
    const a = el.dataset.act, g = gameRef.current;
    if (a === "fire" || a === "turbo") { try { el.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ } holds.current.set(e.pointerId, a); setHold(a, true); }
    else if (a === "rocket") g?.fireRocket();
    else if (a === "bomb") g?.dropBomb();
    else if (a === "flip") g?.flip();
    else if (a === "roll") g?.roll();
  };
  const actUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const a = holds.current.get(e.pointerId);
    if (!a) return;
    holds.current.delete(e.pointerId); setHold(a, false);
  };

  // ---------------------------------------------------------------- render
  const plan = stagePlan(save.stage);
  const playing = screen === "play" && hud?.mode === "play";
  const cine = screen === "play" && hud && hud.mode !== "play";
  const hpK = hud ? hud.hp / hud.maxHp : 1;
  const acc = skyOf(plan.sky).ground[1];

  return (
    <div className={`sb-root ${touchDevice ? "sb-touch" : ""}`} data-slug={slug} style={{ ["--acc" as string]: acc }}>
      <style>{BRAWL_CSS}</style>
      <div ref={host} className="sb-stage" />

      {screen === "home" && (
        <div className="sb-ui">
          <div className="sb-home">
            <div className="flex flex-col items-center">
              <div className="sb-logo" aria-label="Skybrawl Aces"><Wings /><span className="a">SKY<em>BRAWL</em></span><span className="b">ACES</span></div>
              <p className="sb-tag">Dogfight · Brawl · Rule the skies</p>
            </div>
            <div className="flex w-full flex-col items-center gap-3">
              <StageCard plan={plan} round={save.round} />
              <div className="flex w-[min(450px,100%)] items-center justify-between gap-2 px-1">
                <span className="sb-pill sb-glass"><CoinIcon />{save.coins.toLocaleString()}</span>
                <span className="sb-pill sb-glass"><Rocket className="size-4" stroke="#FFC43A" />{save.rockets}<Bomb className="ml-1 size-4" stroke="#9ACB6A" />{save.bombs}</span>
                <span className="sb-pill sb-glass max-w-[44%] truncate"><PlaneIcon p={planeOf(save.plane)} size={20} /><span className="truncate">{planeOf(save.plane).name}</span></span>
              </div>
              <button type="button" className="sb-btn sb-cta w-[min(450px,100%)] py-4 text-2xl" onClick={play} disabled={!gameReady}>
                <Play className="size-7 fill-current" /> <span className="sb-display">{save.round > 0 ? "Resume brawl" : save.stage === 1 ? "Take off" : "Next stage"}</span>
              </button>
              <div className="grid w-[min(450px,100%)] grid-cols-3 gap-2">
                <button type="button" className="sb-btn sb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("hangar"); }}><Plane className="size-5" /> Hangar</button>
                <button type="button" className="sb-btn sb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("skies"); }}><MapIcon className="size-5" /> Skies</button>
                <button type="button" className="sb-btn sb-ghost py-3 text-sm" onClick={() => { sfx("open"); setSheet("help"); }}><HelpCircle className="size-5" /> Help</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className={`sb-hud ${cine ? "sb-cine" : ""}`}>
          {hurt > 0 && <div key={hurt} className="sb-flash" />}
          {playing && touchDevice && (
            <>
              <div className="sb-move" onPointerDown={stickDown} onPointerMove={stickMove} onPointerUp={stickUp} onPointerCancel={stickUp} />
              <div className={`sb-stick ${stick ? "" : "idle"}`} style={{ left: stick ? stick.x : 96, top: stick ? stick.y : "calc(100% - 140px)" }}><i style={{ transform: stick ? `translate(${stick.dx}px,${stick.dy}px)` : undefined }} /></div>
            </>
          )}
          <div className="sb-tl">
            <div className="sb-gauge sb-glass">
              <div className="sb-hp" style={{ ["--hc" as string]: hpK > 0.5 ? "#4AE07A" : hpK > 0.25 ? "#FFD44A" : "#FF4A4A" }}><i style={{ width: `${hpK * 100}%` }} /><b>{Math.ceil(hud.hp)}</b></div>
              <div className="sb-turbo"><i style={{ width: `${hud.turbo * 100}%` }} /></div>
              <div className="sb-lives">{Array.from({ length: Math.max(3, hud.lives) }, (_, i) => <Heart key={i} size={16} on={i < hud.lives} />)}</div>
            </div>
            {hud.powers.length > 0 && (
              <div className="sb-powers">
                {hud.powers.map((p) => (
                  <div key={p.id} className="sb-power">
                    <svg className="sb-ring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COL[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                    {POWER_ICON[p.id]}
                  </div>
                ))}
              </div>
            )}
            {hud.standings && (
              <div className="sb-board sb-glass">
                <p className="h">STANDINGS</p>
                {hud.standings.map((s, i) => (
                  <div key={`${s.name}-${i}`} className={`sb-row ${s.you ? "you" : ""}`}><span className="n">{s.you ? hud.place : i + 1}</span><span className="dot" style={{ background: s.color }} /><span className="nm">{s.name}</span><span className="s">{s.score}</span></div>
                ))}
              </div>
            )}
          </div>
          <div className="sb-tc sb-keep">
            <div className="sb-obj sb-glass">
              <p className="t">{stageLabel(hud.stage)} · Round {hud.round}/{hud.rounds} · {hud.kind === "boss" ? hud.title : KIND_TITLE[hud.kind]}</p>
              <p className="l">{hud.progText}</p>
              <div className="bar"><i style={{ width: `${hud.prog * 100}%` }} /></div>
            </div>
            {hud.ace && <div className="sb-side sb-glass"><Trophy className="size-3.5" stroke="#FFD44A" /><span style={{ color: "#FFD44A" }}>{hud.ace.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.ace.hp * 100}%`, background: "#FFD44A" }} /></div></div>}
            {hud.boss && <div className="sb-side sb-glass"><Swords className="size-3.5" stroke="#FF7A6A" /><span style={{ color: "#FF8A7A" }}>{hud.boss.name.toUpperCase()}</span><div className="bar"><i style={{ width: `${hud.boss.hp * 100}%`, background: "#FF5A4A" }} /></div></div>}
          </div>
          {hud.powers.length > 0 && (
            <div className="sb-pw">
              {hud.powers.map((p) => (
                <div key={p.id} className="sb-power">
                  <svg className="sb-ring" viewBox="0 0 34 34"><circle cx="17" cy="17" r="14" fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="3" /><circle cx="17" cy="17" r="14" fill="none" stroke={POWER_COL[p.id]} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${(p.left / p.secs) * 88} 200`} /></svg>
                  {POWER_ICON[p.id]}
                </div>
              ))}
            </div>
          )}
          <div className="sb-tr">
            <span className="sb-pill sb-glass"><CoinIcon />{hud.coins.toLocaleString()}</span>
            <span className="sb-pwr sb-glass" title="Gun power grows every stage">PWR ×{hud.power.toFixed(1)}</span>
          </div>
          <div className="sb-feed">{feed.map((f) => <p key={f.id} className={f.cls}>{f.text}</p>)}</div>
          {touchDevice && (
            <div className="sb-acts" onPointerDown={actDown} onPointerUp={actUp} onPointerCancel={actUp} onLostPointerCapture={actUp}>
              <button type="button" aria-label="Fire" className={`sb-act sb-fire ${btn.fire ? "on" : ""}`} data-act="fire"><Crosshair className="size-9" strokeWidth={2.4} /><small>FIRE</small></button>
              <button type="button" aria-label="Rocket" className={`sb-act sb-rock ${hud.rockets > 0 ? "" : "off"}`} data-act="rocket">
                <svg className="sb-ring" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill="none" stroke="rgba(0,0,0,.25)" strokeWidth="3" /><circle cx="22" cy="22" r="20" fill="none" stroke={hud.lock >= 0.6 ? "#FF3A3A" : "#FFF4B0"} strokeWidth="3" strokeLinecap="round" strokeDasharray={`${Math.min(1, hud.lock / 0.6) * 125.6} 200`} /></svg>
                <Rocket className="size-7" strokeWidth={2.4} /><b className="cnt">{hud.rockets}</b><small>{hud.lock >= 0.6 ? "LOCKED" : "ROCKET"}</small>
              </button>
              <button type="button" aria-label="Bomb" className={`sb-act sb-bomb ${hud.bombs > 0 ? "" : "off"}`} data-act="bomb"><Bomb className="size-7" strokeWidth={2.4} /><b className="cnt">{hud.bombs}</b><small>BOMB</small></button>
              <button type="button" aria-label="Turbo" className={`sb-act sb-turb ${btn.turbo ? "on" : ""}`} data-act="turbo"><Gauge className="size-6" strokeWidth={2.6} /><small>TURBO</small></button>
              <button type="button" aria-label="Flip around" className="sb-act sb-flip" data-act="flip"><Undo2 className="size-6" strokeWidth={2.6} /><i className="cd" style={{ ["--cd" as string]: hud.flip }} /><small>FLIP</small></button>
              <button type="button" aria-label="Barrel roll" className="sb-act sb-roll" data-act="roll"><RotateCw className="size-5" strokeWidth={2.6} /><i className="cd" style={{ ["--cd" as string]: hud.roll }} /><small>ROLL</small></button>
            </div>
          )}
          {!touchDevice && playing && keysHint && <div className="sb-keys sb-glass">Mouse or WASD: steer · Click / Space: fire · Right-click / E: rocket · Q: bomb · Shift: turbo · R: flip · C: roll · Esc: pause</div>}
        </div>
      )}

      <AnimatePresence>
        {banner && (
          <motion.div key={banner.id} className="sb-banner" initial={{ opacity: 0, scale: 0.6, y: -20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 1.1, y: -10 }} transition={{ type: "spring", stiffness: 380, damping: 22 }}>
            <p className="sb-big" style={{ ["--c" as string]: banner.color }}>{banner.big}</p>
            {banner.sub && <p className="sb-sub">{banner.sub}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>{toast && <motion.div key={toast.id} className="sb-toast sb-glass" style={{ color: toast.color }} initial={{ opacity: 0, y: -10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }}>{toast.text}</motion.div>}</AnimatePresence>
      <AnimatePresence>{warn && screen === "play" && <motion.div key={warn.id} className="sb-warn" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: "spring", stiffness: 500, damping: 20 }}>{warn.text}</motion.div>}</AnimatePresence>

      <AnimatePresence>
        {sheet && (
          <>
            <motion.div key="veil" className="sb-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSheet("")} />
            <motion.div key={sheet} className="sb-sheet" initial={{ y: "100%" }} animate={{ y: 0 }} exit={{ y: "100%" }} transition={{ type: "spring", stiffness: 300, damping: 32 }}>
              <div className="mb-3 flex items-center justify-between">
                <p className="sb-display text-2xl">{sheet === "hangar" ? "Hangar" : sheet === "skies" ? "The twelve skies" : "How to play"}</p>
                <button type="button" aria-label="Close" className="sb-btn sb-ghost size-11 p-0" onClick={() => setSheet("")}><X className="size-5" /></button>
              </div>
              <div className="sb-scroll">
                {sheet === "hangar" && <Hangar onChange={refreshGear} />}
                {sheet === "skies" && <Skies stage={save.stage} />}
                {sheet === "help" && <Help onPlay={play} onControls={() => { setSheet(""); setTut("help"); }} />}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>{tut && <Tutorial key="tut" touch={touchDevice} first={tut === "first"} onDone={tutDone} />}</AnimatePresence>
    </div>
  );
}

// ---------------------------------------------------------------- the stage card
function StageCard({ plan, round }: { plan: StagePlan; round: number }) {
  return (
    <div className="sb-card sb-glass">
      <div className="flex items-center justify-between gap-2">
        <span className="sb-kicker truncate">{whereOf(plan)}</span>
        <span className="shrink-0 text-xs font-extrabold opacity-80">{stageLabel(plan.n)} · {plan.rounds.length} rounds</span>
      </div>
      <p className="sb-display mt-2 truncate text-[23px] leading-tight">{plan.name}</p>
      <p className="truncate text-xs font-bold opacity-80">Ace: {plan.ace} · Boss: {plan.boss.name}</p>
      <div className="sb-rounds">{plan.rounds.map((r, i) => <span key={i} className={`sb-rd ${i < round ? "done" : i === round ? "now" : ""} ${r.kind === "boss" ? "boss" : ""}`}>{i < round ? <Check className="size-3" /> : null}{r.kind === "boss" ? "Boss" : KIND_TITLE[r.kind]}</span>)}</div>
      {round > 0 && <p className="mt-2 text-xs font-extrabold" style={{ color: "#FFD44A" }}>Resume: round {round + 1} · {plan.rounds[round]?.title}</p>}
      <div className="sb-bar"><i style={{ width: `${(round / plan.rounds.length) * 100}%` }} /></div>
    </div>
  );
}

// ---------------------------------------------------------------- the hangar
function Hangar({ onChange }: { onChange: () => void }) {
  const s = useBrawl();
  const [tab, setTab] = useState<"planes" | "guns" | "rockets" | "bombs" | "upgrades">("planes");
  const buyRow = (key: string, name: React.ReactNode, line: string, price: number, owned: boolean, on: boolean, icon: React.ReactNode, buy: () => boolean, use: () => void, stats?: React.ReactNode) => (
    <div key={key} className={`sb-item ${on ? "sel" : ""}`}>
      <div className="grid size-12 shrink-0 place-items-center">{icon}</div>
      <div className="min-w-0 flex-1"><p className="font-extrabold">{name}</p><p className="text-xs opacity-75">{line}</p>{stats}</div>
      {owned ? <button type="button" disabled={on} className="sb-btn sb-ghost shrink-0 px-3 py-2 text-xs" onClick={() => { use(); sfx("equip"); onChange(); }}>{on ? <><Check className="size-4" /> In use</> : "Use"}</button>
        : <button type="button" disabled={s.coins < price} className="sb-btn sb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (buy()) { sfx("buy"); onChange(); } }}>{s.coins < price ? <Lock className="size-4" /> : null}<CoinIcon size={15} />{price.toLocaleString()}</button>}
    </div>
  );
  return (
    <div>
      <div className="sb-tabs">{(["planes", "guns", "rockets", "bombs", "upgrades"] as const).map((t) => <button type="button" key={t} className={`sb-tab ${tab === t ? "on" : ""}`} onClick={() => { sfx("tap"); setTab(t); }}>{t[0].toUpperCase() + t.slice(1)}</button>)}</div>
      {tab === "planes" && PLANES.map((p) => buyRow(p.id, <>{p.name}<span className="sb-rar" style={{ background: RAR[p.rarity], color: "#0A1430" }}>{p.rarity}</span></>, p.tagline, p.price, s.planes.includes(p.id), s.plane === p.id, <PlaneIcon p={p} />, () => s.buyPlane(p.id), () => s.flyPlane(p.id),
        <div className="sb-stat"><span>Speed {Math.round(p.speed * 100)}</span><span>Turn {Math.round(p.turn * 100)}</span><span>Armour {Math.round(p.armor * 100)}</span></div>))}
      {tab === "guns" && GUNS.map((g) => buyRow(g.id, g.name, g.tagline, g.price, s.guns.includes(g.id), s.gun === g.id, <Crosshair className="size-8" stroke={`#${g.color.toString(16).padStart(6, "0")}`} />, () => s.buyGun(g.id), () => s.useGun(g.id),
        <div className="sb-stat"><span>Damage {g.damage}{g.pellets > 1 ? ` ×${g.pellets}` : ""}</span><span>{g.kind === "beam" ? "Beam" : `${g.rate}/s`}</span><span>Range {g.range} m</span></div>))}
      {tab === "rockets" && ROCKETS.map((r) => buyRow(r.id, r.name, r.tagline, r.price, s.rocketKinds.includes(r.id), s.rocket === r.id, <Rocket className="size-8" stroke="#FFC43A" />, () => s.buyRocket(r.id), () => s.useRocket(r.id as RocketId),
        <div className="sb-stat"><span>Damage {r.damage}{r.count > 1 ? ` ×${r.count}` : ""}</span><span>{r.homing > 0 ? "Homing" : "Straight"}</span></div>))}
      {tab === "bombs" && BOMBS.map((b) => buyRow(b.id, b.name, b.tagline, b.price, s.bombKinds.includes(b.id), s.bomb === b.id, <Bomb className="size-8" stroke="#9ACB6A" />, () => s.buyBomb(b.id), () => s.useBomb(b.id as BombId),
        <div className="sb-stat"><span>Damage {b.damage}</span><span>Blast {b.radius} m</span></div>))}
      {tab === "upgrades" && (
        <>
          {UPGRADES.map((u) => { const lv = s.upgrades[u.id] ?? 0, c = upCost(lv); return (
            <div key={u.id} className="sb-item">
              <div className="grid size-12 shrink-0 place-items-center">{u.id === "armor" ? <Shield className="size-8" stroke="#5AB8FF" /> : u.id === "engine" ? <Gauge className="size-8" stroke="#4AF0E0" /> : u.id === "guns" ? <Crosshair className="size-8" stroke="#FF8A6A" /> : u.id === "rockets" ? <Rocket className="size-8" stroke="#FFC43A" /> : u.id === "bombs" ? <Bomb className="size-8" stroke="#9ACB6A" /> : u.id === "magnet" ? <Magnet className="size-8" stroke="#FF5A8A" /> : <Users className="size-8" stroke="#B88AFF" />}</div>
              <div className="min-w-0 flex-1"><p className="font-extrabold">{u.name}</p><p className="text-xs opacity-75">{u.hint}</p><div className="sb-dots">{Array.from({ length: MAX_UP }, (_, i) => <i key={i} className={i < lv ? "on" : ""} />)}</div></div>
              <button type="button" disabled={lv >= MAX_UP || s.coins < c} className="sb-btn sb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.upgrade(u.id)) { sfx("upgrade"); onChange(); } }}>{lv >= MAX_UP ? <><Check className="size-4" /> Max</> : <><ArrowUp className="size-4" /><CoinIcon size={15} />{c.toLocaleString()}</>}</button>
            </div>
          ); })}
          <div className="sb-item">
            <div className="grid size-12 shrink-0 place-items-center"><Wrench className="size-8" stroke="#4AE07A" /></div>
            <div className="min-w-0 flex-1"><p className="font-extrabold">Restock</p><p className="text-xs opacity-75">Fill the rocket rack and the bomb bay</p></div>
            <button type="button" disabled={s.coins < RESTOCK_PRICE} className="sb-btn sb-cta shrink-0 px-3 py-2 text-sm" onClick={() => { if (s.restock()) { sfx("buy"); onChange(); } }}><CoinIcon size={15} />{RESTOCK_PRICE}</button>
          </div>
        </>
      )}
      <p className="mt-3 flex items-center justify-center gap-1 text-sm font-bold opacity-85">You have <CoinIcon size={15} />{s.coins.toLocaleString()} · Lives {s.lives}/{MAX_LIVES}</p>
    </div>
  );
}

// ---------------------------------------------------------------- the skies
function SkyThumb({ index }: { index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const s = SKIES[index], W = 160, H = 110; cv.width = W; cv.height = H;
    const c = cv.getContext("2d")!, g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, s.noon.top); g.addColorStop(0.6, s.noon.mid); g.addColorStop(1, s.noon.low); c.fillStyle = g; c.fillRect(0, 0, W, H);
    let seed = index * 97 + 13; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    // faceted hills, the sea, two puffy clouds and a little plane
    c.fillStyle = s.ground[4]; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 16) c.lineTo(x, H - 36 - rnd() * 30 * (s.height / 400)); c.lineTo(W, H); c.fill();
    c.fillStyle = s.ground[2]; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 20) c.lineTo(x, H - 20 - rnd() * 16); c.lineTo(W, H); c.fill();
    c.fillStyle = s.terrain === "floating" ? "#F4F8FF" : s.shallow; c.fillRect(0, H - 13, W, 13);
    c.fillStyle = "rgba(255,255,255,.9)"; for (const [x, y, r] of [[30, 26, 10], [44, 22, 13], [58, 27, 9], [112, 40, 8], [124, 36, 11]]) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
    c.save(); c.translate(W * 0.68, H * 0.3); c.rotate(-0.15); c.fillStyle = "#FF5A4A"; c.fillRect(-10, -2, 20, 4); c.fillRect(-2, -9, 4, 18); c.fillRect(-12, -1, 3, 2); c.restore();
  }, [index]);
  return <canvas ref={ref} />;
}
function Skies({ stage }: { stage: number }) {
  const cur = Math.floor((Math.min(stage, DESIGNED_STAGES) - 1) / STAGES_PER_SKY);
  return (
    <div>
      <div className="sb-skies">
        {SKIES.map((t, i) => {
          const done = Math.max(0, Math.min(STAGES_PER_SKY, stage - 1 - i * STAGES_PER_SKY)), lock = i > cur && stage <= DESIGNED_STAGES;
          return (
            <div key={t.id} className={`sb-sky ${lock ? "lock" : ""} ${i === cur && stage <= DESIGNED_STAGES ? "now" : ""}`}>
              <SkyThumb index={i} />
              <div className="lbl"><p className="truncate">{lock ? <Lock className="mr-1 inline size-3.5" /> : null}{t.name}</p><p className="truncate text-[11px] font-bold opacity-80">{done}/{STAGES_PER_SKY} · {t.blurb}</p></div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-center text-sm font-bold opacity-85">{stage > DESIGNED_STAGES ? `All ${DESIGNED_STAGES} stages won! Remix stages never end.` : `Win all ${DESIGNED_STAGES} stages to unlock endless remix stages.`}</p>
    </div>
  );
}

function Help({ onPlay, onControls }: { onPlay: () => void; onControls: () => void }) {
  return (
    <div className="grid gap-2 text-[15px]">
      {[
        [<Plane key="i" className="size-5" stroke="#8AE0FF" />, "Phone: steer with the stick under your left thumb. Your guns fire by themselves when a rival is in the sights; hold FIRE to shoot anyway. Computer: move the mouse (or WASD) to steer, click or Space to fire."],
        [<Swords key="i" className="size-5" stroke="#FF8A7A" />, "Every pilot in the sky fights everyone. The standings show who has the most takedowns this round — finish on top for a bigger bonus."],
        [<Rocket key="i" className="size-5" stroke="#FFC43A" />, "Hold a rival near the nose until the rocket ring says LOCKED, then fire a rocket. Swarm pods and the Thunderbolt are in the Hangar."],
        [<Bomb key="i" className="size-5" stroke="#9ACB6A" />, "In ground raids and convoys, bombs fall on the gold circle: use them on flak guns, hangars, fuel tanks and ships."],
        [<Undo2 key="i" className="size-5" stroke="#C8A8FF" />, "FLIP loops you round to face the other way — the fastest way to turn on someone behind you. ROLL dodges bullets."],
        [<Heart key="i" size={20} />, "Shoot planes down for coins; fly through crates for repairs, lives, rockets, bombs and power-ups (rapid fire, fire rounds, shield, turbo, magnet, wingmen)."],
        [<Check key="i" className="size-5" stroke="#7AF0C8" />, "Every stage is many rounds and a boss. You're saved at the start of every round; with no lives left only the round starts over. The next stage starts by itself."],
      ].map(([i, t], k) => <div key={k} className="flex items-start gap-3 rounded-2xl bg-white/[.06] p-3"><span className="mt-0.5 shrink-0">{i}</span><span>{t}</span></div>)}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" className="sb-btn sb-ghost py-3 text-lg" onClick={onControls}><Keyboard className="size-5" /> Controls</button>
        <button type="button" className="sb-btn sb-cta py-3 text-lg" onClick={onPlay}><Play className="size-5 fill-current" /> Take off</button>
      </div>
    </div>
  );
}

function Key({ k, wide }: { k: string; wide?: boolean }) { return <span className={`sb-key ${wide ? "wide" : ""}`}>{k}</span>; }
function Pad({ c, children, label }: { c: string; children: React.ReactNode; label: string }) { return <span className="sb-pad" style={{ ["--b1" as string]: c }}><span className="dot">{children}</span><small>{label}</small></span>; }
const STEPS: { title: string; phone: React.ReactNode; web: React.ReactNode }[] = [
  { title: "Fly", phone: <><div className="sb-demo"><Pad c="#6A8AC8" label="LEFT THUMB"><Plane className="size-7" /></Pad><Pad c="#1E8AB8" label="TURBO"><Gauge className="size-7" /></Pad></div><p>Put your left thumb anywhere on the left side and push: up climbs, down dives, left and right turn. Hold TURBO for speed (it refills).</p></>, web: <><div className="sb-demo"><Key k="Mouse" wide /><Key k="W" /><Key k="A" /><Key k="S" /><Key k="D" /><Key k="Shift" wide /></div><p>Move the mouse away from the middle of the screen to turn and climb (or use WASD / the arrows). Shift is turbo.</p></> },
  { title: "Shoot", phone: <><div className="sb-demo"><Pad c="#D8283A" label="FIRE"><Crosshair className="size-7" /></Pad></div><p>The guns fire by themselves when a rival is in your sights. Hold FIRE to shoot anyway. Coloured arrows at the edge point to rivals off screen.</p></>, web: <><div className="sb-demo"><Key k="Click" wide /><Key k="Space" wide /></div><p>Hold the mouse button or Space to fire; the guns also fire by themselves at a rival in the sights.</p></> },
  { title: "Rockets and bombs", phone: <><div className="sb-demo"><Pad c="#E88A10" label="ROCKET"><Rocket className="size-7" /></Pad><Pad c="#3A6A2A" label="BOMB"><Bomb className="size-7" /></Pad></div><p>Keep a rival near the nose until the ring says LOCKED, then ROCKET. BOMB drops a bomb on the gold circle (raids and convoys).</p></>, web: <><div className="sb-demo"><Key k="Right click" wide /><Key k="E" /><Key k="Q" /></div><p>Right-click or E fires a rocket; Q drops a bomb.</p></> },
  { title: "Flip and roll", phone: <><div className="sb-demo"><Pad c="#6A3AC8" label="FLIP"><Undo2 className="size-7" /></Pad><Pad c="#C83A8A" label="ROLL"><RotateCw className="size-7" /></Pad></div><p>FLIP loops you round to face the other way. ROLL is a quick barrel roll that dodges bullets.</p></>, web: <><div className="sb-demo"><Key k="R" /><Key k="C" /></div><p>R flips you round, C rolls out of the line of fire.</p></> },
  { title: "Rule the skies", phone: <><p>Each stage is a long run of rounds — free-for-alls, ace hunts, bomber waves, balloons, raids, squads, ring rallies, convoys — and a boss. Grab crates for repairs, ammo and power-ups. Your gun power (<b>PWR</b>) grows every stage.</p></>, web: <><p>Each stage is a long run of rounds — free-for-alls, ace hunts, bomber waves, balloons, raids, squads, ring rallies, convoys — and a boss. Grab crates for repairs, ammo and power-ups. Your gun power (<b>PWR</b>) grows every stage. Esc pauses.</p></> },
];
function Tutorial({ touch, onDone, first }: { touch: boolean; onDone: () => void; first: boolean }) {
  const [i, setI] = useState(0); const [phone, setPhone] = useState(touch);
  const st = STEPS[i], last = i === STEPS.length - 1;
  return (
    <motion.div className="sb-tut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div key={i} className="sb-tutcard sb-glass" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 340, damping: 28 }}>
        <div className="flex items-center justify-between gap-2">
          <span className="sb-kicker">Flight school · {i + 1} / {STEPS.length}</span>
          <div className="sb-tabs m-0"><button type="button" className={`sb-tab px-3 ${phone ? "on" : ""}`} onClick={() => setPhone(true)}>Phone</button><button type="button" className={`sb-tab px-3 ${!phone ? "on" : ""}`} onClick={() => setPhone(false)}>Computer</button></div>
        </div>
        <p className="sb-display mt-3 text-[26px] leading-tight">{st.title}</p>
        <div className="sb-tutbody">{phone ? st.phone : st.web}</div>
        <div className="sb-dotsrow">{STEPS.map((_, k) => <i key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="mt-3 flex gap-2">
          {i > 0 && <button type="button" className="sb-btn sb-ghost flex-1 py-3" onClick={() => { sfx("tap"); setI(i - 1); }}>Back</button>}
          {!last && <button type="button" className="sb-btn sb-ghost flex-1 py-3" onClick={() => { sfx("tap"); onDone(); }}>Skip</button>}
          <button type="button" className="sb-btn sb-cta flex-[1.4] py-3 text-lg" onClick={() => { sfx("tap"); if (last) onDone(); else setI(i + 1); }}>{last ? (first ? "Take off!" : "Got it") : "Next"}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
