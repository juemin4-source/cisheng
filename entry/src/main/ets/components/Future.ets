import { LifeGlideTrack, lifeTapEffect } from './LifeMotion';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { LifeAnswer, LifeBook, LifeOpen, dateKey, diaryDayAt, freshBook, readingTotal } from '../model/Journal';
import { buildFutureAnswer, calendarKinds, canRecordFuture, futureCalendarEstimates, futureDiscoveryIds, futureHomeDays, futureBinding, futureFactTotals, futureScopedFacts, futureEffective, futureEstimate, futureState, futureTopics, hasSelectedFutureMain } from '../model/Future';
import { FutureAnswer, FutureCalendarEstimate, FutureEstimate, FutureInputs, FutureObservation, FutureTopic } from '../model/FutureTypes';
import { LifeAction, LifeHint, LifeLine, LifePanel, CARD, INK, LEAF, LINE, MUTED, OLIVE } from './Paper';
import { LifeChoiceBar, LifeFormError, LifeFormField, LifeSectionTitle } from './WorkPages';

export const FUTURE_SERIF: string = 'Life Future Serif';

const GROUPS: string[] = ['人生基础', '相遇', '认识世界', '创造与成长', '日常与热爱', '自定义'];
const PERIODS: string[] = ['日', '周', '月', '年'];
function whenAt(at: number): string {
  const d = new Date(at);
  return dateKey(at) + ' ' + [d.getHours(),d.getMinutes(),d.getSeconds()].map((n: number): string => String(n).padStart(2,'0')).join(':');
}
function topicOf(book: LifeBook, id: string): FutureTopic | undefined {
  return futureTopics(book).find((t: FutureTopic): boolean => t.id === id);
}
function iconFor(t: FutureTopic): string {
  if (t.id === 'books') return 'books';
  if (t.mode === 'life' || t.mode === 'time') return 'clock';
  if (t.mode === 'calendar' || t.mode === 'stage') return 'calendar';
  return t.mode === 'open' ? 'life' : 'star';
}
function answerLabel(estimate: FutureEstimate | undefined): string {
  if (!estimate) return '';
  if (estimate.value === undefined) return estimate.summary;
  return String(Number(estimate.value.toFixed(2))) + ' ' + estimate.unit;
}

@Component
struct FutureGraphic {
  @StorageProp('lifeDesignPrefs') prefs: LifeDesignPreferences = defaultDesignPreferences();
  @Prop lifeBranch: boolean = false;
  @Prop homeCover: boolean = false;
  @Prop graphicNumber: string = '';
  @Prop graphicTitle: string = '';
  @Prop kicker: string = '';
  @Prop copy: string = '';
  @BuilderParam graphicActions: () => void;
  build() {
    Stack({ alignContent: Alignment.End }) {
      Image(this.lifeBranch ? $r('app.media.life_design_future_life') : $r('app.media.life_design_future_horizon'))
        .width(this.homeCover ? '66%' : '59%').height(this.lifeBranch ? 132 : 178).objectFit(ImageFit.Contain).opacity(0.76).accessibilityLevel('no')
      Column({ space: 10 }) {
        if (this.kicker) Text(this.kicker).fontSize(14).fontColor(OLIVE)
        Text(this.graphicTitle).fontFamily(FUTURE_SERIF).fontSize(this.homeCover ? 26 : 27).lineHeight(this.homeCover ? 35 : 37).fontColor(INK).width(this.homeCover ? '87%' : '85%')
        if (this.graphicNumber) Text(this.graphicNumber).fontFamily(FUTURE_SERIF).fontSize(29).fontColor(INK).width('85%')
        if (this.copy) Text(this.copy).fontSize(designSize(this.prefs.size).label).lineHeight(designSize(this.prefs.size).label + 8).fontColor(MUTED).width('86%')
        this.graphicActions()
      }.width('100%').alignItems(HorizontalAlign.Start).padding(22)
        .constraintSize({ minHeight: this.lifeBranch ? 146 : 204 }).justifyContent(FlexAlign.Center)
    }.width('100%').clip(true).borderRadius(this.lifeBranch ? 24 : { topLeft: 44, topRight: 24, bottomLeft: 24, bottomRight: 44 })
      .backgroundColor(this.lifeBranch ? '#E4EBF4' : '#EDF2F6')
      .backgroundImage(this.lifeBranch ? $r('app.media.life_design_future_life_wash') : $r('app.media.life_design_future_glow'))
      .backgroundImageSize({ width: '100%', height: '100%' })
  }
}

