import { scene471AllowedSources } from '../entry/src/main/ets/model/SceneRecords471Sources.ts';
// Only the proof-checked desktop owner route calls this adapter. Never serialize
// an owner snapshot, EngineState, LifeReply or arbitrary client-supplied command.
import { randomUUID } from 'node:crypto';
import { SCENES_471 } from '../entry/src/main/ets/model/Scene471Catalog.ts';
import { scene471PresetId, scene471Matches, scene471Definition, scene471AliasesCoverPreset, scene471DiscoveryMatches, scene471DisplayName, searchScene471Cards } from '../entry/src/main/ets/model/Scene471Routing.ts';
import { LIFE_PRESETS, lifePreset, searchLifePresets } from '../entry/src/main/ets/model/LifePresets.ts';
import { enginePreset } from '../entry/src/main/ets/model/EnginePresetCatalog.ts';
import { enginePresetView, enginePresetTitle } from '../entry/src/main/ets/model/EnginePresetView.ts';
import { canConnectRoom } from '../entry/src/main/ets/model/ChatDrawers.ts';
import { HistoryAccess } from '../entry/src/main/ets/model/History.ts';
import { inspectionObjectGroup } from '../entry/src/main/ets/model/LifeInspection.ts';
import { b3ReportAllows } from '../entry/src/main/ets/model/PlusBatch3Application.ts';
import { scene471Pausable } from '../entry/src/main/ets/model/Scene471Lifecycle.ts';
import { plusDefaultTravelItems } from '../entry/src/main/ets/model/PlusTravelPlan.ts';
import { plusStoragePlaces, plusStoragePath } from '../entry/src/main/ets/model/PlusCadence.ts';
import { legacySetup, legacyInstall, legacyDetail, legacyAction } from './scene-legacy-web.mjs';

