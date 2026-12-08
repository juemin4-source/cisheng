import type { Scene471 } from './Scene471Catalog';
import type { PresetField } from './EnginePresetCatalog';
import type { PresetTxn } from './EnginePresetApplication';
import { need } from './EnginePresetApplication.ts';
import type { EngineObservationRevision, EnginePresetInstance, EngineState } from './LifeEngineTypes';
import type { EnginePresetView } from './EnginePresetView';
import { action, actual, choice, config, dayInput, defaults, ensure, event, field, gapField, lastOf, live, mainSubject, morning, pending, schedule, stamp, voidFact } from './SceneRhythm471Core.ts';

export function followFields(s:Scene471):PresetField[] {
  const d=defaults(s);const f=[field('object','具体在等什么？'),field('person','对方称呼（选填）','text',undefined,true),
    field('priorAction','此前已经做过什么（选填，不算作今天新跟进）','text',undefined,true),field('priorAt','该行动的实际时间（填写已有行动时必填）','date',undefined,true),
    choice('mode','跟进方式',['ask','deadline','memo'],['隔段时间问问','有约定期限','只记着，不催'],d.mode??'ask'),gapField(d.gap),
    field('first','首次核实（定期跟进；留空为一周后）','date',undefined,true),field('dueDate','约定期限（期限模式必填）','date',undefined,true)];
  if(d.trackAmount)f.push(field('unit','计量单位／币种','text',d.unit),field('total','已知总额或总量（未知请留空）','number',undefined,true));return f;
}
const operations=['r471FollowTotal','r471Part','r471FollowWait','r471FollowAsked','r471FollowLater','r471FollowDone','r471FollowStop'];
function scale(unit:string):number {return /^[A-Z]{3}$/.test(unit)?100:100000000;}
function amount(x:PresetTxn,key:string,unit:string,positive:boolean):number {
  const n=x.n(key,0,1e9,false),s=scale(unit),frac=x.val(key).split('.')[1]??'';
  need(frac.replace(/0+$/,'').length<=(s===100?2:8)&&Number.isSafeInteger(Math.round(n*s))&&(!positive||n>0));return n;
}
function unitKey(unit:string):string {return /^[A-Za-z0-9_:-]{1,100}$/.test(unit)?unit:unit==='件'?'piece':'r471_unit';}
export function followInstall(x:PresetTxn,s:Scene471):void {
  const c=config(x.p),d=defaults(s),sub=mainSubject(x);c.object=x.label('object');if(x.val('person'))c.person=x.label('person');
  c.mode=x.val('mode');need(['ask','deadline','memo'].includes(c.mode));c.gap=String(x.n('gap',1,3650));
  need((c.mode==='ask'||!x.val('first'))&&(c.mode==='deadline'||!x.val('dueDate')));
  if(c.mode==='ask')c.first=String(x.val('first')?morning(x.p,dayInput(x,'first')):morning(x.p,x.now,7));
  if(c.mode==='deadline')c.first=String(morning(x.p,dayInput(x,'dueDate')));
  if(d.trackAmount){c.unit=x.label('unit');if(x.val('total'))x.absolute(sub,'r471InitialTotal',amount(x,'total',c.unit,false),unitKey(c.unit));}
  need(!!x.val('priorAction')===!!x.val('priorAt'));
  if(x.val('priorAction'))event(x,sub,'r471PriorAction',x.date('priorAt','past'),x.label('priorAction'));
  schedule(x,c.first?Number(c.first):undefined);
}
interface FollowState {received:number;total?:number;phase:string;next?:number;last?:EngineObservationRevision}
function followState(e:EngineState,p:EnginePresetInstance):FollowState {
  const c=config(p),s=scale(c.unit??''),rows=live(e,p.id+':main');let received=0,total:number|undefined,phase='ready',next=c.first?Number(c.first):undefined;
  for(const r of rows){const o=r.observation;switch(o.metric){
    case 'r471InitialTotal':case 'r471FollowTotal':total=o.value;break;
    case 'r471Part':received+=Math.round(o.value!*s);if(total!==undefined&&received===Math.round(total*s))phase='done';break;
    case 'r471FollowDone':phase='done';break;
    case 'r471FollowStop':phase='stopped';break;
    case 'r471FollowLater':next=Number(o.memo);break;
    case 'r471FollowAsked':case 'r471FollowWait':next=c.mode==='memo'?undefined:morning(p,o.at,Number(c.gap));break;
  }}return {received:received/s,total,phase,next:phase==='ready'?next:undefined,last:lastOf(rows,operations)};
}
export function followAct(x:PresetTxn,s:Scene471):void {
  const a=x.r.action??'',c=config(x.p),sub=mainSubject(x),state=followState(x.e,x.p),tracked=defaults(s).trackAmount===true;
  if(a==='r471FollowUndo'){
    if(!state.last||state.last.observation.id!==x.r.target)return ensure(false);
    const note=live(x.e,sub.id).find(r=>r.observation.id===state.last!.observation.id+':note');if(note)voidFact(x,note);voidFact(x,state.last);
  }else{
    ensure(state.phase==='ready');
    if(a==='r471FollowTotal'||a==='r471Part'){
      need(tracked);const part=a==='r471Part',n=amount(x,'amount',c.unit,part),q=scale(c.unit),sum=Math.round(state.received*q)+Math.round(n*q);
      if(part){need(Number.isSafeInteger(sum)&&sum/q<=1e9&&(state.total===undefined||sum<=Math.round(state.total*q)));}
      else need(n>=state.received);
      const id=x.fresh('ob');x.cmd({op:'record_life_observation',engineObservation:{id,subjectId:sub.id,metric:a,kind:part?'delta':'absolute',at:x.now,value:n,unit:unitKey(c.unit)}});
      const memo=x.val('note');if(part&&memo)x.cmd({op:'record_life_observation',engineObservation:{id:id+':note',subjectId:sub.id,metric:'r471PartMemo',kind:'event',at:x.now,outcome:'confirmed',memo}});
    }else if(a==='r471FollowAsked'){
      const at=x.date('date','past'),rows=live(x.e,sub.id);
      ensure(at>=(lastOf(rows,['r471PriorAction'])?.observation.at??0)&&at>(lastOf(rows,['r471FollowAsked'])?.observation.at??0));
      event(x,sub,a,at,x.val('note')||undefined,undefined,pending(x));
    }else if(a==='r471FollowLater'){
      const next=morning(x.p,dayInput(x,'date','notPast'));ensure(c.mode!=='memo'&&next!==state.next);
      event(x,sub,a,x.now,String(next));
    }else{
      need(a==='r471FollowWait'||a==='r471FollowDone'||a==='r471FollowStop');
      if(a==='r471FollowDone')ensure(!tracked||state.total!==undefined&&state.total===state.received);
      event(x,sub,a,x.now,undefined,undefined,a==='r471FollowStop'?undefined:pending(x));
    }
  }
  const result=followState(x.e,x.p);schedule(x,result.next,result.phase,a==='r471FollowWait'||a==='r471FollowAsked'||a==='r471FollowUndo'&&state.phase!=='ready');
}
export function followView(e:EngineState,p:EnginePresetInstance,s:Scene471,v:EnginePresetView):void {
  const d=defaults(s),c=config(p),state=followState(e,p);v.status=state.phase==='done'?'已确认结果':state.phase==='stopped'?'已停止跟进，未确认结清':state.received>0?'已部分确认，继续等待':'等待实际结果';
  v.lines.push(c.object+(c.person?' · '+c.person:''),c.mode==='deadline'?'约定期限：'+stamp(p,Number(c.first)):c.mode==='memo'?'只记着，不催':'定期跟进');
  if(state.next!==undefined)v.lines.push('下次核实：'+stamp(p,state.next));
  if(d.trackAmount)v.lines.push((d.direction==='out'?'向对方':'从对方')+'已确认'+(d.label??'结果')+'：'+state.received+' / '+(state.total??'未知')+' '+c.unit);
  if(state.phase==='ready'){
    if(d.trackAmount)v.actions.push(action('FollowTotal','核实总量',[field('amount','实际总量 · '+c.unit,'number')]),action('Part','确认一部分'+(d.label??''),[field('amount','本次实际数量 · '+c.unit,'number'),field('note','备注（选填）','text',undefined,true)]));
    if(!d.trackAmount||state.total!==undefined&&state.total===state.received)v.actions.push(action('FollowDone','已收到结果'));
    v.actions.push(action('FollowAsked','记录实际询问（不代发消息）',[actual(),field('note','实际跟进备注（选填）','text',undefined,true)]));
    if(c.mode!=='memo')v.actions.push(action('FollowLater','另约下次核实（不算作已询问）',[field('date','下次核实日期','date')]));
    v.actions.push(action('FollowWait','还在等待'),action('FollowStop','停止跟进（不代表完成）'));
  }
  if(state.last)v.actions.push(action('FollowUndo','撤销最近一次跟进',[],state.last.observation.id));
}
