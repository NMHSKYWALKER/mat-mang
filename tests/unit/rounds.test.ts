import { describe, expect, it } from 'vitest';
import { parseRound, DROP_CLEARANCE } from '../../src/sim/round.ts';
import testRound from '../../src/rounds/test-round.json';

const ROUNDS = { test: testRound };

describe('round files', () => {
  for (const [name, raw] of Object.entries(ROUNDS)) {
    it(`${name} is valid`, () => {
      expect(() => parseRound(raw)).not.toThrow();
    });
  }

  it('catches typos, overlaps and obstacles in the Drop stretch', () => {
    const bad = {
      id: 'bad',
      length: 2000,
      pursuer: 'auntie',
      obstacles: [
        { kind: 'stool', x: DROP_CLEARANCE - 100 },
        { kind: 'stol', x: 900 },
        { kind: 'pot', x: 1000 },
        { kind: 'stool', x: 1005 },
        { kind: 'pot', x: 1990 },
      ],
    };
    let message = '';
    try {
      parseRound(bad);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toContain("Drop's clear stretch");
    expect(message).toContain('unknown kind "stol"');
    expect(message).toContain('overlapping');
    expect(message).toContain('past the finish');
  });
});
