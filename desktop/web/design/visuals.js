/* Chat icons — from THIS_LIFE_settings_high_fidelity_01.html. */
(function(){
  function icon(name){
    switch(name){
      case 'mic':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3"></rect><path d="M6.5 11.5a5.5 5.5 0 0 0 11 0"></path><path d="M12 17v3"></path><path d="M8.5 20h7"></path></svg>';
      case 'plus':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg>';
      case 'back':
        return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"></path></svg>';
      default:
        return '';
    }
  }
  function patchIconButton(el,name){
    if(!el || el.dataset.lifeIconPatched==='1') return;
    el.dataset.lifeIconPatched='1';
    el.classList.add('life-svg-icon');
    const anchors=[...el.querySelectorAll('.life-thread-back,#mailbox-parent')];
    el.innerHTML=icon(name);
    el.append(...anchors);
  }
  function normalizeIcons(){
    patchIconButton(document.getElementById('chat-voice'),'mic');
    patchIconButton(document.getElementById('chat-tool-button'),'plus');
    ['back-to-chats','mailbox-back','back-from-daily'].forEach(function(id){
      patchIconButton(document.getElementById(id),'back');
    });
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',normalizeIcons,{once:true}); else normalizeIcons();
})();

/* Chat menus and search — from THIS_LIFE_settings_high_fidelity_01.html. */
(function(){
  const menuIcons={
    copy:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="8" width="10" height="12" rx="2"></rect><path d="M6 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>',
    forward:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l8 7-8 7"></path><path d="M5 12h11"></path></svg>',
    favorite:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.5 5.1 5.5.8-4 3.9.9 5.5L12 15.9 7.1 18.3 8 12.8 4 8.9l5.5-.8z"></path></svg>',
    trash:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16"></path><path d="M9 7V4h6v3"></path><path d="M8 10v7"></path><path d="M12 10v7"></path><path d="M16 10v7"></path><path d="M6 7l1 13h10l1-13"></path></svg>',
    multi:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7h11"></path><path d="M9 12h11"></path><path d="M9 17h11"></path><rect x="3.5" y="5.5" width="2.5" height="2.5" rx=".5"></rect><rect x="3.5" y="10.5" width="2.5" height="2.5" rx=".5"></rect><rect x="3.5" y="15.5" width="2.5" height="2.5" rx=".5"></rect></svg>',
    quote:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9H5v4h4l-2 4"></path><path d="M19 9h-4v4h4l-2 4"></path></svg>',
    bell:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 1 1 12 0c0 5 2 6 2 6H4s2-1 2-6"></path><path d="M10 19a2 2 0 0 0 4 0"></path></svg>',
    journal:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h10a2 2 0 0 1 2 2v14H8a2 2 0 0 0-2 2"></path><path d="M6 4v18"></path><path d="M10 8h5"></path><path d="M10 12h5"></path></svg>',
    edit:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l4.5-1 9-9-3.5-3.5-9 9z"></path><path d="M13 6l3.5 3.5"></path></svg>',
    info:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 10v5"></path><path d="M12 7h.01"></path></svg>',
    move:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 8l-4 4 4 4"></path><path d="M16 16l4-4-4-4"></path><path d="M4 12h16"></path></svg>',
    more:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.6"></circle><circle cx="12" cy="12" r="1.6"></circle><circle cx="18" cy="12" r="1.6"></circle></svg>'
  };
  function menuIconFor(text){
    const map=[
      [/复制/, 'copy'],
      [/转发|转发到/, 'forward'],
      [/收藏|取消收藏/, 'favorite'],
      [/删除/, 'trash'],
      [/多选/, 'multi'],
      [/引用|回复/, 'quote'],
      [/提醒/, 'bell'],
      [/日记|素材/, 'journal'],
      [/编辑/, 'edit'],
      [/详情/, 'info'],
      [/移动/, 'move'],
      [/更多/, 'more']
    ];
    return map.find(([re])=>re.test(text))?.[1] || 'more';
  }
  const shortNames={'引用回复':'引用','查看详情':'详情','编辑消息':'编辑','收藏快照':'收藏','查看日记素材':'查看素材','日记素材':'日记素材','转发到其他聊天':'转发','移到其他聊天':'移动','更多…':'更多','更多...':'更多','返回消息操作':'返回','从聊天移除':'移除','永久清除…':'清除','写给未来的自己':'未来信','设个提醒':'提醒','关联已有想做':'关联想做','解除想做关联…':'解除关联','撤销本次计数':'撤销计数','物品位置历史':'位置历史'};
  let anchor=null, animation=null;
  function positionMenu(dlg){
    if(!dlg.open||!dlg.classList.contains('life-message-menu'))return;
    const vw=document.documentElement.clientWidth,vh=window.innerHeight, r=anchor?.isConnected?anchor.getBoundingClientRect():null;
    const w=dlg.offsetWidth,h=dlg.offsetHeight, margin=12,gap=9;
    let cx=r?(r.left+r.right)/2:vw/2;
    let left=Math.max(margin,Math.min(vw-w-margin,cx-w/2));
    let above=!!r&&r.top-h-gap>=margin;
    let top=r?(above?r.top-h-gap:r.bottom+gap):(vh-h)/2;
    top=Math.max(margin,Math.min(vh-h-margin,top));
    dlg.style.left=left+'px';dlg.style.top=top+'px';
    dlg.style.setProperty('--menu-arrow-x',Math.max(18,Math.min(w-18,cx-left))+'px');
    dlg.dataset.side= r && (above||top>=r.bottom)?(above?'above':'below'):'none';
  }
  window.lifePrepareMessageMenu=(dlg,title,source)=>{
    animation?.cancel(); animation=null;
    const enabled=title==='消息操作'||title==='更多消息操作';
    dlg.classList.toggle('life-message-menu',enabled);dlg.classList.remove('life-compact-menu');
    dlg.style.removeProperty('left');dlg.style.removeProperty('top');
    if(!enabled){anchor=null;return false;}
    if(source?.isConnected)anchor=source;
    const body=dlg.querySelector('.chat-dialog-body');
    const buttons=[...body.children].filter(el=>el.matches('button'));
    for(const el of buttons){
      const label=el.getAttribute('aria-label')||el.textContent.trim();
      const short=shortNames[label]||label;
      let key=menuIconFor(label);if(label.startsWith('移到'))key='move';if(label.includes('移除')||label.includes('清除'))key='trash';if(label.startsWith('返回'))key='back';
      el.setAttribute('aria-label',label);el.title=label;
      el.innerHTML='<span class="life-menu-icon" aria-hidden="true">'+(menuIcons[key]||backIcon())+'</span><span class="life-menu-label"></span>';
      el.querySelector('.life-menu-label').textContent=short;
    }
    body.style.setProperty('--menu-cols',Math.min(5,Math.max(1,buttons.length)));
    return true;
  };
  window.lifePositionMessageMenu=(dlg)=>{positionMenu(dlg);if(!window.LifeMotion.reduced()&&dlg.animate){animation=dlg.animate([{opacity:0,transform:'translateY(3px) scale(.98)'},{opacity:1,transform:'none'}],{duration:150,easing:'cubic-bezier(.2,.75,.2,1)'})}};
  function installMessageMenu(){let dlg=document.getElementById('chat-dialog');if(!dlg)return;dlg.addEventListener('click',e=>{if(dlg.classList.contains('life-message-menu')&&e.target===dlg){let r=dlg.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dlg.close()}});dlg.addEventListener('close',()=>{if(dlg.open)return;animation?.cancel();dlg.classList.remove('life-message-menu');dlg.style.removeProperty('left');dlg.style.removeProperty('top');anchor=null;});window.addEventListener('resize',()=>positionMenu(dlg));window.visualViewport?.addEventListener('resize',()=>positionMenu(dlg));}
  function backIcon(){
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"></path></svg>';
  }
  function clearIcon(){
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10"></path><path d="M17 7L7 17"></path></svg>';
  }
  function ensureSearchChrome(){
    const form=document.getElementById('search-form');
    const input=document.getElementById('query');
    const panel=document.getElementById('search');
    const homeSearch=document.getElementById('home-search');
    if(homeSearch && !homeSearch.dataset.lifeSearchPatched){
      homeSearch.dataset.lifeSearchPatched='1';
      homeSearch.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"></circle><path d="m15 15 4 4"></path></svg><span>搜索聊天、记录、素材</span>';
    }
    if(!form || !input || !panel) return;
    input.placeholder='搜索聊天、记录、素材';
    let back=form.querySelector('.life-search-back');
    if(!back){
      back=document.createElement('button');
      back.type='button';
      back.className='life-search-back';
      back.setAttribute('aria-label','返回');
      back.innerHTML=backIcon();
      form.insertBefore(back, form.firstChild);
      back.addEventListener('click',()=>document.getElementById('utility-back').click());
    }
    let clear=form.querySelector('.life-search-clear');
    if(!clear){
      clear=document.createElement('button');
      clear.type='button';
      clear.className='life-search-clear';
      clear.setAttribute('aria-label','清空搜索');
      clear.innerHTML=clearIcon();
      form.insertBefore(clear, form.querySelector('.primary'));
      clear.addEventListener('click', function(){ input.value=''; input.dispatchEvent(new Event('input',{bubbles:true})); input.focus(); updateClear(); });
    }
    function updateClear(){ clear.hidden=!input.value; }
    input.addEventListener('input', updateClear);
    updateClear();
  }
  function install(){ ensureSearchChrome(); installMessageMenu(); }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded', install, {once:true}); else install();
})();

/* Shell, chat and clock — from THIS_LIFE_settings_high_fidelity_01.html. */
(()=>{'use strict';
const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s)),root=document.documentElement,shell=$('#shell'),hero=$('#hero'),nav=$('#navigation'),roomList=$('#room-list'),messages=$('#messages'),dialog=$('#chat-dialog');
const icons={life:'<path d="M12 21V10M12 13C4 13 3 7 3 4c6 0 9 3 9 9Zm0 3c0-6 3-9 9-9 0 5-3 9-9 9Z"/>',books:'<path d="M12 6v15M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2Z"/>',daily:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',work:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M8 9h8M8 13h5"/>',things:'<rect x="4" y="8" width="16" height="13" rx="3"/><path d="M3 3h18v5H3zM9 13h6"/>',sport:'<path d="M3 13c4 0 6-3 7-8l3 4 4 4 4 1v5H3zM3 16h18M12 10l-2 2"/>',files:'<path d="M4 4h9l3 3h4v13H4Z"/><path d="M8 13h8M8 16h5"/>',chat:'<path d="M20 11a8 8 0 0 1-8 8H5l1.5-3.5A8 8 0 1 1 20 11Z"/><path d="M8 11h8"/>',drawers:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 12h18M10 8h4M10 16h4"/>',remaining:'<circle cx="12" cy="12" r="8.5"/><path d="M12 6.5V12l4 2"/>',clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l4 2"/>',voice:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M9 21h6"/>',plus:'<path d="M12 5v14M5 12h14"/>',photo:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8" cy="9" r="2"/><path d="m3 17 6-5 4 4 4-6 4 5"/>',pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',count:'<path d="M9 4 7 20M17 4l-2 16M4 9h16M3 15h16"/>',quote:'<path d="M3 6h7v8H6v4H3Zm11 0h7v8h-4v4h-3Z"/>',bell:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5ZM10 20h4"/>',star:'<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9Z"/>'};
function svg(name,cls=''){return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.files}</svg>`}
const color={life:'linear-gradient(140deg,#f2efcb,#b6d4ad)',books:'linear-gradient(140deg,#e9e6f5,#b3c5e3)',daily:'linear-gradient(145deg,#f7e4cc,#e4bdb0)',work:'linear-gradient(145deg,#d9e8e4,#9ecac1)',things:'linear-gradient(145deg,#f2ebd2,#dfcca4)',sport:'linear-gradient(145deg,#e7efcf,#b8d49e)',files:'linear-gradient(145deg,#e0e9ef,#b8ced9)'};
const brand=$('.brand');brand.insertAdjacentHTML('beforeend','<img class="life-newbrand" src="/design/wordmark.png" alt="" width="38" height="38"><span class="life-wordmark">此生<small>THIS LIFE</small></span>');
hero.querySelector('.hero-copy').insertAdjacentHTML('afterbegin','<span class="life-kicker">THIS LIFE / 此生</span>');hero.querySelector('.hero-copy').insertAdjacentHTML('beforeend','<span class="life-date"></span>');$('.life-date').textContent=new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'long'}).format(new Date());
hero.insertAdjacentHTML('beforeend','<svg class="life-prism" viewBox="0 0 260 100" fill="none" aria-hidden="true"><defs><linearGradient id="chatPrism" x1="0" x2="1"><stop stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity=".3"/></linearGradient></defs><path d="M0 51H85M85 51C135 51 166 3 260 3M85 51C135 51 166 30 260 30M85 51H260M85 51C135 51 166 75 260 75M85 51C135 51 166 98 260 98" stroke="url(#chatPrism)" stroke-width="1.6" stroke-linecap="round"/><path d="M85 51C135 51 166 3 260 3V30C166 30 135 51 85 51ZM85 51C135 51 166 75 260 75V98C166 98 135 51 85 51Z" fill="#fff" opacity=".22"/><circle cx="85" cy="51" r="3.5" fill="#fff"/></svg>');
nav.querySelectorAll('button[data-page]').forEach(b=>b.querySelector('.nav-art')?.insertAdjacentHTML('beforeend',svg(({home:'chat',drawers:'drawers',remaining:'remaining'})[b.dataset.page]||'files','life-navsvg')));nav.insertAdjacentHTML('afterbegin','<span class="life-nav-indicator" aria-hidden="true"></span>');$('#now-strip').insertAdjacentHTML('afterbegin',svg('clock','life-clockicon'));for(const [id,k] of [['chat-voice','voice'],['chat-tool-button','plus']]){let b=$('#'+id);b.classList.add('life-glyph');if(!b.dataset.lifeIconPatched)b.insertAdjacentHTML('beforeend',svg(k,'life-toolsvg'))}
$('.clock-card h2').insertAdjacentHTML('afterend','<svg class="life-hourglass" viewBox="0 0 160 190" aria-hidden="true"><defs><linearGradient id="lifeHG" x1=".15" y1="0" x2=".85" y2="1"><stop stop-color="#7fcbb9"/><stop offset=".48" stop-color="#e8ecac"/><stop offset="1" stop-color="#95c97f"/></linearGradient><radialGradient id="lifeGlow"><stop stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><path d="M49 8H111Q137 8 137 34V54Q137 73 109 83Q87 91 87 95Q87 101 109 108Q137 118 137 138V157Q137 182 111 182H49Q23 182 23 157V138Q23 118 51 108Q73 101 73 95Q73 91 51 83Q23 73 23 54V34Q23 8 49 8Z" fill="url(#lifeHG)"/><ellipse cx="71" cy="43" rx="47" ry="29" fill="url(#lifeGlow)"/><ellipse cx="88" cy="147" rx="46" ry="30" fill="url(#lifeGlow)"/><path d="M56 95h48" stroke="#587654" stroke-width="1.5" stroke-dasharray="1 6" stroke-linecap="round"/><circle class="grain" cx="80" cy="95" r="1.8" fill="#587654"/><circle class="grain life-grain-late" cx="80" cy="95" r="1.4" fill="#587654" /></svg>');
const activeViews=new Set(['home','chat','search','mailbox','daily','diary','clock','chat-observation','drawers','drawer','remaining','past','past-observation','answers','settings','inbox','letter']);let previousView='',lastRoom='',lastMessageIds=new Set();const reduced=window.LifeMotion.reduced;const active=()=>root.classList.contains('life-system');
// Analytic critically damped response with initial velocity: no restart jerk during retargeting.
function target(el,value,kind='press'){if(kind==='nav'){window.LifeMotion.slide(el,value,()=>{let b=[...nav.querySelectorAll('button[data-page]')];return b.length>1?b[1].offsetLeft-b[0].offsetLeft:0},0)}else window.LifeMotion.press(el,value)}
let held=new Map();document.addEventListener('pointerdown',e=>{if(!active()||reduced())return;let b=e.target.closest('button');if(!b||b.disabled||b.getAttribute('aria-disabled')==='true'||!b.matches('.primary,.device-action,.device-actions button,.device-rows button,.chat-round,.icon-button,.chat-tool,.room-menu,.chat-button,.record-row,#navigation button,.mail-button,.want-button,.want-chip,.future-actions button,.history-btn'))return;held.set(e.pointerId,b);target(b,b.matches('.record-row')?1-(1-Number(getComputedStyle(document.documentElement).getPropertyValue('--life-press-scale')||.985))*.67:Number(getComputedStyle(document.documentElement).getPropertyValue('--life-press-scale')||.985))},{passive:true});function release(e){let b=held.get(e.pointerId);if(b){target(b,1);held.delete(e.pointerId)}}document.addEventListener('pointerup',release,true);document.addEventListener('pointercancel',release,true);window.addEventListener('blur',()=>{held.forEach(b=>target(b,1));held.clear()});
function settleFrames(el,dist=6,ms=220){if(active())window.LifeMotion.enter(el,dist,ms)}
function decorateRooms(){for(let b of roomList.querySelectorAll('button[data-room]')){let id=b.dataset.room,im=b.querySelector('.tile-art[data-default-room]');if(!icons[id]||!im)continue;if(im.dataset.defaultRoom!==id){im.classList.remove('life-replaced');b.querySelector('.life-room-icon')?.remove();continue}if(!b.querySelector('.life-room-icon')){let sp=document.createElement('span');sp.className='life-room-icon';sp.setAttribute('aria-hidden','true');sp.style.setProperty('--avatar-light',color[id]);sp.innerHTML=svg(id);im.before(sp)}im.classList.add('life-replaced')}}
function decorateTools(){for(let b of dialog.querySelectorAll('.chat-tool')){let icon=b.querySelector('b');if(!icon||icon.querySelector('svg'))continue;let t=b.textContent;let map=[[/相册|照片|图片|拍摄/,'photo'],[/语音|录音/,'voice'],[/时迹|计时/,'clock'],[/计数/,'count'],[/物品/,'things'],[/位置|地点/,'pin'],[/摘录/,'quote'],[/想做/,'drawers'],[/日记/,'books'],[/生活观察/,'star'],[/提醒/,'bell'],[/未来信|书信/,'daily'],[/文件|附件/,'files']];let k=map.find(([r])=>r.test(t))?.[1];if(k){let original=icon.textContent;icon.innerHTML='<span class="life-old-tool">'+original+'</span>'+svg(k,'life-toolsvg');}}}
let queued=false;function update(){queued=false;let view=shell.dataset.view||'home';root.classList.toggle('life-system',activeViews.has(view));if(!active()) {previousView=view;return}if(view==='home'){decorateRooms();$('#heading').textContent==='此生'&&($('#heading').textContent='聊天');}if(view==='chat'){const im=$('#room-avatar');let id=im.dataset.defaultRoom;let old=$('#chat .life-header-avatar');if(id&&icons[id]){if(!old){old=document.createElement('span');old.className='life-header-avatar life-room-icon';im.before(old)}if(old.dataset.id!==id){old.dataset.id=id;old.style.setProperty('--avatar-light',color[id]);old.innerHTML=svg(id)}im.classList.add('life-replaced')}else{old?.remove();im.classList.remove('life-replaced')}let room=$('#room-title').textContent,ids=new Set(Array.from(messages.children,x=>x.id));if(previousView==='chat'&&room===lastRoom){for(let x of messages.children)if(x.id&&!lastMessageIds.has(x.id))settleFrames(x.querySelector('.chat-msg-content')||x,8,250)}lastMessageIds=ids;lastRoom=room}if(view!==previousView){let dest=({home:$('#home'),chat:$('#chat .transcript'),search:$('#search'),mailbox:$('#mailbox'),daily:$('#daily')})[view];if(previousView)settleFrames(dest,5,210)}previousView=view;let selected=Array.from(nav.querySelectorAll('button[data-page]')).findIndex(b=>b.hasAttribute('aria-current'));target($('.life-nav-indicator'),Math.max(0,selected),'nav');if(dialog.open)decorateTools();let h=$('.life-hourglass');if(h)h.dataset.running=String(/暂停/.test($('#clock-toggle').textContent)&&!$('#clock-toggle').disabled)}function schedule(){if(!queued){queued=true;queueMicrotask(update)}}
new MutationObserver(schedule).observe(shell,{attributes:true,attributeFilter:['data-view']});new MutationObserver(schedule).observe(roomList,{childList:true});new MutationObserver(schedule).observe(messages,{childList:true});new MutationObserver(schedule).observe(nav,{attributes:true,attributeFilter:['aria-current'],subtree:true});new MutationObserver(schedule).observe($('#clock-toggle'),{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});new MutationObserver(()=>{if(dialog.open){schedule();settleFrames(dialog,16,260)}}).observe(dialog,{attributes:true,attributeFilter:['open']});new MutationObserver(schedule).observe(dialog.querySelector('.chat-dialog-body'),{childList:true});window.addEventListener('resize',schedule);matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',schedule);schedule();
})();

/* Mail art — from THIS_LIFE_settings_high_fidelity_01.html. */
(()=>{'use strict';
const panel=document.getElementById('mailbox'),body=document.getElementById('mailbox-body'),title=document.getElementById('mailbox-title');if(!panel||!body||!title)return;
const $=(q,e=body)=>e.querySelector(q),$$=(q,e=body)=>Array.from(e.querySelectorAll(q));const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const mapping={'每日信箱':'daily','收件箱':'inbox','收信箱':'inbox','阅读来信':'letter','日记信纸':'edit','阅读日记':'read','选择日记格式':'templates','格式预览':'preview','专项日记':'special','生活底稿':'draft','选择素材':'materials','写给未来':'future'};
const presets={没格式:['editorial','free'],流水账:['field','chron'],经典日记:['botanical','classic'],三行日记:['editorial','three'],碎片日记:['pixel','fragment'],复盘日记:['editorial','review'],心情日记:['aero','mood'],感恩日记:['botanical','thanks'],见闻日记:['field','observe'],照片日记:['postcard','photo'],书信日记:['night','letter'],剪贴簿:['postcard','scrap'],自定义:['editorial','custom'],梦境日记:['night','dream'],旅行日记:['postcard','travel'],创作日记:['pixel','create'],学习日记:['field','study'],育儿日记:['botanical','child']};
const themeColors={editorial:['#f2f1e9','#777d70'],botanical:['#e9efd9','#7c986a'],field:['#efe6d5','#8e8063'],aero:['#d6edf0','#639599'],postcard:['#f3dfcf','#a8896c'],pixel:['#e0ebdc','#789373'],night:['#304751','#c7d7cc']};
const envelopeIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5.5" width="18" height="13" rx="2.7"/><path d="m4 7 8 6.2L20 7M4 17l5-4M20 17l-5-4"/></svg>';
const pageIcon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/></svg>';
let seq=0;function envelopeArt(kind){let id='life-mail-art-'+(++seq),cool=kind==='inbox',a=cool?'#f9fdff':'#fffdf2',b=cool?'#c0cce7':'#e5c7b5',c=cool?'#a2b9d4':'#b7c5a0';return `<svg class="life-mail-object" viewBox="0 0 190 200" aria-hidden="true"><defs><linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><linearGradient id="${id}b" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="${c}" stop-opacity=".85"/></linearGradient><linearGradient id="${id}c" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="#ffffff" stop-opacity=".68"/></linearGradient></defs><g transform="translate(9 20) rotate(-9 85 95)"><rect x="22" y="49" width="145" height="100" rx="11" fill="#fff" opacity=".27" transform="translate(-9 9) rotate(-6 90 100)"/><path d="M22 68L89 14Q95 10 101 14L167 68V145H22Z" fill="url(#${id}a)" stroke="#ffffff" stroke-opacity=".7"/><g class="life-letter-slip"><rect x="37" y="27" width="114" height="106" rx="6" fill="url(#${id}c)" stroke="#ffffff" stroke-opacity=".9"/><path d="M52 47H104M52 58H131M52 69H120M52 80H99" stroke="#849683" stroke-opacity=".46" stroke-width="1.6" stroke-linecap="round"/><g transform="translate(112 84)" fill="none" stroke="#87a47a" stroke-width="1.4"><path d="M0 23Q9 8 14 0M6 14Q-2 13-3 6Q4 5 6 14M10 8Q18 9 20 2Q13 0 10 8"/></g></g><path d="M22 68L93 116 167 68V147Q167 157 157 157H32Q22 157 22 147Z" fill="url(#${id}b)" stroke="#fff" stroke-opacity=".78"/><path d="M23 150L93 103 166 150" fill="none" stroke="#ffffff" stroke-opacity=".74" stroke-width="1.5"/><path d="M22 68L93 116 167 68" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.6"/><circle cx="93" cy="116" r="12" fill="${cool?'#93a8c8':'#8eac80'}"/><path d="M87 116h4m0 0q5 0 9-5m-9 5h9m-9 0q5 0 9 5" fill="none" stroke="#fff" stroke-width=".9" stroke-linecap="round"/></g><g fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.4"><path d="M168 18v13m-6-6.5h12M17 24v8m-4-4h8M157 175v9m-4.5-4.5h9"/></g></svg>`}
const leaf='<svg class="life-paper-deco" viewBox="0 0 90 120" aria-hidden="true"><g fill="none" stroke="#799767" stroke-width="1.2"><path d="M50 117Q53 66 30 15M48 84Q22 64 11 48M45 64Q68 44 78 18M49 103Q70 92 83 70"/></g><g fill="#b3c99a" stroke="#90a878" stroke-width=".55"><path d="M34 35Q9 29 12 8Q31 13 34 35Z M44 51Q63 32 62 13Q43 24 44 51Z M27 72Q5 69 3 48Q24 50 27 72Z M57 60Q82 50 84 27Q65 36 57 60Z M48 95Q29 91 22 76Q44 74 48 95Z M66 91Q87 89 88 67Q68 71 66 91Z"/></g></svg>';
function seal(theme){let moon=theme==='night';return `<svg class="life-letter-seal" viewBox="0 0 64 64" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="32" cy="32" r="29" stroke-dasharray="1 2"/><circle cx="32" cy="32" r="24" stroke-width=".8"/>${moon?'<path d="M39 15a18 18 0 1 0 8 32 18 18 0 0 1-8-32Z" fill="currentColor" fill-opacity=".2"/><path d="M45 18v8m-4-4h8"/>':'<path d="M18 40Q40 38 43 18Q21 18 18 40ZM18 40l24-21M27 32l-2-8M32 27l9 1"/>'}</svg>`}
function setPaper(p){if(p.dataset.paperStyled)return;p.dataset.paperStyled='1';let tag=$(':scope>.mail-row .mail-tag',p)?.textContent.trim()||$('h3',p)?.textContent.trim()||'';let isLetter=p.classList.contains('mail-letter'),f=presets[tag]||Object.entries(presets).find(([n])=>tag.startsWith(n))?.[1]||['editorial','custom'];if(isLetter)f=[tag==='未来信'?'night':tag==='回忆信'?'botanical':'editorial','formal'];p.dataset.paperTheme=f[0];p.dataset.paperFormat=f[1];if(isLetter){p.insertAdjacentHTML('afterbegin',seal(f[0]));/* keep existing first row first for selectors */p.append(p.querySelector('.life-letter-seal'));}else if(f[0]==='botanical')p.insertAdjacentHTML('beforeend',leaf);let j=0;for(let sec of $$('.mail-section',p)){let h=$(':scope>h4',sec);if(h){h.dataset.paperNum=String(++j).padStart(2,'0');for(let label of $$('.mail-label',sec)){let first=label.firstChild;if(first?.nodeType===3&&first.textContent.trim().startsWith(h.textContent.trim()))label.classList.add('life-duplicate-label')}}for(let t of $$('textarea:not([disabled])',sec))if(!t.placeholder)t.placeholder='写下想留下的内容……'}}
function mini(theme,format){let shape=format==='photo'||format==='scrap'?'<rect x="14" y="10" width="43" height="34" rx="3" fill="currentColor" opacity=".22"/><path d="m15 40 13-14 10 10 8-7 10 11" stroke="currentColor" fill="none"/><path d="M65 14h36m-36 9h30m-30 9h24m-24 9h34" stroke="currentColor" opacity=".6"/>':format==='mood'?'<g fill="currentColor" opacity=".45"><circle cx="24" cy="15" r="6"/><circle cx="45" cy="15" r="6"/><circle cx="66" cy="15" r="6"/><circle cx="87" cy="15" r="6"/></g><path d="M18 31H99M18 41H81" stroke="currentColor" opacity=".6"/>':format==='chron'?'<path d="M24 9v40M33 14h64M33 27h52M33 40h61" stroke="currentColor" opacity=".6"/><g fill="currentColor"><circle cx="24" cy="14" r="2.5"/><circle cx="24" cy="27" r="2.5"/><circle cx="24" cy="40" r="2.5"/></g>':format==='fragment'?'<rect x="15" y="9" width="44" height="18" rx="3" fill="currentColor" opacity=".2"/><rect x="64" y="9" width="42" height="18" rx="3" fill="currentColor" opacity=".3"/><rect x="15" y="33" width="91" height="15" rx="3" fill="currentColor" opacity=".15"/>':`<path d="M18 12h${format==='free'?46:65}M18 24h80M18 35h70M18 46h82" stroke="currentColor" stroke-width="${format==='free'?1:1.25}" stroke-linecap="round" opacity=".55"/>`;return `<svg viewBox="0 0 120 58" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${shape}</svg>`}
let prev='',pending=false;function sync(){pending=false;if(panel.hidden)return;const route=panel.dataset.mailRoute;const view=route==='read-diary'?'read':route??mapping[title.textContent.trim()]??'other';panel.dataset.mailView=view;
for(let h of $$('.mail-hero')){if(!h.querySelector('.life-mail-object'))h.insertAdjacentHTML('beforeend',envelopeArt(view));}
if(view==='inbox'){let row=$('#mailbox-body>.mail-stack>.mail-row');if(row&&row.querySelectorAll('button[aria-pressed]').length===4)row.classList.add('life-mail-tabs');}
for(let b of $$('.mail-envelope')){if(!b.querySelector('.life-envelope-tile')){let type=b.textContent;let colors=type.includes('未来信')?'linear-gradient(135deg,#e3dcf5,#c0cde7)':type.includes('回忆信')?'linear-gradient(135deg,#eee7cc,#d4dfbe)':type.includes('欢迎信')?'linear-gradient(135deg,#f4ddcb,#edd0b8)':'linear-gradient(135deg,#dce9d8,#b7d6c2)';let tile=document.createElement('span');tile.className='life-envelope-tile';tile.style.setProperty('--letter-light',colors);tile.innerHTML=envelopeIcon;b.prepend(tile)}for(let tag of $$('.mail-tag',b))tag.classList.toggle('life-unread',tag.textContent.trim()==='未读');}
for(let g of $$('.mail-glyph'))if(!g.querySelector('svg')&&g.textContent.trim()==='▤'){g.innerHTML=pageIcon;g.setAttribute('aria-hidden','true')}
for(let t of $$('.mail-template'))if(!t.querySelector('.life-template-mini')){let n=t.querySelector('strong')?.textContent.trim(),[th,fmt]=presets[n]||['editorial','custom'],[bg,ink]=themeColors[th];let miniEl=document.createElement('span');miniEl.className='life-template-mini';miniEl.style.setProperty('--sample-bg',bg);miniEl.style.setProperty('--sample-ink',ink);miniEl.innerHTML=mini(th,fmt);t.prepend(miniEl)}
for(let p of $$('.mail-paper'))setPaper(p);
if(view!==prev){prev=view;if(!reduced()&&body.animate){let target=view==='edit'||view==='read'||view==='letter'?$('.mail-paper'):$('.mail-hero')||body.firstElementChild;if(target){window.LifeMotion.enter(target,6,220)}}}}
function schedule(){if(!pending){pending=true;queueMicrotask(sync)}}
new MutationObserver(schedule).observe(body,{childList:true,subtree:true});new MutationObserver(schedule).observe(title,{childList:true,characterData:true,subtree:true});new MutationObserver(()=>{if(panel.hidden)prev='';else schedule()}).observe(panel,{attributes:true,attributeFilter:['hidden']});schedule();
})();

