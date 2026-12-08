import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { liveSource, mailView, mayMarkDiarySource } from '../entry/src/main/ets/model/Mail.ts';
import { createDesktopServer } from '../desktop/server.mjs';

const local=(y,m,d,h=12,min=0)=>new Date(y,m-1,d,h,min).valueOf();
function model(start=local(2026,12,4),book=freshBook()) {
  let now=start, seq=0, current=storedLife(book);
  const app=new LifeApplication({load:()=>current,save:x=>current=structuredClone(x)},{now:()=>now,id:()=>`e${++seq}`,roll:()=>0,chatAssetExists:id=>id==='fixture_file'});
  const view=day=>mailView(app.ownerView(),now,day??'');
  const send=c=>app.runOwner(c);
  const expect=(c,code='OK')=>{const out=send(c);assert.equal(out.code,code,JSON.stringify(c));return out.entityId;};
  function prefs(changes, extra={}) {const v=view();return expect({op:'save_mail_preferences',expectedMailRevision:v.prefsRevision,mailPreferences:{...v.prefs,...changes},...extra});}
  function page(id){return view().pages.find(p=>p.id===id);}
  function write(id,content,op='save_diary_page') {return expect({op,targetId:id,expectedDiaryRevision:page(id).revision,diaryContent:content});}
  return {app,view,send,expect,prefs,page,write,setNow:x=>{now=x;},refresh:()=>app.refreshMail(),day:()=>view().today};
}
const text=(id,text)=>({id,kind:'text',text});

test('invitation obeys today, weekdays, pause and time and does not duplicate after discard',()=>{
  const t=model(local(2026,12,4,20,59));
  t.prefs({time:'21:00',weekdays:[5],pauseUntil:'2026-12-04',bonusFrequency:'每天'});
  t.refresh();assert.equal(t.view().pages.length,0);
  t.setNow(local(2026,12,4,23));t.refresh();assert.equal(t.view().pages.length,0);
  t.setNow(local(2026,12,5,23));t.refresh();assert.equal(t.view().pages.length,0);
  t.setNow(local(2026,12,11,20,59));t.refresh();assert.equal(t.view().pages.length,0);
  t.setNow(local(2026,12,11,21));t.refresh();t.refresh();
  assert.equal(t.view().pages.length,1);
  const p=t.view().pages[0];assert.equal(p.day,'2026-12-11');assert.ok(p.invited&&p.draft.extra);
  t.expect({op:'discard_diary_draft',targetId:p.id,expectedDiaryRevision:p.revision});
  t.refresh();assert.equal(t.view().pages[0].id,p.id);
  assert.equal(t.view().unread,1);
});

test('native invitation keeps its identity and picks up the new format for an empty paper',()=>{
  const t=model(local(2026,12,4,22));
  const delivered=t.app.refreshGreetings(true);
  assert.equal(delivered.code,'OK');
  const invite=t.app.ownerView().notes.find(n=>n.kind==='diary_invite');
  assert.equal(invite.text,'来写今天的日记吧！');
  const page=t.view().pages.find(p=>p.day===invite.ref);
  assert.equal(page.invited,true);
  t.prefs({template:'mood'});
  t.app.refreshGreetings(true);
  assert.equal(t.app.ownerView().notes.filter(n=>n.kind==='diary_invite').length,1);
  assert.equal(t.expect({op:'open_diary',diaryDay:invite.ref}),page.id);
  const changed=t.page(page.id);
  assert.notEqual(changed.template.id,page.template.id);
  assert.equal(changed.template.id,'mood');
  assert.deepEqual(changed.draft.extra,page.draft.extra);
  assert.equal(t.view().pages.length,1);
});

