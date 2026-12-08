import { LifeBook, LifeOpen, duration, freshBook, stamp } from '../model/Journal';
import { liveSource, mailView, mayMarkDiarySource } from '../model/Mail';
import { DiaryBlock, MailSource } from '../model/MailTypes';
import { LifeAction, LifeHint, LifeLine, LifePanel } from './Paper';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { LifeDesignPreferences, defaultDesignPreferences, designTone, designSize } from '../model/DesignPreferences';
import { diaryBodyLine, diaryBodySize } from './DiaryPaper';
import { diaryPhotoUri } from '../model/DiaryPhotos';

export function diaryMood(level: number): string { return ['', '很差', '不太好', '一般', '不错', '很好'][level] ?? ''; }
export function sourceLabel(kind: string): string {
  switch (kind) {
    case 'text': return '文字'; case 'trace': return '时迹'; case 'count': return '计数'; case 'photo': return '照片'; default: return '记录';
  }
}
export function openDiarySource(journal: LifeBook, open: LifeOpen, s: MailSource): void {
  const original = liveSource(journal, s.id);
  if (original?.traceId) open('trace', original.traceId);
  else if (original) open('roomNote', original.id);
}

@Component
export struct DiaryReadBlock {
  @Prop block: DiaryBlock = { id:'', kind:'text' };
  @Prop journal: LifeBook = freshBook();
  open: LifeOpen = () => {};
  @Prop link: boolean = true;
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  private photo(): string {
    const context = this.getUIContext().getHostContext();
    return context ? diaryPhotoUri(context.filesDir, this.block.assetId ?? '') : '';
  }
  private value(s: MailSource): string {
    return s.kind === 'trace' ? s.title + ' · ' + duration(s.value) : s.text;
  }
  build() {
    if (this.block.kind === 'text' && this.block.text?.trim()) {
      Text(this.block.text).width('100%').fontSize(diaryBodySize(this.designPrefs.size)).lineHeight(diaryBodyLine(this.designPrefs.size)).fontColor(designTone(this.designPrefs.tone).ink).wordBreak(WordBreak.BREAK_WORD).copyOption(CopyOptions.LocalDevice)
    } else if (this.block.kind === 'image') {
      Column({ space: 6 }) {
        if (this.photo()) Image(this.photo()).width('100%').constraintSize({ maxHeight: 360 }).objectFit(ImageFit.Contain).borderRadius(12).accessibilityText('日记照片')
        else LifeHint({ label: '本机找不到这张日记照片。' })
        if (this.block.caption?.trim()) Text(this.block.caption).fontSize(14).fontColor(designTone(this.designPrefs.tone).muted).width('100%')
      }.width('100%')
    } else if (this.block.kind === 'ref') {
      Column({ space: 8 }) {
        if (this.block.caption?.trim()) Text(this.block.caption).fontSize(designSize(this.designPrefs.size).body).fontColor(designTone(this.designPrefs.tone).ink)
        ForEach(this.block.sources ?? [], (s: MailSource) => {
          Column({ space: 5 }) {
            Text(sourceLabel(s.kind) + ' · ' + s.room + ' · ' + stamp(s.at)).fontSize(12).fontColor(designTone(this.designPrefs.tone).muted)
            Text(this.value(s)).width('100%').fontSize(designSize(this.designPrefs.size).body).lineHeight(23).fontColor(designTone(this.designPrefs.tone).ink).wordBreak(WordBreak.BREAK_WORD)
            if (this.link && liveSource(this.journal,s.id)) LifeAction({ label: s.traceId ? '查看原时迹' : '查看原聊天', controlId: 'diary-source-' + s.id, action: () => openDiarySource(this.journal,this.open,s) })
            else if (this.link) Text('原记录已不可用 · 保留当时的快照').fontSize(12).fontColor(designTone(this.designPrefs.tone).muted)
            if (this.link) LifeAction({ label: '原始素材详情', controlId: 'diary-snapshot-source-' + s.id, action: () => this.open('diarySource',s.id) })
          }.alignItems(HorizontalAlign.Start).width('100%')
        }, (s: MailSource): string => s.id)
      }.width('100%').alignItems(HorizontalAlign.Start).padding(12).borderRadius(12).backgroundColor(designTone(this.designPrefs.tone).soft)
    }
  }
}

