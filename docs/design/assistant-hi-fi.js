// Presentation only. Keep the complete v0.5 prototype state machine and screens intact.
const hfIcon=(name,cls='')=>hfNativeAssets[name] ? `<img alt="" aria-hidden="true" class="ico ${cls}" src="${hfNativeAssets[name]}">` : `<svg aria-hidden="true" class="ico ${cls}"><use href="#hf-${name}"></use></svg>`;
const hfIcons={home:'chat',drawers:'drawer',future:'future',facts:'history',letters:'mail',now05:'clock',global04:'sliders',plus:'spark'};
const hfTabs=[['home','聊天'],['drawers','想做'],['future','未来']];
const hfChatPages=new Set(['home','chat','chatcfg','rules','editor','newchat','intent05','quick05','global04','transfer04','setup','pack','objects','object','brief','modes','library','settings','now05','plus']);
const hfToolIcons=['clock','check','bell','drawer','box','list','clock','sliders'];
const hfFocusPage={home:['使用方式','助手在聊天里','进入任意聊天，点「＋」就能交代事情。不需要为助手单独建一个聊天。',[['chat','打开生活小助手','chat'],['global04','管理主动服务','sliders'],['plus','查看 Plus 权益','spark']]],
  chat:['当前聊天','从一条消息开始','随手记录还是交代事项，由你明确选择。卡片里的确认才会写入完成记录。',[['intent05','提醒我','bell'],['chatcfg','当前聊天设置','sliders'],['now05','查看此刻','clock']]],
  quick05:['聊天快捷视图','每期各自确认','先看登记的义务，再核实实际发生。未知金额不会被算成零。',[['brief','查看未来简报','future'],['chatcfg','回到聊天设置','sliders']]],
  global04:['统一管理','规则不属于某张卡片','暂停只影响后续提醒。把规则移交给另一个聊天时，旧记录仍能回看。',[['objects','查看生活配置','drawer'],['modes','切换生活模式','clock']]],
  editor:['规则编辑','确认之后再启用','指定何时触发、依据什么、送到哪里，以及收到后允许进行的操作。',[['rules','查看已有规则','bell'],['library','浏览提醒库','drawer']]],
  plus:['权益预览','记录不设门槛','Standard 可以继续聊天和设普通提醒；Plus 增加周期维护、跟进及观察。切换演示不清除记录。',[['home','回到聊天','chat']]],
  now05:['状态视图','正在发生的事','计时、被动等待和中断断点都是不同状态，你可以从这里回到原聊天。',[['home','回到聊天列表','chat']]],
  brief:['未来简报','看义务，不代付款','每期独立核实。还没确认的到账与付款仍属于预计。',[['objects','查看关联对象','drawer']]],
  modes:['生活模式','不是把事情关掉','模式改变什么可以打扰你，不改写记录，也不会替你撤销重要义务。',[['global04','查看规则','sliders']]]};
