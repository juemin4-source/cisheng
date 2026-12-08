import type { EnginePresetInstance, EngineState } from './LifeEngineTypes';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import { findScene471 } from './Scene471Catalog.ts';
import { scene471Pausable, scene471Paused, scene471SetPaused } from './Scene471Lifecycle.ts';
import { check } from './SceneEvents471Core.ts';
export function canonical(id: string): string {
  const clean = id === 'MY-rotation' ? 'LS-461' : id.replace(/^scene-/, '');
  return findScene471(clean)?.canonical ?? clean;
}
export function candidates(e: EngineState, p: EnginePresetInstance): EnginePresetInstance[] {
  return (e.presets ?? []).filter((i) => i.id !== p.id && i.roomId === p.roomId && i.stoppedAt === undefined);
}
export function retireList(x: PresetTxn, raw: string, apply = false): void {
  const ids = raw ? raw.split(',') : [];
  need(ids.length <= 30 && new Set(ids).size === ids.length);
  const selected = ids.map((id) => candidates(x.e, x.p).find((p) => p.id === id));
  check(selected.every((p) => !!p && scene471Pausable(x.e, p)));
  if (apply) for (const p of selected) if (p && !scene471Paused(x.e, p, x.now)) scene471SetPaused(x, p, true);
}
