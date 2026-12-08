import type { DelegationDefinition, DelegationKind, DelegationState } from './DelegationTypes';
import { scene471AcceptsSource } from './Scene471Routing.ts';
import { ENGINE_PRESETS } from './EnginePresetDefinitions.ts';
import { enginePreset } from './EnginePresetCatalog.ts';
import type { LifeNote } from './Journal';

export interface LifePreset {
  id: string; benchmark: string; kind: DelegationKind | 'engine'; title: string; category: string; summary: string;
  dateLabel: string; icon: string; keywords: string; intervalDays?: number;
}
export interface LifePresetInput {
  id: string; sourceSceneId?:string; version: 1; roomId: string; title: string; dueAt: number;
  intervalDays?: number; utcOffsetMinutes?: number; monthDay?: number; advanceNotice?: boolean; billDay?: number; advanceDays?: number; expectedMinor?: number;
}
// Reviewed adapters, not the Excel analogy column. These are deliberately not separate schedulers.
export const LIFE_PRESETS: LifePreset[] = [
  {id:'LS-071',benchmark:'LC01',kind:'once',title:'取快递',category:'日常',summary:'到选定时间提醒一次。可以晚点再提醒，取到之后手动确认。',dateLabel:'提醒时间',icon:'files',keywords:'包裹 驿站 签收 一次性'},
  {id:'LS-157',benchmark:'LC02',kind:'after_completion',title:'更换床单',category:'家务',summary:'第一次按你选的时间提醒，之后从每次实际更换的时间起重新计算，不按固定双周。',dateLabel:'第一次提醒',icon:'clock',keywords:'换床单 清洁 家务 完成后',intervalDays:14},
  {id:'LS-313',benchmark:'LC03',kind:'monthly',title:'信用卡还款',category:'财务',summary:'每月单独记录账单与已还金额，旧账单不会被下月覆盖。只做提醒和记账，不会自动付款。',dateLabel:'首期还款日提示时间',icon:'note',keywords:'账单 支出 月度 每月 银行 还款'},
  {id:'LS-095',benchmark:'LC04',kind:'follow_up',title:'退款跟进',category:'消费',summary:'到点询问退款进展。选择「还没到账」才安排下一次跟进；撤掉提醒不会记成退款到账。',dateLabel:'第一次询问',icon:'bell',keywords:'售后 退款 退货 追踪 到账',intervalDays:3},
  ...ENGINE_PRESETS
];
export function lifePreset(id:string):LifePreset|undefined {return LIFE_PRESETS.find(p=>p.id===id)??(id.startsWith('scene-')?enginePreset(id):undefined);}
export function searchLifePresets(query:string):LifePreset[] {
  const terms=query.trim().toLowerCase().split(/\s+/).filter(x=>x.length>0);
  return LIFE_PRESETS.filter(p=>{
    const text=[p.title,p.category,p.keywords,p.id,p.benchmark].join(' ').toLowerCase();
    return terms.every(term=>text.includes(term));
  });
}
const baseFields=['id','sourceSceneId','version','roomId','title','dueAt'];
export function presetDefinition(input:LifePresetInput|undefined):DelegationDefinition|undefined {
  if(!input||input.version!==1||typeof input.id!=='string'||!scene471AcceptsSource(input.id,input.sourceSceneId))return undefined;
  const preset=lifePreset(input.id);
  if(!preset||preset.kind==='engine')return undefined;
  let fields=baseFields;
  const d:DelegationDefinition={kind:preset.kind,version:1,title:input.title,roomId:input.roomId,dueAt:input.dueAt,graceMinutes:1440};
  if(preset.kind==='after_completion'||preset.kind==='follow_up'){
    fields=fields.concat(['intervalDays']);
    d.intervalDays=input.intervalDays;
    if(preset.kind==='follow_up'){
      fields=fields.concat(['expectedMinor']);
      d.currency='CNY';
      if(input.expectedMinor!==undefined)d.expectedMinor=input.expectedMinor;
    }
  }
  if(preset.kind==='monthly'){
    fields=fields.concat(['utcOffsetMinutes','monthDay','advanceNotice','billDay','advanceDays']);
    if(!Number.isSafeInteger(input.utcOffsetMinutes)||!Number.isSafeInteger(input.monthDay))return undefined;
    if(input.advanceDays===undefined?typeof input.advanceNotice!=='boolean':input.advanceNotice!==undefined||![0,1,3,7].includes(input.advanceDays))return undefined;
    if(input.billDay!==undefined&&(!Number.isInteger(input.billDay)||input.billDay<1||input.billDay>31))return undefined;
    // The first actual date must match the requested day (or the last day of a short month).
    const offset=input.utcOffsetMinutes??0;
    const first=new Date(input.dueAt+offset*60000);
    const last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
    if(first.getUTCDate()!==Math.min(input.monthDay??0,last))return undefined;
    d.utcOffsetMinutes=offset;d.monthDay=input.monthDay;d.currency='CNY';
    const lead=input.advanceDays??(input.advanceNotice?3:0);d.noticeDays=lead?[lead,0]:[0];
    if(input.billDay!==undefined)d.billDay=input.billDay;
  }
  return Object.keys(input).every(k=>fields.includes(k))?d:undefined;
}
// Empty means unknown, never a zero amount. Conversion does not round floating point money.
export function presetMinor(text:string):number|undefined {
  const value=text.trim();
  if(!/^\d{1,11}(\.\d{1,2})?$/.test(value))return undefined;
  const parts=value.split('.');
  const minor=Number(parts[0])*100+Number(((parts[1]??'')+'00').slice(0,2));
  return minor<=1e12?minor:undefined;
}
export function presetOccurrenceForNote(state:DelegationState,note:LifeNote):string {
  if(note.kind!=='chat_rule'||!note.id.startsWith('delegation-notice:'))return '';
  const delivery=state.deliveries.find(d=>d.id===note.id&&d.occurrenceId===note.ref&&d.roomId===note.room);
  if(!delivery)return '';
  const item=state.occurrences.find(o=>o.id===delivery.occurrenceId);
  return item&&state.rules.some(r=>r.id===item.ruleId&&r.presetId!==undefined)?item.id:'';
}

export function canRespondToPresetNote(state:DelegationState,note:LifeNote):boolean {
  const id=presetOccurrenceForNote(state,note);if(!id||note.hidden)return false;
  const item=state.occurrences.find(o=>o.id===id), delivery=state.deliveries.find(d=>d.id===note.id);
  if(!item||item.status!=='open'||item.notice!=='sent'||item.noticeIndex!==delivery?.noticeIndex)return false;
  const rule=state.rules.find(r=>r.id===item.ruleId);
  return !!rule&&(rule.roomId??rule.definition.roomId)===note.room&&(rule.archivedAt===undefined||rule.definition.kind==='monthly');
}
