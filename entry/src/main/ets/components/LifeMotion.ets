import { FrameCallback, UIContext } from '@kit.ArkUI';
import { LifeDesignPreferences } from '../model/DesignPreferences';
import { LifeGlide, LifeSpring } from '../model/PhysicalMotion';

class LifeMotionFrame extends FrameCallback {
  private draw: (time: number) => void;
  constructor(draw: (time: number) => void) { super(); this.draw = draw; }
  onFrame(time: number): void { this.draw(time); }
  onIdle(_time: number): void {}
}

export function nextLifeFrame(context: UIContext, action: () => void): void {
  context.postFrameCallback(new LifeMotionFrame((): void => action()));
}

export function lifeMotionReduced(prefs: LifeDesignPreferences, systemMotion: number): boolean {
  return prefs.reduce || systemMotion === 1;
}

// Every app-owned scroll surface responds at the edge, including short settings and empty lists.
export const LIFE_SCROLL_EDGE_OPTIONS: EdgeEffectOptions = { alwaysEnabled: true };

export function lifeScrollEdge(prefs: LifeDesignPreferences, systemMotion: number): EdgeEffect {
  return lifeMotionReduced(prefs, systemMotion) ? EdgeEffect.None : EdgeEffect.Spring;
}

// Use native press/cancel handling on lists so a swipe never leaves a row pressed.
export function lifeTapEffect(prefs: LifeDesignPreferences, systemMotion: number, listRow: boolean = false): ClickEffect | null {
  if (lifeMotionReduced(prefs, systemMotion) || prefs.compression === 0) return null;
  const limit = listRow ? 0.02 : 0.055;
  return { level: ClickEffectLevel.LIGHT, scale: 1 - Math.min(limit, prefs.compression / (listRow ? 280 : 100)) };
}

// One outstanding frame at most. Retargeting neither restarts its clock nor resets velocity.
export class LifeMotionTrack {
  private spring: LifeSpring;
  private pending: boolean = false;
  private generation: number = 0;
  private last: number = 0;
  constructor(initial: number) { this.spring = new LifeSpring(initial); }
  aim(context: UIContext, target: number, prefs: () => LifeDesignPreferences,
    reduced: () => boolean, render: (position: number) => void): void {
    this.spring.aim(target);
    if (reduced()) { this.stop(render); return; }
    if (!this.pending && (this.spring.x !== target || this.spring.v !== 0)) this.post(context, prefs, reduced, render);
  }
  reset(position: number): void { this.cancel(); this.spring=new LifeSpring(position); }
  pulse(context: UIContext, velocity: number, prefs: () => LifeDesignPreferences,
    reduced: () => boolean, render: (position: number) => void): void {
    this.spring.v += velocity;
    this.aim(context, 0, prefs, reduced, render);
  }
  stop(render: (position: number) => void): void {
    this.cancel(); this.spring.settle(); render(this.spring.x);
  }
  cancel(): void { this.generation++; this.pending = false; this.last = 0; }
  private post(context: UIContext, prefs: () => LifeDesignPreferences, reduced: () => boolean,
    render: (position: number) => void): void {
    this.pending = true;
    const token = this.generation;
    context.postFrameCallback(new LifeMotionFrame((time: number): void => {
      if (token !== this.generation) return;
      this.pending = false;
      if (reduced()) { this.stop(render); return; }
      const dt = this.last > 0 ? Math.max(0, (time - this.last) / 1e9) : 0;
      this.last = time;
      const p = prefs();
      const active = this.spring.advance(dt, p.frequency, p.damping);
      render(this.spring.x);
      if (active && token === this.generation) this.post(context, prefs, reduced, render);
      else this.last = 0;
    }));
  }
}

export class LifeGlideTrack {
  private glide: LifeGlide = new LifeGlide();
  private generation: number = 0;
  cancel(): void { this.generation++; }
  release(context: UIContext, position: number, velocity: number, low: number, high: number,
    reduced: () => boolean, render: (position: number) => void): void {
    this.cancel(); this.glide.start(position,velocity);
    this.frame(context,this.generation,0,low,high,reduced,render);
  }
  private frame(context: UIContext, generation: number, last: number, low: number, high: number,
    reduced: () => boolean, render: (position: number) => void): void {
    context.postFrameCallback(new LifeMotionFrame((time: number): void => {
      if(generation!==this.generation||reduced())return;
      const active=this.glide.advance(last>0?(time-last)/1e9:0,6.2,low,high);
      render(this.glide.x);
      if(active&&generation===this.generation)this.frame(context,generation,time,low,high,reduced,render);
    }));
  }
}