@Component
export struct DiarySourceDetail {
  @Prop journal: LifeBook = freshBook();
  @Prop sourceId: string = '';
  open: LifeOpen = () => {};
  dispatch: LifeDispatch = unavailableLife;
  @State private mode: string = '';
  @State private text: string = '';
  @State private feedback: string = '';
  private current(): MailSource | undefined { return liveSource(this.journal,this.sourceId); }
  private photoSource(): string {
    const context=this.getUIContext().getHostContext();
    return context ? diaryPhotoUri(context.filesDir,this.current()?.assetId ?? '') : '';
  }
  private mark(): boolean { return mailView(this.journal,Date.now(),'').marked.includes(this.sourceId); }
  private excluded(): boolean { return mailView(this.journal,Date.now(),'').recallExcluded.includes(this.sourceId); }
  private change(action: string): void {
    const s = this.current();
    const r = action === 'edit' ? (s ? this.dispatch({op:'edit_message',roomId:s.roomId,targetId:s.id,text:this.text}) : undefined) :
      action === 'mark' ? this.dispatch({op:'mark_diary_source',targetId:this.sourceId,done:!this.mark()}) :
      action === 'recall' ? this.dispatch({op:'exclude_recall_source',targetId:this.sourceId,done:!this.excluded()}) :
      action === 'remove' ? this.dispatch({op:'remove_mail_source',targetId:this.sourceId}) :
      this.dispatch({op:'purge_mail_source',targetId:this.sourceId,done:true});
    if (r?.code !== 'OK') { this.feedback = '未能执行。请检查原记录是否存在，或稍后重试。'; return; }
    this.feedback = action === 'remove' ? '已移除原记录，保留原有引用快照。' :
      action === 'purge' ? '原记录和相关引用已清理。' : '已保存。';
    this.mode = '';
  }
  build() {
    Column({space:10}) {
      LifePanel({heading:'原始素材'}) {
        if (this.current()) {
          LifeHint({label:this.current()!.day + ' · ' + this.current()!.room + ' · ' + sourceLabel(this.current()!.kind)})
          if(this.current()!.assetId) {
            if(this.photoSource()) Image(this.photoSource()).width('100%').constraintSize({maxHeight:340}).objectFit(ImageFit.Contain).accessibilityText('素材原图')
            else LifeHint({label:'本机找不到素材原图。'})
          }
          LifeHint({label:this.current()!.text})
          LifeLine({label:'打开原聊天',controlId:'diary-open-original',action:() => this.open('roomNote',this.sourceId)})
          if (this.current()!.traceId) LifeLine({label:'打开原时迹',action:() => this.open('trace',this.current()!.traceId ?? '')})
          if (this.current()!.kind === 'text') LifeLine({label:'编辑原文字',action:() => { this.text = this.current()!.text; this.mode = 'edit'; }})
          if (this.mark() || mayMarkDiarySource(this.journal,Date.now(),this.sourceId)) LifeLine({label:this.mark()?'取消素材标记':'留作日记素材',action:() => this.change('mark')})
          LifeLine({label:this.excluded()?'允许用于回忆':'不用于回忆',action:() => this.change('recall')})
          LifeLine({label:'移除原记录（保留快照）',action:() => { this.mode = 'remove'; }})
        } else LifeHint({label:'原记录不可用。普通移除不会改变已经保存的快照。'})
        LifeLine({label:'永久清除相关内容…',action:() => { this.mode = 'purge'; }})
      }
      if (this.mode) {
        LifePanel({heading:this.mode==='edit'?'编辑原记录':this.mode==='remove'?'移除原记录？':'永久清除？'}) {
          if (this.mode==='edit') TextArea({text:this.text}).width('100%').constraintSize({minHeight:96}).maxLength(4000).onChange((text:string) => { this.text = text; })
          else LifeHint({label:this.mode==='remove'?'日记和来信中的既有快照会保留。':'将清除相关日记引用与回忆来信；如果原消息本身是计数或时迹，关联事实也可能被清除。无法撤销。'})
          Row({space:8}) {
            LifeAction({label:'取消',action:() => { this.mode = ''; }})
            LifeAction({label:this.mode==='edit'?'保存原文字':'确认',primary:true,action:() => this.change(this.mode)})
          }.padding(10)
        }
      }
      if (this.feedback) LifeHint({label:this.feedback})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
