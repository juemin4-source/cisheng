import { $, node, defaultPortrait, isLifeV02, lifeAmbient, lifeIcon, time } from './workspace.js';

const labels={home:'想做',intro:'写下想做的',dreams:'梦想与目标',dream:'梦想',item:'想做的事',items:'想做的事',drawers:'我的抽屉',drawer:'抽屉',plan:'时间余额',planEdit:'编辑本周规划',history:'时迹与历史',search:'搜索想做',edit:'新建 / 编辑',now:'此刻',start:'开始计时',stop:'收工',trace:'时迹详情',habits:'习惯',habit:'习惯详情',habitEdit:'新建 / 编辑习惯',rule:'聊天与提醒',measure:'成果进度',link:'添加关联',chatNew:'新建聊天'};
const kindName={dream:'梦想',goal:'目标',item:'想做的事',drawer:'抽屉',habit:'习惯'};
const periods={day:'每天',week:'每周',month:'每月'};
const states=['想做','进行中','搁置','完成','放下'];
const numeric=n=>Number(n.toFixed(3));
const hours=ms=>`${Number((ms/3600000).toFixed(2))}h`;
const clock=ms=>{const n=Math.floor(Math.max(0,ms||0)/1000);return [Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(x=>String(x).padStart(2,'0')).join(':');};
const sum=(arr,key)=>arr.reduce((n,t)=>n+(key?t.periods?.[key]??0:t.elapsedMs??0),0);
const el=(tag,text,cls)=>node(tag,text,cls);
const div=(cls,...children)=>box('div',cls,children);
function box(tag,cls,children){const e=el(tag,undefined,cls);e.append(...children.flat(Infinity).filter(x=>x instanceof Node||typeof x==='string'&&x.length>0));return e;}
const small=t=>el('small',t);
const p=t=>el('p',t);
const card=(...children)=>div('want-card',...children);
const line=(...children)=>div('want-actions',...children);
const empty=t=>div('want-empty',p(t));
function btn(title,change,cls='want-button',disabled=false){const b=el('button',title,cls);b.type='button';b.disabled=disabled;b.addEventListener('click',change);return b;}
const link=(title,run)=>btn(title,run,'want-link');
const act=(title,run,primary=false)=>btn(title,run,`want-button mutation${primary?' primary':''}`);
function art(src){const img=el('img');img.src=src;img.alt='';return img;}
function input(value='',attrs={}){const e=el('input');Object.assign(e,{value},attrs);return e;}
function select(pairs,value=''){const e=el('select');for(const [k,n] of pairs){const o=el('option',n);o.value=k;e.append(o);}e.value=String(value);return e;}
function field(label,control){return box('label','want-field',[el('span',label),control]);}
function progress(value,target){const m=el('progress',`${value} / ${target}`,'want-progress');m.max=target||1;m.value=value??0;return m;}
function block(title, action, ...children){return box('section','want-section',[div('want-section-head',el('h3',title),action),...children]);}
function homeRole(role, section){if(section)section.dataset.homeRole=role;return section;}
function row(symbol,title,subtitle,opener,extra){const open=btn('',opener,'want-open');open.append(div('want-icon',symbol),div('want-row-text',el('strong',title),subtitle&&small(subtitle)),el('span','›','want-chevron'));return div('want-row',open,extra);}
function hero(k,title,desc,metric){return div('want-feature',el('span',k,'want-kicker'),el('h3',title),desc&&p(desc),metric);}
function form(controls,save,cancel,saveLabel='保存'){
  const submit=el('button',saveLabel,'want-button primary mutation');submit.type='submit';
  const f=box('form','want-form',[...controls,line(link('取消',cancel),submit)]);
  f.addEventListener('submit',e=>{e.preventDefault();if(!submit.disabled)save();});return f;
}
const fieldTitle=(value='')=>input(value,{required:true,maxLength:80,placeholder:'写下来'});
const nfield=(value,min=0,step='0.001',max=1e9)=>input(String(value),{type:'number',min:String(min),max:String(max),step,required:true});
const footer=()=>div('want-footer');

export function createWantDo({book,run,show,notice,openRoom,elapsed,controls,openObservation,resetElastic}){
  const root=$('want-do'), workspace=$('workspace');
  const homeScroll=new Map();
  let restoreFrame=0;
  const mutablePages=new Set(['edit','intro','rule','planEdit','habitEdit','start','stop','trace','measure','link','chatNew']);
  let route={page:'home'}, stack=[], view='全览', query='', status='全部', modal=null, lastSignature='', wishBuffer=[], wishStep=0;
  let traceFilter='';
  const B=()=>book(), W=()=>B()?.want;
  const dreams=()=>W()?.dreams??[], habits=()=>W()?.habits??[], drawers=()=>B()?.drawers??[], items=()=>B()?.tasks??[], traces=()=>B()?.traces??[], notes=()=>B()?.notes??[];
  const find=(arr,id)=>arr.find(x=>x.id===id), dream=id=>find(dreams(),id), habit=id=>find(habits(),id), drawer=id=>find(drawers(),id), item=id=>find(items(),id), trace=id=>find(traces(),id);
  const lineage=id=>{const keys=[];for(let d=drawer(id);d&&d.id!=='u'&&!keys.includes(d.id);d=drawer(d.parentId))keys.push(d.id);return keys;};
  const path=id=>lineage(id).reverse().map(k=>drawer(k).title).join(' / ')||'暂时放这';
  const state=t=>t.done?'完成':t.state&&t.state!=='完成'?t.state:'想做';
  const live=t=>!['完成','搁置','放下'].includes(state(t));
  const drawable=(existing='')=>drawers().filter(d=>d.id!=='u'&&(!d.archived||d.id===existing));
  const drawOptions=(existing='u')=>select([['u','暂时不归类'],...drawable(existing).map(d=>[d.id,path(d.id)+(d.archived?'（已归档）':'')])],existing||'u');
  const drawerTraces=id=>traces().filter(t=>t.lineage?.includes(id));
  const itemTraces=id=>traces().filter(t=>t.taskId===id||item(t.taskId)?.parentId===id);
  const dreamTraces=id=>{const tasks=new Set(items().filter(t=>t.dreamIds?.includes(id)).map(t=>t.id));return traces().filter(t=>t.dreamIds?.includes(id)||tasks.has(t.taskId)||tasks.has(item(t.taskId)?.parentId));};
  const plan=()=>W().plans.find(p=>p.week===W().week);
  const rules=id=>W().rules.find(r=>r.objectId===id)??{roomId:'life',enabled:false,days:dream(id)?30:habit(id)?1:7,time:'09:00'};
  const chatOf=id=>B().rooms.some(r=>r.id===rules(id).roomId)?rules(id).roomId:'life';
  const getTitle=(page=route.page)=>labels[page];
  const send=(op,fields={},callback=()=>draw(true))=>{
    const startedOn=route, error=root.querySelector('.want-error');if(error)error.hidden=true;
    // A phone write can finish after the user has opened a different form. Do not remount that form.
    void run({op,...fields},id=>{if(route===startedOn)callback(id);},(text,code)=>{
      if(!error||!root.contains(error)){notice(text,true);return;}
      const context=op==='save_want_drawer'?'名称已存在，或选中的上级会形成循环。':op==='archive_want_drawer'?'请先收工，或先恢复上级抽屉。':op==='convert_want_item'?'先处理子事项；已有成果口径的目标不能转换。':op==='save_want_plan'?'这份规划有重叠、超出容量，或已跨周；请核对后重新打开规划。':op==='save_want_habit'||op==='save_want_goal_measure'?'已有历史，不能修改计量单位或记录类型。':op==='remove_empty_want_drawer'?'抽屉仍有关联，未移除任何记录。':undefined;
      error.textContent=code==='CONFLICT'&&context?context:text;error.hidden=false;error.focus({preventScroll:true});error.scrollIntoView({block:'nearest'});
    });
  };
  const success=t=>{draw(true);notice(t);};
  function restoreScroll(scroll){
    cancelAnimationFrame(restoreFrame);
    workspace.scrollTo({top:scroll,behavior:'instant'});
    const applied=workspace.scrollTop;
    // Decorators run in microtasks and can expand the scroll range on a tab switch.
    // Retry only if the initial position was clamped and no newer scroll took over.
    if(Math.abs(applied-scroll)>1)restoreFrame=requestAnimationFrame(()=>{
      if(root.getClientRects().length&&workspace.scrollTop===applied)workspace.scrollTo({top:scroll,behavior:'instant'});
    });
  }
  function leave(){
    cancelAnimationFrame(restoreFrame);
    if(route.page==='home'&&root.getClientRects().length)homeScroll.set(view,workspace.scrollTop);
  }
  function transition(next,scroll=0){
    resetElastic();route=next;lastSignature='';show();
    root.querySelector('h2')?.focus({preventScroll:true});restoreScroll(scroll);
  }
  function go(page,params={}){
    const scroll=workspace.scrollTop;
    leave();stack.push({route,scroll,view,query,status,traceFilter});
    if(page==='items')status='全部';
    if(page==='history')traceFilter='';
    if(page==='search')query='';
    transition({page,...params});
  }
  function back(){
    const previous=stack.pop();
    if(!previous){home();return;}
    ({view,query,status,traceFilter}=previous);
    transition(previous.route,previous.scroll);
  }
  function reset(){cancelAnimationFrame(restoreFrame);route={page:'home'};stack=[];view='全览';query='';status='全部';traceFilter='';lastSignature='';homeScroll.clear();closeMenu();}
  function home(){leave();closeMenu();stack=[];transition({page:'home'},homeScroll.get(view)??0);}
  function open(type,id){
    if(!W())return;
    leave();stack=[{route:{page:'home'},scroll:homeScroll.get(view)??0,view,query,status,traceFilter}];
    transition({page:type,id});
  }
  function object(id){if(dream(id))open('dream',id);else if(habit(id))open('habit',id);else if(item(id))open('item',id);else notice('原记录已不在，聊天保留发送时的快照。');}
  function closeMenu(){if(modal?.open)modal.close();modal?.remove();modal=null;}
  function create(){
    closeMenu();modal=el('dialog',undefined,'want-dialog');const h=el('h2','新建');h.id='want-create-title';modal.setAttribute('aria-labelledby',h.id);
    modal.append(h,div('want-create-grid',...Object.entries(kindName).map(([k,title])=>btn(title,()=>{closeMenu();k==='habit'?go('habitEdit'):edit(k);}))),link('取消',closeMenu));
    const d=modal;d.addEventListener('close',()=>{if(modal===d){d.remove();modal=null;}});document.body.append(modal);modal.showModal();
  }
  const edit=(kind,id='',params={})=>go('edit',{kind,id,...params});
  const itemList=(unfiled=false)=>go('items',{unfiled});
  const toHistory=()=>go('history');
  function start(fields={}){
    if(B()?.session){go('now');notice('还有一次计时，收工后才能开始新的。');return;}
    const options={roomId:fields.taskId?chatOf(fields.taskId):fields.habitId?chatOf(fields.habitId):'life',...fields};
    send('start_session',options,()=>{go('now');notice('已开始计时');});
  }
  function toggle(){const s=B().session;if(!s)return;send(s.running?'pause_session':'resume_session',{sessionId:s.id});}
  function stop(){const s=B().session;if(!s)return;const reveal=()=>go('stop',{sessionId:s.id});s.running?send('pause_session',{sessionId:s.id},reveal):reveal();}
  function forDrawer(d){start({title:d.title,drawerId:d.id});}
  function forItem(t){
    const session=B().session;
    if(session?.taskId!==t.id){start({taskId:t.id});return;}
    if(session.running)go('now');else send('resume_session',{sessionId:session.id},()=>go('now'));
  }
  function recordHabit(id,sourceId='',roomId=''){
    const h=habit(id);if(!h||h.archived)return;
    if(h.condition.mode==='time'){start({habitId:id,...(roomId?{roomId}:{}),...(sourceId?{sourceId}:{})});return;}
    send('record_want_habit',{targetId:id,...(sourceId?{sourceId}:{})},()=>success('已记录一次'));
  }
  const dr=(d,quick=false)=>{
    const children=drawers().filter(x=>x.parentId===d.id&&!x.archived).length, ts=sum(drawerTraces(d.id)), count=items().filter(t=>lineage(t.drawerId).includes(d.id)&&live(t)).length;
    const detail=quick?[count?`${count} 件`:'',children?`${children} 个子抽屉`:'',ts?hours(ts):''].filter(Boolean).join(' · '):`${children} 个子抽屉 · ${hours(ts)} 已记录${d.archived?' · 已归档':''}`;
    return row(defaultPortrait(d.art,'want-drawer-symbol','box'),d.title,detail,()=>go('drawer',{id:d.id}),quick&&!d.archived&&startButton('▷',()=>forDrawer(d),`开始计时：${d.title}`));
  };
  const ir=t=>row(t.kind==='goal'?'◎':'○',t.title,[state(t),t.drawerId!=='u'?path(t.drawerId):'',t.bookmark].filter(Boolean).join(' · '),()=>go('item',{id:t.id}));
  const wr=d=>row('◇',d.title,`${items().filter(t=>t.dreamIds?.includes(d.id)).length} 个关联目标 · ${d.state}`,()=>go('dream',{id:d.id}));
  const sr=t=>row('◷',t.title,`${new Date(t.at).toLocaleDateString('zh-CN')} · ${t.confirmed?clock(t.elapsedMs):'待核对'} · ${t.pathAt??path(t.drawerId)}`,()=>go('trace',{id:t.id}));
  const rows=(arr,draw,none='这里还没有记录。')=>arr.length?arr.map(x=>draw(x)):empty(none);
  const startButton=(title,cb,aria)=>{const b=act(title,cb);if(aria)b.setAttribute('aria-label',aria);return b;};
  const habitAction=h=>h.condition.mode==='time'?'开始计时':h.condition.mode==='check'?'记录完成':`+${h.condition.step} ${h.condition.unit}`;
  const hr=h=>div('want-habit-row',row(h.condition.mode==='time'?'◷':h.condition.mode==='count'?'＋':'✓',h.title,`${h.archived?'已暂停 · ':''}${periods[h.condition.period]} · ${h.value} / ${h.condition.target} ${h.condition.unit}`,()=>go('habit',{id:h.id}),!h.archived&&act(habitAction(h),()=>recordHabit(h.id))),progress(h.value,h.condition.target));
  function resumeCard(){
    const resume=[...items().filter(t=>live(t)&&t.bookmark&&!drawer(t.drawerId)?.archived).map(t=>[t.title,t.bookmark,t.updatedAt??0,()=>forItem(t)]),
      ...drawable().filter(d=>d.checkpoint).map(d=>[d.title,d.checkpoint,d.updatedAt??0,()=>forDrawer(d)])].sort((a,b)=>b[2]-a[2])[0];
    if(resume)return block('上次做到这里',null,card(line(div('want-grow',el('strong',resume[0]),p(resume[1])),act('续上',resume[3],true))));
    const t=traces().find(t=>!drawer(t.drawerId)?.archived);
    if(!t)return null;
    return block('最近活动',null,card(line(el('strong',t.title,'want-grow'),act('继续',()=>{
      const h=habit(t.habitId),object=item(t.taskId);
      if(h&&!h.archived&&h.condition.mode==='time')return recordHabit(h.id);
      if(object&&!object.done&&!drawer(object.drawerId)?.archived)return forItem(object);
      start({title:t.title==='无名时迹'?'':t.title,drawerId:t.drawerId});
    }))));
  }
  function onHome(){
    const full=view==='全览', goals=items().filter(t=>t.kind==='goal'), ordinary=items().filter(t=>t.kind!=='goal');
    const recent=ordinary.filter(live).sort((a,b)=>(b.updatedAt??b.createdAt??0)-(a.updatedAt??a.createdAt??0));
    const tabGroup=div('want-tabs',...['全览','梦想','目标','习惯'].map(v=>btn(v,()=>{if(view===v)return;leave();resetElastic();view=v;draw(true);root.querySelector('.want-chip.current')?.focus({preventScroll:true});restoreScroll(homeScroll.get(v)??0);},`want-chip${view===v?' current':''}`)));
    tabGroup.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===view)));
    const invite=!dreams().length&&full&&!W().skipped;
    const unfiled=traces().filter(t=>t.drawerId==='u');
    const grid=div('want-home-grid',
      (full||view==='梦想')&&homeRole('dream',invite?lifeAmbient(div('want-invite',!isLifeV02()&&art('/media/decor_drawer_header_desktop.png'),small('此生的梦想'),el('h3','这辈子，有什么想做的事？'),line(btn('写下梦想',()=>{wishBuffer=[];wishStep=0;go('intro');},'primary want-button'),link('以后再说',()=>send('skip_want_intro')))),'lake'):
        block('此生的梦想',link('全部',()=>go('dreams')),dreams().length&&div('want-dream-grid',...dreams().slice(0,full?2:undefined).map(d=>{const b=btn('',()=>go('dream',{id:d.id}),'want-dream-tile');b.append(isLifeV02()?div('want-dream-art',lifeIcon('spark')):el('span','◇　⚑','want-dream-art'),el('strong',d.title),small(d.state));return b;})),(!dreams().length?card(p('梦想可以以后再写。'),link('＋ 梦想',()=>edit('dream'))):link('＋ 梦想',()=>edit('dream'))))),
      full&&homeRole('recent',resumeCard()),full&&homeRole('drawers',block('我的抽屉',link('管理',()=>go('drawers')),div('want-drawer-grid',...drawable().filter(d=>!d.parentId).map(d=>dr(d,true)),btn('＋ 新建抽屉',()=>edit('drawer'),'want-add-tile')))),
      (full||view==='目标')&&homeRole('goals',block('正在推进',link('全部',()=>go('dreams')),rows(goals.filter(live).slice(0,full?3:undefined),t=>div('',ir(t),t.measure&&progress(outcome(t),t.measure.target)),'还没有正在推进的目标。'),link('＋ 目标',()=>edit('goal')))),
      (full||view==='习惯')&&homeRole('habits',block('想坚持的事',link('全部',()=>go('habits')),rows(habits().filter(h=>!h.archived).slice(0,full?3:undefined),hr,'还没有习惯。'),link('＋ 习惯',()=>go('habitEdit')))),
      full&&homeRole('tasks',block('最近想做的',link('查看全部',()=>itemList()),rows(recent.slice(0,3),ir,'想做的事可以先写下来，不用立刻分类。'),link('＋ 记一件事',()=>edit('item')))),
      full&&homeRole('foot',div('want-footer-grid',row('▤','暂时放这',`${items().filter(t=>t.drawerId==='u').length} 件 · ${hours(sum(unfiled))}`,()=>itemList(true)),row('◴','时间余额',plan()?`${plan().capacity}h 本周`:'尚未开启',()=>go('plan')),row('◷','时迹与历史',`${traces().length} 条记录`,toHistory))));
    grid.dataset.layout=full?'full':'filter';
    return [tabGroup,grid];
  }
  function onIntro(){
    const prompts=['这辈子，有什么特别想做的事？','最近一年，有什么想实现的？','有什么事情，你想经常做？'];
    const choices=[['拥有自己的工作室','写一本书','去世界各地看看','多陪陪家人','做一款自己的游戏'],['完成一个作品','读完20本书','学会一门乐器','去一次旅行'],['每天读书','每天喝水','运动','写日记']];
    const kind=['dream','goal','habit'][wishStep], title=input('',{maxLength:80,placeholder:'我想……'});
    title.setAttribute('aria-label','输入自己的想法');
    function add(value){const t=value.trim();if(t&&!wishBuffer.some(x=>x.title===t&&x.kind===kind))wishBuffer.push({title:t,kind});}
    function next(keep){if(keep)add(title.value);if(wishStep<2){wishStep++;draw(true);}else send('write_first_wishes',{wishes:wishBuffer},home);}
    const f=div('want-cold-input',title,btn('＋ 添加',()=>{add(title.value);draw(true);}));title.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();add(title.value);draw(true);}});
    return [hero(`${wishStep+1} / 3 · 可跳过`,prompts[wishStep],'只写名字就好，条件和提醒可以以后再设置。'),f,div('want-tabs',...choices[wishStep].map(c=>btn(c,()=>{add(c);draw(true);},'want-chip'))),
      ...wishBuffer.filter(x=>x.kind===kind).map(w=>card(line(el('strong',w.title,'want-grow'),link('移除',()=>{wishBuffer=wishBuffer.filter(x=>x!==w);draw(true);})))),
      line(wishStep>0&&link('上一步',()=>{add(title.value);wishStep--;draw(true);}),link('跳过',()=>next(false)),btn(wishStep===2?'完成':'下一步',()=>next(true),'primary want-button'))];
  }
  function journey(id){
    const byNote=new Set(notes().filter(n=>n.want?.objectId===id).map(n=>n.id));
    const links=(B().chatTaskLinks??[]).filter(l=>l.taskId===id), cards=new Set(links.map(l=>l.cardId));
    const sources=new Set(links.map(l=>l.sourceId).filter(Boolean));
    const visible=n=>B().rooms.some(r=>r.id===n.roomId)&&!B().chat?.settings.some(c=>c.roomId===n.roomId&&c.hidden);
    const ns=notes().filter(n=>visible(n)&&(byNote.has(n.id)||byNote.has(n.replyTo)||cards.has(n.id)||sources.has(n.id)||cards.has(n.replyTo)));
    const entries=[...W().journey.filter(j=>j.objectId===id).map(j=>({at:j.at,text:j.text})),...ns.map(n=>({...n,chat:true}))].sort((a,b)=>b.at-a.at);
    const chatRow=(j,label)=>row('▢',j.text,[label,B().rooms.find(r=>r.id===j.roomId)?.title].filter(Boolean).join(' · '),()=>openRoom(j.roomId,j.id));
    const detach=cardId=>link('解除关联',()=>{if(confirm('解除这条想做关联？原始消息、事项和时迹仍会保留。'))send('unlink_chat_task',{targetId:cardId},()=>success('已解除想做关联。'));});
    const cardLink=(id,content)=>{const group=div('want-linked',content,detach(id));group.dataset.chatCardId=id;return group;};
    for(const l of links)if(!ns.some(n=>n.id===l.cardId))entries.push({id:l.cardId,hiddenCard:true});
    return block('旅程 · 关联对话与变化',null,rows(entries,j=>j.hiddenCard?cardLink(j.id,small('想做卡已从聊天移除或隐藏')):
      !j.chat?card(small(time(j.at).textContent),p(j.text)):
      cards.has(j.id)?cardLink(j.id,chatRow(j,'想做卡')):chatRow(j,sources.has(j.id)?'原始消息':cards.has(j.replyTo)?j.kind==='trace'?'时迹回复':'聊天回复':''),'还没有变化记录。'));
  }
  function ruleLine(id){const r=rules(id),chat=B().rooms.find(z=>z.id===chatOf(id));return card(line(div('want-grow',el('strong','聊天与提醒'),small(`${chat?.title??'生活'} · ${r.enabled?habit(id)?`${periods[habit(id).condition.period]} · ${r.time}`:`每 ${r.days} 天 · ${r.time}`:'提醒未开启'}`)),link('去聊天',()=>openRoom(chatOf(id))),btn('设置',()=>go('rule',{id}))));}
  function onDream(d){
    const goals=items().filter(t=>t.dreamIds?.includes(d.id)), ds=d.drawerIds.map(drawer).filter(Boolean), ts=dreamTraces(d.id);
    return [hero(d.state,d.title,d.why),journey(d.id),line(btn('编辑',()=>edit('dream',d.id)),statePick(d.id,d.state,['持续追求',...states.slice(1)])),ruleLine(d.id),
      block('阶段目标',link('＋ 新建',()=>edit('goal','',{dreamId:d.id})),rows(goals,t=>div('want-linked',ir(t),link('解除关联',()=>send('link_want_dream',{targetId:d.id,destinationId:t.id,itemKind:'goal',done:false}))),'可以不拆解梦想，也可以关联已有目标。'),link('关联已有目标',()=>go('link',{id:d.id,kind:'goal'}))),
      block('相关活动抽屉',link('＋ 关联',()=>go('link',{id:d.id,kind:'drawer'})),rows(ds,f=>div('want-linked',dr(f),link('解除关联',()=>send('link_want_dream',{targetId:d.id,destinationId:f.id,itemKind:'drawer',done:false}))),'活动归属与梦想独立。')),
      block('真实投入',null,card(el('strong',clock(sum(ts)),'want-value')),rows(ts,sr,'还没有关联时迹。'))];
  }
  function statePick(id,value,options,active=false){
    const s=select(options.map(t=>[t,t]),value);s.setAttribute('aria-label','状态');
    if(active&&value!=='完成')s.querySelector('option[value="完成"]').disabled=true;
    s.addEventListener('change',()=>{const next=s.value;s.value=value;send('set_want_state',{targetId:id,state:next});});
    return field('状态',s);
  }
  function outcomeFacts(t){const ids=new Set(W().outcomes[t.id]??[]);return W().facts.filter(f=>ids.has(f.id));}
  function outcome(t){return numeric(outcomeFacts(t).filter(f=>!f.voided).reduce((n,f)=>n+f.amount,0));}
  function onItem(t){
    const goal=t.kind==='goal', ts=itemTraces(t.id), g=item(t.parentId), active=B().session?.taskId===t.id?B().session:null;
    return [hero(`${goal?'阶段目标':'想做的事'} · ${state(t)}`,t.title,t.description),
      line(btn('编辑 / 移动',()=>edit(goal?'goal':'item',t.id)),statePick(t.id,state(t),states,!!active)),
      card(line(div('want-grow',small('活动归属'),el('strong',path(t.drawerId))),t.drawerId!=='u'&&drawer(t.drawerId)&&link('打开抽屉',()=>go('drawer',{id:t.drawerId})),g&&link(`所属目标：${g.title}`,()=>go('item',{id:g.id})))),
      ruleLine(t.id),t.bookmark&&card(small('上次做到这里'),p(t.bookmark)),
      block('实际投入',null,card(el('strong',clock(sum(ts)),'want-value'))),
      goal&&block('成果进度',link('设置 / 记录',()=>go('measure',{id:t.id})),t.measure?card(el('strong',`${outcome(t)} / ${t.measure.target} ${t.measure.unit}`,'want-value'),progress(outcome(t),t.measure.target)):empty('可按成果量化，也可以不设置。成果不等于投入时长。')),
      goal&&block('下一步',link('＋ 添加',()=>edit('item','',{parentId:t.id,drawerId:t.drawerId})),rows(items().filter(j=>j.parentId===t.id),ir,'没有子事项。')),
      block('时迹',null,rows(ts,sr)),journey(t.id),link(goal?'转为普通事项':'提升为目标',()=>send('convert_want_item',{targetId:t.id})),
      line((active||!t.done&&!drawer(t.drawerId)?.archived)&&act(active?(active.running?'查看计时':'继续计时'):(t.bookmark?'续上':'开始计时'),()=>forItem(t),true),!t.done&&(active?small('收工后可标为完成'):act('完成事项',()=>send('set_want_state',{targetId:t.id,state:'完成'}))))];
  }
  function onDrawer(d){
    const ts=drawerTraces(d.id), children=drawers().filter(f=>f.parentId===d.id), belongs=items().filter(t=>t.drawerId===d.id);
    const removable=!children.length&&!belongs.length&&!ts.length&&!traces().some(t=>t.originalClassification?.lineage.includes(d.id))&&!dreams().some(z=>z.drawerIds.includes(d.id))&&
      !habits().some(h=>h.versions.some(v=>v.condition.drawerId===d.id))&&!W().plans.some(p=>p.allocations.some(a=>a.drawerId===d.id))&&B().session?.drawerId!==d.id;
    return [hero(d.archived?'已归档 · '+path(d.id):path(d.id),d.title,'含子抽屉的已记录时长',el('strong',clock(sum(ts)),'want-value')),
      d.checkpoint&&card(line(div('want-grow',small('上次做到这里'),p(d.checkpoint)),!d.archived&&act('续上',()=>forDrawer(d),true))),
      line(btn('编辑 / 移动',()=>edit('drawer',d.id)),!d.archived&&act('开始计时',()=>forDrawer(d),true)),
      block('子抽屉',!d.archived&&link('＋ 新建',()=>edit('drawer','',{parentId:d.id})),rows(children,dr,'没有子抽屉。')),
      block('想做的事',!d.archived&&link('＋ 添加',()=>edit('item','',{drawerId:d.id})),rows(belongs,ir,'没有事项。')),
      block('实际时迹',null,rows(ts,sr)),line(link(d.archived?'恢复抽屉':'归档抽屉',()=>{if(d.archived||confirm('归档此抽屉和它的子抽屉？历史时迹保留。'))send('archive_want_drawer',{targetId:d.id,done:!d.archived});}),
        removable?link('移除空抽屉',()=>{if(confirm('只移除这个没有记录的空抽屉？'))send('remove_empty_want_drawer',{targetId:d.id},back);}):small('有记录或关联的抽屉不能移除。'))];
  }
  function onEdit(){
    const {kind,id}=route, obj=kind==='dream'?dream(id):kind==='drawer'?drawer(id):item(id), title=fieldTitle(obj?.title), info=el('textarea');
    info.value=obj?.why??obj?.description??'';info.maxLength=1600;info.rows=4;
    const choices=kind==='drawer'?select([['','一级抽屉'],...drawable(obj?.parentId).filter(d=>!lineage(d.id).includes(id)).map(d=>[d.id,path(d.id)])],obj?.parentId??route.parentId??''):
      drawOptions(obj?.drawerId??route.drawerId??'u');
    const parent=select([['','无所属目标'],...items().filter(t=>t.kind==='goal').map(t=>[t.id,t.title])],obj?.parentId??route.parentId??'');
    const d=select([['','不关联'],...dreams().map(d=>[d.id,d.title])],route.dreamId??'');
    const optional=box('details','want-optional',[el('summary','补充一点信息（选填）'),field(kind==='dream'?'为什么想做？':'备注',info),
      kind!=='dream'&&field('放进抽屉',choices),kind==='item'&&field('所属目标',parent),kind==='goal'&&!id&&field('关联梦想',d)]);
    optional.open=!!(obj?.description||obj?.why||route.drawerId||route.parentId||route.dreamId||id&&kind!=='dream');
    return form([field(kind==='drawer'?'给抽屉起个名字':kind==='dream'?'这辈子想做什么？':'想做什么？',title),
      kind==='drawer'?field('上级抽屉（选填）',choices):optional],()=>{
      const base={targetId:id,title:title.value};
      if(kind==='drawer')send('save_want_drawer',{...base,parentId:choices.value},k=>id?back():transition({page:'drawer',id:k}));
      else if(kind==='dream')send('save_want_dream',{...base,text:info.value},k=>id?back():transition({page:'dream',id:k}));
      else send('save_want_item',{...base,text:info.value,itemKind:kind,drawerId:choices.value,parentId:kind==='item'?parent.value:'',...(!id&&d.value?{ids:[d.value]}:{})},k=>id?back():transition({page:'item',id:k}));
    },back);
  }
  function onPlan(){
    const current=plan(), assigned=current?.allocations.reduce((n,a)=>n+a.hours,0)??0;
    const assignedIds=new Set(current?.allocations.map(a=>a.drawerId));
    const matches=id=>traces().filter(t=>t.lineage?.find(k=>assignedIds.has(k))===id);
    return [current?hero('本周预计可支配 · '+current.week,`${current.capacity}h`,`已分配 ${numeric(assigned)}h · 留白 ${numeric(current.capacity-assigned)}h`,progress(assigned,current.capacity)):
      hero('可选规划','给接下来的一周，留些时间。','只分配你预计可支配的时间，不是一天 24 小时的账单。'),
      current&&block('规划与实际',null,rows(current.allocations,a=>card(el('strong',a.label),p(`计划 ${a.hours}h · 本周实际 ${hours(sum(matches(a.drawerId),'本周'))}${drawer(a.drawerId)?.archived?' · 已归档':''}`)),'本周全部留白。')),
      card(p(`本周全部已确认投入 ${hours(sum(traces(),'本周'))}（含未分类）。规划留白不等于真实剩余时间。`)),
      line(act(current?'调整本周规划':'开始规划',()=>go('planEdit'),true)),
      block('历史版本',null,rows(W().plans,z=>row('◴',z.at?time(z.at).textContent:'旧版周规划',`${z.week} · 容量 ${z.capacity}h · 分配 ${numeric(z.allocations.reduce((n,a)=>n+a.hours,0))}h`,()=>go('planVersion',{id:z.id})),'还没有规划版本。'))];
  }
  function onPlanEdit(){
    const old=plan(), week=W().week, cap=nfield(old?.capacity??40,0,'0.1',168), summary=el('p','','want-plan-summary');summary.setAttribute('role','status');
    const lines=drawable().concat(drawers().filter(d=>d.archived&&old?.allocations.some(a=>a.drawerId===d.id))).map(d=>{
      const amount=nfield(old?.allocations.find(a=>a.drawerId===d.id)?.hours??0,0,'0.1',168);
      const slider=input(amount.value,{type:'range',min:'0',max:'168',step:'0.1'});
      slider.setAttribute('aria-label',`调整 ${path(d.id)} 的小时数`);
      const shell=card(field(`${path(d.id)} · 小时${d.archived?'（已归档）':''}`,amount),slider);
      amount.addEventListener('input',()=>{slider.value=amount.value;update();});slider.addEventListener('input',()=>{amount.value=slider.value;update();});
      return {id:d.id,amount,slider,shell};
    });
    const allocations=()=>lines.filter(x=>Number(x.amount.value)>0).map(x=>({drawerId:x.id,hours:Number(x.amount.value)}));
    const f=form([p('本地自然周 · 周一至周日。允许留白，保存后保留历史版本。'),field('本周预计可支配（小时）',cap),summary,
      block('按活动抽屉分配',null,...lines.map(l=>l.shell))],()=>send('save_want_plan',{planWeek:week,capacity:Number(cap.value),allocations:allocations()},back),back,'保存本周规划');
    function update(){const a=allocations(), n=a.reduce((sum,x)=>sum+x.hours,0),rest=Number(cap.value)-n;
      const conflict=a.some(x=>lineage(x.drawerId).slice(1).some(k=>a.some(z=>z.drawerId===k)));
      summary.textContent=`已分配 ${numeric(n)}h · ${rest< -1e-8?'超出':'留白'} ${numeric(Math.abs(rest))}h${conflict?' · 上下级额度重叠，请调整':''}`;
      const save=f.querySelector('[type=submit]');const bad=rest< -1e-8||conflict||!cap.checkValidity();save.dataset.blocked=bad?'yes':'no';save.disabled=bad;controls();
    }
    cap.addEventListener('input',update);queueMicrotask(update);return f;
  }
  function factRows(fs){return rows(fs.slice().reverse(),f=>card(line(div('want-grow',el('strong',f.voided?'已撤销':`+${f.amount} ${f.unit}`),small(time(f.at).textContent)),!f.voided&&act('撤销这次',()=>send('undo_want_fact',{targetId:f.id})))),'暂无记录。');}
  function onHabit(h){
    const c=h.condition, current=h.history[0]?.date;
    const ts=traces().filter(t=>Object.hasOwn(h.durations??{},t.id));
    const habitTrace=t=>sr({...t,elapsedMs:h.durations[t.id]});
    return [hero(`${periods[c.period]} · ${h.archived?'已暂停':'习惯'}`,h.title,'',div('',el('strong',`${h.value} / ${c.target} ${c.unit}`,'want-value'),progress(h.value,c.target))),
      line(btn('编辑',()=>go('habitEdit',{id:h.id})),act(h.archived?'恢复习惯':'暂停习惯',()=>send('archive_want_habit',{targetId:h.id,done:!h.archived}))),ruleLine(h.id),
      block('最近周期',null,...h.history.map(v=>card(line(el('strong',`${v.date} · ${periods[v.period]}`,'want-grow'),small(`${v.value} / ${v.target} ${v.unit}${v.date===current?' · 当前周期':''}${v.value>=v.target?' ✓':''}`))))),
      block('真实记录',null,c.mode==='time'?rows(ts,habitTrace,'还没有关联时迹。'):factRows(W().facts.filter(f=>f.objectId===h.id||f.counterId===h.id))),journey(h.id),
      !h.archived&&line(act(habitAction(h),()=>recordHabit(h.id),true))];
  }
  function onHabitEdit(){
    const h=habit(route.id), c=h?.condition??{mode:'check',period:'day',target:1,step:1,unit:'次',scope:'explicit',drawerId:''};
    const locked=!!h?.conditionLocked;
    const title=fieldTitle(h?.title), mode=select([['check','做一次'],['count','累计数量'],['time','累计时长']],c.mode),period=select(Object.entries(periods),c.period);
    const target=nfield(c.target,0.001),unit=input(c.unit,{required:true,maxLength:20}),step=nfield(c.step,0.001),draw=drawOptions(c.drawerId),
      scope=select([['explicit','明确关联的时迹'],['drawer','整个所选抽屉及子抽屉']],c.scope);
    const stepField=field('一次快捷记录的增量',step), drawField=field('活动归属（选填）',draw), scopeField=field('统计哪些时迹？',scope);
    mode.disabled=locked;
    function reflect(){stepField.hidden=mode.value!=='count';drawField.hidden=scopeField.hidden=mode.value!=='time';unit.readOnly=locked||mode.value!=='count';target.min=mode.value==='check'?'1':'0.001';target.step=mode.value==='check'?'1':'0.001';}
    mode.addEventListener('change',()=>{target.value=mode.value==='check'?1:mode.value==='count'?10:30;unit.value=mode.value==='time'?'分钟':'次';reflect();});reflect();
    return form([field('想坚持什么？',title),field('完成条件',mode),field('重复周期',period),div('want-columns',field('每周期目标',target),field('单位',unit)),stepField,drawField,scopeField,
      p(`记录来自真实事实或时迹，修改条件保留历史版本。${locked?'已有记录，类型与单位已锁定。':''}`)],()=>send('save_want_habit',{targetId:route.id??'',title:title.value,mode:mode.value,period:period.value,target:Number(target.value),text:unit.value,step:Number(step.value),drawerId:mode.value==='time'?draw.value:'u',scope:scope.value},k=>h?back():transition({page:'habit',id:k})),back);
  }
  function onRule(id){
    const r=route.draft??rules(id), room=select(B().rooms.filter(c=>c.id!=='daily').map(c=>[c.id,c.title]),r.roomId);
    if(!room.value)room.value='life';const enabled=input('',{type:'checkbox',checked:r.enabled}), days=nfield(r.days,dream(id)?7:1,'1',3650), at=input(r.time,{type:'time',required:true});
    function draft(){return {roomId:room.value,enabled:enabled.checked,days:Number(days.value),time:at.value};}
    return form([hero(habit(id)?'习惯':dream(id)?'梦想':'目标 / 事项',(habit(id)??dream(id)??item(id)).title),
      line(field('把相关消息发到',room),link('新建聊天',()=>{route.draft=draft();go('chatNew',{draft:route.draft});})),field('主动提醒（默认关闭）',enabled),
      !habit(id)&&field('每隔多少天',days),field('提醒时间',at),p('关闭提醒不会取消聊天关联或删除历史。提醒发到选定的聊天；习惯达到本周期目标后不再提醒。服务运行时会检查到期规则。')],
      ()=>{const x=draft();send('save_want_reminder',{targetId:id,roomId:x.roomId,days:x.days,time:x.time,done:x.enabled},back);},back);
  }
  function onMeasure(t){
    const m=t.measure, fs=outcomeFacts(t),target=nfield(m?.target??1,0.001), unit=input(m?.unit??'',{maxLength:20,placeholder:'例如：章',required:true,readOnly:!!fs.length});
    const counters=habits().filter(h=>h.condition.mode==='count'),counter=select([['','手动记录成果'],...counters.map(h=>[h.id,`${h.title} · ${h.condition.unit}`])],m?.habitId??'');
    counter.addEventListener('change',()=>{if(!unit.readOnly&&counter.value)unit.value=habit(counter.value).condition.unit;});
    const from=input(m?.from?new Date(m.from).toLocaleDateString('sv-SE'):B().today,{type:'date'}), amount=nfield(1,0.001);
    return [hero('成果进展 · 不等于投入时间',t.title),form([div('want-columns',field('目标量',target),field('成果单位',unit)),field('成果来源（选填）',counter),field('关联计数来源的统计起点',from)],
      ()=>send('save_want_goal_measure',{targetId:t.id,target:Number(target.value),text:unit.value,habitId:counter.value,measureFrom:from.value}),back,'保存成果口径'),
      m&&block('记录成果',null,card(el('strong',`${outcome(t)} / ${m.target} ${m.unit}`,'want-value'),progress(outcome(t),m.target)),
        form([field('增加多少？',amount)],()=>send('record_want_outcome',{targetId:t.id,amount:Number(amount.value)}),back,'记录成果')),
      block('成果事件',null,factRows(fs))];
  }
  function onStart(){const title=input('',{maxLength:80,placeholder:'可先留空'}),d=drawOptions();
    return [hero('此刻','要开始做什么？','可以先无名计时，收工时再命名或归类。'),form([field('活动名称（选填）',title),field('活动抽屉（选填）',d)],()=>{
      if(B()?.session){back();return;}send('start_session',{title:title.value,drawerId:d.value},back);
    },back,'开始计时'),btn('直接开始，不命名',()=>send('start_session',{},back),'want-button mutation'),
      block('最近的活动',null,rows(traces().filter(t=>!drawer(t.drawerId)?.archived).slice(0,3),t=>row('◷',t.title,t.pathAt,()=>{title.value=t.title==='无名时迹'?'':t.title;d.value=t.drawerId;title.focus();}),'开始后，最近的活动会出现在这里。'))];}
  function onStop(){const s=B().session;if(!s||s.id!==route.sessionId)return empty('这次计时已在其他设备收工。');
    if(s.running)return card(p('计时已在其他设备继续，请重新暂停后收工。'),btn('返回此刻',back));
    const title=input(s.taskTitle??'',{maxLength:80,placeholder:'不填也会保存'}), d=drawOptions(s.drawerId),note=el('textarea'), clear=input('',{type:'checkbox'});
    note.maxLength=600;note.rows=3;note.placeholder='下次从哪里继续？';
    return [hero('停止时已冻结','收工','保存时迹不会自动把事项标成完成。',el('strong',clock(s.elapsedMs),'want-value')),
      form([field('活动名称（选填）',title),field('活动归属（选填）',d),field('留下断点（选填）',note),field('清除原有断点',clear)],()=>send('finish_session',{sessionId:s.id,title:title.value,drawerId:d.value,text:note.value,clearCheckpoint:clear.checked},id=>{transition({page:'trace',id});notice('时迹已保存，事项状态不变。');}),back,'保存时迹')];}
  function onTrace(t){
    const title=input(t.title==='无名时迹'?'':t.title,{maxLength:80}), d=drawOptions(t.drawerId), h=select([['','不关联习惯'],...habits().filter(h=>h.id===t.habitId||!h.archived&&h.condition.mode==='time').map(h=>[h.id,h.title])],t.habitId??'');
    const seconds=nfield(Math.floor(t.rawMs/1000),0,'1',Math.floor(t.rawMs/1000)), origin=notes().find(n=>n.kind==='trace'&&n.ref===t.id);
    return [hero(time(t.at).textContent,t.title,`${t.pathAt??path(t.drawerId)}${t.confirmed?'':' · 待核对'}`,el('strong',clock(t.confirmed?t.elapsedMs:t.rawMs),'want-value')),
      t.bookmark&&card(small('断点'),p(t.bookmark)),t.originalClassification&&p('最初归属：'+t.originalClassification.path),
      line(t.taskId&&item(t.taskId)&&link('查看事项',()=>go('item',{id:t.taskId})),origin&&link('查看来源聊天',()=>openRoom(origin.roomId,origin.id))),
      !t.confirmed&&form([field('确认有效秒数',seconds)],()=>send('confirm_trace',{targetId:t.id,correctedMs:Number(seconds.value)*1000}),back,'确认有效时长'),
      form([field('名称（选填）',title),field('补充归类',d),field('关联时长习惯',h)],()=>send('classify_want_trace',{targetId:t.id,title:title.value,drawerId:d.value,habitId:h.value},()=>success('已更新时迹，不改写原始时长。')),back,'保存归类')];
  }
  function onSearch(){
    const q=input(query,{type:'search',maxLength:200,placeholder:'搜索梦想、目标、事项、抽屉、习惯、时迹'}), results=div('want-search-results');q.setAttribute('aria-label','搜索想做');
    function resultsFor(){const n=query.trim().toLowerCase(),match=(...all)=>all.join(' ').toLowerCase().includes(n);
      const ds=dreams().filter(d=>match(d.title,d.why,...W().journey.filter(x=>x.objectId===d.id).map(x=>x.text),...notes().filter(x=>x.want?.objectId===d.id).map(x=>x.text))).map(wr), ts=items().filter(t=>match(t.title,t.description,t.bookmark)).map(ir),
        fs=drawers().filter(d=>d.id!=='u'&&match(d.title,d.checkpoint,path(d.id))).map(d=>dr(d)), hs=habits().filter(h=>match(h.title)).map(hr), ss=traces().filter(t=>match(t.title,t.bookmark,t.pathAt,new Date(t.at).toLocaleDateString('sv-SE'))).map(sr);
      const all=[...ds,...ts,...fs,...hs,...ss];results.replaceChildren(...(!n?[empty('输入关键词')]:all.length?all:[empty('没有找到相关内容。')]));}
    q.addEventListener('input',()=>{query=q.value;resultsFor();controls();});resultsFor();return [field('关键词',q),results];
  }
  function onLink(d){
    const kind=route.kind, candidates=kind==='drawer'?drawable().filter(f=>!d.drawerIds.includes(f.id)).map(f=>[f.id,path(f.id)]):
      items().filter(t=>t.kind==='goal'&&!t.dreamIds?.includes(d.id)).map(t=>[t.id,t.title]);
    const candidate=select(candidates,candidates[0]?.[0]);return candidates.length?form([field(kind==='drawer'?'选择抽屉':'选择已有目标',candidate)],
      ()=>send('link_want_dream',{targetId:d.id,itemKind:kind,destinationId:candidate.value,done:true},back),back,'确认关联'):empty('还没有可关联的记录。');
  }
  function content(){
    const {page,id}=route;
    switch(page){
      case 'home':return onHome();case 'intro':return onIntro();
      case 'dreams':return [block('我的梦想',link('＋ 新梦想',()=>edit('dream')),rows(dreams(),wr)),block('阶段目标',link('＋ 新目标',()=>edit('goal')),rows(items().filter(t=>t.kind==='goal'),ir,'目标可独立存在，不必从梦想拆解。'))];
      case 'dream':return dream(id)?onDream(dream(id)):empty('找不到这条梦想。');
      case 'item':return item(id)?onItem(item(id)):empty('找不到这个事项。');
      case 'items':{const a=items().filter(t=>(!route.unfiled||t.drawerId==='u')&&(status==='全部'||state(t)===status));
        return [div('want-tabs',...['全部',...states].map(t=>btn(t,()=>{status=t;draw(true);},`want-chip${status===t?' current':''}`))),rows(a,ir),link('＋ 记一件事',()=>edit('item')),
          route.unfiled&&block('未分类时迹',null,rows(traces().filter(t=>t.drawerId==='u'),sr))];}
      case 'drawers':return [block('活动抽屉',link('＋ 新建抽屉',()=>edit('drawer')),rows(drawable().filter(d=>!d.parentId),d=>dr(d,true))),
        block('已归档',null,rows(drawers().filter(d=>d.archived&&!drawer(d.parentId)?.archived),d=>dr(d),'还没有归档的抽屉。'))];
      case 'drawer':return drawer(id)?onDrawer(drawer(id)):empty('找不到这个抽屉。');
      case 'plan':return onPlan();case 'planEdit':return onPlanEdit();
      case 'planVersion':{const x=find(W().plans,id);return x?[hero(x.week,'规划版本',`容量 ${x.capacity}h · ${x.at?time(x.at).textContent:'旧版规划'}`),rows(x.allocations,a=>card(el('strong',a.label),p(`${a.hours}h`)),'此版本全部留白。')]:empty('找不到规划。');}
      case 'history':{const choice=select([['','全部时迹'],['u','暂时放这'],...drawers().filter(d=>d.id!=='u').map(d=>[d.id,path(d.id)])],traceFilter);choice.addEventListener('change',()=>{traceFilter=choice.value;draw(true);});
        const ts=traces().filter(t=>!traceFilter||traceFilter==='u'&&t.drawerId==='u'||t.lineage?.includes(traceFilter));return [hero('真实发生的时间','时迹与历史','未确认的时长不计入投入。',el('strong',clock(sum(ts)),'want-value')),field('筛选归属',choice),rows(ts,sr,'还没有时迹。')];}
      case 'search':return onSearch();case 'edit':return onEdit();
      case 'now':{const s=B().session;return !s?[hero('此刻','现在想做什么？','不需要先规划，也可以无名计时。'),act('开始计时',()=>go('start'),true)]:
        [hero(s.running?'计时中':'已暂停',s.taskTitle||'无名活动',path(s.drawerId),el('strong',clock(elapsed()),'want-value want-clock-value')),line(act(s.running?'暂停':'继续',toggle),act('收工',stop,true)),link('查看来源聊天',()=>openRoom(s.roomId))];}
      case 'start':return onStart();case 'stop':return onStop();case 'trace':return trace(id)?onTrace(trace(id)):empty('找不到这条时迹。');
      case 'habits':return [block('想坚持的事',link('＋ 新习惯',()=>go('habitEdit')),rows(habits().filter(h=>!h.archived),hr,'还没有习惯。')),
        habits().some(h=>h.archived)&&block('已暂停',null,rows(habits().filter(h=>h.archived),hr))];
      case 'habit':return habit(id)?onHabit(habit(id)):empty('找不到习惯。');case 'habitEdit':return onHabitEdit();
      case 'rule':return dream(id)||habit(id)||item(id)?onRule(id):empty('找不到对象。');
      case 'measure':return item(id)?.kind==='goal'?onMeasure(item(id)):empty('找不到目标。');
      case 'link':return dream(id)?onLink(dream(id)):empty('找不到梦想。');
      case 'chatNew':{const t=fieldTitle();return form([field('聊天名称',t)],()=>send('create_room',{title:t.value},id=>{const r=stack.at(-1);if(r?.draft)r.draft.roomId=id;back();}),back,'创建聊天');}
      default:return empty('这个页面暂时打不开。');
    }
  }
  function tick(){for(const v of root.querySelectorAll('.want-clock-value'))v.textContent=clock(elapsed());}
  function rail(){
    const s=B()?.session;
    return div('want-now-bar',btn(s?s.taskTitle||'无名活动':'此刻',()=>go('now'),'want-link'),s?el('strong',clock(elapsed()),'want-clock-value want-grow'):el('span','现在想做什么？','want-grow'),
      s?act(s.running?'暂停':'继续',toggle):act('开始',()=>go('start'),true),s&&act('收工',stop,true));
  }
  function draw(force=false){
    if(!W()||root.hidden)return;
    const s=B().session;
    const links=B().chatTaskLinks??[], linkedNotes=new Set(links.flatMap(l=>[l.cardId,l.sourceId]));
    const observations=['dream','item','habit'].includes(route.page)?(B().future?.wantLinks??[]).filter(l=>l.targetId===route.id).map(l=>B().future.topics.find(t=>t.id===l.topicId)).filter(Boolean):[];
    const hiddenRooms=B().chat?.settings.filter(c=>c.hidden).map(c=>c.roomId);
    const signature=JSON.stringify([W(),drawers(),items(),traces(),B().rooms.map(({id,title})=>[id,title]),hiddenRooms,links,observations.map(t=>[t.id,t.title]),
      notes().filter(n=>n.want||n.replyTo||linkedNotes.has(n.id)),s?.id,s?.running]);
    if(!force&&signature===lastSignature)return;
    if(!force&&lastSignature&&(mutablePages.has(route.page)||route.page==='search'&&root.contains(document.activeElement))&&!(route.page==='stop'&&B().session?.id!==route.sessionId))return;
    const scroll=lastSignature?workspace.scrollTop:0;
    lastSignature=signature;
    const title=route.page==='edit'?(route.id?'编辑':'新建')+kindName[route.kind]:route.page==='items'&&route.unfiled?'暂时放这':route.page==='planVersion'?'规划版本':getTitle();
    const h=el('h2',title);h.tabIndex=-1;
    const error=el('p','','want-error');error.hidden=true;error.tabIndex=-1;error.setAttribute('role','alert');
    root.replaceChildren(div('want-top',route.page!=='home'&&btn('‹ 返回',back,'want-link'),h,route.page==='home'&&line(link('搜索',()=>go('search')),btn('＋ 新建',create),link('此刻',()=>go('now')))),error,box('div','want-content',[content(),observations.length?block('来自未来的观察',null,rows(observations,t=>link(t.title,()=>openObservation(t.id)))):null]),route.page==='home'?rail():footer());
    // Non-forced updates repaint lists only; active forms keep their local unsaved inputs.
    controls();tick();
    if(scroll)workspace.scrollTo({top:scroll,behavior:'instant'});
  }
  return {draw,tick,reset,home,leave,create,object,go,open,recordHabit,now:()=>go('now'),search:()=>go('search')};
}
