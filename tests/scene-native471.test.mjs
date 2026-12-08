import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { LifeApplication } from '../entry/src/main/ets/model/LifeApplication.ts';
import { freshBook } from '../entry/src/main/ets/model/Journal.ts';
import { storedLife } from '../entry/src/main/ets/model/LifeContracts.ts';
import { enginePresetView } from '../entry/src/main/ets/model/EnginePresetView.ts';
import { SCENES_471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471DiscoveryCard, scene471DiscoveryId, scene471PresetId } from '../entry/src/main/ets/model/Scene471Routing.ts';
import { lifePreset } from '../entry/src/main/ets/model/LifePresets.ts';
import { enginePreset } from '../entry/src/main/ets/model/EnginePresetCatalog.ts';
import { emptyMyLife, myLifeConfigured, myLifeWriteSetupDraft } from '../entry/src/main/ets/model/MyLifeGuide.ts';

// The projection has no ArkUI decorators. Run the actual .ets functions in Node without a build or a device.
const component = new URL('../entry/src/main/ets/components/', import.meta.url);
const source = file => readFileSync(new URL(file,component),'utf8');
const js = stripTypeScriptTypes(source('SceneNativeData.ets')).replace(/from '(\.\.\/model\/[^']+)'/g,(_,path)=>`from '${new URL(path+'.ts',component).href}'`);
const {SCENE_DISCOVERY_ACTIONS,SCENE_DISCOVERY_LIFE,sceneDiscoveryTitle,sceneDiscoveryResults,sceneNativeResults,sceneNativeSearchOriginals,sceneNativeCategories,sceneNativeInstances,sceneNativeInitialRoom,sceneNativeScene,sceneNativeMaintenance,sceneNativeSetup,sceneNativeSavedSetups,sceneNativeInitialFields,sceneNativeSlotsReady} = await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const scene = id => {const s=sceneNativeScene(id);assert.ok(s,id);return s;};
const catalog=source('SceneNative471.ets'),index=source('../pages/Index.ets'),form=source('EnginePresets.ets'),old=source('PlusLegacySetup.ets');

test('471 原始编号可追溯，别名只占一个入口，9 项内部维护独立',()=>{
  const rows = scope=>sceneNativeResults(scope,'','');
  const publicRows=rows('all'),internal=rows('system');
  assert.equal(publicRows.length,444);assert.deepEqual(internal.map(s=>s.id),Array.from({length:9},(_,i)=>'LS-'+(424+i)));
  assert.deepEqual(new Set([...rows('tool'),...rows('service')]),new Set(publicRows));
  assert.equal(rows('tool').length+rows('service').length,publicRows.length);
  assert.deepEqual(new Set([...internal,...publicRows]),new Set(SCENES_471.map(scene471DiscoveryCard)));
  for(const s of SCENES_471){
    const scope=s.kind==='system'?'system':s.tool?'tool':'service';
    const card=scene471DiscoveryCard(s);
    assert.ok(sceneNativeCategories(scope).includes(card.category));
    assert.deepEqual(sceneNativeResults(scope,s.id,card.category).map(row=>row.id),[card.id],s.id);
    assert.equal(sceneNativeMaintenance(scene471PresetId(s)),s.kind==='system');
    if(s.kind==='system')for(const userScope of ['all','service','tool'])assert.equal(sceneNativeResults(userScope,s.name,'').length,0);
    assert.ok(lifePreset(scene471PresetId(s)),s.id);
  }
});

