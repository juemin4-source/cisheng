import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dreamCatalog } from '../entry/src/main/ets/model/DreamCatalog.ts';
import { dreamMap, dreamMarkdown } from '../entry/src/main/ets/model/DreamAtlas.ts';
import { phoneAllowsCommand, phoneWorkbenchBook } from '../entry/src/main/ets/model/PhoneLan.ts';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { notebookView, ownerCommand } from '../desktop/web-notebook.mjs';

function fixture(initial=freshBook(), from=new Date(2026,11,7,9,0).getTime()) {
  let at=from, seq=0, state=storedLife(initial);
  const repo={load:()=>structuredClone(state),save:x=>{state=structuredClone(x);}};
  const runtime={now:()=>at,id:()=>`test-${++seq}`,roll:()=>0};
  let app=new LifeApplication(repo,runtime);
  const set=m=>{at=m;};
  const run=(op,args={},want='OK')=>{const r=app.runOwner({op,...args});assert.equal(r.code,want,op);return r.entityId;};
  const view=()=>notebookView(app,at);
  return {run,view,set,now:()=>at,advance:ms=>{at+=ms;},app:()=>app,restart:()=>{app=new LifeApplication(repo,runtime);},disk:()=>state};
}

test('first-use wishes are optional, atomic, no seeded tasks, no automatic reminders',()=>{
  const x=fixture();assert.deepEqual(x.view().tasks,[]);assert.equal(x.view().want.skipped,false);
  x.run('write_first_wishes',{wishes:[{kind:'dream',title:'写剧本'},{kind:'goal',title:'写完第一幕'},{kind:'habit',title:'每天看电影'}]});
  x.run('write_first_wishes',{wishes:[{kind:'dream',title:'重试'}]},'CONFLICT');
  x.restart();const b=x.view();assert.equal(b.want.skipped,true);assert.deepEqual(b.want.dreams.map(w=>w.title),['写剧本']);assert.equal(b.tasks[0].drawerId,'u');
  assert.equal(b.want.habits[0].condition.mode,'check');assert.equal(b.want.rules.length,0);assert.equal(b.traces.length,0);assert.equal(b.notes.length,0);
});

test('legacy drawer/task IDs, source links and trace lineage survive moves, classification and restart',()=>{
  const b=freshBook(); b.tasks.push({id:'old-task',title:'旧事项',drawer:'work',done:false,bookmark:'旧断点'});
  b.traces.push({id:'old-trace',task:'old-task',title:'旧时迹',drawer:'work',at:100,spans:[{from:50,to:100}],confirmed:true,bookmark:''});
  b.notes.push({id:'old-source',kind:'task',ref:'old-task',room:'life',at:120,text:'旧事项'});
  const x=fixture(b),s=x.run, parent=s('save_want_drawer',{title:'新的活动'}), child=s('save_want_drawer',{title:'子抽屉',parentId:parent});
  s('save_want_drawer',{targetId:parent,title:'新的活动',parentId:child},'CONFLICT');
  s('save_want_drawer',{targetId:'work',title:'改名工作',parentId:child});
  assert.deepEqual(x.view().traces[0].lineage,['work']);assert.equal(x.view().traces[0].pathAt,'工作');
  s('remove_empty_want_drawer',{targetId:'work'},'CONFLICT');
  const timer=s('start_session',{roomId:'life',taskId:'old-task'});x.advance(1200);
  s('archive_want_drawer',{targetId:parent,done:true},'CONFLICT');
  s('pause_session',{sessionId:timer});x.advance(30_000);
  const trace=s('finish_session',{sessionId:timer,title:'留点明天做',drawerId:'work',text:'',clearCheckpoint:false});
  let v=x.view();assert.equal(v.tasks[0].done,false);assert.equal(v.tasks[0].bookmark,'旧断点');assert.equal(v.traces[0].elapsedMs,1200);assert.deepEqual(v.traces[0].lineage,['work',child,parent]);
  s('classify_want_trace',{targetId:trace,drawerId:'u',title:'重新归属'});
  s('archive_want_drawer',{targetId:parent,done:true});assert(x.view().drawers.find(d=>d.id===child).archived);
  s('archive_want_drawer',{targetId:child,done:false},'CONFLICT');s('archive_want_drawer',{targetId:parent,done:false});
  x.restart();v=x.view();assert.equal(v.notes.find(n=>n.id==='old-source').ref,'old-task');assert.equal(v.traces[0].elapsedMs,1200);assert.deepEqual(v.traces[0].originalClassification.lineage,['work',child,parent]);
  assert.equal(v.traces[0].drawerId,'u');assert.equal(v.traces[1].id,'old-trace');
});

