import { LengthMetrics } from '@kit.ArkUI';
import { common } from '@kit.AbilityKit';
import { LifeBook, freshBook, key } from '../model/Journal';
import { LifeDispatch, LifeReply, unavailableLife } from '../model/LifeContracts';
import { hasDiaryContent, mailView } from '../model/Mail';
import { DiaryBlock, DiaryContent, DiaryPage, DiarySection, MailSource } from '../model/MailTypes';
import { extraTopics } from '../model/MailTemplates';
import { art, LifeAction, LifeHint, LifePanel } from './Paper';
import { WARNING } from './DesignTokens';
import { LifeDesignPreferences, defaultDesignPreferences, designTone, designSize } from '../model/DesignPreferences';
import { DiaryReadBlock, diaryMood } from './DiaryBlocks';
import { DiaryPaper, DiaryPaperPrompt, diaryBodyLine, diaryBodySize, diaryWritingHeight, diaryWritingPlaceholder } from './DiaryPaper';
import { DiaryMaterialPicker, DiaryPickerMemory, groupDiarySources } from './DiaryMaterials';
import { pickDiaryPhoto } from '../model/DiaryPhotos';
import { pasteboard } from '@kit.BasicServicesKit';

function emptyDiary(): DiaryContent { return { sections: [], mood: 0, recipient: '', extraAnswer: '' }; }
function copyDiary(d: DiaryContent): DiaryContent { return JSON.parse(JSON.stringify(d)) as DiaryContent; }

export interface DiaryEditorMemory {
  pageId: string; section: string; anchor: string; fromDraft: boolean; editorOffset: number; picker: DiaryPickerMemory;
}

@Component
struct DiaryWritingField {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  // The native editor owns typing and IME composition. The draft only seeds it on mount.
  initialText: string = '';
  placeholder: string = '';
  controlId: string = '';
  minimum: number = 58;
  onWrite: (text: string) => void = () => {};
  build() {
    TextArea({text:this.initialText, placeholder:this.placeholder})
      .width('100%').constraintSize({minHeight:this.minimum})
      .fontSize(diaryBodySize(this.designPrefs.size)).lineHeight(diaryBodyLine(this.designPrefs.size))
      .fontColor(designTone(this.designPrefs.tone).ink).placeholderColor(designTone(this.designPrefs.tone).muted)
      .caretColor(designTone(this.designPrefs.tone).focus).backgroundColor(Color.Transparent)
      .borderRadius(0).padding({left:0, right:0, top:0, bottom:6})
      .maxLength(12000).id(this.controlId).accessibilityText('日记正文')
      .onChange(this.onWrite)
  }
}

