// Every line the characters say. They're shown in speech bubbles over their heads: the game has
// no voices (your call, 2026-11-29). Edit the wording here; src/view/bubbles.ts draws them.
//
// Keep this file free of imports, so the unit tests can read it without Phaser.

export type Speaker = 'auntie' | 'husband' | 'dog';

export interface SpeechLine {
  id: string;
  who: Speaker;
  /** What the bubble says. */
  text: string;
  meaning: string;
  when: string;
  /** Bigger letters, for yelling. */
  shout?: boolean;
  /** True for lines Claude suggested, not in the design doc. */
  suggested?: boolean;
}

export const SPEECH_LINES = [
  {
    id: 'auntie-battle-cry',
    who: 'auntie',
    text: 'Á à! Con gà này!',
    meaning: 'Aha! You chicken!',
    when: 'The Drop: she comes down from the sky at the start of a day round (the bubble points up at her).',
    suggested: true,
  },
  {
    id: 'auntie-dung-lai-1',
    who: 'auntie',
    text: 'Đứng lại!',
    meaning: 'Stop right there!',
    when: 'She lands from the Drop.',
  },
  {
    id: 'auntie-dung-lai-2',
    who: 'auntie',
    text: 'Đứng lại!',
    meaning: 'Stop right there!',
    when: 'Phase 4: she is closing in (one hit from catching you).',
    shout: true,
  },
  {
    id: 'auntie-dung-lai-3',
    who: 'auntie',
    text: 'ĐỨNG LẠI!!!',
    meaning: 'STOP!!!',
    when: 'Phase 4: she is right behind you.',
    shout: true,
  },
  {
    id: 'auntie-ong-oi',
    who: 'auntie',
    text: 'Ông ơi!',
    meaning: 'Honey! (calling her husband)',
    when: 'End of round 5, after the slipper throw. She calls him in for the night shift.',
    shout: true,
  },
  {
    id: 'husband-burp',
    who: 'husband',
    text: 'Ợợợ…',
    meaning: 'A long beer burp.',
    when: 'His walk-in: after the slipper, and at the start of every night round.',
  },
  {
    id: 'husband-grunt',
    who: 'husband',
    text: 'Hự!',
    meaning: 'A short grunt.',
    when: 'He crouches before a lunge. It is the warning, so it stays up exactly as long as the crouch.',
    suggested: true,
  },
  {
    id: 'husband-groan',
    who: 'husband',
    text: 'Trời ơi…',
    meaning: 'Oh my god…',
    when: 'He faceplants after you dodge a lunge.',
    suggested: true,
  },
  {
    id: 'husband-vang-oi',
    who: 'husband',
    text: 'VÀNG ƠI!',
    meaning: 'VÀNG! (calling the dog)',
    when: 'Near the end of round 10. The bush starts rustling.',
    shout: true,
  },
  {
    id: 'dog-bark',
    who: 'dog',
    text: 'GÂU! GÂU!',
    meaning: 'Woof! Woof!',
    when: 'Cậu Vàng leaps out of the bush.',
    shout: true,
  },
] as const satisfies readonly SpeechLine[];

export type LineId = (typeof SPEECH_LINES)[number]['id'];

export function speechLine(id: LineId): SpeechLine {
  return SPEECH_LINES.find((l) => l.id === id)!;
}
