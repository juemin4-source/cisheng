import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { freshBook, traceTime } from '../entry/src/main/ets/model/Journal.ts';
import { defaultChat, counterTotal, fileChatCleanupCandidates, visibleChatNote } from '../entry/src/main/ets/model/Chat.ts';
import { liveSource, mailView } from '../entry/src/main/ets/model/Mail.ts';
import { createDesktopServer } from '../desktop/server.mjs';
import { notebookView } from '../desktop/web-notebook.mjs';
import { searchChat } from '../desktop/chat-web.mjs';

function scenario(){
  let t=new Date(2026,11,4,7,30).getTime(), id=0, disk=storedLife(freshBook());
  const app=new LifeApplication({load:()=>disk,save:next=>{disk=next;}},{now:()=>t,id:()=>`sample-${++id}`,roll:()=>0,chatAssetExists:id=>id.startsWith('stored-')});
  const at=()=>t, raw=()=>app.ownerView(), view=()=>notebookView(app,t), cmd=(op,args={})=>app.runOwner({op,...args});
  const pass=(op,args={})=>{const x=cmd(op,args);assert.equal(x.code,'OK',op);return x.entityId;};
  const write=(text,roomId='life')=>pass('send_message',{roomId,text});
  return {app,at,raw,view,cmd,pass,write,bump:ms=>{t+=ms;}};
}
const capture=(kind,x={})=>({kind,detail:'',comment:'',objectId:'',dueAt:0,...x});

test('chat template is opt-in, revisions prevent stale saves, and built-ins retain stable identity',()=>{
  const {raw,view,cmd,pass,write,app,bump}=scenario();
  const initial=defaultChat('');initial.shortcuts=['timer','quote'];
  const id=pass('create_room',{title:'留白',chatConfig:initial});
  assert.deepEqual(raw().chat.counters,[]);assert.deepEqual(view().chat.settings.find(x=>x.roomId===id).shortcuts,['timer','quote']);
  assert.equal(view().chat.settings.find(x=>x.roomId===id).recallAllowed,false);
  assert.equal(cmd('configure_chat',{roomId:id,title:'旧名称',chatConfig:initial}).code,'CONFLICT');
  assert.equal(cmd('remove_chat',{roomId:'daily',done:true}).code,'FORBIDDEN');
  pass('pin_chat',{roomId:'life',done:false});
  bump(15000);write('最新是人的活动',id);
  bump(15000);assert.equal(app.refreshGreetings(false,true).changed,true);
  assert.equal(view().rooms[0].id,id);
  pass('mute_chat',{roomId:id,done:true});pass('hide_chat',{roomId:id,done:true});
  assert.equal(view().chat.settings.find(x=>x.roomId===id).muted,true);
  pass('hide_chat',{roomId:id,done:false});
  pass('remove_chat',{roomId:id,done:true,destinationId:'life'});
  assert.equal(raw().notes.find(n=>n.text==='最新是人的活动').room,'life');
  assert.equal(raw().rooms.some(r=>r.id===id),false);
});

test('forwarding is a reference, moves retain identity, and deleting source preserves independent reply text',()=>{
  const {raw,view,pass,write}=scenario();
  const original=write('只收藏原版');
  pass('favorite_message',{targetId:original,done:true});
  const reply=pass('reply_message',{roomId:'life',targetId:original,text:'这是我独立写的正文'});
  pass('edit_message',{roomId:'life',targetId:original,text:'编辑后的文字'});
  assert.equal(view().chat.favorites[0].note.text,'只收藏原版');
  const forwarded=pass('forward_message',{targetId:original,destinationId:'books'});
  pass('move_message',{targetId:original,destinationId:'work'});
  assert.equal(view().notes.find(n=>n.id===forwarded).sourceId,original);
  assert.equal(view().notes.find(n=>n.id===original).roomId,'work');
  pass('remove_chat_message',{targetId:original});
  assert.equal(view().notes.some(n=>n.id===original),false);
  assert.equal(liveSource(raw(),original),undefined);
  assert.equal(view().notes.find(n=>n.id===reply).replyText,'只收藏原版');
  pass('purge_chat_message',{targetId:original,done:true});
  assert.equal(raw().notes.some(n=>n.id===forwarded),false);
  assert.equal(view().chat.favorites.length,0);
  const saved=view().notes.find(n=>n.id===reply);assert.equal(saved.replyText,undefined);assert.equal(saved.text,'这是我独立写的正文');
});

