import { LengthMetrics } from '@kit.ArkUI';
import { LifeBook, LifeOpen, LifeRoom, dateKey, freshBook, key } from '../model/Journal';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { blankDiary, hasDiaryContent, mailView, MailView } from '../model/Mail';
import { copyTemplate, templateOn } from '../model/MailTemplates';
import { DiarySection, DiarySlot, DiaryTemplate, MailPreferences } from '../model/MailTypes';
import { LifeAction, LifeHint, LifeLine, LifePanel } from './Paper';
import { diaryMood } from './DiaryBlocks';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { DiaryPaper, DiaryPaperPrompt, diaryBodyLine, diaryBodySize, diaryWritingHeight, diaryWritingPlaceholder } from './DiaryPaper';

interface FormatGroup { name: string; ids: string[] }
const groups: FormatGroup[] = [
  {name:'简单记录',ids:['free','three','fragment','chron']},
  {name:'认识自己',ids:['classic','mood','review','thanks']},
  {name:'其他表达方式',ids:['photo','scrap','letter','observe']},
  {name:'自定义',ids:['custom']}
];
const samples: string[] = ['今天发生了什么？','有什么值得留下的细节？','此刻的感受是什么？'];

export interface DiaryPreferenceDraft {
  prefs: MailPreferences; revision: number; custom?: DiaryTemplate; changeToday?: boolean; diaryRevision?: number;
}
function previewMail(book:LifeBook,draft?:DiaryPreferenceDraft):MailView {
  const view=mailView(book,Date.now(),'');
  if (draft) {
    view.prefs=draft.prefs; view.prefsRevision=draft.revision;
    if (draft.custom) view.templates=view.templates.map(t=>t.id==='custom' ? draft.custom! : t);
    view.todayTemplates=view.templates.map(t=>templateOn(t,view.today,view.prefs.vary));
  }
  return view;
}

@Component
export struct DiaryFormatList {
  @Prop journal: LifeBook = freshBook();
  @Prop staged: DiaryPreferenceDraft | undefined = undefined;
  open: LifeOpen = () => {};
  private view(): MailView { return previewMail(this.journal,this.staged); }
  build() {
    Column({ space: 12 }) {
      LifeHint({ label:'格式决定之后新开的主信纸。今天没保存的信纸可以同时换；已经保存的日记不改。' })
      ForEach(groups, (g: FormatGroup) => {
        LifePanel({ heading: g.name }) {
          ForEach(g.ids, (id: string) => {
            LifeLine({ icon:'mail', label: this.view().templates.find(t => t.id === id)?.name ?? '',
              detail: (this.view().prefs.template === id ? '正在使用 · ' : '') + (this.view().templates.find(t => t.id === id)?.description ?? ''),
              controlId:'diary-format-' + id, action: () => this.open('diaryPreview',id) })
          }, (id: string): string => id)
        }
      }, (g: FormatGroup): string => g.name)
    }.width('100%')
  }
}