test('goal conversion, manual task state and journaling preserve real work and completion events',()=>{
  const x=fixture(),s=x.run,d=s('save_want_dream',{title:'做个游戏',text:'自己做故事'}), goal=s('save_want_item',{title:'做出原型',itemKind:'goal',ids:[d]});
  const next=s('save_want_item',{title:'实现第一关',parentId:goal});
  s('convert_want_item',{targetId:goal},'CONFLICT');
  const clock=s('start_session',{roomId:'life',taskId:next});x.advance(60100);s('finish_session',{sessionId:clock,text:'测试入口'});
  assert.deepEqual(x.view().traces[0].dreamIds,[d]);assert.equal(x.view().tasks.find(x=>x.id===next).done,false);
  s('set_want_state',{targetId:next,state:'完成'});assert.equal(x.disk().events.filter(e=>e.type==='task.completed').length,1);
  s('set_task_done',{targetId:next,done:false});assert.equal(x.view().tasks.find(x=>x.id===next).state,'想做');
  s('link_want_dream',{targetId:d,destinationId:goal,itemKind:'goal',done:false});
  assert.deepEqual(x.view().tasks.find(t=>t.id===goal).dreamIds,[]);assert.deepEqual(x.view().traces[0].dreamIds,[d]);
  assert(x.view().want.journey.some(j=>j.objectId===d&&j.text.includes('解除目标关联')));
});

test('plans reject overlap, double allocation, stale week and excess; leave space and version allocations by ID',()=>{
  const x=fixture(),s=x.run, week=x.view().want.week,id=s('save_want_drawer',{title:'子抽屉',parentId:'work'}), save=(capacity,allocations,want='OK',planWeek=week)=>s('save_want_plan',{capacity,allocations,planWeek},want);
  save(10,[{drawerId:'work',hours:4},{drawerId:id,hours:2}],'CONFLICT');
  save(10,[{drawerId:id,hours:2},{drawerId:id,hours:2}],'CONFLICT');
  save(1,[{drawerId:id,hours:2}],'CONFLICT');
  save(10,[]);save(10,[{drawerId:id,hours:2}]);s('save_want_drawer',{targetId:id,title:'后来的名字',parentId:'study'});
  x.advance(7*86400000);save(1,[],'CONFLICT');
  assert.equal(x.view().want.plans[0].allocations[0].label,'工作 / 子抽屉');assert.equal(x.view().want.plans.length,2);
});

test('habits and outcomes use only real facts, optional shared counter, one event undo and historical condition version',()=>{
  const x=fixture(),s=x.run,h=s('save_want_habit',{title:'读书',mode:'count',period:'week',target:10,step:5,text:'页'}),g=s('save_want_item',{title:'读完一本书',itemKind:'goal'});
  s('save_want_goal_measure',{targetId:g,target:200,text:'章',habitId:h,measureFrom:'2026-12-07'},'INVALID_ARGUMENT');
  s('save_want_goal_measure',{targetId:g,target:200,text:'页',habitId:h,measureFrom:'2026-12-07'});
  const a=s('record_want_habit',{targetId:h}), b=s('record_want_outcome',{targetId:g,amount:7});
  assert.equal(x.view().want.habits[0].value,12);assert.deepEqual(x.view().want.outcomes[g],[a,b]);
  s('undo_want_fact',{targetId:a});s('undo_want_fact',{targetId:a});assert.equal(x.view().want.habits[0].value,7);
  s('save_want_habit',{targetId:h,title:'读书',mode:'count',period:'week',target:10,step:5,text:'章'},'CONFLICT');
  x.advance(7*86400000);s('save_want_habit',{targetId:h,title:'读书',mode:'count',period:'week',target:20,step:5,text:'页'});
  assert.deepEqual(x.view().want.habits[0].history.map(z=>[z.value,z.target]),[[0,20],[7,10]]);
});

