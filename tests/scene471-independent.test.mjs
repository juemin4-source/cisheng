import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { decodeLifeState } from '../entry/src/main/ets/model/LifeSnapshot.ts';
import { LIFE_PRESETS, lifePreset } from '../entry/src/main/ets/model/LifePresets.ts';
import { findScene471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471PresetId } from '../entry/src/main/ets/model/Scene471Routing.ts';
import { enginePresetView } from '../entry/src/main/ets/model/EnginePresetView.ts';
import { projectEngineAlarms } from '../entry/src/main/ets/model/EnginePresetAlarms.ts';
import { phoneLanSnapshot } from '../entry/src/main/ets/model/PhoneLan.ts';

// Independent oracle: only the three checked-in pure prototype engines, never its UI/storage script.
const html=readFileSync(new URL('../docs/user/高保真/THIS_LIFE_生活预设471场景完整版_v01.html',import.meta.url),'utf8');
const source=JSON.parse(/window\.LIFE_CATALOG\s*=\s*(\[[\s\S]*?\]);\s*<\/script>/.exec(html)[1]);
const batches=[...html.matchAll(/<script>(\/\* (?:THIS LIFE batch 1|Batch 2\.|Batch 3:)[\s\S]*?)<\/script>/g)];
assert.equal(batches.length,3);
const ctx=vm.createContext({});for(const [,code] of batches)vm.runInContext(code,ctx,{timeout:1000});
const oracle=ctx.LifeBatch;
const at=(d,t='10:00')=>Date.parse(`${d}T${t}:00Z`), T=at('2026-12-08'), DAY=86400000;
const byId=id=>source.find(s=>s.id===id), route=id=>scene471PresetId(findScene471(id));
const defaults=(schema,values)=>({...Object.fromEntries(schema.filter(f=>f.initial!==undefined).map(f=>[f.key,f.initial])),...values});
function proto(id,values={}){
  const r=oracle.configure({...oracle.blank(byId(id),T),...values},null,T);
  assert.ok(r.state,`${id} prototype configuration: ${r.errors}`);return r.state;
}
function ok(reply,context=''){assert.equal(reply.code,'OK',context+': '+JSON.stringify(reply));return reply;}
function rig(){
  let raw=JSON.stringify(storedLife(freshBook())),now=T,seq=0;
  const repo={load:()=>decodeLifeState(raw),save:s=>{raw=JSON.stringify(s);}};
  const clock={now:()=>now,id:()=>`audit-${++seq}`,roll:()=>0};let app=new LifeApplication(repo,clock);
  const run=c=>app.runOwner(c),engine=()=>app.ownerLifeEngine();
  const view=id=>enginePresetView(app.ownerView(),engine(),id,now,run);
  const actions=id=>{const v=view(id);return [...v.actions,...v.rows.flatMap(r=>r.actions)];};
  const install=(src,id,values={},room='life',legacy=false,title=id)=>{
    const presetId=legacy?src:route(src),p=lifePreset(presetId);
    return run({op:'install_engine_preset',enginePreset:{id,presetId,...(!legacy&&{sourceSceneId:src}),title,roomId:room,utcOffsetMinutes:0,fields:defaults(p.setup,values)}});
  };
  const cmd=(id,action,fields={},target,revision=engine().presets.find(p=>p.id===id).revision)=>({op:'act_on_engine_preset',enginePreset:{id,action,revision,target,fields}});
  const offered=(id,name,vals={},target)=>{const a=actions(id).find(a=>a.id===name&&(target===undefined||target===a.targetId));assert.ok(a,`${id}: ${name}/${target??''} was not offered`);return cmd(id,name,defaults(a.fields,vals),a.targetId);};
  const doAct=(...args)=>ok(run(offered(...args)),args.slice(0,2).join('/'));
  function unchanged(c){const before=raw;assert.notEqual(run(c).code,'OK',JSON.stringify(c));assert.equal(raw,before,'rejected command wrote to store');}
  return {get app(){return app;},raw:()=>raw,engine,view,run,actions,cmd,offered,doAct,install,unchanged,
    restart(){app=new LifeApplication(repo,clock);},tick(t){now=t;ok(app.refreshLifeEngine());},alarms:()=>projectEngineAlarms(app.ownerView(),engine(),now)};
}

const historic=('016 017 030 034 039 046 053 058 065 071 079 083 084 085 095 096 108 121 128 136 140 144 149 152 157 166 230 231 233 239 249 272 279 285 299 313 314 325 334 342 352 354 368 370 376 383 384 391 397 406 410 416'.split(' ').map(n=>'LS-'+n)).concat('bill catbath deadline fan gameevent privatehabit rotation waiting'.split(' ').map(n=>'MY-'+n));
test('registry only (not an action pass): historic 60 survive; every prototype source and alias resolves without merging unrelated definitions',()=>{
  assert.deepEqual(LIFE_PRESETS.map(p=>p.id).sort(),historic.sort());assert.equal(source.length,471);
  const byRoute=new Map();for(const [i,s] of source.entries()){
    assert.equal(s.id,'LS-'+String(i+1).padStart(3,'0'));const r=route(s.id);assert.equal(lifePreset(r)?.id,r);
    assert.equal(findScene471(s.id).kind,s.kind);assert.equal(findScene471(s.id).canonical,s.canonical);assert.equal(r,route(s.canonical));
    if(byRoute.has(r))assert.equal(byRoute.get(r),s.canonical);byRoute.set(r,s.canonical);
  }assert.equal(byRoute.size,454);
});

for(const kind of ['daily','once','cycle','check','follow','invite'])test(`routed ${kind}: each new-domain source performs an actual command, rejects its replay and reloads`,t=>{
  const rows=source.filter(s=>s.kind===kind&&route(s.id).startsWith('scene-'));
  assert.ok(rows.length);for(const s of rows){
    const x=rig(), cfg={daily:{slots:'09:00',weekdays:'1,2,3,4,5,6,7'},once:{at:String(T+DAY)},cycle:{gap:'4'},check:{gap:'4'},follow:{object:'已交表单'},invite:{}}[kind];
    ok(x.install(s.id,'p',cfg),s.id);
    const action={daily:'r471SkipSlot',once:'r471OnceCancel',cycle:'r471Complete',check:'r471Inspect',follow:'r471FollowWait',invite:'r471InviteLater'}[kind];
    const c=x.offered('p',action,kind==='check'?{result:s.defaults.results.at(-1)}:{});ok(x.run(c),s.id);x.restart();x.unchanged(c);
    const e=x.engine();assert.equal(e.presets[0].sourceSceneId,s.id);assert.equal(e.presets[0].revision,1);
    const fact=e.observations.filter(r=>!r.voided&&r.observation.metric===action);assert.equal(fact.length,1,s.id);assert.equal(fact[0].observation.at,T,s.id);
    if(kind==='check')assert.equal(fact[0].observation.memo,s.defaults.results.at(-1));
    if(kind==='daily')assert.equal(e.cases.filter(c=>c.completionId===fact[0].observation.id).length,1);
    if(kind==='once')assert.equal(e.subjects.find(t=>t.id==='p:main').phase,'cancelled');
    if(['cycle','check','invite'].includes(kind))assert.equal(e.subjects.find(t=>t.id==='p:main').plannedAt,at('2026-12-08','09:00')+DAY*(kind==='invite'?s.defaults.cool:4));
  }t.diagnostic(`${rows.length} source IDs exercised`);
});