test('today reopens a pre-update empty paper with current settings; past, written and explicitly kept papers are unchanged',()=>{
  const before=model(local(2026,12,4,20));
  const previous=before.expect({op:'open_diary',diaryDay:'2026-12-03'});
  const today=before.expect({op:'open_diary',diaryDay:before.day()});
  const old=before.app.ownerView();
  old.mail.prefs.template='mood'; // Reproduce the on-disk snapshot from the old version.
  const t=model(local(2026,12,4,20),old);
  assert.equal(t.expect({op:'open_diary',diaryDay:t.day()}),today);
  assert.equal(t.page(today).template.id,'mood');
  const paper=t.page(today);
  t.expect({op:'open_diary',diaryDay:t.day()});
  assert.equal(t.page(today).revision,paper.revision);
  assert.equal(t.expect({op:'open_diary',diaryDay:'2026-12-03'}),previous);
  assert.equal(t.page(previous).template.id,'classic');
  t.prefs({template:'free'},{done:false,expectedDiaryRevision:paper.revision});
  t.expect({op:'open_diary',diaryDay:t.day()});
  assert.equal(t.page(today).template.id,'mood');
  const draft=paper.draft;
  draft.sections[0].blocks.push(text('written','留在今天草稿里的文字'));
  t.write(today,draft,'update_diary_draft');
  t.prefs({template:'letter'});
  t.expect({op:'open_diary',diaryDay:t.day()});
  assert.equal(t.page(today).template.id,'mood');
  assert.equal(t.page(today).draft.sections[0].blocks[0].text,'留在今天草稿里的文字');
  const wanted={op:'select_diary_template',templateId:'letter',expectedMailRevision:t.view().prefsRevision,done:true};
  t.expect({...wanted,expectedDiaryRevision:paper.revision},'CONFLICT');
  t.expect({...wanted,expectedDiaryRevision:t.page(today).revision});
  assert.equal(t.page(today).template.id,'letter');
  assert.match(JSON.stringify(t.page(today).draft),/留在今天草稿里的文字/);
  t.write(today,t.page(today).draft);
  t.prefs({template:'classic'});
  t.expect({op:'open_diary',diaryDay:t.day()});
  assert.equal(t.page(today).template.id,'letter');
  assert.match(JSON.stringify(t.page(today).saved),/留在今天草稿里的文字/);
});

test('an eligible file can be explicitly marked without being in the default diary candidates',()=>{
  const t=model();
  const id=t.expect({op:'attach_file',roomId:'files',targetId:'fixture_file',text:'keep.txt'});
  assert.equal(t.view().sources.some(i=>i.id===id),false);
  assert.equal(mayMarkDiarySource(t.app.ownerView(),local(2026,12,4),id),true);
  t.expect({op:'mark_diary_source',targetId:id,done:true});
  assert.equal(t.view().sources.some(i=>i.id===id),true);
  t.expect({op:'mark_diary_source',targetId:id,done:false});
  assert.equal(t.view().sources.some(i=>i.id===id),false);
});

test('saved diary, pending draft, independent specialties and template generations do not overwrite each other',()=>{
  const t=model();const day=t.day();const id=t.expect({op:'open_diary',diaryDay:day});
  assert.equal(t.view().templates.length,13);assert.equal(t.view().specialties.length,5);
  const d=t.page(id).draft;d.sections[0].blocks.push(text('local','原栏目内容'));
  const version=t.page(id).revision;
  t.write(id,d,'update_diary_draft');
  t.expect({op:'select_diary_template',templateId:'mood',expectedMailRevision:t.view().prefsRevision,done:true,expectedDiaryRevision:t.page(id).revision});
  const p=t.page(id);assert.equal(p.template.kind,'mood');assert.match(JSON.stringify(p.draft),/今天发生了什么？.*原栏目内容/);
  p.draft.mood=5;t.write(id,p.draft);
  p.draft.sections[0].blocks.push(text('local2','这是未保存的修改'));t.write(id,p.draft,'update_diary_draft');
  assert.ok(t.page(id).pending);assert.doesNotMatch(JSON.stringify(t.page(id).saved),/未保存/);
  t.expect({op:'save_diary_page',targetId:id,expectedDiaryRevision:version,diaryContent:p.draft},'CONFLICT');
  t.prefs({template:'custom'},{customTemplate:{name:'自己的信纸',slots:[{id:'slot',question:'',mode:'theme',theme:'event'}]},done:true,expectedDiaryRevision:t.page(id).revision});
  assert.equal(t.page(id).template.kind,'mood');
  const earlier=t.expect({op:'open_diary',diaryDay:'2025-12-04'});assert.equal(t.page(earlier).template.name,'自己的信纸');assert.ok(t.page(earlier).template.slots[0].question);
  const special=()=>t.expect({op:'create_special_diary',diaryDay:day,templateId:'dream'});
  assert.notEqual(special(),special());
  t.expect({op:'open_diary',diaryDay:'2026-12-05'},'INVALID_ARGUMENT');
  t.expect({op:'grant_agent',grant:{id:'friend',operations:['save_diary_page'],roomIds:['life'],drawerIds:[],eventTypes:[]}},'INVALID_ARGUMENT');
  assert.equal(t.app.runAgent('friend',{op:'open_diary',diaryDay:day}).code,'FORBIDDEN');
});

