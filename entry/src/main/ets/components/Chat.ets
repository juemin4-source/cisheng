import { EngineState } from '../model/LifeEngineTypes';
import { emptyLifeEngine } from '../model/LifeEngine';
import { canRespondToEngineNote, enginePresetForNote } from '../model/EnginePresetView';
import { DelegationOccurrence, DelegationState } from '../model/DelegationTypes';
import { emptyDelegations } from '../model/Delegations';
import { canRespondToPresetNote, presetOccurrenceForNote } from '../model/LifePresets';
import { mayMarkDiarySource } from '../model/Mail';
import { LifeDesignPreferences, defaultDesignPreferences, designTone, designSize } from '../model/DesignPreferences';
import { common } from '@kit.AbilityKit';
import { BaseItemInfo, photoAccessHelper, PhotoSource, RecentPhotoComponent, RecentPhotoOptions } from '@kit.MediaLibraryKit';
import { deviceInfo, pasteboard } from '@kit.BasicServicesKit';
import { LifeBook, LifeRoom, LifeNote, LifeOpen, freshBook, orderedRooms, stamp, dateKey, diaryDayAt } from '../model/Journal';
import { ChatCounter } from '../model/ChatTypes';
import { canLinkChatTask, chatFact, chatNoteLabel, defaultChat, visibleChatNote } from '../model/Chat';
import { canConnectRoom, linkedDrawers, linkedGoals, roomDrawerConfig } from '../model/ChatDrawers';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { unreadProactive } from '../model/Proactive';
import { LifeChatLine, chatTimeline } from '../model/ChatTimeline';
import { pickChatDocuments, importChatDocument, discardChatDocument } from '../model/Attachments';
import { saveChatAttachment, isChatAttachment, isChatSystemMessage, canFavoriteChatMessage } from './ChatMessageActions';
import { diaryPhotoUri, pickChatPhotos, importChatPhoto, takeChatPhoto } from '../model/DiaryPhotos';
import { LifeAction, LifeLine, LifePanel, LifeHint, LifePortrait, art } from './Paper';
import { futureFactKeyForNote, futureToolsForRoom } from './FutureRecords';
import { wantState } from '../model/WantDo';
import { WantFact } from '../model/WantDoTypes';
import { takeChatVideo } from '../model/ChatMedia';
import { ChatPhotoThumbnail } from './ChatMedia';
import { ChatClockStrip } from './Now';
import { CHAT_PAPER, CHAT_OUT, CHAT_IN } from './DesignTokens';
import { LIFE_SCROLL_EDGE_OPTIONS, LifeMotionTrack, lifeMotionReduced, lifeScrollEdge, lifeTapEffect, nextLifeFrame } from './LifeMotion';

@Component
export struct ChatHome {
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop journal: LifeBook = freshBook(); open: LifeOpen = () => {};

  private last(room: string): LifeNote | undefined {
    for (let i = this.journal.notes.length - 1; i >= 0; i--) {
      const n = this.journal.notes[i];
      if (n.room === room&&!n.hidden) return n;
    }
    return undefined;
  }
  private snippet(room: string): string {
    if (room === 'daily') return '打开今天的信，或回看以前的日记';
    return this.last(room)?.text ?? '还没有消息';
  }

  build() {
    Column({ space: 12 }) {
      Row({ space: 8 }) {
        Button({ type: ButtonType.Capsule }) {
          Row({ space: 8 }) {
            Image(art('search')).width(18).height(18).accessibilityLevel('no')
            Text('搜索聊天、记录、素材').fontSize(designSize(this.designPrefs.size).body).fontColor(designTone(this.designPrefs.tone).muted)
              .maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis }).layoutWeight(1)
          }.width('100%').padding({ left: 16, right: 16 })
        }.height(44).layoutWeight(1).padding(0).backgroundColor(designTone(this.designPrefs.tone).surface).border({ width: 1, color: designTone(this.designPrefs.tone).line })
          .accessibilityText('搜索').onClick(() => this.open('search', ''))
        LifeAction({ label: '曾经', controlId: 'history-entry', action: () => this.open('past', '') })
      }.width('100%')
      if (this.journal.chat?.configs.some(c => c.hidden)) {
        Row() { LifeAction({ label: '隐藏的聊天', action: () => this.open('hiddenChats', '') }) }.width('100%')
      }
      LifePanel(){LifeLine({label:'我的生活',detail:'PLUS · 私人生活助手',icon:'life',controlId:'my-life-entry',action:()=>this.open('myLife','')})}
      LifePanel({ heading: '聊天 · 我的空间' }) {
        Column() {
          ForEach(orderedRooms(this.journal), (r: LifeRoom, i: number) => {
            if (i > 0) Row().height(0.5).width('100%').backgroundColor(designTone(this.designPrefs.tone).line)
            Button({ type: ButtonType.Normal }) {
              Row({ space: 10 }) {
                LifePortrait({ kind: r.art })
                Column({ space: 4 }) {
                  Row({ space: 6 }) {
                    Text(r.title).fontSize(designSize(this.designPrefs.size).body + 1).fontWeight(FontWeight.Bold).fontColor(designTone(this.designPrefs.tone).ink).maxLines(1)
                      .textOverflow({ overflow: TextOverflow.Ellipsis })
                    if (r.id === 'life') {
                      Text('置顶').fontSize(10).fontColor(designTone(this.designPrefs.tone).action).padding({ left: 5, right: 5 }).backgroundColor(designTone(this.designPrefs.tone).soft).borderRadius(9)
                    }
                  }.alignItems(VerticalAlign.Center)
                  Text(this.snippet(r.id)).fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).muted).maxLines(1).textOverflow({ overflow: TextOverflow.Ellipsis })
                }.layoutWeight(1).alignItems(HorizontalAlign.Start)
                Column({ space: 4 }) {
                  if (r.id !== 'daily' && this.last(r.id)) {
                    Text(stamp(this.last(r.id)!.at)).fontSize(10).fontColor(designTone(this.designPrefs.tone).muted).maxLines(1)
                  }
                  if (r.id === 'life' && unreadProactive(this.journal) > 0) {
                    Text(String(unreadProactive(this.journal))).fontSize(11).fontColor(Color.White).backgroundColor(designTone(this.designPrefs.tone).action)
                      .padding({ left: 6, right: 6, top: 2, bottom: 2 }).borderRadius(10)
                  }
                }.alignItems(HorizontalAlign.End)
              }.width('100%').constraintSize({ minHeight: 64 })
            }.width('100%').padding(0).backgroundColor(designTone(this.designPrefs.tone).surface).borderRadius(0)
              .accessibilityText(r.title + (r.id === 'life' && unreadProactive(this.journal) > 0 ? '，' + unreadProactive(this.journal) + ' 条未读' : ''))
              .clickEffect(lifeTapEffect(this.designPrefs, this.systemMotion, true))
              .onClick(() => this.open(r.id === 'daily' ? 'daily' : 'room', r.id))
          }, (r: LifeRoom): string => r.id)
        }.width('100%').padding({ left: 16, right: 16, bottom: 8 })
      }
    }.width('100%')
  }
}

