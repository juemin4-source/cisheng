import { DiarySearchHit } from '../model/MailTypes';
import { diarySummary } from './DailyMail';
import { LifeSearchNotes } from '../model/LifeContracts';
import { LifeBook, LifeOpen, LifeRoom, LifeTask, LifeNote, LifeDrawer, freshBook, dateKey, stamp } from '../model/Journal';
import { visibleChatNote } from '../model/Chat';
import { ChatFavorite } from '../model/ChatTypes';
import { LifeAction, LifePanel, LifeHint, LifeLine, CARD, LINE, INK } from './Paper';
import { LifeDesignPreferences, defaultDesignPreferences, designTone, designSize } from '../model/DesignPreferences';

export interface SearchState { text:string; filter:string; y:number }
export function emptySearch():SearchState {return {text:'',filter:'all',y:0};}
const types:string[]=['all','text','media','record'];
const labels:string[]=['全部','文字','附件','时迹与记录'];
function matchesType(n:LifeNote, kind:string):boolean {
  const media=['file','photo','voice','video'].includes(n.kind);
  return kind==='all'||(kind==='text'&&['text','reference'].includes(n.kind))||(kind==='media'&&media)||
    (kind==='record'&&['task','trace','count','want_fact','intent'].includes(n.kind));
}
@Component
export struct LifeSearch {
  @StorageProp('lifeDesignPrefs') designPrefs:LifeDesignPreferences=defaultDesignPreferences();
  searchNotes: LifeSearchNotes = () => [];
  searchDiaries: (query: string) => DiarySearchHit[] = () => [];
  @Prop journal:LifeBook=freshBook(); @Prop roomKey:string=''; @Prop favorites:boolean=false;
  open:LifeOpen=()=>{}; showAllFavorites:()=>void=()=>{};
  @State private queryText:string=''; @State private filter:string='all';
  initial:SearchState=emptySearch(); remember:(text:string,filter:string)=>void=()=>{};
  aboutToAppear():void{this.queryText=this.initial.text;this.filter=this.initial.filter;}
  private match(text:string):boolean{return text.toLowerCase().includes(this.queryText.trim().toLowerCase());}
  private all():boolean{return !this.roomKey&&!this.favorites&&this.filter==='all';}
  private notes():LifeNote[]{return this.favorites?[]:this.searchNotes(this.queryText).filter(n=>(!this.roomKey||n.room===this.roomKey)&&matchesType(n,this.filter)&&!!visibleChatNote(this.journal,n.id));}
  private favoriteRoom(f:ChatFavorite):string{return visibleChatNote(this.journal,f.id)?.room??f.note.room;}
  private roomTitle(id:string):string{return this.journal.rooms.find(r=>r.id===id)?.title??'原聊天不可用';}
  private saved():ChatFavorite[]{return (this.journal.chat?.favorites??[]).filter(f=>
    (!this.roomKey||this.favoriteRoom(f)===this.roomKey)&&matchesType(f.note,this.filter)&&
    (this.match(f.note.text)||this.match(this.roomTitle(this.favoriteRoom(f))))).reverse().sort((a,b)=>b.at-a.at);}
  private favoriteDetail(f:ChatFavorite):string{
    return this.roomTitle(this.favoriteRoom(f))+' · 收藏于 '+dateKey(f.at)+(visibleChatNote(this.journal,f.id)?'':' · 收藏快照');
  }
  @Builder favoriteResults(){
    LifePanel({heading:(this.roomKey?'本聊天的收藏':'聊天收藏')+' · '+this.saved().length+' 条'}){
      ForEach(this.saved(),(f:ChatFavorite)=>{
        LifeLine({icon:'star',label:f.note.text||'收藏的消息',detail:this.favoriteDetail(f),action:()=>this.open('chatMessage',f.id)})
      },(f:ChatFavorite):string=>f.id+':'+this.favoriteDetail(f))
      if(!this.saved().length)LifeHint({label:this.filter!=='all'||this.queryText.trim()?'没有符合条件的收藏。':
        this.roomKey?'这段聊天还没有收藏。':'还没有聊天收藏。长按一条消息，选择「收藏」，以后就能在这里找到。'})
    }
  }
  private rooms():LifeRoom[]{return this.all()?this.journal.rooms.filter(r=>this.match(r.title)&&!this.journal.chat?.configs.some(c=>c.roomId===r.id&&c.hidden)):[];}
  private drawers():LifeDrawer[]{return this.all()?this.journal.drawers.filter(d=>this.match(d.title)):[];}
  private tasks():LifeTask[]{return this.all()?this.journal.tasks.filter(t=>this.match(t.title)):[];}
  private diaries():DiarySearchHit[]{return this.all()?this.searchDiaries(this.queryText):[];}
  build(){Column({space:10}){
    if(this.favorites&&this.roomKey){
      Row({space:8}){
        Text('仅看「'+this.roomTitle(this.roomKey)+'」').layoutWeight(1).maxLines(1).textOverflow({overflow:TextOverflow.Ellipsis})
          .fontSize(designSize(this.designPrefs.size).label).fontColor(designTone(this.designPrefs.tone).muted)
        LifeAction({label:'查看全部',controlId:'favorites-show-all',action:this.showAllFavorites})
      }.width('100%')
    }
    TextInput({text:this.queryText,placeholder:this.favorites?'搜索收藏或来源聊天':this.roomKey?'搜索当前聊天':'搜索空间、记录、抽屉或事项'})
      .backgroundColor(this.favorites?designTone(this.designPrefs.tone).surface:CARD).fontColor(this.favorites?designTone(this.designPrefs.tone).ink:INK)
      .border({radius:22,width:1,color:this.favorites?designTone(this.designPrefs.tone).line:LINE}).height(44).id('search-query')
      .onChange((s:string)=>{this.queryText=s;this.remember(s,this.filter);})
    Flex({wrap:FlexWrap.Wrap}) {
      ForEach(types,(t:string,i:number)=>{LifeAction({label:labels[i],primary:this.filter===t,controlId:'search-filter-'+t,
        action:()=>{this.filter=t;this.remember(this.queryText,t);}}).margin({right:6,bottom:4})},(t:string):string=>t)
    }.width('100%')
    if(this.favorites)this.favoriteResults()
    else LifePanel({heading:this.roomKey?'当前聊天的搜索结果':'搜索结果'}){
      if(!this.queryText.trim())LifeHint({label:'输入关键词，只搜索这台设备上的内容。'})
      else {
        ForEach(this.rooms(),(r:LifeRoom)=>{LifeLine({icon:r.art,label:r.title,detail:'聊天空间',action:()=>this.open('room',r.id)})},(r:LifeRoom):string=>'r'+r.id)
        ForEach(this.drawers(),(d:LifeDrawer)=>{LifeLine({icon:d.art,label:d.title,detail:'抽屉',action:()=>this.open('drawer',d.id)})},(d:LifeDrawer):string=>'d'+d.id)
        ForEach(this.tasks(),(t:LifeTask)=>{LifeLine({label:t.title,detail:'想做的事',action:()=>this.open('task',t.id)})},(t:LifeTask):string=>'t'+t.id)
        ForEach(this.notes(),(n:LifeNote)=>{LifeLine({label:n.text,detail:stamp(n.at)+' · '+(this.journal.rooms.find(r=>r.id===n.room)?.title??''),action:()=>this.open('roomNote',n.id)})},(n:LifeNote):string=>'n'+n.id)
        ForEach(this.diaries(),(p:DiarySearchHit)=>{LifeLine({icon:'mail',label:p.specialty?p.templateName+' · '+p.day:p.day,detail:diarySummary(p.content),action:()=>this.open('diaryRead',p.id)})},(p:DiarySearchHit):string=>'diary'+p.id)
        if(!this.rooms().length&&!this.drawers().length&&!this.tasks().length&&!this.notes().length&&!this.diaries().length)LifeHint({label:'没有找到匹配的内容。'})
      }
    }
  }.width('100%')}
}
