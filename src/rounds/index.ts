// The ten rounds, in order, checked on load. Saving a round's JSON while `npm run dev` runs swaps
// it into the running game (the attempt restarts from its checkpoint) without a page reload.

import { checkCourse, parseRound, type Round } from '../sim/round.ts';
import r01 from './round-01.json';
import r02 from './round-02.json';
import r03 from './round-03.json';
import r04 from './round-04.json';
import r05 from './round-05.json';
import r06 from './round-06.json';
import r07 from './round-07.json';
import r08 from './round-08.json';
import r09 from './round-09.json';
import r10 from './round-10.json';

export const ROUND_CHANGED = 'mm-round-changed';

/** The raw files, in play order (tests check every one). */
export const ROUND_FILES: readonly unknown[] = [r01, r02, r03, r04, r05, r06, r07, r08, r09, r10];

function parseCourse(raws: readonly unknown[]): Round[] {
  const rounds = raws.map(parseRound);
  const errors = checkCourse(rounds);
  if (errors.length) throw new Error(`rounds:\n  ${errors.join('\n  ')}`);
  return rounds;
}

let course: Round[] = parseCourse(ROUND_FILES);

/** All ten rounds, in order. */
export function getCourse(): readonly Round[] {
  return course;
}

if (import.meta.hot) {
  const files = [
    './round-01.json',
    './round-02.json',
    './round-03.json',
    './round-04.json',
    './round-05.json',
    './round-06.json',
    './round-07.json',
    './round-08.json',
    './round-09.json',
    './round-10.json',
  ];
  const latest = [...ROUND_FILES]; // the newest version of every file seen so far
  import.meta.hot.accept(files, (mods) => {
    mods.forEach((m, i) => {
      if (m) latest[i] = (m as unknown as { default: unknown }).default;
    });
    try {
      course = parseCourse(latest);
      window.dispatchEvent(new CustomEvent(ROUND_CHANGED));
      console.info('[round] reloaded');
    } catch (e) {
      // Keep playing the last good version; the error says what to fix.
      console.error(e instanceof Error ? e.message : e);
    }
  });
}
