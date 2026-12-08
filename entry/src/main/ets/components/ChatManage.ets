import { ChatSound } from './ChatMedia';
import { mediaUri } from '../model/ChatMedia';
import { common } from '@kit.AbilityKit';
import { LifeBook, LifeNote, LifeRoom, LifeTask, LifeOpen, freshBook, stamp, dateKey, diaryDayAt } from '../model/Journal';
import { ChatConfig, ChatFact, ChatFavorite } from '../model/ChatTypes';
import { canLinkChatTask, chatFact, chatNoteLabel, chatState, defaultChat, fileChatCleanupCandidates, visibleChatNote } from '../model/Chat';
import { LifeDispatch, LifeOperation, unavailableLife } from '../model/LifeContracts';
import { diaryPhotoUri } from '../model/DiaryPhotos';
import { saveChatAttachment, isChatAttachment, isChatSystemMessage, canFavoriteChatMessage } from './ChatMessageActions';
import { mailView } from '../model/Mail';
import { LifeAction, LifeHint, LifeLine, LifePanel, INK, MUTED } from './Paper';

@Component
export struct LifeMessageDetail {
  @Prop journal:LifeBook=freshBook(); @Prop noteId:string=''; startMode:string='';
  dispatch:LifeDispatch=unavailableLife; open:LifeOpen=()=>{}; back:()=>void=()=>{};
  offerComputer:(id:string,quiet:boolean)=>void=()=>{};
  @State private mode:string=''; @State private feedback:string=''; @State private taskQuery:string='';
  @State private targetRoom:string='';
  aboutToAppear():void { this.mode=this.startMode; }
  private begin(mode:string):void { this.mode=mode; this.targetRoom=''; this.feedback=''; this.taskQuery=''; }
  private cancel():void { if(this.startMode)this.back();else this.begin(''); }
  private original():LifeNote|undefined {return visibleChatNote(this.journal,this.noteId);}
  private favorite():ChatFavorite|undefined {return this.journal.chat?.favorites.find(f=>f.id===this.noteId);}
  private subject():LifeNote|undefined {return this.original()??this.favorite()?.note;}
  private source(n:LifeNote):string {return n.sourceId||n.replyTo||chatFact(this.journal,n)?.sourceId||'';}
  private taskOf(n:LifeNote):LifeTask|undefined{
    const id=n.kind==='intent'?chatFact(this.journal,n)?.taskId:n.kind==='task'||n.kind==='task_completed'?n.ref:undefined;
    return id?this.journal.tasks.find(t=>t.id===id):undefined;
  }
  private tasks(n:LifeNote):LifeTask[]{
    const q=this.taskQuery.trim().toLowerCase();
    return this.journal.tasks.filter(t=>!t.done&&!this.journal.drawers.some(d=>d.id===t.drawer&&d.archived)&&
      (!q||t.title.toLowerCase().includes(q))&&!this.journal.chat?.facts.some(f=>f.kind==='intent'&&f.sourceId===n.id&&f.taskId===t.id&&
        this.journal.notes.some(x=>x.factId===f.id&&!x.hidden&&x.kind==='intent'))).slice(0,30);
  }
  private linkTask(n:LifeNote,t:LifeTask):void{
    const r=this.dispatch({op:'link_chat_task',roomId:n.room,targetId:n.id,taskId:t.id});
    if(r.code!=='OK'||!r.entityId){this.feedback='关联未保存。请检查原消息与事项。';return;}
    this.mode=''; if(this.startMode){this.getUIContext().getPromptAction().showToast({message:'已关联原事项。'});this.back();}
    else this.open('chatMessage',r.entityId);
  }
  private startTask(n:LifeNote,t:LifeTask):void{
    const c=this.journal.clock;
    if(c){if(c.task===t.id)this.open('now',c.room);else this.feedback='已有另一段计时，请先收工。';return;}
    const r=this.dispatch({op:'start_session',roomId:n.room,taskId:t.id,sourceId:n.id});
    if(r.code==='OK')this.open('roomNote',n.id);else this.feedback='无法开始这项计时，请检查事项是否仍可用。';
  }
  private photo(n:LifeNote):string {const ctx=this.getUIContext().getHostContext();return ctx?diaryPhotoUri(ctx.filesDir,n.ref):'';}
  private video(n:LifeNote):string {const ctx=this.getUIContext().getHostContext();return ctx?mediaUri(ctx.filesDir,n.ref):'';}
  private async saveFile(n:LifeNote):Promise<void> {
    const ctx=this.getUIContext().getHostContext() as common.UIAbilityContext;
    try {
      const saved=await saveChatAttachment(ctx,n);
      if(saved)this.feedback='已另存附件。';
    }
    catch {this.feedback='未能另存。附件可能不在本机。';}
  }
  private modify(op:LifeOperation,destination:string=''):void {
    const r=this.dispatch({op:op,targetId:this.noteId,destinationId:destination||undefined,done:op==='favorite_message'?!this.favorite():true});
    if(r.code!=='OK'){this.feedback='操作未保存；请检查来源和目标聊天后重试。';return;}
    this.mode='';
    if(op==='remove_chat_message'||op==='purge_chat_message'){this.back();return;}
    this.feedback=op==='forward_message'?'已转发一条引用，原记录未复制。':op==='move_message'?'已移动原消息；已有事实没有重记。':op==='unlink_chat_task'?'已解除本卡与事项的关联。':'已更新收藏。';
    if(this.startMode){this.getUIContext().getPromptAction().showToast({message:this.feedback});this.back();}
  }
  private destinations(n:LifeNote):LifeRoom[] {return this.journal.rooms.filter(r=>r.id!==n.room&&r.id!=='daily'&&r.id!=='files'&&!this.journal.chat?.configs.some(c=>c.roomId===r.id&&c.hidden));}
  @Builder detail(n:LifeNote) {
    LifePanel({heading:this.original()?'消息详情':'收藏时的快照'}) {
      LifeHint({label:stamp(n.at)+' · '+(this.journal.rooms.find(r=>r.id===n.room)?.title??'原聊天不可用')})
      if(n.kind==='photo'&&this.photo(n)) Image(this.photo(n)).width('100%').constraintSize({maxHeight:360}).objectFit(ImageFit.Contain).accessibilityText('照片大图')
      if(n.kind==='voice')ChatSound({asset:n.ref})
      if(n.kind==='video'){
        if(this.video(n))Video({src:this.video(n)}).width('100%').height(220).controls(true).autoPlay(false)
        else LifeHint({label:'本机没有这段视频，无法播放。'})
      }
      Text(this.original()?chatNoteLabel(this.journal,n):n.text).width('100%').fontSize(17).lineHeight(26).fontColor(INK).copyOption(CopyOptions.LocalDevice).padding(14)
      if(n.kind==='reminder'&&chatFact(this.journal,n)?.dueAt) LifeHint({label:(chatFact(this.journal,n)!.delivered?'已到时 · ':'提醒时间 · ')+stamp(chatFact(this.journal,n)!.dueAt)})
      if(n.kind==='thing'&&chatFact(this.journal,n)?.detail) LifeHint({label:'记录位置 · '+chatFact(this.journal,n)!.detail})
      if(n.replyText) LifeHint({label:'引用片段：'+n.replyText})
      if(this.source(n)) {
        if(visibleChatNote(this.journal,this.source(n))) LifeLine({label:'回到被引用的原消息',action:()=>this.open('roomNote',this.source(n))})
        else LifeHint({label:'被引用的原消息已不可用。'})
      }
      if(this.original()&&(n.kind==='photo'||n.kind==='file')&&!n.factId&&!n.sourceId) LifeLine({label:'发到已连接的电脑',controlId:'chat-send-computer',action:()=>this.offerComputer(n.id,false)})
      if(isChatAttachment(n)) LifeLine({label:n.kind==='file'?'另存文件':n.kind==='photo'?'另存照片':'另存媒体',icon:'files',action:()=>{void this.saveFile(n);}})
      if(this.original()) LifeLine({label:'在聊天中定位',icon:'chat',controlId:'chat-message-locate',action:()=>this.open('roomNote',n.id)})
      else LifeHint({label:'原消息已移除或不可见；这里只读收藏快照。'})
    }
    LifePanel({heading:'管理消息'}) {
      if(this.favorite() || this.original() && canFavoriteChatMessage(n))
        LifeLine({label:this.favorite()?'取消收藏':'收藏消息',controlId:'chat-message-star',action:()=>this.modify('favorite_message')})
      if(this.original()) {
        if(canLinkChatTask(this.journal,n))LifeLine({label:'关联已有事项',controlId:'chat-link-existing',action:()=>this.begin('linkTask')})
        if(n.kind==='text') LifeLine({label:'编辑文字',action:()=>this.open('editNote',n.id)})
        if(!isChatSystemMessage(n)) {
          LifeLine({label:'转发引用',controlId:'chat-forward',action:()=>this.open('chatAction','forward|'+n.id)})
          LifeLine({label:'移动到另一个聊天',controlId:'chat-move',action:()=>this.open('chatAction','move|'+n.id)})
        }
        LifeLine({label:'从聊天移除',controlId:'chat-remove',action:()=>this.open('chatAction','remove|'+n.id)})
      }
      if(!isChatSystemMessage(n)) LifeLine({label:'永久清除…',controlId:'chat-purge',action:()=>this.open('chatAction','purge|'+n.id)})
    }
    if(this.taskOf(n)&&this.original()) LifePanel({heading:'关联事项'}) {
      LifeLine({label:this.taskOf(n)!.title,detail:this.taskOf(n)!.done?'已完成':'打开同一个事项',action:()=>this.open('task',this.taskOf(n)!.id)})
      if(!this.taskOf(n)!.done)LifeLine({label:this.journal.clock?.task===this.taskOf(n)!.id?'回到此刻':'在聊天中开始计时',controlId:'chat-task-start',action:()=>this.startTask(n,this.taskOf(n)!)})
      if(n.kind==='intent')LifeLine({label:'解除事项关联…',action:()=>this.open('chatAction','unlinkTask|'+n.id)})
    }
  }
  @Builder actionPanel(n:LifeNote) {
    if(this.mode==='linkTask'){
      LifePanel({heading:'关联一个已有事项'}){
        LifeHint({label:'只建立关联，不复制事项。这里显示最多 30 项，可输入标题筛选。'})
        TextInput({text:this.taskQuery,placeholder:'查找事项'}).onChange(s=>{this.taskQuery=s;})
        ForEach(this.tasks(n),(t:LifeTask)=>{LifeLine({label:t.title,detail:this.journal.drawers.find(d=>d.id===t.drawer)?.title??'',action:()=>this.linkTask(n,t)})},(t:LifeTask):string=>t.id)
        if(!this.tasks(n).length)LifeHint({label:'没有未关联的可用事项。'})
        LifeAction({label:'取消',action:()=>this.cancel()}).margin(12)
      }
    }else if(this.mode==='unlinkTask'){
      LifePanel({heading:'解除事项关联？'}){
        LifeHint({label:'只解除本卡与事项的关联，不删除原事项和时迹。'})
        Row({space:8}){
          LifeAction({label:'取消',action:()=>this.cancel()})
          LifeAction({label:'确认解除',action:()=>this.modify('unlink_chat_task')})
        }.padding(12)
      }
    }else if(this.mode==='forward'||this.mode==='move') {
      LifePanel({heading:'选择目标聊天'}) {
        LifeHint({label:this.mode==='forward'?'转发只创建引用，不新增原始业务事实。':'保留原消息 ID，已有计数、时迹和事项归属不变。'})
        ForEach(this.destinations(n),(r:LifeRoom)=>{
          LifeLine({label:r.title,detail:this.targetRoom===r.id?'已选中':'',controlId:'chat-destination-'+r.id,action:()=>{this.targetRoom=r.id;}})
        },(r:LifeRoom):string=>r.id)
        if(!this.destinations(n).length) LifeHint({label:'没有可用的目标聊天。'})
        Row({space:8}) {
          LifeAction({label:'取消',action:()=>this.cancel()})
          LifeAction({label:this.mode==='forward'?'确认转发':'确认移动',controlId:'chat-confirm-transfer',primary:true,
            inactive:!this.targetRoom,action:()=>this.modify(this.mode==='forward'?'forward_message':'move_message',this.targetRoom)})
        }.padding(12)
      }
    } else if(this.mode) {
      LifePanel({heading:this.mode==='remove'?'从聊天移除这条消息？':'永久清除这条消息？'}) {
        LifeHint({label:this.mode==='remove'?'只从聊天中移除；保留收藏、已有快照和独立记录。':'不可撤销。相关转发、引用片段、收藏、日记素材和回忆来信可能一并清理；原消息关联的事实也可能受影响。'})
        Row({space:8}) {
          LifeAction({label:'取消',action:()=>this.cancel()})
          LifeAction({label:this.mode==='remove'?'确认移除':'确认永久清除',controlId:'chat-confirm-remove',primary:true,action:()=>this.modify(this.mode==='remove'?'remove_chat_message':'purge_chat_message')})
        }.padding(12)
      }
    }
  }
  build() {
    Column({space:12}) {
      if(this.subject()) {
        if(this.startMode) LifeHint({label:chatNoteLabel(this.journal,this.subject()!).slice(0,120)})
        else this.detail(this.subject()!)
        if(this.mode) this.actionPanel(this.subject()!)
      } else LifeHint({label:'找不到这条消息。'})
      if(this.feedback)LifeHint({label:this.feedback})
    }.width('100%')
  }
}

