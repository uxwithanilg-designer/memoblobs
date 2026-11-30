// Runaway Toy Express's sound effects (sfx_express_*.mp3, synthesised by scripts/gen_express_audio.py): Rivet's
// boots on wood and iron, jumps, landings, slides and lane swishes, toy-coin chimes, hearts, power-ups and their
// hums, golden tickets, bumps and tumbles, the train's whistle, bell, clatter, brakes and steam, the zip line, the
// toy cows, crates and barrels, dynamite and booms, falling rocks and thunder, the lasso, the outlaws' wind-up laugh,
// the leg and stage fanfares, and the menu sounds — placed left or right by where they happen.
import { audio, type Sound } from "@/lib/audio";

export const EXPRESS_SFX = [
  "step", "step_iron", "jump", "land", "slide", "swish", "coin", "heart", "power", "magnet", "shield", "shield_pop", "boots", "turbo", "double", "ticket",
  "hit", "fall", "life", "whistle", "bell", "clatter", "brake", "steam", "zip", "cow", "smash", "barrel", "fuse", "boom", "rock", "thunder",
  "lasso", "lasso_hit", "laugh", "outlaw_down", "banner", "leg_clear", "stage_clear", "start", "warn", "crane", "cheer", "tap", "open", "buy", "upgrade", "equip", "fail",
] as const;
export type ExpressSfx = (typeof EXPRESS_SFX)[number];
export const sfxName = (k: string): Sound => `a:express_${k}` as Sound;
export const EXPRESS_SOUNDS: Sound[] = EXPRESS_SFX.map(sfxName);
export const UI_SOUNDS: Sound[] = (["tap", "open", "buy", "upgrade", "equip", "start", "coin"] as const).map(sfxName);

const GAIN: Partial<Record<ExpressSfx, number>> = { step: 0.22, step_iron: 0.22, coin: 0.38, swish: 0.35, clatter: 0.4, whistle: 0.75, boom: 0.9, stage_clear: 0.95, leg_clear: 0.8, tap: 0.4, magnet: 0.4, crane: 0.4, cow: 0.5 };
export function sfx(k: ExpressSfx, o: { pan?: number; rate?: number; gain?: number; delay?: number } = {}) {
  const big = k === "stage_clear" || k === "leg_clear" || k === "boom" || k === "whistle" || k === "thunder";
  audio.play(sfxName(k), { gain: (GAIN[k] ?? 0.65) * (o.gain ?? 1), pan: o.pan ?? 0, rate: o.rate, delay: o.delay, reverb: big ? 0.3 : 0.08, duck: k === "stage_clear" || k === "leg_clear" });
}
