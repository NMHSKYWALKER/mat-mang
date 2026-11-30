// A round is data: its length, who chases you, and a hand-placed layout. Round files live in
// src/rounds/*.json; this checks them so a typo fails loudly instead of playing oddly.
//
// Positions in a round file are measured from the round's own start line, so rounds can be
// reordered or retuned without touching the others. The run lays them end to end
// (src/sim/run.ts).

import { KINDS, OBSTACLE_KINDS, type ObstacleDef, type ObstacleKind } from './obstacles.ts';

export type PursuerKind = 'auntie' | 'husband';
export const PURSUERS: PursuerKind[] = ['auntie', 'husband'];

/** A lunge: the husband starts crouching when the chicken passes `at`. */
export interface LungeDef {
  at: number;
  /** Seconds of crouch (the warning sign); defaults to the round's `lungeWarn`, then tuning. */
  warn?: number;
}

/** A slipper: the auntie winds up and throws when the chicken passes `at` (src/sim/throws.ts). */
export interface ThrowDef {
  at: number;
  /** Seconds of warning (her wind-up and bubble); defaults to the round's `throwWarn`, then tuning. */
  warn?: number;
}

/** Cậu Vàng: the husband yells at `yellAt`; the dog hides in a bush centred on `bush`. */
export interface DogDef {
  yellAt: number;
  bush: number;
}

/** Scenery that doesn't get in the way (decoy bushes). */
export interface PropDef {
  kind: 'bush';
  x: number;
}

export interface Round {
  id: string;
  name: string;
  /** Shown on the round's street sign and banner (the alley addresses get deeper each round). */
  address: string;
  pursuer: PursuerKind;
  /** Length of the round, start line to the next round's start line (px). */
  length: number;
  /** Chicken's start x when the round is played from its checkpoint (defaults to 60). */
  start: number;
  obstacles: ObstacleDef[];
  lunges: LungeDef[];
  /** Default crouch for this round's lunges (s), or null for the tuning default. */
  lungeWarn: number | null;
  /** The auntie's slippers (rounds 4–5). */
  throws: ThrowDef[];
  /** Default warning for this round's throws (s), or null for the tuning default. */
  throwWarn: number | null;
  props: PropDef[];
  dog: DogDef | null;
  /** Cậu Vàng chases with the husband this round (src/sim/dog-chase.ts): rounds 7–9. */
  dogChase: boolean;
  /** The husband is red in the face (round 10: his dog ran off). Only how he's drawn. */
  rage: boolean;
}

export const DEFAULT_START = 60;
/** Nothing in the first stretch: the Drop and the walk-in need room (3 s of sprinting is about 510 px). */
export const DROP_CLEARANCE = 600;
/** Nothing in the last stretch either, so a restart from the next sign never starts next to one. */
export const END_CLEARANCE = 300;
/** Closest two obstacles may be (gap between them, px): about 0.4 s at sprint speed. */
export const MIN_SPACING = 60;
/** Closest two lunges may be (px): time to dodge one, hop over him and get going again. */
export const LUNGE_SPACING = 500;
/** Closest two throws may be (px): one slipper at a time, with room to get going again. */
export const THROW_SPACING = 500;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPos = (v: unknown): v is number => isNum(v) && v > 0;

