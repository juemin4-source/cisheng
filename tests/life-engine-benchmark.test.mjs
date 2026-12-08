import assert from 'node:assert/strict';
import test from 'node:test';
import {LifeApplication} from '../entry/src/main/ets/model/LifeApplication.ts';
import {storedLife} from '../entry/src/main/ets/model/LifeContracts.ts';
import {freshBook} from '../entry/src/main/ets/model/Journal.ts';
import {decodeLifeState} from '../entry/src/main/ets/model/LifeSnapshot.ts';

const H=3600000, DAY=24*H;
const at=(date, time='00:00')=>Date.parse(`${date.length===5?'2026-':''}${date}T${time}:00+08:00`);
function engine(now=at('12-08','09:00')){
  let raw=JSON.stringify(storedLife(freshBook())),seq=0, fail=false;
  const repo={load:()=>decodeLifeState(raw),save:s=>{if(fail)throw new Error('storage fault');raw=JSON.stringify(s);}};
  const runtime={now:()=>now,id:()=>`k${++seq}`,roll:()=>0.5};
  let app=new LifeApplication(repo,runtime);
  const run=(op,attrs={})=>app.runOwner({op,...attrs});
  const yes=(op,attrs)=>{const r=run(op,attrs);assert.equal(r.code,'OK',op);return r;};
  const state=()=>app.ownerLifeEngine();
  const subject=(id,attrs={})=>yes('define_life_subject',{engineSubject:{id,title:id,group:'general',revision:0,...attrs}});
  const change=(id,attrs)=>yes('transition_life_subject',{targetId:id,engineRevision:state().subjects.find(s=>s.id===id).revision,engineChange:attrs});
  const policy=(id,kind,attrs)=>yes('define_life_policy',{enginePolicy:{id,kind,version:1,title:id,roomId:'life',graceMinutes:120,utcOffsetMinutes:480,...attrs}});
  const tick=(t=now)=>{now=t; const r=app.refreshLifeEngine();assert.equal(r.code,'OK');return r;};
  const query=(kind,attrs={})=>yes('query_life_engine',{engineQuery:{kind,...attrs}}).engineReport;
  const obs=(id,subjectId,metric,kind,info)=>yes('record_life_observation',{engineObservation:{id,subjectId,metric,kind,at:now,...info}});
  const absolute=(id,subjectId,metric,value,unit,t=now)=>obs(id,subjectId,metric,'absolute',{value,unit,at:t});
  const event=(id,subjectId,metric,t=now,outcome='confirmed')=>obs(id,subjectId,metric,'event',{outcome,at:t});
  const delta=(id,subjectId,metric,value,unit,t=now)=>obs(id,subjectId,metric,'delta',{value,unit,at:t});
  const complete=(item,id,metric,info={})=>yes('complete_life_case',{targetId:item.id,engineRevision:item.revision,
    engineObservation:{id,subjectId:item.subjectId,metric,kind:'event',outcome:'confirmed',at:now,...info}});
  return {get app(){return app;},now:()=>now,set:t=>now=t,reopen:()=>{app=new LifeApplication(repo,runtime);},fail:b=>{fail=b;},
    run,yes,state,subject,change,policy,tick,query,absolute,event,delta,complete,notes:()=>app.ownerView().notes};
}
function work(x,from,minutes,drawerId='creative',bookmark='',roomId='work'){
  x.set(from);x.yes('start_session',{roomId,drawerId});x.set(from+minutes*60000);
  return x.yes('finish_session',{text:bookmark}).entityId;
}

test('LC05 · independent passive wait, checklist prerequisites and explicit family handoff',()=>{
  const x=engine(), d=at('12-08','09:00');
  x.subject('load',{phase:'loading',steps:[{id:'load',requires:[]},{id:'hang',requires:['load']}]});
  assert.equal(x.run('transition_life_subject',{targetId:'load',engineRevision:0,engineChange:{stepId:'hang'}}).code,'CONFLICT');
  work(x,d,15);x.change('load',{phase:'running',stepId:'load'});
  x.policy('wait-45','anchor',{subjectId:'load',phase:'running',anchor:'phase',offsetsMinutes:[45]});
  x.set(d+H/2);x.yes('start_session',{roomId:'work',drawerId:'work'});
  x.tick(d+H);assert.equal(x.state().receipts.length,1);assert.equal(x.state().subjects[0].phase,'running');
  assert.equal(x.app.ownerView().clock.drawerId,'work');
  x.complete(x.state().cases[0],'dry-event','laundry',{performerId:'family'});x.change('load',{phase:'hanging',stepId:'hang'});
  x.reopen();x.tick();assert.equal(x.state().receipts.length,1);assert.equal(x.app.ownerView().traces.length,1);
  assert.deepEqual(x.state().subjects[0].done,['load','hang']);assert.equal(x.state().observations[0].observation.performerId,'family');
  x.subject('second-load',{phase:'running'});x.policy('another-wait','anchor',{subjectId:'second-load',phase:'running',anchor:'phase',offsetsMinutes:[45]});
  x.change('second-load',{phase:'hanging'});x.tick(d+2*H);assert.equal(x.state().receipts.length,1);
});