function bill(x,src,id,room='life') {ok(x.install(src,id,{object:'租金',start:'2026-12',dueDay:'18'},room,false,'同名租金'));}
function verify(x,id,period,amount='100'){x.doAct(id,'e471BillVerify',{amount,due:String(at('2026-12-18'))},id+':period'+period);}
test('bill alias LS-446: payment, month rollover, stale reply and undo affect neither next month nor original instance',()=>{
  const x=rig();bill(x,'LS-446','alias');bill(x,'LS-324','original');verify(x,'alias',0);verify(x,'original',0,'75');
  const record=x.offered('alias','e471BillPay',{amount:'12.34'},'alias:period0');ok(x.run(record));x.restart();x.unchanged(record);
  x.unchanged(x.cmd('alias','e471BillPay',{amount:'1',at:'now'},'original:period0'));
  x.tick(at('2027-01-09'));const lookup=(id,i)=>x.engine().obligations.find(o=>o.id===id+':period'+i);
  assert.equal(lookup('alias',0).settledMinor,1234);assert.equal(lookup('original',0).settledMinor??0,0);assert.equal(lookup('alias',1).amountMinor,undefined);assert.ok(lookup('alias',2));
  x.doAct('alias','e471BillUndo',{},'alias:period0');x.restart();assert.equal(lookup('alias',0).settledMinor,0);assert.equal(lookup('original',0).amountMinor,7500);
});

test('five revised sources coexist with legacy history: bed alias, feedback version, item return, stock arrivals, travel return',()=>{
  const x=rig();const old=ok(x.run({op:'create_life_preset',preset:{id:'LS-157',version:1,roomId:'life',title:'原床单',dueAt:T+DAY,intervalDays:14}}));
  const item=x.app.ownerDelegations().occurrences.find(o=>o.id===old.entityId);ok(x.run({op:'complete_delegation',targetId:item.id,delegationRevision:item.revision,occurredAt:T}));
  const oldBook=x.app.ownerDelegations();ok(x.install('LS-436','bed'));x.doAct('bed','r471Complete');
  ok(x.install('LS-096','edition',{contact:'客户',version:'一稿',start:'now',followAt:String(T+DAY)},'life',true));x.doAct('edition','localDone',{at:'now'});
  ok(x.install('LS-464','reply',{object:'二稿'}));x.doAct('reply','r471FollowStop');
  ok(x.install('LS-279','loan',{object:'两本书',total:'2'}));x.doAct('loan','r471Part',{amount:'1'});
  ok(x.install('LS-441','stock',{threshold:'2',qty:'1'}));x.doAct('stock','d471Order',{amount:'2'});
  const order=x.actions('stock').find(a=>a.id==='d471Receive').targetId;x.doAct('stock','d471Receive',{amount:'1'},order);
  ok(x.install('LS-415','trip',{end:String(T+DAY),policies:'bed:rhythm/mute'}));x.doAct('trip','a471ModeEnable');ok(x.install('LS-416','returned'));x.doAct('returned','a471Return',{},'trip');
  x.restart();assert.deepEqual(x.app.ownerDelegations(),oldBook);assert.equal(x.view('stock').headline,'2 袋');assert.ok(x.view('stock').rows.some(r=>r.detail.includes('剩余 1 袋')));
  assert.match(x.view('loan').lines.join(),/1 \/ 2 件/);assert.equal(x.engine().observations.filter(r=>r.observation.subjectId==='edition:main'&&r.observation.metric==='reply_received').length,1);
  assert.match(x.view('reply').status,/未确认结清/);assert.equal(x.engine().presets.find(p=>p.id==='trip').stoppedAt,T);assert.ok(x.view('bed').active);
});

test('pause/restart/refresh twice: missed slot produces no receipt; sibling and next day unaffected',()=>{
  const x=rig();for(const id of ['left','right'])ok(x.install('LS-001',id,{slots:'11:00'}));x.doAct('left','scene471Pause');x.restart();
  assert.ok(x.alarms().every(a=>!a.ruleId.startsWith('left:')));x.tick(T+61*60000);x.doAct('left','scene471Resume');x.tick(T+62*60000);x.restart();
  const counts=id=>x.engine().receipts.filter(r=>r.policyId.startsWith(id+':')).length;assert.deepEqual([counts('left'),counts('right')],[0,1]);
  x.tick(T+DAY+61*60000);x.tick(T+DAY+61*60000);assert.deepEqual([counts('left'),counts('right')],[1,2]);
});

test('AUD-01 LS-334: unselected work-room bill must not disclose its balance in a life-room source report',()=>{
  const r=proto('LS-334'),privateBill=proto('LS-316',{object:'内部租金',dueDay:18});assert.equal(oracle.report(r,T,[privateBill]).money.length,0);
  const x=rig();bill(x,'LS-316','private','work');verify(x,'private',0,'9876.54');ok(x.run({op:'set_history_source',targetId:'room:work',done:false}));
  const inputs=route('LS-334')==='LS-334'?{at:String(T+DAY)}:{};ok(x.install('LS-334','publicReport',inputs));x.restart();
  assert.equal(x.engine().obligations.find(o=>o.id==='private:period0').amountMinor,987654);
  assert.doesNotMatch(x.view('publicReport').lines.join('\n'),/9876\.54/,'unselected other-room balance appeared in report');
});

test('AUD-02 LS-336: past finance report reads actual payment date and amount, not due date, and honors undo',()=>{
  const br=proto('LS-316',{object:'rent',dueDay:18});const key=oracle.periods(br,T)[0].id;
  const verified=oracle.act(br,'billVerify',{key,date:'2026-12-18',amount:'100'},T).state;
  const paid=oracle.act(verified,'billPay',{key,date:'2026-12-08',amount:'12.34'},T).state;
  const pr=proto('LS-336',{sourceIds:[paid.id]});assert.equal(oracle.report(pr,T,[paid]).money[0].value,12.34);
  const x=rig();bill(x,'LS-316','rent');verify(x,'rent',0);x.doAct('rent','e471BillPay',{amount:'12.34'},'rent:period0');
  ok(x.install('LS-336','rep',{sources:'rent'}));x.doAct('rep','d471ReportSave');x.restart();const text=()=>x.view('rep').rows.map(r=>r.detail).join('\n');
  assert.equal(x.engine().obligations.find(o=>o.id==='rent:period0').settledMinor,1234);assert.ok(x.view('rep').rows.some(r=>r.id.startsWith('summary:')&&r.detail.includes('12.34')), 'live report lost selected payment: '+text());
  assert.ok(x.view('rep').rows.some(r=>!r.id.startsWith('summary:')&&r.detail.includes('12.34')),'saved report lost selected payment');
  x.doAct('rent','e471BillUndo',{},'rent:period0');assert.ok(!x.view('rep').rows.some(r=>r.id.startsWith('summary:')&&r.detail.includes('12.34')));
  x.doAct('rep','d471Sources',{sources:''});assert.doesNotMatch(text(),/12\.34/);
});