const hfDispatch=(route)=>route==='chat'?openChat04('life'):go(route);
const hfNavItem=(route,label,active)=>`<button type="button" aria-label="${esc(label)}" ${active?'aria-current="page"':''} class="${active?'active':''}" onclick="hfDispatch('${route}')">${hfIcon(hfIcons[route])}<span>${label}</span></button>`;
const hfWhich=()=>hfChatPages.has(screen)?'home':screen;
const hfRenderTools=()=>{
  $('product-nav').innerHTML=hfTabs.map(([r,t])=>hfNavItem(r,t,hfWhich()===r)).join('')+'<div class="rail-separator"></div>'+[['now05','此刻'],['global04','主动服务'],['plus','Plus 权益']].map(([r,t])=>hfNavItem(r,t,screen===r)).join('');
  $('review-dock').textContent='交互原型 · 示例数据';
};
renderNotes=function(){
  const [k,t,d,links]=hfFocusPage[screen]??['生活小助手','把记录和行动分开','这里配置助手怎样提醒，不替你判断是否完成，也不会修改历史。',[['home','回到聊天','chat'],['global04','管理主动服务','sliders']]];
  $('notes').innerHTML=`<section class="rail-panel"><div class="scene-kicker">${hfIcon('spark','mini')}${k}</div><h2>${t}</h2><p>${d}</p><div class="rail-links">${links.map(([r,n,i])=>`<button onclick="hfDispatch('${r}')">${hfIcon(i)}<b>${n}</b>${hfIcon('right')}</button>`).join('')}</div></section><div class="rail-note">${hfIcon('lock','mini')}<span>交互原型，仅使用示例数据。<br>不会读取手帐、发送系统通知或发起付款。</span></div>`;
  hfRenderTools();
};
const hfTabContent=()=>`<nav class="tabs" aria-label="应用导航">${hfTabs.map(([r,t])=>hfNavItem(r,t,hfWhich()===r)).join('')}</nav>`;
const hfSetViewBase=setView;
setView=function(head,body,foot='',chat=false){
  $('device').dataset.screen=screen;
  const rootTab=hfTabs.some(([route])=>route===screen);
  hfSetViewBase(head,body,foot||(rootTab?hfTabContent():'<span class="empty-footer" hidden></span>'),chat);
  // Views rendered in place (e.g. filters, configuration steps) keep keyboard access.
  for(const id of ['chat-top','home-now']){const slot=$(id);slot.replaceChildren();slot.hidden=true;}
  const title=$('header').querySelector('.center h3');
  if(title){const heading=document.createElement('h2');heading.className='route-title';heading.append(...title.childNodes);title.replaceWith(heading);}
  hfNameIconButtons($('header'));
  if(screen==='settings'){
    $('header').querySelector('[aria-label=返回]')?.setAttribute('onclick','back()');
    $('header').insertAdjacentHTML('beforeend',hfIconButton('close','关闭设置',"go('home')"));
  }
  hfNameIconButtons($('footer'));
  hfDecorateContent();
};
const hfIconButton=(icon,label,action)=>`<button type="button" class="ghost headerbtn" aria-label="${label}" title="${label}" onclick="${action}">${hfIcon(icon)}</button>`;
const hfAvatars={life:['life','life','助'],secretary:['history','books','秘'],finance:['files','files','财'],creative:['star','daily','创'],notes:['work','work','记']};
const hfAvatarBase=avatar04;
avatar04=function(c){
  const look=hfAvatars[c.id];
  if(!look||look[2]!==c.icon)return hfAvatarBase(c);
  return `<span class="avatar portrait portrait-${look[1]}" aria-hidden="true">${hfIcon(look[0])}</span>`;
};
function hfNameIconButtons(root){
  for(const b of root.querySelectorAll('.headerbtn')){
    const symbol=b.textContent.trim(), handler=b.getAttribute('onclick')||'';
    const config=symbol==='‹'?['back','返回']:symbol==='···'?['more','聊天设置']:symbol==='＋'?
      ['plus',handler.includes('openCreate04')?'新建聊天':handler.includes('chatTools04')?'聊天工具':handler.includes("go('setup')")?'交代生活事务':'新建提醒']:null;
    if(config){b.setAttribute('aria-label',config[1]);b.title=config[1];b.innerHTML=hfIcon(config[0]);}
  }
}
const hfDecorateContent=()=>{
  const main=$('content');
  for(const n of main.querySelectorAll('.chatline04[onclick]:not(button),.homebtn[onclick]:not(button),.line-item.click[onclick]:not(button)')){
    n.setAttribute('role','button');n.tabIndex=0;
  }
  const marks=main.querySelectorAll('.stepbar span');
  [...marks].filter(n=>n.classList.contains('on')).at(-1)?.setAttribute('aria-current','step');
  hfNameFields(main);hfNameFields($('footer'));
};
function hfNameFields(root){
  for(const n of root.querySelectorAll('input:not([aria-label]),select:not([aria-label]),textarea:not([aria-label])')){
    const prev=n.previousElementSibling, parent=n.closest('label');
    if(!parent&&(prev?.tagName==='LABEL'||n.placeholder))n.setAttribute('aria-label',prev?.tagName==='LABEL'?prev.textContent.trim():n.placeholder);
  }
}
const hfList=renderList04;
renderList04=function(){hfList();hfDecorateContent()};
const hfHome=home;
home=function(){
  hfHome();
  const content=$('content'),top=$('header'),search=content.querySelector('input');
  top.innerHTML=`<div class="native-heading"><small>THIS LIFE / 此生</small><h2>${archived05?'聊天归档':'聊天'}</h2><p>${new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(new Date())}</p></div><div class="native-home-actions">${hfIconButton('mail','收信箱',"go('letters')")}${hfIconButton('settings','设置',"go('settings')")}${hfIconButton('plus','新建聊天','openCreate04()')}</div>`;
  if(search){
    const tools=document.createElement('div');tools.className='native-search-row';search.before(tools);
    tools.innerHTML=`<div class="home-filter">${hfIcon('search')}</div><button onclick="go('facts')">曾经</button>`;
    tools.firstElementChild.append(search);
  }
  const list=$('chatlist04');
  const group=document.createElement('section');group.className='native-chat-group';list.before(group);
  group.innerHTML=`<h3>${archived05?'已归档的聊天':'聊天 · 我的空间'}</h3>`;group.append(list);
  const old=content.querySelector('.toolbar');old?.querySelector('button[onclick*="global04"]')?.remove();
  if(!archived05){
    content.insertAdjacentHTML('afterbegin',`<div class="assistant-entry"><button onclick="go('global04')" class="assistant-entry-main"><span class="portrait portrait-life">${hfIcon('bell')}</span><span class="grow"><b>主动服务</b><small>管理各聊天的提醒与规则</small></span>${hfIcon('right','mini')}</button><button class="mini-plan pill ${state.plus?'plus':''}" onclick="go('plus')">${state.plus?'PLUS':'STANDARD'}</button></div>`);
  }
  const dock=$('home-now'),active=$('nowbar');
  if(active)dock.append(active); else dock.innerHTML=hfClockLink('此刻 · 今日自然剩余');
  dock.hidden=false;
};
function hfRemaining(){const now=new Date(),end=new Date(now);end.setHours(24,0,0,0);return clock(end-now);}
function hfClockLink(label){return `<button class="native-clock" onclick="go('now05')">${hfIcon('clock')}<span>${label} <strong data-natural-countdown>${hfRemaining()}</strong></span>${hfIcon('right','mini')}</button>`;}
setInterval(()=>{
  for(const field of document.querySelectorAll('[data-natural-countdown]'))field.textContent=hfRemaining();
},1000);
const hfChat=chat;
chat=function(){
  hfChat();
  const top=$('header'),room=current04(),title=top.querySelector('.center');
  title?.insertAdjacentHTML('beforebegin',avatar04(room));
  title?.insertAdjacentHTML('afterend',hfIconButton('history','历史回顾',"go('facts')"));
  const entry=$('note04'),composer=entry?.closest('.chatinput04');
  if(composer){
    const tool=composer.querySelector('.headerbtn'),send=composer.querySelector('.primary');
    entry.setAttribute('placeholder','写给'+room.name+'…');entry.setAttribute('aria-label','写给'+room.name);
    composer.append(send,tool);
    tool.setAttribute('aria-controls','chat-tool-panel');tool.setAttribute('aria-expanded','false');
    tool.setAttribute('onclick',"if(modal?.kind==='tools04')closeModal();else chatTools04()");
    send.hidden=true;
    entry.removeAttribute('onkeydown');
    entry.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.keyCode!==229){e.preventDefault();sendNote04();}});
    entry.addEventListener('input',()=>{send.hidden=!entry.value.trim();});
    entry.addEventListener('focus',()=>{if(modal?.kind==='tools04')closeModal();});
    const dock=document.createElement('section');dock.id='chat-tool-panel';dock.setAttribute('aria-label','聊天工具面板');dock.hidden=true;composer.after(dock);
  }
  const shortcut=$('content').querySelector(':scope > .quick05');
  if(shortcut||room.id==='life'&&!$('nowbar')){
    const slot=$('chat-top');$('content').before(slot);
    if(shortcut)slot.append(shortcut);else slot.innerHTML=hfClockLink('距今日结束');
    slot.hidden=false;
  }
};
const hfSettings=settings;
settings=function(){
  hfSettings();
  const icons=['spark','bell','sliders','record','history','data'];
  $('content').querySelectorAll('.panel .line-item').forEach((line,i)=>{
    line.insertAdjacentHTML('afterbegin',`<span class="setting-mark">${hfIcon(icons[i]||'settings')}</span>`);
  });
};
const hfPlus=plus;
plus=function(){
  hfPlus();
  const main=$('content'),intro=main.querySelector(':scope > .panel');
  intro?.classList.add('plan-intro');
  if(intro)intro.querySelector('.avatar').innerHTML=hfIcon('spark');
  main.insertAdjacentHTML('beforeend',`<div class="plan-switch"><small>切换版本只影响本原型的权益，不清除记录。</small><button class="small" onclick="togglePlan()">${state.plus?'预览 Standard':'预览 Plus'}</button></div>`);
};
const hfRouteKey=()=>screen==='chat'?`chat:${currentChat}`:screen==='home'&&archived05?'home:archive':screen;
let hfShownRoute=hfRouteKey();
const hfScroll=new Map();
const hfGo=go;
go=function(s,replace=false){
  const prev=$('content'),old=hfShownRoute;if(prev)hfScroll.set(old,prev.scrollTop);
  hfGo(s,replace);
  const view=$('content'),to=hfRouteKey();hfShownRoute=to;
  view.scrollTop=s==='chat'? (hfScroll.get(to)??view.scrollHeight):(hfScroll.get(to)??0);
};
const hfOverlay=$('overlay'), hfDevice=$('device');
const hfRenderModal=renderModal;
renderModal=function(){
  const dock=$('chat-tool-panel'),toggle=$('footer').querySelector('[aria-controls="chat-tool-panel"]');
  const shown=!!dock&&modal?.kind==='tools04';
  const atBottom=$('content').scrollHeight-$('content').scrollTop-$('content').clientHeight<14;
  hfRenderModal();
  if(dock){
    dock.replaceChildren();dock.hidden=!shown;
    toggle?.setAttribute('aria-expanded',String(shown));
    if(shown){
      const tools=hfOverlay.querySelector('.toolgrid05');
      if(tools){
        tools.querySelectorAll('button span').forEach((el,i)=>el.innerHTML=hfIcon(hfToolIcons[i]));
        dock.append(tools);hfOverlay.replaceChildren();
      }
    }
    if(atBottom)$('content').scrollTop=$('content').scrollHeight;
  }
};
let hfModalOpen=false,hfReturn=null;
const hfModalObserver=new MutationObserver(()=>{
  const sheet=hfOverlay.querySelector('.sheet');
  if(sheet){
    hfNameFields(sheet);
    const toolIcons=sheet.querySelectorAll('.toolgrid05 button span');
    toolIcons.forEach((el,i)=>{if(hfToolIcons[i])el.innerHTML=hfIcon(hfToolIcons[i]);});
    sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');
    sheet.setAttribute('aria-label',sheet.querySelector('h2')?.textContent||'操作面板');sheet.tabIndex=-1;
    if(!hfModalOpen)hfReturn=document.activeElement;
    sheet.focus({preventScroll:true});
    hfModalOpen=true;
  }else if(hfModalOpen){hfModalOpen=false;if(hfReturn?.isConnected)hfReturn.focus({preventScroll:true});}
});
hfModalObserver.observe(hfOverlay,{childList:true});
document.addEventListener('keydown',e=>{
  const sheet=hfOverlay.querySelector('.sheet');
  if((sheet||modal?.kind==='tools04')&&e.key==='Escape'){e.preventDefault();closeModal();return}
  if(sheet&&e.key==='Tab'){
    const items=[...sheet.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]')].filter(x=>!x.disabled&&x.getClientRects().length);
    if(items.length&&e.shiftKey&&(document.activeElement===items[0]||document.activeElement===sheet)){e.preventDefault();items.at(-1).focus();}
    else if(items.length&&!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus();}
  }
  if((e.key==='Enter'||e.key===' ')&&e.target.matches('[role=button][tabindex="0"]')){e.preventDefault();e.target.click();}
});
// Critically damped press feedback using the existing physical-motion lab's closed form.
const hfReduced=matchMedia('(prefers-reduced-motion: reduce)'), hfSprings=new WeakMap();
const hfAim=(el,target)=>{
  if(!el||hfReduced.matches)return;
  const a=hfSprings.get(el)??{x:1,v:0,to:1,time:0,frame:0};hfSprings.set(el,a);a.to=target;
  if(a.frame)return;
  a.time=performance.now();
  const advance=(t)=>{
    if(!el.isConnected){a.frame=0;return}
    const dt=Math.min(.05,(t-a.time)/1000);a.time=t;
    const w=2*Math.PI*7.5,y=a.x-a.to,b=a.v+w*y,d=Math.exp(-w*dt);
    a.x=a.to+(y+b*dt)*d;a.v=(b-w*(y+b*dt))*d;
    if(Math.abs(a.x-a.to)<.0004&&Math.abs(a.v)<.008){el.style.scale=a.to===1?'':String(a.to);a.x=a.to;a.v=0;a.frame=0;return}
    el.style.scale=String(a.x);a.frame=requestAnimationFrame(advance);
  };
  a.frame=requestAnimationFrame(advance);
};
let hfPressed=null;
document.addEventListener('pointerdown',e=>{if(e.button!==0)return;hfPressed=e.target.closest?.('button:not(:disabled)');hfAim(hfPressed,.985)});
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,()=>{hfAim(hfPressed,1);hfPressed=null});
window.addEventListener('blur',()=>{hfAim(hfPressed,1);hfPressed=null});
