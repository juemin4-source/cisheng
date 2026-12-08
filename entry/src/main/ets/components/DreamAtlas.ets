import { common } from '@kit.AbilityKit';
import { util } from '@kit.ArkTS';
import { pasteboard } from '@kit.BasicServicesKit';
import { fileIo, picker } from '@kit.CoreFileKit';
import { LifeBook, LifeOpen, freshBook } from '../model/Journal';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { dreamCatalog, DreamInspiration } from '../model/DreamCatalog';
import { dreamLoss, dreamPhases, dreamMap, dreamMarkdown, DreamMapGroup, DreamOption } from '../model/DreamAtlas';
import { wantState } from '../model/WantDo';
import { WantDream } from '../model/WantDoTypes';
import { LifeAction, LifeHint, LifeLine, LifePanel } from './Paper';
import { LifeChoiceBar, LifeFormError, LifeFormField, LifeSectionTitle } from './WorkPages';

const DREAM_PAGES: string[] = ['dreamBrowse', 'dreamMine', 'dreamReflect', 'dreamStage'];
const DREAM_LABELS: string[] = ['灵感漫游', '我的梦想', '反向取舍', '阶段梦想'];
const DREAM_HEADS: string[] = ['还有哪些人生\n可以想象？', '把心动留在这里', '假如它始终\n没有实现……', '把梦想放回\n时间里'];
const DREAM_COPY: string[] = ['随意翻翻。心动的收入梦想，被启发的就写下自己的版本。', '收录的、由此想到的、从零写下的，都在这一份清单。',
  '想象其他方面都如你所愿，唯独少了这个梦想。这样的未来，你能接受吗？', '不必排名，也不必给自己设期限。看看现阶段想把心力放在哪里。'];
const DREAM_BATCH: number = 12;
export interface DreamBrowseMemory { query: string; group: number; searchGroup: number; order: DreamInspiration[] }
export function firstDreamBrowse(): DreamBrowseMemory { return { query: '', group: 0, searchGroup: 0, order: dreamCatalog }; }
export function isDreamAtlasRoute(page: string): boolean { return DREAM_PAGES.includes(page); }
export function dreamRowMeta(d: WantDream): string {
  const phase = dreamPhases.find((v: DreamOption): boolean => v.id === d.phase)?.label;
  const origin = d.origin === 'library' ? '从图鉴收录' : d.origin === 'inspired' ? '由灵感写下' : '自己写下';
  return origin + (d.inspirationId ? ' · 灵感 ' + d.inspirationId.slice(2) : '') + (phase ? ' · ' + phase : '');
}
function dreamRowKey(d: WantDream): string { return d.id + '/' + d.updatedAt + '/' + d.title + '/' + d.phase; }
function moduleToast(ui: UIContext, message: string): void { ui.getPromptAction().showToast({ message: message }); }

@Component
export struct DreamOpticHero {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop marker: string = ''; @Prop headline: string = ''; @Prop copyText: string = ''; @Prop variant: string = '';
  build() {
    Stack({ alignContent: Alignment.End }) {
      Image($r('app.media.life_dream_prism')).width('78%').height(this.variant === 'entry' ? 145 : 195).objectFit(ImageFit.Contain)
        .opacity(this.variant === 'dreamReflect' ? 0.53 : 0.76)
        .rotate({ angle: this.variant === 'dreamStage' ? -16 : 0 }).translate({ x: 30, y: 3 }).accessibilityLevel('no')
      Column({ space: 10 }) {
        Text(this.marker).fontColor('#31584D').fontSize(designSize(this.designPrefs.size).caption).fontWeight(FontWeight.Medium)
        Text(this.headline).fontSize(designSize(this.designPrefs.size).body + (this.variant === 'entry' ? 6 : 15))
          .fontColor('#172F27').fontWeight(FontWeight.Medium).width('100%')
        Text(this.copyText).width('92%').constraintSize({ maxWidth: 345 }).fontSize(designSize(this.designPrefs.size).body - 1)
          .lineHeight(designSize(this.designPrefs.size).body + 6).fontColor('#365248')
      }.alignItems(HorizontalAlign.Start).width('100%').padding({ left: 21, right: 16, top: 23, bottom: 23 })
        .justifyContent(FlexAlign.Center).constraintSize({ minHeight: this.variant === 'entry' ? 126 : 181 })
    }.width('100%').clip(true)
      .borderRadius({ topLeft: 34, topRight: 18, bottomLeft: 18, bottomRight: 37 })
      .linearGradient({ angle: 128, colors: this.variant === 'dreamReflect' ? [['#F1F2E0',0],['#DFEBE6',0.51],['#B6D2E0',1]] :
        this.variant === 'dreamStage' ? [['#EFF3D9',0],['#E2EDE1',0.46],['#C3DCAA',1]] :
        [['#EBF2CA',0],['#E5F1E7',0.48],['#A9D2D8',1]] })
  }
}

