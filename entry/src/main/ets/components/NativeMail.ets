import { LifeBook, LifeOpen, LifeRoom, freshBook } from '../model/Journal';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { MailLetter, LetterFolder, MailSource, MailPreferences } from '../model/MailTypes';
import { letterUnread, liveSource, mailMonthSources, mailView } from '../model/Mail';
import { LifeDesignPreferences, defaultDesignPreferences } from '../model/DesignPreferences';
import { LifeMotionTrack } from './LifeMotion';
import { LifeAction, LifeLine, LifeHint, LifePanel, INK, MUTED, CARD } from './Paper';

@Component
export struct LifeEnvelopeBanner {
  @Prop isInbox: boolean = false;
  @Prop heading: string = '';
  @Prop caption: string = '';
  @Prop primaryLabel: string = '';
  @Prop sealed: boolean = false;
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @State private progress: number = 0;
  @State private opening: boolean = false;
  private envelopeTrack: LifeMotionTrack = new LifeMotionTrack(0);
  action: () => void = () => {};
  aboutToDisappear():void { this.envelopeTrack.cancel(); this.opening=false; }
  private openEnvelope():void {
    if(this.opening)return;
    if(!this.sealed || this.designPrefs.reduce || this.systemMotion===1){this.action();return;}
    this.envelopeTrack.reset(0); this.progress=0; this.opening=true;
    this.envelopeTrack.aim(this.getUIContext(),1,()=>this.designPrefs,()=>this.designPrefs.reduce||this.systemMotion===1,(x:number)=>{
      this.progress=Math.max(0,Math.min(1,x));
      if(this.opening && x>=0.985) {
        this.opening=false; this.envelopeTrack.reset(0); this.progress=0; this.action();
      }
    });
  }
  build() {
    Row({ space: 4 }) {
      Column({ space: 10 }) {
        Text(this.isInbox ? 'THIS LIFE / 来信' : 'DAILY LETTER / 每日信箱').fontSize(11).fontColor(MUTED).letterSpacing(1.2)
        Text(this.heading).fontSize(29).fontFamily('serif').fontColor(INK)
        Text(this.caption).fontSize(13).fontColor(MUTED)
        if (this.primaryLabel) LifeAction({ label: this.primaryLabel, primary: true, inactive:this.opening, controlId:this.isInbox?'inbox-write-future':'daily-open-envelope', action:()=>this.openEnvelope() })
      }.alignItems(HorizontalAlign.Start).layoutWeight(1)
      Stack() {
        Image(this.isInbox ? $r('app.media.life_design_envelope_inbox') : $r('app.media.life_design_envelope_daily'))
          .width('100%').aspectRatio(0.95).objectFit(ImageFit.Contain)
        if(this.sealed) {
          Image($r('app.media.life_design_envelope_seal')).width('100%').aspectRatio(0.95).objectFit(ImageFit.Contain)
            .opacity(1-this.progress).scale({x:1,y:1-0.75*this.progress,centerY:'41%'}).translate({y:-18*this.progress})
        }
      }.width('36%').constraintSize({maxWidth:138}).translate({y:-5*this.progress}).accessibilityLevel('no')
    }.width('100%').constraintSize({ minHeight: this.isInbox ? 166 : 205 }).padding({ left: 20, right: 14, top: 22, bottom: 22 })
      .linearGradient({ angle: 140, colors: this.isInbox ? [['#FDFFFF',0],['#E5E5F4',0.53],['#B8DEF0',1]] :
        [['#FFF7D4',0],['#F2DBD9',0.51],['#CEC1E9',1]] })
      .borderRadius({ topLeft: 48, topRight: 24, bottomLeft: 24, bottomRight: 42 }).clip(true)
  }
}

export interface InboxPosition { folder: string; kind: string; y: number }
export function firstInboxPosition(): InboxPosition { return {folder:'in',kind:'all',y:0}; }

const FOLDERS: string[] = ['in','later','archive','star'];
const FOLDER_LABELS: string[] = ['来信','稍后','归档','收藏'];
const TYPES: string[] = ['all','welcome','future','reminder','recall','summary','idea'];
const TYPE_LABELS: string[] = ['全部类型','欢迎信','未来信','事项提醒','回忆','小结','旧想法'];
function typeLabel(kind: string): string { return TYPE_LABELS[TYPES.indexOf(kind)] ?? '来信'; }

