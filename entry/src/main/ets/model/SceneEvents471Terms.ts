import type { Scene471 } from './Scene471Catalog';
import type { PresetField } from './EnginePresetCatalog';
import type { EnginePresetView } from './EnginePresetView';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import type { EnginePresetInstance, EngineState, EngineSubject } from './LifeEngineTypes';
import {
  act,
  actual,
  cfg,
  check,
  cashFact,
  minorOf,
  confirm,
  move,
  date,
  day,
  DAY,
  defaults,
  field,
  group,
  key,
  latest,
  note,
  num,
  optionalDate,
  record,
  reminder,
  stamp,
  sub
} from './SceneEvents471Core.ts';

const stages: Record<string, string> = {
  prepare: '尚未实际交接',
  sent: '已交出，待对方确认',
  accepted: '对方已接手',
  quoted: '等待报价决定',
  approved: '已同意安排',
  ready: '等待实际交回',
  returning: '已取消安排，仍需取回',
  done: '已实际交回',
  canceled: '交接前取消'
};
const transitions: Record<string, Record<string, string>> = {
  prepare: { Send: 'sent', CancelHandoff: 'canceled' },
  sent: { Accept: 'accepted', CancelHandoff: 'returning' },
  accepted: { Quote: 'quoted', Ready: 'ready', CancelHandoff: 'returning' },
  quoted: { Approve: 'approved', CancelHandoff: 'returning' },
  approved: { Ready: 'ready', CancelHandoff: 'returning' },
  ready: { ReturnHandoff: 'done' },
  returning: { ReturnHandoff: 'done' }
};
const buttons: Record<string, string> = {
  Send: '实际交出',
  Accept: '对方实际接手',
  CancelHandoff: '取消安排',
  Quote: '记录实际报价',
  Ready: '确认可以交回',
  Approve: '同意报价安排',
  ReturnHandoff: '实际取回／交回'
};
const intent: Record<string, string> = {
  undecided: '待确认后续意向',
  renew: '倾向续约，尚未签署',
  leave: '倾向结束，尚未交接',
  ended: '合同实际结束'
};
export function termSetup(s: Scene471): PresetField[] {
  const d = defaults(s);
  if (s.kind === 'expiry')
    return [date('expiry', '实际到期日'), field('leads', '提前多少天核实（逗号分隔）', 'text', d.leads.join(','))];
  if (s.kind === 'contract')
    return [date('expiry', '实际到期日'), date('notice', '通知／取消截止日'), num('gap', '提前核实及后续跟进间隔（天）', d.gap)];
  return [
    field('object', '具体事项或物品'),
    field('person', '对方称呼／机构'),
    num('gap', '跟进间隔（天）', d.gap),
    date('first', '首次跟进（留空按间隔）', true),
    field('currency', '费用币种', 'text', 'CNY')
  ];
}
function newTerm(x: PresetTxn, s: Scene471, end: number, notice?: number): void {
  const c = cfg(x.p),
    ix = group(x.e, x.p, 'terms').length,
    part = 'term' + ix,
    expiry = s.kind === 'expiry';
  const t = sub(
    x,
    part,
    x.p.title ?? s.name,
    expiry ? 'open' : 'undecided',
    'terms',
    notice === undefined ? undefined : notice - Number(c.gap) * DAY
  );
  x.change(t, { endAt: end, startAt: notice });
  if (expiry) {
    for (const lead of c.leads.split(',').map(Number)) {
      const i = sub(x, part + '-' + lead, '提前 ' + lead + ' 天核实', 'pending', part, end - lead * DAY);
      reminder(x, i, 'pending');
    }
  } else {
    reminder(x, t);
    const i = sub(x, part + '-notice', '通知／取消截止', 'pending', part, notice);
    reminder(x, i, 'pending');
  }
}
export function termInstall(x: PresetTxn, s: Scene471): void {
  const c = cfg(x.p);
  if (s.kind === 'expiry') {
    const vals = x.val('leads').split(/[、,，\s]+/);
    need(vals.length >= 1 && vals.length <= 80 && vals.every((v) => /^\d{1,4}$/.test(v)));
    c.leads = Array.from(new Set(vals.map(Number)))
      .sort((a, b) => b - a)
      .join(',');
    newTerm(x, s, x.date('expiry'));
    return;
  }
  c.gap = String(x.n('gap', 1, 3650));
  if (s.kind === 'contract') {
    const end = x.date('expiry'),
      notice = x.date('notice');
    need(notice <= end);
    newTerm(x, s, end, notice);
    return;
  }
  c.person = x.label('person');
  c.currency = x.val('currency');
  need(/^[A-Z]{3}$/.test(c.currency));
  const t = sub(x, 'main', x.label('object'), 'prepare', 'root', optionalDate(x, 'first') ?? x.now + Number(c.gap) * DAY);
  reminder(x, t);
}
function members(e: EngineState, t: EngineSubject): EngineSubject[] {
  return e.subjects.filter((i) => i.group === t.id);
}
function disable(x: PresetTxn, t: EngineSubject, on: boolean): void {
  const id = x.id('r:' + t.id.slice(x.p.id.length + 1));
  if (x.e.policies.some((i) => i.id === id)) x.enabled(id, on);
  if (!on)
    for (const c of x.e.cases)
      if (c.policyId === id && c.status === 'open') {
        c.status = 'cancelled';
        c.revision++;
      }
}
function pauseTerm(x: PresetTxn, t: EngineSubject, on: boolean): void {
  for (const i of [t, ...members(x.e, t)]) disable(x, i, on);
}
export function termAct(x: PresetTxn, s: Scene471, a: string): void {
  const c = cfg(x.p),
    next = x.now + Number(c.gap) * DAY;
  if (s.kind === 'handoff') {
    const t = x.subject(x.id('main'));
    if (a === 'HandoffWait') {
      move(x, t, { plannedAt: next });
      record(x, t, 'handoff_wait');
      return;
    }
    const phase = transitions[t.phase ?? '']?.[a],
      at = x.date('at', 'past');
    check(!!phase && at >= (t.actualAt ?? 0));
    if (a === 'Quote') cashFact(x, t, 'handoff_quote', 'absolute', x.monetary(false), c.currency, at);
    if (a === 'ReturnHandoff' && x.val('amount')) {
      const amount = x.monetary(false);
      x.cmd({
        op: 'record_life_obligation',
        engineObligation: {
          id: x.id('fee'),
          subjectId: t.id,
          direction: 'out',
          currency: c.currency,
          dueAt: at,
          amountMinor: amount,
          settledMinor: amount
        }
      });
    }
    record(x, t, 'handoff', a, at);
    move(x, t, { phase, actualAt: at, plannedAt: next });
    if (phase === 'done' || phase === 'canceled') disable(x, t, false);
    return;
  }
  const terms = group(x.e, x.p, 'terms'),
    t = terms[terms.length - 1];
  switch (a) {
    case 'Seen':
      for (const i of members(x.e, t))
        if (i.phase === 'pending' && i.plannedAt! <= x.now) {
          confirm(x, i, 'deadline_seen', x.now);
          x.change(i, { phase: 'seen', actualAt: x.now });
        }
      return;
    case 'Close':
    case 'UndoClose': {
      const open = a === 'UndoClose';
      pauseTerm(x, t, open);
      x.change(t, { phase: open ? 'open' : 'closed' });
      record(x, t, 'deadline_close', open ? 'undo' : 'confirmed');
      return;
    }
    case 'Renew':
    case 'ContractRenew': {
      const end = x.date('expiry', 'future'),
        notice = a === 'ContractRenew' ? x.date('notice') : undefined;
      need(notice === undefined || notice <= end);
      pauseTerm(x, t, false);
      x.change(t, { archived: true });
      record(x, t, 'term_replaced');
      newTerm(x, s, end, notice);
      return;
    }
    case 'IntendRenew':
    case 'IntendEnd':
    case 'ContractWait': {
      const phase = a === 'IntendRenew' ? 'renew' : a === 'IntendEnd' ? 'leave' : t.phase;
      move(x, t, { phase, plannedAt: next });
      record(x, t, 'contract_follow', a);
      return;
    }
    case 'ContractNotice': {
      const at = x.date('at', 'past');
      record(x, t, 'actual_notice', 'confirmed', at);
      const i = members(x.e, t)[0];
      x.change(i, { phase: 'notified', actualAt: at });
      return;
    }
    case 'ContractEnd': {
      const at = x.date('at', 'past');
      check(at >= (latest(x.e, t, 'actual_notice')?.observation.at ?? 0));
      x.change(t, { phase: 'ended', actualAt: at });
      pauseTerm(x, t, false);
      record(x, t, 'contract_end', 'confirmed', at);
      return;
    }
  }
  check(false);
}
export function termView(e: EngineState, p: EnginePresetInstance, s: Scene471, v: EnginePresetView, now: number): void {
  if (s.kind === 'handoff') {
    const t = e.subjects.find((i) => i.id === key(p, 'main'))!,
      phase = t.phase!,
      c = cfg(p),
      open = phase !== 'done' && phase !== 'canceled';
    v.status = stages[phase];
    v.lines.push(t.title + ' · 责任方 ' + c.person);
    if (open) v.lines.push('下次跟进 ' + stamp(p, t.plannedAt));
    const q = latest(e, t, 'handoff_quote'),
      fee = e.obligations.find((o) => o.id === key(p, 'fee'));
    if (q) v.lines.push('实际报价 ' + minorOf(q.observation) / 100 + ' ' + c.currency + '（不是付款）');
    if (phase === 'done') v.lines.push('实际费用 ' + (fee ? String(fee.settledMinor! / 100) + ' ' + fee.currency : '未知'));
    for (const a of Object.keys(transitions[phase] ?? {})) {
      if (a === 'Quote' && defaults(s).mode !== 'service') continue;
      const fields = [actual(), note()];
      if (a === 'Quote' || a === 'ReturnHandoff')
        fields.push(num('amount', a === 'Quote' ? '实际报价' : '实际费用（未知留空）', undefined, a === 'ReturnHandoff'));
      v.actions.push(act(a, buttons[a], fields));
    }
    if (open) v.actions.push(act('HandoffWait', '继续跟进'));
    for (const row of e.observations.filter(
      (r) => r.observation.subjectId === t.id && r.observation.metric === 'handoff' && !r.voided
    )) {
      const o = row.observation;
      v.rows.push({ id: o.id, label: buttons[o.outcome!], detail: stamp(p, o.at) + (o.memo ? ' · ' + o.memo : ''), actions: [] });
    }
    return;
  }
  const terms = group(e, p, 'terms'),
    t = terms[terms.length - 1];
  for (const old of terms.slice(0, -1)) {
    const n = latest(e, old, 'actual_notice');
    v.rows.push({
      id: old.id,
      label: '历史期限 ' + stamp(p, old.endAt),
      detail: [
        old.startAt ? '通知截止 ' + stamp(p, old.startAt) : '',
        intent[old.phase!] ?? '',
        n ? '实际通知 ' + stamp(p, n.observation.at) : ''
      ]
        .filter(Boolean)
        .join(' · '),
      actions: []
    });
  }
  v.lines.push('实际到期 ' + stamp(p, t.endAt));
  if (s.kind === 'expiry') {
    const rows = members(e, t),
      closed = t.phase === 'closed',
      due = rows.some((i) => i.phase === 'pending' && i.plannedAt! <= now);
    v.status = closed ? '本期已结束' : day(p, now) >= day(p, t.endAt!) ? '已到约定期限' : due ? '临近到期，待核实' : '有效期已记录';
    for (const i of rows)
      v.rows.push({
        id: i.id,
        label: i.title,
        detail: i.phase === 'seen' ? '实际已核实 ' + stamp(p, i.actualAt) : '提醒 ' + stamp(p, i.plannedAt),
        actions: []
      });
    if (!closed && due) v.actions.push(act('Seen', '核实当前已到提醒'));
    v.actions.push(
      closed ? act('UndoClose', '撤销本期结束') : act('Close', '确认本期结束'),
      act('Renew', '确认新到期日', [date('expiry', '新到期日')])
    );
  } else {
    const n = latest(e, t, 'actual_notice');
    const type = defaults(s).type;
    v.lines.unshift(type === 'trial' ? '试用与取消期限' : type === 'lease' ? '租赁与交接期限' : '合同期限');
    v.status = intent[t.phase!];
    v.lines.push('通知／取消截止 ' + stamp(p, t.startAt), n ? '实际通知 ' + stamp(p, n.observation.at) : '尚无实际通知');
    if (t.phase !== 'ended') {
      v.lines.push('下次跟进 ' + stamp(p, t.plannedAt));
      v.actions.push(
        act('IntendRenew', '倾向续约'),
        act('IntendEnd', '倾向结束'),
        act('ContractNotice', '记录实际通知', [actual()]),
        act('ContractRenew', '确认实际签署新约', [date('expiry', '新约到期'), date('notice', '新约通知截止')]),
        act('ContractEnd', '确认实际结束', [actual()]),
        act('ContractWait', '稍后核实')
      );
    }
  }
}
