// The save file: kept in this browser only (localStorage), nothing leaves the device.
// Versioned: a version 1 save is carried over; anything else old or broken starts fresh instead
// of crashing.

export const SAVE_KEY = 'mat-mang:save';
export const SAVE_VERSION = 2;

export type DishId = 'luoc' | 'nuong' | 'vang';
export const DISH_IDS: readonly DishId[] = ['luoc', 'nuong', 'vang'];

/** Your best Hell mode run: its time, and the clock at the end of each round (the splits). */
export interface HellBest {
  time: number;
  splits: number[];
}

export interface SaveData {
  v: number;
  /** The round (0-based) the next attempt starts from: the last street sign reached. */
  checkpoint: number;
  /** Cutscenes seen (skippable from then on). */
  seen: string[];
  /** Deaths per dish. */
  dishes: Record<DishId, number>;
  /** Times the truck was reached (Hell mode clears included). */
  clears: number;
  /** The offline page's switches (src/audio/mixer.ts); M flips both. */
  sound: boolean;
  music: boolean;
  /** The volume sliders (Thực đơn and the pause card), 0–100. Added after version 2 shipped. */
  soundVolume: number;
  musicVolume: number;
  // Version 2 (Phase 5):
  /** Hell mode runs finished. */
  hellClears: number;
  hellBest: HellBest | null;
  /** Assist mode (src/sim/assist.ts), from the Thực đơn page or the death card's offer. */
  assist: boolean;
  /** The death card has offered assist (it only asks once). */
  assistOffered: boolean;
  /** Screen shake: on, off, or null to follow the system's "reduce motion" setting. */
  shake: boolean | null;
  /** Deaths in a row on one round (the assist offer comes after 10). */
  streak: { round: number; deaths: number };
}

export function freshSave(): SaveData {
  return {
    v: SAVE_VERSION,
    checkpoint: 0,
    seen: [],
    dishes: { luoc: 0, nuong: 0, vang: 0 },
    clears: 0,
    sound: true,
    music: true,
    soundVolume: 100,
    musicVolume: 100,
    hellClears: 0,
    hellBest: null,
    assist: false,
    assistOffered: false,
    shake: null,
    streak: { round: 0, deaths: 0 },
  };
}

const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);
/** A slider's level, 0–100 (anything else: full). */
const volume = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(Math.min(100, Math.max(0, n))) : 100);
const seconds = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

function readHellBest(raw: unknown): HellBest | null {
  if (!raw || typeof raw !== 'object') return null;
  const { time, splits } = raw as Partial<HellBest>;
  if (!seconds(time) || !Array.isArray(splits) || !splits.every(seconds)) return null;
  // The clock only goes forward, and the last split is the finish.
  if (splits.some((s, i) => i > 0 && s < splits[i - 1]!) || Math.abs(splits[splits.length - 1]! - time) > 1e-6) return null;
  return { time, splits: [...splits] };
}

/** Reads a save from its stored text. Version 1 is carried over; anything unreadable starts fresh. */
export function parseSave(text: string | null): SaveData {
  const save = freshSave();
  if (!text) return save;
  try {
    const raw = JSON.parse(text) as Partial<SaveData> | null;
    if (!raw || typeof raw !== 'object' || (raw.v !== 1 && raw.v !== SAVE_VERSION)) return save;
    save.checkpoint = count(raw.checkpoint);
    save.seen = Array.isArray(raw.seen) ? raw.seen.filter((s): s is string => typeof s === 'string') : [];
    for (const k of DISH_IDS) save.dishes[k] = count(raw.dishes?.[k]);
    save.clears = count(raw.clears);
    // Added after version 1 shipped: a save without them keeps the default (on).
    if (typeof raw.sound === 'boolean') save.sound = raw.sound;
    if (typeof raw.music === 'boolean') save.music = raw.music;
    save.soundVolume = volume(raw.soundVolume);
    save.musicVolume = volume(raw.musicVolume);
    // Version 2. A version 1 save has none of these, so it gets the defaults.
    save.hellClears = count(raw.hellClears);
    save.hellBest = readHellBest(raw.hellBest);
    save.assist = raw.assist === true;
    save.assistOffered = raw.assistOffered === true;
    save.shake = typeof raw.shake === 'boolean' ? raw.shake : null;
    if (raw.streak && typeof raw.streak === 'object') save.streak = { round: count(raw.streak.round), deaths: count(raw.streak.deaths) };
  } catch {
    return freshSave();
  }
  return save;
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // private mode, blocked storage
  }
}

export const save: SaveData = parseSave(storage()?.getItem(SAVE_KEY) ?? null);

export function writeSave(): void {
  try {
    storage()?.setItem(SAVE_KEY, JSON.stringify(save));
  } catch {
    // Full or blocked: the game still plays, it just won't remember.
  }
}

/**
 * "Delete save" on the Thực đơn page: the dishes, clears, times, checkpoint and unlocks go. The
 * switches (sound, music, assist, shake) are settings, not progress, so they stay.
 */
export function deleteSave(): void {
  const keep = { sound: save.sound, music: save.music, soundVolume: save.soundVolume, musicVolume: save.musicVolume, assist: save.assist, shake: save.shake };
  Object.assign(save, freshSave(), keep);
  writeSave();
}

/** Finishing the game once unlocks the helmet and Hell mode. */
export const unlocked = (s: Pick<SaveData, 'clears'>): boolean => s.clears > 0;

export const totalDeaths = (d: Record<DishId, number>): number => DISH_IDS.reduce((n, k) => n + d[k], 0);

/** Whether the screen shakes: the switch, or else the system's "reduce motion" setting. */
export function shakeOn(s: Pick<SaveData, 'shake'> = save): boolean {
  if (s.shake !== null) return s.shake;
  try {
    return !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return true;
  }
}

/** "Gà luộc ×47 · Gà nướng ×12", only the dishes you've been turned into. */
export function deathLine(d: Record<DishId, number>): string {
  return DISH_IDS.filter((k) => d[k] > 0)
    .map((k) => `${DISH_NAMES[k]} ×${d[k]}`)
    .join(' · ');
}

/** The dishes' names in sentence case (the offline page and the Thực đơn page). */
export const DISH_NAMES: Record<DishId, string> = { luoc: 'Gà luộc', nuong: 'Gà nướng', vang: 'Đồ chơi của Cậu Vàng' };
