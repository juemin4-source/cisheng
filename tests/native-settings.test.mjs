import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultDesignPreferences, exportDesignPreferences, importDesignPreferences, selectedMaterial } from '../entry/src/main/ets/model/DesignPreferences.ts';
import { LIFE_MATERIALS, LIFE_TONES } from '../entry/src/main/ets/model/SettingsDesign.ts';
import { LifeGlide, LifeSpring } from '../entry/src/main/ets/model/PhysicalMotion.ts';
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, `${a} != ${b}`);

test('native design settings round-trip the Web settings schema, and allowlist only visual fields', () => {
  const config = { ...defaultDesignPreferences(), tone: 'warm', size: 'large', reduce: true };
  assert.deepEqual(importDesignPreferences(exportDesignPreferences(config)), config);
  const extra = importDesignPreferences(JSON.stringify({ ...config, notes: ['private'], auth: { agent: true } }));
  assert.deepEqual(extra, config);
  const css = readFileSync(new URL('../desktop/web/design/interface.css', import.meta.url), 'utf8');
  assert.ok(css.includes('--life-canvas:' + LIFE_TONES[0].canvas));
  assert.equal(selectedMaterial(config), 'precise');
  for (const { id, frequency, damping, compression } of LIFE_MATERIALS)
    assert.equal(selectedMaterial({ ...config, frequency, damping, compression }), id);
});

test('portable preferences reject malformed or unknown configurations and clamp like the Web', () => {
  const config = defaultDesignPreferences();
  for (const invalid of [null, [], { ...config, version: 2 }, { ...config, tone: '__proto__' }, { ...config, size: 'x' },
    { ...config, reduce: 'true' }, { ...config, frequency: '4.0' }, { ...config, damping: null }]) {
    assert.throws(() => importDesignPreferences(JSON.stringify(invalid)));
  }
  assert.throws(() => importDesignPreferences('{oops'));
  assert.throws(() => importDesignPreferences(' '.repeat(4097)));
  const bounded = importDesignPreferences(JSON.stringify({ ...config, frequency: 99, damping: 0, compression: -1 }));
  assert.deepEqual(bounded, { ...config, frequency: 8, damping: 0.65, compression: 0 });
});

test('all three damping regimes match frame subdivisions and come to rest', () => {
  for (const z of [.65, 1, 1.25]) {
    const a = new LifeSpring(0), b = new LifeSpring(0);
    a.aim(1); b.aim(1);
    a.advance(.1,4.2,z);
    for (let i=0;i<10;i++) b.advance(.01,4.2,z);
    near(a.x,b.x); near(a.v,b.v);
    assert.equal(a.advance(2,4.2,z), false);
    assert.equal(a.x,1); assert.equal(a.v,0);
  }
});

test('rapid target changes preserve instantaneous position and velocity; reduce motion snaps', () => {
  const spring = new LifeSpring(0);
  spring.aim(2);
  assert.equal(spring.advance(.04,4.2,.9), true);
  const { x, v } = spring;
  assert.ok(x > 0 && x < 2 && v > 0);
  spring.aim(0);
  assert.equal(spring.x,x); assert.equal(spring.v,v);
  spring.advance(.001,4.2,.9);
  assert.ok(spring.x > x, 'inherited velocity still moves in the old direction briefly');
  spring.settle(); assert.equal(spring.x,0); assert.equal(spring.v,0);
});


test('glide integrates across variable frame intervals and stops at a real age boundary', () => {
  const a=new LifeGlide(), b=new LifeGlide();
  a.start(25,22); b.start(25,22);
  a.advance(.1,6.2,0,79); for(let i=0;i<10;i++) b.advance(.01,6.2,0,79);
  near(a.x,b.x); near(a.v,b.v);
  a.start(a.x,-400); assert.equal(a.advance(.4,6.2,0,79),false); assert.equal(a.x,0); assert.equal(a.v,0);
  a.start(79,100); assert.equal(a.advance(.02,6.2,0,79),false); assert.equal(a.x,79);
});
