"use client";
// Moonblade Ninja: the screens around the game — the home screen over the living world (the logo, the stage you're on
// with its land, target and brief, PLAY / CONTINUE, your ninja, and an app-style tab bar for Ninjas, Dojo, Journey and
// Settings as bottom sheets), the pixel HUD (hearts, shuriken, the moon gauge, coins, the mission tracker with a dot for
// every section, the boss's bar), cinematic cards and banners that never stop play ("Stage 13 started!", the stage
// card, checkpoints, TARGET COMPLETE, the boss's name, STAGE CLEARED), and the controls: keys and mouse on computers,
// full-screen play on phones with the thumb controls of the site's shooting games: a floating joystick on the left (slide
// to run, push up to jump, pull down to drop) and big round SLASH, JUMP, DASH, STAR and MOON buttons on the right.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowBigUp, ChevronsRight, Moon, Move, Sword } from "lucide-react";
import { Pixelify_Sans } from "next/font/google";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type Action, type GameEvent, type Hud } from "../game";
import { stagePlan, MISSION_ICON, MISSION_LABEL, DESIGNED, VARIANTS, MOD_LABEL } from "../stages";
import { WORLDS } from "../worlds";
import { HEROES, SKILLS, UPGRADES, heroOf, upgradeCost, type HeroId } from "../gear";
import { useMoon, useMoonHydrated } from "../save";
import { FIRST_SOUNDS, MOON_SOUNDS, sfx } from "../sound";
import { MoonMusic } from "../music";
import { bake, NINJA } from "../rig";
import { MN_CSS } from "./styles";

const font = Pixelify_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-mn", display: "swap" });
type Sheet = "" | "ninjas" | "dojo" | "journey" | "settings";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string }

function Coin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#C88A10" />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#FFD23F" />
      <path d="M3 3h2v2h-2z" fill="#C88A10" />
    </svg>
  );
}
function Heart({ full }: { full: boolean }) {
  return (
    <svg width={16} height={15} viewBox="0 0 11 10" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M1 0h3v1h1v1h1v-1h1v-1h3v1h1v4h-1v1h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-4h1z" fill="#05040a" />
      <path d="M2 1h2v1h1v1h1v-1h1v-1h2v1h1v3h-1v1h-1v1h-1v1h-1v1h-1v-1h-1v-1h-1v-1h-1v-1h-1v-3h1z" fill={full ? "#ff3a5a" : "#3a2a3a"} />
      {full && <path d="M2 2h1v1h-1z" fill="#ffc8d0" />}
    </svg>
  );
}
function Star() {
  return (
    <svg width={15} height={15} viewBox="0 0 9 9" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M4 0h1v3h1v-1h1v1h-1v1h3v1h-3v1h1v1h-1v-1h-1v3h-1v-3h-1v1h-1v-1h1v-1h-3v-1h3v-1h-1v-1h1v1h1z" fill="#e8eef8" />
      <path d="M4 4h1v1h-1z" fill="#2a2a34" />
    </svg>
  );
}

/** a ninja's portrait, baked from the same pixel rig the game uses */
const faces = new Map<string, string>();
function faceUrl(id: HeroId) {
  const hit = faces.get(id); if (hit) return hit;
  const h = heroOf(id);
  const fig = bake({ ...h.look, scale: 1 }, { win: NINJA.win });
  const sh = fig.sheets.win;
  const c = document.createElement("canvas"); c.width = 40; c.height = 44;
  const x = c.getContext("2d")!; x.imageSmoothingEnabled = false;
  x.drawImage(sh.img, 0, 0, sh.w, sh.h, 20 - sh.ox, 46 - sh.oy, sh.w, sh.h);
  const url = c.toDataURL(); faces.set(id, url);
  return url;
}
function Face({ id }: { id: HeroId }) {
  const src = useMemo(() => faceUrl(id), [id]);
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="mn-face" src={src} alt="" />;
}

/** keep a finger's button pressed even if it slides off (some browsers refuse; that's fine) */
function grab(e: React.PointerEvent) { try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* not capturable */ } }

