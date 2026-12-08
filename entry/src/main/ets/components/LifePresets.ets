import { sceneNativeMaintenance, sceneNativeScene } from './SceneNativeData';
import { EnginePresetInstance, EngineState } from '../model/LifeEngineTypes';
import { emptyLifeEngine } from '../model/LifeEngine';
import { LifeBook, freshBook } from '../model/Journal';
import { enginePresetTitle, presetRoomRows } from '../model/EnginePresetView';
import { DelegationOccurrence, DelegationRule, DelegationState } from '../model/DelegationTypes';
import { LifeCommand, LifeDispatch, LifeReply, unavailableLife } from '../model/LifeContracts';
import { LifePreset, LifePresetInput, lifePreset, presetMinor } from '../model/LifePresets';
import { PresetNotifyStatus, presetNotifyMessage } from '../model/PresetNotifications';
import { LifeOpen, dateKey, key } from '../model/Journal';
import { LifeDesignPreferences, defaultDesignPreferences, designTone, designSize } from '../model/DesignPreferences';
import { LifeAction, LifeHint, LifeLine, LifePanel } from './Paper';

function emptyPresetState():DelegationState { return {version:1,rules:[],occurrences:[],deliveries:[]}; }
function reminderTime(at:number, offset?:number):string {
  const local=new Date(at+(offset??0)*60000);
  if(offset===undefined)return dateKey(at)+' '+String(local.getHours()).padStart(2,'0')+':'+String(local.getMinutes()).padStart(2,'0');
  const iso=local.toISOString();
  return iso.slice(0,10)+' '+iso.slice(11,16);
}
function firstReminderTime():number {
  const now=new Date();
  return new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,20,0).getTime();
}
function problem(reply:LifeReply):string {
  if(reply.code==='STORAGE_ERROR')return '没能保存，已填写的内容还在。';
  if(reply.code==='NOT_FOUND')return '这条提醒或它的收件聊天已不可用。';
  if(reply.code==='CONFLICT')return '提醒状态刚刚更新，请检查后再操作。';
  return '请检查填写的时间或金额。';
}
function reminderStatus(o:DelegationOccurrence):string {
  if(o.status==='completed')return '已完成';
  if(o.status==='closed')return o.response==='declined'?'退款被拒 · 已停止':'已停止';
  if(o.status==='superseded')return '已撤回';
  if(o.notice==='closed')return '停止主动跟进 · 可手动记录';
  if(o.notice==='expired')return '错过提醒 · 仍可处理';
  if(o.notice==='sent')return '已发到聊天 · 待处理';
  return '待提醒';
}

