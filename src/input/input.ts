// One shared input state that every source (keyboard, touch zones, later gamepad) writes to.
// The simulation reads it once per frame with poll().
//
// "held" is true while any source holds the action. "pressed" latches a press until the next
// poll, so a tap shorter than a frame is never lost.

export const ACTIONS = ['left', 'right', 'jump', 'duck'] as const;
export type Action = (typeof ACTIONS)[number];
export type ActionFlags = Record<Action, boolean>;

export interface InputFrame {
  held: ActionFlags;
  pressed: ActionFlags;
}

const none = (): ActionFlags => ({ left: false, right: false, jump: false, duck: false });

export class Input {
  private readonly sources = new Map<string, ActionFlags>();
  private latched = none();
  private listeners: Array<(action: Action, down: boolean, source: string) => void> = [];

  /** A source reports that it started or stopped holding an action. */
  set(source: string, action: Action, down: boolean): void {
    let flags = this.sources.get(source);
    if (!flags) {
      flags = none();
      this.sources.set(source, flags);
    }
    if (flags[action] === down) return;
    if (down && !this.isHeld(action)) this.latched[action] = true;
    flags[action] = down;
    for (const l of this.listeners) l(action, down, source);
  }

  /** Releases everything a source holds (window blur, pointer cancel, touch UI hidden). */
  releaseAll(source?: string): void {
    for (const [name, flags] of this.sources) {
      if (source && name !== source) continue;
      for (const a of ACTIONS) if (flags[a]) this.set(name, a, false);
    }
  }

  isHeld(action: Action): boolean {
    for (const flags of this.sources.values()) if (flags[action]) return true;
    return false;
  }

  /** Current held state plus presses since the last poll; clears the latches. */
  poll(): InputFrame {
    const held = none();
    for (const a of ACTIONS) held[a] = this.isHeld(a);
    const pressed = this.latched;
    this.latched = none();
    return { held, pressed };
  }

  /** Read without consuming (debug display). */
  peek(): ActionFlags {
    const held = none();
    for (const a of ACTIONS) held[a] = this.isHeld(a);
    return held;
  }

  onChange(fn: (action: Action, down: boolean, source: string) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }
}
