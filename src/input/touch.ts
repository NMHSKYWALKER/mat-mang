// Landscape touch zones, built from plain HTML elements over the canvas (multi-touch).
// Left half: hold ◀ or ▶. Right half: tap to jump (hold for higher), swipe down to duck.

import { rlog } from '../debug/remote-log.ts';
import { touchTuning } from '../sim/tuning.ts';
import { paintPadButtons } from './pad-art.ts';
import { ActionGesture, PadGesture, type ActionState } from './gestures.ts';
import type { Input } from './input.ts';

const SOURCE = 'touch';

export function attachTouch(input: Input, root: HTMLElement): () => void {
  const pad = root.querySelector<HTMLElement>('#pad');
  const act = root.querySelector<HTMLElement>('#act');
  const btnLeft = root.querySelector<HTMLElement>('[data-dir="left"]');
  const btnRight = root.querySelector<HTMLElement>('[data-dir="right"]');
  if (!pad || !act || !btnLeft || !btnRight) throw new Error('touch zones missing from index.html');
  paintPadButtons(btnLeft, btnRight);

  const padGesture = new PadGesture();
  const actGesture = new ActionGesture(touchTuning);
  // Dev only: one line per touch in the dev server's terminal, to tune the wait from real thumbs.
  actGesture.onDecide = (d) => rlog(`touch ${d.how} → ${d.as} after ${Math.round(d.afterMs)} ms`);

  // The split line between ◀ and ▶: touchTuning.splitAt of the way from ◀'s centre to ▶'s
  // (halfway by default). Everything left of it in the steering zone brakes, right of it runs.
  const splitX = () => {
    const a = btnLeft.getBoundingClientRect();
    const b = btnRight.getBoundingClientRect();
    const fromX = (a.left + a.right) / 2;
    const toX = (b.left + b.right) / 2;
    return fromX + (toX - fromX) * touchTuning.splitAt;
  };
  const swipeDistance = () => Math.max(14, Math.min(40, window.innerHeight * 0.05));

  const applyPad = (s: { left: boolean; right: boolean }) => {
    input.set(SOURCE, 'left', s.left);
    input.set(SOURCE, 'right', s.right);
    btnLeft.classList.toggle('on', s.left);
    btnRight.classList.toggle('on', s.right);
  };
  // The action gesture has deadlines (the end of the tap wait, delayed jump releases).
  let timer: ReturnType<typeof setTimeout> | undefined;
  const applyAct = (s: ActionState) => {
    input.set(SOURCE, 'jump', s.jump);
    input.set(SOURCE, 'duck', s.duck);
    act.classList.toggle('on', s.jump || s.duck || s.pending);
    act.classList.toggle('duck', s.duck);
    clearTimeout(timer);
    const at = actGesture.nextDeadline();
    if (at !== null) timer = setTimeout(() => applyAct(actGesture.tick(performance.now())), Math.max(0, at - performance.now()));
  };

  const onPadDown = (e: PointerEvent) => {
    e.preventDefault();
    applyPad(padGesture.down(e.pointerId, e.clientX, splitX()));
  };
  const onActDown = (e: PointerEvent) => {
    e.preventDefault();
    actGesture.swipeDistance = swipeDistance();
    applyAct(actGesture.down(e.pointerId, e.clientX, e.clientY, performance.now()));
  };
  const onMove = (e: PointerEvent) => {
    if (padGesture.has(e.pointerId)) applyPad(padGesture.move(e.pointerId, e.clientX, splitX()));
    if (actGesture.has(e.pointerId)) applyAct(actGesture.move(e.pointerId, e.clientX, e.clientY, performance.now()));
  };
  const onUp = (e: PointerEvent) => {
    if (padGesture.has(e.pointerId)) applyPad(padGesture.up(e.pointerId));
    if (actGesture.has(e.pointerId)) applyAct(actGesture.up(e.pointerId, performance.now()));
  };
  const releaseAll = () => {
    applyPad(padGesture.clear());
    applyAct(actGesture.clear());
  };
  // No context menu, and no text selection: Android's long press selects text even under
  // user-select: none.
  const noMenu = (e: Event) => e.preventDefault();
  // Fingers lifted during a rotation may never send pointerup.
  const orientation = matchMedia('(orientation: portrait)');

  pad.addEventListener('pointerdown', onPadDown);
  act.addEventListener('pointerdown', onActDown);
  window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('pointerup', onUp);
  window.addEventListener('pointercancel', onUp);
  window.addEventListener('blur', releaseAll);
  root.addEventListener('contextmenu', noMenu);
  root.addEventListener('selectstart', noMenu);
  orientation.addEventListener('change', releaseAll);
  return () => {
    orientation.removeEventListener('change', releaseAll);
    pad.removeEventListener('pointerdown', onPadDown);
    act.removeEventListener('pointerdown', onActDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    window.removeEventListener('blur', releaseAll);
    root.removeEventListener('contextmenu', noMenu);
    root.removeEventListener('selectstart', noMenu);
    releaseAll();
  };
}
