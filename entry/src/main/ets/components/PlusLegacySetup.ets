import { sceneNativeScene } from './SceneNativeData';
import { LifeBook, freshBook } from '../model/Journal';
import { canConnectRoom } from '../model/ChatDrawers';
import { LifeDispatch, unavailableLife } from '../model/LifeContracts';
import { LifePreset, lifePreset } from '../model/LifePresets';
import { PLUS_ADVANCE, PLUS_FOLLOW, PLUS_INTERVALS, PlusChoiceItem, PlusLocalDraft, PlusSaveDraft, PlusSetupSaved, plusBedDue, plusDateLabel, plusLegacyRequest, plusLocalDay, plusMonthDue, plusPositive, plusSaturday, plusTimeLabel } from '../model/PlusPresetSetup';
import { PresetNotifyStatus, presetNotifyMessage } from '../model/PresetNotifications';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { LifeAction, LifeHint } from './Paper';
import { PlusSetupHero, PlusSetupOption, PlusSetupRoute, PlusSetupSummary } from './PlusPresetChrome';

const PLUS_FIRST:PlusChoiceItem[]=[{id:'first',label:'先约一个日期'},{id:'anchor',label:'记得上次日期'}];
const PLUS_WEEK:PlusChoiceItem[]=[{id:'sat',label:'本周六'},{id:'tom',label:'明天'}];
const PLUS_MONTHS:number[]=[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35];

@Component
export struct PlusLegacySetup {
  @StorageProp('lifeDesignPrefs') private prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop sourceSceneId:string='';
  @Prop presetId:string=''; @Prop initialRoom:string=''; @Prop journal:LifeBook=freshBook();
  @Prop noticeStatus:PresetNotifyStatus='checking'; @Prop initialDraft:PlusLocalDraft|undefined=undefined;
  @State private room:string=''; @State private displayTitle:string=''; @State private fields:Record<string,string>={};
  @State private routeExpanded:boolean=false; @State private advanced:boolean=false; @State private confirming:boolean=false;
  @State private discarding:boolean=false; @State private feedback:string='';
  private openedAt:number=Date.now();
  dispatch:LifeDispatch=unavailableLife;
  back:()=>void=()=>{};
  saveDraft:PlusSaveDraft=()=>false;
  saved:PlusSetupSaved=()=>{};
  hasSceneInstances:(sceneId:string,room:string)=>boolean=()=>false;
  viewSceneInstances:(sceneId:string,room:string)=>void=()=>{};