@Component
export struct LifeDiaryEditor {
  @Prop journal: LifeBook = freshBook();
  pageId: string = '';
  dispatch: LifeDispatch = unavailableLife;
  afterSave: () => void = () => {};
  leave: () => void = () => {};
  registerFlush: (flush: () => boolean, intercept: () => boolean, save: () => void) => void = () => {};
  showSave: (visible: boolean) => void = () => {};
  initialSources: MailSource[] = [];
  resume: DiaryEditorMemory | undefined = undefined;
  openOriginal: (page: string, id: string, memory: DiaryEditorMemory) => void = () => {};
  readOffset: () => number = () => 0;
  scrollTo: (offset: number) => void = () => {};
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @State private page: DiaryPage | undefined = undefined;
  @State private content: DiaryContent = emptyDiary();
  @State private feedback: string = '';
  @State private selected: string = '';
  @State private manageSection: string = '';
  private lastWrittenSection: string = '';
  @State private insertion: string = '';
  @State private anchor: string = '';
  @State private fromDraft: boolean = false;
  @State private removeId: string = '';
  @State private extraAction: string = '';
  private pickerBack: () => boolean = () => false;
  private editorOffset: number = 0;
  private allowSectionChoice: boolean = false;
  private pickup: DiaryPickerMemory | undefined = undefined;
  @State private materials: boolean = false;
  @State private confirming: boolean = false;
  @State private busy: boolean = false;
  private revision: number = 0;
  private dirty: boolean = false;
  private live: boolean = false;
  private timer: number = -1;
  aboutToAppear(): void {
    this.live = true;
    const p = mailView(this.journal, Date.now(), '').pages.find(x => x.id === this.pageId);
    if (!p) return;
    this.page = p;
    this.revision = p.revision;
    this.content = copyDiary(p.draft);
    this.registerFlush(() => this.flush(), () => {
      if (this.materials) { if (!this.pickerBack()) this.closePicker(); return true; }
      if (this.removeId || this.extraAction) { this.removeId = ''; this.extraAction = ''; return true; }
      if (this.confirming) { this.confirming = false; return true; }
      if (this.manageSection) { this.toggleBlocks(this.manageSection); return true; }
      return false;
    }, () => this.savePage());
    if (this.resume?.pageId === this.pageId) {
      this.insertion = this.resume.section; this.anchor = this.resume.anchor; this.fromDraft = this.resume.fromDraft;
      this.editorOffset = this.resume.editorOffset; this.pickup = this.resume.picker; this.allowSectionChoice = this.fromDraft;
      this.materials = true;
    } else if (this.initialSources.length && this.content.sections.length) {
      this.insertion = this.content.sections[0].id; this.fromDraft = true; this.allowSectionChoice = true; this.materials = true;
    }
    this.showSave(!this.materials);
  }
  aboutToDisappear(): void { this.live = false; this.clearTimer(); }
  private clearTimer(): void { if (this.timer !== -1) { clearTimeout(this.timer); this.timer = -1; } }
  private payload(): DiaryContent {
    const d = copyDiary(this.content);
    for (const s of d.sections) {
      s.blocks = s.blocks.filter(b => b.kind !== 'text' || !!b.text?.trim());
      for (const b of s.blocks) if (b.kind === 'ref') b.sources = undefined;
    }
    return d;
  }
  private failure(reply: LifeReply): string {
    if (reply.code === 'CONFLICT' || reply.code === 'NOT_FOUND') return '信纸已在别处更新，未覆盖。可复制此处的内容，再退出重开。';
    if (reply.code === 'INVALID_ARGUMENT') return '未能保存：请检查内容长度、素材是否可用，或先写一点正文。';
    return '未能暂存，内容仍在这里。请重试。';
  }
  private commit(save: boolean): boolean {
    this.clearTimer();
    const d = this.payload();
    if (save && !hasDiaryContent(d)) { this.feedback = '先留下一点内容，再保存日记。'; return false; }
    const r = this.dispatch({ op: save ? 'save_diary_page' : 'update_diary_draft', targetId: this.pageId,
      expectedDiaryRevision: this.revision, diaryContent: d });
    if (r.code !== 'OK') { this.feedback = this.failure(r); return false; }
    if (r.changed) this.revision++;
    this.dirty = false;
    this.feedback = '';
    return true;
  }
  private flush(): boolean { return !this.dirty || this.commit(false); }
  private savePage(): void {
    if (this.materials) return;
    if (this.commit(true)) this.afterSave();
    else this.getUIContext().getPromptAction().showToast({ message: this.feedback });
  }
  private changed(next: DiaryContent): void {
    this.content = next;
    this.dirty = true;
    this.clearTimer();
    this.timer = setTimeout(() => { this.timer = -1; if (this.live) this.flush(); }, 900);
  }
  private updateBlock(sid: string, bid: string, text: string, isCaption: boolean): void {
    const current = this.content.sections.find(s => s.id === sid)?.blocks.find(b => b.id === bid);
    if ((isCaption ? current?.caption : current?.text) === text || (!current && !text)) return;
    const d = copyDiary(this.content), section = d.sections.find(s => s.id === sid);
    if (!section) return;
    const block = section.blocks.find(b => b.id === bid);
    if (block && isCaption) block.caption = text;
    else if (block) block.text = text;
    else section.blocks.push({ id: bid, kind: 'text', text: text });
    this.lastWrittenSection = sid;
    this.changed(d);
  }
  private blocks(section: DiarySection): DiaryBlock[] {
    if (section.blocks.some(b => b.kind === 'text')) return section.blocks;
    return section.blocks.concat([{ id: 'body_' + section.id, kind: 'text', text: '' }]);
  }
  private addBlock(sid: string, anchor: string, blocks: DiaryBlock[]): boolean {
    const d = copyDiary(this.content), s = d.sections.find(x => x.id === sid);
    if (!s) return false;
    if (d.sections.reduce((n: number, x: DiarySection): number => n + x.blocks.length, 0) + blocks.length > 120 || s.blocks.length + blocks.length > 100) {
      this.feedback = '这张信纸已达到内容块上限。'; return false;
    }
    const after = s.blocks.findIndex(b => b.id === anchor);
    if (anchor && after < 0) { this.feedback = '原插入位置已不存在，请重新选位置。'; return false; }
    s.blocks.splice(after + 1,0,...blocks);
    this.selected = blocks[0].id;
    this.changed(d);
    return true;
  }
  private moveBlock(sid: string, bid: string, step: number): void {
    const d = copyDiary(this.content), s = d.sections.find(x => x.id === sid);
    if (!s) return;
    const at = s.blocks.findIndex(b => b.id === bid);
    if (at < 0) return;
    const to = at + step;
    if (step && (to < 0 || to >= s.blocks.length)) return;
    const items = s.blocks.splice(at,1);
    if (step) s.blocks.splice(to,0,items[0]);
    else this.selected = '';
    this.changed(d);
  }
  private addFragment(): void {
    const d = copyDiary(this.content);
    for (let i = 4; i <= 24; i++) {
      const id = 'fragment_' + i;
      if (!d.sections.some(s => s.id === id)) {
        d.sections.push({ id: id, title: '片段 ' + i, blocks: [] }); this.changed(d); return;
      }
    }
  }
  private async photo(sid: string, anchor: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const id = await pickDiaryPhoto(this.getUIContext().getHostContext() as common.UIAbilityContext);
      if (id && this.live) this.addBlock(sid,anchor,[{ id: key(), kind: 'image', assetId: id, name: '日记照片', caption: '' }]);
    } catch (error) { if (this.live) this.feedback = (error as Error).message || '未能导入照片，请再试一次。'; }
    finally { if (this.live) this.busy = false; }
  }
  private insertSources(items: MailSource[]): void {
    if (!items.length) return;
    const blocks: DiaryBlock[] = [];
    const groups = groupDiarySources(items, []);
    for (const group of groups) {
      for (let i = 0; i < group.items.length; i += 40) {
        const sources = group.items.slice(i,i+40);
        blocks.push({ id: key(), kind: 'ref', sourceIds: sources.map(s => s.id), sources: sources, caption: '' });
      }
    }
    if (this.addBlock(this.insertion,this.anchor,blocks)) { this.closePicker(); this.flush(); }
  }
  private choose(sid: string, anchor: string): void { this.insertion = sid; this.anchor = anchor; }
  private endOf(sid: string): string {
    const blocks = this.content.sections.find(s => s.id === sid)?.blocks ?? [];
    for (let i = blocks.length - 1; i >= 0; i--) {
      if (blocks[i].kind !== 'text' || blocks[i].text?.trim()) return blocks[i].id;
    }
    return '';
  }
  private toggleBlocks(sid: string): void {
    this.manageSection = this.manageSection === sid ? '' : sid;
    this.selected = ''; this.removeId = ''; this.choose('','');
  }
  private sectionMenu(sid: string): MenuElement[] {
    return [
      { value: '插入生活素材', action: () => { this.choose(sid,this.endOf(sid)); this.pick(false); } },
      { value: '插入照片', enabled: !this.busy, action: () => { void this.photo(sid,this.endOf(sid)); } },
      { value: this.manageSection === sid ? '结束管理' : '管理内容块', action: () => this.toggleBlocks(sid) }
    ];
  }
  private editorMenu(): MenuElement[] {
    const options: MenuElement[] = [];
    if (this.page?.saved) options.push({value:'查看已保存版本', action: () => { if (this.flush()) this.afterSave(); }});
    options.push({value:'放弃草稿…', action: () => { this.confirming = true; }});
    return options;
  }
  private place(): string {
    const page = this.content.sections.find(s=>s.id===this.insertion);
    const i = page?.blocks.findIndex(b=>b.id===this.anchor) ?? -1;
    return i < 0 ? '栏首' : '第 ' + (i + 1) + ' 块之后';
  }
  private pick(fromDraft: boolean): void {
    if (fromDraft) {
      const sid = this.lastWrittenSection || this.content.sections[0]?.id || '';
      this.choose(sid,this.endOf(sid));
    }
    this.editorOffset = this.readOffset(); this.fromDraft = fromDraft; this.allowSectionChoice = fromDraft;
    this.pickup = undefined; this.materials = true; this.showSave(false); this.scrollTo(0);
  }
  private closePicker(): void {
    this.materials = false; this.pickup = undefined; this.showSave(true); this.scrollTo(this.editorOffset);
  }
  private sourceJump = (page: string, id: string, picker: DiaryPickerMemory): void => {
    this.openOriginal(page,id,{pageId:this.pageId,section:this.insertion,anchor:this.anchor,fromDraft:this.fromDraft,
      editorOffset:this.editorOffset,picker:picker});
  };
  private remove(sid: string, b: DiaryBlock): void {
    if (b.kind==='text' && !b.text?.trim()) this.moveBlock(sid,b.id,0);
    else { this.selected = b.id; this.removeId = b.id; }
  }
  private changeExtra(action: string): void {
    const d = copyDiary(this.content);
    if (d.extraAnswer.trim()) {
      if (!this.extraAction) { this.extraAction = action; return; }
      if (!d.sections.length || d.sections[0].blocks.length >= 100 || d.sections.reduce((n:number,s:DiarySection):number=>n+s.blocks.length,0)>=120) {
        this.feedback = '没有空间保留原问题和回答；话题未更改。'; this.extraAction = ''; return;
      }
      d.sections[0].blocks.push({id:key(),kind:'text',text:(d.extra?.question ?? '') + '\n' + d.extraAnswer});
    }
    d.extra = action === 'next' ? extraTopics[((d.extra?.index ?? 0) + 1) % extraTopics.length] : undefined;
    d.extraAnswer = ''; this.extraAction = ''; this.changed(d);
  }
  private discard(): void {
    this.clearTimer();
    const r = this.dispatch({ op: 'discard_diary_draft', targetId: this.pageId, expectedDiaryRevision: this.revision });
    if (r.code === 'OK') { this.dirty = false; if (this.page?.saved) this.afterSave(); else this.leave(); }
    else { this.feedback = this.failure(r); this.confirming = false; }
  }
  private async copyDraft(): Promise<void> {
    try {
      await pasteboard.getSystemPasteboard().setData(pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, JSON.stringify(this.content,null,2)));
      this.getUIContext().getPromptAction().showToast({message:'草稿已复制'});
    } catch { this.feedback = '复制未成功。可在正文中长按选择文字。'; }
  }
  @Builder input(sid: string, b: DiaryBlock) {
    if (b.kind === 'text') {
      DiaryWritingField({ initialText:b.text ?? '', controlId:'diary-' + b.id,
        placeholder:diaryWritingPlaceholder(this.content.sections.length),
        minimum:diaryWritingHeight(this.content.sections.length),
        onWrite:(text: string) => this.updateBlock(sid,b.id,text,false) })
    } else {
      DiaryReadBlock({ block: b, link: false })
      TextInput({ text: b.caption ?? '', placeholder: '写一句说明（选填）' }).width('100%').maxLength(4000)
        .padding({left:0,right:0}).backgroundColor(Color.Transparent)
        .fontSize(designSize(this.designPrefs.size).label).fontColor(designTone(this.designPrefs.tone).ink)
        .onChange((text: string) => this.updateBlock(sid,b.id,text,true))
    }
  }
  @Builder insertionAt(sid: string, bid: string, label: string) {
    if (this.insertion === sid && this.anchor === bid) {
      Flex({wrap: FlexWrap.Wrap, space:{main:LengthMetrics.vp(6),cross:LengthMetrics.vp(6)}}) {
        LifeAction({label:'文字',controlId:'diary-add-text',action:() => { this.addBlock(sid,bid,[{id:key(),kind:'text',text:''}]); }})
        LifeAction({label:'生活素材',controlId:'diary-pick-material',action:() => this.pick(false)})
        LifeAction({label:'照片',controlId:'diary-pick-photo',inactive:this.busy,action:() => { void this.photo(sid,bid); }})
        LifeAction({label:'收起',action:() => this.choose('','')})
      }.width('100%')
    } else LifeAction({label:label, controlId:bid?'diary-insert-after-' + bid:'diary-insert-' + sid,action:() => this.choose(sid,bid)})
  }
  @Builder section(s: DiarySection) {
    Column({space: 2}) {
      Row() {
        DiaryPaperPrompt({label:s.title || '自由书写'}).layoutWeight(1)
        Button({type:ButtonType.Circle}) {
          Image(art('more')).width(18).height(18).opacity(.65).accessibilityLevel('no')
        }.width(44).height(44).padding(0).backgroundColor(Color.Transparent).focusOnTouch(false)
          .id('diary-section-tools-' + s.id).accessibilityText((s.title || '自由书写') + '的内容选项')
          .bindMenu(this.sectionMenu(s.id))
      }.width('100%')
      if (this.manageSection === s.id) this.insertionAt(s.id,'','＋ 在栏首插入')
      ForEach(this.blocks(s), (b: DiaryBlock, index: number) => {
        Column({ space: 4 }) {
          this.input(s.id,b)
          if (this.manageSection === s.id && index < s.blocks.length) {
            if (this.removeId === b.id) {
              LifeHint({label:'从信纸移除此块？不会删除来源。'})
              Row({space:4}) {
                LifeAction({label:'取消移除',action:() => { this.removeId = ''; }})
                LifeAction({label:'确认移除',action:() => { this.removeId = ''; this.moveBlock(s.id,b.id,0); }})
              }
            } else if (this.selected === b.id) {
              Flex({wrap:FlexWrap.Wrap,space:{main:LengthMetrics.vp(4),cross:LengthMetrics.vp(4)}}) {
                if (s.blocks.length > 1) {
                  LifeAction({label:'上移',inactive:index===0,action:() => this.moveBlock(s.id,b.id,-1)})
                  LifeAction({label:'下移',inactive:index===s.blocks.length-1,action:() => this.moveBlock(s.id,b.id,1)})
                }
                LifeAction({label:'移除',action:() => this.remove(s.id,b)})
              }
            } else LifeAction({label:'编辑此块',action:() => { this.selected = b.id; }})
            this.insertionAt(s.id,b.id,'＋ 在此块后插入')
          }
        }.width('100%').alignItems(HorizontalAlign.Start)
      }, (b: DiaryBlock): string => b.id)
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  @Builder marginLabel(label: string) {
    DiaryPaperPrompt({label:label})
  }
  @Builder metadata() {
    if (this.page?.template.kind === 'mood') {
      this.marginLabel('今天的心情（选填）')
      Flex({ wrap: FlexWrap.Wrap, space: { main: LengthMetrics.vp(6), cross: LengthMetrics.vp(6) } }) {
        ForEach([1,2,3,4,5], (level: number) => {
          LifeAction({ label: diaryMood(level), primary: this.content.mood === level, action: () => {
            const d = copyDiary(this.content); d.mood = d.mood === level ? 0 : level; this.changed(d);
          } })
        }, (level: number): string => String(level))
      }.width('100%')
    }
    if (this.page?.template.kind === 'letter') {
      this.marginLabel('写给谁（选填）')
      TextInput({ text: this.content.recipient, placeholder: '人、事物，或某一天的自己' }).width('100%').maxLength(100)
        .padding({left:0,right:0}).backgroundColor(Color.Transparent)
        .fontSize(designSize(this.designPrefs.size).body).fontColor(designTone(this.designPrefs.tone).ink)
        .onChange((text: string) => {
          if (this.content.recipient !== text) { const d = copyDiary(this.content); d.recipient = text; this.changed(d); }
        })
    }
  }
  @Builder bonus() {
    if (this.content.extra) {
      Column({space: 8}) {
        this.marginLabel('额外话题 · ' + this.content.extra.theme)
        Text(this.content.extra.question).fontSize(designSize(this.designPrefs.size).body)
          .fontColor(designTone(this.designPrefs.tone).ink).width('100%')
        TextArea({ text: this.content.extraAnswer, placeholder: '想写再写（选填）' }).id('diary-extra').width('100%')
          .maxLength(4000).constraintSize({ minHeight: 58 }).padding(0).backgroundColor(Color.Transparent).borderRadius(0)
          .fontSize(diaryBodySize(this.designPrefs.size)).lineHeight(diaryBodyLine(this.designPrefs.size))
          .fontColor(designTone(this.designPrefs.tone).ink).placeholderColor(designTone(this.designPrefs.tone).muted)
          .onChange((text: string) => { if (this.content.extraAnswer !== text) { const d = copyDiary(this.content); d.extraAnswer = text; this.changed(d); } })
        Row({ space: 6 }) {
          LifeAction({ label: '换一题', action: () => this.changeExtra('next') })
          LifeAction({ label: '略过', action: () => this.changeExtra('skip') })
        }
        if (this.extraAction) {
          LifeHint({label:'将原问题和回答一并保留到正文，再继续？'})
          Flex({wrap:FlexWrap.Wrap,space:{main:LengthMetrics.vp(6),cross:LengthMetrics.vp(6)}}) {
            LifeAction({label:'保留原话题',action:() => { this.extraAction = ''; }})
            LifeAction({label:'保留原问答到正文',primary:true,action:() => this.changeExtra(this.extraAction)})
          }.width('100%')
        }
      }.width('100%').alignItems(HorizontalAlign.Start).padding({top:14})
        .border({width:{top:0.5},color:designTone(this.designPrefs.tone).line})
    }
  }
  build() {
    if (!this.page) LifeHint({ label: '找不到这张信纸。' })
    else {
      Column({ space: 12 }) {
        if (this.materials) {
          DiaryMaterialPicker({ journal: this.journal, day: this.page.day, picking: true, preset: this.initialSources,
            target: this.content.sections.find(s => s.id === this.insertion)?.title || '当前栏目', insertionLabel: this.place(),
            showSummary:this.fromDraft, resume:this.pickup, dispatch:this.dispatch, openOriginal:this.sourceJump,
            saveBack:(b:() => boolean) => { this.pickerBack = b; }, readOffset:this.readOffset, scrollTo:this.scrollTo,
            sections: this.allowSectionChoice ? this.content.sections : [], sectionId: this.insertion,
            setSection: (id: string) => { this.choose(id,''); },
            insert: (items: MailSource[]) => this.insertSources(items), close: () => this.closePicker() })
        } else {
          Row({space: 6}) {
            Text(this.page.day + ' · ' + this.page.template.name).fontSize(designSize(this.designPrefs.size).caption)
              .fontColor(designTone(this.designPrefs.tone).muted).layoutWeight(1)
            Button('当天底稿',{type:ButtonType.Normal}).id('diary-editor-draft-material').accessibilityText('查看当天底稿')
              .height(44).padding({left:6,right:6}).backgroundColor(Color.Transparent).focusOnTouch(false)
              .fontSize(designSize(this.designPrefs.size).label).fontColor(designTone(this.designPrefs.tone).action)
              .onClick(() => this.pick(true))
          }.width('100%').padding({left:4,right:4})
          if (this.feedback) {
            Text(this.feedback).fontSize(designSize(this.designPrefs.size).label).fontColor(WARNING).width('100%')
            if (this.dirty) {
              Flex({wrap:FlexWrap.Wrap,space:{main:LengthMetrics.vp(6),cross:LengthMetrics.vp(6)}}) {
                LifeAction({ label: '复制当前草稿', action: () => { void this.copyDraft(); } })
                LifeAction({ label: '不保存并退出', action: () => { this.dirty = false; this.leave(); } })
              }.width('100%')
            }
          }
          DiaryPaper({controlId:'diary-edit-paper'}) {
            this.metadata()
            ForEach(this.content.sections, (s: DiarySection) => { this.section(s) }, (s: DiarySection): string => s.id)
            if (this.page?.template.kind === 'fragment' && this.content.sections.length < 24)
              LifeAction({ label: '＋ 新片段', action: () => this.addFragment() })
            this.bonus()
          }
          if (this.confirming) {
            LifePanel({ heading: '放弃这份草稿？' }) {
              LifeHint({ label: this.page.saved ? '撤销未保存的修改，保留上次保存的日记。' : '放弃后，这份尚未保存的草稿不会留下。' })
              Row({ space: 7 }) {
                LifeAction({ label: '继续写', action: () => { this.confirming = false; } })
                LifeAction({ label: '确认放弃', action: () => this.discard() })
              }.padding(10)
            }
          } else {
            Button('信纸选项',{type:ButtonType.Normal}).height(44).padding({left:4,right:8})
              .backgroundColor(Color.Transparent).fontSize(designSize(this.designPrefs.size).caption)
              .fontColor(designTone(this.designPrefs.tone).muted).focusOnTouch(false).bindMenu(this.editorMenu())
          }
        }
      }.width('100%').alignItems(HorizontalAlign.Start)
    }
  }
}
