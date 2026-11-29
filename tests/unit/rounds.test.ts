import { describe, expect, it } from 'vitest';
import { ROUND_FILES, getCourse } from '../../src/rounds/index.ts';
import testRound from '../../src/rounds/test-round.json';
import { KINDS, type ObstacleKind } from '../../src/sim/obstacles.ts';
import { DROP_CLEARANCE, checkCourse, parseRound } from '../../src/sim/round.ts';

const errorOf = (raw: unknown) => {
  try {
    parseRound(raw);
    return '';
  } catch (e) {
    return (e as Error).message;
  }
};

describe('round files', () => {
  ROUND_FILES.forEach((raw, i) => {
    it(`round ${i + 1} is valid`, () => {
      expect(() => parseRound(raw)).not.toThrow();
    });
  });
  it('the test round is valid', () => {
    expect(() => parseRound(testRound)).not.toThrow();
  });

  it('day first (the auntie, rounds 1–5), then night (the husband, 6–10), Cậu Vàng at the very end', () => {
    const course = getCourse();
    expect(course).toHaveLength(10);
    expect(course.map((r) => r.pursuer)).toEqual([...Array(5).fill('auntie'), ...Array(5).fill('husband')]);
    expect(course.findIndex((r) => r.dog)).toBe(9);
    expect(checkCourse(course)).toEqual([]);
    // The alley addresses get deeper every round.
    course.forEach((r, i) => expect(r.address.split('/')).toHaveLength(i + 1));
  });

  it('each day round adds one new idea, in the design doc order', () => {
    const course = getCourse();
    const kinds = (i: number) => new Set(course[i]!.obstacles.map((o) => o.kind));
    const answers = (i: number) => new Set([...kinds(i)].map((k) => KINDS[k as ObstacleKind].answer));
    expect([...answers(0)].sort()).toEqual(['high jump', 'jump']); // 1: jumping
    expect(answers(1).has('duck')).toBe(true); // 2: ducking
    expect(answers(1).has('long jump')).toBe(false);
    expect(answers(2).has('long jump')).toBe(true); // 3: long jumps
    expect(answers(2).has('ease off')).toBe(false);
    expect(kinds(3).has('moto') && kinds(3).has('cart')).toBe(true); // 4: timing
    expect(kinds(3).has('fallpot')).toBe(false);
    expect(kinds(4).has('fallpot')).toBe(true); // 5: falling objects
  });

  it('night rounds lunge more often, with shorter warnings, round by round', () => {
    const night = getCourse().slice(5);
    const warns = night.map((r) => r.lungeWarn!);
    expect(warns).toEqual([...warns].sort((a, b) => b - a));
    expect(warns[0]).toBeGreaterThanOrEqual(0.6);
    expect(warns[4]).toBeLessThan(0.45);
    night.forEach((r) => expect(r.lunges.length).toBeGreaterThanOrEqual(4));
  });

  it('catches typos, overlaps and obstacles in the clear stretches', () => {
    const message = errorOf({
      id: 'bad',
      length: 2000,
      pursuer: 'auntie',
      obstacles: [
        { kind: 'stool', x: DROP_CLEARANCE - 100 },
        { kind: 'stol', x: 900 },
        { kind: 'pot', x: 1000 },
        { kind: 'stool', x: 1005 },
        { kind: 'pot', x: 1900 },
      ],
    });
    expect(message).toContain("start's clear stretch");
    expect(message).toContain('unknown kind "stol"');
    expect(message).toContain('overlapping');
    expect(message).toContain("end's clear stretch");
  });

  it('catches lunges by day, lunges too close together, and a misplaced dog', () => {
    expect(errorOf({ id: 'a', length: 3000, pursuer: 'auntie', obstacles: [], lunges: [{ at: 1000 }] })).toContain('only the husband lunges');
    expect(errorOf({ id: 'b', length: 3000, pursuer: 'husband', obstacles: [], lunges: [{ at: 1000 }, { at: 1200 }] })).toContain('min 500');
    expect(errorOf({ id: 'c', length: 3000, pursuer: 'auntie', obstacles: [], dog: { yellAt: 1000, bush: 1500 } })).toContain('only comes out at night');
    expect(errorOf({ id: 'd', length: 3000, pursuer: 'husband', obstacles: [], dog: { yellAt: 1600, bush: 1500 } })).toContain('before the bush');
    expect(errorOf({ id: 'e', length: 3000, pursuer: 'witch', obstacles: [] })).toContain('pursuer');
  });

  it('the course check catches a day round after the night, and the dog before the end', () => {
    const day = parseRound({ id: 'd1', length: 2000, pursuer: 'auntie', obstacles: [] });
    const night = parseRound({ id: 'n1', length: 2000, pursuer: 'husband', obstacles: [] });
    const dog = parseRound({ id: 'n2', length: 2000, pursuer: 'husband', obstacles: [], dog: { yellAt: 1000, bush: 1500 } });
    expect(checkCourse([night, day])).toEqual(['d1: an auntie round after the husband\'s']);
    expect(checkCourse([day, dog, night])).toEqual(['n2: only the last round has Cậu Vàng']);
  });
});