test('opt-in reminders deliver once per eligible period to the bound chat, snapshots and referenced reply survive restart',()=>{
  const x=fixture(),s=x.run,h=s('save_want_habit',{title:'读书',mode:'check',period:'week',target:2}),d=s('save_want_dream',{title:'看海',text:'见朋友'});
  s('save_want_reminder',{targetId:h,roomId:'books',time:'10:00',done:true});
  s('save_want_reminder',{targetId:d,roomId:'life',days:1,time:'10:00',done:true},'INVALID_ARGUMENT');
  s('save_want_reminder',{targetId:d,roomId:'life',days:7,time:'10:00',done:true});
  s('refresh_want_reminders',{},'FORBIDDEN');assert.equal(x.app().refreshWantReminders().changed,undefined);
  x.advance(3600000);assert(x.app().refreshWantReminders().changed);
  const m=x.view().notes[0];assert.equal(m.roomId,'books');assert.equal(m.want.value,0);assert.equal(m.want.target,2);
  const f=s('record_want_habit',{targetId:h,sourceId:m.id});s('reply_message',{roomId:'books',targetId:m.id,text:'今天开始'});
  x.restart();assert.equal(x.app().refreshWantReminders().changed,undefined);const v=x.view();
  assert.equal(v.notes.find(n=>n.want?.factId===f).replyTo,m.id);assert.equal(v.want.habits[0].value,1);assert.equal(v.notes[0].want.value,0);
  x.advance(86400000);s('record_want_habit',{targetId:h,sourceId:m.id},'INVALID_ARGUMENT');assert.equal(x.app().refreshWantReminders().changed,undefined);
  x.advance(6*86400000);assert(x.app().refreshWantReminders().changed);assert(x.view().notes.some(n=>n.want?.why==='见朋友'));
  assert.equal(x.app().runAgent('unknown',{op:'save_want_dream',title:'无授权'}).code,'FORBIDDEN');
});

test('habit duration is counted once for explicit and scoped time, split at week and preserves raw intervals',()=>{
  const x=fixture(),s=x.run,h=s('save_want_habit',{title:'工作',mode:'time',period:'week',target:45,scope:'drawer',drawerId:'work'});
  x.set(new Date(2026,11,13,23,50).getTime());const timer=s('start_session',{roomId:'life',habitId:h});
  x.advance(30*60000);s('pause_session',{sessionId:timer});x.advance(120*60000);s('finish_session',{sessionId:timer,text:''});
  const v=x.view();assert.equal(v.traces[0].elapsedMs,30*60000);assert.equal(v.traces[0].periods['本周'],20*60000);
  assert.deepEqual(v.want.habits[0].history.map(z=>z.value),[20,10]);
});

test('updating a duration habit does not rewrite progress; a trace crossing the change uses both historical scopes',()=>{
  const x=fixture(),s=x.run, m=60000;
  const condition={title:'专注',mode:'time',period:'week',target:120,scope:'drawer',drawerId:'work'};
  const habit=s('save_want_habit',condition);
  const inDrawer=(drawerId,minutes)=>{const sessionId=s('start_session',{roomId:'life',drawerId});x.advance(minutes*m);s('finish_session',{sessionId});};
  const reading=s('save_want_drawer',{title:'阅读'});
  inDrawer('work',30);inDrawer(reading,60);
  const value=()=>x.view().want.habits.find(h=>h.id===habit).value;
  assert.equal(value(),30);
  const crossing=s('start_session',{roomId:'life',drawerId:'work'});x.advance(10*m);
  s('save_want_habit',{...condition,targetId:habit,drawerId:reading});
  assert.equal(value(),30);
  x.advance(15*m);s('finish_session',{sessionId:crossing});
  assert.equal(value(),40);
  inDrawer(reading,20);x.restart();
  assert.equal(value(),60);
  const detail=x.view().want.habits.find(h=>h.id===habit);
  assert.deepEqual(Object.values(detail.durations).sort((a,b)=>a-b),[10*m,20*m,30*m]);
  assert.equal(detail.conditionLocked,true);
});