@Component
export struct LifeChatCleanup {
  @Prop journal:LifeBook=freshBook(); dispatch:LifeDispatch=unavailableLife;
  @State private feedback:string='';
  private items():LifeNote[]{return fileChatCleanupCandidates(this.journal);}
  private execute():void {
    const r=this.dispatch({op:'clear_file_chat',done:true});
    this.feedback=r.code==='OK'?'已从文件助手移除未保留的附件。':'清理未保存，请重试。';
  }
  build(){
    Column({space:12}) {
      LifePanel({heading:'本次清理范围'}) {
        LifeHint({label:String(this.items().length)+' 条。已收藏、标为日记素材的附件保留。本次只从文件助手列表移除，不清除其他页面的引用或抹掉文件。'})
        ForEach(this.items(),(n:LifeNote)=>{LifeHint({label:n.text+' · '+stamp(n.at)})},(n:LifeNote):string=>n.id)
      }
      LifeAction({label:'确认移除未保留附件',inactive:!this.items().length,primary:true,action:()=>this.execute()})
      if(this.feedback)LifeHint({label:this.feedback})
    }.width('100%')
  }
}

@Component
export struct LifeChatSettings {
  @Prop journal:LifeBook=freshBook(); @Prop roomId:string=''; shortcutsOnly:boolean=false; dispatch:LifeDispatch=unavailableLife; back:()=>void=()=>{};
  @State private form:ChatConfig=defaultChat(''); @State private titleText:string=''; @State private feedback:string='';
  @State private material:boolean=false; @State private recall:boolean=false;
  private mailRevision:number=0;
  aboutToAppear():void {
    this.titleText=this.journal.rooms.find(r=>r.id===this.roomId)?.title??'';
    this.form=JSON.parse(JSON.stringify(chatState(this.journal).configs.find(c=>c.roomId===this.roomId)??defaultChat(this.roomId))) as ChatConfig;
    const v=mailView(this.journal,Date.now(),'');this.mailRevision=v.prefsRevision;
    this.material=!v.prefs.materialExcluded.includes(this.roomId);this.recall=!v.prefs.recallExcludedRooms.includes(this.roomId);
  }
  private selectBackground(bg:string):void {const next=JSON.parse(JSON.stringify(this.form)) as ChatConfig;next.background=bg;next.backgroundAsset='';this.form=next;}
  private toggleObservations():void {
    const next=JSON.parse(JSON.stringify(this.form)) as ChatConfig;
    next.observations=!next.observations;this.form=next;
  }
  private changeShortcut(k:string):void{
    const next=JSON.parse(JSON.stringify(this.form)) as ChatConfig;
    if(next.shortcuts.includes(k))next.shortcuts=next.shortcuts.filter(x=>x!==k);
    else if(next.shortcuts.length<3)next.shortcuts=next.shortcuts.concat([k]);
    else {this.feedback='最多三个快捷入口，先取消一个。';return;}
    this.feedback='';this.form=next;
  }
  private save():void {
    if(this.shortcutsOnly){
      const saved=this.dispatch({op:'configure_chat',roomId:this.roomId,title:this.titleText,chatConfig:this.form});
      if(saved.code==='OK')this.back();else this.feedback='快捷工具未保存。请返回后重试。';
      return;
    }
    const r=this.dispatch({op:'configure_chat',roomId:this.roomId,title:this.titleText,chatConfig:this.form,chatMaterial:this.material,chatRecall:this.recall,expectedMailRevision:this.mailRevision});
    if(r.code==='OK')this.back();else this.feedback=r.code==='CONFLICT'?'设置已在别处更改，请返回后重新打开。':'没有保存。请检查名称或已绑定内容。';
  }
  build(){
    Column({space:12}) {
      if(!this.shortcutsOnly) LifePanel({heading:'聊天名称'}) {
        TextInput({text:this.titleText,placeholder:'名称'}).maxLength(80).onChange((s:string)=>{this.titleText=s;}).padding(14)
      }
      if(!this.shortcutsOnly) LifePanel({heading:'聊天背景'}) {
        Flex({wrap:FlexWrap.Wrap}) {
          ForEach(['paper','plain','sage','rose'],(bg:string,i:number)=>{
            LifeAction({label:['格纸','浅白','青绿','浅粉'][i],primary:this.form.background===bg,action:()=>this.selectBackground(bg)}).margin({right:6,bottom:6})
          },(bg:string):string=>bg)
        }.padding(12)
      }
      if(this.shortcutsOnly||this.roomId!=='files') LifePanel({heading:'输入栏快捷入口'}){
        LifeHint({label:this.roomId==='files'?'最多三个快捷入口。':'最多三个。计数快捷入口需要先绑定一个普通计数器。'})
        Flex({wrap:FlexWrap.Wrap}){
          ForEach(this.roomId==='files'?['timer','photo','camera','file','diary']:['timer','photo','camera','file','diary','count','intent'],(k:string,i:number)=>{
            LifeAction({label:['计时','相册','拍摄','文件','日记','计数','事项'][i],primary:this.form.shortcuts.includes(k),action:()=>this.changeShortcut(k)}).margin({right:5,bottom:5})
          },(k:string):string=>k)
        }.padding(12)
      }
      if(!this.shortcutsOnly&&this.roomId!=='files') LifePanel({heading:'聊天观察'}) {
        LifeAction({label:'每周时迹观察 · '+(this.form.observations?'开启':'关闭'),controlId:'chat-observations',action:()=>this.toggleObservations()}).margin(8)
        LifeHint({label:'满足记录条件时，在本聊天发送一条时迹观察。关闭不移除已经收到的消息。'})
      }
      if(!this.shortcutsOnly&&this.roomId!=='files') LifePanel({heading:'来源授权'}) {
        LifeAction({label:'日记素材 · '+(this.material?'允许':'排除'),action:()=>{this.material=!this.material;}}).margin(8)
        LifeAction({label:'回忆素材 · '+(this.recall?'允许':'排除'),action:()=>{this.recall=!this.recall;}}).margin(8)
        LifeHint({label:'只改变之后的候选范围，不改已保存的日记或已收到的来信。'})
      }
      LifeAction({label:this.shortcutsOnly?'保存快捷工具':'保存聊天设置',primary:true,action:()=>this.save()})
      if(this.feedback)LifeHint({label:this.feedback})
    }.width('100%')
  }
}

