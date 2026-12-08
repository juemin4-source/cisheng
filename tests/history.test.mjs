import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync,rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { historyRecords, historyTime, historyInWindow } from '../entry/src/main/ets/model/History.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { createDesktopServer } from '../desktop/server.mjs';
import { historyQuery, historyView } from '../desktop/history-web.mjs';

const at=(day,h=0,m=0)=>+new Date(2026,11,day,h,m);
const now=at(4,18), h=3600000;
const read=(book,params={})=>historyView(book,now,historyQuery(new URLSearchParams(params)));
const note=(id,room,text,extra={})=>({id,room,text,at:at(4,8),kind:'text',ref:'',...extra});
function example(){
  const b=freshBook();
  b.notes=[note('hello','life','散步后记下的事'),note('x','work','藏起来的原始消息'),note('copy','life','藏起来的原始消息',{kind:'reference',sourceId:'x'}),note('reply','life','藏起来的原始消息',{replyTo:'x'}),
    note('gone','life','删除了的文本',{hidden:true}),note('locked','life','锁定的文本',{locked:true}),note('draft','life','未保存的文本',{draft:true}),
    note('trace-one','work','跨午夜工作',{at:at(4,2),kind:'trace',ref:'one'}), note('trace-two','life','忘了收工',{kind:'trace',ref:'two'}),
    note('counter','books','读了20页',{kind:'count',factId:'count-20'}),note('counter-copy','life','读了20页',{kind:'reference',factId:'count-20',sourceId:'counter'}),
    note('counter-back','books','归还更正-5页',{kind:'count',factId:'count-minus'}),note('reversed','books','撤销的999页',{kind:'count',factId:'count-void'}),
    note('counter-missing','books','不该可见',{kind:'count',factId:'count-private'})];
  const fact=(id,counterId,delta,voided=false)=>({id,kind:'count',roomId:'books',counterId,delta,unit:'页',title:'翻书',at:at(4,9),voided});
  b.chat={facts:[fact('count-20','pages',20),fact('count-minus','pages',-5),fact('count-void','pages',999,true),fact('count-private','private',720)],counters:[{id:'pages',title:'翻书页数'},{id:'private',title:'秘密计数器',locked:true}],configs:[],favorites:[{id:'hello'}]};
  b.traces=[{id:'one',title:'跨午夜工作',drawer:'work',at:at(4,2),spans:[{from:at(3,23),to:at(4,0)},{from:at(4,1),to:at(4,2)}],confirmed:true,bookmark:'分段处理',lineage:['work']},
    {id:'two',title:'忘了收工',drawer:'u',at:at(4,8),spans:[{from:at(4,0),to:at(4,8)}],confirmed:false,bookmark:''}];
  b.mail={pages:[{id:'unwritten',day:'2026-12-01',draft:{extraAnswer:'只在草稿箱'}},{id:'written',day:'2026-12-03',template:{name:'日记'},draft:{extraAnswer:'保存后的秘密草稿'},saved:{sections:[{blocks:[{kind:'text',text:'已存的日记'},{kind:'ref',text:'不要索引快照'}]}],extraAnswer:''}}],
    letters:[{id:'delivery:ready',day:'2026-12-02',type:'future',title:'已送到的信',body:'多年后'},{id:'delivery:sealed',day:'2026-12-01',type:'future',title:'密封未投递的信'},{id:'recall',day:'2026-12-04',type:'recall',sourceKind:'record',sourceId:'x',title:'回忆快照',quote:'藏起来的原始消息'}],
    scheduled:[{id:'ready',status:'delivered'},{id:'sealed',status:'pending'}]};
  b.answers=[{id:'old',at:at(4,6),wish:'未来只是假设'}];
  return b;
}

test('history uses one authorised canonical set for days, timeline, stats, search and original IDs',()=>{
  const b=example();b.historyHiddenSources=['room:work'];
  const all=read(b,{view:'stats'});
  assert.deepEqual(all.days,['2026-12-02','2026-12-03','2026-12-04']);
  const str=JSON.stringify(all);
  for(const value of ['藏起来','跨午夜工作','不该可见','撤销的','密封未投递','未保存','锁定的','删除了','不要索引快照','只在草稿箱','保存后的秘密草稿'])assert.ok(!str.includes(value),value);
  assert.equal(read(b,{id:'note:x'}),undefined);
  assert.equal(read(b,{id:'trace:one'}),undefined);
  assert.equal(read(b,{q:'藏起来'}).total,0);
  assert.equal(read(b,{q:'已存的日记'}).entries[0].target.id,'written');
  assert.equal(read(b,{q:'已送到的信'}).total,1);
  assert.deepEqual(all.stats.tools.map(x=>[x.id,x.amount,x.count]),[['pages',15,2]]);
  assert.equal(all.stats.duration,0);
  assert.equal(all.stats.pending,1);
  assert.equal(all.stats.facts,6);
  assert.equal(read(b,{favorite:'1'}).total,1);
  assert.equal(read(b,{view:'setup'}).sources.find(x=>x.id==='room:work').enabled,false);
});

