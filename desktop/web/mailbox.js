import { active, button, clone, h, para, row, small, stack, errText } from './mailbox-common.js';
import { diaryScreens } from './mailbox-diary.js';
import { letterScreens } from './mailbox-letters.js';
import { flyLifeEnvelope, isLifeV02, isCurrentDesign, playLifeMotion, snapshotLifeEnvelope } from './workspace.js';

const subtitles = {
  daily: '一封信，留给这一天。', inbox: '生活寄来的信。', edit: '写给这一天。', 'read-diary': '把当时写下的话，再读一遍。',
  templates: '先看信纸，再选择今天的写法。', preview: '只预览结构，不修改你的日记。', custom: '给想写的内容留个位置。',
  draft: '从当天的记录里，找回生活的细节。', materials: '把想留下的记录带进这张信纸。', source: '回到这段记录最初的地方。',
  special: '为一件值得单独写下的事留一张信纸。', future: '给未来的自己写一封信。', scheduled: '还没有到投递日的信，都在这里。',
};

export function createMailbox({ request, reveal, hide, notebook, report, authLost, links, syncNotebook }) {
  const body=document.querySelector('#mailbox-body');
  const title=document.querySelector('#mailbox-title');
  const status=document.querySelector('#mailbox-status');
  const backButton=document.querySelector('#mailbox-back');
  const parentLabel=document.querySelector('#mailbox-parent'), subtitle=document.querySelector('#mailbox-subtitle');
  let view, revision='', queryDay='', trail=[], current={name:'daily'}, opened=false, backTarget='home';
  let returnPanel;
  let generation=0, inflight=false, loading;
  const drafts=new Map();
  const unsealedDays=new Set();
  let parked=false;
  const ctx=()=>current;
  const state=()=>view;
  const page=()=>view?.pages.find(p=>p.id===current.id);
  function setStatus(message, error=false) { status.textContent=message; status.hidden=!message; status.classList.toggle('error',error); }
  function flash(message,error=false) { setStatus(message,error); }
  function apiFailure(error) { if (error.message==='LOGIN_REQUIRED') authLost(); else flash(errText(error.message),true); }
  function dateQuery() { return current.day ?? page()?.day ?? ''; }
  function url(path, qs={}) { const q=new URLSearchParams({day:dateQuery(),...qs}); return `/ui/v2/mail${path}?${q}`; }
  const json = body => ({ method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body) });
  function syncBadge() { if (view) report(view.unread); }
  async function fetchView(force=false) {
    if ((!opened&&!parked) || inflight) return;
    const date=dateQuery(), seq=generation;
    if (loading?.date===date && !force) return loading.promise;
    const promise=request(url('',!force&&queryDay===date&&revision?{after:revision}:{})).then(res=>{
      if (seq!==generation||date!==dateQuery()||inflight||!res.payload) return;
      const previous=view,oldDate=queryDay; view=res.payload; revision=res.revision; queryDay=date; syncBadge(); notify(previous,view);
      if (!opened) return;
      if (editing()) {
        const old=drafts.get(draftKey()), remote=remoteDraft(draftKey());
        if(!old || (!old.dirty && old.base!==remote?.revision)) render(); else draftStatus();
      } else if (!['daily-settings','mail-settings','custom','source','preview','auth'].includes(current.name) || !previous) {
        if (!['scheduled','materials','draft'].includes(current.name) || seq===generation&&oldDate!==date || !body.contains(document.activeElement)) render();
      }
    }).catch(apiFailure).finally(()=>{ if (loading?.promise===promise) loading=undefined; });
    loading={date,promise}; return promise;
  }
  async function run(action,{silent=false, redrawing=true}={}) {
    if (inflight) {if(!silent)flash(errText('BUSY'),true);return {error:'BUSY'};}
    inflight=true;
    const call=++generation, date=dateQuery();
    try {
      const res=await request(url('/command'),json(action));
      if (call!==generation) return;
      view=res.payload.view; revision=res.revision; queryDay=date; syncBadge();
      if (redrawing && opened) render();
      if (['remove_mail_source','purge_mail_source','read_letter','move_letter'].includes(action.op)) void syncNotebook();
      return { id:res.payload.entityId };
    } catch (err) {
      if (call!==generation) return;
      if (err.message==='LOGIN_REQUIRED') authLost();
      else if (!silent) apiFailure(err);
      return { error:err.message };
    } finally { inflight=false; }
  }
  const workspace=()=>document.querySelector('#workspace');
  const nav=(to, motion)=>{ trail.push({route:current,scroll:workspace().scrollTop}); setRoute(to, motion); };
  function returnTo(name){while(trail.length){const {route,scroll}=trail.pop();if(route.name===name){setRoute(route,undefined,scroll);return;}}setRoute({name});}
  function setRoute(to, motion, scroll=0) {
    const unseal=motion==='unseal' && to.name==='edit' && !unsealedDays.has(to.day);
    const envelope=unseal?snapshotLifeEnvelope(body.querySelector('.life-reference-envelope')):undefined;
    current=to; flash(''); render();
    if (queryDay!==dateQuery() || !view) void fetchView(true);
    workspace().scrollTop=scroll;
    if (unseal) {
      unsealedDays.add(to.day);
      const paper=body.querySelector('.mail-paper');
      playLifeMotion(paper,'unseal');
      flyLifeEnvelope(envelope,paper);
    }
    title.focus({preventScroll:true});
  }
  function back() {
    if (trail.length) { const {route,scroll}=trail.pop();setRoute(route,undefined,scroll);return; }
    const target=returnPanel;
    leave(); hide(backTarget); target?.restore();
  }
  function open(name, params={}, from='home', panel) {
    returnPanel=panel; backTarget=from; trail=[]; opened=true; parked=true; reveal(); setRoute({name,...params});
    if (queryDay===dateQuery()) void fetchView(true);
  }
  function capture() { return opened?{route:current, trail:trail.slice(), backTarget, returnPanel, scroll:workspace().scrollTop}:null; }
  function restore(frame) {
    ({trail,backTarget,returnPanel}=frame); opened=true; parked=true; reveal();
    setRoute(frame.route,undefined,frame.scroll);
    if (queryDay===dateQuery()) void fetchView(true);
  }
  function draftKey() { return current.name==='future'?'future':current.id?`page:${current.id}`:''; }
  function remoteDraft(key) {
    if (key==='future') return view?.futureDraft;
    const p=view?.pages.find(x=>`page:${x.id}`===key);
    return p?{revision:p.revision,content:p.draft}:null;
  }
  function localDraft() {
    const key=draftKey(); const saved=remoteDraft(key);
    const existing=drafts.get(key);
    if (existing&&!existing.dirty&&saved&&existing.base!==saved.revision) drafts.delete(key);
    if (!drafts.has(key)&&saved) drafts.set(key,{key,value:clone(saved.content),base:saved.revision,dirty:false,turn:0, conflict:false});
    return drafts.get(key);
  }
  function editing() { return current.name==='edit'||current.name==='future'; }
  function schedule(d) {
    d.dirty=true; d.turn++;
    draftStatus();
    clearTimeout(d.timer); d.timer=setTimeout(()=>void commit(d),700);
  }
  function touch(fn) { const d=localDraft(); if (!d) return; fn(d.value); schedule(d); }
  function draftStatus() {
    const d=localDraft(); if (!d) return;
    const ref=remoteDraft(d.key);
    const changed=d.dirty && ref && ref.revision!==d.base;
    if (changed) d.conflict=true;
    const label=document.querySelector('#mail-draft-state');
    if (label) label.textContent=d.conflict?'另一端有新草稿或已保存内容':d.failed?'草稿未确认暂存':d.dirty?'正在暂存草稿…':'草稿已暂存';
    const slot=document.querySelector('#mail-draft-choice');
    if (slot) {
      slot.hidden=!d.conflict&&!d.failed;
      slot.replaceChildren();
      if(d.failed&&!d.conflict)slot.append(button('重试暂存',()=>void commit(d)));
      if (d.conflict) slot.append(para('当前输入仍在。可以用手帐里的版本，或明确保留这一版。'),row(
        button('用手帐里的版本',()=>{ drafts.delete(d.key); flash(''); render(); }),
        button('保留我的草稿',()=>void commit(d,false,true),'primary')));
    }
  }
  async function commit(d=localDraft(), final=false, overwrite=false) {
    if (!d || drafts.get(d.key)!==d || (!final&&!d.dirty) || (d.conflict&&!overwrite)) return;
    if (d.saving || inflight) { if(final)d.finalQueued=true;clearTimeout(d.timer);d.timer=setTimeout(()=>{const final=d.finalQueued;d.finalQueued=false;void commit(d,final===true,overwrite);},350);return; }
    d.finalQueued=false; clearTimeout(d.timer);
    const ref=remoteDraft(d.key);
    const base=overwrite?ref?.revision:d.base;
    if (base===undefined) return;
    const turn=d.turn;
    d.saving=true;
    const payload=d.key==='future'
      ? {op:final?'schedule_letter':'update_future_draft',expectedMailRevision:base,futureContent:clone(d.value)}
      : {op:final?'save_diary_page':'update_diary_draft',targetId:d.key.slice(5),expectedDiaryRevision:base,diaryContent:stripSnapshots(d.value)};
    const reply=await run(payload,{silent:true,redrawing:false});
    d.saving=false;
    if (!reply || drafts.get(d.key)!==d) return;
    if (reply.error) {
      if (reply.error==='CONFLICT') { d.conflict=true; await fetchView(true); }
      d.failed=true; if(opened)flash(errText(reply.error),true); draftStatus(); return;
    }
    const latest=remoteDraft(d.key);
    if (latest) d.base=latest.revision;
    d.conflict=false; d.failed=false;
    if (turn===d.turn) { d.dirty=false; if (final && latest) d.value=clone(latest.content); }
    else { clearTimeout(d.timer); d.timer=setTimeout(()=>void commit(d,d.finalQueued===true),450); }
    flash(''); draftStatus();
    if (final && opened && draftKey()===d.key && turn===d.turn) {
      if (d.key==='future') { replace({name:'scheduled'}); flash('已预约。',false); }
      else { replace({name:'read-diary',id:d.key.slice(5),day:page()?.day}); flash('日记已保存。'); }
    }
  }
  function stripSnapshots(content) {
    const out=clone(content);
    for (const s of out.sections) for (const b of s.blocks) {if(b.sources)b.sourceIds=b.sources.map(x=>x.id);delete b.sources;}
    return out;
  }
  function replace(to) { setRoute(to); }
  function update(fn, redraw=true) { touch(fn); if (redraw) render(); }
  function statusNodes() { const result=stack(h('div','mail-row',h('span','mail-muted',''),small(''))); result.firstChild.firstChild.id='mail-draft-state';
    const choice=h('div','mail-conflict'); choice.id='mail-draft-choice'; choice.hidden=true; result.append(choice); return result; }
  function notify(previous,next) {
    if (!previous || !next.prefs.notify || !('Notification' in window) || Notification.permission!=='granted') return;
    const arrived=next.letters.some(l=>l.day===next.today && !previous.letters.some(p=>p.id===l.id));
    const invitation=next.pages.some(p=>p.invited&&p.day===next.today&&!previous.pages.some(old=>old.id===p.id));
    if (arrived || invitation) { try { new Notification('此生',{body:arrived?'有一封新的来信。':'今天的信到了。',tag:'this-life-mail'}); } catch { /* Desktop notifications are optional. */ } }
  }
  function leave() { opened=false; returnPanel=undefined; }
  function reset() { leave(); parked=false; generation++; view=undefined; revision=''; queryDay=''; loading=undefined; unsealedDays.clear(); for(const d of drafts.values())clearTimeout(d.timer); drafts.clear(); body.replaceChildren(); }
  function render() {
    const screen=screens[current.name];
    if(isCurrentDesign())body.closest('#mailbox').dataset.mailRoute=current.name;
    title.textContent=isCurrentDesign()&&current.name==='inbox'?'收信箱':screen?.[0]??'信箱';
    backButton.setAttribute('aria-label',trail.length?'返回上一页':returnPanel?`返回${returnPanel.label}`:backTarget==='past'?'返回历史回顾':'返回聊天');
    if (isLifeV02()) {
      body.closest('#mailbox').dataset.mailView=current.name;
      parentLabel.textContent=(trail.length?screens[trail.at(-1).route.name]?.[0]:returnPanel?.label??(backTarget==='past'?'历史回顾':'聊天')) ?? '上一页';
      subtitle.textContent=subtitles[current.name]??'';
      subtitle.hidden=!subtitle.textContent;
    }
    body.replaceChildren(!view ? stack(small('正在打开信箱…'),button('重新读取',()=>void fetchView(true))) : screen[1]());
    if (editing()) draftStatus();
  }
  const tools={ nav, replace, back, isCurrent:route=>opened&&current===route, returnTo, isDayReady:()=>queryDay===dateQuery(), ctx, state, page, run, request, flash, draft:localDraft, update, render, statusNodes, commit, links, notebook,
    discardLocal:()=>{const d=drafts.get(draftKey());clearTimeout(d?.timer);drafts.delete(draftKey());}, retry:()=>fetchView(true) };
  const screens={ ...diaryScreens(tools), ...letterScreens(tools) };
  backButton.addEventListener('click',back);
  window.addEventListener('beforeunload',event=>{ if ([...drafts.values()].some(d=>d.dirty)) {event.preventDefault();event.returnValue=true;} });
  return { open, leave, reset, capture, restore, poll:()=>fetchView(), observe(){if(!parked){parked=true;void fetchView();}}, source(id, from){open('source',{id},from);} };
}
