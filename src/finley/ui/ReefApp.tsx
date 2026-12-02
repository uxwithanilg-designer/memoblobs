"use client";
// Finley's Reef Rescue: the screens around the game — the home screen over the living sea (the logo, the stage you're
// on with its sea, mission and brief, PLAY / CONTINUE, Finley in the outfit you picked, and an app-style tab bar for
// Outfits, Journey and Settings as bottom sheets), the HUD (the stage and a dot for every room, the mission, the room's
// task, coins, the pipe room's turns, the boss's bar) with big thumb buttons for HINT and RETRY, and cinematic cards
// and banners that never stop play ("Stage 13 started!", the stage card, SAVED!, OOPS!, the boss's name, STAGE
// CLEARED). Everything is a tap: pins, pipe tiles and the riddle items are all touched right in the 3D scene.
import { useCallback, useEffect, useRef, useState } from "react";
import { Lightbulb, RotateCcw } from "lucide-react";
import { Pixelify_Sans } from "next/font/google";
import { usePlayer } from "@/components/player/PlayerContext";
import { audio } from "@/lib/audio";
import { track } from "@/lib/analytics";
import { useProfile } from "@/lib/store";
import { Game, type GameEvent, type Hud } from "../game";
import { stagePlan, MISSION_ICON, MISSION_LABEL, DESIGNED, HOURS, PER_VISIT } from "../stages";
import { SEAS, BOSS_NAME } from "../worlds";
import { OUTFITS, outfitOf, useReef, useReefHydrated, type Outfit } from "../save";
import { FIRST_SOUNDS, REEF_SOUNDS, sfx } from "../sound";
import { ReefMusic } from "../music";
import { RF_CSS } from "./styles";

const font = Pixelify_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-rf", display: "swap" });
type Sheet = "" | "outfits" | "journey" | "settings";
interface Banner { id: number; big: string; sub?: string; kick?: string; color?: string }
const HINT_PRICE = 40;
const WHY: Record<string, string> = {
  burn: "Finley swam into lava! Cool it with water first.", poison: "The green ooze got Finley. Keep it away!", boom: "KABOOM! Keep bombs away from the fish.",
  lost: "Finley was swept away…", eaten: "CHOMP! A predator reached Finley through the water.", stuck: "No pins left and Finley is still dry.",
  eel: "ZAP! The water woke the electric eel.", moves: "Out of turns — the pipes never connected.",
};
const CHEERS = ["SAVED!", "SPLASH!", "NICE!", "FIN-TASTIC!", "PERFECT!", "SWIMMING!", "BRILLIANT!", "SO SMART!"];

function Coin({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M2 0h4v1h1v1h1v4h-1v1h-1v1h-4v-1h-1v-1h-1v-4h1v-1h1z" fill="#C88A10" />
      <path d="M2 1h4v1h1v4h-1v1h-4v-1h-1v-4h1z" fill="#FFD23F" />
      <path d="M3 3h2v2h-2z" fill="#C88A10" />
    </svg>
  );
}
/** a pixel portrait of Finley in an outfit */
function FishIcon({ o, size = 64 }: { o: Outfit; size?: number }) {
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 20 14" aria-hidden="true" shapeRendering="crispEdges">
      <path d="M0 3h2v1h1v1h1v4h-1v1h-1v1h-2z" fill={o.fin} />
      <path d="M6 2h7v1h2v1h2v1h1v1h1v2h-1v1h-1v1h-2v1h-2v1h-7v-1h-1v-1h-1v-6h1v-1h1z" fill={o.body} />
      <path d="M8 2h2v10h-2z" fill={o.stripe} />
      <path d="M12 3h1v8h-1z" fill={o.band} />
      <path d="M9 0h3v2h-3z" fill={o.fin} />
      <path d="M15 5h2v2h-2z" fill="#fff" /><path d="M16 5h1v2h-1z" fill="#0a0a14" />
      <path d="M17 9h1v1h-1z" fill="#3a1a2a" />
      <path d="M8 12h3v2h-3z" fill={o.fin} />
    </svg>
  );
}

