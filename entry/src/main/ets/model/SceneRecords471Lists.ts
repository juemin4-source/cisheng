import type { Scene471 } from './Scene471Catalog';
import type { EngineState, EnginePresetInstance, EngineSubject } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import type { PresetTxn } from './EnginePresetApplication';
import type { PresetField } from './EnginePresetCatalog';
import { need, reject } from './EnginePresetApplication.ts';
import { action, choice, config, conflict, DAY, data, defaults, event, facts, field, group, memo, nextDue, offset, row, stamp, target, when } from './SceneRecords471Common.ts';
import type { Config } from './SceneRecords471Common';

interface Item { t:EngineSubject; values:Config; note:string; result:string; active:boolean; at:number }
interface Round {id:string; at:number; lines:string[]}
function describe(i:Item,mode:string,off:number,now:number,lead:number):string{
  const v=i.values;
  if(mode==='thing')return (v.place||'位置待核实')+' · '+stamp(i.at,off)+(i.note?' · '+i.note:'');
  if(mode==='stock')return (v.qty===''?'数量未知':v.qty)+' '+(v.unit??'');
  if(mode==='expiry'){
    if(!v.expiry)return '期限未知';const d=stamp(Number(v.expiry),off).slice(0,10);
    return d+(d<=stamp(now,off).slice(0,10)?' · 已到日期':d<=stamp(now+lead*DAY,off).slice(0,10)?' · 临近日期':'');
  }
  return '核实状态';
}
// A round is a boundary in the append-only observations, not a mutable copy of the item list.
function project(e:EngineState,p:EnginePresetInstance,mode:string){
  const all=new Map(group(e,p,'items').map(t=>[t.id,t])),items=new Map<string,Item>(),rounds:Round[]=[];
  const head=p.id+':main',off=offset(p),lead=Number(config(p).lead??0);
  for(const r of facts(e,k=>k===head||all.has(k))){const o=r.observation;
    if(o.metric==='d471Round'&&o.subjectId===head){
      const lines:string[]=[];for(const i of items.values()){
        if(i.active||i.result==='已移出')lines.push(i.t.title+' · '+describe(i,mode,off,o.at,lead)+' · '+i.result);i.result='';
      }
      rounds.push({id:o.id,at:o.at,lines});continue;
    }
    if(o.metric!=='d471Item')continue;
    const v=data(r),t=all.get(o.subjectId);if(!t)continue;
    if(o.outcome==='add'){items.set(t.id,{t,values:v,note:v.note??'',result:'',active:true,at:o.at});continue;}
    const i=items.get(t.id);if(!i)continue;
    if(o.outcome==='update'){i.values={...i.values,...v};i.at=o.at;}
    if(o.outcome==='result'){i.result=v.result;i.active=v.result!=='已移出';}
    if(o.outcome==='restore'){i.result='';i.active=true;}
  }
  return {items:Array.from(items.values()),rounds};
}
function valueFields(mode:string):PresetField[]{
  if(mode==='thing')return [field('place','存放位置（未知可空）','text','',true),when()];
  if(mode==='stock')return [field('qty','实际数量（未知留空）','number',undefined,true),field('unit','单位','text',undefined,true)];
  if(mode==='expiry')return [field('expiry','实际到期日期（未知留空）','date',undefined,true)];return [];
}
function values(x:PresetTxn,mode:string):Config{
  if(mode==='thing')return {place:x.val('place')};
  if(mode==='expiry')return {expiry:x.val('expiry')?String(x.date('expiry')):''};
  if(mode==='stock')return {qty:x.val('qty')?String(x.n('qty',0,1e9,false)):'',unit:x.val('unit')};return {};
}
function options(mode:string):string[]{return mode==='thing'?['找到','未找到','未知','已移出']:['已核实','需处理','未知','已移出'];}
function ready(items:Item[]):boolean{const active=items.filter(i=>i.active);return active.length>0&&active.every(i=>!!i.result);}
export function listAct(x:PresetTxn,s:Scene471):void{
  const d=defaults(s),mode=s.kind==='belongings'?'thing':d.mode??'review',a=x.r.action;
  if(a==='d471ItemAdd'){
    const name=x.label('name'),v=values(x,mode),at=mode==='thing'?x.date('at','past'):x.now;
    if(mode==='thing')v.note=x.val('note');const id=x.fresh('item');x.define({id,title:name,group:x.id('items'),revision:0});event(x,id,'d471Item','add',v,at);return;
  }
  if(a==='d471FinishRound'){
    need(!d.locationOnly&&ready(project(x.e,x.p,mode).items),conflict);event(x,x.id('main'),'d471Round','closed');nextDue(x);return;
  }
  const t=target(x,'items');
  if(a==='d471ItemRestore'){need(mode==='thing'&&!!t.archived,conflict);x.change(t,{archived:false});event(x,t.id,'d471Item','restore');return;}
  need(!t.archived,conflict);
  if(a==='d471ItemResult'){const result=x.val('result');need(options(mode).includes(result));event(x,t.id,'d471Item','result',{result});if(result==='已移出')x.change(t,{archived:true});return;}
  if(a==='d471ItemUpdate'&&mode!=='review'){const v=values(x,mode);event(x,t.id,'d471Item','update',v,mode==='thing'?x.date('at','past'):x.now);return;}reject();
}
export function listView(v:EnginePresetView,e:EngineState,p:EnginePresetInstance,s:Scene471,now:number):void{
  const d=defaults(s),mode=s.kind==='belongings'?'thing':d.mode??'review',z=project(e,p,mode),forms=valueFields(mode),off=offset(p);
  v.hasSearch=true;v.actions.push(action('ItemAdd',mode==='thing'?'登记物品':'新增独立条目',[field('name','名称'),...forms,...(mode==='thing'?[memo()]:[])]));
  v.lines.push(d.locationOnly?'仅记录物品位置，不发盘点提醒':'本轮待核实 '+z.items.filter(i=>i.active&&!i.result).length+' 项 · 已完成 '+z.rounds.length+' 轮');
  for(const i of z.items){const id=i.t.id,acts=!i.active?(mode==='thing'?[action('ItemRestore','恢复物品',[],id)]:[]):[
    ...(mode==='review'?[]:[action('ItemUpdate',mode==='thing'?'核实位置':'更新条目',forms.map(f=>({...f,initial:i.values[f.key]||f.initial})),id)]),action('ItemResult','核实 / 移出',[choice('result','实际结果',options(mode))],id)];
    v.rows.push(row(id,i.t.title,describe(i,mode,off,now,Number(config(p).lead??0))+' · '+(!i.active?'已移出':i.result||'待核实'),acts));
  }
  if(!d.locationOnly&&ready(z.items))v.actions.push(action('FinishRound','保存本轮盘点'));
  for(const r of z.rounds.slice().reverse())v.rows.push(row(r.id,'历史盘点 · '+stamp(r.at,off),r.lines.join('\n')));
}
