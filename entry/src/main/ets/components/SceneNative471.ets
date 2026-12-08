import { Scene471 } from '../model/Scene471Catalog';
import { MY_LIFE_SAMPLES, MyLifeSample } from '../model/MyLifeCatalog';
import { MyLifeConfigured, myLifeSearch } from '../model/MyLifeGuide';
import { LifePreset, lifePreset, searchLifePresets } from '../model/LifePresets';
import { LifeBook, LifeOpen, LifeRoom, freshBook } from '../model/Journal';
import { canConnectRoom } from '../model/ChatDrawers';
import { LifeAction, LifeHint, LifeLine, LifePanel } from './Paper';
import { PlusSetupHero } from './PlusPresetChrome';
import { SceneNativeFilter, sceneDiscoveryResults, sceneNativeCategories, sceneNativeFilter, sceneNativeInstances, sceneNativeResults, sceneNativeScene, sceneNativeSetup } from './SceneNativeData';

interface SceneNativeResultCopy { rows:Scene471[] }
@Component
export struct SceneNativeCatalog {
  @Prop scope:string='all'; @Prop groupId:string=''; @Prop filter:SceneNativeFilter=sceneNativeFilter();
  // On the My Life landing page the existing search box supplies the query.
  @Prop searchOnly:boolean=false; @Prop landingQuery:string='';
  update:(next:SceneNativeFilter)=>void=()=>{};
  choose:(s:Scene471)=>void=()=>{}; classic:(s:MyLifeSample)=>void=()=>{};
  private change(query:string,category:string,classic:boolean):void {this.update({query,category,classic});}
  private legacyRows():MyLifeSample[] {
    const q=this.filter.query.trim().toLowerCase();
    const matches=q?myLifeSearch(q):MY_LIFE_SAMPLES;
    const presetIds:string[]=q?searchLifePresets(q).map((p:LifePreset):string=>p.id):[];
    return MY_LIFE_SAMPLES.filter((s:MyLifeSample):boolean=>!!s.presetId&&(this.scope==='all'||s.tool===(this.scope==='tool'))&&
      (!q||presetIds.includes(s.presetId)||matches.some((m:MyLifeSample):boolean=>m.id===s.id)));
  }
  @Builder results($$:SceneNativeResultCopy){
    if(!$$.rows.length)LifeHint({label:'没有匹配的场景。可以换个名称或分类。'})
    else{
      LifePanel({heading:'生活场景'}){
        Column(){ForEach($$.rows,(s:Scene471)=>{
          LifeLine({label:s.name,detail:s.category,icon:s.tool?'list':'bell',
            controlId:'life-preset-'+s.id,action:()=>this.choose(s)})
        },(s:Scene471):string=>s.id)}.width('100%')
      }
    }
  }
  build(){Column({space:10}){
    if(!this.searchOnly){
      TextInput({text:this.filter.query,placeholder:this.groupId?'在本组搜索场景':'搜索场景名称或分类'}).id('life-preset-search').maxLength(100)
        .onChange((q:string)=>this.change(q,this.filter.category,this.filter.classic))
      if(!this.groupId&&this.scope!=='system'){
        Row({space:8}){
          LifeAction({label:'场景目录',primary:!this.filter.classic,action:()=>this.change(this.filter.query,'',false)})
          LifeAction({label:'原有预设',primary:this.filter.classic,action:()=>this.change(this.filter.query,'',true)})
        }.width('100%')
      }
      if(!this.groupId&&!this.filter.classic&&this.scope!=='system'){
        Scroll(){Row({space:6}){
          LifeAction({label:'全部分类',primary:!this.filter.category,action:()=>this.change(this.filter.query,'',false)})
          ForEach(sceneNativeCategories(this.scope),(c:string)=>{
            LifeAction({label:c,primary:this.filter.category===c,action:()=>this.change(this.filter.query,c,false)})
          },(c:string):string=>c)
        }}.scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Off).width('100%')
      }
    }
    if(this.groupId)this.results({rows:sceneDiscoveryResults(this.groupId,this.filter.query)})
    else if(this.filter.classic&&!this.searchOnly&&this.scope!=='system'){
      LifePanel({heading:'原有预设'}){Column(){
        ForEach(this.legacyRows(),(s:MyLifeSample)=>{
          LifeLine({label:s.title,detail:s.summary,icon:lifePreset(s.presetId)?.icon??'note',controlId:'classic-preset-'+s.presetId,action:()=>this.classic(s)})
        },(s:MyLifeSample):string=>s.id)
        if(!this.legacyRows().length)LifeHint({label:'没有匹配的原有预设。'})
      }.width('100%')}
    }else this.results({rows:sceneNativeResults(this.scope,this.searchOnly?this.landingQuery:this.filter.query,this.searchOnly?'':this.filter.category)})
  }.width('100%').alignItems(HorizontalAlign.Start)}
}

@Component
export struct SceneNativeInstances {
  @Prop sceneId:string=''; @Prop roomId:string=''; @Prop journal:LifeBook=freshBook();
  @Prop rows:MyLifeConfigured[]=[]; open:LifeOpen=()=>{};
  selectRoom:(room:string)=>void=()=>{};
  @Builder picker(s:Scene471){
    PlusSetupHero({heading:s.name,note:s.category,glyph:s.tool?'list':'bell'})
    if(!this.roomId){
      LifeHint({label:'先选择聊天，只查看该聊天里的实例。'})
      ForEach(this.journal.rooms.filter((r:LifeRoom):boolean=>canConnectRoom(this.journal,r.id)),(r:LifeRoom)=>{
        LifeLine({label:r.title,icon:'chat',standalone:true,controlId:'scene-room-'+r.id,action:()=>this.selectRoom(r.id)})
      },(r:LifeRoom):string=>r.id)
      if(!this.journal.rooms.some((r:LifeRoom):boolean=>canConnectRoom(this.journal,r.id)))LifeHint({label:'还没有可用的聊天。'})
    }else if(canConnectRoom(this.journal,this.roomId)){
      LifeHint({label:'当前聊天：'+(this.journal.rooms.find((r:LifeRoom):boolean=>r.id===this.roomId)?.title??'')})
      LifeAction({label:'新建一项',primary:true,controlId:'scene-new-instance',action:()=>this.open('presetSetup',sceneNativeSetup(s,this.roomId))})
      if(!sceneNativeInstances(s,this.roomId,this.rows).length)LifeHint({label:'这个聊天还没有同类实例。'})
      else{LifePanel({heading:'已有实例 · 选择要查看的一项'}){Column(){
        ForEach(sceneNativeInstances(s,this.roomId,this.rows),(r:MyLifeConfigured)=>{
          LifeLine({label:r.title,detail:(r.active?'进行中':'历史')+' · 实例 '+r.id.slice(-8),icon:'note',controlId:'scene-instance-'+r.id,
            action:()=>this.open(r.page,r.id)})
        },(r:MyLifeConfigured):string=>r.id+':'+r.title+':'+String(r.active))
      }.width('100%')}}
    }else LifeHint({label:'此聊天已不可用。'})
  }
  build(){Column({space:12}){
    if(sceneNativeScene(this.sceneId))this.picker(sceneNativeScene(this.sceneId)!)
    else LifeHint({label:'场景已不可用。'})
  }.width('100%').alignItems(HorizontalAlign.Start)}
}
