import { setupScenes } from './scenes.js';
import { setupPrivateTools } from './private-tools.js';
import { $, node, time, isLifeV02, isCurrentDesign, keepsPanelHistory, roomPortrait, voidNotebook, renderRooms, renderDrawers, renderTasks, renderFuture, cancelLifeMotion, playLifeMotion, cloneLifeEnvelope, createTranscriptViewport, createEdgeElastic } from './workspace.js';
import { createFutureUI } from './future.js';
import { phoneChatMedia, phoneFilesRoom } from './phone-chat-media.js';


const pages = {
  home: ['此生', 'decor_chat_header_desktop'],
  chat: ['聊天', null],
  mailbox: ['信箱', null],
  daily: ['每日信箱', null],
  diary: ['日记信纸', null],
  drawers: ['想做', 'decor_drawer_header_desktop'],
  drawer: ['抽屉', null],
  remaining: ['未来', 'decor_balance_header_desktop'],
  'past-observation': ['历史回顾 · 生活观察', null],
  'chat-observation': ['聊天 · 记录工具', null],
  answers: ['历次回答', null],
  past: ['历史回顾', null],
  search: ['搜索', null],
  inbox: ['来信', null],
  letter: ['来信', null],
};
const roots = new Set(['home', 'drawers', 'remaining']);
const rootFor = { chat: 'home', mailbox: 'home', daily: 'home', diary: 'home', drawer: 'drawers', answers: 'remaining', past: 'home', 'past-observation': 'home', 'chat-observation': 'home' };
const roomFallback = { id: 'life', title: '生活', art: 'life' };
const futureFields = ['age', 'horizon', 'years', 'visits', 'visitDays', 'readYears', 'books'];
const errors = {
  LOGIN_REQUIRED: '请先扫码连接手帐。',
  PHONE_OFFLINE: '这项操作需要手机在线。聊天文字仍可先保存在电脑。',
  OUTBOX_FULL: '待同步消息已满，请打开手机同步后再发送。',
  BUSY: '正在与手机同步，请稍后再试。',
  PHONE_SELECTING: '正在手机上选择附件，完成后会自动恢复。',
  INVALID_PAIRING: '这个二维码已经失效。请在电脑上换一个再扫。',
  TRY_LATER: '尝试次数过多，请一分钟后再试。',
  INVALID_ARGUMENT: '内容不符合要求，请检查长度后再试。',
  FORBIDDEN: '此页面不能执行这项操作。',
  NOT_FOUND: '这条记录或空间已变化，请刷新后再试。',
  CONFLICT: '同名项目已存在，或计时状态已变化。',
  STORAGE_ERROR: '手帐暂时无法保存或读取，请稍后再试。',
};
const message = $('message');
const bookmark = $('bookmark');
const transcript = $('transcript'), messages = $('messages');
const transcriptView = createTranscriptViewport(transcript, messages);
const phoneMedia = phoneChatMedia(transcript);
const resetTranscriptElastic = createEdgeElastic(transcript, () => page==='chat'&&messages.childElementCount ? messages : null);
const resetWorkspaceElastic = createEdgeElastic($('workspace'), () => {
  if(page==='home')return $('home');
  if(page==='drawers'&&!$('want-do').hidden)return $('want-do');
  if(page==='remaining'&&!$('future-module').hidden)return $('future-module');
});
const deskLayout = matchMedia('(min-width: 1101px)');
const phoneLayout = matchMedia('(max-width: 680px)');
const noticeNode = $('notice');
let page = 'home';
let roomId = 'life';
let drawerId = 'u';
let wantUI, loadingWant;
function ensureWant(){
  if(wantUI||loadingWant)return;
  loadingWant=import('./want-do.js').then(({createWantDo})=>{
    wantUI=createWantDo({book:()=>notebook,run:command,show:()=>show('drawers',false),notice,openRoom,controls,resetElastic:resetWorkspaceElastic,openObservation:id=>futureUI.openTopic(id),
      elapsed:()=>{const s=notebook?.session;return s?s.elapsedMs+(s.running&&notebook?.phoneSync?.online!==false?Math.max(0,Date.now()-syncedAt):0):0;}});
    if(notebook?.want&&!locked&&page==='drawers')show('drawers',false);
  }).catch(()=>{loadingWant=undefined;notice('想做暂时无法加载，请刷新再试。',true);});
}

let lastRoot = 'home';
let backFromClock = 'home';
let utilityReturn = 'home', historyFrame, historySource, historyUI, historyLoading;
let designSettings;
const drafts = new Map();
let notebook;
const observationPages=new Set(['remaining','past-observation','chat-observation']);
const futureUI=createFutureUI({book:()=>notebook,show:section=>show(section==='past'?'past-observation':section==='chat'?'chat-observation':'remaining'),showPast:scroll=>{const sourced=historySource==='past-observation';show('past',false);if(!sourced)$('workspace').scrollTop=scroll??0;},openRoom,request,run:command,focusChatTimer,notice,controls,
  draftState:()=>locked||!connected||notebook?.phoneSync?.online===false?'offline':busy?'busy':'ready',
  showWant:id=>{ensureWant();void loadingWant?.then(()=>wantUI?.object(id));}});
let chatUI, loadingChat;
function ensureChatUI(){
  if(chatUI||loadingChat)return;
  loadingChat=import('./chat-feature.js').then(mod=>{
    chatUI=mod.createChatUI({getBook:()=>notebook,getRoom:()=>roomId,request,command,openRoom,openMail,home:()=>show('home'),
      openClock,focusChatTimer,showTask:showMailTask,showWant:id=>wantUI?.object(id),recordWant:(id,source,room)=>wantUI?.recordHabit(id,source,room),focusMessage:()=>message.focus(),refresh,showNotice:notice,openObservation:(id,event)=>futureUI.fromChat(id,event)});
    chatUI.roomAvatar=mod.roomAvatar;chatUI.bindHold=mod.bindHold;
    if(notebook?.chatAvailable&&!locked){renderChat();renderRoomList(notebook);chatUI.observe(notebook);locateNotification();}
  }).catch(()=>{loadingChat=undefined;notice('聊天工具暂时无法加载，刷新后重试。',true);});
}
function locateNotification(){
  if(!notebook?.chatAvailable||locked)return;
  const params = new URLSearchParams(location.hash.slice(1));
  const room=params.get('chat-room'), id=params.get('chat-message');
  if(room&&notebook.rooms.some(r=>r.id===room)) {
    history.replaceState(null,'',location.pathname+location.search); openRoom(room,id??undefined);
  }
}
window.addEventListener('hashchange',locateNotification);
let syncedAt = 0;
let busy = false;
let readVersion = 0;
let searchVersion = 0;
let connected = false;
let uncertainSave = false;
let pendingSend;
let webMode;
const phoneDesktop = location.pathname==='/app';
if(phoneDesktop)document.documentElement.dataset.notebookHost='phone';
let identityVersion = 0;
let shared = false;
let locked = false;
let revision = '';
let searching = false;
let queried = '';
let legacyDiaryOpenedAt = 0;
let diary;
let diaryLoading;
let mailbox, mailboxLoading, mailSourceReturn;
let mailIntent=0;
function renderDiary(next) {
  if (diary) { diary.render(next); return; }
  // A still-running older server can serve new static files but not the new module or dated command.
  if (!next.today || diaryLoading) return;
  diaryLoading = import('./diary.js').then(({ createDiary }) => {
    diary = createDiary({ show, command });
    if (notebook) diary.render(notebook);
    controls();
  }).catch(() => { if (!locked) notice('无法打开新版每日信箱，请刷新网页后再试。', true); });
}
function takePairCode() {
  if (!location.hash.startsWith('#pair=')) return '';
  const code = location.hash.slice(6);
  // Do not retain the one-time authorization in the address bar or current history entry.
  history.replaceState(null, '', location.pathname + location.search);
  return code;
}
let pairCode = takePairCode();
let pairId = '';
let pairingRequest = 0;
let pairTimer;