@Component
export struct LifeInbox {
  @Prop journal: LifeBook = freshBook();
  @Prop initial: InboxPosition = firstInboxPosition();
  @State private folder: string = 'in';
  @State private kind: string = 'all';
  @State private filterVisible: boolean = false;
  open: LifeOpen = () => {};
  remember: (folder: string, kind: string) => void = () => {};
  aboutToAppear(): void { this.folder=this.initial.folder; this.kind=this.initial.kind; }
  private items(): MailLetter[] {
    const v=mailView(this.journal,Date.now(),'');
    return v.letters.filter(l=>(this.folder==='star'?l.starred:l.folder===this.folder)&&(this.kind==='all'||l.type===this.kind)).slice().reverse();
  }
  private select(folder: string, kind: string): void {
    this.folder=folder; this.kind=kind; this.remember(folder,kind);
  }
  build() {
    Column({ space: 12 }) {
      LifeEnvelopeBanner({ isInbox:true,heading:'收信箱',caption:String(letterUnread(this.journal))+' 封未读 · 想读的时候再打开',
        primaryLabel:'写给未来', action:() => this.open('letterCompose','') })
      LifePanel({heading:'往来'}) {
        LifeLine({icon:'clock',label:'预约信件',controlId:'mail-scheduled',action:() => this.open('letterSchedules','')})
        LifeLine({icon:'bell',label:'来信偏好',action:() => this.open('inboxPrefs','')})
      }
      Flex({wrap:FlexWrap.Wrap}) {
        ForEach(FOLDERS, (f:string,i:number) => {
          LifeAction({label:FOLDER_LABELS[i],primary:this.folder===f,controlId:'inbox-folder-'+f,action:()=>this.select(f,this.kind)}).margin({right:6,bottom:4})
        },(f:string):string=>f)
      }.width('100%')
      LifeAction({label:'类型：'+typeLabel(this.kind),controlId:'inbox-type',action:()=>{this.filterVisible=!this.filterVisible;}})
      if (this.filterVisible) {
        Flex({wrap:FlexWrap.Wrap}) {
          ForEach(TYPES, (k:string) => {
            LifeAction({label:typeLabel(k),primary:k===this.kind,action:()=>{this.select(this.folder,k);this.filterVisible=false;}}).margin({right:6,bottom:4})
          },(k:string):string=>k)
        }.width('100%')
      }
      LifePanel({heading:FOLDER_LABELS[FOLDERS.indexOf(this.folder)]}) {
        if (!this.items().length) LifeHint({label:'这里还没有符合筛选的信。'})
        ForEach(this.items(), (l:MailLetter)=>{
          LifeLine({icon:'mail',label:l.title,detail:typeLabel(l.type)+' · '+l.day+(l.read?'':' · 未读')+(l.starred?' · ★':''),
            controlId:'inbox-letter-'+l.id,action:()=>this.open('mailLetter',l.id)})
        },(l:MailLetter):string=>l.id+':'+String(l.read)+':'+String(l.starred)+':'+l.folder)
      }
    }.alignItems(HorizontalAlign.Start).width('100%')
  }
}