test('LC06 · out-of-order inventory, explicit receipt, unit conversion and revision',()=>{
  const x=engine(), d=x.now();x.subject('stock');
  x.policy('replenish','threshold',{subjectId:'stock',metric:'inventory',unit:'g',threshold:500,compare:'lt',freshnessDays:2});
  const get=()=>x.query('measurement',{subjectId:'stock',metric:'inventory',unit:'g',freshnessDays:2});
  x.absolute('first','stock','inventory',2,'kg');x.set(d+H);x.delta('used','stock','inventory',-100,'g');assert.equal(get().value,1900);
  x.set(d+2*H);x.absolute('count','stock','inventory',350,'g');x.tick();assert.equal(x.state().cases.length,1);
  x.set(d+3*H);x.delta('late','stock','inventory',-100,'g',d+H/2);assert.equal(get().value,350);
  x.event('placed','stock','delivery',x.now(),'ordered');assert.equal(get().value,350);
  x.delta('received','stock','inventory',0.8,'kg');assert.equal(get().value,1150);
  x.yes('revise_life_observation',{engineRevision:0,engineVoid:true,engineObservation:x.state().observations.find(o=>o.observation.id==='received').observation});
  assert.equal(get().value,350);x.tick();assert.equal(x.state().cases.length,1);
  x.delta('bag','stock','inventory',1,'bag');assert.equal(get().unknown,true);
  x.reopen();x.set(d+3*DAY);assert.equal(get().unknown,true);
});

test('LC07 · elapsed OR cumulative distance opens a single cycle; completion moves its baseline',()=>{
  const start=at('01-01'), x=engine(start);x.subject('vehicle',{plannedAt:start});
  x.policy('service','threshold',{subjectId:'vehicle',afterDays:180,metric:'distance',unit:'km',threshold:5000,compare:'gte',baselineMetric:'service',combine:'any'});
  x.absolute('ometer-0','vehicle','distance',20000,'km');x.event('baseline','vehicle','service');
  x.tick(start+179*DAY);assert.equal(x.state().cases.length,0);
  x.tick(start+180*DAY);assert.equal(x.state().cases.length,1);
  x.set(start+181*DAY);x.absolute('ometer-1','vehicle','distance',25500,'km');x.tick();assert.equal(x.state().cases.length,1);
  x.complete(x.state().cases[0],'service-2','service');x.tick();assert.equal(x.state().cases.length,1);
  assert.equal(x.query('measurement',{subjectId:'vehicle',metric:'distance',unit:'km'}).value,25500);
  x.set(start+182*DAY);x.absolute('ometer-2','vehicle','distance',30500,'km');x.tick();x.reopen();x.tick();assert.equal(x.state().cases.length,2);
});

test('LC08 · certificate expiry stages share one case; replacement stops old notices without forgetting them',()=>{
  const x=engine(at('12-08')), exp=at('2027-12-08');
  x.subject('previous',{group:'documents',endAt:exp,phase:'valid'});
  x.policy('document-renewal','anchor',{group:'documents',anchor:'end',offsetsMinutes:[-365,-180,-90,-30].map(d=>d*1440)});
  x.tick();x.tick(exp-180*DAY);assert.equal(x.state().cases.length,1);assert.equal(x.state().receipts.length,2);
  x.change('previous',{phase:'renewing'});x.tick(exp-90*DAY);assert.equal(x.state().receipts.length,3);
  x.change('previous',{archived:true});x.subject('renewed',{group:'documents',endAt:at('2037-12-08')});
  x.tick(exp-30*DAY);x.reopen();x.tick(exp+3*DAY);assert.equal(x.state().receipts.length,3);assert.equal(x.state().cases[0].status,'cancelled');
  const late=engine(exp+DAY);late.subject('restored',{endAt:exp});late.policy('late','anchor',{subjectId:'restored',anchor:'end',offsetsMinutes:[-30*1440]});late.tick();assert.equal(late.state().receipts.length,0);
});