@Component
export struct DreamCatalogEntry {
  open: LifeOpen = () => {};
  build() {
    Button({ type: ButtonType.Normal }) {
      DreamOpticHero({ marker: '灵感漫游 · 300 条原文', headline: '梦想图鉴  ›', copyText: '去想象，去取舍，整理这一阶段的梦想。', variant: 'entry' })
    }.id('dream-atlas-entry').accessibilityText('打开梦想图鉴，300 条灵感')
      .width('100%').padding(0).backgroundColor(Color.Transparent).onClick(() => this.open('dreamBrowse',''))
  }
}

@Component
struct DreamMapCell {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop group: DreamMapGroup = { id: '', title: '', items: [] }; @Prop allRows: boolean = false;
  open: LifeOpen = () => {};
  private tint(): string {
    if (this.designPrefs.tone !== 'original') return designTone(this.designPrefs.tone).soft;
    if (this.group.id === 'now' || this.group.id === 'boundary') return '#EAF1E9';
    if (this.group.id === 'ongoing') return '#EEF3DB';
    if (this.group.id === 'later') return '#E7F0F6';
    if (this.group.id === 'essential' || this.group.id === 'keep') return '#F4EEE0';
    return designTone(this.designPrefs.tone).soft;
  }
  build() {
    Column({ space: 2 }) {
      Row({ space: 10 }) {
        Text(this.group.title).fontSize(designSize(this.designPrefs.size).label).fontWeight(FontWeight.Medium)
          .fontColor(designTone(this.designPrefs.tone).ink).layoutWeight(1)
        Text(String(this.group.items.length)).fontSize(12).fontColor(designTone(this.designPrefs.tone).muted)
      }.width('100%').padding({ left: 14, right: 14, top: 13, bottom: 3 })
      if (!this.group.items.length) LifeHint({ label: this.group.id === 'now' && !this.allRows ? '还没选定这一阶段想实现的梦想' : '暂无' })
      ForEach(this.group.items.slice(0, this.allRows ? this.group.items.length : 2), (d: WantDream) => {
        Button({ type: ButtonType.Normal }) {
          Row({ space: 10 }) {
            Text(d.title).fontColor(designTone(this.designPrefs.tone).ink).fontSize(designSize(this.designPrefs.size).body).layoutWeight(1)
            Text('›').fontSize(18).fontColor(designTone(this.designPrefs.tone).muted).accessibilityLevel('no')
          }.width('100%')
        }.width('100%').constraintSize({ minHeight: 44 }).padding({ left: 14, right: 14, top: 5, bottom: 5 })
          .backgroundColor(Color.Transparent).onClick(() => this.open('dream',d.id))
      }, dreamRowKey)
      if (!this.allRows && this.group.items.length > 2) {
        Text('另有 ' + (this.group.items.length - 2) + ' 条，见完整版图').fontSize(12).fontColor(designTone(this.designPrefs.tone).muted)
          .padding({ left: 14, right: 14, bottom: 10 })
      }
    }.width('100%').alignItems(HorizontalAlign.Start).padding({ bottom: 5 }).backgroundColor(this.tint()).borderRadius(16)
  }
}

