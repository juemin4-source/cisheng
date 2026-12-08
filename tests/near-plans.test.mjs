import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LifeApplication} from '../entry/src/main/ets/model/LifeApplication.ts';
import {storedLife} from '../entry/src/main/ets/model/LifeContracts.ts';
import {freshBook,dateKey} from '../entry/src/main/ets/model/Journal.ts';
import {nearBrowse,nearBuiltIns,nearNext,nearPeriod,nearPlan,nearTasks} from '../entry/src/main/ets/model/NearPlans.ts';
import {phoneAllowsCommand,phoneWorkbenchBook} from '../entry/src/main/ets/model/PhoneLan.ts';

function fixture(){
  let disk=storedLife(freshBook()), seq=0, at=new Date(2026,11,7,12).getTime();
  const repo={load:()=>structuredClone(disk),save:s=>{disk=structuredClone(s);}};
  const runtime={id:()=>`np${++seq}`,now:()=>++at,roll:()=>0};
  let app=new LifeApplication(repo,runtime);
  const run=(op,args={},expected='OK')=>{const result=app.runOwner({op,...args});assert.equal(result.code,expected,op);return result.entityId;};
  const view=()=>app.ownerView(), get=id=>nearPlan(view(),id);
  const plan=(title='每周计划',templateId='t4-4',args={})=>run('create_near_plan',{title,nearPlan:{templateId},...args});
  const apply=(id,op,input={},args={},expected='OK')=>run(op,{targetId:id,nearPlan:{revision:get(id).revision,...input},...args},expected);
  return {run,view,get,plan,apply,now:()=>at,disk:()=>disk,restart:()=>{app=new LifeApplication(repo,runtime);}};
}

test('all 64 source templates create editable blank structures, never importing example data',()=>{
  const f=fixture();
  assert.equal(new Set(nearBuiltIns.map(t=>t.id)).size,64);
  assert.deepEqual(Object.fromEntries(['常用计划','生活场景','经典方法','深度思考'].map(c=>[c,nearBuiltIns.filter(t=>t.category===c).length])),
    {'常用计划':15,'生活场景':20,'经典方法':15,'深度思考':14});
  assert(nearBuiltIns.some(t=>t.blocks.some(b=>b.sample?.some(row=>row.some(Boolean)))));
  for(const t of nearBuiltIns){
    const p=f.get(f.plan(t.name,t.id));
    assert.deepEqual(p.blocks.map(b=>[b.type,b.title]),t.blocks.map(b=>[b.type,b.title]));
    assert(p.blocks.every(b=>b.cells.flat().every(v=>v==='')&&!b.taskIds.length));
  }
  assert.equal(f.view().tasks.length,0);
});

test('drawer, multiple goals, chat, plan checklist and calendar share real item ID and completion',()=>{
  const f=fixture(), drawerId=f.run('save_want_drawer',{title:'日语学习'});
  const goalIds=['五十音','读完一本书'].map(title=>f.run('save_want_item',{title,itemKind:'goal',drawerId}));
  f.run('set_chat_drawer_link',{roomId:'life',drawerId,linkAction:'default'});
  const source=f.run('send_message',{roomId:'life',text:'复习平假名'});
  const taskId=f.run('create_task_from_message',{targetId:source,roomId:'life',drawerId,title:'复习平假名'});
  const id=f.plan('本周日语','t4-4',{drawerId,nearPlan:{templateId:'t4-4',goalIds}}),
    blockId=f.get(id).blocks.find(b=>b.type==='list'&&b.actionable).id;
  f.apply(id,'link_near_plan_task',{blockId},{taskId});
  f.apply(id,'link_near_plan_task',{blockId},{taskId});
  assert.equal(f.view().tasks.length,3);assert.deepEqual(f.get(id).goalIds,goalIds);
  assert.equal(nearTasks(f.view(),f.get(id),blockId)[0].id,taskId);
  assert.equal(nearTasks(f.view(),f.get(id))[0].drawer,drawerId);
  assert.match(nearNext(f.view(),f.get(id)),/复习平假名/);
  f.apply(id,'save_near_plan_checkpoint',{}, {text:'下一次先读第三页'});
  assert.match(nearNext(f.view(),f.get(id)),/先读第三页/);
  f.run('set_want_state',{targetId:taskId,state:'完成',roomId:'life'});
  f.run('set_want_state',{targetId:taskId,state:'完成'});
  assert.equal(f.disk().events.filter(e=>e.type==='task.completed'&&e.entityId===taskId).length,1);
  assert.deepEqual(nearTasks(f.view(),f.get(id)).map(t=>[t.id,t.done]),[[taskId,true]]);
  f.apply(id,'set_near_plan_state',{}, {state:'done'});
  f.restart();assert.equal(f.get(id).state,'done');assert.equal(f.get(id).checkpoint,'下一次先读第三页');
  assert(!f.view().drawers.find(d=>d.id===drawerId).archived);
});