test('我的生活两种找法各自覆盖全部公开场景，计数准确且组内搜索不越界',()=>{
  const publicIds=sceneNativeResults('all','','').map(s=>s.id).sort();
  for(const groups of [SCENE_DISCOVERY_ACTIONS,SCENE_DISCOVERY_LIFE]){
    const visited=[];
    for(const g of groups){
      const rows=sceneDiscoveryResults(g.id,'');
      assert.ok(rows.length>0);assert.equal(sceneDiscoveryTitle(g.id),g.title);
      for(const name of g.examples.split('、'))assert.ok(rows.some(s=>s.name===name),g.id+': '+name);
      for(const s of rows){
        assert.ok(sceneDiscoveryResults(g.id,s.id).includes(s),g.id+': '+s.id);
        assert.notEqual(s.kind,'system');visited.push(s.id);
      }
    }
    assert.deepEqual(visited.sort(),publicIds);
  }
  for(const [id,action,life] of [['LS-026','action-clean','life-self'],['LS-157','action-clean','life-home'],['LS-461','action-clean','life-care']]){
    assert.ok(sceneDiscoveryResults(action,id).includes(scene(id)));
    assert.ok(sceneDiscoveryResults(life,id).includes(scene(id)));
  }
  assert.deepEqual(sceneDiscoveryResults('life-home','洗梳子'),[]);
  assert.deepEqual(sceneDiscoveryResults('life-home','换床单').map(s=>s.id),['LS-157']);
  assert.deepEqual(sceneDiscoveryResults('unknown',''),[]);
});

test('按事情找的是具体事项，不是执行机制：家务、缴费、买东西各自聚在一起',()=>{
  const rows=id=>sceneDiscoveryResults('action-'+id,'');
  for(const [group,ids] of [
    ['clean',['LS-026','LS-157','LS-225','LS-461']], // 洗护、倒垃圾和轮流打扫
    ['paperwork',['LS-095','LS-316','LS-341','LS-354']], // 退款、房租、续费、护照
    ['supplies',['LS-071','LS-249','LS-279']], // 取快递、猫粮和借还
    ['repair',['LS-299','LS-385']], ['out',['LS-108','LS-114','LS-415']]
  ]){
    for(const id of ids)assert.ok(rows(group).includes(scene(id)),group+': '+id);
    assert.ok(new Set(ids.map(id=>scene(id).kind)).size>1,group);
  }
  for(const g of SCENE_DISCOVERY_ACTIONS)for(const s of sceneDiscoveryResults(g.id,'')){
    assert.ok(sceneDiscoveryResults(g.id,s.canonical).includes(scene(s.canonical)),s.id);
  }
});