@Component
export struct DreamOutcome {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop journal: LifeBook = freshBook(); @Prop full: boolean = false;
  open: LifeOpen = () => {};
  private dreams(): WantDream[] { return wantState(this.journal).dreams; }
  private groups(): DreamMapGroup[] {
    const groups = dreamMap(this.dreams());
    if (this.full) return groups;
    return groups.filter((g: DreamMapGroup): boolean => g.id === 'now' || g.id === 'ongoing' || g.id === 'later' ||
      (g.items.length > 0 && (g.id === 'boundary' || g.id === 'keep' || (g.id === 'essential' && groups[4].items.length === 0))));
  }
  private hasResult(): boolean { return this.groups().some((g: DreamMapGroup): boolean => g.items.length > 0); }
  private report(): string { return dreamMarkdown(this.dreams(), wantState(this.journal).atlas?.horizon ?? ''); }
  private async copyReport(): Promise<void> {
    try {
      const data = pasteboard.createData(pasteboard.MIMETYPE_TEXT_PLAIN, this.report());
      const property = data.getProperty(); property.shareOption = pasteboard.ShareOption.LOCALDEVICE; data.setProperty(property);
      await pasteboard.getSystemPasteboard().setData(data);
      moduleToast(this.getUIContext(), '已复制梦想版图');
    } catch { moduleToast(this.getUIContext(), '没能复制，请重试或选择导出。'); }
  }
  private async exportReport(): Promise<void> {
    const ctx = this.getUIContext().getHostContext() as common.UIAbilityContext;
    if (!ctx) return;
    try {
      const bytes = new util.TextEncoder().encodeInto(this.report());
      const uris = await new picker.DocumentViewPicker(ctx).save({ newFileNames: ['我的梦想版图.md'] });
      if (!uris.length) return;
      const file = fileIo.openSync(uris[0], fileIo.OpenMode.WRITE_ONLY | fileIo.OpenMode.TRUNC);
      try {
        if (fileIo.writeSync(file.fd, bytes.buffer) !== bytes.byteLength) throw new Error('梦想版图未完整写入');
      } finally { fileIo.closeSync(file.fd); }
      moduleToast(this.getUIContext(), '已导出梦想版图');
    } catch { moduleToast(this.getUIContext(), '没能导出梦想版图，请重试。'); }
  }
  build() {
    Column() {
      LifePanel({ heading: '梦想版图' }) {
        Column({ space: 10 }) {
          Text(wantState(this.journal).atlas?.horizon || (this.hasResult() && !this.full ? '这一阶段的梦想' : this.full ? '不设阶段名称' : '阶段待定'))
            .fontSize(designSize(this.designPrefs.size).body + 10).fontWeight(FontWeight.Medium).fontColor(designTone(this.designPrefs.tone).ink)
          if (this.full) {
            Text(this.dreams().length + ' 条梦想 · 按你的判断整理').fontSize(13).fontColor(designTone(this.designPrefs.tone).muted)
            Flex({ wrap: FlexWrap.Wrap }) {
              LifeAction({ label: '复制', inactive: !this.dreams().length, action: () => { this.copyReport(); } }).margin({ right: 7, bottom: 6 })
              LifeAction({ label: '导出 Markdown', primary: true, inactive: !this.dreams().length, action: () => { this.exportReport(); } }).margin({ bottom: 6 })
            }
          }
          if (this.full || this.hasResult()) {
            GridRow({ columns: 2, gutter: 8 }) {
              ForEach(this.groups(), (g: DreamMapGroup) => {
                GridCol({ span: this.full || g.id === 'now' ? 2 : 1 }) {
                  DreamMapCell({ group: g, allRows: this.full, open: this.open })
                }
              }, (g: DreamMapGroup): string => g.id + g.items.map(dreamRowKey).join('|'))
            }.width('100%')
          } else {
            Text(this.dreams().length ? '已经写下的梦想都在清单里。做完取舍或选定阶段后，结论会显示在这里。' :
              '先写下一条自己的梦想。整理后，这里会显示这段时间最想实现什么、最不愿失去什么。')
              .fontSize(designSize(this.designPrefs.size).body).lineHeight(23).fontColor(designTone(this.designPrefs.tone).muted)
          }
          if (!this.full && this.hasResult() && dreamMap(this.dreams())[6].items.length) {
            Text('还有 ' + dreamMap(this.dreams())[6].items.length + ' 个梦想尚未定阶段').fontSize(13).fontColor(designTone(this.designPrefs.tone).muted)
          }
          Flex({ wrap: FlexWrap.Wrap }) {
            if (!this.full) {
              if (!this.dreams().length) {
                LifeAction({ label: '写下梦想', primary: true, action: () => this.open('newDream','') }).margin({ right: 7, bottom: 6 })
              } else {
                LifeAction({ label: '完整梦想版图', controlId: 'dream-map-open', action: () => this.open('dreamMap','') }).margin({ right: 7, bottom: 6 })
              }
            }
            if (this.full || this.hasResult()) {
              LifeAction({ label: '调整阶段', action: () => this.open('dreamStage','') }).margin({ bottom: 6 })
            } else if (this.dreams().length) {
              LifeAction({ label: '开始整理', primary: true, action: () => this.open('dreamReflect','') }).margin({ bottom: 6 })
            } else {
              LifeAction({ label: '先逛图鉴', action: () => this.open('dreamBrowse','') }).margin({ bottom: 6 })
            }
          }
        }.width('100%').alignItems(HorizontalAlign.Start).padding({ left: 16, right: 16, bottom: 11 })
      }
    }.width('100%').id(this.full ? 'dream-full-map' : 'dream-outcome')
  }
}