test('LC09 · rescheduling preserves completed steps and recomputes pending stages; cancellation preserves purchases',()=>{
  const x=engine(at('12-08'));
  x.subject('departure',{plannedAt:at('12-20'),steps:[{id:'buy',requires:[]},{id:'check',requires:['buy']}]});
  x.policy('preparation','anchor',{subjectId:'departure',anchor:'planned',offsetsMinutes:[-7,-3,-1].map(d=>d*1440)});
  x.change('departure',{stepId:'buy'});x.event('purchase','departure','purchase');
  x.change('departure',{plannedAt:at('12-25')});x.tick(at('12-13'));assert.equal(x.state().receipts.length,0);
  x.tick(at('12-18'));x.tick(at('12-22'));x.tick(at('12-24'));
  assert.deepEqual(x.state().receipts.map(r=>r.dueAt),['12-18','12-22','12-24'].map(d=>at(d)));
  x.change('departure',{archived:true,clearDates:true});x.reopen();assert.equal(x.state().cases[0].status,'cancelled');
  assert.deepEqual(x.state().subjects[0].done,['buy']);assert.equal(x.state().observations[0].observation.id,'purchase');
});

test('LC10 · original timer facts back effort across chats and session start recalls the existing checkpoint',()=>{
  const x=engine();x.subject('project',{drawerId:'creative'});
  x.policy('resume-project','session_start',{drawerId:'creative',roomId:'work'});
  const base=at('12-08','09:00');
  work(x,base,45,'creative','first');const middle=work(x,base+DAY,80,'creative','second','life');
  work(x,base+2*DAY,20,'creative','third interruption');
  assert.equal(x.query('effort',{subjectId:'project'}).value,145*60000);
  x.set(base+3*DAY);x.yes('start_session',{roomId:'work',drawerId:'creative'});
  assert.equal(x.query('effort',{subjectId:'project'}).checkpoint,'third interruption');assert.equal(x.state().receipts.length,1);
  assert.equal(x.notes().find(n=>n.id===x.state().receipts[0].sourceId)?.ref,x.app.ownerView().traces[2].id);
  x.yes('revise_history_trace',{targetId:middle,historyRevision:0,historyOccurredAt:'2026-12-09T09:00',historyStatus:'confirmed',title:'Project',text:'second',drawerId:'creative',correctedMs:70*60000});
  x.reopen();assert.equal(x.query('effort',{subjectId:'project'}).value,135*60000);assert.equal(x.app.ownerView().traces.length,3);
});

test('LC11 · dynamic financial projection groups currencies, direction, unknown and cancelled without writing facts',()=>{
  const x=engine(), now=x.now(); x.subject('annual');
  const add=(id,direction,currency,amountMinor)=>x.yes('record_life_obligation',{engineObligation:{id,subjectId:'annual',direction,dueAt:now+DAY,currency,amountMinor}});
  add('mortgage','out','CNY',1860000);add('credit','out','CNY',1280000);add('insurance','out','CNY',820000);add('incoming','in','CNY',2000000);add('unknown','out','CNY');add('dollars','out','USD',2000);
  const q=()=>x.query('finances',{from:now,to:now+30*DAY});
  assert.deepEqual(q(),{currencies:[{currency:'CNY',dueMinor:3960000,incomingMinor:2000000},{currency:'USD',dueMinor:2000,incomingMinor:0}],unknownCount:1});
  x.yes('cancel_life_obligation',{targetId:'insurance'});add('extra','out','CNY',10000);x.reopen();assert.equal(q().currencies[0].dueMinor,3150000);
  assert.equal(x.state().observations.length,0);assert.equal(x.state().receipts.length,0);
  x.yes('create_delegation',{delegation:{kind:'monthly',version:1,title:'Recurring obligation',roomId:'work',dueAt:at('12-25','09:00'),graceMinutes:120,
    monthDay:25,utcOffsetMinutes:480,currency:'CNY',noticeDays:[20,7,1,0]}});
  assert.equal(x.app.refreshDelegations().code,'OK');const period=x.app.ownerDelegations().occurrences[0];
  x.yes('record_delegation_amount',{targetId:period.id,delegationRevision:period.revision,amountMinor:50000});
  x.yes('record_delegation_amount',{targetId:period.id,delegationRevision:period.revision+1,amountMinor:15000,delegationEntryId:'initial-payment',occurredAt:now});
  assert.equal(q().currencies[0].dueMinor,3185000);
});

