// Product presentation on top of the v03 scenario simulator. No app or OS calls.
const guideLogo='__LIFE_LOGO__';
const qAlias={bed:'床单 床品 被套 换洗',cc:'信用卡 卡账单 还款 还信用卡',food:'库存 补货 猫粮 猫砂',wash:'洗衣服 洗衣 洗衣机 晾衣',creative:'写稿 继续写稿 剪片 创作 断点 接着做',read:'读书 阅读',trip:'收拾行李 出发 旅行 清单',car:'车保养 汽车 里程 车检'};
const sampleRooms=[['work','《此生》开发'],['studio','创作随记'],['books','阅读']];
const sampleDrawers=[['creative','在做的作品'],['life','日常生活'],['project','《此生》开发']];
const lifeTitle={home:'我的生活',question:'认识我的生活',profile:'生活情况',recommend:'挑选帮助',pending:'待配置',changes:'生活变化',pains:'从困扰开始',configured:'已交代的事情',plan:'生活方案',all:'生活委托'};
let sourceView=null, homeOffset=0, expandedKey='', activeRecKey='', guideTimerBack='chat', toolsOrigin=null;
const guidePath=()=>({page:discovery.page,key:discovery.key,query:discovery.query,y:document.querySelector('#content')?.scrollTop||0});
const scrollGuide=(y=0)=>{document.querySelector('#content')?.scrollTo({top:y,behavior:'instant'});};
function restoreGuide(view){discovery={page:view.page,key:view.key,query:view.query};catalogMode='service';navigate('catalog');scrollGuide(view.y);}
const oldNavigateGuide=lifeNavigate;
lifeNavigate=function(page,key=null){
  toast='';
  if(screen==='catalog'&&catalogMode==='service'&&discovery.page==='home'&&page!=='home')homeOffset=guidePath().y;
  oldNavigateGuide(page,key);if(page==='home')scrollGuide(homeOffset);
};
browse=(p,k=null)=>lifeNavigate(p,k);
showConfigured=()=>lifeNavigate('configured');
const oldGuideOpen=openCatalog;
openCatalog=function(){sourceView=null;toolsOrigin=null;homeOffset=0;oldGuideOpen();scrollGuide();};
curatedOpen=function(id){
  toast='';
  sourceView=catalogMode==='tool'?{...guidePath(),query:catalogQuery,tools:true}:guidePath();discoveryBack={...discovery};
  if(R(id))openDetail(id);else startConfig(id);
  scrollGuide();
};
backToDiscovery=function(){const from=sourceView;sourceView=null;discoveryBack=null;planQueue=[];
  if(from?.tools){sourceView=from;backToTools();}else if(from)restoreGuide(from);else lifeNavigate('home');
};
const oldOpenTools=openToolCatalog;
openToolCatalog=function(all=true){
  if(screen==='catalog'&&catalogMode==='service')toolsOrigin=guidePath();
  oldOpenTools(all);scrollGuide();
};
function backToTools(){const from=sourceView;sourceView=null;discoveryBack=null;if(from?.tools){catalogQuery=from.query;catalogMode='tool';navigate('catalog');scrollGuide(from.y);}else if(from)restoreGuide(from);}
const oldReturn=discoveryReturn;
discoveryReturn=function(){
  if(discovery.query){discovery.query='';render();scrollGuide();document.querySelector('#guide-search')?.focus();return;}
  if(discovery.page==='recommend'&&discovery.key==='profile'){lifeNavigate('profile');return;}
  oldReturn();
};
const oldGuideCommit=commit;
commit=function(){
  const from=sourceView, id=selected, existed=!!R(id);
  oldGuideCommit();
  if(from&&R(id)&&!error&&screen==='catalog'){
    if(!existed&&isTool(id)){
      toast='';sourceView=from;discoveryBack={...from};selectScene(id);return;
    }
    sourceView=null;discoveryBack=null;
    if(existed)flash('已保存修改');
    if(from.tools){sourceView=from;backToTools();}else scrollGuide(from.y);
  }else if(from&&R(id)&&!error&&screen==='chat'){
    if(existed){sourceView=from;discoveryBack={...from};openDetail(id);flash('已保存修改');}
    else if(isTool(id)){sourceView=from;discoveryBack={...from};}
  }
};