@Component
export struct LifeChat {
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop @Watch('onJournalChanged') journal: LifeBook = freshBook();
  @Prop engine:EngineState=emptyLifeEngine();
  @Prop presetReminders:DelegationState=emptyDelegations();
  @Prop showIntro: boolean = false;
  @Prop roomTitle: string = '生活';
  roomId: string = 'life'; focusNoteId: string = ''; resumeNoteId: string = '';
  dispatch: LifeDispatch = unavailableLife;
  open: LifeOpen = () => {};
  @State draftText: string = '';
  @State private replyId:string='';
  @State private expandedPresetNote:string='';
  getReply: (room:string)=>string = () => '';
  saveReply: (room:string,id:string)=>void = () => {};
  getDraft: (room: string) => string = () => '';
  saveDraft: (room: string, text: string) => void = () => {};
  noteVisible: (id: string) => void = () => {};
  registerPanelBack: (action: () => boolean) => void = () => {};
  @State private timeline: LifeChatLine[] = [];
  @State private toolsAngle: number = 0;
  private toolsMotion: LifeMotionTrack = new LifeMotionTrack(0);
  @State working: boolean = false;
  @State toolsVisible: boolean = false;
  @State hasNewMessage: boolean = false;
  private listScroll: Scroller = new Scroller();
  private editor: TextAreaController = new TextAreaController();
  private firstIndex: number = 0;
  private firstVisible: number = 0;
  private mounted: boolean = false;
  private followOnLayout: boolean = false;
  private pendingFrame: boolean = false;
  private following: boolean = true;
  private reduceMotion = (): boolean => lifeMotionReduced(this.designPrefs, this.systemMotion);

  private scrollToLatest(): void {
    if (!this.mounted) return;
    this.following = true;
    this.hasNewMessage = false;
    this.noteVisible('');
    this.followOnLayout = true;
    if (this.pendingFrame) return;
    this.pendingFrame = true;
    // One next-frame layout request, not a timer that can display the start of the thread first.
    nextLifeFrame(this.getUIContext(), () => {
      if (!this.mounted) return;
      this.pendingFrame = false;
      if (!this.followOnLayout) return;
      if (this.timeline.length) this.listScroll.scrollToIndex(this.timeline.length - 1, false, ScrollAlign.END);
      this.followOnLayout = false;
    });
  }

  private onJournalChanged(): void {
    if (!this.mounted) return;
    const next = chatTimeline(this.journal.notes, this.roomId, Date.now());
    const tail = this.timeline[this.timeline.length - 1]?.note.id;
    const newTail = next.length > 0 && next[next.length - 1].note.id !== tail &&
      (!tail || next.some((row: LifeChatLine): boolean => row.note.id === tail));
    this.timeline = next;
    if (newTail) {
      if (this.following) this.scrollToLatest();
      else this.hasNewMessage = true;
    }
  }

  aboutToAppear(): void {
    this.mounted = true;
    this.draftText = this.getDraft(this.roomId);
    this.replyId = this.getReply(this.roomId);
    this.timeline = chatTimeline(this.journal.notes, this.roomId, Date.now());
    const id = this.resumeNoteId || this.focusNoteId;
    const index = id ? this.timeline.findIndex((row: LifeChatLine): boolean => row.note.id === id) : -1;
    this.firstIndex = index >= 0 ? index : Math.max(0, this.timeline.length - 1);
    this.firstVisible = this.firstIndex;
    this.following = index < 0;
    this.registerPanelBack((): boolean => {
      if (!this.toolsVisible) return false;
      if (this.photoChoices) this.photoChoices = false;
      else this.showTools(false);
      if (this.following) this.scrollToLatest();
      return true;
    });
  }

  aboutToDisappear(): void {
    this.mounted = false;
    this.toolsMotion.cancel();
    this.registerPanelBack(() => false);
  }

  private syncChatPosition(first: number): void {
    if (!this.mounted || this.followOnLayout) return;
    this.following = this.listScroll.isAtEnd();
    if (this.following) this.hasNewMessage = false;
    this.noteVisible(this.following ? '' : this.timeline[first]?.note.id ?? '');
  }

  private msg(t: string): void { this.getUIContext().getPromptAction().showToast({ message: t }); }
  private context(): common.UIAbilityContext { return this.getUIContext().getHostContext() as common.UIAbilityContext; }

  private send(): void {
    if (!this.draftText.trim()) return;
    const reply = this.dispatch({ op: this.replyId?'reply_message':'send_message',roomId:this.roomId,text:this.draftText,targetId:this.replyId||undefined });
    if (reply.code !== 'OK') {this.msg(reply.code==='NOT_FOUND'?'原消息已不可用。可取消引用后重试，文字仍保留。':'未发送，输入已保留。');return;}
    this.setReply('');
    this.draftText = '';
    this.saveDraft(this.roomId, '');
    this.scrollToLatest();
  }