function displayFutureValue(estimate: FutureEstimate | undefined, approximate: boolean): string {
  if (estimate?.value === undefined) return '';
  const value = estimate.value;
  const numberText = approximate && value >= 10000 ? `${Number((value / 10000).toFixed(2))}万` :
    String(approximate ? Number(value.toFixed(1)) : value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${approximate ? '约 ' : ''}${numberText} ${estimate.unit}`;
}

function tileKind(t: FutureTopic): string {
  if (/夏天|四季|日落/.test(t.title)) return 'summer';
  if (/星期|元旦/.test(t.title)) return 'weekend';
  if (/生日/.test(t.title)) return 'birthday';
  if (/书|学习/.test(t.title)) return 'book';
  if (t.group === '相遇' || t.mode === 'meeting') return 'meet';
  if (/电影|游戏|音乐|展览/.test(t.title)) return 'film';
  if (/创作|作品|文章|灵感|技能|第一次|工作/.test(t.title)) return 'create';
  if (/咖啡|火锅|食物|做饭/.test(t.title)) return 'coffee';
  return 'default';
}

function tileArt(kind: string): Resource {
  switch (kind) {
    case 'summer': return $r('app.media.life_design_future_tile_summer');
    case 'weekend': return $r('app.media.life_design_future_tile_weekend');
    case 'birthday': return $r('app.media.life_design_future_tile_birthday');
    case 'book': return $r('app.media.life_design_future_tile_book');
    case 'meet': return $r('app.media.life_design_future_tile_meet');
    case 'film': return $r('app.media.life_design_future_tile_film');
    case 'create': return $r('app.media.life_design_future_tile_create');
    case 'coffee': return $r('app.media.life_design_future_tile_coffee');
    default: return $r('app.media.life_design_future_tile_default');
  }
}

function tileTint(kind: string): string {
  switch (kind) {
    case 'summer': return '#FAEBC0';
    case 'weekend': return '#D5E7EF';
    case 'birthday': return '#EFDCDF';
    case 'book': return '#DCE6F3';
    case 'meet': return '#F2DED9';
    case 'film': return '#E1DEF1';
    case 'create': return '#D7E9D9';
    case 'coffee': return '#F0E4D3';
    default: return '#E4ECEA';
  }
}

interface FutureTileRow { key: string; items: FutureTopic[] }

@Component
struct FutureTile {
  @StorageProp('lifeDesignPrefs') prefs: LifeDesignPreferences = defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @Prop label: string = ''; @Prop subtitle: string = ''; @Prop numberText: string = '';
  @Prop kind: string = ''; @Prop controlId: string = ''; @Prop dayCard: boolean = false;
  @Prop discovery: boolean = false;
  action: () => void = () => {};
  private top(): string {
    if (!this.dayCard) return designTone(this.prefs.tone).surface;
    return this.kind === 'summer' ? '#FFFAF0' : this.kind === 'birthday' ? '#FFFAFB' : '#F7FBFC';
  }
  private bottom(): string {
    if (!this.dayCard) return this.top();
    return this.kind === 'summer' ? '#F9ECD1' : this.kind === 'birthday' ? '#F4E6E9' : '#E4EEF3';
  }
  build() {
    Button({ type: ButtonType.Normal }) {
      Column({ space: 7 }) {
        Image(tileArt(this.kind)).width(this.dayCard ? 36 : 38).height(this.dayCard ? 36 : 38).padding(8)
          .borderRadius(14).backgroundColor(tileTint(this.kind)).accessibilityLevel('no')
        Text(this.label).fontSize(designSize(this.prefs.size).body).fontWeight(FontWeight.Medium)
          .fontColor(designTone(this.prefs.tone).ink).width('100%').maxLines(2).textOverflow({ overflow: TextOverflow.Ellipsis })
        if (this.numberText) {
          Text(this.numberText).fontFamily(FUTURE_SERIF).fontSize(this.dayCard ? designSize(this.prefs.size).body + 5 : designSize(this.prefs.size).body + 10)
            .fontColor(designTone(this.prefs.tone).ink).width('100%')
        } else if (this.subtitle) {
          Text(this.subtitle).fontSize(designSize(this.prefs.size).caption + 1).lineHeight(designSize(this.prefs.size).caption + 7)
            .fontColor(designTone(this.prefs.tone).muted).width('100%').maxLines(this.discovery ? 3 : 2).textOverflow({ overflow: TextOverflow.Ellipsis })
        }
      }.alignItems(HorizontalAlign.Start).justifyContent(FlexAlign.Start).width('100%')
        .constraintSize({ minHeight: this.dayCard ? 116 : this.discovery ? 140 : 132 }).padding(this.dayCard ? 10 : 15)
    }.padding(0).width('100%').borderRadius(24).clip(true).align(Alignment.TopStart).backgroundColor(this.top())
      .linearGradient({ angle: 155, colors: [[this.top(), 0], [this.bottom(), 1]] })
      .id(this.controlId).accessibilityText(this.label + '，' + (this.numberText || this.subtitle))
      .clickEffect(lifeTapEffect(this.prefs, this.systemMotion, true)).onClick(this.action)
  }
}

@Component
struct FutureHomePill {
  @StorageProp('lifeDesignPrefs') prefs: LifeDesignPreferences = defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @Prop label: string = ''; @Prop prominent: boolean = false; @Prop glass: boolean = false; @Prop controlId: string = '';
  action: () => void = () => {};
  build() {
    Button(this.label, { type: ButtonType.Capsule }).fontSize(designSize(this.prefs.size).label + 1)
      .fontWeight(FontWeight.Regular).fontColor(this.prominent ? Color.White : designTone(this.prefs.tone).ink)
      .constraintSize({ minHeight: 44 }).padding({ left: 14, right: 14 })
      .backgroundColor(this.prominent ? designTone(this.prefs.tone).action : this.glass ? '#BFFFFFFF' : designTone(this.prefs.tone).surface)
      .border({ width: this.prominent ? 0 : 1, color: designTone(this.prefs.tone).line, radius: 30 })
      .id(this.controlId).clickEffect(lifeTapEffect(this.prefs, this.systemMotion)).onClick(this.action)
  }
}

@Component
export struct FutureHome {
  @StorageProp('lifeDesignPrefs') prefs: LifeDesignPreferences = defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') systemMotion: number = -1;
  @Prop journal: LifeBook = freshBook(); open: LifeOpen = () => {};
  private main(): FutureTopic | undefined {
    const id = futureState(this.journal).mainId;
    return this.archived(id) ? undefined : topicOf(this.journal, id);
  }
  private archived(id: string): boolean {
    return futureState(this.journal).observations.some((o: FutureObservation): boolean => o.topicId === id && o.archived);
  }
  private observations(): FutureTopic[] {
    const state = futureState(this.journal);
    const observations = state.observations.filter((o: FutureObservation): boolean => !o.archived && o.topicId !== 'life' && o.topicId !== state.mainId);
    const result: FutureTopic[] = [];
    for (const o of observations.sort((a: FutureObservation, b: FutureObservation): number => Number(b.pinned) - Number(a.pinned))) {
      const item = topicOf(this.journal, o.topicId);
      if (item) result.push(item);
    }
    return result;
  }
  private suggestions(): FutureTopic[] {
    const state = futureState(this.journal);
    const result: FutureTopic[] = [];
    for (const id of futureDiscoveryIds) {
      if (id === state.mainId || state.observations.some((o: FutureObservation): boolean => o.topicId === id)) continue;
      const t = topicOf(this.journal, id);
      if (t) result.push(t);
      if (result.length === 4) break;
    }
    return result;
  }
  private estimate(t: FutureTopic): FutureEstimate | undefined {
    const a = futureEffective(futureState(this.journal), t.id);
    return a ? futureEstimate(t, a, Date.now()) : undefined;
  }
  private days(): FutureCalendarEstimate[] {
    if (this.archived('life')) return [];
    return futureCalendarEstimates(futureState(this.journal), Date.now())
      .filter((item: FutureCalendarEstimate): boolean => futureHomeDays.includes(item.calendar));
  }
  private rowPairs(topics: FutureTopic[]): FutureTileRow[] {
    const result: FutureTileRow[] = [];
    for (let i = 0; i < topics.length; i += 2) {
      const items = topics.slice(i, i + 2);
      result.push({ key: items.map((t: FutureTopic): string => t.id).join(':'), items: items });
    }
    return result;
  }
  @Builder private tileGrid(topics: FutureTopic[], discovery: boolean) {
    Column({ space: 12 }) {
      ForEach(this.rowPairs(topics), (row: FutureTileRow) => {
        Row({ space: 12 }) {
          ForEach(row.items, (t: FutureTopic) => {
            FutureTile({ label: t.title, kind: tileKind(t), discovery: discovery,
              numberText: discovery ? '' : displayFutureValue(this.estimate(t), true),
              subtitle: discovery ? t.question : this.estimate(t)?.summary || t.question,
              controlId: (discovery ? 'future-discover-' : 'future-observation-') + t.id,
              action: () => this.open('futureTopic', t.id) }).layoutWeight(1)
          }, (t: FutureTopic): string => t.id)
          if (row.items.length === 1) Blank().layoutWeight(1)
        }.width('100%').alignItems(VerticalAlign.Top)
      }, (row: FutureTileRow): string => row.key)
    }.width('100%')
  }
  @Builder mainFigure() {
    if (this.main()) {
      FutureGraphic({ graphicTitle: this.main()!.title, kicker: '我最关心的图景', homeCover: true,
        graphicNumber: displayFutureValue(this.estimate(this.main()!), true),
        copy: this.estimate(this.main()!)?.value === undefined ? this.estimate(this.main()!)?.summary || this.main()!.question : '' }) {
        Flex({ wrap: FlexWrap.Wrap }) {
          FutureHomePill({ label: '查看完整图景', prominent: true, action: () => this.open('futureTopic', this.main()!.id) }).margin({ right: 8, bottom: 4 })
          FutureHomePill({ label: '更换 / 收起', glass: true, action: () => this.open('futureManage', '') }).margin({ bottom: 4 })
        }.width('100%')
      }
    } else {
      FutureGraphic({ graphicTitle: '选一个你关心的生活图景', homeCover: true, copy: '不必从寿命开始。一次见面、一本书、一个夏天都可以。' }) {
        Flex({ wrap: FlexWrap.Wrap }) {
          FutureHomePill({ label: '浏览全部问题', prominent: true, action: () => this.open('futureCatalog', '') }).margin({ right: 8, bottom: 4 })
          FutureHomePill({ label: '偶尔问问自己', glass: true, action: () => this.open('futureSurvey', '') }).margin({ bottom: 4 })
        }.width('100%')
      }
    }
  }
  build() {
    Column({ space: 16 }) {
      Text('看看还没发生的生活。是设想，不是预测，也不是任务。').fontSize(designSize(this.prefs.size).label)
        .lineHeight(designSize(this.prefs.size).label + 8).fontColor(designTone(this.prefs.tone).muted).width('100%').margin({ bottom: 4 })
      if (!hasSelectedFutureMain(futureState(this.journal))) this.mainFigure()
      if (this.main()?.id !== 'life' && !this.archived('life')) {
        Button({ type: ButtonType.Normal }) {
          Stack({ alignContent: Alignment.End }) {
            Image($r('app.media.life_design_future_life')).width('39%').height(122).objectFit(ImageFit.Contain)
              .margin({ right: 32 }).opacity(0.7).accessibilityLevel('no')
            Row({ space: 8 }) {
              Column({ space: 8 }) {
                Text('我的人生').fontFamily(FUTURE_SERIF).fontSize(22).fontColor(designTone(this.prefs.tone).ink)
                if (displayFutureValue(this.estimate(topicOf(this.journal, 'life')!), true)) {
                  Text(displayFutureValue(this.estimate(topicOf(this.journal, 'life')!), true)).fontFamily(FUTURE_SERIF).fontSize(29)
                    .fontColor(designTone(this.prefs.tone).ink)
                } else {
                  Text('写下你此刻对人生的设想').fontSize(designSize(this.prefs.size).caption + 1)
                    .fontColor(designTone(this.prefs.tone).muted)
                }
              }.alignItems(HorizontalAlign.Start).layoutWeight(1)
              Text('›').fontSize(20).fontColor(designTone(this.prefs.tone).muted).accessibilityLevel('no')
            }.width('100%').padding(20).constraintSize({ minHeight: 146 })
          }.width('100%')
        }.width('100%').padding(0).borderRadius(24).clip(true).id('future-life').accessibilityText('我的人生')
          .backgroundColor(designTone(this.prefs.tone).surface)
          .backgroundImage($r('app.media.life_design_future_life_wash')).backgroundImageSize({ width: '100%', height: '100%' })
          .clickEffect(lifeTapEffect(this.prefs, this.systemMotion, true)).onClick(() => this.open('futureTopic', 'life'))
      }
      if (this.days().length > 0) {
        Row({ space: 8 }) {
          ForEach(this.days(), (item: FutureCalendarEstimate) => {
            FutureTile({ label: item.calendar, dayCard: true,
              kind: item.calendar === '夏天' ? 'summer' : item.calendar === '生日' ? 'birthday' : 'weekend',
              numberText: displayFutureValue(item, false), controlId: 'future-day-' + item.calendar,
              action: () => this.open('futureCalendar', '') }).layoutWeight(1)
          }, (item: FutureCalendarEstimate): string => item.calendar + ':' + String(item.value))
        }.width('100%').alignItems(VerticalAlign.Top)
      }
      Text('我的其他观察').fontFamily(FUTURE_SERIF).fontSize(21).fontColor(designTone(this.prefs.tone).ink).margin({ top: 8 })
      if (this.observations().length) this.tileGrid(this.observations(), false)
      Flex({ wrap: FlexWrap.Wrap }) {
        FutureHomePill({ label: '管理 / 全部观察', controlId: 'future-manage', action: () => this.open('futureManage', '') }).margin({ right: 8, bottom: 8 })
        FutureHomePill({ label: '添加自己的观察', controlId: 'future-custom', action: () => this.open('futureCustom', '') }).margin({ right: 8, bottom: 8 })
        FutureHomePill({ label: '生活观察邀请', controlId: 'future-invite-budget', action: () => this.open('futureInviteBudget','') }).margin({ right: 8, bottom: 8 })
        FutureHomePill({ label: '记录工具', controlId: 'future-tools', action: () => this.open('futureTools', '') }).margin({ bottom: 8 })
      }.width('100%')
      Text('发现新的生活图景').fontFamily(FUTURE_SERIF).fontSize(21).fontColor(designTone(this.prefs.tone).ink)
      if (this.suggestions().length) this.tileGrid(this.suggestions(), true)
      else Text('在全部主题里，还可以看看别的生活图景。').fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).muted)
      if (hasSelectedFutureMain(futureState(this.journal))) this.mainFigure()
      Flex({ wrap: FlexWrap.Wrap }) {
        FutureHomePill({ label: '全部主题', action: () => this.open('futureCatalog', '') }).margin({ right: 8, bottom: 8 })
        FutureHomePill({ label: '可选问卷', action: () => this.open('futureSurvey', '') }).margin({ right: 8, bottom: 8 })
        FutureHomePill({ label: '全部回答历史', controlId: 'future-all-answers', action: () => this.open('answers', '') }).margin({ bottom: 8 })
      }.width('100%')
      if (this.journal.answers.length > 0) {
        LifePanel({ heading: '此前的版本' }) {
          LifeLine({ label: '历次旧版回答', detail: '旧记录保留，不用于推算出生日期。', icon: 'calendar', action: () => this.open('futureLegacyHistory', '') })
        }
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureCatalogPage {
  @Prop journal: LifeBook = freshBook(); open: LifeOpen = () => {};
  initialQuery: string = ''; remember: (value: string) => void = () => {};
  @State queryText: string = '';
  aboutToAppear(): void { this.queryText = this.initialQuery; }
  private filtered(group: string): FutureTopic[] {
    const q = this.queryText.trim();
    return futureTopics(this.journal).filter((t: FutureTopic): boolean => t.group === group && (!q || (t.title + t.question).includes(q)));
  }
  private groups(): string[] {
    const list = GROUPS.slice();
    for (const t of futureTopics(this.journal)) if (!list.includes(t.group)) list.push(t.group);
    return list.filter((g: string): boolean => this.filtered(g).length > 0);
  }
  private subtitle(t: FutureTopic): string {
    const state = futureState(this.journal);
    const o = state.observations.find((v: FutureObservation): boolean => v.topicId === t.id);
    return (o?.archived ? '已收起 · ' : state.mainId === t.id ? '主要图景 · ' : o ? '已添加 · ' : '') + t.question;
  }
  build() {
    Column({ space: 12 }) {
      LifeFormField({ caption: '搜索问题', example: '例如：读书、相遇', contentText: this.queryText, fieldId: 'future-search',
        changeText: (text: string) => { this.queryText = text; this.remember(text); } })
      if (!this.groups().length) LifeHint({ label: '没有符合这个关键词的问题。' })
      ForEach(this.groups(), (group: string) => {
        LifePanel({ heading: group }) {
          ForEach(this.filtered(group), (t: FutureTopic) => {
            LifeLine({ label: t.title, detail: this.subtitle(t), icon: iconFor(t), controlId: 'future-catalog-' + t.id, action: () => this.open('futureTopic', t.id) })
          }, (t: FutureTopic): string => t.id + this.subtitle(t))
        }
      }, (group: string): string => group + ':' + this.queryText)
    }.width('100%')
  }
}

@Component
struct FutureResultCard {
  @Prop resultTitle: string = '';
  @Prop resultNumber: string = '';
  @Prop resultCopy: string = '';
  @Prop endDay: string = '';
  @Prop daysCopy: string = '';
  @Prop plotCount: number = 0;
  private cells(): number[] { const cells: number[] = []; for (let i = 0; i < this.plotCount; i++) cells.push(i); return cells; }
  build() {
    LifePanel({ heading: this.resultTitle }) {
      Column({ space: 10 }) {
        if (this.resultNumber) Text(this.resultNumber).fontFamily(FUTURE_SERIF).fontSize(38).fontColor(OLIVE)
        if (this.resultCopy) Text(this.resultCopy).fontSize(16).lineHeight(25).fontColor(INK).width('100%')
        if (this.endDay) Text('设想终点 · ' + this.endDay).fontSize(13).fontColor(MUTED)
        if (this.daysCopy) Text(this.daysCopy).fontSize(13).fontColor(MUTED)
        if (this.plotCount) {
          Flex({ wrap: FlexWrap.Wrap }) {
            ForEach(this.cells(), (cell: number) => {
              Blank().width(12).height(12).backgroundColor(LEAF).borderRadius(3).margin({ right: 4, bottom: 4 })
            }, (cell: number): string => String(cell))
          }.width('100%').accessibilityLevel('no-hide-descendants')
        }
      }.width('100%').alignItems(HorizontalAlign.Start).padding({ left: 18, right: 18, top: 8, bottom: 18 })
    }
  }
}
function extraDays(e: FutureEstimate | undefined): string {
  if (!e) return '';
  const past = e.pastDays === undefined ? '' : '过去共同经历约 ' + Number(e.pastDays.toFixed(2)) + ' 天';
  const next = e.exposureDays === undefined ? '' : '未来相聚约 ' + Number(e.exposureDays.toFixed(2)) + ' 天';
  return [past, next].filter((label: string): boolean => label.length > 0).join(' · ');
}
function cellScale(e: FutureEstimate | undefined): number {
  const value = e?.value ?? 0;
  if (value <= 0) return 1;
  const scale = Math.pow(10, Math.floor(Math.log10(Math.max(1, value / 40))));
  return [1,2,5,10].map((n: number): number => n * scale).find((n: number): boolean => n >= value / 40) ?? scale;
}
function valueCells(e: FutureEstimate | undefined): number { return Math.ceil((e?.value ?? 0) / cellScale(e)); }
function resultDetails(e: FutureEstimate | undefined, showPlot: boolean): string {
  return [extraDays(e), showPlot && (e?.value ?? 0) > 0 ? '每格约 ' + cellScale(e) + ' ' + e?.unit : '']
    .filter((label: string): boolean => label.length > 0).join('\n');
}

@Component
struct FutureLifeGrid {
  @Prop birthDay: string = ''; @Prop horizon: number = 0; @Prop observedAt: number = 0;
  @State private unit:string='年'; @State private year:number=-1;
  @StorageProp('lifeDesignPrefs') lifeGridPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') gridSystemMotion: number = -1;
  private ageGlide: LifeGlideTrack = new LifeGlideTrack();
  private agePosition: number = -1;
  private dragStartAge: number = 0;
  aboutToDisappear():void { this.ageGlide.cancel(); }
  private setAge(at: number): void {
    this.agePosition = Math.max(0,Math.min(this.horizon-1,at));
    this.year = Math.round(this.agePosition);
  }
  private stepAge(amount: number): void { this.ageGlide.cancel(); this.setAge(this.activeYear()+amount); }
  private beginAgeDrag(): void {
    this.ageGlide.cancel(); this.dragStartAge = this.agePosition<0 ? this.activeYear() : this.agePosition;
    this.setAge(this.dragStartAge);
  }
  private endAgeDrag(event: GestureEvent): void {
    if(this.lifeGridPrefs.reduce||this.gridSystemMotion===1)return;
    this.ageGlide.release(this.getUIContext(),this.agePosition,-event.velocityX/25,0,this.horizon-1,
      ()=>this.lifeGridPrefs.reduce||this.gridSystemMotion===1,(at:number)=>this.setAge(at));
  }
  private activeYear():number{return this.year<0?Math.min(this.horizon-1,this.yearIndex()):this.year;}
  private boundary(month:number):Date{
    const start=new Date(diaryDayAt(this.birthDay));const year=start.getFullYear()+this.activeYear();
    const d=new Date(year,start.getMonth()+month,1,12);d.setDate(Math.min(start.getDate(),new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return d;
  }
  private weekBoundary(i:number):number{const d=this.boundary(0);d.setDate(d.getDate()+i*7);return d.getTime();}
  private cells():number[]{
    const size=this.unit==='年'?this.horizon:this.unit==='月'?12:53;const rows:number[]=[];
    for(let i=0;i<size;i++)if(this.unit!=='周'||this.weekBoundary(i)<this.boundary(12).getTime())rows.push(i);
    return rows;
  }
  private shade(i:number):number{
    if(this.unit==='年')return i<this.yearIndex()?-1:i===this.yearIndex()?0:1;
    const begin=this.unit==='月'?this.boundary(i).getTime():this.weekBoundary(i);
    const end=Math.min(this.boundary(12).getTime(),this.unit==='月'?this.boundary(i+1).getTime():this.weekBoundary(i+1));
    return this.observedAt>=end?-1:this.observedAt>=begin?0:1;
  }
  private yearIndex(): number {
    const birth = new Date(diaryDayAt(this.birthDay));
    const date = new Date(this.observedAt);
    const elapsed = date.getFullYear() - birth.getFullYear();
    const thisYearBirthday = Math.min(birth.getDate(), new Date(date.getFullYear(),birth.getMonth()+1,0).getDate());
    const before = date.getMonth() < birth.getMonth() || (date.getMonth() === birth.getMonth() && date.getDate() < thisYearBirthday);
    return Math.max(0,Math.min(this.horizon,elapsed - Number(before)));
  }
  build() {
    LifePanel({ heading: '我的人生方格' }) {
      Column({ space: 9 }) {
        LifeChoiceBar({labels:['年','月','周'],active:this.unit,selectChoice:(s:string)=>{this.ageGlide.cancel();this.unit=s;}})
        if(this.unit==='年')Text('每格一年 · 已走过 '+this.yearIndex()+' 年 · 共 '+this.horizon+' 格').fontSize(14).fontColor(INK)
        else Row({space:7}){
          LifeAction({label:'上一岁',inactive:this.activeYear()<=0,action:()=>this.stepAge(-1)})
          Column({space:3}) {
            Text(this.activeYear()+' 岁 · '+dateKey(this.boundary(0).getTime())).fontSize(13).fontColor(INK)
            Text('左右滑动查看年龄').fontSize(11).fontColor(MUTED)
          }.height(48).justifyContent(FlexAlign.Center).layoutWeight(1).id('future-age-scrub')
            .gesture(PanGesture({direction:PanDirection.Horizontal})
              .onActionStart(()=>this.beginAgeDrag())
              .onActionUpdate((event:GestureEvent)=>this.setAge(this.dragStartAge-event.offsetX/25))
              .onActionEnd((event:GestureEvent)=>this.endAgeDrag(event))
              .onActionCancel(()=>this.ageGlide.cancel()))
          LifeAction({label:'下一岁',inactive:this.activeYear()>=this.horizon-1,action:()=>this.stepAge(1)})
        }.width('100%')
        Flex({ wrap: FlexWrap.Wrap }) {
          ForEach(this.cells(), (i: number) => {
            Blank().width(14).height(14).backgroundColor(this.shade(i)<0 ? '#547C76' : '#E0E9EC')
              .border({ radius: 3, width: this.shade(i)===0 ? 1 : 0, color: '#547C76' }).margin({ right: 4, bottom: 4 })
          }, (i: number): string => this.unit+':'+this.activeYear()+':'+i)
        }.width('100%').accessibilityLevel('no-hide-descendants')
        Text('深色为已走过，描边为当前，浅色是设想中的以后。').fontSize(12).fontColor(MUTED)
      }.padding({ left: 16, right: 16, bottom: 16 }).alignItems(HorizontalAlign.Start).width('100%')
    }
  }
}

@Component
export struct FutureTopicPage {
  @Prop journal: LifeBook = freshBook(); topicId: string = '';
  manageOnly: boolean = false;
  open: LifeOpen = () => {}; dispatch: LifeDispatch = unavailableLife; begin: (id: string) => void = () => {};
  @State errorText: string = '';
  private topic(): FutureTopic | undefined { return topicOf(this.journal, this.topicId); }
  private recordSummary(): string {
    const topic = this.topic(); if (!topic) return '';
    const source = futureBinding(futureState(this.journal),this.topicId);
    if (!source) return '关联计数器或时迹';
    const actual = futureFactTotals(topic.mode,futureScopedFacts(this.journal,this.topicId));
    return `${source.title} · 实际 ${Number(actual.value.toFixed(2))} ${topic.unit}`;
  }
  private pinned(): boolean { return futureState(this.journal).observations.some((o: FutureObservation): boolean => o.topicId === this.topicId && o.pinned); }
  private archived(): boolean { return futureState(this.journal).observations.some((o: FutureObservation): boolean => o.topicId === this.topicId && o.archived); }
  private estimate(): FutureEstimate | undefined {
    const a = futureEffective(futureState(this.journal), this.topicId), t = this.topic();
    return a && t ? futureEstimate(t, a, Date.now()) : undefined;
  }
  private manage(state: string): void {
    const reply = this.dispatch({ op: 'manage_observation', targetId: this.topicId, state: state });
    this.errorText = reply.code === 'OK' ? '' : '未能更新观察。请稍后再试。';
  }
  @State private confirmWithdraw:boolean=false;
  private withdraw():void{
    const r=this.dispatch({op:'save_observation_answer',targetId:this.topicId,state:'withdrawn',observationValues:{}});
    this.errorText=r.code==='OK'?'':'未撤回，当前回答没有变动。';this.confirmWithdraw=false;
  }
  @Builder private manageDisplay() {
        LifePanel({ heading: '首页展示' }) {
          if (this.archived()) {
            LifeLine({ label: '恢复到首页', icon: 'star', action: () => this.manage('restore') })
          } else {
            LifeLine({ label: futureState(this.journal).mainId === this.topicId ? '取消主要图景' : '设为主要图景', icon: 'star',
              action: () => this.manage(futureState(this.journal).mainId === this.topicId ? 'unmain' : 'main') })
            if (this.topicId !== 'life' && futureState(this.journal).observations.some((o: FutureObservation): boolean => o.topicId === this.topicId)) {
              LifeLine({ label: this.pinned() ? '取消置顶' : '置顶观察', icon: 'star', action: () => this.manage(this.pinned() ? 'unpin' : 'pin') })
            }
            if (this.topicId === 'life' || futureState(this.journal).observations.some((o: FutureObservation): boolean => o.topicId === this.topicId)) {
              LifeLine({ label: '从首页收起', detail: '只改变展示，历次回答不会丢失。', action: () => this.manage('archive') })
            } else LifeLine({ label: '添加到首页', action: () => this.manage('add') })
          }
        }
  }
  build() {
    Column({ space: 13 }) {
      if (this.manageOnly && this.topic()) {
        LifeSectionTitle({ label: this.topic()!.title })
        this.manageDisplay()
        LifeFormError({ message: this.errorText })
        LifePanel() {
          LifeLine({ label: '查看完整图景', icon: 'star', action: () => this.open('futureTopic', this.topicId) })
          LifeLine({ label: '历次回答', icon: 'calendar', action: () => this.open('answers', this.topicId) })
          if (canRecordFuture(this.topic()!)) LifeLine({ label: '关联聊天记录', icon: 'chat', action: () => this.open('futureSources', this.topicId) })
          LifeLine({ label: '观察邀请', icon: 'bell', action: () => this.open('futureInvites', this.topicId) })
        }
      } else if (this.topic()) {
        FutureGraphic({ graphicTitle: this.topic()!.question, kicker: this.topic()!.group, lifeBranch: this.topicId === 'life',
          copy: this.archived() ? '已从未来首页收起，历史回答仍保留。' : '可以按现在的想法回答，也可以以后再回来。' }) { }
        if (this.estimate()) {
          FutureResultCard({ resultTitle: '当前设想', resultNumber: this.estimate()?.value === undefined ? '' : answerLabel(this.estimate()),
            resultCopy: this.estimate()?.summary ?? '', endDay: this.estimate()?.endDay ?? '',
            daysCopy: resultDetails(this.estimate(), this.topic()!.mode !== 'life'),
            plotCount: this.topic()!.mode === 'life' ? 0 : valueCells(this.estimate()) })
        }
        if (this.topicId === 'life' && this.estimate()?.birth && this.estimate()?.horizon) {
          LifeLine({ label: '四季和特别的日子', detail: '在当前人生设想里看看夏天、周末和生日', icon: 'calendar', standalone: true,
            action: () => this.open('futureCalendar', '') })
          FutureLifeGrid({ birthDay: this.estimate()!.birth!, horizon: this.estimate()!.horizon!, observedAt: Date.now() })
        }
        if (this.topic()!.mode === 'calendar' && !futureEffective(futureState(this.journal), 'life')) {
          LifeHint({ label: '需要先回答「我的人生」，才有用来估算特别日子的时间范围。' })
          LifeAction({ label: '去回答「我的人生」', primary: true, action: () => this.open('futureTopic', 'life') })
        }
        Flex({ wrap: FlexWrap.Wrap }) {
          if (this.topic()!.mode !== 'calendar' || futureEffective(futureState(this.journal), 'life')) {
            LifeAction({ label: this.estimate() ? '重新回答' : '回答这个问题', primary: true, action: () => this.begin(this.topicId) })
              .margin({ right: 8, bottom: 8 })
          }
          LifeAction({ label: '历次回答', action: () => this.open('answers', this.topicId) }).margin({ right: 8, bottom: 8 })
          if(this.topic()!.mode!=='calendar'||futureEffective(futureState(this.journal),'life'))LifeAction({label:'临时试算',action:()=>this.open('futureTrial',this.topicId)})
        }.width('100%')
        if(futureEffective(futureState(this.journal),this.topicId)){
          if(!this.confirmWithdraw)LifeAction({label:'撤回当前设想…',action:()=>{this.confirmWithdraw=true;}})
          else LifePanel({heading:'撤回当前设想？'}){
            LifeHint({label:'首页不再使用当前估算；每次已保存的快照和真实记录仍保留。'})
            Row({space:8}){LifeAction({label:'取消',action:()=>{this.confirmWithdraw=false;}});LifeAction({label:'确认撤回',action:()=>this.withdraw()})}.padding(12)
          }
        }
        LifePanel({ heading: '记录与邀请' }) {
          if (canRecordFuture(this.topic()!)) LifeLine({ label: '关联聊天记录', detail: this.recordSummary(),
            icon: 'chat', controlId: 'future-sources', action: () => this.open('futureSources',this.topicId) })
          LifeLine({ label: '观察邀请', detail: '分别管理补记与重答', icon: 'bell', controlId: 'future-invites', action: () => this.open('futureInvites',this.topicId) })
        }
        this.manageDisplay()
        LifeFormError({ message: this.errorText })
      } else LifeHint({ label: '没有找到这个问题。' })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

// Keep raw input in the route owner so backing out of preview never loses partially typed answers.
export interface FutureFieldDraft {
  birth: string; age: string; years: string; rate: string; period: string; days: string;
  pastYears: string; pastDays: string; calendar: string; endDay: string; note: string;
}
function stringOf(n: number | undefined): string { return n === undefined ? '' : String(n); }
export function initialFutureFields(book: LifeBook, topicId: string): FutureFieldDraft {
  const state = futureState(book);
  const values: FutureInputs = state.drafts?.find(d => d.topicId === topicId)?.values ?? futureEffective(state, topicId)?.values ?? {};
  return { birth: values.birth ?? (topicId === 'life' ? state.birth ?? '' : ''), age: stringOf(values.age), years: stringOf(values.years),
    rate: stringOf(values.rate), period: values.period ?? '年', days: stringOf(values.days), pastYears: stringOf(values.pastYears),
    pastDays: stringOf(values.pastDays), calendar: values.calendar ?? calendarKinds[0], endDay: values.endDay ?? '', note: values.note ?? '' };
}
function numberOf(text: string): number | undefined { return text.trim() ? Number(text) : undefined; }
function normalize(topic: FutureTopic, d: FutureFieldDraft): FutureInputs {
  if (topic.mode === 'life') return { birth: d.birth.trim(), age: numberOf(d.age) };
  if (topic.mode === 'calendar') return { calendar: d.calendar };
  if (topic.mode === 'open' || topic.mode === 'stage') return { note: d.note.trim(), endDay: topic.mode === 'stage' ? d.endDay.trim() || undefined : undefined };
  return { years: numberOf(d.years), rate: numberOf(d.rate), period: d.period, days: numberOf(d.days),
    pastYears: numberOf(d.pastYears), pastDays: numberOf(d.pastDays) };
}

@Component
export struct FutureForm {
  @Prop journal: LifeBook = freshBook(); topicId: string = ''; trial:boolean=false;
  getDraft: (id: string) => FutureFieldDraft = (id: string): FutureFieldDraft => initialFutureFields(freshBook(), id);
  saveDraft: (id: string, fields: FutureFieldDraft) => void = () => {};
  preview: (id: string, values: FutureInputs) => void = () => {};
  surveyStep: number = 0; surveyTotal: number = 0; skip: () => void = () => {}; leaveSurvey: () => void = () => {};
  @State fields: FutureFieldDraft = initialFutureFields(freshBook(), ''); @State errorText: string = '';
  @State private trialResult:FutureEstimate|undefined=undefined;
  aboutToAppear(): void { this.fields = this.trial?initialFutureFields(this.journal,this.topicId):this.getDraft(this.topicId); }
  aboutToDisappear(): void { if(!this.trial)this.saveDraft(this.topicId, this.fields); }
  private topic(): FutureTopic | undefined { return topicOf(this.journal, this.topicId); }
  private review(): void {
    const topic = this.topic();
    if (!topic) return;
    const values = normalize(topic, this.fields);
    const at=Date.now(), answer=buildFutureAnswer(this.journal,topic,values,at,'','answered',0);
    if (!answer) {
      this.trialResult=undefined;
      switch (topic.mode) {
        case 'life': this.errorText = '检查出生日期（YYYY-MM-DD）和设想年龄。出生日期不能晚于今天，设想终点须晚于今天。'; break;
        case 'meeting': this.errorText = '检查年数、频率和相聚天数。过去的两项要一起填，相聚天数不能超过整个时间范围。'; break;
        case 'time': this.errorText = '检查年数和频率，平均每天不能超过 24 小时。'; break;
        case 'stage': this.errorText = '先写一段想法。若填写结束日期，请用 YYYY-MM-DD，且不能早于今天。'; break;
        case 'open': this.errorText = '先写一点想法再继续。'; break;
        default: this.errorText = '检查必填项和设想的范围，再预览。';
      }
      return;
    }
    this.errorText = '';
    if(this.trial){this.trialResult=futureEstimate(topic,answer,at);return;}
    this.preview(this.topicId, values);
  }
  build() {
    Column({ space: 13 }) {
      if (this.topic()) {
        if (this.surveyStep) LifeHint({ label: '可选问卷 · ' + this.surveyStep + ' / ' + this.surveyTotal })
        LifeSectionTitle({ label: this.topic()!.title })
        LifePanel() {
          Column({ space: 14 }) {
            Text(this.topic()!.question).fontFamily(FUTURE_SERIF).fontSize(24).fontColor(INK).width('100%')
            if (this.topic()!.mode === 'life') {
              LifeFormField({ caption: '出生日期', contentText: this.fields.birth, example: 'YYYY-MM-DD', limit: 10, fieldId: 'future-birth', changeText: (s: string) => { this.fields.birth = s; } })
              LifeFormField({ caption: '设想活到多少岁', contentText: this.fields.age, example: '例如：90', limit: 3, numeric: true, fieldId: 'future-age', changeText: (s: string) => { this.fields.age = s; } })
            } else if (this.topic()!.mode === 'calendar') {
              Text('选择一个日子').fontSize(14).fontColor(MUTED)
              Select(calendarKinds.map((s: string): SelectOption => ({ value: s }))).selected(calendarKinds.indexOf(this.fields.calendar))
                .value(this.fields.calendar).onSelect((i: number) => { this.fields.calendar = calendarKinds[i]; })
            } else if (this.topic()!.mode === 'open' || this.topic()!.mode === 'stage') {
              LifeFormField({ caption: '此刻的想法', contentText: this.fields.note, example: '写下一句话，也可以多写一点。', limit: 1200, multiline: true,
                fieldId: 'future-note', changeText: (s: string) => { this.fields.note = s; } })
              if (this.topic()!.mode === 'stage') {
                LifeFormField({ caption: '设想结束日期（选填）', contentText: this.fields.endDay, example: 'YYYY-MM-DD', limit: 10, changeText: (s: string) => { this.fields.endDay = s; } })
              }
            } else {
              LifeFormField({ caption: '按这样的频率持续多少年', contentText: this.fields.years, numeric: true, example: '例如：20', limit: 10,
                fieldId: 'future-years', changeText: (s: string) => { this.fields.years = s; } })
              LifeFormField({ caption: '每期约多少' + this.topic()!.unit, contentText: this.fields.rate, example: '例如：10', numeric: true, limit: 10,
                fieldId: 'future-rate', changeText: (s: string) => { this.fields.rate = s; } })
              Text('频率单位').fontSize(13).fontColor(INK)
              LifeChoiceBar({ labels: PERIODS, active: this.fields.period, selectChoice: (s: string) => { this.fields.period = s; } })
              if (this.topic()!.mode === 'meeting') {
                LifeFormField({ caption: '每次相聚多少天（选填）', contentText: this.fields.days, numeric: true, example: '例如：2', limit: 10,
                  changeText: (s: string) => { this.fields.days = s; } })
                LifeFormField({ caption: '过去共同经历多少年（选填）', contentText: this.fields.pastYears, numeric: true, limit: 10,
                  changeText: (s: string) => { this.fields.pastYears = s; } })
                LifeFormField({ caption: '过去平均每年相聚几天（选填）', contentText: this.fields.pastDays, numeric: true, limit: 10,
                  changeText: (s: string) => { this.fields.pastDays = s; } })
              }
            }
          }.width('100%').alignItems(HorizontalAlign.Start).padding(16)
        }
        LifeFormError({ message: this.errorText })
        LifeAction({ label:this.trial?'计算这次试算':'预览这次设想', primary: true, action: () => this.review() })
        if (this.surveyStep) {
          Flex({ wrap: FlexWrap.Wrap }) {
            LifeAction({ label: '跳过这题', controlId: 'future-survey-skip', action: this.skip }).margin({ right: 8, bottom: 8 })
            LifeAction({ label: '结束问卷', action: this.leaveSurvey }).margin({ bottom: 8 })
          }.width('100%')
        }
        if(this.trialResult)FutureResultCard({resultTitle:'上次试算结果 · 未保存',resultNumber:answerLabel(this.trialResult),resultCopy:this.trialResult.summary,endDay:this.trialResult.endDay??'',daysCopy:extraDays(this.trialResult)})
        LifeHint({label:this.trial?'试算不写入草稿、回答历史或真实记录。':'保存新回答不会覆盖过去的回答，也不会创建真实记录。'})
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct FutureReview {
  @Prop journal: LifeBook = freshBook(); topicId: string = ''; values: FutureInputs = {}; reviewedAt: number = 0;
  dispatch: LifeDispatch = unavailableLife; back: () => void = () => {}; saved: (id: string) => void = () => {};
  @State errorText: string = '';
  private topic(): FutureTopic | undefined { return topicOf(this.journal, this.topicId); }
  private result(): FutureEstimate | undefined {
    const t = this.topic();
    if (!t) return undefined;
    const a = buildFutureAnswer(this.journal, t, this.values, this.reviewedAt, '', 'answered', 0);
    return a ? futureEstimate(t, a, this.reviewedAt) : undefined;
  }
  private commit(): void {
    const reply = this.dispatch({ op: 'save_observation_answer', targetId: this.topicId, state: 'answered', observationValues: this.values });
    if (reply.code === 'OK' && reply.entityId) this.saved(reply.entityId);
    else this.errorText = '未能保存。可以返回检查设想，稍后再试。';
  }
  build() {
    Column({ space: 14 }) {
      LifeHint({ label: '确认无误后，会保存一条新回答。这是假设，不是目标。' })
      if (this.result()) {
        FutureResultCard({ resultTitle: this.topic()!.title, resultNumber: this.result()?.value === undefined ? '' : answerLabel(this.result()),
          resultCopy: this.result()?.summary ?? '', endDay: this.result()?.endDay ?? '', daysCopy: extraDays(this.result()) })
        Flex({ wrap: FlexWrap.Wrap }) {
          LifeAction({ label: '确认保存新回答', primary: true, action: () => this.commit() }).margin({ right: 8, bottom: 8 })
          LifeAction({ label: '返回修改', action: this.back })
        }.width('100%')
      } else LifeHint({ label: '设想的条件已变化，请返回重新检查。' })
      LifeFormError({ message: this.errorText })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

export interface FutureHistoryPosition { query:string; state:string; selected:string[]; comparing:boolean; y:number }
export function firstFutureHistory():FutureHistoryPosition{return {query:'',state:'',selected:[],comparing:false,y:0};}
export function copyFutureHistory(s:FutureHistoryPosition,y:number):FutureHistoryPosition{return {query:s.query,state:s.state,selected:s.selected.slice(),comparing:s.comparing,y:y};}
const FUTURE_STATES:string[]=['','answered','withdrawn','unknown'];
const FUTURE_STATE_LABELS:string[]=['全部状态','已回答','已撤回','还不确定'];
@Component
export struct FutureHistory {
  @Prop journal:LifeBook=freshBook(); topicId:string=''; @Prop initial:FutureHistoryPosition=firstFutureHistory(); open:LifeOpen=()=>{};
  remember:(s:FutureHistoryPosition)=>void=()=>{};
  @State private pos:FutureHistoryPosition=firstFutureHistory();
  aboutToAppear():void{this.pos=copyFutureHistory(this.initial,this.initial.y);}
  private statusOf(a:FutureAnswer):string{return a.status==='answered'?'已回答':a.status==='withdrawn'?'已撤回':'还不确定';}
  private answers():FutureAnswer[]{
    const q=this.pos.query.trim().toLowerCase();
    return futureState(this.journal).answers.filter((a:FutureAnswer):boolean=>(!this.topicId||a.topicId===this.topicId)&&
      (!this.pos.state||this.pos.state===a.status)&&(!q||((topicOf(this.journal,a.topicId)?.title??'')+' '+(a.values.note??'')).toLowerCase().includes(q))).slice().reverse();
  }
  private estimateFor(a:FutureAnswer):FutureEstimate|undefined{const t=topicOf(this.journal,a.topicId);return t?futureEstimate(t,a,a.at):undefined;}
  private selection():FutureAnswer[]{const all=futureState(this.journal).answers;return this.pos.selected.flatMap((id:string):FutureAnswer[]=>{
    const a=all.find(x=>x.id===id);return a?[a]:[];
  });}
  private save():void{this.pos=copyFutureHistory(this.pos,this.pos.y);this.remember(this.pos);}
  private toggle(id:string):void{
    const candidate=this.answers().find(a=>a.id===id);
    if(!candidate||candidate.status!=='answered')return;
    const previous=this.selection();
    const ids=previous.length&&previous[0].topicId!==candidate.topicId?[]:this.pos.selected;
    this.pos.selected=ids.includes(id)?ids.filter(x=>x!==id):ids.length<2?ids.concat([id]):[ids[1],id];this.save();
  }
  build(){Column({space:12}){
    if(this.topicId)LifeSectionTitle({label:topicOf(this.journal,this.topicId)?.title??'这个问题'})
    TextInput({text:this.pos.query,placeholder:'按问题或回答中的文字筛选'}).onChange(s=>{this.pos.query=s;this.save();})
    Row({space:6}){
      Select(FUTURE_STATE_LABELS.map((s:string):SelectOption=>({value:s}))).value(FUTURE_STATE_LABELS[Math.max(0,FUTURE_STATES.indexOf(this.pos.state))]).onSelect(i=>{this.pos.state=FUTURE_STATES[i];this.save();})
      LifeAction({label:this.pos.comparing?'退出对照':'对照两次回答',primary:this.pos.comparing,action:()=>{this.pos.comparing=!this.pos.comparing;this.save();}})
    }.width('100%')
    if(this.pos.comparing){
      LifeHint({label:'选择同一个问题的两次已保存回答；改选其他问题会重新选择。结果以各自保存时为准。已选 '+this.pos.selected.length+'/2。'})
      if(this.selection().length===2)LifePanel({heading:'两次回答 · 当时的快照'}){
        ForEach(this.selection(),(a:FutureAnswer)=>{
          LifeLine({label:(topicOf(this.journal,a.topicId)?.title??'生活观察')+' · '+whenAt(a.at),detail:answerLabel(this.estimateFor(a))||this.statusOf(a),action:()=>this.open('futureSnapshot',a.id)})
        },(a:FutureAnswer):string=>a.id)
      }
    }
    LifePanel({heading:this.topicId?'每一次都是当时的设想':'全部回答'}){
      if(!this.answers().length)LifeHint({label:'没有符合条件的回答。'})
      ForEach(this.answers().filter(a=>!this.pos.comparing||a.status==='answered'),(a:FutureAnswer)=>{
        LifeLine({label:(this.pos.comparing&&this.pos.selected.includes(a.id)?'已选 · ':'')+(topicOf(this.journal,a.topicId)?.title??'生活观察'),detail:whenAt(a.at)+' · '+this.statusOf(a),
          icon:'calendar',controlId:'future-answer-'+a.id,action:()=>{if(this.pos.comparing)this.toggle(a.id);else this.open('futureSnapshot',a.id);}})
      },(a:FutureAnswer):string=>a.id+':'+String(this.pos.comparing)+':'+String(this.pos.selected.includes(a.id)))
    }
    if(!this.topicId&&!this.pos.query&&!this.pos.state&&!this.pos.comparing&&this.journal.answers.length)LifePanel({heading:'旧版设想 · 只读存档'}){
      ForEach(this.journal.answers.slice().reverse(),(a:LifeAnswer)=>{LifeLine({label:dateKey(a.at),detail:'人生 · 相聚 · 阅读',icon:'calendar',action:()=>this.open('legacyAnswer',a.id)})},(a:LifeAnswer):string=>a.id)
    }
  }.width('100%').alignItems(HorizontalAlign.Start)}
}

@Component
export struct FutureSnapshot {
  @Prop journal: LifeBook = freshBook(); snapshotId: string = ''; @Prop justSaved: boolean = false; open: LifeOpen = () => {};
  advanceSurvey: (topicId: string) => void = () => {}; inSurvey: boolean = false;
  private item(): FutureAnswer | undefined { return futureState(this.journal).answers.find((a: FutureAnswer): boolean => a.id === this.snapshotId); }
  private result(): FutureEstimate | undefined {
    const a = this.item(), topic = a ? topicOf(this.journal, a.topicId) : undefined;
    return a && topic ? futureEstimate(topic, a, a.at) : undefined;
  }
  build() {
    Column({ space: 13 }) {
      if (this.item()) {
        if (this.justSaved) LifeHint({ label: '这次设想已保存。以后改变看法，还可以重新回答。' })
        LifeSectionTitle({ label: topicOf(this.journal, this.item()!.topicId)?.title ?? '生活观察' })
        if (this.result()) {
          FutureResultCard({ resultTitle: whenAt(this.item()!.at) + ' · 当时的设想',
            resultNumber: this.result()?.value === undefined ? '' : answerLabel(this.result()),
            resultCopy: this.result()?.summary ?? '', endDay: this.result()?.endDay ?? '', daysCopy: extraDays(this.result()) })
        } else LifeHint({ label: dateKey(this.item()!.at) + (this.item()!.status === 'withdrawn' ? ' · 已撤回' : ' · 还不确定') })
        if (this.result()?.birth && this.result()?.horizon) {
          LifeLine({ label: '四季和特别的日子', detail: '在当前人生设想里看看夏天、周末和生日', icon: 'calendar', standalone: true,
            action: () => this.open('futureCalendar', '') })
          FutureLifeGrid({ birthDay: this.result()!.birth!, horizon: this.result()!.horizon!, observedAt: this.item()!.at })
        }
        if (this.inSurvey) LifeAction({ label: '继续问卷', controlId: 'future-survey-next', primary: true, action: () => this.advanceSurvey(this.item()!.topicId) })
        else if (this.justSaved) LifeAction({ label: '历次回答', action: () => this.open('answers', this.item()!.topicId) })
      } else LifeHint({ label: '没有找到这份回答。' })
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct LegacyFutureAnswer {
  @Prop journal: LifeBook = freshBook(); snapshotId: string = '';
  private item(): LifeAnswer | undefined { return this.journal.answers.find((a: LifeAnswer): boolean => a.id === this.snapshotId); }
  build() {
    Column({ space: 10 }) {
      if (this.item()) {
        LifeHint({ label: dateKey(this.item()!.at) + ' · 旧版设想。仅保留原记录，不计入新的生活观察。' })
        FutureResultCard({ resultTitle: '人生', resultNumber: (this.item()!.horizon - this.item()!.age) + ' 年',
          resultCopy: '作答时 ' + this.item()!.age + ' 岁 · 假设活到 ' + this.item()!.horizon + ' 岁' })
        FutureResultCard({ resultTitle: '相聚', resultNumber: (this.item()!.years * this.item()!.visits) + ' 次',
          resultCopy: this.item()!.years + ' 年 · 每年 ' + this.item()!.visits + ' 次',
          daysCopy: this.item()!.visitDays === undefined ? '' : '每次 ' + this.item()!.visitDays + ' 天' })
        FutureResultCard({ resultTitle: '阅读', resultNumber: readingTotal(this.item()!) + ' 本',
          resultCopy: (this.item()!.readYears ?? (this.item()!.horizon - this.item()!.age)) + ' 年 · 每年 ' + this.item()!.books + ' 本' })
        if (this.item()!.wish) FutureResultCard({ resultTitle: '阶段与愿望', resultCopy: this.item()!.wish })
      } else LifeHint({ label: '没有找到这份旧版回答。' })
    }.width('100%')
  }
}