/** Parses and checks a round. Throws with every problem listed. */
export function parseRound(raw: unknown): Round {
  const errors: string[] = [];
  if (!isObj(raw)) throw new Error('round: not an object');
  const id = typeof raw.id === 'string' ? raw.id : '';
  if (!id) errors.push('id: missing');
  const length = raw.length;
  if (!isNum(length) || length <= DROP_CLEARANCE + END_CLEARANCE) errors.push(`length: must be a number > ${DROP_CLEARANCE + END_CLEARANCE}`);
  const pursuer = raw.pursuer as PursuerKind;
  if (!PURSUERS.includes(pursuer)) errors.push(`pursuer: must be one of ${PURSUERS.join(', ')}`);
  const start = raw.start === undefined ? DEFAULT_START : raw.start;
  if (!isNum(start)) errors.push('start: must be a number');
  const lastX = isNum(length) ? length - END_CLEARANCE : Infinity;

  const obstacles: ObstacleDef[] = [];
  if (!Array.isArray(raw.obstacles)) errors.push('obstacles: must be a list');
  else
    raw.obstacles.forEach((o: unknown, i) => {
      const at = `obstacles[${i}]`;
      if (!isObj(o)) return void errors.push(`${at}: not an object`);
      if (!OBSTACLE_KINDS.includes(o.kind as ObstacleKind)) return void errors.push(`${at}: unknown kind ${JSON.stringify(o.kind)}`);
      if (!isNum(o.x)) return void errors.push(`${at}: x must be a number`);
      for (const k of ['w', 'trigger', 'warn', 'block'] as const) {
        if (o[k] !== undefined && !isPos(o[k])) errors.push(`${at}: ${k} must be a positive number`);
      }
      obstacles.push(o as unknown as ObstacleDef);
    });

  if (isNum(length)) {
    let prevEnd = -Infinity;
    obstacles.forEach((o, i) => {
      const at = `obstacles[${i}] (${o.kind} at ${o.x})`;
      const w = o.w ?? KINDS[o.kind].w;
      if (o.x < DROP_CLEARANCE) errors.push(`${at}: inside the start's clear stretch (x < ${DROP_CLEARANCE})`);
      if (o.x + w > lastX) errors.push(`${at}: inside the end's clear stretch (past ${lastX})`);
      if (o.x < prevEnd) errors.push(`${at}: out of order or overlapping the one before`);
      else if (o.x - prevEnd < MIN_SPACING) errors.push(`${at}: only ${Math.round(o.x - prevEnd)} px after the one before (min ${MIN_SPACING})`);
      prevEnd = Math.max(prevEnd, o.x + w);
    });
  }

  const lunges: LungeDef[] = [];
  if (raw.lunges !== undefined) {
    if (!Array.isArray(raw.lunges)) errors.push('lunges: must be a list');
    else {
      if (pursuer !== 'husband' && raw.lunges.length) errors.push('lunges: only the husband lunges');
      let prev = -Infinity;
      raw.lunges.forEach((l: unknown, i) => {
        const at = `lunges[${i}]`;
        if (!isObj(l) || !isNum(l.at)) return void errors.push(`${at}: needs a number "at"`);
        if (l.warn !== undefined && !isPos(l.warn)) errors.push(`${at}: warn must be a positive number`);
        if (l.at < DROP_CLEARANCE || l.at > lastX) errors.push(`${at}: at must be between ${DROP_CLEARANCE} and ${lastX}`);
        if (l.at - prev < LUNGE_SPACING) errors.push(`${at}: only ${Math.round(l.at - prev)} px after the one before (min ${LUNGE_SPACING}, in order)`);
        prev = l.at;
        lunges.push({ at: l.at, ...(l.warn !== undefined ? { warn: l.warn as number } : {}) });
      });
    }
  }
  const lungeWarn = raw.lungeWarn === undefined ? null : raw.lungeWarn;
  if (lungeWarn !== null && !isPos(lungeWarn)) errors.push('lungeWarn: must be a positive number');

  const throws: ThrowDef[] = [];
  if (raw.throws !== undefined) {
    if (!Array.isArray(raw.throws)) errors.push('throws: must be a list');
    else {
      if (pursuer !== 'auntie' && raw.throws.length) errors.push('throws: only the auntie throws slippers');
      let prev = -Infinity;
      raw.throws.forEach((th: unknown, i) => {
        const at = `throws[${i}]`;
        if (!isObj(th) || !isNum(th.at)) return void errors.push(`${at}: needs a number "at"`);
        if (th.warn !== undefined && !isPos(th.warn)) errors.push(`${at}: warn must be a positive number`);
        if (th.at < DROP_CLEARANCE || th.at > lastX) errors.push(`${at}: at must be between ${DROP_CLEARANCE} and ${lastX}`);
        if (th.at - prev < THROW_SPACING) errors.push(`${at}: only ${Math.round(th.at - prev)} px after the one before (min ${THROW_SPACING}, in order)`);
        prev = th.at;
        throws.push({ at: th.at, ...(th.warn !== undefined ? { warn: th.warn as number } : {}) });
      });
    }
  }
  const throwWarn = raw.throwWarn === undefined ? null : raw.throwWarn;
  if (throwWarn !== null && !isPos(throwWarn)) errors.push('throwWarn: must be a positive number');

  const props: PropDef[] = [];
  if (raw.props !== undefined) {
    if (!Array.isArray(raw.props)) errors.push('props: must be a list');
    else
      raw.props.forEach((p: unknown, i) => {
        if (!isObj(p) || p.kind !== 'bush' || !isNum(p.x)) return void errors.push(`props[${i}]: must be { "kind": "bush", "x": <number> }`);
        props.push({ kind: 'bush', x: p.x });
      });
  }

  let dog: DogDef | null = null;
  if (raw.dog !== undefined) {
    const d = raw.dog;
    if (!isObj(d) || !isNum(d.yellAt) || !isNum(d.bush)) errors.push('dog: must be { "yellAt": <number>, "bush": <number> }');
    else {
      if (pursuer !== 'husband') errors.push('dog: Cậu Vàng only comes out at night (husband rounds)');
      if (d.yellAt < DROP_CLEARANCE || d.yellAt >= d.bush) errors.push('dog: the yell must come after the start and before the bush');
      if (isNum(length) && d.bush > length - 120) errors.push('dog: the bush must be at least 120 px before the end');
      dog = { yellAt: d.yellAt, bush: d.bush };
    }
  }

  for (const k of ['dogChase', 'rage'] as const) {
    if (raw[k] === undefined) continue;
    if (typeof raw[k] !== 'boolean') errors.push(`${k}: must be true or false`);
    else if (raw[k] && pursuer !== 'husband') errors.push(`${k}: only at night (husband rounds)`);
  }
  const dogChase = raw.dogChase === true;
  if (dogChase && dog) errors.push('dogChase: Cậu Vàng can\'t chase you and wait in the bush in the same round');

  if (errors.length) throw new Error(`round ${id || '?'}:\n  ${errors.join('\n  ')}`);
  return {
    id,
    name: typeof raw.name === 'string' ? raw.name : id,
    address: typeof raw.address === 'string' ? raw.address : '',
    pursuer,
    length: length as number,
    start: start as number,
    obstacles,
    lunges,
    lungeWarn: lungeWarn as number | null,
    throws,
    throwWarn: throwWarn as number | null,
    props,
    dog,
    dogChase,
    rage: raw.rage === true,
  };
}

/** Checks the rounds as a set: day first, then night, and Cậu Vàng only at the very end. */
export function checkCourse(rounds: readonly Round[]): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  let night = false;
  rounds.forEach((r, i) => {
    if (ids.has(r.id)) errors.push(`${r.id}: id used twice`);
    ids.add(r.id);
    if (r.pursuer === 'husband') night = true;
    else if (night) errors.push(`${r.id}: an auntie round after the husband's`);
    if (r.dog && i !== rounds.length - 1) errors.push(`${r.id}: only the last round has Cậu Vàng`);
  });
  return errors;
}