/** an action button for the thumb: presses on touch-down; SLASH keeps slashing while held, so the combo flows */
function ActBtn({ cls, label, c1, off, cnt, fill, hold, onPress, onRelease, children }: { cls: string; label: string; c1: string; off?: boolean; cnt?: number; fill?: number; hold?: boolean; onPress: () => void; onRelease: () => void; children: React.ReactNode }) {
  const timer = useRef<number | null>(null);
  const down = useRef(false);
  const [on, setOn] = useState(false);
  const up = () => { if (!down.current) return; down.current = false; setOn(false); onRelease(); if (timer.current) { window.clearInterval(timer.current); timer.current = null; } };
  useEffect(() => () => { if (timer.current) window.clearInterval(timer.current); }, []);
  return (
    <button type="button" aria-label={label} className={`mn-act ${cls} ${off ? "off" : ""} ${on ? "on" : ""}`} style={{ ["--b1" as string]: c1 }}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); grab(e); down.current = true; setOn(true); onPress(); if (hold) timer.current = window.setInterval(onPress, 150); }}
      onPointerUp={up} onPointerCancel={up} onPointerLeave={up} onContextMenu={(e) => e.preventDefault()}>
      {children}
      {fill !== undefined && fill < 1 && <span className="fill" style={{ ["--p" as string]: `${Math.round(fill * 360)}deg` }} />}
      {cnt !== undefined && <b className="cnt">{cnt}</b>}
      <small>{label}</small>
    </button>
  );
}

/** the floating joystick: put a thumb anywhere on the left, slide to run, push up to jump, pull down to drop */
function Joystick({ game }: { game: React.RefObject<Game | null> }) {
  const [st, setSt] = useState<{ x: number; y: number; kx: number; ky: number } | null>(null);
  const id = useRef<number | null>(null);
  const jumping = useRef(false);
  const end = () => { id.current = null; setSt(null); const g = game.current; if (!g) return; g.setMove(0); g.setDown(false); if (jumping.current) { jumping.current = false; g.press("jump", false); } };
  return (
    <div className="mn-joy"
      onPointerDown={(e) => { if (id.current !== null) return; id.current = e.pointerId; grab(e); const r = e.currentTarget.getBoundingClientRect(); setSt({ x: e.clientX - r.left, y: e.clientY - r.top, kx: 0, ky: 0 }); }}
      onPointerMove={(e) => {
        if (id.current !== e.pointerId || !st) return;
        const g = game.current; if (!g) return;
        const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - st.x, dy = e.clientY - r.top - st.y, d = Math.hypot(dx, dy), l = Math.min(52, d) / (d || 1);
        setSt({ ...st, kx: dx * l, ky: dy * l });
        g.setMove(Math.abs(dx) < 9 ? 0 : Math.max(-1, Math.min(1, dx / 38)));
        g.setDown(dy > 34 && Math.abs(dy) > Math.abs(dx));
        if (dy < -34 && !jumping.current) { jumping.current = true; g.press("jump", true); } else if (dy > -14 && jumping.current) { jumping.current = false; g.press("jump", false); }
      }}
      onPointerUp={end} onPointerCancel={end}>
      {st ? <><span className="base" style={{ left: st.x, top: st.y }} /><span className="knob" style={{ left: st.x + st.kx, top: st.y + st.ky }} /></> : <span className="ghost"><Move className="size-5" /><i>MOVE</i></span>}
    </div>
  );
}