test('chat search finds the current title of a live task card, but disconnected cards and favorites keep the snapshot',()=>{
  const {app,raw,pass,write}=scenario();
  const source=write('另有一条来源正文');
  const taskId=pass('save_want_item',{title:'过往书名'});
  const card=pass('link_chat_task',{roomId:'life',targetId:source,taskId});
  pass('favorite_message',{targetId:card,done:true});
  pass('save_want_item',{targetId:taskId,title:'更新后的事项名'});
  const search=(text,type)=>searchChat(raw(),text,{roomId:'life',type}).matches;
  assert.deepEqual(search('更新后','fact').map(n=>[n.id,n.text]),[[card,'更新后的事项名']]);
  assert.deepEqual(search('过往书名','fact'),[]);
  assert.deepEqual(app.ownerSearchNotes('更新后').map(n=>[n.id,n.text]),[[card,'更新后的事项名']]);
  assert.deepEqual(app.ownerSearchNotes('过往书名'),[]);
  assert.equal(search('过往书名','favorite')[0].text,'过往书名');
  pass('unlink_chat_task',{targetId:card});
  assert.deepEqual(search('更新后','fact'),[]);
  assert.equal(search('过往书名','fact')[0].id,card);
});

test('counter supports events and non-negative stock, and undo is not deletion or a second event',()=>{
  const {raw,view,cmd,pass}=scenario();
  const config={title:'咖啡豆',unit:'袋',mode:'stock',step:1,initial:1,disabled:false,revision:0};
  const targetId=pass('save_counter',{chatCounter:config});
  const add=capacity=>pass('add_count_event',{roomId:'life',targetId,capacity});
  assert.equal(cmd('add_count_event',{roomId:'life',targetId,capacity:-2}).code,'CONFLICT');
  const plus=add(3);const minus=add(-4);
  assert.equal(cmd('undo_count_event',{targetId:plus}).code,'CONFLICT');
  const ref=pass('forward_message',{targetId:plus,destinationId:'books'});
  pass('purge_chat_message',{targetId:ref,done:true});
  assert.equal(raw().chat.facts.length,2);
  assert.equal(liveSource(raw(),minus).value,-4);
  pass('undo_count_event',{targetId:minus});
  assert.equal(view().notes.find(n=>n.id===minus).fact.voided,true);
  assert.equal(liveSource(raw(),minus),undefined);
  assert.equal(counterTotal(raw().chat,raw().chat.counters[0]),4);
  assert.equal(cmd('save_counter',{targetId,chatCounter:{...config,revision:1,unit:'克'}}).code,'CONFLICT');
  assert.equal(view().chat.counters[0].locked,true);
  const eventId=pass('save_counter',{chatCounter:{...config,title:'去过',mode:'event',initial:0}});
  assert.equal(cmd('add_count_event',{roomId:'life',targetId:eventId,capacity:-1}).code,'INVALID_ARGUMENT');
});

test('capture keeps task, excerpt and object facts distinct and inbox is separate from prompt chat',()=>{
  const {app,at,raw,view,cmd,pass,write,bump}=scenario();
  const source=write('原消息：先把事情放好');
  const captureIn=(kind,title,x={},extra={})=>pass('capture_chat_record',{roomId:'life',title,targetId:source,captureRecord:capture(kind,x),...extra});
  const taskNote=captureIn('intent','收好钥匙');
  const taskFact=view().notes.find(n=>n.id===taskNote).fact;
  pass('set_task_done',{targetId:taskFact.taskId,done:true});
  const first=captureIn('thing','钥匙',{detail:'床头'}), objectId=view().notes.find(n=>n.id===first).fact.objectId;
  captureIn('thing','钥匙',{objectId,detail:'抽屉'});
  assert.equal(view().chat.objects[0].history[0].detail,'抽屉');
  pass('remove_chat_message',{targetId:first});
  assert.equal(view().chat.objects[0].history.length,2);
  const quote=captureIn('quote','摘录原文',{detail:'一本书',comment:'我的批注'});
  assert.equal(view().notes.find(n=>n.id===quote).fact.detail,'一本书');
  assert.ok(searchChat(raw(),'我的批注',{roomId:'life',type:'fact'}).matches.some(x=>x.id===quote));
  assert.equal(searchChat(raw(),'原消息',{roomId:'life',day:'2026-12-03'}).total,0);
  assert.equal(cmd('refresh_chat_rules').code,'FORBIDDEN');
  captureIn('reminder','稍后提醒',{dueAt:at()+10000});
  assert.equal(app.refreshChatRules().changed,false);bump(20000);
  assert.equal(app.refreshChatRules().changed,true);assert.equal(app.refreshChatRules().changed,false);
  assert.equal(view().notes.filter(n=>n.kind==='chat_rule').length,1);
  assert.equal(mailView(raw(),at()).letters.some(l=>l.title==='稍后提醒'),false);
  assert.equal(app.runAgent('some-agent',{op:'capture_chat_record'},'request-1').code,'FORBIDDEN');
});

