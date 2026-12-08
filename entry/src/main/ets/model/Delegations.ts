import { scene471RestoresSource } from './Scene471Routing.ts';
import { canConnectRoom } from './ChatDrawers.ts';
import { lifePreset, presetDefinition } from './LifePresets.ts';
import { DELEGATION_DAY as day, delegationMonth as monthSerial, delegationMonthDue as monthDue } from './DelegationSchedule.ts';
import { record } from './Journal.ts';
import type { LifeCommand, LifeReply, LifeRuntime, LifeStoredState } from './LifeContracts';
import type { DelegationDefinition, DelegationOccurrence, DelegationRule, DelegationState } from './DelegationTypes';

const minute = 60000, maxAt = 253402300799000, maxGraceMinutes = 43200;
const basic = ['kind','version','title','roomId','dueAt','graceMinutes'];
const ops = ['create_delegation','create_life_preset','cancel_delegation_rule','snooze_delegation','complete_delegation','refresh_delegations','reopen_delegation','respond_delegation','assign_delegation','record_delegation_amount','amend_monthly_delegation','archive_monthly_delegation'];
function integer(value: number | undefined, lo: number, hi: number): boolean {
  return value !== undefined && Number.isSafeInteger(value) && value >= lo && value <= hi;
}
function timestamp(value: number | undefined): boolean { return integer(value,1,maxAt); }
function token(value: string | undefined): boolean { return typeof value === 'string' && /^[A-Za-z0-9_:-]{1,100}$/.test(value); }
function validDefinition(d: DelegationDefinition | undefined): boolean {
  if (!d || d.version !== 1 || typeof d.title !== 'string' || !d.title.trim() || d.title.length > 120 || !token(d.roomId) || !timestamp(d.dueAt) || !integer(d.graceMinutes,1,maxGraceMinutes)) return false;
  let fields = basic;
  if (d.kind === 'after_completion' || d.kind === 'follow_up') {
    if (!integer(d.intervalDays,1,3650)) return false;
    fields = basic.concat(['intervalDays']);
    if(d.kind==='follow_up'&&(d.currency!==undefined||d.expectedMinor!==undefined)){
      if(!d.currency||!/^[A-Z]{3}$/.test(d.currency)||d.expectedMinor!==undefined&&!integer(d.expectedMinor,1,1e12))return false;
      fields=fields.concat(['currency','expectedMinor']);
    }
  } else if (d.kind === 'monthly') {
    if (!integer(d.monthDay,1,31) || !integer(d.utcOffsetMinutes,-840,840) || typeof d.currency !== 'string' || !/^[A-Z]{3}$/.test(d.currency)) return false;
    const offsets = d.noticeDays;
    if (!Array.isArray(offsets) || offsets.length < 1 || offsets.length > 12 || !offsets.every((x,i) => integer(x,0,366) && (i===0 || x < offsets[i-1]))) return false;
    if (d.billDay!==undefined&&!integer(d.billDay,1,31))return false;
    fields = basic.concat(['monthDay','billDay','utcOffsetMinutes','currency','noticeDays']);
  } else if (d.kind !== 'once') return false;
  return Object.keys(d).every(k => fields.includes(k));
}
export function emptyDelegations(): DelegationState { return {version:1,rules:[],occurrences:[],deliveries:[]}; }
export function isDelegationOperation(op: string): boolean { return ops.includes(op); }
function deliveryId(id: string,index: number): string { return 'delegation-notice:'+id+':'+String(index); }
function ok(id: string): LifeReply { return {code:'OK',changed:true,entityId:id}; }
function makeOccurrence(rt: LifeRuntime, r: DelegationRule, key: string, at: number): DelegationOccurrence {
  return {id:rt.id(),ruleId:r.id,cycleKey:key,dueAt:at,status:'open',revision:0,notice:'scheduled',noticeIndex:0,deliveryAt:at-(r.definition.noticeDays?.[0]??0)*day,stage:0};
}
// Legacy once rows have no cycleKey. Completed facts provide the anchor; the pending slot
// keeps its identity when snoozed, and a retired anchor can be restored after a correction.
function syncAfterCompletion(s: DelegationState,r: DelegationRule,rt: LifeRuntime): void {
  const items=s.occurrences.filter(o=>o.ruleId===r.id);
  const last=items.filter(o=>o.status==='completed'&&o.completion).sort((a,b)=>(b.completion?.occurredAt??0)-(a.completion?.occurredAt??0))[0];
  const key=last?'after:'+last.id:'first';
  const target=last?.completion ? last.completion.occurredAt+(r.definition.intervalDays??1)*day : r.definition.dueAt;
  for(const o of items)if(o.status==='open'&&o.cycleKey!==key){o.status='superseded';o.notice='closed';o.revision++;}
  const previous=items.find(o=>o.cycleKey===key);
  if(!previous){if(timestamp(target))s.occurrences.push(makeOccurrence(rt,r,key,target));}
  else if(previous.status==='superseded'){
    previous.status='open';
    if(previous.dueAt!==target){
      previous.dueAt=target;previous.deliveryAt=target;previous.noticeIndex++;
    }
    // A previously emitted notice is history, not permission to emit it again.
    previous.notice=s.deliveries.some(d=>d.id===deliveryId(previous.id,previous.noticeIndex))?'sent':'scheduled';
    previous.revision++;
  }
}