test('migration projects legacy text by day and old writer cannot modify a structured entry',()=>{
  const t=model();const day=t.day();
  t.expect({op:'write_diary',diaryDay:day,expectedDiaryRevision:0,text:'之前的手写日记'});
  const p=t.view().pages[0];assert.equal(p.saved.sections[0].blocks[0].text,'之前的手写日记');
  p.draft.sections[0].blocks.push(text('new','新内容'));t.write(p.id,p.draft);
  t.expect({op:'write_diary',diaryDay:day,expectedDiaryRevision:p.revision,text:'不覆盖'},'CONFLICT');
  assert.equal(t.view().pages.length,1);
});

test('material authority and canonical snapshots survive source changes; purge removes references only when explicit',()=>{
  const t=model();const id=t.expect({op:'send_message',roomId:'life',text:'原始聊天'});
  const count=t.expect({op:'record_count',roomId:'books'});
  const session=t.expect({op:'start_session',roomId:'life'});t.setNow(local(2026,12,4,12,30));
  t.expect({op:'finish_session',sessionId:session});
  t.expect({op:'mark_diary_source',targetId:id,done:true});
  assert.deepEqual(t.view().marked,[id]);assert.equal(t.view().sources.find(x=>x.id===count).unit,'页');
  assert.equal(t.view().sources.find(x=>x.kind==='trace').value,30*60*1000);
  const p=t.page(t.expect({op:'open_diary',diaryDay:t.day()}));
  p.draft.sections[0].blocks=[{id:'ref1',kind:'ref',sourceIds:[id],sources:[{text:'不得写入的伪造快照'}],caption:'我的批注'}];
  t.prefs({materialExcluded:['life']});
  t.expect({op:'save_diary_page',targetId:p.id,expectedDiaryRevision:p.revision,diaryContent:p.draft},'INVALID_ARGUMENT');
  t.prefs({materialExcluded:[]});t.write(p.id,p.draft);
  t.expect({op:'edit_message',roomId:'life',targetId:id,text:'改过的原文'});
  assert.equal(liveSource(t.app.ownerView(),id).text,'改过的原文');
  t.expect({op:'remove_mail_source',targetId:id});
  assert.equal(liveSource(t.app.ownerView(),id),undefined);
  assert.equal(t.page(p.id).saved.sections[0].blocks[0].sources[0].text,'原始聊天');
  t.expect({op:'purge_mail_source',targetId:id,done:false},'INVALID_ARGUMENT');
  t.expect({op:'purge_mail_source',targetId:id,done:true});
  assert.equal(t.page(p.id).saved.sections[0].blocks.length,0);
  t.expect({op:'purge_mail_source',targetId:id,done:true},'NOT_FOUND');
});

test('reminder and sealed future letter have separate source links and missed deliveries occur only once',()=>{
  const t=model();t.prefs({weeklyLimit:0});
  const task=t.expect({op:'create_task',title:'准备复盘',drawerId:'work'});
  const schedule=(f)=>t.expect({op:'schedule_letter',expectedMailRevision:t.view().futureDraft.revision,futureContent:{day:'2026-12-05',title:'',text:'',sealed:false,kind:'future',taskId:'',...f}});
  const id=schedule({text:'保存预约正文',sealed:true}), rem=schedule({kind:'reminder',taskId:task}), cancel=schedule({text:'取消的信'});
  t.expect({op:'reschedule_letter',targetId:id,diaryDay:'2026-12-06'});t.expect({op:'cancel_letter',targetId:cancel});
  t.setNow(local(2026,12,8));t.refresh();t.refresh();
  const v=t.view(), l=v.letters.find(x=>x.type==='future');
  assert.equal(l.body,'保存预约正文');assert.equal(l.sourceId,id);assert.equal(v.letters.filter(x=>x.type==='future').length,1);
  assert.equal(v.letters.find(x=>x.id===`delivery:${rem}`).sourceId,task);
  assert.ok(!v.letters.some(l=>l.id===`delivery:${cancel}`));
  t.expect({op:'read_letter',targetId:l.id});t.expect({op:'star_letter',targetId:l.id,done:true});
  t.expect({op:'move_letter',targetId:l.id,letterFolder:'archive'});t.expect({op:'move_letter',targetId:l.id,letterFolder:'in'});
  assert.ok(t.view().letters.find(x=>x.id===l.id).starred && t.view().letters.find(x=>x.id===l.id).read);
});

