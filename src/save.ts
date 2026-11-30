// The save file: kept in this browser only (localStorage), nothing leaves the device.
// Versioned: old or broken data starts fresh instead of crashing.

export const SAVE_KEY = 'mat-mang:save';
export const SAVE_VERSION = 1;

export type DishId = 'luoc' | 'nuong' | 'vang';

export interface SaveData {
  v: number;
  /** The round (0-based) the next attempt starts from: the last street sign reached. */
  checkpoint: number;
  /** Cutscenes seen (skippable from then on). */
  seen: string[];
  /** Deaths per dish. */
  dishes: Record<DishId, number>;
  /** Times the truck was reached. */
  clears: number;
  /** The offline page's switches (src/audio/mixer.ts); M flips both. */
  sound: boolean;
  music: boolean;
}

export function freshSave(): SaveData {
  return { v: SAVE_VERSION, checkpoint: 0, seen: [], dishes: { luoc: 0, nuong: 0, vang: 0 }, clears: 0, sound: true, music: true };
}

const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0);

/** Reads a save from its stored text. Anything unreadable or from another version starts fresh. */
export function parseSave(text: string | null): SaveData {
  const save = freshSave();
  if (!text) return save;
  try {
    const raw = JSON.parse(text) as Partial<SaveData> | null;
    if (!raw || typeof raw !== 'object' || raw.v !== SAVE_VERSION) return save;
    save.checkpoint = count(raw.checkpoint);
    save.seen = Array.isArray(raw.seen) ? raw.seen.filter((s): s is string => typeof s === 'string') : [];
    for (const k of Object.keys(save.dishes) as DishId[]) save.dishes[k] = count(raw.dishes?.[k]);
    save.clears = count(raw.clears);
    // Added after version 1 shipped: a save without them keeps the default (on).
    if (typeof raw.sound === 'boolean') save.sound = raw.sound;
    if (typeof raw.music === 'boolean') save.music = raw.music;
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

/** "Gà luộc ×47 · Gà nướng ×12", only the dishes you've been turned into. */
export function deathLine(d: Record<DishId, number>): string {
  const names: Record<DishId, string> = { luoc: 'Gà luộc', nuong: 'Gà nướng', vang: 'Đồ chơi của Cậu Vàng' };
  return (Object.keys(names) as DishId[])
    .filter((k) => d[k] > 0)
    .map((k) => `${names[k]} ×${d[k]}`)
    .join(' · ');
}
