// Older dedicated routes are not interchangeable with scene-<canonical>.
// In particular 071/095/313 persist delegation rules, not engine instances.
import { T, DAY, MIN, t, rows } from './book.mjs';
const num = (x) => x.route.replace('LS-', '');
const isDelegation = (id) => ['071', '095', '313'].includes(id);
export function configureDedicated(x) {
  const id = num(x),
    { install, run } = x;
  if (isDelegation(id)) {
    const params =
      id === '313'
        ? { monthDay: 9, utcOffsetMinutes: 480, advanceNotice: true }
        : id === '095'
          ? { expectedMinor: 10000, intervalDays: 3 }
          : {};
    run({
      op: 'create_life_preset',
      preset: {
        id: x.route,
        sourceSceneId: x.s.id,
        version: 1,
        title: x.title,
        roomId: 'life',
        dueAt: T + DAY,
        ...params
      }
    });
    return;
  }
  // Register real source entities before configuring the consuming instance.
  let task;
  if (id === '121') task = run({ op: 'save_want_item', title: '项目收尾', drawerId: 'work' }).entityId;
  if (id === '376')
    run({
      op: 'define_life_subject',
      engineSubject: { id: 'stamp', title: '邮票册', group: 'inspection-object', revision: 0 }
    });
  if (id === '065' || id === '152') {
    x.set(T - 200 * DAY);
    x.originalId = run(
      id === '065'
        ? { op: 'save_want_dream', title: '去看极光' }
        : { op: 'send_message', roomId: 'work', text: '旧灵感' }
    ).entityId;
    x.set(T);
  }
  if (id === '144') install('MY-bill', { name: '电费', next: t(1), dueDay: '9', currency: 'CNY' }, 'bill');
  if (id === '410') install('LS-299', { at: 'now', km: '1', days: '180', threshold: '1000' }, 'car');
  const setup = {
    '016': { drawer: 'creative', minutes: '10', rest: '3' },
    '017': { drawer: 'creative', minutes: '10', rest: '5' },
    '030': { name: '本人计划', slots: '09:30', start: t(0) },
    '034': { days: '7' },
    '039': { cadence: '0' },
    '046': { at: t(1), days: '14' },
    '053': { birthday: t(4), lead: '3', items: rows('准备礼物') },
    '058': { drawer: 'creative', at: t(1), days: '3' },
    '065': { at: t(1), age: '30' },
    '079': { planned: '30', actual: '20' },
    '083': { next: t(1), window: '7' },
    '084': { start: t(1), end: String(T + DAY + 240 * MIN), minutes: '30' },
    '085': { end: t(8), items: rows('初稿', '源文件') },
    108: { at: t(10) },
    121: { task, delay: '1' },
    128: { drawer: 'creative' },
    136: { pages: '300', drawer: 'study' },
    140: { initial: '6000', goal: '8000', unit: '字' },
    144: { sources: 'bill', next: t(1) },
    149: { drawer: 'creative', next: t(1), days: '1' },
    152: { source: 'work', at: t(1), days: '180' },
    166: { minutes: '45' },
    230: { followAt: t(1), items: JSON.stringify([{ id: '1', name: '厨房', days: '7' }]) },
    231: { area: '卧室', items: '滤网、柜子', followAt: t(1), nextAt: t(9) },
    233: { followAt: t(1), days: '7' },
    239: { name: '小猫', slots: '早餐@09:00', start: t(0) },
    272: { at: t(1), days: '3' },
    285: { end: t(20), cutoff: t(9), advance: '5' },
    299: { at: 'now', km: '20000', days: '180', threshold: '5000' },
    314: { next: t(1), dueDay: '9', count: '3', amount: '100', currency: 'CNY' },
    325: { people: '甲:60、乙:40', currency: 'CNY' },
    334: { at: t(1) },
    342: { end: t(15), cutoff: t(11) },
    352: { next: t(1) },
    354: { end: t(400) },
    368: { followAt: t(1), days: '30' },
    370: { name: '旧电脑', at: t(2), end: t(4) },
    376: { objects: 'stamp', position: 'location', followAt: t(1), days: '30' },
    383: { home: '家' },
    384: { name: '打印机', vendor: '修理部', followAt: t(1), currency: 'USD' },
    391: { name: '小猫', person: '小宁', start: t(1), end: t(4), items: rows('食盆', '晚餐') },
    397: { at: t(8) },
    406: { end: t(4), items: rows('交设备', '核实报销') },
    410: { name: '旧车', items: rows('交钥匙'), source: 'car', amount: '50', currency: 'CNY' },
    'MY-rotation': { name: '家务', people: rows('甲', '乙'), next: t(1), days: '1', mode: 'done' }
  };
  if (!setup[id]) throw Error('Missing dedicated setup ' + id);
  install(x.route, setup[id]);
}
function delegation(x, id) {
  x.tickDeleg(T + DAY);
  const o = x.deleg().occurrences[0];
  const send = (op, fields) =>
    x.run({ op, targetId: o.id, delegationRevision: x.deleg().occurrences[0].revision, ...fields });
  if (id === '071') {
    send('complete_delegation', { occurredAt: T + DAY });
    x.eq('取件完成时间', x.deleg().occurrences[0].completion?.occurredAt, T + DAY);
  } else if (id === '095') {
    send('record_delegation_amount', { amountMinor: 2345, occurredAt: T + DAY, delegationEntryId: 'refund-1' });
    x.eq(
      '到账分录',
      x.deleg().occurrences[0].payments.map((r) => [r.amountMinor, r.occurredAt]),
      [[2345, T + DAY]]
    );
  } else {
    send('record_delegation_amount', { amountMinor: 50000 });
    send('record_delegation_amount', { amountMinor: 1730, occurredAt: T + DAY, delegationEntryId: 'paid-1' });
    const a = x.deleg().occurrences[0];
    x.eq('本期账额及实付（分）', [a.amountMinor, ...a.payments.map((r) => r.amountMinor)], [50000, 1730]);
  }
}
export function exerciseDedicated(x) {
  const id = num(x),
    { act, run, view, text, eq, has, tick, book, e, facts } = x;
  const sub = (id) => e().subjects.find((y) => y.id === id),
    row = (id) => view().rows.find((r) => r.id === id),
    at = (n) => tick(T + n * DAY);
  const start = () => run({ op: 'start_session', roomId: 'life', drawerId: 'creative', title: '实际创作' });
  if (isDelegation(id)) return delegation(x, id);
  switch (id) {
    case '016':
    case '017': {
      const clock = start().entityId;
      tick(T + 10 * MIN);
      const result = id === '017' ? 'rest' : 'done';
      act('b3Break', { result });
      const o = facts('b3_break')[0];
      eq(
        '本人回答/原计时/确认时间',
        [o?.outcome, o?.memo?.split('|')[0], o?.at],
        [result, clock, T + 10 * MIN]
      );
      eq('未另建时迹', book().traces.length, 0);
      break;
    }
    case '030':
      tick(T + 30 * MIN);
      {
        const k = act('b3Dose', { result: 'unknown' });
        has('该时段本人回答', row(k).detail, '不确定');
      }
      break;
    case '034':
      act('weigh', { reading: '70.1', unit: 'kg', at: 'now' });
      has('原称量均值', text(), '平均 70.1 kg · 1 条');
      break;
    case '039':
      act('moodRecord', { feeling: 'mixed', memo: '实际回答', at: 'now' });
      eq('所记心情', view().headline, '复杂');
      break;
    case '046':
      act('contact', { contact: 'call', at: 'now' });
      eq('实际通话后下次联系', x.alarms()[0].at, T + 14 * DAY);
      break;
    case '053':
      at(1);
      {
        const k = act('birthdayDone');
        has('当年准备情况', row(k).detail, '已准备');
      }
      break;
    case '058':
      act('hobbyDone', { at: 'now' });
      eq(
        '实际活动时间',
        e().observations.map((r) => r.observation.at),
        [T]
      );
      eq('下次邀请', x.alarms()[0].at, T + 3 * DAY);
      break;
    case '065':
    case '152':
      at(1);
      eq('投影引用原件', id === '065' ? view().rows[0].sourceId : view().rows[0].noteId, x.originalId);
      if (id === '065') {
        act('wishHide');
        at(90);
        eq('排除后重复投递数', e().receipts.length, 1);
      } else {
        act('adopt', { name: '继续写作' });
        eq(
          '采纳为心愿',
          book().want.dreams.map((d) => d.title),
          ['继续写作']
        );
      }
      break;
    case '079':
      act('shift', { name: '夜班', start: String(T + DAY - 8 * 60 * MIN), at: t(1) });
      eq('排班后提醒', x.alarms()[0].at, T + DAY + 30 * MIN);
      break;
    case '083':
    case '084': {
      const base = id === '083' ? T : T + DAY,
        add = (name, a, b) =>
          act('b3Appointment', { name, start: String(base + a * MIN), end: String(base + b * MIN) });
      add('已登记会议', 60, 120);
      if (id === '083') {
        add('另一安排', 75, 105);
        has('冲突组数', view().headline, '1 组');
      } else {
        act('b3Reserve', { name: '留给阅读', start: String(base), end: String(base + 30 * MIN) });
        const r = e().subjects.find((y) => y.title === '留给阅读');
        eq('预留区间', [r.startAt, r.plannedAt], [base, base + 30 * MIN]);
      }
      break;
    }
    case '085': {
      const k = act('deliverySend', { version: 'v1', at: 'now' });
      act('deliveryAccept', { at: 'now' }, k);
      eq('验收完成比例', view().progress, 50);
      break;
    }
    case '108': {
      const k = act('travelDone');
      eq('准备项及确认时刻', [sub(k).title, facts('travel_done', k)[0]?.at], ['证件与票据', T]);
      break;
    }
    case '121': {
      const task = view().rows.find((r) => r.page === 'task').sourceId;
      run({ op: 'set_want_state', targetId: task, state: '完成' });
      at(1);
      act('reviewStructured', { nextStep: '本次应提前整理反馈' });
      has('对应复盘', text(), '本次应提前整理反馈');
      eq('原任务引用', view().rows.find((r) => r.page === 'task').sourceId, task);
      break;
    }
    case '128':
    case '149': {
      start();
      x.set(T + 17 * MIN);
      const trace = run({ op: 'finish_session', text: '第三章' }).entityId;
      if (id === '128') {
        has('累计实际时长', text(), '17 分钟');
        eq('断点原时迹', book().notes.find((n) => n.id === row('checkpoint').noteId)?.ref, trace);
      } else {
        at(1);
        const r = view().rows.find((y) => y.page === 'trace');
        eq('简报原时迹', r?.sourceId, trace);
        has('实际时长', r.detail, '17.0 分钟');
      }
      break;
    }
    case '136':
      act('pages', { pages: '120' });
      has('原书进度', text(), '120 / 300 页');
      break;
    case '140':
      act('writingChange', { added: '3000', removed: '5000', at: 'now' });
      eq('稿件净字数', view().headline, '4000 字');
      break;
    case '144':
      eq('到期前原账单状态', view().rows[0].detail, '等待或进行中');
      at(1);
      eq('原账单引用', view().rows[0].sourceId, 'bill');
      eq('到期日原账单状态', view().rows[0].detail, '今天到期');
      break;
    case '166':
      act('load');
      tick(T + 45 * MIN);
      act('hang', { person: 'helper' });
      eq('晾晒执行人', e().observations.at(-1).observation.performerId, 'helper');
      eq('待办状态', e().cases[0].status, 'completed');
      break;
    case '230':
      at(1);
      act('cleaningDone', { zones: 'p:area-1', person: 'owner', at: 'now' });
      eq('本区下轮清洁', sub('p:area-1').endAt, T + 8 * DAY);
      break;
    case '231':
    case '376':
      at(1);
      act('checkStart');
      {
        const f = id === '376' ? { result: 'ok', position: '书房第一层' } : { result: 'ok' };
        act('checkConfirm', f);
        if (id === '376') {
          act('checkFinish');
          has('藏品原位置', text(), '书房第一层');
        } else has('本轮完成数', text(), '1 / 2');
        break;
      }
    case '233':
      at(1);
      act('localSoil', { result: 'moist', at: 'now' });
      has('核实土壤', text(), '土壤仍湿');
      eq('下次检查', x.alarms()[0].at, T + 8 * DAY);
      break;
    case '239': {
      const k = act('b3Feed', { person: '小宁', result: 'done' });
      has('本餐实际喂养人', row(k).detail, '已喂食 · 小宁');
      break;
    }
    case '272':
      act('batch', { name: '牛奶', end: t(3) });
      at(1);
      {
        const r = e().receipts[0];
        eq(
          '待检查批次',
          r.subjectIds.map((id) => [sub(id).title, sub(id).endAt]),
          [['牛奶', T + 3 * DAY]]
        );
        break;
      }
    case '285':
      at(9);
      act('localLeaseRenew', { end: t(350), cutoff: t(300), advance: '14,7' });
      eq(
        '原租约/续签期限',
        e()
          .subjects.filter((y) => y.group === 'p:group')
          .map((y) => [y.endAt, y.phase]),
        [
          [T + 20 * DAY, 'closed'],
          [T + 350 * DAY, 'open']
        ]
      );
      break;
    case '299':
      at(180);
      act('odometer', { km: '25000', at: 'now' });
      act('service', { km: '25100' });
      eq('保养后下一时点', x.alarms()[0].at, T + 360 * DAY);
      eq('触发事项状态', e().cases[0].status, 'completed');
      break;
    case '314':
      act('b3Due', { amount: '15.34', at: 'now' }, 'p:period:0');
      eq('本期已还（分）', e().obligations.find((o) => o.dueAt === T + DAY).settledMinor, 1534);
      break;
    case '325':
      act('b3Split', { name: '饭费', person: '甲', amount: '10.00', at: 'now' });
      eq(
        '本账单个人分摊（分）',
        facts('b3_share_minor', null).map((o) => [sub(o.subjectId).title, o.value]),
        [
          ['甲', 600],
          ['乙', 400]
        ]
      );
      break;
    case '334':
      act('obligation', { name: '租金', direction: 'out', currency: 'CNY', amount: '100.03', at: t(2) });
      has('待付汇总', text(), '100.03');
      eq(
        '待付原义务',
        e().obligations.map((o) => [o.dueAt, o.amountMinor]),
        [[T + 2 * DAY, 10003]]
      );
      break;
    case '342':
      act('localIntentCancel');
      act('localCancelled', { at: 'now' });
      has('实际取消', text(), '已取消');
      eq('剩余提醒数', x.alarms().length, 0);
      break;
    case '352':
      act('b3Sub', { name: '月订阅', end: t(5), currency: 'CNY', amount: '10', period: 'month' });
      has('年化支出', text(), '120.00');
      break;
    case '354':
      tick(x.alarms()[0].at);
      act('renew');
      act('replacePassport', { end: t(800) });
      eq(
        '保留原证及更新期限',
        e()
          .subjects.filter((y) => y.endAt)
          .map((y) => y.endAt),
        [T + 400 * DAY, T + 800 * DAY]
      );
      break;
    case '368':
      at(1);
      act('localRestore', { result: 'verified', at: 'now' });
      eq('本人恢复核实后下次检查', x.alarms()[0].at, T + 31 * DAY);
      break;
    case '370':
      act('replaceComputer', { name: '新电脑', at: t(5), end: t(10) });
      eq(
        '新主力及保修截止',
        e().roles.map((y) => [sub(y.subjectId).title, sub(y.subjectId).endAt]),
        [['新电脑', T + 10 * DAY]]
      );
      break;
    case '383':
      act('storagePlace', { name: '书房', place: 'p:place-home' });
      {
        const place = e().subjects.find((y) => y.title === '书房').id;
        act('storageItem', { name: '硬盘', place, at: 'now' });
        has('硬盘实际位置', view().rows.find((r) => r.label === '硬盘').detail, '家 › 书房');
        break;
      }
    case '384':
      act('repairSend', { at: 'now' });
      act('repairQuote', { amount: '30.10', at: 'now' });
      has('维修报价非付款', text(), '报价（不是付款）：USD 30.10');
      break;
    case '391':
      at(1);
      act('b3Accept', { at: 'now' });
      act('b3Part');
      act('b3Return', { at: 'now' });
      has('交还时未完成的原职责', view().rows.find((y) => y.label === '晚餐').detail, '待核实');
      eq('实际交还后关闭', view().active, false);
      break;
    case '397': {
      const k = act('b3Part');
      eq('搬家清单实绩', [sub(k).phase, sub(k).title], ['done', '整理打包']);
      break;
    }
    case '406':
      at(4);
      act('b3Left', { at: 'now' });
      eq(
        '实际离职时刻',
        facts('b3_exit').map((o) => [o.outcome, o.at]),
        [['left', T + 4 * DAY]]
      );
      break;
    case '410':
      act('b3Income', { at: 'now', amount: '30' });
      eq(
        '实际售车收款（分）',
        e().obligations.map((o) => [o.direction, o.settledMinor]),
        [['in', 3000]]
      );
      break;
    case 'MY-rotation':
      at(1);
      act('b3Turn', { person: '丙' });
      has('实际代班人', text(), '甲 → 丙');
      has('下一轮分工', view().headline, '轮到 乙');
      break;
    default:
      throw Error('Missing dedicated exercise ' + id);
  }
}
