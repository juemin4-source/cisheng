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
  confirm,
  move,
  reminder,
  choice,
  date,
  DAY,
  defaults,
  field,
  key,
  latest,
  num,
  optionalDate,
  record,
  stamp,
  sub
} from './SceneEvents471Core.ts';

export function dualSetup(s: Scene471): PresetField[] {
  const d = defaults(s);
  return [
    field('object', '保养对象'),
    num('gap', '时间间隔（天，可空）', d.gap, true),
    num('delta', '累计读数增量（可空）', d.delta, true),
    field('unit', '读数单位', 'text', d.unit),
    choice('logic', '组合条件', ['or', 'and'], ['先到为准', '两项都到'], d.logic),
    num('fresh', '读数有效天数', d.fresh),
    date('last', '上次实际保养时间', true),
    num('base', '上次保养的累计读数', undefined, true),
    num('reading', '当前核实读数', undefined, true),
    date('readDay', '读数实际核实时间', true)
  ];
}
function factValue(e: EngineState, t: EngineSubject, metric: string): number | undefined {
  return latest(e, t, metric)?.observation.value;
}
function readingUnit(p: EnginePresetInstance): string {
  const u = cfg(p).unit;
  return ['公里', '千米', 'km'].includes(u) ? 'km' : u === '米' || u === 'm' ? 'm' : 'stock_qty';
}
// The threshold engine compares one absolute reading against the last confirmed service baseline.
// Do not initialise a missing time baseline to the install time (the engine's phase fallback).
function arm(x: PresetTxn, t: EngineSubject): void {
  const c = cfg(x.p),
    base = factValue(x.e, t, 'service_base'),
    time = !!c.gap && t.actualAt !== undefined,
    meter = !!c.delta && base !== undefined;
  const prior = x.e.policies.filter((p) => p.subjectId === t.id && p.enabled !== false);
  prior.forEach((p) => {
    x.enabled(p.id, false);
    for (const item of x.e.cases.filter((z) => z.policyId === p.id && z.status === 'open')) {
      item.status = 'cancelled';
      item.revision++;
    }
  });
  if (t.endAt !== undefined) return; // the user's one pending review takes precedence until acknowledged
  if ((!time && !meter) || (c.logic === 'and' && ((!!c.gap && !time) || (!!c.delta && !meter)))) return;
  const rule = x.standard(
    'service' + x.e.policies.filter((p) => p.subjectId === t.id).length,
    'threshold',
    t.title + ' · 保养核实'
  );
  rule.title = rule.title.slice(0, 120);
  rule.subjectId = t.id;
  rule.phase = 'tracking';
  rule.utcOffsetMinutes = Number(c.zone);
  rule.combine = c.logic === 'and' ? 'all' : 'any';
  if (time) rule.afterDays = Number(c.gap);
  if (meter) {
    rule.unit = readingUnit(x.p);
    rule.metric = 'distance';
    rule.threshold = base! + Number(c.delta);
    rule.compare = 'gte';
    rule.freshnessDays = Number(c.fresh);
  }
  x.policy(rule);
}
export function dualInstall(x: PresetTxn): void {
  const c = cfg(x.p);
  c.gap = x.val('gap') ? String(x.n('gap', 1, 3650)) : '';
  c.delta = x.val('delta') ? String(x.n('delta', 0.001, 1e9, false)) : '';
  need(!!c.gap || !!c.delta);
  c.logic = x.val('logic');
  need(['or', 'and'].includes(c.logic));
  c.unit = x.label('unit');
  c.fresh = String(x.n('fresh', 1, 3650));
  const last = optionalDate(x, 'last', true),
    readAt = optionalDate(x, 'readDay', true),
    t = sub(x, 'main', x.label('object'), 'tracking', 'root', last);
  if (last !== undefined) {
    x.change(t, { actualAt: last });
    record(x, t, 'service', 'confirmed', last);
  }
  if (x.val('base')) x.absolute(t, 'service_base', x.n('base', 0, 1e9, false), readingUnit(x.p), last ?? x.now);
  need(!!x.val('reading') === (readAt !== undefined));
  if (readAt !== undefined) {
    const n = x.n('reading', 0, 1e9, false);
    need(n >= (factValue(x.e, t, 'service_base') ?? 0) && readAt >= (last ?? 0));
    x.absolute(t, 'distance', n, readingUnit(x.p), readAt);
  }
  arm(x, t);
}
export function dualAct(x: PresetTxn, a: string): void {
  const t = x.subject(x.id('main')),
    c = cfg(x.p);
  const review = x.e.subjects.find((i) => i.id === x.id('review'));
  if (a === 'ServiceDefer') {
    const until = x.date('until', 'future');
    x.change(t, { endAt: until });
    if (review) move(x, review, { phase: 'waiting', plannedAt: until });
    else reminder(x, sub(x, 'review', '核实保养条件', 'waiting', 'followup', until), 'waiting');
    record(x, t, 'service_defer', 'deferred', x.now, stamp(x.p, until));
    arm(x, t);
    return;
  }

  const at = x.date('at', 'past'),
    cur = latest(x.e, t, 'distance')?.observation;
  check(at >= (t.actualAt ?? 0) && at >= (cur?.at ?? 0));
  if (a === 'ReadMileage' || c.delta) {
    const n = x.n('amount', 0, 1e9, false);
    need(n >= (cur?.value ?? 0) && n >= (factValue(x.e, t, 'service_base') ?? 0));
    x.absolute(t, 'distance', n, readingUnit(x.p), at);
    if (a === 'ServiceDone') x.absolute(t, 'service_base', n, readingUnit(x.p), at);
  }
  if (review?.phase === 'waiting' && (a === 'ServiceDone' || (t.endAt !== undefined && at >= t.endAt))) {
    confirm(x, review, 'service_review', at);
    x.change(review, { phase: 'done', actualAt: at });
    x.change(t, { clearEnd: true });
    if (a === 'ReadMileage') arm(x, t);
  }
  if (a === 'ServiceDone') {
    confirm(x, t, 'service', at);
    x.change(t, { plannedAt: at, actualAt: at, clearEnd: true });
    arm(x, t);
  }
}
export function dualView(e: EngineState, p: EnginePresetInstance, v: EnginePresetView, now: number): void {
  const t = e.subjects.find((i) => i.id === key(p, 'main'))!,
    c = cfg(p),
    reading = latest(e, t, 'distance')?.observation,
    base = factValue(e, t, 'service_base');
  const tracks: (boolean | undefined)[] = [],
    due = t.actualAt === undefined ? undefined : t.actualAt + Number(c.gap) * DAY,
    stale = !reading || now - reading.at > Number(c.fresh) * DAY;
  if (c.gap) tracks.push(due === undefined ? undefined : now >= due);
  if (c.delta) tracks.push(base === undefined || stale ? undefined : reading!.value! - base >= Number(c.delta));
  const met = c.logic === 'and' ? tracks.every((v) => v === true) : tracks.includes(true);
  v.status =
    t.endAt !== undefined && now < t.endAt
      ? '已推迟核实'
      : met
        ? '达到保养条件'
        : tracks.includes(undefined)
          ? '部分基准或读数待核实'
          : '尚未达到保养条件';
  v.lines.push(
    t.title,
    '上次实际保养 ' + stamp(p, t.actualAt),
    ...(c.gap ? ['时间轨 ' + stamp(p, due)] : []),
    '读数轨 ' +
      (base ?? '未知') +
      ' → ' +
      (reading?.value ?? '未知') +
      ' ' +
      c.unit +
      (reading ? ' · ' + stamp(p, reading.at) + (stale ? '（需重新核实）' : '') : '')
  );
  if (t.endAt) v.lines.push('推迟至 ' + stamp(p, t.endAt));
  v.actions.push(
    act('ReadMileage', '核实累计读数', [actual(), num('amount', '实际读数（' + c.unit + '）')]),
    act('ServiceDone', '确认实际保养', [actual(), ...(c.delta ? [num('amount', '保养时的实际累计读数')] : [])]),
    act('ServiceDefer', '推迟核实', [date('until', '下次核实时间')])
  );
}