export function verifyDelegations(s: DelegationState): void {
  if (!s || s.version!==1 || !Array.isArray(s.rules) || !Array.isArray(s.occurrences) || !Array.isArray(s.deliveries)) throw new Error('不支持的委托存档');
  const rules=new Map<string,DelegationRule>(), keys=new Set<string>(), ids=new Map<string,DelegationOccurrence>(), deliveries=new Set<string>();
  for(const r of s.rules){
    if(!r||!token(r.id)||rules.has(r.id)||!validDefinition(r.definition)||r.roomId!==undefined&&!token(r.roomId)||r.revision!==undefined&&!integer(r.revision,0,Number.MAX_SAFE_INTEGER-1)||r.archivedAt!==undefined&&!timestamp(r.archivedAt))throw new Error('委托规则无效');
    if(!scene471RestoresSource(r.presetId??'',r.sourceSceneId))throw new Error('Invalid scene source');
    if(r.presetId!==undefined&&lifePreset(r.presetId)?.kind!==r.definition.kind)throw new Error('委托预设无效');
    rules.set(r.id,r);
  }
  for(const o of s.occurrences){
    if(!o)throw new Error('委托事务无效');
    const key=o.ruleId+':'+(o.cycleKey??'first'), rule=rules.get(o.ruleId);
    if(!token(o.id)||ids.has(o.id)||!rule||keys.has(key)||!integer(o.revision,0,Number.MAX_SAFE_INTEGER-1)||!integer(o.noticeIndex,0,o.revision)||!timestamp(o.deliveryAt)||
      o.dueAt!==undefined&&!timestamp(o.dueAt)||o.stage!==undefined&&!integer(o.stage,0,(rule.definition.noticeDays?.length??1)-1)||
      (o.status==='completed' ? o.notice!=='closed'||!o.completion||!timestamp(o.completion.occurredAt)||!timestamp(o.completion.recordedAt)||o.completion.occurredAt>o.completion.recordedAt||o.completion.actualMinor!==undefined&&!integer(o.completion.actualMinor,1,1e12) :
        o.completion!==undefined||(o.status==='open'?!(o.notice==='closed'&&rule.presetId==='LS-095'&&rule.archivedAt!==undefined)&&!['scheduled','sent','expired'].includes(o.notice):!['superseded','closed'].includes(o.status)||o.notice!=='closed'))||
      o.amountMinor!==undefined&&!integer(o.amountMinor,0,1000000000000)||o.payments!==undefined&&(!Array.isArray(o.payments)||o.payments.some(p=>!p||!token(p.id)||!integer(p.amountMinor,1,1000000000000)||!timestamp(p.occurredAt))||new Set(o.payments.map(p=>p.id)).size!==o.payments.length))throw new Error('委托事务无效');
    ids.set(o.id,o);keys.add(key);
  }
  for(const r of s.rules){
    if(r.definition.kind!=='monthly'&&!keys.has(r.id+':first'))throw new Error('委托事务缺失');
  }
  for(const d of s.deliveries){
    if(!d||!integer(d.noticeIndex,0,ids.get(d.occurrenceId)?.noticeIndex??-1)||d.id!==deliveryId(d.occurrenceId,d.noticeIndex)||deliveries.has(d.id)||!token(d.roomId)||!timestamp(d.at))throw new Error('委托送达记录无效');
    deliveries.add(d.id);
  }
  for(const o of s.occurrences)if(o.notice==='sent'&&!deliveries.has(deliveryId(o.id,o.noticeIndex)))throw new Error('委托送达记录缺失');
}

