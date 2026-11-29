// Hand-drawn shapes for the grey world, as tone maps: each letter is a kind of surface, not a
// colour. A style (styles.ts) turns tones into palette colours, so one drawing renders as a dino
// silhouette, a flat-grey illustration or 1-bit dither.
//
//   b body · h lit side · s shaded side · c seam or cut-out · k always ink · g glass / shine
//   l always paper · m minor detail · '.' see-through
//
// Outlines are added by code (the outermost pixels of a shape become 'o'), so they're left out here.

export const STOOL = [
  // A Saigon plastic stool, side on: the seat lip, the slotted apron, the arch between the legs.
  '.bbbbbbbbbbbbbb.',
  'bhhhhhhhhhhhhhhb',
  'kkkkkkkkkkkkkkkk',
  '.bbcbbcbbcbbcbs.',
  '.bhbbbbbbbbbbbs.',
  '.bhbbbbbbbbbbss.',
  '.bhbb......bbss.',
  '.bhb........bsb.',
  '.bhb........bsb.',
  '.bhb........bsb.',
  'bbhb........bssb',
  'bbbb........bbbb',
];

export const POT = [
  // A glazed pot with a leafy bush, squared off at the top so it covers its hitbox.
  '..b....b.....b..',
  '.bhb..bhb...bhb.',
  '.bhhbbhhbb.bhbb.',
  'bbhhbbhbbbbhbbbb',
  'bhbbhbbbhbbbbbsb',
  '.bhbbbbhbbbhbssb',
  'bbbbbhbbbbhbbssb',
  'bhbbbbbbhbbbbsb.',
  '.bbhbbbbbbbbbssb',
  'bbbbbbhbbbbbssb.',
  '.bbbbbbbbbbbbsb.',
  '..bbbbbbbbbbbb..',
  '...kkkkkkkkkk...',
  'bbbbbbbbbbbbbbbb',
  'bhhhhhhhhhhhhhsb',
  'kkkkkkkkkkkkkkkk',
  '.bhgbbbbbbbbbsb.',
  '.bhgbbbbbbbbbsb.',
  '.bhbbbbbbbbbbsb.',
  '.cccccccccccccc.',
  '.bhbbmbbmbbmbsb.',
  '.bhbbbbbbbbbbsb.',
  '.cccccccccccccc.',
  '.bhbbbbbbbbbbsb.',
  '.bbbbbbbbbbbbbb.',
];

export const WHEEL = [
  // A motorbike wheel: tyre, rim, hub.
  '....kkkkk....',
  '..kkkkkkkkk..',
  '.kkkgggggkkk.',
  '.kkgsssssgkk.',
  'kkgsssssssgkk',
  'kkgsssksssgkk',
  'kkgsskkkssgkk',
  'kkgsssksssgkk',
  'kkgsssssssgkk',
  '.kkgsssssgkk.',
  '.kkkgggggkkk.',
  '..kkkkkkkkk..',
  '....kkkkk....',
];