test('AUD-03 LS-147: a real, selected unresolved follow is visible even with no due date, and disappears on stopping',()=>{
  const f=proto('LS-096',{object:'等反馈',mode:'memo'}),r=proto('LS-147',{sourceIds:[f.id]});assert.equal(oracle.report(r,T,[f]).rows.length,1);
  const x=rig();ok(x.install('LS-464','client',{object:'等反馈',mode:'memo'}));x.doAct('client','r471FollowWait');
  ok(x.install('LS-147','list',{sources:'client'}));x.restart();assert.match(x.view('client').status,/等待/);
  assert.ok(x.view('list').rows.some(r=>r.label==='client'),'selected active waiting source omitted');x.doAct('client','r471FollowStop');assert.ok(!x.view('list').rows.some(r=>r.label==='client'));
});

test('AUD-04 LS-461 source must reject an unlisted actual performer without advancing; preserve the historic MY-rotation contract',()=>{
  const r=proto('LS-461',{members:['甲','乙'],first:'2026-12-09'});assert.ok(oracle.act(r,'rotationDone',{who:'丙'},T+DAY).error);
  const x=rig(),legacy={name:'清扫',people:JSON.stringify(['甲','乙'].map((name,i)=>({name,id:String(i),days:''}))),next:String(T+DAY),days:'7',mode:'done'};
  ok(x.install('MY-rotation','historic',legacy,'life',true));const shared=route('LS-461')==='MY-rotation';
  ok(x.install('LS-461','source',shared?legacy:{members:'甲,乙',first:String(T+DAY),gap:'7'}));x.tick(T+DAY);x.doAct('historic','b3Turn',{person:'丙'});
  x.restart();assert.match(x.view('historic').headline,/乙/);const cmd=shared?x.offered('source','b3Turn',{person:'丙'}):x.cmd('source','a471TurnDone',{who:'丙',at:'now'});const before=x.raw(),reply=x.run(cmd);x.restart();assert.notEqual(reply.code,'OK',JSON.stringify({reply,headline:x.view('source').headline,record:x.engine().observations.filter(r=>r.observation.subjectId==='source:main').map(r=>r.observation.memo)}));assert.equal(x.raw(),before);
  assert.match(x.view('source').headline,/甲/);
});

test('privacy: opt-in sources reject health/other room; scoped client cannot mutate; LAN snapshot has no engine facts',()=>{
  const x=rig();ok(x.install('LS-032','health',{slots:'09:00'}));ok(x.install('LS-096','other',{object:'另一房间'},'work'));
  ok(x.install('LS-464','safe',{object:'audit-secret-947',mode:'memo'}));x.doAct('safe','r471FollowAsked',{note:'audit-secret-947'});
  ok(x.install('LS-147','list',{sources:'safe'}));for(const s of ['health','other'])x.unchanged(x.cmd('list','d471Sources',{sources:s}));
  const before=x.raw();assert.equal(x.app.runPhoneWorkbench('harmony:lan:desk',x.offered('safe','r471FollowStop'),'audit-request','0'.repeat(64)).code,'FORBIDDEN');assert.equal(x.raw(),before);
  const lan=JSON.stringify(phoneLanSnapshot(x.app));assert.doesNotMatch(lan,/audit-secret-947|r471FollowAsked|sceneConfig/);
});

test('AUD-05 LS-313: a verified CNY 100 bill must refuse a CNY 100.01 payment instead of persisting it',()=>{
  const b=proto('LS-313',{object:'卡',dueDay:18,statementDay:5});const key=oracle.periods(b,T)[0].id;
  const v=oracle.act(b,'billVerify',{key,date:'2026-12-18',amount:100},T).state;assert.ok(oracle.act(v,'billPay',{key,date:'2026-12-08',amount:'100.01'},T).error);
  const x=rig();let c;if(route('LS-313')==='LS-313'){
    ok(x.run({op:'create_life_preset',preset:{id:'LS-313',sourceSceneId:'LS-313',version:1,title:'卡',roomId:'life',dueAt:at('2026-12-18'),monthDay:18,billDay:5,utcOffsetMinutes:0,advanceNotice:false}}));
    const current=()=>x.app.ownerDelegations().occurrences[0];const set=(fields)=>({op:'record_delegation_amount',targetId:current().id,delegationRevision:current().revision,...fields});
    x.tick(at('2026-12-18'));ok(x.app.refreshDelegations());ok(x.run(set({amountMinor:10000})));x.restart();assert.equal(current().amountMinor,10000);
    c=set({amountMinor:10001,delegationEntryId:'paid-once',occurredAt:T});
  }else{
    ok(x.install('LS-313','card',{object:'卡',dueDay:'18',statementDay:'5'}));verify(x,'card',0);c=x.offered('card','e471BillPay',{amount:'100.01'},'card:period0');
  }const before=x.raw(),reply=x.run(c);x.restart();assert.notEqual(reply.code,'OK',JSON.stringify({reply,payments:x.app.ownerDelegations().occurrences[0]?.payments}));assert.equal(x.raw(),before);
});

test('AUD-06 LS-018 → LS-150: selected timer ended and trace confirmed, report must count the actual five minutes once',()=>{
  const timer=proto('LS-018');const start=oracle.act(timer,'start',{},T);assert.ok(!start.error,start.error);
  const end=oracle.act(start.state,'endTimer',{},T+300000);assert.ok(!end.error,end.error);
  assert.equal(oracle.report(proto('LS-150',{sourceIds:[timer.id]}),T+300000,[end.state]).duration.length,1);
  const x=rig();ok(x.install('LS-018','timed'));ok(x.install('LS-150','rep',{sources:'timed'}));x.doAct('timed','a471Start');
  x.tick(T+300000);x.doAct('timed','a471EndTimer');const traces=x.app.ownerView().traces;assert.equal(traces.length,1);
  ok(x.run({op:'confirm_trace',targetId:traces[0].id}));x.restart();assert.ok(x.app.ownerView().traces[0].confirmed);
  const report=x.view('rep');assert.ok(report.rows.some(r=>r.label==='timed'&&/5(?:\.00)? 分钟/.test(r.detail)),JSON.stringify(report.lines));
});

test('AUD-07 LS-001: UI projection must not offer an impossible confirmation for a slot missed while paused',()=>{
  const x=rig();ok(x.install('LS-001','p',{slots:'11:00'}));x.doAct('p','scene471Pause');x.tick(T+3600001);x.doAct('p','scene471Resume');x.restart();
  const slot=x.actions('p').find(a=>a.id==='r471ConfirmSlot');if(slot){const reply=x.run(x.offered('p',slot.id,{},slot.targetId));assert.equal(reply.code,'OK','view offers confirmation but the business command rejects it');}
  assert.ok(x.engine().receipts.every(r=>r.dueAt!==T+3600000),'must not replay the paused notification');
});