  private setReply(id:string):void {this.replyId=id;this.saveReply(this.roomId,id);}
  private selectedQuote():string {return visibleChatNote(this.journal,this.replyId)?.text ?? '原消息已不可用';}
  private openOriginal(id:string):void {
    if(visibleChatNote(this.journal,id))this.open('roomNote',id);
    else this.msg('原消息已移除或不可见。');
  }
  private photo(n:LifeNote):string {return n.kind==='photo'?diaryPhotoUri(this.context().filesDir,n.ref):'';}
  private photoCaption(n: LifeNote): string {
    const text = n.text.trim();
    return text === '照片' || text === '截图' ? '' : text;
  }
  private barePhoto(n: LifeNote, uri: string): boolean { return !!uri && !this.photoCaption(n) && !n.replyText; }
  private photoResized = (): void => { if (this.following) this.scrollToLatest(); };
  private backgroundTint():string {
    const bg=(this.journal.chat?.configs.find(c=>c.roomId===this.roomId)??defaultChat(this.roomId)).background;
    return bg==='sage'?'#E8EFE4':bg==='rose'?'#F4E7E8':bg==='plain'?'#FBF9F5':CHAT_PAPER;
  }
  beginPicker:()=>Promise<void>=async()=>{};
  endPicker:()=>void=()=>{};
  offerComputer:(id:string,quiet:boolean)=>void=()=>{};
  private async selectChatPhotos():Promise<string[]> {
    await this.beginPicker();
    try { return await pickChatPhotos(); } finally { this.endPicker(); }
  }
  private async selectChatDocuments(ctx:common.UIAbilityContext):Promise<string[]> {
    await this.beginPicker();
    try { return await pickChatDocuments(ctx); } finally { this.endPicker(); }
  }
  private async captureChatPhoto(ctx:common.UIAbilityContext):Promise<string> {
    await this.beginPicker();
    try { return await takeChatPhoto(ctx); } finally { this.endPicker(); }
  }
  @State private photoChoices: boolean = false;
  @State private batchProgress: string = '';
  private attachmentSummary(sent:number,total:number,failure:string):void {
    if(!this.mounted||!total)return;
    if(sent)this.scrollToLatest();
    if(sent===total)this.msg('已发送 '+sent+' 项');
    else this.msg('已发送 '+sent+' / '+total+' 项，'+(total-sent)+' 项未发。'+failure);
  }
  private async attachPhoto(capture:boolean=false,recent:string=''):Promise<void> {
    if(this.working)return;
    this.working=true;
    const ctx=this.context();
    try {
      if(capture){
        const asset=await this.captureChatPhoto(ctx);
        if(asset&&this.mounted){
          const r=this.dispatch({op:'send_photo',roomId:this.roomId,targetId:asset,text:'照片'});
          this.attachmentSummary(r.code==='OK'?1:0,1,'照片未保存。');
        }
        return;
      }
      const photos=recent?[recent]:await this.selectChatPhotos();
      let sent=0, failure='';
      for(let i=0;i<photos.length&&this.mounted;i++){
        this.batchProgress='发送照片 '+(i+1)+' / '+photos.length;
        try {
          const asset=await importChatPhoto(ctx,photos[i]);
          if(!this.mounted)break;
          const r=this.dispatch({op:'send_photo',roomId:this.roomId,targetId:asset,text:recent?'截图':'照片'});
          if(r.code==='OK')sent++;else failure='照片未保存。';
        }catch(err){ failure=(err as Error).message||'无法读取照片。'; }
      }
      this.attachmentSummary(sent,photos.length,failure);
    } catch(err) { if(this.mounted)this.msg((err as Error).message||'无法打开相册，请试试从文件里选。'); }
    finally {this.working=false;this.batchProgress='';}
  }
  private showPhotoChoices():void {
    if(this.working)return;
    this.showTools(true);
    this.photoChoices=true;
  }
  private async attachVideo():Promise<void>{
    if(this.working)return;this.working=true;
    try{
      const asset=await takeChatVideo(this.context());if(!asset||!this.mounted)return;
      const r=this.dispatch({op:'capture_chat_record',roomId:this.roomId,targetId:asset,title:'视频',
        captureRecord:{kind:'video',detail:'',comment:'',dueAt:0,objectId:''}});
      if(r.code==='OK')this.scrollToLatest();else this.msg('视频未发送。');
    }catch{this.msg('视频未发送。请选择 64 MB 以下的 MP4，或重试拍摄。');}finally{this.working=false;}
  }
  private showTools(visible: boolean): void {
    if (!visible) this.photoChoices=false;
    if (visible === this.toolsVisible) return;
    const follow = this.following;
    this.toolsVisible = visible;
    this.toolsMotion.aim(this.getUIContext(), visible ? 45 : 0, () => this.designPrefs, this.reduceMotion,
      (angle:number) => { this.toolsAngle = angle; });
    if (visible) this.editor.stopEditing();
    if (follow) this.scrollToLatest();
  }

  private async attach(): Promise<void> {
    if (this.working) return;
    this.working = true;
    try {
      const c=this.context(), docs=await this.selectChatDocuments(c);
      let sent=0, failure='';
      for(let i=0;i<docs.length&&this.mounted;i++){
        this.batchProgress='发送文件 '+(i+1)+' / '+docs.length;
        try {
          const result=await importChatDocument(c,docs[i]);
          if(!this.mounted){await discardChatDocument(c,result.id);break;}
          const reply=this.dispatch({op:'attach_file',roomId:this.roomId,text:result.name,targetId:result.id});
          if(reply.code==='OK')sent++;
          else {await discardChatDocument(c,result.id);failure='请检查剩余空间。';}
        }catch(err){failure=(err as Error).message==='文件超过 64 MB'?'单个文件不能超过 64 MB。':'有文件无法读取。';}
      }
      this.attachmentSummary(sent,docs.length,failure);
    } catch { if(this.mounted)this.msg('无法打开文件选择器，请重试。'); }
    finally { this.working=false;this.batchProgress=''; }
  }

  private quickCounter(): ChatCounter | undefined {
    const id=roomDrawerConfig(this.journal,this.roomId)?.counterId;
    return this.journal.chat?.counters.find(c=>c.id===id&&!c.disabled&&!c.futureMode&&!this.journal.future?.sources.some(s=>s.counterId===c.id));
  }
  private counter(): void {
    const co=this.quickCounter();
    if (!co) return;
    const result=this.dispatch({op:'add_count_event',roomId:this.roomId,targetId:co.id,capacity:roomDrawerConfig(this.journal,this.roomId)?.countDelta??co.step});
    if (result.code === 'OK') this.scrollToLatest();else this.msg('没能记下这次计数。');
  }

