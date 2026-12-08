import { dateKey, diaryDayAt, diaryOn, diaryRevision, duration, traceTime } from './Journal.ts';
import type { LifeBook, LifeNote } from './Journal';
import { copyTemplate, diaryTemplates, diaryTopics, extraTopics, extraOn, getTemplate, specialTemplates, templateOn } from './MailTemplates.ts';
import type { LifeCommand, LifeReply, LifeRuntime } from './LifeContracts';
import type { DiaryBlock, DiaryContent, DiaryExtra, DiaryPage, DiarySection, DiarySlot, DiaryTemplate, FutureContent,
  FutureDraft, LetterFolder, LetterType, MailLetter, MailPreferences, MailSource, MailState, ScheduledLetter } from './MailTypes';

function ok(id: string = '', changed: boolean = false): LifeReply { return { code: 'OK', entityId: id, changed: changed }; }
const maxDraftLength = 40000;
const types: LetterFolder[] = ['in','later','archive'];
const keyPattern = /^[A-Za-z0-9_:-]{1,100}$/;
export const mailImagePattern = /^[a-f0-9]{64}\.(png|jpg|webp)$/;
function key(id: string): boolean { return typeof id === 'string' && keyPattern.test(id); }
function text(value: string, max: number): boolean { return typeof value === 'string' && value.length <= max; }
function dayBefore(day: string, offset: number): string {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - offset);
  return d.toISOString().slice(0, 10);
}
function dateValid(day: string): boolean { return Number.isFinite(diaryDayAt(day)); }
function todayOrPast(day: string, today: string): boolean { return dateValid(day) && day <= today; }
function copyContent(value: DiaryContent): DiaryContent { return JSON.parse(JSON.stringify(value)) as DiaryContent; }
function emptyFuture(): FutureContent { return { day:'', title:'', text:'', sealed:false, kind:'future', taskId:'' }; }
export function freshMail(book: LifeBook): MailState {
  const welcome: MailLetter = { id:'welcome', type:'welcome', title:'欢迎来到此生', day:'', read:book.welcomeRead,
    body:'这里没有需要追赶的进度。\n\n你可以先去「生活」写下一句话，把想做的事放进「抽屉」，或者只为此刻计一段时间。收工时，给下次的自己留个断点。\n\n愿这里成为你自己的空间。\n\n—— 此生',
    quote:'', sourceLabel:'此生', sourceKind:'', sourceId:'', folder:'in', starred:false };
  return { prefs:{ template:'classic', time:'21:00', invite:true, weekdays:[0,1,2,3,4,5,6], pauseUntil:'', bonus:true,
    bonusFrequency:'偶尔', vary:false, notify:false, material:true, materialExcluded:[], recallExcludedRooms:[],
    allowRecall:true, recall:true, summary:true, idea:true, weeklyLimit:2 }, prefsRevision:0,
    custom:copyTemplate(diaryTemplates[12]), pages:[], letters:[welcome], marked:[], recallExcluded:[], scheduled:[],
    futureDraft:{ revision:0, content:emptyFuture() } };
}
function activeMail(book: LifeBook): MailState { return book.mail ?? freshMail(book); }
// The native invitation and first paper are committed together. A later format preference can update an empty paper.
export function freezeInvitedDiary(book: LifeBook, day: string, rt: LifeRuntime): void {
  const m = activeMail(book);
  const present = mainPage(m, day);
  if (present) return;
  const tp = getTemplate(m.prefs.template, m.custom);
  if (tp) { m.pages.push(createPage(m, day, tp, true, '', rt.id())); book.mail = m; }
}
export function nativeMailDueChecks(book: LifeBook): boolean {
  return book.mail?.prefs.nativeAutomatic===true || book.mail?.scheduled.some(item=>item.status==='pending')===true;
}
export function letterUnread(book: LifeBook): number {
  return activeMail(book).letters.filter(l => l.folder === 'in' && !l.read).length;
}
export function blankDiary(template: DiaryTemplate): DiaryContent {
  let sections: DiarySection[] = template.slots.map((s: DiarySlot): DiarySection => ({ id:s.id, title:s.question, blocks:[] }));
  if (!sections.length) {
    sections = template.kind === 'fragment' ? [1,2,3].map((i: number): DiarySection => ({ id:'fragment_'+i, title:'片段 '+i, blocks:[] })) :
      [{ id:'body', title:template.kind==='free'?'自由书写': template.kind==='scrap'?'剪贴簿':'正文', blocks:[] }];
  }
  return { sections:sections, mood:0, recipient:'', extraAnswer:'' };
}
export function hasDiaryContent(content: DiaryContent): boolean {
  return !!(content.mood || content.recipient.trim() || content.extraAnswer.trim() || content.sections.some(s => s.blocks.some(b => b.kind !== 'text' || b.text?.trim())));
}
function createPage(m: MailState, day: string, template: DiaryTemplate, invited: boolean, specialty: string, id: string): DiaryPage {
  const snapshot = templateOn(template, day, !specialty && m.prefs.vary);
  const draft = blankDiary(snapshot);
  if (invited || (!specialty && m.prefs.bonus)) draft.extra = extraOn(m.prefs, day);
  return { id:id, day:day, specialty:specialty, invited:invited, revision:1, template:snapshot, draft:draft, pending:false };
}
function legacyPage(n: LifeNote): DiaryPage {
  const template = copyTemplate(diaryTemplates[0]);
  const draft = blankDiary(template);
  draft.sections[0].blocks = [{ id:n.id, kind:'text', text:n.text }];
  return { id:n.id, day:dateKey(n.at), specialty:'', invited:false, revision:diaryRevision(n), template:template,
    draft:draft, saved:copyContent(draft), pending:false };
}
function mainPage(m: MailState, day: string): DiaryPage | undefined { return m.pages.find(p => !p.specialty && p.day === day); }
export function hasStructuredDiary(book: LifeBook, at: number): boolean { return !!book.mail?.pages.some(p => !p.specialty && p.day === dateKey(at)); }
function resolvePage(book: LifeBook, m: MailState, id: string): DiaryPage | undefined {
  const page = m.pages.find(p => p.id === id);
  if (page) return page;
  const legacy = book.notes.find(n => n.room === 'daily' && n.kind === 'text' && n.id === id && !mainPage(m,dateKey(n.at)));
  return legacy ? legacyPage(legacy) : undefined;
}
function putPage(m: MailState, page: DiaryPage): void { if (!m.pages.some(p => p.id === page.id)) m.pages.push(page); }
function sourceFor(book: LifeBook, n: LifeNote): MailSource | undefined {
  const fact=book.chat?.facts.find(f=>f.id===n.factId);
  if (n.hidden || n.room==='daily' || (n.room==='files' && !['file','photo','voice','video'].includes(n.kind)) ||
    !['text','trace','count','photo','intent','quote','place','thing','file','voice','video'].includes(n.kind) || fact?.voided) return undefined;
  const room = book.rooms.find(r => r.id === n.room);
  if (!room) return undefined;
  const base: MailSource = { id:n.id, day:dateKey(n.at), at:n.at, roomId:room.id, room:room.title, kind:n.kind,
    title:n.text.split('\n')[0].slice(0,60), text:n.text, group:'', value:0, unit:'' };
  if (n.kind === 'trace') {
    const trace = book.traces.find(t => t.id === n.ref && t.confirmed);
    if (!trace) return undefined;
    base.title = trace.title;
    base.group = trace.title;
    base.value = traceTime(trace);
    base.text = '已确认时迹 '+duration(base.value);
    base.traceId = trace.id;
  } else if (n.kind === 'count' && fact?.kind==='count') {
    base.title=fact.title; base.group=fact.title+' · '+fact.unit; base.value=fact.delta; base.unit=fact.unit;
  } else if (n.kind === 'count') {
    const match = n.text.match(/^(.*?)\s*\+(\d+)\s*(\S+)$/);
    if (!match) return undefined;
    base.title = match[1]; base.group = match[1]+' · '+match[3]; base.value = Number(match[2]); base.unit = match[3];
  } else if (n.kind==='photo') {
    if (!mailImagePattern.test(n.ref)) return undefined;
    base.assetId = n.ref;
  }
  return base;
}
function sourcesFor(book: LifeBook, m: MailState, day: string, includeFile: boolean = false): MailSource[] {
  if (!m.prefs.material) return [];
  const list: MailSource[] = [];
  for (const n of book.notes) {
    if (dateKey(n.at)!==day || m.prefs.materialExcluded.includes(n.room) || (n.room==='files' && !includeFile && !m.marked.includes(n.id))) continue;
    const s = sourceFor(book,n);
    if (s) list.push(s);
  }
  return list.sort((a,b) => a.at-b.at);
}
// Candidate visibility and eligibility for explicit retention are different for the file assistant.
export function mayMarkDiarySource(book: LifeBook, at: number, id: string): boolean {
  return sourcesFor(book, activeMail(book), dateKey(at), true).some(s => s.id === id);
}
function liveSource(book: LifeBook, id: string): MailSource | undefined {
  const n = book.notes.find(note => note.id === id);
  return n ? sourceFor(book,n) : undefined;
}
function savedSnapshot(p: DiaryPage, id: string): DiaryBlock | undefined {
  for (const s of p.draft.sections) { const b=s.blocks.find(x=>x.id===id); if (b) return b; }
  for (const s of p.saved?.sections ?? []) { const b=s.blocks.find(x=>x.id===id); if (b) return b; }
  return undefined;
}
function validateBlocks(input: DiaryBlock[], p: DiaryPage, sources: MailSource[], rt: LifeRuntime, used: string[]): DiaryBlock[] | undefined {
  if (!Array.isArray(input) || input.length>100) return undefined;
  const out: DiaryBlock[] = [];
  for (const b of input) {
    if (!b || !key(b.id) || used.includes(b.id)) return undefined;
    used.push(b.id);
    const prev = savedSnapshot(p,b.id);
    if (b.kind==='text') {
      if (!text(b.text ?? '',12000)) return undefined;
      out.push({ id:b.id, kind:'text', text:b.text ?? '' });
    } else if (b.kind==='image') {
      const asset = b.assetId ?? '';
      if (typeof asset!=='string' || !mailImagePattern.test(asset) || !text(b.caption ?? '',4000) || !text(b.name ?? '',160) ||
          (prev?.assetId!==asset && rt.mailImageExists?.(asset)!==true)) return undefined;
      out.push({ id:b.id, kind:'image', assetId:asset, caption:b.caption ?? '', name:b.name ?? '' });
    } else if (b.kind==='ref') {
      if (!text(b.caption ?? '',4000)) return undefined;
      let snapshot = prev?.kind==='ref' ? prev.sources : undefined;
      if (!snapshot) {
        const ids = b.sourceIds;
        if (!Array.isArray(ids) || !ids.length || ids.length>40 || new Set(ids).size!==ids.length) return undefined;
        snapshot=[];
        for (const id of ids) { const selected=sources.find(s=>s.id===id); if (!selected) return undefined; snapshot.push(selected); }
      }
      out.push({ id:b.id, kind:'ref', sources:snapshot, sourceIds:snapshot.map(s=>s.id), caption:b.caption ?? '' });
    } else return undefined;
  }
  return out;
}
function canonicalContent(input: DiaryContent | undefined, p: DiaryPage, book: LifeBook, m: MailState, rt: LifeRuntime): DiaryContent | undefined {
  if (!input || !Array.isArray(input.sections) || input.sections.length>24 || JSON.stringify(input).length>maxDraftLength ||
      !Number.isInteger(input.mood) || input.mood<0 || input.mood>5 || !text(input.recipient,100) || !text(input.extraAnswer,4000)) return undefined;
  const sections: DiarySection[] = [];
  const existing=blankDiary(p.template).sections;
  const available=sourcesFor(book,m,p.day);
  const used: string[]=[];
  const ids: string[]=[];
  for (const section of input.sections) {
    if (!section || !key(section.id) || ids.includes(section.id)) return undefined;
    ids.push(section.id);
    const standard = existing.find(s=>s.id===section.id);
    const previous = p.draft.sections.find(s=>s.id===section.id);
    if (!standard && !previous && !(p.template.kind==='fragment' && /^fragment_([4-9]|1\d|2[0-4])$/.test(section.id))) return undefined;
    const blocks=validateBlocks(section.blocks,p,available,rt,used);
    if (!blocks) return undefined;
    const title=standard?.title ?? previous?.title ?? ('片段 '+section.id.split('_')[1]);
    sections.push({ id:section.id, title:title, blocks:blocks });
  }
  if (used.length>120) return undefined;
  // Canonical fields cannot be reordered or renamed by callers. Auxiliary fragments follow the template fields.
  const ordered=existing.map((s: DiarySection): DiarySection => sections.find(x=>x.id===s.id) ?? s);
  for (const s of sections) if (!existing.some(x=>x.id===s.id)) ordered.push(s);
  let extra: DiaryExtra | undefined;
  if (p.draft.extra && input.extra) {
    if (!Number.isInteger(input.extra.index) || input.extra.index<0 || input.extra.index>=extraTopics.length) return undefined;
    extra=extraOn(m.prefs,p.day,input.extra.index);
  } else if (!p.draft.extra && input.extra) return undefined;
  return { sections:ordered, mood:p.template.kind==='mood'?input.mood:0, recipient:p.template.kind==='letter'?input.recipient:'',
    extra:extra, extraAnswer:extra?input.extraAnswer:'' };
}
function validPrefs(p: MailPreferences | undefined, book: LifeBook, m: MailState): boolean {
  return !!p && typeof p.template==='string' && !!getTemplate(p.template,m.custom) && typeof p.time==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(p.time) &&
    typeof p.invite==='boolean' && Array.isArray(p.weekdays) && p.weekdays.length<=7 && new Set(p.weekdays).size===p.weekdays.length && p.weekdays.every(n=>Number.isInteger(n)&&n>=0&&n<=6) &&
    typeof p.pauseUntil==='string' && (!p.pauseUntil || dateValid(p.pauseUntil)) && typeof p.bonus==='boolean' && ['偶尔','每天'].includes(p.bonusFrequency) &&
    typeof p.vary==='boolean' && typeof p.notify==='boolean' && typeof p.material==='boolean' &&
    Array.isArray(p.materialExcluded) && p.materialExcluded.length<=book.rooms.length && p.materialExcluded.every(id=>book.rooms.some(r=>r.id===id)) &&
    Array.isArray(p.recallExcludedRooms) && p.recallExcludedRooms.length<=book.rooms.length && p.recallExcludedRooms.every(id=>book.rooms.some(r=>r.id===id)) &&
    (p.nativeAutomatic===undefined || typeof p.nativeAutomatic==='boolean') && typeof p.allowRecall==='boolean' && typeof p.recall==='boolean' && typeof p.summary==='boolean' && typeof p.idea==='boolean' &&
    Number.isInteger(p.weeklyLimit) && p.weeklyLimit>=0 && p.weeklyLimit<=3;
}
function storedPrefs(p: MailPreferences): MailPreferences {
  return { template:p.template, time:p.time, invite:p.invite, weekdays:p.weekdays.slice(), pauseUntil:p.pauseUntil,
    bonus:p.bonus, bonusFrequency:p.bonusFrequency, vary:p.vary, notify:p.notify, material:p.material,
    materialExcluded:p.materialExcluded.slice(), recallExcludedRooms:p.recallExcludedRooms.slice(), allowRecall:p.allowRecall,
    recall:p.recall, summary:p.summary, idea:p.idea, weeklyLimit:p.weeklyLimit, nativeAutomatic:p.nativeAutomatic };
}
function cleanCustom(input: DiaryTemplate, previous: number): DiaryTemplate | undefined {
  if (!text(input.name,50) || !input.name.trim() || !Array.isArray(input.slots) || input.slots.length<1 || input.slots.length>12) return undefined;
  const ids: string[]=[];
  const slots: DiarySlot[]=[];
  for (const slot of input.slots) {
    if (!slot || !key(slot.id) || ids.includes(slot.id) || !text(slot.question,150) || !['fixed','theme','blank'].includes(slot.mode) ||
        (slot.mode==='fixed' && !slot.question.trim()) || !['event','people','mood','thought','future','sensory','free'].includes(slot.theme)) return undefined;
    ids.push(slot.id);
    slots.push({ id:slot.id, mode:slot.mode, question:slot.mode==='fixed'?slot.question.trim():'', theme:slot.theme });
  }
  return { id:'custom', name:input.name.trim(), description:'自定义格式', kind:'fields', slots:slots, version:previous+1 };
}
function differsFromPaper(page: DiaryPage, template: DiaryTemplate): boolean {
  return page.template.id!==template.id || page.template.version!==template.version;
}
function changePaper(p: DiaryPage, template: DiaryTemplate, rt: LifeRuntime): void {
  const next = blankDiary(template);
  next.extra=p.draft.extra;
  next.extraAnswer=p.draft.extraAnswer;
  const preserved: DiaryBlock[] = [];
  if (p.draft.recipient.trim()) preserved.push({ id:rt.id(), kind:'text', text:'写给：'+p.draft.recipient });
  if (p.draft.mood) preserved.push({ id:rt.id(), kind:'text', text:'心情：'+p.draft.mood+'/5' });
  for (const s of p.draft.sections) {
    if (!s.blocks.some(b=>b.kind!=='text'||b.text?.trim())) continue;
    if (s.title) preserved.push({ id:rt.id(), kind:'text', text:s.title });
    preserved.push(...s.blocks);
  }
  for (let i=0; i<preserved.length; i+=100) {
    next.sections.push({ id:'previous_'+p.revision+'_'+i, title:'原信纸的内容 · '+p.template.name, blocks:preserved.slice(i,i+100) });
  }
  p.template=template;
  p.keepTemplate=undefined;
  p.draft=next;
  p.revision++;
}
function removeSnapshots(content: DiaryContent, id: string): void {
  for (const s of content.sections) s.blocks=s.blocks.filter(b=>b.kind!=='ref'||!b.sourceIds?.includes(id));
}
function futureContent(input: FutureContent | undefined, book: LifeBook): FutureContent | undefined {
  if (!input || typeof input.day!=='string' || (input.day!=='' && !dateValid(input.day)) || !text(input.title,80) ||
      !text(input.text,12000) || typeof input.sealed!=='boolean' || !['future','reminder'].includes(input.kind) ||
      typeof input.taskId!=='string' || (input.taskId && !key(input.taskId))) return undefined;
  return { day:input.day, title:input.title, text:input.text, sealed:input.sealed&&input.kind==='future', kind:input.kind,
    taskId:input.kind==='reminder'?input.taskId:'' };
}
export function mailMonthSources(book: LifeBook, month: string): MailSource[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return [];
  const at=diaryDayAt(month+'-01');
  if (!Number.isFinite(at)) return [];
  const end=new Date(at);
  end.setHours(0,0,0,0);
  const start=end.getTime();
  end.setMonth(end.getMonth()+1);
  const m=activeMail(book), out: MailSource[]=[];
  for (const n of book.notes) {
    if (n.room==='files'||m.prefs.recallExcludedRooms.includes(n.room)||m.recallExcluded.includes(n.id)) continue;
    if (n.kind!=='trace'&&n.kind!=='count') continue;
    const source=sourceFor(book,n);
    if (!source) continue;
    if (n.kind==='trace') {
      const trace=book.traces.find(t=>t.id===source.traceId);
      if (!trace) continue;
      const value=traceTime(trace,start,end.getTime());
      if (!value) continue;
      source.value=value; source.text='本月内已确认时迹 '+duration(value);
    } else if (n.at<start||n.at>=end.getTime()) continue;
    out.push(source);
  }
  return out.sort((a,b)=>a.at-b.at);
}
function envelope(id: string, type: LetterType, day: string, title: string, body: string, sourceLabel: string,
  sourceKind: string = '', sourceId: string = '', quote: string = '', sourceDay: string = ''): MailLetter {
  return { id:id, type:type, day:day, title:title, body:body, sourceLabel:sourceLabel, sourceKind:sourceKind,
    sourceId:sourceId, sourceDay:sourceDay, quote:quote, read:false, starred:false, folder:'in' };
}
function deliver(book: LifeBook, m: MailState, now: number, rt: LifeRuntime, native: boolean): boolean {
  const day=dateKey(now);
  let did=false;
  for (const f of m.scheduled) {
    if (f.status!=='pending' || f.day>day) continue;
    const id='delivery:'+f.id;
    if (!m.letters.some(l=>l.id===id)) m.letters.push(envelope(id,f.kind==='reminder'?'reminder':'future',day,f.title,f.text,'预约日期 '+f.day,
      f.kind==='reminder'?'task':'schedule',f.kind==='reminder'?f.taskId:f.id));
    f.status='delivered'; f.deliveredOn=day; did=true;
  }
  const d=new Date(now);
  const hm=d.toTimeString().slice(0,5);
  if (!native && m.prefs.invite && hm>=m.prefs.time && (!m.prefs.pauseUntil || day>m.prefs.pauseUntil) && m.prefs.weekdays.includes(d.getDay()) &&
      !mainPage(m,day) && !diaryOn(book,now)) {
    const tp=getTemplate(m.prefs.template,m.custom);
    if (tp) { m.pages.push(createPage(m,day,tp,true,'',rt.id())); did=true; }
  }
  // Native scheduling already uses the shared evening greeting clock. Automatic formal mail is opt-in.
  if (native && m.prefs.nativeAutomatic!==true) return did;
  const auto=m.letters.filter(l=>['recall','summary','idea'].includes(l.type));
  const rolling=auto.filter(l=>l.day>=dayBefore(day,6)&&l.day<=day);
  if (rolling.length>=m.prefs.weeklyLimit || rolling.some(l=>l.day===day)) return did;
  const recent=(type: LetterType): boolean => auto.some(l=>l.type===type&&l.day>=dayBefore(day,14)&&l.day<=day);
  const candidates: MailLetter[]=[];
  if (m.prefs.summary && day.slice(-2)==='01' && !recent('summary')) {
    const period=dayBefore(day,1).slice(0,7);
    let time=0, reading=0, count=0;
    for (const source of mailMonthSources(book,period)) {
      if (source.kind==='trace') time+=source.value;
      else if (source.roomId==='books' && source.unit==='页') reading+=source.value;
      else count+=1;
    }
    if (time || reading || count) candidates.push(envelope('summary:'+period,'summary',day,period+' · 生活小结',
      (time?'已确认时迹 '+duration(time)+'。\n':'')+(reading?'阅读 '+reading+' 页。\n':'')+(count?'另有 '+count+' 条计数记录。':''),period+' · 已确认记录','statistics',period));
  }
  if (m.prefs.recall && m.prefs.allowRecall && !recent('recall')) {
    const year=day.slice(0,4);
    for (const n of book.notes) {
      if (n.room==='files' || n.kind!=='text' || m.prefs.recallExcludedRooms.includes(n.room) || m.recallExcluded.includes(n.id)) continue;
      const source=sourceFor(book,n);
      if (!source || source.day>dayBefore(day,30) || (source.day.slice(5)!==day.slice(5) && !m.marked.includes(n.id))) continue;
      candidates.push(envelope('recall:'+n.id+':'+year,'recall',day,'翻到一条旧记录','以前有一天，你写了：',source.day+' · '+source.room,'record',n.id,n.text,source.day));
    }
  }
  if (m.prefs.idea && !recent('idea')) {
    for (const task of book.tasks) {
      if (task.done || !task.createdAt || dateKey(task.createdAt)>dayBefore(day,30)) continue;
      const drawer=book.drawers.find(x=>x.id===task.drawer);
      candidates.push(envelope('idea:'+task.id,'idea',day,'以前写下的想法','这条放了一段时间了：',drawer?.title ?? '抽屉','task',task.id,task.title));
    }
  }
  for (const c of candidates) {
    if (m.letters.some(l=>l.id===c.id)) continue;
    m.letters.push(c); return true;
  }
  return did;
}