// The nine sources still dispatched outside the new rhythm module. Use their own public commands,
// not the new handler directly (particularly the 468 alias of 233 and both legacy delegations).
test('historic rhythm routes: shared adapters write their actual typed records with source provenance',t=>{
  const rows=source.filter(s=>['daily','once','cycle','check','follow','invite'].includes(s.kind)&&!route(s.id).startsWith('scene-'));
  for(const s of rows){const x=rig(),r=route(s.id);
    if(lifePreset(r).kind!=='engine'){
      const refund=r==='LS-095';const created=ok(x.run({op:'create_life_preset',preset:{id:r,sourceSceneId:s.id,version:1,title:s.name,roomId:'life',dueAt:T+DAY,...(refund?{intervalDays:7}:{})}}));
      const o=x.app.ownerDelegations().occurrences.find(t=>t.id===created.entityId);ok(x.run(refund?{op:'record_delegation_amount',targetId:o.id,delegationRevision:o.revision,amountMinor:234,occurredAt:T,delegationEntryId:'first'}:{op:'complete_delegation',targetId:o.id,delegationRevision:o.revision,occurredAt:T}));
      x.restart();const d=x.app.ownerDelegations();assert.equal(d.rules[0].sourceSceneId,s.id);assert.equal(refund?d.occurrences[0].payments[0].amountMinor:d.occurrences[0].completion.occurredAt,refund?234:T);continue;
    }
    const next=String(T+DAY);const [setup,action,values,metric]={
      'LS-030':[{name:'已有计划',slots:'10:00',start:'now'},'b3Dose',{result:'unknown'},'b3_med'],
      'LS-239':[{name:'猫',slots:'早饭@10:00',start:'now'},'b3Feed',{result:'unknown',person:'甲'},'b3_feed'],
      'LS-046':[{at:next},'contact',{contact:'missed',at:'now'},'contact'],
      'LS-058':[{at:next},'hobbyDone',{at:'now'},'hobby_activity'],
      'LS-233':[{followAt:next},'localSoil',{result:'unknown',at:'now'},'soil_check'],
      'LS-368':[{followAt:next},'localRestore',{result:'partial',at:'now'},'restore_check']
    }[r];ok(x.install(s.id,'legacyRoute',setup),s.id);x.tick(T+DAY);const command=x.offered('legacyRoute',action,values);ok(x.run(command),s.id);x.restart();x.unchanged(command);
    assert.equal(x.engine().presets[0].sourceSceneId,s.id);assert.equal(x.engine().observations.filter(f=>f.observation.metric===metric&&!f.voided).length,1,s.id);
  }t.diagnostic(`${rows.length} source IDs exercised on historic public adapters`);
});

test('AUD-08 LS-095 source: unknown total and no receipts cannot be recorded as settled',()=>{
  const f=proto('LS-095',{object:'退款'});assert.ok(oracle.act(f,'followDone',{},T).error);
  const x=rig();let cmd;if(route('LS-095')==='LS-095'){
    const q=ok(x.run({op:'create_life_preset',preset:{id:'LS-095',sourceSceneId:'LS-095',version:1,title:'退款未核实',roomId:'life',dueAt:T+DAY,intervalDays:7}}));
    const o=x.app.ownerDelegations().occurrences.find(o=>o.id===q.entityId);cmd={op:'complete_delegation',targetId:o.id,delegationRevision:o.revision,occurredAt:T};
  }else{ok(x.install('LS-095','refund',{object:'退款'}));cmd=x.cmd('refund','r471FollowDone');}const before=x.raw(),reply=x.run(cmd);x.restart();assert.notEqual(reply.code,'OK',JSON.stringify({reply,status:x.app.ownerDelegations().occurrences[0]?.status,completion:x.app.ownerDelegations().occurrences[0]?.completion}));assert.equal(x.raw(),before);
});

test('revocation: finance report can read an explicitly selected follow, then hides even saved summaries after room history is excluded',()=>{
  const x=rig();ok(x.install('LS-328','cash',{object:'约定款',total:'100'}));x.doAct('cash','r471Part',{amount:'31.25'});ok(x.install('LS-336','report',{sources:'cash'}));
  x.doAct('report','d471ReportSave');x.restart();const out=()=>JSON.stringify(x.view('report'));assert.match(out(),/31\.25/);
  ok(x.run({op:'set_history_source',targetId:'room:life',done:false}));x.restart();assert.doesNotMatch(out(),/31\.25/);
  assert.ok(x.engine().observations.some(r=>r.observation.metric==='r471Part'&&r.observation.value===31.25));
});

test('AUD-09 LS-368 source: partial recovery remains an issue AND carries the explicitly configured next check',()=>{
  const f=proto('LS-368',{gap:7,anchor:'first',date:'2026-12-09'});const after=oracle.act(f,'inspect',{result:'部分恢复',date:'2026-12-09'},T+DAY);assert.ok(!after.error);assert.equal(after.state.issue,true);assert.equal(after.state.next,'2026-12-16');
  const x=rig(),old=route('LS-368')==='LS-368';ok(x.install('LS-368','restore',old?{days:'7',followAt:String(T+DAY)}:{gap:'7',anchor:'first',date:String(T+DAY)}));x.tick(T+DAY);
  x.doAct('restore',old?'localRestore':'r471Inspect',old?{result:'partial',at:'now'}:{result:'部分恢复'});x.restart();
  assert.ok(x.alarms().some(a=>a.ruleId.startsWith('restore:')&&new Date(a.at).toISOString().startsWith('2026-12-16')),`actual alarms: ${JSON.stringify(x.alarms())}`);
});

test('AUD-10 LS-460/325: verify a shared monthly bill without manufacturing a payment; historic split receipts still work',()=>{
  const b=proto('LS-460',{object:'房租',dueDay:18,statementDay:5});const key=oracle.periods(b,T)[0].id;
  const v=oracle.act(b,'billVerify',{key,date:'2026-12-18',amount:100},T);assert.ok(!v.error,v.error);assert.equal(v.state.periods[key].paid,0);assert.equal(v.state.periods[key].splits.length,2);
  const x=rig(),classic={people:'我:50、家人:50',currency:'CNY'};ok(x.install('LS-325','oldsplit',classic,'life',true));x.doAct('oldsplit','b3Split',{name:'已垫付',amount:'100',person:'我',at:'now'});
  ok(x.install('LS-460','family',route('LS-460')==='LS-325'?classic:{object:'房租',start:'2026-12',dueDay:'18',statementDay:'5'}));x.restart();
  assert.ok(x.engine().obligations.some(o=>o.id.startsWith('oldsplit:')&&o.settledMinor===10000));const initialActions=x.actions('family').map(a=>a.id);
  const vcmd=x.cmd('family','e471BillVerify',{amount:'100',due:String(at('2026-12-18'))},'family:period0');ok(x.run(vcmd),'verify without a service payment via public source route; offered: '+initialActions.join(', '));
  x.doAct('family','e471SharePay',{amount:'10'},'family:period0~1');x.restart();const ob=x.engine().obligations.find(o=>o.id==='family:period0');assert.equal(ob.amountMinor,10000);assert.equal(ob.settledMinor??0,0);
  assert.equal(x.engine().obligations.find(o=>o.id==='family:period1').amountMinor,undefined);
});

test('cross-preset owner command: maintenance pauses just the selected alias and cannot retire a protected schedule or another room',()=>{
  const x=rig();for(const [src,id,room] of [['LS-436','a','life'],['LS-157','b','life'],['LS-436','c','work']])ok(x.install(src,id,{},room,false,'同名床单'));
  ok(x.install('LS-032','protected',{slots:'09:00'}));ok(x.install('LS-424','ops'));const pause=x.offered('ops','a471PauseCandidate',{},'a');
  x.unchanged(x.cmd('ops','a471PauseCandidate',{},'protected'));x.unchanged(x.cmd('ops','a471PauseCandidate',{},'c'));
  ok(x.run(pause));x.restart();x.unchanged(pause);assert.deepEqual(x.engine().presets.filter(p=>p.pauses?.length).map(p=>p.id),['a']);
  assert.equal(x.view('b').active,true);assert.ok(!x.engine().observations.some(r=>r.observation.subjectId==='a:main'));
  ok(x.install('LS-426','resume'));x.doAct('resume','a471ResumeCandidate',{},'a');x.restart();assert.ok(x.view('a').active);assert.ok(x.view('b').active);
});