test('LC12 · dynamic inventory samples same-label batches separately and sends one digest',()=>{
  const x=engine(at('12-08'));x.policy('date-audit','watch',{group:'food',afterDays:3,cooldownDays:1,phase:'active'});
  x.subject('a',{title:'Milk',group:'food',phase:'active',endAt:at('12-10')});x.subject('b',{title:'Milk',group:'food',phase:'active',endAt:at('12-20')});
  x.subject('unknown',{group:'food',phase:'active'});x.tick();x.tick();assert.equal(x.state().receipts.length,1);
  assert.deepEqual(x.state().receipts[0].subjectIds,['a']);assert.deepEqual(x.state().receipts[0].unknownIds,['unknown']);
  x.change('a',{phase:'consumed'});x.subject('c',{title:'Milk',group:'food',phase:'active',endAt:at('12-12')});
  x.tick(at('12-09'));assert.deepEqual(x.state().receipts[1].subjectIds,['c']);assert.equal(x.state().cases.length,0);
});

test('LC13 · missed contact is not confirmation, missing is unknown, cooldown and pause do not produce tasks',()=>{
  const x=engine(at('12-08'));x.subject('contact');
  x.policy('contact-invite','absence',{subjectId:'contact',metric:'contact',afterDays:14,cooldownDays:7});
  x.event('no-answer','contact','contact',at('12-06'),'not_reached');assert.equal(x.query('latest',{subjectId:'contact',metric:'contact',outcome:'confirmed'}).unknown,true);
  x.event('visit','contact','contact',at('11-23'));x.tick();assert.deepEqual(x.state().receipts[0].subjectIds,['contact']);
  x.tick(at('12-09'));assert.equal(x.state().receipts.length,1);
  x.event('later-call','contact','contact',at('12-07'));x.tick(at('12-15'));assert.equal(x.state().receipts.length,1);
  x.yes('set_life_policy_enabled',{targetId:'contact-invite',done:false});x.tick(at('12-30'));assert.equal(x.state().cases.length,0);assert.equal(x.state().receipts.length,1);
});

test('LC14 · recall honours explicit scope, minimum age, persistent recency and no-candidate silence',()=>{
  const x=engine(at('05-01'));
  const note=(roomId,text)=>x.yes('send_message',{roomId,text}).entityId;
  const old=note('work','previous');
  x.policy('idea-pick','recall',{sourceRooms:['work'],cooldownDays:7,repeatAfterDays:90,minAgeDays:180});
  x.tick(at('11-01'));assert.equal(x.state().receipts[0].sourceId,old);
  x.set(at('06-01'));const eligible=note('work','eligible');note('sport','out of scope');
  x.set(at('11-25'));note('work','too new');x.tick(at('12-08'));
  const [previous,picked]=x.state().receipts;assert.equal(previous.sourceId,old);assert.equal(picked.sourceId,eligible);
  x.reopen();x.tick();x.tick(at('12-15'));assert.equal(x.state().receipts.length,2);
  assert.equal(x.state().cases.length,0);assert.equal(x.app.ownerView().want?.dreams.length??0,0);
  const result=x.yes('adopt_life_recall',{targetId:picked.key,title:'Revisited dream'});
  assert.equal(x.yes('adopt_life_recall',{targetId:picked.key,title:'Revisited dream'}).entityId,result.entityId);
  assert.equal(x.app.ownerView().want.dreams.length,1);
  x.yes('set_history_source',{targetId:'room:work',done:false});x.tick(at('2027-02-02'));assert.equal(x.state().receipts.length,2);
});

