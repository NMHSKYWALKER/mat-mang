// Fixed 60 Hz simulation step, independent of the display's refresh rate (60, 90, 120 Hz phones).
// The same inputs always give the same result, which makes replays and unit tests exact.

export const SIM_HZ = 60;
export const SIM_DT = 1 / SIM_HZ;

export class FixedStep {
  private acc = 0;
  readonly dt: number;
  /** Longest frame we try to catch up on (a background tab returning shouldn't fast-forward). */
  readonly maxFrame: number;

  constructor(dt = SIM_DT, maxFrame = 0.25) {
    this.dt = dt;
    this.maxFrame = maxFrame;
  }

  /**
   * Runs `step` as many times as the elapsed time allows. `first` is true for the first
   * step of this frame (consume one-shot inputs there). Returns the leftover fraction
   * of a step (0–1) for interpolating the render.
   */
  advance(frameSeconds: number, step: (first: boolean) => void): number {
    this.acc += Math.min(Math.max(frameSeconds, 0), this.maxFrame);
    let first = true;
    while (this.acc >= this.dt) {
      step(first);
      first = false;
      this.acc -= this.dt;
    }
    return this.acc / this.dt;
  }

  reset(): void {
    this.acc = 0;
  }
}