test('AUD-11 LS-334 positive scope: a selected same-room bill must be reportable without entering its debt a second time',()=>{
  const b=proto('LS-316',{object:'应付',dueDay:18}),key=oracle.periods(b,T)[0].id;
  const paidLater=oracle.act(b,'billVerify',{key,date:'2026-12-18',amount:'43.21'},T).state;
  assert.ok(oracle.report(proto('LS-334',{sourceIds:[b.id]}),T,[paidLater]).money.some(p=>p.value===43.21));
  const x=rig();bill(x,'LS-316','permitted');verify(x,'permitted',0,'43.21');const initial=x.engine().obligations;
  const def=lifePreset(route('LS-334')),hasSources=def.setup.some(f=>f.key==='sources');ok(x.install('LS-334','rep',{...(def.setup.some(f=>f.key==='at')?{at:String(T+DAY)}:{}),...(hasSources?{sources:'permitted'}:{})}));
  if(!hasSources){const a=x.actions('rep').find(a=>a.fields.some(f=>f.key==='sources'));ok(x.run(a?x.offered('rep',a.id,{sources:'permitted'}):x.cmd('rep','d471Sources',{sources:'permitted'})),'authorize existing same-room bill; offered: '+x.actions('rep').map(a=>a.id));}
  x.restart();assert.match(JSON.stringify(x.view('rep')),/43\.21/);assert.deepEqual(x.engine().obligations,initial,'a report must not create a duplicate obligation');
});

// FORM: adapters, model and ArkUI always come from the selected product tree. An explicit
// read-only override can supply just the two browser scripts absent from a WIP checkout.
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';
const formRoot=resolve(process.env.SCENE471_PRODUCT_ROOT??fileURLToPath(new URL('..',import.meta.url)));
const browserRoot=process.env.SCENE471_WEB_ASSETS_ROOT??formRoot;
const productText=p=>readFileSync(join(['desktop/web/scenes.js','desktop/web/scene-fields.js'].includes(p)?browserRoot:formRoot,p),'utf8');
const productModule=p=>import(pathToFileURL(join(formRoot,p)).href);
async function formRig(){
  assert.ok(existsSync(join(formRoot,'desktop/scene-web.mjs')),'Set SCENE471_PRODUCT_ROOT to the full product checkout (including desktop/scene-web.mjs)');
  const [{sceneRequest},{LifeApplication:App},{freshBook},{storedLife},{decodeLifeState},{enginePresetView}]=await Promise.all([
    'desktop/scene-web.mjs',...['LifeApplication','Journal','LifeContracts','LifeSnapshot','EnginePresetView'].map(s=>'entry/src/main/ets/model/'+s+'.ts')].map(productModule));
  let now=T,raw=JSON.stringify(storedLife(freshBook()));const assets=new Set(['form-picture']);
  const repo={load:()=>decodeLifeState(raw),save:v=>{raw=JSON.stringify(v);}}, runtime={now:()=>now,id:randomUUID,roll:()=>0,mailImageExists:id=>assets.has(id)};
  let app=new App(repo,runtime);const run=c=>app.runOwner(c),engine=()=>app.ownerLifeEngine();
  const get=(route,q,m=false)=>sceneRequest(app,now,m,'GET',route,new URLSearchParams(q));
  const post=(route,p,m=false,params=new URLSearchParams())=>sceneRequest(app,now,m,'POST',route,params,p);
  const setup=(src,m=false)=>ok(get('setup',{entry:src,room:'life'},m));
  const save=(s,fields,m=false)=>post('install',{entryId:s.id,installId:randomUUID(),title:s.name,roomId:s.roomId,utcOffsetMinutes:0,fields},m);
  const install=(src,vals={},m=false)=>{const s=setup(src,m);return ok(save(s,defaults(s.fields,vals),m),src).id;};
  const detail=(id,m=false)=>ok(get('detail',{id},m)).view;
  const action=(v,id,target)=>{const a=[...v.actions,...v.rows.flatMap(r=>r.actions)].find(a=>a.id===id&&(target===undefined||a.targetId===target));assert.ok(a,id);return a;};
  const act=(id,a,fields,m=false)=>post('act',{id,action:a.id,targetId:a.targetId,revision:a.revision,fields},m);
  return {get,post,setup,save,install,detail,action,act,engine,run,raw:()=>raw,clock:()=>app.ownerView().clock,tick:t=>{now=t;ok(app.refreshLifeEngine());},alarms:()=>projectEngineAlarms(app.ownerView(),engine(),now),model:id=>enginePresetView(app.ownerView(),engine(),id,now,run),restart:()=>{app=new App(repo,runtime);}};
}
// The renderer and its closures are product code. Only the handful of DOM primitives they
// consume are hosted here; no claim of browser layout, native dialog or HTTP/auth coverage.
class FormNode {
  constructor(tag){this.tag=tag;this.children=[];this.value='';}
  append(...kids){this.children.push(...kids);} replaceChildren(...kids){this.children=kids;}
  setAttribute(k,v){this[k]=v;} addEventListener(){} showModal(){this.open=true;}
}
class FormOption extends FormNode {constructor(label,id){super('option');this.textContent=label;this.value=id;}}
function controls(fields,preset){
  const Node=FormNode,Option=FormOption;
  const root=new Node('form');const render=vm.runInNewContext(productText('desktop/web/scene-fields.js').replace(/^export /gm,'')+'\nformFields',{
    document:{createElement:tag=>new Node(tag)},Option,Date});
  const read=render(root,fields,preset),walk=n=>[n,...n.children.flatMap(walk)];
  return {read:()=>({...read()}),nodes:()=>walk(root),valid:()=>walk(root).every(n=>!n.required||!!n.value)};
}
function chooseChecks(form,labels){for(const l of form.nodes().filter(n=>n.tag==='label')){const [label,input]=l.children;if(input?.type==='checkbox')input.checked=labels.includes(label.textContent);}}
function nativeMethod(text,signature){const at=text.indexOf(signature);assert.notEqual(at,-1,signature);const end=text.indexOf('\n  }',at);assert.notEqual(end,-1);return text.slice(at,end+4);}
async function nativeSourceForm(schema,engine,preset,room){
  const base=pathToFileURL(join(formRoot,'entry/src/main/ets/components/SceneNativeData.ets'));
  const dataJS=stripTypeScriptTypes(readFileSync(base,'utf8')).replace(/from '(\.\.\/model\/[^']+)'/g,(_,p)=>`from '${new URL(p+'.ts',base).href}'`);
  const helpers=await import('data:text/javascript;base64,'+Buffer.from(dataJS).toString('base64'));
  const text=productText('entry/src/main/ets/components/EnginePresets.ets');
  const names=['aboutToAppear():','private choiceOptions(','private fieldValue(','private dayRangeError(','private slotsReady(','private commit('];
  const quick=text.match(/  private isStockRecord\(\)[^\n]+\n  private isQuickRecord\(\)[^\n]+/);assert.ok(quick);
  const methods=names.map(s=>nativeMethod(text,s)).concat(quick[0]).join('\n');
  const Form=vm.runInNewContext(stripTypeScriptTypes('(class Form{'+methods+'})'),{...helpers});
  const f=Object.assign(new Form(),{schema,engine,roomId:room,plusId:'',mechanismId:preset,actionId:'d471Sources',saved:()=>{}});f.aboutToAppear();return f;
}

