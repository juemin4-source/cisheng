'use strict';
const InspectionUI=(()=>{
 const I=Inspection, KEY='this-life-inspection-v1';
 const id=prefix=>`${prefix}-${Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('')}`;
 const time=()=>new Date().toISOString();
 const at=t=>new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai'}).format(new Date(t));
 const button=(label,cmd,ref='',classes='mini',attrs='')=>`<button type="button" data-inspect="${cmd}" data-ref="${esc(ref)}" class="${classes}" ${attrs}>${label}</button>`;
 const objLabel=o=>o?o.name:'本机缺少对象';
 const desc=o=>o?[o.group,o.identity||o.id].join(' · '):'请重新选择本机对象';
 const errorText='样本对象库不可用；不会覆盖之前的记录。';
 let db=I.seed(), available=true, visibleGroup='', visibleCase='', active='', dialogState='list';
 function read(){
  const data=localStorage.getItem(KEY);if(data===null)return I.seed();
  const store=JSON.parse(data);
  if(store?.version!==1||!['fields','objects','runs','records'].every(k=>Array.isArray(store[k])))throw Error(errorText);
  return store;
 }
 function sync(){try{db=read();available=true;}catch{available=false;}}
 async function write(change){
  if(!navigator.locks)throw Error('当前浏览器不支持安全写入样本库；请用 Chrome 或 Edge 重开。');
  await navigator.locks.request(KEY,()=>{
   const store=read();if(change(store))localStorage.setItem(KEY,JSON.stringify(store));db=store;available=true;
  });
 }
 function cfg(rule){return {name:rule.name,subjectIds:rule.trigger.subjectIds,fieldIds:rule.trigger.fieldIds};}
 function issues(rule){
  if(!available)return [errorText];
  if(rule.trigger.subjectIds.some(k=>!I.find(db.objects,k))||rule.trigger.fieldIds.some(k=>!I.find(db.fields,k)))return ['部分引用不在本机对象库，请先重新选择。'];
  return [];
 }
 function verify(rule){sync();return available&&I.canVerify(db,current,cfg(rule));}
 function config(){
  if(visibleCase!==current){visibleCase=current;visibleGroup='';active='';}
  const t=d.trigger, groups=[...new Set(db.objects.map(o=>o.group))].sort();
  const objects=db.objects.filter(o=>!visibleGroup||o.group===visibleGroup||t.subjectIds.includes(o.id)).filter(o=>!I.latest(db,o.id).archived||t.subjectIds.includes(o.id));
  const missing=t.subjectIds.filter(k=>!I.find(db.objects,k)).map(k=>({id:k}));
  const missingFields=t.fieldIds.filter(k=>!I.find(db.fields,k)).map(k=>({id:k,name:`本机缺少字段：${k}`}));
  const item=(code,name,sub,checked)=>`<label class="check inspect-choice"><input type="checkbox" data-inspect-pick="${code}" value="${esc(name.id)}" ${checked?'checked':''}><span>${esc(name.label)}${sub?`<small>${esc(sub)}</small>`:''}</span></label>`;
  return `<p class="hint">选的是对象本身，不是名字。分组只用来缩小选择范围；后加对象不会自动进已保存的规则。</p>${button('打开样本对象库','library')}<div class="inspect-selection"><div><label class="field">筛选对象分组<select id="inspect-group"><option value="">全部分组</option>${groups.map(g=>`<option value="${esc(g)}" ${g===visibleGroup?'selected':''}>${esc(g)}</option>`).join('')}</select></label><fieldset><legend>引用对象（最多 40 项）</legend>${[...objects,...missing].map(o=>item('subjectIds',{id:o.id,label:objLabel(o.name?o:null)},o.name?desc(o)+(I.latest(db,o.id).archived?' · 已归档':''):o.id,t.subjectIds.includes(o.id))).join('')||'<p class="hint">本分组还没有可核实对象。</p>'}</fieldset></div><fieldset><legend>每一项核实哪些字段（最多 8 项）</legend>${[...db.fields,...missingFields].map(f=>item('fieldIds',{id:f.id,label:f.name},f.unit||'',t.fieldIds.includes(f.id))).join('')}</fieldset></div>`;
 }
 function runRows(run){
  return run.rows.map(row=>{
   const o=I.find(db.objects,row.id), result=db.records.find(r=>r.runId===run.id&&r.objectId===row.id);
   const state=I.latest(db,row.id), archived=!o||state.archived, stale=o&&I.currentRev(db,o)!==row.rev;
   const [badge,status]=result?[result.action==='archive'?'已归档':'已核实','success']:run.closed?['未处理 · 本轮结束','']:archived?['对象已归档或不可用','warm']:stale?['对象已变更','warm']:['待核实',''];
   const options=result||run.closed||archived?'':stale?button('按当前状态重开本项','rebase',row.id):button('填写本项','fill',row.id);
   return `<li class="edit inspect-run-row" data-object="${esc(row.id)}"><div class="between"><div><b>${esc(objLabel(o))}</b><br><small class="hint">${esc(desc(o))}</small></div><span class="badge ${status}">${badge}</span></div><div class="actions">${options}${o?button('查看原对象','detail',row.id):''}</div>${active===row.id&&!result&&!run.closed&&!archived&&!stale?entryForm(run,row,state):''}</li>`;
  }).join('');
 }
 function valueField(f,value){
  const content=f.kind==='choice'?`<select name="${f.id}"><option value="">请选择</option>${f.choices.map(x=>`<option value="${esc(x)}" ${value===x?'selected':''}>${esc(x)}</option>`).join('')}</select>`:
   `<input name="${f.id}" type="${f.kind==='date'?'date':f.kind==='number'?'number':'text'}" ${f.kind==='number'?`step="any" ${f.min===undefined?'':`min="${f.min}"`} ${f.max===undefined?'':`max="${f.max}"`}`:'maxlength="160"'} value="${esc(value)}">`;
  return `<label class="field">${esc(f.name)}${f.unit?'（'+esc(f.unit)+'）':''}${content}</label>`;
 }
 function entryForm(run,row,state){
  return `<div class="inspect-entry" data-entry="${esc(row.id)}" data-run="${esc(run.id)}" data-rev="${row.rev}"><p class="hint">原对象有记录的字段已预填；确认前不会写入。填不上的可暂缓，再回到待核实清单。</p>${grid(...run.fieldIds.map(k=>valueField(I.find(db.fields,k),state.values[k]??'')))}<div class="actions">${button('确认并记回原对象','confirm',row.id,'primary')}${button('暂缓，不记录','defer',row.id)}${button('归档这个对象…','archive',row.id)}</div></div>`;
 }
 function runner(){
  const place=$('inspection-run');if(!place)return;
  const run=I.latestRun(db,current), isOpen=run&&I.runStatus(db,run)==='open';
  const draft=d.kind==='inspect'?Rules.snapshot(d):null;
  const jump=$('work').querySelector('[data-i=inspection-run]');if(jump)jump.hidden=!draft&&!isOpen;
  if(!draft&&!isOpen){place.innerHTML='';return;}
  const saved=ledger[current]?.rule, pending=draft&&(!saved||JSON.stringify(saved)!==JSON.stringify(draft));
  let body='';
  if(isOpen||draft&&run){
   const done=db.records.filter(r=>r.runId===run.id).length;
   body+=`<div class="between"><b>${esc(run.name)} · ${done} / ${run.rows.length} 项已记录</b><small class="hint">${at(run.at)}${run.closed?' · 已提前结束':isOpen?' · 进行中':' · 本轮全部核实'}</small></div><ul class="inspect-rows">${runRows(run)}</ul>`;
  }
  if(!available)body=`<p class="warning">${errorText}</p>`;
  else if(isOpen)body+=button('结束本轮…','close-run');
  else if(pending)body+='<p class="hint">保存当前配置后才能开始核实。</p>';
  else if(saved?.kind==='inspect'){
   const problems=issues(saved), omitted=saved.trigger.subjectIds.filter(k=>I.latest(db,k).archived).length;
   if(problems.length)body+=`<p class="warning">${esc(problems[0])}</p>`;
   else body+=`<p class="hint">${omitted?`会明确排除 ${omitted} 个已归档对象。`:'本轮只处理已选的对象，可逐项确认。'}</p>`+
    button(run?'开始新一轮':'开始这一轮','start','','primary',omitted===saved.trigger.subjectIds.length?'disabled':'');
  }
  place.innerHTML=panel('逐项核实',body+'<p class="message" id="inspection-message" role="status"></p>','只写入此浏览器的样本库。不触碰《此生》数据，也不会发通知。');
 }
 function history(r){
  const run=I.find(db.runs,r.runId);
  return `<li class="edit"><b>${r.action==='archive'?'归档对象':'核实确认'}</b> <time datetime="${esc(r.at)}">${at(r.at)}</time><p class="hint">来源：${esc(run?.name||'核实规则')}${run&&run.ruleId!=='scratch'?'（'+esc(run.ruleId)+'）':''} · <code>${esc(r.runId)}</code></p>${Object.entries(r.values).map(([k,v])=>`<div class="result-row"><span>${esc(I.find(db.fields,k)?.name||k)}</span><span>${esc(v)}</span></div>`).join('')}</li>`;
 }
 function dialog(body,heading){
  const panel=$('object-dialog');panel.innerHTML=`<div class="between dialog-head"><h2 id="objects-heading" tabindex="-1">${esc(heading)}</h2>${button('关闭','dismiss')}</div><div class="dialog-body">${body}<p id="object-message" class="message" role="status"></p></div>`;
  if(!panel.open)panel.showModal();
  panel.scrollTop=0;$('objects-heading').focus({preventScroll:true});
 }
 function library(){
  sync();dialogState='list';
  dialog(`<p class="hint">内置四个示例对象；也可以创建自己的测试样本。试配清单只导出规则和验收文字，不导出这里的对象或核实记录。请勿录入敏感数据。</p>`+
   (available?box(button('＋ 新建样本对象','add-object','','primary'),button('＋ 定义对象字段','add-field'))+`<ul class="inspect-rows">${db.objects.map(o=>{
    const {archived,last}=I.latest(db,o.id);return `<li class="edit between"><div><b>${esc(o.name)}</b><p class="hint">${esc(desc(o))} · ${archived?'已归档':last?`最近核实 ${at(last.at)}`:'从未核实'}</p></div>${button('查看对象','detail',o.id)}</li>`;
   }).join('')}</ul>`:`<p class="warning">${errorText}</p>`),'样本对象库');
 }
 function detail(o){
  const state=I.latest(db,o.id);dialogState='detail';
  dialog(`<p class="hint">${esc(desc(o))} · ${state.archived?'已归档，可查历史':'使用中'}</p><p class="hint">对象 ID：<code>${esc(o.id)}</code></p>`+
   box(button('返回对象库','library'),...(!state.archived?[button('编辑对象资料','edit-object',o.id)]:[]))+
   `<h3>当前事实</h3>${Object.entries(state.values).map(([k,v])=>`<div class="result-row"><span>${esc(I.find(db.fields,k)?.name||k)}</span><span>${esc(v)}</span></div>`).join('')||'<p class="hint">还没有核实结果。</p>'}`+
   `<h3>核实历史</h3><ul class="inspect-rows">${I.records(db,o.id).reverse().map(history).join('')||'<li class="hint">还没有历史记录。</li>'}</ul>`,o.name);
 }
 function editObject(o){
  dialogState='object';const edit=o??{name:'',group:'',identity:''};
  dialog(`<div id="object-form" data-rev="${o?I.currentRev(db,o):''}">${grid(input(edit,'name','对象名称','text','','obj'),input(edit,'group','分组','text','','obj'),input(edit,'identity','辨识信息（选填）','text','','obj','wide'))}<p class="hint">改名、换分组或改辨识信息都不会改变 ID 或清除核实记录。</p>`+
   box(button('保存对象','save-object',o?.id||'','primary'),button('取消',o?'detail':'library',o?.id||''))+'</div>',o?'编辑对象资料':'新建样本对象');
 }
 function editField(){
  dialogState='field';
  dialog(grid(input({name:''},'name','字段名称','text','','obj'),select({kind:'text'},'kind','字段类型',I.kinds,'obj'),
   `<div id="field-unit" class="wide" hidden>${input({unit:''},'unit','数值单位','text','','obj')}${grid(input({min:''},'min','最小值（选填）','number','step="any"','obj'),input({max:''},'max','最大值（选填）','number','step="any"','obj'))}</div><div id="field-choices" hidden>${input({choices:''},'choices','选项（用逗号或顿号分隔）','text','','obj')}</div>`)+
   `<p class="hint">定义一次，就能用于多条核实规则。字段类型和含义保存后固定，避免旧记录被重新解释。</p>${box(button('保存字段','save-field','','primary'),button('取消','library'))}`,'定义对象字段');
 }
 const text=k=>$('object-dialog').querySelector(`[data-obj="${k}"]`).value;
 async function click(el){
  const cmd=el.dataset.inspect, ref=el.dataset.ref, ruleId=current;
  let where='inspection-message';
  try{
   if(cmd==='library'){library();return;}
   if(cmd==='dismiss'){$('object-dialog').close();return;}
   if(cmd==='detail'||cmd==='edit-object'){sync();const o=I.find(db.objects,ref);if(o)(cmd==='detail'?detail:editObject)(o);return;}
   if(cmd==='add-object'){editObject();return;}
   if(cmd==='add-field'){editField();return;}
   if(cmd==='save-object'||cmd==='save-field'){
    where='object-message';const newId=ref||id(cmd==='save-object'?'obj':'field');
    const values=cmd==='save-object'?{id:newId,rev:ref?Number($('object-form').dataset.rev):null,name:text('name'),group:text('group'),identity:text('identity')}:
     {id:newId,name:text('name'),kind:text('kind'),unit:text('unit'),min:text('min'),max:text('max'),choices:Rules.choices(text('choices'))};
    await write(store=>(cmd==='save-object'?I.saveObject:I.saveField)(store,values));
    if(cmd==='save-object')detail(I.find(db.objects,newId));else library();return;
   }
   const run=I.latestRun(db,ruleId), o=I.find(db.objects,ref);
   if(cmd==='fill'||cmd==='defer'){active=cmd==='fill'?ref:'';runner();if(cmd==='fill')$('inspection-run').querySelector('[data-entry] input,[data-entry] select')?.focus();else $('inspection-run').querySelector(`[data-inspect="fill"][data-ref="${ref}"]`)?.focus({preventScroll:true});return;}
   el.disabled=true;
   if(cmd==='start'){
    const saved=ledger[ruleId]?.rule;
    if(d.kind!=='inspect'||saved?.kind!=='inspect'||JSON.stringify(saved)!==JSON.stringify(Rules.snapshot(d)))throw Error('请先保存当前配置。');
    await write(store=>I.start(store,{id:id('run'),ruleId,cfg:cfg(saved),at:time()}));
   }
   if(cmd==='close-run'){
    if(!window.confirm('结束本轮？已确认的记录保留，待核实项不会写入。'))return;
    await write(store=>I.close(store,run.id));
   }
   if(cmd==='rebase'){
    const seenRev=I.currentRev(db,o);
    await write(store=>I.rebase(store,run.id,ref,seenRev));
   }
   if(cmd==='confirm'||cmd==='archive'){
    const form=el.closest('[data-entry]');
    if(cmd==='archive'&&!window.confirm(`归档「${objLabel(o)}」？历史会保留，本项未确认的字段不会写入。`))return;
    const values=Object.fromEntries(Array.from(form.querySelectorAll('[name]'),x=>[x.name,x.value]));
    await write(store=>I.confirm(store,{runId:form.dataset.run,objectId:ref,rev:Number(form.dataset.rev),action:cmd,values,at:time()}));
   }
   if(current!==ruleId)return;
   active=cmd==='rebase'?ref:'';
   if(d.kind==='inspect')refreshConfig();
   runner();
   if(active)$('inspection-run').querySelector('[data-entry] input,[data-entry] select')?.focus({preventScroll:true});
   else if(ref)$('inspection-run').querySelector(`[data-object="${ref}"] [data-inspect="detail"]`)?.focus({preventScroll:true});
   else $('inspection-run').querySelector('[data-inspect]')?.focus({preventScroll:true});
   if(cmd==='confirm'||cmd==='archive')msg(cmd==='confirm'?'已记回原对象，可打开对象查看。':'已归档，历史仍可查。',where);
  }catch(err){
   msg(err?.message||'操作没有保存。',where,true);
   if(['confirm','archive'].includes(cmd))$(where)?.scrollIntoView({block:'nearest'});
  }
  finally{if(el.isConnected)el.disabled=false;}
 }
 function refreshConfig(){const timing=$('timing');if(timing&&d.kind==='inspect')timing.innerHTML=config();}
 function previewIfInspect(){if(d.kind==='inspect'&&$('preview'))preview();}
 function refreshRound(){
  if(active&&$('inspection-run')?.querySelector('[data-entry]'))return;
  runner();
 }
 function init(){
  sync();
  document.addEventListener('click',e=>{const el=e.target.closest('[data-inspect]');if(el)void click(el);});
  document.addEventListener('change',e=>{
   const el=e.target;
   if(el.id==='inspect-group'){visibleGroup=el.value;refreshConfig();$('inspect-group').focus({preventScroll:true});return;}
   if(el.dataset.obj==='kind'&&dialogState==='field'){$('field-unit').hidden=el.value!=='number';$('field-choices').hidden=el.value!=='choice';return;}
   const key=el.dataset.inspectPick;if(!key||d.kind!=='inspect')return;
   const list=d.trigger[key];
   if(el.checked&&!list.includes(el.value)){
    if(list.length===(key==='subjectIds'?40:8)){el.checked=false;msg('已达到选择数量上限。','inspection-message',true);return;}
    list.push(el.value);
   }else if(!el.checked)d.trigger[key]=list.filter(x=>x!==el.value);
   preview();runner();
  });
  $('object-dialog').addEventListener('close',()=>{sync();refreshConfig();previewIfInspect();refreshRound();});
  window.addEventListener('storage',e=>{if(e.key!==KEY)return;sync();refreshConfig();previewIfInspect();refreshRound();});
 }
 return {init,config,runner,issues,verify};
})();