@Component
export struct DiaryFormatPreview {
  @Prop journal: LifeBook = freshBook();
  @Prop staged: DiaryPreferenceDraft | undefined = undefined;
  templateId: string = '';
  open: LifeOpen = () => {};
  dispatch: LifeDispatch = unavailableLife;
  finish: () => void = () => {};
  @State private confirm: boolean = false;
  @State private exampleMood: number = 0;
  @StorageProp('lifeDesignPrefs') previewPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @State private feedback: string = '';
  private view(): MailView { return previewMail(this.journal,this.staged); }
  private template(): DiaryTemplate | undefined { return this.view().todayTemplates.find(t => t.id === this.templateId); }
  private sections(): DiarySection[] {
    const template = this.template();
    return template ? blankDiary(template).sections : [];
  }
  private apply(onlyNew: boolean = false): void {
    const v = this.view(), today = v.pages.find(p => !p.specialty && p.day === v.today);
    const needsChange = !!today && !today.saved && (today.template.id !== this.templateId ||
      today.template.version !== v.templates.find(t => t.id === this.templateId)?.version || !!this.staged?.custom && this.templateId === 'custom');
    const changeToday = needsChange && !onlyNew;
    if (changeToday && today && hasDiaryContent(today.draft) && !this.confirm) { this.confirm = true; return; }
    const r = this.dispatch({op:'select_diary_template',templateId:this.templateId,expectedMailRevision:v.prefsRevision,
      done: needsChange ? changeToday : undefined, expectedDiaryRevision:today?.revision});
    if (r.code === 'OK') this.finish(); else this.feedback = '未能切换格式，请返回重试。';
  }
  @Builder writingSample(placeholder: string, height: number) {
    Column() {
      Text(placeholder).width('100%').fontSize(diaryBodySize(this.previewPrefs.size)).lineHeight(diaryBodyLine(this.previewPrefs.size))
        .fontColor(designTone(this.previewPrefs.tone).muted)
    }.width('100%').constraintSize({minHeight:height}).alignItems(HorizontalAlign.Start).accessibilityLevel('no-hide-descendants')
  }
  build() {
    Column({ space: 12 }) {
      Column({space:5}) {
        Text(this.template()?.name ?? '').fontSize(24).fontFamily('serif').fontColor(designTone(this.previewPrefs.tone).ink)
        Text(this.template()?.description ?? '').fontSize(designSize(this.previewPrefs.size).label)
          .fontColor(designTone(this.previewPrefs.tone).muted)
      }.width('100%').padding({left:4,right:4,top:4}).alignItems(HorizontalAlign.Start)
      if (this.template()) {
        DiaryPaper({controlId:'diary-preview-paper'}) {
          if (this.template()?.kind === 'mood') {
            DiaryPaperPrompt({label:'今天的心情（选填）'})
            Flex({wrap:FlexWrap.Wrap,space:{main:LengthMetrics.vp(6),cross:LengthMetrics.vp(6)}}) {
              ForEach([1,2,3,4,5], (level:number) => {
                LifeAction({label:diaryMood(level),primary:this.exampleMood===level,action:() => { this.exampleMood=this.exampleMood===level?0:level; }})
              }, (level:number):string => String(level))
            }.width('100%')
          }
          if (this.template()?.kind === 'letter') {
            DiaryPaperPrompt({label:'写给谁（选填）'})
            this.writingSample('人、事物，或某一天的自己',44)
          }
          ForEach(this.sections(), (section: DiarySection) => {
            Column({space:2}) {
              Row() {
                DiaryPaperPrompt({label:section.title || '自由书写'}).layoutWeight(1)
              }.width('100%').constraintSize({minHeight:44}).padding({right:44})
              this.writingSample(diaryWritingPlaceholder(this.sections().length),diaryWritingHeight(this.sections().length))
            }.width('100%').alignItems(HorizontalAlign.Start)
          }, (section: DiarySection): string => section.id)
          if (this.template()?.kind === 'fragment') DiaryPaperPrompt({label:'写的时候可以继续添加片段。'})
        }
      }
      DiaryPaperPrompt({label:this.template()?.kind === 'photo' || this.template()?.kind === 'scrap' ?
        '仅预览。写日记时，从栏目右侧的「···」插入照片或素材。' : '仅预览，不会写入日记。'})
      if (this.confirm) {
        LifePanel({ heading:'今天已有草稿' }) {
          LifeHint({label:'如果同时换今天，旧栏目与内容会保留在新信纸末尾；也可以只给以后的新信纸用。'})
          Flex({wrap:FlexWrap.Wrap,space:{main:LengthMetrics.vp(6),cross:LengthMetrics.vp(6)}}) {
            LifeAction({label:'同时换今天',primary:true,action:() => this.apply()})
            LifeAction({label:'只用于之后',action:() => this.apply(true)})
            LifeAction({label:'取消',action:() => { this.confirm = false; }})
          }.padding(12)
        }
      } else {
        Flex({wrap:FlexWrap.Wrap,space:{main:LengthMetrics.vp(6),cross:LengthMetrics.vp(6)}}) {
          LifeAction({label:'使用此格式',controlId:'diary-use-format',primary:true,action:() => this.apply()})
          LifeAction({label:this.templateId==='custom'?'编辑自定义格式':'复制为自定义', action:() => this.open('diaryCustom',this.templateId)})
        }.width('100%')
      }
      if (this.feedback) LifeHint({label:this.feedback})
    }.width('100%')
  }
}

