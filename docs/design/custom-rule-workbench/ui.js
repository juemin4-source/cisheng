'use strict';
const $=id=>document.getElementById(id), catalog=JSON.parse($('catalog').textContent);
const lookup=new Map(catalog.map(c=>[c.id,c]));
const batchById=new Map(Object.entries(JSON.parse($('campaign-batches').textContent)).flatMap(([batch,ids])=>ids.map(id=>[id,batch])));
const KEY='this-life-custom-rule-workbench-v2', OLD_KEY='this-life-custom-rule-workbench-v1';
const labels={todo:'未试配',configured:'已配置待验',verified:'试配通过',gap:'缺能力',system:'系统维护'};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const get=(o,k)=>k.split('.').reduce((x,p)=>x[p],o);
function set(o,k,v){const path=k.split('.');const key=path.pop();path.reduce((x,p)=>x[p],o)[key]=v;}
const btn=(label,act,cls='',i='',attrs='')=>`<button type="button" data-act="${act}" data-i="${i}" class="${cls}" ${attrs}>${label}</button>`;
const panel=(title,content,hint='')=>`<section class="panel"><h3>${title}</h3>${hint?`<p class="hint">${hint}</p>`:''}${content}</section>`;
const grid=(...parts)=>`<div class="fields">${parts.join('')}</div>`;
const box=(...parts)=>`<div class="actions">${parts.join('')}</div>`;
const opts=(...parts)=>`<div class="group">${parts.join('')}</div>`;
function input(o,k,text,type='text',attrs='',src='key',classes=''){
 return `<label class="field ${classes}">${text}<input data-${src}="${k}" type="${type}" value="${esc(get(o,k))}" ${type==='text'?'maxlength="80"':''} ${attrs}></label>`;
}
function select(o,k,text,options,src='key'){
 const entries=Array.isArray(options)?options:Object.entries(options);
 return `<label class="field">${text}<select data-${src}="${k}">${entries.map(([v,l])=>`<option value="${esc(v)}"${String(get(o,k))===String(v)?' selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
}
const check=(k,t,v,ct='check')=>`<label class="check"><input type="checkbox" data-${ct}="${k}"${v?' checked':''}>${t}</label>`;
const remove=(label,act,i)=>btn('移除',act,'mini remove',i,`aria-label="移除${label} ${i+1}"`);
const row=(name,body,end='')=>`<div class="edit"><div class="between"><span class="hint">${name}</span>${end}</div>${body}</div>`;
function msg(text,where='rule-message',error=false){const n=$(where);if(n){n.textContent=text;n.classList.toggle('error',error);}}
function stage(c){if(c.system)return 'system';return ledger[c.id]?.result==='verified'?'verified':ledger[c.id]?.result==='gap'?'gap':ledger[c.id]?.rule?'configured':'todo';}
function sanitize(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('清单内容无效。');
 const cleaned={};
 for(const [id,r] of Object.entries(raw)){
  if(!lookup.has(id)&&id!=='scratch'||lookup.get(id)?.system||!r||typeof r!=='object'||!['configured','verified','gap'].includes(r.result))throw Error('场景状态无效：'+id);
  const row={result:r.result};
  if(r.rule)row.rule=Rules.snapshot(Rules.fromJSON(r.rule));
  if(r.rehearsal)row.rehearsal=Rules.cleanSample(r.rehearsal);
  if(r.result!=='gap'&&!row.rule)throw Error('缺少已保存的规则：'+id);
  if(typeof r.evidence==='string'&&r.evidence.length<=500)row.evidence=r.evidence;
  if(r.result!=='configured'&&!row.evidence?.trim())throw Error('缺少验收或缺口说明：'+id);
  cleaned[id]=row;
 }
 return cleaned;
}
const seed=sanitize(JSON.parse($('initial-trials').textContent));
const difference=(ledger,base)=>Object.fromEntries(Object.entries(ledger).filter(([id,r])=>JSON.stringify(r)!==JSON.stringify(base[id])));
let ledger={...seed};
try{
 const stored=localStorage.getItem(KEY);
 if(stored!==null)Object.assign(ledger,sanitize(JSON.parse(stored)));
 else{
  const before=localStorage.getItem(OLD_KEY);
  if(before!==null){
   const previousSeed=sanitize(JSON.parse($('previous-trials').textContent));
   Object.assign(ledger,difference(sanitize(JSON.parse(before)),previousSeed));
  }
 }
}catch{$('storage-note').textContent=' 本机数据不可用，已使用内置试配清单。';}
const drafts=new Map();
const compactWorkspace=matchMedia('(max-width: 760px)');
const workspace=document.querySelector('.workspace');
let directoryY=0;
function showWorkspace(view){workspace.dataset.view=view;}
function openDirectory(){
 if(!compactWorkspace.matches){$('search').focus();return;}
 showWorkspace('directory');
 window.scrollTo(0,directoryY);
 const selected=$('queue').querySelector('[aria-current="true"]');
 const rect=selected?.getBoundingClientRect();
 const anchor=rect&&rect.top>=0&&rect.bottom<=window.innerHeight?selected:$('directory-title');
 anchor.focus({preventScroll:true});
}
function revealSection(id){
 const section=$(id);
 const heading=section?.querySelector('h3')??section;
 if(!section||!heading)return;
 heading.setAttribute('tabindex','-1');
 heading.focus({preventScroll:true});
 section.scrollIntoView({block:'start'});
}
let idx=0, current='', d=Rules.blank(), s=Rules.sample(), q='', filter='all', batch='all', storage=true;
const normalize=s=>s.toLowerCase().replace(/[-\s–—]/g,'');
const listSize=20;
function directory(reset=false){
 if(reset)idx=0;
 const queueY=reset?0:$('queue').scrollTop;
 const scope=batch==='all'?catalog:catalog.filter(c=>batchById.get(c.id)===batch);
 const scoped=scope.filter(c=>(filter==='all'||stage(c)===filter)&&(!q||normalize([c.id,c.title,c.mechanism,c.domain,c.baselines].join(' ')).includes(q)));
 idx=Math.max(0,Math.min(idx,Math.ceil(scoped.length/listSize)-1));
 const counts=Object.fromEntries(Object.keys(labels).map(k=>[k,0]));for(const c of scope)counts[stage(c)]++;
 $('rail-total').textContent=`共 ${scope.length} 条`;
 $('stats').innerHTML=Object.entries(counts).map(([k,n])=>`<span>${labels[k]} <b data-stat="${k}">${n}</b></span>`).join('');
 $('queue-count').textContent=`匹配 ${scoped.length} 条 · 当前第 ${scoped.length?idx+1:0} / ${Math.ceil(scoped.length/listSize)} 页`;
 $('queue').innerHTML=scoped.slice(idx*listSize,(idx+1)*listSize).map(c=>`<button type="button" data-open="${c.id}" aria-current="${current===c.id}"><span class="q-title">${c.id} · ${esc(c.title)}</span><span class="q-state"><span>${esc(c.mechanism)}</span><span>${labels[stage(c)]}</span></span></button>`).join('') || '<p class="hint">没有匹配的场景。</p>';
 $('pager').innerHTML=btn('上一页','page-prev','mini','',idx===0?'disabled':'')+btn('下一页','page-next','mini','',(idx+1)*listSize>=scoped.length?'disabled':'');
 $('queue').scrollTop=queueY;
}
function persist(){
 try{localStorage.setItem(KEY,JSON.stringify(difference(ledger,seed)));storage=true;}
 catch{storage=false;}
 if(!storage)$('storage-note').textContent=' 当前浏览器不能写本地存储，关页前请导出清单。';
 return storage;
}
function open(id,user=false){
 if(current)drafts.set(current,{d,s});
 current=id;
 const draft=drafts.get(id);d=draft?.d??(ledger[id]?.rule?Rules.fromJSON(ledger[id].rule):Rules.blank());s=draft?.s??Rules.cleanSample(ledger[id]?.rehearsal);
 render();directory();
 if(user){
  if(compactWorkspace.matches&&workspace.dataset.view==='directory')directoryY=window.scrollY;
  showWorkspace('editor');
  const title=$('case-title');title.focus({preventScroll:true});
  if(compactWorkspace.matches||title.getBoundingClientRect().top<0)$('work').scrollIntoView({block:'start'});
 }
}
function render(){
 const c=lookup.get(current);
 const context=c?`<span class="code">${c.id}</span> <span class="badge">${esc(c.domain)}</span>${batchById.has(c.id)?` <span class="code">第 ${batchById.get(c.id)} 批</span>`:''}<h2 id="case-title" tabindex="-1">${esc(c.title)}</h2><details><summary>查看 Excel 原场景</summary><p>主要机制：${esc(c.mechanism)} · 类比 ${esc(c.baselines||'无')}</p><p>所需数据：${esc(c.needs)}</p><p>回应示例：${esc(c.response)}</p></details>`:`<span class="code">不绑定 LS 编号</span><h2 id="case-title" tabindex="-1">从空白建一条规则</h2><p class="hint">这里的规则只保存到离线试配，不会真的发提醒。</p>`;
 const localNav=`<nav class="case-nav" aria-label="当前规则导航">${btn('‹ 场景台账','back','case-jump mini')}${c?.system?'':btn('编辑','jump','mini','editor')+btn('预览','jump','mini','preview')+btn('逐项核实','jump','mini','inspection-run','hidden')+btn('试配结果','jump','mini','verification')}</nav>`;
 $('work').innerHTML= `<section class="case">${context}</section>`+localNav+(c?.system?panel('由系统维护',`<p>这是助手自身的核查，不给用户创建一条生活规则，也不计为「试配通过」。</p><p class="hint">${esc(c.response)}</p>`):`<div class="columns"><div id="editor" class="stack"></div><div id="projection" class="stack" aria-label="规则预览"><div id="preview" class="stack"></div><div id="simulation"></div></div></div><div id="inspection-run"></div><div id="verification"></div>`);
 if(!c?.system){editor();simulation();preview();InspectionUI.runner();review();}
}
function splitTiming(){
 const t=d.trigger, k=(key,text,type)=>input(d,'trigger.'+key,text,type);
 const slots=(key,label,group,items,isOverride=false)=>`<div class="slot-list">${items.map((_,i)=>`<div class="slot-edit">${k(`${key}.${i}`,`${label} · 时段 ${i+1}`,'time')}${!isOverride||items.length>1?btn('移除',isOverride?'override-slot-remove':'day-slot-remove','mini remove',`${group}:${i}`,`aria-label="移除${label}时段 ${i+1}"`):''}</div>`).join('')}${btn(items.length?'＋ 添加时段':'＋ 设定时段',isOverride?'override-slot-add':'day-slot-add','mini',group,`aria-label="给${label}添加时段"${items.length>=Rules.maxList?' disabled':''}`)}</div>`;
 return `<h4>每周常规时段</h4><p class="hint">未安排的星期不提醒。每一天可以分别设一个或多个时段。</p>`+
 [1,2,3,4,5,6,0].map(i=>{
  const name='周'+Rules.weekdays[i];
  return row(`${name}${t.daySlots[i].length?'':' · 不提醒'}`,slots(`daySlots.${i}`,name,i,t.daySlots[i]));
 }).join('')+`<h4>临时调整 · 仅影响指定日期</h4><p class="hint">跳过整天，或用新时段替换当天的常规时段；休息日也可临时加一次。</p>`+
 t.overrides.map((x,i)=>row(`调整 ${i+1}`,grid(k(`overrides.${i}.date`,'日期','date'),select(d,`trigger.overrides.${i}.mode`,'当天安排',{skip:'跳过整天',replace:'使用临时时段'}))+(x.mode==='replace'?slots(`overrides.${i}.slots`,`调整 ${i+1}`,i,x.slots,true):''),remove('临时调整','override-remove',i))).join('')+
 box(btn('＋ 添加临时调整','override-add','mini','',t.overrides.length>=Rules.maxList?'disabled':''));
}
function timing(){
 const t=d.trigger,k=(key,text,type,attrs)=>input(d,'trigger.'+key,text,type,attrs), pick=(key,text,items)=>select(d,'trigger.'+key,text,items);
 switch(d.kind){
 case 'once':return k('at','提醒时间','datetime-local');
 case 'period':return pick('cadence','周期',Rules.cadence)+(t.cadence==='weekly'?opts(...Rules.weekdays.map((day,i)=>check(i,'周'+day,t.week.includes(i),'week'))):'')+(t.cadence==='monthly'?grid(k('monthDay','每月第几日','number','min="1" max="31"'),pick('shortMonth','没有该日的月份',{end:'移到月末',skip:'跳过该月'})):'')+grid(k('starts','开始日（可空）','date'),k('ends','截止日（可空）','date'))+(t.cadence==='weeklySplit'?splitTiming():t.slots.map((_,i)=>row(`提醒时段 ${i+1}`,k(`slots.${i}`,'时刻','time'),t.slots.length>1?remove('时段','slot-remove',i):'')).join('')+box(btn('＋ 添加时段','slot-add','mini','',t.slots.length>=Rules.maxList?'disabled':'')));
 case 'after':return grid(k('days','完成后隔多少天','number','min="1" max="3650"'),k('firstAt','没有完成记录时，首次提醒（可空）','datetime-local'))+pick('capture','完成时记录什么',{instant:'只记完成时间',duration:'可记录开始、结束与投入时长'});
 case 'pool':return grid(k('poolName','来源范围名称（离线样本）'),k('poolTag','只看这个标签（可空）'),pick('poolMode','输出形式',{query:'列表或汇总',recall:'召回一条'}),pick('poolStatus','记录状态',{any:'不限',open:'仅待处理',done:'仅已处理'}),pick('poolWindow','时间范围',t.poolMode==='recall'?{past:'过去'}:{past:'最近若干天',future:'未来若干天',today:'今天',week:'本周（周一至周日）',month:'本月',year:'本年'}),...(['past','future'].includes(t.poolWindow)?[k('poolDays','范围天数','number','min="1" max="3650"')]:[]))+(t.poolMode==='recall'?grid(k('firstAt','首次召回时间','datetime-local'),k('days','隔几天召回一次','number','min="1"'),k('cooldown','同一内容冷却（天）','number','min="1"')):pick('poolMeasure','查看方式',{list:'逐条列出',sum:'逐条列出并按单位合计'}));
 case 'follow':return grid(k('counterparty','相关方（选填）'),k('followAt','第一次跟进','datetime-local'),k('days','每次询问后隔多少天再问','number','min="1" max="3650"'),k('expected','应结金额（不涉款项留空）','number','min="0" step="0.01"'),pick('currency','币种',Rules.currencies.map(x=>[x,x])));
 case 'timeline':return grid(k('anchor','事件名称'),k('anchorAt','计划时间（可空）','datetime-local'))+
 t.items.map((a,i)=>row(`准备项 ${i+1}`,k(`items.${i}.name`,'名称')+grid(pick(`items.${i}.side`,'相对于事件',{before:'之前',after:'之后'}),k(`items.${i}.amount`,'相隔','number','min="0" max="365"'),pick(`items.${i}.unit`,'单位',{days:'天',hours:'小时',minutes:'分钟'})),t.items.length>1?remove('准备项','item-remove',i):'')).join('')+box(btn('＋ 添加准备项','item-add','mini','',t.items.length>=Rules.maxList?'disabled':''));
 case 'relative':return grid(k('anchor','依附事件名称'),pick('basis','依据',{planned:'计划时间',actual:'实际时间',deadline:'截止时间'}))+k('anchorAt','事件日期与时间（选填）','datetime-local')+`<p class="hint">填写后会随规则保存。留空则等待事件实际发生或日期另行确认，不会凭空排期。</p>`+t.offsets.map((a,i)=>row(`提醒偏移 ${i+1}`,grid(pick(`offsets.${i}.side`,'事件前或后',{before:'之前',after:'之后'}),k(`offsets.${i}.amount`,'相隔','number','min="0" max="365"'),pick(`offsets.${i}.unit`,'单位',{days:'天',hours:'小时',minutes:'分钟'})),t.offsets.length>1?remove('偏移','offset-remove',i):'')).join('')+box(btn('＋ 添加偏移','offset-add','mini','',t.offsets.length>=Rules.maxList?'disabled':''));
 case 'inspect':return InspectionUI.config();
 case 'condition':return (t.conditions.length>1?pick('combine','条件关系',{any:'任一满足',all:'同时满足'}):'')+t.conditions.map((a,i)=>row(`条件 ${i+1}`,grid(k(`conditions.${i}.source`,'来源名称（手动记录）'),pick(`conditions.${i}.kind`,'依据',Rules.metricKinds),...(a.kind==='age'?[k(`conditions.${i}.value`,'至少距上次多少天','number','min="1"')]:[...(a.kind==='number'?[pick(`conditions.${i}.compare`,'比较方向',{gte:'达到或超过',lte:'等于或低于'})]:[]),k(`conditions.${i}.value`,'阈值','number','step="any"'),k(`conditions.${i}.unit`,'读数单位'),k(`conditions.${i}.fresh`,'读数超过几天视为过期（可空）','number','min="1"')])),t.conditions.length>1?remove('条件','condition-remove',i):'')).join('')+box(btn('＋ 添加第二项条件','condition-add','mini','',t.conditions.length>=2?'disabled':''));
 default:return '';
 }
}
function editor(){
 const v=$('editor');
 if(d.kind==='inspect'){
  v.innerHTML=panel('要核实什么',input(d,'name','规则名称')+borrowOptions())+panel('怎么开始',select(d,'kind','触发方式',Rules.kinds)+`<p class="hint">这一版由你手动开始，不自动安排通知。</p><div id="timing">${timing()}</div>`);return;
 }
 v.innerHTML=panel('提醒我做什么',grid(input(d,'name','规则名称'),input(d,'scope','对象名称（选填）'))+borrowOptions(),'先写名称。这里仅记录对象标签，不会读取、授权或写入真正的对象。')+panel('什么时候触发',select(d,'kind','触发方式',Rules.kinds)+`<div id="timing">${timing()}</div>`)+panel('怎么处理、要记下什么',opts(...Object.entries(Rules.actionLabels).map(([k,n])=>check(k,n,d.actions.includes(k),'action')))+d.fields.map((f,i)=>row(`结果字段 ${i+1}`,grid(input(d,`fields.${i}.title`,'字段名称'),select(d,`fields.${i}.kind`,'记录形式',Rules.recordKinds),...(f.kind==='number'?[input(d,`fields.${i}.unit`,'数值单位')]:f.kind==='choice'?[input(d,`fields.${i}.choices`,'备选项（用逗号或顿号分隔）')]:[])),remove('结果字段','field-remove',i))).join('')+box(btn('＋ 添加结果字段','field-add','mini','',d.fields.length>=Rules.maxList?'disabled':'')),'结果字段在确认完成时填写；其他动作不会隐式生成事实。');
}
function simulation(){
 const k=(key,text,type,attrs)=>input(s,key,text,type,attrs,'sample');let body='';
 if(d.kind==='after')body=grid(...(d.trigger.capture==='duration'?[k('started','开始时间（可空、模拟）','datetime-local')]:[]),k('completed','最近实际完成时间（模拟）','datetime-local'));
 if(d.kind==='timeline')body=k('anchor','试算另一个计划时间','datetime-local')+d.trigger.items.map((x,i)=>k(`finished.${x.id}`,`完成时间（模拟） · ${esc(x.name||`准备项 ${i+1}`)}`,'datetime-local')).join('');
 if(d.kind==='relative')body=k('anchor','试算另一事件日期（不保存进规则）','datetime-local');
 if(d.kind==='pool')body=`<label class="field">模拟样本（最多 40 行）<textarea data-sample="poolRows" maxlength="5000" placeholder="A1 | 示例条目 | 2026-12-01 | 待处理 | 项目 | | 120 | 分钟">${esc(s.poolRows)}</textarea></label><p class="hint">每行一条：唯一编号 | 名称 | 日期 | 待处理或已处理 | 标签 | 最近召回日 | 数值 | 单位。后四项选填。不读取真实日记、照片或记录。</p>`;
 if(d.kind==='follow')body=grid(select(s,'followState','试算跟进状态',Rules.followStates,'sample'),k('lastCheck','最后实际询问时间','datetime-local'),...(d.trigger.expected?[k('settled','已确认累计额（非自动收付）','number','min="0" step="0.01"')]:[]));
 if(d.kind==='condition')body=d.trigger.conditions.map((c,i)=>row(`模拟记录 ${i+1}`,grid(k(`observed.${i}.at`,'实际记录时间','datetime-local'),...(c.kind!=='age'?[k(`observed.${i}.value`,'录入读数','number','step="any"')]:[]),...(c.kind==='delta'?[k(`observed.${i}.baseAt`,'基准记录时间','datetime-local'),k(`observed.${i}.base`,'基准读数','number','min="0" step="any"')]:[])))).join('')+opts(check('open','已有同一待处理项',s.open,'sample'));
 $('simulation').innerHTML=body?panel('推演数据 · 不写入规则',body,'清空这组数据就能看见缺记录时的行为。'):'';
}
function preview(){
 const p=Rules.projection(d,s), target=$('preview');
 if(d.kind==='inspect'){
  const errors=[...p.errors,...(p.errors.length?[]:InspectionUI.issues(Rules.snapshot(d)))];
  target.innerHTML=panel('核实配置预览',errors.length?`<div class="warning">${errors.map(esc).join('<br>')}</div>`:`<div class="outcome"><b>${esc(d.name.trim())}</b><div>${esc(p.status)}</div><p>${esc(p.message)}</p></div>`);return;
 }
 const lines=(p.dates||[]).map(x=>`<div class="result-row"><span>${x.label?`${esc(x.label)}${x.past?' · 已过示例时刻':''}`:x.past?'已过示例时刻':d.kind==='relative'?'同一事项的提醒':d.kind==='after'?'下次应做':x.override?'临时时段':'待提醒时段'}</span><time>${x.stamp}</time></div>`).join('');
 target.innerHTML=panel('规则预览',`<p class="preview-heading">示例当前时间：${Rules.NOW.replace('T',' ')} · 仅站内聊天</p>`+
   (p.errors.length?`<div class="warning"><b>还不能保存</b><ul>${p.errors.map(e=>`<li>${e}</li>`).join('')}</ul></div>`:
    `<div class="outcome"><b>${esc(d.name.trim())}${d.scope.trim()?' · '+esc(d.scope.trim()):''}</b><div>${esc(p.status)}</div><div>${esc(p.message)}</div></div>`+
    (lines?`<div class="rows">${lines}</div>`:'')+
    (p.facts.length?`<div class="rows">${p.facts.map(([source,n,v])=>`<div class="result-row"><span>${esc(source)}<br><small>${esc(n)}</small></span><small>${v===null?'未知':v?'满足':'未达到'}</small></div>`).join('')}</div>`:'')+
    `<p class="hint">收到后：${d.actions.map(x=>Rules.actionLabels[x]).join('、')}。${d.fields.length?' 结果字段：'+d.fields.map(f=>`${esc(f.title.trim())}（${Rules.recordKinds[f.kind]}）`).join('、')+'。':''}</p>`));
}
let note='';
function borrowOptions(){
 const choices=Object.entries(ledger).filter(([id,r])=>r.result==='verified'&&r.rule&&id!==current);
 if(!choices.length)return '';
 return `<details class="borrow"><summary>借一份已经试过的配置结构</summary><p class="hint">保留触发方式、处理动作和结果字段。不会带入旧名称、对象、日期、临时调整、模拟记录或验收结论；复制先进入草稿。</p>${select({source:choices[0][0]},'source','选择来源',choices.map(([id,r])=>[id,`${id==='scratch'?'自建':id} · ${r.rule.name}`]),'borrow')}${box(btn('把结构带入草稿','borrow','mini'))}</details>`;
}
function review(){
 const r=ledger[current], c=lookup.get(current), status=c?stage(c):r?.result??'todo';
 $('verification').innerHTML=panel('试配结果',`<div class="between"><span class="badge${status==='gap'?' warm':''}">${labels[status]}</span><span class="hint">保存持久化；改配置后需要重新验收</span></div>`+box(btn('保存此配置','save','primary'),btn('从空白重配','blank','mini'))+`<label class="field">验收证据或工具缺口<textarea id="evidence" maxlength="500" placeholder="写具体边界：改期后哪些时刻变化；或缺哪个配置项，为什么当前选项无法表达。">${esc(note)}</textarea></label>`+box(btn('标记试配通过','verify'),btn('记录为缺能力','gap'))+(r?.evidence?`<p class="${r.result==='gap'?'warning':'outcome'}">${esc(r.evidence)}</p>`:'')+`<p class="message" id="rule-message" role="status"></p>`,'未配置、配置待验、试配通过和缺能力分别记账。不把精简替代当作原场景通过。');
}
function updateStructural(key){editor();simulation();preview();InspectionUI.runner();if(key)document.querySelector(`#editor [data-key="${key}"]`)?.focus({preventScroll:true});}
function onInput(e){
 const el=e.target;
 if(el.id==='evidence'){note=el.value;return;}
 const k=el.dataset.key,sm=el.dataset.sample,w=el.dataset.week,a=el.dataset.action;
 if(k){const old=get(d,k);if(old===el.value)return;set(d,k,el.value);
  if(/^trigger\.overrides\.\d+\.mode$/.test(k)&&el.value==='replace'){
   const row=d.trigger.overrides[Number(k.split('.')[2])];if(!row.slots.length)row.slots.push('');
  }
  if(k==='trigger.poolMode'&&el.value==='recall')d.trigger.poolWindow='past';
  if(/^trigger\.items\.\d+\.name$/.test(k)||k==='trigger.expected')simulation();
  if(/^trigger\.conditions\.\d+\.kind$/.test(k)&&el.value==='delta')set(d,k.replace(/kind$/,'compare'),'gte');
  if(k==='kind'||k==='trigger.cadence'||k==='trigger.capture'||k==='trigger.poolMode'||k==='trigger.poolWindow'||/fields\.\d+\.kind|conditions\.\d+\.kind|overrides\.\d+\.mode/.test(k))updateStructural(k);else{preview();if(k==='name'&&d.kind==='inspect')InspectionUI.runner();}}
 else if(sm){const n=el.type==='checkbox'?el.checked:el.value;if(get(s,sm)!==n){set(s,sm,n);preview();}}
 else if(w!==undefined){const index=Number(w);if(d.trigger.week.includes(index)!==el.checked){d.trigger.week=el.checked?[...d.trigger.week,index]:d.trigger.week.filter(x=>x!==index);preview();}}
 else if(a&&d.actions.includes(a)!==el.checked){d.actions=el.checked?[...d.actions,a]:d.actions.filter(x=>x!==a);preview();}
}
function act(el){
 const a=el.dataset.act,i=Number(el.dataset.i);let key,focusAct;
 if(a==='scratch'){note='';open('scratch',true);return;}
 if(a==='back'){openDirectory();return;}
 if(a==='jump'){revealSection(el.dataset.i);return;}
 if(a==='page-prev'||a==='page-next'){idx+=a==='page-prev'?-1:1;directory();$('queue').scrollTop=0;$("pager").querySelector('button:not(:disabled)')?.focus({preventScroll:true});return;}
 if(a==='import'){$('import-file').click();return;}
 if(a==='export'){
  const url=URL.createObjectURL(new Blob([JSON.stringify({schema:1,kind:'this-life-rule-trials',trials:ledger},null,2)+'\n'],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='this-life-rule-trials.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1500);msg('已导出保存过的规则与试配记录。','transfer-status');return;
 }
 if(a==='borrow'){const id=document.querySelector('[data-borrow=source]')?.value;if(!ledger[id]?.rule||ledger[id].result!=='verified'||id===current)return;d=Rules.reuse(ledger[id].rule);s=Rules.sample();note='';render();document.querySelector('[data-key=name]').focus();msg('仅带入配置结构。请填写本条的名称和参数。');return;}
 if(a==='blank'){d=Rules.blank();s=Rules.sample();note='';render();document.querySelector('[data-key=name]').focus();return;}
 if(a==='save'||a==='verify'||a==='gap'){
  const issues=Rules.validate(d), last=ledger[current]??{};
  if(d.kind==='inspect'&&!issues.length)issues.push(...InspectionUI.issues(Rules.snapshot(d)));
  const rule=issues.length?null:Rules.snapshot(d);
  if(a!=='gap'&&issues.length){msg(issues[0],'rule-message',true);return;}
  if(a==='verify'&&JSON.stringify(last.rule)!==JSON.stringify(rule)){msg('请先保存当前配置，再记录验收。','rule-message',true);return;}
  if(a==='verify'&&d.kind==='inspect'&&!InspectionUI.verify(rule)){msg('请用当前保存的配置完整跑完一轮，再记录验收。','rule-message',true);return;}
  if(a!=='save'&&note.trim().length<5){msg('请写明具体通过了什么，或是哪项能力不足。','rule-message',true);return;}
  ledger[current]=a==='save'?{result:'configured',rule}:a==='verify'?{result:'verified',rule,...(d.kind==='inspect'?{}:{rehearsal:Rules.cleanSample(s)}),evidence:note.trim()}:{result:'gap',...(rule||last.rule?{rule:rule??last.rule}:{}),rehearsal:Rules.cleanSample(s),evidence:note.trim()};
  if(!persist()&&d.kind==='inspect'){
   if(last.result)ledger[current]=last;else delete ledger[current];
   msg('本机无法保存配置；这次修改没有提交。','rule-message',true);return;
  }
  if(a!=='save')note='';directory();review();InspectionUI.runner();msg(a==='verify'?'已记录试配验收。':a==='gap'?'已记下缺口，不计为配完。':'已保存，等待推演核对。');return;
 }
 if(a==='day-slot-add'||a==='day-slot-remove'||a==='override-slot-add'||a==='override-slot-remove'){
  const [g,j]=el.dataset.i.split(':').map(Number), day=a.startsWith('day-');
  const slots=day?d.trigger.daySlots[g]:d.trigger.overrides[g].slots;
  if(a.endsWith('-add')&&slots.length<Rules.maxList)slots.push('');
  if(a.endsWith('-remove')&&(day||slots.length>1))slots.splice(j,1);
  if(slots.length)key=`trigger.${day?`daySlots.${g}`:`overrides.${g}.slots`}.${a.endsWith('-add')?slots.length-1:Math.min(j,slots.length-1)}`;
  else focusAct=`[data-act="${day?'day':'override'}-slot-add"][data-i="${g}"]`;
 }
 if(a==='override-add'&&d.trigger.overrides.length<Rules.maxList){d.trigger.overrides.push(Rules.dateOverride());key=`trigger.overrides.${d.trigger.overrides.length-1}.date`;}
 if(a==='override-remove'){
  d.trigger.overrides.splice(i,1);
  if(d.trigger.overrides.length)key=`trigger.overrides.${Math.min(i,d.trigger.overrides.length-1)}.date`;
  else focusAct='[data-act="override-add"]';
 }
 if(a==='slot-add' &&d.trigger.slots.length<Rules.maxList){d.trigger.slots.push('');key=`trigger.slots.${d.trigger.slots.length-1}`;}
 if(a==='slot-remove'&&d.trigger.slots.length>1)d.trigger.slots.splice(i,1);
 if(a==='item-add'&&d.trigger.items.length<Rules.maxList){
  const id=1+Math.max(...d.trigger.items.map(x=>x.id));if(id>9999)return;
  d.trigger.items.push(Rules.milestone(id));key=`trigger.items.${d.trigger.items.length-1}.name`;
 }
 if(a==='item-remove'&&d.trigger.items.length>1){
  const [removed]=d.trigger.items.splice(i,1);delete s.finished[removed.id];
  key=`trigger.items.${Math.min(i,d.trigger.items.length-1)}.name`;
 }
 if(a==='offset-add'&&d.trigger.offsets.length<Rules.maxList){d.trigger.offsets.push(Rules.offset());key=`trigger.offsets.${d.trigger.offsets.length-1}.amount`;}
 if(a==='offset-remove'&&d.trigger.offsets.length>1)d.trigger.offsets.splice(i,1);
 if(a==='condition-add'&&d.trigger.conditions.length<2){d.trigger.conditions.push(Rules.condition());key='trigger.conditions.1.source';}
 if(a==='condition-remove'&&d.trigger.conditions.length>1){d.trigger.conditions.splice(i,1);s.observed.splice(i,1);s.observed.push(Rules.sample().observed[0]);}
 if(a==='field-add'&&d.fields.length<Rules.maxList){d.fields.push(Rules.field());key=`fields.${d.fields.length-1}.title`;}
 if(a==='field-remove')d.fields.splice(i,1);
 if(!key&&a.endsWith('-remove')){const prefix=a.split('-')[0], fallback={slot:`trigger.slots.${Math.min(i,d.trigger.slots.length-1)}`,offset:`trigger.offsets.${Math.min(i,d.trigger.offsets.length-1)}.amount`,condition:`trigger.conditions.${Math.min(i,d.trigger.conditions.length-1)}.source`,field:`fields.${Math.min(i,d.fields.length-1)}.title`};key=fallback[prefix];}
 updateStructural(key);
 if(focusAct)document.querySelector(focusAct)?.focus({preventScroll:true});
 if(key&&!document.querySelector(`#editor [data-key="${key}"]`))document.querySelector('#editor [data-key=kind]')?.focus({preventScroll:true});
}
$('search').addEventListener('input',e=>{q=normalize(e.target.value);directory(true);});
$('filter').addEventListener('change',e=>{filter=e.target.value;directory(true);});
$('batch-filter').addEventListener('change',e=>{batch=e.target.value;directory(true);});
$('work').addEventListener('input',onInput);$('work').addEventListener('change',onInput);
document.addEventListener('click',e=>{const a=e.target.closest('[data-act]'), c=e.target.closest('[data-open]');if(c){note='';open(c.dataset.open,true);}else if(a)act(a);});
$('import-file').addEventListener('change',async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{
  if(file.size>4000000)throw Error('清单超过 4 MB。');
  const json=JSON.parse(await file.text());if(json.schema!==1||json.kind!=='this-life-rule-trials')throw Error('不是工具导出的试配清单。');
  const staged=sanitize(json.trials);
  let merged=0,kept=0;
  for(const [id,r] of Object.entries(staged)){
   if(ledger[id]&&JSON.stringify(ledger[id])!==JSON.stringify(r)){kept++;continue;}
   ledger[id]=r;merged++;
  }
  persist();drafts.clear();const id=current;current='';note='';open(id);msg(`已载入 ${merged} 条；${kept} 条与本机不同，保留本机。`,'transfer-status');
 }catch(error){msg(error?.message||'没能导入。','transfer-status',true);}
});
InspectionUI.init();
const linkedCase=()=>location.hash.slice(1).toUpperCase();
window.addEventListener('hashchange',()=>{const target=linkedCase();if(lookup.has(target)&&target!==current){note='';open(target,true);}});
const initialCase=lookup.has(linkedCase())?linkedCase():'';
if(initialCase)showWorkspace('editor');
open(initialCase||'LS-001');