test('FORM-01 Web: an untouched empty medication schedule cannot create a real time policy',async()=>{
  const h=await formRig(),s=h.setup('LS-030'),slot=s.fields.find(f=>f.kind==='timeSlots');assert.deepEqual(JSON.parse(slot.initial??'[]'),[]);
  const before=h.raw(),form=controls(s.fields,s.presetId);
  if(form.valid()){
    let values;try{values=form.read();}catch(error){assert.match(error.message,/时|填/);}
    if(values){const r=h.save(s,values);h.restart();const p=h.engine().presets?.find(p=>p.id===r.id);
      assert.notEqual(r.code,'OK',`untouched slots persisted as ${p?.sceneConfig?.slots}; enabled policies=${h.engine().policies.filter(q=>q.id.startsWith(r.id+':')&&q.enabled!==false).length}`);}
  }
  assert.equal(h.raw(),before);
});
test('FORM-02 Web: explicitly selected wall time survives rendering, install, confirmation and restart',async()=>{
  const h=await formRig(),s=h.setup('LS-030'),f=controls(s.fields,s.presetId);
  if(!f.nodes().some(n=>n.type==='time'))f.nodes().find(n=>n.tag==='button'&&n.textContent.includes('添加')).onclick();
  f.nodes().find(n=>n.type==='time').value='09:17';const id=ok(h.save(s,f.read())).id;
  const a=h.action(h.detail(id),'r471ConfirmSlot');ok(h.act(id,a,controls(a.fields,s.presetId).read()));h.restart();
  assert.equal(h.engine().presets.find(p=>p.id===id).sceneConfig.slots,'09:17');assert.equal(h.engine().observations.filter(r=>r.observation.metric==='r471ConfirmSlot').length,1);
});
test('FORM-03 ArkUI: reopening and confirming an unchanged authorized photo source must preserve it',async()=>{
  const h=await formRig(),album=h.install('LS-443'),id=h.install('LS-066',{sources:album});h.restart();
  const v=h.model(id),a=h.action(v,'d471Sources'),p=h.engine().presets.find(p=>p.id===id);assert.equal(a.fields[0].initial,album);
  const form=await nativeSourceForm(a.fields,h.engine(),p.presetId,p.roomId);let submitted=0;
  form.submit=fields=>{submitted++;return ok(h.run({op:'act_on_engine_preset',enginePreset:{id,action:a.id,revision:p.revision,fields:{...fields}}}));};
  form.commit();form.commit();assert.equal(submitted,1);h.restart();assert.equal(h.engine().presets.find(p=>p.id===id).sceneConfig.sources,album,'confirm without edits erased an authorized source');
});
test('FORM-04 Web: a recall source picker must not offer sources its submit endpoint rejects',async()=>{
  const h=await formRig(),album=h.install('LS-443'),breakfast=h.install('LS-001'),id=h.install('LS-066');
  const s=h.detail(id),a=h.action(s,'d471Sources'),f=controls(a.fields,s.presetId);chooseChecks(f,[h.detail(album).title]);assert.equal(f.read().sources,album);
  ok(h.act(id,a,f.read()));h.restart();assert.equal(h.engine().presets.find(p=>p.id===id).sceneConfig.sources,album);
  const edit=h.action(h.detail(id),'d471Sources'),bad=edit.fields[0].options?.find(o=>o.id===breakfast);if(!bad)return;
  const g=controls(edit.fields,s.presetId);chooseChecks(g,[bad.label]);assert.equal(g.read().sources,breakfast);
  const before=h.raw(),reply=h.act(id,edit,g.read());if(reply.code!=='OK')assert.equal(h.raw(),before);
  assert.fail(`displayed ineligible daily schedule ${bad.label}; selecting it returned ${reply.code} (do not fix by widening authorization)`);
});
test('FORM-05 Web photo source: same-room image selectable, text/other room absent, joined once after reload',async()=>{
  const h=await formRig(),id=h.install('LS-443'),send=(roomId)=>ok(h.run({op:'send_photo',roomId,targetId:'form-picture',text:'合成照片'})).entityId;
  const original=send('life');send('work');ok(h.run({op:'send_message',roomId:'life',text:'合成文字'}));const v=h.detail(id),a=h.action(v,'d471Photo');
  assert.deepEqual(a.fields.find(f=>f.key==='photo').options.map(o=>o.id),[original]);const f=controls(a.fields,v.presetId);assert.equal(f.valid(),false);
  f.nodes().find(n=>n.tag==='select').value=original;ok(h.act(id,a,f.read()));h.restart();assert.equal(h.model(id).rows.filter(r=>r.noteId===original).length,1);
  assert.ok(!h.detail(id).actions.some(a=>a.id==='d471Photo'));
});

test('FORM-06 Maintenance: approve a manual finding and snapshot it; ordinary namespace cannot write it',async()=>{
  const h=await formRig(),s=h.setup('LS-429',true),id=ok(h.save(s,controls(s.fields,s.presetId).read(),true)).id;
  const v=h.detail(id,true),a=h.action(v,'a471External'),f=controls(a.fields,v.presetId);f.nodes().find(n=>n.tag==='select').value='issue';
  assert.equal(h.get('detail',{id}).code,'NOT_FOUND');const before=h.raw();assert.equal(h.act(id,a,f.read()).code,'NOT_FOUND');assert.equal(h.raw(),before);
  ok(h.act(id,a,f.read(),true));h.restart();const review=h.action(h.detail(id,true),'a471Review');ok(h.act(id,review,controls(review.fields,v.presetId).read(),true));h.restart();
  const records=h.engine().observations.map(r=>r.observation);assert.equal(records.find(o=>o.metric==='a471_external').outcome,'issue');
  assert.equal(JSON.parse(records.find(o=>o.metric==='a471_review').memo).external,'issue');
});
test('FORM-07 Mode source: explicitly mute one eligible rule, then end just that mode via return scene',async()=>{
  const h=await formRig(),routine=h.install('LS-001'),rule=h.engine().policies.find(p=>p.id.startsWith(routine+':'));
  const s=h.setup('LS-415'),f=controls(s.fields,s.presetId),opt=s.fields.find(f=>f.kind==='policies').options.find(o=>o.id===rule.id+'/mute');assert.ok(opt);
  chooseChecks(f,[opt.label]);const dt=f.nodes().filter(n=>n.type==='datetime-local');assert.equal(dt.length,2);dt[1].value='2026-12-11T10:00';
  const mode=ok(h.save(s,f.read())).id;const enable=h.action(h.detail(mode),'a471ModeEnable');ok(h.act(mode,enable,{}));h.restart();
  assert.deepEqual(h.engine().modes.find(m=>m.id===mode+':trip').effects,[{policyId:rule.id,action:'mute'}]);
  const ret=h.install('LS-416'),back=h.action(h.detail(ret),'a471Return',mode);ok(h.act(ret,back,{}));h.restart();
  assert.ok(!h.engine().modes.some(m=>m.id===mode+':trip'&&m.until>T));assert.notEqual(h.engine().policies.find(p=>p.id===rule.id).enabled,false);
});
test('FORM-08 LS-139: a level as a user-chosen reading unit, not a guessed catalog field',async()=>{
  const h=await formRig(),s=h.setup('LS-139'),setupForm=controls(s.fields,s.presetId);const unit=setupForm.nodes().find(n=>n.tag==='input'&&n.value==='%');assert.ok(unit);unit.value='级';
  const id=ok(h.save(s,setupForm.read())).id,v=h.detail(id),a=h.action(v,'d471Record'),f=controls(a.fields,v.presetId),n=f.nodes().find(n=>n.type==='number');assert.ok(n.required);
  assert.equal(f.valid(),false);assert.throws(f.read,/请填写/);const before=h.raw();assert.equal(h.act(id,a,{at:'now',value:'',note:''}).code,'INVALID_ARGUMENT');assert.equal(h.raw(),before);
  n.value='12';ok(h.act(id,a,f.read()));h.restart();assert.ok(h.detail(id).rows.some(r=>r.label==='12 级'));
});

