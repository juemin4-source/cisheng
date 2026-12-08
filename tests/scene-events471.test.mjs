import test from 'node:test';
import assert from 'node:assert/strict';
import { lifePreset } from '../entry/src/main/ets/model/LifePresets.ts';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { enginePresetView } from '../entry/src/main/ets/model/EnginePresetView.ts';
import { enginePreset } from '../entry/src/main/ets/model/EnginePresetCatalog.ts';
import { SCENES_471, findScene471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471PresetId } from '../entry/src/main/ets/model/Scene471Routing.ts';
import { eventsSetup, eventsMaterializeBills } from '../entry/src/main/ets/model/SceneEvents471.ts';
import { projectEngineAlarms } from '../entry/src/main/ets/model/EnginePresetAlarms.ts';
const kinds = ['event', 'plan', 'expiry', 'contract', 'bill', 'dual', 'handoff', 'asset'];
const origin = Date.parse('2026-12-08T09:00:00+08:00'),
  day = 86400000,
  ts = (n) => String(origin + n * day),
  sc = (n) => findScene471('LS-' + n);
const initial = (fields) => Object.fromEntries(fields.filter((f) => f.initial !== undefined).map((f) => [f.key, f.initial]));
function inputs(s) {
  const d = JSON.parse(s.defaultsJson),
    f = initial(eventsSetup(s));
  switch (s.kind) {
    case 'event':
      if (d.anchorType !== 'actual') f.anchor = ts(7);
      break;
    case 'plan':
      f.object = '本次阶段';
      break;
    case 'expiry':
      f.expiry = ts(6);
      break;
    case 'contract':
      f.expiry = ts(30);
      f.notice = ts(14);
      break;
    case 'handoff':
      Object.assign(f, { object: '待转交物品', person: '对方' });
      break;
    case 'asset':
      Object.assign(f, { oldObject: '旧对象', newObject: '新对象' });
      break;
    case 'bill':
      Object.assign(f, { object: '账单', dueDay: '5' }, d.statement ? { statementDay: '25' } : {}, d.finite ? { count: '3' } : {});
      break;
    case 'dual':
      f.object = '自行车';
      break;
  }
  return f;
}
function rig() {
  let now = origin,
    id = 0,
    raw = JSON.stringify(storedLife(freshBook()));
  const repo = {
      load: () => decodeLifeState(raw),
      save: (v) => {
        raw = JSON.stringify(v);
      }
    },
    rt = { now: () => now, id: () => `uid-${++id}`, roll: () => 0 };
  let app = new LifeApplication(repo, rt);
  const run = (c) => app.runOwner(c),
    e = () => app.ownerLifeEngine(),
    book = () => app.ownerView(),
    view = (id = 'p') => enginePresetView(book(), e(), id, now, run, true, app.ownerDelegations()),
    ok = (c) => {
      const r = run(c);
      assert.equal(r.code, 'OK', JSON.stringify(c) + ' => ' + r.code);
      return r;
    };
  const install = (s, f = {}, id = 'p', roomId = 'life') =>
    ok({
      op: 'install_engine_preset',
      enginePreset: {
        id,
        roomId,
        sourceSceneId: s.id,
        presetId: scene471PresetId(s),
        title: s.name,
        utcOffsetMinutes: 480,
        fields: { ...inputs(s), ...f }
      }
    });
  const command = (a, fields = {}, target, id = 'p') => ({
    op: 'act_on_engine_preset',
    enginePreset: { id, revision: e().presets.find((i) => i.id === id).revision, action: 'e471' + a, fields, target }
  });
  return {
    run,
    e,
    book,
    view,
    ok,
    install,
    act: (...args) => ok(command(...args)),
    denied: (...args) => {
      const before = raw,
        r = run(command(...args));
      assert.notEqual(r.code, 'OK');
      assert.equal(raw, before, 'rejected command must not commit');
    },
    clock: (n) => {
      now = origin + n * day;
    },
    tick: (n) => {
      now = origin + n * day;
      assert.equal(app.refreshLifeEngine().code, 'OK');
    },
    reboot: () => {
      app = new LifeApplication(repo, rt);
    },
    alarms: () => projectEngineAlarms(book(), e(), now)
  };
}
const offered = (v) => v.actions.concat(v.rows.flatMap((r) => r.actions));
const live = SCENES_471.filter((s) => kinds.includes(s.kind));
for (const kind of kinds)
  test(`目录全覆盖 · ${kind}（含别名和保留专用入口）`, () => {
    const entries = live.filter((s) => s.kind === kind);
    assert.equal(entries.length, { event: 35, plan: 23, expiry: 28, contract: 3, bill: 18, dual: 4, handoff: 10, asset: 6 }[kind]);
    for (const s of entries) {
      const d = JSON.parse(s.defaultsJson),
        forms = eventsSetup(s),
        vals = initial(forms);
      assert.equal(new Set(forms.map((f) => f.key)).size, forms.length);
      if (kind === 'event') {
        assert.equal(vals.anchorType, d.anchorType);
        assert.deepEqual(
          vals.items.split('\n'),
          d.items.map((f) => `${f.offset} | ${f.name}`)
        );
      }
      if (kind === 'plan') assert.deepEqual(vals.items.split('\n'), d.items);
      if (kind === 'expiry') assert.deepEqual(vals.leads.split(',').map(Number), d.leads);
      if (kind === 'bill')
        for (const [k, on] of [
          ['count', d.finite],
          ['statementDay', d.statement],
          ['members', d.shared]
        ])
          assert.equal(
            forms.some((f) => f.key === k),
            on
          );
      const id = scene471PresetId(s);
      assert.ok(enginePreset(id) ?? lifePreset(id), s.id);
      if (!id.startsWith('scene-')) continue;
      const x = rig();
      x.install(s);
      x.reboot();
      const p = x.e().presets[0];
      assert.equal(p.sourceSceneId, s.id);
      assert.equal(p.presetId, 'scene-' + s.canonical);
      assert.ok(x.view().status);
      assert.ok(
        offered(x.view()).some((a) => a.id.startsWith('e471')),
        s.id
      );
      assert.ok(x.e().subjects.length);
    }
  });