test('pause excludes idle periods and a correction verifies seconds without altering raw spans',()=>{
  const {raw,view,cmd,pass,bump}=scenario();
  const sessionId=pass('start_session',{roomId:'life',title:'写稿',drawerId:'u',countdownMs:180000});
  bump(3700);pass('pause_session',{sessionId});bump(300000);
  assert.equal(view().session.elapsedMs,3700);assert.equal(view().session.countdownMs,180000);
  assert.equal(cmd('finish_session',{sessionId,correctedMs:8000}).code,'INVALID_ARGUMENT');
  const id=pass('finish_session',{sessionId,correctedMs:3000});
  const t=raw().traces.find(t=>t.id===id);assert.equal(t.spans[0].to-t.spans[0].from,3700);assert.equal(traceTime(t),3000);
  assert.equal(view().traces[0].elapsedMs,3000);
  const long=pass('start_session',{roomId:'life'});bump(8*3600000);
  const anomaly=pass('finish_session',{sessionId:long});assert.equal(view().traces[0].confirmed,false);
  assert.equal(view().notes.filter(n=>n.ref==='anomaly').length,1);
  pass('confirm_trace',{targetId:anomaly,correctedMs:10_000});assert.equal(view().traces[0].elapsedMs,10000);
});

test('HTTP chat uses strict shapes, allowlisted assets and download-only file bytes', async t=>{
  const directory=mkdtempSync(join(tmpdir(),'life-chat-'));
  const server=createDesktopServer({directory});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));rmSync(directory,{recursive:true,force:true});});
  const base=`http://127.0.0.1:${server.address().port}`, prefix='/ui/v2';
  const post=(path,body,type='application/json',origin=base)=>fetch(base+prefix+path,{method:'POST',headers:{Origin:origin,'Content-Type':type},body:type==='application/json'?JSON.stringify(body):body});
  assert.equal((await post('/command',{op:'pin_chat',roomId:'life',done:true,actor:'agent'})).status,400);
  assert.equal((await post('/command',{op:'link_chat_task',roomId:'life',targetId:'source',taskId:'task',actor:'agent'})).status,400);
  assert.equal((await post('/command',{op:'unlink_chat_task',targetId:'card',taskId:'task'})).status,400);
  assert.equal((await post('/command',{op:'start_session',taskId:'task',sourceId:'card'})).status,400);
  assert.equal((await post('/chat/asset','<b>binary</b>','text/html')).status,415);
  assert.equal((await post('/chat/asset','fake-voice','audio/webm')).status,400);
  assert.equal((await post('/chat/asset','f','application/octet-stream','https://wrong.example')).status,403);
  const blob=(await (await post('/chat/asset','<script>safe because served only as attachment</script>','application/octet-stream')).json()).id;
  assert.equal((await fetch(base+prefix+'/chat/asset?id='+blob)).status,404);
  const file=await post('/command',{op:'capture_chat_record',roomId:'files',targetId:blob,title:'a.html',captureRecord:capture('file')});
  assert.equal(file.status,200);const {entityId}=await file.json();
  const download=await fetch(base+prefix+'/chat/asset?id='+blob);assert.equal(download.headers.get('content-type'),'application/octet-stream');assert.equal(download.headers.get('content-disposition'),'attachment');
  assert.equal((await fetch(base+prefix+'/chat/search?q=a.html&type=media')).status,200);
  const before=await (await fetch(base+prefix+'/mail')).json();assert.ok(!before.sources.some(x=>x.id===entityId));
  const material=await post('/mail/command',{op:'mark_diary_source',targetId:entityId,done:true});assert.equal(material.status,200);
  const after=await material.json();assert.ok(after.view.sources.some(x=>x.id===entityId));
  const result=await post('/command',{op:'clear_file_chat',done:true});assert.ok((await result.json()).notebook.notes.some(x=>x.id===entityId));
  const purged=await post('/command',{op:'purge_chat_message',targetId:entityId,done:true});assert.equal(purged.status,200);
  assert.equal((await fetch(base+prefix+'/chat/asset?id='+blob)).status,404);
});