/* Want art — from THIS_LIFE_settings_high_fidelity_01.html. */
(()=>{
const root=document.documentElement,shell=document.querySelector('#shell'),want=document.querySelector('#want-do');if(!shell||!want)return;
const NS='http://www.w3.org/2000/svg';const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const shapes={work:'<rect x="4" y="7" width="16" height="13" rx="3"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M4 12h16M10 12v2h4v-2"/>',study:'<path d="M12 6C8 3 5 4 3 5v14c4-1 6-1 9 1 3-2 5-2 9-1V5c-2-1-5-2-9 1v14"/>',creative:'<path d="m12 3 2.8 5.2L20 11l-5.2 2.8L12 19l-2.8-5.2L4 11l5.2-2.8L12 3Z M19 16v5m-2.5-2.5h5"/>',daily:'<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM10 20v-6h4v6"/>',idea:'<path d="M9 18h6m-5 3h4M8 15c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7z"/>',task:'<circle cx="12" cy="12" r="8"/>',check:'<circle cx="12" cy="12" r="8"/><path d="m8 12 3 3 5-6"/>',drawer:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M3 12h18M10 8.5h4M10 15.5h4"/>',clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l4 2"/>',budget:'<path d="M12 3v9h9a9 9 0 1 1-9-9Z M15 3a9 9 0 0 1 6 6h-6z"/>',play:'<path d="m9 5 10 7-10 7z"/>',back:'<path d="m15 5-7 7 7 7"/>',dream:'<path d="M12 2v20M2 12h20M5 5l14 14M19 5 5 19"/>',habit:'<path d="M20 7v5h-5M4 17v-5h5M5.5 8a7.5 7.5 0 0 1 12-2L20 9M4 15l2.5 3a7.5 7.5 0 0 0 12-2"/>',goal:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>'};
const colors={work:'#dce8cf',study:'#d9dff4',creative:'#f1dfd0',daily:'#d8e9dc',idea:'#f4e8c7',task:'#e5ece1',clock:'#d5e8e3',budget:'#e4e5cc',drawer:'#e8e6df',goal:'#d7e8dc',habit:'#e5deef',dream:'#d8e6ed',check:'#dcebd8'};
function icon(k){return `<svg class="want-line-icon" viewBox="0 0 24 24" aria-hidden="true">${shapes[k]||shapes.drawer}</svg>`}
function optic(){let s=document.createElementNS(NS,'svg');s.setAttribute('class','want-optic');s.setAttribute('viewBox','0 0 220 210');s.setAttribute('aria-hidden','true');s.innerHTML='<g fill="none" stroke="#ffffff" stroke-width="1.25" opacity=".85"><ellipse cx="119" cy="100" rx="47" ry="85" transform="rotate(34 119 100)"/><ellipse cx="119" cy="100" rx="36" ry="78" transform="rotate(34 119 100)"/><ellipse cx="119" cy="100" rx="25" ry="71" transform="rotate(34 119 100)"/><path d="M3 134Q75 134 116 100T217 22M3 134Q75 134 116 100T217 70M3 134Q75 134 116 100T217 117M3 134Q75 134 116 100T217 168"/></g><circle cx="116" cy="100" r="4" fill="white" opacity=".9"/><circle cx="174" cy="51" r="2.5" fill="white"/><circle cx="56" cy="166" r="2.5" fill="white"/>';return s}
function tabDecor(){let t=want.querySelector('.want-tabs');if(!t)return;let btns=[...t.querySelectorAll('.want-chip')];if(btns.length!==4)return;let i=Math.max(0,btns.findIndex(b=>b.classList.contains('current')));let ind=t.querySelector('.want-tab-indicator');if(!ind){ind=document.createElement('span');ind.className='want-tab-indicator';ind.setAttribute('aria-hidden','true');t.prepend(ind)}window.LifeMotion.slide(ind,i,()=>ind.offsetWidth,i)}
function kindFor(name,old){if(/时间余额|容量|分配/.test(name))return'budget';if(/时迹|历史/.test(name)||old==='◷')return'clock';if(/暂时放这/.test(name)||old==='▤')return'drawer';if(name==='工作')return'work';if(name==='学习')return'study';if(name==='创作')return'creative';if(name==='日常')return'daily';if(name==='灵感')return'idea';if(/习惯/.test(name))return'habit';if(/梦想/.test(name))return'dream';if(/目标/.test(name))return'goal';if(/✓|√|☑/.test(old))return'check';if(/○|◯/.test(old))return'task';return null}
function decorate(){root.classList.toggle('life-want',shell.dataset.view==='drawers');if(shell.dataset.view!=='drawers'){return}tabDecor();let title=want.querySelector('.want-top h2')?.textContent||'';
for(let section of want.querySelectorAll('.want-section')){let name=section.querySelector('.want-section-head h3')?.textContent||'';if(name.startsWith('旅程'))section.dataset.section='journey';if(name==='成果进度')section.dataset.section='outcome'}
for(let el of want.querySelectorAll('.want-invite,.want-feature')){let kind=title==='时间余额'?'budget':title==='梦想'?'dream':title==='习惯详情'?'habit':title==='想做的事'?'goal':'feature';el.dataset.kind=kind;if(!el.querySelector('.want-optic')){let art=optic();if(kind==='goal')art.innerHTML='<g fill="none" stroke="white" stroke-width="1.6"><circle cx="137" cy="105" r="76"/><circle cx="137" cy="105" r="53"/><circle cx="137" cy="105" r="29"/><path d="M32 184 137 105 203 49" stroke-dasharray="4 6"/></g><circle cx="137" cy="105" r="4" fill="white"/>';if(kind==='habit')art.innerHTML='<g fill="none" stroke="white" stroke-width="1.5"><path d="M12 120 C40 45 62 45 90 120 S140 195 168 120 S208 45 230 120"/><path d="M12 144 C40 69 62 69 90 144 S140 219 168 144 S208 69 230 144" opacity=".6"/><path d="M12 96 C40 21 62 21 90 96 S140 171 168 96 S208 21 230 96" opacity=".6"/></g>';el.append(art)}}
for(let el of want.querySelectorAll('.want-icon')){if(el.dataset.wantDecor)continue;let name=el.closest('.want-open')?.querySelector('.want-row-text strong')?.textContent?.trim()||'',k=kindFor(name,el.textContent.trim());if(!k&&!el.querySelector('img'))k='drawer';if(!k)continue;el.dataset.wantDecor='1';el.style.setProperty('--want-icon-fill',colors[k]);el.innerHTML=icon(k)}
for(let b of want.querySelectorAll('.want-drawer-grid .want-row>.want-button,.want-top>.want-link')){if(b.querySelector('svg'))continue;if(!b.getAttribute('aria-label'))b.setAttribute('aria-label',b.textContent.trim());b.innerHTML=icon(b.closest('.want-top')?'back':'play')}
// Comparison bars use the exact existing text. No inferred or added data.
if(title==='时间余额'){let records=[];for(let card of want.querySelectorAll('.want-card')){let p=card.querySelector('p');let m=p?.textContent.match(/计划\s*([\d.]+)h\s*·\s*本周实际\s*([\d.]+)h/);if(m)records.push({card,plan:+m[1],actual:+m[2]})}let max=Math.max(1,...records.flatMap(r=>[r.plan,r.actual]));for(let r of records){if(r.card.querySelector('.want-budget-compare'))continue;let c=document.createElement('div');c.className='want-budget-compare';c.setAttribute('aria-hidden','true');c.innerHTML=[['计划',r.plan,'plan'],['实际',r.actual,'actual']].map(([n,v,k])=>`<div class="want-budget-line ${k}"><span>${n}</span><div class="want-budget-track"><i></i></div><b>${v}h</b></div>`).join('');c.querySelectorAll('.want-budget-track i').forEach((bar,i)=>{bar.style.width=`${[r.plan,r.actual][i]/max*100}%`});r.card.append(c)}}
}
let queued=false;function schedule(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;decorate()})}new MutationObserver(schedule).observe(want,{childList:true,subtree:true});new MutationObserver(schedule).observe(shell,{attributes:true,attributeFilter:['data-view']});decorate();
})();

