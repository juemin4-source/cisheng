import { LifeApplication } from '../../entry/src/main/ets/model/LifeApplication.ts';
import { storedLife } from '../../entry/src/main/ets/model/LifeContracts.ts';
import { dateKey, freshBook, periodStart } from '../../entry/src/main/ets/model/Journal.ts';
import { freshMail, liveSource, mailMonthSources, mailView } from '../../entry/src/main/ets/model/Mail.ts';
import { getTemplate } from '../../entry/src/main/ets/model/MailTemplates.ts';
import { searchChat } from '../../desktop/chat-web.mjs';
import { futureScenario } from '../../desktop/future-web.mjs';
import { historyCommand, historyImage, historyQuery, historyView } from '../../desktop/history-web.mjs';
import { mailCommand } from '../../desktop/mail-web.mjs';
import { notebookView, ownerCommand } from '../../desktop/web-notebook.mjs';

const minute = 60_000;
const sampleImageId = `${'a'.repeat(64)}.png`;
const sampleFileId = `${'b'.repeat(64)}.file`;
const files = globalThis.__THIS_LIFE_DEMO_ART__;
delete globalThis.__THIS_LIFE_DEMO_ART__;
const samplePath = '/mail/open_leaf.png';
const justNow = Date.now();
const atDay = (days, hour = 12) => {
  const d = new Date(justNow); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0);
  return Math.min(d.getTime(), justNow - 1000);
};
let counter = 0;
let seedTime = justNow;
let revision = 0;
const unavailable = code => { throw new Error(code ?? 'NOT_FOUND'); };
const art = key => files[key] ?? '';
const demoFile = 'data:text/plain;charset=utf-8,' + encodeURIComponent('这是《此生》交互稿中的示例附件。没有上传任何本机文件。');

function fixture() {
  const book = freshBook();
  book.lifeIntroSeen = true;
  const note = (id, room, text, days, constructor = {}) => ({ id, room, text, at: atDay(days), kind:'text', ref:'', ...constructor });
  book.notes = [
    note('demo-life-older','life','傍晚绕去河边走了一小段。桥下的灯先亮起来。',-6),
    note('demo-life-collected','life','把窗边的一小块空白留出来，搁一盏晚上的灯。',-3),
    note('demo-books-one','books','《冬牧场》：先把这一页留下，周末接着读。',-2),
    note('demo-work-one','work','周五前把访谈提纲压到一页。',-2),
    note('demo-life-photo','life','信纸与铃兰 · 示例图片',-1,{kind:'photo',ref:sampleImageId}),
    note('demo-books-two','books','今天读了 25 页，记住了书里冬天的光。',-1),
    note('demo-daily','daily','晚饭后把书桌清出来。原来我还记得那封没写完的信。',-1,{diaryRevision:1}),
    note('demo-trace-card','work','整理访谈提纲',-1,{kind:'trace',ref:'demo-trace-work'}),
    note('demo-life-one','life','今天下楼买咖啡，在街角闻到桂花。',0,{at:atDay(0,8)}),
    note('demo-life-two','life','周末想把搁了很久的相册整理一下。',0,{at:atDay(0,10)})
  ];
  book.traces = [
    trace('demo-trace-read','读《冬牧场》','study',-4,32,'下次从第二章开始。'),
    trace('demo-trace-work','整理访谈提纲','work',-1,50,'列完问题，下一步排序。'),
    trace('demo-trace-missing','试着做相册目录','creative',-1,18,'中途被打断，时间还未确认。',false)
  ];
  book.mail = freshMail(book);
  book.mail.marked.push('demo-life-collected');
  const today = dateKey(justNow);
  const template = getTemplate('classic',book.mail.custom);
  book.mail.pages.push({id:'demo-day-invited',day:today,specialty:'',invited:true,revision:1,template,pending:false,
    draft:{sections:template.slots.map(slot=>({id:slot.id,title:slot.question,blocks:[]})),mood:0,recipient:'',extraAnswer:''}});
  const letter = (id, type, title, body, days, extra={}) => ({id,type,title,body,quote:'',day:dateKey(atDay(days)),sourceLabel:'此生',sourceKind:'',sourceId:'',read:false,folder:'in',starred:false,...extra});
  book.mail.letters.push(
    letter('demo-letter-today','future','给走慢一点的今天','今天不必把每件事都做完。\n\n如果还记得街角的桂花，今天已经有一个值得留下的位置。\n\n—— 过去的我',0,{sourceLabel:'过去的我'}),
    letter('demo-letter-old','recall','你给书桌留了一小块空白','翻到一条旧记录，也许想再看一次。',-1,{sourceKind:'record',sourceId:'demo-life-collected',quote:'把窗边的一小块空白留出来，搁一盏晚上的灯。',read:true,starred:true}),
    letter('demo-letter-later','future','等周末再看看', '把窗户打开一会儿，也算认真过了一天。',-2,{read:true,folder:'later',sourceLabel:'过去的我'}),
    letter('demo-letter-archive','future','下一个雨天再读', '不用急，这封信可以慢慢看。',-4,{read:true,folder:'archive',sourceLabel:'过去的我'})
  );
  const scheduledOn=new Date(`${today}T12:00:00Z`);
  scheduledOn.setUTCDate(scheduledOn.getUTCDate()+7);
  book.mail.scheduled.push({id:'demo-letter-scheduled',day:scheduledOn.toISOString().slice(0,10),title:'七天后，给自己',
    text:'看看相册整理到哪一页了。没整理完也没关系。',sealed:false,kind:'future',taskId:'',status:'pending'});
  return book;
}
function trace(id,title,drawer,days,m,bookmark,confirmed=true) {
  const to = atDay(days);
  return {id,title,drawer,task:'',at:to,spans:[{from:to-m*minute,to}],confirmed,bookmark};
}

