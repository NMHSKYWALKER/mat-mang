// Every voice line in the game. Shared by the game (what to load) and the audio scripts
// (what to record, what placeholder to synthesise). The recording sheet is docs/voice-lines.md.
//
// Keep this file free of imports: Node runs it directly from scripts/.

export interface VoiceLine {
  /** File name without extension: audio-src/voice/<id>.wav → public/assets/audio/voice/<id>.mp3 */
  id: string;
  who: 'Auntie' | 'Husband' | 'Cậu Vàng';
  line: string;
  meaning: string;
  when: string;
  mood: string;
  /** What macOS's Vietnamese voice says for the placeholder. */
  placeholder: string;
  /** Speaking rate for the placeholder (words per minute). */
  placeholderRate?: number;
  /** True for lines Claude suggested, not in the design doc. */
  suggested?: boolean;
}

export const VOICE_LINES: readonly VoiceLine[] = [
  {
    id: 'auntie-dung-lai-1',
    who: 'Auntie',
    line: 'Đứng lại!',
    meaning: 'Stop right there!',
    when: 'She is far behind you (a comfortable lead).',
    mood: 'Calm, annoyed, like calling a kid in for dinner.',
    placeholder: 'Đứng lại!',
    placeholderRate: 150,
  },
  {
    id: 'auntie-dung-lai-2',
    who: 'Auntie',
    line: 'Đứng lại!',
    meaning: 'Stop right there!',
    when: 'She is closing in (one hit from catching you).',
    mood: 'Angry, louder, losing patience.',
    placeholder: 'Đứng lại!',
    placeholderRate: 200,
  },
  {
    id: 'auntie-dung-lai-3',
    who: 'Auntie',
    line: 'ĐỨNG LẠI!!!',
    meaning: 'STOP!!!',
    when: 'She is right behind you.',
    mood: 'Screaming, out of breath, slipper raised.',
    placeholder: 'Đứng lại! Đứng lại!',
    placeholderRate: 260,
  },
  {
    id: 'auntie-battle-cry',
    who: 'Auntie',
    line: 'Á à! Con gà này!',
    meaning: 'Aha! You chicken!',
    when: 'The Drop: she lands from the sky at the start of a round.',
    mood: 'Triumphant war cry. Say it your own way.',
    placeholder: 'Á à! Con gà này!',
    placeholderRate: 220,
    suggested: true,
  },
  {
    id: 'auntie-ong-oi',
    who: 'Auntie',
    line: 'Ông ơi!',
    meaning: 'Honey! (calling her husband)',
    when: 'End of round 5, after the slipper throw. She calls him in for the night shift.',
    mood: 'Yelling into the house, exasperated.',
    placeholder: 'Ông ơi!',
    placeholderRate: 170,
  },
  {
    id: 'husband-burp',
    who: 'Husband',
    line: '(burp)',
    meaning: 'A long beer burp.',
    when: 'His slow walk-in, before the boss card.',
    mood: 'Satisfied, unhurried. The longer the better.',
    placeholder: 'Ợ.',
    placeholderRate: 90,
  },
  {
    id: 'husband-grunt',
    who: 'Husband',
    line: 'Hự!',
    meaning: 'A short grunt.',
    when: 'He crouches before a lunge. This is the warning sign, so it must be short and clear.',
    mood: 'Effort, like lifting a crate of beer.',
    placeholder: 'Hự!',
    placeholderRate: 200,
    suggested: true,
  },
  {
    id: 'husband-groan',
    who: 'Husband',
    line: 'Trời ơi…',
    meaning: 'Oh my god…',
    when: 'He faceplants after you dodge a lunge.',
    mood: 'Dazed, in pain, a bit sorry for himself.',
    placeholder: 'Trời ơi…',
    placeholderRate: 110,
    suggested: true,
  },
  {
    id: 'husband-vang-oi',
    who: 'Husband',
    line: 'VÀNG ƠI!',
    meaning: 'VÀNG! (calling the dog)',
    when: 'Near the end of round 10. Cậu Vàng attacks at a fixed time after this.',
    mood: 'Booming, drunk, delighted with his plan.',
    placeholder: 'Vàng ơi!',
    placeholderRate: 150,
  },
  {
    id: 'dog-bark',
    who: 'Cậu Vàng',
    line: '(bark)',
    meaning: 'One or two sharp barks.',
    when: 'Cậu Vàng leaps out of the bush.',
    mood: 'Sudden and loud. A real dog is best; a friend doing a dog is funnier.',
    placeholder: 'Gâu! Gâu!',
    placeholderRate: 220,
  },
];
