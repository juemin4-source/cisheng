import { isLifeV02, lifeAvatar } from './workspace.js';
import { active, button, card, check, clone, control, empty, errText, h, link, mark, para, mailHero, picture, printed, row, select, small, stack } from './mailbox-common.js';
import { patchRoom, roomChoices } from './mailbox-diary.js';

const letterNames={welcome:'欢迎信',future:'未来信',reminder:'预约提醒',recall:'回忆信',summary:'小结',idea:'搁置的想法'};
const art={welcome:'closed_lily',future:'closed_wax',reminder:'paper_plane',recall:'closed_airmail',summary:'letter_stack',idea:'seal_green'};
const glyph={welcome:'mail',future:'future',reminder:'clock',recall:'book',summary:'calendar',idea:'spark'};
const folders=[['in','来信'],['later','稍后'],['archive','归档'],['star','收藏']];
const nextDay=day=>new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
export function letterScreens(t) {
  const {ctx,state,nav,run,render,back,flash,request,notebook,links,draft,update,commit,statusNodes}=t;
  const getLetter=()=>state().letters.find(l=>l.id===ctx().id);
  async function openLetter(l){
    nav({name:'letter',id:l.id});
    if(!l.read)await run({op:'read_letter',targetId:l.id});
  }
  function inbox(){
    const c=ctx(),v=state(); c.folder??='in'; c.type??='';
    const list=v.letters.filter(l=>(c.folder==='star'?l.starred:l.folder===c.folder)&&(!c.type||c.type===l.type)).reverse().sort((a,b)=>b.day.localeCompare(a.day));
    const actions=row(button('＋ 写给未来',()=>nav({name:'future'}),'mail-button primary'),button('预约信件',()=>nav({name:'scheduled'})),button('来信偏好',()=>nav({name:'mail-settings'})));
    const tabs=row(folders.map(([id,label])=>active(label,c.folder===id,()=>{c.folder=id;render();})));
    tabs.classList.add('mail-inbox-folders');
    const filter=select('按类型筛选',c.type,[['','全部类型'],...Object.entries(letterNames)],x=>{c.type=x;render();});
    const letters=list.map(l=>button([isLifeV02()?lifeAvatar(glyph[l.type]??'mail','mail-list-art'):picture(art[l.type],'mail-list-art'),h('span','mail-link-copy',row(h('strong','',l.title),!l.read?mark('未读'):null,l.starred?mark('★'):null),small([letterNames[l.type],printed(l.day),l.sourceLabel].filter(Boolean).join(' · '))),h('span','mail-chevron','›')],()=>void openLetter(l),'mail-link mail-envelope'));
    const listing=letters.length?h('div','mail-inbox-list',letters):empty('这里还没有符合筛选的信。');
    if (!isLifeV02()) return stack(mailHero('closed_airmail',stack(h('h3','','给你的来信'),para(`${v.unread} 封未读`),small('想读的时候再打开'),actions)),tabs,filter,letters.length?letters:listing);
    return stack(h('div','mail-inbox-tools',small(`${v.unread} 封未读`),actions),tabs,filter,listing);
  }
  function letter(){
    const l=getLetter();if(!l)return empty('这封信已不在收件箱。');
    const source=l.sourceKind==='record'?button('查看原始记录',()=>nav({name:'source',id:l.sourceId})):l.sourceKind==='task'?button('查看原始事项',()=>links.task(l.sourceId)):l.sourceKind==='statistics'?button('查看当月记录',()=>nav({name:'month',day:l.sourceDay,id:l.sourceId})):l.sourceKind==='schedule'?button('查看预约记录',()=>nav({name:'scheduled',filter:'history',selected:l.sourceId})):null;
    const move=(folder)=>void run({op:'move_letter',targetId:l.id,letterFolder:folder}).then(r=>{if(r&&!r.error)flash(`已移到${folders.find(x=>x[0]===folder)[1]}。`);});
    return stack(h('article','mail-paper mail-letter',isLifeV02()?h('div','eyebrow','A LETTER FROM THIS LIFE'):null,
      row(mark(letterNames[l.type]),small(printed(l.day))),!isLifeV02()&&picture(l.type==='future'?'stamp_moon':'open_leaf'),h('h3','',l.title),para(l.body),l.quote?h('blockquote','mail-quote',l.quote):null,
      l.sourceLabel?small(l.sourceLabel):null),row(button(l.starred?'取消收藏':'收藏这封信',()=>void run({op:'star_letter',targetId:l.id,done:!l.starred})),
      l.folder!=='later'?button('稍后再看',()=>move('later')):null,l.folder!=='archive'?button('归档',()=>move('archive')):null,l.folder!=='in'?button('移回来信',()=>move('in')):null,source),
      l.type==='future'?button('再写一封',()=>nav({name:'future'})):null,!l.read?button('标为已读',()=>void run({op:'read_letter',targetId:l.id})):null,small('这封信保留投递时的内容。你不必回复。'));
  }
  function settings(){
    const c=ctx(),v=state();c.prefs??=clone(v.prefs);c.base??=v.prefsRevision;const p=c.prefs;
    return stack(para('这些是可选的来信，不是待办。关闭后保留历史来信；预约信及提醒不占主动来信额度。'),
      card(h('h3','','主动来信'),check('回忆信',p.recall,x=>{p.recall=x;},'从获准且未排除的旧记录挑选。'),check('周期小结',p.summary,x=>{p.summary=x;},'新月份有真实确认记录才生成上个月小结。'),check('搁置的想法',p.idea,x=>{p.idea=x;},'只从仍未完成的旧事项挑选，不会替你改事项。')),
      card(h('h3','','回忆来源'),check('允许使用旧记录',p.allowRecall,x=>{p.allowRecall=x;}),h('p','mail-muted','日记、文件助手、系统记录不参与。可在单条记录里单独排除。'),roomChoices(notebook,p.recallExcludedRooms,(id,x)=>patchRoom(p,'recallExcludedRooms',id,x))),
      card(h('h3','','投递预算'),select('任意连续 7 天最多',String(p.weeklyLimit),[0,1,2,3].map(i=>[String(i),`${i} 封`]),x=>{p.weeklyLimit=Number(x);}),small('有可用内容才会投递；每天至多一封，同类至少间隔 14 天。')),
      row(button('取消',back),button('保存偏好',async()=>{
        const out=await run({op:'save_mail_preferences',mailPreferences:p,expectedMailRevision:c.base},{redrawing:false});if(out&&!out.error){back();flash('偏好已保存。');}
      },'mail-button primary')));
  }
  function compose(){
    const d=draft();if(!d)return empty('正在打开草稿…');
    const f=d.value;const tomorrow=nextDay(state().today);
    const tasks=notebook()?.tasks.filter(x=>!x.done)??[];
    const set=(k,v,draw=false)=>update(x=>{x[k]=v;},draw);
    const reminder=f.kind==='reminder';
    function schedule(){
      if(!f.day) set('day',tomorrow);
      if(f.day<tomorrow||(!reminder&&!f.text.trim())||(reminder&&!f.taskId)){flash('请选择有效的未来日期，并填写正文或关联事项。',true);return;}
      void commit(undefined,true);
    }
    const incoming=ctx().fromChatText;
    const stage=incoming?card(small('从聊天带来一段原文，不会覆盖已有草稿。'),para(incoming.slice(0,180)),button('附加到正文',()=>{
      if(f.text.length+incoming.length+2>12000){flash('草稿接近字数上限，无法附加这段原文。',true);return;}
      delete ctx().fromChatText;update(x=>{x.text+=(x.text?'\n\n':'')+incoming;},true);
    })):null;
    return stack(statusNodes(),stage,row(active('写给未来',!reminder,()=>update(x=>{x.kind='future';x.taskId='';})),active('预约事项提醒',reminder,()=>update(x=>{x.kind='reminder';x.sealed=false;}))),
      h('article','mail-paper',h('h3','',reminder?'给自己一个提醒':'写给未来的自己'),control('寄达日期',f.day||tomorrow,'date',x=>set('day',x),{min:tomorrow}),
        reminder?select('关联的原始事项',f.taskId,[['','选择未完成事项'],...tasks.map(x=>[x.id,x.title])],x=>set('taskId',x)):null,
        control('标题（选填）',f.title,'text',x=>set('title',x),{maxLength:80}),control(reminder?'提醒内容（选填）':'正文',f.text,'multiline',x=>set('text',x),{rows:8,maxLength:12000}),
        !reminder?check('封存正文',f.sealed,x=>set('sealed',x),'只是信封上的仪式性隐藏，不是加密。'):null),
      row(button('返回（保留草稿）',back),button('预约寄出',schedule,'mail-button primary'),button('清除草稿',()=>{
        if(confirm('清除当前草稿？'))update(x=>Object.assign(x,{day:'',title:'',text:'',sealed:false,kind:'future',taskId:''}));
      })),small('预约由手帐服务检查投递；错过后下次上线补投。同一预约只寄一次。'));
  }
  function scheduled(){
    const c=ctx(),v=state();c.filter??='pending';c.dates??={};c.opened??={};
    const items=v.scheduled.filter(x=>c.filter==='pending'?x.status==='pending':x.status!=='pending').sort((a,b)=>(c.filter==='pending'?1:-1)*a.day.localeCompare(b.day));
    return stack(row(active('待抵达',c.filter==='pending',()=>{c.filter='pending';render();}),active('历史',c.filter==='history',()=>{c.filter='history';render();}),button('＋ 写信',()=>nav({name:'future'}))),
      items.length?items.map(f=>card(row(h('strong','',f.title),mark(letterNames[f.kind]??'预约'),mark(({pending:'待抵达',cancelled:'已取消',delivered:'已投递'})[f.status]),c.selected===f.id?mark('当前预约'):null),
        small(`预约日期：${printed(f.day)}${f.deliveredOn?` · 已于 ${f.deliveredOn} 抵达`:''}`),f.text?para(f.text):null,
        f.status==='pending'&&f.sealed?(Object.hasOwn(c.opened,f.id)?stack(para(c.opened[f.id]),button('重新收起',()=>{delete c.opened[f.id];render();})):button('提前查看封存',async()=>{
          if(!confirm('现在提前拆开查看正文吗？'))return;
          try{c.opened[f.id]=(await request(`/ui/v2/mail/sealed?id=${encodeURIComponent(f.id)}`)).payload.text;if(ctx()===c)render();}catch(e){flash(errText(e.message),true);}
        })):null,
        f.status==='pending'?row(control('新的寄达日期',c.dates[f.id]??f.day,'date',x=>{c.dates[f.id]=x;},{min:nextDay(v.today)}),
          button('改期',async()=>{const day=c.dates[f.id];if(!day||day<=v.today){flash('请选择新的未来日期。',true);return;}const out=await run({op:'reschedule_letter',targetId:f.id,diaryDay:day});if(out&&!out.error)flash('已改期。');}),
          button('取消预约',async()=>{if(confirm('取消这次预约？历史中仍可看到取消记录。'))await run({op:'cancel_letter',targetId:f.id});})):null,
        f.status==='delivered'&&v.letters.find(l=>l.id===`delivery:${f.id}`)?button('阅读已投递来信',()=>void openLetter(v.letters.find(l=>l.id===`delivery:${f.id}`))):null)):empty(c.filter==='pending'?'没有尚未寄达的信。':'还没有预约历史。'));
  }
  function month(){
    const c=ctx(), key=c.day?.slice(0,7)??String(c.id).slice(0,7);
    if(!c.loading&&!c.sources&&!c.error){c.loading=true;void request(`/ui/v2/mail/month?period=${encodeURIComponent(key)}`).then(r=>{c.sources=r.payload.sources;}).catch(e=>{c.error=e.message;}).finally(()=>{c.loading=false;if(ctx()===c)render();});}
    return stack(para(`${key} · 当前可读取的确认时迹和计数`),c.sources?.length?c.sources.map(s=>link(s.title,`${s.room} · ${s.text}`,()=>nav({name:'source',id:s.id}),s.kind==='trace'?'时':'数')):empty(c.loading?'正在查看统计来源…':c.error?errText(c.error):'本月来源为空或已不可用。来信保留投递快照。'));
  }
  return {inbox:['收件箱',inbox],letter:['阅读来信',letter],'mail-settings':['来信偏好',settings],future:['写给未来',compose],scheduled:['预约信件',scheduled],month:['当月来源',month]};
}