const demoBook = fixture();
let memory = storedLife(demoBook);
const mailImages = id => id===sampleImageId;
const chatAssets = id => id===sampleFileId;
const app = new LifeApplication({load:()=>memory,save:next=>{memory=next;}}, {
  now:()=>seedTime ?? Date.now(), id:()=>`demo-${++counter}`, roll:()=>0.5,
  mailImageExists:mailImages, chatAssetExists:chatAssets
});
const seed = (op,fields={}) => {
  const outcome = app.runOwner({op,...fields});
  if(outcome.code!=='OK') throw new Error(`DEMO_SEED: ${op}: ${outcome.code}`);
  return outcome.entityId;
};
seedTime = atDay(-5);
seed('save_observation_answer',{targetId:'books',state:'answered',observationValues:{years:5,period:'年',rate:16}});
seed('save_observation_answer',{targetId:'life',state:'answered',observationValues:{birth:'1995-06-12',age:86}});
seedTime = atDay(-2);
seed('save_observation_answer',{targetId:'books',state:'answered',observationValues:{years:5,period:'年',rate:20}});
seed('bind_observation_source',{targetId:'books',roomId:'books',mode:'new',title:'读完的书',mergeSources:false});
seedTime = justNow;
seed('favorite_message',{targetId:'demo-life-collected',done:true});
seed('create_task',{title:'整理老照片里的春天',drawerId:'creative'});
seed('create_task',{title:'读完《冬牧场》',drawerId:'study'});
seed('create_task',{title:'把访谈提纲压到一页',drawerId:'work'});
seed('favorite_message',{targetId:'demo-life-collected',done:true});
seed('save_want_plan',{planWeek:dateKey(periodStart('本周',justNow)),capacity:12,allocations:[{drawerId:'study',hours:3},{drawerId:'creative',hours:4},{drawerId:'work',hours:2}]});
seed('schedule_letter',{expectedMailRevision:0,futureContent:{day:dateKey(atDay(-1)+7*86400000),title:'写给下周的我',text:'别忘了去河边走一小段。',sealed:true,kind:'future',taskId:''}});
seedTime = null;

export function demoAsset(path) {
  if (Object.hasOwn(files,path)) return art(path);
  const url = new URL(path,'https://life-preview.invalid');
  const id = url.searchParams.get('id');
  if (url.pathname==='/ui/v2/mail/image' && mailImages(id)) return art(samplePath);
  if (url.pathname==='/ui/v2/chat/asset' && chatAssets(id)) return demoFile;
  if (url.pathname==='/ui/v2/history/image') {
    const image = historyImage(app.ownerView(),Date.now(),id,Number(url.searchParams.get('index')));
    if(mailImages(image)) return art(samplePath);
  }
  // Never return a document-relative or network fallback URL.
  return art('/media/avatars_life_lily.png');
}

