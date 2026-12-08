// Contracts for the routed catalog. All setup and business writes go through runOwner.
import assert from 'node:assert/strict';
import { engineSuppressedAt } from '../../entry/src/main/ets/model/LifeEngine.ts';
import { T, DAY, MIN, t } from './book.mjs';

export function configureScene(x) {
  const { s, d, install } = x;
  let f = {};
  switch (s.kind) {
    case 'cycle':
    case 'check':
      f = { gap: '4', anchor: 'unknown' };
      break;
    case 'invite':
      f = { gap: '4' };
      break;
    case 'daily':
      f = { slots: '08:57', weekdays: '2', start: t(0) };
      break;
    case 'once':
      f = { at: t(1) };
      break;
    case 'follow':
      f = { object: s.name, mode: 'ask', ...(d.trackAmount ? { total: '5' } : {}) };
      break;
    case 'inventory':
      if (!d.observeOnly) f.threshold = '2';
      break;
    case 'checkpoint':
      f.drawer = 'creative';
      break;
    case 'recall': {
      x.set(T - 90 * DAY);
      if (['LS-066', 'LS-463'].includes(s.id)) {
        install('scene-LS-443', {}, 'source');
        x.originalId = x.run({
          op: 'send_photo',
          roomId: 'life',
          targetId: 'user-photo',
          text: d.sourceLabel + ' · 原件'
        }).entityId;
      } else if (s.id === 'LS-153') {
        install('scene-LS-129', { drawer: 'creative' }, 'source');
        x.originalId = session(x, 'source', d.sourceLabel + ' · 原件');
      } else install('scene-LS-142', {}, 'source');
      x.set(T);
      f.sources = 'source';
      break;
    }
    case 'report': {
      if (d.mode === 'duration') install('scene-LS-129', { drawer: 'creative' }, 'source');
      else if (s.id === 'LS-144') install('scene-LS-083', { to: 'now' }, 'source');
      else if (s.id === 'LS-145')
        install('LS-083', { next: t(1), days: '3', buffer: '0', window: '7' }, 'source');
      else if (s.id === 'LS-146') install('MY-deadline', { end: t(3), advance: '1' }, 'source');
      else if (d.mode === 'waiting')
        install('MY-waiting', { contact: '登记人', followAt: t(1), days: '3' }, 'source');
      else if (s.id === 'LS-338')
        install(
          'scene-LS-104',
          { object: '待退押金', mode: 'deadline', dueDate: t(1), total: '50', unit: 'USD' },
          'source'
        );
      else if (d.mode === 'finance')
        install(
          'MY-bill',
          { name: '账单原件', next: t(1), dueDay: '9', currency: 'CNY', amount: '80' },
          'source'
        );
      else install('scene-LS-142', {}, 'source');
      f.sources = 'source';
      if (x.options.catalogScope && ['LS-338', 'LS-339'].includes(s.id)) f.scope = d.scope;
      break;
    }
    case 'event':
      if (d.anchorType !== 'actual') f.anchor = t(7);
      break;
    case 'plan':
      f.object = s.name;
      break;
    case 'expiry':
      f.expiry = t(1);
      break;
    case 'contract':
      f = { expiry: t(30), notice: t(14) };
      break;
    case 'handoff':
      f = { object: s.name, person: '接手人' };
      break;
    case 'asset':
      f = { oldObject: '原设备', newObject: '替用设备' };
      break;
    case 'bill':
      f = {
        object: s.name,
        dueDay: '5',
        ...(d.statement ? { statementDay: '25' } : {}),
        ...(d.finite ? { count: '3' } : {})
      };
      break;
    case 'dual':
      f = { object: s.name };
      break;
    case 'timer':
      f.minutes = '13';
      break;
    case 'shift':
      f = { sequence: '白班', start: t(1) };
      break;
    case 'rotation':
      f = { members: '甲,乙', first: t(1), gap: '7' };
      break;
    case 'window':
      f = { to: 'now', open: '10:00', close: '12:00' };
      break;
    case 'mode':
      install('scene-LS-080', {}, 'base');
      if (d.returnMode) {
        install('scene-LS-415', { policies: 'base:shiftNotice/mute', end: t(2) }, 'trip');
        x.act('a471ModeEnable', {}, undefined, 'trip');
      } else f = { policies: 'base:shiftNotice/mute', end: t(2) };
      break;
    case 'system':
      f.gap = '1';
      if (d.code < 429 || d.code === 432) install('scene-LS-080', {}, 'original', '提醒原件');
      if (d.code === 432) install('scene-LS-080', {}, 'copy', '提醒原件');
      if (d.code === 426) x.act('scene471Pause', {}, undefined, 'original');
      break;
    case 'record':
    case 'belongings':
    case 'photo':
    case 'patrol':
      break;
    default:
      throw Error(`No fixture for ${s.kind}`);
  }
  install(x.route, f);
}
function session(x, id, point = '完成线稿') {
  x.act('d471WorkStart', {}, undefined, id);
  const sid = x.book().clock.id;
  x.set(x.now() + 17 * MIN);
  x.act('d471WorkEnd', { point }, sid, id);
  return x.book().traces.at(-1).id;
}
function report(x) {
  const { s, d, act, view, has, eq } = x;
  let expected;
  if (d.mode === 'duration') {
    session(x, 'source');
    expected = '17.00 分钟';
  } else if (d.mode === 'waiting') expected = '等待跟进';
  else if (s.id === 'LS-144') {
    act('a471Busy', { name: '交接会议', start: String(T + 60 * MIN), end: String(T + 90 * MIN) }, undefined, 'source');
    expected = '交接会议 · 2026-12-08 10:00 – 2026-12-08 10:30';
    eq('当日已选日程', view().rows.filter((r) => r.id.startsWith('summary:')).map((r) => r.detail), [expected]);
  } else if (s.id === 'LS-145') {
    act(
      'b3Appointment',
      { name: '项目例会', start: t(1), end: String(T + DAY + 30 * MIN) },
      undefined,
      'source'
    );
    expected = '项目例会 · 2026-12-09 09:00 – 2026-12-09 09:30';
  } else if (s.id === 'LS-146') expected = '2026-12-11 09:00 · 已登记安排';
  else if (d.mode === 'finance') {
    if (['LS-338', 'LS-339'].includes(s.id)) {
      const historical = x.options.catalogScope;
      eq(historical ? '显式切回原型方向' : '新建表单默认方向', x.p().sceneConfig.scope, historical ? 'past' : 'future');
      if (s.id === 'LS-338') {
        act('r471Part', { amount: '12.58' }, undefined, 'source');
        expected = historical ? 'USD · 已收：12.58' : 'USD · 待收：37.42';
      } else {
        act('b3Due', { amount: '42.58', at: 'now' }, 'source:period:0', 'source');
        expected = historical ? 'CNY · 已付：42.58' : 'CNY · 待付：37.42';
      }
    } else {
      act('b3Due', { amount: '12.34', at: 'now' }, 'source:period:0', 'source');
      expected = d.scope === 'future' ? '待付：67.66' : '已付：12.34';
    }
  } else {
    act('d471Record', { value: '实际完成' }, undefined, 'source');
    expected = '1 条实际记录';
  }
  act('d471ReportSave');
  const saved = view().rows.filter((r) => r.label.startsWith('保存的简报'));
  eq('保存期数', saved.length, 1);
  const lines = x
    .facts('d471Summary')
    .map((o) => JSON.parse(o.memo))
    .filter((l) => l.report === saved[0].id && l.source === 'source');
  has('所选原实例的本期汇总', lines.map((l) => l.detail).join(' / '), expected);
  has('冻结的来源明细', saved[0].detail, expected);
}
function maintenance(x) {
  const { d, act, eq, e, view, facts } = x,
    code = d.code;
  if ([425, 427, 428].includes(code)) x.tick(T + 2 * DAY);
  if (code === 428) x.run({ op: 'set_life_policy_enabled', targetId: 'original:shiftNotice', done: false });
  if ([429, 430, 431].includes(code)) {
    act('a471External', { result: 'issue', note: '本人核实：' + x.s.name });
    eq(
      '人工结果',
      facts('a471_external').map((o) => [o.outcome, o.memo]),
      [['issue', '本人核实：' + x.s.name]]
    );
  }
  if (code === 426) {
    act('a471ScheduleResume', { at: t(1) }, 'original');
    eq('原实例计划恢复时刻', e().subjects.find((y) => y.id === 'p:resume:original')?.plannedAt, T + DAY);
  }
  if (code === 432) {
    act('a471Merge', { keep: 'original' }, 'copy');
    x.has('归并关系', facts('a471_maintenance')[0]?.memo, '归并 copy → original');
    eq('保留项暂停数', x.p('original').pauses?.length ?? 0, 0);
  }
  const diagnostic = {
    424: '条启用规则',
    425: '当前有未处理事项',
    426: '计划',
    427: '最近可见记录',
    428: '对应提醒规则已停用'
  }[code];
  if (diagnostic) x.has('原实例核对', view().rows.find((r) => r.id === 'original')?.detail, diagnostic);
  act('a471Review', { note: '人工复核' });
  const memo = JSON.parse(facts('a471_review').at(-1).memo);
  if (diagnostic) eq('快照样本', memo.sample, ['original']);
  if (code >= 429 && code <= 431) eq('快照中的人工结果', memo.external, 'issue');
  eq('下次核对时刻', x.main().plannedAt, x.now() + DAY);
}
export function exerciseScene(x) {
  const { s, d, act, view, eq, has, facts, e, text } = x,
    sub = (id) => e().subjects.find((y) => y.id === id);
  switch (s.kind) {
    case 'cycle':
    case 'check':
    case 'invite': {
      const key = { cycle: 'r471Complete', check: 'r471Inspect', invite: 'r471InviteActual' }[s.kind],
        f = { date: t(-1) };
      if (s.kind !== 'invite') f.who = 'helper';
      if (s.kind === 'check') f.result = d.results[0];
      act(key, f);
      const o = facts(key)[0];
      eq('实际发生时刻', o?.at, T - DAY);
      if (f.result) eq('核实结果', o.memo, f.result);
      if (f.who) eq('执行人', o.performerId, 'helper');
      eq('按实绩推算下次', x.main().plannedAt, T + 3 * DAY);
      break;
    }
    case 'daily': {
      const id = act('r471ConfirmSlot', { who: 'helper' });
      eq(
        '本时段结案',
        e().cases.find(
          (y) => y.completionId === facts('r471ConfirmSlot', null)[0]?.id && id.startsWith(y.subjectId + ':')
        )?.status,
        'completed'
      );
      eq(
        '本次确认人',
        facts('r471ConfirmSlot', null).map((y) => y.performerId),
        ['helper']
      );
      break;
    }
    case 'once':
      x.tick(T + DAY);
      act('r471OnceDone');
      eq('实绩时刻', facts('r471OnceDone')[0]?.at, T + DAY);
      eq('结案状态', view().status, '已完成');
      break;
    case 'follow':
      if (d.trackAmount) {
        act('r471Part', { amount: '2' });
        eq('实收付或归还数量', facts('r471Part')[0]?.value, 2);
        has('已确认/总量', text(), '2 / 5');
      } else {
        act('r471FollowDone');
        eq(
          '实际结果',
          facts('r471FollowDone').map((o) => [o.outcome, o.at]),
          [['confirmed', T]]
        );
      }
      break;
    case 'inventory':
      act('d471Set', { amount: '7' });
      eq(
        '本次实盘',
        facts('d471Set', null).map((o) => [o.at, o.value]),
        [[T, 7]]
      );
      has('实盘余额', text(), '7 ' + d.unit);
      break;
    case 'record': {
      const value = d.mode === 'text' ? '手记实况' : d.mode === 'bp' ? '120/80' : '37';
      act('d471Record', { value, note: '实测备注' });
      eq('原记录读数', view().rows[0].label, value + (d.unit ? ' ' + d.unit : ''));
      has('备注', view().rows[0].detail, '实测备注');
      break;
    }
    case 'checkpoint': {
      const trace = session(x, 'p');
      eq('关联原时迹', facts('d471Session')[0]?.traceId, trace);
      has('累计实际时长', text(), '17.00 分钟');
      break;
    }
    case 'belongings':
    case 'patrol': {
      const thing = s.kind === 'belongings',
        name = '实物-' + s.id;
      act('d471ItemAdd', {
        name,
        ...(thing
          ? { place: '第二层' }
          : d.mode === 'stock'
            ? { qty: '3', unit: '件' }
            : d.mode === 'expiry'
              ? { expiry: t(2) }
              : {})
      });
      const id = view().rows.find((r) => r.label === name).id,
        result = thing ? '找到' : '需处理';
      act('d471ItemResult', { result }, id);
      eq('原条目核实结果', JSON.parse(facts('d471Item', id).at(-1).memo).result, result);
      if (thing) has('原位置', view().rows.find((r) => r.id === id).detail, '第二层');
      else {
        act('d471FinishRound');
        has('轮次实绩', view().rows.at(-1).detail, result);
      }
      break;
    }
    case 'photo': {
      const id = x.run({ op: 'send_photo', roomId: 'life', targetId: 'user-photo', text: '原照片' }).entityId;
      act('d471Photo', { photo: id, note: '纪念照' });
      eq(
        '链接的原照片',
        view().rows.map((r) => [r.noteId, r.label]),
        [[id, '纪念照']]
      );
      break;
    }
    case 'recall': {
      const age = t(-90),
        v = d.sourceLabel + ' · 原件';
      let original;
      if (['LS-066', 'LS-463'].includes(s.id)) {
        const pic = x.originalId;
        act('d471Photo', { photo: pic, at: age, note: v }, undefined, 'source');
        original = 'photo:' + pic;
      } else if (s.id === 'LS-153') original = 'trace:' + x.originalId;
      else {
        act('d471Record', { value: v, at: age }, undefined, 'source');
        original = x.facts('d471Reading', 'source:main')[0].id;
      }
      act('d471RecallShow');
      eq(
        '翻出的原件',
        view().rows.map((r) => r.id),
        [original]
      );
      has('原内容', view().rows[0].detail, v);
      break;
    }
    case 'report':
      report(x);
      break;
    case 'event':
    case 'plan': {
      if (d.anchorType === 'actual') act('e471EventAnchor', { anchor: t(-1) });
      const id = act('e471ItemDone', { at: 'now', note: '已逐项确认' });
      eq(
        '事项及实绩',
        [sub(id).title, sub(id).phase, sub(id).actualAt],
        [s.kind === 'event' ? d.items[0].name : d.items[0], 'done', T]
      );
      break;
    }
    case 'expiry': {
      x.tick(T + DAY);
      const pending = e()
        .subjects.filter((y) => y.phase === 'pending' && y.plannedAt <= x.now())
        .map((y) => y.id);
      assert.ok(pending.length);
      act('e471Seen');
      eq(
        '到期节点实核时间',
        pending.map((id) => sub(id).actualAt),
        pending.map(() => T + DAY)
      );
      break;
    }
    case 'contract':
      act('e471ContractNotice', { at: t(-1) });
      eq(
        '实际通知时间',
        facts('actual_notice', null).map((o) => o.at),
        [T - DAY]
      );
      break;
    case 'bill': {
      const id = act('e471BillVerify', { amount: '20.83', due: t(0) });
      act('e471BillPay', { amount: '3.42', at: 'now' }, id);
      const o = e().obligations.find((y) => y.id === id || y.subjectId === id);
      eq('本期应付/已付（分）', [o.amountMinor, o.settledMinor], [2083, 342]);
      break;
    }
    case 'dual':
      act('e471ServiceDone', { at: t(-1), ...(d.delta ? { amount: '5250' } : {}) });
      eq('实际保养原点', x.main().actualAt, T - DAY);
      if (d.delta) eq('保养里程原点', facts('service_base').at(-1).value, 5250);
      break;
    case 'handoff':
      act('e471Send', { at: t(-2) });
      act('e471Accept', { at: t(-1), note: '接手人已签收' });
      has('签收明细', text(), '接手人已签收');
      break;
    case 'asset':
      act('e471Replace', { at: t(-1) });
      eq(
        '角色更替',
        e().roles.map((y) => y.subjectId),
        ['p:new']
      );
      eq('新对象接任时刻', sub('p:new').actualAt, T - DAY);
      break;
    case 'timer':
      act('a471Start');
      {
        const id = x.book().clock.id;
        eq('倒计时长毫秒', x.book().clock.countdownMs, 13 * MIN);
        x.set(T + 4 * MIN);
        act('a471EndTimer', {}, id);
        eq(
          '原计时实际跨度',
          x.book().traces.map((tr) => tr.spans.map((sp) => sp.to - sp.from)),
          [[4 * MIN]]
        );
      }
      break;
    case 'shift': {
      const id = act('a471Override', { type: '夜班' });
      eq(
        '单日跨午夜班段',
        [sub(id).startAt, sub(id).endAt],
        [T + DAY + 13 * 60 * MIN, T + DAY + 21 * 60 * MIN]
      );
      break;
    }
    case 'rotation': {
      x.tick(T + DAY);
      x.rejectCommand({ op: 'act_on_engine_preset', enginePreset: {
        id: 'p', action: 'a471TurnDone', revision: x.p().revision, fields: { who: '丙', at: 'now' }
      } }, 'INVALID_ARGUMENT', '非成员丙不能登记轮值');
      act('a471TurnDone', { who: '乙', at: 'now' });
      const [receipt] = facts('a471_turn');
      eq('本轮预定与实际执行人', view().rows.find((r) => r.id === receipt.id)?.label, '预定 甲 → 实际 乙');
      eq('轮值实绩时刻', receipt.at, T + DAY);
      eq('下轮责任人与时刻', [view().headline, x.main().plannedAt], ['本轮轮到 乙', T + 8 * DAY]);
      break;
    }
    case 'window': {
      if (d.mode === 'conflict') {
        const times = [['交接', T + 60 * MIN, T + 120 * MIN], ['面谈', T + 90 * MIN, T + 150 * MIN]];
        for (const [name, start, end] of times) act('a471Busy', { name, start: String(start), end: String(end) });
        const collisions = () => view().rows.filter((r) => r.actions.some((a) => a.id === 'a471AllowOverlap'));
        eq('冲突双方及重叠时段', collisions().map((r) => [r.label, r.detail]),
          [['交接 × 面谈', '2026-12-08 10:30 — 2026-12-08 11:00']]);
        const token = collisions()[0].id;
        act('a471AllowOverlap', {}, token);
        eq('确认绑定该冲突', facts('a471_overlap').map((o) => o.memo), [token]);
        eq('未确认的冲突数', collisions().length, 0);
        eq('两份原安排仍保留', e().subjects.filter((y) => y.group === 'p:busy' && !y.archived)
          .map((y) => [y.title, y.startAt, y.endAt]), times);
        break;
      }
      act('a471Reserve', { name: '实际预留' });
      const r = e().subjects.find((y) => y.title === '实际预留');
      eq('实际占用起止', [r?.startAt, r?.endAt], [T + 60 * MIN, T + 180 * MIN]);
      break;
    }
    case 'mode': {
      const muted = () =>
        engineSuppressedAt(
          e(),
          e().policies.find((y) => y.id === 'base:shiftNotice'),
          x.now()
        );
      assert.equal(muted(), d.returnMode);
      x.set(T + MIN);
      if (d.returnMode) act('a471Return', {}, 'trip');
      else act('a471ModeEnable');
      eq('原排班规则被静默', muted(), !d.returnMode);
      break;
    }
    case 'system':
      maintenance(x);
      break;
    default:
      throw Error('Missing ' + s.kind);
  }
}