  aboutToAppear():void {
    this.openedAt=Date.now();
    this.displayTitle=this.sceneTitle();this.room=this.initialRoom;
    this.fields={'gap':this.presetId==='LS-157'?'14':'3','mode':'first','anchor':String(plusLocalDay(this.openedAt,-7)),
      'first':String(this.presetId==='LS-157'?plusSaturday(this.openedAt):this.presetId==='LS-095'?plusLocalDay(this.openedAt,3):plusLocalDay(this.openedAt,1)),
      'bill':'5','due':'25','lead':'3'};
    const saved=this.initialDraft;if(saved){
      this.displayTitle=saved.title;
      this.room=canConnectRoom(this.journal,saved.roomId)?saved.roomId:'';
      this.fields=saved.fields;
    }
  }
  private sceneTitle():string {
    const scene=sceneNativeScene(this.sourceSceneId);if(scene)return scene.name;
    if(this.presetId==='LS-157')return '定期换床单';
    if(this.presetId==='LS-071')return '一次性提醒';
    return lifePreset(this.presetId)?.title??'';
  }
  private caption(p:LifePreset):string {
    if(p.id==='LS-157')return '每次换好后，再计算下一次。';
    if(p.id==='LS-313')return '记住每一期账单，避免忘记还款。';
    if(p.id==='LS-095')return '等退款实际到账，再结束跟进。';
    return '到选定时间提醒一次。';
  }
  private change(k:string,v:string):void {
    const next:Record<string,string>={};for(const key of Object.keys(this.fields))next[key]=this.fields[key];next[k]=v;this.fields=next;
    this.feedback='';this.confirming=false;
  }
  private chooseRoom=(id:string):void=>{this.room=id;this.confirming=false;this.feedback='';};
  private roomName():string {return this.journal.rooms.find(r=>r.id===this.room)?.title??'未选择聊天';}
  private read():PlusLocalDraft{return {title:this.displayTitle,roomId:this.room,fields:this.fields};}
  private exitSaved=():void=>{if(!canConnectRoom(this.journal,this.room)){this.feedback='请先选择一个可用聊天。';return;}if(this.saveDraft(this.read()))this.back();else this.feedback='草稿没能保存，已填写的内容还在。';};
  private discard=():void=>{if(this.saveDraft(undefined))this.back();else this.feedback='未能移除草稿。';};
  private commit=():void=>{
    const input=plusLegacyRequest(this.presetId,this.read(),Date.now());
    if(!input||!canConnectRoom(this.journal,this.room)){this.feedback='请核对名称、日期和数值，并选择可用聊天。';return;}
    if(!this.confirming){this.confirming=true;this.feedback='';return;}
    if(this.sourceSceneId)input.sourceSceneId=this.sourceSceneId;
    const reply=this.dispatch({op:'create_life_preset',preset:input});
    if(reply.code!=='OK'||!reply.entityId){this.feedback='没有启用，请核对日期、聊天和配置后重试。';return;}
    this.saved(this.presetId==='LS-313'?'presetRule':'presetCase',reply.entityId,this.room,input.title,false);
  };
  private activeGap():number {return plusPositive(this.fields['gap']==='custom'?this.fields['customGap']??'':this.fields['gap']??'',3650);}
  private quickDate(id:string):number {return id==='sat'?plusSaturday(this.openedAt):plusLocalDay(this.openedAt,1);}
  private pickDay(k:string):void {
    const base=new Date(Number(this.fields[k])||this.openedAt);
    this.getUIContext().showDatePickerDialog({selected:base,start:k==='anchor'?new Date(1900,0,1):new Date(),end:k==='anchor'?new Date():new Date(2100,11,31),
      onDateAccept:(picked:Date)=>{const next=new Date(picked.getFullYear(),picked.getMonth(),picked.getDate(),base.getHours(),base.getMinutes());this.change(k,String(next.getTime()));}});
  }
  private pickTime():void {
    const base=new Date(Number(this.fields['first'])||this.openedAt);
    this.getUIContext().showTimePickerDialog({selected:base,useMilitaryTime:true,onAccept:(parts:TimePickerResult)=>{
      base.setHours(parts.hour,parts.minute,0,0);this.change('first',String(base.getTime()));
    }});
  }
  private preview():string {
    if(this.presetId==='LS-157'){
      const n=this.activeGap(),first=plusBedDue(this.openedAt,this.fields['mode'],Number(this.fields['anchor']),Number(this.fields['first']),n);
      return '每次实际换好后，隔 '+(n||'自定')+' 天提醒。'+(first>0?'第一次：'+plusDateLabel(first)+'。':'');
    }
    if(this.presetId==='LS-313'){
      const bill=plusPositive(this.fields['bill'],31),due=plusPositive(this.fields['due'],31);
      return bill&&due?(due<=bill?'还款参考日归下一月。':'同月参考账期。')+'首个参考还款日：'+plusDateLabel(plusMonthDue(this.openedAt,due))+'。请以实际账单为准。':'每期独立记账；参考出账日与还款日请填写 1–31。';
    }
    if(this.presetId==='LS-095')return '部分到账时保留剩余金额。'+(this.activeGap()?'还没到账，间隔 '+this.activeGap()+' 天再问。':'请填写跟进间隔。');
    return '提醒一次：'+plusDateLabel(Number(this.fields['first']))+' '+plusTimeLabel(Number(this.fields['first']))+'。';
  }
  @Builder label(s:string){Text(s).width('100%').fontSize(designSize(this.prefs.size).caption+1).fontWeight(FontWeight.Medium).fontColor(designTone(this.prefs.tone).ink)}
  @Builder input(k:string,hint:string,kind:InputType){
    TextInput({text:this.fields[k]??'',placeholder:hint}).id('plus-field-'+k).type(kind).width('100%').height(44)
      .fontSize(designSize(this.prefs.size).body).fontColor(designTone(this.prefs.tone).ink)
      .backgroundColor(designTone(this.prefs.tone).surface)
      .border({radius:12,width:0.7,color:designTone(this.prefs.tone).line}).onChange((v:string)=>this.change(k,v))
  }
  @Builder titleInput(hint:string){
    TextInput({text:this.displayTitle,placeholder:hint}).id('plus-title').width('100%').height(44).maxLength(100)
      .fontSize(designSize(this.prefs.size).body).fontColor(designTone(this.prefs.tone).ink)
      .backgroundColor(designTone(this.prefs.tone).surface)
      .border({radius:12,width:0.7,color:designTone(this.prefs.tone).line}).onChange((v:string)=>{this.displayTitle=v;this.confirming=false;})
  }
  @Builder options(k:string,options:PlusChoiceItem[]){
    Row({space:5}){ForEach(options,(item:PlusChoiceItem)=>{
      Column(){PlusSetupOption({label:item.label,chosen:this.fields[k]===item.id,controlId:'plus-'+k+'-'+item.id,press:()=>this.change(k,item.id)})}.layoutWeight(1)
    },(item:PlusChoiceItem):string=>item.id)}.width('100%')
  }
  @Builder firstDate(k:string){
    PlusSetupOption({label:plusDateLabel(Number(this.fields[k]))+'  ·  选择日期',controlId:'plus-date-'+k,press:()=>this.pickDay(k)})
  }
  @Builder sectionRule(){ Divider().color(designTone(this.prefs.tone).line).strokeWidth(0.7) }
  @Builder bed(){
    this.label('每次换好后，间隔多久？');this.options('gap',PLUS_INTERVALS)
    if(this.fields['gap']==='custom')this.input('customGap','间隔天数',InputType.Number)
    this.sectionRule()
    this.label('第一次什么时候提醒你？');this.options('mode',PLUS_FIRST)
    if(this.fields['mode']==='first'){
      Row({space:6}){ForEach(PLUS_WEEK,(item:PlusChoiceItem)=>{
        Column(){PlusSetupOption({label:item.label,chosen:Number(this.fields['first'])===this.quickDate(item.id),controlId:'plus-first-'+item.id,
          press:()=>this.change('first',String(this.quickDate(item.id)))})}.layoutWeight(1)
      },(item:PlusChoiceItem):string=>item.id)}.width('100%')
      this.firstDate('first')
    }else{this.label('上次实际更换日期');this.firstDate('anchor')}
  }
  @Builder credit(){
    this.label('这张卡叫什么？');this.titleInput('例如：招商银行')
    this.sectionRule();this.label('每月参考出账日');this.input('bill','1–31 日',InputType.Number)
    this.label('每月参考还款日');this.input('due','1–31 日',InputType.Number)
    Grid(){ForEach(PLUS_MONTHS,(d:number)=>{
      GridItem(){Text(d<=31?String(d):'').fontSize(designSize(this.prefs.size).caption).textAlign(TextAlign.Center).width('100%').height(23)
        .backgroundColor(d===Number(this.fields['bill'])?designTone(this.prefs.tone).soft:d===Number(this.fields['due'])?designTone(this.prefs.tone).line:Color.Transparent)
        .borderRadius(6).fontColor(designTone(this.prefs.tone).ink)}
    },(d:number):string=>String(d))}.columnsTemplate('1fr 1fr 1fr 1fr 1fr 1fr 1fr').height(125).rowsGap(2).scrollBar(BarState.Off)
    this.label('更深底色为出账日，灰底为还款日。');this.sectionRule();this.label('提前多久提醒？');this.options('lead',PLUS_ADVANCE)
  }
  @Builder refund(){
    this.label('在等哪一笔退款？');this.titleInput('例如：网购退货退款')
    this.label('预计退款金额（可暂不填）');this.input('amount','人民币 · 尚不清楚',InputType.NUMBER_DECIMAL)
    this.sectionRule();this.label('第一次什么时候问你？');this.firstDate('first')
    this.label('还没到账的话，多久再问？');this.options('gap',PLUS_FOLLOW)
    if(this.fields['gap']==='custom')this.input('customGap','间隔天数',InputType.Number)
  }
  @Builder once(){
    this.label('想提醒哪件事？');this.titleInput('例如：取快递');this.label('什么时候提醒？');this.firstDate('first')
    PlusSetupOption({label:plusTimeLabel(Number(this.fields['first']))+'  ·  选择时间',controlId:'plus-time',press:()=>this.pickTime()})
  }
  @Builder form(){
    Column({space:9}){
      if(this.presetId==='LS-157')this.bed()
      else if(this.presetId==='LS-313')this.credit()
      else if(this.presetId==='LS-095')this.refund()
      else this.once()
    }.width('100%').padding(12).backgroundColor(designTone(this.prefs.tone).surface).borderRadius(21).alignItems(HorizontalAlign.Start)
  }
  build(){Column({space:12}){
    if(lifePreset(this.presetId)){
      PlusSetupHero({heading:this.sceneTitle(),note:this.caption(lifePreset(this.presetId)!),presetId:this.presetId})
      if(this.sourceSceneId&&!this.confirming&&!this.discarding&&this.hasSceneInstances(this.sourceSceneId,this.room))LifeAction({label:'查看已配置的事项',controlId:'scene-view-existing',
        action:()=>this.viewSceneInstances(this.sourceSceneId,this.room)})
      if(this.confirming){
        PlusSetupSummary({label:this.preview()})
        LifeHint({label:'发送到「'+this.roomName()+'」。'+presetNotifyMessage(this.noticeStatus)})
        LifeHint({label:'确认后才开始运行。'})
        Row({space:8}){LifeAction({label:'继续编辑',action:()=>{this.confirming=false;}});LifeAction({label:'确认交代',controlId:'plus-confirm',primary:true,action:this.commit})}
      }else if(this.discarding){
        LifeHint({label:'放弃后不会启用提醒，已保存的本项草稿也会移除。'})
        Row({space:8}){LifeAction({label:'继续编辑',action:()=>{this.discarding=false;}});LifeAction({label:'确认放弃',action:this.discard})}
      }else{
        this.form()
        PlusSetupSummary({label:this.preview()})
        Button(this.advanced?'▾  更多设置':'▸  更多设置',{type:ButtonType.Normal}).padding({left:4,right:4}).height(44)
          .fontSize(designSize(this.prefs.size).caption).fontColor(designTone(this.prefs.tone).muted).backgroundColor(Color.Transparent)
          .onClick(()=>{this.advanced=!this.advanced;})
        if(this.advanced){
          if(this.presetId==='LS-157'){this.label('委托名称');this.titleInput('定期换床单')}
          if(this.presetId==='LS-095'||this.presetId==='LS-157'&&this.fields['mode']==='first')PlusSetupOption({label:plusTimeLabel(Number(this.fields['first']))+'  ·  首次提醒时间',controlId:'plus-time',press:()=>this.pickTime()})
          LifeHint({label:presetNotifyMessage(this.noticeStatus)})
        }
        PlusSetupRoute({journal:this.journal,roomId:this.room,expanded:$routeExpanded,choose:this.chooseRoom})
        Row({space:6}){
          LifeAction({label:'保存草稿',controlId:'plus-save-draft',action:this.exitSaved})
          LifeAction({label:'放弃',action:()=>{this.discarding=true;}})
          LifeAction({label:this.presetId==='LS-071'?'设置提醒':'交给你了',primary:true,controlId:'plus-review',action:this.commit})
        }.width('100%')
      }
      if(this.feedback)LifeHint({label:this.feedback})
    }
  }.width('100%').alignItems(HorizontalAlign.Start)}
}
