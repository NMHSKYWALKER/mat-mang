// The save file: versioned, so an older save is carried over and a broken one starts fresh.
import { describe, expect, it } from 'vitest';
import { SAVE_VERSION, deathLine, freshSave, parseSave, shakeOn, unlocked, type SaveData } from '../../src/save.ts';

const v1 = { v: 1, checkpoint: 4, seen: ['slipper'], dishes: { luoc: 3, nuong: 1, vang: 0 }, clears: 2, sound: false, music: true };

describe('the save file', () => {
  it('starts with sound and music on, nothing unlocked, assist off', () => {
    expect(freshSave()).toMatchObject({ v: SAVE_VERSION, sound: true, music: true, clears: 0, assist: false, hellBest: null, shake: null });
    expect(unlocked(freshSave())).toBe(false);
  });

  it('keeps the switches you set', () => {
    const saved = JSON.stringify({ ...freshSave(), sound: false, music: true });
    expect(parseSave(saved)).toMatchObject({ sound: false, music: true });
  });

  it('a save from before the switches still loads, with both on', () => {
    const old = JSON.stringify({ v: 1, checkpoint: 4, seen: ['slipper'], dishes: { luoc: 3, nuong: 0, vang: 0 }, clears: 0 });
    expect(parseSave(old)).toMatchObject({ checkpoint: 4, sound: true, music: true });
  });

  it('nonsense in the switches falls back to on', () => {
    const odd = JSON.stringify({ ...freshSave(), sound: 'no', music: 0 });
    expect(parseSave(odd)).toMatchObject({ sound: true, music: true });
    expect(parseSave('{broken')).toEqual(freshSave());
  });

  it('keeps the volume sliders, full for a save from before them, and clamps nonsense', () => {
    expect(freshSave()).toMatchObject({ soundVolume: 100, musicVolume: 100 });
    expect(parseSave(JSON.stringify({ ...freshSave(), soundVolume: 35, musicVolume: 0 }))).toMatchObject({ soundVolume: 35, musicVolume: 0 });
    expect(parseSave(JSON.stringify(v1))).toMatchObject({ soundVolume: 100, musicVolume: 100 });
    expect(parseSave(JSON.stringify({ ...freshSave(), soundVolume: 250, musicVolume: 'loud' }))).toMatchObject({ soundVolume: 100, musicVolume: 100 });
    expect(parseSave(JSON.stringify({ ...freshSave(), soundVolume: -4, musicVolume: 42.6 }))).toMatchObject({ soundVolume: 0, musicVolume: 43 });
  });

  it('upgrades a version 1 save: everything kept, the new things at their defaults', () => {
    const s = parseSave(JSON.stringify(v1));
    expect(s).toMatchObject({ ...v1, v: SAVE_VERSION, hellClears: 0, hellBest: null, assist: false, assistOffered: false, shake: null });
    expect(unlocked(s)).toBe(true); // two clears: the helmet and Hell mode
  });

  it('round-trips everything version 2 saves', () => {
    const s: SaveData = {
      ...freshSave(),
      checkpoint: 7,
      clears: 3,
      hellClears: 1,
      hellBest: { time: 380.5, splits: [36, 75, 110, 150, 190, 228, 266, 305, 342, 380.5] },
      assist: true,
      assistOffered: true,
      shake: false,
      streak: { round: 8, deaths: 4 },
    };
    expect(parseSave(JSON.stringify(s))).toEqual(s);
  });

  it('survives a broken Hell mode best, a future version and junk', () => {
    const bad = (hellBest: unknown) => parseSave(JSON.stringify({ ...freshSave(), clears: 1, hellBest })).hellBest;
    expect(bad({ time: 100, splits: [50, 40, 100] })).toBeNull(); // the clock went backwards
    expect(bad({ time: 100, splits: [50, 90] })).toBeNull(); // the last split isn't the finish
    expect(bad({ time: -5, splits: [-5] })).toBeNull();
    expect(bad('fast')).toBeNull();
    expect(parseSave(JSON.stringify({ ...freshSave(), v: 99, clears: 5 }))).toEqual(freshSave());
    expect(parseSave('null')).toEqual(freshSave());
    expect(parseSave(JSON.stringify({ ...freshSave(), clears: -3, checkpoint: 'x', streak: 'y' }))).toMatchObject({ clears: 0, checkpoint: 0, streak: { round: 0, deaths: 0 } });
  });

  it('the death line lists only the dishes you have been', () => {
    expect(deathLine({ luoc: 47, nuong: 0, vang: 2 })).toBe('Gà luộc ×47 · Đồ chơi của Cậu Vàng ×2');
    expect(deathLine({ luoc: 0, nuong: 0, vang: 0 })).toBe('');
  });

  it('screen shake follows the switch when it is set', () => {
    expect(shakeOn({ shake: false })).toBe(false);
    expect(shakeOn({ shake: true })).toBe(true);
    expect(shakeOn({ shake: null })).toBe(true); // no "reduce motion" to follow here
  });
});