// Run the shipped Web dialog callbacks, not a guess about which DTO property ought to
// be public. This harness starts *after* local approval: it is not an access-control test.
async function openWebDetail(h,title){
  const elements=new Map(),byId=id=>{if(!elements.has(id))elements.set(id,new FormNode(id));return elements.get(id);};
  const ui=vm.runInNewContext(productText('desktop/web/scene-fields.js').replace(/^export /gm,'')+'\n'+
    productText('desktop/web/scenes.js').replace(/^import [^\n]+\n/,'').replace(/^export /gm,'')+'\nsetupScenes',{
    document:{createElement:tag=>new FormNode(tag),getElementById:byId},window:{addEventListener(){}},Option:FormOption,Date,URLSearchParams,crypto:{randomUUID}});
  const walk=n=>[n,...n.children.flatMap(walk)],nodes=()=>walk(byId('scene-body')),settle=()=>new Promise(r=>setImmediate(r));
  const click=async b=>{assert.ok(b);await b.onclick();await settle();};
  const button=label=>nodes().find(n=>n.tag==='button'&&n.textContent===label);
  const request=async(path,opt)=>{const [route,query]=path.split('/').pop().split('?'),params=new URLSearchParams(query);
    const result=route==='access'?{reference:'local-test'}:opt.method==='POST'?h.post(route,JSON.parse(opt.body),false,params):h.get(route,params);
    if(result.code&&result.code!=='OK')throw Error(result.code);return {payload:result};};
  ui({request,post:data=>({method:'POST',body:JSON.stringify(data)}),refresh:async()=>{}}).mode(true,1);
  await click(byId('scene-open'));await click(button('申请本机控制台批准'));await click(button('已在控制台批准，进入'));await click(button(title));
  assert.ok(nodes().some(n=>n.tag==='h3'&&n.textContent===title));return {nodes,click,settle};
}
test('FORM-09 Classic LS-128: resume timing from its configured Web detail, not a different timer screen',async()=>{
  const h=await formRig(),id=h.install('existing:LS-128',{drawer:'study'}),v=h.model(id);assert.equal(v.drawerId,'study');
  // Positive control: same legacy instance/room using the native detail's normal owner operation.
  const ref=await formRig(),orig=ref.install('existing:LS-128',{drawer:'study'});
  ok(ref.run({op:'start_session',roomId:'life',drawerId:ref.model(orig).drawerId,title:ref.model(orig).title}));ref.restart();assert.equal(ref.clock().drawerId,'study');
  const ui=await openWebDetail(h,v.title),buttons=ui.nodes().filter(n=>n.tag==='button');const start=buttons.find(b=>/计时|开始创作|继续创作/.test(b.textContent));
  assert.ok(start,'actual Web detail buttons: '+buttons.map(b=>b.textContent).join(' / '));await ui.click(start);
  const confirm=ui.nodes().find(n=>n.tag==='form'&&n.onsubmit);if(confirm){await confirm.onsubmit({preventDefault(){}});await ui.settle();}
  h.restart();assert.equal(h.clock()?.drawerId,'study');assert.equal(h.clock().room,'life');
});

test('FORM-10 Web asset handover: every offered reminder-to-retire is eligible; confirm replacement only pauses the selected rule owner',async()=>{
  const h=await formRig(),daily=h.install('LS-001'),once=h.install('LS-072',{at:String(T+DAY)}),s=h.setup('LS-371');
  const rendered=()=>{const f=controls(s.fields,s.presetId),names=f.nodes().filter(n=>n.tag==='input'&&n.type==='text');names[0].value='旧手机';names[1].value='新手机';return f;};
  const a=rendered();chooseChecks(a,[h.detail(daily).title]);assert.equal(a.read().retire,daily);const id=ok(h.save(s,a.read())).id;
  const replace=h.action(h.detail(id),'e471Replace');ok(h.act(id,replace,controls(replace.fields,s.presetId).read()));h.restart();
  assert.equal(h.engine().presets.find(p=>p.id===daily).pauses.at(-1).from,T);assert.ok(!h.engine().presets.find(p=>p.id===once).pauses?.length);
  const bad=s.fields.find(f=>f.key==='retire').options?.find(o=>o.id===once);if(!bad)return;
  const b=rendered();chooseChecks(b,[bad.label]);assert.equal(b.read().retire,once);const before=h.raw(),reply=h.save(s,b.read());if(reply.code!=='OK')assert.equal(h.raw(),before);
  assert.fail(`non-pausable one-shot offered in replacement setup; selection returned ${reply.code}`);
});

