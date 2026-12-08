import { Scene471 } from '../model/Scene471Catalog';
import { MyLifeSceneGroup, MyLifeScenePick, myLifeSceneExamples, myLifeSceneGroups, myLifeSceneHiddenKeys, myLifeSceneRecommendations } from '../model/MyLifeSceneGuide';
import { SceneNativeCatalog } from './SceneNative471';
import { SceneNativeFilter, sceneNativeFilter, sceneNativeSavedSetups, sceneNativeSearchOriginals } from './SceneNativeData';
import { MY_LIFE_CHANGES, MY_LIFE_COMMON, MY_LIFE_PAINS, MY_LIFE_QUESTIONS, MyLifeGroup, MyLifeOption, MyLifeQuestion, MyLifeSample } from '../model/MyLifeCatalog';
import { MyLifeConfigured, MyLifeGuideState, MyLifeSave, MyLifeSavedSetup, copyMyLife, emptyMyLife, myLifeActive, myLifeCanQueue, myLifeGroup, myLifePending, myLifeQueue, myLifeRemovePending, myLifeRows, myLifeSample } from '../model/MyLifeGuide';
import { LifeOpen } from '../model/Journal';
import { lifePreset } from '../model/LifePresets';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { LifeAction, LifeHint, LifeLine, LifePanel, art } from './Paper';
import { lifeTapEffect } from './LifeMotion';

function myLifeArt(id:string):string {
  switch(id){
    case 'house':case 'person':case 'people':case 'heart':case 'cat':return 'life';
    case 'case':case 'laptop':return 'work';
    case 'bell':case 'clock':case 'calendar':return id;
    case 'bulb':case 'leaf':case 'gift':return 'star';
    case 'car':case 'card':case 'bag':return 'things';
    default:return id;
  }
}

function myLifeShortcutArt(id:string):Resource {
  switch(id){
    case 'check':return $r('app.media.my_life_icon_check');
    case 'heart':return $r('app.media.my_life_icon_heart');
    case 'bed':return $r('app.media.my_life_icon_bed');
    case 'cc':return $r('app.media.my_life_icon_card');
    case 'refund':return $r('app.media.my_life_icon_refund');
    case 'food':return $r('app.media.my_life_icon_bag');
    default:return $r('app.media.my_life_icon_calendar');
  }
}

interface MyLifeIntroCopy {
  title:string;
  summary:string;
}
interface MyLifeRecommendationContent {
  groups:MyLifeSceneGroup[];
  hidden:MyLifeScenePick[];
}

@Component
export struct MyLifePage {
  @StorageProp('lifeDesignPrefs') design:LifeDesignPreferences=defaultDesignPreferences();
  @StorageProp('lifeSystemMotion') systemMotion:number=-1;
  @Prop roomId:string=''; @Prop sceneFilter:SceneNativeFilter=sceneNativeFilter();
  chooseScene:(s:Scene471)=>void=()=>{}; filterScenes:(f:SceneNativeFilter)=>void=()=>{};
  @Prop view:string='myLife'; @Prop target:string=''; @Prop query:string='';
  @Prop guide:MyLifeGuideState=emptyMyLife();
  @Prop configured:MyLifeConfigured[]=[];
  @Prop history:boolean=false;
  @State private recommendationGroup:string='';
  @State private managingRecommendations:boolean=false;
  open:LifeOpen=()=>{};
  back:()=>void=()=>{};
  save:MyLifeSave=()=>false;
  search:(query:string)=>void=()=>{};
  openPreset:(id:string)=>void=()=>{};
  resetScroll:()=>void=()=>{};
  finishQuestions:()=>void=()=>{};
  showHistory:(history:boolean)=>void=()=>{};