test('organic mail requires real sources, opt-ins, a rolling budget and same-type cooldown',()=>{
  const t=model(local(2025,12,4));
  const a=t.expect({op:'send_message',roomId:'life',text:'去年记录'});t.expect({op:'mark_diary_source',targetId:a,done:true});
  const b=t.expect({op:'send_message',roomId:'work',text:'旧工作记录'});t.expect({op:'mark_diary_source',targetId:b,done:true});
  t.expect({op:'create_task',title:'旧事项',drawerId:'work'});
  t.prefs({weeklyLimit:1,recallExcludedRooms:['life']});
  t.setNow(local(2026,11,28));t.expect({op:'record_count',roomId:'books'});
  t.setNow(local(2026,12,1));t.refresh();assert.equal(t.view().letters.filter(x=>x.type==='summary').length,1);
  t.setNow(local(2026,12,4));t.refresh();assert.ok(!t.view().letters.some(x=>x.type==='recall'));
  t.setNow(local(2026,12,8));t.refresh();assert.equal(t.view().letters.find(x=>x.type==='recall').sourceId,b);
  t.prefs({recallExcludedRooms:[],weeklyLimit:3});t.setNow(local(2026,12,9));t.refresh();
  assert.equal(t.view().letters.filter(x=>x.type==='recall').length,1);
  assert.equal(t.view().letters.filter(x=>x.type==='idea').length,1);
});

test('owner HTTP rounds trip private mail images and never includes pending sealed text in a projection',async t=>{
  const directory=mkdtempSync(join(tmpdir(),'life-mail-')), now=()=>local(2026,12,4);
  const server=createDesktopServer({directory,now});server.listen(0,'127.0.0.1');await once(server,'listening');
  t.after(async()=>{await new Promise(resolve=>server.close(resolve));rmSync(directory,{recursive:true,force:true});});
  const origin=`http://127.0.0.1:${server.address().port}`;
  const post=(path,body,type='application/json',from=origin)=>fetch(origin+path,{method:'POST',headers:{Origin:from,'Content-Type':type},body:type==='application/json'?JSON.stringify(body):body});
  const mail='/ui/v2/mail', png=readFileSync(new URL('../desktop/web/mail/closed_lily.png',import.meta.url));
  assert.equal((await post(mail+'/image',png,'image/png','https://example.com')).status,403);
  assert.equal((await post(mail+'/image',Buffer.from('not png'),'image/png')).status,400);
  const image=await (await post(mail+'/image',png,'image/png')).json();
  assert.match(image.id,/\.png$/);
  const get=await fetch(`${origin}${mail}/image?id=${image.id}`);assert.equal(get.status,200);assert.deepEqual(Buffer.from(await get.arrayBuffer()),png);
  const result=await (await post(mail+'/command',{op:'schedule_letter',expectedMailRevision:0,futureContent:{day:'2026-12-08',kind:'future',taskId:'',title:'标题',sealed:true,text:'不应在列表出现的正文'}})).json();
  assert.equal(result.code,'OK');assert.equal(result.view.scheduled[0].text,'');
  const raw=await (await fetch(origin+mail)).text();assert.doesNotMatch(raw,/不应在列表/);
  assert.equal((await (await fetch(`${origin}${mail}/sealed?id=${result.entityId}`)).json()).text,'不应在列表出现的正文');
  const p=await (await post(mail+'/command',{op:'open_diary',diaryDay:'2026-12-04'})).json();
  assert.equal((await post(mail+'/command',{op:'update_diary_draft',targetId:p.entityId,expectedDiaryRevision:p.view.pages.find(x=>x.id===p.entityId).revision,diaryContent:{sections:[{id:'classic_0',blocks:[{id:'b',kind:'image',assetId:{toString:null}}]}],extraAnswer:'',mood:0,recipient:''}})).status,400);
});