test('multiple chat sources link a single item; unlink and purge do not delete it or its clock',()=>{
  const {raw,view,cmd,pass,write,app,bump,at}=scenario();
  const origin=write('原始讨论'), second=write('进展补记','work');
  const created=pass('capture_chat_record',{roomId:'life',targetId:origin,title:'剪片',captureRecord:capture('intent')});
  const taskId=view().notes.find(n=>n.id===created).fact.taskId;
  const reminder=pass('schedule_letter',{expectedMailRevision:mailView(raw(),at()).futureDraft.revision,
    futureContent:{day:'2026-12-05',title:'',text:'',sealed:false,kind:'reminder',taskId}});
  const fields={roomId:'work',targetId:second,taskId};
  const card=pass('link_chat_task',fields);
  assert.deepEqual(cmd('link_chat_task',fields),{code:'OK',entityId:card,changed:false});
  assert.deepEqual(view().chatTaskLinks.map(l=>[l.taskId,l.cardId,l.sourceId]),[[taskId,created,origin],[taskId,card,second]]);
  assert.equal(raw().tasks.length,1);
  const ref=pass('forward_message',{targetId:card,destinationId:'life'});
  assert.equal(cmd('unlink_chat_task',{targetId:ref}).code,'NOT_FOUND');
  const active=pass('start_session',{roomId:'work',taskId,sourceId:card});bump(1200);
  pass('favorite_message',{targetId:card,done:true});
  pass('unlink_chat_task',{targetId:card});
  assert.equal(cmd('unlink_chat_task',{targetId:card}).changed,false);
  assert.equal(view().notes.find(n=>n.id===card).fact.taskId,'');
  assert.equal(view().notes.find(n=>n.id===ref).fact.taskId,'');
  assert.ok(view().notes.some(n=>n.id===second));
  assert.equal(view().session.id,active);
  assert.equal(view().chatTaskLinks.length,1);
  pass('purge_chat_message',{targetId:created,done:true});
  assert.equal(raw().tasks.length,1);
  assert.ok(view().notes.some(n=>n.id===origin));
  assert.ok(view().notes.some(n=>n.id===card));
  assert.ok(raw().mail.scheduled.some(l=>l.id===reminder&&l.taskId===taskId));
  assert.equal(view().chat.favorites.find(x=>x.id===card).fact.taskId,'');
  bump(1000);pass('finish_session',{sessionId:active,text:'还有最后一段'});
  assert.equal(view().tasks[0].bookmark,'还有最后一段');
  assert.equal(view().tasks[0].done,false);
  assert.equal(view().notes.find(n=>n.kind==='trace').replyTo,undefined);
  assert.ok(app.ownerAudit(0,60).some(x=>x.operation==='unlink_chat_task'&&x.entityId===card));
});