const byId=new Map(SCENES_471.map(s=>[s.id,s]));
const system=s=>s?.kind==='system' || /^LS-(42[4-9]|43[0-2])$/.test(s?.canonical);
const systemIds=new Set(SCENES_471.filter(system).map(scene471PresetId));
const systemPreset=id=>systemIds.has(id);
const classicIds=new Set(LIFE_PRESETS.filter(p=>!p.id.startsWith('scene-')&&!systemPreset(p.id)).map(p=>p.id));
const pick=({id,title})=>({id,label:title});
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(v,keys)=>object(v)&&Object.keys(v).every(k=>keys.includes(k));
const invalid={code:'INVALID_ARGUMENT'}, missing={code:'NOT_FOUND'}, conflict={code:'CONFLICT'};
function entry(id,maintenance){
  if(typeof id!=='string')return;
  const scene=byId.get(id);
  if(scene&&system(scene)===maintenance)return {id,name:scene471DisplayName(scene),category:scene.category,presetId:scene471PresetId(scene),scene};
  if(!maintenance&&id.startsWith('existing:')&&classicIds.has(id.slice(9))){const p=lifePreset(id.slice(9));return {id,name:p.title,category:'已有预设 · '+p.category,presetId:p.id};}
}
function ctx(app,now){
  const b=app.ownerView(), e=app.ownerLifeEngine(), d=app.ownerDelegations();
  return {app,b,e,d,now,access:new HistoryAccess(b,now),rooms:b.rooms.filter(r=>canConnectRoom(b,r.id)).map(pick)};
}
function describeInstance(c,p,r,maintenance){
  const id=(p??r)?.id;
  if(!p&&!r)return;
  const {presetId,sourceSceneId}=p??r, roomId=p?.roomId??r.roomId??r.definition.roomId;
  if(systemPreset(presetId)!==maintenance||!canConnectRoom(c.b,roomId))return;
  const source=byId.get(sourceSceneId), scene=source&&scene471Matches(source,presetId)?source:SCENES_471.find(s=>s.id===s.canonical&&scene471Matches(s,presetId));
  if(!scene&&!classicIds.has(presetId))return;
  return {p,r,id,roomId,presetId,entryId:scene?.id??'existing:'+presetId,title:p?enginePresetTitle(c.e,p):r.definition.title};
}
function instance(c,id,maintenance){return describeInstance(c,c.e.presets?.find(p=>p.id===id),c.d.rules.find(r=>r.id===id&&r.presetId),maintenance);}
function instances(c,maintenance){return [...(c.e.presets??[]).map(p=>describeInstance(c,p,null,maintenance)),...c.d.rules.filter(r=>r.presetId).map(r=>describeInstance(c,null,r,maintenance))].filter(Boolean).reverse();}
const summary=i=>({id:i.id,title:i.title,entryId:i.entryId,roomId:i.roomId});
function optionsFor(f,c,roomId,scope,presetId){
  const {b,e,now}=c;
  const scene=scene471Definition(presetId);
  if(scene&&f.key==='sources'&&f.kind==='presetLinks')return scene471AllowedSources(b,e,{id:scope,roomId},scene,now).map(p=>({id:p.id,label:enginePresetTitle(e,p)}));
  if(scene&&f.key==='retire'&&f.kind==='presetLinks')return (e.presets??[]).filter(p=>p.id!==scope&&p.roomId===roomId&&scene471Pausable(e,p)).map(p=>({id:p.id,label:enginePresetTitle(e,p)}));
  switch(f.kind){
    case 'room':{const access=new HistoryAccess(b,now);return c.rooms.filter(r=>access.allowed('room:'+r.id)&&!b.mail?.prefs.recallExcludedRooms.includes(r.id));}
    case 'drawer':return b.drawers.filter(d=>!d.archived).map(pick);
    case 'task':return b.tasks.map(pick);
    case 'dreams':return (b.want?.dreams??[]).map(pick);
    case 'objects':case 'objectOne':return e.subjects.filter(s=>s.group===inspectionObjectGroup&&!s.archived).map(pick);
    case 'places':return plusStoragePlaces(e,scope).map(s=>({id:s.id,label:plusStoragePath(e,s.id)}));
    case 'roomNote':{const access=new HistoryAccess(b,now);return b.notes.filter(n=>n.room===roomId&&n.kind==='text'&&access.noteAllowed(n)&&!b.mail?.recallExcluded.includes(n.id)).slice(-30).reverse().map(n=>({id:n.id,label:n.text.slice(0,48)}));}
    case 'policies':return e.policies.flatMap(policy=>{
      if(policy.roomId!==roomId||policy.enabled===false||policy.kind==='session_start'||policy.importance==='essential')return [];
      const owner=e.presets?.find(p=>policy.id.startsWith(p.id+':'));
      const muteOnly=presetId.startsWith('scene-');
      if(owner&&(systemPreset(owner.presetId)||muteOnly&&!scene471Pausable(e,owner)))return [];
      return (muteOnly?['mute']:['mute','handoff']).map((effect,i)=>({id:policy.id+'/'+effect,label:policy.title+(i?' · 交接':' · 静默')}));
    });
    case 'presetLink':case 'presetLinks':return (e.presets??[]).filter(p=>p.id!==scope&&!systemPreset(p.presetId)&&b3ReportAllows(b,e,{...p,presetId:p.presetId.replace(/^scene-/,'')},roomId,now)&&(f.kind==='presetLinks'||p.presetId==='LS-299')).map(p=>({id:p.id,label:enginePresetTitle(e,p)}));
    default:return f.options?.filter(o=>!e.presets?.some(p=>p.id===o.id&&systemPreset(p.presetId))).map(({id,label})=>({id,label}));
  }
}
function fieldsFor(schema,c,roomId,scope,presetId){return schema.map(f=>({key:f.key,label:f.label,kind:f.kind,optional:f.optional,initial:f.initial??(f.kind==='travelItems'?JSON.stringify(plusDefaultTravelItems()):undefined),dayRange:f.dayRange,options:optionsFor(f,c,roomId,scope,presetId)}));}
const many=new Set(['multiChoice','dreams','objects','policies','presetLinks']);
function validFields(fields,schema){
  if(!only(fields,schema.map(f=>f.key)))return false;
  return schema.every(f=>{const v=fields[f.key]??'';if(typeof v!=='string'||v.length>=4096)return false;
    if(!v.trim())return f.optional===true;
    return !f.options||(many.has(f.kind)?v.split(','):[v]).every(k=>f.options.some(o=>o.id===k));});
}
function schemaOf(item){const engine=enginePreset(item.presetId);if(engine)return {summary:engine.summary,schema:engine.setup,engine:true};
  const p=lifePreset(item.presetId);if(p&&p.kind!=='engine')return {summary:p.summary,schema:legacySetup(p),engine:false};}
