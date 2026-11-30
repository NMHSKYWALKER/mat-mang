// The Sound and Music volume sliders: the level they set, how it sounds, and what they do to the switches.
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The mixer only needs Phaser once it's wired into a game, which these tests don't do.
vi.mock('phaser', () => ({ default: {} }));
import { Mixer, volumeGain } from '../../src/audio/mixer.ts';
import { deleteSave, freshSave, save } from '../../src/save.ts';

describe('the volume sliders', () => {
  beforeEach(() => Object.assign(save, freshSave()));

  it('turn a 0–100 level into a gain that sounds even (squared)', () => {
    expect(volumeGain(100)).toBe(1);
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(50)).toBeCloseTo(0.25);
    expect(volumeGain(150)).toBe(1);
    expect(volumeGain(-5)).toBe(0);
  });

  it('save each level, rounded and kept in range, and tell whoever is listening', () => {
    const m = new Mixer();
    let heard = 0;
    m.onChange(() => heard++);
    m.setVolume('music', 42.4);
    m.setVolume('sound', 130);
    expect(m.volumes).toEqual({ sound: 100, music: 42 });
    expect(save).toMatchObject({ soundVolume: 100, musicVolume: 42 });
    expect(heard).toBe(1); // the sound slider was already at 100
  });

  it('turning one up switches it back on; down to 0 leaves the switch alone', () => {
    const m = new Mixer();
    m.set('music', false);
    m.setVolume('music', 0);
    expect(m.switches.music).toBe(false);
    m.setVolume('music', 60);
    expect(m.switches.music).toBe(true);
    expect(m.switches.sound).toBe(true);
  });

  it('M still mutes and brings back the switches, without touching the levels', () => {
    const m = new Mixer();
    m.setVolume('sound', 30);
    m.toggleMute();
    expect(m.muted).toBe(true);
    m.toggleMute();
    expect(m.switches).toEqual({ sound: true, music: true });
    expect(m.volumes.sound).toBe(30);
  });

  it('are settings, so "Delete save" keeps them', () => {
    save.soundVolume = 20;
    save.musicVolume = 70;
    save.clears = 3;
    deleteSave();
    expect(save).toMatchObject({ soundVolume: 20, musicVolume: 70, clears: 0 });
  });
});
