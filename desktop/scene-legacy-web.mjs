// Browser projections for the four original delegation presets. The application, not
// these labels, owns recurrence, revisions, payments and the completion history.
import { plusLegacyRequest } from '../entry/src/main/ets/model/PlusPresetSetup.ts';
import { presetMinor } from '../entry/src/main/ets/model/LifePresets.ts';
import { randomUUID } from 'node:crypto';
const f=(key,label,kind,extra={})=>({key,label,kind,...extra});
const choice=(key,label,pairs,initial)=>f(key,label,'choice',{options:pairs.map(([id,label])=>({id,label})),initial});
const span=(key,label,min,max,initial)=>f(key,label,'number',{dayRange:{min,max},initial});
export function legacySetup(p){
  if(p.kind==='monthly')return [span('bill','账单日',1,31,'1'),span('due','还款日',1,31,'20'),choice('lead','提前提醒',[['0','仅当天'],['1','提前一天'],['3','提前三天'],['7','提前一周']],'3')];
  const fields=[f('first',p.dateLabel,'date')];
  if(p.intervalDays)fields.push(span('gap','间隔天数',1,3650,String(p.intervalDays)));
  if(p.kind==='follow_up')fields.push(f('amount','预计退款（元）','number',{optional:true}));
  return fields;
}
export function legacyInstall(id,title,roomId,fields,now,sourceSceneId){
  const preset=plusLegacyRequest(id,{title,roomId,fields},now);
  return preset?{op:'create_life_preset',preset:{...preset,...(sourceSceneId?{sourceSceneId}:{})}}:undefined;
}
const date=n=>new Date(n).toLocaleString('zh-CN',{hour12:false});
const money=n=>'¥'+(n/100).toFixed(2);
const states={open:'待处理',completed:'已确认',closed:'已结束',superseded:'已替代'};
const notices={sent:'已提醒',expired:'提醒已过期',scheduled:'待提醒',closed:'提醒已结束'};
const responses={unknown:'还未到账',declined:'退款被拒',not_needed:'不再需要'};
const act=(id,label,targetId,revision,fields=[])=>({id,label,targetId,revision,fields});
const amount=optional=>f('amount','金额（元）','number',{optional});
export function legacyDetail(r,items){
  const d=r.definition, monthly=d.kind==='monthly',refund=d.kind==='follow_up', recurs=d.kind==='after_completion', active=r.archivedAt===undefined;
  const lines=[`首次提醒：${date(d.dueAt)}`];
  if(d.intervalDays)lines.push(`间隔：${d.intervalDays} 天`);
  if(monthly)lines.push(`账单日：${d.billDay??'未填'} · 还款日：${d.monthDay} · 提前提醒：${d.noticeDays.join('、')} 天`);
  if(d.expectedMinor!==undefined)lines.push(`预计退款：${money(d.expectedMinor)}`);
  const actions=[];
  if(active){actions.push(act('archive',monthly?'停止生成新账期':'停止此提醒',r.id,r.revision??0));if(monthly)actions.push(act('amend','修改以后还款日',r.id,r.revision??0,[span('day','还款日',1,31,String(d.monthDay))]));}
  const rows=items.slice().reverse().map(o=>{
    const parts=[states[o.status],notices[o.notice],`到期 ${date(o.dueAt??o.deliveryAt)}`], actions=[];
    const add=(id,label,fields)=>actions.push(act(id,label,o.id,o.revision,fields));
    if(o.status==='open'){
      add('complete',refund?'确认退款到账':monthly?'确认本期还清':'确认已完成',[f('at','实际发生时间','date',{initial:'now'}),...(refund?[amount(d.expectedMinor===undefined&&!o.payments?.length)]:[])]);
      if(monthly)add('bill','登记本期账单',[amount(false)]);
      if(monthly||refund)add('payment',refund?'登记部分到账':'登记一笔还款',[amount(false)]);
      if(o.notice==='sent'&&active){add('snooze','稍后再提醒',[f('at','下次提醒','date')]);if(refund)add('unknown','还未到账，继续跟进');}
      if(refund)add('declined','退款被拒');
    }else if(active&&recurs&&o.status==='completed')add('reopen','撤回这次确认');
    if(o.status==='open'&&o.notice==='scheduled')parts.push('下次提醒 '+date(o.deliveryAt));
    if(o.response)parts.push(responses[o.response]);
    if(o.amountMinor!==undefined)parts.push('账单 '+money(o.amountMinor));
    for(const p of o.payments??[])parts.push(`${date(p.occurredAt)} ${refund?'到账':'还款'} ${money(p.amountMinor)}`);
    if(o.completion)parts.push('确认于 '+date(o.completion.occurredAt)+(o.completion.actualMinor===undefined?'':' · 实际到账 '+money(o.completion.actualMinor)));
    for(const c of o.revoked??[])parts.push('已撤回确认：'+date(c.occurredAt));
    return {label:o.cycleKey?.startsWith('month:')?'账期':'提醒记录',detail:parts.join(' · '),actions};
  });
  return {title:d.title,active,status:!active?'已停止':monthly||items.some(o=>o.status==='open')?'进行中':'已结束',lines,actions,rows};
}
export function legacyAction(r,a,fields,now){
  const cmd={targetId:a.targetId,delegationRevision:a.revision};
  switch(a.id){
    case 'archive':return {...cmd,op:r.definition.kind==='monthly'?'archive_monthly_delegation':'cancel_delegation_rule'};
    case 'amend':return {...cmd,op:'amend_monthly_delegation',delegationMonthDay:Number(fields.day)};
    case 'snooze':return {...cmd,op:'snooze_delegation',deliveryAt:Number(fields.at)};
    case 'reopen':return {...cmd,op:'reopen_delegation'};
    case 'unknown':case 'declined':return {...cmd,op:'respond_delegation',delegationResponse:a.id};
    case 'complete':case 'payment':case 'bill':{
      const minor=fields.amount?presetMinor(fields.amount):undefined;
      if(fields.amount&&minor===undefined)return;
      if(a.id==='complete')return {...cmd,op:'complete_delegation',occurredAt:fields.at==='now'?now:Number(fields.at),amountMinor:minor};
      return {...cmd,op:'record_delegation_amount',amountMinor:minor,...(a.id==='payment'?{occurredAt:now,delegationEntryId:randomUUID()}:{})};
    }
  }
}
