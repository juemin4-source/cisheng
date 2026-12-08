import test from 'node:test';
import assert from 'node:assert/strict';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { freshBook, diaryOn, traceTime } from '../entry/src/main/ets/model/Journal.ts';
import { defaultProactive, greetingBannerId, unreadProactive } from '../entry/src/main/ets/model/Proactive.ts';
import { drawerChatNotes, drawerCountFacts, linkedDrawers, linkedRooms, roomDefaultDrawer } from '../entry/src/main/ets/model/ChatDrawers.ts';
import { wantOutcomeFacts } from '../entry/src/main/ets/model/WantDo.ts';

function fixture() {
  let time=new Date(2026,11,5,20,59).getTime(), n=0, state=storedLife(freshBook());
  const db={load:()=>structuredClone(state),save:value=>{state=structuredClone(value);}};
  const runtime={now:()=>time,id:()=>`new-${++n}`,roll:()=>0};
  let app=new LifeApplication(db,runtime);
  return { get app(){return app;}, view:()=>app.ownerView(), set:(day,h,m=0)=>{time=new Date(2026,11,day,h,m).getTime();},
    restart:()=>{app=new LifeApplication(db,runtime);}, exec:(op,args={},code='OK')=>{const r=app.runOwner({op,...args});assert.equal(r.code,code,op);return r.entityId;} };
}

test('diary invitation is a separate date reference alongside unchanged goodnight, only one banner and no double delivery',()=>{
  const f=fixture(), prefs=defaultProactive();prefs.evening.enabled=true;prefs.notifications=true;
  f.exec('set_greetings',{greetings:prefs});assert.equal(f.app.refreshGreetings(false).changed,undefined);
  f.set(5,21);const r=f.app.refreshGreetings(false), b=f.view();
  assert.deepEqual(b.notes.map(n=>[n.kind,n.text]),[['proactive','晚安。'],['diary_invite','来写今天的日记吧！']]);
  assert.equal(b.notes[1].ref,'2026-12-05');assert.equal(diaryOn(b,new Date(2026,11,5).getTime()),undefined);
  assert.equal(typeof greetingBannerId(b.proactive,r.greeting),'number');assert.equal(greetingBannerId(b.proactive,b.notes[1]),undefined);
  assert.equal(unreadProactive(b),1);assert.equal(f.app.ownerSearchNotes('来写').length,0);
  f.restart();f.set(5,21,20);assert.equal(f.app.refreshGreetings(false).changed,undefined);
  f.set(6,21);f.app.refreshGreetings(true);assert.equal(f.view().notes.filter(n=>n.kind==='diary_invite').at(-1).ref,'2026-12-06');
  assert.equal(f.view().notes[1].ref,'2026-12-05');
});

test('diary invitation works without goodnight, skips saved days and missed windows, and can be turned off',()=>{
  const f=fixture();f.exec('write_diary',{diaryDay:'2026-12-05',expectedDiaryRevision:0,text:'already written'});
  f.set(5,21);assert.equal(f.app.refreshGreetings(false).changed,undefined);
  f.set(6,23,30);assert.equal(f.app.refreshGreetings(false).changed,undefined);
  f.set(7,21);assert.equal(f.app.refreshGreetings(false,true).greeting.kind,'proactive');
  assert.equal(f.view().notes.some(n=>n.kind==='diary_invite'),false);
  f.app.refreshGreetings(false);assert.deepEqual(f.view().notes.filter(n=>n.kind==='diary_invite').map(n=>n.ref),['2026-12-07']);
  const prefs=defaultProactive();prefs.diaryInvitation=false;f.exec('set_greetings',{greetings:prefs});
  f.set(8,21);assert.equal(f.app.refreshGreetings(false).changed,undefined);
  prefs.diaryInvitation=true;f.exec('set_greetings',{greetings:prefs});f.app.refreshGreetings(false);
  assert.deepEqual(f.view().notes.filter(n=>n.ref==='2026-12-08').map(n=>n.kind),['diary_invite']);
  assert.equal(f.app.runOwner({op:'refresh_greetings'}).code,'FORBIDDEN');
});

test('pair creation is atomic, links are many to many, and a room can clear its default without unlinking',()=>{
  const f=fixture(), jp=f.exec('create_room',{title:'学日语',linkMode:'same_name'}), d=linkedDrawers(f.view(),jp)[0].id;
  assert.equal(roomDefaultDrawer(f.view(),jp),d);
  const separate=f.exec('save_want_drawer',{title:'音乐',linkMode:'same_name'});
  assert.equal(linkedRooms(f.view(),separate)[0].title,'音乐');
  const r=f.exec('create_room',{title:'学习随手记',linkMode:'existing',linkedId:d});
  f.exec('set_chat_drawer_link',{roomId:r,drawerId:separate,linkAction:'link'});
  assert.deepEqual(linkedRooms(f.view(),d).map(x=>x.id),[jp,r]);assert.equal(linkedDrawers(f.view(),r).length,2);
  f.exec('set_chat_drawer_link',{roomId:r,linkAction:'clear_default'});
  assert.equal(roomDefaultDrawer(f.view(),r),'');assert.equal(linkedDrawers(f.view(),r).length,2);
  f.exec('create_room',{title:'不可留下的半个聊天',linkMode:'existing',linkedId:'missing'},'NOT_FOUND');
  f.exec('save_want_drawer',{title:'生活',linkMode:'same_name'},'CONFLICT');
  assert.equal(f.view().rooms.some(x=>x.title.includes('半个')),false);assert.equal(f.view().drawers.some(x=>x.title==='生活'),false);
  f.exec('set_chat_drawer_link',{roomId:'files',drawerId:d,linkAction:'link'},'NOT_FOUND');
  f.exec('remove_empty_want_drawer',{targetId:d},'CONFLICT');
});

