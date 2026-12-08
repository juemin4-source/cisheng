// Analytical solution from THIS_LIFE_physical_motion_lab.html. No keyframes or fixed duration.
export class LifeSpring {
  x: number;
  v: number = 0;
  target: number;
  constructor(initial: number) { this.x = initial; this.target = initial; }
  aim(target: number): void { this.target = target; }
  settle(): void { this.x = this.target; this.v = 0; }
  advance(dt: number, frequency: number, damping: number): boolean {
    const w = 2 * Math.PI * frequency;
    const y = this.x - this.target;
    let position = 0, velocity = 0;
    if (Math.abs(damping - 1) < 0.00001) {
      const b = this.v + w * y, e = Math.exp(-w * dt);
      position = e * (y + b * dt);
      velocity = e * (b - w * (y + b * dt));
    } else if (damping < 1) {
      const a = damping * w, b = w * Math.sqrt(1 - damping * damping);
      const amplitude = (this.v + a * y) / b;
      const e = Math.exp(-a * dt), c = Math.cos(b * dt), s = Math.sin(b * dt);
      position = e * (y * c + amplitude * s);
      velocity = -a * position + e * b * (-y * s + amplitude * c);
    } else {
      const d = Math.sqrt(damping * damping - 1), r1 = -w * (damping - d), r2 = -w * (damping + d);
      const a = (this.v - r2 * y) / (r1 - r2), b = y - a;
      const first = a * Math.exp(r1 * dt), second = b * Math.exp(r2 * dt);
      position = first + second;
      velocity = r1 * first + r2 * second;
    }
    this.x = this.target + position;
    this.v = velocity;
    if (Math.abs(position) >= 0.0005 || Math.abs(velocity) >= 0.006) return true;
    this.settle();
    return false;
  }
}

// Exact exponential friction integration. Position and velocity survive interruption;
// bounds are hard stops so a fling cannot select an age outside the notebook's horizon.
export class LifeGlide {
  x: number = 0;
  v: number = 0;
  start(position: number, velocity: number): void { this.x=position; this.v=velocity; }
  advance(seconds: number, friction: number, low: number, high: number): boolean {
    const factor = Math.exp(-friction * Math.max(0, seconds));
    const next = this.x + this.v * (1-factor) / friction;
    this.x = Math.max(low, Math.min(high, next));
    this.v *= factor;
    if (next < low || next > high || Math.abs(this.v) < 0.15) { this.v = 0; return false; }
    return true;
  }
}
