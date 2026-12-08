import { node, roomPortrait, isLifeV02, keepsPanelHistory } from './workspace.js';

const MAX_COUNTDOWN_MINUTES = 7 * 24 * 60;
const tools = {
  photo:['相册','▧'], camera:['拍摄','◎'], voice:['语音','◖'], file:['文件','▤'], timer:['计时','◷'],
  intent:['想做','✓'], count:['计数','＋'], place:['地点','⌖'], thing:['物品','□'], reminder:['提醒','◉'],
  future:['未来信','✉'], diary:['日记','▱'], quote:['摘录','❝'],
};
const kinds={text:'消息',photo:'照片',video:'视频',voice:'语音',file:'文件',trace:'时迹',task:'想做',intent:'想做',count:'计数',place:'地点',thing:'物品',reminder:'提醒',quote:'摘录',reference:'转发',proactive:'问候',chat_rule:'系统消息',want_reminder:'想做提醒',future_invite:'生活观察邀请',want_fact:'想做记录'};
const modes={sum:'累计型',stock:'存量型',event:'发生型'};
const presets=[['空白','',[]],['读书','📚',['count','quote','timer']],['工作','💻',['timer','intent','file']],['运动','🏃',['timer','count']],['物品','📦',['thing','place']],['日常','🍃',['photo','reminder','diary']]];
const avatarPicks=['','🍃','📚','💻','📦','🐈','☕','🌙'];
const backdrops=[['paper','格纸'],['plain','素纸'],['sage','薄荷'],['rose','淡粉']];
const fmt=at=>new Date(at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
const fmtSeconds=n=>{const s=Math.floor(Math.max(0,n)/1000);return `${Math.floor(s/3600)}:${String(Math.floor(s/60)%60).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;};
const imagePath=id=>`/ui/v2/mail/image?id=${encodeURIComponent(id)}`;
const assetPath=id=>`/ui/v2/chat/asset?id=${encodeURIComponent(id)}`;
const h=(tag,text,cls)=>node(tag,text,cls);
const p=(text)=>h('p',text,'chat-caption');
const block=(...kids)=>{const el=h('div',undefined,'chat-stack');el.append(...kids.filter(Boolean));return el;};
const row=(...kids)=>{const el=h('div',undefined,'chat-actions');el.append(...kids.filter(Boolean));return el;};
const group=(title,...kids)=>{const el=block(h('h3',title),...kids);el.classList.add('chat-group');return el;};
function button(label,click,cls='chat-button'){const el=h('button',label,cls);el.type='button';el.addEventListener('click',click);return el;}
function field(label,el){const l=h('label',undefined,'chat-field');l.append(h('span',label),el);return l;}
function input(value='',type='text',attrs={}){const el=h(type==='textarea'?'textarea':'input');if(type!=='textarea')el.type=type;Object.assign(el,{value,...attrs});return el;}
function pick(items,value){const el=h('select');for(const [key,label] of items){const op=h('option',label);op.value=key;el.add(op);}if(items.some(([id])=>id===value))el.value=value;return el;}
function check(label,on){const el=input('','checkbox',{checked:!!on});return {input:el,node:field(label,el)};}
const signed=n=>`${n>=0?'+':''}${n}`;
export function roomAvatar(config,room,classes='avatar'){
  const a=config?.avatar;
  if(a&&a.length<=8){const icon=h('span',a,classes+' chat-emoji-avatar');icon.setAttribute('aria-hidden','true');return icon;}
  if(!a)return roomPortrait(room,classes);
  const icon=h('img',undefined,classes);icon.src=imagePath(a);icon.alt='';return icon;
}
export function bindHold(element,open){
  let timer, start, held=false;
  const clear=()=>{clearTimeout(timer);start=undefined;};
  element.addEventListener('contextmenu',e=>{e.preventDefault();if(held)return;clear();open();});
  element.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'||e.target.closest('a,audio,input,.chat-more'))return;
    held=false;start=[e.clientX,e.clientY];timer=setTimeout(()=>{held=true;open();},540);});
  element.addEventListener('pointermove',e=>{if(start&&Math.hypot(e.clientX-start[0],e.clientY-start[1])>10)clear();});
  element.addEventListener('pointerup',clear);element.addEventListener('pointercancel',clear);element.addEventListener('pointerleave',clear);
  element.addEventListener('click',e=>{if(held){held=false;e.stopImmediatePropagation();e.preventDefault();}},true);
}

export function createChatUI({getBook,getRoom,request,command,openRoom,openMail,home,openClock,focusChatTimer,showTask,showWant,recordWant,focusMessage,refresh,showNotice,openObservation}){
  const modal=document.getElementById('chat-dialog'), title=modal.querySelector('h2'), body=modal.querySelector('.chat-dialog-body');
  
  const promptError=modal.querySelector('.chat-error');
  const book=()=>getBook(), state=()=>book().chat;
  const phone=()=>book()?.phoneWorkbench===true;
  const toolAvailable=key=>!phone()||!['photo','camera','voice','file','future','diary'].includes(key);
  const room=id=>book().rooms.find(x=>x.id===id);
  const setting=id=>state().settings.find(c=>c.roomId===id);
  const note=id=>book().notes.find(n=>n.id===id);
  const visibleNote=id=>{const n=note(id);return n&&room(n.roomId)&&!setting(n.roomId)?.hidden?n:undefined;};
  const taskState=t=>t.done?'完成':t.state||'想做';
  const taskLink=id=>book().chatTaskLinks?.find(l=>l.cardId===id);
  const liveTask=id=>{const link=taskLink(id);return link?book().tasks.find(t=>t.id===link.taskId):undefined;};
  const replies=new Map();let cleanup=()=>{}, dialogRevision=0, busy=false, lastRules, searchState={roomId:'',q:'',type:'',day:''}, searchBack=false, searchParents=[];
  const backButton=modal.querySelector('.chat-dialog-back'), parentLabel=modal.querySelector('#chat-dialog-parent');
  let parents=[], entering=false, resume=()=>{};
  const reset=()=>{cleanup();cleanup=()=>{};resume=()=>{};dialogRevision++;};
  const clearDialogs=()=>{reset();parents=[];};
  const close=()=>{if(modal.open){clearDialogs();modal.close();}};
  modal.addEventListener('cancel',e=>{e.preventDefault();close();});
  modal.addEventListener('close',()=>{if(!modal.open)clearDialogs();});
  modal.querySelector('.chat-dialog-close').addEventListener('click',close);
  backButton.addEventListener('click',()=>popPanel());
  const error=text=>{promptError.textContent=text;promptError.hidden=!text;};
  // Child navigation is explicit: tabs and post-command redraws replace the current panel.
  function child(open){return ()=>{
    const before=entering;entering=keepsPanelHistory()&&modal.open;
    try{open();}finally{entering=before;}
  };}
  const snapshot=()=>({name:title.textContent,nodes:[...body.childNodes],scroll:body.scrollTop,focus:document.activeElement,resume});
  function present(name,nodes,scroll=0,focus){
    title.textContent=name;body.replaceChildren(...nodes);error('');body.scrollTop=scroll;
    const parent=parents.at(-1)?.name;
    parentLabel.textContent=parent??'';parentLabel.hidden=!parent;backButton.hidden=!parent;
    backButton.setAttribute('aria-label',parent?`返回${parent}`:'返回上一级面板');
    const menu=window.lifePrepareMessageMenu?.(modal,name,focus??document.activeElement);
    if(!modal.open)modal.showModal();
    if(menu)window.lifePositionMessageMenu?.(modal);
    const turn=dialogRevision;
    requestAnimationFrame(()=>{if(modal.open&&turn===dialogRevision)(body.contains(focus)?focus:menu?body.querySelector('button')??title:title).focus({preventScroll:true});});
  }
  function sheet(name,...children){
    if(entering)parents.push(snapshot());
    reset();present(name,children.filter(Boolean));
  }
  function popPanel(fallback,redraw=false){
    const parent=parents.pop();
    if(!parent){fallback?.();return;}
    reset();
    if(redraw&&fallback){fallback();return;}
    present(parent.name,parent.nodes,parent.scroll,parent.focus);parent.resume();
  }
  function mailFromPanel(name,params={},from='home'){
    if(!keepsPanelHistory()||!modal.open){close();void openMail(name,params,from);return;}
    const current=snapshot(), path=parents.slice();
    close();void openMail(name,params,from,{label:current.name,restore:()=>{
      parents=path;reset();present(current.name,current.nodes,current.scroll,current.focus);current.resume();
    }});
  }
  const form=(children,submit,label='保存')=>{const f=h('form',undefined,'chat-stack');const b=h('button',label,'chat-button chat-primary');b.type='submit';f.append(...children.filter(Boolean),b);
    f.addEventListener('submit',e=>{e.preventDefault();if(!busy)void submit();});return f;};
  async function run(action,onDone=close){
    if(busy)return;busy=true;error('');const turn=dialogRevision;
    try{
      let called=false, result;
      await command(action,id=>{called=true;result=id;},(message,code)=>{if(turn===dialogRevision){const text=code==='CONFLICT'?'操作有冲突，或将使存量低于零。请核对后再试。':message;if(modal.open)error(text);else showNotice(text,true);}});
      if(!called&&!promptError.textContent&&modal.open&&turn===dialogRevision)error('没有提交，请检查连接后再试。');
      if(called&&turn===dialogRevision)onDone(result);
      return called?{id:result}:null;
    }finally{busy=false;}
  }
  function confirmSheet(name,description,action,done=close){sheet(name,p(description),row(button('取消',()=>popPanel(close)),button('确认',()=>void run(action,done),'chat-button chat-danger')));}
  const validImage=f=>['image/png','image/jpeg','image/webp'].includes(f.type)&&f.size<=6*1024*1024;
  async function upload(file,mime,endpoint){const {payload}=await request(endpoint,{method:'POST',headers:{'Content-Type':mime},body:file});return payload.id;}
  function authError(e,reason){if(e.message==='LOGIN_REQUIRED'){close();void refresh();}else error(reason);}
  function configFields(config){ const {avatar,background,backgroundAsset,shortcuts,drawerId,counterId,countDelta,timerTitle,timerDrawerId,timerMinutes,revision,observations}=config;
    return {avatar,background,backgroundAsset,shortcuts,drawerId,counterId,countDelta,timerTitle,timerDrawerId,timerMinutes,revision,observations:!!observations}; }
  const drawers=()=>book().drawers.map(d=>[d.id,d.title]);
  const activeCounters=()=>state().counters.filter(c=>!c.disabled);
  const destinationOptions=id=>book().rooms.filter(r=>r.id!==id&&r.id!=='daily'&&!setting(r.id)?.hidden).map(r=>[r.id,r.title]);
  function avatarEditor(existing=''){
    let selected=existing;const preview=h('div',undefined,'chat-avatar-options');
    const redraw=()=>preview.replaceChildren(...avatarPicks.map(choice=>{
      const b=button(choice||'默认',()=>{selected=choice;label.value=choice;file.value='';redraw();});b.setAttribute('aria-pressed',String(choice===selected));return b;
    }),...(selected.length>8?[roomAvatar({avatar:selected},{art:'life'})]:[]));
    const file=input('','file',{accept:'image/png,image/jpeg,image/webp'});file.addEventListener('change',()=>{if(file.files[0]&&!validImage(file.files[0])){file.value='';error('头像请选择 6 MiB 内的 PNG、JPEG 或 WebP。');}});
    const label=input(existing.length<=8?existing:'','text',{maxLength:8,placeholder:'手填头像文字'});
    label.addEventListener('input',()=>{selected=label.value;file.value='';redraw();});
    redraw();return {node:group('头像',preview,field('头像文字（选填）',label),!phone()?field('上传头像（选填）',file):null),set:choice=>{selected=choice;label.value=choice;file.value='';redraw();},value:async()=>file.files[0]?await upload(file.files[0],file.files[0].type,'/ui/v2/mail/image'):selected};
  }
  function create(){
    const name=input('','text',{maxLength:80,required:true,placeholder:'例如：这一周'}), avatar=avatarEditor(), preset=pick(presets.map(([n],i)=>[String(i),n]),'0');
    preset.addEventListener('change',()=>avatar.set(presets[Number(preset.value)][1]));
    const save=form([field('聊天名称',name),field('模板（选填）',preset),p('模板只填快捷入口。抽屉和计数器可稍后按需绑定。'),avatar.node],async()=>{
      const turn=dialogRevision;let icon;
      try{icon=await avatar.value();}catch(e){authError(e,'头像没有上传。');return;}
      if(turn!==dialogRevision)return;
      const shortcuts=presets[Number(preset.value)][2].filter(toolAvailable);
      const c={avatar:icon,background:'paper',backgroundAsset:'',shortcuts,drawerId:'',counterId:'',countDelta:1,timerTitle:'',timerDrawerId:'',timerMinutes:0,revision:0,observations:false};
      await run({op:'create_room',title:name.value,chatConfig:c},id=>{close();openRoom(id);});
    },'创建聊天');sheet('新建聊天',save);
  }
  function configure(id,part='appearance'){
    const c=setting(id),r=room(id);if(!c||!r)return;
    const prefsRevision=state().prefsRevision;
    const tabs=row(button('名称与外观',()=>configure(id,'appearance')),button('行为与授权',()=>configure(id,'behavior')));
    [...tabs.children].forEach((tab,index)=>tab.setAttribute('aria-pressed',String(index===(part==='appearance'?0:1))));
    let fields, read;
    if(part==='shortcuts'){
      const choices=Object.entries(tools).filter(([key])=>toolAvailable(key)).map(([key,[label]])=>[key,check(label,c.shortcuts.includes(key))]);
      sheet('自定义快捷工具',form([p('选择输入栏常用的入口，最多 3 个。'),row(...choices.map(([,x])=>x.node))],async()=>{
        const selected=c.shortcuts.filter(k=>!toolAvailable(k)).concat(choices.filter(([,x])=>x.input.checked).map(([k])=>k));
        if(selected.length>3){error('最多 3 个快捷入口，请先取消一个。');return;}
        await run({op:'configure_chat',roomId:id,title:r.title,chatConfig:{...configFields(c),shortcuts:selected}});
      },'保存快捷工具'));
      return;
    }
    if(part==='appearance'){
      const name=input(r.title,'text',{required:true,maxLength:80}),avatar=avatarEditor(c.avatar),background=pick(isLifeV02()?[['paper','默认（无纹理）'],['plain','白底'],...backdrops.slice(2)]:backdrops,c.background);
      const file=input('','file',{accept:'image/png,image/jpeg,image/webp'}), keep=check('保留当前背景图',!!c.backgroundAsset);
      fields=[field('聊天名称',name),avatar.node,group('聊天背景',field('背景样式',background),!phone()?field('上传背景图（选填）',file):null,c.backgroundAsset&&!phone()?keep.node:null)];
      read=async()=>{const photo=file.files[0];if(photo&&!validImage(photo)){error('背景图请选择 6 MiB 内的 PNG、JPEG 或 WebP。');return;}
        return {title:name.value,chatConfig:{...configFields(c),avatar:await avatar.value(),background:background.value,backgroundAsset:photo?await upload(photo,photo.type,'/ui/v2/mail/image'):keep.input.checked?c.backgroundAsset:''}};};
    }else{
      const shortcuts=Object.entries(tools).filter(([key])=>toolAvailable(key)).map(([key,[label]])=>[key,check(label,c.shortcuts.includes(key))]);
      const drawer=pick([['','不绑定'],...drawers()],c.drawerId), counter=pick([['','不绑定'],...activeCounters().map(x=>[x.id,x.title])],c.counterId);
      const timerTitle=input(c.timerTitle,'text',{maxLength:80}), minutes=input(c.timerMinutes,'number',{min:0,max:MAX_COUNTDOWN_MINUTES,step:1,required:true});
      const timerDrawer=pick([['','随会话默认抽屉'],...drawers()],c.timerDrawerId);
      const delta=input(c.countDelta,'number',{min:-100000,max:100000,step:1,required:true});
      const material=check('允许留作日记素材',c.materialAllowed), recall=check('允许被回忆信引用',c.recallAllowed), observations=check('允许每周低频观察',c.observations);
      fields=[group('快捷入口（最多 3 个）',row(...shortcuts.map(([,x])=>x.node))),field('默认抽屉',drawer),field('绑定计数器',counter),
        field('计数预设增量（非零）',delta),field('计时预设名称',timerTitle),field('快捷计时归入抽屉',timerDrawer),field('倒计时分钟（0 为正计时）',minutes),
        !['files','daily'].includes(id)?group(phone()?'主动消息':'写作与主动消息',!phone()?material.node:null,!phone()?recall.node:null,observations.node,!phone()?p('日记素材与回忆权限分开。全局关闭时，本聊天不会覆盖全局设置。'):null):null];
      read=async()=>{const selected=c.shortcuts.filter(k=>!toolAvailable(k)).concat(shortcuts.filter(([,x])=>x.input.checked).map(([key])=>key));if(selected.length>3||!Number(delta.value)){error('最多选择 3 个快捷入口，计数增量不能为零。');return;}
        return {title:r.title,chatConfig:{...configFields(c),shortcuts:selected,drawerId:drawer.value,counterId:counter.value,countDelta:Number(delta.value),timerTitle:timerTitle.value,timerDrawerId:timerDrawer.value,timerMinutes:Number(minutes.value),observations:observations.input.checked},
          ...(phone()?{}:{chatMaterial:material.input.checked,chatRecall:recall.input.checked,expectedMailRevision:prefsRevision})};};
    }
    const f=form(fields,async()=>{const turn=dialogRevision;let data;try{data=await read();}catch(e){if(turn===dialogRevision)authError(e,'图片上传失败。');return;}
      if(data&&turn===dialogRevision)await run({op:'configure_chat',roomId:id,...data});});
    sheet(part==='appearance'?'名称、头像与背景':'聊天行为',tabs,f,button('取消，不保存',()=>popPanel(close)));
  }
  function removeRoom(id){const dest=pick([['','不迁移，仅移除会话入口'],...destinationOptions(id)],'');
    sheet('删除自建聊天',p('迁移后，原消息和想做提醒会改到目标聊天。不迁移则停用原聊天的想做提醒；收藏快照及独立业务记录仍保留。'),
      form([field('迁移到',dest)],()=>run({op:'remove_chat',roomId:id,done:true,destinationId:dest.value},()=>{close();home();}),'确认删除聊天'));
  }
  function roomMenu(id,inChat=true){const c=setting(id),r=room(id);if(!c||!r)return;
    sheet(r.title,inChat?button('在聊天中搜索',child(()=>search(id))):button('打开聊天',()=>{close();openRoom(id);}),
      button('名称、头像与背景',child(()=>configure(id))),id!=='daily'?button(phone()?'浏览聊天记录':'图片、文件与记录',child(()=>browse(id))):null,id!=='daily'?button('聊天行为与授权',child(()=>configure(id,'behavior'))):null,
      button(c.pinned?'取消置顶':'置顶聊天',()=>void run({op:'pin_chat',roomId:id,done:!c.pinned})),
      id!=='daily'?button(c.muted?'取消消息免打扰':'消息免打扰',()=>void run({op:'mute_chat',roomId:id,done:!c.muted},()=>roomMenu(id,inChat))):null,
      !phone()&&id!=='daily'?button(c.hidden?'恢复到聊天列表':'从列表隐藏',()=>void run({op:'hide_chat',roomId:id,done:!c.hidden},()=>{close();if(inChat)home();})):null,
      !phone()&&id==='life'?button('生活的早安与晚安',child(greetings)):null,id==='files'?button('文件管理',child(files)):null,
      !phone()&&!c.builtin?button('删除或迁移聊天',child(()=>removeRoom(id)),'chat-button chat-danger'):null);
  }
  function hub(){sheet('聊天管理',button('＋ 新建聊天',child(create),'chat-button chat-primary'),button('我的收藏',child(favorites)),!phone()?button('文件助手',()=>{close();openRoom('files');}):null,!phone() && isLifeV02() && book().today && room('daily') ? button('管理每日信箱',child(()=>roomMenu('daily',false))) : null,button('全局设置',child(settings)));}
  function hidden(){const list=state().settings.filter(x=>x.hidden);sheet('隐藏的聊天',...list.map(x=>button(`恢复 · ${room(x.roomId)?.title}`,()=>void run({op:'hide_chat',roomId:x.roomId,done:false},hidden))),!list.length?p('没有隐藏的聊天。'):null,button('返回设置',()=>popPanel(settings)));}
  function removed(){const list=state().removed;sheet('已移除的消息',p('移除聊天消息不删除计数、时迹、事项或收藏。需要抹去消息及其引用、收藏或素材时，才用永久清除。独立想做事项仍保留。'),
    ...list.map(n=>button(`${n.text.slice(0,72)} · ${fmt(n.at)}`,child(()=>purge(n.id,()=>popPanel(removed,true))))),!list.length?p('没有已移除的消息。'):null,button('返回设置',()=>popPanel(settings)));}
  function rules(){sheet('主动消息与操作记录',p('问候和提醒留在会话中，不作为正式来信。不补发已过去的问候。'),
    group('近期投递',...(state().rules.slice(0,20).map(n=>row(p(`${fmt(n.at)} · ${room(n.room)?.title??'原聊天'} · ${n.text}`),visibleNote(n.id)?button('定位',()=>{close();openRoom(n.room,n.id);}):null))),!state().rules.length?p('还没有主动消息。'):null),
    group('近期操作审计',...(state().audit.slice().reverse().map(a=>p(`${fmt(a.at)} · ${a.actor==='system'?'系统':a.actor==='agent'?'Agent':'手帐主人'} · ${a.operation} · ${a.outcome}`)))),button('返回设置',()=>popPanel(settings)));}
  function settings(){sheet('聊天全局设置',button('我的收藏',child(favorites)),!phone()?button('隐藏的聊天',child(hidden)):null,!phone()?button('已移除的消息',child(removed)):null,button('计数器管理',child(counterList)),
    button('物品位置历史',child(objects)),!phone()?button('文件助手管理',child(files)):null,!phone()?button('生活问候与系统通知',child(greetings)):null,!phone()?button('主动消息和操作审计',child(rules)):null,
    !phone()?button('日记素材权限',()=>mailFromPanel('daily-settings')):null,!phone()?button('回忆信与正式来信偏好',()=>mailFromPanel('mail-settings')):null);}
  function greetings(){const prefs=state().greetings, morning=check('开启早安',prefs.morning.enabled),evening=check('开启晚安',prefs.evening.enabled),notify=check('允许本浏览器显示系统通知',prefs.notifications);
    const fmtTime=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(n%60).padStart(2,'0')}`;
    const n=v=>{const [hour,min]=v.split(':').map(Number);return hour*60+min;};
    const times=['morning','evening'].map(k=>[input(fmtTime(prefs[k].start),'text',{required:true,pattern:'(?:[01][0-9]|2[0-3]):[0-5][0-9]'}),input(fmtTime(prefs[k].end),'text',{required:true,pattern:'(?:(?:[01][0-9]|2[0-3]):[0-5][0-9]|24:00)'})]);
    const f=form([group('早安',morning.node,field('早安开始',times[0][0]),field('早安结束',times[0][1])),group('晚安',evening.node,field('晚安开始',times[1][0]),field('晚安结束',times[1][1])),notify.node,
      p('时段以手帐服务所在设备为准。问候、到时提醒、想做提醒和生活观察邀请可显示系统通知。浏览器需保持打开并授权；关页后的推送还未接入。')],async()=>{
      const w=(i,enabled)=>({enabled,start:n(times[i][0].value),end:n(times[i][1].value)});
      const m=w(0,morning.input.checked),e=w(1,evening.input.checked);
      if(m.start>=m.end||e.start>=e.end||(m.enabled&&e.enabled&&m.start<e.end&&e.start<m.end)){error('结束需晚于开始，早晚时段不可重叠。');return;}
      if(notify.input.checked){const turn=dialogRevision;try{const granted='Notification'in window&&await Notification.requestPermission()==='granted';if(turn!==dialogRevision)return;if(!granted){error('本浏览器未授权系统通知。取消勾选它仍可保存问候。');return;} if('serviceWorker'in navigator)void navigator.serviceWorker.register('/chat-notify.js').catch(()=>{});}catch{if(turn===dialogRevision)error('这个浏览器无法开启系统通知。');return;}}
      await run({op:'set_greetings',greetings:{morning:m,evening:e,notifications:notify.input.checked}});
    });sheet('生活问候与通知',f);
  }
  function observe(next){
    const rows=next.chat.rules.filter(n=>!n.hidden), previous=lastRules;
    lastRules=new Set(rows.map(x=>x.id));
    if(!previous||!next.chat.greetings.notifications||!('Notification' in window)||Notification.permission!=='granted')return;
    if('serviceWorker'in navigator)void navigator.serviceWorker.register('/chat-notify.js').catch(()=>{});
    for(const n of rows)if(!previous.has(n.id)&&visibleNote(n.id)&&!setting(n.room)?.muted&&Date.now()-n.at<90000){
      try{const notice=new Notification('此生 · '+(room(n.room)?.title??'聊天'),{body:n.text,tag:n.id});notice.onclick=()=>{window.focus();openRoom(n.room,n.id);notice.close();};}
      catch{try{navigator.serviceWorker?.ready.then(reg=>reg.showNotification('此生 · '+(room(n.room)?.title??'聊天'),{body:n.text,tag:n.id,data:{room:n.room,id:n.id}})).catch(()=>{});}catch{/* Unsupported browser. */}}
    }
  }
  function purge(id,done=close){confirmSheet('永久清除','将移除这条内容的转发、收藏、引用片段及相关素材。计数、时迹等独立记录如果就是这条消息的内容，也会被清除。清除想做卡只移除这条关联，不删除事项；独立回复正文仍保留。此操作不可撤销。',{op:'purge_chat_message',targetId:id,done:true},done);}
  function transfer(n,op){
    const options=destinationOptions(n.roomId), dest=pick([['','选择聊天'],...options],'');dest.required=true;
    sheet(op==='move_message'?'移到其他聊天':'转发',form([field('目标聊天',dest),p(op==='move_message'?'保留原消息身份、时间及来源。':'发送引用，不复制计数、时迹或物品历史。')],()=>run({op,targetId:n.id,destinationId:dest.value},id=>{close();openRoom(dest.value,id);}),op==='move_message'?'移动':'转发'));
  }
  function messageMenu(n){const saved=state().favorites.some(x=>x.id===n.id), system=['proactive','chat_rule','want_reminder','future_invite'].includes(n.kind);
    sheet('消息操作',p(n.text.slice(0,100)),button('复制',async()=>{const turn=dialogRevision;try{await navigator.clipboard.writeText(n.text);if(turn===dialogRevision){close();showNotice('已复制。');}}catch{if(turn===dialogRevision)error('剪贴板未授权，请在详情里选中正文复制。');}}),
      button('引用回复',()=>{replies.set(n.roomId,n);close();updateComposer(n.roomId);focusMessage();}),button('查看详情',child(()=>details(n))),
      canEdit(n)?button('编辑消息',child(()=>editMessage(n))):null,
      n.kind==='future_invite'?null:button(saved?'取消收藏':'收藏快照',()=>void run({op:'favorite_message',targetId:n.id,done:!saved})),
      canMaterial(n)?button(n.mailMarked?'查看日记素材':'日记素材',()=>mailFromPanel('source',{id:n.id},'chat')):null,
      !system?button('转发到其他聊天',child(()=>transfer(n,'forward_message'))):null,!system?button('移到其他聊天',child(()=>transfer(n,'move_message'))):null,
      button('更多…',child(()=>more(n))));
  }
  function more(n){const system=['proactive','chat_rule','want_reminder','future_invite'].includes(n.kind);
    sheet('更多消息操作',n.canLinkTask?button('转成想做',child(()=>tool('intent',n.roomId,n))):null,
      n.canLinkTask?button('关联已有想做',child(()=>linkTask(n))):null,
      taskLink(n.id)?button('解除想做关联…',child(()=>unlinkTask(n.id))):null,
      !system&&n.roomId!=='files'?button('设个提醒',child(()=>tool('reminder',n.roomId,n))):null,
      !phone()&&!system?button('写给未来的自己',()=>tool('future',n.roomId,n)):null,
      n.kind==='count'&&n.fact&&!n.fact.voided?button('撤销本次计数',child(()=>undo(n.id))):null,
      n.fact?.objectId?button('物品位置历史',child(()=>objectHistory(n.fact.objectId))):null,
      system&&(!phone()||n.kind!=='proactive')?button(n.want?'管理这条想做提醒':'减少这类主动消息',()=>{if(n.want){close();showWant(n.want.objectId);}else child(()=>n.kind==='proactive'?greetings():configure(n.roomId,'behavior'))();}):null,
      button('从聊天移除',child(()=>confirmSheet('移除消息','只从聊天移除；已收藏快照及计数、时迹、事项等独立业务记录仍保留。',{op:'remove_chat_message',targetId:n.id}))),
      !phone()&&!system?button('永久清除…',child(()=>purge(n.id)),'chat-button chat-danger'):null,button('返回消息操作',()=>popPanel(()=>messageMenu(n))));
  }
  function canMaterial(n){return !phone()&&['text','photo','count','trace','intent','place','thing','quote','file','voice','video'].includes(n.kind)&&
    !n.fact?.voided&&!(n.roomId==='files'&&!['photo','voice','file','video'].includes(n.kind))&&(n.kind!=='trace'||book().traces.find(t=>t.id===n.ref)?.confirmed);}
  function fromSource(n){const original=visibleNote(n.sourceId??n.fact?.sourceId);return original?button('定位原始消息',()=>{close();openRoom(original.roomId,original.id);}):null;}
  function media(n,full=false){
    if(n.kind==='photo'&&n.ref){const im=h('img',undefined,'chat-photo');im.src=imagePath(n.ref);im.alt=n.text;im.loading='lazy';return im;}
    if(!n.fact?.assetId)return;
    if(n.kind==='video'&&full){const video=h('video');video.controls=true;video.preload='metadata';video.playsInline=true;video.src=assetPath(n.fact.assetId);return video;}
    if(n.kind==='voice'){
      const audio=h('audio');audio.controls=true;audio.preload='none';audio.src=assetPath(n.fact.assetId);audio.setAttribute('aria-label',n.text);return audio;
    }
    if(n.kind==='file'&&full){const a=h('a','下载文件','chat-button');a.href=assetPath(n.fact.assetId);a.download=n.text;return a;}
  }
  function detailContent(n,snapshot=false){const f=n.fact;
    const linkedTask=!snapshot&&note(n.id)?(liveTask(n.id)??(n.kind==='task'?book().tasks.find(t=>t.id===n.ref):undefined)):undefined;
    const download=n.kind==='photo'&&n.ref?imagePath(n.ref):['voice','video'].includes(n.kind)&&f?.assetId?assetPath(f.assetId):'';
    let save;
    if(download){save=h('a','保存到设备','chat-button');save.href=download;save.download=n.kind==='voice'?'此生语音.'+f.assetId.split('.').at(-1):n.text;}
    return [p(`${kinds[n.kind]??'记录'} · ${n.at?fmt(n.at):'历史事实'}`),h('div',n.text,'chat-detail-text'),media(n,true),save,
      f?.detail?p(f.kind==='quote'?'出处：'+f.detail:f.kind==='thing'?'位置：'+f.detail:f.detail):null,
      f?.comment?p('我的批注：'+f.comment):null,f?.dueAt?p(`提醒时间：${fmt(f.dueAt)}${f.delivered?' · 已送达':''}`):null,
      f?.voided?p('该事件已撤销。'):null,n.replyText?p('引用：'+n.replyText):null,fromSource(n),
      linkedTask?row(button('打开想做事项',()=>{close();showTask(linkedTask.id);}),button(linkedTask.done?'恢复待做':'标为完成',()=>toggleTaskDone(linkedTask,()=>details(note(n.id)??n)))):null,
      !snapshot&&taskLink(n.id)?button('解除想做关联…',child(()=>unlinkTask(n.id))):null,
      f?.objectId?button('查看位置历史',()=>objectHistory(f.objectId)):null,n.sourceTrace?button('查看关联时迹',()=>trace(n.sourceTrace)):null];
  }
  const canEdit=n=>n.kind==='text'&&n.roomId!=='daily'&&!!visibleNote(n.id);
  function editMessage(n){
    const current=visibleNote(n.id);if(!current||!canEdit(current))return;
    const text=input(current.text,'textarea',{maxLength:4000,required:true,rows:5});
    sheet('编辑消息',form([field('消息正文',text),p('仅修改这条消息的正文。时间、已收藏快照和已有引用不会改变。')],()=>{
      const value=text.value.trim();
      if(!value){error('消息不能为空。');return;}
      if(value===current.text){popPanel(()=>details(current));return;}
      return run({op:'edit_message',roomId:current.roomId,targetId:current.id,text:value},()=>{
        close();openRoom(current.roomId,current.id);showNotice('消息已更新。');
      });
    }),button('取消编辑',()=>popPanel(()=>details(visibleNote(n.id)??n))));
  }
  function details(n){if(n.want){close();showWant(n.want.objectId);return;}if(n.kind==='trace')return trace(n.ref,n);
    sheet(kinds[n.kind]??'消息详情',...detailContent(n),canEdit(n)?button('编辑消息',child(()=>editMessage(n))):null,note(n.id)?button('消息操作',()=>{if(parents.at(-1)?.name==='消息操作')popPanel();else child(()=>messageMenu(n))();}):null);
  }
  function favoriteDetail(a){const n={...a.note,roomId:a.note.room,fact:a.fact};
    sheet('收藏快照',p('收藏于 '+fmt(a.at)+' · 保留收藏时的内容'),...detailContent(n,true),note(a.id)?button('定位聊天',()=>{const src=note(a.id);close();openRoom(src.roomId,src.id);}):p('原消息已从聊天移除。'),
      button('取消收藏',()=>void run({op:'favorite_message',targetId:a.id,done:false},()=>popPanel(favorites))),button('返回收藏',()=>popPanel(favorites)));}
  function favorites(){const q=input('','search',{placeholder:'在收藏中搜索'}), list=block();
    const draw=()=>{const selected=state().favorites.slice().reverse().filter(a=>`${a.note.text} ${a.fact?.detail??''}`.toLocaleLowerCase().includes(q.value.trim().toLocaleLowerCase()));
      list.replaceChildren(...(selected.length?selected.map(a=>button(a.note.text.slice(0,120),child(()=>favoriteDetail(a)))):[p('没有符合的收藏。')]));};q.addEventListener('input',draw);draw();sheet('我的收藏',field('搜索收藏',q),list);function activate(){resume=activate;draw();}resume=activate;}
  function files(){const entries=book().notes.filter(n=>n.roomId==='files'&&['file','photo','voice','video'].includes(n.kind));
    const count=entries.filter(n=>!n.mailMarked&&!state().favorites.some(f=>f.id===n.id)).length;
    sheet('文件助手 · 文件管理',p('同一本手帐中同步照片、语音和文件。默认不参与回忆或小结。'),
      ...entries.map(n=>button(`${kinds[n.kind]} · ${n.text}`,child(()=>details(n)))),!entries.length?p('还没有文件。'):null,
      button(`清理未收藏、未标记（${count}）`,child(()=>confirmSheet('批量清理',`将从聊天移除 ${count} 条未收藏、未标记的文件。`,{op:'clear_file_chat',done:true},()=>popPanel(files,true)))));
  }
  function counterLabel(c){return c.mode==='stock'?`${c.title} · 当前 ${c.total} ${c.unit} · 今日 ${signed(c.today)}`:
    `${c.title} · ${modes[c.mode]} · 累计 ${c.total} ${c.unit}${c.mode==='sum'?` · 今日 ${c.today}`:c.lastAt?` · 上次 ${fmt(c.lastAt)}`:''}`;}
  function undo(id){confirmSheet('撤销本次计数','保留纠错痕迹，不新增一笔负数。如果会产生负库存，需要先修正后续事件。',{op:'undo_count_event',targetId:id});}
  function counterList(){const list=state().counters;sheet('计数器管理',...list.map(c=>button(counterLabel(c)+(c.disabled?' · 已停用':''),child(()=>counterEdit(c)))),!list.length?p('还没有计数器。'):null,button('＋ 新建计数器',child(()=>counterEdit()), 'chat-button chat-primary'));}
  function counterEdit(c,backTo='',fromSearch=false){
    const name=input(c?.title??'','text',{maxLength:60,required:true}), unit=input(c?.unit??'','text',{maxLength:12,required:true,readOnly:!!c?.locked}), mode=pick(Object.entries(modes),c?.mode??'sum');mode.disabled=!!c?.locked;
    const step=input(c?.step??1,'number',{required:true,min:1,max:100000}), initial=input(c?.initial??0,'number',{required:true,min:0,max:1000000000,readOnly:!!c?.locked}), dis=check('停用该计数器',c?.disabled);
    sheet(c?'编辑计数器':'新建独立计数器',form([field('名称',name),field('单位',unit),field('计数方式',mode),field('常用增量',step),field('初始存量（仅存量型）',initial),
      c?.locked?p('已有历史事件，锁定单位、初始值和统计口径。'):null,c?dis.node:null],()=>run({op:'save_counter',...(c?{targetId:c.id}:{}),chatCounter:{title:name.value,unit:unit.value,mode:mode.value,step:Number(step.value),initial:Number(initial.value),disabled:dis.input.checked,revision:c?.revision??0}},id=>popPanel(()=>backTo?count(backTo,id):counterList(),!fromSearch))),
      button('返回',()=>popPanel(()=>backTo?count(backTo):counterList())));
  }
  function count(id,bound=''){
    const current=setting(id), co=activeCounters().find(c=>c.id===(bound||current.counterId));
    const select=pick([['','选择已有计数器'],...activeCounters().map(c=>[c.id,counterLabel(c)])],co?.id??'');
    select.addEventListener('change',()=>count(id,select.value));
    const bind=co&&co.id!==current.counterId?button('绑定到这个聊天',()=>void run({op:'configure_chat',roomId:id,title:room(id).title,chatConfig:{...configFields(current),counterId:co.id,countDelta:co.step}},()=>count(id,co.id))):null;
    const amount=input(co?.step??1,'number',{min:co?.mode==='event'?1:-100000,max:100000,step:1,required:true});
    const tips=co?row(...[...new Set([1,co.step,5,10,20])].map(v=>button('+'+v,()=>{amount.value=v;}))):null;
    sheet('计数',field('计数器',select),button('＋ 新建独立计数器',child(()=>counterEdit(null,id))),bind,
      co&&['named','unique'].includes(co.futureMode)?block(p('此计数需要填写名称，请通过绑定它的生活观察记录。'),button('打开生活观察',()=>{close();openObservation(id);})):co?form([p(counterLabel(co)),row(button('−',()=>{amount.stepDown();}),field('本次变化',amount),button('＋',()=>{amount.stepUp();})),tips],()=>{
        if(!Number(amount.value)){error('请输入非零整数。');return;}
        return run({op:'add_count_event',roomId:id,targetId:co.id,capacity:Number(amount.value)},uid=>{close();openRoom(id,uid);quickFeedback(uid,Number(amount.value));});
      },'记录计数'):p('选择已有的计数器，或新建后记录。不会自动绑定。'));
  }
  function quickFeedback(id,delta){const el=document.getElementById('quick-chat-feedback');el.replaceChildren(h('span',`已记录 ${signed(delta)}`),button('撤销',()=>undo(id)));el.hidden=false;
    setTimeout(()=>{if(el.querySelector('span')?.textContent===`已记录 ${signed(delta)}`)el.hidden=true;},5000);}
  function objects(){const list=state().objects;sheet('我的物品',...list.map(o=>button(`${o.title} · ${o.history[0]?.detail??'暂无位置'}`,child(()=>objectHistory(o.id)))),!list.length?p('还没有物品位置记录。'):null);}
  function objectHistory(id){const o=state().objects.find(x=>x.id===id);if(!o)return;const name=input(o.title,'text',{required:true,maxLength:100});
    sheet('物品位置历史',h('strong',o.title),p('当前位置：'+(o.history[0]?.detail??'未记录')),form([field('物品名称',name)],()=>run({op:'rename_chat_object',targetId:id,title:name.value},()=>objectHistory(id)),'改名'),
      ...o.history.map(f=>{const src=book().notes.find(n=>n.fact?.id===f.id&&n.kind==='thing');return src?button(`${fmt(f.at)} · ${f.detail}`,()=>{close();openRoom(src.roomId,src.id);}):p(`${fmt(f.at)} · ${f.detail} · 原消息已移除`);}),button('返回物品列表',()=>popPanel(objects)));}
  function photo(id, kind){
    const imageMime='image/png,image/jpeg,image/webp', videoMime='video/mp4,video/webm';
    const file=input('','file',{accept:kind==='camera'?imageMime:imageMime+','+videoMime,required:true,multiple:kind==='photo'});
    const isVideo=f=>['video/mp4','video/webm'].includes(f.type);
    const mode=pick([['photo','拍照'],['video','录制视频']],'photo');
    if(kind==='camera'){file.setAttribute('capture','environment');mode.addEventListener('change',()=>{file.value='';file.accept=mode.value==='photo'?imageMime:videoMime;selection.textContent='尚未选择媒体';});}
    const selection=p('尚未选择图片');file.addEventListener('change',()=>{selection.textContent=Array.from(file.files).map(f=>f.name).join('、')||'尚未选择图片';});
    let photoBusy=false;
    sheet(kind==='camera'?'拍摄':'发送照片',form([p(kind==='camera'?'手机可调用设备相机；没有相机入口时，浏览器会打开文件选择。':'图片最多 6 MiB、视频最多 24 MiB，一次最多 9 个。'),kind==='camera'?field('拍摄模式',mode):null,field(kind==='camera'?'拍摄或选择媒体':'选择照片或视频',file),selection],async()=>{
      if(photoBusy)return;const turn=dialogRevision;const images=Array.from(file.files);
      if(!images.length||images.length>9||images.some(f=>isVideo(f)?f.size>24*1024*1024:!validImage(f))){error('请选择符合体积限制的 PNG、JPEG、WebP、MP4 或 WebM。');return;}
      photoBusy=true;let last, sent=0;
      try{for(const image of images){const video=isVideo(image), targetId=await upload(image,image.type,video?'/ui/v2/chat/asset':'/ui/v2/mail/image');if(turn!==dialogRevision)return;
        const name=image.name.slice(0,160);
        const result=await run(video?recordInput('video',id,name,{targetId}):{op:'send_photo',roomId:id,targetId,text:name},()=>{});if(!result){if(sent)error(`前 ${sent} 张已发送。剩余未确认，请核对后选剩余图片。`);return;}last=result.id;sent++;}
        if(last&&turn===dialogRevision){close();openRoom(id,last);}}
      catch(e){if(turn===dialogRevision)authError(e,sent?`已发送 ${sent} 张，剩余上传失败。`:'图片上传失败。');}finally{photoBusy=false;}
    },'发送照片'));
  }
  function recordInput(kind,id,title,extra={}){
    const {targetId,drawerId,detail='',comment='',objectId='',dueAt=0}=extra;
    return {op:'capture_chat_record',roomId:id,title,captureRecord:{kind,detail,comment,objectId,dueAt},...(targetId?{targetId}:{}),...(drawerId?{drawerId}:{})};
  }
  function file(id){const files=input('','file',{required:true});files.multiple=true;let uploading=false;
    const status=p('');status.setAttribute('role','status');
    const f=form([field('最多选 100 个文件，单个不超过 24 MiB',files),status],async()=>{
      if(uploading)return;const selected=[...files.files];
      if(!selected.length||selected.length>100){error('每次请选择 1 至 100 个文件。');return;}
      const turn=dialogRevision;uploading=true;files.disabled=true;f.querySelector('[type=submit]').disabled=true;
      let sent=0,lastId='',failure='';
      try{
        for(let i=0;i<selected.length&&turn===dialogRevision;i++){
          const file=selected[i];status.textContent=`发送 ${i+1} / ${selected.length}`;
          if(file.size>24*1024*1024){failure='其中有文件超过 24 MiB。';continue;}
          try{
            const asset=await upload(file,'application/octet-stream','/ui/v2/chat/asset');
            if(turn!==dialogRevision)break;
            const result=await run(recordInput('file',id,file.name.slice(0,255),{targetId:asset,detail:`${file.size.toLocaleString()} B`}),()=>{});
            if(result){sent++;lastId=result.id;}else failure='其中有文件未能保存。';
          }catch(e){if(e.message==='LOGIN_REQUIRED'){authError(e,'');break;}failure='其中有文件未能上传。';}
        }
        if(turn!==dialogRevision)return;
        if(sent===selected.length){close();openRoom(id,lastId);showNotice(`已发送 ${sent} 个文件。`);return;}
        files.value='';status.textContent=`已发送 ${sent} / ${selected.length} 个。`;
        error(failure+'已成功的无需重发。');
      }finally{uploading=false;files.disabled=false;f.querySelector('[type=submit]').disabled=false;}
    },'发送文件');sheet('发送文件',f);
  }
  function voice(id){
    const status=p('点开始录音后才访问麦克风。最多 2 分钟。');let recorder, stream, timeout, captured, preview, starting=false, stopped=false;
    const control=button('开始录音',async()=>{
      if(starting)return;
      if(recorder?.state==='recording'){recorder.stop();return;}
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){error('当前浏览器无法使用麦克风录音，请使用支持录音的 HTTPS 浏览器。');return;}
      error('');starting=true;const turn=dialogRevision;
      try{
        stream=await navigator.mediaDevices.getUserMedia({audio:true});if(turn!==dialogRevision||stopped){stream.getTracks().forEach(t=>t.stop());return;}
        const supported=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(k=>MediaRecorder.isTypeSupported(k));
        if(!supported){stream.getTracks().forEach(t=>t.stop());error('此浏览器不支持当前可保存的语音格式。');return;}
        recorder=new MediaRecorder(stream,{mimeType:supported});const parts=[];captured=undefined;send.disabled=true;
        recorder.ondataavailable=e=>{if(e.data.size)parts.push(e.data);};
        recorder.onstop=()=>{clearTimeout(timeout);stream?.getTracks().forEach(t=>t.stop());if(turn!==dialogRevision||stopped)return;
          captured=new Blob(parts,{type:supported.split(';')[0]});if(!captured.size){error('没有录到声音，请重录。');control.textContent='重录';return;}
          if(preview)URL.revokeObjectURL(preview);preview=URL.createObjectURL(captured);player.src=preview;player.hidden=false;
          control.textContent='重录';status.textContent='可先试听，再决定是否发送。';send.disabled=false;};
        recorder.start();control.textContent='停止录音';status.textContent='录音中…';timeout=setTimeout(()=>{if(recorder.state==='recording')recorder.stop();},120000);
      }catch{stream?.getTracks().forEach(t=>t.stop());if(turn===dialogRevision)error('无法开始录音，请检查麦克风权限和设备。');}finally{starting=false;}
    });
    const player=h('audio');player.controls=true;player.hidden=true;let uploading=false;
    const send=button('发送语音',async()=>{if(!captured||uploading)return;const turn=dialogRevision;uploading=true;
      try{const asset=await upload(captured,captured.type,'/ui/v2/chat/asset');if(turn===dialogRevision)await run(recordInput('voice',id,'语音',{targetId:asset}),uid=>{close();openRoom(id,uid);});}
      catch(e){if(turn===dialogRevision)authError(e,'语音上传失败。');}finally{uploading=false;}},'chat-button chat-primary');send.disabled=true;
    sheet('语音',status,player,row(control,send));cleanup=()=>{stopped=true;clearTimeout(timeout);if(recorder?.state==='recording')recorder.stop();stream?.getTracks().forEach(t=>t.stop());if(preview)URL.revokeObjectURL(preview);};
  }
  function recordTool(kind,id,source){
    const opt=setting(id), titleInput=input(kind==='intent'?source?.text?.trim().slice(0,80)??'':kind==='quote'?source?.text??'':'',kind==='quote'||kind==='reminder'?'textarea':'text',
      {maxLength:kind==='intent'?80:kind==='quote'?4000:kind==='reminder'?1200:100,required:true});
    const detail=input('','text',{maxLength:600}), comment=input('','textarea',{maxLength:1200}), drawer=pick([['u','不归抽屉'],...drawers().filter(([key])=>key!=='u')],opt.drawerId||'u');
    const object=pick([['','新建同名或新物品'],...state().objects.map(o=>[o.id,`${o.title} · ${o.id.slice(-4)}`])],source?.fact?.objectId??'');
    const position=p(''), showPosition=()=>{const last=state().objects.find(o=>o.id===object.value);position.textContent=last?.history[0]?`上次：${last.history[0].detail}`:'';
      titleInput.disabled=!!last;if(last)titleInput.value=last.title;};
    if(kind==='thing'){detail.required=true;showPosition();object.addEventListener('change',showPosition);}
    if(kind==='reminder')titleInput.value=source?.text?.slice(0,1200)??'';
    const dt=new Date(Date.now()+3600000), local=new Date(dt.getTime()-dt.getTimezoneOffset()*60000).toISOString().slice(0,16);
    const due=input(local,'datetime-local',{required:true});
    const labels={intent:'事项名称',place:'地点名称',thing:'物品名称',reminder:'到时提醒我什么？',quote:'摘录正文'};
    const controls=[source?p('原始消息：'+source.text.slice(0,150)):null,kind==='thing'?field('已有物品或新建',object):null,field(labels[kind],titleInput)];
    if(kind==='intent')controls.push(field('放入抽屉（选填）',drawer),p('保留来源。也可以先不归入抽屉。'));
    if(kind==='quote')controls.push(field('出处（作者 / 书名 / 链接）',detail),field('我的批注（选填）',comment));
    if(kind==='place')controls.push(field('地址或备注（可手填）',detail),button('使用当前位置',()=>{
      if(!navigator.geolocation){error('本浏览器不支持定位。你仍可以手填。');return;}
      const turn=dialogRevision;error('');navigator.geolocation.getCurrentPosition(pos=>{if(turn===dialogRevision)detail.value=`${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;},()=>{if(turn===dialogRevision)error('未取得定位，请检查授权或手填。');},{timeout:10000});
    }));
    if(kind==='thing')controls.push(position,field('现在放在哪里？',detail));
    if(kind==='reminder')controls.push(field('提醒时间',due),p('到时在本聊天送达；正式预约来信请从收件箱写。'));
    sheet(tools[kind][0],form(controls,()=>run(recordInput(kind,id,titleInput.value,{targetId:source?.id,drawerId:kind==='intent'?drawer.value:'',
      detail:detail.value,comment:comment.value,objectId:kind==='thing'?object.value:'',dueAt:kind==='reminder'?new Date(due.value).getTime():0}),uid=>{close();openRoom(id,uid);}),kind==='reminder'?'预约提醒':'保存记录'),
      kind==='intent'&&source?.canLinkTask?button('不新建，关联已有想做',()=>linkTask(source)):null);
  }
  function linkTask(source){
    if(!visibleNote(source.id)?.canLinkTask){close();showNotice('这条消息已不可关联。',true);return;}
    const query=input('','search',{placeholder:'按名称或抽屉查找',maxLength:100});
    const targets=pick([['','选择事项或目标']],'');targets.required=true;
    const status=p('');status.setAttribute('role','status');
    function filter(){
      const previous=targets.value, term=query.value.trim().toLowerCase();
      const entries=book().tasks.slice().sort((a,b)=>Number(a.done)-Number(b.done)||(b.updatedAt??b.createdAt??0)-(a.updatedAt??a.createdAt??0)).flatMap(t=>{
        const drawer=t.drawerId==='u'?'未归类':book().drawers.find(d=>d.id===t.drawerId)?.title??'未归类';
        const label=`${t.title} · ${t.kind==='goal'?'目标':'事项'} · ${drawer} · ${taskState(t)}`;
        const linked=book().chatTaskLinks?.some(l=>l.sourceId===source.id&&l.taskId===t.id);
        return label.toLowerCase().includes(term)?[[t.id,label+(linked?' · 已关联':'')]]:[];
      });
      targets.replaceChildren(...pick([['','选择事项或目标'],...entries],previous).options);targets.value=entries.some(([id])=>id===previous)?previous:'';
      status.textContent=entries.length?'':book().tasks.length?'没有符合条件的事项。':'「想做」里还没有可关联的事项或目标。';
      targets.disabled=!entries.length;targets.closest('form').querySelector('[type=submit]').disabled=!entries.length;
    }
    sheet('关联已有想做',p('原始消息：'+source.text.slice(0,150)),p('只建立关联，不新建事项，也不会改变其归属或进度。'),
      form([field('查找事项',query),field('选择事项或目标',targets),status],()=>run({op:'link_chat_task',roomId:source.roomId,targetId:source.id,taskId:targets.value},id=>{
        const card=visibleNote(id);close();if(card)openRoom(card.roomId,id);else showNotice('已关联，聊天卡不可见；可在事项旅程中查看。');
      }),'关联事项'),button('取消',()=>popPanel(close)));
    query.addEventListener('input',filter);filter();
  }
  function unlinkTask(id){
    confirmSheet('解除想做关联','原始消息、想做事项和时迹都会保留。这张卡不再操作该事项。',{op:'unlink_chat_task',targetId:id},()=>{close();showNotice('已解除想做关联。');});
  }
  function toggleTaskDone(task,onDone){
    if(!task.done&&book().session?.taskId===task.id){
      const text='这件事项还有计时，请收工后再标为完成。';
      if(modal.open)error(text);else showNotice(text);
      return;
    }
    void run({op:'set_task_done',targetId:task.id,done:!task.done},onDone);
  }
  function startFromChat(fields){
    const active=book().session, done=()=>focusChatTimer(fields.roomId);
    if(!active){void run({op:'start_session',...fields},done);return;}
    const same=fields.taskId?active.taskId===fields.taskId:!!fields.habitId&&active.habitId===fields.habitId;
    if(!same){showNotice('还有一次计时，收工后才能开始新的。');done();}
    else if(active.running)done();
    else void run({op:'resume_session',sessionId:active.id},done);
  }
  function startTaskFromChat(card){
    const task=liveTask(card.id);if(task)startFromChat({roomId:card.roomId,taskId:task.id,sourceId:card.id});
  }
  function timer(id,inChat=false){
    const active=book().session,c=setting(id);
    if(active){sheet('已有活动计时',p(`${active.taskTitle||'无名计时'} · ${active.running?'计时中':'已暂停'}`),inChat?button('在聊天中查看计时',()=>{close();focusChatTimer(id);}):null,button('打开此刻',()=>{close();openClock();}),button('定位来源聊天',()=>{close();openRoom(active.roomId);}));return;}
    const mode=pick([['up','正计时'],['down','倒计时']],c.timerMinutes?'down':'up'), name=input(c.timerTitle,'text',{maxLength:80}), minutes=input(c.timerMinutes||25,'number',{min:1,max:MAX_COUNTDOWN_MINUTES,step:1,required:true});
    const minuteField=field('倒计时分钟',minutes), drawer=pick(drawers(),c.timerDrawerId||c.drawerId||'u');const sync=()=>{minuteField.hidden=mode.value==='up';minutes.disabled=mode.value==='up';};mode.addEventListener('change',sync);sync();
    sheet('开始计时',form([field('计时方式',mode),field('名称（可空）',name),field('归入抽屉（选填）',drawer),minuteField,p('全局只保留一个活动计时。暂停不会计入时长。')],()=>run({op:'start_session',roomId:id,title:name.value,drawerId:drawer.value,countdownMs:mode.value==='up'?0:Number(minutes.value)*60000},()=>{close();if(inChat)focusChatTimer(id);else openClock();}),'开始计时'));
  }
  async function finish(text=''){
    const active=book().session;if(!active)return;
    let proceed=!active.running;
    if(active.running)await command({op:'pause_session',sessionId:active.id},()=>{proceed=true;});
    const frozen=book()?.session;if(!proceed||frozen?.id!==active.id||frozen.running)return;
    const seconds=Math.floor(frozen.elapsedMs/1000), long=seconds>=28800;
    const patch=input(seconds,'number',{min:0,max:seconds,required:true,step:1}), bookmark=input(text,'textarea',{maxLength:600,rows:3});
    const details=h('details');details.open=long;details.append(h('summary','修正实际时长（秒）'),field('确认的秒数',patch));
    const submit=confirmed=>run({op:'finish_session',sessionId:active.id,text:bookmark.value,...(confirmed?{correctedMs:Number(patch.value)*1000}:{})},id=>{
      const item=book().notes.find(n=>n.kind==='trace'&&n.ref===id);close();if(item)openRoom(item.roomId,item.id);
    });
    sheet('收工',h('strong',`${active.taskTitle||'无名计时'} · ${fmtSeconds(frozen.elapsedMs)}`),long?p('时长较长，请核对。未确认的时迹不会计入统计。'):null,
      form([details,field('上次做到这里（选填）',bookmark)],()=>submit(true),'保存时迹'),row(button('先不收工（保持暂停）',close),long?button('时长暂不确认',()=>void submit(false)):null,button('丢弃本次计时',child(()=>confirmSheet('丢弃本次计时？','不会生成时迹、更新断点或写入统计。',{op:'discard_session',sessionId:active.id,done:true})))));
  }
  function trace(id,n){
    const t=book().traces.find(x=>x.id===id);if(!t){sheet('时迹详情',p('原始时迹已不存在。'));return;}
    const origin=book().notes.find(m=>m.kind==='trace'&&m.ref===id);const seconds=input(Math.floor(t.rawMs/1000),'number',{step:1,min:0,max:Math.floor(t.rawMs/1000),required:true});
    sheet('时迹 · '+(t.confirmed?'已确认':'待核对'),h('strong',t.title),p(`原始时长 ${fmtSeconds(t.rawMs)} · ${fmt(t.at)}`),
      p(t.confirmed?`已计入 ${fmtSeconds(t.elapsedMs)} · ${book().drawers.find(d=>d.id===t.drawerId)?.title??'未分类'}`:'暂不计入统计。确认后保留原始时长。'),
      t.bookmark?h('div',t.bookmark,'chat-detail-text'):null,!t.confirmed?form([field('确认有效秒数',seconds)],()=>run({op:'confirm_trace',targetId:id,correctedMs:Number(seconds.value)*1000},()=>trace(id,n)),'确认有效时长'):null,
      origin?button('定位来源聊天',()=>{close();openRoom(origin.roomId,origin.id);}):null,n?button('消息操作',()=>{if(parents.at(-1)?.name==='消息操作')popPanel();else child(()=>messageMenu(n))();}):null);
  }
  function toolsSheet(id){
    const list=id==='files'?['photo','camera','file']:Object.keys(tools).filter(k=>k!=='voice'&&toolAvailable(k));
    const grid=h('div',undefined,'chat-tool-grid');for(const k of list){const [name,symbol]=tools[k],b=button('',k==='diary'||k==='future'?()=>tool(k,id):child(()=>tool(k,id)),'chat-tool');b.append(h('b',symbol),h('span',name));grid.append(b);}
    if(id!=='files'){const obs=button('',()=>{close();openObservation(id);},'chat-tool');obs.append(h('b','◇'),h('span','生活观察'));grid.append(obs);const custom=button('',child(()=>configure(id,'shortcuts')),'chat-tool');custom.append(h('b','⚙'),h('span','自定义'));grid.append(custom);}
    sheet(id==='files'?'发送到文件助手':'聊天工具',grid);
  }
  function tool(key,id,source){
    if(!toolAvailable(key))return;
    if(key==='diary'||key==='future'){mailFromPanel(key==='future'?'future':'daily',source?{fromChatText:source.text}:{},'chat');return;}
    if(key==='photo'||key==='camera')return photo(id,key);
    if(key==='voice')return voice(id);
    if(key==='file')return file(id);
    if(key==='timer')return timer(id,true);
    if(key==='count')return count(id);
    return recordTool(key,id,source);
  }
  function quick(key,id){const c=setting(id);if(key==='count'&&activeCounters().some(x=>x.id===c.counterId&&['named','unique'].includes(x.futureMode)))return count(id);if(key==='count'&&activeCounters().some(x=>x.id===c.counterId)){void run({op:'add_count_event',roomId:id,targetId:c.counterId,capacity:c.countDelta},uid=>{openRoom(id,uid);quickFeedback(uid,c.countDelta);});return;}
    if(key==='timer'&&!book().session&&(c.timerTitle||c.timerMinutes)){startFromChat({roomId:id,title:c.timerTitle,drawerId:c.timerDrawerId||c.drawerId||'u',countdownMs:c.timerMinutes*60000});return;}
    tool(key,id);
  }
  function renderMessage(n){
    const box=h('div',undefined,'chat-msg-content');const incoming=['proactive','chat_rule','want_reminder','future_invite'].includes(n.kind), fact=n.fact;
    const bubble=h('div',undefined,'bubble');const optionalMedia=media(n);
    if(n.replyText){bubble.append(button('引用 · '+n.replyText,()=>{const src=note(n.replyTo);if(src)openRoom(src.roomId,src.id);else showNotice('原消息已移除，引用快照仍在。');},'chat-quote'));}
    if(n.kind==='future_invite'&&n.future){
      const card=h('div',undefined,'chat-want-card');card.append(h('small','生活观察邀请'),h('p',n.text),button(n.future.kind==='repeat'?'重新回答':'记一次',()=>openObservation(n.roomId,n),'chat-inline'));bubble.append(card);
    }else if(n.want){
      const w=n.want, reminder=n.kind==='want_reminder', habit=book().want?.habits.find(h=>h.id===w.habitId), today=n.day===book().today;
      const snap=book().want?.facts.find(f=>f.id===w.factId);
      const card=h('div',undefined,'chat-want-card');card.append(h('small',`${w.kind} · ${reminder?'想做提醒':'真实记录'}`),h('strong',w.title));
      if(reminder){card.append(h('p',n.text));if(w.why)card.append(h('p',w.why));
        if(w.target!==undefined){card.append(h('small',`发送时：${w.value} / ${w.target} ${w.unit}`));
          if(today&&habit&&!habit.archived){const c=habit.condition;card.append(h('strong',`当前：${habit.value} / ${c.target} ${c.unit}`));
            const active=book().session?.habitId===habit.id?book().session:null;
            card.append(button(c.mode==='time'?(active?(active.running?'查看计时':'继续计时'):'开始计时'):c.mode==='check'?'记录完成':`+${c.step} ${c.unit}`,
              ()=>c.mode==='time'?startFromChat({roomId:n.roomId,habitId:habit.id,sourceId:n.id}):recordWant(habit.id,n.id,n.roomId),'chat-inline'));}
          else card.append(h('small',habit?.archived?'习惯已暂停':'历史快照'));
        }
        card.append(button('引用回复',()=>{replies.set(n.roomId,n);updateComposer(n.roomId);focusMessage();},'chat-inline'));
      }else if(snap){card.append(h('p',snap.voided?'这次记录已撤销':`+${snap.amount} ${snap.unit}`));
        if(!snap.voided)card.append(button('撤销这次',()=>void run({op:'undo_want_fact',targetId:snap.id}),'chat-inline'));}
      card.append(button('查看详情',()=>showWant(w.objectId),'chat-inline'));bubble.append(card);
    }
    else if(n.kind==='intent'){
      const task=liveTask(n.id), active=task&&book().session?.taskId===task.id?book().session:null;
      const archived=task&&book().drawers.some(d=>d.id===task.drawerId&&d.archived);
      const card=h('div',undefined,'chat-want-card');
      card.append(h('small',task?`想做 · ${task.kind==='goal'?'目标':'事项'} · ${taskState(task)}${archived?' · 抽屉已归档':''}`:'想做 · 历史卡片','chat-kind'),
        button(task?.title??n.text,()=>details(n),'chat-bubble-action'));
      if(task?.bookmark)card.append(h('small','上次做到这里：'+task.bookmark,'chat-bubble-detail'));
      if(task&&(active||!task.done&&!archived&&n.roomId!=='files'&&!setting(n.roomId)?.hidden)){
        const label=active?(active.running?'查看计时':'继续计时'):(task.bookmark?'续上':'开始计时');
        card.append(button(label,()=>startTaskFromChat(n),'chat-inline'));
      }
      if(task)card.append(button(task.done?'✓ 已完成 · 恢复待做':'待做 · 标为完成',()=>toggleTaskDone(task),'chat-inline'));
      else if(fact&&!fact.taskId)card.append(h('small','已解除关联','chat-mark'));
      bubble.append(card);
    }
    else if(n.kind==='text'||incoming){bubble.append(h('span',n.text));if(n.sourceTrace)bubble.append(button('核对时迹',()=>trace(n.sourceTrace),'chat-inline'));}
    else if(optionalMedia&&n.kind==='voice')bubble.append(optionalMedia);
    else{
      const summary=button(optionalMedia?'':n.text,()=>details(n),'chat-bubble-action');if(optionalMedia)summary.append(optionalMedia);
      else summary.prepend(h('small',kinds[n.kind]??'记录','chat-kind'));
      if(fact?.detail&&['thing','place','quote'].includes(n.kind))summary.append(h('small',fact.detail.slice(0,90),'chat-bubble-detail'));
      bubble.append(summary);
    }
    const menu=button('···',()=>messageMenu(n),'chat-more');menu.setAttribute('aria-label',`消息操作：${n.text.slice(0,32)}`);
    if(n.kind==='count'&&fact?.voided)bubble.append(h('small','计数已撤销','chat-mark'));
    if(n.kind==='thing'&&fact?.objectId){const o=state().objects.find(o=>o.id===fact.objectId);if(o?.history[0])bubble.append(button('当前位置：'+o.history[0].detail,child(()=>objectHistory(o.id)),'chat-inline'));}
    if(n.kind==='quote'&&fact?.comment)bubble.append(h('small','批注：'+fact.comment,'chat-mark'));
    if(n.mailMarked){const badge=h('small','✓ 日记素材','chat-mark');bubble.append(badge);}
    const portrait=incoming?roomAvatar(setting(n.roomId),room(n.roomId)??{art:'life'},'chat-msg-avatar'):h('span','我','chat-msg-avatar chat-self');
    portrait.setAttribute('aria-hidden','true');box.append(portrait,bubble,menu);bindHold(bubble,()=>messageMenu(n));return box;
  }
  function browse(id){const day=input('','date'), type=pick([['','全部'],...Object.entries(kinds).filter(([k])=>!['text','proactive','chat_rule'].includes(k))],'');
    const list=block();const draw=()=>{const matches=book().notes.filter(n=>n.roomId===id&&!['text','proactive','chat_rule'].includes(n.kind)&&(!type.value||type.value===n.kind)&&(!day.value||day.value===n.day)).reverse();
      list.replaceChildren(...(matches.length?matches.map(n=>button(`${fmt(n.at)} · ${kinds[n.kind]} · ${n.text}`,()=>{close();openRoom(id,n.id);})): [p('没有符合的媒体或记录。')]));};
    day.addEventListener('change',draw);type.addEventListener('change',draw);draw();sheet('图片、文件与记录',row(field('记录类型',type),field('日期',day)),list,button('返回聊天设置',()=>popPanel(()=>roomMenu(id))));}
  function search(roomId=''){
    if(searchState.roomId!==roomId)searchState={roomId,q:'',type:'',day:''};
    const q=input(searchState.q,'search',{maxLength:200,placeholder:'搜消息、收藏、物品…'}),
      kindsList=[['','全部'],['room','聊天'],['message','消息'],['media','媒体文件'],['favorite','收藏'],['fact','结构化记录'],['counter','计数器'],['object','物品']],
      type=pick(kindsList,searchState.type), day=input(searchState.day,'date'), results=block();
    let timer, sequence=0;
    function choose(m){const src=note(m.id), visited=()=>{searchBack=true;searchParents=parents.slice();close();};
      if(m.group==='room'||src&&m.group!=='favorite'){visited();openRoom(m.roomId,m.group==='room'?undefined:m.id);return;}
      if(m.group==='counter'){child(()=>counterEdit(state().counters.find(c=>c.id===m.id),'',true))();return;}
      if(m.group==='object'){child(()=>objectHistory(m.id))();return;}
      if(m.group==='favorite'){const a=state().favorites.find(x=>x.id===m.id);if(a)child(()=>favoriteDetail(a))();return;}
      const f=state().facts.find(x=>x.id===m.id);if(f)child(()=>details({kind:f.kind,text:f.title,at:f.at,fact:f,roomId:f.roomId}))();
    }
    async function draw(){
      const turn=dialogRevision, seq=++sequence;searchState={roomId,q:q.value,type:type.value,day:day.value};
      if(!q.value.trim()){results.replaceChildren(p('输入关键词开始查找。'));return;}
      try{const params=new URLSearchParams({q:q.value,room:roomId,type:type.value,day:day.value});const {payload}=await request('/ui/v2/chat/search?'+params);
        if(turn!==dialogRevision||seq!==sequence)return;
        results.replaceChildren(p(payload.total?`找到 ${payload.total} 项${payload.total>100?'（显示最近 100 项）':''}`:'没有找到相关记录。'),...payload.matches.map(m=>{
          const el=button(m.text.slice(0,180),()=>choose(m),'chat-search-result');el.append(h('small',[kindsList.find(([k])=>k===m.group)?.[1],room(m.roomId)?.title,m.at?fmt(m.at):'',m.detail].filter(Boolean).join(' · ')));return el;
        }));}catch(e){if(turn===dialogRevision&&seq===sequence)authError(e,'暂时无法搜索。');}
    }
    const update=()=>{clearTimeout(timer);timer=setTimeout(draw,180);};q.addEventListener('input',update);day.addEventListener('change',draw);type.addEventListener('change',draw);
    const searchForm=form([field('关键词',q),row(field('类型',type),field('日期',day),button('清除日期',()=>{day.value='';void draw();}))],draw,'搜索');
    sheet(roomId?`搜索 · ${room(roomId)?.title??'当前会话'}`:'搜索手帐',searchForm,results);
    function activate(){resume=activate;cleanup=()=>clearTimeout(timer);void draw();}
    activate();
  }
  function updateComposer(id){const c=setting(id);if(!c)return;
    const reply=replies.get(id), quote=document.getElementById('chat-reply-state');quote.hidden=!reply;
    quote.replaceChildren(...(reply?[h('span','引用 · '+reply.text),button('取消引用',()=>{replies.delete(id);updateComposer(id);focusMessage();})]:[]));
    const shortcuts=document.getElementById('chat-shortcuts');shortcuts.replaceChildren(...(id==='files'?[]:c.shortcuts.filter(k=>tools[k]&&toolAvailable(k)).map(k=>button(
      k==='count'&&c.counterId?`${state().counters.find(x=>x.id===c.counterId)?.title??'计数'} ${signed(c.countDelta)}`:k==='timer'&&c.timerTitle?`开始${c.timerTitle}`:tools[k][0],()=>quick(k,id)))));
    shortcuts.hidden=!shortcuts.children.length;document.getElementById('chat-voice').hidden=phone()||id==='files';
    document.getElementById('files-strip').hidden=id!=='files';
    document.getElementById('chat-search-return').hidden=!searchBack;
  }
  function backFromChat(){if(searchBack){searchBack=false;parents=searchParents;searchParents=[];if(!searchState.roomId)home();search(searchState.roomId);return true;}return false;}
  function resetPrivate(){lastRules=undefined;replies.clear();searchState={roomId:'',q:'',type:'',day:''};searchBack=false;searchParents=[];close();}
  const replyTo=id=>replies.get(id)?.id;
  const clearReply=id=>{replies.delete(id);updateComposer(id);};
  document.getElementById('chat-settings-button').addEventListener('click',()=>roomMenu(getRoom()));
  document.getElementById('chat-tool-button').addEventListener('click',()=>toolsSheet(getRoom()));
  document.getElementById('chat-voice').addEventListener('click',()=>tool('voice',getRoom()));
  document.getElementById('chat-search-return').addEventListener('click',backFromChat);
  document.getElementById('chat-files-manage').addEventListener('click',files);
  return {hub,create,search,roomMenu,observe,resetPrivate,renderMessage,updateComposer,replyTo,clearReply,backFromChat,finish,trace,timer,settings,favorites};
}