test('native diary search only exposes saved versions and does not resurrect migrated legacy text',()=>{
  const t=model();const day=t.day();
  t.expect({op:'write_diary',diaryDay:day,expectedDiaryRevision:0,text:'legacy keyword'});
  assert.equal(t.app.ownerSearchDiaries('legacy keyword')[0].day,day);
  const p=t.page(t.expect({op:'open_diary',diaryDay:day}));
  p.draft.sections[0].blocks=[text('v2','saved keyword')]; t.write(p.id,p.draft);
  const d=t.page(p.id).draft;d.sections[0].blocks=[text('v3','private draft keyword')];t.write(p.id,d,'update_diary_draft');
  assert.deepEqual(t.app.ownerSearchDiaries('saved keyword').map(x=>x.id),[p.id]);
  assert.equal(t.app.ownerSearchDiaries('legacy keyword').length,0);
  assert.equal(t.app.ownerSearchDiaries('private draft keyword').length,0);
  assert.doesNotMatch(JSON.stringify(t.app.ownerSearchDiaries('saved keyword')), /private draft keyword/);
});

test('native diary invite respects pause and weekdays without suppressing goodnight; saved main day needs no invitation',()=>{
  const t=model(local(2026,12,4,20,0));
  t.expect({op:'set_greetings',greetings:{morning:{enabled:false,start:420,end:600},evening:{enabled:true,start:1260,end:1410},diaryInvitation:true}});
  t.prefs({weekdays:[5],pauseUntil:'2026-12-04'});
  t.setNow(local(2026,12,4,21)); assert.equal(t.app.refreshGreetings(false).greeting.kind,'proactive');
  t.setNow(local(2026,12,5,21)); t.app.refreshGreetings(false);
  assert.equal(t.app.ownerView().notes.filter(n=>n.kind==='diary_invite').length,0);
  t.setNow(local(2026,12,11,20)); const p=t.page(t.expect({op:'open_diary',diaryDay:t.day()}));
  p.draft.sections[0].blocks=[text('done','Already saved')]; t.write(p.id,p.draft);
  t.setNow(local(2026,12,11,21));t.app.refreshGreetings(false);assert.equal(t.app.ownerView().notes.filter(n=>n.kind==='diary_invite').length,0);
  t.setNow(local(2026,12,18,21));t.app.refreshGreetings(false);t.app.refreshGreetings(false);
  assert.deepEqual(t.app.ownerView().notes.filter(n=>n.kind==='diary_invite').map(n=>n.ref),['2026-12-18']);
});

test('native formal delivery is opt-in, preserves the independent diary clock and keeps missed reservations independent of budget',()=>{
  const t=model(local(2025,12,4));
  const note=t.expect({op:'send_message',roomId:'life',text:'一条可以回去看的旧记录'});
  const draft={day:'2026-12-03',title:'错过的一封信',text:'只补投一次',sealed:true,kind:'future',taskId:''};
  const id=t.expect({op:'schedule_letter',expectedMailRevision:0,futureContent:draft});
  t.expect({op:'reschedule_letter',targetId:id,diaryDay:'2026-12-10'});
  t.setNow(local(2026,12,4,23));
  assert.equal(t.app.refreshMail(true).changed,false);
  assert.deepEqual(t.view().pages,[]);
  assert.ok(!t.view().letters.some(l=>l.type==='recall'||l.type==='future'));
  t.prefs({nativeAutomatic:true,summary:false,idea:false});
  assert.equal(t.app.refreshMail(true).changed,true);
  assert.equal(t.view().letters.find(l=>l.type==='recall').sourceId,note);
  assert.deepEqual(t.view().pages,[]);
  t.prefs({nativeAutomatic:false,weeklyLimit:0});
  t.setNow(local(2026,12,12));
  assert.equal(t.app.refreshMail(true).changed,true);
  assert.equal(t.app.refreshMail(true).changed,false);
  assert.equal(t.view().letters.filter(l=>l.id===`delivery:${id}`).length,1);
  assert.equal(t.view().scheduled.find(l=>l.id===id).deliveredOn,'2026-12-12');
  t.expect({op:'refresh_mail',nativeMail:true},'FORBIDDEN');
});