@Component
struct DreamFolio {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop entry: DreamInspiration = { id: '', text: '' }; @Prop journal: LifeBook = freshBook();
  open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  private joined(): string {
    return wantState(this.journal).dreams.find((d: WantDream): boolean => d.origin === 'library' && d.inspirationId === this.entry.id)?.id ?? '';
  }
  private collect(): void {
    if (this.joined()) { this.open('dream',this.joined()); return; }
    const r = this.dispatch({op:'collect_dream_inspiration', inspirationId:this.entry.id});
    moduleToast(this.getUIContext(), r.code === 'OK' ? '已加入我的梦想' : '没有加入，请重试。');
  }
  build() {
    Column({ space: 9 }) {
      Row() {
        Text('灵感 ' + this.entry.id.slice(2)).fontSize(12).fontColor(designTone(this.designPrefs.tone).action).layoutWeight(1)
        Text('⋄').fontSize(22).fontColor(designTone(this.designPrefs.tone).action).accessibilityLevel('no')
      }.width('100%')
      Text(this.entry.text).fontSize(designSize(this.designPrefs.size).body).lineHeight(designSize(this.designPrefs.size).body + 7)
        .fontWeight(FontWeight.Medium).fontColor(designTone(this.designPrefs.tone).ink).width('100%')
      Flex({ wrap: FlexWrap.Wrap }) {
        Button(this.joined() ? '✓ 已加入' : '＋ 加入', { type: ButtonType.Capsule }).fontSize(12)
          .id('dream-collect-' + this.entry.id).accessibilityText(this.joined() ? '已加入 · 查看' : '加入我的梦想')
          .fontColor(designTone(this.designPrefs.tone).action).backgroundColor(designTone(this.designPrefs.tone).soft)
          .constraintSize({ minHeight: 44 }).padding({ left: 5, right: 5 }).margin({ right: 3 })
          .onClick(() => this.collect())
        Button('由此想到', { type: ButtonType.Capsule }).fontSize(12).id('dream-derive-' + this.entry.id)
          .fontColor(designTone(this.designPrefs.tone).ink).backgroundColor(Color.Transparent)
          .constraintSize({ minHeight: 44 }).padding({ left: 5, right: 5 }).onClick(() => this.open('deriveDream',this.entry.id))
      }
    }.width('100%').alignItems(HorizontalAlign.Start).padding({ left: 11, right: 11, top: 11, bottom: 5 }).backgroundColor(designTone(this.designPrefs.tone).surface)
      .border({ radius: 19, width: 1, color: designTone(this.designPrefs.tone).line })
  }
}

