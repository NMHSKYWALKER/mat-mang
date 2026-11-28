// Round files, checked on load. Saving a round's JSON while `npm run dev` runs swaps it into
// the running game (the chase restarts) without a page reload.

import { parseRound, type Round } from '../sim/round.ts';
import testRoundRaw from './test-round.json';

export const ROUND_CHANGED = 'mm-round-changed';

let testRound: Round = parseRound(testRoundRaw);

export function getRound(): Round {
  return testRound;
}

if (import.meta.hot) {
  import.meta.hot.accept('./test-round.json', (mod) => {
    if (!mod) return;
    try {
      testRound = parseRound(mod.default);
      window.dispatchEvent(new CustomEvent(ROUND_CHANGED));
      console.info(`[round] reloaded ${testRound.id}`);
    } catch (e) {
      // Keep playing the last good version; the error says what to fix.
      console.error(e instanceof Error ? e.message : e);
    }
  });
}