  private known():number {return Object.keys(this.guide.profile).length;}
  private activeRows():MyLifeConfigured[] {return this.configured.filter((r:MyLifeConfigured):boolean=>r.active);}
  private pending():MyLifeSample[] {return myLifePending(this.guide,this.configured);}
  private intro():string {
    return this.guide.step>=0?'继续上次问答':this.known()>0?'继续认识我的生活':'认识我的生活';
  }
  private nextQuestion(from:number):number {
    for(let i=from;i<MY_LIFE_QUESTIONS.length;i++)if(!this.guide.profile[MY_LIFE_QUESTIONS[i].id])return i;
    return -1;
  }
  private start():void {
    if(this.guide.step<0){
      const step=this.nextQuestion(0);
      if(step<0){this.open('myLifeProfile','');return;}
      const next=copyMyLife(this.guide);next.step=step;next.draft=[];
      if(!this.save(next))return;
    }
    this.open('myLifeQuestion','');
  }
  private step():number {return this.target?MY_LIFE_QUESTIONS.findIndex(q=>q.id===this.target):this.guide.step;}
  private choices():string[] {return this.target?(this.guide.editDraft??[]):this.guide.draft;}
  private edit(id:string):void {
    const next=copyMyLife(this.guide);next.editDraft=(next.profile[id]??[]).slice();
    if(this.save(next))this.open('myLifeQuestion',id);
  }
  private choose(title:string):void {
    const next=copyMyLife(this.guide);
    const exclusive:RegExp=/^(没有|暂时没有)$/;
    const draft=this.choices();
    const selected=draft.includes(title)?draft.filter(t=>t!==title):exclusive.test(title)?[title]:draft.filter(t=>!exclusive.test(t)).concat([title]);
    if(this.target)next.editDraft=selected;else next.draft=selected;
    this.save(next);
  }
  private answer(skip:boolean):void {
    const at=this.step(),q=MY_LIFE_QUESTIONS[at];if(!q)return;
    const next=copyMyLife(this.guide);
    if(!skip){if(!this.choices().length)return;next.profile[q.id]=this.choices().slice();}
    if(this.target)next.editDraft=[];else next.draft=[];
    if(!this.target)next.step=this.nextQuestion(at+1);
    if(!this.save(next))return;
    if(this.target){this.back();return;}
    if(next.step<0)this.finishQuestions();else this.resetScroll();
  }
  private related():MyLifeSample[] {
    return myLifeRows(myLifeGroup(this.target)?.ids??[]);
  }
  private stateLabel(sample:MyLifeSample):string {
    if(myLifeActive(sample,this.configured))return '已交代 · 查看详情';
    if(this.pending().some(s=>s.id===sample.id))return '待配置 · 尚未启用';
    if(!sample.presetId)return '查看介绍 · 真机暂未开放';
    return lifePreset(sample.presetId)?.summary??sample.summary;
  }
  private visit(sample:MyLifeSample):void {
    const active=myLifeActive(sample,this.configured);
    if(active){this.open('myLifeSample',sample.id);return;}
    if(sample.presetId){this.openPreset(sample.presetId);return;}
    this.open('myLifeSample',sample.id);
  }
  private eligible():MyLifeSample[] {
    return this.related().filter(s=>myLifeCanQueue(s,this.guide,this.configured));
  }
  private selected(id:string):boolean {return !(this.guide.excluded[this.target]??[]).includes(id);}
  private picked():string[] {return this.eligible().filter(s=>this.selected(s.id)).map(s=>s.id);}
  private toggle(id:string):void {
    const next=copyMyLife(this.guide),list=next.excluded[this.target]??[];
    next.excluded[this.target]=list.includes(id)?list.filter(k=>k!==id):list.concat([id]);this.save(next);
  }
  private bulk(select:boolean):void {
    const next=copyMyLife(this.guide);
    next.excluded[this.target]=select?[]:this.eligible().map(s=>s.id);this.save(next);
  }
  private hideScene(scene:Scene471):void {
    const next=copyMyLife(this.guide);
    if(!next.ignored.includes(scene.canonical))next.ignored.push(scene.canonical);
    this.save(next);
  }
  private restoreScene(scene:Scene471):void {
    const next=copyMyLife(this.guide),keys=myLifeSceneHiddenKeys(next,scene);
    next.ignored=next.ignored.filter(id=>!keys.includes(id));this.save(next);
  }
  private enqueue():void {
    const ids=this.picked();if(!ids.length)return;
    if(this.save(myLifeQueue(this.guide,ids,this.configured)))this.open('myLifePending','');
  }
  private profilePicks(hidden:boolean=false):MyLifeScenePick[] {
    return myLifeSceneRecommendations(this.guide).filter((p:MyLifeScenePick):boolean=>
      (myLifeSceneHiddenKeys(this.guide,p.scene).length>0)===hidden);
  }
  private sceneExamples():MyLifeScenePick[] {
    return myLifeSceneExamples().filter((p:MyLifeScenePick):boolean=>!myLifeSceneHiddenKeys(this.guide,p.scene).length);
  }
  private titleFor(id:string):string {
    if(id==='bed')return '换床单';if(id==='food')return '库存补货';if(id==='daily')return '每日简报';
    return myLifeSample(id)?.title??'';
  }

