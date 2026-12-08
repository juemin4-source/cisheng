// Static definitions do not import the business runtime; legacy presets can be loaded independently.
export * from './EnginePresetDefinitions.ts';
import type { EnginePreset } from './EnginePresetDefinitions';
import { ENGINE_PRESETS } from './EnginePresetDefinitions.ts';
import { scene471Preset } from './Scene471Runtime.ts';
export function enginePreset(id:string):EnginePreset|undefined{return ENGINE_PRESETS.find(p=>p.id===id)??scene471Preset(id);}