export function applyMail(book: LifeBook, c: LifeCommand, now: number, rt: LifeRuntime): LifeReply {
  const m=activeMail(book);
  const reply=apply(book,m,c,now,rt);
  if (reply.changed) book.mail=m;
  return reply;
}
function apply(book: LifeBook, m: MailState, c: LifeCommand, now: number, rt: LifeRuntime): LifeReply {
  const today=dateKey(now), id=c.targetId ?? '', day=c.diaryDay ?? '';
  switch (c.op) {
    case 'refresh_mail': return ok('',deliver(book,m,now,rt,c.nativeMail===true));
    case 'open_diary': {
      if (!todayOrPast(day,today)) return { code:'INVALID_ARGUMENT' };
      const p=mainPage(m,day);
      if (p) {
        const tp=getTemplate(m.prefs.template,m.custom);
        if (day===today && !p.saved && !p.keepTemplate && !hasDiaryContent(p.draft) && tp && differsFromPaper(p,tp)) {
          changePaper(p,templateOn(tp,today,m.prefs.vary),rt);
          return ok(p.id,true);
        }
        return ok(p.id);
      }
      const n=diaryOn(book,diaryDayAt(day));
      if (n) return ok(n.id);
      const tp=getTemplate(m.prefs.template,m.custom);
      if (!tp) return { code:'NOT_FOUND' };
      const next=createPage(m,day,tp,false,'',rt.id()); m.pages.push(next); return ok(next.id,true);
    }
    case 'create_special_diary': {
      const tp=specialTemplates.find(t=>t.id===c.templateId);
      if (!tp || !todayOrPast(day,today)) return { code:'INVALID_ARGUMENT' };
      const p=createPage(m,day,tp,false,tp.id,rt.id()); m.pages.push(p); return ok(p.id,true);
    }
    case 'update_diary_draft':
    case 'save_diary_page':
    case 'discard_diary_draft': {
      const p=resolvePage(book,m,id);
      if (!p) return { code:'NOT_FOUND' };
      if (c.expectedDiaryRevision!==p.revision) return { code:'CONFLICT' };
      if (c.op==='discard_diary_draft') {
        if (!p.saved) {
          if (p.invited) { p.draft=blankDiary(p.template); p.pending=false; p.revision++; }
          else m.pages=m.pages.filter(x=>x.id!==id);
          return ok(id,true);
        }
        p.draft=copyContent(p.saved); p.pending=false; p.revision++; putPage(m,p); return ok(id,true);
      }
      const content=canonicalContent(c.diaryContent,p,book,m,rt);
      if (!content || (c.op==='save_diary_page' && !hasDiaryContent(content))) return { code:'INVALID_ARGUMENT' };
      if (c.op==='update_diary_draft' && JSON.stringify(p.draft)===JSON.stringify(content)) return ok(id);
      p.draft=content;
      if (c.op==='save_diary_page') { p.saved=copyContent(content); p.pending=false; }
      else p.pending=!!p.saved && JSON.stringify(p.saved)!==JSON.stringify(content);
      p.revision++; putPage(m,p); return ok(id,true);
    }
    case 'select_diary_template':
    case 'save_mail_preferences': {
      if (c.expectedMailRevision!==m.prefsRevision) return { code:'CONFLICT' };
      if (c.customTemplate) {
        const custom=cleanCustom(c.customTemplate,m.custom.version);
        if (!custom) return { code:'INVALID_ARGUMENT' };
        m.custom=custom;
      }
      const before=m.prefs.template;
      if (c.op==='save_mail_preferences') {
        if (!validPrefs(c.mailPreferences,book,m)) return { code:'INVALID_ARGUMENT' };
        m.prefs=storedPrefs(c.mailPreferences as MailPreferences);
      } else {
        const chosen=getTemplate(c.templateId ?? '',m.custom);
        if (!chosen) return { code:'INVALID_ARGUMENT' };
        m.prefs.template=chosen.id;
      }
      const p=mainPage(m,today), tp=getTemplate(m.prefs.template,m.custom);
      if (p && !p.saved && tp && differsFromPaper(p,tp)) {
        if (c.done===true) {
          if (p.revision!==c.expectedDiaryRevision) return { code:'CONFLICT' };
          changePaper(p,templateOn(tp,today,m.prefs.vary),rt);
        } else if (c.done===false) {
          // Explicitly keep today's paper; opening it again must respect that choice.
          p.keepTemplate=true;
        } else if (before!==tp.id || (tp.id==='custom' && !!c.customTemplate) || c.op==='select_diary_template') {
          p.keepTemplate=undefined;
          if (!hasDiaryContent(p.draft)) changePaper(p,templateOn(tp,today,m.prefs.vary),rt);
        }
      }
      m.prefsRevision++; return ok('',true);
    }
    case 'mark_diary_source': {
      if (typeof c.done!=='boolean') return { code:'INVALID_ARGUMENT' };
      if (!c.done) { if (!m.marked.includes(id)) return ok(id); m.marked=m.marked.filter(x=>x!==id); }
      else {
        if (!mayMarkDiarySource(book,now,id)) return { code:'FORBIDDEN' };
        if (m.marked.includes(id)) return ok(id);
        m.marked.push(id);
      }
      return ok(id,true);
    }
    case 'exclude_recall_source': {
      if (!liveSource(book,id)) return { code:'NOT_FOUND' };
      if (typeof c.done!=='boolean') return { code:'INVALID_ARGUMENT' };
      if (c.done===m.recallExcluded.includes(id)) return ok(id);
      if (c.done) m.recallExcluded.push(id); else m.recallExcluded=m.recallExcluded.filter(x=>x!==id);
      return ok(id,true);
    }
    case 'remove_mail_source':
    case 'purge_mail_source': {
      const exists=!!liveSource(book,id);
      if (c.op==='remove_mail_source' && !exists) return { code:'NOT_FOUND' };
      if (c.op==='purge_mail_source') {
        if (!key(id) || c.done!==true) return { code:'INVALID_ARGUMENT' };
        const referenced=m.pages.some(p=>[p.draft,p.saved].some(d=>d?.sections.some(s=>s.blocks.some(b=>b.sourceIds?.includes(id))))) ||
          m.letters.some(l=>l.sourceKind==='record'&&l.sourceId===id);
        if (!exists&&!referenced) return { code:'NOT_FOUND' };
      }
      if (exists) { const source=book.notes.find(n=>n.id===id); if(source)source.hidden=true; }
      m.marked=m.marked.filter(x=>x!==id);
      m.recallExcluded=m.recallExcluded.filter(x=>x!==id);
      if (c.op==='purge_mail_source') {
        for (const p of m.pages) {
          const before=JSON.stringify(p.draft)+JSON.stringify(p.saved);
          removeSnapshots(p.draft,id); if (p.saved) removeSnapshots(p.saved,id);
          if (before!==JSON.stringify(p.draft)+JSON.stringify(p.saved)) p.revision++;
        }
        m.letters=m.letters.filter(l=>l.sourceKind!=='record'||l.sourceId!==id);
      }
      return ok(id,true);
    }
    case 'read_letter':
    case 'star_letter':
    case 'move_letter': {
      const l=m.letters.find(x=>x.id===id);
      if (!l) return { code:'NOT_FOUND' };
      if (c.op==='read_letter') { if (l.read) return ok(id); l.read=true; if (id==='welcome') book.welcomeRead=true; }
      else if (c.op==='star_letter') { if (typeof c.done!=='boolean') return { code:'INVALID_ARGUMENT' }; if (l.starred===c.done) return ok(id); l.starred=c.done; }
      else { if (!c.letterFolder || !types.includes(c.letterFolder)) return { code:'INVALID_ARGUMENT' }; if (l.folder===c.letterFolder) return ok(id); l.folder=c.letterFolder; }
      return ok(id,true);
    }
    case 'update_future_draft':
    case 'schedule_letter': {
      if (c.expectedMailRevision!==m.futureDraft.revision) return { code:'CONFLICT' };
      const f=futureContent(c.futureContent,book);
      if (!f) return { code:'INVALID_ARGUMENT' };
      if (c.op==='update_future_draft') {
        if (JSON.stringify(f)===JSON.stringify(m.futureDraft.content)) return ok();
        m.futureDraft={ revision:m.futureDraft.revision+1, content:f }; return ok('',true);
      }
      const task=book.tasks.find(t=>t.id===f.taskId);
      if (!f.day || f.day<=today || (f.kind==='future'&&!f.text.trim()) || (f.kind==='reminder'&&(!task||task.done))) return { code:'INVALID_ARGUMENT' };
      const next: ScheduledLetter={ id:rt.id(), day:f.day, title:f.title.trim()||(task?.title ?? '写给未来的自己'),
        text:f.text.trim()||(task?.title ?? ''), taskId:f.taskId, kind:f.kind, status:'pending', sealed:f.sealed };
      m.scheduled.push(next); m.futureDraft={ revision:m.futureDraft.revision+1, content:emptyFuture() }; return ok(next.id,true);
    }
    case 'reschedule_letter':
    case 'cancel_letter': {
      const f=m.scheduled.find(x=>x.id===id);
      if (!f) return { code:'NOT_FOUND' };
      if (f.status!=='pending' || f.day<=today) return { code:'CONFLICT' };
      if (c.op==='cancel_letter') f.status='cancelled';
      else { if (!dateValid(day)||day<=today) return { code:'INVALID_ARGUMENT' }; f.day=day; }
      return ok(id,true);
    }
    default: return { code:'INVALID_ARGUMENT' };
  }
}

