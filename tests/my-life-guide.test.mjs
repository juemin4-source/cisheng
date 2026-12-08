import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { LIFE_PRESETS, lifePreset } from '../entry/src/main/ets/model/LifePresets.ts';
import { MY_LIFE_SAMPLES, MY_LIFE_COMMON, MY_LIFE_QUESTIONS, MY_LIFE_TOPICS, MY_LIFE_PLANS, MY_LIFE_CHANGES, MY_LIFE_PAINS } from '../entry/src/main/ets/model/MyLifeCatalog.ts';
import { emptyMyLife, myLifeActive, myLifeConfigured, myLifeGroup, myLifePending, myLifeQueue, myLifeRecommend, myLifeRows, myLifeSample, myLifeSearch, myLifeSavedSetups, myLifeWriteSetupDraft } from '../entry/src/main/ets/model/MyLifeGuide.ts';
import { myLifeSceneExamples, myLifeSceneGroups, myLifeSceneHiddenKeys, myLifeSceneRecommendations } from '../entry/src/main/ets/model/MyLifeSceneGuide.ts';
import { myLifeSceneIsRecommendable } from '../entry/src/main/ets/model/MyLifeSceneImportance.ts';
import { SCENES_471, searchScene471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471DiscoveryId, scene471PresetId, searchScene471Cards } from '../entry/src/main/ets/model/Scene471Routing.ts';

import { PLUS_V02_BATCH3 } from '../entry/src/main/ets/model/PlusBatch3Catalog.ts';
import { PLUS_V02_BATCH1, PLUS_V02_BATCH2, plusLegacyRequest } from '../entry/src/main/ets/model/PlusPresetSetup.ts';

const now=Date.parse('2026-12-07T12:00:00+08:00');
function fixture(){
  let count=0,raw=storedLife(freshBook());
  const app=new LifeApplication({load:()=>structuredClone(raw),save:s=>{raw=structuredClone(s);}},
    {now:()=>now,id:()=>`test:${++count}`,roll:()=>0.1});
  return {app, snapshot:()=>structuredClone(raw), configured:()=>myLifeConfigured(app.ownerView(),app.ownerDelegations(),app.ownerLifeEngine(),now)};
}

test('My Life 02 preserves the full discovery catalog with deliberate, valid live mappings',()=>{
  assert.equal(MY_LIFE_SAMPLES.length,60);
  assert.deepEqual(MY_LIFE_COMMON,['bed','cc','refund','food','deadline','daily']);
  assert.equal(MY_LIFE_QUESTIONS.length,8);
  assert.equal(MY_LIFE_TOPICS.length,7);
  assert.equal(MY_LIFE_PLANS.length,9);
  assert.equal(new Set(MY_LIFE_SAMPLES.map(s=>s.id)).size,60);
  assert.deepEqual(MY_LIFE_SAMPLES.map(s=>s.presetId).filter(Boolean).sort(),LIFE_PRESETS.map(p=>p.id).sort());
  for(const group of [...MY_LIFE_TOPICS,...MY_LIFE_PLANS,...MY_LIFE_CHANGES,...MY_LIFE_PAINS])for(const id of group.ids)assert.ok(myLifeSample(id),id);
  assert.ok(MY_LIFE_SAMPLES.every(s=>s.presetId));
  assert.ok(myLifeSearch('猫粮').some(s=>s.id==='food'));
  assert.ok(myLifeSearch('换床单').some(s=>s.id==='bed'));
  assert.ok(myLifeSearch('游戏限时').some(s=>s.id==='gameevent'));
});

const scoreRows=readFileSync(new URL('../docs/user/THIS_LIFE_生活场景重要性评分_v01.csv',import.meta.url),'utf8')
  .trimEnd().split(/\r?\n/).slice(1).map(line=>line.split(',',6)); // Reasons after these six fields need not be parsed.
const expectedRecommendations=new Set(scoreRows.filter(([,points,,scope])=>scope==='公开'&&Number(points)>=3).map(row=>row[5]));

