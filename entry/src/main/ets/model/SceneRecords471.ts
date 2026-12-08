import type { Scene471 } from './Scene471Catalog';
import type { LifeBook } from './Journal';
import type { EnginePresetInstance, EngineState, EngineSubject } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import type { PresetField } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need, reject } from './EnginePresetApplication.ts';
import { baseView, choice, config, DAY, defaults, field, main, offset, stamp } from './SceneRecords471Common.ts';
import { inventoryAct, inventorySetup, inventoryView, stockEpoch, stockGate } from './SceneRecords471Inventory.ts';
import { listAct, listView } from './SceneRecords471Lists.ts';
import { photoAct, photoView, pointFields, recordAct, recordView, savePoint, sessionAct, sessionView } from './SceneRecords471Entries.ts';
import { recallAct, recallView, reportAct, reportView, setSources } from './SceneRecords471Sources.ts';
export { recordsHasPendingOrders } from './SceneRecords471Inventory.ts';

export function recordsSetup(s:Scene471):PresetField[]{
  const d=defaults(s);
  if(s.kind==='inventory')return inventorySetup(d);
  if(s.kind==='record')return d.mode==='text'?[]:[field('unit','记录单位','text',d.unit)];
  if(s.kind==='checkpoint')return [field('object','活动 / 项目名称','text',d.object),field('drawer','活动使用的计时抽屉','drawer'),...pointFields()];
  const cadence=[field('gap','间隔（天）','number',String(d.gap)),field('first','首次邀请（留空按间隔计算）','date',undefined,true)];
  const sources=field('sources','明确选择本聊天中的来源（可空）','presetLinks',undefined,true);
  if(s.kind==='belongings')return d.locationOnly?[]:cadence;
  if(s.kind==='photo')return cadence;
  if(s.kind==='patrol')return d.mode==='expiry'?[...cadence,field('lead','临期提前天数','number',String(d.lead))]:cadence;
  if(s.kind==='recall')return [...cadence,field('minAge','至少多久以前（天）','number',String(d.minAge)),field('cool','同一内容冷却天数','number',String(d.cool)),sources];
  if(s.kind==='report'){
    // Pending receivables/bills start with the balance window; keep archival defaults and saved scopes intact.
    const scope=s.canonical==='LS-338'||s.canonical==='LS-339'?'future':d.scope;
    return [...cadence,choice('scope','观察方向',['past','future'],['过去记录','未来安排'],scope),field('window','窗口天数','number',String(d.window)),sources];
  }
  return reject();
}
export function recordsInstall(x:PresetTxn,s:Scene471):void{
  const d=defaults(s);x.p.sceneConfig={offset:String(x.r.utcOffsetMinutes??0)};const c=config(x.p);
  const t:EngineSubject={id:x.id('main'),group:x.id('group'),title:x.p.title??s.name,revision:0};
  if(s.kind==='inventory'){
    t.title=x.label('object');t.phase='quiet';x.define(t);stockEpoch(x,d);
    if(!d.observeOnly)x.anchor('stock-low',t.id,'库存已到补货线，请核实','phase',[0],'low');stockGate(x,d);return;
  }
  if(s.kind==='record'){if(d.mode!=='text'){c.unit=x.label('unit');need(c.unit.length<=16);}x.define(t);return;}
  if(s.kind==='checkpoint'){t.title=x.label('object');t.drawerId=x.drawer();t.plannedAt=x.now;x.define(t);if(x.val('point')||x.val('nextStep')||x.val('fileRef'))savePoint(x);return;}
  if(s.kind==='belongings'&&d.locationOnly){x.define(t);return;}
  need(['belongings','patrol','photo','recall','report'].includes(s.kind));c.gap=String(x.n('gap',1,3650));t.plannedAt=x.val('first')?x.date('first'):x.now+Number(c.gap)*DAY;
  if(s.kind==='patrol'&&d.mode==='expiry')c.lead=String(x.n('lead',0,3650));
  if(s.kind==='recall'){c.minAge=String(x.n('minAge',0,36500));c.cool=String(x.n('cool',1,36500));setSources(x,s);}
  if(s.kind==='report'){c.window=String(x.n('window',1,3660));c.scope=x.val('scope');need(['past','future'].includes(c.scope));setSources(x,s);}
  x.define(t);
  // A generic time-only alarm for recall would fire for an empty or newly revoked pool. Never broaden it to all room notes.
  if(s.kind==='recall'){
    const r=x.standard('recall-invite','digest','有一份你授权的旧记录可以回顾');r.startsAt=t.plannedAt;r.cooldownDays=1;x.policy(r);
  }else{
    const rule=x.standard('invite','anchor','有一项'+s.name+'可以核实');rule.subjectId=t.id;rule.anchor='planned';rule.offsetsMinutes=[0];rule.repeatOnMove=true;x.policy(rule);
  }
}
export function recordsAct(x:PresetTxn,s:Scene471):void{
  switch(s.kind){case 'inventory':return inventoryAct(x,defaults(s));case 'record':return recordAct(x,s);case 'checkpoint':return sessionAct(x);
    case 'belongings':case 'patrol':return listAct(x,s);case 'photo':return photoAct(x);case 'recall':return recallAct(x,s);case 'report':return reportAct(x,s);default:return reject();}
}
export function recordsView(book:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number):EnginePresetView{
  const v=baseView(p,s),t=main(e,p);if(!t)return v;
  if(t.plannedAt&&s.kind!=='checkpoint'){v.lines.push('下次邀请：'+stamp(t.plannedAt,offset(p)));v.status=t.plannedAt<=now?'本轮可核实':'等待下次邀请';}
  switch(s.kind){case 'inventory':inventoryView(v,e,p,defaults(s));break;case 'record':recordView(v,e,p,s);break;case 'checkpoint':sessionView(v,book,e,p,now);break;
    case 'belongings':case 'patrol':listView(v,e,p,s,now);break;case 'photo':photoView(v,book,e,p,now);break;case 'recall':recallView(v,book,e,p,s,now);break;case 'report':reportView(v,book,e,p,s,now);break;}
  return v;
}