@Component
struct DiaryCustomSlot {
  @Prop slot: DiarySlot = {id:'',question:'',mode:'fixed',theme:'free'};
  @Prop first: boolean = false;
  @Prop last: boolean = false;
  @Prop single: boolean = false;
  @Prop slotIndex: number = 0;
  patch: (id: string, field: string, value: string) => void = () => {};
  move: (id: string, step: number) => void = () => {};
  build() {
    LifePanel({heading:'栏目 ' + String(this.slotIndex + 1)}) {
      Column({space:8}) {
        Select([{value:'固定问题'},{value:'主题题池'},{value:'空白栏目'}]).selected(['fixed','theme','blank'].indexOf(this.slot.mode))
          .value(this.slot.mode==='fixed'?'固定问题':this.slot.mode==='theme'?'主题题池':'空白栏目')
          .onSelect((i:number) => this.patch(this.slot.id,'mode',['fixed','theme','blank'][i]))
        if (this.slot.mode==='fixed') TextInput({text:this.slot.question,placeholder:'输入问题'}).maxLength(150)
          .onChange((s:string) => this.patch(this.slot.id,'question',s))
        if (this.slot.mode==='theme') Select([{value:'事情'},{value:'人物'},{value:'感受'},{value:'思考'},{value:'未来'},{value:'感官'}])
          .selected(['event','people','mood','thought','future','sensory'].indexOf(this.slot.theme))
          .value(['事情','人物','感受','思考','未来','感官'][['event','people','mood','thought','future','sensory'].indexOf(this.slot.theme)] ?? '选择主题')
          .onSelect((i:number) => this.patch(this.slot.id,'theme',['event','people','mood','thought','future','sensory'][i]))
        Row({space:6}) {
          LifeAction({label:'上移',inactive:this.first,action:() => this.move(this.slot.id,-1)})
          LifeAction({label:'下移',inactive:this.last,action:() => this.move(this.slot.id,1)})
          LifeAction({label:'移除',inactive:this.single,action:() => this.move(this.slot.id,0)})
        }
      }.width('100%').padding(12).alignItems(HorizontalAlign.Start)
    }
  }
}

