// The save file: the Sound and Music switches were added after version 1 shipped, so an older
// save (or a broken one) gets them switched on.
import { describe, expect, it } from 'vitest';
import { freshSave, parseSave } from '../../src/save.ts';

describe('the save file', () => {
  it('starts with sound and music on', () => {
    expect(freshSave()).toMatchObject({ sound: true, music: true });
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
});