test('chat and Want Do apply the same completion policy and keep one journey and event',()=>{
  const x=fixture(),s=x.run, targetId=s('save_want_item',{title:'整理书架'});
  const sessionId=s('start_session',{roomId:'life',taskId:targetId});
  const chat={targetId,done:true}, want={targetId,state:'完成'};
  s('set_task_done',chat,'CONFLICT');s('set_want_state',want,'CONFLICT');
  x.advance(3000);s('pause_session',{sessionId});
  s('set_task_done',chat,'CONFLICT');s('set_want_state',want,'CONFLICT');
  s('finish_session',{sessionId});assert.equal(x.view().tasks[0].done,false);
  s('set_task_done',chat);s('set_want_state',want);
  assert.equal(x.view().tasks[0].state,'完成');
  assert.deepEqual(x.view().want.journey.filter(j=>j.text.startsWith('状态：')).map(j=>j.text),['状态：想做 → 完成']);
  assert.equal(x.disk().events.filter(e=>e.type==='task.completed').length,1);
  s('set_want_state',{targetId,state:'想做'});assert.equal(x.view().tasks[0].done,false);
});

test('finishing a timer and completing its task records the same transition as manual completion',()=>{
  const x=fixture(),s=x.run, targetId=s('save_want_item',{title:'更换床单'});
  s('set_want_state',{targetId,state:'进行中'});
  const sessionId=s('start_session',{roomId:'life',taskId:targetId});x.advance(45_000);
  const traceId=s('finish_session',{sessionId,done:true});
  s('finish_session',{sessionId,done:true},'NOT_FOUND');
  s('set_task_done',{targetId,done:true});s('set_want_state',{targetId,state:'完成'});
  const at=x.now();x.restart();const b=x.disk().book;
  assert.deepEqual(b.traces.map(t=>[t.id,t.task]),[[traceId,targetId]]);
  assert.deepEqual(b.notes.filter(n=>n.ref===traceId||n.ref===targetId).map(n=>n.kind),['trace']);
  assert.equal(b.tasks.find(t=>t.id===targetId).state,'完成');
  assert.equal(b.tasks.find(t=>t.id===targetId).updatedAt,at);
  assert.deepEqual(b.want.journey.filter(j=>j.text.endsWith(' → 完成')).map(j=>j.text),['状态：进行中 → 完成']);
  assert.deepEqual(x.disk().events.map(e=>[e.type,e.entityId,e.roomId,e.at]),[
    ['session.finished',traceId,'life',at],['task.completed',targetId,'life',at]
  ]);
});

test('deleting a chat migrates its Want Do rules and recent deliveries, or disables the rules when not moved',()=>{
  const x=fixture(),s=x.run, gone=s('create_room',{title:'旧会话'});
  const title='阅读练习', habit=s('save_want_habit',{title,mode:'check',period:'day',target:1});
  s('save_want_reminder',{targetId:habit,roomId:gone,time:'10:00',done:true});
  x.advance(3600000);assert.equal(x.app().refreshWantReminders().changed,true);
  const reminder=()=>x.view().chat.rules.filter(r=>r.want?.objectId===habit);
  const first=reminder()[0].id;
  const target=s('create_room',{title:'新会话'});
  s('remove_chat',{roomId:gone,destinationId:target,done:true});x.restart();
  assert.equal(x.view().want.rules[0].roomId,target);assert.equal(x.view().want.rules[0].enabled,true);
  assert.equal(reminder()[0].room,target);assert.equal(reminder()[0].id,first);
  assert.equal(x.app().refreshWantReminders().changed,undefined);
  x.advance(86400000);assert.equal(x.app().refreshWantReminders().changed,true);
  assert.equal(reminder().length,2);assert.equal(reminder()[0].room,target);
  s('remove_chat',{roomId:target,done:true});
  assert.equal(x.view().want.rules[0].enabled,false);assert(reminder().every(n=>n.hidden));
  x.advance(86400000);assert.equal(x.app().refreshWantReminders().changed,undefined);
});

