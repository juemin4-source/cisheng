import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, unlinkSync, rmdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { findScene471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { enginePreset } from '../entry/src/main/ets/model/EnginePresetCatalog.ts';
import { scene471PresetId } from '../entry/src/main/ets/model/Scene471Routing.ts';
import { rig, t } from '../scripts/scene471-evidence/book.mjs';

const html = readFileSync(new URL('../docs/user/高保真/THIS_LIFE_生活预设471场景完整版_v01.html', import.meta.url), 'utf8');
const original = JSON.parse(/window\.LIFE_CATALOG\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/.exec(html)[1]);
const cases = [
  { id: 'LS-338', name: '待收的钱一览', key: 'scene-LS-104', fields: { object: '押金', mode: 'deadline', dueDate: t(1), total: '50', unit: 'USD' },
    pay: (x) => x.act('r471Part', { amount: '12.58' }, undefined, 'source'), future: 'USD · 待收：37.42', past: 'USD · 已收：12.58' },
  { id: 'LS-339', name: '还没结的账单', key: 'MY-bill', fields: { name: '账单', next: t(1), dueDay: '9', currency: 'CNY', amount: '80' },
    pay: (x) => x.act('b3Due', { amount: '42.58', at: 'now' }, 'source:period:0', 'source'), future: 'CNY · 待付：37.42', past: 'CNY · 已付：42.58' }
];

test('original report defaults are archival; only the two pending-balance forms change scope', () => {
  for (const src of original.filter((s) => s.kind === 'report')) {
    const s = findScene471(src.id), route = scene471PresetId(s), pending = cases.find((c) => c.id === src.id);
    assert.deepEqual(JSON.parse(s.defaultsJson), src.defaults, src.id);
    if (pending) {
      assert.equal(src.name, pending.name);
      assert.deepEqual(src.defaults, { mode: 'finance', gap: 7, window: 7, scope: 'past', reportTag: '' });
    }
    if (!route.startsWith('scene-') && !pending) continue; // Legacy dedicated reports have a different form.
    const field = enginePreset(route).setup.find((f) => f.key === 'scope');
    assert.deepEqual(field?.options.map((o) => o.id), ['past', 'future'], src.id);
    assert.equal(field.initial, pending ? 'future' : src.defaults.scope, src.id);
  }
});

// Compare two persisted installations over the SAME ledger. The default install supplies no scope override.
for (const c of cases) test(`${c.id}: new default shows outstanding balance; explicit past keeps actual flow`, (ctx) => {
  const dir = mkdtempSync(fileURLToPath(new URL('../.scene471-scope-', import.meta.url))), file = join(dir, 'book.json');
  ctx.after(() => { unlinkSync(file); rmdirSync(dir); });
  const s = findScene471(c.id), route = scene471PresetId(s), x = rig(file, s, route);
  x.install(c.key, c.fields, 'source');
  x.install(route, { sources: 'source', scope: 'past' }, 'history');
  x.reopen();
  x.install(route, { sources: 'source' });
  x.verifyReopen();
  const scopes = () => [x.p().sceneConfig.scope, x.p('history').sceneConfig.scope];
  assert.deepEqual(scopes(), ['future', 'past']);
  c.pay(x);
  const ledger = () => ({
    observations: x.e().observations.filter((r) => r.observation.subjectId.startsWith('source:')),
    obligations: x.e().obligations.filter((o) => o.subjectId.startsWith('source:'))
  });
  const before = structuredClone(ledger());
  if (c.id === 'LS-338') {
    assert.deepEqual(before.observations.filter((r) => r.observation.metric === 'r471Part')
      .map((r) => [r.observation.value, r.observation.unit]), [[12.58, 'USD']]);
  } else {
    const o = before.obligations.find((r) => r.id === 'source:period:0');
    assert.deepEqual([o.amountMinor, o.settledMinor, o.currency], [8000, 4258, 'CNY']);
  }
  for (const [id, line, dates] of [['p', c.future, '2026-12-08 – 2026-12-14'], ['history', c.past, '2026-12-02 – 2026-12-08']]) {
    const detail = `${line} · 0 笔金额未知`;
    assert.deepEqual(x.view(id).rows.filter((r) => r.id.startsWith('summary:')).map((r) => r.detail), [detail]);
    x.act('d471ReportSave', {}, undefined, id);
    x.reopen();
    const saved = x.view(id).rows.filter((r) => r.label.startsWith('保存的简报'));
    assert.deepEqual(saved.map((r) => r.detail), [`${dates}\nsource · ${detail}`]);
    const summaries = x.facts('d471Summary', `${id}:main`).map((o) => JSON.parse(o.memo));
    assert.deepEqual(summaries, [{ report: saved[0].id, source: 'source', detail }]);
  }
  assert.deepEqual(scopes(), ['future', 'past']);
  assert.deepEqual(ledger(), before, 'saving either report must not rewrite its source');
});
