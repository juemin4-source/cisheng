import type { Scene471 } from './Scene471Catalog';
import type { PresetField } from './EnginePresetCatalog';
import type { DelegationState } from './DelegationTypes';
import { findScene471 } from './Scene471Catalog.ts';
import { scene471PresetId } from './Scene471Routing.ts';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import type { EnginePresetInstance, EngineState, EngineSubject } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import { b3Month } from './PlusBatch3.ts';
import {
  act,
  actual,
  cfg,
  check,
  confirm,
  move,
  choice,
  date,
  DAY,
  defaults,
  field,
  group,
  key,
  latest,
  note,
  optionalDate,
  record,
  reminder,
  stamp,
  sub,
  timed,
  zone
} from './SceneEvents471Core.ts';
import type { EventItem } from './SceneEvents471Core';
import { canonical, retireList } from './SceneEvents471Links.ts';
const retireField = (): PresetField => field('retire', '实际结束时暂停的旧提醒（仅本聊天）', 'presetLinks', undefined, true);
export function listSetup(s: Scene471): PresetField[] {
  const d = defaults(s);
  if (s.kind === 'asset')
    return [
      field('oldObject', '旧' + d.role),
      field('newObject', '新' + d.role),
      date('anchor', '预计更换时间', true),
      retireField()
    ];
  if (s.kind === 'plan')
    return [
      field('object', '具体阶段或对象'),
      date('anchor', '预计日期', true),
      field('items', '准备或收尾事项（每行一项）', 'longtext', d.items.join('\n')),
      ...(d.ending ? [retireField()] : [])
    ];
  return [
    choice('anchorType', '事件依据', ['planned', 'annual', 'actual'], ['计划事件', '每年重访', '实际发生后'], d.anchorType),
    date('anchor', '事件日期（仅事后事件可留空）', true),
    field('time', '提醒时刻 HH:mm', 'text', '09:00'),
    field(
      'items',
      '事项（每行：相对天数 | 名称）',
      'longtext',
      (d.items as EventItem[]).map((i) => i.offset + ' | ' + i.name).join('\n')
    )
  ];
}
function parseItems(raw: string, event: boolean): EventItem[] {
  const lines = raw.split(/\r?\n/);
  need(lines.length >= 1 && lines.length <= 80);
  return lines.map((line) => {
    const match = event ? /^\s*(-?\d{1,4})\s*\|\s*(.+)$/.exec(line) : null;
    const name = (event ? (match?.[2] ?? '') : line).trim(),
      offset = Number(match?.[1] ?? 0);
    need(!!name && name.length <= 120 && Math.abs(offset) <= 3650);
    return { name, offset };
  });
}
function steps(e: EngineState, t: EngineSubject): EngineSubject[] {
  return e.subjects.filter((i) => i.group === t.id);
}
function newList(
  x: PresetTxn,
  items: EventItem[],
  name: string,
  anchor: number | undefined,
  event: boolean,
  actualAt?: number
): void {
  const i = group(x.e, x.p, 'round').length,
    part = 'round' + i;
  const t = sub(x, part, name, 'open', 'round', anchor);
  if (actualAt !== undefined) {
    x.change(t, { actualAt });
    record(x, t, 'event_anchor', 'confirmed', actualAt);
  }
  if (!event) reminder(x, t, 'open');
  items.forEach((it, j) => {
    const child = sub(
      x,
      'step' + i + '-' + j,
      it.name,
      'pending',
      part,
      event && anchor !== undefined ? anchor + it.offset * DAY : undefined
    );
    if (event) reminder(x, child, 'pending');
  });
}
export function listInstall(x: PresetTxn, s: Scene471): void {
  const c = cfg(x.p);
  c.retire = x.val('retire');
  retireList(x, c.retire);
  if (s.kind === 'asset') {
    const d = defaults(s);
    const t = sub(x, 'main', d.role, 'prepare', 'root', optionalDate(x, 'anchor'));
    reminder(x, t, 'prepare');
    const old = sub(x, 'old', x.label('oldObject'), 'current', 'objects');
    sub(x, 'new', x.label('newObject'), 'candidate', 'objects');
    x.cmd({ op: 'define_life_role', engineRole: { id: x.id('role'), subjectId: old.id, revision: 0 } });
    return;
  }
  const event = s.kind === 'event',
    items = parseItems(x.val('items'), event);
  let anchor = optionalDate(x, 'anchor'),
    actualAt: number | undefined;
  if (event) {
    c.anchorType = x.val('anchorType');
    c.time = x.val('time');
    need(['planned', 'actual', 'annual'].includes(c.anchorType) && /^([01]\d|2[0-3]):[0-5]\d$/.test(c.time));
    need(anchor !== undefined || c.anchorType === 'actual');
    if (anchor !== undefined) {
      if (c.anchorType === 'actual') {
        need(anchor <= x.now);
        actualAt = anchor;
      }
      anchor = timed(x.p, anchor, c.time);
    }
    c.offsets = items.map((i) => i.offset).join(',');
  }
  newList(x, items, event ? (x.p.title ?? s.name) : x.label('object'), anchor, event, actualAt);
}
function linked(p: EnginePresetInstance): string[] {
  return cfg(p).linked?.split(',').filter(Boolean) ?? [];
}
export function listAct(x: PresetTxn, s: Scene471, a: string): void {
  const c = cfg(x.p);
  if (s.kind === 'asset') {
    check(a === 'Replace');
    const t = x.subject(x.id('main')),
      old = x.subject(x.id('old')),
      next = x.subject(x.id('new')),
      at = x.date('at', 'past');
    retireList(x, c.retire, true);
    x.cmd({
      op: 'replace_life_role',
      engineReplacement: {
        id: x.id('replace'),
        roleId: x.id('role'),
        expectedRevision: 0,
        previousId: old.id,
        nextId: next.id,
        inherit: []
      }
    });
    x.change(old, { phase: 'retired', archived: true, endAt: at });
    x.change(next, { phase: 'current', actualAt: at });
    x.change(t, { phase: 'done', actualAt: at });
    record(x, t, 'replacement', 'confirmed', at);
    return;
  }
  const rounds = group(x.e, x.p, 'round'),
    t = rounds[rounds.length - 1],
    children = steps(x.e, t),
    offsets = (c.offsets ?? '').split(',').map(Number),
    event = s.kind === 'event';
  switch (a) {
    case 'EventAnchor': {
      const raw = x.date('anchor', c.anchorType === 'actual' ? 'past' : 'any'),
        anchor = timed(x.p, raw, c.time);
      x.change(t, { plannedAt: anchor, actualAt: c.anchorType === 'actual' ? raw : undefined });
      record(
        x,
        t,
        'event_anchor',
        c.anchorType === 'actual' ? 'confirmed' : 'planned',
        c.anchorType === 'actual' ? raw : x.now,
        stamp(x.p, anchor)
      );
      children.forEach((i, j) => {
        if (i.phase === 'pending') move(x, i, { plannedAt: anchor + offsets[j] * DAY });
      });
      return;
    }
    case 'ItemDone':
    case 'ItemUndo': {
      const i = x.selected(),
        j = children.indexOf(i);
      check(j >= 0);
      if (a === 'ItemDone') {
        const at = x.date('at', 'past');
        if (event && c.anchorType === 'actual') check(at >= (t.actualAt ?? Infinity));
        confirm(x, i, 'step', at);
        x.change(i, { phase: 'done', actualAt: at });
      } else {
        record(x, i, 'step', 'undo');
        x.change(i, { phase: 'pending', clearDates: true });
        if (event && t.plannedAt !== undefined) x.change(i, { plannedAt: t.plannedAt + offsets[j] * DAY });
      }
      return;
    }
    case 'EventCancel':
    case 'EventClose':
    case 'PlanFinish': {
      const at = a === 'PlanFinish' ? x.date('at', 'past') : x.now;
      if (a === 'PlanFinish') {
        check(children.every((i) => i.actualAt !== undefined && i.actualAt <= at));
        if (defaults(s).ending) retireList(x, c.retire, true);
      }
      x.change(t, { phase: a === 'EventCancel' ? 'cancelled' : 'done', actualAt: event ? t.actualAt : at });
      record(x, t, 'round_end', a === 'EventCancel' ? 'cancelled' : 'confirmed', at);
      for (const i of children) if (i.phase === 'pending') x.change(i, { phase: 'cancelled' });
      return;
    }
    case 'EventNext': {
      const at = t.plannedAt!;
      const anchor = b3Month(at, 12, new Date(at + zone(x.p) * 60000).getUTCDate(), zone(x.p));
      newList(
        x,
        children.map((i, j) => ({ name: i.title, offset: offsets[j] })),
        t.title,
        anchor,
        true
      );
      return;
    }
    case 'PlanRuleLink': {
      const id = x.label('rule'),
        rule = x.s.delegations?.rules.find((r) => r.id === id && r.definition.roomId === x.p.roomId && r.archivedAt === undefined);
      check(!!rule?.presetId && defaults(s).recommend.map(canonical).includes(canonical(rule.presetId)));
      const ids = c.linkedRules?.split(',').filter(Boolean) ?? [];
      check(!ids.includes(id) && ids.length < 30);
      c.linkedRules = [...ids, id].join(',');
      return;
    }
    case 'PlanRuleUnlink': {
      const id = x.r.target!.slice('rule:'.length);
      c.linkedRules = c.linkedRules
        .split(',')
        .filter((i) => i !== id)
        .join(',');
      return;
    }
    case 'PlanLink':
    case 'PlanUnlink': {
      const id = x.r.target!,
        ids = linked(x.p);
      check(a !== 'PlanLink' || ids.length < 30);
      c.linked = (a === 'PlanLink' ? [...ids, id] : ids.filter((i) => i !== id)).join(',');
      record(x, t, 'plan_link', a === 'PlanLink' ? 'linked' : 'unlinked', x.now, id);
      return;
    }
  }
  check(false);
}
export function listView(e: EngineState, p: EnginePresetInstance, s: Scene471, v: EnginePresetView, delegations?: DelegationState): void {
  const c = cfg(p),
    d = defaults(s);
  if (s.kind === 'asset') {
    const t = e.subjects.find((i) => i.id === key(p, 'main'))!,
      objects = group(e, p, 'objects');
    v.status = t.phase === 'prepare' ? '待实际更换' : '已实际更换';
    v.lines = [d.role + '：' + objects.map((i) => i.title).join(' → '), '旧记录与账款不迁移；新对象另行配置。'];
    if (t.plannedAt) v.lines.push('预计 ' + stamp(p, t.plannedAt));
    if (t.actualAt) v.lines.push('实际 ' + stamp(p, t.actualAt));
    if (t.phase === 'prepare') v.actions.push(act('Replace', '确认实际更换', [actual()]));
  } else {
    const rounds = group(e, p, 'round'),
      t = rounds[rounds.length - 1],
      items = steps(e, t),
      event = s.kind === 'event',
      open = t.phase === 'open',
      all = items.every((i) => i.phase === 'done');
    v.status = !open
      ? t.phase === 'cancelled'
        ? '本轮已取消'
        : '本轮已结束'
      : event && !t.plannedAt
        ? '等待实际事件发生'
        : all
          ? '事项均已确认'
          : '待确认 ' + items.filter((i) => i.phase === 'pending').length + ' 项';
    v.lines.push(t.title + ' · ' + stamp(p, t.plannedAt));
    if (event && open && (c.anchorType !== 'actual' || !t.actualAt))
      v.actions.push(act('EventAnchor', t.plannedAt ? '调整计划日期' : '确认事件日期', [date('anchor', '事件日期')]));
    for (const round of rounds) {
      for (const i of steps(e, round)) {
        const current = open && round === t,
          done = i.phase === 'done',
          fact = done ? latest(e, i, 'step') : undefined;
        v.rows.push({
          id: i.id,
          label: i.title,
          detail:
            (round === t ? '' : '历史轮次 ' + stamp(p, round.plannedAt) + ' · ') +
            (done
              ? '实际完成 ' + stamp(p, i.actualAt) + (fact?.observation.memo ? ' · ' + fact.observation.memo : '')
              : i.phase === 'cancelled'
                ? '已取消'
                : i.plannedAt
                  ? '计划 ' + stamp(p, i.plannedAt)
                  : '待确认'),
          actions:
            current && (c.anchorType !== 'actual' || !!t.actualAt)
              ? [done ? act('ItemUndo', '撤销完成', [], i.id) : act('ItemDone', '确认完成', [actual(), note()], i.id)]
              : []
        });
      }
    }
    if (open && all) v.actions.push(event ? act('EventClose', '确认本轮结束') : act('PlanFinish', '确认阶段实际结束', [actual()]));
    if (event) {
      if (open) v.actions.push(act('EventCancel', '取消本轮未完事项'));
      else if (c.anchorType === 'annual') v.actions.push(act('EventNext', '开启下一年度'));
    } else {
      const rec = d.recommend.map(canonical);
      v.lines.push('推荐清单不会自动启用；需要时打开对应预设，另行确认。');
      for (const id of d.recommend) {
        const target = findScene471(id);
        if (target)
          v.rows.push({
            id: 'recommend:' + id,
            label: target.name,
            detail: '按需配置 · ' + id,
            page: 'presetSetup',
            sourceId: scene471PresetId(target) + '|' + p.roomId + '|' + target.id,
            actions: []
          });
      }
      const linkedRules = c.linkedRules?.split(',').filter(Boolean) ?? [];
      const localRules = delegations?.rules.filter(rule => rule.definition.roomId === p.roomId && !!rule.presetId && rec.includes(canonical(rule.presetId))) ?? [];
      const available = localRules.filter(rule => rule.archivedAt === undefined && !linkedRules.includes(rule.id));
      if (available.length && linkedRules.length < 30) {
        v.actions.push(act('PlanRuleLink', '引用已配置的传统委托', [{
          key: 'rule', label: '本聊天的传统委托', kind: 'choice', options: available.map(rule => ({id:rule.id, label:rule.definition.title}))
        }]));
      }
      for (const id of linkedRules) {
        const rule = localRules.find(r => r.id === id);
        v.rows.push({ id:'rule:' + id, label:'已引用委托', detail:rule?.definition.title ?? '原委托当前不可查看',
          actions:[act('PlanRuleUnlink', '解除引用', [], 'rule:' + id)] });
      }
      const ids = linked(p);
      for (const other of (e.presets ?? []).filter(
        (i) =>
          i.roomId === p.roomId &&
          i.id !== p.id &&
          (ids.includes(i.id) || (i.stoppedAt === undefined && rec.includes(canonical(i.presetId))))
      )) {
        const has = ids.includes(other.id);
        v.rows.push({
          id: other.id,
          label: other.title ?? other.presetId,
          page: 'presetEngine',
          sourceId: other.id,
          detail: has ? '已引用，不复制记录' : '可引用的已配置实例',
          actions: [act(has ? 'PlanUnlink' : 'PlanLink', has ? '解除引用' : '引用此实例', [], other.id)]
        });
      }
    }
  }
  if (c.retire)
    v.lines.push(
      '确认后暂停的旧提醒：' +
        c.retire
          .split(',')
          .map((id) => e.presets?.find((i) => i.id === id && i.roomId === p.roomId)?.title ?? id)
          .join('、')
    );
}