test('HTTP shapes do not accept caller-chosen identities, malformed nested data or system operations',()=>{
  assert.equal(ownerCommand({op:'refresh_want_reminders'}),undefined);
  assert.equal(ownerCommand({op:'save_want_dream',title:'x',actor:'system'}),undefined);
  assert.equal(ownerCommand({op:'save_want_plan',capacity:2,allocations:[{drawerId:'work',hours:1,label:'caller snapshot'}]}),undefined);
  assert.equal(ownerCommand({op:'write_first_wishes',wishes:[null]}),undefined);
  assert.equal(ownerCommand({op:'record_want_habit',targetId:'h',sourceId:'n'})?.targetId,'h');
});

// The inspiration corpus is product content: wording, punctuation and ordinal IDs are contractual.
test('dream atlas preserves all 300 original entries in order with stable IDs', () => {
  const html = readFileSync(new URL('../docs/user/梦想图鉴.html', import.meta.url), 'utf8');
  const literal = html.match(/const LIB\s*=\s*(\[[^\n]*\]);/u);
  assert.ok(literal, 'source corpus');
  const original = JSON.parse(literal[1]);
  assert.equal(original.length, 300);
  assert.equal(new Set(dreamCatalog.map(x => x.id)).size, 300);
  assert.deepEqual(dreamCatalog, original.map((text, n) => ({id:'d-'+String(n+1).padStart(3,'0'), text})));
});