export default function ReefApp({ slug }: { slug: string; title: string }) {
  const ready = useReefHydrated();
  const { setLoading, setInRound, setImmersive, setMenu, paused, goLandscape, reportScore } = usePlayer();
  const save = useReef();
  const [screen, setScreen] = useState<"home" | "play">("home");
  const [sheet, setSheet] = useState<Sheet>("");
  const [hud, setHud] = useState<Hud | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; color: string } | null>(null);
  const [intro, setIntro] = useState<{ n: number; title: string; sea: string; brief: string; icon: string; label: string; rooms: number; hour: number } | null>(null);
  const [cleared, setCleared] = useState<{ n: number; rooms: number; coins: number; boss: boolean } | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches);
  const host = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const music = useRef<ReefMusic | null>(null);
  const tipDone = useRef(true);
  const timers = useRef<number[]>([]);
  const later = useCallback((f: () => void, ms: number) => { const id = window.setTimeout(f, ms); timers.current.push(id); }, []);
  useEffect(() => () => { timers.current.forEach((t) => clearTimeout(t)); }, []);

  const say = useCallback((big: string, sub?: string, color?: string, ms = 2000, kick?: string) => {
    const id = Math.random();
    setBanner({ id, big, sub, color, kick });
    later(() => setBanner((b) => (b?.id === id ? null : b)), ms);
  }, [later]);
  const toastIt = useCallback((text: string, color = "#bff4ff", ms = 1800) => {
    const id = Math.random();
    setToast({ id, text, color });
    later(() => setToast((t) => (t?.id === id ? null : t)), ms);
  }, [later]);

  // ---------------------------------------------------------------- boot
  const loadRef = useRef(setLoading);
  useEffect(() => { loadRef.current = setLoading; }, [setLoading]);
  useEffect(() => {
    loadRef.current(0.3, "Filling the tanks");
    void audio.preload(FIRST_SOUNDS);
    const id = setTimeout(() => void audio.preload(REEF_SOUNDS), 2500);
    void audio.stopMusic(0.2);
    return () => clearTimeout(id);
  }, []);
  useEffect(() => { const m = new ReefMusic(); music.current = m; return () => { m.dispose(); music.current = null; }; }, []);
  useEffect(() => { if (ready && screen === "home") { const s = useReef.getState(); music.current?.title(stagePlan(s.stage).sea, s.stage); } }, [ready, screen]);

  const onEvent = useCallback((e: GameEvent) => {
    const g = gameRef.current;
    switch (e.k) {
      case "intro": {
        setCleared(null);
        setIntro({ n: e.n, title: e.title, sea: e.sea, brief: e.brief, icon: MISSION_ICON[e.mission], label: MISSION_LABEL[e.mission], rooms: e.rooms, hour: e.hour });
        if (e.next) say(`STAGE ${e.n} STARTED`, `${e.sea} — ${MISSION_LABEL[e.mission]}`, "#8af0ff", 2800, "Next dive");
        else if (e.resume) say("WELCOME BACK", `Stage ${e.n} · right where you left off`, "#ffe2a0", 2400);
        later(() => setIntro((i) => (i && i.n === e.n ? null : i)), 4800);
        break;
      }
      case "go":
        setIntro(null);
        if (!tipDone.current) { tipDone.current = true; setTip(touch ? "Tap a golden pin to pull it. Water must reach Finley — keep lava, ooze, bombs and sharks away. Stuck? Tap HINT." : "Click a golden pin to pull it. Water must reach Finley — keep lava, ooze, bombs and sharks away. H = hint · R = retry the room."); later(() => setTip(null), 8000); }
        break;
      case "room": {
        if (g) music.current?.room(g.plan, Math.floor(e.i / 4), !!g.plan.boss && e.i >= e.of - 3);
        if (e.i > 0 && e.kind === "pipe" && !useReef.getState().seenHelp) toastIt("🚰 Tap pipes to turn them: connect the valve to the pool", "#8af0ff", 3200);
        break;
      }
      case "roomWin": {
        const last = e.i + 1 >= e.of;
        say(CHEERS[(e.i * 7 + (g?.plan.n ?? 0)) % CHEERS.length], last ? "Every room cleared!" : `Room ${e.i + 1} of ${e.of} · +${e.coins} coins`, "#7cffb0", 1500);
        break;
      }
      case "fail": say("OOPS!", WHY[e.why] ?? e.why, "#ff7a8a", 2000, "Try again"); useReef.getState().fail(); break;
      case "boss": say(e.name.toUpperCase(), `${e.title} — beat three tanks to win`, "#ff5a6a", 3200, "Boss"); break;
      case "bossHit": if (e.hp > 0) toastIt(`💥 Direct hit! ${e.hp} to go`, "#ffd23f", 1600); else { const b = g?.plan.boss; if (b) later(() => say(`${BOSS_NAME[b][0].toUpperCase()} IS BEATEN!`, "The sea is safe again", "#ffd23f", 3000, "Victory"), 600); } break;
      case "clear": {
        setCleared({ n: e.n, rooms: e.rooms, coins: e.coins, boss: e.boss });
        const s = useReef.getState();
        s.setCoins(g?.coins ?? s.coins);
        s.clear(e.n, e.rooms, e.boss);
        useProfile.getState().earnCoins(5 + Math.floor(e.n / 20));
        reportScore(e.n, { level: e.n, won: true });
        track("finley_clear", { stage: e.n });
        const unlocked = OUTFITS.find((o) => o.price > 0 && o.price <= (g?.coins ?? 0) && !s.outfits.includes(o.id));
        if (unlocked) later(() => toastIt(`🎨 You can buy the ${unlocked.name} outfit!`, "#ffd23f", 2600), 1400);
        later(() => setCleared(null), 3800);
        break;
      }
      case "save": { const s = useReef.getState(); s.setRoom(e.stage, e.room); s.setCoins(e.coins); break; }
      case "toast": toastIt(e.text, e.color, 2200); break;
      default: break;
    }
  }, [say, toastIt, touch, reportScore, later]);
  const onEventRef = useRef(onEvent);
  useEffect(() => { onEventRef.current = onEvent; }, [onEvent]);

  // ---------------------------------------------------------------- the game
  useEffect(() => {
    if (!ready || !host.current) return;
    const s = useReef.getState();
    const g = new Game(host.current, { outfit: s.outfit, coins: s.coins, cine: s.cine, onHud: (h) => setHud(h), onEvent: (e) => onEventRef.current(e) });
    gameRef.current = g;
    const size = () => { const r = host.current?.getBoundingClientRect(); if (r) g.resize(r.width, r.height); };
    size();
    const ro = new ResizeObserver(size); ro.observe(host.current);
    g.load(s.stage, "attract", s.room);
    g.start();
    loadRef.current(null);
    const flush = setInterval(() => { const gg = gameRef.current; if (gg && gg.mode !== "attract") useReef.getState().setCoins(gg.coins); }, 1500);
    return () => { clearInterval(flush); ro.disconnect(); useReef.getState().setCoins(g.coins); g.dispose(); gameRef.current = null; };
  }, [ready]);

  useEffect(() => {
    const g = gameRef.current; if (!g) return;
    if (paused) { g.stop(); music.current?.pause(); useReef.getState().setCoins(g.coins); } else { g.start(); music.current?.resume(); }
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
    const s = useReef.getState();
    g.setCoins(s.coins); g.setCine(s.cine); g.setOutfit(s.outfit);
    g.load(s.stage, "intro", s.room);
    tipDone.current = s.seenHelp; s.sawHelp();
  }, [touch, goLandscape]);
  const home = useCallback(() => {
    const g = gameRef.current;
    setIntro(null); setBanner(null); setCleared(null); setTip(null); setScreen("home");
    const s = useReef.getState();
    if (g) { s.setCoins(g.coins); g.load(s.stage, "attract", s.room); }
  }, []);
  const hint = useCallback(() => {
    const g = gameRef.current; if (!g || g.mode !== "play") return;
    const s = useReef.getState();
    if (s.takeHint()) { g.hint(); return; }
    if (g.coins >= HINT_PRICE) { g.setCoins(g.coins - HINT_PRICE); s.setCoins(g.coins); g.hint(); toastIt(`💡 Hint bought · −${HINT_PRICE} coins`, "#ffd23f", 1500); return; }
    sfx("pinStuck"); toastIt(`💡 A hint costs ${HINT_PRICE} coins — you get 3 free every stage`, "#ffb0a0", 2200);
  }, [toastIt]);
  const retry = useCallback(() => { const g = gameRef.current; if (!g) return; sfx("tap"); g.restartRoom(); }, []);
  useEffect(() => {
    setMenu(screen === "play" ? [
      { id: "retry", label: "Retry this room", icon: "🔄", onSelect: () => gameRef.current?.restartRoom() },
      { id: "restart", label: "Restart this stage", icon: "⏮️", onSelect: () => { const g = gameRef.current; if (g) { useReef.getState().setRoom(g.plan.n, 0); g.load(g.plan.n, "intro", 0); } } },
      { id: "outfits", label: "Finley's outfits", icon: "🎨", onSelect: () => { home(); setSheet("outfits"); } },
      { id: "home", label: "Main menu", icon: "🏠", onSelect: home },
    ] : []);
  }, [screen, setMenu, home]);

  // ---------------------------------------------------------------- keys
  useEffect(() => {
    if (screen !== "play") return;
    const kd = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "h") hint();
      else if (k === "r") retry();
    };
    window.addEventListener("keydown", kd);
    return () => window.removeEventListener("keydown", kd);
  }, [screen, hint, retry]);

  if (!ready) return <div className={`rf ${font.variable}`}><style>{RF_CSS}</style></div>;
  const plan = stagePlan(save.stage);
  const outfit = outfitOf(save.outfit);
  const resume = save.room > 0;
  return (
    <div className={`rf ${font.variable} ${touch ? "touch" : ""}`} data-slug={slug}>
      <style>{RF_CSS}</style>
      <div ref={host} className="rf-view" />

      {screen === "home" && (
        <div className="rf-home">
          <div className="rf-top">
            <span className="rf-coins"><Coin /> {save.coins.toLocaleString()}</span>
            <button className="rf-btn rf-ghost" onClick={() => { sfx("open"); setSheet("settings"); }} aria-label="Settings">⚙️</button>
          </div>
          <div className="rf-logo rf-pix" aria-label="Finley's Reef Rescue">
            <span className="a">FINLEY&apos;S</span>
            <span className="b">REEF RESCUE</span>
            <span className="c">pull the pin · save the fish</span>
          </div>
          <div>
            <div className="rf-panel rf-card">
              <div className="rf-stage">
                <div>
                  <div className="n">Stage {plan.n}{plan.n <= DESIGNED ? ` of ${DESIGNED}` : " · Endless"} · {plan.sea.short}{plan.hour ? ` · ${HOURS[plan.hour]}` : ""}</div>
                  <div className="t">{plan.title}</div>
                </div>
                <div className="rf-me"><FishIcon o={outfit} size={64} /></div>
              </div>
              <div className="rf-mission"><span className="i">{MISSION_ICON[plan.mission]}</span><span><b>{MISSION_LABEL[plan.mission]}</b> — {plan.brief}</span></div>
              <div className="rf-row">
                <button className="rf-btn rf-cta rf-pix" onClick={play}>▶ {resume ? "CONTINUE" : "PLAY"}</button>
              </div>
              {resume && <div className="rf-sub">Room {save.room + 1} of {plan.rooms.length} · your dive is saved</div>}
            </div>
            <div className="rf-tabs">
              {([["outfits", "🎨", "Outfits"], ["journey", "🗺️", "Journey"], ["settings", "⚙️", "Settings"]] as [Sheet, string, string][]).map(([k, i, l]) => (
                <button key={k} className="rf-btn rf-tab" onClick={() => { sfx("open"); setSheet(k); }}><b>{i}</b>{l}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      {screen === "play" && hud && (
        <div className="rf-hud rf-pix">
          <div className="rf-hl">
            <span className="rf-stat">Stage {hud.stage}</span>
            <span className="rf-stat"><Coin size={14} /> {hud.coins.toLocaleString()}</span>
          </div>
          <div className="rf-hc">
            <span className="rf-chip">{MISSION_ICON[hud.mission]} {hud.boss ? "Boss tanks" : hud.label} · {Math.min(hud.room + 1, hud.rooms)}/{hud.rooms}</span>
            <div className="rf-dots">{Array.from({ length: hud.rooms }, (_, i) => <i key={i} className={i < hud.done ? "on" : i === hud.room ? "cur" : ""} />)}</div>
            <div className="rf-prompt">{hud.prompt}</div>
            {hud.moves !== null && <div className={`rf-moves ${hud.moves <= 2 ? "low" : ""}`}>↻ {hud.moves} turns left</div>}
          </div>
          {hud.boss && <div className="rf-boss"><div className="nm">{hud.boss.name} — {hud.boss.title}</div><div className="bar"><i style={{ width: `${Math.round(hud.boss.hp * 100)}%` }} /></div></div>}
          {!touch && <div className="rf-keys">Click pins, pipes and items · H hint · R retry</div>}
        </div>
      )}
      {screen === "play" && hud && (
        <div className="rf-acts rf-pix">
          <button className="rf-btn rf-act retry" onClick={retry} aria-label="Retry this room"><RotateCcw className="size-6" strokeWidth={2.6} /><small>RETRY</small></button>
          <button className="rf-btn rf-act hint" onClick={hint} aria-label="Hint"><Lightbulb className="size-7" strokeWidth={2.4} /><b className="cnt">{save.hints > 0 ? save.hints : <><Coin size={10} />{HINT_PRICE}</>}</b><small>HINT</small></button>
        </div>
      )}

      {intro && screen === "play" && (
        <div className="rf-intro rf-pix">
          <div className="rf-panel box">
            <div className="s">Stage {intro.n} · {intro.icon} {intro.label}</div>
            <div className="t">{intro.title}</div>
            <div className="w">{intro.sea}{intro.hour ? ` · ${HOURS[intro.hour]}` : ""} · {intro.rooms} rooms</div>
            <div className="b">{intro.brief}</div>
          </div>
        </div>
      )}
      {banner && screen === "play" && (
        <div className="rf-banner rf-pix" key={banner.id} style={{ color: banner.color ?? "#fff" }}>
          {banner.kick && <div className="k">{banner.kick}</div>}
          <div className="big">{banner.big}</div>
          {banner.sub && <div className="sub">{banner.sub}</div>}
        </div>
      )}
      {cleared && screen === "play" && (
        <div className="rf-clear rf-pix">
          <div className="big">STAGE {cleared.n} CLEARED!</div>
          <div className="st"><span>🐟 {cleared.rooms} rooms</span><span><Coin size={14} /> +{cleared.coins}</span>{cleared.boss && <span>👑 Boss beaten</span>}</div>
          <div className="nx">Next stage starting…</div>
        </div>
      )}
      {toast && screen === "play" && <div className="rf-toast rf-pix" key={toast.id} style={{ color: toast.color }}>{toast.text}</div>}
      {tip && screen === "play" && <div className="rf-tip rf-panel rf-pix">{tip}</div>}

      {sheet && (
        <div className="rf-sheet rf-panel rf-pix" role="dialog" aria-label={sheet}>
          <h3>{sheet === "outfits" ? "Finley's outfits" : sheet === "journey" ? "Journey" : "Settings"} <button className="rf-btn rf-ghost" onClick={() => { sfx("tap"); setSheet(""); }} aria-label="Close">✕</button></h3>
          {sheet === "outfits" && (
            <div className="rf-grid">
              {OUTFITS.map((o) => {
                const have = save.outfits.includes(o.id), on = save.outfit === o.id;
                return (
                  <button key={o.id} className={`rf-btn rf-item ${on ? "on" : ""}`} onClick={() => { if (have) { save.pickOutfit(o.id); gameRef.current?.setOutfit(o.id); sfx("equip"); } else if (save.buyOutfit(o.id)) { gameRef.current?.setOutfit(o.id); gameRef.current?.setCoins(useReef.getState().coins); sfx("buy"); } else sfx("tap"); }}>
                    <span className="pic"><FishIcon o={o} size={84} /></span>
                    <span className="nm">{o.name}</span>
                    <span className="pr">{on ? "✔ Wearing" : have ? "Wear" : <><Coin size={12} /> {o.price.toLocaleString()}</>}</span>
                  </button>
                );
              })}
            </div>
          )}
          {sheet === "journey" && (
            <div className="rf-col">
              <div>Stage <b>{save.stage}</b>{save.stage <= DESIGNED ? ` of ${DESIGNED}` : " — the endless sea"} · best {save.best} · {save.rooms.toLocaleString()} rooms · {save.bosses} bosses beaten</div>
              <div className="rf-grid">
                {SEAS.map((s, i) => {
                  const first = i * PER_VISIT + 1, seen = save.best + 1 >= first;
                  return (
                    <div key={s.id} className="rf-item" style={{ opacity: seen ? 1 : 0.45, background: `linear-gradient(180deg,${s.water}66,${s.deep}cc)` }}>
                      <span className="nm">{s.name}</span>
                      <span className="tx">Stages {first}–{first + PER_VISIT - 1}, then again every {SEAS.length * PER_VISIT} stages at a new hour · boss: {BOSS_NAME[s.boss][0]}</span>
                    </div>
                  );
                })}
              </div>
              <div className="rf-row" style={{ justifyContent: "flex-start" }}>
                <span>Replay a stage:</span>
                {[Math.max(1, save.stage - 5), Math.max(1, save.stage - 1), save.stage].filter((v, i, a) => a.indexOf(v) === i).map((n) => (
                  <button key={n} className="rf-btn rf-ghost" onClick={() => { useReef.getState().goStage(n); sfx("tap"); setSheet(""); const g = gameRef.current; if (g) g.load(n, "attract", n === save.stage ? save.room : 0); }}>{n}</button>
                ))}
              </div>
            </div>
          )}
          {sheet === "settings" && (
            <div className="rf-col">
              <button className="rf-btn rf-ghost" onClick={() => { save.setCine(!save.cine); gameRef.current?.setCine(!save.cine); sfx("tap"); }}>🎬 Cinematic cameras: <b>{save.cine ? "On" : "Off"}</b></button>
              <div className="rf-item"><span className="nm">How to play</span>
                <span className="tx">Pin tanks: tap a golden pin to pull it. Water has to reach Finley. Lava burns, green ooze poisons, bombs explode in lava, and sharks and piranhas swim through water to the fish. Water poured on lava turns it to stone. Some tanks want every pearl, every shark gone or every lava pool cooled.</span>
                <span className="tx">Pipe rooms: tap tiles to turn them and connect the valve to Finley&apos;s pool before the turns run out. Bolted tiles don&apos;t turn; don&apos;t wake the eel; pass through every pearl.</span>
                <span className="tx">Riddle rooms: pick the one item that saves Finley.</span>
                <span className="tx">Keys: H hint · R retry the room · Esc pause.</span></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