test('LC15 · planned and actual shifts are distinct anchors, support overnight and rescheduling',()=>{
  const x=engine(at('12-07'));
  x.subject('day',{group:'shift',plannedAt:at('12-07','17:00')});x.subject('swing',{group:'shift',plannedAt:at('12-08','21:00')});
  x.subject('night',{group:'shift',plannedAt:at('12-10','06:00')});x.subject('rest',{group:'shift'});
  x.policy('planned-end','anchor',{group:'shift',anchor:'planned',offsetsMinutes:[30]});
  x.policy('actual-end','anchor',{group:'shift',anchor:'actual',offsetsMinutes:[30]});x.tick(at('12-07','17:30'));
  x.change('swing',{plannedAt:at('12-08','22:00')});x.tick(at('12-08','21:30'));assert.equal(x.state().receipts.length,1);
  x.tick(at('12-08','22:30'));x.tick(at('12-10','06:30'));assert.deepEqual(x.state().receipts.map(r=>r.dueAt),[at('12-07','17:30'),at('12-08','22:30'),at('12-10','06:30')]);
  x.set(at('12-10','07:40'));x.change('night',{actualAt:at('12-10','07:40')});x.tick(at('12-10','08:10'));x.reopen();x.tick();
  assert.equal(x.state().receipts.length,4);assert.equal(x.state().receipts[3].policyId,'actual-end');
});

test('LC16 · confirmed absolute page target closes one reading, effort and re-read start stay independent',()=>{
  const x=engine(),now=x.now();x.subject('reading-1',{drawerId:'study',phase:'reading'});
  x.policy('finish-threshold','threshold',{subjectId:'reading-1',phase:'reading',metric:'pages',unit:'page',threshold:300,compare:'gte',completionPhase:'finished'});
  x.absolute('progress','reading-1','pages',120,'page');
  for(let d=0;d<4;d++)work(x,now+d*DAY,90,'study','bookmark','books');
  assert.equal(x.query('effort',{subjectId:'reading-1'}).value,6*H);x.tick();assert.equal(x.state().cases.length,0);
  work(x,now+4*DAY,30,'study','reread part','books');assert.equal(x.query('measurement',{subjectId:'reading-1',metric:'pages',unit:'page'}).value,120);
  x.absolute('last','reading-1','pages',300,'page');x.tick();assert.equal(x.state().subjects[0].phase,'reading');
  x.complete(x.state().cases[0],'read-complete','reading');x.subject('reading-2',{drawerId:'study',phase:'reading',plannedAt:x.now()});x.reopen();
  assert.equal(x.state().subjects[0].phase,'finished');assert.equal(x.query('measurement',{subjectId:'reading-2',metric:'pages',unit:'page'}).unknown,true);
  assert.equal(x.query('effort',{subjectId:'reading-2'}).value,0);assert.equal(x.app.ownerView().traces.length,5);
});

test('LC17 · replacing long-lived role retargets future work; only confirmed policies inherit, old history and open aftercare stay',()=>{
  const x=engine(at('12-08')),old=x.now();
  x.subject('laptop-a',{group:'hardware',endAt:old,phase:'support'});
  x.subject('laptop-b',{group:'hardware',endAt:old+DAY,phase:'normal'});
  x.yes('define_life_role',{engineRole:{id:'primary',subjectId:'laptop-a',revision:0}});
  x.policy('warranty-a','anchor',{subjectId:'laptop-a',anchor:'end',offsetsMinutes:[0]});
  x.policy('backups','anchor',{roleId:'primary',anchor:'end',offsetsMinutes:[0]});
  x.policy('filesystem-a','anchor',{subjectId:'laptop-a',anchor:'end',offsetsMinutes:[0]});
  x.event('existing-repair','laptop-a','repair');x.tick();
  const oldCase=x.state().cases.find(c=>c.policyId==='warranty-a');
  const selected={id:'switch-primary',roleId:'primary',expectedRevision:0,previousId:'laptop-a',nextId:'laptop-b',inherit:[{
    fromId:'filesystem-a',policy:{id:'filesystem-b',version:1,kind:'anchor',title:'Reconfigure backup',roomId:'life',graceMinutes:120,
      subjectId:'laptop-b',anchor:'end',offsetsMinutes:[15]}}]};
  x.yes('replace_life_role',{engineReplacement:selected});x.reopen();x.yes('replace_life_role',{engineReplacement:selected});
  x.tick(old+DAY);x.tick(old+DAY+15*60000);
  const e=x.state();assert.equal(e.replacements.length,1);assert.equal(e.roles[0].subjectId,'laptop-b');
  assert.equal(e.cases.find(c=>c.id===oldCase.id).status,'open');assert.equal(e.cases.find(c=>c.id===oldCase.id).subjectId,'laptop-a');
  assert.deepEqual(e.cases.filter(c=>c.policyId==='backups').map(c=>c.subjectId),['laptop-a','laptop-b']);
  assert.equal(e.policies.find(p=>p.id==='filesystem-a').enabled,false);
  assert.equal(e.cases.find(c=>c.policyId==='filesystem-b').subjectId,'laptop-b');
  assert.equal(e.cases.filter(c=>c.policyId==='warranty-a').length,1);
  assert.equal(e.observations[0].observation.subjectId,'laptop-a');
});