// RETEST: enter by the source catalog id, not a constructed PresetTxn or a classic id.
// The current detail supplies action, revision, period and field defaults for every positive action.
async function sourceGate(){
  const h=await formRig();
  const install=(source,fields={},canonical=source)=>{
    const s=h.setup(source);assert.equal(s.id,source);assert.equal(s.presetId,'scene-'+canonical);
    const id=ok(h.save(s,defaults(s.fields,fields)),source).id,p=h.engine().presets.find(p=>p.id===id);
    assert.equal(p.presetId,s.presetId);assert.equal(p.sourceSceneId,source);return id;
  };
  const perform=(id,action,values={},target)=>{const a=h.action(h.detail(id),action,target);return h.act(id,a,defaults(a.fields,values));};
  const period=(id,key)=>h.engine().obligations.find(o=>o.id===id+':period'+key);
  return {...h,install,perform,period};
}
const cardFields={object:'核对账期',start:'2026-12',statementDay:'5',dueDay:'18'};
const verifyDecember=(h,id,amount)=>ok(h.perform(id,'e471BillVerify',{amount,due:String(at('2026-12-18'))},id+':period0'));
test('RETEST-04 LS-461: reject a non-member, accept an offered member and advance exactly one turn',async()=>{
  const h=await sourceGate(),id=h.install('LS-461',{members:'甲,乙',gap:'7',first:String(T)});
  const a=h.action(h.detail(id),'a471TurnDone'),names=a.fields.find(f=>f.key==='who').options.map(o=>o.id);
  assert.deepEqual(names,['甲','乙']);const raw=h.raw();assert.equal(h.perform(id,a.id,{who:'丙'}).code,'INVALID_ARGUMENT');assert.equal(h.raw(),raw);
  ok(h.perform(id,a.id,{who:names[0]}));h.restart();assert.match(h.detail(id).headline,/本轮轮到 乙/);
  assert.ok(h.detail(id).rows.some(r=>r.label==='预定 甲 → 实际 甲'));assert.equal(h.engine().subjects.find(s=>s.id===id+':main').plannedAt,T+7*DAY);
});
test('RETEST-05 LS-313: overpay refused for the offered December target; exact payment settles only that period',async()=>{
  const h=await sourceGate(),id=h.install('LS-313',cardFields);verifyDecember(h,id,'100.00');const target=id+':period0',raw=h.raw();
  assert.equal(h.perform(id,'e471BillPay',{amount:'100.01'},target).code,'INVALID_ARGUMENT');assert.equal(h.raw(),raw);
  ok(h.perform(id,'e471BillPay',{amount:'100.00'},target));h.restart();assert.equal(h.period(id,0).settledMinor,10000);assert.equal(h.period(id,1).amountMinor,undefined);
});
test('RETEST-08 LS-095: no finish offered for unknown total, partial receipt stays open, matching receipt closes it',async()=>{
  const h=await sourceGate(),id=h.install('LS-095',{object:'退款'}),view=()=>h.detail(id);
  assert.ok(!view().actions.some(a=>a.id==='r471FollowDone'));assert.match(view().lines.join(),/0 \/ 未知/);
  const raw=h.raw(),rev=h.action(view(),'r471FollowTotal').revision;assert.equal(h.act(id,{id:'r471FollowDone',revision:rev},{}).code,'CONFLICT');assert.equal(h.raw(),raw);
  ok(h.perform(id,'r471FollowTotal',{amount:'12.34'}));ok(h.perform(id,'r471Part',{amount:'10.00'}));assert.match(view().status,/部分/);
  ok(h.perform(id,'r471Part',{amount:'2.34'}));h.restart();assert.equal(view().status,'已确认结果');assert.match(view().lines.join(),/12\.34 \/ 12\.34/);
});
test('RETEST-09 LS-368: offered partial result persists both the issue and the next reminder',async()=>{
  const h=await sourceGate(),id=h.install('LS-368',{gap:'7',anchor:'first',date:String(T+DAY)});h.tick(T+DAY);
  assert.ok(h.action(h.detail(id),'r471Inspect').fields.find(f=>f.key==='result').options.some(o=>o.id==='部分恢复'));
  ok(h.perform(id,'r471Inspect',{result:'部分恢复'}));h.restart();const v=h.detail(id);assert.match(v.status,/待处理问题/);assert.match(v.lines.join(),/部分恢复/);
  assert.ok(h.alarms().some(a=>a.ruleId.startsWith(id+':')&&new Date(a.at).toISOString().startsWith('2026-12-16')));
});
test('RETEST-10 LS-460 alias of 325: verified bill, two distinct member shares, only chosen share paid',async()=>{
  const h=await sourceGate(),id=h.install('LS-460',cardFields,'LS-325');verifyDecember(h,id,'100.00');
  const rows=()=>h.detail(id).rows.filter(r=>r.actions.some(a=>a.targetId?.startsWith(id+':period0~')));
  assert.equal(rows().length,2);const target=id+':period0~1';ok(h.perform(id,'e471SharePay',{amount:'10.00'},target));h.restart();
  assert.match(rows().find(r=>r.actions.some(a=>a.targetId===target)).detail,/已结算 10 \/ 50/);
  assert.match(rows().find(r=>r.actions.some(a=>a.targetId===id+':period0~0')).detail,/已结算 0 \/ 50/);
  assert.equal(h.period(id,0).amountMinor,10000);assert.equal(h.period(id,0).settledMinor??0,0);assert.equal(h.period(id,1).amountMinor,undefined);
});
test('RETEST-11 LS-334: authorized existing bill appears without entering or copying a new obligation',async()=>{
  const h=await sourceGate(),bill=h.install('LS-316',{object:'应付',start:'2026-12',dueDay:'18'});verifyDecember(h,bill,'43.21');
  const initial=h.engine().obligations,id=h.install('LS-334');assert.doesNotMatch(JSON.stringify(h.detail(id)),/43\.21/);
  const a=h.action(h.detail(id),'d471Sources');assert.ok(a.fields.find(f=>f.key==='sources').options.some(o=>o.id===bill));
  ok(h.perform(id,a.id,{sources:bill}));h.restart();assert.match(JSON.stringify(h.detail(id)),/43\.21/);assert.deepEqual(h.engine().obligations,initial);
  ok(h.perform(id,a.id,{sources:''}));h.restart();assert.doesNotMatch(JSON.stringify(h.detail(id)),/43\.21/);assert.deepEqual(h.engine().obligations,initial);
});

test('FORM-11 Web report source: the same bill and its payment produce different past/future results, without a new bill',async()=>{
  const h=await sourceGate(),bill=h.install('LS-316',{object:'同一本账',dueDay:'10',start:'2026-12'}),target=bill+':period0';
  ok(h.perform(bill,'e471BillVerify',{amount:'42.00',due:String(T+2*DAY)},target));ok(h.perform(bill,'e471BillPay',{amount:'5.25'},target));const ledger=h.engine().obligations;
  const s=h.setup('LS-339');for(const [scope,expected] of [['future',/待付：36\.75/],['past',/已付：5\.25/]]){
    const edit=controls(s.fields,s.presetId),dir=edit.nodes().find(n=>n.tag==='select'&&n.children.some(o=>o.value==='past'));assert.equal(dir.value,'future');
    if(scope==='past')dir.value='past';chooseChecks(edit,[h.detail(bill).title]);const id=ok(h.save(s,edit.read())).id;
    ok(h.perform(id,'d471ReportSave'));h.restart();assert.match(h.detail(id).rows.find(r=>r.label.startsWith('保存的简报')).detail,expected);
  }assert.deepEqual(h.engine().obligations,ledger);
});

test('FORM-12 Web stage recommendations: choose a recommended setup, then explicitly install and perform its own action',async()=>{
  const h=await sourceGate(),stage=h.install('LS-398',{object:'合住'}),rec=h.model(stage).rows.find(r=>r.id==='recommend:LS-461');
  assert.equal(rec.page,'presetSetup');assert.equal(h.engine().presets.length,1);
  const ui=await openWebDetail(h,h.detail(stage).title),row=ui.nodes().find(n=>n.tag==='article'&&n.children.some(c=>c.textContent===rec.label));assert.ok(row);
  const walk=n=>[n,...n.children.flatMap(walk)],link=walk(row).find(n=>n.tag==='button'||n.tag==='a'||typeof n.onclick==='function');
  assert.ok(link,'recommendation is static text: '+row.children.map(c=>c.textContent).join(' / '));await ui.click(link);
  assert.equal(h.engine().presets.length,1,'opening must not implicitly install anything');const f=ui.nodes().find(n=>n.tag==='form'&&n.onsubmit);assert.ok(f,'recommended setup not rendered');
  await f.onsubmit({preventDefault(){}});await ui.settle();h.restart();const child=h.engine().presets.find(p=>p.sourceSceneId==='LS-461');assert.equal(child?.roomId,'life');
  ok(h.perform(child.id,'a471TurnDone',{who:'我'}));h.restart();assert.match(h.detail(child.id).headline,/家人/);
});