const version = () => `demo:${revision}:${dateKey(Date.now())}`;
const ok = payload => ({mode:'demo',revision:version(),payload});
const missing = () => unavailable('NOT_FOUND');
function command(input) {
  if(!input) return unavailable('INVALID_ARGUMENT');
  const result = app.runOwner(input);
  if(result.code!=='OK') return unavailable(result.code);
  if(result.changed) revision++;
  return {code:result.code,entityId:result.entityId};
}
function letters(now,day) {
  const view = mailView(app.ownerView(),now,day);
  return {...view,scheduled:view.scheduled.map(f=>f.sealed&&f.status==='pending'?{...f,text:''}:f)};
}
export async function demoRequest(path, options = {}) {
  const url = new URL(path,'https://life-preview.invalid');
  if (url.origin!=='https://life-preview.invalid') return unavailable('FORBIDDEN');
  const q = name => url.searchParams.get(name) ?? '';
  const now = Date.now(), get = !options.method || options.method==='GET';
  const input = () => options.method==='POST'&&typeof options.body==='string'?JSON.parse(options.body):undefined;
  const at = url.pathname;
  if(get){
    switch(at){
      case '/ui/v2/notebook':return ok(q('after')===version()?undefined:notebookView(app,now));
      case '/ui/v2/mail':return ok(q('after')===version()?undefined:letters(now,q('day')));
      case '/ui/v2/mail/month':return ok({sources:mailMonthSources(app.ownerView(),q('period'))});
      case '/ui/v2/mail/source':return ok(liveSource(app.ownerView(),q('id'))??missing());
      case '/ui/v2/mail/sealed':{
        const letter=app.ownerView().mail.scheduled.find(item=>item.id===q('id')&&item.sealed&&item.status==='pending');
        return letter?ok({text:letter.text}):missing();
      }
      case '/ui/v2/history':{
        const query=historyQuery(url.searchParams);
        if(!query)return unavailable('INVALID_ARGUMENT');
        return ok(historyView(app.ownerView(),now,query)??missing());
      }
      case '/ui/v2/chat/search':return ok(searchChat(app.ownerView(),q('q'),{roomId:q('room'),type:q('type'),day:q('day')})??unavailable('INVALID_ARGUMENT'));
      case '/ui/v2/search':{
        const matches=app.ownerSearchNotes(q('q')).filter(n=>n.room!=='daily'&&n.kind==='text');
        return ok({total:matches.length,matches:matches.slice(0,50).map(({id,room,text,at})=>({id,roomId:room,text,at}))});
      }
    }
  }
  if(options.method!=='POST') return missing();
  switch(at){
    case '/ui/v2/command':{
      const result=command(ownerCommand(input()));
      return ok({...result,notebook:notebookView(app,now)});
    }
    case '/ui/v2/mail/command':return ok({...command(mailCommand(input())),view:letters(now,q('day'))});
    case '/ui/v2/history/command':{
      const decoded=historyCommand(app.ownerView(),now,input());
      return decoded.command?ok(command(decoded.command)):unavailable(decoded.code);
    }
    case '/ui/v2/future/scenario':return ok({estimate:futureScenario(app.ownerView(),input(),now)??unavailable('INVALID_ARGUMENT')});
    case '/ui/v2/mail/image':return ok({id:sampleImageId});
    case '/ui/v2/chat/asset':return options.headers?.['Content-Type']==='application/octet-stream'?ok({id:sampleFileId}):unavailable('DEMO_DEVICE');
    default:return missing();
  }
}

// The preview has no capability to request a device permission, write to the
// clipboard, or show an OS notification. Keep UI states where appropriate.
export const demoNavigator = Object.freeze({});
export class DemoNotification {
  static permission = 'denied';
  static requestPermission(){return Promise.resolve('denied');}
  close(){}
}
export function installDemoFilePicker(){
  document.addEventListener('click',event=>{
    const input=event.target instanceof HTMLInputElement?event.target:null;
    if(!input||input.type!=='file')return;
    event.preventDefault();
    const selection=new DataTransfer();
    const opaqueFile=input.accept===''||input.accept==='*/*';
    if(opaqueFile)selection.items.add(new File(['这是演示附件。'],'此生示例附件.txt',{type:'text/plain'}));
    else if(!input.accept.startsWith('video/')||input.accept.includes('image/')) {
      const base64=art(samplePath).split(',')[1];
      const image=Uint8Array.from(atob(base64),b=>b.charCodeAt(0));
      selection.items.add(new File([image],'此生示例照片.png',{type:'image/png'}));
    }
    if(!selection.files.length)return;
    input.files=selection.files;
    queueMicrotask(()=>{input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));});
  },true);
}
