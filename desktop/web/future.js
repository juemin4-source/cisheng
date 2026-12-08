import { $, node, lifeAmbient } from './workspace.js';

const dayMs=86400000;
const format=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2});
const date=new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'});
const modes={count:'累计数量',named:'有名称的经历',unique:'按名称去重',meeting:'相聚 / 次数与天数',time:'时长 / 小时',open:'文字想法'};
const marks={answered:'有效设想',unknown:'暂时不知道',withdrawn:'撤回设想'};
const fields={birth:'出生日期',age:'设想活到（岁）',years:'从现在起观察几年',rate:'每个周期的数量',period:'频率周期',days:'平均每次相聚（天）',pastYears:'过去共同经历（年）',pastDays:'过去每年平均相聚（天）',calendar:'特别的日子',endDay:'预计什么时候结束（可选）',note:'文字想法'};
const survey=['life','mom','books','create','stage','thought'];
const recordable=t=>Object.hasOwn(modes,t?.mode)&&t.mode!=='open';
const num=n=>Number.isFinite(n)?format.format(n):'—';
const approx=n=>!Number.isFinite(n)?'':n===0?'0':`约 ${n>=10000?num(n/10000)+'万':num(n>=1000?Math.round(n/100)*100:n>=1?Math.round(n):n)}`;
const localDay=at=>{const d=new Date(at);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const h=(tag,text,cls)=>node(tag,text,cls);
const p=(text,cls='future-help')=>h('p',text,cls);
function b(text,click,cls='subtle-button'){const el=h('button',text,cls);el.type='button';el.addEventListener('click',click);return el;}
function box(...parts){const el=h('section',undefined,'future-card');el.append(...parts.filter(Boolean));return el;}
function row(title,detail,click){const el=b('',click,'future-row');el.append(h('strong',title),detail?p(detail):'');return el;}
function bar(...parts){const el=h('div',undefined,'future-actions');el.append(...parts.filter(Boolean));return el;}
function grid(...parts){const el=h('div',undefined,'future-grid');el.append(...parts.filter(Boolean));return el;}
function select(options,value){const el=h('select');for(const [id,label] of options){const o=h('option',label);o.value=id;el.append(o);}el.value=value??options[0]?.[0]??'';return el;}
function input(type,value,attrs={}){const el=h(type==='textarea'?'textarea':'input');if(type!=='textarea')el.type=type;Object.assign(el,attrs);el.value=value??'';return el;}
function field(title,input){const el=h('label',undefined,'future-field');el.append(h('span',title),input);return el;}
function check(title,value){const control=input('checkbox','',{checked:!!value});return {control,label:field(title,control)};}
function totals(mode,facts){const keep=[...new Map(facts.filter(f=>!f.voided&&!f.pending).map(f=>[f.id,f])).values()];const days=keep.filter(f=>f.days!==undefined);return {n:mode==='unique'?new Set(keep.map(f=>f.name.trim().toLowerCase())).size:keep.reduce((n,f)=>n+f.amount,0),count:keep.length,days:days.length?days.reduce((n,f)=>n+f.days,0):undefined};}
const searchText=(query,...values)=>query.trim().toLowerCase().split(/\s+/).every(word=>values.some(value=>String(value??'').toLowerCase().includes(word)));
const measureScale=(...values)=>{const limit=Math.max(1,...values.map(n=>(n??0)/48)), decade=10**Math.floor(Math.log10(limit));return [1,2,5,10].map(x=>x*decade).find(x=>x>=limit);};
function inScope(bindings,at){const ids=new Set();for(const v of bindings){if(v.at>at)break;if(!v.merge)ids.clear();if(v.sourceId)ids.add(v.sourceId);}return ids;}

export function createFutureUI({book,show,showPast,openRoom,showWant,focusChatTimer,run,request,controls,notice,draftState}){
  const root=$('future-module');
  let route={name:'home'}, stack=[], previousView, generation=0;
  const f=()=>book()?.future, topics=()=>f()?.topics??[], topic=id=>topics().find(t=>t.id===id), source=id=>f()?.sources.find(s=>s.id===id), today=()=>book()?.today??localDay(Date.now());
  const roomTitle=id=>book()?.rooms.find(r=>r.id===id)?.title??'原聊天已移除';
  const rooms=()=>book().rooms.filter(r=>!['daily','files'].includes(r.id)&&!book().chat?.settings.some(c=>c.roomId===r.id&&c.hidden)).map(r=>[r.id,r.title]);
  const sourceTitle=src=>book().chat?.counters.find(c=>c.id===src.counterId)?.title??book().drawers.find(d=>d.id===src.drawerId)?.title??src.title;
  const present=()=>{show(route.section);draw();};
  const go=(name,id,data={})=>{stack.push(route);route={section:route.section,name,id,...data};present();};
  const replace=(name,id,data={})=>{route={section:route.section,name,id,...data};present();};
  const back=()=>{const old=route;route=stack.pop()??{name:'home'};if(old.fromPast){showPast(old.scroll);return;}if(old.name==='chatTools'||old.fromChat){openRoom(old.chat,old.invitation);return;}present();};
  // Drafts use the same owner command as explicit saves. Pending edits stay in this tab,
  // never in unscoped browser storage, even if the user changes a main tab while typing.
  const draftQueue=new Map();let draftTimer;
  const savedDraft=id=>f()?.drafts.find(d=>d.topicId===id);
  const draftFor=id=>draftQueue.get(id)??savedDraft(id);
  const draftList=()=>[...new Map([...(f()?.drafts??[]),...draftQueue.values()].map(d=>[d.topicId,d])).values()];
  const draftLabel=id=>{const d=draftQueue.get(id);return d?.failed?'草稿尚未同步，可保存草稿重试。':d?'草稿等待同步。':savedDraft(id)?'草稿已保存。':'填写后自动保存草稿，确认后才会写入历史。';};
  function draftStatus(id){if(route.name==='answer'&&route.id===id){const el=root.querySelector('[data-draft-status]');if(el)el.textContent=draftLabel(id);}}
  function wakeDrafts(delay=450){clearTimeout(draftTimer);if([...draftQueue.values()].some(d=>!d.failed))draftTimer=setTimeout(flushDraft,delay);}
  async function flushDraft(){
    clearTimeout(draftTimer);
    if(draftState()==='busy'){wakeDrafts(160);return;}
    if(draftState()!=='ready')return;
    const d=[...draftQueue.values()].filter(x=>!x.failed).sort((a,z)=>a.at-z.at)[0];if(!d)return;
    await run({op:'save_observation_draft',targetId:d.topicId,observationValues:d.values,days:d.step},()=>{
      if(draftQueue.get(d.topicId)===d)draftQueue.delete(d.topicId);
      draftStatus(d.topicId);if(['home','drafts'].includes(route.name)&&!root.parentElement.hidden)draw();
    },()=>{d.failed=true;draftStatus(d.topicId);if(['home','drafts'].includes(route.name)&&!root.parentElement.hidden)draw();},{quiet:true});
    wakeDrafts(160);
  }
  function queueDraft(t,values,step){
    const draft={topicId:t.id,values:{...values},step,at:Date.now()};draftQueue.set(t.id,draft);draftStatus(t.id);wakeDrafts();
  }
  function discardDraft(t){go('discardDraft',t.id);}
  function draftsPage(){startPage('未完成的回答','草稿不进入回答历史；清除草稿不会改变已保存的设想。');
    const drafts=draftList();add(...drafts.map(d=>{const t=topic(d.topicId);return t?box(row(t.title,`继续第 ${d.step+1} 步 · ${draftLabel(t.id)}`,()=>ask(t)),b('清除草稿',()=>discardDraft(t))):null;}),!drafts.length?p('没有未完成的回答。'):null);
  }
  const add=(...parts)=>root.append(...parts.filter(Boolean));
  const startPage=(title,detail)=>{const header=h('header',undefined,'future-header');if(route.name==='home')lifeAmbient(header,'rain');header.append(bar(route.name==='home'?null:b('‹ 返回',back),h('h2',title)),p(detail));add(header);};
  const action=(op,fields,then=draw)=>run({op,...fields},then);
  const manage=(id,state,then=draw)=>action('manage_observation',{targetId:id,state},then);
  const isActive=t=>t.active&&!t.archived;
  function heading(t){go('detail',t.id);}
  function topicCard(t){return row(`${t.icon} ${t.title}`,t.current?.value!==undefined?`${approx(t.current.value)} ${t.current.unit}`:t.current?.summary??t.question,()=>heading(t));}
  function form(children,onSave,label='确认保存'){
    const el=h('form',undefined,'future-form');const done=h('button',label,'primary mutation');done.type='submit';
    const err=h('p','','future-error');err.setAttribute('role','alert');el.append(...children,bar(done,b('取消',back)),err);
    el.addEventListener('submit',e=>{e.preventDefault();err.textContent='';onSave(el,msg=>{err.textContent=msg;});});return el;
  }
  function promptEstimate(t,a,precision=false){
    if(!a)return p('还没有有效设想。');
    const result=h('div',undefined,'future-result');
    if(a.value!==undefined)result.append(h('strong',`${t.mode==='life'||t.mode==='calendar'||t.mode==='stage'?num(a.value):approx(a.value)} ${a.unit}`,'future-number'));
    result.append(p(a.summary,'future-copy-block'));
    if(a.endDay)result.append(p(`设想终点 · ${a.endDay}`));
    if(recordable(t)&&a.value!==undefined&&!precision)result.append(mosaic(a.value,a.unit));
    if(a.exposureDays!==undefined||a.pastDays!==undefined){const exposure=grid();if(a.pastDays!==undefined)exposure.append(box(p('过去共同经历 · 自己估计'),h('strong',`${approx(a.pastDays)} 天`),mosaic(a.pastDays,'天')));if(a.exposureDays!==undefined)exposure.append(box(p('未来相聚 · 按设想折算'),h('strong',`${approx(a.exposureDays)} 天`),mosaic(a.exposureDays,'天')));result.append(exposure);}
    if(precision&&a.value!==undefined){const el=h('details');el.append(h('summary','计算口径与精确值'),p(`计算值：${num(a.value)} ${a.unit}。这是假设，不是目标。`));result.append(el);}
    return result;
  }
  function mosaic(value,unit,{actual=false,sharedScale}={}){
    if(!Number.isFinite(value)||value<0)return null;
    const exponent=10**Math.floor(Math.log10(Math.max(1,value/48)));
    const scale=sharedScale??([1,2,5,10].map(n=>n*exponent).find(n=>n>=value/48)??exponent);
    const wrap=h('div',undefined,'future-visual'), cells=h('div',undefined,actual?'future-mosaic actual':'future-mosaic');cells.setAttribute('aria-hidden','true');
    const n=Math.ceil(value/scale), fragment=document.createDocumentFragment();for(let i=0;i<n;i++)fragment.append(h('span',undefined,(i+1)*scale>value?'partial':''));
    cells.append(fragment);wrap.append(cells,p(value===0?'目前是 0。':`每格约 ${num(scale)} ${unit}${value%scale?' · 末格未满':''}`));return wrap;
  }
  function scaleCells(a,unit='年'){
    if(!a?.birth||!a?.endDay||!Number.isFinite(a.passed))return null;
    const begin=Date.parse(a.birth), end=Date.parse(a.endDay), current=Math.min(end,begin+a.passed*dayMs);
    const birth=new Date(begin), size=unit==='年'?12:1;
    const monthAt=n=>{
      const m=birth.getUTCMonth()+n,y=birth.getUTCFullYear()+Math.floor(m/12),month=m%12;
      return Date.UTC(y,month,Math.min(birth.getUTCDate(),new Date(Date.UTC(y,month+1,0)).getUTCDate()));
    };
    const n=unit==='周'?Math.ceil((end-begin)/(7*dayMs)):a.horizon*(12/size), cells=h('div',undefined,'future-cells');
    cells.dataset.unit=unit;cells.setAttribute('aria-hidden','true');
    let used=0;const fragment=document.createDocumentFragment();
    for(let i=0;i<n;i++){
      const from=unit==='周'?begin+i*7*dayMs:monthAt(i*size), to=unit==='周'?Math.min(end,from+7*dayMs):Math.min(end,monthAt((i+1)*size));
      if(to<=current)used++;
      fragment.append(h('span',undefined,to<=current?'future-spent':from<=current?'future-current':''));
    }
    cells.append(fragment);
    return box(p(`每格一${unit} · 已走过 ${num(used)} ${unit} · 共 ${num(n)} 格`),cells,p('深色为已走过，描边为当前，浅色为设想中的以后。'));
  }
  function home(){
    startPage('未来','看看还没发生的生活。是设想，不是预测，也不是任务。');
    const main=topic(f().mainId), life=topic('life');
    const figure=main&&!main.archived
      ? box(p('我最关心的图景'),h('h3',main.title),promptEstimate(main,main.current),main.mode==='life'?scaleCells(main.current):null,bar(b('查看完整图景',()=>heading(main),'primary'),b('更换 / 收起',()=>go('manage'))))
      : box(h('h3','选一个你关心的生活图景'),p('不必从寿命开始。一次见面、一本书、一个夏天都可以。'),bar(b('浏览全部问题',()=>go('catalog'), 'primary'),b('偶尔问问自己',()=>go('survey'))));
    figure.dataset.role='main-figure';
    if(!f().hasSelectedMain)add(figure);
    if(main?.id!=='life'&&!life.archived)add(topicCard(life));
    if(f().calendars.length&&!life.archived)add(grid(...f().calendars.filter(x=>['夏天','星期六','生日'].includes(x.calendar)).map(c=>row(c.calendar,`${num(c.value)} 次`,()=>go('calendar','life')))));
    if(draftList().length)add(box(h('h3','没答完的问题'),...draftList().map(d=>row(topic(d.topicId)?.title??'观察',`继续第 ${d.step+1} 步`,()=>ask(topic(d.topicId)))),b('管理未完成的回答',()=>go('drafts'))));
    add(h('h3','我的其他观察'),grid(...topics().filter(t=>isActive(t)&&t.id!==main?.id&&t.id!=='life').sort((a,b)=>Number(b.pinned)-Number(a.pinned)).map(topicCard)),
      bar(b('管理 / 全部观察',()=>go('manage')),b('添加自己的观察',()=>go('custom')),b('生活观察邀请',()=>go('budget')),b('记录工具',()=>go('tools'))),
      h('h3','发现新的生活图景'),grid(...['mom','books','film','create','coffee','hotpot'].map(topic).filter(t=>t&&!t.active).slice(0,4).map(topicCard)),
      f().hasSelectedMain?figure:null,
      bar(b('全部主题',()=>go('catalog')),b('可选问卷',()=>go('survey')),b('全部回答历史',()=>go('allHistory'))),box(p('此前的版本'),row('历次旧版回答','旧记录保留，不会用年龄反推出生日期。',()=>$('show-answers').click())));
  }
  function catalog(){
    startPage('全部主题','可以逐个看看，也可以多选添加；添加观察不会创建工具。');
    const group=select([['','全部分类'],...[...new Set(topics().map(t=>t.group))].map(g=>[g,g])],route.group), find=input('search',route.query??'',{placeholder:'搜索问题、名称或主题'});
    const area=h('div',undefined,'future-list'), chosen=route.chosen??=new Set();
    const review=b('检查所选观察',()=>go('addReview',undefined,{chosen}),'primary');
    const people=b('和重要的人',()=>go('people'));
    const redraw=()=>{
      route.group=group.value;route.query=find.value;people.hidden=!!group.value&&group.value!=='相遇';const q=find.value.trim().toLowerCase();
      const ts=topics().filter(t=>(!group.value||t.group===group.value)&&`${t.title} ${t.question} ${t.group}`.toLowerCase().includes(q));
      area.replaceChildren();for(const name of new Set(ts.map(t=>t.group))){const list=grid();for(const t of ts.filter(t=>t.group===name)){
        const item=check(t.active?(t.archived?'已经收起':'已添加到观察'):`选择 ${t.title}`,t.active||chosen.has(t.id));item.control.disabled=t.active;
        item.control.addEventListener('change',()=>{if(item.control.checked)chosen.add(t.id);else chosen.delete(t.id);review.disabled=!chosen.size;review.textContent=`检查所选 ${chosen.size} 项`;});
        list.append(box(topicCard(t),item.label));}area.append(h('h3',name),list);}
      if(!ts.length)area.append(p('没有搜到匹配的问题。'));
    };
    review.disabled=!chosen.size;if(chosen.size)review.textContent=`检查所选 ${chosen.size} 项`;
    group.addEventListener('change',redraw);find.addEventListener('input',redraw);redraw();
    add(bar(field('分类',group),field('关键词',find)),bar(review,people,b('添加自己的观察',()=>go('custom'))),area);
  }
  function addReview(){startPage('添加这些观察？','只加到首页；不创建聊天或工具，也不代替你回答。');
    add(...[...route.chosen].map(id=>p(topic(id)?.title??id)),b('确认添加所选观察',()=>action('add_observations',{ids:[...route.chosen]},()=>{stack=[];replace('home');}),'primary mutation'));
  }
  function detail(t){
    startPage(t.title,t.question);
    const latest=t.history[0], unknown=latest?.status==='unknown', withdrawn=latest?.status==='withdrawn';
    add(box(h('h3','今天的推算'),promptEstimate(t,t.current,true),recordable(t)&&t.current?.value!==undefined?mosaic(t.current.value,t.unit):null,unknown?p(t.current?'最近选择了「暂时不知道」，仍保留此前有效设想。':'最近选择了「暂时不知道」。'):null,withdrawn?p('已撤回当前设想；历史和事实仍保留。'):null,
      bar(draftFor(t.id)?b('管理草稿',()=>go('drafts')):b(t.current?'重新回答':'回答这个问题',()=>ask(t),'primary'),draftFor(t.id)?b('继续未完成回答',()=>ask(t)):null,t.current?.endDay?b('当时与今天',()=>go('currentComparison',t.id)):null,t.current&&['life','count','meeting','time','named','unique'].includes(t.mode)?b('临时试算',()=>go('scenario',t.id)):null,b('历次回答',()=>go('history',t.id)),b('管理这条观察',()=>go('manageOne',t.id)))));
    if(t.id==='life')add(bar(t.current?b('我的人生方格',()=>go('lifeGrid',t.id)):null,b('四季和特别的日子',()=>go('calendar',t.id)),b('管理出生日期',()=>go('birth','life'))));
    if(t.mode==='calendar'&&!topic('life')?.current)add(b('先写下人生设想',()=>heading(topic('life'))));
    if(recordable(t)){
      const src=source(t.bindingId), counts=totals(t.mode,f().facts.filter(x=>t.scope.includes(x.sourceId)));
      add(box(h('h3','已经发生的生活'),p(src?`${num(counts.n)} ${t.unit} · ${counts.count} 条有效记录 · ${t.scope.length} 个来源`:'还没有记录关联；可以只保留设想。'),
        src?p(`${sourceTitle(src)} · ${roomTitle(src.roomId)}`):null,src?mosaic(counts.n,t.unit,{actual:true}):null,bar(src?.recordable?b('留下一次记录',()=>record(t,src),'primary'):null,b('记录关联',()=>go('bind',t.id)),b('查看真实记录',()=>go('stats',t.id)),src?b('记录工具详情',()=>go('source',undefined,{sid:src.id})):null,src?b('打开聊天',()=>openRoom(src.roomId)):null)));
    }
    add(bar(b('邀请设置',()=>go('invites',t.id)),b('我想做些什么',()=>go('want',t.id))));
  }
  function ask(t,options={}){const profile=t.id==='life'&&f().birth?{birth:f().birth}:{};const pending=draftFor(t.id);const prev=t.history.find(a=>a.id===t.currentAnswer)?.values??{};const partial=t.history[0]?.status==='unknown'?t.history[0]?.values??{}:{};go('answer',t.id,{values:{...(pending?.values??{...prev,...partial,...profile}),...options.values},step:pending?.step??0,...(options.survey!==undefined?{survey:options.survey}:{}),...(options.fromChat?{chat:options.chat,invitation:options.invitation,fromChat:true}:{})});}
  const steps=t=>t.mode==='life'?[['birth'],['age']]:t.mode==='meeting'?[['years'],['rate','period','days'],['pastYears','pastDays']]:recordable(t)?[['years'],['rate','period']]:t.mode==='calendar'?[['calendar']]:t.mode==='stage'?[['note','endDay']]:[['note']];
  function valueControl(key,value){
    if(key==='period')return select(['日','周','月','年'].map(s=>[s,`每${s}`]),value??'年');
    if(key==='calendar')return select(['夏天','星期六','星期日','生日','元旦'].map(s=>[s,s]),value);
    if(key==='note')return input('textarea',value,{maxLength:1600,rows:4});
    if(['birth','endDay'].includes(key))return input('date',value,key==='birth'?{max:today()}:{});
    return input('number',value,{min:0,step:key==='age'?'1':'any',max:({age:130,years:130,rate:1000000,days:366,pastYears:130,pastDays:365.2425})[key]});
  }
  function answer(t){
    const stepsNow=steps(t), step=route.step=Math.max(0,Math.min(stepsNow.length-1,route.step??0)), draft=route.values;startPage(t.title,`${route.survey!==undefined?`可选问卷 ${route.survey+1} / ${survey.length} · `:''}第 ${step+1} / ${stepsNow.length} 步 · ${t.question}`);
    const collect=()=>{for(const [k,el] of controlsFor){if(el.validity.badInput)continue;if(el.value==='')delete draft[k];else draft[k]=el.type==='number'?el.valueAsNumber:el.value;}return draft;};
    const controlsFor=stepsNow[step].map(k=>[k,valueControl(k,draft[k])]);
    const saveStatus=p(draftLabel(t.id));saveStatus.dataset.draftStatus='';saveStatus.setAttribute('role','status');
    for(const [,el] of controlsFor)el.addEventListener('input',()=>queueDraft(t,collect(),step));
    const getField=k=>controlsFor.find(([key])=>key===k)?.[1];
    const fieldsFor=controlsFor.map(([k,el])=>field(k==='rate'?`每个周期记录多少（${t.unit}）`:fields[k],el));
    const rows=[];
    if(getField('years'))rows.push(bar(...[1,5,10,25,40].map(v=>b(`${v} 年`,()=>{getField('years').value=v;queueDraft(t,collect(),step);}))),p('只选择想观察的时间，不必估算自己的寿命；保存时固定终点。'));
    if(getField('rate')&&t.sample.coverage){rows.push(p(`近 365 天留下 ${num(t.sample.value)} ${t.unit}，记录覆盖约 ${t.sample.coverage} 天；不是完整生活。`),t.sample.coverage===365?b('参考过去一年记录',()=>{getField('period').value='年';getField('rate').value=t.sample.value;queueDraft(t,collect(),step);}):p('样本不足一年，请自己估计频率。'));}
    if(getField('calendar')&&!topic('life')?.current)rows.push(p('填写有效的人生设想后，才能从今天推算特别的日子。'));
    if(t.mode==='life')rows.push(p('这个数字只用来画人生方格；它不是预测。'));
    if(t.mode==='meeting'&&step===2)rows.push(p('关于过去的两项可都不填；不确定可以留空。'));
    const continueAfter=()=>{if(route.fromChat){openRoom(route.chat,route.invitation);return;}if(route.survey!==undefined){nextSurvey();return;}replace('detail',t.id);};
    const checkStep=(v,error)=>{if(stepsNow[step].some(k=>!['days','pastYears','pastDays','endDay'].includes(k)&&(v[k]===undefined||typeof v[k]==='string'&&!v[k].trim()))){error('请填写本步必填项，或选择「暂时不知道」。');return false;}return true;};
    const make=form([...fieldsFor,...rows],(_,error)=>{
      const v=collect();if(!checkStep(v,error))return;
      if(step<stepsNow.length-1){route.step++;queueDraft(t,v,route.step);draw();return;}
      void preview(t,v).then(est=>{if(route.name==='answer'&&route.id===t.id)go('confirm',t.id,{answerRoute:route,estimate:est,values:{...v}});}).catch(()=>error(validation(t)));
    },step<stepsNow.length-1?'下一步':'检查并确认');
    const hint=box(p('有效参数填好后，将显示试算。'));let hintTimer;
    if(t.mode==='life'&&step===1){const update=()=>{clearTimeout(hintTimer);const active=route;hintTimer=setTimeout(async()=>{if(route!==active||!getField('age').checkValidity())return;try{const v=collect(), est=await preview(t,v);if(route===active)hint.replaceChildren(promptEstimate(t,est),scaleCells(est));}catch{if(route===active)hint.replaceChildren(p(validation(t)));}},220);};getField('age').addEventListener('input',update);if(draft.age!==undefined)update();}
    add(box(make,saveStatus),t.mode==='life'&&step===1?hint:null,bar(
      b('保存草稿后退出',()=>action('save_observation_draft',{targetId:t.id,observationValues:collect(),days:step},()=>{draftQueue.delete(t.id);notice('草稿已保存，未生成新的设想。');if(route.survey!==undefined){stack=[];replace('home');}else continueAfter();}),'subtle-button mutation'),
      step>0?b('上一步',()=>{collect();route.step--;queueDraft(t,draft,route.step);draw();}):null,
      b('暂时不知道',()=>action('save_observation_answer',{targetId:t.id,state:'unknown',observationValues:collect(),days:step},()=>{draftQueue.delete(t.id);continueAfter();}),'subtle-button mutation'),
      route.survey!==undefined?b('跳过此题',nextSurvey):null,route.survey!==undefined?b('退出问卷',()=>{stack=[];replace('home');}):null));
  }
  function nextSurvey(){const next=(route.survey??-1)+1;stack=[];route={name:'survey'};if(next>=survey.length){replace('surveyDone');return;}ask(topic(survey[next]),{survey:next});}
  function validation(t){return t.mode==='time'?'请检查设想数字，平均每天不能超过 24 小时。':t.mode==='meeting'?'请检查设想：相聚天数不能超过观察范围，过去两项须同时填写。':t.mode==='life'?'请检查出生日期和年龄，设想终点须晚于今天。':t.mode==='calendar'?'请先保存有效的人生设想。':'请检查参数和日期。';}
  const preview=async(t,values)=>(await request('/ui/v2/future/scenario',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({topicId:t.id,values})})).payload.estimate;
  function confirmAnswer(t){const {values,estimate,answerRoute}=route;startPage('确认这次设想','保存后会新建一条回答，不覆盖过去的回答，也不会创建真实记录。');add(box(promptEstimate(t,estimate,true),bar(b('确认保存新回答',()=>action('save_observation_answer',{targetId:t.id,state:'answered',observationValues:values,days:answerRoute.step??0},()=>{
    draftQueue.delete(t.id);stack.pop();if(answerRoute.fromChat){openRoom(answerRoute.chat,answerRoute.invitation);return;}
    if(answerRoute.survey!==undefined){route=answerRoute;nextSurvey();return;}if(stack.at(-1)?.name==='detail')stack.pop();replace('detail',t.id);
  }),'primary mutation'),b('返回修改',back))));}
  function allHistory(){startPage('全部回答历史','浏览全部快照，可以按题目筛选。');
    const list=topics().filter(t=>t.history.length), picker=select([['','所有观察'],...list.map(t=>[t.id,t.title])],route.filter);
    const find=input('search',route.query??'',{placeholder:'搜索主题、日期、回答'});
    const area=h('div',undefined,'future-list');function refresh(){route.filter=picker.value;route.query=find.value;
      const rows=list.filter(t=>!picker.value||t.id===picker.value).flatMap(t=>t.history.filter(a=>searchText(find.value,t.title,t.question,date.format(a.at),localDay(a.at),marks[a.status],...Object.values(a.values))).map(a=>({t,a}))).sort((l,r)=>r.a.at-l.a.at);
      area.replaceChildren(...(rows.length?rows.map(({t,a})=>row(t.title,`${date.format(a.at)} · ${marks[a.status]}`,()=>go('snapshot',t.id,{key:a.id}))):[p('还没有回答快照。')]));}
    picker.addEventListener('change',refresh);find.addEventListener('input',refresh);refresh();add(bar(field('只看某个观察',picker),field('搜索回答',find)),area,b('历次旧版回答',()=>$('show-answers').click()));
  }
  function history(t){startPage('历次回答 · '+t.title,'过去的回答按当时的日期、参数和终点呈现。');add(bar(t.history.length>1?b('对比两次回答',()=>go('compare',t.id)):null,b('重新回答',()=>ask(t))),...t.history.map(a=>row(`${date.format(a.at)} · ${marks[a.status]}`,a.estimate?.summary,()=>go('snapshot',t.id,{key:a.id}))),!t.history.length?p('还没有保存过回答。'):null);}
  function snapshot(t){const a=t.history.find(a=>a.id===route.key);if(!a)return;startPage('当时的回答',date.format(a.at)+' · '+marks[a.status]);
    add(box(a.estimate?promptEstimate(t,a.estimate,true):p(a.status==='withdrawn'?'已撤回当时的当前设想；历史保留。':`第 ${(a.step??0)+1} 步选择暂时不知道，已填内容保留。`),...Object.entries(a.values).map(([k,v])=>p(`${fields[k]??k}：${v}`))),t.history.length>1?b('与另一条回答对比',()=>go('compare',t.id,{a:a.id})):null);}
  function compare(t){const a=select(t.history.map(x=>[x.id,`${date.format(x.at)} · ${marks[x.status]}`]),route.a??t.history[1]?.id),z=select(t.history.map(x=>[x.id,`${date.format(x.at)} · ${marks[x.status]}`]),route.z??t.history.find(x=>x.id!==a.value)?.id);
    startPage('以前与现在','对比选定的两个历史快照；变化不是完成率。');add(bar(field('较早 / 左侧回答',a),field('较晚 / 右侧回答',z)));
    for(const el of [a,z])el.addEventListener('change',()=>{route.a=a.value;route.z=z.value;draw();});
    if(a.value===z.value){add(p('请选择两次不同的回答。'));return;}
    const [l,r]=[a,z].map(el=>t.history.find(x=>x.id===el.value));if(!l||!r)return;
    const target=Math.max(1,(l.estimate?.value??0)/48,(r.estimate?.value??0)/48), order=10**Math.floor(Math.log10(target));const sharedScale=[1,2,5,10].map(n=>n*order).find(n=>n>=target);
    add(grid(...[l,r].map(x=>box(p(date.format(x.at)),x.estimate?promptEstimate(t,x.estimate,true):p(marks[x.status]),recordable(t)&&x.estimate?mosaic(x.estimate.value,t.unit,{sharedScale}):null))));
    const diff=Object.keys(fields).filter(k=>l.values[k]!==r.values[k]);add(box(h('h3','哪些参数发生了变化'),...(diff.length?diff.map(k=>p(`${fields[k]}：${l.values[k]??'未填写'} → ${r.values[k]??'未填写'}`)):[p('参数未改变。')]),l.estimate?.value!==undefined&&r.estimate?.value!==undefined?p(`右侧减左侧：${num(r.estimate.value-l.estimate.value)} ${t.unit}，并非完成率。`):null));
    if(t.bindings.length){const [from,to]=[l.at,r.at].sort((a,z)=>a-z), rows=f().facts.filter(x=>x.at>=from&&x.at<to&&inScope(t.bindings,x.at).has(x.sourceId));const n=totals(t.mode,rows);add(box(h('h3','两次回答之间实际记录'),p(`${num(n.n)} ${t.unit} · ${n.count} 条 · 按每条事实发生时有效的来源去重统计。`)));}
  }
  function currentComparison(t){
    const a=t.history.find(x=>x.id===t.currentAnswer);
    startPage('当时与今天','同一条回答、同一个终点。时间自然流逝；实际记录不扣减设想，也不会生成新回答。');
    if(!a?.estimate||!t.current){add(p('请先保存一条有效的设想。'));return;}
    const scale=measureScale(a.estimate.value,t.current.value);
    const panel=(title,estimate)=>box(h('h3',title),promptEstimate(t,estimate,true),t.mode==='life'?scaleCells(estimate):recordable(t)&&estimate.value!==undefined?mosaic(estimate.value,t.unit,{sharedScale:scale}):null);
    add(grid(panel(`${localDay(a.at)} · 当时的设想`,a.estimate),panel(`${localDay(f().at)} · 今天的推算`,t.current)),b('重新回答',()=>ask(t)));
  }
  function scenario(t){
    const active=t.history.find(a=>a.id===t.currentAnswer);if(!active){startPage('临时试算','先保存一个有效设想。');add(b('去回答',()=>ask(t)));return;}
    startPage('如果换一种设想？','以今天为观察日。此页只计算，不保存。');
    const draft=route.values??={...active.values,...(t.remainingYears===undefined?{}:{years:Number(t.remainingYears.toFixed(3))})};
    const key=t.mode==='life'?'age':'rate';const keys=[key,...(recordable(t)?['years']:[]),...(t.mode==='meeting'?['days']:[])];
    const controlsFor=keys.map(k=>[k,valueControl(k,draft[k])]);
    const slider=input('range',draft[key],{min:0,max:t.mode==='life'?130:Math.max(10,Math.ceil(draft[key]*3)),step:t.mode==='life'?'1':'.1'});slider.setAttribute('aria-label','滑动调整设想');
    const result=box(p('正在试算…'));
    const adopt=b('把这个设想写成新回答',()=>{go('confirm',t.id,{values:{...draft},estimate:route.estimate,answerRoute:{step:0}});},'primary');
    const change=()=>{const opened=route, stamp=++generation;for(const [k,el] of controlsFor){if(el.value==='')delete draft[k];else draft[k]=el.valueAsNumber;}
      adopt.disabled=true;void preview(t,draft).then(est=>{if(stamp!==generation||route!==opened)return;route.estimate=est;adopt.disabled=false;result.replaceChildren(h('h3','今天原设想 / 临时试算'),grid(box(promptEstimate(t,t.current)),box(promptEstimate(t,est,true))));}).catch(()=>{if(stamp===generation&&route===opened)result.replaceChildren(p(validation(t),'future-error'));});};
    let timer;const queue=()=>{clearTimeout(timer);adopt.disabled=true;++generation;timer=setTimeout(()=>{if(route.name==='scenario'&&route.id===t.id)change();},180);};
    controlsFor.forEach(([k,el])=>el.addEventListener('input',()=>{if(k===key){slider.max=String(Math.max(Number(slider.max),Number(el.value)));slider.value=el.value;}queue();}));
    slider.addEventListener('input',()=>{controlsFor[0][1].value=slider.value;queue();});
    add(box(...controlsFor.map(([k,el])=>field(fields[k],el)),slider),result,bar(adopt,b('我想做些什么',()=>go('want',t.id))));change();
  }
  function manageAll(){
    startPage('管理观察','置顶只改变首页顺序。收起后，回答与真实记录都保留。');
    const sections=[['我的观察',topics().filter(t=>(t.active||t.id==='life')&&!t.archived)],['已收起',topics().filter(t=>t.archived)]];
    for(const [label,items] of sections)add(h('h3',label),items.length?grid(...items.map(t=>row(t.title,t.pinned?'已置顶':t.id===f().mainId?'当前主图景':undefined,()=>go('manageOne',t.id)))):p('这里暂时没有观察。'));
    add(bar(b('浏览全部主题',()=>go('catalog')),b('添加自己的观察',()=>go('custom')),b('邀请总开关',()=>go('budget'))));
  }
  function manageOne(t){startPage(t.title+' · 管理','设为主图景不必先回答；收起不会删除数据。');
    add(box(bar(b(t.id===f().mainId?'收起主图景':'设为主图景',()=>manage(t.id,t.id===f().mainId?'unmain':'main')),b(t.pinned?'取消置顶':'置顶',()=>manage(t.id,t.pinned?'unpin':'pin')),b(t.archived?'恢复到首页':'从首页收起',()=>manage(t.id,t.archived?'restore':'archive'))),
      bar(b('历次回答',()=>go('history',t.id)),recordable(t)?b('记录关联',()=>go('bind',t.id)):null,b('邀请设置',()=>go('invites',t.id))),
      t.current?b('撤回当前设想',()=>go('withdraw',t.id)):null));
  }
  function people(){
    startPage('和重要的人','为每个人分别留下相聚设想；不需要创建联系人，也不需要立刻开始记录。');
    add(b('＋ 添加一个人',()=>go('person'),'primary'),grid(...topics().filter(t=>t.mode==='meeting'&&(t.group==='相遇'||t.group==='自定义')).map(topicCard)));
  }
  function person(){
    startPage('想和谁一起度过时间？','只填写称呼，例如外婆、朋友小林。');
    const name=input('text','',{required:true,maxLength:76,placeholder:'例如：外婆、朋友小林'});
    add(box(form([field('称呼',name)],(_,error)=>{const who=name.value.trim();if(!who){error('请填写称呼。');return;}
      action('create_observation',{title:`与${who}相聚`,mode:'meeting',itemKind:'次',text:`你觉得以后还有多少次机会和${who}相聚？`},id=>replace('detail',id));},'创建相聚观察')));
  }
  function custom(){startPage('添加自己的观察','给在意的小事留个入口，也可以只写文字。');
    const title=input('text','',{required:true,maxLength:80}),unit=input('text','',{maxLength:12}), question=input('text','',{maxLength:160});const mode=select(Object.entries(modes),'count');
    const unitField=field('计量单位',unit);const sync=()=>{unitField.hidden=['time','open'].includes(mode.value);unit.required=!unitField.hidden;};mode.addEventListener('change',sync);sync();
    add(box(form([field('观察名称',title),field('如何记录',mode),unitField,field('想问自己的问题（可选）',question)],()=>action('create_observation',{title:title.value,mode:mode.value,itemKind:unitField.hidden?'':unit.value,text:question.value},id=>replace('detail',id)),'添加观察')));
  }
  function binding(t){
    startPage('记录关联 · '+t.title,'这是创建和更换关联的入口。只确定从哪里看事实，不会把设想变成任务。');
    const old=source(t.bindingId);
    const tools=t.mode==='time'?book().drawers.filter(d=>!d.archived&&d.id!=='u').map(d=>[d.id,d.title]):t.compatible.map(c=>[c.id,c.title]);
    const tool=select([[':new',t.mode==='time'?'新建时迹抽屉':'新建计数工具'],...tools],old?(old.counterId??old.drawerId):':new');if(!tool.value)tool.value=':new';
    const title=input('text',t.title,{maxLength:60}), room=select([...rooms(),[':new','新建聊天…']],old?.roomId??'life'), newRoom=input('text',t.title,{maxLength:80});
    if(!room.value)room.value='life';const merge=select([['new','只观察新来源（包含已有记录）'],['merge','合并先前来源与新来源（按事实去重）']],'new');
    const name=field('记录工具名称',title),nameRoom=field('新聊天的名称',newRoom), amount=p('');
    const inlineInvite=f().bindingRecordInvite===true, rule=f().rules.find(r=>r.topicId===t.id), invite=check('允许偶尔在聊天里邀请我补记',rule?.record);
    const update=()=>{name.hidden=tool.value!==':new';title.required=!name.hidden;nameRoom.hidden=room.value!==':new';newRoom.required=!nameRoom.hidden;
      const existing=f().sources.find(s=>s.roomId===room.value&&s.mode===t.mode&&(s.counterId??s.drawerId)===tool.value);
      const n=existing?totals(t.mode,f().facts.filter(x=>x.sourceId===existing.id)).n:undefined;
      const counter=t.mode!=='time'?book().chat?.counters.find(x=>x.id===tool.value):null;
      amount.hidden=tool.value===':new';amount.textContent=n!==undefined?`该聊天中的已知记录：${num(n)} ${t.unit}`:counter?`计数器全局累计：${num(counter.total)} ${t.unit}；绑定仅查看所选聊天的事实。`:'确认后按所选聊天查看该抽屉的历史时迹。';};room.addEventListener('change',update);tool.addEventListener('change',update);update();
    add(old?box(p(`当前：${sourceTitle(old)} · ${roomTitle(old.roomId)}`)):null,box(form([field('选择记录工具',tool),name,field('从哪一个聊天记录',room),nameRoom,amount,...(old?[field('切换后如何统计',merge)]:[]),inlineInvite?invite.label:null,inlineInvite?p(rule?`沿用现有邀请聊天「${roomTitle(rule.roomId)}」，不会更改重答设置。${f().invitations?'':'全局邀请目前关闭。'}`:`补记邀请发往所选聊天。${f().invitations?'':'全局邀请目前关闭；此处只保存这条观察的偏好。'}`):p('关联后，可从观察详情管理补记邀请。'),p('确认后一次保存聊天、工具和绑定。取消不会新建任何东西。')],()=>action('bind_observation_source',{targetId:t.id,mode:tool.value===':new'?'new':'existing',roomId:room.value===':new'?'':room.value,destinationId:tool.value===':new'?'':tool.value,title:tool.value===':new'?title.value:'',text:room.value===':new'?newRoom.value:'',mergeSources:!!old&&merge.value==='merge',...(inlineInvite?{recordInvite:invite.control.checked}:{})},()=>replace('detail',t.id)),'确认关联')),
      old?b('更多邀请设置',()=>go('invites',t.id)):null,
      old?b('解除关联（保留记录）',()=>go('unbind',t.id)):null,t.bindings.length?box(h('h3','关联变更'),...t.bindings.slice().reverse().map(v=>p(`${date.format(v.at)} · ${source(v.sourceId)?`${sourceTitle(source(v.sourceId))} · ${v.merge?'合并':'单独观察'}`:'解除关联'}`))):null);
  }
  function record(t,src,context={}){go('record',t.id,{sid:src.id,...context});}
  function recordPage(t){
    const src=source(route.sid);const invitation=route.invitation, fromChat=route.chat;
    startPage('记录一次 · '+t.title,src?`${sourceTitle(src)} · ${roomTitle(fromChat??src.roomId)}`:'关联已经更改。');
    if(!src?.recordable||t.bindingId!==src.id){add(p('当前关联已变更、关闭或收起；请从观察详情检查记录来源。'),b('查看观察',()=>heading(t)));return;}
    const named=['named','unique'].includes(t.mode), onTime=t.mode==='time';
    const title=input('text','',{maxLength:100,required:named}), memo=input('textarea','',{maxLength:600,rows:3}), day=input('date',today(),{required:true,max:today()});
    const count=input('number',1,{step:'1',min:1,max:100000,required:true}), days=input('number','',{step:'any',min:0,max:366});
    const minutes=input('number','',{step:'any',min:1/60,max:1440,required:true}), start=input('time','00:00',{required:true});
    const rows=[field(named?'名称（必填）':'名称（可选）',title),field('发生日期',day)];
    if(onTime)rows.push(field('开始时刻',start),field('实际投入（分钟）',minutes));
    else if(t.mode==='count')rows.push(field(`增加数量（${t.unit}）`,count));
    else if(t.mode==='meeting')rows.push(field('这次相聚了几天（可选）',days));
    rows.push(field('备注（可选）',memo));
    if(t.mode==='unique')rows.push(p('保留每次记录；同一名称（不区分大小写）统计为一项。'));
    if(onTime)add(box(h('h3','现在开始计时'),p('使用手帐里同一个计时器；暂停、收工和核对都留在聊天里。'),b('去聊天计时',()=>{
      if(book().session){openRoom(book().session.roomId);focusChatTimer(book().session.roomId);return;}
      const target=fromChat??src.roomId;action('start_session',{title:title.value.trim()||sourceTitle(src),drawerId:src.drawerId,roomId:target,...(invitation?{sourceId:invitation}:{})},()=>{openRoom(target);focusChatTimer(target);});
    })));
    add(box(h('h3',onTime?'补记一次时迹':'填写记录'),form(rows,(_,error)=>{
      const time=onTime?Date.parse(`${day.value}T${start.value}:00`):0, ms=onTime?Math.round(minutes.valueAsNumber*60000):0;
      if(onTime&&(!Number.isFinite(time)||ms<1000||time+ms>Date.now())){error('结束不能晚于现在；请输入过去的时间和实际时长。');return;}
      const body={targetId:t.id,sourceId:src.id,diaryDay:day.value,title:title.value,text:memo.value,...(invitation?{destinationId:invitation}:{}),...(fromChat?{roomId:fromChat}:{}),...(onTime?{capacity:ms,openedAt:time}:t.mode==='count'?{capacity:count.valueAsNumber}:t.mode==='meeting'&&days.value!==''?{amount:days.valueAsNumber}:{})};
      action('record_observation',body,noteId=>{openRoom(fromChat??src.roomId,noteId);notice('已保存到聊天和真实记录。');});
    },'保存真实记录')));
  }
  function periodRows(t){if(route.range==='custom')return f().facts.filter(x=>t.scope.includes(x.sourceId)&&localDay(x.at)>=route.start&&localDay(x.at)<=route.end);const cutoff=route.range==='30'?f().at-30*dayMs:route.range==='year'?Date.parse(today().slice(0,4)+'-01-01T00:00:00'):-Infinity;return f().facts.filter(x=>x.at>=cutoff&&t.scope.includes(x.sourceId));}
  function factsUI(rows){return [...new Map(rows.map(f=>[f.id,f])).values()].map(fact=>row(fact.name,`${date.format(fact.at)} · ${fact.voided?'已撤销':fact.pending?'待核对':`${num(fact.amount)} ${source(fact.sourceId)?.unit??''}${fact.days!==undefined?` · ${num(fact.days)} 天`:''}`}`,()=>go('fact',undefined,{key:fact.id,sid:fact.sourceId})));}
  function stats(t){startPage('历史回顾 · '+t.title,'记录只代表留下的事实，不代表全部生活。');
    const rows=periodRows(t), x=totals(t.mode,rows), labels=[['year','今年'],['30','近 30 天'],['all','全部']];
    const ranges=bar(...labels.map(([id,title])=>{const el=b(title,()=>{route.range=id;draw();});el.setAttribute('aria-pressed',String((route.range??'all')===id));return el;}));
    ranges.append(b('自选时段',()=>go('dateRange',t.id,{start:route.start,end:route.end,backTo:route})));if(route.range==='custom')ranges.append(p(`${route.start} 至 ${route.end}`));
    add(ranges,box(h('strong',`${num(x.n)} ${t.unit}`,'future-number'),p(`${x.count} 条有效事实 · ${t.scope.length} 个当前来源${x.days!==undefined?` · ${num(x.days)} 个共同日`:''}`)));
    const used=new Set(t.bindings.map(v=>v.sourceId).filter(Boolean));
    if(used.size)add(h('h3','事实来源'),...Array.from(used).map(id=>source(id)).filter(Boolean).map(src=>row(sourceTitle(src),`${roomTitle(src.roomId)} · ${t.scope.includes(src.id)?'当前口径':'历史口径'}`,()=>go('source',undefined,{sid:src.id}))));
    add(h('h3','已记录的事实'),...(rows.length?factsUI(rows):[p('所选范围内没有记录。改用「全部」，或从历史来源查看。')]));
  }
  function showSource(src){go('source',undefined,{sid:src.id});}
  function sourceIndex(chat){
    const local=!!chat;startPage(local?'聊天里的观察工具':'记录工具',local?`从「${roomTitle(chat)}」进入；查看累计、记录与关联。`:'跨聊天查看生活观察的计数与时迹来源，解绑或停用不会删除事实。');
    const sources=f().sources.filter(src=>!local||src.roomId===chat), grouped=new Map();
    for(const src of sources){const facts=grouped.get(src.roomId)??[];facts.push(src);grouped.set(src.roomId,facts);}
    for(const [id,entries] of grouped){
      if(!local)add(h('h3',roomTitle(id)));
      add(...entries.map(src=>{const n=totals(src.mode,f().facts.filter(x=>x.sourceId===src.id)), linked=topics().filter(t=>t.bindingId===src.id).length;
        return row(sourceTitle(src),`${num(n.n)} ${src.unit} · ${linked?`${linked} 个当前关联`:'无当前关联'}${src.recordable?'':' · 已停用或原位置不可用'}`,()=>showSource(src));}));
    }
    if(!sources.length)add(p(local?'这个聊天还没有观察工具。':'还没有建立记录工具。'));
    if(local)add(b('查看全部聊天的工具',()=>go('tools')));
    add(b('去未来选择观察',()=>{stack=[];route={name:'home'};go('catalog');}));
  }
  function listSource(){const src=source(route.sid);if(!src){startPage('记录工具','这个来源已经不存在。');return;}startPage(sourceTitle(src),`记录工具 · ${roomTitle(src.roomId)}`);
    const current=topics().filter(t=>t.bindingId===src.id), historical=topics().filter(t=>t.bindingId!==src.id&&t.bindings.some(v=>v.sourceId===src.id));
    const all=f().facts.filter(x=>x.sourceId===src.id), total=totals(src.mode,all);
    const recorder=current.find(t=>!t.archived);
    add(box(h('h3','累计已记录'),h('strong',`${num(total.n)} ${src.unit}`,'future-number'),p(`${total.count} 条有效事实${total.days!==undefined?` · ${num(total.days)} 天相聚`:''}${!src.recordable?' · 这个来源不可再直接补记':''}`),bar(
      book().rooms.some(r=>r.id===src.roomId)?b('回到聊天',()=>openRoom(src.roomId)):null,src.recordable&&recorder?b('留下一次记录',()=>record(recorder,src),'primary'):null)),
      box(h('h3','关联观察'),...current.map(t=>row(t.title,t.archived?'当前关联 · 已收起':'当前关联',()=>heading(t))),...historical.map(t=>row(t.title,t.scope.includes(src.id)?'合并统计来源':'历史关联',()=>heading(t))),!current.length&&!historical.length?p('未关联观察。'):null));
    const picker=select([['all','全部'],['valid','有效'],['void','已撤销']],route.filter??'all');
    const find=input('search',route.query??'',{placeholder:'搜索名称、日期、备注'}), start=input('date',route.start??''), end=input('date',route.end??'',{max:today()});
    const results=h('div',undefined,'future-list');
    const refresh=()=>{Object.assign(route,{filter:picker.value,query:find.value,start:start.value,end:end.value});
      if(start.value&&end.value&&start.value>end.value){results.replaceChildren(p('开始日期不能晚于结束日期。'));return;}
      const rows=all.filter(x=>{const day=localDay(x.at);return (!start.value||day>=start.value)&&(!end.value||day<=end.value)&&(picker.value==='all'||(picker.value==='void'?x.voided:!x.voided&&!x.pending))&&searchText(find.value,x.name,x.memo,day,date.format(x.at));});
      results.replaceChildren(...(rows.length?factsUI(rows):[p('没有符合条件的事实。')]));};
    for(const el of [picker,find,start,end])el.addEventListener('input',refresh);
    refresh();add(h('h3','事实记录'),box(bar(field('筛选记录',picker),field('搜索事实',find)),bar(field('起始日期',start),field('结束日期',end))),results);
  }
  function factPage(){const fact=f().facts.find(x=>x.id===route.key&&x.sourceId===route.sid);if(!fact){startPage('真实记录','这条记录已经不存在。');return;}startPage(fact.name,date.format(fact.at)+' · '+roomTitle(fact.roomId));
    add(box(h('strong',fact.voided?'已撤销':fact.pending?'待核对':`${num(fact.amount)} ${source(fact.sourceId)?.unit??''}`,'future-number'),fact.days===undefined?null:p(`这次相聚 ${num(fact.days)} 天`),fact.memo?p(fact.memo,'future-copy-block'):null),bar(fact.noteId?b('查看聊天原记录',()=>openRoom(fact.roomId,fact.noteId)):null,fact.canEdit?b('编辑本条事实',()=>go('editFact',undefined,{key:fact.id,sid:fact.sourceId})):null,fact.canUndo?b('撤销本条记录',()=>go('undo',undefined,{key:fact.id,sid:fact.sourceId})):null));}
  function editFact(){
    const fact=f().facts.find(f=>f.id===route.key&&f.sourceId===route.sid), src=source(route.sid);if(!fact?.canEdit||!src)return;
    startPage('编辑真实记录','修改这次事实本身，不会新增第二条，也不改写以前的设想。');
    const mode=src.mode, named=['named','unique'].includes(mode), time=mode==='time';const on=new Date(fact.startAt??fact.at);
    const title=input('text',fact.name,{maxLength:100,required:named}), memo=input('textarea',fact.memo,{rows:3,maxLength:600});
    const day=input('date',localDay(+on),{required:true,max:today()}), start=input('time',`${String(on.getHours()).padStart(2,'0')}:${String(on.getMinutes()).padStart(2,'0')}`,{required:true});
    const amount=input('number',time?fact.amount*60:mode==='meeting'?fact.days:fact.amount,{min:time?1/60:mode==='meeting'?0:1,step:mode==='count'?1:'any',max:time?1440:mode==='meeting'?366:100000,required:mode!=='meeting'});
    const rows=[field('名称',title),field('发生日期',day),...(time?[field('开始时刻',start),field('实际投入（分钟）',amount)]:mode==='meeting'?[field('这次相聚了几天（可选）',amount)]:mode==='count'?[field('增加数量',amount)]:[]),field('备注',memo)];
    add(box(form(rows,(_,error)=>{
      const data={targetId:fact.id,sourceId:fact.sourceId,title:title.value,text:memo.value,diaryDay:day.value};
      if(time){data.openedAt=Date.parse(`${day.value}T${start.value}:00`);data.capacity=Math.round(amount.valueAsNumber*60000);if(!Number.isFinite(data.openedAt)||data.openedAt+data.capacity>Date.now()){error('日期或时长无效，结束不能晚于现在。');return;}}
      else if(mode==='count')data.capacity=amount.valueAsNumber;
      else if(mode==='meeting'&&amount.value!=='')data.amount=amount.valueAsNumber;
      action('edit_observation_record',data,back);
    },'保存修改')));
  }
  function dateRange(t){
    startPage('统计时间范围','起止日期均包含在范围内。');const start=input('date',route.start??today(),{required:true,max:today()}),end=input('date',route.end??today(),{required:true,max:today()});
    add(box(form([field('开始日期',start),field('结束日期',end)],(_,error)=>{if(start.value>end.value){error('结束日期不能早于开始日期。');return;}Object.assign(route.backTo,{range:'custom',start:start.value,end:end.value});back();},'查看这段时间')));
  }
  function birth(){startPage('出生日期','用于以后的人生图景。修改基础日期不改写过往的寿命设想。');
    const day=input('date',f().birth??'',{required:true,max:today()});
    add(box(form([field('出生日期',day),topic('life').current?p('已有设想仍使用作答时的出生日期。若要更新推算，请保存一条新的回答。'):p('只填生日，不需要先选一个假设寿命。')],()=>action('save_observation_birth',{diaryDay:day.value},back),'保存出生日期')));
  }
  function calendar(){startPage('四季和特别的日子','以今天为起点，数到你在「我的人生」设想的终点。');
    if(!f().calendars.length){add(p('先写下人生设想，不会根据旧问卷年龄推断出生日期。'),b('去回答',()=>ask(topic('life'))));return;}
    add(grid(...f().calendars.map(x=>box(h('h3',x.calendar),promptEstimate({mode:'calendar'},x)))),b('记下我期待的日子',()=>ask(topic('seasons'))));
  }
  function lifeGrid(t){startPage('我的人生方格','已走过的是事实，接下来的方格是此刻的设想。');const unit=route.unit??'年';add(bar(...['年','月','周'].map(n=>{const el=b(n,()=>{route.unit=n;draw();});el.setAttribute('aria-pressed',String(unit===n));return el;})),scaleCells(t.current,unit),b('查看特别的日子',()=>go('calendar',t.id)));}
  function invites(t){startPage('邀请设置 · '+t.title,'补记和重答分别授权；关闭通知不会删除已经发送的消息。');
    const rule=f().rules.find(r=>r.topicId===t.id), enabled=check('邀请我补记真实经历',rule?.record), re=check('过一段时间邀请我重答',rule?.repeat), gap=input('number',rule?.days??f().defaultRepeatDays,{required:true,min:180,max:3650,step:1});
    const room=select(rooms(),rule?.roomId??source(t.bindingId)?.roomId??'life');if(!room.value)room.value='life';
    enabled.control.disabled=!t.bindingId;if(!t.bindingId)enabled.control.checked=false;
    add(box(p(f().invitations?'全局邀请已开启。':'全局邀请目前关闭。'),b('查看全局开关与频率',()=>go('budget'))),box(form([enabled.label,!t.bindingId?p('请先关联记录来源，才能开启补记邀请。'):p('同一观察至少间隔 30 天，仅在近期使用过时邀请。'),re.label,field('重答至少间隔（天）',gap),field('发到哪个聊天',room)],()=>action('set_observation_invites',{targetId:t.id,recordInvite:enabled.control.checked,repeatInvite:re.control.checked,days:gap.valueAsNumber,roomId:room.value},back))));
  }
  function budget(){startPage('生活观察邀请','默认关闭。邀请会发进你选的聊天，并尊重免打扰。');const on=check('允许「未来」发送邀请',f().invitations);
    const days=input('number',f().defaultRepeatDays,{required:true,min:180,max:3650,step:1});
    add(box(form([on.label,field('新规则默认重答间隔（天）',days),p('全局 7 天最多 1 条、30 天最多 2 条。每个观察仍需单独开启补记或重答；已收起的观察不再邀请。'),p('顶部栏通知使用聊天现有的浏览器通知授权；浏览器关闭时不推送。')],()=>action('set_observation_invite_budget',{done:on.control.checked,days:days.valueAsNumber},()=>{notice('已保存邀请设置。');draw();}))),h('h3','各观察的邀请'),...f().rules.map(r=>row(topic(r.topicId)?.title??'观察',`${r.record?'补记 · ':''}${r.repeat?'重答 · ':''}${!r.record&&!r.repeat?'已关闭 · ':''}${roomTitle(r.roomId)}`,()=>go('invites',r.topicId))),h('h3','最近发过的邀请'),...f().deliveries.map(x=>{const n=book().notes.find(n=>n.id===x.noteId);return n?row(topic(x.topicId)?.title??'生活观察',`${date.format(x.at)} · ${x.kind==='record'?'补记':'重答'}邀请`,()=>openRoom(n.roomId,n.id)):p(`${date.format(x.at)} · 此消息已移除`);}));
  }
  function want(t){startPage('我想做些什么','设想不是目标。只有你确认后，才会在「想做」创建一个对象。');
    const type=select([['item','事项'],['dream','梦想'],['goal','目标'],['habit','习惯']]);const title=input('text','',{required:true,maxLength:80}), notes=input('textarea','',{rows:3,maxLength:1000});
    const noteField=field('补充想法（可选）',notes);type.addEventListener('change',()=>{noteField.hidden=type.value==='habit';});
    const items=f().wantLinks.filter(x=>x.topicId===t.id);
    add(box(form([field('想做的类型',type),field('名称',title),noteField,p('习惯先按每周 1 次创建，可以在「想做」里调整。')],()=>action('add_observation_want',{targetId:t.id,title:title.value,text:noteField.hidden?'':notes.value,itemKind:type.value},id=>{notice('已创建并关联到想做。');showWant(id);}))));
    for(const x of items){const linked=book().tasks.find(y=>y.id===x.targetId)??book().want?.habits.find(y=>y.id===x.targetId)??book().want?.dreams.find(y=>y.id===x.targetId);if(linked)add(row(linked.title,'打开已关联的想做',()=>showWant(x.targetId)));}
  }
  function draw(){
    const data=f();root.hidden=!data;$('future-legacy').hidden=!!data;if(!data){root.replaceChildren();return;}previousView=data;
    root.replaceChildren();queueMicrotask(controls);const t=topic(route.id);
    switch(route.name){
      case 'home':return home(); case 'catalog':return catalog(); case 'addReview':return addReview(); case 'allHistory':return allHistory(); case 'manage':return manageAll(); case 'custom':return custom(); case 'budget':return budget(); case 'chatTools':return sourceIndex(route.chat); case 'tools':return sourceIndex(); case 'people':return people(); case 'person':return person(); case 'drafts':return draftsPage(); case 'calendar':return calendar(); case 'birth':return birth();
      case 'survey':startPage('偶尔问问自己','六个可选问题。不知道、跳过或随时退出都可以，已保存的回答不会丢失。');add(box(p('人生、相遇、阅读、创作、现在的阶段、对未来的想法。'),b('开始可选问卷',nextSurvey,'primary')));return;
      case 'source':return listSource(); case 'fact':return factPage(); case 'editFact':return editFact();
      case 'undo':startPage('撤销这条真实记录','只撤销这一条，不影响设想、其他记录或历史回答。');add(b('确认撤销',()=>action('undo_observation_record',{targetId:route.key,sourceId:route.sid},back),'primary mutation'));return;
      case 'surveyDone':startPage('问卷到这里就好','保存过的回答会留在各个观察下面。');add(b('回到未来',()=>{stack=[];replace('home');},'primary'));return;
    }
    if(!t){stack=[];route={name:'home'};return home();}
    switch(route.name){
      case 'detail':return detail(t); case 'answer':return answer(t); case 'confirm':return confirmAnswer(t); case 'manageOne':return manageOne(t); case 'history':return history(t);
      case 'snapshot':return snapshot(t); case 'compare':return compare(t); case 'currentComparison':return currentComparison(t); case 'scenario':return scenario(t); case 'bind':return binding(t); case 'record':return recordPage(t);
      case 'stats':return stats(t); case 'dateRange':return dateRange(t); case 'lifeGrid':return lifeGrid(t); case 'invites':return invites(t); case 'want':return want(t);
      case 'withdraw':startPage('撤回当前设想','撤回会成为一条新的历史记录。此前的设想和事实都保留。');add(b('确认撤回',()=>action('save_observation_answer',{targetId:t.id,state:'withdrawn'},()=>{draftQueue.delete(t.id);replace('detail',t.id);}),'primary mutation'));return;
      case 'unbind':startPage('解除记录关联','原聊天、工具和事实不删除。解绑后不再计入当前观察；仍能从历史来源查看。');add(b('确认解除关联',()=>action('unbind_observation_source',{targetId:t.id},()=>replace('detail',t.id)),'primary mutation'));return;
      case 'discardDraft':startPage('清除这份草稿？','只清除未完成的草稿，不改变已经保存的回答或事实。');add(b('确认清除草稿',()=>action('save_observation_draft',{targetId:t.id,state:'discard'},()=>{draftQueue.delete(t.id);back();notice('草稿已清除。');}),'primary mutation'));return;
    }
  }
  function fromChat(room,event){
    stack=[];route={name:'chatTools',chat:room,section:'chat'};
    const info=event?.future,t=topic(info?.topicId);
    if(t&&info.kind==='repeat'){ask(t,{fromChat:true,chat:room,invitation:event.id});return;}
    if(t&&info.kind==='record'){const src=source(info.sourceId);if(src?.recordable&&t.bindingId===src.id){record(t,src,{chat:room,invitation:event.id});return;}notice('邀请里的关联已更新，以下是当前观察。');heading(t);return;}
    present();
  }
  return {fromHistory:(id,key)=>{stack=[];route={name:'home'};go('snapshot',id,{key,section:'past',fromPast:true});},draw,wakeDrafts,flushDraft,captureView:()=>({route,stack:[...stack]}),restoreView:view=>{({route,stack}=view);present();},openTopic:id=>{stack=[];route={name:'home'};go('detail',id);},update:()=>{if(f()!==previousView&&!['answer','scenario','confirm','record','custom','person','bind','invites','budget','want','catalog','editFact','dateRange','birth'].includes(route.name))draw();},home:()=>{stack=[];route={name:'home'};present();},fromChat,reset:()=>{generation++;clearTimeout(draftTimer);draftQueue.clear();stack=[];route={name:'home'};previousView=undefined;root.replaceChildren();}};
}