test('dream atlas collects idempotently, supports derivation, persists choices and keeps one linked dream', () => {
  const x=fixture(),s=x.run;
  s('collect_dream_inspiration',{inspirationId:'d-301'},'INVALID_ARGUMENT');
  const dreamId=s('collect_dream_inspiration',{inspirationId:'d-003'});
  const afterCollect=x.disk().audit.length;
  assert.equal(s('collect_dream_inspiration',{inspirationId:'d-003'}),dreamId);
  assert.equal(x.disk().audit.length,afterCollect);
  const derived=s('save_want_dream',{title:'写出一部自己的游戏',inspirationId:'d-003'});
  assert.notEqual(derived,dreamId);
  assert.equal(x.disk().book.want.dreams.find(d=>d.id===derived).origin,'inspired');
  s('set_dream_atlas_choice',{targetId:dreamId,mode:'keep',done:true},'INVALID_ARGUMENT');
  s('set_dream_atlas_choice',{targetId:dreamId,mode:'phase',state:'tomorrow'},'INVALID_ARGUMENT');
  s('set_dream_atlas_choice',{targetId:dreamId,mode:'loss',state:'essential'});
  s('set_dream_atlas_choice',{targetId:dreamId,mode:'keep',done:true});
  s('set_dream_atlas_choice',{targetId:dreamId,mode:'phase',state:'now'});
  s('set_dream_atlas_choice',{targetId:dreamId,mode:'boundary',done:true});
  s('set_dream_atlas_horizon',{text:'接下来的三年'});
  s('link_want_dream',{targetId:dreamId,destinationId:'work',itemKind:'drawer',done:true});
  const goal=s('save_want_item',{title:'做个能玩的版本',itemKind:'goal',ids:[dreamId]});
  s('save_want_dream',{targetId:dreamId,title:'做出小时候想玩的游戏',text:'先做小一点'});
  x.restart();const b=x.app().ownerView(), d=b.want.dreams.find(d=>d.id===dreamId);
  assert.equal(d.inspirationId,'d-003');assert.equal(d.origin,'library');assert.equal(d.state,'持续追求');
  assert.equal(d.keep,true);assert.equal(d.boundary,true);assert.deepEqual(d.drawerIds,['work']);
  assert.deepEqual(b.tasks.find(t=>t.id===goal).dreamIds,[dreamId]);
  assert.deepEqual(b.want.plans,[]);assert.deepEqual(b.want.rules,[]);
  assert.deepEqual(dreamMap(b.want.dreams).filter(g=>g.items.includes(d)).map(g=>g.id),['now','essential','keep','boundary']);
  const report=dreamMarkdown(b.want.dreams,b.want.atlas.horizon);
  assert.match(report,/阶段：接下来的三年/);assert.match(report,/## 优先保住\n- 做出小时候想玩的游戏/);
  assert.ok(report.includes(dreamCatalog[2].text));
  s('set_dream_atlas_choice',{targetId:dreamId,mode:'loss',state:'regret'});
  assert.equal(x.app().ownerView().want.dreams.find(d=>d.id===dreamId).keep,false);
});

test('atlas browse progress is bounded and deduplicated; private fields and operations are owner-only', () => {
  const x=fixture(),s=x.run;
  s('record_dream_catalog_browse',{ids:dreamCatalog.slice(0,13).map(e=>e.id)},'INVALID_ARGUMENT');
  s('record_dream_catalog_browse',{ids:['d-000']},'INVALID_ARGUMENT');
  s('record_dream_catalog_browse',{ids:['d-001','d-001','d-300']});
  s('set_dream_atlas_horizon',{text:'我自己的私密阶段'});
  const id=s('collect_dream_inspiration',{inspirationId:'d-001'});
  s('set_dream_atlas_choice',{targetId:id,mode:'loss',state:'essential'});
  s('set_dream_atlas_choice',{targetId:id,mode:'phase',state:'later'});
  x.restart(); const privateBook=x.app().ownerView();
  assert.deepEqual(privateBook.want.atlas,{horizon:'我自己的私密阶段',seen:['d-001','d-300']});
  const pc=phoneWorkbenchBook(x.app().ownerView());
  assert.equal(pc.want.atlas,undefined);
  assert.deepEqual(pc.want.dreams.map(d=>d.title),[dreamCatalog[0].text]);
  for (const field of ['loss','phase','keep','boundary','inspirationId','origin']) assert.equal(pc.want.dreams[0][field],undefined);
  const externalCommands=[{op:'record_dream_catalog_browse',ids:['d-002']},
    {op:'set_dream_atlas_horizon',text:'其他阶段'},{op:'collect_dream_inspiration',inspirationId:'d-002'},
    {op:'set_dream_atlas_choice',targetId:id,mode:'phase',state:'now'},{op:'remove_want_dream',targetId:id,done:true}];
  s('grant_agent',{grant:{id:'test-fish',operations:['search_memories'],roomIds:['life'],drawerIds:[],eventTypes:[]}});
  for (const c of externalCommands) {
    assert.equal(phoneAllowsCommand(pc,c),false,c.op);
    assert.notEqual(x.app().runAgent('test-fish',c,'test-atlas').code,'OK',c.op);
  }
  assert.equal(phoneAllowsCommand(pc,{op:'save_want_dream',title:'另写一个梦想',inspirationId:'d-003'}),false);
  assert.deepEqual(x.app().ownerView().want.dreams,privateBook.want.dreams);
});

test('removing an atlas dream requires confirmation and leaves existing work and historical facts intact', () => {
  const x=fixture(),s=x.run, dream=s('collect_dream_inspiration',{inspirationId:'d-001'});
  const goal=s('save_want_item',{title:'保存第一份菜单',itemKind:'goal',ids:[dream],drawerId:'work'});
  s('save_want_reminder',{targetId:dream,done:true,days:7,time:'09:00',roomId:'life'});
  const clock=s('start_session',{roomId:'life',taskId:goal});x.advance(60_000);
  const trace=s('finish_session',{sessionId:clock,text:'构思菜单'});
  s('remove_want_dream',{targetId:dream},'INVALID_ARGUMENT');
  s('remove_want_dream',{targetId:dream,done:true});x.restart();
  const b=x.app().ownerView();assert.equal(b.want.dreams.length,0);
  assert.deepEqual(b.tasks.find(t=>t.id===goal).dreamIds,[]);
  assert.deepEqual(b.traces.find(t=>t.id===trace).dreamIds,[dream]);
  assert.ok(b.drawers.some(d=>d.id==='work'));assert.ok(!b.want.rules.some(r=>r.objectId===dream));
  assert.notEqual(s('collect_dream_inspiration',{inspirationId:'d-001'}),dream);
});