@Component
export struct LifeLetter {
  @Prop journal: LifeBook = freshBook(); @Prop letterId: string = '';
  @State private feedback: string = '';
  open: LifeOpen = () => {};
  dispatch: LifeDispatch = unavailableLife;
  private item(): MailLetter | undefined { return mailView(this.journal,Date.now(),'').letters.find(l=>l.id===this.letterId); }
  private move(folder: LetterFolder): void {
    const r=this.dispatch({op:'move_letter',targetId:this.letterId,letterFolder:folder});
    this.feedback=r.code==='OK'?'已移至'+FOLDER_LABELS[FOLDERS.indexOf(folder)]:'没有移动，请重试。';
  }
  private star(l: MailLetter): void {
    const r=this.dispatch({op:'star_letter',targetId:l.id,done:!l.starred});
    this.feedback=r.code==='OK'?(l.starred?'已取消收藏':'已收藏'):'没有更改收藏，请重试。';
  }
  private visibleRecord(l: MailLetter): boolean {
    return !!liveSource(this.journal,l.sourceId);
  }
  @Builder source(l: MailLetter) {
    if (l.sourceKind==='record' && this.visibleRecord(l)) {
      LifeLine({icon:'chat',label:'查看原始记录',detail:l.sourceLabel,action:()=>this.open('diarySource',l.sourceId)})
    } else if (l.sourceKind==='task' && this.journal.tasks.some(t=>t.id===l.sourceId)) {
      LifeLine({icon:'drawers',label:'查看原始事项',detail:l.sourceLabel,action:()=>this.open('task',l.sourceId)})
    } else if (l.sourceKind==='statistics' && mailMonthSources(this.journal,l.sourceId).length) {
      LifeLine({icon:'clock',label:'查看当月记录',detail:l.sourceLabel,action:()=>this.open('letterMonth',l.sourceId)})
    } else if (l.sourceKind && l.sourceKind!=='schedule') {
      LifeHint({label:'来源已移除或不可用。这里保留寄出时的信件。'})
    }
    if (l.id.startsWith('delivery:') && this.journal.mail?.scheduled.some(s=>s.id===l.id.slice(9))) {
      LifeLine({icon:'clock',label:'查看预约记录',detail:l.sourceLabel,action:()=>this.open('letterSchedule',l.id.slice(9))})
    } else if (l.sourceKind==='schedule') {
      LifeHint({label:'预约来源已不可用。'})
    }
  }
  @Builder letter(l: MailLetter) {
    Column({space:12}) {
      Text('A LETTER FROM THIS LIFE').fontSize(11).letterSpacing(1.6).fontColor(MUTED)
      Text(typeLabel(l.type)+' · '+(l.day||'来自此生')).fontSize(13).fontColor(MUTED)
      Text(l.title).fontSize(29).fontFamily('serif').fontColor(INK)
      Text(l.body).fontSize(16).lineHeight(27).fontColor(INK).width('100%')
      if (l.quote) Text(l.quote).fontSize(16).lineHeight(25).fontColor(INK).width('100%').padding(12).backgroundColor('#F4F1E9').borderRadius(12)
    }.alignItems(HorizontalAlign.Start).width('100%').padding(22).borderRadius(24).backgroundColor(CARD)
    if (l.sourceKind) {
      LifePanel({heading:'可回去看'}) {
        this.source(l)
        if (l.sourceKind==='statistics' && l.sourceId && mailMonthSources(this.journal,l.sourceId).length) {
          LifeLine({icon:'calendar',label:'在曾经查看当月',action:()=>this.open('past','month:'+l.sourceId)})
        } else if (l.sourceDay || l.day) {
          LifeLine({icon:'calendar',label:l.sourceDay?'在曾经查看原记录当天':'在曾经查看来信当天',
            detail:l.sourceDay||l.day,action:()=>this.open('past','day:'+(l.sourceDay||l.day))})
        }
      }
    }
    Flex({wrap:FlexWrap.Wrap}) {
      LifeAction({label:l.starred?'取消收藏':'收藏这封信',controlId:'letter-star',action:()=>this.star(l)}).margin({right:6,bottom:6})
      if (l.folder!=='later') LifeAction({label:'稍后读',controlId:'letter-later',action:()=>this.move('later')}).margin({right:6,bottom:6})
      if (l.folder!=='archive') LifeAction({label:'归档',controlId:'letter-archive',action:()=>this.move('archive')}).margin({right:6,bottom:6})
      if (l.folder!=='in') LifeAction({label:'移回来信',controlId:'letter-restore',action:()=>this.move('in')}).margin({right:6,bottom:6})
    }.width('100%')
  }
  build() {
    Column({space:12}) {
      if (this.item()) this.letter(this.item()!)
      else LifeHint({label:'找不到这封信。'})
      if (this.feedback) LifeHint({label:this.feedback})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct LifeLetterMonth {
  @Prop journal: LifeBook = freshBook(); @Prop monthKey: string = '';
  open: LifeOpen = () => {};
  build() {
    LifePanel({heading:this.monthKey+' · 小结来源'}) {
      LifeHint({label:'这里是当月目前仍可查看的原始时迹与计数；信里的数字是投递时的快照。'})
      ForEach(mailMonthSources(this.journal,this.monthKey),(s:MailSource)=>{
        LifeLine({label:s.title,detail:s.day+' · '+s.text,action:()=>this.open('diarySource',s.id)})
      },(s:MailSource):string=>s.id)
    }
  }
}

@Component
export struct LifeLetterPreferences {
  @Prop journal: LifeBook = freshBook();
  @State private prefs: MailPreferences = mailView(freshBook(),0,'').prefs;
  @State private feedback: string = '';
  private revision: number = 0;
  dispatch: LifeDispatch = unavailableLife;
  back: () => void = () => {};
  aboutToAppear(): void {
    const v=mailView(this.journal,Date.now(),'');
    this.prefs=JSON.parse(JSON.stringify(v.prefs)) as MailPreferences; this.revision=v.prefsRevision;
  }
  private change(field:string,value:boolean):void {
    const p=JSON.parse(JSON.stringify(this.prefs)) as MailPreferences;
    if (field==='enabled') p.nativeAutomatic=value;
    else if (field==='recall') p.recall=value;
    else if (field==='summary') p.summary=value;
    else if (field==='idea') p.idea=value;
    else if (field==='allowRecall') p.allowRecall=value;
    else if(field.startsWith('room:')) {
      const room=field.slice(5);
      p.recallExcludedRooms=p.recallExcludedRooms.filter(id=>id!==room);
      if (!value) p.recallExcludedRooms.push(room);
    }
    this.prefs=p;
  }
  private limit(n:number):void {
    const p=JSON.parse(JSON.stringify(this.prefs)) as MailPreferences; p.weeklyLimit=n; this.prefs=p;
  }
  private save():void {
    const r=this.dispatch({op:'save_mail_preferences',expectedMailRevision:this.revision,mailPreferences:this.prefs});
    if (r.code==='OK') this.back();
    else this.feedback=r.code==='CONFLICT'?'偏好已在别处更新。返回再打开，不会覆盖。':'没有保存，请重试。';
  }
  @Builder toggle(label:string,field:string,value:boolean) {
    Row({space:12}) {
      Text(label).fontSize(15).fontColor(INK).layoutWeight(1)
      Toggle({type:ToggleType.Switch,isOn:value}).id('mail-prefs-'+field).accessibilityText(label).onChange((v:boolean)=>this.change(field,v))
    }.width('100%').padding(12)
  }
  build() {
    Column({space:12}) {
      LifePanel({heading:'自动来信'}) {
        this.toggle('启用自动来信','enabled',this.prefs.nativeAutomatic===true)
        LifeHint({label:'默认关闭。开启后按以下规则投递；手动预约不受这项开关限制。'})
        this.toggle('回忆信','recall',this.prefs.recall)
        this.toggle('月度小结','summary',this.prefs.summary)
        this.toggle('旧想法','idea',this.prefs.idea)
      }
      LifePanel({heading:'投递频率与素材'}) {
        LifeHint({label:'连续 7 天最多几封？每天最多一封，且同类来信有间隔。'})
        Flex({wrap:FlexWrap.Wrap}) {
          ForEach([0,1,2,3], (n:number)=> {
            LifeAction({label:String(n)+' 封',primary:n===this.prefs.weeklyLimit,action:()=>this.limit(n)}).margin({right:6,bottom:6})
          },(n:number):string=>String(n))
        }.padding(12)
        this.toggle('允许用旧聊天生成回忆','allowRecall',this.prefs.allowRecall)
        LifeHint({label:'日记与文件助手不参与。调整来源不会更改已经寄到的信。'})
        ForEach(this.journal.rooms.filter(r=>r.id!=='daily'&&r.id!=='files'),(room:LifeRoom)=>{
          this.toggle(room.title,'room:'+room.id,!this.prefs.recallExcludedRooms.includes(room.id))
        },(room:LifeRoom):string=>room.id)
      }
      LifeAction({label:'保存来信偏好',primary:true,action:()=>this.save()})
      if (this.feedback) LifeHint({label:this.feedback})
    }.width('100%')
  }
}