  private async copyMessage(text: string): Promise<void> {
    try {
      const data = pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, text);
      const property = data.getProperty();
      property.shareOption = pasteboard.ShareOption.LOCALDEVICE;
      data.setProperty(property);
      await pasteboard.getSystemPasteboard().setData(data);
      this.msg('已复制');
    } catch { this.msg('没能复制，请重试。'); }
  }

  private linkedTask(n: LifeNote): string {
    return this.journal.chat?.facts.find(f=>f.kind==='intent'&&f.sourceId===n.id&&!!f.taskId)?.taskId??'';
  }
  private isIncoming(n: LifeNote): boolean { return isChatSystemMessage(n); }
  private bubbleText(n: LifeNote): string {
    const voided = n.kind === 'want_fact' ? wantState(this.journal).facts.some((f: WantFact): boolean => f.id === n.want?.factId && !!f.voided) :
      n.kind === 'count' && !!this.journal.chat?.facts.some(f => f.id === n.factId && f.voided);
    const prefix = n.kind==='video'?'视频 · ':n.kind === 'file' ? '附件 · ' : n.kind === 'trace' ? '时迹 · ' : n.kind === 'want_fact' ? '成果记录 · ' : '';
    return prefix + (n.kind==='video'?'点击播放':chatNoteLabel(this.journal,n)) + (voided ? ' · 已撤销' : '');
  }
  private bubbleDetail(n: LifeNote): string {
    if (n.kind!=='thing' && n.kind!=='reminder') return '';
    const fact=chatFact(this.journal,n);
    if (!fact) return '';
    if (n.kind==='thing') return fact.detail ? '位置 · '+fact.detail : '';
    return fact.dueAt ? (fact.delivered?'已到时 · ':'提醒 · ')+stamp(fact.dueAt) : '';
  }
  private enginePresetCase(n:LifeNote):string {return enginePresetForNote(this.journal,this.engine,n);}
  private presetCase(n:LifeNote):string {return presetOccurrenceForNote(this.presetReminders,n);}
  private canRespond(n:LifeNote):boolean {
    return canRespondToPresetNote(this.presetReminders,n)||canRespondToEngineNote(this.journal,this.engine,n,Date.now());
  }
  private currentPreset(n:LifeNote):DelegationOccurrence|undefined {
    return this.presetReminders.occurrences.find((o:DelegationOccurrence):boolean=>o.id===this.presetCase(n));
  }
  private reminderKind(n:LifeNote):string {
    const item=this.currentPreset(n);
    return item?this.presetReminders.rules.find(r=>r.id===item.ruleId)?.presetId??'':'';
  }
  private quickRespond(n:LifeNote):void {
    if(!canRespondToPresetNote(this.presetReminders,n))return;
    const item=this.currentPreset(n), kind=this.reminderKind(n);if(!item)return;
    if(kind!=='LS-157'&&kind!=='LS-095')return;
    const reply=kind==='LS-157'?this.dispatch({op:'complete_delegation',targetId:item.id,delegationRevision:item.revision,occurredAt:Date.now()}):
      this.dispatch({op:'respond_delegation',targetId:item.id,delegationRevision:item.revision,delegationResponse:'unknown'});
    if(reply.code==='OK'){this.expandedPresetNote='';this.msg(kind==='LS-157'?'已记今天换好':'已安排下次询问');}
    else this.msg('这条提醒没有更新，请进委托详情查看。');
  }
  private tapBubble(n:LifeNote):void {
    if(this.presetCase(n)||this.enginePresetCase(n)){
      if(this.canRespond(n))this.expandedPresetNote=this.expandedPresetNote===n.id?'':n.id;
      return;
    }
    this.activate(n);
  }
  @Builder reminderLinks(n:LifeNote){
    Column({space:5}){
      Row({space:6}){
        if(this.canRespond(n)){
          LifeAction({label:this.expandedPresetNote===n.id?'收起':'回应',controlId:'chat-reminder-reply-'+n.id,
            action:()=>{this.expandedPresetNote=this.expandedPresetNote===n.id?'':n.id;}})
        }
        LifeAction({label:'查看委托',controlId:'chat-reminder-view-'+n.id,action:()=>this.activate(n)})
      }
      if(this.expandedPresetNote===n.id&&this.canRespond(n)){
        if(this.reminderKind(n)==='LS-157'){
          LifeAction({label:'今天换好了',primary:true,action:()=>this.quickRespond(n)})
          LifeAction({label:'补记其他日期',action:()=>this.activate(n)})
        }else if(this.reminderKind(n)==='LS-095'){
          LifeAction({label:'还没到账，下次再问',action:()=>this.quickRespond(n)})
          LifeAction({label:'记录到账',primary:true,action:()=>this.activate(n)})
        }else LifeAction({label:'处理这条提醒',primary:true,action:()=>this.activate(n)})
      }
    }.alignItems(HorizontalAlign.Start)
  }
  private activate(n: LifeNote): void {
    const scheduled=this.presetCase(n);
    if(scheduled)this.open('presetCase',scheduled);
    else if(this.enginePresetCase(n))this.open('presetEngine',this.enginePresetCase(n));
    else if (this.photo(n)) { this.editor.stopEditing(); this.open('chatPhoto',n.id); }
    else if (isChatAttachment(n)||n.kind==='thing'||n.kind==='reminder') this.open('chatMessage',n.id);
    else if(n.kind==='reference'&&n.sourceId)this.openOriginal(n.sourceId);
    else if (n.kind === 'task'||n.kind === 'task_completed') this.open('task', n.ref);
    else if (n.kind === 'intent' && chatFact(this.journal,n)?.taskId) this.open('task',chatFact(this.journal,n)!.taskId);
    else if(n.kind==='want_reminder'&&this.journal.want?.habits.some(h=>h.id===n.want?.objectId))this.open('habit',n.want!.objectId);
    else if(n.kind==='want_reminder'&&this.journal.want?.dreams.some(d=>d.id===n.want?.objectId))this.open('dream',n.want!.objectId);
    else if (n.kind === 'want_reminder'&&this.journal.tasks.some(t=>t.id===n.want?.objectId)) this.open('task',n.want!.objectId);
    else if (n.kind === 'diary_invite'&&Number.isFinite(diaryDayAt(n.ref))) this.open('diaryDay',n.ref);
    else if (n.kind === 'trace') this.open('trace', n.ref);
    else if (n.kind === 'text') this.open('editNote', n.id);
    else if (n.kind === 'future_invite') this.open('futureInviteCard', n.id);
    else if (n.kind === 'count') {
      const recordKey = futureFactKeyForNote(this.journal,n);
      if (recordKey) this.open('futureFact',recordKey);
      else if(chatFact(this.journal,n)?.kind==='count') this.open('chatCountDetail',n.id);
    }
    else if(n.kind==='want_fact'&&this.journal.want?.habits.some(h=>h.id===n.want?.objectId))this.open('habit',n.want!.objectId);
    else if (n.kind === 'want_fact' && n.want?.kind === '目标') this.open('goalMeasure',n.want.objectId);
  }

  private markedDiary(id: string): boolean { return this.journal.mail?.marked.includes(id) === true; }
  private canMarkDiary(n: LifeNote): boolean {
    return this.markedDiary(n.id) || mayMarkDiarySource(this.journal,Date.now(),n.id);
  }
  private toggleDiaryMark(n: LifeNote): void {
    const done = !this.markedDiary(n.id);
    const r = this.dispatch({op:'mark_diary_source',targetId:n.id,done:done});
    this.msg(r.code==='OK' ? (done?'已留作日记素材':'已取消素材标记') : '未能修改素材标记，请稍后重试。');
  }
  private hasFavorite(id: string): boolean { return this.journal.chat?.favorites.some(f => f.id === id) === true; }
  private favoriteMessage(id: string): void {
    const done = !this.hasFavorite(id);
    const r = this.dispatch({op:'favorite_message',targetId:id,done:done});
    this.msg(r.code==='OK' ? (done?'已收藏':'已取消收藏') : '收藏未更新，原消息可能已不可用。');
  }
  private quoteMessage(id: string): void {
    if (!visibleChatNote(this.journal,id)) { this.msg('原消息已不可用。'); return; }
    this.setReply(id);
    this.showTools(false);
    nextLifeFrame(this.getUIContext(), () => { if (this.mounted) focusControl.requestFocus('chat-composer-input'); });
  }
  private messageAction(mode: string, n: LifeNote): void { this.open('chatAction', mode+'|'+n.id); }
  private async saveAttachment(n: LifeNote): Promise<void> {
    try { if (await saveChatAttachment(this.context(),n)) this.msg('已另存附件。'); }
    catch { this.msg('未能另存，附件可能不在本机。'); }
  }
  private undoCount(n: LifeNote): void {
    this.getUIContext().showAlertDialog({title:'撤销本次计数？',
      message:'原消息保留撤销标记；关联的计数、抽屉与未来观察同步更新。',
      primaryButton:{value:'取消',action:()=>{}},
      secondaryButton:{value:'确认撤销',action:()=>{
        const r=this.dispatch({op:'undo_count_event', targetId:n.id});
        this.msg(r.code==='OK'?'已撤销本次计数。':'这笔计数不能撤销，请检查后续记录。');
      }}});
  }
  private reminderSettings(n: LifeNote): string {
    if (n.kind==='proactive'||n.kind==='diary_invite') return 'proactive';
    if (n.kind==='future_invite'&&n.future?.topicId) return 'futureInvites';
    if (this.presetCase(n)||this.enginePresetCase(n))return 'presetHome';
    if (n.kind==='chat_rule'&&n.ref==='observation') return 'chatSettings';
    if (n.kind==='want_reminder') {
      if (this.journal.want?.habits.some(h=>h.id===n.want?.objectId)) return 'habitReminder';
      if (this.journal.want?.dreams.some(d=>d.id===n.want?.objectId)) return 'dreamReminder';
      if (this.journal.tasks.some(t=>t.id===n.want?.objectId&&!t.done)) return 'taskChatReminder';
    }
    return '';
  }
  private openReminderSettings(n: LifeNote): void {
    const page=this.reminderSettings(n);
    if (page) this.open(page,n.future?.topicId??n.want?.objectId??n.room);
  }
  @Builder moreMessageMenu(n: LifeNote) {
    Menu() {
      if (this.linkedTask(n)) MenuItem({content:'打开关联事项'}).onClick(()=>this.open('task',this.linkedTask(n)))
      else if (canLinkChatTask(this.journal,n)) MenuItem({content:'转为事项'}).onClick(()=>this.open('chatConvert',n.id))
      if (canLinkChatTask(this.journal,n)) MenuItem({content:'关联已有事项'}).onClick(()=>this.messageAction('linkTask',n))
      if(n.kind==='intent'&&chatFact(this.journal,n)?.taskId) MenuItem({content:'解除事项关联…'}).onClick(()=>this.messageAction('unlinkTask',n))
      if (this.canMarkDiary(n)) MenuItem({content:this.markedDiary(n.id)?'取消日记素材标记':'留作日记素材'}).onClick(()=>this.toggleDiaryMark(n))
      if (!this.isIncoming(n)&&n.room!=='files') MenuItem({content:'设个提醒'}).onClick(()=>this.open('chatReminderFrom',n.id))
      if (n.kind==='text') MenuItem({content:'写给未来…'}).onClick(()=>this.open('letterCompose','note:'+n.id))
      if (n.kind==='count'&&chatFact(this.journal,n)?.kind==='count'&&!chatFact(this.journal,n)?.voided)
        MenuItem({content:'撤销计数'}).onClick(()=>this.undoCount(n))
      if (n.kind==='thing'&&chatFact(this.journal,n)?.objectId) MenuItem({content:'更新物品位置'}).onClick(()=>this.open('chatPlaceFrom',n.id))
      if (this.reminderSettings(n)) MenuItem({content:'管理这类消息'}).onClick(()=>this.openReminderSettings(n))
      if (!this.isIncoming(n)) MenuItem({content:'移动到另一个聊天'}).onClick(()=>this.messageAction('move',n))
      MenuItem({content:'从聊天移除'}).onClick(()=>this.messageAction('remove',n))
      if (!this.isIncoming(n)) MenuItem({content:'永久清除…'}).contentFontColor('#923E39').onClick(()=>this.messageAction('purge',n))
    }.font({size:designSize(this.designPrefs.size).body}).fontColor(designTone(this.designPrefs.tone).ink)
  }
  @Builder messageMenu(n: LifeNote) {
    Menu() {
      if (!isChatAttachment(n)&&n.text.trim()) MenuItem({content:'复制'}).onClick(()=>{void this.copyMessage(chatNoteLabel(this.journal,n));})
      MenuItem({content:'引用回复'}).onClick(()=>this.quoteMessage(n.id))
      if (canFavoriteChatMessage(n)) MenuItem({content:this.hasFavorite(n.id)?'取消收藏':'收藏'}).onClick(()=>this.favoriteMessage(n.id))
      if (!this.isIncoming(n)) MenuItem({content:'转发引用'}).onClick(()=>this.messageAction('forward',n))
      if((n.kind==='photo'||n.kind==='file')&&!n.factId&&!n.sourceId) MenuItem({content:'发到已连接的电脑'}).onClick(()=>this.offerComputer(n.id,false))
      if (isChatAttachment(n)) MenuItem({content:'另存附件'}).onClick(()=>{void this.saveAttachment(n);})
      if (n.kind==='text') MenuItem({content:'编辑'}).onClick(()=>this.activate(n))
      MenuItem({content:'消息详情'}).onClick(()=>this.open('chatMessage',n.id))
      MenuItem({content:'更多…',builder:this.moreMessageMenu(n)})
    }.font({size:designSize(this.designPrefs.size).body}).fontColor(designTone(this.designPrefs.tone).ink)
      .subMenuExpandingMode(SubMenuExpandingMode.STACK_EXPAND)
  }

  @Builder chatAvatar(incoming: boolean) {
    if (incoming) {
      LifePortrait({ kind: 'life', edgeSize: 30 })
    } else {
      Text('我').fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).action).textAlign(TextAlign.Center)
        .width(29).height(29).backgroundColor(CHAT_OUT).borderRadius(11).accessibilityLevel('no')
    }
  }

  @Builder chatMessage(n: LifeNote, photoUri: string) {
    Row({ space: 8 }) {
      if (this.isIncoming(n)) this.chatAvatar(true)
      Column({ space: 6 }) {
        if (n.kind === 'future_invite') Text('未来观察 · ' + (n.future?.kind === 'repeat' ? '重答邀请' : '补记邀请')).fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).action)
        if (n.replyText) Text('回应 · ' + n.replyText).fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).muted).maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis }).onClick(()=>this.openOriginal(n.replyTo??''))
        if (photoUri) {
          ChatPhotoThumbnail({uri: photoUri, resized: this.photoResized})
          if (this.photoCaption(n)) Text(this.photoCaption(n))
            .fontSize(designSize(this.designPrefs.size).body).fontColor(designTone(this.designPrefs.tone).ink)
            .wordBreak(WordBreak.BREAK_WORD).lineHeight(22)
        } else {
          Text(n.kind === 'photo' ? '照片不在本机' : this.bubbleText(n))
            .fontSize(designSize(this.designPrefs.size).body + 1).fontColor(designTone(this.designPrefs.tone).ink)
            .wordBreak(WordBreak.BREAK_WORD).lineHeight(24)
        }
        if (this.bubbleDetail(n)) Text(this.bubbleDetail(n)).fontSize(designSize(this.designPrefs.size).caption)
          .fontColor(designTone(this.designPrefs.tone).muted).maxLines(2).textOverflow({overflow:TextOverflow.Ellipsis})
        if (this.linkedTask(n)) Text('已转为事项 ›').fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).action).onClick(()=>this.open('task',this.linkedTask(n)))
        if(this.presetCase(n)||this.enginePresetCase(n))this.reminderLinks(n)
        if (n.kind === 'diary_invite') Text('✉  每日信箱 ›').fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).action)
        if (n.kind === 'future_invite') Text('打开邀请 ›').fontSize(13).fontColor(designTone(this.designPrefs.tone).action).fontWeight(FontWeight.Medium)
      }.alignItems(HorizontalAlign.Start).id('chat-note-' + n.id)
        .padding(this.barePhoto(n, photoUri) ? 0 : { left: 12, right: 12, top: 10, bottom: 10 })
        .constraintSize({ maxWidth: '76%', minHeight: this.barePhoto(n, photoUri) ? 0 : 44 })
        .backgroundColor(this.barePhoto(n, photoUri) ? Color.Transparent :
          this.isIncoming(n) ? CHAT_IN : CHAT_OUT)
        .border({
          radius: this.isIncoming(n) ? { topLeft: 5, topRight: 18, bottomLeft: 18, bottomRight: 18 } :
            { topLeft: 18, topRight: 5, bottomLeft: 18, bottomRight: 18 },
          width: this.focusNoteId === n.id ? 1 : 0, color: designTone(this.designPrefs.tone).action })
        .onClick(() => this.tapBubble(n))
        .bindContextMenu(this.messageMenu(n), ResponseType.LongPress, {backgroundColor:designTone(this.designPrefs.tone).surface})
      if (!this.isIncoming(n)) this.chatAvatar(false)
    }.width('100%').alignItems(VerticalAlign.Top)
      .justifyContent(this.isIncoming(n) ? FlexAlign.Start : FlexAlign.End)
  }

  @Builder tool(label: string, picture: Resource, action: () => void, available: boolean = true, controlId: string = '') {
    Button({ type: ButtonType.Normal }) {
      Column({ space: 5 }) {
        Image(picture).width(34).height(34).padding(6).objectFit(ImageFit.Contain)
          .borderRadius(11)
          .backgroundColor(designTone(this.designPrefs.tone).soft).accessibilityLevel('no')
        Text(label).fontSize(designSize(this.designPrefs.size).caption).fontColor(designTone(this.designPrefs.tone).ink).textAlign(TextAlign.Center).maxLines(1)
      }.padding({ top: 3, bottom: 3 })
    }.layoutWeight(1).padding(0).height(60).borderRadius(12).backgroundColor(Color.Transparent)
      .focusOnTouch(false).clickEffect(lifeTapEffect(this.designPrefs,this.systemMotion))
      .enabled(available).id(controlId).accessibilityText(label).onClick(action)
  }

  private shortcuts():string[]{
    const cfg=roomDrawerConfig(this.journal,this.roomId);
    return cfg?.shortcuts.filter(k=>['timer','photo','camera','file','diary','count','intent'].includes(k)&&
      (k!=='count'||!!this.quickCounter())&&(k!=='intent'||canConnectRoom(this.journal,this.roomId)))??[];
  }
  private shortcutLabel(k:string):string{
    switch(k){case 'timer':return '计时';case 'photo':return '相册';case 'camera':return '拍摄';case 'file':return '文件';case 'diary':return '日记';case 'count':return (this.quickCounter()?.title ?? '计数器') + ' +' + String(roomDrawerConfig(this.journal,this.roomId)?.countDelta ?? this.quickCounter()?.step ?? 1);default:return '事项';}
  }
  private shortcut(k:string):void{
    switch(k){
      case 'timer':this.open('now',this.roomId);return;
      case 'photo':this.showPhotoChoices();return;
      case 'camera':void this.attachPhoto(true);return;
      case 'file':void this.attach();return;
      case 'diary':this.open('daily','');return;
      case 'count':this.counter();return;
      case 'intent':this.open('chatTask',this.roomId);return;
    }
  }
  @State private recentAvailable: boolean = true;
  private screenshotOptions(): RecentPhotoOptions {
    const options:RecentPhotoOptions={MIMEType:photoAccessHelper.PhotoViewMIMETypes.IMAGE_TYPE,photoSource:PhotoSource.SCREENSHOT};
    if(deviceInfo.sdkApiVersion>=20)options.isAutoRefreshSupported=true;
    return options;
  }
  @Builder photoOptions() {
    Column({space: 6}) {
      Row({space: 8}) {
        RecentPhotoComponent({recentPhotoOptions:this.screenshotOptions(),
          onRecentPhotoCheckResult:(exists:boolean)=>{this.recentAvailable=exists;},onRecentPhotoClick:(item:BaseItemInfo):boolean=>{
            const uri=item.uri;
            if(!uri||this.working)return false;
            this.showTools(false);void this.attachPhoto(false,uri);return true;
          }}).width(56).height(50)
          .opacity(this.recentAvailable ? 1 : 0)
          .hitTestBehavior(this.recentAvailable ? HitTestMode.Default : HitTestMode.None)
          .accessibilityLevel(this.recentAvailable ? 'auto' : 'no-hide-descendants')
        if (this.recentAvailable) Text('最近截图').fontSize(12).fontColor(designTone(this.designPrefs.tone).muted)
        Blank()
        LifeAction({label:'打开系统相册',primary:true,controlId:'chat-album-picker',action:()=>{this.showTools(false);void this.attachPhoto();}})
      }.width('100%')
      Row({space:8}) {
        LifeAction({label:'返回工具',action:()=>{this.photoChoices=false;if (this.following) this.scrollToLatest();}})
        Blank()
        LifeAction({label:'用文件查找',action:()=>{this.showTools(false);void this.attach();}})
      }.width('100%')
    }.width('100%').padding({left: 8, right: 8, top: 6, bottom: 4})
  }

  @Builder chatTools() {
    Column({space: 2}) {
      Row({space: 6}) {
        this.tool('相册',$r('app.media.life_design_chat_album'),()=>{this.showPhotoChoices();},!this.working,'chat-photo')
        this.tool('拍照',$r('app.media.life_design_chat_camera'),()=>{this.showTools(false);void this.attachPhoto(true);},!this.working,'chat-camera')
        this.tool('录像',$r('app.media.life_design_chat_video'),()=>{this.showTools(false);void this.attachVideo();},!this.working,'chat-video')
        this.tool('选文件',art('files'),()=>{this.showTools(false);void this.attach();},!this.working,'chat-file')
      }.width('100%')
      Row({space: 6}) {
        this.tool('计时',art('clock'),()=>{this.showTools(false);this.open('now',this.roomId);},true,'chat-timer')
        if (canConnectRoom(this.journal,this.roomId)) {
          this.tool('想做的事',$r('app.media.life_design_chat_task'),()=>{this.showTools(false);this.open('chatTask',this.roomId);},true,'chat-task')
          this.tool('计数器',art('count'),()=>{this.showTools(false);this.open('chatCounter',this.roomId);},true,'chat-counter')
        } else {
          Blank().layoutWeight(1)
          Blank().layoutWeight(1)
        }
        this.tool('自定义',$r('app.media.life_design_chat_customize'),()=>{this.showTools(false);this.open('chatShortcuts',this.roomId);},true,'chat-customize')
      }.width('100%')
      if (canConnectRoom(this.journal,this.roomId) || futureToolsForRoom(this.journal,this.roomId).length) {
        Row({space: 6}) {
          if (canConnectRoom(this.journal,this.roomId)) {
            this.tool('提醒我',art('bell'),()=>{this.showTools(false);this.open('presetHome',this.roomId);},true,'chat-presets-entry')
            this.tool('抽屉',art('drawers'),()=>{this.showTools(false);this.open('roomDrawers',this.roomId);},true,'chat-drawers')
          } else {
            Blank().layoutWeight(1)
            Blank().layoutWeight(1)
          }
          if (linkedGoals(this.journal,this.roomId).length) {
            this.tool('目标成果',$r('app.media.life_design_want_goal'),()=>{this.showTools(false);this.open('chatOutcome',this.roomId);},true,'chat-outcome')
          } else {
            Blank().layoutWeight(1)
          }
          if (futureToolsForRoom(this.journal,this.roomId).length) {
            this.tool('观察记录',art('settingsRecord'),()=>{this.showTools(false);this.open('futureChatTools',this.roomId);},true,'chat-future-tools')
          } else {
            Blank().layoutWeight(1)
          }
        }.width('100%')
      }
    }.id('chat-tool-grid').width('100%').padding({top: 4})
  }

  @Builder composer() {
    Column({ space: 8 }) {
      if(this.batchProgress) LifeHint({label:this.batchProgress})
      if(this.replyId) Row({space:6}) {
        Text('引用 · '+this.selectedQuote()).maxLines(2).layoutWeight(1).fontSize(13).fontColor(designTone(this.designPrefs.tone).muted)
        LifeAction({label:'取消引用',action:()=>this.setReply('')})
      }.width('100%')
      if(!this.toolsVisible&&this.shortcuts().length)Row({space:6}){
        ForEach(this.shortcuts(),(k:string)=>{
          LifeAction({label:this.shortcutLabel(k),inactive:this.working,action:()=>this.shortcut(k)})
        },(k:string):string=>k)
      }.width('100%')
      Row({space: 6}) {
        Button({ type: ButtonType.Circle }) {
          Image($r('app.media.life_design_chat_mic')).width(22).height(22)
            .accessibilityLevel('no')
        }.id('chat-voice').width(44).height(44).padding(0).backgroundColor(Color.Transparent)
          .focusOnTouch(false).enabled(!this.working).accessibilityText('录制语音')
          .clickEffect(lifeTapEffect(this.designPrefs,this.systemMotion)).onClick(()=>{
            this.editor.stopEditing();this.showTools(false);this.open('chatVoice',this.roomId);
          })
        TextArea({ text: this.draftText, placeholder: '写给' + this.roomTitle + '…', controller: this.editor }).id('chat-composer-input')
          .fontSize(designSize(this.designPrefs.size).body + 1).fontColor(designTone(this.designPrefs.tone).ink)
          .placeholderColor(designTone(this.designPrefs.tone).muted).maxLength(4000).layoutWeight(1)
          .constraintSize({ minHeight: 44, maxHeight: 106 }).padding({ left: 12, right: 12, top: 10, bottom: 10 })
          .backgroundColor(designTone(this.designPrefs.tone).canvas).borderRadius(13)
          .onChange((t: string) => { this.draftText = t; this.saveDraft(this.roomId,t); })
          .onClick(() => { if (this.toolsVisible) this.showTools(false); })
          .onEditChange((editing: boolean) => {
            if (editing) {
              this.showTools(false);
              if (this.following) this.scrollToLatest();
            }
          })
        if (this.draftText.trim()) {
          Button('发送', { type: ButtonType.Capsule }).id('chat-send').height(42).width(58).padding(0)
            .fontSize(designSize(this.designPrefs.size).body).fontWeight(FontWeight.Medium)
            .backgroundColor(designTone(this.designPrefs.tone).action).fontColor(Color.White)
            .focusOnTouch(false).clickEffect(lifeTapEffect(this.designPrefs,this.systemMotion)).onClick(() => this.send())
        }
        Button({ type: ButtonType.Circle }) {
          Image(art('plus')).height(22).width(22).rotate({ angle: this.toolsAngle })
            .accessibilityLevel('no')
        }.id('chat-tools-toggle').width(44).height(44).padding(0).backgroundColor(this.toolsVisible ? designTone(this.designPrefs.tone).soft : Color.Transparent)
          .focusOnTouch(false).accessibilityText(this.toolsVisible ? '收起聊天工具' : '展开聊天工具')
          .clickEffect(lifeTapEffect(this.designPrefs,this.systemMotion)).onClick(() => this.showTools(!this.toolsVisible))
      }.id('chat-compose-row').width('100%').alignItems(VerticalAlign.Bottom)
      if (this.toolsVisible) {
        Column() {
          if(this.photoChoices) this.photoOptions()
          else this.chatTools()
        }.width('100%').border({ width: { top: 0.7 }, color: designTone(this.designPrefs.tone).line })
      }
    }.width('100%').padding({ left: 8, right: 8, top: 5, bottom: 5 })
      .backgroundColor(designTone(this.designPrefs.tone).surface).border({ width: { top: 0.5 }, color: designTone(this.designPrefs.tone).line })
  }

  build() {
    Column() {
      if(linkedDrawers(this.journal,this.roomId).length) {
        Row({space:8}) {
          LifeAction({label:linkedDrawers(this.journal,this.roomId).length===1?'已关联 · '+linkedDrawers(this.journal,this.roomId)[0].title:
            '已关联 · '+linkedDrawers(this.journal,this.roomId).length+' 个抽屉',controlId:'chat-linked-drawer',action:()=>{
              const related=linkedDrawers(this.journal,this.roomId);
              if(related.length===1)this.open('drawer',related[0].id);else this.open('roomDrawers',this.roomId);
            }})
        }.width('100%').padding({left:12,right:12,top:2,bottom:2}).backgroundColor(designTone(this.designPrefs.tone).surface)
      }
      if(this.journal.clock?.room===this.roomId)ChatClockStrip({journal:this.journal,dispatch:this.dispatch,review:()=>this.open('nowReview',this.roomId)})
      Stack({ alignContent: Alignment.BottomEnd }) {
        List({ scroller: this.listScroll, space: 16, initialIndex: this.firstIndex }) {
          if (!this.timeline.length) {
            ListItem() {
              LifePanel({ heading: '写给' + this.roomTitle }) {
                LifeHint({ label: this.showIntro ? 'hi，你来啦。平时想记什么、随手发点什么，扔这儿就行。' :
                  this.roomId === 'files' ? '从「+」选择文件，保存一份到此生。点记录可以另存。' :
                  '这里没有等你回复的人。写下一句话，就留在这个空间。' })
              }
            }
          }
          ForEach(this.timeline, (line: LifeChatLine) => {
            ListItem() {
              Column({ space: 8 }) {
                if (line.timeLabel) {
                  Text(line.timeLabel).width('100%').textAlign(TextAlign.Center).fontSize(designSize(this.designPrefs.size).caption)
                    .fontColor(designTone(this.designPrefs.tone).muted).padding({ top: 3, bottom: 1 })
                }
                this.chatMessage(line.note, this.photo(line.note))
              }.width('100%')
            }
          }, (line: LifeChatLine): string => line.note.id + ':' + line.timeLabel + ':' + this.bubbleText(line.note) + ':' + this.bubbleDetail(line.note) + ':' + this.linkedTask(line.note))
        }.id('chat-transcript').width('100%').height('100%').padding({ left: 12, right: 16, top: 14, bottom: 12 })
          .scrollBar(BarState.Auto).edgeEffect(lifeScrollEdge(this.designPrefs, this.systemMotion), LIFE_SCROLL_EDGE_OPTIONS)
          .onScrollIndex((first: number) => { this.firstVisible = first; this.syncChatPosition(first); })
          .onScrollStop(() => this.syncChatPosition(this.firstVisible))
          .onWillScroll((_offset:number, _state:ScrollState, source:ScrollSource) => {
            if (source === ScrollSource.DRAG || source === ScrollSource.OTHER_USER_INPUT) this.followOnLayout = false;
          })
          .onSizeChange(() => { if (this.following && this.timeline.length) this.scrollToLatest(); })
        if (this.hasNewMessage) {
          Button('新消息 ↓', { type: ButtonType.Normal }).height(38).fontSize(13)
            .fontColor(designTone(this.designPrefs.tone).action).backgroundColor(designTone(this.designPrefs.tone).surface).border({ radius: 18, width: 1, color: designTone(this.designPrefs.tone).line })
            .margin({ right: 12, bottom: 8 }).onClick(() => this.scrollToLatest())
        }
      }.layoutWeight(1).width('100%').backgroundColor(this.backgroundTint())
        .backgroundImage($r('app.media.life_design_grid'), ImageRepeat.XY).backgroundImageSize({ width: 20, height: 20 })
      this.composer()
    }.height('100%').width('100%')
  }
}