/* Future art — from THIS_LIFE_settings_high_fidelity_01.html. */
(()=>{
const root=document.documentElement,shell=document.querySelector('#shell'),mod=document.querySelector('#future-module');if(!shell||!mod)return;
const paths={back:'<path d="m15 5-7 7 7 7"/>',life:'<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',summer:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',weekend:'<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M8 3v4m8-4v4M4 10h16m-8 4h4m-4 3h4"/>',birthday:'<path d="M5 13h14v7H5zM3 20h18M8 13V9m4 4V9m4 4V9M8 6V4m4 2V3m4 3V4M5 15c2 3 5 3 7 0 2 3 5 3 7 0"/>',book:'<path d="M12 6C8 3 5 4 3 5v14c4-1 6-1 9 1 3-2 5-2 9-1V5c-2-1-5-2-9 1v14"/>',meet:'<path d="M12 20 4.8 12.8A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 7.2 5.8Z"/>',film:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4m-4 6h4m10-6h4m-4 6h4"/>',create:'<path d="m12 3 2.8 5.2L20 11l-5.2 2.8L12 19l-2.8-5.2L4 11l5.2-2.8L12 3Z M19 16v5m-2.5-2.5h5"/>',coffee:'<path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 9h2a2 2 0 0 1 0 4h-2M3 21h17M8 3v2m5-2v2"/>',default:'<circle cx="12" cy="12" r="8"/><path d="M12 7v5l4 2"/>'};
const icon=k=>`<svg class="future-line-icon" viewBox="0 0 24 24" aria-hidden="true">${paths[k]||paths.default}</svg>`;
function kind(t){return /我的人生/.test(t)?'life':/夏天|四季|日落/.test(t)?'summer':/星期|元旦/.test(t)?'weekend':/生日/.test(t)?'birthday':/书|学习/.test(t)?'book':/见面|回家|朋友|伴侣|家人|宠物|重要的人/.test(t)?'meet':/电影|游戏|音乐|展览/.test(t)?'film':/创作|作品|文章|灵感|技能|第一次|工作/.test(t)?'create':/咖啡|火锅|食物|做饭/.test(t)?'coffee':'default'}
function art(k){let shape='';if(k==='horizon'){shape='<g fill="none" stroke="#fff" stroke-width="1.5"><ellipse cx="132" cy="105" rx="106" ry="55" transform="rotate(-27 132 105)"/><ellipse cx="132" cy="105" rx="106" ry="38" transform="rotate(-27 132 105)"/><ellipse cx="132" cy="105" rx="106" ry="20" transform="rotate(-27 132 105)"/><circle cx="132" cy="105" r="48" stroke-opacity=".6"/><path d="M16 160 132 105 231 22M132 105 248 84" stroke-dasharray="4 6"/></g><circle cx="132" cy="105" r="6" fill="white"/><circle cx="205" cy="53" r="3.5" fill="#fff"/>'}else if(k==='life'){shape='<g fill="none" stroke="#7198b3" stroke-width="1.4" opacity=".7"><path d="M20 166Q80 30 240 36M20 166Q105 95 240 105M20 166Q130 170 240 180"/><path d="M38 145Q108 55 220 45M50 156Q112 114 220 115" stroke-dasharray="2 6"/></g><circle cx="20" cy="166" r="5" fill="#7198b3"/>'}else if(k==='meet'){shape='<g fill="none" stroke="white" stroke-width="2"><circle cx="100" cy="105" r="63"/><circle cx="166" cy="105" r="63"/><path d="M133 53v104" stroke-dasharray="3 7"/></g><circle cx="133" cy="105" r="5" fill="white"/>'}else if(k==='book'){shape=Array.from({length:7},(_,i)=>`<rect x="${42+i*25}" y="${56+(i%3)*13}" width="20" height="${106-(i%3)*13}" rx="3" fill="none" stroke="white" stroke-width="2"/><path d="M${45+i*25} 145h14" stroke="white"/>`).join('')}else{shape=`<g transform="translate(68 43) scale(5.5)" fill="none" stroke="white" stroke-width=".7" stroke-linecap="round" stroke-linejoin="round">${paths[k]||paths.default}</g>`}return `<svg class="future-art" viewBox="0 0 260 210" aria-hidden="true">${shape}</svg>`}
function addArt(el,k){if(!el.querySelector(':scope > .future-art'))el.insertAdjacentHTML('beforeend',art(k))}
let x=0,v=0,t=0,raf=0,oldPage='';let last=0;function motion(){let t=mod.querySelector('.future-unit-tabs'),bar=t?.querySelector('.future-unit-indicator');if(!bar)return;let n=Math.max(0,[...t.querySelectorAll('button')].findIndex(b=>b.getAttribute('aria-pressed')==='true'));window.LifeMotion.slide(bar,n,()=>bar.offsetWidth,n)}
let prev='';function decorate(){let active=!mod.hidden&&mod.getClientRects().length>0;root.classList.toggle('life-future',active);if(!active){prev='';return}const header=mod.querySelector('.future-header'),title=header?.querySelector('h2')?.textContent.trim()||'';mod.dataset.designPage=title==='未来'?'home':title==='我的人生方格'?'grid':title==='四季和特别的日子'?'calendar':'detail';if(title==='未来'){
let intro=mod.querySelector(':scope > [data-role="main-figure"]');if(intro){intro.classList.add('future-intro');addArt(intro,'horizon')}
let life=mod.querySelector(':scope > .future-row');if(life&&/我的人生/.test(life.textContent)){life.classList.add('future-life-tile');addArt(life,'life')}
let grids=mod.querySelectorAll(':scope > .future-grid');for(let g of grids){if(g.textContent.includes('星期六'))g.dataset.role='seasons'}
let last=mod.querySelector(':scope > .future-card:last-child');if(last&&last.textContent.includes('此前的版本'))last.dataset.role='legacy';}
let back=header?.querySelector('button');if(back&&!back.querySelector('svg')){back.setAttribute('aria-label',back.textContent.trim());back.innerHTML=icon('back')}
for(let row of mod.querySelectorAll('.future-row')){if(row.dataset.futureDecor)continue;let strong=row.querySelector('strong');if(!strong)continue;let text=strong.textContent.trim();let k=kind(text);row.dataset.kind=k;row.dataset.futureDecor='1';strong.textContent=text.replace(/^[▦▤◇♡✎☕☀]\s*/,'');if(!row.classList.contains('future-life-tile')){let span=document.createElement('span');span.className='future-tile-icon';span.setAttribute('aria-hidden','true');span.innerHTML=icon(k);row.prepend(span)}let help=row.querySelector('.future-help');if(help&&/^(?:约\s*)?[\d,.]+(?:万)?\s*(?:天|次|本|小时|杯|部|年)$/.test(help.textContent.trim()))row.dataset.numeric='true'}
for(let card of mod.querySelectorAll('.future-card')){let h=card.querySelector(':scope > h3')?.textContent.trim();if(h==='今天的推算'){card.dataset.role='estimate';if(card.querySelector('.future-number'))addArt(card,kind(title))}else if(h==='已经发生的生活')card.dataset.role='actual';else if(mod.dataset.designPage==='calendar'&&h){card.dataset.role='calendar';card.dataset.kind=kind(h);addArt(card,kind(h))}}
for(let m of mod.querySelectorAll('.future-mosaic'))m.dataset.kind=kind(title);
let cells=mod.querySelector('.future-cells');if(cells){let card=cells.closest('.future-card');if(!card.querySelector('.future-grid-summary')){let text=card.querySelector('.future-help')?.textContent||'',m=text.match(/已走过\s*([\d,]+)\s*([年月周])/);if(m){let summary=document.createElement('div');summary.className='future-grid-summary';summary.innerHTML=`<b>${m[1]}</b><small>${m[2]}已经走过</small>`;summary.setAttribute('aria-hidden','true');card.prepend(summary)}}if(!card.querySelector('.future-legend')){let l=document.createElement('div');l.className='future-legend';l.setAttribute('aria-hidden','true');l.innerHTML='<span class="past"><i></i>已走过</span><span class="current"><i></i>当前</span><span><i></i>设想中的以后</span>';cells.after(l)}let tabs=[...mod.querySelectorAll(':scope > .future-actions')].find(a=>a.children.length===3&&[...a.children].every(b=>b.matches('button[aria-pressed]')));if(tabs&&!tabs.classList.contains('future-unit-tabs')){tabs.classList.add('future-unit-tabs');let indicator=document.createElement('i');indicator.className='future-unit-indicator';indicator.setAttribute('aria-hidden','true');tabs.prepend(indicator);motion()}}
if(title!==prev){prev=title;if(!matchMedia('(prefers-reduced-motion: reduce)').matches){window.LifeMotion.enter(mod,5,220)}}}
let queued=false;function schedule(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;decorate()})}new MutationObserver(schedule).observe(mod,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});new MutationObserver(schedule).observe(shell,{attributes:true,attributeFilter:['data-view']});decorate();
})();

