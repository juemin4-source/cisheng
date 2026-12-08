import { SceneNativeNotificationPermission } from './SceneNativeNotificationPermission';
import { sceneNativeInitialFields, sceneNativeSlotsReady, sceneNativeMaintenance, sceneNativeScene } from './SceneNativeData';
import { scene471Pausable } from '../model/Scene471Lifecycle';
import { b3Shares } from '../model/PlusBatch3';
import { b3ReportAllows } from '../model/PlusBatch3Application';
import { PlusPlanRow, plusPlanRows, plusSeriesText, plusStoragePath, plusStoragePlaces, validPlusPlan } from '../model/PlusCadence';
import { WantDream } from '../model/WantDoTypes';
import { inspectionObjectGroup } from '../model/LifeInspection';
import { LifeBook, LifeDrawer, LifeNote, LifeOpen, LifeRoom, LifeTask, freshBook, key } from '../model/Journal';
import { LifeDispatch, LifeReply, unavailableLife } from '../model/LifeContracts';
import { EnginePolicy, EnginePresetInstance, EngineState, EngineSubject } from '../model/LifeEngineTypes';
import { DelegationState } from '../model/DelegationTypes';
import { emptyDelegations } from '../model/Delegations';
import { emptyLifeEngine } from '../model/LifeEngine';
import { EnginePresetView, PlusViewTile, PresetViewRow, enginePresetView } from '../model/EnginePresetView';
import { EnginePreset, PresetAction, PresetField, PresetOption, enginePreset, presetDaysInRange, presetUsesRecordedTime } from '../model/EnginePresetCatalog';
import { LifeAction, LifeHint, LifeLine, LifePanel } from './Paper';
import { PresetChoiceControl, PresetValueRow } from './PresetFormFields';
import { LifeFormError } from './WorkPages';
import { canConnectRoom } from '../model/ChatDrawers';
import { HistoryAccess } from '../model/History';
import { PlusTravelItem, plusTravelItems, validPlusTravelItems } from '../model/PlusTravelPlan';
import { PlusLocalDraft, PlusSaveDraft, PlusSetupSaved, PlusChoiceItem, PLUS_STOCK_UNITS, plusEngineQuick, plusEngineTool, plusLocalDay } from '../model/PlusPresetSetup';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { PlusSetupHero, PlusSetupOption, PlusSetupRoute, PlusSetupSummary } from './PlusPresetChrome';
import { presetNotifyMessage, PresetNotifyStatus } from '../model/PresetNotifications';

function formatDate(at:number):string {
  const d=new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}
function explain(reply:LifeReply):string {
  if(reply.code==='STORAGE_ERROR')return '没能保存，已填写的内容还在。';
  if(reply.code==='CONFLICT')return '当前状态不允许此操作，请检查最新状态与记录。没有写入任何变更。';
  if(reply.code==='NOT_FOUND')return '这项预设或选中的聊天、抽屉、原记录已不可用。';
  return '请检查输入和时间：已发生的记录不能填未来，提醒时间和新有效期需要符合当前状态。';
}