test('场景目录直接展示全部结果：标题无数量、列表不暴露场景编号',()=>{
  assert.ok(sceneDiscoveryResults('action-clean','').length>24);
  assert.match(catalog,/ForEach\(\$\$\.rows,/);
  assert.match(catalog,/LifeLine\(\{label:s\.name,detail:s\.category,/);
  assert.doesNotMatch(catalog,/scene-more|再看 |rows\.slice|LS-编号|rows\.length\)\+' 项'/);
  assert.doesNotMatch(source('MyLife.ets'),/group\.count|g\.count/);
});

test('我的生活混合搜索不会把场景卡旁边再放一份原有预设',()=>{
  assert.deepEqual(sceneNativeResults('all','换床单','').map(r=>r.id),['LS-157']);
  assert.ok(!sceneNativeSearchOriginals('换床单').some(s=>s.id==='bed'));
  assert.ok(sceneNativeSearchOriginals('游戏限时').some(s=>s.id==='gameevent'));
});

test('我的生活首页暂时移除两块分组，仍可搜索并进入生活工具和委托目录',()=>{
  const home=source('MyLife.ets');
  assert.doesNotMatch(home,/按事情寻找|按生活寻找|SCENE_DISCOVERY_ACTIONS|SCENE_DISCOVERY_LIFE/);
  assert.match(home,/SceneNativeCatalog\(\{scope:'all',searchOnly:true/);
  for(const scope of ['tool','service'])assert.ok(home.includes(`this.open('myLifeAll','${scope}')`));
});

test('洗衣服直接进新建，已有事项不拦路；表单末尾可换保存的聊天',()=>{
  const book=freshBook(),s=scene('LS-166');
  assert.equal(sceneNativeInitialRoom(book,''),'life');
  assert.equal(sceneNativeInitialRoom(book,'work'),'work');
  assert.equal(sceneNativeInitialRoom(book,'daily'),'life');
  assert.equal(sceneNativeInitialRoom({...book,rooms:[]},''),'');
  assert.equal(sceneNativeSetup(s,sceneNativeInitialRoom(book,'')),'LS-166|life|LS-166');
  const choose=index.slice(index.indexOf('private chooseScene='),index.indexOf('private hasSceneInstances='));
  assert.match(choose,/this\.open\('presetSetup',sceneNativeSetup\(s,room\)\)/);
  assert.doesNotMatch(choose,/configuredRows|sceneNativeInstances|'sceneInstances'/);
  assert.match(choose,/if\(system\)\{this\.open\('sceneMaintenanceInstances'/);
  const setup=form.slice(form.indexOf('@Builder plusForm()'),form.indexOf('@Builder quickRecordForm()'));
  assert.match(setup,/kind==='system'\)LifeHint[\s\S]+else if.*PlusSetupRoute[\s\S]+controlId:'engine-preset-confirm'/);
  assert.match(form,/roomId:this\.plusMode\?this\.destination:this\.roomId/);
  assert.match(form,/controlId:'scene-view-existing'/);
});

test('目录来源、执行机制、旧实例详情分离；同一个聊天有一个或多个实例都不代选',()=>{
  const alias=scene('LS-441'),a=sceneNativeSetup(alias,'work');
  assert.equal(a,scene471PresetId(alias)+'|work|LS-441');assert.notEqual(a,sceneNativeSetup(scene('LS-249'),'work'));
  for(const id of ['LS-096','LS-157','LS-416']){
    const s=scene(id),newId=scene471PresetId(s);assert.notEqual(newId,id);
    const rows=[{id:'old',roomId:'work',presetId:id,page:id==='LS-157'?'presetCase':'presetEngine',active:false},
      {id:'new',roomId:'work',presetId:newId,page:'presetEngine',active:true},{id:'other',roomId:'life',presetId:newId,page:'presetEngine',active:true}];
    assert.deepEqual(sceneNativeInstances(s,'work',rows),rows.slice(0,2));assert.deepEqual(sceneNativeInstances(s,'life',rows),[rows[2]]);
    assert.deepEqual(sceneNativeInstances(s,'',rows),[]);
  }
  assert.match(catalog,/action:\(\)=>this\.open\(r\.page,r\.id\)/);assert.match(catalog,/scene-new-instance/);
  assert.match(form,/sourceSceneId:this\.sourceSceneId\|\|undefined/);assert.match(old,/input\.sourceSceneId=this\.sourceSceneId/);
  assert.match(source('LifePresets.ets'),/input\.sourceSceneId=this\.sourceSceneId/);
});

test('目录草稿按来源和聊天隔离，历史两段式草稿仍可继续',()=>{
  const alias=scene('LS-441'),keys=[sceneNativeSetup(alias,'work'),sceneNativeSetup(scene('LS-249'),'work'),sceneNativeSetup(alias,'life'),'LS-249|work'];
  let guide=emptyMyLife();for(const key of keys)guide=myLifeWriteSetupDraft(guide,key,{title:key,roomId:key.split('|')[1],fields:{}});
  guide=myLifeWriteSetupDraft(guide,sceneNativeSetup(scene('LS-424'),'work'),{title:'维护',roomId:'work',fields:{}});
  assert.deepEqual(new Set(sceneNativeSavedSetups(guide,'work').map(r=>r.routeId)),new Set([keys[0],keys[1],keys[3]]));
  assert.deepEqual(sceneNativeSavedSetups(guide,'life').map(r=>r.routeId),[keys[2]]);
  guide=myLifeWriteSetupDraft(guide,keys[0],{title:'改到生活聊天',roomId:'life',fields:{}});
  assert.ok(sceneNativeSavedSetups(guide,'life').some(r=>r.routeId===keys[0]));
  assert.ok(!sceneNativeSavedSetups(guide,'work').some(r=>r.routeId===keys[0]));
});

test('用药和喂食时段必须来自明确输入；空白、新增未选时刻、重复时刻均不能提交',()=>{
  for(const id of ['LS-030','LS-239']){
    const schema=enginePreset(id).setup,start=sceneNativeInitialFields(schema,id,undefined);
    assert.deepEqual(JSON.parse(scene(id).defaultsJson).times,[]); assert.deepEqual(JSON.parse(start.slots),[]);
    const slot={id:'1',name:id==='LS-239'?'手填餐次':'',days:'07:25'};
    const ready=slots=>sceneNativeSlotsReady(schema,id,{slots:JSON.stringify(slots)});
    assert.equal(ready([]),false);assert.equal(ready([{...slot,days:''}]),false);
    assert.equal(ready([slot,{...slot,id:'2'}]),false);assert.equal(ready([slot]),true);
    if(id==='LS-239')assert.equal(ready([{...slot,name:''}]),false);
    const saved={slots:JSON.stringify([slot])};assert.equal(sceneNativeInitialFields(schema,id,saved).slots,saved.slots);
  }
  assert.match(form,/this\.planResize\(k,'',false,time\?'':'0'/);assert.match(form,/inactive:!this\.slotsReady\(\)/);
  assert.match(form,/if\(!this\.slotsReady\(\)\).*?return;/);assert.match(form,/sceneNativeInitialFields\(this\.schema,this\.plusId,this\.initialFields\)/);
});

test('库存初始口径为未开封：不猜数量和阈值，不覆盖旧口径或实际为零的旧盘点',()=>{
  const id='LS-249',schema=enginePreset(id).setup,initial=sceneNativeInitialFields(schema,id,undefined),proto=JSON.parse(scene(id).defaultsJson);
  assert.equal(initial.scope,proto.basis);assert.equal(initial.scope,'sealed');assert.equal(initial.grams,'');assert.equal(initial.threshold,'');
  const implicit=sceneNativeInitialFields(schema,id,{threshold:'2'});assert.equal(implicit.scope,undefined);assert.equal(implicit.stockUnit,undefined);
  const saved={grams:'0',threshold:'2',scope:'all',stockUnit:'盒'};
  for(const [k,v] of Object.entries(saved))assert.equal(sceneNativeInitialFields(schema,id,saved)[k],v);
});

test('三个目录共用筛选、保留原有预设，维护仅从本机设置进入；详情以动态 action/target/revision 提交',()=>{
  assert.match(index,/myLifeAll'\|\|this\.route\.page==='presetLibrary'\|\|this\.route\.page==='sceneMaintenance'\) SceneNativeCatalog/);
  assert.match(source('MyLife.ets'),/SceneNativeCatalog\(\{scope:'all',searchOnly:true/);assert.match(catalog,/MY_LIFE_SAMPLES/);
  assert.match(source('NativeSettings.ets'),/this\.open\('sceneMaintenance', ''\)/);assert.match(index,/this\.route\.page!=='settingsData'\|\|!this\.application/);
  assert.match(form,/schema:this\.currentAction\.fields/);assert.match(form,/revision:this\.editRevision,action:this\.currentAction\.id,target:this\.currentAction\.targetId,fields:fields/);
  assert.doesNotMatch(catalog,/\bWeb\(|https?:\/\/|\bdispatch\(/);
});


test('通过 LifeApplication 创建同聊天的两个别名实例，重开后从动态动作回访到指定原件',()=>{
  const now=Date.UTC(2026,11,8,3);let raw=storedLife(freshBook()),n=0;
  const repo={load:()=>structuredClone(raw),save:next=>{raw=structuredClone(next);}},rt={now:()=>now,id:()=>`row-${++n}`,roll:()=>.25};
  let app=new LifeApplication(repo,rt);const run=cmd=>app.runOwner(cmd);
  for(const [id,sourceSceneId,roomId] of [['one','LS-249','life'],['two','LS-441','life'],['elsewhere','LS-441','work']]){
    const s=scene(sourceSceneId),presetId=scene471PresetId(s),fields=sceneNativeInitialFields(enginePreset(presetId).setup,presetId,undefined);
    assert.equal(fields.basis,'sealed');assert.ok(!fields.qty&&!fields.threshold);fields.threshold='2';
    assert.equal(run({op:'install_engine_preset',enginePreset:{id,sourceSceneId,presetId,roomId,title:id,fields}}).code,'OK');
  }
  app=new LifeApplication(repo,rt);const engine=()=>app.ownerLifeEngine();
  const rows=myLifeConfigured(app.ownerView(),app.ownerDelegations(),engine(),now);
  const match=sceneNativeInstances(scene('LS-441'),'life',rows);assert.deepEqual(new Set(match.map(r=>r.id)),new Set(['one','two']));
  const row=match.find(r=>r.id==='two');assert.equal(row.page,'presetEngine');
  const view=()=>enginePresetView(app.ownerView(),engine(),row.id,now,run),current=()=>engine().presets.find(p=>p.id===row.id);
  assert.equal(current().sourceSceneId,'LS-441');const action=view().actions.find(a=>a.id==='d471Set');
  assert.deepEqual(action.fields.map(f=>f.key),['amount']);const oldRevision=current().revision;
  const cmd={op:'act_on_engine_preset',enginePreset:{id:row.id,action:action.id,target:action.targetId,revision:oldRevision,fields:{amount:'3'}}};
  assert.equal(run(cmd).code,'OK');assert.equal(run(cmd).code,'CONFLICT');assert.equal(current().revision,oldRevision+1);
  assert.ok(engine().presets.filter(p=>p.id!=='two').every(p=>p.revision===0));
});

test('LS-369 smoke 的表单和事实契约：自选单位录入，冷读可看到同一条带时间的事实',()=>{
  const s=scene('LS-369'),presetId=scene471PresetId(s),now=Date.UTC(2026,11,8,3),instance='smoke-disk';
  let raw=storedLife(freshBook()),n=0;const repo={load:()=>structuredClone(raw),save:v=>{raw=structuredClone(v);}};
  const rt={now:()=>now,id:()=>`f-${++n}`,roll:()=>.5};let app=new LifeApplication(repo,rt);const run=c=>app.runOwner(c);
  const view=()=>enginePresetView(app.ownerView(),app.ownerLifeEngine(),instance,now,run);
  const fields=sceneNativeInitialFields(enginePreset(presetId).setup,presetId);assert.equal(fields.unit,'GB');fields.unit='GiB';
  assert.equal(run({op:'install_engine_preset',enginePreset:{id:instance,roomId:'life',presetId,sourceSceneId:s.id,title:'DiskSmoke',fields,utcOffsetMinutes:0}}).code,'OK');
  assert.ok(view().lines.includes('尚无实际记录'));
  const record=view().actions.find(a=>a.id==='d471Record'),input=sceneNativeInitialFields(record.fields,'');input.value='23.75';
  assert.equal(run({op:'act_on_engine_preset',enginePreset:{id:instance,revision:0,action:record.id,fields:input}}).code,'OK');
  const fact=view().rows[0];assert.equal(fact.label,'23.75 GiB');assert.match(fact.detail,/2026-12-08 03:00/);
  app=new LifeApplication(repo,rt);
  const rows=sceneNativeInstances(s,'life',myLifeConfigured(app.ownerView(),app.ownerDelegations(),app.ownerLifeEngine(),now));
  assert.deepEqual(rows.map(r=>[r.id,r.title]),[[instance,'DiskSmoke']]);assert.ok(view().lines.includes('已记录 1 条'));assert.deepEqual(view().rows,[fact]);
});

test('模拟器脚本必须在独立包中通过目录操作，重启后按实例核对同一条事实',()=>{
  const script=file=>readFileSync(new URL('../scripts/'+file,import.meta.url),'utf8');
  const ps=script('smoke.ps1'),py=script('emulator_smoke.py'),guard=script('assert-smoke-emulator.ps1');
  assert.match(guard,/127.*Get-NetTCPConnection[\s\S]*Get-Process/s);assert.match(guard,/not a recognized emulator/);
  assert.match(ps,/Assert-SceneTarget\s*\$output = & \$hdc -t \$Target install/);assert.match(ps,/journal\.smoke' \+ \[DateTime\]/);
  assert.match(py,/assert-smoke-emulator\.ps1/);const scenario=py.slice(py.indexOf("if args.scenario == 'Scene471':",py.indexOf("if __name__==")),py.indexOf("if args.scenario == 'RoundedSurfaces':"));
  for(const marker of ['life-preset-library-open','life-preset-search','plus-engine-title','engine-preset-field-unit','d471Record','engine-preset-field-value','relaunch(); open_catalog_scene()','scene-view-existing','tap_reveal(title)','reveal(fact)'])assert.ok(scenario.includes(marker),marker);
  assert.doesNotMatch(scenario,/runOwner|install_engine_preset|act_on_engine_preset|setTime/);
});

// Exercise the same asynchronous reader as the ArkUI card, replacing only the OS query and render callback.
test('LS-429：允许、拒绝和查询失败分别显示；重试、离开和回前台不会串入旧结果',async()=>{
  const card=source('SceneNativeNotificationPermission.ets');
  const readerCode=card.slice(card.indexOf('export class SceneNativePermissionRead'),card.indexOf('@Component'));
  const {SceneNativePermissionRead}=await import('data:text/javascript;base64,'+Buffer.from(stripTypeScriptTypes(readerCode)).toString('base64'));
  const labels=[],read=new SceneNativePermissionRead(),display=v=>labels.push(v);
  await read.refresh(async()=>true,display);assert.match(labels.at(-1),/此设备已允许/);
  await read.refresh(async()=>false,display);assert.match(labels.at(-1),/此设备未允许/);
  await read.refresh(async()=>{throw new Error('OS unavailable');},display);assert.match(labels.at(-1),/无法查询此设备/);
  let finish;const slow=()=>new Promise(resolve=>{finish=resolve;});
  const old=read.refresh(slow,display);await read.refresh(async()=>false,display);const fresh=labels.slice();
  finish(true);await old;assert.deepEqual(labels,fresh);
  const leaving=read.refresh(slow,display);read.invalidate();const beforeLeave=labels.slice();finish(true);await leaving;assert.deepEqual(labels,beforeLeave);
  assert.match(card,/@StorageProp\('lifeAppForeground'\) @Watch\('refreshPermission'\)/);
  assert.match(card,/aboutToDisappear\(\).*?reader\.invalidate\(\)/);
  assert.match(card,/this\.reader\.refresh\(\(\)=>notificationManager\.isNotificationEnabled\(\)/);
  assert.deepEqual([...card.matchAll(/notificationManager\.(\w+)/g)].map(m=>m[1]),['isNotificationEnabled']);
  assert.doesNotMatch(card,/LifeApplication|LifeDispatch|runOwner|dispatch\(|AppStorage\.set|@StorageLink|requestEnableNotification|publishReminder|openNotificationSettings/);
  assert.match(form,/showsDevicePermission\(\):boolean \{return this\.instance\(\)\?\.presetId==='scene-LS-429';\}/);
  assert.match(form,/if\(this\.showsDevicePermission\(\)\)SceneNativeNotificationPermission\(\{instanceId:this\.instanceId\}\)\s*else if\(\$\$\.data\.headline\)/);
  assert.match(form,/this\.showsDevicePermission\(\)\?\$\$\.data\.lines\.filter\(.*?!line\.startsWith\('手帐通知偏好：'\)\):\$\$\.data\.lines/);
});
