import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { LifeApplication } from '../../entry/src/main/ets/model/LifeApplication.ts';
import { freshBook } from '../../entry/src/main/ets/model/Journal.ts';
import { storedLife } from '../../entry/src/main/ets/model/LifeContracts.ts';
import { decodeLifeState } from '../../entry/src/main/ets/model/LifeSnapshot.ts';
import { enginePreset } from '../../entry/src/main/ets/model/EnginePresetCatalog.ts';
import { enginePresetView } from '../../entry/src/main/ets/model/EnginePresetView.ts';
import { projectEngineAlarms } from '../../entry/src/main/ets/model/EnginePresetAlarms.ts';
export const MIN = 60000,
  DAY = 86400000,
  T = Date.parse('2026-12-08T09:00:00+08:00'),
  t = (n) => String(T + n * DAY);
const initial = (fs) =>
  Object.fromEntries(fs.filter((f) => f.initial !== undefined).map((f) => [f.key, f.initial]));
export const rows = (...names) =>
  JSON.stringify(names.map((name, i) => ({ id: String(i + 1), name, days: '' })));
export function rig(file, s, route, options = {}) {
  let now = T,
    seq = 0,
    app,
    capture = false;
  const checks = [],
    steps = [],
    title = s.name + ' · ' + s.id;
  const repo = {
    load: () => decodeLifeState(readFileSync(file, 'utf8')),
    save: (v) => writeFileSync(file, JSON.stringify(v))
  };
  if (['LS-066', 'LS-443', 'LS-463'].includes(s.id) || s.kind === 'photo')
    writeFileSync(
      file + '.png',
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
        'base64'
      )
    );
  const rt = {
    mailImageExists: (id) => id === 'user-photo' && existsSync(file + '.png'),
    now: () => now,
    id: () => `k-${++seq}`,
    roll: () => 0
  };
  repo.save(storedLife(freshBook()));
  const boot = () => {
    app = new LifeApplication(repo, rt);
  };
  boot();
  const e = () => app.ownerLifeEngine(),
    book = () => app.ownerView(),
    deleg = () => app.ownerDelegations(),
    p = (id = 'p') => e().presets?.find((y) => y.id === id);
  const projection = () => JSON.parse(JSON.stringify([book(), e(), deleg()]));
  const reopen = () => {
    const before = projection();
    boot();
    assert.deepEqual(projection(), before, 'disk round-trip');
  };
  const ok = (r, label) => {
    assert.equal(r.code, 'OK', `${label}: ${JSON.stringify(r)}`);
    return r;
  };
  const run = (c) => {
    const r = ok(app.runOwner(c), JSON.stringify(c));
    if (capture) steps.push(c.enginePreset?.action ?? c.op);
    return r;
  };
  const view = (id = 'p') => enginePresetView(book(), e(), id, now, (c) => app.runOwner(c));
  const text = (id = 'p') => {
    const v = view(id);
    return [v.headline, v.status, ...v.lines, ...v.rows.map((r) => `${r.label} · ${r.detail}`)].join('\n');
  };
  const actions = (id = 'p') => {
    const v = view(id);
    return [...v.actions, ...v.rows.flatMap((r) => r.actions)];
  };
  const action = (name, target, id = 'p') => {
    const a = actions(id).find((a) => a.id === name && (target === undefined || target === a.targetId));
    assert.ok(a, `${id}: missing ${name} (${target ?? ''}); offered: ${actions(id).map((a) => a.id)}`);
    return a;
  };
  const act = (name, values = {}, target, id = 'p') => {
    const a = action(name, target, id);
    run({
      op: 'act_on_engine_preset',
      enginePreset: {
        id,
        action: name,
        revision: p(id).revision,
        fields: { ...initial(a.fields), ...values },
        target: a.targetId
      }
    });
    return a.targetId;
  };
  const install = (key, values = {}, id = 'p', name = id === 'p' ? title : id) => {
    const f = enginePreset(key).setup;
    return run({
      op: 'install_engine_preset',
      enginePreset: {
        presetId: key,
        id,
        title: name,
        roomId: 'life',
        utcOffsetMinutes: 480,
        ...(id === 'p' ? { sourceSceneId: s.id } : {}),
        fields: { ...initial(f), ...values }
      }
    });
  };
  const eq = (label, actual, expected) => {
    assert.notEqual(expected, undefined, 'no undefined oracle');
    assert.deepEqual(actual, expected, label);
    checks.push(`${label}=${JSON.stringify(actual)}`);
  };
  const has = (label, str, expected) => {
    assert.ok(
      str?.includes(expected),
      `${label}: expected ${JSON.stringify(expected)} in ${JSON.stringify(str)}`
    );
    checks.push(`${label}含「${expected}」`);
  };
  const verifyReopen = () => {
    reopen();
    const rec = p() ?? deleg().rules[0];
    assert.equal(rec.sourceSceneId, s.id);
    assert.equal(rec.presetId, route);
    assert.equal(rec.title ?? rec.definition.title, title);
    assert.equal(rec.roomId ?? rec.definition.roomId, 'life');
    // Legacy settings can live on subjects and policies, not only on the preset row.
    const owned = e().subjects.filter((a) => a.id.startsWith('p:'));
    const pick = (obj, keys) =>
      Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));
    const config = rec.definition ?? {
      ...rec.sceneConfig,
      ...rec.batch3,
      ...rec.localContext,
      ...pick(rec, ['windowDays']),
      ...(owned.length
        ? {
            subject: pick(owned[0], [
              'id',
              'title',
              'drawerId',
              'phase',
              'startAt',
              'plannedAt',
              'actualAt',
              'endAt'
            ])
          }
        : {}),
      ...(!rec.sceneConfig && e().policies.some((a) => a.id.startsWith('p:'))
        ? {
            rule: pick(
              e().policies.find((a) => a.id.startsWith('p:')),
              ['id', 'kind', 'startsAt', 'threshold', 'offsetsMinutes', 'afterDays', 'cooldownDays']
            )
          }
        : {})
    };
    capture = true;
    return `独立磁盘手帐重开：${rec.sourceSceneId} → ${rec.presetId}，${title}；${JSON.stringify(config)}`;
  };
  return {
    options,
    s,
    route,
    title,
    d: JSON.parse(s.defaultsJson),
    checks,
    steps,
    run,
    rejectCommand: (command, code, label) => {
      const before = readFileSync(file, 'utf8');
      eq(label, app.runOwner(command).code, code);
      assert.equal(readFileSync(file, 'utf8'), before, 'rejected command changed disk state');
    },
    act,
    view,
    text,
    install,
    action,
    actions,
    e,
    p,
    book,
    deleg,
    reopen,
    verifyReopen,
    eq,
    has,
    set: (n) => {
      now = n;
    },
    now: () => now,
    tick: (n) => {
      now = n;
      ok(app.refreshLifeEngine(), 'refreshLifeEngine');
      if (capture) steps.push('refreshLifeEngine');
    },
    tickDeleg: (n) => {
      now = n;
      ok(app.refreshDelegations(), 'refreshDelegations');
    },
    alarms: () => projectEngineAlarms(book(), e(), now),
    main: () => e().subjects.find((a) => a.id === 'p:main'),
    facts: (metric, id = 'p:main') =>
      e()
        .observations.filter(
          (r) => !r.voided && r.observation.metric === metric && (!id || r.observation.subjectId === id)
        )
        .map((r) => r.observation)
  };
}
