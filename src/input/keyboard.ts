import type { Action, Input } from './input.ts';

const KEYMAP: Record<string, Action> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Space: 'jump',
  ArrowUp: 'jump',
  KeyW: 'jump',
  ArrowDown: 'duck',
  KeyS: 'duck',
};

export function attachKeyboard(input: Input, target: Window = window): () => void {
  const onKey = (down: boolean) => (e: KeyboardEvent) => {
    const action = KEYMAP[e.code];
    if (!action || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault(); // no page scrolling on Space / arrows
    if (e.repeat) return;
    input.set('keyboard', action, down);
  };
  const keydown = onKey(true);
  const keyup = onKey(false);
  const blur = () => input.releaseAll('keyboard'); // no stuck keys after alt-tab
  target.addEventListener('keydown', keydown);
  target.addEventListener('keyup', keyup);
  target.addEventListener('blur', blur);
  return () => {
    target.removeEventListener('keydown', keydown);
    target.removeEventListener('keyup', keyup);
    target.removeEventListener('blur', blur);
  };
}
