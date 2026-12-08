import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { enginePreset } from '../entry/src/main/ets/model/EnginePresetCatalog.ts';
import { enginePresetView } from '../entry/src/main/ets/model/EnginePresetView.ts';
import { projectEngineAlarms } from '../entry/src/main/ets/model/EnginePresetAlarms.ts';
import { LIFE_PRESETS } from '../entry/src/main/ets/model/LifePresets.ts';
import { SCENES_471, findScene471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import {
  scene471PresetId as route,
  scene471AcceptsSource as accepts,
  scene471RestoresSource as restores,
  scene471Matches as matches,
  scene471Definition as definition
} from '../entry/src/main/ets/model/Scene471Routing.ts';

const T = Date.UTC(2026, 11, 8, 9),
  DAY = 86400000,
  at = (d) => String(T + d * DAY);
const ls = (str) => str.split(' ').map((n) => 'LS-' + n);
const keep = ls('034 071 108 166 352 354 376 383');
const previouslyRevised = ls('096 157 249 279 416');
const old = LIFE_PRESETS.filter((p) => /^LS-\d{3}$/.test(p.id)).map((p) => p.id);
const entries = SCENES_471.filter((s) => old.includes(s.canonical) || s.canonical === 'LS-461');
const protoText = readFileSync(
  new URL('../docs/user/高保真/THIS_LIFE_生活预设471场景完整版_v01.html', import.meta.url),
  'utf8'
);
// Read source metadata as data; do not load DOM, execute the HTML or create application facts from examples.
const proto = JSON.parse(/window\.LIFE_CATALOG\s*=\s*(\[.*?\]);\s*<\/script>/s.exec(protoText)[1]);
const initial = (fields) =>
  Object.fromEntries(fields.filter((f) => f.initial !== undefined).map((f) => [f.key, f.initial]));
const ok = (reply) => {
  assert.equal(reply.code, 'OK', JSON.stringify(reply));
  return reply;
};
function rig() {
  let time = T,
    serial = 0,
    raw = JSON.stringify(storedLife(freshBook()));
  const repo = {
    load: () => decodeLifeState(raw),
    save: (s) => {
      raw = JSON.stringify(s);
    }
  };
  const runtime = { now: () => time, id: () => 'review-' + ++serial, roll: () => 0 };
  let app = new LifeApplication(repo, runtime);
  const run = (c) => app.runOwner(c),
    e = () => app.ownerLifeEngine();
  const view = (id) => enginePresetView(app.ownerView(), e(), id, time, run);
  const actions = (id) => {
    const v = view(id);
    return [...v.actions, ...v.rows.flatMap((r) => r.actions)];
  };
  const cmd = (id, action, fields, target) => ({
    op: 'act_on_engine_preset',
    enginePreset: { id, action, fields, target, revision: e().presets.find((p) => p.id === id).revision }
  });
  const act = (id, key, fields = {}, target) => {
    const a = actions(id).find((a) => a.id === key && (target === undefined || a.targetId === target));
    assert.ok(a, 'not offered: ' + key);
    return ok(run(cmd(id, key, { ...initial(a.fields), ...fields }, a.targetId)));
  };
  const installRequest = (id, presetId, fields, sourceSceneId, roomId = 'life') => ({
    op: 'install_engine_preset',
    enginePreset: {
      id, presetId, roomId, ...(sourceSceneId === undefined ? {} : { sourceSceneId }),
      title: sourceSceneId ? findScene471(sourceSceneId).name : presetId,
      utcOffsetMinutes: 0, fields: { ...initial(enginePreset(presetId).setup), ...fields }
    }
  });
  const install = (id, src, fields, roomId) =>
    ok(run(installRequest(id, route(findScene471(src)), fields, src, roomId)));
  // The repo is a serialized fixture, not a bypass in the install API. Seed actual legacy facts
  // using the classic form; apply only the historical origin tag to the saved format-2 record.
  const reopenHistorical = (edit) => {
    const disk = JSON.parse(raw);
    assert.equal(disk.format, 2);
    edit(disk);
    const historical = JSON.stringify(disk);
    raw = historical;
    app = new LifeApplication(repo, runtime);
    assert.equal(raw, historical, 'opening an old snapshot must not rewrite it');
    return historical;
  };
  return {
    run,
    e,
    act,
    actions,
    cmd,
    install,
    installRequest,
    reopenHistorical,
    view,
    raw: () => raw,
    restart: () => {
      app = new LifeApplication(repo, runtime);
    },
    tick: (t) => {
      time = t;
      ok(app.refreshLifeEngine());
    },
    alarms: () => projectEngineAlarms(app.ownerView(), e(), time),
    rules: () => app.ownerDelegations().rules,
    reject: (c) => {
      const before = raw;
      assert.notEqual(run(c).code, 'OK');
      assert.equal(raw, before);
    }
  };
}

test('inventory comes from the 52 shipped definitions; exact source provenance remains readable, not interchangeable', () => {
  assert.equal(old.length, 52);
  assert.equal(entries.length, 61); // 52 originals, eight additional alias entries, one MY-backed entry
  const known = new Set(SCENES_471.map(route));
  assert.equal(known.size, 454);
  for (const s of entries) {
    const historic = s.canonical === 'LS-461' ? 'MY-rotation' : s.canonical,
      dest = route(s);
    assert.equal(dest, keep.includes(s.canonical) ? historic : 'scene-' + s.canonical, s.id);
    assert.ok(matches(s, historic));
    assert.ok(matches(s, dest));
    assert.ok(accepts(dest, s.id));
    assert.equal(accepts(historic, s.id), dest === historic, 'write ' + s.id);
    assert.ok(restores(dest, s.id));
    assert.equal(restores(historic, s.id), !previouslyRevised.includes(s.canonical), 'read ' + s.id);
    assert.ok(restores(historic, undefined));
    assert.equal(restores(historic, 'LS-002'), false);
    assert.ok(accepts(historic, undefined));
    assert.equal(accepts(historic, 'LS-002'), false);
    assert.equal(definition(dest)?.id, dest.startsWith('scene-') ? s.canonical : undefined);
    if (s.id !== s.canonical) assert.equal(definition('scene-' + s.id), undefined);
  }
});

// Use real forms, supplying only the inputs a person would have to provide.
function input(s, x) {
  const d = JSON.parse(s.defaultsJson);
  if (keep.includes(s.canonical)) {
    switch (s.canonical) {
      case 'LS-108':
        return { at: at(10) };
      case 'LS-352':
        return { next: at(7) };
      case 'LS-354':
        return { end: at(90) };
      case 'LS-376':
        ok(
          x.run({
            op: 'define_life_subject',
            engineSubject: { id: 'keepsake', title: '藏品', revision: 0, group: 'inspection-object' }
          })
        );
        return { objects: 'keepsake' };
      default:
        return {};
    }
  }
  switch (s.kind) {
    case 'cycle':
    case 'check':
      return { gap: String(d.gap ?? 7) };
    case 'follow':
    case 'plan':
    case 'dual':
      return { object: '本人确认的对象' };
    case 'daily':
      return { slots: '09:00' };
    case 'checkpoint':
      return { drawer: 'creative' };
    case 'event':
      return d.anchorType === 'actual' ? {} : { anchor: at(10) };
    case 'asset':
      return { oldObject: '旧设备', newObject: '新设备' };
    case 'handoff':
      return { object: '本人持有', person: '接手人' };
    case 'contract':
      return { expiry: at(21), notice: at(7) };
    case 'bill':
      return {
        object: '实例账单',
        dueDay: '18',
        ...(d.statement ? { statementDay: '5' } : {}),
        ...(d.finite ? { count: '3' } : {})
      };
    case 'inventory':
      return { threshold: '1' };
    case 'mode':
      return {}; // returnMode has no install dates
    default:
      return {};
  }
}
for (const s of entries)
  test(`${s.id} ${s.name}：源默认、实际安装及重载`, () => {
    const original = proto.find((row) => row.id === s.id);
    assert.equal(original.canonical, s.canonical);
    const d = original.defaults ?? {};
    assert.deepEqual(JSON.parse(s.defaultsJson), d);
    const x = rig(),
      dest = route(s);
    if (dest === 'LS-071') {
      ok(
        x.run({
          op: 'create_life_preset',
          preset: { id: dest, sourceSceneId: s.id, version: 1, title: s.name, roomId: 'life', dueAt: T + DAY }
        })
      );
      x.restart();
      assert.equal(x.rules()[0].sourceSceneId, s.id);
      return;
    }
    const f = initial(enginePreset(dest).setup);
    if (dest === 'LS-108')
      assert.deepEqual(JSON.parse(f.items), d.items.map((item) => ({ label: item.name, hours: String(-24 * item.offset) })));
    if (dest === 'LS-166') assert.equal(Number(f.minutes), d.minutes);
    if (dest === 'LS-352') assert.equal(Number(f.days), d.gap);
    if (dest === 'LS-354') assert.deepEqual(f.leads.split('、').map(Number), d.leads);
    if (dest.startsWith('scene-')) {
      const keys =
        {
          timer: ['minutes'],
          shift: ['anchorMode', 'offset'],
          window: ['minMinutes'],
          cycle: ['gap'],
          check: ['gap'],
          follow: ['gap', 'mode', ...(d.trackAmount ? ['unit'] : [])],
          invite: ['gap', 'cool'],
          recall: ['gap', 'minAge', 'cool'],
          patrol: ['gap', ...(d.mode === 'expiry' ? ['lead'] : [])],
          report: ['gap', 'scope', 'window'],
          rotation: ['gap'],
          dual: ['unit', 'gap', 'delta', 'logic', 'fresh'],
          event: ['anchorType'],
          checkpoint: ['object'],
          inventory: ['object', 'unit', 'basis'],
          bill: ['unit'],
          handoff: ['gap'],
          contract: ['gap'],
          record: d.mode === 'text' ? [] : ['unit']
        }[s.kind] ?? [];
      for (const k of keys) assert.equal(f[k], d[k] == null ? undefined : String(d[k]), s.id + ' ' + k);
      if (s.kind === 'check') assert.equal(f.anchor, 'unknown');
      if (s.kind === 'inventory') {
        assert.equal(f.qty, undefined);
        assert.equal(f.threshold, undefined);
      }
      if (s.kind === 'daily') {
        assert.deepEqual(JSON.parse(f.slots), []);
        assert.equal(f.weekdays, d.weekdays.join(','));
      }
      if (s.kind === 'event')
        assert.deepEqual(
          f.items.split('\n'),
          d.items.map((i) => i.offset + ' | ' + i.name)
        );
      if (s.kind === 'plan') assert.deepEqual(f.items.split('\n'), d.items);
      if (s.kind === 'bill')
        for (const [key, enabled] of [
          ['members', d.shared],
          ['statementDay', d.statement],
          ['count', d.finite]
        ])
          assert.equal(
            enginePreset(dest).setup.some((f) => f.key === key),
            enabled,
            key
          );
    }
    x.install('i', s.id, input(s, x));
    const initialView = x.view('i');
    x.restart();
    const p = x.e().presets.find((p) => p.id === 'i');
    assert.equal(p.sourceSceneId, s.id);
    assert.equal(p.presetId, dest);
    assert.equal(x.view('i').headline, initialView.headline);
    assert.equal(x.e().obligations.filter((o) => o.settledMinor > 0).length, 0);
    if (dest === 'LS-034') {
      assert.equal(initial(x.actions('i').find((a) => a.id === 'weigh').fields).unit, 'kg');
      assert.equal(x.e().observations.filter((r) => r.observation.metric === 'mass').length, 0);
    }
    if (dest === 'LS-383') assert.ok(x.actions('i').some((a) => a.id === 'storagePlace'));
    if (s.kind === 'plan')
      for (const id of d.recommend)
        assert.ok(
          x.view('i').rows.some((r) => r.id === 'recommend:' + id),
          id
        );
  });

test('退款：未知不是零；结清须核实，停止询问和真实到账分开', () => {
  const x = rig();
  x.install('refund', 'LS-095', { object: '退货' });
  assert.equal(initial(enginePreset('scene-LS-095').setup).gap, '7');
  x.reject(x.cmd('refund', 'r471FollowDone', {}));
  x.act('refund', 'r471Part', { amount: '3.20' });
  x.reject(x.cmd('refund', 'r471FollowDone', {}));
  x.act('refund', 'r471FollowTotal', { amount: '12.00' });
  x.reject(x.cmd('refund', 'r471Part', { amount: '8.81' }));
  x.restart();
  x.act('refund', 'r471FollowStop');
  assert.match(x.view('refund').status, /未确认结清/);
  assert.match(x.view('refund').lines.join('\n'), /3\.2 \/ 12 CNY/);
});

test('信用卡和共同账单：认账、成员结算、向服务方付款及撤销是不同事实；按账期和实例隔离', () => {
  const x = rig(),
    args = { object: '月账单', dueDay: '5', statementDay: '25' };
  x.install('card', 'LS-313', args);
  x.install('house', 'LS-460', args);
  for (const id of ['card', 'house']) {
    const period = id + ':period0';
    x.act(id, 'e471BillVerify', { amount: '100', due: at(28) }, period);
    assert.equal(x.e().obligations.find((o) => o.id === period).settledMinor ?? 0, 0);
    assert.equal(x.e().obligations.find((o) => o.id === id + ':period1').amountMinor, undefined);
  }
  x.act('house', 'e471SharePay', { amount: '10' }, 'house:period0~1');
  x.restart();
  assert.equal(x.e().obligations.find((o) => o.id === 'house:period0').settledMinor ?? 0, 0);
  x.act('card', 'e471BillPay', { amount: '30.01' }, 'card:period0');
  x.reject(x.cmd('card', 'e471BillPay', { amount: '70', at: 'now' }, 'card:period0'));
  x.reject(x.cmd('house', 'e471BillPay', { amount: '1', at: 'now' }, 'card:period0'));
  x.act('card', 'e471BillPay', { amount: '69.99' }, 'card:period0');
  x.restart();
  assert.equal(x.e().obligations.find((o) => o.id === 'card:period0').settledMinor, 10000);
  x.act('card', 'e471BillUndo', {}, 'card:period0');
  assert.equal(x.e().obligations.find((o) => o.id === 'card:period0').settledMinor, 3001);
});

test('财务简报：即使两个房间同名，未选不汇总；显式选本房间后才出现未付余额', () => {
  const x = rig();
  for (const [id, room, total] of [
    ['mine', 'life', '26.50'],
    ['private', 'work', '9876.54']
  ]) {
    x.install(id, 'LS-313', { object: '同名账户', dueDay: '18', statementDay: '5' }, room);
    x.act(id, 'e471BillVerify', { amount: total, due: at(7) }, id + ':period0');
  }
  x.install('report', 'LS-334', {});
  const text = () =>
    JSON.stringify(x.view('report').lines) + JSON.stringify(x.view('report').rows.map((r) => [r.label, r.detail]));
  assert.doesNotMatch(text(), /9876\.54|26\.50/);
  x.reject(x.cmd('report', 'd471Sources', { sources: 'private' }));
  x.act('report', 'd471Sources', { sources: 'mine' });
  x.restart();
  assert.match(text(), /26\.50/);
  assert.doesNotMatch(text(), /9876\.54/);
});

test('部分恢复留下异常并从实际检查日重排；不靠消除问题来触发下一次', () => {
  const x = rig();
  x.install('restore', 'LS-368', { gap: '7', anchor: 'first', date: at(1) });
  x.tick(T + DAY);
  x.act('restore', 'r471Inspect', { result: '部分恢复' });
  x.restart();
  assert.match(x.view('restore').status, /待处理/);
  assert.ok(
    x
      .alarms()
      .some((a) => a.ruleId.startsWith('restore:') && Math.floor(a.at / DAY) === Math.floor((T + 8 * DAY) / DAY))
  );
  assert.ok(
    x.e().observations.some((r) => r.observation.metric === 'r471Inspect' && r.observation.memo === '部分恢复')
  );
});

test('来源相同仍可并存两个执行合同：旧检查、轮值及分摊实例不被翻译成新事实', () => {
  const x = rig();
  const historic = [
    ['historic', 'MY-rotation', 'LS-461', {
      name: '轮值', people: JSON.stringify(['甲', '乙'].map((name, i) => ({ id: String(i), name, days: '' }))),
      next: at(1), days: '7', mode: 'done'
    }],
    ['oldsplit', 'LS-325', 'LS-460', { people: '我:50、家人:50', currency: 'CNY' }],
    ['oldcheck', 'LS-368', 'LS-368', { days: '7', followAt: at(3) }]
  ];
  for (const [id, presetId, source, fields] of historic) {
    x.reject(x.installRequest(id, presetId, fields, source));
    ok(x.run(x.installRequest(id, presetId, fields)));
  }
  x.act('oldsplit', 'b3Split', { name: '已垫付', amount: '9.90', person: '我' });
  const historical = x.reopenHistorical((disk) => {
    for (const [id, presetId, source] of historic) {
      const p = disk.lifeEngine.presets.find((p) => p.id === id);
      assert.equal(p.presetId, presetId);
      assert.equal(p.sourceSceneId, undefined);
      p.sourceSceneId = source;
    }
  });
  for (const [id, presetId, source] of historic) {
    const p = x.e().presets.find((p) => p.id === id);
    assert.deepEqual([p.presetId, p.sourceSceneId], [presetId, source]);
  }
  assert.equal(x.raw(), historical);
  const wrong = JSON.parse(historical);
  wrong.lifeEngine.presets.find((p) => p.id === 'oldsplit').sourceSceneId = 'LS-461';
  assert.throws(() => decodeLifeState(JSON.stringify(wrong)));
  x.install('new', 'LS-461', { members: '甲,乙', first: at(1), gap: '7' });
  x.tick(T + DAY);
  x.act('historic', 'b3Turn', { person: '丙' });
  x.reject(x.cmd('new', 'a471TurnDone', { who: '丙', at: 'now' }));
  x.restart();
  assert.match(x.view('new').headline, /甲/);
  assert.match(x.view('historic').headline, /乙/);
  assert.equal(x.e().presets.find((p) => p.id === 'oldsplit').presetId, 'LS-325');
  assert.ok(x.e().obligations.some((o) => o.settledMinor === 990));
  assert.ok(x.actions('oldsplit').some((a) => a.id === 'b3Settle'));
  assert.ok(x.actions('oldcheck').some((a) => a.id === 'localRestore'));
  assert.ok(!x.actions('oldcheck').some((a) => a.id === 'r471Inspect'));
});

test('复盘和换机：计划日期、开始使用预设都不构成实际完成或角色替换', () => {
  const x = rig();
  x.install('review', 'LS-121', {});
  x.install('pc', 'LS-370', { oldObject: '原机', newObject: '候选', anchor: at(5) });
  assert.equal(
    x.actions('review').some((a) => a.id === 'e471ItemDone'),
    false
  );
  x.reject(x.cmd('review', 'e471EventAnchor', { anchor: at(1) }));
  x.act('review', 'e471EventAnchor', { anchor: at(0) });
  assert.equal(x.actions('review').filter((a) => a.id === 'e471ItemDone').length, 3);
  assert.equal(x.e().roles.find((r) => r.id === 'pc:role').subjectId, 'pc:old');
  x.reject(x.cmd('pc', 'e471Replace', { at: at(5) }));
  x.act('pc', 'e471Replace', { at: 'now' });
  x.restart();
  assert.equal(x.e().roles.find((r) => r.id === 'pc:role').subjectId, 'pc:new');
  assert.ok(x.e().subjects.some((s) => s.id === 'pc:old'));
});

test('旧卡账和退款的来源元数据重载：仍是 delegation，不从目录路由重建账款或待收事实', () => {
  const x = rig();
  for (const [id, extra] of [
    ['LS-313', { monthDay: 18, billDay: 5, utcOffsetMinutes: 0, advanceNotice: false }],
    ['LS-095', { intervalDays: 3, expectedMinor: 3216 }]
  ]) {
    const preset = { id, version: 1, title: id, roomId: 'life', dueAt: T + 10 * DAY, ...extra };
    x.reject({ op: 'create_life_preset', preset: { ...preset, sourceSceneId: id } });
    ok(x.run({ op: 'create_life_preset', preset }));
  }
  const before = x.reopenHistorical((disk) => {
    for (const rule of disk.delegations.rules) {
      assert.equal(rule.sourceSceneId, undefined);
      rule.sourceSceneId = rule.presetId;
    }
  });
  const wrong = JSON.parse(before);
  wrong.delegations.rules[0].sourceSceneId = 'LS-095';
  assert.throws(() => decodeLifeState(JSON.stringify(wrong)));
  assert.deepEqual(
    x.rules().map((r) => [r.presetId, r.sourceSceneId]),
    [
      ['LS-313', 'LS-313'],
      ['LS-095', 'LS-095']
    ]
  );
  assert.equal(x.e().presets?.length ?? 0, 0);
  assert.equal(x.raw(), before);
});