// Search titles, descriptions and spoken aliases; retain all original templates.
const spokenAliases={...ALIASES,...Object.fromEntries(Object.entries(qAlias).map(([k,v])=>[k,[ALIASES[k],v].filter(Boolean).join(' ')]))};
function matchScore(id,q){
  const title=[lifeName(id),M[id].short].join(' ').toLowerCase(),desc=M[id].desc.toLowerCase();
  const norm=s=>s.toLowerCase().replace(/[\s，。！？、；,.?!/]/g,'');
  const packed=norm(q);if(!packed)return 0;
  if(norm(title).includes(packed))return 600+packed.length;
  if(norm(desc).includes(packed))return 450+packed.length;
  const keywords=(spokenAliases[id]||'').toLowerCase().split(/\s+/).filter(Boolean);
  const words=q.toLowerCase().split(/[\s，。！？、；,.?!/]+/).filter(Boolean);
  const matched=keywords.filter(w=>w.length>1&&(packed.includes(w)||w.includes(packed)&&packed.length>1));
  const terms=words.filter(w=>w.length>1&&[title,desc,...keywords].some(s=>s.includes(w)));
  return matched.length||terms.length?Math.max(...matched.map(w=>w.length),0)*24+terms.length*18:0;
}
queryRows=function(){
  const q=discovery.query.trim(), ids=Object.keys(M).map(id=>[id,matchScore(id,q)]).filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]).map(([id])=>id);
  return `<section class="guide-results" aria-label="搜索结果"><div class="guide-section-head"><h2>搜索结果</h2><small role="status">${ids.length} 项</small></div>${ids.length?`<div class="guide-panel">${ids.map(curatedRow).join('')}</div>`:`<div class="guide-empty"><b>没找到「${esc(q)}」</b><p>可以试试更短的词，比如「洗衣」「猫粮」「信用卡」。</p>${btn('按生活主题找',"lifeNavigate('topic','home')")}</div>`}</section>`;
};
function guideSearch(q){toast='';document.querySelector('.toast')?.remove();discoverySearch(q);document.querySelector('#guide-search')?.focus({preventScroll:true});scrollGuide();}
discoverySearch=function(q){
  discovery.query=q;
  const box=document.querySelector('#guide-search');if(box&&box.value!==q)box.value=q;
  const searchBand=box?.closest('.guide-search-band');if(searchBand)searchBand.dataset.hasQuery=String(!!q.trim());
  const result=document.getElementById('discover-results');if(result)result.innerHTML=q.trim()?queryRows():discovery.page==='home'?lifeHome('body'):discoveryBody();
};
const searchBox=()=>`<label class="discover-search">${svg('search')}<input id="guide-search" type="search" placeholder="搜一件生活里的事" aria-label="搜索生活委托" value="${esc(discovery.query)}" oninput="discoverySearch(this.value)"></label>`;
function guideHomeSearch(){
  return `<div class="guide-search-band" data-has-query="${!!discovery.query.trim()}">${searchBox()}<div class="guide-search-examples"><small>试试这样搜</small>${btn('猫粮快没了',"guideSearch('猫粮快没了')")}${btn('忘了还信用卡',"guideSearch('忘了还信用卡')")}</div></div>`;
}
function sectionHead(title,action=''){return `<div class="guide-section-head"><h2>${title}</h2>${action}</div>`;}
function headLink(label,action){return btn(label,action,'link guide-text-button');}
function block(title,html,action='',kind=''){return `<section class="guide-block ${kind}">${sectionHead(title,action)}${html}</section>`;}
function delegated(){return Object.keys(M).filter(id=>R(id)&&!isTool(id));}
curatedRow=function(id){
  const status=R(id)?isTool(id)?'工具 · 已设置，可直接使用':'已交代 · 查看或修改':lifePending().includes(id)?'待配置 · 尚未启用':isTool(id)?'生活工具 · '+M[id].desc:M[id].desc;
  return option(M[id].icon,lifeName(id),status,`curatedOpen('${id}')`);
};
const oldDiscoveryBody=discoveryBody;
discoveryBody=function(){
  const p=discovery.page,l=lifeState();
  if(p==='configured')return block('已交代的事情',delegated().length?`<div class="guide-panel">${delegated().map(curatedRow).join('')}</div>`:'<div class="guide-empty"><b>还没有已交代的事</b><p>确认具体安排后，委托才会出现在这里。</p></div>');
  if(p==='pending')return `<div class="planHero"><h2>挑好了，慢慢配置。</h2><p>这些只是你选中的帮助，还没开始运行。</p></div>${lifePending().length?`<div class="guide-panel">${lifePending().map(id=>`<div class="life-choice-row"><div class="row">${tile(M[id].icon)}<div><b>${esc(lifeName(id))}</b><small>${esc(M[id].desc)}</small></div></div><div class="life-choice-actions">${btn('继续配置',`lifeStartPending('${id}')`,'smallbtn')}${btn('移出',`lifeRemove('${id}')`,'link')}</div></div>`).join('')}</div>`:`<div class="guide-empty"><b>没有待配置事项</b><p>已经确认的配置可以在「已交代」里查看。</p>${btn('查看已交代','showConfigured()')}</div>`}`;
  if(p==='plan'){
    const a=PLANS.find(x=>x[0]===discovery.key);
    return `<div class="planHero">${tile(a[3])}<h2>${a[1]}</h2><p>${a[2]} 只选择现在用得上的事。</p></div>${lifeSelectRows(a[4])}${a[0]==='parent'?'<p class="formnote">这里仅提供家庭照护和用品等委托，不提供婴儿喂养或成长指导。</p>':''}`;
  }
  return oldDiscoveryBody();
};
const wireCatalog=catalog;
catalog=function(){
  if(catalogMode==='tool')return wireCatalog().replace(/(openDetail|startConfig)\('([a-z]+)'\)/g,"curatedOpen('$2')");
  const p=discovery.page,q=discovery.query.trim();
  if(p==='home')return `<div class="discover guide-discover-home">${guideHomeSearch()}${lifeHome('hero')}<div id="discover-results">${q?queryRows():lifeHome('body')}</div></div>`;
  return `<div class="discover guide-subpage">${['topic','all'].includes(p)?searchBox():''}<div id="discover-results">${q?queryRows():discoveryBody()}</div></div>`;
};