@Component
export struct DiaryCustomFormat {
  @Prop journal: LifeBook = freshBook();
  @Prop staged: DiaryPreferenceDraft | undefined = undefined;
  templateId: string = '';
  dispatch: LifeDispatch = unavailableLife;
  finish: () => void = () => {};
  @State private form: DiaryTemplate = {id:'custom',name:'',description:'',kind:'fields',slots:[],version:1};
  @State private feedback: string = '';
  private revision: number = 0;
  @State private askToday: boolean = false;
  aboutToAppear(): void {
    const v = previewMail(this.journal,this.staged);
    this.revision = v.prefsRevision;
    const t = v.templates.find(x => x.id === this.templateId);
    if (!t) return;
    const copied = copyTemplate(t);
    if (!copied.slots.length) copied.slots = samples.map((q:string): DiarySlot => ({id:key(),question:q,mode:'fixed',theme:'free'}));
    if (t.id !== 'custom') copied.name += ' · 自定义';
    this.form = copied;
  }
  private slot(id: string): DiarySlot { return this.form.slots.find(s => s.id === id) ?? {id:'',question:'',mode:'blank',theme:'free'}; }
  private slotIndex(id: string): number { return this.form.slots.findIndex(s => s.id === id); }
  private patch = (id: string, field: string, value: string): void => {
    const next = copyTemplate(this.form), s = next.slots.find(x => x.id === id);
    if (!s || (field === 'question' && s.question === value)) return;
    if (field === 'mode') { s.mode = value; if (value === 'theme' && s.theme === 'free') s.theme = 'event'; }
    else if (field === 'theme') s.theme = value;
    else s.question = value;
    this.form = next;
  };
  private move = (id: string, step: number): void => {
    const at = this.slotIndex(id), next = copyTemplate(this.form);
    if (at < 0 || (step && (at+step < 0 || at+step >= next.slots.length)) || (!step && next.slots.length < 2)) return;
    const rows = next.slots.splice(at,1);
    if (step) next.slots.splice(at+step,0,rows[0]);
    this.form = next;
  };
  private save(onlyNew: boolean = false): void {
    if (!this.form.name.trim() || this.form.slots.some(s=>s.mode==='fixed' && !s.question.trim())) { this.feedback = '请填写格式名和固定问题。'; return; }
    const v = mailView(this.journal,Date.now(),'');
    const today = v.pages.find(p=>!p.specialty && p.day===v.today);
    const convert = !onlyNew && !!today && !today.saved;
    if (convert && today && hasDiaryContent(today.draft) && !this.askToday) { this.askToday = true; return; }
    const r = this.dispatch({op:'select_diary_template',templateId:'custom',customTemplate:this.form,expectedMailRevision:this.revision,
      done:today && !today.saved ? convert : undefined,expectedDiaryRevision:today?.revision});
    if (r.code==='OK') this.finish(); else this.feedback = '格式没能保存，已保留当前编辑。';
  }
  build() {
    Column({space:10}) {
      LifePanel({heading:'格式名称'}) {
        TextInput({text:this.form.name,placeholder:'我的信纸'}).maxLength(50).onChange((s:string) => {
          if (this.form.name !== s) { const t = copyTemplate(this.form); t.name=s; this.form=t; }
        })
        LifeHint({label:'保存为你的自定义格式。今天未保存的信纸可一起切换，已保存的日记不变。'})
      }
      if (this.askToday) {
        LifePanel({heading:'今天已有草稿'}) {
          LifeHint({label:'转换会保留原栏目与内容。也可以只给以后的新信纸用。'})
          Flex({wrap:FlexWrap.Wrap,space:{main:LengthMetrics.vp(5),cross:LengthMetrics.vp(5)}}) {
            LifeAction({label:'同时换今天',primary:true,action:() => this.save()})
            LifeAction({label:'只用于之后',action:() => this.save(true)})
            LifeAction({label:'取消',action:() => { this.askToday=false; }})
          }.padding(10)
        }
      } else LifeAction({label:'保存自定义格式',primary:true,action:() => this.save()})
      if (this.feedback) LifeHint({label:this.feedback})
      ForEach(this.form.slots.map(s=>s.id), (id:string) => {
        DiaryCustomSlot({slot:this.slot(id),slotIndex:this.slotIndex(id),first:this.slotIndex(id)===0,last:this.slotIndex(id)===this.form.slots.length-1,
          single:this.form.slots.length===1,patch:this.patch,move:this.move})
      }, (id:string):string => id)
      if (this.form.slots.length < 12) LifeAction({label:'＋ 添加栏目',action:() => {
        const t=copyTemplate(this.form); t.slots.push({id:key(),question:'',mode:'blank',theme:'free'}); this.form=t;
      }})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct DiarySpecial {
  @Prop day: string = '';
  @Prop journal: LifeBook = freshBook();
  dispatch: LifeDispatch = unavailableLife;
  created: (id:string) => void = () => {};
  @State private feedback: string = '';
  private create(id: string): void {
    const r=this.dispatch({op:'create_special_diary',templateId:id,diaryDay:this.day});
    if (r.code==='OK' && r.entityId) this.created(r.entityId);
    else this.feedback='没能创建专项信纸，请检查日期或稍后重试。';
  }
  build() {
    Column({space:12}) {
      LifePanel({heading:this.day + ' · 写一篇专项'}) {
        LifeHint({label:'专项信纸与当天主信纸分开，同一天可以写多篇。'})
        ForEach(mailView(this.journal,Date.now(),this.day).specialties, (p:DiaryTemplate) => {
          LifeLine({icon:'mail',label:p.name,detail:p.slots.map(s=>s.question).join(' / '),controlId:'diary-special-' + p.id,action:() => this.create(p.id)})
        }, (p:DiaryTemplate):string => p.id)
      }
      if (this.feedback) LifeHint({label:this.feedback})
    }.width('100%')
  }
}

@Component
export struct DiarySettings {
  @Prop journal: LifeBook = freshBook();
  @Prop sources: boolean = false;
  @Prop staged: DiaryPreferenceDraft | undefined = undefined;
  storePreferences: (p:MailPreferences)=>void = ()=>{};
  dispatch: LifeDispatch = unavailableLife;
  open: LifeOpen = () => {};
  back: () => void = () => {};
  @StorageProp('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @State private pausePicker: boolean = false;
  @State private prefs: MailPreferences = mailView(freshBook(),Date.now(),'').prefs;
  @State private feedback: string = '';
  private revision: number = 0;
  aboutToAppear(): void {
    const v = previewMail(this.journal,this.staged);
    this.prefs = JSON.parse(JSON.stringify(v.prefs)) as MailPreferences;
    this.revision = v.prefsRevision;
  }
  private modify(field: string, value: boolean): void {
    const p=JSON.parse(JSON.stringify(this.prefs)) as MailPreferences;
    if (field==='vary') p.vary=value;
    else if (field==='bonus') p.bonus=value;
    else if (field==='material') p.material=value;
    else p.bonusFrequency=value?'每天':'偶尔';
    this.prefs=p;
    if (!this.sources) this.storePreferences(p);
  }
  private allow(id: string, value: boolean): void {
    const p=JSON.parse(JSON.stringify(this.prefs)) as MailPreferences;
    p.materialExcluded=p.materialExcluded.filter(i=>i!==id);
    if (!value) p.materialExcluded.push(id);
    this.prefs=p;
    if (!this.sources) this.storePreferences(p);
  }
  private weekday(day: number): void {
    const p=JSON.parse(JSON.stringify(this.prefs)) as MailPreferences;
    p.weekdays=p.weekdays.includes(day)?p.weekdays.filter(d=>d!==day):p.weekdays.concat([day]);
    this.prefs=p;
    if (!this.sources) this.storePreferences(p);
  }
  private pause(day: string): void {
    const p=JSON.parse(JSON.stringify(this.prefs)) as MailPreferences; p.pauseUntil=day; this.prefs=p;
    if (!this.sources) this.storePreferences(p);
    this.pausePicker=false;
  }
  private save(): void {
    if (this.sources && this.staged) { this.storePreferences(this.prefs); this.back(); return; }
    const r=this.dispatch({op:'save_mail_preferences',expectedMailRevision:this.revision,mailPreferences:this.prefs,
      customTemplate:this.staged?.custom,done:this.staged?.changeToday,expectedDiaryRevision:this.staged?.diaryRevision});
    if (r.code==='OK') this.back();
    else this.feedback=r.code==='CONFLICT'?'设置已在另一处更新。没有覆盖，请重新打开。':'未能保存设置。';
  }
  @Builder toggle(label: string, value: boolean, update: (v:boolean)=>void, controlId: string = '') {
    Row({space:8}) {
      Text(label).fontSize(15).fontColor(designTone(this.designPrefs.tone).ink).layoutWeight(1)
      Toggle({type:ToggleType.Switch,isOn:value}).selectedColor(designTone(this.designPrefs.tone).action).accessibilityText(label).id(controlId).onChange(update)
    }.width('100%').padding(12)
  }
  build() {
    Column({space:12}) {
      if (this.sources) {
        LifePanel({heading:'哪些聊天可以成为写信素材？'}) {
          LifeHint({label:'只影响之后可挑选的素材。已经写进日记的快照会保留，日记本身不会出现在素材里。'})
          this.toggle('启用日记素材',this.prefs.material,(v:boolean) => this.modify('material',v))
          ForEach(this.journal.rooms.filter(r=>r.id!=='daily' && r.id!=='files'), (r:LifeRoom) => {
            this.toggle(r.title,!this.prefs.materialExcluded.includes(r.id),(v:boolean) => this.allow(r.id,v),'diary-source-switch-' + r.id)
          }, (r:LifeRoom):string => r.id)
        }
      } else {
        LifePanel({heading:'信纸与话题'}) {
          LifeLine({label:'更换格式',detail:(previewMail(this.journal,this.staged).templates.find(t=>t.id===this.prefs.template)?.name ?? '')+' · 预览、切换、自定义',action:() => this.open('diaryFormats','')})
          this.toggle('主日记问题轮换',this.prefs.vary,(v:boolean) => this.modify('vary',v))
          this.toggle('额外话题',this.prefs.bonus,(v:boolean) => this.modify('bonus',v))
          if (this.prefs.bonus) this.toggle('每天给额外话题（关闭为偶尔）',this.prefs.bonusFrequency==='每天',(v:boolean) => this.modify('frequency',v))
        }
        LifePanel({heading:'底稿与邀请'}) {
          LifeLine({icon:'note',label:'来源授权',action:() => this.open('diarySources','')})
          LifeLine({icon:'bell',label:'写日记邀请',detail:'与「生活」共用晚间时段；不单独发顶部通知',action:() => this.open('proactive','')})
        }
        LifePanel({heading:'何时邀请我写日记'}) {
          LifeHint({label:'只控制日记邀请，不改变晚安。暂停日期当天也不发送。'})
          Flex({wrap:FlexWrap.Wrap,space:{main:LengthMetrics.vp(6),cross:LengthMetrics.vp(6)}}) {
            ForEach([1,2,3,4,5,6,0],(d:number) => {
              LifeAction({label:['周日','周一','周二','周三','周四','周五','周六'][d],primary:this.prefs.weekdays.includes(d),action:() => this.weekday(d)})
            },(d:number):string=>String(d))
          }.padding(12)
          LifeLine({label:'暂时暂停邀请',detail:this.prefs.pauseUntil ? '暂停到 ' + this.prefs.pauseUntil : '未设置暂停日期',action:() => { this.pausePicker = !this.pausePicker; }})
          if (this.pausePicker) CalendarPicker({selected:new Date()}).onChange((day:Date) => this.pause(dateKey(day.getTime()))).accessibilityText('选择暂停到哪一天').margin(12)
          if (this.prefs.pauseUntil) LifeAction({label:'取消暂停',action:() => this.pause('')})
        }
      }
      LifeAction({label:this.sources&&this.staged?'确认来源（待保存）':'保存设置',controlId:'diary-settings-save',primary:true,action:() => this.save()})
      if (this.feedback) LifeHint({label:this.feedback})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