test('问卷使用评分表中 3–5 分的公开场景，按标准编号判定，缺失评分不推荐',()=>{
  const scoresByEntry=new Map(scoreRows.map(row=>[row[4],row]));
  assert.equal(scoresByEntry.size,SCENES_471.length);
  for(const scene of SCENES_471){
    const [,points,,scope,,canonical]=scoresByEntry.get(scene.id);
    assert.equal(canonical,scene.canonical,scene.id);
    assert.equal(scope==='公开',scene.kind!=='system',scene.id);
    assert.equal(myLifeSceneIsRecommendable(canonical),scope==='公开'&&Number(points)>=3,scene.id);
  }
  assert.equal(myLifeSceneIsRecommendable('LS-unknown'),false);
});

test('所有 3–5 分公开场景均可由相应问答触达，不推无关场景，无内部项或重复别名',()=>{
  const resultFor=profile=>myLifeSceneRecommendations({...emptyMyLife(),profile});
  const covered=new Set(), noFit=new Set(['游戏','绘画','记录心情和回忆']);
  for(const q of MY_LIFE_QUESTIONS)for(const option of q.options){
    const picks=resultFor({[q.id]:[option.title]});
    if(/^(没有|暂时没有)$/.test(option.title)||(q.id==='hobby'&&noFit.has(option.title))){assert.deepEqual(picks,[]);continue;}
    assert.ok(picks.length,`${q.id}: ${option.title}`);
    assert.equal(new Set(picks.map(p=>p.scene.canonical)).size,picks.length);
    for(const {scene,reason} of picks){
      assert.equal(reason,option.title);assert.notEqual(scene.kind,'system');assert.ok(lifePreset(scene471PresetId(scene)),scene.id);
      covered.add(scene.canonical);
    }
  }
  assert.deepEqual([...covered].sort(),[...new Set([...expectedRecommendations].map(scene471DiscoveryId))].sort());
});

test('旧回答直接用于新推荐，按生活线索交替出结果，仍保持原有暂不推荐偏好',()=>{
  const guide=emptyMyLife();guide.profile={home:['与孩子同住'],pet:['猫'],care:['个人护理'],vehicle:['准备旅行']};
  const before=structuredClone(guide),picks=myLifeSceneRecommendations(guide);
  assert.deepEqual(picks.slice(0,4).map(p=>p.scene.id),['LS-052','LS-239','LS-021','LS-415']);
  assert.ok(picks.some(p=>p.scene.canonical==='LS-249'&&p.reason==='猫'));
  assert.ok(!myLifeSceneRecommendations({...guide,profile:{home:['与孩子同住']}}).some(p=>p.scene.category==='宠物日常'));
  assert.deepEqual(guide,before);
  guide.ignored=['food','LS-249'];
  assert.deepEqual(myLifeSceneHiddenKeys(guide,picks.find(p=>p.scene.canonical==='LS-249').scene),['food','LS-249']);
  assert.deepEqual(myLifeSceneRecommendations(emptyMyLife()),[]);
});

test('联系爸妈只有一个推荐和目录入口，旧名称仍可搜到',()=>{
  for(const query of ['联系爸妈','联系妈妈','联系爸爸','联系父母','LS-047']){
    assert.deepEqual(searchScene471Cards(query).map(s=>[s.id,s.name]),[['LS-046','联系爸妈']]);
  }
  const guide=emptyMyLife();guide.profile.care=['联系家人朋友'];
  const parents=myLifeSceneRecommendations(guide).filter(p=>p.scene.id==='LS-046'||p.scene.id==='LS-047');
  assert.deepEqual(parents.map(p=>p.scene.name),['联系爸妈']);
  guide.ignored=['LS-047'];
  assert.deepEqual(myLifeSceneHiddenKeys(guide,parents[0].scene),['LS-047']);
});

