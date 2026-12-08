import { LifeBook, LifeRoom, freshBook } from '../model/Journal';
import { canConnectRoom } from '../model/ChatDrawers';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { LifeAction, LifeLine, LifePanel, art } from './Paper';

export function plusSceneArt(preset:string,fallback:string):Resource {
  switch(preset){
    case 'LS-157':return $r('app.media.my_life_icon_bed');
    case 'LS-313':return $r('app.media.my_life_icon_card');
    case 'LS-095':return $r('app.media.my_life_icon_refund');
    case 'LS-249':return $r('app.media.my_life_icon_bag');
    default:return art(fallback);
  }
}

@Component
export struct PlusSetupHero {
  @StorageProp('lifeDesignPrefs') private prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop heading:string=''; @Prop note:string=''; @Prop presetId:string=''; @Prop glyph:string='calendar';
  build(){
    Row({space:14}){
      Image(plusSceneArt(this.presetId,this.glyph)).width(26).height(26).objectFit(ImageFit.Contain)
      Column({space:4}){
        Text(this.heading).fontFamily('serif').fontSize(designSize(this.prefs.size).body+7)
          .fontColor(designTone(this.prefs.tone).ink).width('100%')
        Text(this.note).fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).muted).width('100%')
      }.layoutWeight(1).alignItems(HorizontalAlign.Start)
    }.id('plus-scene-hero').width('100%').padding({left:18,right:16,top:17,bottom:17})
      .backgroundColor(designTone(this.prefs.tone).surface).borderRadius(24)
  }
}

@Component
export struct PlusSetupOption {
  @StorageProp('lifeDesignPrefs') private prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop label:string=''; @Prop chosen:boolean=false; @Prop controlId:string='';
  press:()=>void=()=>{};
  build(){
    Button(this.label,{type:ButtonType.Normal})
      .id(this.controlId).width('100%').constraintSize({minHeight:44}).padding({left:4,right:4})
      .fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).ink)
      .backgroundColor(this.chosen?designTone(this.prefs.tone).soft:designTone(this.prefs.tone).surface)
      .border({radius:12,width:this.chosen?1:0.7,color:this.chosen?designTone(this.prefs.tone).action:designTone(this.prefs.tone).line})
      .accessibilityDescription(this.chosen?'已选中':'').onClick(this.press)
  }
}

@Component
export struct PlusSetupSummary {
  @StorageProp('lifeDesignPrefs') private prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop label:string='';
  build(){Text(this.label).id('plus-live-preview').fontSize(designSize(this.prefs.size).caption).lineHeight(designSize(this.prefs.size).body+5)
    .fontColor(designTone(this.prefs.tone).action).width('100%').padding(13)
    .borderRadius(14).backgroundColor(designTone(this.prefs.tone).soft)}
}

@Component
export struct PlusSetupRoute {
  @StorageProp('lifeDesignPrefs') private prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop journal:LifeBook=freshBook(); @Prop roomId:string=''; @Prop tool:boolean=false;
  @Link expanded:boolean;
  choose:(room:string)=>void=()=>{};
  private titleFor():string {return this.journal.rooms.find((r:LifeRoom):boolean=>r.id===this.roomId)?.title??'选择可用聊天';}
  private rooms():LifeRoom[]{return this.journal.rooms.filter((r:LifeRoom):boolean=>canConnectRoom(this.journal,r.id));}
  build(){
    LifePanel(){
      LifeLine({label:this.roomId?'聊天：'+this.titleFor():'选择聊天',detail:this.tool?'可更改这项工具保存到的聊天':'可更改接收提醒的聊天',icon:'chat',
        controlId:'plus-change-room',action:()=>{this.expanded=!this.expanded;}})
      if(this.expanded){
        ForEach(this.rooms(),(item:LifeRoom)=>{
          LifeLine({label:item.title,icon:'chat',detail:this.roomId===item.id?'已选':'',controlId:'plus-destination-'+item.id,action:()=>{
            this.choose(item.id);this.expanded=false;
          }})
        },(item:LifeRoom):string=>item.id)
        if(!this.rooms().length)Text('没有可用于这项配置的聊天。').fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).muted)
      }
    }
  }
}

@Component
export struct PlusSetupSuccess {
  @Prop heading:string=''; @Prop roomName:string=''; @Prop tool:boolean=false;
  view:()=>void=()=>{}; chat:()=>void=()=>{}; back:()=>void=()=>{};
  build(){Column({space:12}){
    PlusSetupHero({heading:this.tool?'工具已就绪':'已经交代好了',note:this.heading+' · '+this.roomName,glyph:'chat'})
    LifeAction({label:this.tool?'打开工具':'查看委托',primary:true,controlId:'plus-success-view',action:this.view})
    LifeAction({label:'前往聊天',controlId:'plus-success-chat',action:this.chat})
    LifeAction({label:'继续原来的页面',action:this.back})
  }.width('100%').alignItems(HorizontalAlign.Start)}
}
