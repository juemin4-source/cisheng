// Run with Node 24+: node scripts/verify-scene471-effects.mjs [--only LS-001,LS-432]
// Full runs replace the manifest (successes only); partial runs never change it.
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import {
  readFileSync,
  writeFileSync,
  mkdtempSync,
  mkdirSync,
  renameSync,
  unlinkSync,
  rmdirSync
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { SCENES_471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471PresetId } from '../entry/src/main/ets/model/Scene471Routing.ts';
import { rig } from './scene471-evidence/book.mjs';
import { configureScene, exerciseScene } from './scene471-evidence/scenes.mjs';
import { configureDedicated, exerciseDedicated } from './scene471-evidence/dedicated.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const html = readFileSync(join(root, 'docs/user/高保真/THIS_LIFE_生活预设471场景完整版_v01.html'), 'utf8');
const original = JSON.parse(/window\.LIFE_CATALOG\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/.exec(html)[1]);
const ids = Array.from({ length: 471 }, (_, i) => 'LS-' + String(i + 1).padStart(3, '0'));
for (const table of [original, SCENES_471])
  assert.deepEqual(table.map((s) => s.id).sort(), ids, 'original numbering');
// Independent expectation for new installs (classic saved instances still dispatch by their stored ID).
const retained = new Set('034 071 108 166 352 354 376 383'.split(' ').map((n) => 'LS-' + n));
const args = process.argv.slice(2);
// Replay an explicit selection of the archived scope. Normal runs exercise the public form default.
const catalogScope = args[0] === '--catalog-scope';
if (catalogScope) args.shift();
assert.ok(
  !args.length || (args.length === 2 && args[0] === '--only'),
  'Usage: node scripts/verify-scene471-effects.mjs [--only LS-001,LS-432] or --catalog-scope --only LS-338,LS-339'
);
const selection = args.length ? args[1].split(',') : ids;
assert.ok(
  selection.every((id) => ids.includes(id)) && new Set(selection).size === selection.length,
  'Invalid or duplicate --only ID'
);
if (catalogScope)
  assert.ok(
    args.length && selection.every((id) => ['LS-338', 'LS-339'].includes(id)),
    '--catalog-scope requires --only LS-338 and/or LS-339'
  );
const dir = mkdtempSync(join(root, '.scene471-run-')),
  evidence = {};
let failed = 0;
try {
  for (const id of selection) {
    const file = join(dir, id + '.json');
    try {
      const src = original.find((s) => s.id === id),
        s = SCENES_471.find((s) => s.id === id);
      for (const k of ['name', 'kind', 'canonical']) assert.equal(s[k], src[k], k);
      // Prototype defaults are provenance, not the installation API. Report a revised default;
      // exercise the current public form rather than rejecting a legitimate contract revision.
      const defaultsChanged = !isDeepStrictEqual(JSON.parse(s.defaultsJson), src.defaults ?? {});
      if (defaultsChanged)
        console.warn(`${id}: catalog defaults differ from original HTML; exercising current contract`);
      const route = scene471PresetId(s),
        modern = route.startsWith('scene-'),
        x = rig(file, s, route, { catalogScope });
      assert.equal(
        route,
        retained.has(src.canonical) ? src.canonical : 'scene-' + src.canonical,
        'canonical destination'
      );
      (modern ? configureScene : configureDedicated)(x);
      const persisted = x.verifyReopen() + (defaultsChanged ? '（原型默认值与当前契约不同）' : '');
      (modern ? exerciseScene : exerciseDedicated)(x);
      assert.ok(x.checks.length && x.steps.length, 'Missing measured effect or business action');
      x.reopen(); // Also require the post-action disk state to survive decoding.
      evidence[id] = { persisted, effect: x.steps.join(' → ') + '；' + x.checks.join('；') };
      if (args.length) console.log(id, JSON.stringify(evidence[id]));
    } catch (e) {
      failed++;
      console.error(`${id} ${original.find((s) => s.id === id).name}: ${e.stack}`);
    } finally {
      for (const path of [file, file + '.png'])
        try {
          unlinkSync(path);
        } catch (e) {
          if (e.code !== 'ENOENT') throw e;
        }
    }
  }
  if (!args.length) {
    const out = join(root, 'docs/life-engine');
    mkdirSync(out, { recursive: true });
    const tmp = join(dir, 'manifest.json');
    writeFileSync(tmp, JSON.stringify(evidence, null, 2) + '\n');
    renameSync(tmp, join(out, 'SCENE471_RUN_EVIDENCE.json'));
  }
} finally {
  rmdirSync(dir);
}
console.log(`${selection.length} attempted; ${Object.keys(evidence).length} passed; ${failed} failed`);
if (failed) process.exitCode = 1;
