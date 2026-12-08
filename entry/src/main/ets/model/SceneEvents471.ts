import type { Scene471 } from './Scene471Catalog';
import type { PresetField } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import type { EnginePresetInstance, EngineState } from './LifeEngineTypes';
import type { LifeBook } from './Journal';
import type { EnginePresetView } from './EnginePresetView';
import { canConnectRoom } from './ChatDrawers.ts';
import { configure, viewOf } from './SceneEvents471Core.ts';
import { listSetup, listInstall, listAct, listView } from './SceneEvents471Lists.ts';
import { termSetup, termInstall, termAct, termView } from './SceneEvents471Terms.ts';
import { dualSetup, dualInstall, dualAct, dualView } from './SceneEvents471Dual.ts';
import { billSetup, billInstall, billAct, billView } from './SceneEvents471Bills.ts';
export { eventsMaterializeBills } from './SceneEvents471Bills.ts';
export function eventsSetup(s: Scene471): PresetField[] {
  switch (s.kind) {
    case 'event':
    case 'asset':
    case 'plan':
      return listSetup(s);
    case 'expiry':
    case 'contract':
    case 'handoff':
      return termSetup(s);
    case 'dual':
      return dualSetup(s);
    case 'bill':
      return billSetup(s);
    default:
      throw new Error('Unsupported event scene');
  }
}
export function eventsInstall(x: PresetTxn, s: Scene471): void {
  configure(x.p, { zone: String(x.r.utcOffsetMinutes ?? 0) });
  switch (s.kind) {
    case 'event':
    case 'asset':
    case 'plan':
      return listInstall(x, s);
    case 'expiry':
    case 'contract':
    case 'handoff':
      return termInstall(x, s);
    case 'dual':
      return dualInstall(x);
    case 'bill':
      return billInstall(x, s);
    default:
      throw new Error('Unsupported event scene');
  }
}
// The application checks instance revision, exact target and this view's form before opening the transaction.
export function eventsAct(x: PresetTxn, s: Scene471): void {
  const a = (x.r.action ?? '').slice(4);
  switch (s.kind) {
    case 'event':
    case 'asset':
    case 'plan':
      return listAct(x, s, a);
    case 'expiry':
    case 'contract':
    case 'handoff':
      return termAct(x, s, a);
    case 'dual':
      return dualAct(x, a);
    case 'bill':
      return billAct(x, a);
    default:
      throw new Error('Unsupported event scene');
  }
}
import type { DelegationState } from './DelegationTypes';
export function eventsView(book: LifeBook, e: EngineState, p: EnginePresetInstance, s: Scene471, now: number, delegations?: DelegationState): EnginePresetView {
  const v = viewOf(p, s);
  if (!canConnectRoom(book, p.roomId)) {
    v.active = false;
    v.status = '不可访问';
    return v;
  }
  switch (s.kind) {
    case 'event':
    case 'asset':
    case 'plan':
      listView(e, p, s, v, delegations);
      break;
    case 'expiry':
    case 'contract':
    case 'handoff':
      termView(e, p, s, v, now);
      break;
    case 'dual':
      dualView(e, p, v, now);
      break;
    case 'bill':
      billView(e, p, v, now);
      break;
    default:
      throw new Error('Unsupported event scene');
  }
  if (p.stoppedAt !== undefined) {
    v.active = false;
    v.actions = [];
    for (const r of v.rows) r.actions = [];
  }
  return v;
}