  @Builder heading(label:string) {
    Text(label).fontSize(designSize(this.design.size).body+7).fontFamily('serif').fontColor(designTone(this.design.tone).ink)
      .width('100%').margin({top:12,bottom:2}).accessibilityGroup(true)
  }
  // Bind the copy by reference: advancing the questionnaire keeps the same page instance.
  @Builder introPanel($$:MyLifeIntroCopy) {
    Column({space:8}) {
      Text($$.title).fontSize(designSize(this.design.size).body+9).fontFamily('serif').fontColor(designTone(this.design.tone).ink).width('100%')
      Text($$.summary).fontSize(designSize(this.design.size).label).fontColor(designTone(this.design.tone).muted).lineHeight(21).width('100%')
    }.padding(20).width('100%').alignItems(HorizontalAlign.Start).borderRadius(24).backgroundColor(designTone(this.design.tone).surface)
  }
  @Builder searchBar() {
    Row({space:6}){
      Image(art('search')).width(18).height(18).accessibilityLevel('no')
      TextInput({placeholder:'搜一件生活里的事',text:this.query}).id('my-life-search').layoutWeight(1).height(42).padding(0)
        .fontSize(designSize(this.design.size).label).fontColor(designTone(this.design.tone).ink)
        .placeholderColor(designTone(this.design.tone).muted).backgroundColor(Color.Transparent).onChange(this.search)
    }.padding({left:14,right:12}).width('100%').border({radius:24,width:1,color:designTone(this.design.tone).line})
      .backgroundColor(designTone(this.design.tone).surface)
  }
  @Builder hero() {
    Stack({alignContent:Alignment.BottomEnd}){
      Image($r('app.media.my_life_plus_optic')).width('46%').aspectRatio(280/230).objectFit(ImageFit.Contain)
        .margin({right:6,bottom:18}).accessibilityLevel('no')
      Column({space:12}){
        Row({space:7}){
          Text('PLUS').fontSize(10).fontWeight(FontWeight.Bold).fontColor(Color.White).backgroundColor(designTone(this.design.tone).action)
            .padding({left:7,right:7,top:4,bottom:4}).borderRadius(6)
          Text('生活助手').fontSize(designSize(this.design.size).caption).fontColor(designTone(this.design.tone).ink)
        }
        Text('把生活交给我，\n把时间留给自己。').fontFamily('serif').fontSize(designSize(this.design.size).body+14)
          .lineHeight(designSize(this.design.size).body+24).fontColor(designTone(this.design.tone).ink).width('100%')
        Text('持续记住你的约定，跟进尚未结束的事情，在合适的时候主动来找你。').fontSize(designSize(this.design.size).caption)
          .fontColor(designTone(this.design.tone).muted).lineHeight(20).width('68%')
        LifeAction({label:this.intro(),primary:true,controlId:'my-life-intro',action:()=>this.start()})
      }.alignItems(HorizontalAlign.Start).padding(20).width('100%')
    }.width('100%').borderRadius(24).clip(true).linearGradient({angle:130,colors:[['#F7FAF2',0],['#E0EADF',0.58],['#EEF0D5',1]]})
  }
  @Builder badge(icon:string,label:string,detail:string,page:string,id:string) {
    Button({type:ButtonType.Normal}){
      Column({space:4}) {
        Image(myLifeShortcutArt(icon)).width(32).height(32).padding(6).borderRadius(11)
          .backgroundColor(designTone(this.design.tone).soft).accessibilityLevel('no')
        Text(label).fontSize(designSize(this.design.size).caption+1).textAlign(TextAlign.Center).fontWeight(FontWeight.Medium).fontColor(designTone(this.design.tone).ink)
        Text(detail).fontSize(designSize(this.design.size).caption-1).textAlign(TextAlign.Center).fontColor(designTone(this.design.tone).muted).maxLines(2)
      }.width('100%').constraintSize({minHeight:63})
    }.layoutWeight(1).padding(0).backgroundColor(Color.Transparent).borderRadius(10).id(id)
      .clickEffect(lifeTapEffect(this.design,this.systemMotion,true)).onClick(()=>this.open(page,''))
  }
  @Builder stat(label:string,n:number) {
    Column({space:2}){
      Text(String(n)).fontSize(27).fontFamily('serif').fontColor(designTone(this.design.tone).ink)
      Text(label).fontSize(designSize(this.design.size).caption).fontColor(designTone(this.design.tone).muted)
    }.alignItems(HorizontalAlign.Start).layoutWeight(1)
  }
  @Builder summary() {
    Column({space:12}){
      Text('我的委托').fontSize(designSize(this.design.size).body+4).fontFamily('serif').fontColor(designTone(this.design.tone).ink)
      Row(){this.stat('已交代',this.activeRows().length);this.stat('待配置',this.pending().length)}.width('100%')
      Divider().color(designTone(this.design.tone).line)
      Row(){
        this.badge('check','已交代的事情',this.activeRows().length?'查看和管理':'还没有交代的事情','myLifeConfigured','my-life-configured')
        this.badge('calendar','待配置','随时回来继续','myLifePending','my-life-pending')
        this.badge('heart','生活情况',this.known()?'已回答 '+String(this.known())+' 组问题':'慢慢了解自己','myLifeProfile','my-life-profile')
      }.width('100%')
    }.width('100%').padding(16).alignItems(HorizontalAlign.Start).borderRadius(22).backgroundColor(designTone(this.design.tone).surface)
  }
  @Builder quick(id:string) {
    Button({type:ButtonType.Normal}){
      Column({space:6}){
        Image(myLifeShortcutArt(id)).width(36).height(36).padding(7).borderRadius(12)
          .backgroundColor(designTone(this.design.tone).soft).accessibilityLevel('no')
        Text(this.titleFor(id)).fontSize(designSize(this.design.size).caption+1).fontColor(designTone(this.design.tone).ink).textAlign(TextAlign.Center)
      }.width('100%').constraintSize({minHeight:62})
    }.layoutWeight(1).padding(4).backgroundColor(Color.Transparent).borderRadius(12).id('my-life-quick-'+id)
      .clickEffect(lifeTapEffect(this.design,this.systemMotion,true)).onClick(()=>{const s=myLifeSample(id);if(s)this.visit(s);})
  }
  @Builder rowList(rows:MyLifeSample[]) {
    LifePanel(){
      Column(){
        ForEach(rows,(s:MyLifeSample)=>{
          LifeLine({label:s.title,detail:this.stateLabel(s),icon:myLifeArt(s.art),controlId:'my-life-sample-'+s.id,action:()=>this.visit(s)})
        },(s:MyLifeSample):string=>s.id+':'+this.stateLabel(s))
      }.width('100%')
    }
  }
  @Builder home() {
    this.searchBar()
    if(this.query.trim()){
      if(this.searchResults().length)this.rowList(this.searchResults())
      SceneNativeCatalog({scope:'all',searchOnly:true,landingQuery:this.query,filter:this.sceneFilter,update:this.filterScenes,choose:this.chooseScene})
    }else{
      this.hero()
      this.summary()
      if(this.profilePicks().length){
        this.heading('根据你的生活推荐')
        this.sceneRows(this.profilePicks().slice(0,3))
        LifeLine({label:'查看全部推荐',icon:'star',standalone:true,action:()=>this.open('myLifeRecommend','profile')})
      }else LifeLine({label:this.known()?'查看生活推荐':'先看看能帮什么',detail:this.known()?'也能浏览全部生活场景':'不用先答完问题',
        icon:'star',standalone:true,action:()=>this.open('myLifeRecommend','profile')})
      this.heading('常用委托')
      Column({space:4}){
        Row(){ForEach(MY_LIFE_COMMON.slice(0,3),(id:string)=>{this.quick(id)},(id:string):string=>id)}.width('100%')
        Row(){ForEach(MY_LIFE_COMMON.slice(3),(id:string)=>{this.quick(id)},(id:string):string=>id)}.width('100%')
      }.padding(12).width('100%').borderRadius(22).backgroundColor(designTone(this.design.tone).surface)
      this.heading('最近生活有什么变化？')
      Flex({wrap:FlexWrap.Wrap}){
        ForEach(MY_LIFE_CHANGES.slice(0,5),(g:MyLifeGroup)=>{
          LifeAction({label:g.title,action:()=>this.open('myLifeRecommend',g.id)}).margin({right:8,bottom:8})
        },(g:MyLifeGroup):string=>g.id)
        LifeAction({label:'更多',action:()=>this.open('myLifeGroups','changes')})
      }.width('100%')
      this.heading('从一个困扰开始')
      LifePanel(){Column(){
        ForEach(MY_LIFE_PAINS.slice(0,3),(g:MyLifeGroup)=>{
          LifeLine({label:g.title,icon:myLifeArt(g.art),action:()=>this.open('myLifeRecommend',g.id)})
        },(g:MyLifeGroup):string=>g.id)
        LifeLine({label:'更多困扰',icon:'star',action:()=>this.open('myLifeGroups','pains')})
      }.width('100%')}
      Row({space:12}){
        LifeAction({label:'生活工具',action:()=>this.open('myLifeAll','tool')})
        LifeAction({label:'更多委托',action:()=>this.open('myLifeAll','service')})
      }.width('100%')
    }
  }
  private searchResults():MyLifeSample[]{return sceneNativeSearchOriginals(this.query);}
  @Builder question() {
    if(this.step()>=0&&this.step()<MY_LIFE_QUESTIONS.length){
      Row(){
        Text(this.target?'修改生活情况':'认识我的生活 · '+String(this.step()+1)+' / '+String(MY_LIFE_QUESTIONS.length))
          .fontSize(designSize(this.design.size).caption).fontColor(designTone(this.design.tone).muted).layoutWeight(1)
        LifeAction({label:'稍后继续',action:this.back})
      }.width('100%')
      if(!this.target)Progress({value:this.step()+1,total:MY_LIFE_QUESTIONS.length,type:ProgressType.Linear}).color(designTone(this.design.tone).action).width('100%')
      this.introPanel({title:MY_LIFE_QUESTIONS[this.step()].prompt,summary:'可以多选，也可以暂不回答。只用于本机推荐。'})
      Flex({wrap:FlexWrap.Wrap,justifyContent:FlexAlign.SpaceBetween}){
        ForEach(MY_LIFE_QUESTIONS[this.step()].options,(o:MyLifeOption)=>{
          Button((this.choices().includes(o.title)?'✓  ':'')+o.title,{type:ButtonType.Normal})
            .width('48.5%').constraintSize({minHeight:50}).margin({bottom:8}).padding(8)
            .fontSize(designSize(this.design.size).label).fontColor(designTone(this.design.tone).ink)
            .backgroundColor(this.choices().includes(o.title)?designTone(this.design.tone).soft:designTone(this.design.tone).surface)
            .border({radius:14,width:this.choices().includes(o.title)?1.5:0.5,color:designTone(this.design.tone).line}).onClick(()=>this.choose(o.title))
        },(o:MyLifeOption):string=>String(this.step())+':'+o.title)
      }.width('100%')
      if(!this.target)LifeAction({label:'先看看能帮什么',action:()=>this.open('myLifeRecommend','profile')})
      LifeHint({label:this.step()===0?'不需要提供住址或真实姓名。':'回答不会自动创建或修改任何委托。'})
      Row({space:8}){
        if(!this.target)LifeAction({label:'跳过',action:()=>this.answer(true)})
        LifeAction({label:this.target?'保存回答':this.step()+1===MY_LIFE_QUESTIONS.length?'查看推荐':'继续',primary:true,
          inactive:!this.choices().length,controlId:'my-life-next',action:()=>this.answer(false)})
      }.width('100%').justifyContent(FlexAlign.End)
    }else{
      LifeHint({label:'问答已结束。'})
      LifeAction({label:'返回',action:this.back})
    }
  }
  @Builder profile() {
    this.introPanel({title:'生活是什么样，就怎么填。',summary:'这些回答仅用于本机推荐。生活变化后，可以回来修改。'})
    LifePanel(){Column(){
      ForEach(MY_LIFE_QUESTIONS,(q:MyLifeQuestion)=>{
        LifeLine({label:q.title,detail:this.guide.profile[q.id]?.join('、')??'尚未回答',icon:myLifeArt(q.art),action:()=>this.edit(q.id)})
      },(q:MyLifeQuestion):string=>q.id+':'+(this.guide.profile[q.id]?.join(',')??''))
    }.width('100%')}
    LifeAction({label:'查看适合我的帮助',primary:true,action:()=>this.open('myLifeRecommend','profile')})
  }
  @Builder sceneRows(rows:MyLifeScenePick[]) {
    LifePanel(){Column(){
      ForEach(rows,(p:MyLifeScenePick)=>{
        LifeLine({label:p.scene.name,icon:p.scene.tool?'list':'bell',
          controlId:'my-life-recommend-'+p.scene.id,action:()=>this.chooseScene(p.scene)})
      },(p:MyLifeScenePick):string=>p.scene.id)
    }.width('100%')}
  }
  private recommendationMenu(groups:MyLifeSceneGroup[]):MenuElement[] {
    const menu:MenuElement[]=[{value:'全部分类',action:()=>{this.recommendationGroup='';}}];
    for(const g of groups)menu.push({value:g.title,action:()=>{this.recommendationGroup=g.id;}});
    return menu;
  }
  @Builder recommendationLink(label:string,id:string,onPress:()=>void) {
    Button(label,{type:ButtonType.Normal}).backgroundColor(Color.Transparent).fontColor(designTone(this.design.tone).action)
      .fontSize(designSize(this.design.size).label).fontWeight(FontWeight.Medium).constraintSize({minHeight:44})
      .padding({left:8,right:8}).id(id).onClick(onPress)
  }
  @Builder recommendationRows(rows:MyLifeScenePick[],hidden:boolean=false) {
    LifePanel(){Column(){
      ForEach(rows,(p:MyLifeScenePick)=>{
        Button({type:ButtonType.Normal}){
          Row({space:8}){
            Text(p.scene.name).fontSize(designSize(this.design.size).body).fontColor(designTone(this.design.tone).ink)
              .layoutWeight(1)
            Text(hidden?'恢复':this.managingRecommendations?'暂不推荐':'›').accessibilityLevel('no')
              .fontSize(designSize(this.design.size).label).fontColor(designTone(this.design.tone).muted)
          }.width('100%').constraintSize({minHeight:48}).padding({left:14,right:14,top:7,bottom:7})
        }.width('100%').padding(0).backgroundColor(Color.Transparent)
          .border({width:{bottom:0.5},color:designTone(this.design.tone).line})
          .accessibilityText(hidden?'恢复推荐：'+p.scene.name:this.managingRecommendations?'暂不推荐：'+p.scene.name:p.scene.name)
          .id((hidden?'my-life-restore-':this.managingRecommendations?'my-life-hide-':'my-life-recommend-')+p.scene.id)
          .clickEffect(lifeTapEffect(this.design,this.systemMotion,true))
          .onClick(()=>{if(hidden)this.restoreScene(p.scene);else if(this.managingRecommendations)this.hideScene(p.scene);else this.chooseScene(p.scene);})
      },(p:MyLifeScenePick):string=>p.scene.id)
    }.width('100%')}
  }
  private visibleRecommendationGroups(groups:MyLifeSceneGroup[]):MyLifeSceneGroup[] {
    const selected=groups.filter(g=>g.id===this.recommendationGroup);
    return selected.length?selected:groups;
  }
  @Builder profileRecommendations() {
    this.recommendationContent({groups:myLifeSceneGroups(this.profilePicks()),hidden:this.profilePicks(true)})
  }
  @Builder recommendationContent($$:MyLifeRecommendationContent) {
    Row({space:6}){
      Text($$.groups.length?'点一项就能设置，不会自动启用。':this.known()?'暂时没有合适的推荐。':'不答问卷也可以先逛逛。')
        .layoutWeight(1).fontSize(designSize(this.design.size).label).fontColor(designTone(this.design.tone).muted)
      this.recommendationLink('全部场景 ›','my-life-guide-browse',()=>this.open('myLifeAll','all'))
    }.width('100%')
    if($$.groups.length||$$.hidden.length){
      Row({space:8}){
        if($$.groups.length>1){
          Button(($$.groups.find(g=>g.id===this.recommendationGroup)?.title??'全部分类')+' ▾',{type:ButtonType.Normal})
            .fontSize(designSize(this.design.size).label).fontColor(designTone(this.design.tone).ink)
            .backgroundColor(designTone(this.design.tone).soft).borderRadius(14).constraintSize({minHeight:44})
            .padding({left:12,right:12}).id('my-life-recommend-filter').bindMenu(this.recommendationMenu($$.groups))
        }
        Blank()
        this.recommendationLink(this.managingRecommendations?'完成':'管理推荐','my-life-manage-recommendations',
          ()=>{this.managingRecommendations=!this.managingRecommendations;})
      }.width('100%')
    }
    if(this.managingRecommendations&&$$.hidden.length){
      Column({space:6}){
        Text('已隐藏').fontSize(designSize(this.design.size).label).fontColor(designTone(this.design.tone).muted)
        this.recommendationRows($$.hidden,true)
      }.width('100%').alignItems(HorizontalAlign.Start)
    }
    ForEach(this.visibleRecommendationGroups($$.groups),(g:MyLifeSceneGroup)=>{
      Column({space:6}){
        Text(g.title).fontSize(designSize(this.design.size).body).fontWeight(FontWeight.Medium).fontColor(designTone(this.design.tone).ink)
          .id('my-life-recommend-group-'+g.id)
        this.recommendationRows(g.picks)
      }.width('100%').alignItems(HorizontalAlign.Start).padding({bottom:6})
    },(g:MyLifeSceneGroup):string=>g.id+':'+g.picks.map(p=>p.scene.id).join(','))
    if(!this.known())this.recommendationRows(this.sceneExamples())
    this.recommendationLink(this.known()?'修改回答':'认识我的生活','my-life-edit-recommendation-answers',
      ()=>{if(this.known())this.open('myLifeProfile','');else this.start();})
  }
  @Builder recommendation() {
    if(this.view==='myLifePlan')LifeHint({label:myLifeGroup(this.target)?.summary??''})
    else this.introPanel({title:myLifeGroup(this.target)?.title??'选择需要的帮助',summary:'只选现在想交代的事，不选的不会成为待办。'})
    if(this.eligible().length){
      Row({space:6}){
        Text('已选择 '+String(this.picked().length)+' / '+String(this.eligible().length)+' 项')
          .fontSize(designSize(this.design.size).caption).fontColor(designTone(this.design.tone).muted).layoutWeight(1)
        LifeAction({label:'全选',action:()=>this.bulk(true)})
        LifeAction({label:'全部取消',action:()=>this.bulk(false)})
      }.width('100%')
      ForEach(this.eligible(),(s:MyLifeSample)=>{
        Column({space:4}){
          LifeLine({label:(this.selected(s.id)?'✓  ':'○  ')+s.title,detail:lifePreset(s.presetId)?.summary??s.summary,
            icon:myLifeArt(s.art),action:()=>this.toggle(s.id)})
          Row({space:8}){
            LifeAction({label:'直接配置',controlId:'my-life-direct-'+s.id,action:()=>this.visit(s)})
          }.padding({left:12,right:12,bottom:8}).width('100%').justifyContent(FlexAlign.End)
        }.width('100%').borderRadius(16).clip(true).backgroundColor(designTone(this.design.tone).surface)
      },(s:MyLifeSample):string=>s.id+':'+String(this.selected(s.id)))
      LifeAction({label:this.picked().length?'将 '+String(this.picked().length)+' 项加入待配置':'先选择需要的帮助',primary:true,
        inactive:!this.picked().length,controlId:'my-life-enqueue',action:()=>this.enqueue()})
      LifeHint({label:'加入待配置不会开启委托；每项仍需确认具体配置。'})
    }
    if(this.other().length)this.rowList(this.other())
    else if(!this.eligible().length)LifeHint({label:'没有新的适用委托。可以返回「我的生活」，搜索其他场景。'})
  }
  private other():MyLifeSample[] {
    return this.related().filter(s=>!myLifeCanQueue(s,this.guide,this.configured));
  }
  @Builder pendingPage() {
    this.introPanel({title:'慢慢配置就好。',summary:'这些只是你选择的帮助，尚未开始运行。'})
    if(!this.pending().length&&!sceneNativeSavedSetups(this.guide,this.roomId).length)LifeHint({label:'没有待配置事项。'})
    ForEach(sceneNativeSavedSetups(this.guide,this.roomId),(draft:MyLifeSavedSetup)=>{
      LifeLine({label:draft.label,detail:'本机草稿 · 继续填写',icon:'note',standalone:true,controlId:'plus-reopen-draft-'+draft.routeId,
        action:()=>this.open('presetSetup',draft.routeId)})
    },(draft:MyLifeSavedSetup):string=>draft.routeId)
    ForEach(this.pending().filter((s:MyLifeSample):boolean=>!sceneNativeSavedSetups(this.guide,this.roomId).some((d:MyLifeSavedSetup):boolean=>d.presetId===s.presetId)),(s:MyLifeSample)=>{
      Column({space:7}){
        LifeLine({label:s.title,detail:lifePreset(s.presetId)?.summary??s.summary,icon:myLifeArt(s.art),action:()=>this.visit(s)})
        Row({space:8}){
          LifeAction({label:'继续配置',primary:true,controlId:'my-life-pending-'+s.id,action:()=>this.visit(s)})
          LifeAction({label:'移出',action:()=>{this.save(myLifeRemovePending(this.guide,s.id));}})
        }.width('100%').justifyContent(FlexAlign.End).padding({left:12,right:12,bottom:10})
      }.width('100%').borderRadius(18).clip(true).backgroundColor(designTone(this.design.tone).surface)
    },(s:MyLifeSample):string=>s.id)
  }
  @Builder configuredPage() {
    Row({space:8}){
      LifeAction({label:'进行中',primary:!this.history,action:()=>{this.showHistory(false);this.resetScroll();}})
      LifeAction({label:'历史',primary:this.history,action:()=>{this.showHistory(true);this.resetScroll();}})
    }.width('100%')
    if(!this.configured.some(r=>r.active!==this.history))LifeHint({label:this.history?'还没有历史委托。':'还没有交代长期委托。'})
    ForEach(this.configured.filter(r=>r.active!==this.history),(r:MyLifeConfigured)=>{
      LifeLine({label:r.title,detail:this.history?'已结束 · 查看记录':'已交代 · 查看详情',icon:'bell',standalone:true,
        action:()=>this.open(r.page,r.id)})
    },(r:MyLifeConfigured):string=>r.id)
  }
  build(){
    Column({space:12}){
      if(this.view==='myLife')this.home()
      else if(this.view==='myLifeQuestion')this.question()
      else if(this.view==='myLifeProfile')this.profile()
      else if(this.view==='myLifeRecommend'&&this.target==='profile')this.profileRecommendations()
      else if(this.view==='myLifeRecommend'||this.view==='myLifePlan')this.recommendation()
      else if(this.view==='myLifePending')this.pendingPage()
      else if(this.view==='myLifeConfigured')this.configuredPage()
      else if(this.view==='myLifeTopic'){
        LifeHint({label:myLifeGroup(this.target)?.summary??''})
        this.rowList(this.related())
      }else if(this.view==='myLifeGroups'){
        this.introPanel({title:this.target==='changes'?'生活变了，配置也可以变。':'你希望少操心哪些事？',summary:'从生活本身出发，找适合的帮助。'})
        LifePanel(){Column(){
          ForEach(this.target==='changes'?MY_LIFE_CHANGES:MY_LIFE_PAINS,(g:MyLifeGroup)=>{
            LifeLine({label:g.title,icon:myLifeArt(g.art),action:()=>this.open('myLifeRecommend',g.id)})
          },(g:MyLifeGroup):string=>g.id)
        }.width('100%')}
      }else if(this.view==='myLifeSample'){
        LifeHint({label:myLifeSample(this.target)?.summary??''})
        if(myLifeSample(this.target)?.presetId){
          ForEach(this.configured.filter((r:MyLifeConfigured):boolean=>r.presetId===myLifeSample(this.target)?.presetId),(r:MyLifeConfigured)=>{
            LifeLine({label:r.title,detail:r.active?'进行中 · 查看详情':'历史 · 查看记录',icon:'bell',standalone:true,action:()=>this.open(r.page,r.id)})
          },(r:MyLifeConfigured):string=>r.id)
          LifeAction({label:'新建一项',primary:true,controlId:'my-life-add-another',action:()=>this.openPreset(myLifeSample(this.target)?.presetId??'')})
        }else{
          LifeHint({label:'这个场景目前只提供介绍，还不能创建委托或发送通知。'})
        }
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