test('browsing a week is not editing plan period; scheduling is explicit and revision checked',()=>{
  const f=fixture(),id=f.plan(), period=f.get(id).period, start=dateKey(f.now());
  const taskId=f.apply(id,'create_near_plan_task',{}, {title:'交稿',state:'进行中'});
  const item=()=>f.view().tasks.find(t=>t.id===taskId);
  assert.equal(item().state,'进行中');
  assert.equal(nearPeriod('week',nearBrowse(period.start,'week',1)).start,'2026-12-14');
  assert.deepEqual(f.get(id).period,period);
  f.apply(id,'create_near_plan_task',{end:start},{title:'没有开始日期'},'INVALID_ARGUMENT');
  f.apply(id,'schedule_near_plan_task',{start,time:'25:00',taskUpdatedAt:item().updatedAt},{taskId},'INVALID_ARGUMENT');
  f.apply(id,'schedule_near_plan_task',{start,taskUpdatedAt:item().updatedAt-1},{taskId},'CONFLICT');
  f.apply(id,'schedule_near_plan_task',{start,time:'18:30',taskUpdatedAt:item().updatedAt},{taskId});
  assert.deepEqual(item().nearSchedule,{start,end:'',time:'18:30'});
  f.apply(id,'edit_near_plan',{start:'2026-12-15'},{title:'下一周'});
  assert.equal(f.get(id).period.start,'2026-12-14');
  assert.equal(item().nearSchedule.start,start);
});

test('layout undo and private template rules never duplicate/revive facts or expose private plan content',()=>{
  const f=fixture(),id=f.plan('私有计划','t4-1');
  const blockId=f.get(id).blocks[0].id;
  f.apply(id,'write_near_plan_block',{blockId,cells:[['仅自己可看的正文']]});
  f.apply(id,'edit_near_plan_layout',{blockType:'list'},{mode:'add'});
  const list=f.get(id).blocks.find(b=>b.type==='list').id;
  const taskId=f.apply(id,'create_near_plan_task',{blockId:list},{title:'实际事项'});
  const template=f.apply(id,'save_near_plan_template',{}, {title:'复用结构'});
  const clone=f.get(f.plan('我的副本',template));assert(!clone.taskIds.length);assert(clone.blocks.every(b=>b.cells.flat().every(v=>!v)));
  f.apply(id,'edit_near_plan_layout',{blockId:list},{mode:'remove'});
  assert(nearTasks(f.view(),f.get(id)).some(t=>t.id===taskId));
  f.apply(id,'undo_near_plan_layout');assert.equal(f.get(id).blocks.find(b=>b.id===list).taskIds[0],taskId);
  f.apply(id,'edit_near_plan_layout',{blockId:list},{mode:'remove'});
  f.apply(id,'unlink_near_plan_task',{}, {taskId});
  f.apply(id,'undo_near_plan_layout',{}, {},'CONFLICT');
  assert(f.view().tasks.some(t=>t.id===taskId));
  assert.equal(phoneWorkbenchBook(f.view()).nearPlans,undefined);
  assert(!phoneAllowsCommand(phoneWorkbenchBook(f.view()),{op:'create_near_plan',title:'外部创建'}));
});