@Component
export struct LifeMessageFollowup {
  @Prop journal:LifeBook=freshBook(); noteId:string=''; placeMode:boolean=false;
  dispatch:LifeDispatch=unavailableLife; back:()=>void=()=>{};
  @State private caption:string=''; @State private placeText:string=''; @State private dayText:string='';
  @State private selectedHour:number=0; @State private selectedMinute:number=0; @State private feedback:string='';
  private note():LifeNote|undefined { return visibleChatNote(this.journal,this.noteId); }
  private fact():ChatFact|undefined { const n=this.note();return n?chatFact(this.journal,n):undefined; }
  aboutToAppear():void {
    const rounded=new Date(Date.now()+3600000);rounded.setSeconds(0,0);
    this.dayText=dateKey(rounded.getTime());this.selectedHour=rounded.getHours();this.selectedMinute=rounded.getMinutes();
    this.caption=this.note()?.text.slice(0,4000)??''; this.placeText='';
  }
  private pickedTime():Date {
    const at=new Date(diaryDayAt(this.dayText));at.setHours(this.selectedHour,this.selectedMinute,0,0);return at;
  }
  private commit():void {
    const n=this.note(), f=this.fact();
    if (!n || n.room==='files' || isChatSystemMessage(n)) { this.feedback='原消息已不可用或不支持此操作。'; return; }
    const dueAt=this.pickedTime().getTime(), title=this.placeMode?f?.title??'':this.caption.trim();
    if(this.placeMode && (!f?.objectId || !this.placeText.trim())) { this.feedback='请输入新的位置。';return; }
    if(!this.placeMode && (!title || !Number.isFinite(dueAt) || dueAt<=Date.now())) {
      this.feedback='请写一条提醒，并选择未来的日期和时间。';return;
    }
    const r=this.dispatch({op:'capture_chat_record',roomId:n.room,targetId:n.id,title:title,
      captureRecord:{kind:this.placeMode?'thing':'reminder',detail:this.placeMode?this.placeText.trim():'',comment:'',
        objectId:this.placeMode?f?.objectId??'':'',dueAt:this.placeMode?0:dueAt}});
    if(r.code!=='OK'){this.feedback='未保存，请检查日期、位置和来源后重试。';return;}
    this.getUIContext().getPromptAction().showToast({message:this.placeMode?'已更新物品位置':'已设置聊天提醒'});this.back();
  }
  build() {
    Column({space:12}) {
      if (this.note() && (!this.placeMode || this.fact()?.objectId)) {
        LifeHint({label:'原消息 · '+this.note()!.text.slice(0,120)})
        if(this.placeMode) LifePanel({heading:'物品 · '+(this.fact()?.title??'')}) {
          if(this.fact()?.detail) LifeHint({label:'这条记录的位置 · '+this.fact()!.detail})
          TextInput({text:this.placeText,placeholder:'现在放在哪里？'}).maxLength(600).id('chat-new-place')
            .onChange((text:string)=>{this.placeText=text;}).margin(12)
          LifeHint({label:'追加一条位置记录，保留原记录和同一个物品。'})
        }
        else LifePanel({heading:'到时发到原聊天'}) {
          TextArea({text:this.caption,placeholder:'提醒我做什么？'}).maxLength(4000).id('chat-reminder-caption').margin(12)
            .onChange((text:string)=>{this.caption=text;})
          CalendarPicker({selected:new Date(diaryDayAt(this.dayText))}).margin(12)
            .onChange((value:Date)=>{this.dayText=dateKey(value.getTime());})
          TimePicker({selected:this.pickedTime()}).useMilitaryTime(true).height(132).margin(12)
            .onChange((value:TimePickerResult)=>{this.selectedHour=value.hour;this.selectedMinute=value.minute;})
          LifeHint({label:'应用未运行时会在下次打开后补发到聊天。'})
        }
        LifeAction({label:this.placeMode?'保存位置':'保存提醒',controlId:'chat-save-followup',primary:true,action:()=>this.commit()})
      } else LifeHint({label:'这条消息已不可用，无法继续操作。'})
      if(this.feedback) LifeHint({label:this.feedback})
    }.width('100%')
  }
}

@Component
export struct LifeHiddenChats {
  @Prop journal:LifeBook=freshBook(); dispatch:LifeDispatch=unavailableLife;
  private rooms():LifeRoom[] {return this.journal.rooms.filter(r=>this.journal.chat?.configs.some(c=>c.roomId===r.id&&c.hidden));}
  build(){
    LifePanel({heading:'隐藏的聊天'}) {
      LifeHint({label:'恢复后重新显示在聊天列表。隐藏不会清空聊天。'})
      if(!this.rooms().length)LifeHint({label:'没有隐藏的聊天。'})
      ForEach(this.rooms(),(r:LifeRoom)=>{
        LifeLine({label:r.title,detail:'点此恢复',action:()=>{this.dispatch({op:'hide_chat',roomId:r.id,done:false});}})
      },(r:LifeRoom):string=>r.id)
    }
  }
}