test('LC18 · overlapping modes respect priority; missed ordinary notices stay suppressed and essential obligations remain',()=>{
  const start=at('12-08'),x=engine(start);
  const due=at('12-10');x.subject('weekly',{endAt:due});x.subject('account',{endAt:due});x.subject('dependent',{endAt:due});x.subject('focused',{endAt:due});
  for(const [id,sub,importance] of [['routine','weekly','normal'],['billing','account','essential'],['care','dependent','normal'],['sprint','focused','normal']]){
    x.policy(id,'anchor',{subjectId:sub,anchor:'end',offsetsMinutes:[0],graceMinutes:43200,importance});
  }
  const away={id:'trip',revision:0,from:start,until:at('12-22'),priority:10,effects:[{policyId:'routine',action:'mute'},{policyId:'billing',action:'mute'},
    {policyId:'care',action:'handoff'},{policyId:'sprint',action:'mute'}]};
  x.yes('set_life_mode',{engineMode:away});x.yes('set_life_mode',{engineMode:{id:'sprint-mode',revision:0,from:start,until:at('12-16'),priority:20,effects:[{policyId:'sprint',action:'allow'}]}});
  x.event('pre-existing','weekly','done');x.tick();x.tick();assert.equal(x.state().receipts.filter(r=>r.policyId==='care').length,1);
  x.tick(due);assert.deepEqual(x.state().receipts.map(r=>r.policyId),['care','billing','sprint']);
  x.yes('set_life_mode',{engineMode:{...away,until:at('12-24')}});
  x.set(at('12-18'));x.yes('set_life_mode',{engineMode:{...away,revision:1,until:x.now()}});x.reopen();x.tick(at('12-26'));
  assert.deepEqual(x.state().receipts.map(r=>r.policyId),['care','billing','sprint']);assert.equal(x.state().observations.length,1);
  assert.equal(x.state().cases.find(c=>c.policyId==='billing').status,'open');
  const offline=engine(start);offline.subject('weekly',{endAt:due});offline.policy('routine','anchor',{subjectId:'weekly',anchor:'end',offsetsMinutes:[0],graceMinutes:43200});
  offline.yes('set_life_mode',{engineMode:{...away,effects:[{policyId:'routine',action:'mute'}]}});
  offline.reopen();offline.tick(at('12-24'));assert.equal(offline.state().receipts.length,0);
});

test('LC19 · repeated absolute measurements, raw units, correction, missing days and rolling average',()=>{
  const x=engine(at('12-08','12:00'));x.subject('series');
  x.absolute('read1','series','mass',70,'kg',at('12-01','09:00'));
  x.absolute('read2','series','mass',69000,'g',at('12-05','09:00'));
  x.absolute('read3','series','mass',68000,'g',at('12-05','12:00'));
  x.absolute('read4','series','mass',72,'kg',at('12-08','09:00'));
  const q={subjectId:'series',metric:'mass',unit:'kg',from:at('12-02'),utcOffsetMinutes:480,perDay:true};
  assert.deepEqual(x.query('series',q).readings.map(y=>y.value),[68,72]);assert.equal(x.query('series',q).average,70);
  const original=x.state().observations.find(y=>y.observation.id==='read3').observation;
  x.yes('revise_life_observation',{engineObservation:{...original,value:70000},engineRevision:0});x.reopen();
  assert.deepEqual(x.query('series',q).readings.map(y=>y.value),[70,72]);assert.equal(x.query('series',q).average,71);
  assert.deepEqual(x.query('series',{...q,perDay:false}).readings.map(y=>y.value),[69,70,72]);
  assert.equal(x.state().observations.filter(y=>y.observation.id==='read3').length,2);
  assert.equal(x.state().observations.find(y=>y.observation.id==='read3').observation.unit,'g');
});

