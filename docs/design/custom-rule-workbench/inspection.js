'use strict';
// Prototype-only object registry. Object facts come from records, never the run or UI draft.
const Inspection=(()=>{
 const kinds={text:'文字',date:'日期',number:'数值',choice:'选项'};
 const numeric=v=>typeof v==='string'&&/^-?\d{1,9}(\.\d{1,6})?$/.test(v)&&Number.isFinite(Number(v));
 const key=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{1,63}$/.test(v)&&!['constructor','prototype'].includes(v);
 const idSet=(v,max)=>Array.isArray(v)&&v.length<=max&&v.every(key)&&new Set(v).size===v.length;
 const title=(value,max=80)=>typeof value==='string'&&value.trim().length>0&&value.trim().length<=max;
 const seed=()=>({version:1,fields:[
  {id:'location',name:'存放位置',kind:'text'},
  {id:'condition',name:'物品状态',kind:'choice',choices:['完好','需处理','未找到']},
  {id:'best-before',name:'标注有效期',kind:'date'},
  {id:'remaining',name:'剩余量',kind:'number',unit:'份',min:0},
  {id:'disposition',name:'处理决定',kind:'choice',choices:['保留','优先使用','丢弃']},
 ],objects:[
  {id:'sample-lens-a',name:'定焦镜头',group:'摄影器材',identity:'滤镜口径 49 mm',rev:0},
  {id:'sample-lens-b',name:'定焦镜头',group:'摄影器材',identity:'滤镜口径 58 mm',rev:0},
  {id:'sample-yogurt-a',name:'原味酸奶',group:'食品批次',identity:'批次 A12',rev:0},
  {id:'sample-yogurt-b',name:'原味酸奶',group:'食品批次',identity:'批次 B07',rev:0},
 ],runs:[],records:[]});
 const find=(list,id)=>list.find(x=>x.id===id);
 const records=(db,id)=>db.records.filter(r=>r.objectId===id);
 const latest=(db,id)=>{
  const history=records(db,id);return {values:history.reduce((out,r)=>Object.assign(out,r.values),{}),last:history.at(-1),archived:history.some(r=>r.action==='archive')};
 };
 const currentRev=(db,o)=>o.rev+records(db,o.id).length;
 const signature=cfg=>JSON.stringify([cfg.name.trim(),cfg.subjectIds,cfg.fieldIds]);
 const runStatus=(db,run)=>{
  if(run.closed)return 'closed';
  return run.rows.every(row=>db.records.some(r=>r.runId===run.id&&r.objectId===row.id))?'done':'open';
 };
 const latestRun=(db,ruleId)=>db.runs.findLast(r=>r.ruleId===ruleId);
 const canVerify=(db,ruleId,cfg)=>db.runs.some(r=>r.ruleId===ruleId&&r.signature===signature(cfg)&&runStatus(db,r)==='done');
 const fail=message=>{throw new Error(message);};
 function object(db,id){return find(db.objects,id)??fail('这个对象不在本机对象库。');}
 function runOf(db,id){return find(db.runs,id)??fail('找不到这轮核实。');}
 function saveObject(db,{id,rev,name,group,identity}){
  if(!key(id)||!title(name)||!title(group,40)||typeof identity!=='string'||identity.trim().length>80)fail('填写对象名称和分组；分组最多 40 字，辨识信息最多 80 字。');
  const next={id,name:name.trim(),group:group.trim(),identity:identity.trim(),rev:0};
  const pos=db.objects.findIndex(x=>x.id===id);
  if(rev===null){if(pos>=0)fail('对象标识已存在。');db.objects.push(next);return true;}
  const old=object(db,id);
  if(latest(db,id).archived||currentRev(db,old)!==rev)fail('对象已变更或归档，请关闭后重新打开。');
  if(old.name===next.name&&old.group===next.group&&old.identity===next.identity)return false;
  next.rev=old.rev+1;db.objects[pos]=next;return true;
 }
 function saveField(db,{id,name,kind,unit,min,max,choices}){
  if(!key(id)||find(db.fields,id)||!title(name,40)||!Object.hasOwn(kinds,kind))fail('字段名称或类型无效。');
  if(db.fields.some(f=>f.name===name.trim()))fail('对象字段不能同名。');
  const field={id,name:name.trim(),kind};
  if(kind==='number'){
   if(!title(unit,20))fail('数值字段需要填写单位（最多 20 字）。');field.unit=unit.trim();
   if(min){if(!numeric(min))fail('最小值无效。');field.min=Number(min);}
   if(max){if(!numeric(max))fail('最大值无效。');field.max=Number(max);}
   if(field.min!==undefined&&field.max!==undefined&&field.min>field.max)fail('最大值不能小于最小值。');
  }
  if(kind==='choice'){
   if(!Array.isArray(choices)||choices.length<2||choices.length>10||!choices.every(c=>title(c,40))||new Set(choices.map(c=>c.trim())).size!==choices.length)fail('填写 2–10 个不重复的选项（各最多 40 字）。');
   field.choices=choices.map(c=>c.trim());
  }
  db.fields.push(field);return true;
 }
 function start(db,{id,ruleId,cfg,at}){
  if(!key(id)||find(db.runs,id)||!title(cfg.name)||!idSet(cfg.subjectIds,40)||!cfg.subjectIds.length||!idSet(cfg.fieldIds,8)||!cfg.fieldIds.length)fail('请配置有效的对象与核实字段。');
  if(db.runs.some(r=>r.ruleId===ruleId&&runStatus(db,r)==='open'))fail('先处理或结束当前这轮。');
  if(!cfg.fieldIds.every(id=>find(db.fields,id)))fail('部分字段不在本机对象库，不能开始。');
  const objects=cfg.subjectIds.map(id=>object(db,id));
  const rows=objects.filter(o=>!latest(db,o.id).archived).map(o=>({id:o.id,rev:currentRev(db,o)}));
  if(!rows.length)fail('没有仍可核实的对象。');
  db.runs.push({id,ruleId,name:cfg.name.trim(),at,signature:signature(cfg),fieldIds:[...cfg.fieldIds],rows});return true;
 }
 function rebase(db,runId,id,seenRev){
  const run=runOf(db,runId), row=find(run.rows,id), o=object(db,id);
  if(!row||runStatus(db,run)!=='open'||db.records.some(r=>r.runId===runId&&r.objectId===id))fail('本项已经处理或关闭。');
  if(latest(db,id).archived||currentRev(db,o)!==seenRev)fail('对象已再次变化，请重新查看。');
  row.rev=seenRev;return true;
 }
 function close(db,runId){
  const run=runOf(db,runId);if(runStatus(db,run)!=='open')fail('本轮已经结束。');run.closed=true;return true;
 }
 function confirm(db,{runId,objectId,rev,action,values,at}){
  const run=runOf(db,runId), row=find(run.rows,objectId);
  if(!row||!['confirm','archive'].includes(action))fail('这轮核实不包含此操作或对象。');
  if(db.records.some(r=>r.runId===runId&&r.objectId===objectId))fail('本项已确认，不会重复记录。');
  if(runStatus(db,run)!=='open')fail('本轮已结束。');
  const o=object(db,objectId);
  if(latest(db,objectId).archived)fail('对象已归档，不能再写入。');
  if(row.rev!==rev||currentRev(db,o)!==rev)fail('对象已变化。请按当前状态重开本项，旧草稿不会写入。');
  const data={};
  if(action==='confirm'){
   for(const fieldId of run.fieldIds){
    const f=find(db.fields,fieldId), value=values[fieldId]?.trim();
    if(!f||!title(value,160)||f.kind==='date'&&!Rules.validDate(value)||
      f.kind==='number'&&(!numeric(value)||f.min!==undefined&&Number(value)<f.min||f.max!==undefined&&Number(value)>f.max)||
      f.kind==='choice'&&!f.choices.includes(value))fail(`填写有效的「${f?.name??'对象字段'}」。`);
    data[fieldId]=value;
   }
  }
  db.records.push({id:`${runId}:${objectId}`,runId,objectId,at,action,values:data});return true;
 }
 return {kinds,key,idSet,seed,find,records,latest,currentRev,signature,runStatus,latestRun,canVerify,saveObject,saveField,start,rebase,close,confirm};
})();
