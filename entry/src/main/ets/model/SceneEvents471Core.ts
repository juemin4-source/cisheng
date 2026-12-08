import type { Scene471 } from './Scene471Catalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import type {
  EngineObservation,
  EngineObservationRevision,
  EnginePresetInstance,
  EngineState,
  EngineSubject,
  EngineSubjectChange
} from './LifeEngineTypes';
import type { PresetAction, PresetField, PresetFieldKind } from './EnginePresetCatalog';
import type { EnginePresetView } from './EnginePresetView';
import { presetLatest } from './EnginePresetView.ts';

export interface EventItem {
  name: string;
  offset: number;
}
export interface Defaults {
  anchorType: string;
  items: EventItem[] | string[];
  ending: boolean;
  recommend: string[];
  leads: number[];
  type: string;
  gap: number | null;
  delta: number | null;
  logic: string;
  fresh: number;
  mode: string;
  role: string;
  unit: string;
  direction: 'in' | 'out';
  statement: boolean;
  finite: boolean;
  shared: boolean;
}
export const DAY = 86400000,
  MIN = 60000;
export const defaults = (s: Scene471): Defaults => JSON.parse(s.defaultsJson) as Defaults;
interface ConfigInstance extends EnginePresetInstance {
  sceneConfig?: Record<string, string>;
}
export const cfg = (p: ConfigInstance): Record<string, string> => p.sceneConfig ?? {};
export function configure(p: ConfigInstance, config: Record<string, string>): void {
  p.sceneConfig = config;
}
export function check(ok: boolean): void {
  need(ok, { code: 'CONFLICT' });
}
export function field(key: string, label: string, kind: PresetFieldKind = 'text', initial?: string, optional = false): PresetField {
  return { key, label, kind, initial, optional };
}
export const date = (key: string, label: string, optional = false): PresetField => field(key, label, 'date', undefined, optional);
export const actual = (): PresetField => field('at', '实际发生时间', 'date', 'now');
export const note = (): PresetField => field('note', '备注（选填）', 'longtext', undefined, true);
export const num = (key: string, label: string, initial?: number | null, optional = false): PresetField =>
  field(key, label, 'number', initial == null ? undefined : String(initial), optional);
export function choice(key: string, label: string, values: string[], labels: string[], initial: string): PresetField {
  return { key, label, kind: 'choice', options: values.map((id, i) => ({ id, label: labels[i] })), initial };
}
export function act(id: string, label: string, fields: PresetField[] = [], targetId?: string): PresetAction {
  return { id: 'e471' + id, label, fields, targetId };
}
export const key = (p: EnginePresetInstance, part: string): string => p.id + ':' + part;
export const group = (e: EngineState, p: EnginePresetInstance, part: string): EngineSubject[] =>
  e.subjects.filter((t) => t.group === key(p, part));
export function sub(
  x: PresetTxn,
  part: string,
  title: string,
  phase: string,
  groupName = 'root',
  plannedAt?: number
): EngineSubject {
  const t: EngineSubject = { id: x.id(part), title, group: x.id(groupName), phase, plannedAt, revision: 0 };
  x.define(t);
  return t;
}
export function reminder(x: PresetTxn, t: EngineSubject, phase?: string): void {
  const p = x.standard('r:' + t.id.slice(x.p.id.length + 1), 'anchor', t.title);
  p.subjectId = t.id;
  p.phase = phase;
  p.anchor = 'planned';
  p.offsetsMinutes = [0];
  p.repeatOnMove = true;
  p.utcOffsetMinutes = Number(cfg(x.p).zone);
  x.policy(p);
}
export function record(
  x: PresetTxn,
  t: EngineSubject,
  metric: string,
  outcome = 'confirmed',
  at = x.now,
  memo = x.val('note')
): void {
  x.cmd({
    op: 'record_life_observation',
    engineObservation: { id: x.fresh('ob'), subjectId: t.id, metric, kind: 'event', outcome, at, memo: memo || undefined }
  });
}
// An anchor case belongs to its previous schedule. Moving a pending reminder must not
// leave a second actionable case behind. Facts attached to that case are never erased.
export function move(x: PresetTxn, t: EngineSubject, change: EngineSubjectChange): void {
  for (const c of x.e.cases)
    if (
      c.subjectId === t.id &&
      c.status === 'open' &&
      x.e.policies.some((p) => p.id === c.policyId && p.kind === 'anchor' && p.id.startsWith(x.id('')))
    ) {
      c.status = 'cancelled';
      c.revision++;
    }
  x.change(t, change);
}
export function confirm(x: PresetTxn, t: EngineSubject, metric: string, at: number, memo = x.val('note')): void {
  const c = x.e.cases.find((i) => i.subjectId === t.id && i.status === 'open' && i.policyId.startsWith(x.id('')));
  if (c)
    x.cmd({
      op: 'complete_life_case',
      targetId: c.id,
      engineRevision: c.revision,
      engineObservation: {
        id: x.fresh('ob'),
        subjectId: t.id,
        kind: 'event',
        metric,
        outcome: 'confirmed',
        at,
        memo: memo || undefined
      }
    });
  else record(x, t, metric, 'confirmed', at, memo);
}
export const latest = (e: EngineState, t: EngineSubject, metric: string): EngineObservationRevision | undefined =>
  presetLatest(e, t.id, metric)[0];
export function voidFact(x: PresetTxn, row: EngineObservationRevision): void {
  x.cmd({ op: 'revise_life_observation', engineObservation: row.observation, engineRevision: row.revision, engineVoid: true });
}
export const zone = (p: EnginePresetInstance): number => Number(cfg(p).zone ?? 0);
export const day = (p: EnginePresetInstance, t: number): number => Math.floor((t + zone(p) * MIN) / DAY);
export const stamp = (p: EnginePresetInstance, t?: number): string =>
  t === undefined ? '未知' : new Date(t + zone(p) * MIN).toISOString().slice(0, 16).replace('T', ' ');
export function timed(p: EnginePresetInstance, t: number, clock: string): number {
  const [h, m] = clock.split(':').map(Number);
  return day(p, t) * DAY + (h * 60 + m - zone(p)) * MIN;
}
export function viewOf(p: EnginePresetInstance, s: Scene471): EnginePresetView {
  return { title: p.title ?? s.name, status: '', active: p.stoppedAt === undefined, lines: [], actions: [], rows: [] };
}
export function optionalDate(x: PresetTxn, k: string, past = false): number | undefined {
  return x.val(k) ? x.date(k, past ? 'past' : 'any') : undefined;
}

// The observation model caps the numeric value at 1e9, while obligations support 1e12 minor units.
// Keep even very large payments as one individually reversible observation, with an explicit unit.
export function cashFact(
  x: PresetTxn,
  t: EngineSubject,
  metric: string,
  kind: 'absolute' | 'delta',
  minor: number,
  currency: string,
  at: number
): void {
  const large = Math.abs(minor) > 100000000000;
  x.obs(t.id, metric, kind, at, minor / (large ? 100000 : 100), large ? 'k' + currency : currency);
}
export function minorOf(o: EngineObservation): number {
  return Math.round((o.value ?? 0) * (o.unit?.startsWith('k') ? 100000 : 100));
}