function clockText(ms) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
}
function traceLabel(trace) {
  return `${trace.title} · ${trace.confirmed ? clockText(trace.elapsedMs) : '时长待核对'}`;
}
function notice(text = '', error = false) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
  $('notice').classList.toggle('error', error);
}
function connection(value) {
  const recovered=value&&!connected;connected = value;
  if(recovered)futureUI.wakeDrafts();
  refreshConnectionLabel();
  controls();
}
function refreshConnectionLabel(){
  const state=phoneDesktop&&connected?notebook?.phoneSync:undefined;
  const label=state?(state.online?'手机在线':'手机离线 · 本机可用')+(state.pending?` · ${state.pending} 条待同步`:'')+(state.failed?` · ${state.failed} 条未同步`:''):
    connected?(shared?'已连接手帐':'已连接本机'):'连接已断开';
  if($('connection').textContent!==label)$('connection').textContent=label;
  $('connection').classList.toggle('offline',!connected||state?.online===false);
}
function failedOutboxActions(item){
  const copy=node('button','复制','chat-button');copy.type='button';
  copy.onclick=()=>void navigator.clipboard.writeText(item.command.text).then(()=>notice('已复制未同步的消息。')).catch(()=>notice('无法访问剪贴板。',true));
  const discard=node('button','移除','chat-button');discard.type='button';
  discard.onclick=async()=>{try{await request('/ui/v2/outbox/discard',post({id:item.id}));await refresh();}catch{notice('未能移除，请重试。',true);}};
  return [copy,discard];
}
const outboxDialog=$('phone-outbox');
$('phone-outbox-open').onclick=()=>{renderOutboxErrors();outboxDialog.showModal();};
$('phone-outbox-close').onclick=()=>outboxDialog.close();
function renderOutboxErrors(){
  const failed=notebook?.phoneOutbox?.filter(item=>item.error)??[];
  $('phone-outbox-open').hidden=!failed.length;
  if(!failed.length&&outboxDialog.open)outboxDialog.close();
  $('phone-outbox-items').replaceChildren(...failed.map(item=>{
    const section=node('section');section.append(time(item.at),node('p',item.command.text),...failedOutboxActions(item));return section;
  }));
}
function controls() {
  const disabled = busy || !connected;
  $('send').disabled = disabled || !message.value.trim();
  $('clock-toggle').disabled = disabled;
  $('finish').disabled = disabled;
  $('logout').disabled = busy;
  diary?.controls({ busy, connected });
  document.querySelectorAll('.mutation').forEach(button => { button.disabled = disabled || button.dataset.blocked === 'yes'; });
}
function tick() {
  const now = Date.now();
  const active = notebook?.session;
  const value = active ? active.elapsedMs + (active.running && notebook?.phoneSync?.online!==false ? Math.max(0, now - syncedAt) : 0) : 0;
  const displayed=active?.countdownMs?Math.max(0,active.countdownMs-value):value;
  $('clock-time').textContent=clockText(displayed);
  $('clock-time').setAttribute('aria-label',active?.countdownMs?'倒计时剩余':'已投入时间');
  $('clock-time').classList.toggle('timer-target',!!active?.countdownMs&&displayed===0);
  const chatTime=$('chat-timer-time');
  chatTime.textContent=clockText(displayed);
  chatTime.setAttribute('aria-label',active?.countdownMs?'倒计时剩余':'已投入时间');
  chatTime.classList.toggle('timer-target',!!active?.countdownMs&&displayed===0);
  const until = new Date(now);
  until.setHours(24, 0, 0, 0);
  $('now-time').textContent = clockText(active ? displayed : until.getTime() - now);
  if(page==='drawers')wantUI?.tick();
}
function mailboxBadge(count) {
  $('mail-badge').hidden=!count;
  $('mail-badge').textContent=count>99?'99+':String(count||'');
  $('open-inbox').setAttribute('aria-label',count?`来信，${count} 封未读`:'来信');
}
function ensureMailbox() {
  if (!mailboxLoading) mailboxLoading=import('./mailbox.js').then(({createMailbox})=>mailbox=createMailbox({
    request, reveal:()=>{notice();show('mailbox');}, hide:(next)=>show(next), notebook:()=>notebook, report:mailboxBadge,
    authLost:()=>lock('连接已失效，请在电脑上重新扫码。'), syncNotebook:()=>refresh(),
    links:{room:visitMailChat, trace:showTrace, task:showMailTask, edit:async (roomId,targetId,text)=>{
      await request('/ui/v2/command',post({op:'edit_message',roomId,targetId,text}));await refresh();
    }}
  })).catch(e=>{mailboxLoading=undefined;throw e;});
  return mailboxLoading;
}
function setMailSourceReturn(restore) {
  if(!mailSourceReturn&&!restore)return;
  mailSourceReturn=restore;
  $('back-to-chats').setAttribute('aria-label',restore?'返回原始素材':'返回聊天列表');
  const label=$('back-to-chats').querySelector('.life-thread-back');
  if(label)label.textContent=restore?'原始素材':'聊天';
}
function visitMailChat(id,note) {
  const frame=keepsPanelHistory()&&page==='mailbox'?mailbox?.capture():null;
  if(!frame){openRoom(id,note);return;}
  if(!notebook?.notes.some(n=>n.id===note&&n.roomId===id)){notice('原始消息已变化。',true);return;}
  const history=historySource;
  openRoom(id,note);
  if(page==='chat')setMailSourceReturn(()=>{historySource=history;mailbox.restore(frame);});
}
function showMailTask(id) {
  const task=notebook?.tasks.find(t=>t.id===id);
  if(!task){notice('原始事项已不在；来信保留投递快照。');return;}
  if(wantUI&&notebook?.want){wantUI.open('item',id);return;}
  openDrawer(task.drawerId);
  const item=$(`toggle-${id}`); item?.focus({preventScroll:true});item?.scrollIntoView({block:'nearest'});
}
async function openMail(name,params={},from='home',returnPanel) {
  if(phoneDesktop){notice('日记和收件箱仅在手机上打开。');return;}
  const call=++mailIntent;
  try {const ui=await ensureMailbox();if(call===mailIntent&&!locked)ui.open(name,params,from,returnPanel);}
  catch {notice('信箱暂时无法加载。请刷新后重试。',true);}
}
function renderChat(reset = false, jumpId) {
  const files = phoneDesktop && roomId === phoneFilesRoom.id;
  const room = files ? phoneFilesRoom : notebook?.rooms.find(item => item.id === roomId) ?? roomFallback;
  const notes = notebook?.notes.filter(item => item.roomId === roomId) ?? [];
  const attachments = page === 'chat' ? (notebook?.phoneAttachments ?? []).filter(item => item.roomId === roomId) : [];
  phoneMedia.retain(attachments);
  const timeline = notes.map(item => ({ item, attachment: false }));
  if (attachments.length) {
    const noteIds = new Set(notes.map(item => item.id));
    timeline.push(...attachments.filter(item => !noteIds.has(item.id)).map(item => ({ item, attachment: true })));
    timeline.sort((a, b) => a.item.at - b.item.at);
  }
  const outgoing=(notebook?.phoneOutbox??[]).filter(row=>row.command.roomId===roomId);
  const viewport = reset ? { latest: true } : transcriptView.capture();
  const modern=notebook?.chatAvailable&&chatUI;
  const config=notebook?.chat?.settings.find(c=>c.roomId===roomId);
  const icon = modern ? chatUI.roomAvatar(config,room) : roomPortrait(room, 'avatar');
  icon.id = 'room-avatar';
  $('room-avatar').replaceWith(icon);
  $('chat').classList.toggle('chat-modern',!!modern);
  $('shell').classList.toggle('chat-capable',!!modern);
  $('chat').dataset.background=config?.background??'paper';
  const backdrop=$('chat-backdrop');backdrop.hidden=!modern||!config?.backgroundAsset;
  if(!backdrop.hidden){const path='/ui/v2/mail/image?id='+encodeURIComponent(config.backgroundAsset);if(backdrop.getAttribute('src')!==path)backdrop.src=path;}
  else backdrop.removeAttribute('src');
  $('header-add').setAttribute('aria-label',page==='home'&&modern?'聊天管理':page==='drawers'?'新建抽屉':'新建空间');
  $('chat-settings-button').hidden=!modern||files;
  $('chat-history-button').hidden=files;
  $('composer').hidden=files;
  $('chat-thread-clock').toggleAttribute('hidden', files);
  $('chat-timer').hidden=files||!notebook?.chatAvailable||!notebook?.session;
  $('chat-composer-tools').hidden=!modern||files;
  if(modern&&!files)chatUI.updateComposer(roomId);
  if(files)$('files-strip').hidden=true;
  $('room-title').textContent = room.title;
  const mailChat=notebook?.mailAvailable&&!['daily','files'].includes(roomId);
  $('chat-mail-tools').hidden=!!modern||!mailChat;
  $('chat-count-add').hidden=!mailChat||!['life','books','sport'].includes(roomId);
  $('chat-count-add').textContent={life:'咖啡 +1 杯',books:'阅读 +1 页',sport:'运动 +1 次'}[roomId]??'';
  $('chat-empty').hidden = timeline.length + outgoing.length > 0;
  $('chat-empty').querySelector('h3').textContent = files ? '还没有收到文件' : '还没有记录';
  $('chat-empty').querySelector('p').textContent = files ? '在手机的文件助手发一张照片或一个文件，这里会直接收到。' : '写一句，留给此刻的自己。';
  $('chat-count').textContent = `${timeline.length} 条记录`;
  transcript.setAttribute('aria-label', room.title + '记录');
  const rows=timeline.map(({item, attachment}) => {
    const row = node('li', undefined, 'message-row');
    row.id = `note-${item.id}`;
    row.tabIndex = -1;
    if(attachment){row.append(time(item.at),phoneMedia.tile(item,notebook?.phoneSync?.online===false));return row;}
    if(modern){
      if(['proactive','chat_rule','want_reminder','future_invite'].includes(item.kind))row.classList.add('incoming');
      if(item.timeLabel){const stamp=time(item.at);stamp.textContent=item.timeLabel;row.append(stamp);}
      row.append(chatUI.renderMessage(item));return row;
    }
    const isTrace = item.kind === 'trace';
    const bubble = node(isTrace ? 'button' : 'p', item.text, 'bubble');
    if (isTrace) {
      bubble.type = 'button';
      bubble.classList.add('trace-bubble');
      bubble.addEventListener('click', () => showTrace(item.ref));
    }
    if (item.kind === 'proactive') row.classList.add('incoming');
    if(item.kind==='photo'){
      const image=node('img',undefined,'chat-photo');image.src=`/ui/v2/mail/image?id=${encodeURIComponent(item.ref)}`;image.alt=item.text;image.loading='lazy';bubble.replaceChildren(image);
    }
    row.append(time(item.at), bubble);
    const eligible=mailChat&&['text','count','photo','trace'].includes(item.kind)&&(!isTrace||notebook.traces.some(t=>t.id===item.ref&&t.confirmed));
    if(eligible){
      const info=node('button',item.mailMarked?'✓ 日记素材':'素材选项','chat-material');info.type='button';
      info.setAttribute('aria-label',`${info.textContent}：${item.text.slice(0,24)}`);
      info.addEventListener('click',()=>void openMail('source',{id:item.id},'chat'));row.append(info);
    }
    return row;
  });
  for(const item of outgoing){
    const row=node('li',undefined,'message-row');row.id=`outbox-${item.id}`;
    const bubble=node('div',undefined,'bubble');
    bubble.append(node('p',item.command.text),node('small',item.error?'未同步 · 手机上的聊天或引用已变化':'已存电脑 · 待同步','caption'));
    if(item.error)bubble.append(...failedOutboxActions(item));
    row.append(time(item.at),bubble);rows.push(row);
  }
  messages.replaceChildren(...rows);
  if (!jumpId || !transcriptView.jump(jumpId)) transcriptView.restore(viewport);
}
const chatWeekday = new Intl.DateTimeFormat('zh-CN', { weekday: 'long', timeZone: 'UTC' });
function renderChatHome(book) {
  if (!isLifeV02()) return;
  const letter = $('life-open-daily').closest('section');
  if (!letter.querySelector('.life-reference-envelope')) {
    letter.append(cloneLifeEnvelope($('life-envelope-template').content.firstElementChild, 'chat-home'));
  }
  const day = book.today ?? '';
  const date = $('life-chat-date');
  const label = day.slice(5).replace('-', ' / ');
  date.hidden = !day;
  if (date.dateTime !== day) {
    date.dateTime = day;
    date.firstElementChild.textContent = label;
    date.lastElementChild.textContent = day ? chatWeekday.format(new Date(`${day}T00:00:00Z`)) : '';
    $('life-letter-date').textContent = day ? ` · ${label}` : '';
  }
  $('life-open-daily').disabled = !book.rooms.some(room => room.id === 'daily');
}
function renderRoomList(book) {
  renderRooms(book, book.chatAvailable?chatUI:undefined, drafts, phoneDesktop ? phoneFilesRoom : undefined);
}
function render(next, pickerResumed = false) {
  if (notebook?.session?.id !== next.session?.id) bookmark.value = '';
  const clockKey=s=>s?`${s.id}|${s.taskId}|${s.running}`:'';
  const outboxChanged=JSON.stringify(notebook?.phoneOutbox)!==JSON.stringify(next.phoneOutbox);
  const notesChanged = pickerResumed || !notebook || notebook.phoneSync?.online!==next.phoneSync?.online || JSON.stringify(notebook.phoneAttachments)!==JSON.stringify(next.phoneAttachments) || outboxChanged || clockKey(notebook.session)!==clockKey(next.session) || JSON.stringify(notebook.drawers)!==JSON.stringify(next.drawers) || JSON.stringify(notebook.chatTaskLinks)!==JSON.stringify(next.chatTaskLinks) || JSON.stringify(notebook.want?.habits)!==JSON.stringify(next.want?.habits) || JSON.stringify(notebook.want?.facts)!==JSON.stringify(next.want?.facts) || notebook.today!==next.today || JSON.stringify(notebook.tasks)!==JSON.stringify(next.tasks) || JSON.stringify(notebook.notes) !== JSON.stringify(next.notes) || JSON.stringify(notebook.chat?.settings)!==JSON.stringify(next.chat?.settings);
  const phoneRestored=notebook?.phoneSync?.online===false&&next.phoneSync?.online;
  notebook = next;
  if(phoneRestored)futureUI.wakeDrafts();
  if(outboxChanged)renderOutboxErrors();
  refreshConnectionLabel();
  syncedAt = Date.now();
  if (notesChanged) renderChat();
  if(next.chatAvailable)ensureChatUI();
  renderRoomList(next);
  if(next.chatAvailable&&chatUI&&!locked){chatUI.observe(next);if(!(phoneDesktop&&roomId==='files'))chatUI.updateComposer(roomId);locateNotification();}
  renderDiary(next);
  if(!next.want||!wantUI)renderDrawers(next, drawerId);
  if(next.want)ensureWant();
  if(page==='drawers'&&next.want)wantUI?.draw();
  if(!locked&&page==='past')historyUI?.refresh();
  renderFuture(next);
  if(observationPages.has(page))futureUI.update();
  mailboxBadge(next.mailAvailable?next.mailUnread:(next.welcomeRead===false?1:0));
  if(next.mailNotify&&!locked)void ensureMailbox().then(ui=>{if(!locked)ui.observe();}).catch(()=>{});
  $('welcome-state').textContent = next.welcomeRead ? '来自此生 · 已读' : '来自此生 · 未读';
  const active = next.session;
  $('clock').dataset.clockState = active ? (active.running ? 'running' : 'paused') : 'idle';
  $('clock').querySelector('.clockart').dataset.running = String(!!active?.running);
  renderChatHome(next);
  const status = active ? (active.running ? '计时中' : '已暂停 · 暂停不计时') : '尚未开始';
  $('clock-status').textContent = active?.taskTitle ? `${active.taskTitle} · ${status}` : status;
  $('chat-timer').hidden=!next.chatAvailable||!active||(phoneDesktop&&roomId==='files');
  const timerStatus=$('chat-timer-status'), summary=active?`${active.running?'计时中':'已暂停'} · ${active.taskTitle||'无名计时'}`:'';
  if(timerStatus.textContent!==summary)timerStatus.textContent=summary;
  timerStatus.title=summary;
  $('chat-timer-toggle').textContent=active?.running?'暂停':'继续';
  $('clock-config').hidden=!next.chatAvailable||!!active;
  $('clock-source').hidden=!next.chatAvailable||!active;
  $('clock-toggle').textContent = active ? (active.running ? '暂停' : '继续计时') : '开始计时';
  $('finish-form').hidden = !active;
  $('now-caption').textContent = active ? `此刻 · ${active.taskTitle || (active.running ? '计时中' : '已暂停')}` : '此刻 · 今日自然剩余';
  tick();
  $('latest').textContent = next.traces.length ? traceLabel(next.traces[0]) : '还没有时迹。';
  controls();
}
function show(next, focus = true) {
  if (next === 'clock' && deskLayout.matches) {
    if (focus) $('clock').focus({ preventScroll: true });
    return;
  }
  const entering = next !== page;
  if (entering) {
    if(page==='drawers')wantUI?.leave();
    if(page==='chat'){transcriptView.clear();phoneMedia.retain([]);}
    resetWorkspaceElastic();resetTranscriptElastic();cancelLifeMotion();
  }
  if(next!=='mailbox'){mailIntent++;mailbox?.leave();}
  if(next!=='chat')setMailSourceReturn();
  if (observationPages.has(page)&&!observationPages.has(next))futureUI.wakeDrafts(0);
  if(observationPages.has(next)){
    const module=$('future-module'), host=next==='remaining'?$('remaining') : $(next);
    if(module.parentElement!==host)host.prepend(module);
  }
  if(historySource && next!=='past' && next!==historySource)historySource=undefined;
  $('history-source-return').hidden=!(historySource===next&&next!=='mailbox'&&next!=='chat'&&next!=='past-observation');
  if(next==='past'&&historySource){historySource=undefined;queueMicrotask(()=>{if(page==='past')historyUI?.resume();});}
  page = next;
  if (roots.has(next)) lastRoot = next;
  $('shell').dataset.view = next;
  $('shell').classList.toggle('subpage',!roots.has(next));
  if(next==='home'&&notebook)renderRoomList(notebook);
  for (const button of $('navigation').querySelectorAll('[data-page]')) {
    if (button.dataset.page === (rootFor[next] ?? (roots.has(next) ? next : lastRoot))) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  for (const id of Object.keys(pages)) $(id).hidden = id !== next;
  $('workspace').hidden = next === 'clock';
  if(entering && next==='chat' && phoneDesktop && notebook?.phoneAttachments?.some(item=>item.roomId===roomId))renderChat();
  $('clock').classList.toggle('page-clock', next === 'clock');
  noticeNode.classList.toggle('clock-notice', next === 'clock');
  if (entering) playLifeMotion($(next), 'page');
  if (next === 'clock') {
    $('clock-title').closest('section').after(noticeNode);
    if (focus) $('clock').focus({ preventScroll: true });
    return;
  }
  const hero = $('hero');
  hero.after(noticeNode);
  const chatHome = isLifeV02() && next === 'home';
  const actions = $('page-actions');
  const actionHost = chatHome ? $('home-chat-tools') : hero;
  if (actions.parentElement !== actionHost) {
    actionHost.append(actions);
    const [first, second] = chatHome ? ['open-inbox', 'open-history'] : ['open-history', 'open-inbox'];
    actions.append($(first), $(second), $('header-add'));
  }
  const [heading, art] = pages[next];
  const modernWant=next==='drawers'&&!!notebook?.want&&!!wantUI;
  $('want-do').hidden=!modernWant;
  $('legacy-drawers').hidden=modernWant;
  $('hero').hidden = chatHome || modernWant || (observationPages.has(next)&&!!notebook?.future) || ['chat', 'daily', 'diary', 'drawer', 'answers', 'letter', 'mailbox', 'past'].includes(next);
  $('hero').classList.toggle('compact', !art);
  $('chapter').hidden = !art || next === 'home';
  $('heading').textContent = heading;
  $('heading').classList.toggle('sr-only', next === 'home');
  $('room-list').closest('section').setAttribute('aria-labelledby', chatHome ? 'life-spaces' : 'rooms-heading');
  $('home-brand').hidden = next !== 'home';
  $('hero-art').hidden = !art || keepsPanelHistory();
  if (art && !keepsPanelHistory()) $('hero-art').src = `/media/${art}.png`;
  $('header-search').hidden = !roots.has(next) || next === 'home';
  $('open-inbox').hidden = phoneDesktop || next !== 'home';
  $('open-history').hidden = next !== 'home';
  $('header-add').hidden = !['home', 'drawers'].includes(next);
  $('utility-back').hidden = !['search', 'inbox'].includes(next);
  const addLabel = next === 'drawers' ? '新建抽屉' : notebook?.chatAvailable ? '聊天管理' : '新建空间';
  $('header-add').setAttribute('aria-label', addLabel);
  $('header-add').title = addLabel;
  if(modernWant)wantUI.draw();
  if(observationPages.has(next)&&notebook?.future)futureUI.update();
  if (next === 'search' && queried && $('query').value.trim() === queried) void search(queried, false);
  if (focus) {
    $('workspace').scrollTop = 0;
    if (next === 'search' && !phoneLayout.matches) $('query').focus();
    else $('workspace').focus({ preventScroll: true });
  }
}
function openRoom(id, jumpId) {
  if (!notebook || (!notebook.rooms.some(room => room.id === id) && !(phoneDesktop && id === phoneFilesRoom.id))) return;
  if (id === 'daily' && notebook.mailAvailable) { void openMail('daily'); return; }
  if (id === 'daily' && notebook.today) { if (diary) show('daily'); return; }
  setMailSourceReturn();
  if (message.value) drafts.set(roomId, message.value);
  else drafts.delete(roomId);
  roomId = id;
  if (id === 'daily') legacyDiaryOpenedAt = Date.now();
  message.value = drafts.get(roomId) ?? '';
  message.placeholder = roomId === 'daily' ? '写今天的日记…' : roomId === 'life' ? '写给生活…' : '写一条记录…';
  $('chat-label').textContent = message.placeholder.slice(0, -1);
  resetTranscriptElastic();
  show('chat');
  renderChat(true, jumpId);
  controls();
}
function openDrawer(id) {
  if (!notebook?.drawers.some(drawer => drawer.id === id)) return;
  drawerId = id;
  show('drawer');
  renderTasks(notebook, drawerId);
  controls();
}
function historyMessage(label){
  const back=node('button','‹ 返回','subtle-button');back.type='button';back.onclick=returnHistory;
  const title=node('h2','历史回顾');const status=node('p',label,'history-muted');
  $('history-workbench').replaceChildren(back,title,status);
}
function ensureHistory(){
  if(!historyLoading)historyLoading=import('./history.js').then(({createHistoryUI})=>historyUI=createHistoryUI({root:$('history-workbench'),request,post,
    getToday:()=>notebook?.today,active:()=>page==='past'&&!locked,exit:returnHistory,visit:visitHistorySource,authLost:()=>lock('连接已失效，请在电脑上重新扫码。')
  })).catch(err=>{historyLoading=undefined;throw err;});
  return historyLoading;
}
function openHistory(trigger,options,returnPanel){
  if(locked||!notebook)return;
  if(historySource&&page===historySource){show('past');return;}
  if(page!=='past'&&page!=='past-observation')historyFrame={page,room:roomId,scroll:$('workspace').scrollTop,transcript:page==='chat'?transcriptView.capture():undefined,
    returnPanel,focus:trigger??document.activeElement,future:observationPages.has(page)?futureUI.captureView():null};
  show('past');historyMessage('正在打开历史回顾…');
  void ensureHistory().then(ui=>{if(page==='past'&&!locked)ui.open(options);}).catch(()=>{if(page==='past')historyMessage('当前服务还未载入历史模块。请在电脑上重启《此生》后刷新。');});
}
function visitHistorySource(target){
  if(!target||page!=='past')return;
  if(target.type==='chat'||target.type==='trace'){
    if(!notebook?.rooms.some(r=>r.id===target.room)||!notebook.notes.some(n=>n.id===target.note&&n.roomId===target.room)){notice('原始消息已变化。',true);return;}
    historyUI.suspend();historySource='chat';openRoom(target.room,target.note);
    return;
  }
  if(target.type==='diary'||target.type==='letter'){
    historyUI.suspend();historySource='mailbox';void openMail(target.type==='letter'?'letter':'read-diary',{id:target.id,day:target.day},'past');return;
  }
  if(target.type==='answer'){
    historyUI.suspend();historySource='past-observation';futureUI.fromHistory(target.topic,target.id);return;
  }
  if(target.type==='legacyAnswer'){
    historyUI.suspend();historySource='answers';show('answers');return;
  }
  if(target.type==='want'){
    historyUI.suspend();historySource='drawers';ensureWant();void loadingWant?.then(()=>{if(!locked&&historySource==='drawers')wantUI?.object(target.id);});
  }
}
function returnHistory(){
  const frame=historyFrame;historyUI?.reset();historyFrame=undefined;historySource=undefined;
  if(!frame){show('home');return;}
  if(frame.future)futureUI.restoreView(frame.future);else if(frame.page==='chat'&&frame.room!==roomId)openRoom(frame.room);else show(frame.page,false);
  $('workspace').scrollTop=frame.scroll;
  if(frame.page==='chat')transcriptView.restore(frame.transcript);
  if(frame.focus?.isConnected&&!frame.focus.closest('[hidden]'))frame.focus.focus({preventScroll:true});
  frame.returnPanel?.restore();
}
function showTrace(id) {
  if(chatUI&&notebook?.chatAvailable){chatUI.trace(id);return;}
  openHistory(undefined,{id:`trace:${id}`});
}
function focusChatTimer(origin) {
  if(page==='chat'&&roomId===origin&&!$('chat-timer').hidden)$('chat-timer-toggle').focus({preventScroll:true});
}
function openClock() {
  if (page !== 'clock') backFromClock = page;
  show('clock');
}
function openUtility(next) {
  if (page !== 'search' && page !== 'inbox') utilityReturn = page;
  show(next);
}
const pickingDialog=$('phone-picking-dialog');
pickingDialog.addEventListener('cancel',event=>event.preventDefault());
$('phone-picking-end').addEventListener('click',async()=>{
  try{await request('/ui/end',post({}));if(!locked)lock('已解除配对。');}
  catch{if(!locked)waitForWorkbench();}
});
function showPickerPause(value){
  if(value){
    revision='';
    phoneMedia.retain([]);
    $('shell').hidden=true;
    if(!pickingDialog.open)pickingDialog.showModal();
  }else if(pickingDialog.open){
    pickingDialog.close();$('shell').hidden=false;return true;
  }
  return false;
}

function applyMode(mode,epoch,pairingDisabled) {
  scenes.mode(mode==='host'&&!phoneDesktop,epoch);
  if (webMode !== mode) {
    webMode = mode;
    const stamp = ++identityVersion;
    if (mode === 'shared' || mode === 'host') void request('/ui/notebook-identity').then(({payload}) => {
      if(stamp===identityVersion&&!locked) $('mode-caption').textContent = `${payload.label} · ${payload.id.slice(0,8)}`;
    }).catch(()=>{});
  }
  shared = mode === 'shared' || mode === 'host' || mode === 'phone';
  $('edition').textContent = mode==='phone'?'电脑网页版':shared?'私有网页':'网页版';
  if(mode==='phone') $('mode-caption').textContent='本机副本 · 通过局域网同步';
  else if(!shared) $('mode-caption').textContent = '本机试用 · 不跨设备';
  else if(!$('mode-caption').textContent.includes('私有网页')) $('mode-caption').textContent = '电脑上的私有网页手帐';
  for(const id of ['private-agents-open','private-devices-open','devices-shortcut']) $(id).hidden=mode!=='host';
  $('connect-phone').hidden = mode !== 'host' || pairingDisabled;
  $('logout').hidden = mode!=='shared'&&mode!=='phone';
  $('logout').textContent = mode==='phone'?'断开配对':'退出登录';
}
function lock(messageText = '', phoneExit = '/?ended') {
  locked = true;
  scenes.mode(false);
  phoneMedia.retain([]);
  for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
  webMode=undefined;++identityVersion;
  pendingSend=undefined; updateSendRecovery();
  $('private-tools').close();
  designSettings?.close();
  ++readVersion;
  ++searchVersion;
  revision = '';
  queried = '';
  uncertainSave = false;
  searching = false;
  render(voidNotebook());
  drafts.clear();
  transcriptView.clear();resetTranscriptElastic();resetWorkspaceElastic();
  chatUI?.resetPrivate();
  wantUI?.reset();
  futureUI.reset();
  $('want-do').replaceChildren();
  diary?.clear();
  mailbox?.reset();
  roomId = 'life';
  drawerId = 'u';
  historyUI?.reset();historySource=undefined;historyFrame=undefined;show('home', false);
  notebook = undefined;
  message.value = '';
  bookmark.value = '';
  $('query').value = '';
  $('matches').replaceChildren();
  $('search-caption').textContent = '搜索各个空间里的文字记录，不包含日记。';
  $('pair-retry').hidden = true;
  $('pair-device-field').hidden = true;
  $('login-status').textContent = messageText;
  connection(false);
  notice();
  $('shell').hidden = true;
  $('login-screen').hidden = false;
  $('login-title').tabIndex = -1;
  $('login-title').focus({ preventScroll: true });
  if(phoneDesktop && phoneExit)location.replace(phoneExit);
}
function waitForWorkbench() {
  lock('正在等待电脑工作台恢复…', '');
  $('login-instructions').textContent='配对未解除，服务恢复后会自动重连。';
  async function retry(){
    try{
      await fetch('/', { cache:'no-store', signal:AbortSignal.timeout(2500) });
      location.replace('/');
    }catch{setTimeout(retry,2500);}
  }
  setTimeout(retry,1200);
}
async function request(url, options) {
  const headers = new Headers(options?.headers);
  if(phoneDesktop&&options?.method==='POST'&&revision)headers.set('X-Life-Base-Revision',revision);
  const response = await fetch(url, { ...options,headers,cache: 'no-store', signal: AbortSignal.timeout(8000) });
  const data = { pairingDisabled:response.headers.get('X-Life-Pairing')==='disabled', mode: response.headers.get('X-Life-Mode'), revision: response.headers.get('X-Life-Revision') ?? '' };
  if (response.status === 204) return data;
  const payload = await response.json();
  if(!response.ok){
    if(phoneDesktop&&payload.code==='LOGIN_REQUIRED'&&!locked)lock('已断开手机。');
    throw new Error(payload.code);
  }
  return { ...data, payload };
}
const post = body => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
async function refresh(incremental = false) {
  if (busy || locked) return;
  const version = ++readVersion;
  const after = incremental && revision ? `?after=${encodeURIComponent(revision)}` : '';
  try {
    const next = await request(`/ui/v2/notebook${after}`);
    if (version !== readVersion) return;
    const pickerResumed=showPickerPause(false);
    applyMode(next.mode,next.revision.split(':')[0],next.pairingDisabled);
    if (!connected && !uncertainSave) notice();
    connection(true);
    const updated = revision !== next.revision;
    revision = next.revision;
    if (next.payload) render(next.payload, pickerResumed);
    if (pendingSend?.state==='unknown') void recoverSend(pendingSend);
    if (updated && page === 'search' && queried && !searching && $('query').value.trim() === queried) {
      void search(queried, false);
    }
  } catch (error) {
    if (version !== readVersion) return;
    if (error.message === 'LOGIN_REQUIRED') {
      const wasOpen = !!notebook;
      lock(wasOpen ? '连接已失效，请在电脑上重新扫码。' : '');
      return;
    }
    if(phoneDesktop&&error.message==='PHONE_SELECTING'){showPickerPause(true);return;}
    if(phoneDesktop){
      if(error.message==='PHONE_OFFLINE') lock(errors.PHONE_OFFLINE,'/');
      else waitForWorkbench();
      return;
    }
    connection(false);
    if (!uncertainSave) notice(errors[error.message] ?? '暂时连不上手帐。可以继续编辑输入框，连上后再手动发送。', true);
  }
}
async function command(input, success = () => {}, onError, {quiet=false,requestId}={}) {
  if (busy || !connected) return;
  busy = true;
  const commandVersion = ++readVersion;
  controls();
  if(!quiet){uncertainSave = false;notice();}
  let refreshAfter = false;
  try {
    const options=post(input);
    if(requestId) options.headers['X-Life-Request-Id']=requestId;
    const { payload, revision: nextRevision } = await request('/ui/v2/command', {...options,keepalive:quiet});
    if(commandVersion!==readVersion || locked)return;
    revision = nextRevision;
    render(payload.notebook);
    success(payload.entityId,payload.code);
    if(payload.code==='QUEUED'&&!notebook?.phoneSync?.online)notice('已保存在电脑，手机上线后自动同步。');
  } catch (error) {
    if(commandVersion!==readVersion || locked)return;
    if (error.message === 'LOGIN_REQUIRED') {
      for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
      lock('连接已失效，请在电脑上重新扫码。');
      return;
    }
    const detail = errors[error.message];
    const explanation = detail ?? '操作结果未确认。请先刷新查看是否已保存，不要直接重发。';
    if (onError) onError(explanation, error.message);
    else notice(explanation, true);
    if (!detail) { if(!quiet)uncertainSave = true; connection(false); }
    refreshAfter = ['CONFLICT', 'NOT_FOUND'].includes(error.message);
  } finally {
    busy = false;
    controls();
  }
  if (refreshAfter) await refresh();
}
$('navigation').addEventListener('click', event => {
  const button = event.target.closest('button[data-page]');
  if (button?.dataset.page==='drawers'&&wantUI&&notebook?.want)wantUI.home();
  else if (button?.dataset.page==='remaining'&&notebook?.future)futureUI.home();
  else if (button) show(button.dataset.page);
});
$('life-open-daily').addEventListener('click',()=>openRoom('daily'));
for (const id of ['chat-home-clock', 'chat-thread-clock']) $(id).addEventListener('click', openClock);
$('life-create-chat').addEventListener('click',()=>notebook?.chatAvailable&&chatUI?chatUI.create():askName('create_room','新建空间'));
$('room-list').addEventListener('click', event => {
  const button = event.target.closest('[data-room]');
  if (button) openRoom(button.dataset.room);
});
$('drawer-list').addEventListener('click', event => {
  const button = event.target.closest('[data-drawer]');
  if (button) openDrawer(button.dataset.drawer);
});
$('back-to-chats').addEventListener('click', () => {
  if(message.value)drafts.set(roomId,message.value);else drafts.delete(roomId);
  if(mailSourceReturn){mailSourceReturn();return;}
  if(historySource==='chat'){show('past');return;}
  if(!chatUI?.backFromChat())show('home');
});
$('back-to-drawers').addEventListener('click', () => show('drawers'));
$('show-answers').addEventListener('click', () => show('answers'));
$('back-to-future').addEventListener('click', () => show('remaining'));
$('open-inbox').addEventListener('click', () => notebook?.mailAvailable ? void openMail('inbox') : openUtility('inbox'));
$('chat-count-add').addEventListener('click',()=>void command({op:'record_count',roomId},id=>renderChat(false,id)));
$('chat-photo-upload').addEventListener('change',async event=>{
  const file=event.target.files[0], room=roomId;event.target.value='';
  if(!file||!connected||locked)return;
  if(file.size>6*1024*1024){notice('单张图片不能超过 6 MiB。',true);return;}
  try{
    const {payload}=await request('/ui/v2/mail/image',{method:'POST',headers:{'Content-Type':file.type},body:file});
    if(!locked)await command({op:'send_photo',roomId:room,targetId:payload.id,text:file.name.slice(0,160)},id=>{if(page==='chat'&&roomId===room)renderChat(false,id);});
  }catch(e){if(e.message==='LOGIN_REQUIRED')lock('连接已失效，请在电脑上重新扫码。');else notice('图片未发送。请使用 6 MiB 以内的 PNG、JPEG 或 WebP。',true);}
});
$('back-to-inbox').addEventListener('click', () => show('inbox'));
$('utility-back').addEventListener('click', () => show(utilityReturn));
$('home-search').addEventListener('click', () => notebook?.chatAvailable&&chatUI ? chatUI.search() : openUtility('search'));
$('header-search').addEventListener('click', () => openUtility('search'));
$('welcome-letter').addEventListener('click', () => {
  if (notebook?.welcomeRead) show('letter');
  else void command({ op: 'read_welcome' }, () => show('letter'));
});
$('now-strip').addEventListener('click',()=>page==='drawers'&&notebook?.want&&wantUI?wantUI.now():openClock());
$('back-from-clock').addEventListener('click', () => show(backFromClock));
{
  const themeKey = 'thislife.theme';
  const validThemes = new Set(['pixel', 'editorial', 'swiss', 'night', 'bento', 'life-v02']);
  const applyTheme = (name, persist = true) => {
    const t = validThemes.has(name) && (name!=='life-v02' || document.getElementById('life-v02-style')) ? name : 'pixel';
    if (t !== 'life-v02') cancelLifeMotion();
    document.documentElement.dataset.theme = t;
    for (const btn of document.querySelectorAll('[data-theme-pick]')) {
      btn.setAttribute('aria-pressed', String(btn.dataset.themePick === t));
    }
    if (persist) { try { localStorage.setItem(themeKey, t); } catch {} }
  };
  if (isCurrentDesign()) {
    void import('./design/index.js').then(({createSettings})=>{
      designSettings=createSettings({openFeature:(name,origin)=>{
        if(locked||!notebook)return;
        const panel={label:origin.label,restore:()=>{if(!locked)origin.restore();}};
        if(name==='daily')void openMail('daily',{},page,panel);
        else if(name==='review')openHistory(undefined,undefined,panel);
      }});
    }).catch(()=>notice('新版界面暂时无法加载，请刷新后重试。',true));
  } else if (isLifeV02()) applyTheme('life-v02', false);
  else { try { applyTheme(localStorage.getItem(themeKey) || 'pixel'); } catch { applyTheme('pixel'); } }
  document.querySelector('.theme-switcher')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-theme-pick]');
    if (btn) applyTheme(btn.dataset.themePick);
  });
}
for(const id of ['open-history','chat-history-button','show-past'])$(id).addEventListener('click',event=>openHistory(event.currentTarget,id==='show-past'?{range:true,kind:'time'}:undefined));
$('history-source-return').addEventListener('click',()=>show('past'));
document.addEventListener('keydown', event => {
  if(event.key==='Escape'&&!locked&&page==='past'&&!document.querySelector('dialog[open]')){event.preventDefault();if(historyUI)historyUI.back();else returnHistory();return;}
  if (!locked && !document.querySelector('dialog[open]') && !event.isComposing && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if(page==='drawers'&&notebook?.want&&wantUI)wantUI.search();
    else if(notebook?.chatAvailable&&chatUI)chatUI.search(page==='chat'?roomId:'');else openUtility('search');
  }
});
message.addEventListener('input', controls);
message.addEventListener('keydown', event => {
  if (!event.isComposing && event.keyCode !== 229 && ((event.ctrlKey || event.metaKey) || (chatUI&&!phoneLayout.matches&&!event.shiftKey&&!event.altKey)) && event.key === 'Enter') {
    event.preventDefault();
    $('composer').requestSubmit();
  }
});
function updateSendRecovery() {
  $('send-recovery').hidden = !pendingSend;
  if (!pendingSend) return;
  $('send-recovery-status').textContent = ({waiting:'正在提交消息…',unknown:'这条消息的提交结果未确认。重连后会先核对；不会自动重发。',
    checking:'正在向电脑核对提交结果…',missing:'电脑没有找到这条消息的提交收据。可以重试同一条，或保留草稿。'})[pendingSend.state];
  $('send-retry').disabled = $('send-abandon').disabled = pendingSend.state!=='missing';
}
function confirmSend(sent) {
  const {room,text,reply}=sent;
  if (roomId===room&&message.value===text) message.value='';
  if (reply&&chatUI?.replyTo(room)===reply&&(!message.value||roomId!==room))chatUI.clearReply(room);
  if(drafts.get(room)===text)drafts.delete(room);
  if(page==='chat'&&roomId===room){
    transcriptView.latest();
    if(document.activeElement===document.body)message.focus({preventScroll:true});
  }
}
async function recoverSend(sent) {
  if (pendingSend!==sent || sent.state!=='unknown') return;
  sent.state='checking'; updateSendRecovery();
  try {
    const {payload}=await request(`/ui/receipt?id=${encodeURIComponent(sent.id)}`);
    if(pendingSend!==sent)return;
    pendingSend=undefined; uncertainSave=false; confirmSend(sent); notice(payload?.code==='QUEUED'?'已保存在电脑，等待同步。':'已确认消息同步到手机。');
    void refresh();
  } catch(error) {
    if(pendingSend!==sent)return;
    if(error.message==='LOGIN_REQUIRED'){lock('连接已失效，请在电脑上重新扫码。');return;}
    sent.state=error.message==='NOT_FOUND'?'missing':'unknown';
  } finally { updateSendRecovery(); }
}
function submitTracked(sent) {
  sent.state='waiting'; pendingSend=sent; updateSendRecovery();
  void command(sent.input, () => {
    pendingSend=undefined; updateSendRecovery(); confirmSend(sent);
  }, (detail,code) => {
    if(errors[code]&&code!=='STORAGE_ERROR'){pendingSend=undefined; notice(detail,true);}
    else sent.state='unknown';
    updateSendRecovery();
  }, {requestId:sent.id});
}
$('send-retry').onclick=()=>{if(connected&&!busy&&pendingSend?.state==='missing')submitTracked(pendingSend);};
$('send-abandon').onclick=()=>{if(pendingSend?.state==='missing'){pendingSend=undefined;uncertainSave=false;updateSendRecovery();notice('已保留草稿，没有自动重发。');}};
$('composer').addEventListener('submit', event => {
  event.preventDefault();
  const text=message.value;
  if (!text.trim() || busy || !connected) return;
  if (pendingSend) { $('send-recovery-status').setAttribute('tabindex','-1'); $('send-recovery-status').focus(); return; }
  const room=roomId, reply=chatUI?.replyTo(room);
  const input=reply?{op:'reply_message',roomId:room,targetId:reply,text}:room==='daily'?{op:'write_diary',openedAt:legacyDiaryOpenedAt,text}:{op:'send_message',roomId:room,text};
  if (shared && ['send_message','reply_message'].includes(input.op)) submitTracked({id:crypto.randomUUID(),room,text,reply,input});
  else void command(input, () => confirmSend({room,text,reply}));
});
async function search(query, showLoading = true) {
  const version = ++searchVersion;
  searching = true;
  queried = query;
  if (showLoading) {
    $('matches').replaceChildren();
    $('search-caption').textContent = '正在查找…';
  }
  try {
    const { payload: { total, matches } } = await request(`/ui/v2/search?q=${encodeURIComponent(query)}`);
    if (version !== searchVersion) return;
    $('search-caption').textContent = total ? `找到 ${total} 条${total > matches.length ? '，显示最近 50 条' : ''}。` : '没找到相关记录，换一个词试试。';
    $('matches').replaceChildren(...matches.map(match => {
      const row = node('li', undefined, 'entry');
      const room = notebook?.rooms.find(room => room.id === match.roomId);
      const label = node('small', room?.title ?? '聊天', 'subtle');
      const go = node('button', match.text, 'result-link');
      go.type = 'button';
      go.addEventListener('click', () => openRoom(match.roomId, match.id));
      row.append(time(match.at), label, go);
      return row;
    }));
  } catch (error) {
    if (version !== searchVersion) return;
    if (error.message === 'LOGIN_REQUIRED') lock('连接已失效，请在电脑上重新扫码。');
    else $('search-caption').textContent = errors[error.message] ?? '暂时无法搜索，请确认手帐服务正在运行。';
  } finally {
    if (version === searchVersion) searching = false;
  }
}
$('search-form').addEventListener('submit', event => {
  event.preventDefault();
  const query = $('query').value.trim();
  if (query && !locked) void search(query);
});
$('chat-timer-toggle').addEventListener('click',()=>{
  const active=notebook?.session;
  if(active)void command({op:active.running?'pause_session':'resume_session',sessionId:active.id});
});
$('chat-timer-finish').addEventListener('click',()=>void chatUI?.finish());
$('clock-config').addEventListener('click',()=>chatUI?.timer(page==='chat'?roomId:'life'));
$('clock-source').addEventListener('click',()=>{if(notebook?.session?.roomId)openRoom(notebook.session.roomId);});
$('clock-toggle').addEventListener('click', () => {
  const active = notebook?.session;
  const input = active ? { op: active.running ? 'pause_session' : 'resume_session', sessionId: active.id } : { op: 'start_session', roomId: page === 'chat' && roomId !== 'daily' ? roomId : 'life' };
  void command(input, () => {
    if (document.activeElement === document.body) requestAnimationFrame(() => $('clock-toggle').focus());
  });
});
$('finish-form').addEventListener('submit', event => {
  event.preventDefault();
  const active = notebook?.session;
  if(active&&notebook.chatAvailable&&chatUI){void chatUI.finish(bookmark.value);return;}
  if (active) void command({ op: 'finish_session', sessionId: active.id, text: bookmark.value }, () => {
    notice('已收工，时迹已记入「历史回顾」。');
    if (document.activeElement === document.body) $('show-past').focus();
  });
});
setInterval(tick, 250);
const nameDialog = $('name-dialog');
const formDialog = $('future-dialog');
let creation;
function askName(op, title) {
  creation = { op, drawerId };
  $('name-title').textContent = title;
  $('name-form').reset();
  $('name-error').textContent = '';
  nameDialog.showModal();
}
$('header-add').addEventListener('click',()=>page==='drawers'?askName('create_drawer','新建抽屉'):notebook?.chatAvailable&&chatUI?chatUI.hub():askName('create_room','新建空间'));
$('new-task').addEventListener('click', () => askName('create_task', '新建事项'));
for (const button of document.querySelectorAll('[data-close]')) button.addEventListener('click', () => $(button.dataset.close).close());
$('name-form').addEventListener('submit', event => {
  event.preventDefault();
  const title = $('entity-name').value.trim();
  if (!creation || !title) { $('name-error').textContent = '请先填写名称。'; return; }
  const { op, drawerId: currentDrawer } = creation;
  const input = op === 'create_task' ? { op, title, drawerId: currentDrawer } : { op, title };
  void command(input, id => {
    nameDialog.close();
    if (op === 'create_room') openRoom(id);
    else if (op === 'create_drawer') openDrawer(id);
    else notice('事项已收进抽屉。');
  }, explanation => { $('name-error').textContent = explanation; });
});
$('tasks').addEventListener('click', event => {
  const source=event.target.closest('[data-task-source]');
  if(source){const n=notebook?.notes.find(m=>m.id===source.dataset.taskSource);if(n)openRoom(n.roomId,n.id);return;}
  const button = event.target.closest('[data-toggle-task], [data-start-task]');
  if (!button) return;
  const task = notebook?.tasks.find(item => item.id === (button.dataset.toggleTask ?? button.dataset.startTask));
  if (!task) return;
  if (button.dataset.toggleTask) void command({ op: 'set_task_done', targetId: task.id, done: !task.done }, () => $(`toggle-${task.id}`)?.focus());
  else if (notebook.session?.taskId === task.id) openClock();
  else void command({ op: 'start_session', taskId: task.id }, openClock);
});
$('answer-future').addEventListener('click', () => {
  const form = $('future-form');
  form.reset();
  const last = notebook?.answers[0];
  if (last) {
    for (const field of futureFields) form.elements[field].value = last[field] ?? '';
    $('wish').value = last.wish;
  }
  $('future-error').textContent = '';
  formDialog.showModal();
});
$('future-form').addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const answerFields = futureFields.map(field => Number(data.get(field)));
  void command({ op: 'submit_future_answer', answerFields, text: $('wish').value }, () => {
    formDialog.close();
    notice('这次设想已留下。');
  }, (explanation, code) => { $('future-error').textContent = code === 'INVALID_ARGUMENT' ? '请检查各项数字，设想寿命应大于现在的年龄。' : explanation; });
});
const pairDialog = $('pair-dialog');
const pairQr = $('pair-qr');
const pairQrFrame = $('pair-qr-frame');
const pairBook = $('pair-book');
const pairStatus = $('pair-status');
const renew = $('pair-renew');
let pairChannel='browser';
function showPairQr(visible) { pairQrFrame.hidden = pairQr.hidden = !visible; }
function setPairStatus(state, text) {
  pairDialog.dataset.state = state;
  if (pairStatus.textContent !== text) pairStatus.textContent = text;
}
function selectPairChannel(channel) {
  pairChannel=channel;
  $('pair-browser').setAttribute('aria-pressed', String(channel==='browser'));
  $('pair-harmony').setAttribute('aria-pressed', String(channel==='harmony'));
  $('pair-guide').textContent=channel==='harmony'?'两台设备连在同一个网络。用鸿蒙《此生》里的「连接电脑手帐」扫码，再核对手帐编号。':'两台设备连在同一个网络。用手机相机扫码，在浏览器核对并确认。';
  void showPairing();
}
$('pair-harmony').onclick=()=>selectPairChannel('harmony');
$('pair-browser').onclick=()=>selectPairChannel('browser');
function drawPairQr(matrix) {
  const quiet = 4;
  // A high-resolution backing bitmap; use integer modules and a four-module quiet zone.
  const pixel = 8;
  const size = (matrix.length + quiet * 2) * pixel;
  pairQr.width = pairQr.height = size;
  const ctx = pairQr.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#000';
  matrix.forEach((row, y) => Array.from(row).forEach((cell, x) => {
    if (cell === '1') ctx.fillRect((x + quiet) * pixel, (y + quiet) * pixel, pixel, pixel);
  }));
}
async function checkPairing(current) {
  if (!pairDialog.open || current !== pairingRequest || !pairId) return;
  try {
    const { payload } = await request(`/ui/pairing?id=${encodeURIComponent(pairId)}`);
    if (!pairDialog.open || current !== pairingRequest) return;
    if (payload.state === 'pending') {
      setPairStatus('pending', '等待手机确认 · 二维码 2 分钟内有效，仅限一次。');
      pairTimer = setTimeout(() => void checkPairing(current), 1500);
      return;
    }
    showPairQr(false);
    renew.textContent = payload.state === 'paired' ? '连接另一台设备' : '换一个二维码';
    setPairStatus(payload.state === 'paired' ? 'paired' : 'expired', payload.state === 'paired' ?
      '已连接 · 两台设备使用同一本手帐。' : '二维码已失效，请换一个再扫。');
  } catch {
    if (!pairDialog.open || current !== pairingRequest) return;
    setPairStatus('error', '暂时无法检查连接状态，正在重试。');
    pairTimer = setTimeout(() => void checkPairing(current), 3000);
  }
}
async function showPairing() {
  const current = ++pairingRequest;
  clearTimeout(pairTimer);
  pairId = '';
  showPairQr(false);
  pairBook.hidden = true;
  renew.setAttribute('aria-disabled', 'true');
  renew.textContent = '换一个二维码';
  setPairStatus('loading', '正在生成二维码…');
  try {
    const { payload } = await request('/ui/pairing', post(pairChannel==='harmony'?{channel:'harmony'}:{}));
    if (!pairDialog.open || current !== pairingRequest) return;
    pairId = payload.id;
    $('pair-book-name').textContent = payload.notebook.label;
    $('pair-book-id').textContent = payload.notebook.id.slice(0,8);
    pairBook.hidden = false;
    drawPairQr(payload.matrix);
    showPairQr(true);
    setPairStatus('pending', '等待手机确认 · 二维码 2 分钟内有效，仅限一次。');
    void checkPairing(current);
  } catch {
    if (!pairDialog.open || current !== pairingRequest) return;
    showPairQr(false);
    renew.textContent = '重试生成二维码';
    setPairStatus('error', '暂时无法生成二维码，请重试。');
  } finally {
    if (pairDialog.open && current === pairingRequest) renew.removeAttribute('aria-disabled');
  }
}
$('connect-phone').addEventListener('click', () => {
  pairDialog.showModal();
  selectPairChannel('browser');
});
$('pair-close').addEventListener('click', () => pairDialog.close());
pairDialog.addEventListener('close', () => {
  if (pairDialog.open) return;
  ++pairingRequest;
  clearTimeout(pairTimer);
  pairId = '';
  pairQr.width = pairQr.height = 0;
});
renew.addEventListener('click', () => { if (renew.getAttribute('aria-disabled') !== 'true') void showPairing(); });