test('link/clock validates the real visible source and leaves a trace for the same item',()=>{
  const {raw,view,cmd,pass,write,bump,app}=scenario();
  const human=write('剪片的时间点'), files=write('仅文件助手','files');
  const seed=pass('capture_chat_record',{roomId:'work',title:'剪片',captureRecord:capture('intent')});
  const taskId=view().notes.find(n=>n.id===seed).fact.taskId;
  assert.equal(cmd('link_chat_task',{roomId:'work',targetId:human,taskId}).code,'NOT_FOUND');
  assert.equal(cmd('link_chat_task',{roomId:'files',targetId:files,taskId}).code,'NOT_FOUND');
  assert.equal(cmd('link_chat_task',{roomId:'life',targetId:human,taskId:'fake'}).code,'NOT_FOUND');
  assert.equal(app.runAgent('some-agent',{op:'link_chat_task',roomId:'life',targetId:human,taskId},'request-link').code,'FORBIDDEN');
  pass('hide_chat',{roomId:'life',done:true});
  assert.equal(cmd('link_chat_task',{roomId:'life',targetId:human,taskId}).code,'NOT_FOUND');
  pass('hide_chat',{roomId:'life',done:false});
  const card=pass('link_chat_task',{roomId:'life',targetId:human,taskId});
  const forwarded=pass('forward_message',{targetId:card,destinationId:'work'});
  for(const [roomId,sourceId] of [['work',card],['life',human],['work',forwarded],['life','fake']]){
    assert.equal(cmd('start_session',{roomId,taskId,sourceId}).code,'INVALID_ARGUMENT');
  }
  const sessionId=pass('start_session',{roomId:'life',taskId,sourceId:card});bump(3500);
  assert.equal(cmd('start_session',{roomId:'work',taskId}).code,'CONFLICT');
  pass('pause_session',{sessionId});bump(90000);pass('resume_session',{sessionId});bump(750);
  const traceId=pass('finish_session',{sessionId,text:'标记到 02:31'});
  assert.equal(raw().traces.find(t=>t.id===traceId).task,taskId);
  assert.equal(view().traces[0].elapsedMs,4250);
  assert.equal(view().notes.find(n=>n.ref===traceId).replyTo,card);
  assert.equal(view().tasks.find(t=>t.id===taskId).bookmark,'标记到 02:31');
  assert.equal(view().tasks.find(t=>t.id===taskId).done,false);
  pass('set_want_state',{targetId:taskId,state:'完成'});
  assert.equal(cmd('start_session',{roomId:'life',taskId,sourceId:card}).code,'CONFLICT');
  pass('purge_chat_message',{targetId:human,done:true});
  assert.equal(view().chatTaskLinks.find(l=>l.cardId===card).sourceId,'');
  assert.ok(view().notes.some(n=>n.id===card));
});


test('only stored assets can be attached and file cleanup protects explicit keeps',()=>{
  const {cmd,pass,raw}=scenario();
  for(const roomId of ['files','life'])assert.equal(cmd('attach_file',{roomId,text:'missing.txt',targetId:'missing'}).code,'INVALID_ARGUMENT');
  const normal=pass('attach_file',{roomId:'life',text:'work.txt',targetId:'stored-work'});
  const add=(name)=>pass('attach_file',{roomId:'files',text:name+'.txt',targetId:'stored-'+name});
  const kept=add('favorite'),marked=add('material'),clear=add('clear');
  pass('favorite_message',{targetId:kept,done:true});pass('mark_diary_source',{targetId:marked,done:true});
  assert.deepEqual(fileChatCleanupCandidates(raw()).map(n=>n.id),[clear]);
  pass('clear_file_chat',{done:true});
  assert.equal(visibleChatNote(raw(),clear),undefined);
  assert.equal(raw().notes.find(n=>n.id===clear).ref,'stored-clear');
  for(const id of [normal,kept,marked])assert.ok(visibleChatNote(raw(),id));
  pass('hide_chat',{roomId:'life',done:true});
  for(const op of ['move_message','forward_message'])assert.equal(cmd(op,{targetId:normal,destinationId:'work'}).code,'NOT_FOUND');
});

test('linking an existing task is idempotent and cancelling finish never writes a trace or task completion',()=>{
  const {cmd,pass,write,raw,bump}=scenario();
  const source=write('日语学习的过程'), task=pass('save_want_item',{title:'复习平假名',drawerId:'study'});
  const card=pass('link_chat_task',{targetId:source,roomId:'life',taskId:task});
  assert.equal(pass('link_chat_task',{targetId:source,roomId:'life',taskId:task}),card);
  const sessionId=pass('start_session',{roomId:'life',taskId:task,sourceId:card});
  bump(11000);pass('pause_session',{sessionId});bump(60000);
  assert.equal(raw().clock.id,sessionId);assert.equal(raw().traces.length,0);assert.equal(raw().tasks.length,1);
  assert.equal(cmd('set_task_done',{targetId:task,done:true}).code,'CONFLICT');
  pass('resume_session',{sessionId});bump(9000);pass('pause_session',{sessionId});
  const trace=pass('finish_session',{sessionId,drawerId:'study',text:'留到第三行'});
  assert.equal(raw().traces.length,1);assert.equal(traceTime(raw().traces[0]),20000);
  assert.equal(raw().notes.find(n=>n.ref===trace).room,'life');assert.equal(raw().tasks[0].done,false);
  pass('set_task_done',{targetId:task,done:true});assert.equal(raw().notes.filter(n=>n.kind==='task_completed').length,0);
});
