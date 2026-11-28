// A round is data: its length and a hand-placed obstacle layout. Round files live in
// src/rounds/*.json; this checks them so a typo fails loudly instead of playing oddly.

import { KINDS, OBSTACLE_KINDS, type ObstacleDef, type ObstacleKind } from './obstacles.ts';

export interface Round {
  id: string;
  name: string;
  /** World x of the finish sign. */
  length: number;
  pursuer: 'auntie';
  /** Chicken's start x (defaults to 60). */
  start: number;
  obstacles: ObstacleDef[];
}

export const DEFAULT_START = 60;
/** Nothing in the first stretch: the Drop needs room (3 s of sprinting is about 510 px). */
export const DROP_CLEARANCE = 600;
/** Closest two obstacles may be (gap between them, px): about 0.4 s at sprint speed. */
export const MIN_SPACING = 60;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Parses and checks a round. Throws with every problem listed. */
export function parseRound(raw: unknown): Round {
  const errors: string[] = [];
  if (!isObj(raw)) throw new Error('round: not an object');
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!id) errors.push('id: missing');
  const length = raw.length;
  if (!isNum(length) || length <= DROP_CLEARANCE) errors.push(`length: must be a number > ${DROP_CLEARANCE}`);
  if (raw.pursuer !== 'auntie') errors.push('pursuer: only "auntie" exists in Phase 1');
  const start = raw.start === undefined ? DEFAULT_START : raw.start;
  if (!isNum(start)) errors.push('start: must be a number');

  const obstacles: ObstacleDef[] = [];
  if (!Array.isArray(raw.obstacles)) errors.push('obstacles: must be a list');
  else
    raw.obstacles.forEach((o: unknown, i) => {
      const at = `obstacles[${i}]`;
      if (!isObj(o)) return void errors.push(`${at}: not an object`);
      if (!OBSTACLE_KINDS.includes(o.kind as ObstacleKind)) return void errors.push(`${at}: unknown kind ${JSON.stringify(o.kind)}`);
      if (!isNum(o.x)) return void errors.push(`${at}: x must be a number`);
      for (const k of ['w', 'trigger', 'warn', 'block'] as const) {
        if (o[k] !== undefined && (!isNum(o[k]) || (o[k] as number) <= 0)) errors.push(`${at}: ${k} must be a positive number`);
      }
      obstacles.push(o as unknown as ObstacleDef);
    });

  if (isNum(length)) {
    let prevEnd = -Infinity;
    obstacles.forEach((o, i) => {
      const at = `obstacles[${i}] (${o.kind} at ${o.x})`;
      const w = o.w ?? KINDS[o.kind].w;
      if (o.x < DROP_CLEARANCE) errors.push(`${at}: inside the Drop's clear stretch (x < ${DROP_CLEARANCE})`);
      if (o.x + w > length) errors.push(`${at}: past the finish (${length})`);
      if (o.x < prevEnd) errors.push(`${at}: out of order or overlapping the one before`);
      else if (o.x - prevEnd < MIN_SPACING) errors.push(`${at}: only ${Math.round(o.x - prevEnd)} px after the one before (min ${MIN_SPACING})`);
      prevEnd = Math.max(prevEnd, o.x + w);
    });
  }

  if (errors.length) throw new Error(`round ${id || '?'}:\n  ${errors.join('\n  ')}`);
  return {
    id,
    name: typeof raw.name === 'string' ? raw.name : id,
    length: length as number,
    pursuer: 'auntie',
    start: start as number,
    obstacles,
  };
}