export default function MoonApp({ slug }: { slug: string; title: string }) {
  const ready = useMoonHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, goLandscape, reportScore } = usePlayer();
  const save = useMoon();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [intro, setIntro] = useState<{ n: number; title: string; world: string; brief: string; icon: string; label: string; resume: boolean; extra: string } | null>(null);
  const [cleared, setCleared] = useState<{ n: number; kills: number; coins: number; rescued: number; boss: boolean } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const root = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const music = useRef<MoonMusic | null>(null);
  const tipDone = useRef(true);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 2000, kick?: string) => {
    const id = Math.random();
    setBanner({ id, big, sub, color, kick });
    setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  }, []);
  const toastIt = useCallback((text: string, color = "#bfe8ff", ms = 1800) => {
    const id = Math.random();
    setToast({ id, text, color });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, []);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Sharpening the blade");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(MOON_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { const m = new MoonMusic(); music.current = m; return () => { m.dispose(); music.current = null; }; }, []);
  useEffect(() => { if (ready && screen === "home") { const s = useMoon.getState(); music.current?.title(stagePlan(s.stage).world, s.stage); } }, [ready, screen]);

  const onEvent = useCallback((e: GameEvent) => {
    const g = gameRef.current;
    switch (e.k) {
      case "intro": {
        setCleared(null);
        const extra = [e.variant ? VARIANTS[e.variant] : "", ...e.mods.map((m) => MOD_LABEL[m as keyof typeof MOD_LABEL] ?? m)].filter(Boolean).join(" · ");
        setIntro({ n: e.n, title: e.title, world: e.world, brief: e.brief, icon: MISSION_ICON[e.mission], label: MISSION_LABEL[e.mission], resume: e.resume, extra });
        if (e.next) say(`STAGE ${e.n} STARTED`, `${e.world} — ${MISSION_LABEL[e.mission]}`, "#bfe8ff", 2800, "Onward, ninja");
        else if (e.resume) say("BACK IN THE FIGHT", `Stage ${e.n} · from your last shrine`, "#ffe2a0", 2400);
        if (g) music.current?.section(g.plan, g.sec);
        setTimeout(() => setIntro((i) => (i && i.n === e.n ? null : i)), 5200);
        break;
      }
      case "go": setIntro(null); if (!tipDone.current) { tipDone.current = true; setTip(touch ? "◀ ▶ move · JUMP twice to double-jump, hold against a wall to slide · SLASH cuts arrows back · STAR throws shuriken · DASH · MOON when the gauge is full" : "A/D move · W or Space jump (twice to double-jump) · J slash (cuts arrows back) · K shuriken · L or Shift dash · I special · S + J in the air = down-stab"); setTimeout(() => setTip(null), 9000); } break;
      case "checkpoint": if (e.sec > 0) toastIt(`⛩️ Shrine lit · section ${e.sec + 1} of ${e.of}`, "#ffe2a0", 2000); if (g) music.current?.section(g.plan, e.sec); break;
      case "progress": toastIt(`${MISSION_ICON[g?.plan.mission ?? "scrolls"]} ${e.label} ${e.count} / ${e.target}`, "#ffe08a", 1700); break;
      case "done": say("TARGET COMPLETE!", e.text, "#7cff8a", 3600, "Mission"); break;
      case "sealed": say("THE GATE IS SEALED", e.text, "#ff8a5a", 3600); break;
      case "boss": say(e.name.toUpperCase(), e.title, "#ff5a6a", 3200, "Boss"); if (g) music.current?.boss(g.plan); break;
      case "bossDown": say(`${e.name.toUpperCase()} FALLS!`, "The Moon Gate is open", "#ffd23f", 3600, "Victory"); break;
      case "clear": {
        setCleared({ n: e.n, kills: e.kills, coins: e.coins, rescued: e.rescued, boss: e.boss });
        const s = useMoon.getState();
        s.setCoins(g?.coins ?? s.coins);
        s.clear(e.n, e.kills, e.rescued, e.boss);
        useProfile.getState().earnCoins(5 + Math.floor(e.n / 20));
        reportScore(e.n, { level: e.n, won: true });
        track("moon_clear", { stage: e.n });
        const joined = HEROES.find((h) => h.unlockAt === e.n + 1);
        if (joined) setTimeout(() => toastIt(`🥷 ${joined.name} joins the clan!`, "#ffd23f", 3200), 1600);
        setTimeout(() => setCleared(null), 4200);
        break;
      }
      case "down": say("DOWN!", "Back to the last shrine…", "#ff5a6a", 1600); break;
      case "toast": toastIt(e.text, e.color, 2200); break;
      case "banner": say(e.big, e.sub, e.color, 2400); break;
      case "save": { const s = useMoon.getState(); s.setCheckpoint({ stage: e.stage, sec: e.sec, count: e.count, done: e.done, general: e.general }); s.setCoins(e.coins); break; }
      case "ready": toastIt("🌙 Special move ready!", "#ffd23f", 1500); break;
      case "skill": { const k = SKILLS[e.name as keyof typeof SKILLS]; if (k) toastIt(`${k.icon} ${k.name}!`, "#bfe8ff", 1200); break; }
      case "alarm": say("ALARM!", "A lookout rang the bell — ninja incoming", "#ff8a3a", 2200); break;
      default: break;
    }
  }, [say, toastIt, touch, reportScore]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  // ---------------------------------------------------------------- the game
  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useMoon.getState();
    const g = new Game(host.current, { hero: s.hero, levels: s.levels, coins: s.coins, cine: s.cine, shake: s.shake, touch, onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e) });
    gameRef.current = g;
    const size = () => { const r = host.current?.getBoundingClientRect(); if (r) g.resize(r.width, r.height); };
    size();
    const ro = new ResizeObserver(size); ro.observe(host.current);
    g.load(s.stage, "attract");
    g.start();
    loadRef.current(null);
    const flush = setInterval(() => { const gg = gameRef.current; if (gg && gg.mode !== "attract") useMoon.getState().setCoins(gg.coins); }, 1500);
    return () => { clearInterval(flush); ro.disconnect(); useMoon.getState().setCoins(g.coins); g.dispose(); gameRef.current = null; };
  }, [ready, touch]);

  useEffect(() => {
    const g = gameRef.current; if (!g) return;
    if (paused) { g.stop(); music.current?.pause(); useMoon.getState().setCoins(g.coins); } else { g.start(); music.current?.resume(); }
  }, [paused]);
  useEffect(() => { setInRound(screen === "play"); setImmersive(screen === "play"); }, [screen, setInRound, setImmersive]);
  useEffect(() => () => { setInRound(false); setImmersive(false); setMenu([]); }, [setInRound, setImmersive, setMenu]);
  const fever = !!hud?.boss;
  useEffect(() => { music.current?.fever(fever); }, [fever]);

  // ---------------------------------------------------------------- flow
  const play = useCallback(() => {
    const g = gameRef.current; if (!g) return;
    sfx("tap");
    if (touch) void goLandscape().catch(() => undefined);
    setSheet(""); setScreen("play"); setCleared(null);
    const s = useMoon.getState();
    g.setCoins(s.coins); g.setLevels(s.levels); g.setCine(s.cine); g.setShake(s.shake);
    if (g.hero.id !== s.hero) g.setHero(s.hero);
    const cp = s.cp && s.cp.stage === s.stage ? s.cp : null;
    g.load(s.stage, "intro", cp);
    tipDone.current = s.seenHelp; s.sawHelp();
  }, [touch, goLandscape]);
  const home = useCallback(() => {
    const g = gameRef.current;
    setIntro(null); setBanner(null); setCleared(null); setScreen("home");
    const s = useMoon.getState();
    if (g) { s.setCoins(g.coins); g.load(s.stage, "attract"); }
  }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "shrine", label: "Back to the last shrine", icon: "⛩️", onSelect: () => { const g = gameRef.current; const s = useMoon.getState(); if (g) g.load(g.plan.n, "intro", s.cp && s.cp.stage === g.plan.n ? s.cp : null); } },
      { id: "restart", label: "Restart this stage", icon: "🔄", onSelect: () => { useMoon.setState({ cp: null }); const g = gameRef.current; if (g) g.load(g.plan.n, "intro", null); } },
      { id: "ninjas", label: "Ninjas & Dojo", icon: "🥷", onSelect: () => { home(); setSheet("ninjas"); } },
      { id: "home", label: "Main menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  // ---------------------------------------------------------------- keys and mouse
  useEffect(() => {
    if (screen !== "play") return;
    const keys = new Set<string>();
    const g = () => gameRef.current;
    const map: Record<string, Action> = { w: "jump", arrowup: "jump", " ": "jump", j: "attack", k: "throw", l: "dash", shift: "dash", i: "skill", u: "skill" };
    const sync = () => { const x = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0); g()?.setMove(x); g()?.setDown(keys.has("s") || keys.has("arrowdown")); };
    const kd = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "escape" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
      if (e.repeat) return;
      keys.add(k); sync();
      const a = map[k]; if (a) g()?.press(a, true);
    };
    const ku = (e: KeyboardEvent) => { const k = e.key.toLowerCase(); keys.delete(k); sync(); const a = map[k]; if (a) g()?.press(a, false); };
    const md = (e: MouseEvent) => { if ((e.target as HTMLElement).closest("button")) return; if (e.button === 0) g()?.press("attack", true); if (e.button === 2) g()?.press("throw", true); };
    const mu = (e: MouseEvent) => { if (e.button === 0) g()?.press("attack", false); if (e.button === 2) g()?.press("throw", false); };
    const cm = (e: MouseEvent) => e.preventDefault();
    const el = root.current!;
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    if (!touch) { el.addEventListener("mousedown", md); window.addEventListener("mouseup", mu); el.addEventListener("contextmenu", cm); }
    const blur = () => { keys.clear(); sync(); for (const a of ["jump", "attack", "throw", "dash", "skill"] as Action[]) g()?.press(a, false); };
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); el.removeEventListener("mousedown", md); window.removeEventListener("mouseup", mu); el.removeEventListener("contextmenu", cm); window.removeEventListener("blur", blur); blur(); };
  }, [screen, touch]);

  if (!ready) return <div className={`mn ${font.variable}`}><style>{MN_CSS}</style></div>;
  const plan = stagePlan(save.stage);
  const hero = heroOf(save.hero);
  return (
    <div ref={root} className={`mn ${font.variable} ${touch ? "touch" : ""}`} data-slug={slug}>
      <style>{MN_CSS}</style>
      <div ref={host} className="mn-view" />

      {screen === "home" && (
        <div className="mn-home">
          <div className="mn-top">
            <span className="mn-coins"><Coin /> {save.coins.toLocaleString()}</span>
            <button className="mn-btn mn-ghost" onClick={() => { sfx("open"); setSheet("settings"); }} aria-label="Settings">⚙️</button>
          </div>
          <div className="mn-logo mn-pix" aria-label="Moonblade Ninja">
            <span className="a">M<span className="moon" />ONBLADE</span>
            <span className="b">NINJA</span>
          </div>
          <div>
            <div className="mn-panel mn-card">
              <div className="mn-stage">
                <div>
                  <div className="n">Stage {plan.n}{plan.n <= DESIGNED ? ` of ${DESIGNED}` : " · Endless"} · {plan.world.short}{plan.variant ? ` · ${VARIANTS[plan.variant]}` : ""}</div>
                  <div className="t">{plan.title}</div>
                </div>
                <div style={{ width: 54, flex: "none" }}><Face id={hero.id} /></div>
              </div>
              <div className="mn-mission"><span className="i">{MISSION_ICON[plan.mission]}</span><span><b>{MISSION_LABEL[plan.mission]}</b> — {plan.brief}</span></div>
              <div className="mn-row">
                <button className="mn-btn mn-cta mn-pix" onClick={play}>▶ {save.cp && save.cp.stage === save.stage ? "CONTINUE" : "PLAY"}</button>
              </div>
              <div style={{ textAlign: "center", fontSize: 13, color: "#9aa4d8" }}>{hero.name}, {hero.title} · {SKILLS[hero.skill].icon} {SKILLS[hero.skill].name}</div>
            </div>
            <div className="mn-tabs" style={{ marginTop: 10 }}>
              {([["ninjas", "🥷", "Ninjas"], ["dojo", "⛩️", "Dojo"], ["journey", "🗺️", "Journey"], ["settings", "⚙️", "Settings"]] as [Sheet, string, string][]).map(([k, i, l]) => (
                <button key={k} className="mn-btn mn-tab" onClick={() => { sfx("open"); setSheet(k); }}><b>{i}</b>{l}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className="mn-hud mn-pix">
          <div className="mn-hl">
            <div className="mn-hearts">{Array.from({ length: hud.maxHp }, (_, i) => <Heart key={i} full={i < hud.hp} />)}</div>
            <span className="mn-stat"><Star /> {hud.stars}<span style={{ marginLeft: 8 }}><Coin size={14} /></span> {hud.coins.toLocaleString()}</span>
            <div className={`mn-gauge ${hud.skillReady ? "full" : ""}`}><i style={{ width: `${Math.round(hud.energy * 100)}%` }} /></div>
            <span className="mn-stat" style={{ fontSize: 11, color: "#aab2e0" }}>Stage {hud.stage}</span>
          </div>
          <div className="mn-hc">
            <span className={`mn-chip ${hud.done ? "done" : ""}`}>{MISSION_ICON[hud.mission]} {hud.done ? "Reach the Moon Gate" : hud.mission === "boss" || hud.mission === "hunt" || hud.mission === "escape" ? hud.label : `${hud.label} ${hud.count}/${hud.target}`}</span>
            <div className="mn-dots">{Array.from({ length: Math.min(hud.secs, 18) }, (_, i) => <i key={i} className={i < hud.sec ? "on" : i === hud.sec ? "cur" : ""} />)}</div>
          </div>
          {hud.boss && <div className="mn-boss"><div className="nm">{hud.boss.name} — {hud.boss.title}</div><div className="bar"><i style={{ width: `${Math.round(hud.boss.hp * 100)}%` }} /></div></div>}
          {!touch && <div className="mn-keys">A D move · W jump · J slash · K shuriken · L dash · I special</div>}
        </div>
      )}

      {intro && screen === "play" && (
        <div className="mn-intro mn-pix">
          <div className="mn-panel box">
            <div className="s">Stage {intro.n} · {intro.icon} {intro.label}</div>
            <div className="t">{intro.title}</div>
            <div className="w">{intro.world}{intro.extra ? ` · ${intro.extra}` : ""}</div>
            <div className="b">{intro.brief}</div>
          </div>
        </div>
      )}
      {banner && screen === "play" && (
        <div className="mn-banner mn-pix" key={banner.id} style={{ color: banner.color ?? "#fff" }}>
          {banner.kick && <div className="k">{banner.kick}</div>}
          <div className="big">{banner.big}</div>
          {banner.sub && <div className="sub">{banner.sub}</div>}
        </div>
      )}
      {cleared && screen === "play" && (
        <div className="mn-clear mn-pix">
          <div className="big">STAGE {cleared.n} CLEARED!</div>
          <div className="st"><span>⚔️ {cleared.kills}</span><span><Coin size={14} /> {cleared.coins}</span>{cleared.rescued > 0 && <span>⛓️ {cleared.rescued}</span>}{cleared.boss && <span>👹 Boss</span>}</div>
        </div>
      )}
      {toast && screen === "play" && <div className="mn-toast mn-pix" key={toast.id} style={{ color: toast.color }}>{toast.text}</div>}
      {tip && screen === "play" && <div className="mn-tip mn-panel mn-pix">{tip}</div>}

      {screen === "play" && touch && hud && (
        <>
          <Joystick game={gameRef} />
          <div className="mn-acts mn-pix">
            <ActBtn cls="mn-moon" label="MOON" c1="#ffd23f" off={!hud.skillReady} fill={hud.energy} onPress={() => gameRef.current?.press("skill", true)} onRelease={() => gameRef.current?.press("skill", false)}><Moon className="size-6" strokeWidth={2.6} /></ActBtn>
            <ActBtn cls="mn-star" label="STAR" c1="#9fe8ff" off={hud.stars <= 0} cnt={hud.stars} onPress={() => gameRef.current?.press("throw", true)} onRelease={() => gameRef.current?.press("throw", false)}><Star /></ActBtn>
            <ActBtn cls="mn-dash" label="DASH" c1="#b06aff" onPress={() => gameRef.current?.press("dash", true)} onRelease={() => gameRef.current?.press("dash", false)}><ChevronsRight className="size-7" strokeWidth={2.6} /></ActBtn>
            <ActBtn cls="mn-jump" label="JUMP" c1="#2ae88a" onPress={() => gameRef.current?.press("jump", true)} onRelease={() => gameRef.current?.press("jump", false)}><ArrowBigUp className="size-8" strokeWidth={2.4} /></ActBtn>
            <ActBtn cls="mn-slash" label="SLASH" c1="#ff4a62" hold onPress={() => { const g = gameRef.current; g?.press("attack", false); g?.press("attack", true); }} onRelease={() => gameRef.current?.press("attack", false)}><Sword className="size-10" strokeWidth={2.4} /></ActBtn>
          </div>
        </>
      )}

      {sheet && (
        <div className="mn-sheet mn-panel mn-pix" role="dialog" aria-label={sheet}>
          <h3>{sheet === "ninjas" ? "Ninjas" : sheet === "dojo" ? "Dojo" : sheet === "journey" ? "Journey" : "Settings"} <button className="mn-btn mn-ghost" onClick={() => { sfx("tap"); setSheet(""); }} aria-label="Close">✕</button></h3>
          {sheet === "ninjas" && (
            <div className="mn-grid">
              {HEROES.map((h) => {
                const have = save.heroes.includes(h.id), on = save.hero === h.id;
                return (
                  <button key={h.id} className={`mn-btn mn-item ${on ? "on" : ""}`} onClick={() => { if (have) { save.pickHero(h.id); sfx("equip"); } else if (save.buyHero(h.id)) sfx("buy"); else sfx("tap"); }}>
                    <Face id={h.id} />
                    <span className="nm" style={{ color: h.color }}>{h.name}</span>
                    <span className="tx">{h.title}. {h.blurb}</span>
                    <span className="tx">{SKILLS[h.skill].icon} {SKILLS[h.skill].name}: {SKILLS[h.skill].text}</span>
                    <span className="pr">{on ? "✔ Playing" : have ? "Pick" : <><Coin size={12} /> {h.price.toLocaleString()} · or free at stage {h.unlockAt}</>}</span>
                  </button>
                );
              })}
            </div>
          )}
          {sheet === "dojo" && (
            <div className="mn-grid">
              {UPGRADES.map((u) => {
                const lv = save.levels[u.id], max = lv >= u.max, cost = upgradeCost(u.id, lv);
                return (
                  <button key={u.id} className="mn-btn mn-item" onClick={() => { if (!max && save.upgrade(u.id)) sfx("upgrade"); else sfx("tap"); }}>
                    <span className="nm">{u.icon} {u.name}</span>
                    <span className="tx">{u.text}</span>
                    <div className="mn-bar"><i style={{ width: `${(lv / u.max) * 100}%` }} /></div>
                    <span className="pr">{max ? "MAX" : <><Coin size={12} /> {cost.toLocaleString()}</>}</span>
                  </button>
                );
              })}
            </div>
          )}
          {sheet === "journey" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 14 }}>
              <div>Stage <b>{save.stage}</b>{save.stage <= DESIGNED ? ` of ${DESIGNED}` : " — the endless journey"} · best {save.best} · {save.kills.toLocaleString()} foes · {save.rescued} villagers · {save.bosses} bosses</div>
              <div className="mn-grid">
                {WORLDS.map((w, i) => {
                  const first = i * 5 + 1, seen = save.best + 1 >= first;
                  return (
                    <div key={w.id} className="mn-item" style={{ opacity: seen ? 1 : 0.45, background: `linear-gradient(180deg,${w.sky[1]}55,${w.sky[0]}aa)` }}>
                      <span className="nm">{w.name}</span>
                      <span className="tx">Stages {first}–{first + 4}, then every 60 stages at a new hour</span>
                    </div>
                  );
                })}
              </div>
              <div className="mn-row" style={{ justifyContent: "flex-start" }}>
                <span>Replay a stage:</span>
                {[Math.max(1, save.stage - 5), Math.max(1, save.stage - 1), save.stage].filter((v, i, a) => a.indexOf(v) === i).map((n) => (
                  <button key={n} className="mn-btn mn-ghost" onClick={() => { useMoon.getState().goStage(n); sfx("tap"); setSheet(""); const g = gameRef.current; if (g) g.load(n, "attract"); }}>{n}</button>
                ))}
              </div>
            </div>
          )}
          {sheet === "settings" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 14 }}>
              <button className="mn-btn mn-ghost" onClick={() => { save.setCine(!save.cine); gameRef.current?.setCine(!save.cine); sfx("tap"); }}>🎬 Cinematic cameras: <b>{save.cine ? "On" : "Off"}</b></button>
              <button className="mn-btn mn-ghost" onClick={() => { save.setShake(!save.shake); gameRef.current?.setShake(!save.shake); sfx("tap"); }}>📳 Screen shake: <b>{save.shake ? "On" : "Off"}</b></button>
              <div className="mn-item"><span className="nm">Controls</span><span className="tx">Computer: A / D move · W, ↑ or Space jump (twice for a double jump; jump at a wall to wall-jump; jump near a hook to swing) · S drop down · J or left click slash · K or right click shuriken · L or Shift dash · I special move · S + J in the air: down-stab.</span><span className="tx">Phone: slide on the left pad to move (▼ to drop), JUMP, SLASH, STAR, DASH and MOON on the right.</span></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