// Only interpret relationship types emitted by a freshly built shared view. No generic
// page dispatcher, raw note reader, or conversion of native paths to browser URLs.
function linkedRoom(c,room){return c.access.allowed('room:'+room)&&!c.b.mail?.prefs.recallExcludedRooms.includes(room);}
function rowNavigation(c,i,r){
  if(!linkedRoom(c,i.roomId))return;
  if(r.page==='presetSetup'){
    const parts=r.sourceId?.split('|');if(parts?.length!==3)return;
    const [preset,room,id]=parts,item=entry(id,systemPreset(i.presetId));
    if(room===i.roomId&&item?.scene&&item.presetId===preset&&schemaOf(item))return {kind:'setup',id,room};
  }else if(r.page==='presetEngine'){
    const target=instance(c,r.sourceId,systemPreset(i.presetId));
    if(target?.p&&target.id!==i.id&&b3ReportAllows(c.b,c.e,target.p,i.roomId,c.now))return {kind:'instance',id:target.id};
  }else if(!r.page&&r.noteId){
    const n=c.access.notes.get(r.noteId);
    if(n?.room===i.roomId&&c.access.noteAllowed(n)&&!c.b.mail?.recallExcluded.includes(n.id))return {kind:'original',id:n.id};
  }
}
function detail(c,i){
  const view=i.p?enginePresetView(c.b,c.e,i.id,c.now,cmd=>cmd.op==='query_life_engine'?c.app.runOwner(cmd):{code:'FORBIDDEN'},true,c.d):legacyDetail(i.r,c.d.occurrences.filter(o=>o.ruleId===i.id));
  if(!view)return;
  const action=a=>({id:a.id,label:a.label,targetId:a.targetId,revision:i.p?.revision??a.revision,fields:fieldsFor(a.fields,c,i.roomId,i.id,i.presetId)});
  const rows=[...view.rows];
  // These initial IDs are the shared adapter's *currently authorized selection*, not
  // its list of selectable candidates, nor the possibly stale persisted config.
  const sourceField=view.actions.find(a=>a.id==='d471Sources')?.fields.find(f=>f.key==='sources'&&f.kind==='multiChoice');
  for(const id of sourceField?.initial?.split(',').filter(Boolean)??[]){
    const p=c.e.presets?.find(p=>p.id===id);
    if(p)rows.push({label:enginePresetTitle(c.e,p),detail:'已授权来源',page:'presetEngine',sourceId:id,actions:[]});
  }
  return {id:i.id,entryId:i.entryId,presetId:i.presetId,title:view.title,status:view.status,headline:view.headline,lines:view.lines,tiles:view.tiles?.map(({label,detail})=>({label,detail})),
    actions:[...(i.p?.presetId==='LS-128'&&view.drawerId?[action({id:'startClassicCheckpoint',label:'继续创作计时',fields:[]})]:[]),...view.actions.map(action)],rows:rows.flatMap(r=>{
      const navigation=rowNavigation(c,i,r);
      if(!navigation&&(r.noteId||r.page==='presetSetup'||r.page==='presetEngine'))return [];
      return [{label:r.label,detail:r.detail,actions:r.actions.map(action),navigation}];
    })};
}
export function sceneRequest(app,now,maintenance,method,route,params,input){
  const get=method==='GET';
  const c=ctx(app,now);
  // Re-resolve the entire chain on reads AND mutations (revocation after rendering).
  // The normal independent catalog workflow still needs its own approved owner tab.
  const via=params.getAll('via');
  if(via.length||route==='original'){
    if(!via.length||via.length>8||new Set(via).size!==via.length)return missing;
    const kind={setup:'setup',install:'setup',detail:'instance',act:'instance',original:'original'}[route];
    if(!kind)return missing;
    const target=get?params.get(kind==='setup'?'entry':'id'):kind==='setup'?input?.entryId:input?.id;
    for(const [index,parent] of via.entries()){
      const i=instance(c,parent,maintenance);if(!i)return missing;
      const next=via[index+1],want=next?'instance':kind,id=next??target;
      const link=detail(c,i)?.rows.find(r=>r.navigation?.kind===want&&r.navigation.id===id)?.navigation;
      if(!link||(want==='setup'&&link.room!==(get?params.get('room'):input?.roomId)))return missing;
    }
    if(route==='original'&&get){const n=c.access.notes.get(target);return {code:'OK',original:{text:n.text,at:n.at}};}
  }
  if(get&&route==='catalog'){
    const q=params.get('q')??'';if(q.length>200)return invalid;
    const cards=searchScene471Cards(q).filter(s=>system(s)===maintenance);
    const scenes=cards.map(({id,name,category})=>({id,name,category}));
    const existing=maintenance?[]:searchLifePresets(q)
      .filter(p=>classicIds.has(p.id)&&(!q.trim()||!scene471AliasesCoverPreset(cards,p.id)))
      .map(p=>({id:'existing:'+p.id,name:p.title,category:p.category}));
    return {code:'OK',scenes,existing,instances:instances(c,maintenance).map(summary)};
  }
  if(get&&route==='detail'){const i=instance(c,params.get('id'),maintenance), view=i&&detail(c,i);return view?{code:'OK',view}:missing;}
  if(get&&route==='setup'||method==='POST'&&route==='install'){
    if(!get&&!only(input,['entryId','roomId','title','fields','utcOffsetMinutes','installId']))return invalid;
    const item=entry(get?params.get('entry'):input.entryId,maintenance);if(!item)return missing;
    const setup=schemaOf(item);if(!setup)return missing;
    const roomId=get?(params.get('room')??c.rooms[0]?.id):input.roomId;
    if(!c.rooms.some(r=>r.id===roomId))return missing;
    const fields=fieldsFor(setup.schema,c,roomId,'',item.presetId);
    if(get)return {code:'OK',id:item.id,name:item.name,presetId:item.presetId,roomId,rooms:via.length?c.rooms.filter(r=>r.id===roomId):c.rooms,summary:setup.summary,fields,
      instances:via.length?[]:instances(c,maintenance).filter(i=>i.roomId===roomId&&(item.scene?scene471DiscoveryMatches(item.scene,i.presetId):item.presetId===i.presetId)).map(summary)};
    if(typeof input.title!=='string'||!input.title.trim()||input.title.length>110||!validFields(input.fields,fields))return invalid;
    const sourceSceneId=item.scene?.id;
    const cmd=setup.engine?{op:'install_engine_preset',enginePreset:{id:input.installId??randomUUID(),presetId:item.presetId,sourceSceneId,roomId,title:input.title,fields:input.fields,utcOffsetMinutes:input.utcOffsetMinutes}}:
      legacyInstall(item.presetId,input.title,roomId,input.fields,now,sourceSceneId);
    if(!cmd)return invalid;
    const reply=app.runOwner(cmd);if(reply.code!=='OK')return {code:reply.code};
    const id=setup.engine?reply.entityId:app.ownerDelegations().occurrences.find(o=>o.id===reply.entityId)?.ruleId??reply.entityId;
    return {code:'OK',id,changed:reply.changed};
  }
  if(method==='POST'&&route==='act'){
    if(!only(input,['id','action','targetId','revision','fields','utcOffsetMinutes'])||!Number.isSafeInteger(input.revision))return invalid;
    const i=instance(c,input.id,maintenance);if(!i)return missing;
    const view=detail(c,i);if(!view)return missing;
    const a=[...view.actions,...view.rows.flatMap(r=>r.actions)].find(a=>a.id===input.action&&a.targetId===input.targetId);
    if(!a||input.revision!==a.revision)return conflict;
    if(!validFields(input.fields,a.fields))return invalid;
    if(a.id==='startClassicCheckpoint'&&i.p?.presetId==='LS-128'){
      const owned=enginePresetView(c.b,c.e,i.id,c.now,cmd=>cmd.op==='query_life_engine'?c.app.runOwner(cmd):{code:'FORBIDDEN'});
      if(!owned?.drawerId)return conflict;
      const reply=app.runOwner({op:'start_session',roomId:i.roomId,drawerId:owned.drawerId,title:view.title.slice(0,80)});
      return {code:reply.code,changed:reply.changed,id:i.id};
    }
    const cmd=i.p?{op:'act_on_engine_preset',enginePreset:{id:i.id,action:a.id,target:a.targetId,revision:a.revision,fields:input.fields,
      ...(a.id==='gameDue'?{utcOffsetMinutes:input.utcOffsetMinutes}:{})}}:legacyAction(i.r,a,input.fields,now);
    if(!cmd)return invalid;const reply=app.runOwner(cmd);return {code:reply.code,changed:reply.changed,id:i.id};
  }
  return missing;
}