test('timer and count share their original facts across views and keep pre-change attribution',()=>{
  const f=fixture();
  f.exec('set_chat_drawer_link',{roomId:'books',drawerId:'study',linkAction:'default'});
  const raw=f.exec('send_message',{roomId:'books',text:'阅读三十页'});
  assert.deepEqual(drawerChatNotes(f.view(),'study').map(n=>n.id),[raw]);assert.equal(f.view().tasks.length,0);
  const session=f.exec('start_session',{roomId:'books'});
  f.exec('set_chat_drawer_link',{roomId:'books',drawerId:'creative',linkAction:'default'});
  f.set(5,21,9);const trace=f.exec('finish_session',{sessionId:session});
  const count=f.exec('save_counter',{roomId:'books',chatCounter:{id:'',title:'页数',unit:'页',mode:'sum',step:1,initial:0,disabled:false,revision:0}});
  const countNote=f.exec('add_count_event',{roomId:'books',targetId:count,capacity:20});
  f.exec('set_chat_drawer_link',{roomId:'books',drawerId:'creative',linkAction:'unlink'});
  f.exec('set_chat_drawer_link',{roomId:'books',drawerId:'study',linkAction:'unlink'});
  f.restart();const b=f.view();assert.equal(b.traces.length,1);assert.equal(b.traces[0].drawer,'study');assert.equal(traceTime(b.traces[0]),600000);
  assert.equal(drawerChatNotes(b,'study')[0].ref,trace);assert.equal(drawerChatNotes(b,'creative')[0].id,countNote);
  assert.equal(drawerCountFacts(b,'creative').length,1);assert.equal(drawerCountFacts(b,'creative')[0].id,b.notes.find(n=>n.id===countNote).factId);
  assert.equal(roomDefaultDrawer(b,'books'),'');assert.equal(b.notes.find(n=>n.id===raw).text,'阅读三十页');
  f.exec('undo_count_event',{targetId:countNote});assert.equal(drawerCountFacts(f.view(),'creative').length,0);
});

test('explicit conversion, completion, outcomes and reminder go both directions without copying domain records',()=>{
  const f=fixture();f.exec('set_chat_drawer_link',{roomId:'books',drawerId:'study',linkAction:'default'});
  const n=f.exec('send_message',{roomId:'books',text:'复习平假名'});
  f.exec('create_task_from_message',{targetId:n,roomId:'life',drawerId:'study',title:'wrong source'},'NOT_FOUND');
  const t=f.exec('create_task_from_message',{targetId:n,roomId:'books',drawerId:'study',title:'复习平假名'});
  f.exec('create_task_from_message',{targetId:n,roomId:'books',drawerId:'study',title:'重复'},'CONFLICT');
  f.exec('set_task_done',{targetId:t,done:true,roomId:'life'},'NOT_FOUND');
  f.exec('save_want_reminder',{targetId:t,roomId:'books',done:true,time:'21:00',days:1});
  f.set(6,21);f.app.refreshWantReminders();f.app.refreshWantReminders();
  const g=f.exec('save_want_item',{itemKind:'goal',drawerId:'study',title:'熟练词汇'});
  f.exec('save_want_goal_measure',{targetId:g,target:100,text:'个'});
  const outcome=f.exec('record_want_outcome',{targetId:g,roomId:'books',amount:20});
  f.exec('set_task_done',{targetId:t,done:true,roomId:'books'});
  f.exec('set_task_done',{targetId:t,done:true,roomId:'books'});
  const b=f.view();assert.equal(b.tasks.length,2);assert.equal(b.tasks.find(x=>x.id===t).done,true);
  assert.equal(b.chat.facts.find(x=>x.kind==='intent').sourceId,n);
  assert.equal(b.notes.filter(x=>x.kind==='task_completed'&&x.ref===t).length,1);
  assert.equal(b.notes.filter(x=>x.kind==='want_reminder'&&x.room==='books').length,1);
  const [fact]=wantOutcomeFacts(b,b.tasks.find(x=>x.id===g));assert.equal(fact.id,outcome);
  assert.equal(b.notes.find(x=>x.want?.factId===outcome).room,'books');
});

test('linking does not grant an agent related drawer access or the ability to create a paired room',()=>{
  const f=fixture();f.exec('set_chat_drawer_link',{roomId:'books',drawerId:'study',linkAction:'default'});
  const task=f.exec('create_task',{drawerId:'study',title:'Private task'});
  f.exec('grant_agent',{grant:{id:'test-agent',operations:['start_session','create_drawer'],roomIds:['books'],drawerIds:['u'],eventTypes:[]}});
  assert.equal(f.app.runAgent('test-agent',{op:'start_session',roomId:'books',taskId:task},'request-start').code,'NOT_FOUND');
  assert.equal(f.app.runAgent('test-agent',{op:'create_drawer',title:'Should not exist',linkMode:'same_name'},'request-create').code,'FORBIDDEN');
  assert.equal(f.view().rooms.some(r=>r.title==='Should not exist'),false);
  assert.equal(f.view().drawers.some(d=>d.title==='Should not exist'),false);
});