// The owner adapter projects by date; it never gives Agent access to drafts, mail or images.
export interface MailView {
  today: string; prefs: MailPreferences; prefsRevision: number; templates: DiaryTemplate[]; specialties: DiaryTemplate[];
  todayTemplates: DiaryTemplate[]; topics: Record<string, string[]>; extraTopics: DiaryExtra[];
  pages: DiaryPage[]; letters: MailLetter[]; unread: number; sources: MailSource[]; marked: string[];
  recallExcluded: string[]; scheduled: ScheduledLetter[]; futureDraft: FutureDraft;
}
export function mailView(book: LifeBook, now: number, picked: string): MailView {
  const m=activeMail(book), today=dateKey(now);
  const day=todayOrPast(picked,today)?picked:today;
  const pages=m.pages.slice();
  for (const n of book.notes) if (n.room==='daily'&&n.kind==='text'&&!mainPage(m,dateKey(n.at))) pages.push(legacyPage(n));
  const templates=diaryTemplates.filter(t=>t.id!=='custom').concat([m.custom]);
  return { today:today, todayTemplates:templates.map(t=>templateOn(t,today,m.prefs.vary)), topics:diaryTopics, extraTopics:extraTopics, prefs:m.prefs, prefsRevision:m.prefsRevision,
    templates:templates, specialties:specialTemplates, pages:pages,
    letters:m.letters, unread:letterUnread(book), sources:sourcesFor(book,m,day), marked:m.marked,
    recallExcluded:m.recallExcluded, scheduled:m.scheduled, futureDraft:m.futureDraft };
}
export { liveSource };
