// Fixed render resolution. The canvas scales up to fit the screen with square, crisp pixels.
// 480×270 is exactly 4× on a 1080p phone in fullscreen landscape.
export const GAME_WIDTH = 480;
export const GAME_HEIGHT = 270;

export const COLORS = {
  paper: 0xf7f7f7, // background
  ink: 0x535353, // main grey
  mid: 0xa0a0a0,
  light: 0xdadada,
} as const;

export const ASSET_BASE = 'assets/';

/** Screen y of the ground line. World y (height above the ground, up = +) maps to GROUND_Y − y. */
export const GROUND_Y = 206;

export const FONT = 'VT323, monospace';
/** Phaser measures text height with this string, so stacked Vietnamese marks ("Ấ") aren't clipped. */
export const TEXT_TEST_STRING = '|MÉqgyẤỰỹ';