@Component
struct EnginePresetForm {
  @StorageProp('lifeDesignPrefs') private prefs:LifeDesignPreferences=defaultDesignPreferences();
  @Prop schema:PresetField[]=[];
  @Prop actionId:string='';
  @Prop actionTitle:string='';
  @Prop stockUnit:string='克';
  @Prop sealedStock:boolean=false;
  @State private cleaningMeta:boolean=false;
  @State private memoExpanded:boolean=false;
  @State private contactAdvanced:boolean=false;
  @State private customDays:string[]=[];
  private contactFirstAt:number=0;
  @State private visibleDates:string[]=[];
  @Prop plusId:string='';
  @Prop sourceSceneId:string=''; @Prop sceneTool:boolean=false;
  @Prop mechanismId:string='';
  @Prop presetScope:string='';
  @Prop plusTitle:string='';
  @Prop plusNotice:string='';
  @Prop initialFields:Record<string,string>|undefined=undefined;
  @State private roomExpanded:boolean=false;
  @State private more:boolean=false;
  @State private discardConfirm:boolean=false;
  chooseRoom:(room:string)=>void=()=>{};
  storeFields:(fields:Record<string,string>|undefined)=>boolean=()=>false;
  @Prop journal:LifeBook=freshBook();
  @Prop engine:EngineState=emptyLifeEngine();
  @Prop roomId:string='';
  @Prop message:string='';
  @Prop buttonLabel:string='继续';
  @State private draft:Record<string,string>={};
  @State private confirm:boolean=false;
  @State private feedback:string='';
  submit:(fields:Record<string,string>)=>LifeReply=()=>({code:'NOT_FOUND'});
  cancel:()=>void=()=>{};
  saved:(reply:LifeReply)=>void=()=>{};
  aboutToAppear():void {
    const fields=sceneNativeInitialFields(this.schema,this.plusId,this.initialFields);
    if(this.actionId==='d471Sources'&&fields['sources']){
      const field=this.schema.find((f:PresetField):boolean=>f.key==='sources');
      if(field){const ids=fields['sources'].split(',');fields['sources']=this.choiceOptions(field).filter((o:PresetOption):boolean=>ids.includes(o.id)).map((o:PresetOption):string=>o.id).join(',');}
    }
    if(this.plusId==='LS-046'){
      this.contactFirstAt=plusLocalDay(Date.now(),1,19);
      this.customDays=['days','cooldown'].filter((k:string):boolean=>!plusEngineQuick(this.plusId,k).some((choice:PlusChoiceItem):boolean=>choice.id===fields[k]));
    }
    this.draft=fields;
  }
  private setField(keyName:string,text:string):void {
    const next:Record<string,string>={};
    for(const k of Object.keys(this.draft))next[k]=this.draft[k];
    next[keyName]=text;if(this.plusId==='LS-039'&&keyName==='cadence'&&text==='0')next['followAt']='';this.draft=next;this.confirm=false;this.feedback='';
  }
  private fieldValue(k:string):string {
    return this.draft[k]||(this.plusId==='LS-046'&&k==='at'?String(this.contactFirstAt):'');
  }
  private dateFor(k:string):Date {
    const value=Number(this.fieldValue(k));
    if(value>0)return new Date(value);
    const now=new Date();if(this.draft[k]==='now'||this.draft[k]==='keep')return now;
    return new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,19,0);
  }
  private pickDay(k:string):void {
    const base=this.dateFor(k);
    const isRecorded=this.isRecordedField(k);
    this.getUIContext().showDatePickerDialog({selected:base,start:new Date(1970,0,1),end:isRecorded?new Date():new Date(2100,11,31),onDateAccept:(d:Date)=>{
      const requested=new Date(d.getFullYear(),d.getMonth(),d.getDate(),base.getHours(),base.getMinutes()).getTime();
      this.setField(k,String(isRecorded?Math.min(Date.now(),requested):requested));
    }});
  }
  private pickClock(k:string):void {
    const d=this.dateFor(k);
    this.getUIContext().showTimePickerDialog({selected:d,useMilitaryTime:true,onAccept:(t:TimePickerResult)=>{
      const stamp=new Date(d.getFullYear(),d.getMonth(),d.getDate(),t.hour,t.minute).getTime();
      if(this.isRecordedField(k)&&stamp>Date.now()){this.feedback='发生时间不能晚于现在。';return;}
      this.setField(k,String(stamp));
    }});
  }
  private picked(k:string):string {
    const v=this.fieldValue(k);return v==='now'?'按确认时的时间':v==='keep'?'保留原记录时间':v?formatDate(Number(v)):'尚未选择';
  }
  private rooms():LifeRoom[] {
    const access=new HistoryAccess(this.journal,Date.now());
    return this.journal.rooms.filter((r:LifeRoom):boolean=>canConnectRoom(this.journal,r.id)&&access.allowed('room:'+r.id)&&!this.journal.mail?.prefs.recallExcludedRooms.includes(r.id));
  }
  private policies():EnginePolicy[] {
    return this.engine.policies.filter((p:EnginePolicy):boolean=>{
      if(p.roomId!==this.roomId||p.enabled===false||p.kind==='session_start'||p.importance==='essential')return false;
      const owner=this.engine.presets?.find((r:EnginePresetInstance):boolean=>p.id.startsWith(r.id+':'));
      if(owner&&sceneNativeMaintenance(owner.presetId))return false;
      return !this.mechanismId.startsWith('scene-')||!owner||scene471Pausable(this.engine,owner);
    });
  }
  private pausableRows():EnginePresetInstance[] {
    return (this.engine.presets??[]).filter((p:EnginePresetInstance):boolean=>p.roomId===this.roomId&&p.id!==this.presetScope&&
      !sceneNativeMaintenance(p.presetId)&&scene471Pausable(this.engine,p));
  }
  private pickWallTime(k:string):void {
    const value=this.fieldValue(k),d=new Date();
    if(/^([01]\d|2[0-3]):[0-5]\d$/.test(value))d.setHours(Number(value.slice(0,2)),Number(value.slice(3)));
    this.getUIContext().showTimePickerDialog({selected:d,useMilitaryTime:true,onAccept:(t:TimePickerResult)=>{
      this.setField(k,String(t.hour).padStart(2,'0')+':'+String(t.minute).padStart(2,'0'));
    }});
  }
  private effect(id:string):string {
    const list=(this.draft['policies']??'').split(',');
    const found=list.find((x:string):boolean=>x.startsWith(id+'/'));
    return found?.split('/')[1]??'';
  }
  private selectEffect(id:string,mode:string):void {
    const list=(this.draft['policies']??'').split(',').filter((x:string):boolean=>!!x&&!x.startsWith(id+'/'));
    if(this.effect(id)!==mode)list.push(id+'/'+mode);this.setField('policies',list.join(','));
  }
  private dayRangeText(f:PresetField):string {return f.dayRange ? '请输入 '+f.dayRange.min+'–'+f.dayRange.max+' 天（整数）' : '';}
  private dayRangeError(f:PresetField):boolean {
    const input=this.draft[f.key]?.trim()??'';
    return !!input&&f.dayRange!==undefined&&!presetDaysInRange(input,f.dayRange);
  }
  private slotsReady():boolean {
    return sceneNativeSlotsReady(this.schema,this.plusId,this.draft);
  }
  private commit():void {
    if(this.sourceSceneId&&!canConnectRoom(this.journal,this.roomId)){this.confirm=false;this.feedback='请先选择一个可用聊天。';return;}
    for(const f of this.schema){
      if(f.optional!==true&&!this.fieldValue(f.key).trim()){
        if(this.plusId==='LS-046'&&(f.key==='at'||f.key==='cooldown'))this.contactAdvanced=true;
        this.feedback='请先填写「'+f.label+'」。';return;
      }
      if(this.dayRangeError(f)){
        if(this.plusId==='LS-046'&&f.key==='cooldown')this.contactAdvanced=true;
        this.feedback='「'+f.label+'」'+this.dayRangeText(f)+'。';return;
      }
    }
    if(['LS-108','LS-397'].includes(this.plusId)&&!validPlusTravelItems(plusTravelItems(this.draft['items']??''))){this.feedback='至少保留一项准备；请填好名称和提前小时数。';return;}
    for(const f of this.schema)if((f.kind==='planList'||f.kind==='areaList')&&!(f.optional&&!this.draft[f.key])&&!validPlusPlan(plusPlanRows(this.draft[f.key]??''),f.kind==='areaList')){
      this.feedback='至少填写一项，名称不能重复；清洁间隔为 1–365 天。';return;
    }
    if(!this.slotsReady()){this.feedback='请明确选择每个时点，时间不能重复；喂食时段还需填写餐次。';return;}
    if(this.plusId==='LS-325'&&!b3Shares(plusSeriesText(this.draft['people']??'',':'),0).length){this.feedback='请填写不同参与人，分摊比例合计应为 100%。';return;}
    if(this.plusId==='LS-039'&&this.draft['cadence']!=='0'&&!this.draft['followAt']){this.feedback='请选择第一次提醒的日期和时间。';return;}
    if(this.plusId==='LS-046'&&Number(this.fieldValue('at'))<=Date.now()){
      this.confirm=false;this.contactAdvanced=true;this.feedback='首次检查需要安排在将来，请重新选择日期和时间。';return;
    }
    if(!this.confirm&&this.actionId!=='cleaningDone'&&!this.isQuickRecord()){this.confirm=true;this.feedback='';return;}
    const fields:Record<string,string>={};
    for(const k of Object.keys(this.draft))fields[k]=this.draft[k];
    if(this.plusId==='LS-046')fields['at']=this.fieldValue('at');
    const reply=this.submit(fields);
    if(reply.code==='OK'){this.saved(reply);return;}
    if(reply.code==='INVALID_ARGUMENT'&&this.isStockRecord())this.feedback='请检查输入的数量。';
    else this.feedback=this.actionId==='cleaningDone'&&reply.code==='INVALID_ARGUMENT'?'请检查完成时间，不能晚于现在。':explain(reply);
    this.confirm=false;
  }
  private selected(k:string,id:string):boolean {return (this.draft[k]??'').split(',').includes(id);}
  private toggle(k:string,id:string):void {
    const ids=(this.draft[k]??'').split(',').filter((v:string):boolean=>v.length>0);
    this.setField(k,ids.includes(id)?ids.filter((v:string):boolean=>v!==id).join(','):[...ids,id].join(','));
  }
  private sourceNotes():LifeNote[] {
    const access=new HistoryAccess(this.journal,Date.now());
    return this.journal.notes.filter((n:LifeNote):boolean=>n.room===this.roomId&&n.kind==='text'&&access.noteAllowed(n)&&
      !this.journal.mail?.recallExcluded.includes(n.id)).slice(-30).reverse();
  }
  private changePlusRoom(room:string):void {
    if(room!==this.roomId){
      // These choices were populated against the old chat. Never carry them into another chat.
      for(const f of this.schema){
        if(['presetLink','presetLinks','roomNote','policies'].includes(f.kind)||f.key==='retire'||
          (f.key==='source'&&this.plusId==='LS-410')||(f.key==='sources'&&this.plusId==='LS-144'))this.setField(f.key,'');
      }
      this.chooseRoom(room);
    }
  }
  private fieldSummary(f:PresetField):string {
    const value=this.fieldValue(f.key);if(!value)return '';
    if(f.key==='retire'&&this.mechanismId.startsWith('scene-'))return this.pausableRows().filter((p:EnginePresetInstance):boolean=>this.selected(f.key,p.id)).map((p:EnginePresetInstance):string=>p.title??p.presetId).join('、');
    if(f.kind==='date')return f.key==='birthday'?this.picked(f.key).slice(5,10):this.picked(f.key);
    if(f.kind==='timeSlots')return plusSeriesText(value,this.plusId==='LS-239'?'@':'').replace(/@/g,' · ');
    if(f.kind==='shares')return plusSeriesText(value,':').replace(/:(\d+(?:\.\d+)?)/g,' $1%');
    if(f.kind==='planList'||f.kind==='areaList')return plusPlanRows(value).map((row:PlusPlanRow):string=>
      (row.name||'待填写')+(f.kind==='areaList'?'（'+row.days+' 天一次）':'')).join('、');
    if(f.kind==='objects')return this.engine.subjects.filter((o:EngineSubject):boolean=>value.split(',').includes(o.id)).map((o:EngineSubject):string=>o.title).join('、');
    if(f.kind==='dreams')return (this.journal.want?.dreams??[]).filter((d:WantDream):boolean=>value.split(',').includes(d.id)).map((d:WantDream):string=>d.title).join('、');
    if(f.kind==='task')return this.journal.tasks.find((t:LifeTask):boolean=>t.id===value)?.title??'';
    if(f.kind==='roomNote')return this.journal.notes.find((n:LifeNote):boolean=>n.id===value)?.text.slice(0,48)??'';
    if(f.kind==='travelItems')return plusTravelItems(value).map((row:PlusTravelItem):string=>(row.label||'未命名')+'（'+this.travelDeadline(row.hours)+'）').join('、');
    if(this.mechanismId.startsWith('scene-')&&f.kind==='presetLinks'&&f.key==='sources')return '已选来源，保存时校验授权';
    if(f.kind==='presetLink'||f.kind==='presetLinks')return (this.engine.presets??[]).filter((p:EnginePresetInstance):boolean=>value.split(',').includes(p.id)).map((p:EnginePresetInstance):string=>p.title??'生活预设').join('、');
    if(f.kind==='multiChoice')return (f.options??[]).filter((o:PresetOption):boolean=>this.selected(f.key,o.id)).map((o:PresetOption):string=>o.label).join('、');
    if(f.kind==='choice')return f.options?.find((opt:PresetOption):boolean=>opt.id===value)?.label??'';
    if(f.kind==='room')return this.journal.rooms.find((r:LifeRoom):boolean=>r.id===value)?.title??'';
    if(f.kind==='drawer')return this.journal.drawers.find((d:LifeDrawer):boolean=>d.id===value)?.title??'';
    if(f.kind==='policies')return `${value.split(',').filter((v:string):boolean=>!!v).length} 条规则`;
    return value;
  }
  private plusSummary():string {
    if(this.plusId==='LS-046')return '连续 '+this.draft['days']+' 天没有联系记录时提醒\n首次检查：'+this.picked('at')+
      '\n再次提醒至少间隔 '+this.draft['cooldown']+' 天';
    const parts:string[]=[];
    for(const f of this.schema){const value=this.fieldSummary(f);if(value)parts.push(f.label+'：'+value);}
    return parts.length?'按这样安排\n'+parts.join('\n'):'选好后，这里会显示本次安排。';
  }
  private plusDiscard():void {if(this.storeFields(undefined))this.cancel();else this.feedback='未能移除本机草稿。';}
  private plusSave():void {if(this.storeFields(this.draft))this.cancel();else this.feedback='未能保存本机草稿。';}
  private travelDeadline(hours:string):string {
    const at=Number(this.draft['at']);return hours&&at>0&&/^\d{1,4}$/.test(hours)?formatDate(at-Number(hours)*3600000):'待定';
  }
  private editTravelItem(index:number,field:string,value:string):void {
    const items=plusTravelItems(this.draft['items']??'');const row=items[index];if(!row)return;
    if(field==='label')row.label=value;else row.hours=value;
    this.setField('items',JSON.stringify(items));
  }
  private resizeTravelItems(index:number):void {
    const items=plusTravelItems(this.draft['items']??'');
    if(index<0&&items.length<12)items.push({label:'',hours:'24'});
    else if(index>=0&&items.length>1)items.splice(index,1);
    this.setField('items',JSON.stringify(items));
  }
  @Builder travelFields(){
    Column({space:9}){
      ForEach(plusTravelItems(this.draft['items']??''),(row:PlusTravelItem,idx:number)=>{
        Column({space:5}){
          Row({space:6}){
            TextInput({text:row.label,placeholder:'准备事项'}).layoutWeight(1).maxLength(80).onChange((v:string)=>this.editTravelItem(idx,'label',v))
            if(plusTravelItems(this.draft['items']??'').length>1)LifeAction({label:'移除',action:()=>this.resizeTravelItems(idx)})
          }.width('100%')
          Row({space:6}){
            LifeHint({label:'提前'})
            TextInput({text:row.hours,placeholder:'24'}).type(InputType.Number).width(70).maxLength(4).onChange((v:string)=>this.editTravelItem(idx,'hours',v))
            LifeHint({label:'小时 · '+this.travelDeadline(row.hours)})
          }.width('100%')
        }.width('100%').padding(8).borderRadius(14).backgroundColor(designTone(this.prefs.tone).surface)
      },(row:PlusTravelItem,idx:number):string=>'travel-slot-'+String(idx))
      if(plusTravelItems(this.draft['items']??'').length<12)LifeAction({label:'＋ 增加准备事项',controlId:'plus-travel-add',action:()=>this.resizeTravelItems(-1)})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  private planEdit(k:string,id:string,field:string,v:string):void {
    const list=plusPlanRows(this.draft[k]??'');const row=list.find((r:PlusPlanRow):boolean=>r.id===id);if(!row)return;
    if(field==='name')row.name=v;else row.days=v;
    this.setField(k,JSON.stringify(list));
  }
  private planResize(k:string,id:string,optional:boolean=false,initial:string='14',limit:number=16):void {
    const list=plusPlanRows(this.draft[k]??'');
    if(!id&&list.length<limit){
      let next=1;while(list.some((r:PlusPlanRow):boolean=>Number(r.id)===next))next++;
      list.push({id:String(next),name:'',days:initial});
      this.setField(k,JSON.stringify(list));
    }else if(id&&(optional||list.length>1))this.setField(k,list.length===1?'':JSON.stringify(list.filter((r:PlusPlanRow):boolean=>r.id!==id)));
  }
  @Builder planFields(k:string,perArea:boolean,optional:boolean){
    Column({space:9}){
      ForEach(plusPlanRows(this.draft[k]??''),(slot:PlusPlanRow)=>{
        Column({space:6}){
          Row({space:8}){
            TextInput({text:slot.name,placeholder:perArea?'区域名称':k==='people'?'参与人':k==='pets'?'宠物名字':'事项名称'}).id('plus-plan-name-'+slot.id).maxLength(80)
              .layoutWeight(1).onChange((v:string)=>this.planEdit(k,slot.id,'name',v))
            if(optional||plusPlanRows(this.draft[k]??'').length>1)LifeAction({label:'移除',action:()=>this.planResize(k,slot.id,optional)})
          }.width('100%')
          if(perArea){Row({space:6}){
            LifeHint({label:'每'})
            TextInput({text:slot.days,placeholder:'14'}).id('plus-plan-days-'+slot.id).type(InputType.Number).width(68).maxLength(3)
              .onChange((v:string)=>this.planEdit(k,slot.id,'days',v))
            LifeHint({label:'天清洁一次'})
          }.width('100%')}
        }.width('100%').padding(8).borderRadius(14).backgroundColor(designTone(this.prefs.tone).surface)
      },(slot:PlusPlanRow):string=>slot.id)
      if(plusPlanRows(this.draft[k]??'').length<(k==='pets'?4:16))LifeAction({label:perArea?'＋ 增加区域':k==='people'?'＋ 添加参与人':k==='pets'?'＋ 添加宠物':'＋ 增加一项',controlId:'plus-plan-add-'+k,action:()=>this.planResize(k,'',false,'14',k==='pets'?4:16)})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }

  private seriesTime(k:string,id:string):string {return plusPlanRows(this.draft[k]??'').find((t:PlusPlanRow):boolean=>t.id===id)?.days??'';}
  private pickSeriesTime(k:string,slot:PlusPlanRow):void {
    const saved=this.seriesTime(k,slot.id),pieces=saved.split(':');
    const at=saved?new Date(2000,0,1,Number(pieces[0]),Number(pieces[1])):new Date();
    this.getUIContext().showTimePickerDialog({selected:at,useMilitaryTime:true,onAccept:(t:TimePickerResult)=>{
      this.planEdit(k,slot.id,'days',String(t.hour).padStart(2,'0')+':'+String(t.minute).padStart(2,'0'));
    }});
  }
  private sharesTotal(k:string):number {return Math.round(plusPlanRows(this.draft[k]??'').reduce((sum:number,t:PlusPlanRow):number=>sum+(Number(t.days)||0),0)*100)/100;}
  @Builder seriesFields(k:string,time:boolean){
    Column({space:8}){
      if(time&&!plusPlanRows(this.draft[k]??'').length)LifeHint({label:'还没有时段。请按你已确定的安排逐个添加。'})
      ForEach(plusPlanRows(this.draft[k]??''),(slot:PlusPlanRow)=>{
        Row({space:6}){
          if(!time||this.plusId==='LS-239')TextInput({text:slot.name,placeholder:time?'餐次名称':'参与人'}).maxLength(36).layoutWeight(1)
            .onChange((v:string)=>this.planEdit(k,slot.id,'name',v))
          if(time)LifeAction({label:this.seriesTime(k,slot.id)||'设置时点',controlId:'plus-slot-'+slot.id,action:()=>this.pickSeriesTime(k,slot)})
          else{
            TextInput({text:slot.days,placeholder:'0'}).maxLength(6).width(64).type(InputType.NUMBER_DECIMAL)
              .onChange((v:string)=>this.planEdit(k,slot.id,'days',v))
            LifeHint({label:'%'})
          }
          if(plusPlanRows(this.draft[k]??'').length>(time?0:2))LifeAction({label:'移除',action:()=>this.planResize(k,slot.id,time)})
        }.padding(8).width('100%').borderRadius(14).backgroundColor(designTone(this.prefs.tone).surface)
      },(slot:PlusPlanRow):string=>slot.id)
      if(!time)LifeHint({label:'当前合计 '+this.sharesTotal(k)+'% · 必须等于 100%'})
      if(plusPlanRows(this.draft[k]??'').length<(time?12:16))LifeAction({label:time?'＋ 添加时点':'＋ 添加成员',action:()=>this.planResize(k,'',false,time?'':'0',time?12:16)})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  private linkedPresets(many:boolean):EnginePresetInstance[] {
    return (this.engine.presets??[]).filter((p:EnginePresetInstance):boolean=>!sceneNativeMaintenance(p.presetId)&&b3ReportAllows(this.journal,this.engine,p,this.roomId,Date.now())&&(many||p.presetId==='LS-299'));
  }
  private choiceOptions(f:PresetField):PresetOption[] {
    if(this.actionId!=='d471Sources'||f.key!=='sources')return f.options??[];
    return (f.options??[]).filter((o:PresetOption):boolean=>(this.engine.presets??[]).some((p:EnginePresetInstance):boolean=>p.id===o.id&&p.roomId===this.roomId&&!sceneNativeMaintenance(p.presetId)));
  }
  private compactChoices(f:PresetField):boolean {
    return (f.options?.length??0)>1&&(f.options?.length??0)<=6&&!(f.options??[]).some((o:PresetOption):boolean=>o.label.length>12);
  }
  private expandDate(k:string):void {
    this.visibleDates=this.visibleDates.includes(k)?this.visibleDates.filter((v:string):boolean=>v!==k):this.visibleDates.concat(k);
  }
  private canCollapseDate(f:PresetField):boolean {return !!this.actionId&&presetUsesRecordedTime(f);}
  private isRecordedField(k:string):boolean {
    return this.schema.some((f:PresetField):boolean=>f.key===k&&this.canCollapseDate(f));
  }
  private isStockRecord():boolean {return ['count','use','receive'].includes(this.actionId);}
  private isQuickRecord():boolean {return this.isStockRecord()||this.actionId==='contact'||this.actionId==='moodRecord';}
  private quickLabel():string {
    if(this.actionId==='contact')return '记录联系';
    if(this.actionId==='moodRecord')return '记录心情';
    if(this.actionId==='count')return '保存盘点';
    if(this.actionId==='receive')return '记录收货';
    return this.sealedStock?'记录开封':'记录消耗';
  }
  private stockLabel():string {
    if(this.actionId==='count')return '现在还剩';
    if(this.actionId==='receive')return '这次收到';
    return this.sealedStock?'这次开封':'这次用掉';
  }
  private quickReady():boolean {
    return this.schema.every((f:PresetField):boolean=>f.optional===true||!!this.fieldValue(f.key).trim());
  }
  private contactCustom(k:string,custom:boolean):void {
    const all=this.customDays.filter((key:string):boolean=>key!==k);
    this.customDays=custom?all.concat(k):all;
  }
  private shortTime(k:string):string {
    return this.draft[k]==='now'?'刚刚':this.draft[k]==='keep'?'保留原时间':this.picked(k);
  }
  private cleanCount():number {return (this.draft['zones']??'').split(',').filter((v:string):boolean=>!!v).length;}
  @Builder choices(field:PresetField){
    GridRow({columns:this.actionId==='moodRecord'?3:this.compactChoices(field)?{xs:2,sm:2,md:3,lg:3,xl:3,xxl:3}:{xs:1,sm:1,md:1,lg:1,xl:1,xxl:1},gutter:6}){
      ForEach(this.choiceOptions(field),(opt:PresetOption)=>{
        GridCol(){PresetChoiceControl({label:opt.label,chosen:this.selected(field.key,opt.id),multiple:field.kind==='multiChoice',
          controlId:'engine-preset-choice-'+field.key+'-'+opt.id,choose:()=>{
            if(field.kind==='multiChoice')this.toggle(field.key,opt.id);else this.setField(field.key,opt.id);
          }})}
      },(opt:PresetOption):string=>opt.id)
    }.width('100%')
  }
  @Builder dateControls(k:string,optional:boolean){
    Row({space:6}){
      LifeAction({label:'选日期',controlId:'engine-preset-day-'+k,action:()=>this.pickDay(k)})
      if(k!=='birthday')LifeAction({label:'选时间',controlId:'engine-preset-clock-'+k,action:()=>this.pickClock(k)})
      if(optional&&this.draft[k])LifeAction({label:'清空',action:()=>this.setField(k,'')})
    }.width('100%')
  }
  @Builder recordedTime(field:PresetField){
    PresetValueRow({label:field.label,value:this.shortTime(field.key),expanded:this.visibleDates.includes(field.key),controlId:'engine-preset-expand-'+field.key,
      change:()=>this.expandDate(field.key)})
    if(this.visibleDates.includes(field.key)){
      this.dateControls(field.key,field.optional===true)
      if(this.draft[field.key]!==(field.initial??''))LifeAction({label:field.initial==='keep'?'保留原时间':'恢复为刚刚',action:()=>this.setField(field.key,field.initial??'now')})
    }
  }
  @Builder contactInterval(field:PresetField){
    Column({space:6}){
      Text(field.key==='days'?'多久没联系才提醒？':'再次提醒至少间隔').fontSize(designSize(this.prefs.size).body).fontWeight(FontWeight.Medium)
        .fontColor(designTone(this.prefs.tone).ink)
      GridRow({columns:field.key==='days'?4:3,gutter:6}){
        ForEach(plusEngineQuick(this.plusId,field.key),(choice:PlusChoiceItem)=>{
          GridCol(){PlusSetupOption({label:choice.label,chosen:!this.customDays.includes(field.key)&&this.draft[field.key]===choice.id,
            controlId:'plus-'+field.key+'-'+choice.id,press:()=>{this.contactCustom(field.key,false);this.setField(field.key,choice.id);}})}
        },(choice:PlusChoiceItem):string=>choice.id)
        GridCol(){PlusSetupOption({label:'自定义',chosen:this.customDays.includes(field.key),controlId:'plus-'+field.key+'-custom',
          press:()=>this.contactCustom(field.key,true)})}
      }.width('100%')
      if(this.customDays.includes(field.key)){
        Row({space:8}){
          TextInput({text:this.draft[field.key]??'',placeholder:'输入天数'}).id('engine-preset-field-'+field.key)
            .type(InputType.Number).maxLength(4).layoutWeight(1).onChange((value:string)=>this.setField(field.key,value))
          LifeHint({label:'天'})
        }.width('100%')
        if(this.dayRangeError(field))LifeFormError({message:this.dayRangeText(field)+'。'})
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  @Builder contactSetup(){
    ForEach(this.schema.filter((f:PresetField):boolean=>f.key==='days'),(field:PresetField)=>{this.contactInterval(field)},(field:PresetField):string=>field.key)
    PresetValueRow({label:'高级设置',value:this.contactAdvanced?'收起':'首次检查与重复提醒',expanded:this.contactAdvanced,
      controlId:'contact-reminder-advanced',change:()=>{this.contactAdvanced=!this.contactAdvanced;}})
    if(this.contactAdvanced){
      ForEach(this.schema.filter((f:PresetField):boolean=>f.key==='at'||f.key==='cooldown'),(field:PresetField)=>{
        if(field.key==='at')this.inputField(field)
        else this.contactInterval(field)
      },(field:PresetField):string=>field.key)
    }
  }
  @Builder inputField(field:PresetField){
    Column({space:5}){
      if(this.plusId){
        Text(field.label).fontSize(designSize(this.prefs.size).body).fontWeight(FontWeight.Medium).fontColor(designTone(this.prefs.tone).ink)
      }else if(!this.canCollapseDate(field))Text(field.label).fontSize(designSize(this.prefs.size).label)
        .fontWeight(FontWeight.Medium).fontColor(designTone(this.prefs.tone).muted)
      if(this.mechanismId.startsWith('scene-')&&field.kind==='text'&&field.key==='retire'){
        LifeAction({label:'不暂停任何旧提醒',primary:!this.draft[field.key],action:()=>this.setField(field.key,'')})
        ForEach(this.pausableRows(),(p:EnginePresetInstance)=>{
          LifeAction({label:p.title??p.presetId,primary:this.selected(field.key,p.id),controlId:'scene-retire-'+p.id,action:()=>this.toggle(field.key,p.id)})
        },(p:EnginePresetInstance):string=>p.id)
      }else if(this.mechanismId.startsWith('scene-')&&field.kind==='text'&&field.label.includes('HH:mm')){
        LifeAction({label:this.fieldValue(field.key)||'选择时刻',controlId:'scene-time-'+field.key,action:()=>this.pickWallTime(field.key)})
        if(field.optional&&this.fieldValue(field.key))LifeAction({label:'清空',action:()=>this.setField(field.key,'')})
      }else if(this.mechanismId.startsWith('scene-')&&field.kind==='text'&&field.key==='weekdays'){
        Flex({wrap:FlexWrap.Wrap}){ForEach(['一','二','三','四','五','六','日'],(day:string,i:number)=>{
          LifeAction({label:'周'+day,primary:this.selected(field.key,String(i+1)),action:()=>this.toggle(field.key,String(i+1))}).margin({right:6,bottom:6})
        },(day:string):string=>day)}.width('100%')
      }else if(field.kind==='travelItems'){
        this.travelFields()
      }else if(field.kind==='areaList'||field.kind==='planList'){
        this.planFields(field.key,field.kind==='areaList',field.optional===true)
      }else if(field.kind==='timeSlots'||field.kind==='shares'){
        this.seriesFields(field.key,field.kind==='timeSlots')
      }else if(this.mechanismId.startsWith('scene-')&&field.kind==='presetLinks'&&field.key==='sources'){
        // The instance action supplies authorized options; do not enumerate all room sources at setup.
        LifeHint({label:'可以先不关联。保存后，在详情的「选择授权来源」里选择。'})
        if(this.draft[field.key])LifeAction({label:'清除已选来源',action:()=>this.setField(field.key,'')})
      }else if(field.kind==='presetLink'||field.kind==='presetLinks'){
        if(field.optional)LifeAction({label:'不关联',primary:!this.draft[field.key],action:()=>this.setField(field.key,'')})
        if(!this.linkedPresets(field.kind==='presetLinks').length)LifeHint({label:'这个聊天没有可关联的委托。'})
        ForEach(this.linkedPresets(field.kind==='presetLinks'),(p:EnginePresetInstance)=>{
          LifeAction({label:p.title??'生活委托',primary:this.selected(field.key,p.id),
            action:()=>{if(field.kind==='presetLinks')this.toggle(field.key,p.id);else this.setField(field.key,p.id);}})
        },(p:EnginePresetInstance):string=>p.id)
      }else if(field.kind==='multiChoice'||field.kind==='choice'){
        this.choices(field)
      }else if(field.kind==='places'){
        if(field.optional)LifeAction({label:'位置待核实',primary:!this.draft[field.key],action:()=>this.setField(field.key,'')})
        ForEach(plusStoragePlaces(this.engine,this.presetScope),(node:EngineSubject)=>{
          LifeAction({label:plusStoragePath(this.engine,node.id),primary:this.draft[field.key]===node.id,action:()=>this.setField(field.key,node.id)})
        },(node:EngineSubject):string=>node.id)
      }else if(field.kind==='objectOne'){
        LifeAction({label:'登记一件新物品',primary:!this.draft[field.key],action:()=>this.setField(field.key,'')})
        ForEach(this.engine.subjects.filter((o:EngineSubject):boolean=>o.group===inspectionObjectGroup&&!o.archived),(obj:EngineSubject)=>{
          LifeAction({label:obj.title,primary:this.draft[field.key]===obj.id,action:()=>this.setField(field.key,obj.id)})
        },(obj:EngineSubject):string=>obj.id)
      }else if(field.kind==='date'){
        if(this.canCollapseDate(field))this.recordedTime(field)
        else{
          Text(field.key==='birthday'&&this.draft[field.key]?this.picked(field.key).slice(5,10):this.picked(field.key)).fontSize(designSize(this.prefs.size).label)
            .fontColor(designTone(this.prefs.tone).muted)
          this.dateControls(field.key,field.optional===true)
        }
      }else if(field.kind==='drawer'){
        if(field.optional)LifeAction({label:'不关联抽屉',primary:!this.draft[field.key],action:()=>this.setField(field.key,'')})
        ForEach(this.journal.drawers.filter((d:LifeDrawer):boolean=>!d.archived),(drawer:LifeDrawer)=>{
          LifeAction({label:drawer.title,primary:this.draft[field.key]===drawer.id,controlId:'engine-preset-drawer-'+drawer.id,action:()=>this.setField(field.key,drawer.id)})
        },(drawer:LifeDrawer):string=>drawer.id)
      }else if(field.kind==='task'){
        LifeAction({label:'不关联，手动确认',primary:!this.draft[field.key],action:()=>this.setField(field.key,'')})
        ForEach(this.journal.tasks,(task:LifeTask)=>{
          LifeAction({label:task.title+(task.done?' · 已完成':''),primary:this.draft[field.key]===task.id,action:()=>this.setField(field.key,task.id)})
        },(task:LifeTask):string=>task.id)
      }else if(field.kind==='dreams'){
        if(!this.journal.want?.dreams.length)LifeHint({label:'想做里还没有写下梦想。以后写下的梦想也可以进入全部关注。'})
        ForEach(this.journal.want?.dreams??[],(dream:WantDream)=>{
          LifeAction({label:dream.title,primary:this.selected(field.key,dream.id),action:()=>this.toggle(field.key,dream.id)})
        },(dream:WantDream):string=>dream.id)
      }else if(field.kind==='objects'){
        if(!this.engine.subjects.some((o:EngineSubject):boolean=>o.group===inspectionObjectGroup&&!o.archived))LifeHint({label:'还没有可选的实物。请先在「逐项核实」登记原对象，然后回来设置。'})
        ForEach(this.engine.subjects.filter((o:EngineSubject):boolean=>o.group===inspectionObjectGroup&&!o.archived),(o:EngineSubject)=>{
          LifeAction({label:o.title,primary:this.selected(field.key,o.id),action:()=>this.toggle(field.key,o.id)})
        },(o:EngineSubject):string=>o.id)
      }else if(field.kind==='roomNote'){
        LifeAction({label:'不关联消息',primary:!this.draft[field.key],action:()=>this.setField(field.key,'')})
        ForEach(this.sourceNotes(),(n:LifeNote)=>{
          LifeAction({label:n.text.slice(0,45)+' · '+formatDate(n.at),primary:this.draft[field.key]===n.id,action:()=>this.setField(field.key,n.id)})
        },(n:LifeNote):string=>n.id)
      }else if(field.kind==='longtext'){
        TextArea({text:this.draft[field.key]??'',placeholder:field.label}).id('engine-preset-field-'+field.key).width('100%').height(128).maxLength(2000).onChange((text:string)=>this.setField(field.key,text))
      }else if(field.kind==='room'){
        ForEach(this.rooms(),(room:LifeRoom)=>{
          LifeAction({label:room.title,primary:this.draft[field.key]===room.id,controlId:'engine-preset-source-'+room.id,action:()=>this.setField(field.key,room.id)})
        },(room:LifeRoom):string=>room.id)
      }else if(field.kind==='policies'){
        if(!this.policies().length)LifeHint({label:'当前聊天没有可静默的规则。先在这个聊天启用一项日常预设。信用卡等原有提醒不被旅行模式改写。'})
        ForEach(this.policies(),(rule:EnginePolicy)=>{
          Column({space:4}){
            LifeHint({label:rule.title})
            Row({space:8}){
              LifeAction({label:'静默',primary:this.effect(rule.id)==='mute',action:()=>this.selectEffect(rule.id,'mute')})
              if(!this.mechanismId.startsWith('scene-'))LifeAction({label:'提醒交接',primary:this.effect(rule.id)==='handoff',action:()=>this.selectEffect(rule.id,'handoff')})
            }
          }.alignItems(HorizontalAlign.Start)
        },(rule:EnginePolicy):string=>rule.id)
      }else{
        if(this.plusId==='LS-249'&&field.key==='stockUnit'){
          Scroll(){Row({space:6}){
            ForEach(PLUS_STOCK_UNITS,(u:string)=>{
              Column(){PlusSetupOption({label:u,chosen:this.draft[field.key]===u,press:()=>this.setField(field.key,u)})}.width(54)
            },(u:string):string=>u)
          }}.scrollable(ScrollDirection.Horizontal).scrollBar(BarState.Off).width('100%')
        }
        if(this.plusId&&plusEngineQuick(this.plusId,field.key).length){
          Row({space:6}){
            ForEach(plusEngineQuick(this.plusId,field.key),(choice:PlusChoiceItem)=>{
              Column(){PlusSetupOption({label:choice.label,chosen:this.draft[field.key]===choice.id,
                controlId:'plus-'+field.key+'-'+choice.id,press:()=>this.setField(field.key,choice.id)})}.layoutWeight(1)
            },(choice:PlusChoiceItem):string=>choice.id)
          }.width('100%')
        }
        TextInput({text:this.draft[field.key]??'',placeholder:field.optional?'可不填':field.label})
          .id('engine-preset-field-'+field.key).type(field.dayRange?InputType.Number:field.kind==='number'&&!(this.mechanismId.startsWith('scene-')&&(field.key==='offset'||field.key==='value'&&field.label.includes('℃')))?InputType.NUMBER_DECIMAL:InputType.Normal)
          .maxLength(field.key==='stockUnit'?12:120).onChange((text:string)=>this.setField(field.key,text))
        if(field.dayRange)LifeHint({label:this.dayRangeError(field)?'这个天数不在范围内，'+this.dayRangeText(field)+'。':this.dayRangeText(field)})
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  @Builder plusForm(){
    if(this.confirm){
      PlusSetupSummary({label:this.plusTitle+'\n'+this.message})
      PlusSetupSummary({label:this.plusSummary()})
      Row({space:8}){
        LifeAction({label:'返回修改',action:()=>{this.confirm=false;}})
        LifeAction({label:this.sceneTool?'确认并打开':'确认交代',primary:true,controlId:'plus-confirm',action:()=>this.commit()})
      }
    }else if(this.discardConfirm){
      LifeHint({label:'放弃这次填写？没有创建任何委托，也不会发出提醒。'})
      Row({space:8}){
        LifeAction({label:'继续编辑',action:()=>{this.discardConfirm=false;}})
        LifeAction({label:'确认放弃',action:()=>this.plusDiscard()})
      }
    }else{
      if(this.plusId==='LS-046')this.contactSetup()
      else{
        ForEach(this.schema.filter((f:PresetField):boolean=>!(f.kind==='drawer'&&f.optional===true)&&!(this.plusId==='LS-039'&&f.key==='followAt'&&this.draft['cadence']==='0')),(field:PresetField)=>{this.inputField(field)},(field:PresetField):string=>field.key)
        PlusSetupSummary({label:this.plusSummary()})
      }
      if(this.plusNotice||this.schema.some((f:PresetField):boolean=>f.kind==='drawer'&&f.optional===true)){
        LifeLine({label:this.more?'收起更多选项':'更多选项',standalone:true,controlId:'plus-engine-more',action:()=>{this.more=!this.more;}})
        if(this.more){
          ForEach(this.schema.filter((f:PresetField):boolean=>f.kind==='drawer'&&f.optional===true),(field:PresetField)=>{this.inputField(field)},(field:PresetField):string=>field.key)
          if(this.plusNotice)LifeHint({label:this.plusNotice})
        }
      }
      if(sceneNativeScene(this.sourceSceneId)?.kind==='system')LifeHint({label:this.message})
      else if(this.plusId!=='MY-privatehabit')PlusSetupRoute({journal:this.journal,roomId:this.roomId,tool:this.sceneTool,expanded:$roomExpanded,choose:(room:string)=>this.changePlusRoom(room)})
      if(this.feedback)LifeHint({label:this.feedback})
      LifeAction({label:this.buttonLabel,primary:true,inactive:!this.slotsReady(),controlId:'engine-preset-confirm',action:()=>this.commit()})
      Row({space:8}){
        if(sceneNativeScene(this.sourceSceneId)?.kind!=='system')LifeAction({label:'保存草稿',controlId:'plus-save-draft',action:()=>this.plusSave()})
        LifeAction({label:'放弃',action:()=>{this.discardConfirm=true;}})
      }
    }
  }
  @Builder quickRecordForm(){
    ForEach(this.schema,(field:PresetField)=>{
      if(this.isStockRecord()&&field.key==='grams'){
        Row({space:8}){
          Text(this.stockLabel()).fontSize(designSize(this.prefs.size).body).fontColor(designTone(this.prefs.tone).ink)
          TextInput({text:this.draft['grams']??'',placeholder:'数量'}).id('engine-preset-field-grams')
            .accessibilityText(this.stockLabel()+'，单位'+this.stockUnit).type(InputType.NUMBER_DECIMAL).maxLength(15)
            .layoutWeight(1).onChange((value:string)=>this.setField('grams',value))
          Text(this.stockUnit).fontSize(designSize(this.prefs.size).body).fontColor(designTone(this.prefs.tone).muted)
            .constraintSize({maxWidth:96})
        }.width('100%')
      }else if(this.actionId==='moodRecord'&&field.key==='memo'){
        PresetValueRow({label:'补一句',value:this.draft['memo']?'已填写':'选填',expanded:this.memoExpanded,
          controlId:'preset-mood-memo',change:()=>{this.memoExpanded=!this.memoExpanded;}})
        if(this.memoExpanded)TextArea({text:this.draft['memo']??'',placeholder:'想记点什么？'}).id('preset-mood-note')
          .width('100%').height(104).maxLength(2000).onChange((value:string)=>this.setField('memo',value))
      }else if(this.canCollapseDate(field))this.recordedTime(field)
      else this.inputField(field)
    },(field:PresetField):string=>field.key)
    LifeFormError({message:this.feedback})
    Row({space:9}){
      LifeAction({label:'取消',action:this.cancel})
      LifeAction({label:this.quickLabel(),primary:true,inactive:!this.quickReady(),controlId:'engine-preset-confirm',action:()=>this.commit()}).layoutWeight(1)
    }.width('100%')
  }
  @Builder cleaningForm(){
    Text('勾选这次清洁过的地方').fontSize(designSize(this.prefs.size).label).fontColor(designTone(this.prefs.tone).muted)
    ForEach(this.schema.filter((f:PresetField):boolean=>f.key==='zones'),(field:PresetField)=>{this.choices(field)},(field:PresetField):string=>field.key)
    PresetValueRow({label:'完成者和时间',value:(this.draft['person']==='helper'?'家人／朋友':'我')+' · '+this.shortTime('at'),
      expanded:this.cleaningMeta,controlId:'cleaning-record-details',change:()=>{this.cleaningMeta=!this.cleaningMeta;}})
    if(this.cleaningMeta){
      ForEach(this.schema.filter((f:PresetField):boolean=>f.key==='person'),(field:PresetField)=>{this.choices(field)},(field:PresetField):string=>field.key)
      this.dateControls('at',false)
      if(this.draft['at']!=='now')LifeAction({label:'恢复为刚刚',action:()=>this.setField('at','now')})
    }
    LifeFormError({message:this.feedback})
    Row({space:9}){
      LifeAction({label:'取消',action:this.cancel})
      LifeAction({label:this.cleanCount()?'记录 '+String(this.cleanCount())+' 处':'记录清洁',primary:true,inactive:!this.cleanCount(),
        controlId:'engine-preset-confirm',action:()=>this.commit()}).layoutWeight(1)
    }.width('100%')
  }
  build(){
    Column({space:12}){
      if(this.actionTitle)Text(this.actionTitle).fontFamily('serif').fontSize(designSize(this.prefs.size).body+7)
        .fontColor(designTone(this.prefs.tone).ink).width('100%')
      if(this.actionId==='cleaningDone')this.cleaningForm()
      else if(this.isQuickRecord())this.quickRecordForm()
      else if(this.plusId)this.plusForm()
      else{
        ForEach(this.schema,(field:PresetField)=>{this.inputField(field)},(field:PresetField):string=>field.key)
        if(this.confirm)LifeHint({label:this.message})
        if(this.feedback)LifeHint({label:this.feedback})
        Row({space:8}){
          LifeAction({label:this.confirm&&this.actionId?'返回修改':'取消',action:()=>{if(this.confirm&&this.actionId)this.confirm=false;else this.cancel();}})
          LifeAction({label:this.confirm?'确认保存':this.buttonLabel,primary:true,inactive:!this.slotsReady(),controlId:'engine-preset-confirm',action:()=>this.commit()})
        }
      }
    }.width('100%').alignItems(HorizontalAlign.Start).padding(this.actionId?14:0)
  }
}

@Component
export struct EnginePresetSetup {
  @Prop sourceSceneId:string='';
  @Prop presetId:string=''; @Prop roomId:string=''; @Prop roomTitle:string='';
  @Prop journal:LifeBook=freshBook(); @Prop engine:EngineState=emptyLifeEngine();
  @Prop notifyStatus:PresetNotifyStatus='checking';
  @Prop plusMode:boolean=false;
  @Prop initialDraft:PlusLocalDraft|undefined=undefined;
  @State private destination:string='';
  @State private draftTitle:string='';
  plusSaved:PlusSetupSaved=()=>{};
  saveDraft:PlusSaveDraft=()=>false;
  hasSceneInstances:(sceneId:string,room:string)=>boolean=()=>false;
  viewSceneInstances:(sceneId:string,room:string)=>void=()=>{};
  private installId:string=key();
  dispatch:LifeDispatch=unavailableLife;
  back:()=>void=()=>{};
  open:LifeOpen=()=>{};
  aboutToAppear():void{
    this.draftTitle=this.initialDraft?.title??sceneNativeScene(this.sourceSceneId)?.name??enginePreset(this.presetId)?.title??'';
    const preferred=sceneNativeScene(this.sourceSceneId)?.kind==='system'?this.roomId:this.initialDraft?.roomId??this.roomId;
    this.destination=canConnectRoom(this.journal,preferred)?preferred:'';
  }
  private destinationName():string {return this.journal.rooms.find((r:LifeRoom):boolean=>r.id===this.destination)?.title??this.roomTitle;}
  private persistFields=(fields:Record<string,string>|undefined):boolean=>{
    if(fields&&!canConnectRoom(this.journal,this.destination))return false;
    return this.saveDraft(fields?{roomId:this.destination,title:this.draftTitle,fields}:undefined);
  };
  private submit=(fields:Record<string,string>):LifeReply=>{
    if(!this.draftTitle.trim())return {code:'INVALID_ARGUMENT'};
    return this.dispatch({op:'install_engine_preset',enginePreset:{id:this.installId,presetId:this.presetId,sourceSceneId:this.sourceSceneId||undefined,roomId:this.plusMode?this.destination:this.roomId,
      title:this.draftTitle.trim(),fields:fields,utcOffsetMinutes:-new Date(this.presetId==='MY-gameevent'&&fields.end?Number(fields.end):Date.now()).getTimezoneOffset()}});
  };
  private setupTool():boolean {return sceneNativeScene(this.sourceSceneId)?.tool??plusEngineTool(this.presetId);}
  private setupMessage():string {
    if(sceneNativeScene(this.sourceSceneId)?.kind==='system')return '本机维护 · 只查看「'+this.destinationName()+'」的实例。';
    if(this.presetId==='MY-privatehabit')return '仅在本机「我的生活」查看，不发到聊天。';
    if(this.presetId==='LS-039')return '只在启用定期提醒时向「'+this.destinationName()+'」发送邀请，不发送正文。';
    return this.setupTool()?'在「'+this.destinationName()+'」保存并使用':'当前聊天：「'+this.destinationName()+'」';
  }
  @Builder plusConfig(preset:EnginePreset){
    PlusSetupHero({heading:sceneNativeScene(this.sourceSceneId)?.name??preset.title,note:preset.summary,presetId:preset.id,glyph:preset.icon})
    if(this.sourceSceneId&&this.hasSceneInstances(this.sourceSceneId,this.destination))LifeAction({label:'查看已配置的事项',controlId:'scene-view-existing',
      action:()=>this.viewSceneInstances(this.sourceSceneId,this.destination)})
    TextInput({text:this.draftTitle,placeholder:'为这次安排起个名字'}).id('plus-engine-title').maxLength(100).onChange((text:string)=>{this.draftTitle=text;})
    if(preset.id==='LS-376')LifeAction({label:'查看或登记原物品',action:()=>this.open('inspectionHome',this.destination)})
    EnginePresetForm({schema:preset.setup,journal:this.journal,engine:this.engine,roomId:this.destination,plusId:preset.id,mechanismId:preset.id,sourceSceneId:this.sourceSceneId,sceneTool:this.setupTool(),plusTitle:this.draftTitle,
      initialFields:this.initialDraft?.fields,storeFields:this.persistFields,chooseRoom:(room:string)=>{this.destination=room;},
      plusNotice:sceneNativeMaintenance(preset.id)||this.setupTool()&&preset.id!=='LS-166'&&preset.id!=='LS-039'?'':presetNotifyMessage(this.notifyStatus),
      message:this.setupMessage(),
      buttonLabel:this.setupTool()?'保存并使用':'交给你了',submit:this.submit,cancel:this.back,
      saved:(reply:LifeReply)=>{
        if(sceneNativeMaintenance(preset.id))this.open('presetEngine',reply.entityId??this.installId);
        else this.plusSaved('presetEngine',reply.entityId??this.installId,this.destination,this.draftTitle.trim(),this.setupTool());
      }})
  }
  @Builder config(preset:EnginePreset){
    LifeHint({label:preset.summary})
    LifeHint({label:'当前聊天：'+this.roomTitle})
    TextInput({text:this.draftTitle,placeholder:'名称'}).id('engine-preset-title').maxLength(100).onChange((text:string)=>{this.draftTitle=text;})
    if(preset.id!=='LS-128'&&preset.id!=='LS-034'&&preset.id!=='LS-136'&&preset.id!=='LS-249')LifeHint({label:presetNotifyMessage(this.notifyStatus)})
    if(preset.id==='LS-376')LifeAction({label:'查看或登记原物品',action:()=>this.open('inspectionHome',this.roomId)})
    EnginePresetForm({schema:preset.setup,journal:this.journal,engine:this.engine,roomId:this.roomId,message:'确认在「'+this.roomTitle+'」启用这项预设。',
      submit:this.submit,cancel:this.back,saved:(reply:LifeReply)=>this.open('presetEngine',reply.entityId??this.installId)})
  }
  build(){Column({space:10}){
    if(enginePreset(this.presetId)&&this.plusMode)this.plusConfig(enginePreset(this.presetId)!)
    else if(enginePreset(this.presetId))this.config(enginePreset(this.presetId)!)
    else LifeHint({label:'此预设不可用。'})
  }.width('100%').alignItems(HorizontalAlign.Start)}
}

interface EnginePresetDetailCopy { data:EnginePresetView }
interface PresetButtonsCopy { actions:PresetAction[] }

@Component
export struct EnginePresetDetail {
  @Prop delegations:DelegationState=emptyDelegations();
  @Prop reminders:DelegationState=emptyDelegations();
  @Prop instanceId:string=''; @Prop journal:LifeBook=freshBook(); @Prop engine:EngineState=emptyLifeEngine();
  @StorageProp('lifeDesignPrefs') private prefs:LifeDesignPreferences=defaultDesignPreferences();
  @State private queryText:string='';
  @State private perDay:boolean=true;
  @State private selectedId:string='';
  @State private currentAction:PresetAction={id:'',label:'',fields:[]};
  @State private feedback:string='';
  private editRevision:number=-1;
  private beforeEdit:number=0;
  readOffset:()=>number=()=>0;
  scrollTo:(y:number)=>void=()=>{};
  registerBack:(handler:()=>boolean)=>void=()=>{};
  aboutToAppear():void{this.registerBack(()=>{if(!this.selectedId)return false;this.closeForm();return true;});}
  aboutToDisappear():void{this.registerBack(()=>false);}
  dispatch:LifeDispatch=unavailableLife;
  open:LifeOpen=()=>{};
  private instance():EnginePresetInstance|undefined {return this.engine.presets?.find((p:EnginePresetInstance):boolean=>p.id===this.instanceId);}
  private view():EnginePresetView|undefined{return enginePresetView(this.journal,this.engine,this.instanceId,Date.now(),this.dispatch,this.perDay,this.reminders);}
  private choose(action:PresetAction):void {
    this.beforeEdit=this.readOffset();this.currentAction=action;this.selectedId=action.id+':'+(action.targetId??'');
    this.editRevision=this.instance()?.revision??-1;this.feedback='';this.scrollTo(0);
  }
  private submit=(fields:Record<string,string>):LifeReply=>this.dispatch({op:'act_on_engine_preset',enginePreset:{id:this.instanceId,
    revision:this.editRevision,action:this.currentAction.id,target:this.currentAction.targetId,fields:fields,
    utcOffsetMinutes:this.currentAction.id==='gameDue'&&fields.end?-new Date(Number(fields.end)).getTimezoneOffset():undefined}});
  private closeForm=():void=>{this.selectedId='';this.scrollTo(this.beforeEdit);};
  private saved=():void=>{
    const label=this.currentAction.id==='cleaningDone'?'已记录这次清洁':'已保存';
    this.closeForm();this.getUIContext().getPromptAction().showToast({message:label});
  };
  private start(drawer:string,title:string):void{
    const roomId=this.instance()?.roomId??'';
    if(this.journal.clock){this.feedback='已有进行中的计时，请先在此刻处理。';this.open('now',roomId);return;}
    const reply=this.dispatch({op:'start_session',roomId:roomId,drawerId:drawer,title:title.slice(0,80)});
    if(reply.code==='OK')this.open('now',roomId);else this.feedback=explain(reply);
  }
  @Builder actionButtons($$:PresetButtonsCopy){
    ForEach($$.actions,(entry:PresetAction)=>{
      LifeAction({label:entry.label,controlId:'engine-preset-action-'+entry.id,action:()=>this.choose(entry)})
    },(entry:PresetAction):string=>entry.id+':'+(entry.targetId??'')+':'+entry.label+':'+JSON.stringify(entry.fields))
  }
  private matches(r:PresetViewRow):boolean {return (r.label+' '+r.detail).toLowerCase().includes(this.queryText.trim().toLowerCase());}
  private showsDevicePermission():boolean {return this.instance()?.presetId==='scene-LS-429';}
  @Builder details($$:EnginePresetDetailCopy){
    if(this.instance()?.sourceSceneId)LifeHint({label:'来源场景：'+(sceneNativeScene(this.instance()?.sourceSceneId??'')?.name??'')})
    LifeHint({label:$$.data.status})
    if(this.showsDevicePermission())SceneNativeNotificationPermission({instanceId:this.instanceId})
    else if($$.data.headline){
      Column({space:10}){
        Text($$.data.headline).fontFamily('serif').fontSize(designSize(this.prefs.size).body+13).fontColor(designTone(this.prefs.tone).ink).width('100%')
        if($$.data.progress!==undefined){
          Row(){Row().width(String($$.data.progress)+'%').height(5).backgroundColor(designTone(this.prefs.tone).action).borderRadius(5)}
            .height(5).width('100%').backgroundColor(designTone(this.prefs.tone).soft).borderRadius(5)
        }
        if($$.data.tiles?.length){Row({space:10}){
          ForEach($$.data.tiles,(tile:PlusViewTile)=>{
            Column({space:4}){
              LifeHint({label:tile.label})
              Text(tile.detail).fontSize(designSize(this.prefs.size).body+4).fontColor(designTone(this.prefs.tone).action)
            }.layoutWeight(1).alignItems(HorizontalAlign.Start)
          },(tile:PlusViewTile):string=>tile.label+tile.detail)
        }.width('100%')}
      }.width('100%').padding(15).alignItems(HorizontalAlign.Start).borderRadius(18).backgroundColor(designTone(this.prefs.tone).surface)
    }
    ForEach(this.showsDevicePermission()?$$.data.lines.filter((line:string):boolean=>!line.startsWith('手帐通知偏好：')):$$.data.lines,(line:string)=>{LifeHint({label:line})},(line:string,index:number):string=>String(index)+':'+line)
    if(this.instance()?.presetId==='LS-034')LifeAction({label:this.perDay?'改为逐条统计':'改为同日末次',action:()=>{this.perDay=!this.perDay;}})
    if($$.data.drawerId)LifeAction({label:'开始计时',primary:true,controlId:'engine-preset-start-timer',action:()=>this.start($$.data.drawerId??'',$$.data.title)})
    this.actionButtons({actions:$$.data.actions})
    if($$.data.hasSearch)TextInput({text:this.queryText,placeholder:'找物品名称或存放位置'}).id('plus-storage-search').width('100%')
      .maxLength(60).onChange((v:string)=>{this.queryText=v;})
    if($$.data.rows.length){
      LifePanel({heading:$$.data.hasSearch?'物品与位置':'相关记录'}){
        Column({space:12}){
          if($$.data.hasSearch&&this.queryText.trim().length>0&&!$$.data.rows.some((r:PresetViewRow):boolean=>this.matches(r)))LifeHint({label:'没有匹配的物品。'})
          ForEach($$.data.rows.filter((r:PresetViewRow):boolean=>!$$.data.hasSearch||this.matches(r)),(row:PresetViewRow)=>{
            Column({space:4}){
              LifeHint({label:row.label+' · '+row.detail})
              if(row.page&&row.sourceId)LifeAction({label:'打开原件',action:()=>this.open(row.page??'',row.sourceId??'')})
              if(row.noteId)LifeAction({label:'打开原记录',action:()=>this.open('roomNote',row.noteId??'')})
              this.actionButtons({actions:row.actions})
            }.width('100%').alignItems(HorizontalAlign.Start)
          },(row:PresetViewRow):string=>row.id+':'+row.label+':'+row.detail+':'+JSON.stringify(row.actions))
        }.width('100%').alignItems(HorizontalAlign.Start)
      }
    }
  }
  build(){
    Column({space:10}){
      if(this.selectedId){
        LifePanel(){
          EnginePresetForm({schema:this.currentAction.fields,actionId:this.currentAction.id,actionTitle:this.currentAction.label,
            mechanismId:this.instance()?.presetId??'',presetScope:this.instanceId,journal:this.journal,engine:this.engine,roomId:this.instance()?.roomId??'',
            stockUnit:this.instance()?.localContext?.stockUnit??'克',sealedStock:this.instance()?.localContext?.stockScope==='sealed',
            message:'确认「'+this.currentAction.label+'」。',buttonLabel:'下一步',submit:this.submit,cancel:this.closeForm,saved:this.saved})
        }
      }else if(this.view())this.details({data:this.view()!})
      else LifeHint({label:'这项预设已不可用。'})
      if(this.feedback)LifeHint({label:this.feedback})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