test('LC20 · responsibility transfer plus atomic repair closeout: storage failure and retries never leave partial facts',()=>{
  const x=engine(at('12-08'));x.subject('equipment',{phase:'external_wait'});
  x.policy('open-service','anchor',{subjectId:'equipment',phase:'external_wait',anchor:'phase',offsetsMinutes:[0,4*1440,8*1440]});x.tick();
  const item=x.state().cases[0];x.yes('assign_life_case',{targetId:item.id,engineRevision:0,engineAssignee:'owner'});
  x.set(at('12-09'));x.yes('assign_life_case',{targetId:item.id,engineRevision:1,engineAssignee:'friend'});
  x.set(at('12-12'));const details={id:'settled-ticket',caseId:item.id,caseRevision:2,subjectRevision:0,occurredAt:x.now(),
    performerId:'technician',phase:'normal',resultMetric:'maintenance',currency:'CNY',expenseMinor:23900,coverageUntil:at('2027-06-12')};
  const original=x.state();
  assert.equal(x.run('settle_life_case',{engineCloseout:{...details,coverageUntil:at('12-07')}}).code,'INVALID_ARGUMENT');
  x.fail(true);assert.equal(x.run('settle_life_case',{engineCloseout:details}).code,'STORAGE_ERROR');
  assert.deepEqual(x.state(),original);x.reopen();assert.deepEqual(x.state(),original);
  x.fail(false);x.yes('settle_life_case',{engineCloseout:details});x.reopen();const result=x.yes('settle_life_case',{engineCloseout:details});assert.equal(result.changed,undefined);
  x.tick(at('12-16'));const e=x.state();assert.equal(e.receipts.length,1);assert.equal(e.cases[0].status,'completed');
  assert.deepEqual(e.assignments.map(a=>a.to),['owner','friend']);assert.equal(e.subjects[0].phase,'normal');
  assert.equal(e.closeouts.length,1);assert.equal(e.closeouts[0].expenseMinor,23900);assert.equal(e.closeouts[0].coverageUntil,at('2027-06-12'));
  assert.equal(e.observations.length,1);assert.equal(e.observations[0].observation.performerId,'technician');assert.equal(e.obligations.length,0);
});

test('Life Engine local-only policy writes and read projections grant nothing to external Agent or paired LAN',()=>{
  const x=engine();const command={op:'define_life_subject',engineSubject:{id:'scope',title:'Scoped',group:'general',revision:0}};
  assert.equal(x.app.runOwner({op:'refresh_life_engine'}).code,'FORBIDDEN');
  assert.equal(x.app.runPhoneWorkbench('harmony:lan:desktop',command,'r1','f'.repeat(64)).code,'FORBIDDEN');
  x.yes('grant_agent',{grant:{id:'helper',operations:['get_active_session'],roomIds:['work'],drawerIds:[],eventTypes:[]}});
  assert.equal(x.app.runAgent('helper',command,'r2').code,'FORBIDDEN');
  assert.equal(x.app.runAgent('helper',{op:'query_life_engine',engineQuery:{kind:'finances'}}).code,'FORBIDDEN');
  assert.equal(x.state().subjects.length,0);
  x.yes(command.op,command);const view=x.state();view.subjects[0].title='mutation';assert.equal(x.state().subjects[0].title,'Scoped');
  const before=x.app.ownerAuditLast();x.query('finances');assert.equal(x.app.ownerAuditLast(),before);
});

test('Life Engine v1 planner profile reuses the actual scheduler and detached storage format',async()=>{
  const {readFileSync}=await import('node:fs');const {runLifeProfile}=await import('../scripts/run-life-config.mjs');
  const config=JSON.parse(readFileSync(new URL('../docs/life-engine/profile.example.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
  const result=runLifeProfile(config,at('12-08','09:00'));
  assert.equal(result.engine.cases.length,1);assert.equal(result.engine.receipts.length,1);assert.equal(result.notes[0].room,'work');
  assert.equal(result.results.at(-1).engineReport.value,450);
  const stored=storedLife(freshBook());stored.lifeEngine=result.engine;
  stored.lifeEngine.observations[0].canonical=999;
  assert.throws(()=>decodeLifeState(JSON.stringify(stored)),/Invalid normalized observation/);
});