@Component
export struct LifeReminderHome {
  @Prop roomId:string=''; @Prop roomTitle:string='';
  @Prop reminders:DelegationState=emptyPresetState();
  @Prop journal:LifeBook=freshBook();
  @Prop engine:EngineState=emptyLifeEngine();
  @State private showingHistory:boolean=false;
  @Prop notifyStatus:PresetNotifyStatus='checking';
  @Prop testFeedback:string='';
  notifySettings:()=>void=()=>{};
  testNotification:()=>void=()=>{};
  open:LifeOpen=()=>{};
  private engineItems():EnginePresetInstance[] {return presetRoomRows(this.journal,this.engine,this.roomId,this.showingHistory,Date.now()).filter((r:EnginePresetInstance):boolean=>!sceneNativeMaintenance(r.presetId));}
  private roomRules():DelegationRule[] {
    return this.reminders.rules.filter((r:DelegationRule):boolean=>r.presetId!==undefined&&(r.roomId??r.definition.roomId)===this.roomId);
  }
  private items():DelegationOccurrence[] {
    const rules=this.roomRules();
    return this.reminders.occurrences.filter((o:DelegationOccurrence):boolean=>rules.some((r:DelegationRule):boolean=>r.id===o.ruleId)&&
      (this.showingHistory?o.status!=='open':o.status==='open')).sort((a:DelegationOccurrence,b:DelegationOccurrence):number=>
      this.showingHistory?(b.completion?.occurredAt??b.deliveryAt)-(a.completion?.occurredAt??a.deliveryAt):a.deliveryAt-b.deliveryAt);
  }
  private summary(item:DelegationOccurrence):string {
    const d=this.reminders.rules.find((r:DelegationRule):boolean=>r.id===item.ruleId)?.definition;
    const when=item.completion?.occurredAt??(item.notice==='scheduled'?item.deliveryAt:item.dueAt??item.deliveryAt);
    return reminderStatus(item)+' · '+reminderTime(when,item.completion?undefined:d?.utcOffsetMinutes);
  }
  build(){
    Column({space:12}){
      LifeLine({label:'我的生活',detail:'认识生活、寻找帮助、继续配置',icon:'life',action:()=>this.open('myLife',this.roomId)})
      LifeLine({label:'从预设中选择',detail:'在「'+this.roomTitle+'」收到并处理提醒',icon:'bell',controlId:'life-preset-library-open',action:()=>this.open('presetLibrary',this.roomId)})
      LifeLine({label:'逐项核实',detail:'自定义规则 · 确认结果记回原对象',icon:'list',controlId:'life-inspection-open',action:()=>this.open('inspectionHome',this.roomId)})
      LifePanel({heading:'系统通知'}){
        Column({space:4}){
          LifeHint({label:presetNotifyMessage(this.notifyStatus)})
          if(this.notifyStatus==='blocked'||this.notifyStatus==='limited'||this.notifyStatus==='failed')LifeAction({label:this.notifyStatus==='blocked'?'开启系统通知':'重新预约',controlId:'life-preset-enable-notifications',action:this.notifySettings})
          if(this.notifyStatus==='ready'||this.notifyStatus==='unverified'||this.notifyStatus==='restricted')LifeAction({label:this.notifyStatus==='restricted'?'重新测试息屏通知':'测试息屏通知',controlId:'life-preset-test-notifications',action:this.testNotification})
          if(this.testFeedback)LifeHint({label:this.testFeedback})
        }.width('100%').padding({bottom:8,left:10,right:10}).alignItems(HorizontalAlign.Start)
      }
      Row({space:8}) {
        LifeAction({label:'待处理',primary:!this.showingHistory,action:()=>{this.showingHistory=false;}})
        LifeAction({label:'历史',primary:this.showingHistory,action:()=>{this.showingHistory=true;}})
      }
      if(this.engineItems().length){
        LifePanel({heading:this.showingHistory?'已结束的生活预设':'生活预设'}){
          Column(){
            ForEach(this.engineItems(),(item:EnginePresetInstance)=>{
              LifeLine({label:enginePresetTitle(this.engine,item),detail:lifePreset(item.presetId)?.title??'生活预设',icon:lifePreset(item.presetId)?.icon??'bell',
                controlId:'life-engine-preset-'+item.id,action:()=>this.open('presetEngine',item.id)})
            },(item:EnginePresetInstance):string=>item.id+':'+String(item.revision))
          }.width('100%')
        }
      }
      if(this.items().length) {
        LifePanel({heading:this.showingHistory?'处理历史':'当前提醒'}){
          Column(){
            ForEach(this.items(),(item:DelegationOccurrence)=>{
              LifeLine({label:this.reminders.rules.find((rule:DelegationRule):boolean=>rule.id===item.ruleId)?.definition.title??'提醒',detail:this.summary(item),icon:'bell',
                controlId:'life-preset-case-'+item.id,action:()=>this.open('presetCase',item.id)})
            },(item:DelegationOccurrence):string=>item.id+':'+String(item.revision))
          }.width('100%')
        }
      } else if(!this.engineItems().length){ LifeHint({label:this.showingHistory?'还没有处理历史。':'当前聊天还没有待处理的预设提醒。'}) }
      if(!this.showingHistory){
        ForEach(this.roomRules().filter((r:DelegationRule):boolean=>r.definition.kind==='monthly'&&r.archivedAt===undefined),(monthly:DelegationRule)=>{
          LifeLine({label:monthly.definition.title,detail:'每月还款计划 · 查看或停止未来期次',icon:'note',standalone:true,controlId:'life-preset-rule-'+monthly.id,action:()=>this.open('presetRule',monthly.id)})
        },(monthly:DelegationRule):string=>monthly.id+':'+String(monthly.revision??0))
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}

@Component
export struct LifePresetSetup {
  @Prop sourceSceneId:string='';
  @Prop presetId:string=''; @Prop roomId:string=''; @Prop roomTitle:string='';
  @Prop notifyStatus:PresetNotifyStatus='checking';
  @StorageProp('lifeDesignPrefs') designPrefs:LifeDesignPreferences=defaultDesignPreferences();
  @State private draftTitle:string=''; @State private dueAt:number=firstReminderTime();
  @State private intervalText:string=''; @State private expectedText:string=''; @State private monthText:string='';
  @State private advanceNotice:boolean=true; @State private confirming:boolean=false; @State private feedback:string='';
  dispatch:LifeDispatch=unavailableLife; saved:()=>void=()=>{};
  aboutToAppear():void {
    const p=lifePreset(this.presetId);
    this.draftTitle=sceneNativeScene(this.sourceSceneId)?.name??p?.title??'';
    this.intervalText=p?.intervalDays===undefined?'':String(p.intervalDays);
    this.monthText=String(new Date(this.dueAt).getDate());
  }
  private dirty():void {this.confirming=false;this.feedback='';}
  private pickDay():void {
    this.getUIContext().showDatePickerDialog({start:new Date(),selected:new Date(this.dueAt),onDateAccept:(date:Date)=>{
      const before=new Date(this.dueAt);
      this.dueAt=new Date(date.getFullYear(),date.getMonth(),date.getDate(),before.getHours(),before.getMinutes()).getTime();
      this.monthText=String(date.getDate());this.dirty();
    }});
  }
  private pickTime():void {
    this.getUIContext().showTimePickerDialog({selected:new Date(this.dueAt),useMilitaryTime:true,onAccept:(parts:TimePickerResult)=>{
      const before=new Date(this.dueAt);
      this.dueAt=new Date(before.getFullYear(),before.getMonth(),before.getDate(),parts.hour,parts.minute).getTime();this.dirty();
    }});
  }
  private config():LifePresetInput|undefined {
    const p=lifePreset(this.presetId), title=this.draftTitle.trim();
    if(!p||!title){this.feedback='请填写提醒名称。';return undefined;}
    if(!Number.isFinite(this.dueAt)||this.dueAt<=Date.now()){this.feedback='请选择未来的提醒时间。';return undefined;}
    const input:LifePresetInput={id:p.id,version:1,roomId:this.roomId,title:title,dueAt:this.dueAt};
    if(this.sourceSceneId)input.sourceSceneId=this.sourceSceneId;
    if(p.intervalDays!==undefined){
      const interval=Number(this.intervalText);
      if(!/^\d{1,4}$/.test(this.intervalText)||interval<1||interval>3650){this.feedback='间隔请填 1–3650 天。';return undefined;}
      input.intervalDays=interval;
    }
    if(p.kind==='monthly'){
      const monthDay=Number(this.monthText), date=new Date(this.dueAt);
      const last=new Date(date.getFullYear(),date.getMonth()+1,0).getDate();
      if(!/^\d{1,2}$/.test(this.monthText)||monthDay<1||monthDay>31||date.getDate()!==Math.min(monthDay,last)){
        this.feedback='每月还款日须与首期日期一致；短月按最后一天。';return undefined;
      }
      input.monthDay=monthDay;input.utcOffsetMinutes=-date.getTimezoneOffset();input.advanceNotice=this.advanceNotice;
    }
    if(p.kind==='follow_up'&&this.expectedText.trim()){
      const minor=presetMinor(this.expectedText);
      if(minor===undefined||minor<=0){this.feedback='预计退款请输入大于零的金额，最多两位小数。';return undefined;}
      input.expectedMinor=minor;
    }
    return input;
  }
  private submit():void {
    const input=this.config();if(!input){this.confirming=false;return;}
    if(!this.confirming){this.confirming=true;this.feedback='';return;}
    const reply=this.dispatch({op:'create_life_preset',preset:input});
    if(reply.code==='OK')this.saved();else{this.confirming=false;this.feedback=problem(reply);}
  }
  @Builder setup(p:LifePreset){
    Column({space:12}){
      LifeHint({label:p.summary})
      LifePanel({heading:'提醒设置'}){
        Column({space:10}){
          TextInput({text:this.draftTitle,placeholder:'提醒名称'}).id('life-preset-title').maxLength(110).onChange((text:string)=>{this.draftTitle=text;this.dirty();})
          Text(p.dateLabel).fontSize(designSize(this.designPrefs.size).body).fontColor(designTone(this.designPrefs.tone).ink)
          Row({space:8}){
            LifeAction({label:reminderTime(this.dueAt).slice(0,10),controlId:'life-preset-date',action:()=>this.pickDay()})
            LifeAction({label:reminderTime(this.dueAt).slice(11),controlId:'life-preset-time',action:()=>this.pickTime()})
          }
          if(p.intervalDays!==undefined){
            Text(p.kind==='after_completion'?'完成后间隔（天）':'未到账时隔几天再问').fontSize(designSize(this.designPrefs.size).body).fontColor(designTone(this.designPrefs.tone).ink)
            TextInput({text:this.intervalText,placeholder:'天数'}).id('life-preset-interval').type(InputType.Number).maxLength(4)
              .onChange((text:string)=>{this.intervalText=text;this.dirty();})
          }
          if(p.kind==='monthly'){
            Text('每月还款日（1–31；短月用当月最后一天）').fontSize(designSize(this.designPrefs.size).body).fontColor(designTone(this.designPrefs.tone).ink)
            TextInput({text:this.monthText,placeholder:'每月几号'}).id('life-preset-month-day').type(InputType.Number).maxLength(2)
              .onChange((text:string)=>{this.monthText=text;this.dirty();})
            LifeAction({label:this.advanceNotice?'提前 3 天和当天':'仅在还款当天',controlId:'life-preset-advance',action:()=>{this.advanceNotice=!this.advanceNotice;this.dirty();}})
          }
          if(p.kind==='follow_up')TextInput({text:this.expectedText,placeholder:'预计退款金额（元，选填）'}).id('life-preset-expected').type(InputType.NUMBER_DECIMAL).maxLength(14)
            .onChange((text:string)=>{this.expectedText=text;this.dirty();})
        }.width('100%').padding(12).alignItems(HorizontalAlign.Start)
      }
      if(this.confirming){
        LifeHint({label:'「'+this.draftTitle.trim()+'」将发到「'+this.roomTitle+'」。'+p.dateLabel+'：'+reminderTime(this.dueAt)+'。'+presetNotifyMessage(this.notifyStatus)})
        Row({space:8}){
          LifeAction({label:'继续编辑',action:()=>this.dirty()})
          LifeAction({label:'确认启用',controlId:'life-preset-confirm',primary:true,action:()=>this.submit()})
        }
      }else{LifeAction({label:'检查设置',controlId:'life-preset-review',primary:true,action:()=>this.submit()})}
      if(this.feedback)LifeHint({label:this.feedback})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  build(){
    Column(){
      if(lifePreset(this.presetId))this.setup(lifePreset(this.presetId)!)
      else LifeHint({label:'该预设暂不可用。'})
    }.width('100%')
  }
}

@Component
export struct LifePresetDetail {
  open:LifeOpen=()=>{};
  @Prop targetId:string=''; @Prop ruleOnly:boolean=false;
  @Prop reminders:DelegationState=emptyPresetState();
  @StorageProp('lifeDesignPrefs') designPrefs:LifeDesignPreferences=defaultDesignPreferences();
  @State private actionKey:string=''; @State private amountText:string=''; @State private feedback:string='';
  @State private happenedAt:number=0;
  dispatch:LifeDispatch=unavailableLife;
  private entryId:string='';
  private item():DelegationOccurrence|undefined {return this.reminders.occurrences.find((o:DelegationOccurrence):boolean=>o.id===this.targetId);}
  private rule():DelegationRule|undefined {
    const id=this.ruleOnly?this.targetId:this.item()?.ruleId;
    return this.reminders.rules.find((r:DelegationRule):boolean=>r.id===id&&r.presetId!==undefined);
  }
  private select(action:string):void {
    this.actionKey=action;this.amountText='';this.feedback='';this.happenedAt=0;this.entryId=key();
  }
  private finish(cmd:LifeCommand,message:string):void {
    const reply=this.dispatch(cmd);
    if(reply.code==='OK'){this.actionKey='';this.feedback=message;}
    else this.feedback=problem(reply);
  }
  private settle(o:DelegationOccurrence,r:DelegationRule):void {
    if(this.actionKey==='complete'){
      const cmd:LifeCommand={op:'complete_delegation',targetId:o.id,delegationRevision:o.revision,occurredAt:this.happenedAt||Date.now()};
      if(this.happenedAt>Date.now()){this.feedback='实际更换时间不能在未来。';return;}
      if(r.definition.kind==='follow_up'&&(this.amountText.trim()||r.definition.expectedMinor!==undefined||o.payments?.length)){
        const minor=presetMinor(this.amountText),partial=this.paid(o);
        if(minor===undefined||minor<=0||minor<partial){this.feedback='请填实际到账总额；不得小于已记录的部分到账。';return;}
        cmd.amountMinor=minor;
      }
      this.finish(cmd,'已确认。');return;
    }
    const minor=presetMinor(this.amountText), bill=this.actionKey==='bill';
    if(minor===undefined||(!bill&&minor===0)){this.feedback='请输入有效金额，最多两位小数。';return;}
    const cmd:LifeCommand={op:'record_delegation_amount',targetId:o.id,delegationRevision:o.revision,amountMinor:minor};
    if(!bill){cmd.delegationEntryId=this.entryId;cmd.occurredAt=Date.now();}
    this.finish(cmd,bill?'本期账单已保存。':'已记下这笔金额，提醒状态未改变。');
  }
  private paid(o:DelegationOccurrence):number {return (o.payments??[]).reduce((sum:number,p):number=>sum+p.amountMinor,0);}
  private money(minor:number):string {return '¥'+(minor/100).toFixed(2);}
  private selectCompletionDay():void {
    this.getUIContext().showDatePickerDialog({end:new Date(),selected:new Date(this.happenedAt||Date.now()),onDateAccept:(date:Date)=>{
      const now=new Date();this.happenedAt=new Date(date.getFullYear(),date.getMonth(),date.getDate(),now.getHours(),now.getMinutes()).getTime();
    }});
  }
  private selectCompletionTime():void {
    this.getUIContext().showTimePickerDialog({selected:new Date(this.happenedAt||Date.now()),useMilitaryTime:true,onAccept:(parts:TimePickerResult)=>{
      const before=new Date(this.happenedAt||Date.now());
      this.happenedAt=new Date(before.getFullYear(),before.getMonth(),before.getDate(),parts.hour,parts.minute).getTime();
    }});
  }
  @Builder manage(r:DelegationRule){
    Column({space:8}){
      if(r.archivedAt===undefined){
        if(this.actionKey==='archive'){
          LifeHint({label:r.definition.kind==='monthly'?'停止创建未来账期，已生成的账期和记录保留。':r.presetId==='LS-095'?'不再主动催问。账款仍可在这里手动记到账，不会当作已经到账。':'停止后续提醒，已收到的消息和已经完成的记录保留。'})
          Row({space:8}){
            LifeAction({label:'取消',action:()=>this.select('')})
            LifeAction({label:'确认停止',controlId:'life-preset-stop-confirm',primary:true,action:()=>this.finish({
              op:r.definition.kind==='monthly'?'archive_monthly_delegation':'cancel_delegation_rule',targetId:r.id,delegationRevision:r.revision??0
            },'已停止。')})
          }
        }else{LifeAction({label:r.definition.kind==='monthly'?'停止未来账期':r.presetId==='LS-095'?'结束主动跟进':'停止这项提醒',controlId:'life-preset-stop',action:()=>this.select('archive')})}
      }else{LifeHint({label:r.presetId==='LS-095'?'主动跟进已结束，仍可手动记录到账。':'已停止创建后续提醒。'})}
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  @Builder actions(o:DelegationOccurrence,r:DelegationRule){
    Column({space:8}){
      if(this.actionKey&&this.actionKey!=='archive'){
        if(this.actionKey==='complete'){
          LifeHint({label:r.definition.kind==='monthly'?'仅标记此期已还清，不会付款。':r.definition.kind==='follow_up'?'确认退款已经到账，停止后续跟进。':'请确认这件事确实已经完成。'})
          if(r.definition.kind==='after_completion'){
            Row({space:8}){
              LifeAction({label:this.happenedAt?reminderTime(this.happenedAt).slice(0,10):'今天',action:()=>this.selectCompletionDay()})
              LifeAction({label:this.happenedAt?reminderTime(this.happenedAt).slice(11):'现在',action:()=>this.selectCompletionTime()})
            }
          }
        }
        if(this.actionKey!=='complete'||r.definition.kind==='follow_up')TextInput({text:this.amountText,placeholder:this.actionKey==='bill'?'本期账单金额（元）':this.actionKey==='complete'?'实际到账总额（元）':'这次金额（元）'})
          .id('life-preset-case-amount').type(InputType.NUMBER_DECIMAL).maxLength(14).onChange((text:string)=>{this.amountText=text;})
        Row({space:8}){
          LifeAction({label:'取消',action:()=>this.select('')})
          LifeAction({label:'确认记录',controlId:'life-preset-case-confirm',primary:true,action:()=>this.settle(o,r)})
        }
      }else if(!this.actionKey){
        if(r.definition.kind==='monthly'){
          LifeAction({label:'填写本期账单',controlId:'life-preset-bill',action:()=>this.select('bill')})
          LifeAction({label:'记一笔已还',controlId:'life-preset-payment',action:()=>this.select('payment')})
        }else if(r.definition.kind==='follow_up'){
          LifeAction({label:'记一笔部分到账',controlId:'life-preset-refund-partial',action:()=>this.select('payment')})
          if(o.notice==='sent')LifeAction({label:'还没到账，下次再问',controlId:'life-preset-refund-wait',action:()=>this.finish({op:'respond_delegation',targetId:o.id,delegationRevision:o.revision,delegationResponse:'unknown'},'已安排下次跟进。')})
          LifeAction({label:'退款被拒，停止跟进',controlId:'life-preset-refund-declined',action:()=>this.finish({op:'respond_delegation',targetId:o.id,delegationRevision:o.revision,delegationResponse:'declined'},'已停止，不记作到账。')})
        }
        LifeAction({label:r.definition.kind==='monthly'?'确认本期已还清':r.definition.kind==='follow_up'?'确认退款到账':r.definition.kind==='after_completion'?'确认已经更换':'确认已完成',
          controlId:'life-preset-case-complete',primary:true,action:()=>this.select('complete')})
        if(o.notice==='sent')LifeAction({label:'30 分钟后再提醒',controlId:'life-preset-snooze',action:()=>this.finish({op:'snooze_delegation',targetId:o.id,delegationRevision:o.revision,deliveryAt:Date.now()+1800000},'已延后提醒，原期限不变。')})
      }
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  @Builder occurrence(o:DelegationOccurrence,r:DelegationRule){
    Column({space:8}){
      LifeHint({label:reminderStatus(o)+' · '+reminderTime(o.dueAt??o.deliveryAt,r.definition.utcOffsetMinutes)})
      if(o.notice==='scheduled'&&o.deliveryAt!==o.dueAt)LifeHint({label:'下次提醒：'+reminderTime(o.deliveryAt,r.definition.utcOffsetMinutes)})
      if(o.completion)LifeHint({label:'完成时间：'+reminderTime(o.completion.occurredAt)})
      if(r.definition.kind==='monthly')LifeHint({label:'本期账单：'+(o.amountMinor===undefined?'未填写':this.money(o.amountMinor))+
        ' · 已记录还款：'+(o.payments?.length?this.money(this.paid(o)):'未记录')})
      if(r.definition.kind==='follow_up')LifeHint({label:'预计：'+(r.definition.expectedMinor===undefined?'未填写':this.money(r.definition.expectedMinor))+
        ' · 实际：'+(o.completion?.actualMinor!==undefined?this.money(o.completion.actualMinor):o.payments?.length?this.money(this.paid(o))+'（部分）':'未记录')})
      if(o.status==='open')this.actions(o,r)
      if(r.definition.kind!=='monthly'&&o.status==='open'&&(!this.actionKey||this.actionKey==='archive'))this.manage(r)
      if(o.status==='completed'&&r.definition.kind==='after_completion'&&r.archivedAt===undefined)LifeAction({label:'撤回这次确认',controlId:'life-preset-reopen',action:()=>this.finish({op:'reopen_delegation',targetId:o.id,delegationRevision:o.revision},'已撤回，后续提醒按已有记录重算。')})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
  private installments(active:boolean):DelegationOccurrence[]{
    return this.reminders.occurrences.filter((o:DelegationOccurrence):boolean=>o.ruleId===this.targetId&&(o.status==='open')===active)
      .sort((a:DelegationOccurrence,b:DelegationOccurrence):number=>(b.dueAt??0)-(a.dueAt??0));
  }
  @Builder installmentsRows(active:boolean){
    Text(active?'当前账期':'历史账期').width('100%').fontSize(designSize(this.designPrefs.size).body).fontColor(designTone(this.designPrefs.tone).ink)
    if(this.installments(active).length===0)LifeHint({label:active?'暂未生成待处理账期。':'还没有已结束的账期。'})
    ForEach(this.installments(active),(item:DelegationOccurrence)=>{
      LifeLine({label:reminderTime(item.dueAt??item.deliveryAt,this.rule()?.definition.utcOffsetMinutes).slice(0,10),
        detail:reminderStatus(item),icon:'note',action:()=>this.open('presetCase',item.id)})
    },(item:DelegationOccurrence):string=>item.id)
  }
  build(){
    Column({space:8}){
      if(this.rule()){
        if(this.rule()!.sourceSceneId)LifeHint({label:'来源场景：'+(sceneNativeScene(this.rule()!.sourceSceneId??'')?.name??'')})
        Text(this.rule()!.definition.title).fontColor(designTone(this.designPrefs.tone).ink).fontSize(designSize(this.designPrefs.size).body+4).fontWeight(FontWeight.Medium)
        if(this.ruleOnly){
          if(this.rule()!.definition.kind==='monthly'){
            this.installmentsRows(true)
            this.installmentsRows(false)
            Text('委托约定').fontSize(designSize(this.designPrefs.size).body).fontColor(designTone(this.designPrefs.tone).ink)
            LifeHint({label:(this.rule()!.definition.billDay?'每月参考出账 '+String(this.rule()!.definition.billDay)+' 日 · ':'')+
              '参考还款 '+String(this.rule()!.definition.monthDay)+' 日 · 短月取月末。还款日与账单金额以银行为准。'})
          }
          this.manage(this.rule()!)
        }else if(this.item())this.occurrence(this.item()!,this.rule()!)
      }else{LifeHint({label:'这项提醒已不可用。'})}
      if(this.feedback)LifeHint({label:this.feedback})
    }.width('100%').alignItems(HorizontalAlign.Start)
  }
}