test('生活建议按已回答的主题分组，不分页、不重复，也不把隐藏的场景放回组内',()=>{
  const guide=emptyMyLife();
  guide.profile={pet:['狗'],money:['房租','软件订阅'],hobby:['阅读','写作','独立创作']};
  guide.ignored=['LS-316']; // 交房租
  const picks=myLifeSceneRecommendations(guide).filter(p=>!myLifeSceneHiddenKeys(guide,p.scene).length);
  const groups=myLifeSceneGroups(picks);
  assert.deepEqual(groups.map(g=>g.id),['pet','money','hobby']);
  assert.deepEqual(groups.map(g=>g.title),['宠物与植物','财务与重要日期','兴趣与创作']);
  assert.deepEqual(groups.flatMap(g=>g.picks.map(p=>p.scene.canonical)).sort(),picks.map(p=>p.scene.canonical).sort());
  for(const group of groups)assert.ok(group.picks.every(p=>p.questionId===group.id));
  assert.ok(groups[2].picks.some(p=>p.scene.name==='读一本书'));
  assert.ok(!groups[1].picks.some(p=>p.scene.canonical==='LS-316'));
  assert.deepEqual(myLifeSceneGroups([]),[]);
});

test('未答示例也只推荐 3–5 分；低分场景仍在完整目录和搜索中',()=>{
  const examples=myLifeSceneExamples().map(p=>p.scene.canonical);
  assert.ok(examples.every(id=>expectedRecommendations.has(id)));
  assert.ok(examples.includes('LS-166'));
  assert.ok(examples.includes('LS-157'));
  assert.ok(examples.includes('LS-354'));
  for(const [name,id] of [['洗梳子','LS-026'],['接着玩没通的游戏','LS-064']]){
    assert.ok(!expectedRecommendations.has(id));
    assert.ok(!examples.includes(id));
    assert.ok(searchScene471('').some(scene=>scene.id===id&&scene.kind!=='system'));
    assert.ok(searchScene471(name).some(scene=>scene.id===id));
  }
});

test('onboarding and queued choices are local presentation state, never an installed rule',()=>{
  const x=fixture(), guide=emptyMyLife(), original=x.snapshot();
  guide.profile.home=['独居'];guide.profile.pet=['猫'];
  assert.ok(myLifeRecommend(guide).some(s=>s.id==='food'));
  assert.ok(myLifeRecommend(guide).some(s=>s.id==='catbath'));
  guide.ignored=['food'];
  const queued=myLifeQueue(guide,['bed','bed','catbath','food','wash','bogus'],[],true);
  assert.deepEqual(queued.pending,['bed','catbath']); assert.deepEqual(guide.pending,[]);
  assert.deepEqual(x.snapshot(),original);
  assert.deepEqual(myLifePending(queued,[]).map(s=>s.id),['bed','catbath']);
});

test('the My Life lists project the original installed rules and return the existing detail IDs',()=>{
  const x=fixture(), queued=myLifeQueue(emptyMyLife(),['bed','food'],[]);
  const bed=x.app.runOwner({op:'create_life_preset',preset:{id:'LS-157',version:1,title:'换床单测试',roomId:'life',dueAt:now+86400000,intervalDays:14}});
  const food=x.app.runOwner({op:'install_engine_preset',enginePreset:{id:'food-test',presetId:'LS-249',roomId:'life',title:'猫粮测试',fields:{threshold:'500',days:'2'},utcOffsetMinutes:480}});
  assert.equal(bed.code,'OK');assert.equal(food.code,'OK');
  const rows=x.configured();
  assert.equal(rows.length,2);
  assert.deepEqual([myLifeActive(myLifeSample('bed'),rows).page,myLifeActive(myLifeSample('bed'),rows).id],['presetCase',bed.entityId]);
  assert.deepEqual([myLifeActive(myLifeSample('food'),rows).page,myLifeActive(myLifeSample('food'),rows).id],['presetEngine',food.entityId]);
  assert.deepEqual(myLifePending(queued,rows),[]);
  assert.equal(x.app.ownerDelegations().rules.length,1);
  assert.equal(x.app.ownerLifeEngine().presets.length,1);
});


