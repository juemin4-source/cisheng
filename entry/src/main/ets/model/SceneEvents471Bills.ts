import type { Scene471 } from './Scene471Catalog';
import type { PresetField } from './EnginePresetCatalog';
import type { EnginePresetView } from './EnginePresetView';
import { presetLatest } from './EnginePresetView.ts';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import type { EnginePresetInstance, EngineState, EngineSubject, EngineObligation } from './LifeEngineTypes';
import type { LifeBook } from './Journal';
import { canConnectRoom } from './ChatDrawers.ts';
import { findScene471 } from './Scene471Catalog.ts';
import { b3Month, b3MonthIndex, b3Shares } from './PlusBatch3.ts';
import { plusSeriesText } from './PlusCadence.ts';
import { presetMinor } from './LifePresets.ts';
import {
  act,
  actual,
  cfg,
  check,
  cashFact,
  minorOf,
  move,
  record,
  reminder,
  date,
  defaults,
  field,
  key,
  MIN,
  num,
  stamp,
  sub,
  voidFact,
  zone
} from './SceneEvents471Core.ts';

export function billSetup(s: Scene471): PresetField[] {
  const d = defaults(s);
  return [
    field('object', '账单或账户名称'),
    field('start', '起始账期 YYYY-MM（留空为本月）', 'text', undefined, true),
    num('dueDay', '参考付款日（1–31）'),
    ...(d.statement ? [num('statementDay', '参考出账日（1–31）')] : []),
    ...(d.finite ? [num('count', '总期数（1–600）')] : []),
    field('unit', '币种', 'text', d.unit),
    num('totalDefault', '预计每期金额（不是已核实金额）', undefined, true),
    ...(d.shared
      ? [field('members', '分摊成员与比例', 'shares', '[{"id":"1","name":"我","days":"50"},{"id":"2","name":"家人","days":"50"}]')]
      : [])
  ];
}
interface Period {
  index: number;
  month: string;
  ref: number;
  statement?: number;
  id: string;
}
function periods(p: EnginePresetInstance, now: number): Period[] {
  const c = cfg(p),
    off = zone(p),
    start = Number(c.monthStart),
    due = Number(c.dueDay),
    statement = Number(c.statementDay),
    shift = statement && due < statement ? 1 : 0;
  const end = Math.min(Number(c.count) - 1, b3MonthIndex(start, now, off) + 1),
    out: Period[] = [];
  for (let i = 0; i <= end; i++) {
    const m = b3Month(start, i, 1, off);
    out.push({
      index: i,
      month: stamp(p, m).slice(0, 7),
      ref: b3Month(start, i + shift, due, off),
      statement: statement ? b3Month(start, i, statement, off) : undefined,
      id: key(p, 'period' + i)
    });
  }
  return out;
}
// Same materialisation boundary as the prototype: independent months through next month.
// Recurrence is an estimate; until explicitly verified, the engine obligation amount stays unknown.
function materialize(e: EngineState, p: EnginePresetInstance, now: number): boolean {
  const c = cfg(p),
    ids = new Set(e.obligations.map((o) => o.id));
  let changed = false;
  for (const period of periods(p, now)) {
    const id = period.id;
    if (ids.has(id)) continue;
    const t: EngineSubject = {
      id,
      group: key(p, 'bills'),
      title: period.month + ' 账单',
      phase: 'open',
      revision: 0,
      phaseAt: now,
      plannedAt: period.ref
    };
    e.subjects.push(t);
    e.obligations.push({ id, subjectId: id, dueAt: period.ref, currency: c.unit, direction: c.direction === 'in' ? 'in' : 'out' });
    e.policies.push({
      id: key(p, 'billDue' + period.index),
      version: 1,
      kind: 'anchor',
      subjectId: id,
      title: t.title + '待核实',
      phase: 'open',
      anchor: 'planned',
      repeatOnMove: true,
      offsetsMinutes: [0],
      roomId: p.roomId,
      graceMinutes: 1440,
      utcOffsetMinutes: zone(p)
    });
    changed = true;
  }
  if (changed) {
    const t = e.subjects.find((i) => i.id === key(p, 'main'));
    if (t?.phase === 'awaiting') {
      t.phase = 'billing';
      t.phaseAt = now;
      t.revision++;
    }
  }
  return changed;
}
export function eventsMaterializeBills(e: EngineState, b: LifeBook, now: number): boolean {
  let changed = false;
  for (const p of e.presets ?? []) {
    if (
      p.stoppedAt === undefined &&
      p.presetId.startsWith('scene-') &&
      findScene471(p.presetId.slice(6))?.kind === 'bill' &&
      canConnectRoom(b, p.roomId) &&
      materialize(e, p, now)
    )
      changed = true;
  }
  return changed;
}
export function billInstall(x: PresetTxn, s: Scene471): void {
  const c = cfg(x.p),
    d = defaults(s),
    month = x.val('start') || stamp(x.p, x.now).slice(0, 7);
  need(/^(19[7-9]\d|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(month));
  c.monthStart = String(Date.parse(month + '-01T09:00:00Z') - zone(x.p) * MIN);
  need(Number(c.monthStart) > 0);
  c.dueDay = String(x.n('dueDay', 1, 31));
  c.statementDay = d.statement ? String(x.n('statementDay', 1, 31)) : '';
  c.count = String(d.finite ? x.n('count', 1, 600) : 1200);
  c.unit = x.val('unit');
  need(/^[A-Z]{3}$/.test(c.unit));
  c.direction = d.direction;
  c.expected = x.val('totalDefault');
  need(!c.expected || presetMinor(c.expected) !== undefined);
  c.members = d.shared ? plusSeriesText(x.val('members'), ':') : '';
  if (d.shared) {
    const shares = b3Shares(c.members, 100);
    need(shares.length >= 2 && shares.every((i) => i.percent > 0));
  }
  const future = periods(x.p, x.now).length === 0;
  const t = sub(
    x,
    'main',
    x.label('object'),
    future ? 'awaiting' : 'billing',
    'root',
    future ? b3Month(Number(c.monthStart), -1, 1, zone(x.p)) : undefined
  );
  if (future) reminder(x, t, 'awaiting');
  materialize(x.e, x.p, x.now);
}
function allocations(p: EnginePresetInstance, total: number) {
  const shares = b3Shares(cfg(p).members ?? '', total);
  let rest = total;
  for (let i = 0; i < shares.length; i++) {
    const s = shares[i];
    s.minor = i === shares.length - 1 ? rest : Math.min(rest, Math.round((total * Math.round(s.percent * 100)) / 10000));
    rest -= s.minor;
  }
  return shares;
}
const paidMetric = 'bill_payment';
function balance(e: EngineState, id: string, metric: string): number {
  return presetLatest(e, id, metric).reduce((n, r) => n + minorOf(r.observation), 0);
}
function receipt(x: PresetTxn, t: EngineSubject, metric: string, minor: number, at: number): void {
  cashFact(x, t, metric, 'delta', minor, cfg(x.p).unit, at);
}
export function billAct(x: PresetTxn, a: string): void {
  materialize(x.e, x.p, x.now);
  const [id, index] = (x.r.target ?? '').split('~'),
    o = x.e.obligations.find((i) => i.id === id && i.id.startsWith(x.id('period')) && !i.cancelled);
  need(!!o);
  const ob = o!,
    t = x.subject(id),
    paid = ob.settledMinor ?? 0;
  if (a === 'BillVerify') {
    const amount = x.monetary(false),
      due = x.date('due');
    need(amount >= paid);
    if (ob.amountMinor !== undefined && ob.amountMinor !== amount) {
      check(allocations(x.p, ob.amountMinor).every((_, j) => balance(x.e, id, 'share' + j) === 0));
    }
    record(
      x,
      t,
      'bill_verify',
      'confirmed',
      x.now,
      ob.amountMinor === undefined
        ? '首次核实'
        : '原期限 ' + stamp(x.p, ob.dueAt) + ' · 原金额 ' + ob.amountMinor / 100 + ' ' + ob.currency
    );
    ob.dueAt = due;
    ob.amountMinor = amount;
    move(x, t, { plannedAt: due, phase: paid === amount ? 'paid' : 'open' });
    return;
  }
  check(ob.amountMinor !== undefined);
  const total = ob.amountMinor!;
  if (a === 'BillPay') {
    const n = x.monetary(true),
      at = x.date('at', 'past');
    need(n <= total - paid);
    receipt(x, t, paidMetric, n, at);
    ob.settledMinor = paid + n;
    if (ob.settledMinor === total) x.change(t, { phase: 'paid' });
    return;
  }
  if (a === 'BillUndo') {
    // Last entered, not latest occurrence time: a newly entered backfill is the last payment to undo.
    const rows = presetLatest(x.e, id, paidMetric),
      r = rows.reduce((last, it) => (x.e.observations.indexOf(it) > x.e.observations.indexOf(last) ? it : last), rows[0]);
    check(!!r);
    const n = minorOf(r.observation);
    check(n > 0 && paid >= n);
    voidFact(x, r);
    ob.settledMinor = paid - n;
    x.change(t, { phase: 'open' });
    return;
  }
  const i = Number(index),
    share = allocations(x.p, total)[i];
  check(!!share);
  const n = x.monetary(true),
    at = x.date('at', 'past'),
    metric = 'share' + i,
    settled = balance(x.e, id, metric);
  need(a === 'SharePay' ? n <= share.minor - settled : a === 'ShareUndo' && n <= settled);
  receipt(x, t, metric, a === 'SharePay' ? n : -n, at);
}
export function billView(e: EngineState, p: EnginePresetInstance, v: EnginePresetView, now: number): void {
  const c = cfg(p),
    list = periods(p, now),
    byId = new Map<string, EngineObligation>();
  for (const o of e.obligations) byId.set(o.id, o);
  let outstanding = 0;
  v.lines.push(e.subjects.find((i) => i.id === key(p, 'main'))!.title + ' · ' + c.unit);
  if (c.expected) v.lines.push('每期预计 ' + c.expected + ' ' + c.unit + '，实际金额需逐期核实');
  for (const period of list) {
    const id = period.id,
      o = byId.get(id);
    if (o?.cancelled) continue;
    const total = o?.amountMinor,
      paid = o?.settledMinor ?? 0,
      verified = total !== undefined,
      settled = verified && total === paid;
    const actions = [act('BillVerify', '核实本期实际金额与期限', [date('due', '实际付款期限'), num('amount', '实际账单总额')], id)];
    if (verified && !settled) actions.push(act('BillPay', '记录实际付款', [actual(), num('amount', '实付金额')], id));
    if (paid > 0) actions.push(act('BillUndo', '撤销最近录入的一笔付款', [], id));
    let pendingShare = false;
    const shares = verified ? allocations(p, total!) : [];
    v.rows.push({
      id,
      label: period.month,
      detail:
        (period.statement ? '参考出账 ' + stamp(p, period.statement) + ' · ' : '') +
        (verified ? '实际期限 ' + stamp(p, o!.dueAt) : '参考付款 ' + stamp(p, period.ref)) +
        ' · ' +
        (settled ? '已结清' : verified ? '待付 ' + (total! - paid) / 100 : '实际金额未知') +
        ' · 已付 ' +
        paid / 100 +
        ' ' +
        c.unit,
      actions
    });
    shares.forEach((share, i) => {
      const target = id + '~' + i,
        n = balance(e, id, 'share' + i),
        unpaid = share.minor - n;
      pendingShare ||= unpaid > 0;
      v.rows.push({
        id: target,
        label: period.month + ' · ' + share.name,
        detail: '成员已结算 ' + n / 100 + ' / ' + share.minor / 100 + ' ' + c.unit + '（不计作向服务方付款）',
        actions: [
          ...(unpaid > 0 ? [act('SharePay', '确认分摊结算', [actual(), num('amount', '实际结算金额')], target)] : []),
          ...(n > 0 ? [act('ShareUndo', '撤销分摊结算', [actual(), num('amount', '撤销金额')], target)] : [])
        ]
      });
    });
    if (!settled || pendingShare) outstanding++;
  }
  v.status = !list.length ? '等待首个账期' : outstanding ? outstanding + ' 期尚待核实或结算' : '已生成的账期均已结清';
}
