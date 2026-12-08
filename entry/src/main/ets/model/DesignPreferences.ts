import { LIFE_TONES, LIFE_TYPE_SIZES, LIFE_MATERIALS } from './SettingsDesign.ts';
import type { LifeTone, LifeTypeSize, LifeMotionMaterial } from './SettingsDesign.ts';

// Settings 01's portable schema contains only design choices, never journal data.
export interface LifeDesignPreferences {
  version: number; tone: string; size: string; frequency: number; damping: number; compression: number; reduce: boolean;
}
export const DESIGN_CONFIG_MAX = 4096;
export function defaultDesignPreferences(): LifeDesignPreferences {
  return { version: 1, tone: 'original', size: 'normal', frequency: 5.2, damping: 1, compression: 1.5, reduce: false };
}
export function copyDesignPreferences(prefs: LifeDesignPreferences): LifeDesignPreferences {
  return { version: prefs.version, tone: prefs.tone, size: prefs.size, frequency: prefs.frequency,
    damping: prefs.damping, compression: prefs.compression, reduce: prefs.reduce };
}
export function designTone(id: string): LifeTone { return LIFE_TONES.find((x: LifeTone): boolean => x.id === id) ?? LIFE_TONES[0]; }
export function designSize(id: string): LifeTypeSize { return LIFE_TYPE_SIZES.find((x: LifeTypeSize): boolean => x.id === id) ?? LIFE_TYPE_SIZES[1]; }
export function designMaterial(id: string): LifeMotionMaterial { return LIFE_MATERIALS.find((x: LifeMotionMaterial): boolean => x.id === id) ?? LIFE_MATERIALS[0]; }
export function selectedMaterial(prefs: LifeDesignPreferences): string {
  return LIFE_MATERIALS.find((x: LifeMotionMaterial): boolean => Math.abs(x.frequency - prefs.frequency) < 0.00001 &&
    Math.abs(x.damping - prefs.damping) < 0.00001 && Math.abs(x.compression - prefs.compression) < 0.00001)?.id ?? '';
}
function boundedDesignValue(n: number, lo: number, hi: number): number {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error('手感参数格式不正确');
  return Math.max(lo, Math.min(hi, n));
}
export function normalizeDesignPreferences(prefs: LifeDesignPreferences): LifeDesignPreferences {
  if (!prefs || typeof prefs !== 'object' || prefs.version !== 1) throw new Error('不支持此配置版本');
  if (!LIFE_TONES.some((x: LifeTone): boolean => x.id === prefs.tone) ||
      !LIFE_TYPE_SIZES.some((x: LifeTypeSize): boolean => x.id === prefs.size) || typeof prefs.reduce !== 'boolean') {
    throw new Error('无法识别色调、字号或动效开关');
  }
  return { version: 1, tone: prefs.tone, size: prefs.size,
    frequency: boundedDesignValue(prefs.frequency, 3, 8), damping: boundedDesignValue(prefs.damping, 0.65, 1.25),
    compression: boundedDesignValue(prefs.compression, 0, 4), reduce: prefs.reduce };
}
export function importDesignPreferences(text: string): LifeDesignPreferences {
  if (text.length > DESIGN_CONFIG_MAX) throw new Error('配置过长');
  let parsed: LifeDesignPreferences;
  try { parsed = JSON.parse(text) as LifeDesignPreferences; }
  catch { throw new Error('请粘贴有效的 JSON 配置'); }
  return normalizeDesignPreferences(parsed);
}
export function exportDesignPreferences(prefs: LifeDesignPreferences): string {
  return JSON.stringify(normalizeDesignPreferences(prefs), null, 2);
}