let scanConfirmed=false, scanVersion=0;
function enterPairedNotebook() {
  pairCode=''; scanConfirmed=false; locked=false;
  $('login-instructions').hidden=false; $('login-screen').hidden=true; $('shell').hidden=false;
  void refresh();
}
async function inspectScan() {
  const stamp=++scanVersion;
  scanConfirmed=false; lock('正在核对二维码…');
  try {
    const {payload}=await request('/ui/pairing/details',post({code:pairCode}));
    if(stamp!==scanVersion)return;
    $('login-status').textContent=`手帐：${payload.notebook.label}\n手帐编号：${payload.notebook.id.slice(0,8)}\n请核对电脑上的编号。连接不合并鸿蒙本机记录，也不授予 Agent 权限。`;
    $('pair-retry').textContent='确认连接这本手帐'; $('pair-retry').hidden=false;
    $('pair-device-field').hidden=false;
  } catch(error) {
    if(stamp!==scanVersion)return;
    $('login-status').textContent=errors[error.message]??'暂时无法核对手帐。';
    if(error.message==='INVALID_PAIRING'){pairCode='';return;}
    $('pair-retry').textContent='重试核对'; $('pair-retry').hidden=false;
  }
}
async function connectFromScan() {
  const stamp=++scanVersion;
  $('pair-retry').hidden=true; $('login-status').textContent='正在连接你确认的手帐…';
  try {
    await request('/ui/pairing/redeem',post({code:pairCode,label:$('pair-device-label').value}));
    if(stamp===scanVersion)enterPairedNotebook();
  } catch(error) {
    if(stamp!==scanVersion)return;
    // Only treat a lost redeem response as a potential success. An expired QR is never a fallback login.
    if(!errors[error.message])try {
      const {mode}=await request('/ui/notebook-identity');
      if(stamp===scanVersion&&mode==='shared'){enterPairedNotebook();return;}
    }catch{}
    if(stamp!==scanVersion)return;
    if(error.message==='INVALID_PAIRING')pairCode='';
    $('login-status').textContent=errors[error.message]??'暂时连不上手帐，请检查网络后重试。';
    $('pair-retry').textContent='重试已确认的连接'; $('pair-retry').hidden=!pairCode;
  }
}
$('pair-retry').onclick=()=>{
  if($('pair-device-field').hidden&&!scanConfirmed) {void inspectScan();return;}
  scanConfirmed=true; void connectFromScan();
};
const scenes=setupScenes({request,post,refresh});
setupPrivateTools({request,post});
$('logout').addEventListener('click', async () => {
  if (busy) return;
  if(phoneDesktop&&notebook?.phoneOutbox?.length&&!window.confirm('还有没有同步到手机的消息。断开配对会连同电脑副本一起清除。仍要断开吗？'))return;
  busy = true;
  ++readVersion;
  ++searchVersion;
  searching = false;
  controls();
  try {
    await request('/ui/logout', post({}));
    lock(phoneDesktop?'已断开手机。':'已退出这台设备。');
  } catch (error) {
    if (error.message === 'LOGIN_REQUIRED') lock('已退出这台设备。');
    else notice('未能确认退出，请连上服务后重试。', true);
  } finally { busy = false; controls(); }
});
deskLayout.addEventListener('change', event => {
  if (event.matches && page === 'clock') show(backFromClock, false);
});
function sizePhone() {
  if (phoneLayout.matches && window.visualViewport?.scale === 1) {
    const height = Math.floor(window.visualViewport.height);
    $('shell').style.setProperty('--screen-height', `${height}px`);
    $('shell').classList.toggle('short-screen', height < 510);
  } else {
    $('shell').style.removeProperty('--screen-height');
    $('shell').classList.remove('short-screen');
  }
}
window.visualViewport?.addEventListener('resize', sizePhone);
phoneLayout.addEventListener('change', sizePhone);
sizePhone();
show('home', false);
document.addEventListener('visibilitychange',()=>{if(document.hidden)void futureUI.flushDraft();});
setInterval(() => { if (!document.hidden) {void refresh(true);void mailbox?.poll();} }, phoneDesktop?1100:3000);
if(phoneDesktop){
  addEventListener('pagehide',event=>{phoneMedia.retain([]);if(event.persisted)$('shell').hidden=true;});
  addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) {void refresh();void mailbox?.poll();} });
window.addEventListener('online', () => { if (!document.hidden) void refresh(); });
window.addEventListener('hashchange', () => {
  const code = takePairCode();
  if (!code) return;
  pairCode = code;
  void inspectScan();
});
if (pairCode) void inspectScan();
else void refresh();