test('calendar marks both sides of midnight and clips only confirmed segments to selected day or range',()=>{
  const b=example();
  const a=read(b,{day:'2026-12-03'}), z=read(b,{day:'2026-12-04'});
  assert.equal(a.stats.duration,h);
  assert.equal(z.stats.duration,h);
  assert.equal(z.track[0].label,'01:00 – 02:00');
  assert.equal(a.track[0].label,'23:00 – 24:00');
  assert.equal(z.entries.find(x=>x.id==='trace:one').localDay,'2026-12-03');
  assert.equal(read(b,{from:'2026-12-03',to:'2026-12-04',kind:'time',state:'confirmed'}).total,1);
  b.traces[0].correctedMs=h;
  assert.equal(read(b,{day:'2026-12-04'}).stats.duration,0);
  assert.deepEqual(read(b,{id:'trace:one'}).segmentLabels,['2026-12-03 23:00 — 2026-12-04 00:00']);
});

test('history query accepts deterministic filters and rejects forged identities, bad dates and ambiguous lookups',()=>{
  for(const qs of ['viewer=family','actor=owner','from=2026-02-30','from=2026-12-05&to=2026-12-04','q=a&q=b','id=note%3Ax&source=room%3Alife','compareFrom=2026-12-02'])assert.equal(historyQuery(new URLSearchParams(qs)),undefined,qs);
  assert.ok(historyQuery(new URLSearchParams('from=2026-12-01&to=2026-12-04&kind=count&source=room%3Abooks')));
});

test('owner changes history inclusion transactionally and survives restart without deleting source records', async()=>{
  const dir=mkdtempSync(join(tmpdir(),'life-history-test-'));
  let app;
  const start=async()=>{app=createDesktopServer({directory:dir,now:()=>now});await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));return `http://127.0.0.1:${app.address().port}`;};
  const stop=()=>new Promise(resolve=>app.close(resolve));
  let base;
  const run=input=>fetch(base+'/ui/v2/command',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(input)});
  const archive=qs=>fetch(`${base}/ui/v2/history?${qs}`);
  try{
    base=await start();
    let r=await run({op:'send_message',roomId:'books',text:'单独的记录'});assert.equal(r.status,200);const {entityId}=await r.json();
    assert.equal((await (await archive('q=单独')).json()).total,1);
    r=await run({op:'set_history_source',targetId:'room:books',done:false});assert.equal(r.status,200);
    assert.equal((await (await archive('')).json()).days.length,0);
    assert.equal((await archive(`id=note:${entityId}`)).status,404);
    assert.equal((await run({op:'set_history_source',targetId:'room:nonesuch',done:true})).status,400);
    await stop();base=await start();
    assert.equal((await (await archive('view=setup')).json()).sources.find(s=>s.id==='room:books').enabled,false);
    assert.equal((await run({op:'set_history_source',targetId:'room:books',done:true})).status,200);
    assert.equal((await archive(`id=note:${entityId}`)).status,200);
  } finally {if(app?.listening)await stop();rmSync(dir,{recursive:true,force:true});}
});