export function applyDelegations(s: LifeStoredState,c: LifeCommand,now: number,rt: LifeRuntime): LifeReply {
  const book=s.book;
  if(c.op==='create_delegation'||c.op==='create_life_preset'){
    const usingPreset=c.op==='create_life_preset';
    const d=usingPreset?presetDefinition(c.preset):c.delegation;
    if(!d||!validDefinition(d)||d.dueAt<=now)return {code:'INVALID_ARGUMENT'};
    if(!canConnectRoom(book,d.roomId))return {code:'NOT_FOUND'};
    const state=s.delegations??emptyDelegations();
    const definition=JSON.parse(JSON.stringify(d)) as DelegationDefinition; definition.title=definition.title.trim();
    const r:DelegationRule={id:rt.id(),definition:definition};
    if(usingPreset){r.presetId=c.preset?.id;if(c.preset?.sourceSceneId)r.sourceSceneId=c.preset.sourceSceneId;}
    state.rules.push(r);s.delegations=state;
    if(d.kind==='monthly')return ok(r.id);
    const o=makeOccurrence(rt,r,'first',d.dueAt);state.occurrences.push(o);return ok(o.id);
  }
  const state=s.delegations;
  if(c.op==='refresh_delegations'){
    if(!state)return {code:'OK'};
    const rules=new Map<string,DelegationRule>();
    let changed=false;
    for(const r of state.rules){rules.set(r.id,r);if(materializePeriods(state,r,now,rt))changed=true;}
    for(const o of state.occurrences){
      if(o.status!=='open')continue;
      const r=rules.get(o.ruleId);if(!r||r.archivedAt!==undefined&&r.presetId==='LS-095')continue;
      const d=r.definition, offsets=d.noticeDays??[];
      if(offsets.length){
        let stage=o.stage??0;
        while(stage+1<offsets.length&&now>=(o.dueAt??d.dueAt)-offsets[stage+1]*day){stage++;}
        if(stage!==(o.stage??0)){
          o.noticeIndex++;o.stage=stage;o.deliveryAt=(o.dueAt??d.dueAt)-offsets[stage]*day;o.notice='scheduled';o.revision++;changed=true;
        }
      }
      if(o.notice!=='scheduled'||now<o.deliveryAt)continue;
      if(now>=o.deliveryAt+d.graceMinutes*minute){o.notice='expired';}
      else{
        const room=r.roomId??d.roomId;
        if(!canConnectRoom(book,room))continue;
        const id=deliveryId(o.id,o.noticeIndex);
        const text=r.presetId&&d.kind==='monthly'?d.title+' · 本期还款提醒':r.presetId&&d.kind==='follow_up'?d.title+' · 到账了吗？':d.title;
        if(!record(book,room,text,now,'chat_rule',o.id,id))continue;
        state.deliveries.push({id:id,occurrenceId:o.id,noticeIndex:o.noticeIndex,roomId:room,at:now});o.notice='sent';
      }
      o.revision++;changed=true;
    }
    return changed?{code:'OK',changed:true}:{code:'OK'};
  }
  if(!state||!token(c.targetId)||!integer(c.delegationRevision,0,Number.MAX_SAFE_INTEGER-1))return {code:state?'INVALID_ARGUMENT':'NOT_FOUND'};
  if(c.op==='cancel_delegation_rule'){
    const rule=state.rules.find(x=>x.id===c.targetId);
    if(!rule||rule.definition.kind==='monthly')return {code:'NOT_FOUND'};
    if(rule.archivedAt!==undefined)return {code:'OK',entityId:rule.id};
    if((rule.revision??0)!==c.delegationRevision)return {code:'CONFLICT'};
    rule.archivedAt=now;rule.revision=(rule.revision??0)+1;
    for(const item of state.occurrences)if(item.ruleId===rule.id&&item.status==='open'){
      if(rule.presetId!=='LS-095')item.status='closed';
      item.notice='closed';item.revision++;
    }
    return ok(rule.id);
  }
  if(c.op==='amend_monthly_delegation'||c.op==='archive_monthly_delegation'){
    const rule=state.rules.find(x=>x.id===c.targetId);
    if(!rule||rule.definition.kind!=='monthly')return {code:'NOT_FOUND'};
    if(c.op==='archive_monthly_delegation'&&rule.archivedAt!==undefined)return {code:'OK',entityId:rule.id};
    if(rule.archivedAt!==undefined||(rule.revision??0)!==c.delegationRevision)return {code:'CONFLICT'};
    if(c.op==='amend_monthly_delegation'&&!integer(c.delegationMonthDay,1,31))return {code:'INVALID_ARGUMENT'};
    materializePeriods(state,rule,now,rt);
    if(c.op==='archive_monthly_delegation')rule.archivedAt=now;
    else rule.definition.monthDay=c.delegationMonthDay;
    rule.revision=(rule.revision??0)+1;return ok(rule.id);
  }
  const o=state.occurrences.find(x=>x.id===c.targetId);if(!o)return {code:'NOT_FOUND'};
  const r=state.rules.find(x=>x.id===o.ruleId);if(!r)return {code:'NOT_FOUND'};
  const d=r.definition;
  if(c.op==='complete_delegation'){
    const at=c.occurredAt;
    if(at===undefined||!timestamp(at)||at>now||c.performerId!==undefined&&!token(c.performerId)||c.traceId!==undefined&&(!book.traces.some(t=>t.id===c.traceId&&!t.futureVoid)||c.performerId!==undefined&&c.performerId!=='owner'))return {code:'INVALID_ARGUMENT'};
    if(d.kind==='follow_up'&&d.expectedMinor!==undefined&&!integer(c.amountMinor,1,1e12)||c.amountMinor!==undefined&&(d.kind!=='follow_up'||!d.currency))return {code:'INVALID_ARGUMENT'};
    if(o.status==='completed')return o.completion?.occurredAt===at&&o.completion?.performerId===c.performerId&&o.completion?.traceId===c.traceId&&o.completion?.actualMinor===c.amountMinor?{code:'OK',entityId:o.id}:{code:'CONFLICT'};
    if(o.status!=='open'||o.revision!==c.delegationRevision)return {code:'CONFLICT'};
    if(d.kind==='follow_up'&&o.payments?.length&&(c.amountMinor??0)<o.payments.reduce((a,p)=>a+p.amountMinor,0))return {code:'INVALID_ARGUMENT'};
    if(d.kind==='after_completion'&&state.occurrences.some(x=>x.ruleId===o.ruleId&&x.status==='completed'&&(x.completion?.occurredAt??0)>at))return {code:'CONFLICT'};
    o.completion={occurredAt:at,recordedAt:now,performerId:c.performerId,traceId:c.traceId,actualMinor:c.amountMinor};o.status='completed';o.notice='closed';
    if(d.kind==='after_completion')syncAfterCompletion(state,r,rt);
  }else{
    if(c.op==='record_delegation_amount'&&c.delegationEntryId){
      const previous=o.payments?.find(p=>p.id===c.delegationEntryId);
      if(previous)return previous.amountMinor===c.amountMinor&&previous.occurredAt===c.occurredAt?{code:'OK',entityId:o.id}:{code:'CONFLICT'};
    }
    if(o.revision!==c.delegationRevision)return {code:'CONFLICT'};
    if(c.op==='reopen_delegation'){
      if(r.archivedAt!==undefined||d.kind!=='after_completion'||o.status!=='completed'||!o.completion||state.occurrences.some(x=>x.ruleId===o.ruleId&&x.status==='completed'&&x.cycleKey==='after:'+o.id))return {code:'CONFLICT'};
      o.revoked=(o.revoked??[]).concat([o.completion]);o.completion=undefined;o.status='superseded';o.notice='closed';syncAfterCompletion(state,r,rt);
    }else if(c.op==='assign_delegation'){
      if(o.status!=='open'||!c.destinationId||!canConnectRoom(book,c.destinationId))return {code:'CONFLICT'};
      if((r.roomId??d.roomId)===c.destinationId)return {code:'OK',entityId:o.id};
      r.roomId=c.destinationId;r.revision=(r.revision??0)+1;
    }else if(c.op==='respond_delegation'){
      if(o.status!=='open'||d.kind!=='follow_up'||r.archivedAt!==undefined&&c.delegationResponse==='unknown')return {code:'CONFLICT'};
      if(c.delegationResponse==='unknown'){
        if(o.notice!=='sent')return {code:'CONFLICT'};
        o.response='unknown';o.deliveryAt=now+(d.intervalDays??1)*day;o.noticeIndex++;o.notice='scheduled';
      }else if(c.delegationResponse==='declined'||c.delegationResponse==='not_needed'){
        o.response=c.delegationResponse;o.status='closed';o.notice='closed';
      }else return {code:'INVALID_ARGUMENT'};
    }else if(c.op==='record_delegation_amount'){
      const partialRefund=d.kind==='follow_up'&&!!d.currency&&c.delegationEntryId!==undefined;
      if(o.status!=='open'||(d.kind!=='monthly'&&!partialRefund)||!integer(c.amountMinor,0,1000000000000)||c.amountMinor===undefined)return {code:'INVALID_ARGUMENT'};
      if(c.delegationEntryId){
        if(!token(c.delegationEntryId)||!timestamp(c.occurredAt)||c.occurredAt===undefined||c.occurredAt>now||c.amountMinor===0)return {code:'INVALID_ARGUMENT'};
        if(partialRefund&&(o.payments??[]).reduce((sum,p)=>sum+p.amountMinor,0)+c.amountMinor>1e12)return {code:'INVALID_ARGUMENT'};
        o.payments=(o.payments??[]).concat([{id:c.delegationEntryId,amountMinor:c.amountMinor,occurredAt:c.occurredAt}]);
      }else o.amountMinor=c.amountMinor;
    }else if(c.op==='snooze_delegation'){
      const at=c.deliveryAt;
      if(at===undefined||!timestamp(at)||at<=now||at>now+maxGraceMinutes*minute)return {code:'INVALID_ARGUMENT'};
      if(o.status!=='open'||o.notice!=='sent'||r.archivedAt!==undefined&&r.presetId==='LS-095')return {code:'CONFLICT'};
      o.deliveryAt=at;o.notice='scheduled';o.noticeIndex++;
    }else return {code:'INVALID_ARGUMENT'};
  }
  o.revision++;return ok(o.id);
}

function materializePeriods(state:DelegationState,r:DelegationRule,now:number,rt:LifeRuntime):boolean {
  const d=r.definition;if(d.kind!=='monthly')return false;
  const horizon=Math.min(now,r.archivedAt??now),offset=d.utcOffsetMinutes??0, lead=(d.noticeDays?.[0]??0)*day;
  const first=monthSerial(d.dueAt,offset),last=monthSerial(horizon+lead,offset);
  const existing=new Set<string>(state.occurrences.filter(o=>o.ruleId===r.id).map(o=>o.cycleKey??'first'));
  let created=0;
  // Bound each tick without throwing away any prior obligations.
  for(let serial=first;serial<=last&&created<120;serial++){
    const key='month:'+String(serial);if(existing.has(key))continue;
    const at=monthDue(d,serial);
    if(!timestamp(at)||horizon<at-lead)continue;
    state.occurrences.push(makeOccurrence(rt,r,key,at));created++;
  }
  return created>0;
}
