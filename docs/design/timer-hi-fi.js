// High-fidelity presentation on top of the v0.4 timer prototype.
const icons = {
  drawer:'<rect x="4" y="8" width="16" height="12" rx="2"/><path d="M4 8V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v3M10 12h4"/>',
  now:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.5"/>',
  review:'<path d="M4 11a8 8 0 1 1 2 6.5M4 6v5h5m3-3v4l2.5 1.5"/>',
  bell:'<path d="M18 10a6 6 0 0 0-12 0c0 4-2 5-2 7h16c0-2-2-3-2-7ZM10 20h4"/>',
  note:'<path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M9 15l1-4 7-7 3 3-7 7-4 1Z"/>',
  more:'<circle cx="5" cy="12" r=".85"/><circle cx="12" cy="12" r=".85"/><circle cx="19" cy="12" r=".85"/>',
  right:'<path d="m9 6 6 6-6 6"/>', back:'<path d="m15 6-6 6 6 6"/>', down:'<path d="m6 9 6 6 6-6"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>',
  play:'<path d="m9 5 10 7-10 7Z"/>', pause:'<path d="M9 6v12m6-12v12"/>',
  check:'<path d="m5 12 4.5 4.5L19 7"/>',
  sound:'<path d="M4 9h4l4-4v14l-4-4H4Zm11 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
  silent:'<path d="M4 9h4l4-4v14l-4-4H4Zm11 1 5 5m0-5-5 5"/>',
  music:'<path d="M9 17V6l10-2v11M9 9l10-2"/><ellipse cx="6.5" cy="17" rx="2.5" ry="2"/><ellipse cx="16.5" cy="15" rx="2.5" ry="2"/>',
  next:'<path d="m6 6 8 6-8 6ZM17 6v12"/>',
};
const icon = name => `<svg class="sym" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
const accent = d => ({'视频创作':'var(--creative)','《此生》开发':'var(--clock-tint)','阅读':'var(--study-tint)','生活':'var(--daily-tint)'})[d]||'var(--drawer-tint)';
const stamp = (d,k='drawer') => `<span class="stamp" style="--tint:${accent(d)}">${icon(k)}</span>`;
const tabs = [['drawers','drawer','抽屉'],['now','now','此刻'],['review','review','回顾']];
const eyebrow = (en,title,desc='') => `<div class="heading"><span class="eyebrow">${en}</span><h1>${title}</h1>${desc?`<p>${desc}</p>`:''}</div>`;
const pageHead = (en,title,desc,actions='') => `<header class="top">${eyebrow(en,title,desc)}<div class="top-tools">${actions}</div></header>`;
const actionIcon = (glyph,label,action,attrs='') => `<button class="iconbtn" aria-label="${label}" title="${label}" onclick="${action}" ${attrs}>${icon(glyph)}</button>`;
let reviewBackup = null;

function navHtml(){return tabs.map(([p,i,t])=>`<button class="nav-link ${page===p?'active':''}" ${page===p?'aria-current="page"':''} onclick="menuOpen=false;${p==='drawers'?"selectedDrawer='';":''}nav('${p}')">${icon(i)}<span>${t}</span></button>`).join('')}
function render(){
  const s=data.active, hasDock=!!s&&page!=='now';
  $('#side').innerHTML=`<div class="brand">${$('#brand').innerHTML}<span>计时</span></div><nav class="nav">${navHtml()}</nav><div class="side-group"><div class="side-label">我的抽屉</div>${drawers.map(d=>`<button class="drawer-btn ${page==='drawers'&&selectedDrawer===d.name?'active':''}" onclick="selectDrawer('${esc(d.name)}')">${stamp(d.name)}<span>${esc(d.name)}</span></button>`).join('')}</div><div class="side-group"><div class="side-label">快捷记录</div><button class="drawer-btn" onclick="openReminder()">${icon('bell')}独立提醒</button><button class="drawer-btn" onclick="quickNote()">${icon('note')}随手记</button></div><footer><button class="review-entry" onclick="reviewControls()">原型评审 ${icon('right')}</button><small>计时原型 · 仅当前浏览器</small></footer>`;
  $('#mobile').innerHTML=navHtml();
  $('#main').innerHTML=(reviewBackup?'<div class="sample-banner"><span>正在浏览评审示例 · 不保存</span><button class="plain" onclick="leaveReview()">退出示例</button></div>':'')+(page==='now'?nowPage():page==='drawers'?drawersPage():reviewPage());
  $('#right').innerHTML=(page!=='now'?finishCard():'')+rightPage();
  $('#sticky').hidden=!hasDock;
  document.body.classList.toggle('has-dock',hasDock);
  $('#sticky').innerHTML=s&&hasDock?`<button class="dock-current" onclick="nav('now')">${stamp(s.drawer,'now')}<span class="grow"><strong>${esc(s.name)}</strong><small id="sticky-phase">${esc(display(s).phase)}</small></span></button><span class="time-small" id="sticky-clock">${fmt(display(s).ms)}</span>${actionIcon(s.paused?'play':'pause',s.paused?'继续':'暂停','pause()')}<button class="primary dock-finish" onclick="finish()">收工</button>`:'';
  updateClock();
}

function dial(s){
  const d=display(s),p=s?.protocol||data.settings.preset;
  const label=s?d.phase:p.kind==='free'?'准备开始':p.kind==='periodic'?'预备 · 周期提示':'准备投入';
  const state=s?.paused?'paused':s?.phase==='rest'?'rest':s?'work':'idle';
  return `<div class="dial dial-${state}">
    <div class="dial-face"></div>
    <svg class="dial-ring" viewBox="0 0 270 270" aria-hidden="true">
      <circle class="dial-guide" cx="135" cy="135" r="111"/>
      <circle class="dial-track" cx="135" cy="135" r="120"/>
      ${Array.from({length:60},(_,i)=>`<line class="${i%5===0?'major':''}" x1="135" y1="${i%5===0?4:6}" x2="135" y2="${i%5===0?10:9}" transform="rotate(${i*6},135,135)"/>`).join('')}
      <circle id="progress" cx="135" cy="135" r="120" pathLength="100" transform="rotate(-90,135,135)" stroke-dasharray="${d.frac*100} 100"/>
    </svg>
    <div class="dial-inner"><span id="phase-label" class="phase">${label}</span><div class="time ${!s&&p.work>=60?'is-long':''}" id="clock">${s?fmt(d.ms):p.kind==='free'||p.kind==='periodic'?'00:00':fmt(Math.round(p.work*60000))}</div>
    ${s?`<span class="actual-total">实际投入 <strong id="live-total">${human(total(s))}</strong></span>`:`<span class="muted">${p.kind==='free'?'从零开始，记下这段时间':p.kind==='periodic'?'按设定间隔提示，不中断计时':'到点方式由所选节奏决定'}</span>`}</div>
  </div>`;
}

function nowPage(){
  const s=data.active,p=s?.protocol||data.settings.preset;
  const state=s?.phase==='rest'?'break':s?.paused?'is-paused':s?'is-running':'is-idle';
  const setting=pageHead('TIMER','此刻','',`<div class="menu-anchor">${actionIcon('more','更多操作','toggleMenu()',`aria-expanded="${menuOpen}"`)}${timerMenu()}</div>`);
  let config=s?`<div class="active-heading"><div class="badges"><span><i class="dot"></i>${esc(p.name)}</span><button class="tag" onclick="editActive()">${icon('drawer')}${esc(s.drawer||'未归属')}</button></div><button class="activity-name" onclick="editActive()">${esc(s.name)}${icon('note')}</button></div>`:
    `<div class="draft-row"><label class="activity-wrap"><span>这段时间用来做什么</span><input id="activity" class="activity-input" placeholder="写下活动名称（选填）" value="${esc(draft)}" oninput="draft=this.value" onkeydown="if(event.key==='Enter')startPrepared()"></label><button class="outline assignment" onclick="chooseDrawer()">${icon('drawer')}<span>${esc(draftDrawer||'归属抽屉')}</span>${icon('down')}</button></div>
      <div class="mode-tabs" role="group" aria-label="计时方式">${[['free','正计时'],['countdown','倒计时'],['rhythm','节奏']].map(([id,label])=>{let sel=id==='rhythm'?!['free','countdown'].includes(p.id):p.id===id;return `<button aria-pressed="${sel}" class="${sel?'selected':''}" onclick="quickMode('${id}')">${label}${id==='rhythm'?icon('down'):''}</button>`}).join('')}</div>`;
  let timer=!s&&p.id==='countdown'?`<div class="countdown-face"><span class="phase">设置时长</span>${inlineCountdown()}<div class="duration-presets">${[5,10,15,25,40,60,90].map(m=>`<button class="chip ${p.work===m?'selected':''}" aria-pressed="${p.work===m}" onclick="setCountdown(${m*60})">${m} 分</button>`).join('')}</div><label class="end-rule">到点后 <select class="end-select" onchange="setEndAction(this.value)"><option value="continue" ${p.endAction!=='stop'?'selected':''}>提醒并继续</option><option value="stop" ${p.endAction==='stop'?'selected':''}>自动收工</option></select></label></div>`:dial(s);
  let actions=s?.phase==='rest'&&!s.paused?`<button class="outline" onclick="finish()">收工</button><button class="primary" onclick="nextWork()">${icon('play')}下一段</button><button class="outline" onclick="pause()">暂停休息</button>`:s?`<button class="outline" onclick="finish()">收工</button><button class="primary" onclick="pause()">${icon(s.paused?'play':'pause')}${s.paused?'继续':'暂停'}</button>${s.phase==='rest'?'<button class="outline" onclick="nextWork()">下一段</button>':p.rest>0?'<button class="outline" onclick="beginRest()">休息</button>':'<button class="outline" onclick="openSwitch()">切换</button>'}`:`<button class="primary start-btn" onclick="startPrepared()">${icon('play')}开始</button>`;
  return `${setting}${!s?finishCard():''}<section class="paper timer-paper ${state}" aria-label="计时台"><div class="timer-core ${s?'session-core':''}">${config}${timer}${!s&&!['free','countdown'].includes(p.id)?`<button class="chip rhythm-picker" onclick="protocolDialog()">${esc(p.name)} · ${durationLabel(p)} ${icon('down')}</button>`:''}<div class="timer-actions">${actions}</div>${s?.checkpoint?`<div class="resume-note"><small>上次留下的断点</small><div class="note">${esc(s.checkpoint)}</div></div>`:''}</div>${soundRow(s?.sound||data.settings.sound)}${mobileReminder()}</section>${s?finishCard():''}${suspendedView()}${!s?`<section class="section quick-section"><div class="section-head"><h2>快速开始</h2><small>直接归入抽屉</small></div><div class="quick-grid">${drawers.map(d=>`<button class="quick" onclick="startDrawer('${esc(d.name)}')">${stamp(d.name)}<strong>${esc(d.name)}</strong>${icon('play')}</button>`).join('')}</div></section>`:''}${s?.notes?.length?`<details class="paper section thought-list"><summary>暂存的念头 · ${s.notes.length} 条</summary>${s.notes.map(n=>`<div class="record"><small>${clock(n.time)}</small><div class="grow note">${esc(n.text)}</div></div>`).join('')}</details>`:''}`;
}
function mobileReminder(){
  const next=data.reminders.filter(r=>!r.done).sort((a,b)=>a.due-b.due)[0];
  return next?`<button class="mobile-reminder" onclick="$('#reminders').scrollIntoView({block:'start'})">${icon('bell')}<span class="grow"><strong>${esc(next.name)}</strong><small>独立提醒 · 不计入投入</small></span><span class="time-small" data-due="${next.due}">${fmt(next.due-now())}</span>${icon('right')}</button>`:'';
}
function suspendedView(){return data.suspended.length?`<section class="section"><div class="section-head"><h2>之前在做</h2><small>暂离的时间不计入</small></div><div class="paper list-paper">${data.suspended.map(x=>`<div class="record suspended-row">${stamp(x.drawer,'now')}<div class="grow"><strong>${esc(x.name)}</strong><br><small>已投入 ${human(total(x))}</small>${x.checkpoint?`<div class="muted note">${esc(x.checkpoint)}</div>`:''}</div><button class="plain" onclick="finish('${x.id}')">收工</button><button class="outline" onclick="resume('${x.id}')">继续</button></div>`).join('')}</div></section>`:''}
function soundRow(id){return `<div class="audio-row"><button class="audio-main" onclick="soundDialog()">${stamp('《此生》开发','music')}<span class="grow"><strong>音乐与提示</strong><small>${id==='local'&&localName?esc(localName):id==='local'?'背景音乐已开启':'背景音乐关闭'}</small></span>${icon('right')}</button><div class="audio-actions">${id==='local'&&phaseLists.work.length?actionIcon(musicPaused?'play':'pause',musicPaused?'播放音乐':'暂停音乐','toggleMusic()')+actionIcon('next','下一首','nextTrack()'):''}${actionIcon(data.settings.cue?'sound':'silent','到点提示音','data.settings.cue=!data.settings.cue;save();unlockAudio();render()',`aria-pressed="${data.settings.cue}"`)}</div></div>`}
function finishCard(){
  const r=data.records.find(x=>x.id===lastFinish);if(!r)return '';
  return `<section class="paper finish-card" aria-label="收工回执"><div class="row between"><span class="receipt-label">${icon('check')}已收工 · 已保存</span>${actionIcon('close','关闭收工卡片','dismissFinish()')}</div>
    <div class="receipt-body"><div><h2>${esc(r.name)}</h2><small>${clock(r.created)} – ${clock(r.end)} · ${esc(r.drawer||'未归属')}</small></div><div><small>实际投入</small><div class="stat">${human(r.duration)}</div></div></div>
    <div class="receipt-actions">${[['记一句','noteDialog'],['留个快照','snapshotDialog'],['留下断点','checkpointDialog'],['修正','editRecord']].map(([text,fn])=>`<button class="chip" onclick="${fn}('${r.id}')">${text}</button>`).join('')}</div><button class="outline receipt-resume" onclick="continueFinished('${r.id}')">${icon('play')}继续刚才的活动</button></section>`;
}
function recordHtml(r){
  const times=r.segments?.length?`${clock(r.segments[0].start)}–${clock(r.segments.at(-1).end)}${r.segments.length>1?' · '+r.segments.length+' 段':''}`:esc(r.date||dayKey(r.created));
  const source={live:'计时',manual:'补录',estimate:'估时',unknown:'未知时长'}[r.source]||'记录';
  return `<div class="record entry-row"><div class="entry-identity">${stamp(r.drawer,'now')}<div class="grow"><div class="record-title"><strong>${esc(r.name)}</strong> <span class="mini-tag">${source}</span></div><small>${times}${r.drawer?' · '+esc(r.drawer):''}</small>${r.checkpoint?`<div class="muted note">断点 · ${esc(r.checkpoint)}</div>`:''}${r.notes?.length?`<div class="muted note">${esc(r.notes.map(n=>n.text).join(' / '))}</div>`:''}</div></div><div class="entry-actions">${r.snapshot?`<img src="${esc(r.snapshot)}" alt="工作快照">`:''}<span>${r.duration==null?'—':human(r.duration)}</span><button class="plain" onclick="editRecord('${r.id}')" aria-label="修改：${esc(r.name)}">修改</button></div></div>`;
}
function drawersPage(){
  const d=drawers.find(x=>x.name===selectedDrawer);
  if(!d)return `${pageHead('DRAWERS','抽屉','查看各抽屉的累计投入，或直接开始计时。')}<div class="drawer-grid">${drawers.map(x=>{const rs=data.records.filter(r=>r.drawer===x.name);return `<article class="paper drawer-card" style="--tint:${accent(x.name)}"><button class="drawer-open" onclick="selectDrawer('${esc(x.name)}')">${stamp(x.name)}<h2>${esc(x.name)}</h2>${icon('right')}</button><div class="drawer-metric"><div class="stat">${human(unionDuration(rs.flatMap(r=>r.segments||[])))}</div><small>已确认的投入 · ${rs.length} 条记录</small></div><button class="outline" onclick="startDrawer('${esc(x.name)}')">${icon('play')}开始计时</button></article>`}).join('')}</div>`;
  const name=esc(d.name),rs=data.records.filter(r=>r.drawer===d.name),sum=unionDuration(rs.flatMap(r=>r.segments||[])),es=rs.filter(r=>r.source==='estimate'),estimate=es.reduce((n,r)=>n+(r.duration||0),0),cp=rs.find(r=>r.checkpoint),def=data.drawerDefaults[d.name];
  return `<button class="plain back-link" onclick="selectDrawer('')">${icon('back')}全部抽屉</button>${pageHead('DRAWER',name,'',actionIcon('more','抽屉计时偏好',`drawerConfig('${name}')`))}<section class="paper drawer-hero" style="--tint:${accent(d.name)}"><div class="row between">${stamp(d.name)}<span class="mini-tag">${rs.length} 条记录</span></div><div class="drawer-metric"><small>累计确认投入</small><div class="stat">${human(sum)}</div>${es.length?`<small>另有估时约 ${human(estimate)}</small>`:''}</div><div class="row wrap"><button class="primary" onclick="startDrawer('${name}')">${icon('play')}开始计时</button><button class="outline" onclick="newForDrawer('${name}')">指定活动</button></div></section>
  <section class="section"><div class="section-head"><h2>上次留下的断点</h2></div><div class="paper drawer-checkpoint">${cp?`<strong>${esc(cp.name)}</strong><div class="note">${esc(cp.checkpoint)}</div>`:'<p class="empty">还没有断点。收工时可以记下下次从哪继续。</p>'}</div></section>
  <button class="paper preference-row" onclick="drawerConfig('${name}')">${stamp(d.name,'now')}<span class="grow"><strong>抽屉计时偏好</strong><small>${esc(def?.preset?.name||'跟随全局计时方式')} · ${esc(sounds.find(a=>a.id===def?.sound)?.name||'跟随全局声音')}</small></span>${icon('right')}</button>
  <section class="section"><div class="section-head"><h2>投入记录</h2></div><div class="paper list-paper">${rs.map(recordHtml).join('')||'<div class="empty">这个抽屉还没有记录。</div>'}</div></section>`;
}
function reviewPage(){
  const rs=dayRecords(historyDate),est=rs.filter(r=>r.source==='estimate');
  return `${pageHead('REVIEW','回顾','按日期查看已经记录的时间。',`<button class="primary" onclick="editRecord()">${icon('plus')}补录</button>`)}
  <section class="paper review-hero"><div class="review-date">${actionIcon('back','前一天','shiftDate(-1)')}<input type="date" aria-label="回顾日期" class="field" value="${historyDate}" onchange="historyDate=this.value||dayKey(now());render()">${actionIcon('right','后一天','shiftDate(1)')}<button class="plain" onclick="historyDate=dayKey(now());render()">今天</button></div>
  <div class="review-metrics"><div><small>确认投入 · 重叠区间只算一次</small><div class="stat">${human(dailyTotal(historyDate))}</div></div>${est.length?`<div class="estimate"><small>估计时长 · 不并入确认投入</small><div class="stat">约 ${human(est.reduce((t,r)=>t+(r.duration||0),0))}</div></div>`:''}</div>${timeline(historyDate)}<p class="timeline-caption">空白表示未记录，不代表空闲。</p></section>
  <section class="section"><div class="section-head"><h2>时间记录</h2><button class="plain" onclick="undoLast()" ${undo?'':'disabled'}>撤销</button></div><div class="paper list-paper">${rs.map(r=>recordHtml(r)+(overlap(r,r.id)?'<div class="warn">与其他记录存在重叠，已确认总时间按区间并集计算。</div>':'')).join('')||'<div class="empty">这一天还没有计时记录。</div>'}</div></section><section class="section"><div class="section-head"><h2>随手记</h2><button class="outline" onclick="quickNote()">${icon('plus')}记一句</button></div><div class="paper list-paper">${data.notes.filter(n=>dayKey(n.time)===historyDate).map(n=>`<div class="record"><small>${clock(n.time)}</small><div class="grow note">${esc(n.text)}</div></div>`).join('')||'<div class="empty">这一天没有随手记。</div>'}</div></section>`;
}
function rightPage(){
  const k=dayKey(now()),rs=dayRecords(k),waiting=data.reminders.filter(r=>!r.done),done=data.reminders.filter(r=>r.done);
  const reminder=(r,ended)=>`<div class="record reminder-row"><div class="grow"><strong>${esc(r.name)}</strong><br><small>${ended?'已到点':'不计入投入'}</small></div>${ended?'':`<span class="time-small" data-due="${r.due}">${fmt(r.due-now())}</span>`}${actionIcon('close',ended?'清除提醒':'取消提醒',`cancelReminder('${r.id}')`)}</div>`;
  return `<div class="rail-inner"><section class="paper today-card"><div class="section-head"><span class="eyebrow">TODAY</span><small>${new Intl.DateTimeFormat('zh-CN',{month:'long',day:'numeric',weekday:'short'}).format(now())}</small></div><h2>今天</h2><div class="stat">${human(dailyTotal(k))}</div><small>确认投入 · ${rs.length} 条记录</small>${timeline(k)}<button class="plain rail-link" onclick="historyDate=dayKey(now());nav('review')">查看今日回顾 ${icon('right')}</button></section>
  <section class="paper rail-card" id="reminders"><div class="section-head"><h2>独立提醒</h2>${actionIcon('plus','添加独立提醒','openReminder()')}</div>${waiting.map(r=>reminder(r,false)).join('')||'<p class="empty">没有等待中的提醒。</p>'}${done.map(r=>reminder(r,true)).join('')}</section>
  <section class="paper rail-card"><div class="section-head"><h2>最近记录</h2><button class="plain" onclick="editRecord()">补录</button></div>${rs.slice(0,4).map(recordHtml).join('')||'<p class="empty">今天还没有计时记录。</p>'}</section><p class="rail-foot">${storageOK?'数据仅在当前浏览器。':'当前浏览器不支持本地保存。'}<br>通知和背景音乐仅作网页内演示。</p></div>`;
}

let dialogReturnFocus = null;
function showModal(title,html){
  const old=$('#timer-dialog');
  if(!old)dialogReturnFocus=document.activeElement;
  else old.close();
  modal=title;
  $('#dialogs').innerHTML=`<dialog id="timer-dialog" class="modal" aria-labelledby="timer-dialog-title"><div class="modal-head"><h2 id="timer-dialog-title">${esc(title)}</h2>${actionIcon('close','关闭','closeModal()','autofocus')}</div><div class="modal-status"></div><div class="modal-body">${html}</div></dialog>`;
  const el=$('#timer-dialog');
  const actions=el.querySelector('.modal-body > .actions:last-child');
  if(actions){actions.classList.add('modal-footer');el.append(actions);}
  const accessibleNames={'quick-note':'随手记内容','record-note':'记录内容','cp-note':'下次从这里继续','snap-file':'选择快照图片','local-file':'选择本地音乐'};
  Object.entries(accessibleNames).forEach(([id,label])=>el.querySelector('#'+id)?.setAttribute('aria-label',label));
  el.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
  el.addEventListener('click',e=>{if(e.target===el){const r=el.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal()}});
  // Expose labels to keyboard and assistive tech for the legacy form templates.
  el.querySelectorAll('label.label').forEach(label=>{const field=label.nextElementSibling;if(field?.matches('input[id],select[id],textarea[id]')) label.htmlFor=field.id});
  el.showModal();
}
function closeModal(){
  if(!modal)return;
  modal='';$('#timer-dialog')?.close();$('#dialogs').innerHTML='';
  if(dialogReturnFocus?.isConnected)dialogReturnFocus.focus({preventScroll:true});
  dialogReturnFocus=null;
}

const reviewCases=[['idle','准备开始','空闲、填写活动与归属'],['countdown','设置倒计时','时分秒、常用时长与到点行为'],['work','投入中','剩余时间与累计投入'],['pause','已暂停','暂停时不增加实际投入'],['rest','休息中','休息后开启下一段'],['over','延长投入','到点后继续记录'],['finish','已收工','回执、断点、快照、修正'],['drawer','抽屉详情','累计投入、偏好与历史'],['review','回顾','时间轴、估时和未记时长']];
function reviewControls(){showModal('原型评审',`<p class="muted">直接查看不同界面状态。示例可以操作，但不会覆盖你的原型记录。</p><div class="demo-options">${reviewCases.map(([key,name,desc])=>`<button class="option" onclick="enterReview('${key}')"><span class="grow"><strong>${name}</strong><br><small>${desc}</small></span>${icon('right')}</button>`).join('')}</div>${reviewBackup?'<div class="actions"><button class="outline" onclick="leaveReview()">退出示例</button></div>':''}`)}
function enterReview(key){
  closeModal();
  if(!reviewBackup)reviewBackup={data,page,selectedDrawer,lastFinish,draft,draftDrawer,historyDate,undo,phaseLists,musicPaused};
  else Object.values(phaseLists).flat().forEach(f=>URL.revokeObjectURL(f.url));
  stopMusic();phaseLists={work:[],rest:[],end:[]};musicPaused=false;data=initial();undo=null;lastFinish=null;menuOpen=false;selectedDrawer='';draft='';draftDrawer='';page='now';
  const t=now();const local=new Date(t);local.setHours(0,0,0,0);if(t-local.getTime()<90*60000)local.setDate(local.getDate()-1);const sampleDay=local.getTime(),scale=Math.min(1,(t-sampleDay-60000)/(15*3600000));historyDate=dayKey(sampleDay);
  const sample=(id,name,drawer,h,m,length,extra={})=>{const start=sampleDay+Math.round((h*60+m)*scale)*60000,end=start+Math.max(1,Math.floor(length*scale))*60000;return{id,name,drawer,source:'manual',created:start,end,segments:[{start,end}],duration:end-start,notes:[],...extra}};
  data.settings.cue=false;
  data.records=[sample('demo-cut','调整开场节奏','视频创作',14,22,32,{checkpoint:'从第 3 个镜头继续，先听一遍转场处的环境声。'}),sample('demo-read','读《设计心理学》','阅读',10,45,24),sample('demo-build','整理计时模块想法','《此生》开发',9,15,28)];
  data.notes=[{time:sampleDay+Math.floor(11*60*scale)*60000,text:'把计时和提醒分开：提醒到了，不代表这一段工作应该结束。'}];
  if(key==='countdown'){quickMode('countdown');draft='读完这一章';draftDrawer='阅读';}
  if(['work','pause','rest','over'].includes(key)){
    const rest=key==='rest',paused=key==='pause',over=key==='over',elapsed=rest?90000:over?27*60000:8*60000+24*1000;const start=t-elapsed;
    data.active={id:'demo-active',name:'剪片 · 试一版开场',drawer:'视频创作',created:rest?start-25*60000:start,segments:rest?[{start:start-25*60000,end:start}]:paused?[{start,end:t}]:[],open:paused||rest?null:start,phase:rest?'rest':'work',phaseStart:paused?null:start,phaseAccum:paused?elapsed:0,paused,round:1,notified:over,protocol:{...presets[over?1:2],work:25, ...(over?{endAction:'continue'}:{})},sound:'silent',notes:[],checkpoint:'',lastBell:0};
    if(key==='rest')data.reminders=[{id:'demo-reminder',name:'取洗好的衣服',due:t+11*60000+32*1000,done:false}];
  }
  if(key==='finish'){lastFinish='demo-cut';data.records[0].source='live';data.records[0].protocolSpec={...presets[0]};draft='';}
  if(key==='drawer'){page='drawers';selectedDrawer='视频创作';}
  if(key==='review'){page='review';data.records.unshift({id:'demo-estimate',name:'挑选参考资料',drawer:'视频创作',date:historyDate,created:t,end:t,source:'estimate',segments:[],duration:18*60000,notes:[]},{id:'demo-unknown',name:'整理素材文件夹',drawer:'视频创作',date:historyDate,created:t,end:t,source:'unknown',segments:[],duration:null,notes:[]});}
  render();window.scrollTo(0,0);
}
function leaveReview(){
  if(!reviewBackup)return;
  closeModal();stopMusic();Object.values(phaseLists).flat().forEach(f=>URL.revokeObjectURL(f.url));
  ({data,page,selectedDrawer,lastFinish,draft,draftDrawer,historyDate,undo,phaseLists,musicPaused}=reviewBackup);reviewBackup=null;menuOpen=false;
  render();checkClock();syncAudio();window.scrollTo(0,0);
}
function renderDialTime(d){
  const el=$('#clock');if(!el)return;
  const str=(d.over?'+':'')+fmt(d.ms);if(el.textContent!==str)el.textContent=str;el.classList.toggle('is-long',str.length>6);
}
function notify(text){
  const area=$('#timer-dialog .modal-status')||$('#toast');
  $('#toast').innerHTML='';clearTimeout(toastTimer);
  area.innerHTML=`<div class="${area.id==='toast'?'toast':'dialog-feedback'}" role="status">${esc(text)}</div>`;
  toastTimer=setTimeout(()=>area.innerHTML='',3600);
}


function segmentField(x){
  return `<fieldset class="seg-field"><legend>投入片段</legend>${actionIcon('close','移除投入片段',"this.closest('.seg-field').remove()")}
    <label><span>开始时间</span><input class="field seg-start" type="datetime-local" step="1" value="${dt(x.start)}"></label>
    <label><span>结束时间</span><input class="field seg-end" type="datetime-local" step="1" value="${dt(x.end)}"></label></fieldset>`;
}