test('revising a real trace preserves evidence, supports exclusions, and rejects stale or hidden edits',async()=>{
  const dir=mkdtempSync(join(tmpdir(),'life-trace-revision-'));
  let clock=at(4,9);
  const app=createDesktopServer({directory:dir,now:()=>clock});
  await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
  const base=`http://127.0.0.1:${app.address().port}`;
  const post=(route,input)=>fetch(base+route,{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(input)});
  const run=x=>post('/ui/v2/command',x);
  const revise=x=>post('/ui/v2/history/command',x);
  const archive=(q={})=>fetch(`${base}/ui/v2/history?${new URLSearchParams(q)}`);
  try{
    assert.equal((await run({op:'start_session',roomId:'work',title:'真人工作',drawerId:'work'})).status,200);
    const {session}=await (await fetch(base+'/ui/v2/notebook')).json();
    clock+=2*h;
    assert.equal((await run({op:'finish_session',sessionId:session.id,text:'原备注'})).status,200);
    const {entries}=await (await archive({day:'2026-12-04',kind:'time'})).json();
    const id=entries[0].id;
    const {rev,rawMs}=await (await archive({id})).json();assert.equal(rawMs,2*h);
    const edit={op:'revise_trace',id,title:'重新归类',drawerId:'study',text:'新备注',status:'confirmed',occurredAt:'2026-12-03T08:30:00',correctedMs:900000,revision:rev};
    assert.equal((await revise(edit)).status,200);
    assert.equal((await revise(edit)).status,409);
    let after=await (await archive({id})).json();
    assert.deepEqual([after.localDay,after.rawMs,after.duration,after.segments.length,after.revisionHistory[0].bookmark],['2026-12-03',2*h,900000,0,'原备注']);
    assert.equal((await (await archive({day:'2026-12-03'})).json()).stats.duration,900000);
    assert.equal((await (await archive({day:'2026-12-04'})).json()).stats.duration,0);
    assert.equal((await revise({...edit,revision:after.rev,status:'excluded',correctedMs:undefined})).status,200);
    const {stats}=await (await archive({day:'2026-12-03'})).json();
    assert.deepEqual([stats.duration,stats.pending,stats.excluded],[0,0,1]);
    after=await (await archive({id})).json();
    assert.equal((await run({op:'set_history_source',targetId:'room:work',done:false})).status,200);
    assert.equal((await revise({...edit,revision:after.rev})).status,404);
    const draft={op:'add_trace',roomId:'life',title:'补记之前的阅读',drawerId:'study',text:'没有原始计时',status:'confirmed',occurredAt:'2026-12-03T12:00:00',correctedMs:600000};
    assert.equal((await revise({...draft,roomId:'work'})).status,400);
    const saved=await revise(draft);assert.equal(saved.status,200);const {entityId}=await saved.json();
    const manual=await (await archive({id:`trace:${entityId}`})).json();
    assert.deepEqual([manual.rawMs,manual.duration,manual.segments.length,manual.localDay],[0,600000,0,'2026-12-03']);
    const img=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+cKzgAAAAASUVORK5CYII=','base64');
    const uploaded=await fetch(base+'/ui/v2/mail/image',{method:'POST',headers:{Origin:base,'Content-Type':'image/png'},body:img});assert.equal(uploaded.status,200);
    const asset=await uploaded.json();
    const posted=await run({op:'send_photo',roomId:'books',targetId:asset.id,text:'旧照片'});assert.equal(posted.status,200);
    const photo=await posted.json();const photoUrl=`${base}/ui/v2/history/image?${new URLSearchParams({id:`note:${photo.entityId}`,index:0})}`;
    assert.equal((await fetch(photoUrl)).status,200);
    assert.equal((await run({op:'set_history_source',targetId:'room:books',done:false})).status,200);
    assert.equal((await fetch(photoUrl)).status,404);
  } finally {await new Promise(resolve=>app.close(resolve));rmSync(dir,{recursive:true,force:true});}
});

test('plan actuals and date comparison use the same filtered trace spans, not plan hours',()=>{
  const b=example();
  b.budgets=[{week:'2026-11-30',capacity:40,allocations:[0,10]}];
  const view=read(b,{view:'stats',from:'2026-12-04',to:'2026-12-04',compareFrom:'2026-12-03',compareTo:'2026-12-03'});
  assert.equal(view.stats.duration,h);assert.equal(view.comparison.duration,h);
  assert.equal(view.plans[0].allocations[0].hours,10);
  assert.equal(view.planActual['2026-11-30:legacy:2026-11-30'].work,2*h);
  b.historyHiddenSources=['room:work','want'];
  const hidden=read(b,{view:'stats'});assert.equal(hidden.plans.length,0);assert.equal(hidden.stats.duration,0);
});


test('native history projects authorized facts and routes without exposing hidden derivatives or diary drafts',()=>{
  const b=example();b.historyHiddenSources=['room:work'];
  const rows=historyRecords(b,now);
  for(const x of ['note:x','note:copy','note:reply','trace:one','fact:count-void','fact:count-private','diary:unwritten','letter:delivery:sealed'])assert.ok(!rows.some(r=>r.id===x),x);
  assert.equal(rows.find(r=>r.id==='diary:written').page,'diaryRead');
  assert.equal(rows.find(r=>r.id==='trace:two').page,'trace');
  assert.equal(rows.filter(r=>r.kind==='count').reduce((a,r)=>a+r.amount,0),15);
  b.historyHiddenSources=[];
  const row=historyRecords(b,now).find(r=>r.id==='trace:one');
  assert.equal(historyTime(row,at(4,0),at(5,0)),h);
  assert.equal(historyInWindow(row,at(4,0),at(5,0)),true);
  b.traces[0].correctedMs=h;
  assert.equal(historyInWindow(historyRecords(b,now).find(r=>r.id==='trace:one'),at(4,0),at(5,0)),false);
});
