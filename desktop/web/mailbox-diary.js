import { isLifeV02 } from './workspace.js';
import { active, button, card, check, clone, control, details, empty, errText, h, hasContent, link, mark, minText, para, photo, mailHero, printed, row, select, small, stack, summary } from './mailbox-common.js';

const families=[['简单记录','free','three','fragment','chron'],['认识自己','classic','mood','review','thanks'],['其他表达方式','photo','scrap','letter','observe'],['自定义','custom']];
const themes=[['event','经历'],['people','人物'],['mood','感受'],['thought','想法'],['future','打算'],['sensory','感官'],['free','自由']];
const moodNames=['很差','不太好','一般','不错','很好'];
const uid=()=>globalThis.crypto?.randomUUID?.()??`b${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
const assetUpload=async (request,file)=> (await request('/ui/v2/mail/image',{method:'POST',headers:{'Content-Type':file.type},body:file})).payload.id;
const symbol=s=>({text:'文',photo:'图',trace:'时',count:'数'})[s.kind]??'·';
const usableRooms=n=>n()?.rooms?.filter(r=>!['daily','files'].includes(r.id))??[];
export function roomChoices(notebook,values,update) {
  return stack(usableRooms(notebook).map(r=>check(r.title,!values.includes(r.id),v=>update(r.id,v))));
}
export function patchRoom(p,key,id,allowed) {
  p[key]=allowed?p[key].filter(x=>x!==id):[...new Set([...p[key],id])];
}
function openDetails(ctx,key,label,body){
  ctx.expanded??=new Set();
  const el=details(label,body);el.open=ctx.expanded.has(key);
  el.querySelector('summary').addEventListener('click',()=>{if(el.open)ctx.expanded.delete(key);else ctx.expanded.add(key);});
  return el;
}
function groups(view,items=view.sources) {
  const grouped=new Map();
  for (const s of items) {
    const key=s.group?JSON.stringify([s.kind,s.roomId,s.group]):s.id;
    if (!grouped.has(key)) grouped.set(key,[]);
    grouped.get(key).push(s);
  }
  const priority=a=>a.some(s=>view.marked.includes(s.id));
  return [...grouped.values()].sort((a,b)=>Number(priority(b))-Number(priority(a))||a[0].at-b[0].at);
}
function groupText(items) {
  const s=items[0]; const value=items.reduce((n,x)=>n+x.value,0);
  return s.kind==='trace'?`已确认时迹 · ${minText(value)}`:s.kind==='count'?`共 ${value} ${s.unit}`:s.text;
}
function face(items,marked=false,limit=false) {
  const s=items[0]; const content=groupText(items);
  return stack(row(mark(symbol(s)),h('strong','',s.title||'照片'),marked?mark('已留作素材'):null),small(`${s.room}${items.length>1?` · ${items.length} 条`:''}`),
    s.assetId?photo(s.assetId,s.title):null,content&&content!==s.title?para(limit?content.slice(0,240):content):null);
}
export function diaryScreens(t) {
  const {ctx,state,page,nav,replace,back,run,render,draft,update,statusNodes,commit,flash,request,links,notebook}=t;
  const byDay=day=>state().pages.find(p=>p.day===day&&!p.specialty);
  const template=id=>state().templates.find(p=>p.id===id);
  const target=p=>({name:p.saved?'read-diary':'edit',id:p.id,day:p.day});
  const markSource=(id,done)=>run({op:'mark_diary_source',targetId:id,done});
  const source=id=>nav({name:'source',id});
  async function openDay(day, motion) {
    const existing=byDay(day);
    if (existing && (day!==state().today || existing.saved)) return nav(target(existing), motion);
    const origin=ctx();
    const out=await run({op:'open_diary',diaryDay:day},{redrawing:false});
    if (out?.id && t.isCurrent(origin)) nav({name:'edit',id:out.id,day}, motion);
  }
  function daily() {
    const v=state(), day=v.today, p=byDay(day);
    const recent=v.pages.filter(x=>!x.specialty&&x.day!==day&&(x.saved||hasContent(x.draft))).sort((a,b)=>b.day.localeCompare(a.day));
    const extras=v.pages.filter(x=>x.specialty&&(x.saved||hasContent(x.draft))).sort((a,b)=>b.day.localeCompare(a.day));
    const history=x=>link(printed(x.day)+(x.pending?' · 有新草稿':!x.saved?' · 草稿':''),summary(x.saved??x.draft),()=>nav(target(x)),'▤');
    const hero=mailHero('closed_lily',stack(small(printed(day)),h('h3','',p?.saved?'今天的日记':hasContent(p?.draft)?'继续写今天的信':p?.invited?'今天过得怎么样？':'今天的信纸'),
      para(p?.saved?summary(p.saved):`${groups(v,v.sources.filter(s=>s.day===day)).length} 组生活素材${p?.draft.extra?' · 还有一个额外话题':''}`),row(
        button(p?.saved?'查看今天的日记':p?.invited?'拆开今天的信':'写今天的日记',()=>void openDay(day,p?.invited&&!p.saved?'unseal':undefined),'mail-button primary'),
        p?.pending?button('继续未保存的修改',()=>nav({name:'edit',id:p.id,day})):null)));
    const todayPaper=p&&(p.saved||p.keepTemplate||hasContent(p.draft))?p.template:template(v.prefs.template);
    const formatActions=row(small(`信纸 · ${todayPaper?.name??''}`),button('更换格式',()=>nav({name:'templates'})),button('信箱设置',()=>nav({name:'daily-settings'})));
    formatActions.classList.add('mail-format-toolbar');
    if (isLifeV02()) hero.querySelector('.life-reference-envelope')?.classList.add('mail-organic-envelope');
    return stack(...(isLifeV02()?[hero,formatActions]:[formatActions,hero]),
      h('section','mail-stack',h('h3','','过去的日记'),recent.length?recent.slice(0,ctx().all?undefined:3).map(history):empty('还没有过去的日记'),
        recent.length>3?button(ctx().all?'收起':'查看全部',()=>{ctx().all=!ctx().all;render();}):null,
        control('按日期查找 / 补记',day,'date',value=>{if(value&&value<=day) void openDay(value);},{max:day})),
      h('section','mail-stack',row(h('h3','','专项日记'),button('＋ 写一篇专项日记',()=>nav({name:'special'}))),extras.map(x=>link(x.template.name,`${printed(x.day)} · ${x.pending?'有新草稿 · ':''}${summary(x.saved??x.draft)}`,()=>nav(target(x)),'▤'))));
  }
  function changeSection(id,fn,redraw=true) { update(d=>{const s=d.sections.find(s=>s.id===id);if(s)fn(s.blocks);},redraw); }
  function insert(id,after,block) {
    changeSection(id,blocks=>{const i=after?blocks.findIndex(b=>b.id===after)+1:0;blocks.splice(i,0,{id:uid(),...block});});
  }
  function upload(id,after) {
    const file=h('input','sr-only'); file.type='file'; file.accept='image/png,image/jpeg,image/webp';
    const label=h('label','mail-upload','图片',file);
    file.addEventListener('change',async()=>{
      const f=file.files[0]; if(!f) return;
      const ref=ctx();
      if(f.size>6*1024*1024){flash('单张图片不能超过 6 MiB。',true);return;}
      try { const assetId=await assetUpload(request,f); if(ctx()===ref&&page()) insert(id,after,{kind:'image',assetId,name:f.name.slice(0,160),caption:''}); }
      catch(e){flash(errText(e.message),true);}
    });
    return label;
  }
  function insertAt(section,after,label='＋ 插入') {
    return details(label,row(button('文字',()=>insert(section,after,{kind:'text',text:''})),button('素材',()=>openPicker(section,after)),upload(section,after)));
  }
  function openPicker(section,after,id=page()?.id,day=page()?.day) { nav({name:'materials',id,day,section,after,picked:[]}); }
  function blockNode(s,b,i,read=false) {
    const alter=(field,value)=>changeSection(s.id,bs=>{const x=bs.find(x=>x.id===b.id);if(x)x[field]=value;},false);
    const movement=direction=>changeSection(s.id,bs=>{const at=bs.findIndex(x=>x.id===b.id), to=at+direction;if(to>=0&&to<bs.length)bs.splice(to,0,bs.splice(at,1)[0]);});
    const from=b.sources??(b.sourceIds??[]).map(id=>state().sources.find(x=>x.id===id)).filter(Boolean);
    let body;
    if(b.kind==='text') body=read?para(b.text||''):control(s.title?`${s.title} · 文字`:'文字',b.text,'multiline',v=>alter('text',v),{rows:2,maxLength:12000});
    if(b.kind==='image') body=card(photo(b.assetId,b.name),read?(b.caption?para(b.caption):null):control('配文',b.caption,'multiline',v=>alter('caption',v),{rows:1,maxLength:4000}));
    if(b.kind==='ref') body=card(from.length?face(from):small('素材快照正在保存'),row((b.sourceIds??[]).length===1?button('查看来源',()=>source(b.sourceIds[0])):details('查看各条来源',(b.sourceIds??[]).map((id,j)=>button(`${j+1}. ${from[j]?.title||'原始记录'}`,()=>source(id))))),
      read&&(b.sourceIds??[]).some(id=>!notebook()?.notes.some(n=>n.id===id))?small('部分原记录已不可用 · 保留引用快照'):null,read?(b.caption?para(b.caption):null):control('批注',b.caption,'multiline',v=>alter('caption',v),{rows:1,maxLength:4000}));
    return read?body:h('div','mail-block',body,details('编辑此块',row(button('上移',()=>movement(-1)),button('下移',()=>movement(1)),button('移除此块',()=>{if(b.kind==='text'&&!b.text?.trim()||confirm('从这张信纸移除内容块？不会删除原始记录。'))changeSection(s.id,bs=>bs.splice(bs.findIndex(x=>x.id===b.id),1));}))),insertAt(s.id,b.id));
  }
  function sectionNode(s,p,read=false) {
    const visible=read?s.blocks.filter(b=>b.kind!=='text'||b.text?.trim()):s.blocks;
    if(read&&!visible.length) return null;
    const nonText=['photo','scrap'].includes(p.template.kind)&&s.id==='body';
    const initial=!read&&!visible.length&&!nonText?control(s.title?`${s.title} · 文字`:'开始书写','','multiline',value=>changeSection(s.id,bs=>{if(bs[0]?.kind==='text')bs[0].text=value;else bs.unshift({id:uid(),kind:'text',text:value});},false),{rows:2,maxLength:12000}):null;
    return h('section','mail-section',s.title?h('h4','',s.title):null,visible.map((b,i)=>blockNode(s,b,i,read)),initial,
      !read?insertAt(s.id,null,!visible.length&&nonText?(p.template.kind==='photo'?'＋ 添加照片 / 文字':'＋ 添加剪贴 / 批注'):'＋ 在栏首插入'):null);
  }
  function extra(topic,read) {
    if(!topic.extra||(read&&!topic.extraAnswer.trim())) return null;
    const swap=next=>{
      if(topic.extraAnswer.trim()&&!confirm('把原问题和已有回答保留在正文，再继续？'))return;
      update(d=>{
        if(d.extraAnswer.trim())d.sections[0].blocks.push({id:uid(),kind:'text',text:`${d.extra.question}\n${d.extraAnswer}`});
        d.extra=next;d.extraAnswer='';
      });
    };
    return card(mark(`额外话题 · ${topic.extra.theme}`),read?para(topic.extra.question):null,read?para(topic.extraAnswer):control(topic.extra.question,topic.extraAnswer,'multiline',v=>update(d=>{d.extraAnswer=v;},false),{rows:2,maxLength:4000}),
      !read?row(button('换一个话题',()=>{const pool=state().extraTopics;swap(pool[(topic.extra.index+1)%pool.length]);}),button('略过',()=>swap(undefined))):null);
  }
  const paperPlant=kind=>['fields','free','letter','mood'].includes(kind)?document.getElementById('mail-paper-plant-template').content.cloneNode(true):null;
  function paper(p,content,read) {
    const kind=p.template.kind;
    const addFragment=()=>update(d=>{if(d.sections.length>=24)return;const n=d.sections.length+1;d.sections.push({id:`fragment_${n}`,title:`片段 ${n}`,blocks:[]});});
    const date = p.day.slice(5).replace('-', ' / ');
    const masthead = isLifeV02() ? h('header','mail-paper-masthead',
      paperPlant(kind),
      h('div','eyebrow','THIS LIFE / DAILY NOTE'),h('div','mail-paper-day',date),small(printed(p.day)),mark(p.template.name))
      : row(mark(p.template.name),small(printed(p.day)));
    return h('article',`mail-paper paper-${kind}`,masthead,
      kind==='letter'?(read?(content.recipient?para(`写给：${content.recipient}`):null):stack(control('写给谁',content.recipient,'text',v=>update(d=>{d.recipient=v;},false),{maxLength:100}),small('这是一篇私人日记，不会真的寄出。'))):null,
      kind==='mood'?(read?(content.mood?mark(moodNames[content.mood-1]):null):row(moodNames.map((name,i)=>active(name,content.mood===i+1,()=>update(d=>{d.mood=d.mood===i+1?0:i+1;}))))):null,
      content.sections.map(s=>sectionNode(s,p,read)),!read&&kind==='fragment'?button('＋ 加一个片段',addFragment):null,extra(content,read));
  }
  function editor() {
    const p=page(),d=draft(); if(!p||!d)return empty('这张信纸已不在。');
    const v=state();const first=d.value.sections[0];
    return stack(row(button(p.day===v.today?'今日底稿':'当天底稿',()=>nav({name:'draft',id:p.id,day:p.day})),button('＋ 从素材挑选',()=>openPicker(first.id,first.blocks.at(-1)?.id)),p.saved?button('查看已保存版本',()=>replace(target(p))):null),
      statusNodes(),paper(p,d.value,false),row(button('保存日记',()=>void commit(undefined,true),'mail-button primary'),button(p.saved?'放弃未保存的修改':'丢弃草稿',async()=>{
        if(!confirm(p.saved?'放弃这次修改，保留已保存版本？':'丢弃这张未保存的草稿？'))return;
        const out=await run({op:'discard_diary_draft',targetId:p.id,expectedDiaryRevision:p.revision},{redrawing:false});
        if(out?.id){t.discardLocal();if(p.saved)replace(target(p));else back();}
      })));
  }
  function readDiary() {
    const p=page(); if(!p?.saved)return empty('还没有已保存的版本。');
    return stack(p.pending?card(small('另一份未保存的修改不显示在这里。'),button('继续未保存的修改',()=>replace({...target(p),name:'edit'}))):null,
      paper(p,p.saved,true),row(button('继续编辑',()=>replace({...target(p),name:'edit'})),button('查看当天底稿',()=>nav({name:'draft',id:p.id,day:p.day,read:true}))));
  }
  function receipt(s) {
    return card(face([s],state().marked.includes(s.id)),row(button('查看来源',()=>source(s.id))));
  }
  function picker() {
    const c=ctx(), v=state(); if(!t.isDayReady())return empty('正在读取这一天的素材…');
    const chosen=c.picked;
    const toggle=ids=>{const all=ids.every(id=>chosen.includes(id));for(const id of ids){const i=chosen.indexOf(id);if(all&&i>=0)chosen.splice(i,1);else if(!all&&i<0)chosen.push(id);}render();};
    const section=(draft()?.value??page()?.draft)?.sections.find(section=>section.id===c.section);
    const pickedPosition=c.after?(section?.blocks.findIndex(b=>b.id===c.after)??-1)+1:0;
    c.kind??='all';
    const batch=groups(v).filter(g=>c.kind==='all'||(c.kind==='marked'?g.some(s=>v.marked.includes(s.id)):g[0].kind===c.kind));
    return stack(small(`${printed(c.day)} · 插入到：${section?.title||'正文'} · ${pickedPosition?`第 ${pickedPosition} 块之后`:'栏首'}`),
      select('素材类型',c.kind,[['all','全部'],['marked','只看标记'],['text','文字'],['trace','时迹'],['count','计数'],['photo','照片']],x=>{c.kind=x;render();}),!v.prefs.material?empty('未启用日记素材。可在「来源授权」中打开。'):null,
      batch.length?batch.map(items=>card(face(items,items.some(s=>v.marked.includes(s.id)),true),
        row(active(items.length>1?'选整组':'选此条',items.every(s=>chosen.includes(s.id)),()=>toggle(items.map(s=>s.id))),items.length===1?button('查看来源',()=>source(items[0].id)):null),
        items.length>1?openDetails(c,items[0].id,'展开逐条选择',items.map(s=>row(small(`${new Date(s.at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})} · ${s.text}`),active('选此条',chosen.includes(s.id),()=>toggle([s.id])),button('来源',()=>source(s.id))))):null)):empty('这一天没有可用素材。'),
      row(button('取消',back),button(`插入素材（${chosen.length} 条）`,()=>{
        const sets=groups(v,v.sources.filter(s=>chosen.includes(s.id)));if(!sets.length)return;
        back();
        changeSection(c.section,bs=>{ const at=c.after?bs.findIndex(x=>x.id===c.after)+1:0;const refs=sets.flatMap(g=>Array.from({length:Math.ceil(g.length/40)},(_,i)=>g.slice(i*40,i*40+40)));bs.splice(at,0,...refs.map(sources=>({id:uid(),kind:'ref',sourceIds:sources.map(s=>s.id),sources,caption:''}))); });
      },'mail-button primary')));
  }
  function sourceDraft() {
    const v=state(),c=ctx(),p=page(); if(!t.isDayReady())return empty('正在读取这一天的底稿…');
    const date=c.day??v.today, batch=groups(v), mins=v.sources.filter(s=>s.kind==='trace').reduce((sum,s)=>sum+s.value,0);
    const content=draft()?.value??p?.draft;
    const pages=v.sources.filter(s=>s.kind==='count'&&s.unit==='页').reduce((total,s)=>total+s.value,0);
    const photos=v.sources.filter(s=>s.kind==='photo').length;
    const direct=async(items)=>{
      if(!p) {await openDay(date);return;}
      if(c.read) nav({...target(p),name:'edit'});else back();
      const sections=draft()?.value.sections; const first=sections?.find(s=>s.id===c.section)??sections?.[0];if(!first)return;
      for(let n=0;n<items.length;n+=40){const sources=items.slice(n,n+40);changeSection(first.id,bs=>bs.push({id:uid(),kind:'ref',sources,sourceIds:sources.map(s=>s.id),caption:''}));}
    };
    return stack(mailHero('letter_stack',stack(small(printed(date)),h('h3','','生活底稿'),para(`${batch.length} 组素材 · ${v.sources.filter(s=>v.marked.includes(s.id)).length} 条已标记 · ${minText(mins)}`)),'mineral','book'),
      row(mark(`时迹 · ${minText(mins)}`),mark(`阅读 · ${pages} 页`),mark(`照片 · ${photos} 张`)),
      row(button('来源授权',()=>nav({name:'auth',scope:'material'})),!c.read&&content?.sections.length>1?select('快速写入栏目',c.section??content.sections[0].id,content.sections.map(s=>[s.id,s.title||'正文']),id=>{c.section=id;}):null),
      h('h3','','按活动聚合'),batch.length?batch.map(items=>card(face(items,items.some(s=>v.marked.includes(s.id)),true),row(
        !c.read?button('＋ 写入日记',()=>void direct(items)):null,items.length===1?button('查看来源',()=>source(items[0].id)):null),items.length>1?details('展开明细',items.map(receipt)):null)):empty('这一天没有可用素材。'),
      h('h3','','原始时间线'),v.sources.map(s=>card(row(small(new Date(s.at).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})),mark(symbol(s)),h('strong','',s.title),s.room),row(button('查看来源',()=>source(s.id)),!c.read?button('＋ 写入日记',()=>void direct([s])):null))));
  }
  function sourcePage() {
    const c=ctx();
    if(!c.data&&!c.failure&&!c.loading){c.loading=true;void request(`/ui/v2/mail/source?id=${encodeURIComponent(c.id)}`).then(r=>{c.data=r.payload;c.text=r.payload.text;}).catch(e=>{c.failure=e.message;}).finally(()=>{c.loading=false;if(ctx()===c)render();});}
    const s=c.data,v=state();
    const marked=v.marked.includes(c.id), excluded=v.recallExcluded.includes(c.id);
    const remove=async(purge)=>{
      if(!confirm((purge?'永久清除此条原记录、相关日记引用和回忆来信？无法撤销。':'删除原记录？已写入日记和来信中的快照仍会保留。')+(s?.traceId?(purge?' 关联时迹也会清除。':' 独立的时迹仍可在「曾经」查看。'):'')))return;
      const out=await run({op:purge?'purge_mail_source':'remove_mail_source',targetId:c.id,...(purge?{done:true}:{})},{redrawing:false});
      if(out?.id){c.data=null;c.failure=purge?'PURGED':'NOT_FOUND';render();}
    };
    if(!s)return c.failure==='NOT_FOUND'?stack(empty('来源已经不可用。已有快照不受影响。'),button('永久清除相关快照',()=>void remove(true))):c.failure?empty(c.failure==='PURGED'?'来源及相关快照已清除。':errText(c.failure)):empty('正在查找原记录…');
    return stack(card(small(`${printed(s.day)} · ${s.room}`),face([s],marked)),row(button('跳到原聊天',()=>links.room(s.roomId,s.id)),s.traceId?button('打开原时迹',()=>links.trace(s.traceId)):null),
      row(s.day===v.today||marked?button(marked?'取消素材标记':'留作日记素材',()=>void markSource(s.id,!marked)):null,button(excluded?'允许用于回忆':'不用于回忆',()=>void run({op:'exclude_recall_source',targetId:s.id,done:!excluded}))),
      s.kind==='text'?details('编辑原文字',control('原文字',c.text,'multiline',x=>{c.text=x;},{rows:4,maxLength:4000}),button('保存原文字',async()=>{
        try{await links.edit(s.roomId,s.id,c.text);delete c.data;render();await t.retry();flash('原文字已更新。已有快照不变。');}catch(e){flash(errText(e.message),true);}
      })):null,row(button('删除原记录',()=>void remove(false)),button('永久清除相关引用',()=>void remove(true))));
  }
  function authorization() {
    const c=ctx(),v=state(),recall=c.scope==='recall';
    c.prefs??=clone(v.prefs);c.base??=v.prefsRevision;
    const p=c.prefs,k=recall?'recallExcludedRooms':'materialExcluded';
    return stack(para(recall?'只允许选定空间参与未来的回忆来信。不改已经投递的快照。':'只允许选定空间成为日记候选素材。不包含日记、文件助手和系统记录；不会自动写入信纸。'),
      check(recall?'允许读取回忆来源':'启用日记素材',p[recall?'allowRecall':'material'],x=>{p[recall?'allowRecall':'material']=x;}),
      card(roomChoices(notebook,p[k],(id,x)=>patchRoom(p,k,id,x))),
      row(button('取消',back),button('保存来源授权',async()=>{
        const out=await run({op:'save_mail_preferences',mailPreferences:p,expectedMailRevision:c.base},{redrawing:false});
        if(out&&!out.error)back();
      },'mail-button primary')));
  }
  function dailySettings() {
    const c=ctx(),v=state();c.prefs??=clone(v.prefs);c.base??=v.prefsRevision; const p=c.prefs;
    const set=(k,x)=>{p[k]=x;};
    return stack(card(h('h3','','投递'),check('每日邀请',p.invite,x=>set('invite',x),'关闭仍可手动写日记。'),control('寄信时间',p.time,'time',x=>set('time',x)),
      row(['日','一','二','三','四','五','六'].map((s,i)=>active(`周${s}`,p.weekdays.includes(i),()=>{p.weekdays=p.weekdays.includes(i)?p.weekdays.filter(x=>x!==i):[...p.weekdays,i].sort();render();}))),
      control('暂停邀请到（含当天）',p.pauseUntil,'date',x=>set('pauseUntil',x)),button('取消暂停',()=>{p.pauseUntil='';render();}),
      check('桌面通知',p.notify,async x=>{p.notify=x;if(x){try{if(!('Notification' in window)||await Notification.requestPermission()!=='granted')flash('当前浏览器没有授予通知权限；站内信仍可收取。',true);}catch{flash('当前浏览器不支持系统通知。',true);}}},'网页运行时才尝试通知；手机后台不保证。')),
      card(h('h3','','信纸与话题'),link(c.custom?.name??template(p.template)?.name??'选择格式','预览、切换或自定义',()=>nav({name:'templates',settings:c}),'▤'),
      check('额外话题',p.bonus,x=>set('bonus',x)),select('话题频率',p.bonusFrequency,[['偶尔','偶尔'],['每天','每天']],x=>set('bonusFrequency',x)),check('变化问法',p.vary,x=>set('vary',x),'已生成的信纸保留原问题。')),
      card(h('h3','','底稿与来源'),check('启用日记素材',p.material,x=>set('material',x)),details('选择参与的聊天空间',roomChoices(notebook,p.materialExcluded,(id,x)=>patchRoom(p,'materialExcluded',id,x)))),
      row(button('取消',back),button('保存设置',()=>void saveSettings(c),'mail-button primary')));
  }
  function conversion(id){
    const p=byDay(state().today), chosen=template(id);
    if(!p||p.saved||!chosen||(id!=='custom'&&p.template.id===id&&p.template.version===chosen.version))return {};
    const done=!hasContent(p.draft)||confirm('今天已有草稿。转换会保留原栏目与内容；取消只更改之后的信纸。');
    return {done,expectedDiaryRevision:p.revision};
  }
  async function saveSettings(c){
    const plan=c.prefs.template!==state().prefs.template||c.custom?conversion(c.prefs.template):{};
    const out=await run({op:'save_mail_preferences',mailPreferences:c.prefs,expectedMailRevision:c.base,...(c.custom?{customTemplate:c.custom}:{}),...plan},{redrawing:false});
    if(out&&!out.error){back();flash('设置已保存。');}
  }
  function formats(){
    const settings=ctx().settings, selected=settings?.prefs.template??state().prefs.template;
    return stack(para('先看这张信纸，再决定要不要用。过去已保存的日记不会随格式改写。'),families.map(([name,...ids])=>h('section','mail-stack',h('h3','',name),h('div','mail-grid',ids.map(id=>{
      const p=(id==='custom'&&settings?.custom)||template(id);return button([h('strong','',p.name),small(p.description),id===selected?mark('正在使用'):null],()=>nav({name:'preview',id,settings}),'mail-template');
    })))));
  }
  async function choose(id,custom){
    const settings=ctx().settings;
    if(settings){if(custom)settings.custom=custom;settings.prefs.template=id;t.returnTo('daily-settings');return;}
    const plan=conversion(id), out=await run({op:'select_diary_template',templateId:id,expectedMailRevision:state().prefsRevision,...(custom?{customTemplate:custom}:{}),...plan},{redrawing:false});
    if(out&&!out.error){t.returnTo('daily');flash('信纸格式已更新。');}
  }
  function preview(){
    const c=ctx(),p=(c.id==='custom'&&c.settings?.custom)||template(c.id);
    const previewSlots=c.settings?.custom&&p.id==='custom'?p.slots:(state().todayTemplates.find(x=>x.id===p.id)?.slots??p.slots);
    const samples=previewSlots.length?previewSlots.map(s=>s.mode==='blank'?'自由书写':s.mode==='theme'&&!s.question?state().topics[s.theme]?.[0]||'自由书写':s.question||'自由书写')
      :({fragment:['片段 1','片段 2','片段 3'],photo:['照片与配文'],letter:['写给谁','正文（不寄出）'],scrap:['剪贴与批注'],free:['自由书写']}[p.kind]??['正文']);
    return stack(!isLifeV02()?small('只预览结构；在这里的操作不会改动日记。'):null,h('article',`mail-paper paper-${p.kind}`,isLifeV02()?h('header','mail-paper-masthead',paperPlant(p.kind),h('div','eyebrow','THIS LIFE / PAPER PREVIEW'),h('h3','',p.name)):h('h3','',p.name),para(p.description),
      p.kind==='mood'?row(moodNames.map((m,i)=>active(m,c.sampleMood===i,()=>{c.sampleMood=i;render();}))):null,
      samples.map(q=>card(control(q,'',p.kind==='letter'&&q==='写给谁'?'text':'multiline',()=>{},{disabled:true,rows:2})))),
      row(button('使用此格式',()=>void choose(p.id),'mail-button primary'),button(p.id==='custom'?'编辑自定义格式':'复制为自定义',()=>nav({name:'custom',id:p.id,settings:c.settings,custom:{...clone(p),name:p.id==='custom'?p.name:`${p.name} · 自定义`,slots:p.slots.length?clone(p.slots):samples.map(x=>({id:uid(),question:x,mode:'fixed',theme:'free'}))}}))));
  }
  function custom(){
    const p=ctx().custom;
    return stack(control('格式名称',p.name,'text',x=>{p.name=x;},{maxLength:50}),p.slots.map((s,i)=>card(row(h('h4','',`栏目 ${i+1}`),button('上移',()=>{if(i>0){p.slots.splice(i-1,0,p.slots.splice(i,1)[0]);render();}}),button('下移',()=>{if(i+1<p.slots.length){p.slots.splice(i+1,0,p.slots.splice(i,1)[0]);render();}}),button('删除',()=>{p.slots.splice(i,1);render();})),
      select('栏目类型',s.mode,[['fixed','固定问题'],['theme','主题题池'],['blank','空白栏目']],x=>{s.mode=x;render();}),s.mode==='fixed'?control('问题',s.question,'text',x=>{s.question=x;},{maxLength:150}):s.mode==='theme'?select('题池',s.theme,themes,x=>{s.theme=x;}):null)),
      row(p.slots.length<12?button('＋ 新增栏目',()=>{p.slots.push({id:uid(),question:'',mode:'blank',theme:'free'});render();}):null,button('保存自定义格式',()=>void choose('custom',p),'mail-button primary')));
  }
  function special(){
    const c=ctx(),date=c.specialDay??state().today;
    return stack(para('专项日记由你主动写；同一天可以写多篇，不影响当天主日记。'),control('日期',date,'date',x=>{if(x)c.specialDay=x;},{max:state().today}),
      state().specialties.map(p=>link(p.name,p.slots.map(s=>s.question).join(' / '),async()=>{const day=c.specialDay??date;const out=await run({op:'create_special_diary',templateId:p.id,diaryDay:day},{redrawing:false});if(out?.id)replace({name:'edit',id:out.id,day});},'▤')));
  }
  return {daily:['每日信箱',daily],edit:['日记信纸',editor],'read-diary':['阅读日记',readDiary],templates:['选择日记格式',formats],preview:['格式预览',preview],custom:['自定义信纸',custom],special:['专项日记',special],'daily-settings':['信箱设置',dailySettings],materials:['选择素材',picker],draft:['日记底稿',sourceDraft],source:['原始素材',sourcePage],auth:['来源授权',authorization]};
}
export { assetUpload };
