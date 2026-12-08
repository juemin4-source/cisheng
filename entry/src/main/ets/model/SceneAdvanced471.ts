import type { Scene471 } from './Scene471Catalog';
import type { PresetField } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import type { EnginePresetView } from './EnginePresetView';
import type { EnginePresetInstance, EngineState } from './LifeEngineTypes';
import type { LifeBook } from './Journal';
import { need, reject } from './EnginePresetApplication.ts';
import { canConnectRoom } from './ChatDrawers.ts';
import { calendarSetup, calendarInstall, calendarAct, calendarView } from './SceneAdvanced471Calendar.ts';
import { modeSetup, modeInstall, modeAct, modeView, systemView, systemSetup, systemAct, systemInstall } from './SceneAdvanced471Modes.ts';
import { timerSetup, timerInstall, timerAct, timerView, rotationSetup, rotationInstall, rotationAct, rotationView } from './SceneAdvanced471Turns.ts';

export function advancedSetup(s:Scene471):PresetField[]{
  switch(s.kind){
    case 'timer':return timerSetup(s);
    case 'shift':case 'window':return calendarSetup(s);
    case 'mode':return modeSetup(s);
    case 'rotation':return rotationSetup(s);
    case 'system':return systemSetup(s);
    default:return [];
  }
}
export function advancedInstall(x:PresetTxn,s:Scene471):void {
  need(x.p.presetId==='scene-'+s.canonical&&canConnectRoom(x.s.book,x.p.roomId));
  switch(s.kind){
    case 'timer':return timerInstall(x);
    case 'shift':case 'window':return calendarInstall(x,s);
    case 'mode':return modeInstall(x,s);
    case 'rotation':return rotationInstall(x);
    case 'system':return systemInstall(x,s);
    default:return reject();
  }
}
export function advancedAct(x:PresetTxn,s:Scene471):void {
  need(x.p.presetId==='scene-'+s.canonical&&canConnectRoom(x.s.book,x.p.roomId)&&x.p.stoppedAt===undefined);
  switch(s.kind){
    case 'timer':return timerAct(x);
    case 'shift':case 'window':return calendarAct(x,s);
    case 'mode':return modeAct(x,s);
    case 'rotation':return rotationAct(x);
    case 'system':return systemAct(x,s);
    default:return reject();
  }
}
export function advancedView(book:LifeBook,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number):EnginePresetView {
  const active=p.stoppedAt===undefined,v:EnginePresetView={title:p.title??s.name,status:active?'使用中':'已停止',active,lines:[],rows:[],actions:[]};
  if(!canConnectRoom(book,p.roomId)||p.presetId!=='scene-'+s.canonical){v.active=false;v.status='不可查看';return v;}
  switch(s.kind){
    case 'system':systemView(book,e,p,s,now,v);break;
    case 'timer':timerView(book,e,p,now,v);break;
    case 'rotation':rotationView(e,p,now,v);break;
    case 'shift':case 'window':calendarView(book,e,p,s,now,v);break;
    case 'mode':modeView(e,p,s,now,v);break;
    default:v.active=false;return v;
  }
  if(!v.active){v.actions=[];for(const row of v.rows)row.actions=[];}
  else if(!v.actions.some(a=>a.id==='a471ModeEnd'||a.id==='a471EndTimer'))v.actions.push({id:'stop',label:'停止这项委托（保留历史）',fields:[]});
  return v;
}