test('实际事件不猜起点／未来，已确认事项不因改期改写；不同实例和旧轮次不可代答', () => {
  const x = rig();
  x.install(sc('120'));
  let row = x.view().rows[0];
  assert.equal(row.actions.length, 0);
  assert.equal(x.alarms().length, 0);
  x.denied('EventAnchor', { anchor: ts(1) });
  x.act('EventAnchor', { anchor: ts(-2) });
  x.denied('EventAnchor', { anchor: ts(-1) });
  x.denied('ItemDone', { at: ts(-3) }, row.id);
  x.act('ItemDone', { at: ts(-1), note: '已写在读书笔记' }, row.id);
  assert.match(x.view().rows[0].detail, /已写在读书笔记/);
  x.act('EventClose');
  x.denied('ItemUndo', {}, row.id);
  x.install(sc('045'), {}, 'q');
  const first = x.view('q').rows[0];
  x.denied('ItemDone', { at: 'now' }, row.id, 'q');
  x.act('ItemDone', { at: 'now' }, first.id, 'q');
  const before = x.e().subjects.find((i) => i.id === first.id);
  x.act('EventAnchor', { anchor: ts(15) }, undefined, 'q');
  assert.deepEqual(
    x.e().subjects.find((i) => i.id === first.id),
    before
  );
  x.act('ItemUndo', {}, first.id, 'q');
  assert.equal(x.e().subjects.find((i) => i.id === first.id).plannedAt, Number(ts(8)));
  x.act('EventCancel', {}, undefined, 'q');
  x.denied('ItemDone', { at: 'now' }, first.id, 'q');
});
test('年度轮次显式开启；闰日裁剪，旧轮实绩保留', () => {
  const x = rig();
  x.install(sc('054'), { anchor: String(Date.parse('2028-02-29T09:00:00+08:00')) });
  const rows = x.view().rows;
  for (const row of rows) x.act('ItemDone', { at: 'now' }, row.id);
  x.act('EventClose');
  x.act('EventNext');
  x.reboot();
  assert.equal(x.view().rows.length, 4);
  assert.match(x.view().lines.join(), /2029-02-28/);
  assert.match(x.view().rows[0].detail, /历史轮次.*实际完成/);
  x.denied('ItemUndo', {}, rows[0].id);
});
test('期限：只核实已到节点、关闭可撤销、续期不迁移旧节点', () => {
  const x = rig();
  x.install(sc('287'));
  const end = x.e().subjects.find((i) => i.group === 'p:terms').endAt;
  x.act('Seen');
  assert.equal(x.e().subjects.filter((i) => i.phase === 'seen').length, 2);
  assert.equal(x.e().subjects.find((i) => i.group === 'p:terms').endAt, end);
  x.denied('Seen');
  x.act('Close');
  assert.equal(x.alarms().length, 0);
  x.act('UndoClose');
  assert.equal(x.alarms().length, 1);
  x.tick(5);
  x.act('Seen');
  x.denied('Renew', { expiry: ts(-1) });
  x.act('Renew', { expiry: ts(70) });
  assert.match(x.view().rows[0].label, /历史期限/);
  assert.equal(x.alarms().length, 3);
  x.reboot();
  assert.equal(x.e().subjects.filter((i) => i.phase === 'seen').length, 3);
});
test('合同：倾向、通知、实际签约和实际结束互相独立', () => {
  const x = rig();
  x.install(sc('088'));
  x.act('IntendEnd');
  assert.match(x.view().status, /倾向结束/);
  assert.match(x.view().lines.join(), /尚无实际通知/);
  x.act('ContractWait');
  x.act('ContractNotice', { at: ts(-2) });
  x.denied('ContractRenew', { expiry: ts(30), notice: ts(31) });
  x.act('ContractRenew', { expiry: ts(365), notice: ts(330) });
  assert.match(x.view().rows[0].detail, /实际通知/);
  assert.match(x.view().status, /待确认/);
  assert.match(x.view().lines.join(), /尚无实际通知/);
  x.act('IntendRenew');
  x.act('ContractEnd', { at: 'now' });
  x.denied('ContractWait');
  assert.equal(x.alarms().length, 0);
});
test('两轨：未知基准不是零，陈旧读数不达标，AND/OR、延后与实绩重置', () => {
  const x = rig();
  x.install(sc('439'), { gap: '5', delta: '10', fresh: '2', logic: 'and' });
  x.tick(10);
  assert.match(x.view().status, /待核实/);
  assert.equal(x.e().cases.length, 0);
  x.act('ServiceDone', { at: 'now', amount: '100' });
  x.act('ReadMileage', { at: 'now', amount: '113' });
  assert.match(x.view().status, /尚未达到/);
  x.tick(15);
  assert.match(x.view().status, /待核实/);
  x.act('ReadMileage', { at: 'now', amount: '115' });
  assert.match(x.view().status, /达到保养条件/);
  x.denied('ReadMileage', { at: 'now', amount: '105' });
  x.act('ServiceDefer', { until: ts(16) });
  assert.match(x.view().status, /推迟/);
  x.tick(16);
  assert.match(x.view().status, /达到保养条件/);
  x.act('ServiceDone', { at: 'now', amount: '119' });
  assert.match(x.view().status, /尚未达到/);
  x.install(sc('295'), { last: ts(0), gap: '10' }, 'time');
  assert.match(x.view('time').status, /达到保养条件/);
  x.act('ServiceDone', { at: 'now' }, undefined, 'time');
  assert.match(x.view('time').status, /尚未达到/);
  x.install(sc('439'), { base: '4', reading: '5005', readDay: 'now' }, 'meter');
  assert.match(x.view('meter').status, /达到保养条件/);
  assert.equal(x.e().subjects.find((t) => t.id === 'meter:main').actualAt, undefined);
});
test('交接：报价不是付款，取消后实际归还，限定服务报价，保留补记时间与备注', () => {
  const x = rig();
  x.install(sc('385'));
  x.denied('ReturnHandoff', { at: 'now', amount: '20' });
  x.act('Send', { at: ts(-3) });
  x.act('Accept', { at: ts(-2), note: '门店签收' });
  x.denied('Quote', { at: ts(-3), amount: '2' });
  x.act('Quote', { at: ts(-1), amount: '12.45' });
  assert.equal(x.e().obligations.length, 0);
  x.act('Approve', { at: 'now' });
  x.act('CancelHandoff', { at: 'now' });
  assert.match(x.view().status, /仍需取回/);
  x.act('ReturnHandoff', { at: 'now', amount: '10.10' });
  const o = x.e().obligations[0];
  assert.equal(o.settledMinor, 1010);
  assert.equal(o.amountMinor, 1010);
  assert.match(
    x
      .view()
      .rows.map((r) => r.detail)
      .join(),
    /门店签收/
  );
  x.denied('ReturnHandoff', { at: 'now' });
  for (const [id, code] of [
    ['care', '458'],
    ['house', '451']
  ]) {
    x.install(sc(code), {}, id);
    for (const a of ['Send', 'Accept']) x.act(a, { at: 'now' }, undefined, id);
    x.denied('Quote', { at: 'now', amount: '0' }, undefined, id);
    x.act('Ready', { at: 'now' }, undefined, id);
    x.act('ReturnHandoff', { at: 'now' }, undefined, id);
    assert.match(x.view(id).lines.join(), /费用 未知/);
  }
});
test('账期：跨月出账、短月、未知金额、部分付款与补记撤销；真实义务只计一次', () => {
  const x = rig();
  x.install(sc('312'), { start: '2026-12', dueDay: '5', statementDay: '31', unit: 'USD', totalDefault: '100.00' });
  const first = x.view().rows[0].id,
    second = x.view().rows[1].id;
  assert.equal(x.e().obligations.length, 2);
  assert.equal(x.e().obligations[0].amountMinor, undefined);
  assert.match(x.view().rows[0].detail, /2026-12-31.*2027-01-05/);
  x.denied('BillPay', { amount: '1', at: 'now' }, first);
  x.denied('BillVerify', { amount: '1.005', due: 'now' }, first);
  x.act('BillVerify', { amount: '123.45', due: ts(1) }, first);
  x.act('BillPay', { amount: '23.45', at: 'now' }, first);
  x.act('BillPay', { amount: '1.10', at: ts(-2) }, first);
  x.denied('BillVerify', { amount: '24.54', due: 'now' }, first);
  x.denied('BillPay', { amount: '100', at: 'now' }, first);
  x.act('BillUndo', {}, first);
  const query = () =>
    x.ok({ op: 'query_life_engine', engineQuery: { kind: 'finances', from: origin, to: origin + 3 * day } }).engineReport;
  assert.deepEqual(query().currencies, [{ currency: 'USD', dueMinor: 10000, incomingMinor: 0 }]);
  assert.equal(x.e().obligations.find((o) => o.id === second).amountMinor, undefined);
  x.act('BillPay', { amount: '100', at: 'now' }, first);
  assert.equal(query().currencies[0]?.dueMinor ?? 0, 0);
  x.denied('BillPay', { amount: '0.01', at: 'now' }, first);
  x.reboot();
  x.act('BillUndo', {}, first);
  assert.equal(query().currencies[0].dueMinor, 10000);
  x.clock(65);
  assert.match(x.view().rows[2].detail, /2027-02-28.*2027-03-05/);
  let e = x.e();
  assert.equal(eventsMaterializeBills(e, x.book(), origin + 65 * day), true);
  assert.equal(eventsMaterializeBills(e, x.book(), origin + 65 * day), false);
  assert.equal(e.obligations.length, 4);
  assert.equal(e.obligations[0].settledMinor, 2345);
  x.install(sc('315'), { start: '2026-12', count: '2', dueDay: '31' }, 'finite');
  assert.equal(x.view('finite').rows.length, 2);
  x.clock(300);
  assert.equal(x.view('finite').rows.length, 2);
});
test('LS-325/460 核实共享账期不制造付款；重开经典垫付账仍走原结算', () => {
  const x = rig();
  x.ok({ op: 'install_engine_preset', enginePreset: {
    id: 'old', presetId: 'LS-325', title: '旧垫付', roomId: 'life', utcOffsetMinutes: 480,
    fields: { people: '甲:50、乙:50', currency: 'CNY' }
  } });
  x.ok({ op: 'act_on_engine_preset', enginePreset: {
    id: 'old', revision: 0, action: 'b3Split', fields: { name: '已垫付', person: '甲', amount: '9.90', at: 'now' }
  } });
  x.reboot();
  const old = x.e().obligations.find((o) => o.settledMinor === 990).id;
  for (const n of ['325', '460']) {
    const s = sc(n);
    assert.equal(scene471PresetId(s), 'scene-LS-325');
    x.install(s, { members: '甲:50、乙:50' }, n);
    const row = x.view(n).rows[0].id;
    const amountPaid = () => x.e().obligations.find((o) => o.id === row).settledMinor;
    const act = (name, target, fields) => {
      assert.ok(offered(x.view(n)).some((a) => a.id === 'e471' + name && a.targetId === target));
      x.act(name, fields, target, n);
    };
    act('BillVerify', row, { amount: '0.05', due: 'now' });
    assert.equal(amountPaid(), undefined);
    assert.match(x.view(n).rows[1].detail, /0\.03 /);
    act('SharePay', row + '~0', { amount: '0.03', at: 'now' });
    assert.equal(amountPaid(), undefined);
    x.denied('BillVerify', { amount: '1', due: 'now' }, row, n);
    act('BillPay', row, { amount: '0.05', at: 'now' });
    act('SharePay', row + '~1', { amount: '0.02', at: 'now' });
    act('ShareUndo', row + '~0', { amount: '0.01', at: 'now' });
    x.reboot();
    assert.equal(amountPaid(), 5);
    assert.match(x.view(n).rows[1].detail, /0\.02 \/ 0\.03/);
    assert.equal(x.e().presets.find((p) => p.id === n).sourceSceneId, s.id);
  }
  const settle = offered(x.view('old')).find((a) => a.id === 'b3Settle');
  assert.ok(settle);
  x.ok({ op: 'act_on_engine_preset', enginePreset: {
    id: 'old', revision: 1, action: settle.id, target: settle.targetId, fields: { at: 'now' }
  } });
  assert.equal(x.e().obligations.find((o) => o.id === old).settledMinor, 990);
  assert.ok(!offered(x.view('old')).some((a) => a.id === 'b3Settle'));
});
test('方案不自动启用；只引用同房间推荐实例，结束不能跳项；旧提醒经复核暂停可恢复', () => {
  const x = rig();
  x.install(sc('287'), {}, 'unrelated');
  x.install(sc('439'), {}, 'meter');
  x.install(sc('439'), {}, 'away', 'work');
  x.install(sc('411'), { retire: 'meter' });
  assert.equal(x.e().presets.length, 4);
  x.denied('PlanLink', {}, 'unrelated');
  x.denied('PlanLink', {}, 'away');
  x.denied('PlanFinish', { at: 'now' });
  for (const row of x.view().rows.filter((r) => r.actions.some((a) => a.id === 'e471ItemDone')))
    x.act('ItemDone', { at: 'now' }, row.id);
  x.denied('PlanFinish', { at: ts(-1) });
  x.ok({
    op: 'record_life_obligation',
    engineObligation: { id: 'still-owed', subjectId: 'meter:main', currency: 'CNY', dueAt: origin, direction: 'out' }
  });
  x.denied('PlanFinish', { at: 'now' });
  x.ok({ op: 'cancel_life_obligation', targetId: 'still-owed' });
  x.act('PlanFinish', { at: 'now' });
  assert.match(x.view('meter').status, /已暂停/);
  const meter = x.e().presets.find((p) => p.id === 'meter');
  assert.equal(meter.stoppedAt, undefined);
  x.ok({
    op: 'act_on_engine_preset',
    enginePreset: { id: 'meter', revision: meter.revision, action: 'scene471Resume', fields: {} }
  });
  x.reboot();
  assert.ok(x.view('meter').active);
  x.install(sc('312'), {}, 'card');
  x.install(sc('402'), {}, 'lifeplan');
  const before = x.e().obligations;
  x.act('PlanLink', {}, 'card', 'lifeplan');
  x.denied('PlanLink', {}, 'card', 'lifeplan');
  x.act('PlanUnlink', {}, 'card', 'lifeplan');
  assert.deepEqual(x.e().obligations, before);
});
test('替换：实际确认前不换角色；核实范围，不接管其他实例、期限或财务义务', () => {
  const x = rig();
  x.install(sc('287'), {}, 'keep');
  x.install(sc('439'), {}, 'oldmaint');
  x.install(sc('439'), {}, 'away', 'work');
  const install = (retire) => ({
    op: 'install_engine_preset',
    enginePreset: { id: 'p', roomId: 'life', title: '手机', presetId: 'scene-LS-371', fields: { ...inputs(sc('371')), retire } }
  });
  for (const id of ['missing', 'keep', 'away']) assert.notEqual(x.run(install(id)).code, 'OK');
  x.ok(install('oldmaint'));
  assert.equal(x.e().roles[0].subjectId, 'p:old');
  x.denied('Replace', { at: ts(1) });
  x.act('Replace', { at: ts(-1) });
  x.reboot();
  assert.equal(x.e().roles[0].subjectId, 'p:new');
  assert.deepEqual(x.e().replacements[0].inherit, []);
  assert.equal(x.e().subjects.find((i) => i.id === 'p:old').archived, true);
  assert.equal(x.e().subjects.find((i) => i.id === 'p:new').actualAt, Number(ts(-1)));
  assert.ok(x.view('keep').active);
  assert.match(x.view('oldmaint').status, /已暂停/);
  x.denied('Replace', { at: 'now' });
});
test('篡改字段、跨类型动作、目标、旧版本均不能写入', () => {
  const x = rig();
  x.install(sc('088'));
  const before = x.e();
  x.denied('ContractNotice', { at: 'now', performer: 'fake' });
  x.denied('Quote', { at: 'now', amount: '10' });
  x.denied('ContractEnd', { at: 'now' }, 'not-my-subject');
  assert.deepEqual(x.e(), before);
  x.act('IntendRenew');
  assert.equal(
    x.run({ op: 'act_on_engine_preset', enginePreset: { id: 'p', revision: 0, action: 'e471ContractEnd', fields: { at: 'now' } } })
      .code,
    'CONFLICT'
  );
});
test('传统账单可被方案引用；不复制委托或金额，拒绝重复、跨聊天和非推荐委托', () => {
  const x = rig();
  x.install(sc('402'));
  const make = (roomId) =>
    x.ok({
      op: 'create_life_preset',
      preset: {
        id: 'LS-313',
        version: 1,
        title: '信用卡',
        roomId,
        dueAt: Number(ts(1)),
        monthDay: 9,
        utcOffsetMinutes: 480,
        advanceNotice: false
      }
    }).entityId;
  const bill = make('life'),
    other = make('work');
  const option=x.view().actions.find(a=>a.id==='e471PlanRuleLink').fields[0];
  assert.equal(option.kind,'choice');assert.deepEqual(option.options,[{id:bill,label:'信用卡'}]);
  assert.ok(x.view().rows.every(r=>!r.id.startsWith('recommend:')||r.sourceId.endsWith('|life|'+r.id.slice(10))));
  x.denied('PlanRuleLink', { rule: other });
  x.act('PlanRuleLink', { rule: bill });
  x.denied('PlanRuleLink', { rule: bill });
  x.reboot();
  assert.ok(x.view().rows.some((r) => r.id === 'rule:' + bill));
  assert.equal(x.e().obligations.length, 0);
  x.act('PlanRuleUnlink', {}, 'rule:' + bill);
  assert.ok(!x.view().rows.some((r) => r.id === 'rule:' + bill));
});
test('无效配置不会创建部分对象或义务', () => {
  for (const [code, invalid] of [
    ['045', { items: '4.5 | 事项' }],
    ['045', { anchorType: 'actual', anchor: ts(2) }],
    ['287', { leads: '1,-3' }],
    ['088', { notice: ts(31) }],
    ['315', { dueDay: '32' }],
    ['315', { count: '601' }],
    ['312', { unit: '???' }],
    ['439', { gap: '', delta: '' }],
    ['439', { reading: '1' }],
    ['385', { currency: '钱' }],
    ['392', { items: 'a\n \nb' }],
    ['371', { oldObject: '' }]
  ]) {
    const x = rig(),
      scene = sc(code);
    assert.notEqual(
      x.run({
        op: 'install_engine_preset',
        enginePreset: {
          id: 'p',
          roomId: 'life',
          title: scene.name,
          presetId: scene471PresetId(scene),
          fields: { ...inputs(scene), ...invalid }
        }
      }).code,
      'OK',
      code
    );
    assert.equal(x.e().subjects.length, 0);
    assert.equal(x.e().obligations.length, 0);
  }
});
test('双轨延后只有一次按约唤醒，不按原到期时间通知；提前保养可撤掉延后节点', () => {
  const x = rig();
  x.install(sc('295'), { last: 'now', gap: '5' });
  x.act('ServiceDefer', { until: ts(10) });
  assert.deepEqual(
    x.alarms().map((r) => r.at),
    [Number(ts(10))]
  );
  x.tick(6);
  assert.equal(x.e().cases.filter((c) => c.status === 'open').length, 0);
  x.act('ServiceDone', { at: 'now' });
  assert.deepEqual(
    x.alarms().map((r) => r.at),
    [Number(ts(11))]
  );
});

test('远期账单有首次日历唤醒；不提前编造账款，开始后补齐且不重复', () => {
  const x = rig();
  x.install(sc('315'), { start: '2027-05', count: '2' });
  assert.equal(x.e().obligations.length, 0);
  assert.equal(x.alarms().length, 1);
  const e = x.e(),
    when = Date.parse('2027-04-01T09:00:00+08:00');
  assert.equal(x.alarms()[0].at, when);
  assert.equal(eventsMaterializeBills(e, x.book(), when), true);
  assert.equal(eventsMaterializeBills(e, x.book(), when), false);
  assert.equal(e.obligations.length, 1);
  assert.equal(e.obligations[0].amountMinor, undefined);
});