test('new-parent entry points end in household choices and a real date configuration, not a pet preset',()=>{
  const plan=myLifeGroup('parent'), change=MY_LIFE_CHANGES.find(g=>g.title==='初为父母');
  assert.ok(plan&&change);
  for(const group of [plan,change]){
    const rows=myLifeRows(group.ids);
    assert.deepEqual(rows.map(s=>s.id),['deadline','once','clean','bill','daily']);
    assert.equal(rows[0].presetId,'MY-deadline');
    assert.equal(rows[1].presetId,'LS-071');
    assert.ok(rows.every(s=>!/猫粮|宠物|猫砂|喂食/.test(s.title+' '+s.summary)));
  }
  const x=fixture(), guide=emptyMyLife();guide.profile.home=['与孩子同住'];
  assert.ok(myLifeRecommend(guide).some(s=>s.id==='deadline'));
  assert.ok(myLifeRecommend(guide).every(s=>s.id!=='food'&&s.id!=='handoff'));
  guide.profile.pet=['猫'];
  assert.ok(myLifeRecommend(guide).some(s=>s.id==='food'),'a separately selected cat still gets cat care');
  assert.ok(MY_LIFE_CHANGES.find(g=>g.title==='养宠物了').ids.includes('food'));
  const chosen=myLifeRows(plan.ids)[0];
  const reply=x.app.runOwner({op:'install_engine_preset',enginePreset:{id:'parent-test',presetId:chosen.presetId,roomId:'life',title:'提交出生登记材料',fields:{end:String(now+86400000)},utcOffsetMinutes:480}});
  assert.equal(reply.code,'OK');
  assert.equal(x.configured().find(row=>row.id===reply.entityId)?.title,'提交出生登记材料');
  assert.equal(x.app.ownerLifeEngine().presets.some(p=>p.presetId==='LS-249'),false);
});


test('PLUS v02 · 首批恰好 20 项，草稿按来源隔离，不触发生命引擎写入',()=>{
  assert.equal(PLUS_V02_BATCH1.length,20);assert.equal(new Set(PLUS_V02_BATCH1).size,20);
  assert.ok(PLUS_V02_BATCH1.every(id=>MY_LIFE_SAMPLES.some(s=>s.presetId===id)));
  const x=fixture(), original=x.snapshot(), start=emptyMyLife();
  const draft={title:'床单',roomId:'life',fields:{gap:'21',mode:'anchor',anchor:String(now-86400000)}};
  const a=myLifeWriteSetupDraft(start,'LS-157|life',draft), b=myLifeWriteSetupDraft(a,'LS-157|work',{...draft,title:'另一份草稿'});
  assert.equal(myLifeSavedSetups(b).length,2);assert.equal(myLifeSavedSetups(myLifeWriteSetupDraft(b,'LS-157|work',undefined))[0].label,'床单');
  assert.equal(plusLegacyRequest('LS-157',draft,now).intervalDays,21);assert.deepEqual(x.snapshot(),original);
});

test('PLUS v02 batch two resolves 20 distinct, real scenes rather than substitutions',()=>{
  assert.equal(PLUS_V02_BATCH2.length,20);
  assert.equal(new Set([...PLUS_V02_BATCH1,...PLUS_V02_BATCH2]).size,40);
  const ids=['plant','trial','review','collect','repair','wish','hobby','feedback','lease','restore','season','waiting','deadline','gameevent','clean','location','writing','mood','delivery','birthday'];
  assert.deepEqual(ids.map(id=>myLifeSample(id).presetId),PLUS_V02_BATCH2);
  const draft={title:'批二',roomId:'life',fields:{cadence:'0'}};
  assert.equal(myLifeSavedSetups(myLifeWriteSetupDraft(emptyMyLife(),'LS-039|life',draft)).length,1);
});

test('PLUS v02 batch three resolves the final 20, and the 60 catalog adapters are distinct',()=>{
  const ids=['med','feeding','catbath','handoff','bill','mortgage','split','subs','free','conflict','focus','movebreak','moving','exitjob','sale','rotation','timebrief','daily','privatehabit','fan'];
  assert.deepEqual(ids.map(id=>myLifeSample(id).presetId),PLUS_V02_BATCH3.map(p=>p.id));
  assert.equal(new Set([...PLUS_V02_BATCH1,...PLUS_V02_BATCH2,...PLUS_V02_BATCH3.map(p=>p.id)]).size,60);
});
