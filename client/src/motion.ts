/**
 * Smooth movement between server snapshots.
 *
 * The server sends a new position once per tick. Easing toward it ("move 30 % of the way each frame")
 * arrives well before the next tick, then waits: units visibly stop and go at every tick.
 * Instead, each new position starts a straight, constant-speed segment from where the unit is drawn
 * now, lasting ~1.4× the measured time between updates, so the next update always
 * arrives while the unit is still moving. The unit is drawn ~1 tick behind the server, without pauses.
 */
export class Motion {
  x: number;
  y: number;
  private fromX: number;
  private fromY: number;
  private toX: number;
  private toY: number;
  private start = 0;
  private duration: number;
  private last = -Infinity;
  private readonly tickMs: number;
  private interval: number;

  /** @param tickMs nominal time between server updates (used until real intervals are measured) */
  constructor(x: number, y: number, tickMs: number) {
    this.tickMs = this.interval = tickMs;
    this.x = this.fromX = this.toX = x;
    this.y = this.fromY = this.toY = y;
    this.duration = tickMs;
  }

  /** A new server position arrived at time `now` (ms, performance.now()). */
  push(x: number, y: number, now: number): void {
    if (x === this.toX && y === this.toY) return;
    this.at(now);
    const gap = now - this.last;
    this.last = now;
    // Smoothed time between updates; a long gap means the unit was idle, not a slow network.
    if (gap < this.tickMs * 2.5) this.interval += (Math.max(this.tickMs * 0.5, gap) - this.interval) * 0.2;
    // Stretch the segment past the expected next update so network jitter never leaves the unit waiting.
    this.duration = this.interval * 1.4;
    this.fromX = this.x;
    this.fromY = this.y;
    this.toX = x;
    this.toY = y;
    this.start = now;
    if (Math.hypot(x - this.x, y - this.y) > 20) this.snap();
  }

  /** Updates x/y for time `now`. */
  at(now: number): void {
    const t = Math.min(1, Math.max(0, (now - this.start) / this.duration));
    this.x = this.fromX + (this.toX - this.fromX) * t;
    this.y = this.fromY + (this.toY - this.fromY) * t;
  }

  /** Jump straight to the latest server position. */
  snap(): void {
    this.x = this.fromX = this.toX;
    this.y = this.fromY = this.toY;
  }

  /** Latest server position (for direction/heading). */
  get targetX(): number {
    return this.toX;
  }
  get targetY(): number {
    return this.toY;
  }
}