/* History art — from THIS_LIFE_settings_high_fidelity_01.html. */
(()=>{const wb=document.getElementById('history-workbench'),want=document.getElementById('want-do'),shell=document.getElementById('shell');if(!wb||!shell)return;const root=document.documentElement;let queued=false;function update(){queued=false;const view=shell.dataset.view;root.dataset.lifeView=view||'home';if(view==='past'){const intro=wb.querySelector('.history-flow>.history-intro');if(intro&&intro.querySelector('h3')?.textContent.trim()==='回到那一天')intro.dataset.compact='true';const back=wb.querySelector('.history-head>.history-row>.history-btn');if(back&&!back.querySelector('svg')&&back.textContent.includes('返回')){back.setAttribute('aria-label',back.textContent.trim());back.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>'}}if(view==='drawers'&&want){for(const el of want.querySelectorAll('.want-invite svg.want-optic,.want-feature[data-kind=dream] svg.want-optic')){if(el.dataset.refactorArt)continue;el.dataset.refactorArt='1';el.innerHTML='<g fill="none" stroke="#527d66" stroke-width="1.4" stroke-linecap="round" opacity=".7"><path d="M210 205C155 174 142 110 152 36M161 158C120 132 88 125 58 82M150 113C176 91 196 60 201 22"/><path d="M145 99Q96 98 88 53Q133 57 145 99M165 148Q213 136 219 98Q180 101 165 148M115 125Q64 138 40 110Q89 97 115 125" fill="#ffffff62"/></g>'}}}function schedule(){if(!queued){queued=true;queueMicrotask(update)}}new MutationObserver(schedule).observe(shell,{attributes:true,attributeFilter:['data-view']});new MutationObserver(schedule).observe(wb,{childList:true,subtree:true});if(want)new MutationObserver(schedule).observe(want,{childList:true,subtree:true});update()})();