@Component
export struct DreamAtlasPage {
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop journal: LifeBook = freshBook(); pageName: string = ''; focusedId: string = '';
  open: LifeOpen = () => {}; switchStep: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife;
  initialBrowse: DreamBrowseMemory = firstDreamBrowse(); remember: (memory: DreamBrowseMemory) => void = () => {};
  toTop: (y: number) => void = () => {};
  @State queryText: string = ''; @State browsingGroup: number = 0; @State resultGroup: number = 0;
  @State library: DreamInspiration[] = dreamCatalog;
  @State horizonText: string = ''; @State formError: string = '';
  private browseTimer: number = -1;
  aboutToAppear(): void {
    this.horizonText = wantState(this.journal).atlas?.horizon ?? '';
    if (this.pageName !== 'dreamBrowse') return;
    this.queryText = this.initialBrowse.query; this.browsingGroup = this.initialBrowse.group;
    this.resultGroup = this.initialBrowse.searchGroup; this.library = this.initialBrowse.order;
    this.noteBrowse();
  }
  aboutToDisappear(): void { if (this.browseTimer !== -1) clearTimeout(this.browseTimer); }
  private step(): number { return Math.max(0,DREAM_PAGES.indexOf(this.pageName)); }
  private go(page: string): void { this.switchStep(page,''); }
  private results(): DreamInspiration[] {
    const q = this.queryText.trim().toLowerCase();
    return q ? this.library.filter((s: DreamInspiration): boolean => s.text.toLowerCase().includes(q) || s.id === q || s.id.slice(2) === q) : this.library;
  }
  private pageCount(): number { return Math.max(1,Math.ceil(this.results().length / DREAM_BATCH)); }
  private groupIndex(): number { return Math.min(this.pageCount()-1, this.queryText.trim() ? this.resultGroup : this.browsingGroup); }
  private shown(): DreamInspiration[] { const from = this.groupIndex() * DREAM_BATCH; return this.results().slice(from,from+DREAM_BATCH); }
  private saveBrowse(): void { this.remember({ query: this.queryText, group: this.browsingGroup, searchGroup: this.resultGroup, order: this.library }); }
  private noteBrowse(): void {
    if (this.browseTimer !== -1) clearTimeout(this.browseTimer);
    this.browseTimer = setTimeout(() => {
      this.browseTimer = -1;
      const seen = wantState(this.journal).atlas?.seen ?? [];
      const ids = this.shown().map((r: DreamInspiration): string => r.id).filter((id: string): boolean => !seen.includes(id));
      if (ids.length) this.dispatch({ op: 'record_dream_catalog_browse', ids: ids });
    }, 170);
  }
  private search(text: string): void { this.queryText = text; this.resultGroup = 0; this.saveBrowse(); this.noteBrowse(); }
  private flip(by: number, scroll: boolean): void {
    const n = this.groupIndex() + by;
    if (n < 0 || n >= this.pageCount()) return;
    if (this.queryText.trim()) this.resultGroup = n; else this.browsingGroup = n;
    this.saveBrowse(); this.noteBrowse(); if (scroll) this.toTop(0);
  }
  private shuffle(): void {
    const order = this.library.slice();
    for (let i = order.length-1; i > 0; i--) { const j = Math.floor(Math.random()*(i+1)); const old = order[i]; order[i] = order[j]; order[j] = old; }
    this.library = order; this.browsingGroup = 0; this.resultGroup = 0; this.saveBrowse(); this.noteBrowse();
  }
  private dreams(): WantDream[] { return wantState(this.journal).dreams; }
  private ordered(): WantDream[] {
    const dreams = this.dreams();
    const selected = dreams.find((d: WantDream): boolean => d.id === this.focusedId);
    return selected ? [selected].concat(dreams.filter((d: WantDream): boolean => d.id !== this.focusedId)) : dreams;
  }
  private answered(): number { return this.dreams().filter((d: WantDream): boolean => !!d.loss).length; }
  private essential(): WantDream[] { return this.dreams().filter((d: WantDream): boolean => d.loss === 'essential'); }
  private choice(id: string, mode: string, option: string, mark?: boolean): void {
    const r = this.dispatch({ op: 'set_dream_atlas_choice', targetId: id, mode: mode, state: option, done: mark });
    this.formError = r.code === 'OK' ? '' : '这次没有保存，请重试。';
  }
  private saveHorizon(): void {
    const r = this.dispatch({ op: 'set_dream_atlas_horizon', text: this.horizonText });
    this.formError = r.code === 'OK' ? '' : '没能保存阶段名称，请重试。';
    if (r.code === 'OK') { this.horizonText = this.horizonText.trim(); moduleToast(this.getUIContext(),'已更新阶段名称'); }
  }
  @Builder pager(scroll: boolean) {
    Row({ space: 10 }) {
      LifeAction({ label: '上一组', inactive: this.groupIndex() === 0, action: () => this.flip(-1,scroll) })
      Text((this.groupIndex()+1) + ' / ' + this.pageCount() + ' 组').fontSize(13).fontColor(designTone(this.designPrefs.tone).muted)
      LifeAction({ label: '下一组', controlId: scroll ? 'dream-next-bottom' : 'dream-next', inactive: this.groupIndex()+1 >= this.pageCount(), action: () => this.flip(1,scroll) })
    }.width('100%').justifyContent(FlexAlign.Center)
  }
  @Builder browse() {
    LifeSectionTitle({ label: '翻阅灵感', sans: true, trailing: '打乱', action: () => this.shuffle() })
    LifeFormField({ caption: '搜索灵感', example: '故乡、游戏、航海…', fieldId: 'dream-atlas-search', contentText: this.queryText,
      changeText: (q: string) => this.search(q) })
    if (this.queryText.trim()) {
      Row({ space: 8 }) {
        Text('找到 ' + this.results().length + ' 条灵感').fontSize(13).fontColor(designTone(this.designPrefs.tone).muted).layoutWeight(1)
        LifeAction({ label: '清空搜索', action: () => this.search('') })
      }.width('100%')
    } else {
      Text('已浏览 ' + (wantState(this.journal).atlas?.seen.length ?? 0) + ' / ' + dreamCatalog.length)
        .width('100%').fontSize(13).fontColor(designTone(this.designPrefs.tone).muted)
      Progress({ value: wantState(this.journal).atlas?.seen.length ?? 0, total: dreamCatalog.length, type: ProgressType.Linear })
        .width('100%').color(designTone(this.designPrefs.tone).action).backgroundColor(designTone(this.designPrefs.tone).line)
    }
    if (this.shown().length) {
      this.pager(false)
      GridRow({ columns: this.designPrefs.size === 'large' ? 1 : 2, gutter: 9 }) {
        ForEach(this.shown(), (s: DreamInspiration) => {
          GridCol({ span: 1 }) { DreamFolio({ entry: s, journal: this.journal, open: this.open, dispatch: this.dispatch }) }
        }, (s: DreamInspiration): string => s.id)
      }.width('100%')
      if (this.pageCount() > 1) this.pager(true)
    } else {
      LifePanel({ heading: '没找到这条灵感' }) { LifeHint({ label: '试试更短的词，或清空搜索接着翻。' }) }
    }
    LifePanel({ heading: '我的梦想 · ' + this.dreams().length + ' 条' }) {
      if (!this.dreams().length) LifeHint({ label: '把心动的灵感收入这里，或写下自己的版本。' })
      ForEach(this.dreams().slice(0,4), (d: WantDream) => {
        LifeLine({ label: d.title, detail: dreamRowMeta(d), icon: 'star', action: () => this.open('dream',d.id) })
      }, dreamRowKey)
      LifeLine({ label: '打开我的梦想', action: () => this.go('dreamMine') })
    }
  }
  @Builder mine() {
    LifeSectionTitle({ label: '梦想清单 · ' + this.dreams().length + ' 条', sans: true, trailing: '＋ 梦想', action: () => this.open('newDream','') })
    LifePanel() {
      if (!this.dreams().length) LifeHint({ label: '不必想好怎么实现，先写下你想要什么。' })
      ForEach(this.dreams(), (d: WantDream) => {
        LifeLine({ label: d.title, detail: dreamRowMeta(d), icon: 'star', action: () => this.open('dream',d.id) })
      }, dreamRowKey)
    }
    Flex({ wrap: FlexWrap.Wrap }) {
      LifeAction({ label: '继续漫游', action: () => this.go('dreamBrowse') }).margin({ right: 8, bottom: 6 })
      LifeAction({ label: '开始反向取舍', primary: true, action: () => this.go('dreamReflect') }).margin({ bottom: 6 })
    }
  }
  @Builder thought(d: WantDream, stage: boolean) {
    LifePanel() {
      Column({ space: 10 }) {
        Text(d.title).width('100%').fontSize(designSize(this.designPrefs.size).body + 2).fontWeight(FontWeight.Medium)
          .fontColor(designTone(this.designPrefs.tone).ink)
        Flex({ wrap: FlexWrap.Wrap }) {
          ForEach(stage ? dreamPhases : dreamLoss, (o: DreamOption) => {
            LifeAction({ label: (o.id === (stage ? d.phase : d.loss) ? '✓ ' : '') + o.label,
              primary: o.id === (stage ? d.phase : d.loss), action: () => this.choice(d.id,stage ? 'phase' : 'loss',o.id) })
              .margin({ right: 7, bottom: 6 })
          }, (o: DreamOption): string => o.id)
        }
        if (stage) {
          Row({ space: 4 }) {
            Checkbox({ name: d.id }).select(d.boundary ?? false).selectedColor(designTone(this.designPrefs.tone).action)
              .accessibilityText('即使其他梦想实现，也不愿失去它').onChange((marked: boolean) => this.choice(d.id,'boundary','',marked))
            Text('即使其他梦想实现，也不愿失去它').fontSize(13).fontColor(designTone(this.designPrefs.tone).muted).layoutWeight(1)
          }.width('100%')
        }
      }.width('100%').padding(16).alignItems(HorizontalAlign.Start)
    }
  }
  @Builder reflect() {
    LifePanel({ heading: '你的判断 · ' + this.answered() + ' / ' + this.dreams().length }) {
      Progress({ value: this.answered(), total: Math.max(1,this.dreams().length), type: ProgressType.Linear })
        .width('90%').color(designTone(this.designPrefs.tone).action).backgroundColor(designTone(this.designPrefs.tone).line).margin({ left: 16 })
      LifeHint({ label: '这不是淘汰。无论怎么选，梦想都会留在清单里。' })
    }
    if (!this.dreams().length) this.noDreams()
    ForEach(this.ordered(), (d: WantDream) => {
      Column() { this.thought(d,false) }
    }, (d: WantDream): string => dreamRowKey(d) + '/' + d.loss)
    if (this.essential().length > 0) {
      LifePanel({ heading: '再看一眼最难割舍的梦想' }) {
        LifeHint({ label: '如果不是每个都能实现，你最希望保住哪些？可多选，也可以先不选。' })
        ForEach(this.essential(), (d: WantDream) => {
          Row({ space: 4 }) {
            Checkbox({ name: d.id }).select(d.keep ?? false).selectedColor(designTone(this.designPrefs.tone).action)
              .accessibilityText('优先保住：' + d.title).onChange((marked: boolean) => this.choice(d.id,'keep','',marked))
            Text(d.title).fontSize(15).fontColor(designTone(this.designPrefs.tone).ink).layoutWeight(1)
          }.width('100%').padding({ left: 10, right: 16, bottom: 6 })
        }, (d: WantDream): string => dreamRowKey(d) + '/' + d.keep)
      }
    }
    Flex({ wrap: FlexWrap.Wrap }) {
      LifeAction({ label: '返回我的梦想', action: () => this.go('dreamMine') }).margin({ right: 7, bottom: 6 })
      LifeAction({ label: '整理阶段梦想', primary: true, action: () => this.go('dreamStage') }).margin({ bottom: 6 })
    }
  }
  @Builder noDreams() {
    LifePanel({ heading: '目前还没有梦想' }) {
      LifeLine({ label: '去写下一个梦想', action: () => this.open('newDream','') })
      LifeLine({ label: '逛梦想图鉴', action: () => this.go('dreamBrowse') })
    }
  }
  @Builder stage() {
    LifePanel() {
      Column({ space: 8 }) {
        LifeFormField({ caption: '给这一阶段起个名字（选填）', example: '例如：接下来三年', fieldId: 'dream-stage-name',
          contentText: this.horizonText, changeText: (v: string) => { this.horizonText = v; } })
        LifeAction({ label: '保存阶段名称', action: () => this.saveHorizon() })
      }.width('100%').alignItems(HorizontalAlign.Start).padding(16)
    }
    if (!this.dreams().length) this.noDreams()
    ForEach(this.ordered(), (d: WantDream) => {
      Column() { this.thought(d,true) }
    }, (d: WantDream): string => dreamRowKey(d) + '/' + d.boundary)
    Flex({ wrap: FlexWrap.Wrap }) {
      LifeAction({ label: '返回反向取舍', action: () => this.go('dreamReflect') }).margin({ right: 7, bottom: 6 })
      LifeAction({ label: '查看梦想版图', primary: true, action: () => this.open('dreamMap','') }).margin({ bottom: 6 })
    }
    DreamOutcome({ journal: this.journal, open: this.open })
  }
  build() {
    Column({ space: 12 }) {
      LifeChoiceBar({ labels: DREAM_LABELS, active: DREAM_LABELS[this.step()], selectChoice: (label: string) => this.go(DREAM_PAGES[DREAM_LABELS.indexOf(label)]) })
      DreamOpticHero({ marker: DREAM_LABELS[this.step()], headline: DREAM_HEADS[this.step()], copyText: DREAM_COPY[this.step()], variant: this.pageName })
      LifeFormError({ message: this.formError })
      if (this.pageName === 'dreamBrowse') this.browse()
      if (this.pageName === 'dreamMine') this.mine()
      if (this.pageName === 'dreamReflect') this.reflect()
      if (this.pageName === 'dreamStage') this.stage()
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