// Recommendations are opt-in. Pending and confirmed rules never share a checkbox.
const picks=()=>{const l=lifeState();return l.picks??=(Object.create(null));};
const getPicks=()=>picks()[lifePickKey()]||[];
lifeToggle=function(id){if(!lifeCurrentAvailable().includes(id))return;const a=getPicks();picks()[lifePickKey()]=a.includes(id)?a.filter(x=>x!==id):[...a,id];save();render();};
lifeBulk=function(on){picks()[lifePickKey()]=on?[...lifeCurrentAvailable()]:[];save();render();};
lifeEnqueue=function(){
  const l=lifeState(), ids=lifeCurrentAvailable().filter(id=>getPicks().includes(id));if(!ids.length)return;
  l.pending=uniqueLife([...lifePending(),...ids]);picks()[lifePickKey()]=[];save();lifeNavigate('pending');
};
function lifeExpand(){expandedKey=expandedKey===lifePickKey()?'':lifePickKey();render();}
function adviceReason(id){
  if(discovery.page!=='recommend'||discovery.key!=='profile')return '';
  const answer=LIFE_QUESTIONS.flatMap(q=>(lifeState().profile[q.k]||[]).filter(x=>q.map[x]?.includes(id)))[0];
  return answer?`与你选择的「${esc(answer)}」相关`:'';
}
lifeSelectRows=function(ids,personal=false){
  ids=uniqueLife(ids);const a=lifeAvailable(ids,personal),key=lifePickKey(),picked=a.filter(id=>getPicks().includes(id));
  if(activeRecKey!==key){activeRecKey=key;expandedKey='';}
  const shown=expandedKey===key?a:a.filter((id,i)=>i<3||picked.includes(id));
  const other=ids.filter(id=>R(id)||lifePending().includes(id)||isTool(id)),hidden=personal?ids.filter(id=>lifeState().ignored.includes(id)&&!other.includes(id)):[];
  const rows=shown.map(id=>{
    const reason=adviceReason(id);
    return `<div class="life-choice-row" data-preset="${id}"><label><input id="pick-${id}" type="checkbox" ${picked.includes(id)?'checked':''} onchange="lifeToggle('${id}')">${tile(M[id].icon)}<span><b>${esc(lifeName(id))}</b><small>${esc(M[id].desc)}</small>${reason?`<small class="guide-reason">${reason}</small>`:''}</span></label><div class="life-choice-actions">${btn('直接配置',`curatedOpen('${id}')`,'smallbtn')}${personal?btn('暂不推荐',`lifeIgnore('${id}')`,'link'):''}</div></div>`;
  }).join('');
  return `${a.length?`<div class="life-pickbar"><span aria-live="polite">已选择 ${picked.length} 项</span><div>${btn('全选','lifeBulk(true)','link',picked.length===a.length)}${btn('清空','lifeBulk(false)','link',!picked.length)}</div></div><div class="guide-panel">${rows}</div>${a.length>3?btn(expandedKey===key?'收起更多建议':`查看全部 ${a.length} 项`,'lifeExpand()','guide-expand'):''}`:'<div class="guide-empty">没有新的推荐，可以换个情境看看。</div>'}${other.length?block('已有安排及相关工具',`<div class="guide-panel">${other.map(curatedRow).join('')}</div>`):''}${hidden.length?`<details class="life-hidden"><summary>暂不推荐 · ${hidden.length} 项</summary>${hidden.map(id=>`<div class="life-hidden-row"><span>${esc(lifeName(id))}</span>${btn('恢复推荐',`lifeIgnore('${id}')`,'link')}</div>`).join('')}</details>`:''}<div class="planfoot">${btn(picked.length?`将 ${picked.length} 项加入待配置`:'先选择需要的帮助','lifeEnqueue()','primary full',!picked.length)}<p class="formnote">加入待配置不会启用提醒。每一项仍由你确认。</p></div>`;
};
// Two reviewable integrations: actual creative time and machine waiting are different.
const baseConfigGuide=config;
function guideSelect(label,key,values){return field(label,`<select aria-label="${label}" oninput="draft.${key}=this.value"><option value="">暂不关联</option>${values.map(([id,name])=>`<option value="${id}" ${draft[key]===id?'selected':''}>${esc(name)}</option>`).join('')}</select>`);}
config=function(){
  const h=baseConfigGuide();
  if(selected==='creative')return h+`<section class="guide-integration"><h3>从哪里接着做</h3>${guideSelect('投入记在哪个抽屉？','lifeDrawer',sampleDrawers)}${guideSelect('断点和时迹发到哪里？','lifeRoom',sampleRooms)}<p>这里是示例抽屉和聊天。收工只生成一条时迹，抽屉和聊天展示的是同一条记录。</p></section>`;
  if(selected==='wash')return h+`<div class="guide-integration"><h3>等待不是实际投入</h3><p>洗衣机运行时可以去做别的事。到点只提醒取衣，不会启动「此刻」或把等待加入时迹。</p></div>`;
  return h;
};
function guideTimerEnter(){guideTimerBack=screen;navigate('guide-timer');scrollGuide();}
const guideOpenCreative=yopen;
yopen=function(id,op,k,j){if(id==='creative'&&op==='start'){guideTimerEnter();return;}guideOpenCreative(id,op,k,j);};
function guideCreativeChat(){guideViewChat('creative');}
function guideCreativeDrawer(){navigate('guide-drawer');scrollGuide();}
function guideCreativeStart(){const r=R('creative');if(!r||r.finished||r.started)return;r.started=S.now;log('creative','从「此刻」继续创作。','user');commitState();}
function sampleSpan(ms){const s=Math.max(0,Math.floor(ms/1000));return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;}
function guideTraceRow(x){return `<div class="guide-trace"><b>${esc(x.nextStep||x.note||'创作时迹')}</b><small>${x.minutes===null?'时长未记录':esc(x.minutes)+' 分钟'} · ${when(x.at)}</small></div>`;}
function guideDrawer(){
  const r=R('creative'), name=sampleDrawers.find(x=>x[0]===r?.lifeDrawer)?.[1];
  if(!r||!name)return '<div class="guide-empty">尚未关联示例抽屉。</div>';
  const traces=r.sessions.filter(x=>x.drawer===r.lifeDrawer);
  return `<div class="guide-timer"><div class="planHero"><small>抽屉 · 联动示例</small><h2>${esc(name)}</h2><p>只汇总归到这个抽屉的时迹。</p></div>${block('创作实际投入',`<div class="guide-panel"><div class="guide-trace"><b>${traces.reduce((n,x)=>n+(x.minutes??0),0)} 分钟</b><small>${traces.length} 段时迹</small></div>${traces.slice().reverse().map(guideTraceRow).join('')}</div>`)}</div>`;
}
const guideYSave=ysave;
ysave=function(){
  const r=R('creative'), before=screen==='guide-timer'&&modal?.id==='creative'&&modal.op==='checkpoint'?r?.sessions.length:undefined;
  guideYSave();
  if(before!==undefined&&r?.sessions.length===before+1){
    const trace=r.sessions.at(-1);trace.drawer=r.lifeDrawer||'';trace.room=r.lifeRoom||'';save();render();
  }
};
const guideChat=chat;
chat=function(){
  const h=guideChat(), r=R('creative');
  if(selected!=='creative'||!r)return h;
  const traces=r.sessions.filter(x=>(x.room||'')===(r.lifeRoom||'')).slice(-3);
  return h+(traces.length?bubble(`<div class="guide-chat-traces"><b>收工时迹</b>${traces.map(guideTraceRow).join('')}</div>`):'');
};
function guideTimer(){
  const r=R('creative');if(!r)return '<div class="guide-empty">请先配置创作断点。</div>';
  const sub=r.started?'正在记录实际投入':'正计时 · 准备开始';
  return `<div class="guide-timer"><div class="planHero"><small>此刻 · 联动示例</small><h2>${esc(r.name)}</h2><p>${r.nextStep?'下一步：'+esc(r.nextStep):'先留一点时间给手头这件事。'}</p></div><div class="guide-timer-dial"><small>${sub}</small><strong>${sampleSpan(r.started?toMs(S.now)-toMs(r.started):0)}</strong></div><div class="guide-associations"><div>${tile('bag')}<span><small>归属抽屉</small><b>${esc(sampleDrawers.find(x=>x[0]===r.lifeDrawer)?.[1]||'暂不关联')}</b></span></div><div>${tile('check')}<span><small>聊天出处</small><b>${esc(sampleRooms.find(x=>x[0]===r.lifeRoom)?.[1]||'创作工作间')}</b></span></div></div>${r.started?`${btn('收工 · 留下断点',"yopen('creative','checkpoint')",'primary full')}${btn('模拟经过 10 分钟','advance(10)','link guide-text-button')}`:btn('开始计时','guideCreativeStart()','primary full',r.finished)}<p class="formnote">交互原型使用模拟时间，不会启动真机计时。</p>${r.sessions.length?block('最近时迹',`<div class="guide-panel">${r.sessions.slice(-3).reverse().map(guideTraceRow).join('')}</div><div class="actions">${btn('在聊天中查看','guideCreativeChat()')}${r.lifeDrawer?btn('到抽屉看投入','guideCreativeDrawer()'):''}</div>`):''}</div>`;
}
const baseGuideDetail=detail;
detail=function(){const h=baseGuideDetail();return R(selected)?`<div class="guide-detail-status"><span class="guide-status-dot"></span>${isTool(selected)?'生活工具':'已交代'}${headLink('在聊天中查看',`guideViewChat('${selected}')`)}</div>${h}`:h;};
function guideViewChat(id){selectScene(id);}
let mobileReview=false, navReview=false;
function guideFab(){mobileReview=!mobileReview;render();}
function guideSide(){
  return `<div class="guide-side-brand"><img src="${guideLogo}" alt="此生"><span>我的生活</span></div>
  <nav class="guide-nav" aria-label="我的生活">${[['leaf','发现帮助','home'],['check','待配置','pending'],['bag','已交代','configured']].map(([i,label,p])=>`<button ${screen==='catalog'&&catalogMode==='service'&&discovery.page===p?'aria-current="page"':''} onclick="lifeNavigate('${p}')">${svg(i)}<span>${label}</span>${p==='pending'&&lifePending().length?`<small>${lifePending().length}</small>`:''}</button>`).join('')}</nav>
  <div class="guide-nav guide-nav-extra">${[['people','生活情况',"lifeNavigate('profile')"],['clock','生活工具','openToolCatalog(true)']].map(([i,label,fn])=>`<button onclick="${fn}">${svg(i)}<span>${label}</span></button>`).join('')}</div>
  <div class="guide-side-bottom"><details class="guide-review" ${navReview?'open':''} ontoggle="if(this.isConnected)navReview=this.open"><summary>原型演示</summary>${reviewButtons()}</details><p>仅在此浏览器保存示例。</p></div>`;
}
function reviewButtons(){return `<div class="guide-review-tools"><small>${when(S.now)} · 模拟时间</small>${btn('推进 30 分钟','advance(30)')}${btn('推进一天','advance(1440)')}${btn('到下一节点','jumpNext()')}${btn('重置示例','resetAll()')}</div>`;}
function guideContext(){
  if(screen==='catalog'&&catalogMode==='service'&&discovery.page==='home'&&!discovery.query.trim()){
    return `<section class="guide-rail-card guide-examples"><h2>两个可试的例子</h2>${option('book','创作断点','收工留个断点，下次接着做。',"curatedOpen('creative')")}${option('clock','洗衣倒计时','到点再去取衣，等待不算投入。',"curatedOpen('wash')")}</section>
      <section class="guide-rail-card guide-note" aria-label="使用提示">${tile('leaf')}<div><b>由你决定什么时候启用</b><p>推荐和待配置都不会发送提醒。日记不参与问答推荐。</p></div></section>`;
  }
  if(screen==='config')return `<section class="guide-rail-card">${tile(M[selected].icon)}<h2>确认前不会开启</h2><p>${isTool(selected)?'保存后即可在示例聊天里使用这项工具。':'核实时间、条件和提醒方式，确认后才会建立委托。'}</p></section>`;
  if(screen==='chat'||screen==='guide-timer')return `<section class="guide-rail-card"><h2>示例时间</h2><p>${when(S.now)} · 推进时间可看下一条提醒。</p>${reviewButtons()}</section>`;
  return '';
}
const originalMyRender=render;
let lastGuideView='', lastGuideSheet='', beforeGuideDialog=null;
function focusAnchor(el){if(!el||!el.matches('#phone button,#phone input[type=checkbox],#phone summary'))return null;return {id:el.id,action:el.getAttribute('onclick'),text:el.textContent.trim()};}
function restoreAnchor(a,base){
  if(!a)return;
  const el=a.id?document.getElementById(a.id):[...base.querySelectorAll('button,summary')].find(e=>!e.disabled&&(a.action?e.getAttribute('onclick')===a.action:e.textContent.trim()===a.text));
  el?.focus({preventScroll:true});
}
render=function(){
  const view=screen==='catalog'?`${catalogMode}:${discovery.page}:${discovery.key}`:`${screen}:${selected}`;
  const sheet=modal?.kind||'', focused=focusAnchor(document.activeElement);
  if(sheet&&!lastGuideSheet)beforeGuideDialog=focused;
  originalMyRender();
  const phone=document.querySelector('#phone'), title=document.querySelector('.top strong'), header=phone.querySelector('.top'), back=header.querySelector('button');
  phone.dataset.screen=screen;phone.dataset.section=screen==='catalog'&&catalogMode==='service'?discovery.page:catalogMode;
  if(screen==='catalog'&&catalogMode==='service'){
    title.textContent=discovery.page==='topic'?TOPICS.find(x=>x[0]===discovery.key)?.[1]||'生活主题':lifeTitle[discovery.page]||'我的生活';
    if(discovery.page==='home'&&!discovery.query){back.setAttribute('onclick',"navigate('list')");back.setAttribute('aria-label','返回聊天列表');}
  }else if(screen==='catalog'&&catalogMode==='tool'&&toolsOrigin){back.setAttribute('onclick','restoreGuide(toolsOrigin);toolsOrigin=null');}
  else if(screen==='config'&&R(selected)){back.setAttribute('onclick',`openDetail('${selected}')`);}
  else if(screen==='chat'&&sourceView){back.setAttribute('onclick','backToDiscovery()');}
  if(screen==='guide-drawer'){
    title.textContent='归属抽屉';back.setAttribute('onclick',"navigate('guide-timer')");
    document.querySelector('#content').innerHTML=guideDrawer();
  }
  if(screen==='guide-timer'){
    title.textContent='此刻';back.setAttribute('onclick','navigate(guideTimerBack)');
    document.querySelector('#content').innerHTML=guideTimer();
  }
  if(screen!=='chat')header.lastElementChild.outerHTML=`<button class="icon guide-mobile-menu" aria-label="原型演示选项" aria-expanded="${mobileReview}" onclick="guideFab()">${svg('more')}</button>`;
  if(mobileReview)header.insertAdjacentHTML('afterend',`<div class="guide-mobile-review">${reviewButtons()}</div>`);
  document.querySelector('#side').innerHTML=guideSide();
  document.querySelector('#life-context').innerHTML=guideContext();
  const content=document.querySelector('#content');content.dataset.route=screen==='catalog'?`${catalogMode}:${discovery.page}`:screen;
  const alert=phone.querySelector('.toast');if(alert)alert.setAttribute('role','status');
  const dialog=phone.querySelector('.sheet[role=dialog]');
  if(dialog&&!dialog.hasAttribute('aria-label'))dialog.setAttribute('aria-label',dialog.querySelector('h2')?.textContent||'操作确认');
  if(dialog&&sheet!==lastGuideSheet){dialog.tabIndex=-1;dialog.focus({preventScroll:true});}
  else if(!sheet&&lastGuideSheet){if(lastGuideView===view)restoreAnchor(beforeGuideDialog,phone);beforeGuideDialog=null;}
  else if(lastGuideView===view)restoreAnchor(focused,dialog||phone);
  lastGuideView=view;lastGuideSheet=sheet;
};
const resetGuide=resetAll;
resetAll=function(){resetGuide();if(!S.lifeGuide){sourceView=null;discoveryBack=null;toolsOrigin=null;homeOffset=0;mobileReview=false;lifeNavigate('home');}};
window.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&modal){closeModal();ev.preventDefault();}else if(ev.key==='Escape'&&mobileReview){guideFab();ev.preventDefault();}});
sync();save();render();
