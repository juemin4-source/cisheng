import { reminderAgentManager } from '@kit.BackgroundTasksKit';
import { notificationManager } from '@kit.NotificationKit';
import { common } from '@kit.AbilityKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { DelegationState } from './DelegationTypes';
import { canConnectRoom } from './ChatDrawers';
import { EngineState } from './LifeEngineTypes';
import { isEngineAlarmEntry, resolveEngineAlarm } from './EnginePresetAlarms';
import { LifeBook } from './Journal';
import { PresetAlarm, PRESET_ALARM_TEST_ID, PRESET_ALARM_TEST_URI, isPresetAlarmId, parsePresetAlarmUri, projectPresetAlarms, resolvePresetAlarm } from './PresetAlarmPlan';

export type PresetNotifyStatus='checking'|'unverified'|'ready'|'blocked'|'restricted'|'limited'|'failed';
export const PRESET_NOTIFY_TEST_SECONDS=30;
const DAY=86400000;
const LOG_TAG='LifePresetAlarm';

export function presetNotifyMessage(status:PresetNotifyStatus):string {
  switch(status){
    case 'ready':return '到期由系统发通知，息屏时也不需要保留应用前台。';
    case 'unverified':return '通知已开启，但系统尚未接受过预约。可以先测试息屏通知。';
    case 'restricted':return '系统拒绝后台预约。目前仅能在打开《此生》时收提醒。';
    case 'blocked':return '系统通知未开启。目前仅能在打开《此生》时收提醒。';
    case 'limited':return '系统预约数量有限，未能预约全部提醒；打开《此生》会补查并继续预约。';
    case 'failed':return '系统提醒预约失败，站内提醒不受影响。可以重试预约。';
    default:return '正在检查系统通知状态…';
  }
}

// All calls use the platform's own reminder list, which survives app relaunch. There is no second
// copy of the business records and no foreground keep-alive. No private title or amount goes to OS.
export class PresetNotifications {
  private chain:Promise<void>=Promise.resolve();
  private revision:number=0;
  private systemStatus:PresetNotifyStatus='unverified';
  context:common.UIAbilityContext;
  constructor(context:common.UIAbilityContext){this.context=context;}

  reconcile(book:LifeBook,state:DelegationState,engine:EngineState,report:(status:PresetNotifyStatus)=>void):void {
    const revision=++this.revision;
    this.chain=this.chain.then(async()=>{
      if(revision!==this.revision)return;
      const status=await this.apply(book,state,engine,revision);
      if(revision===this.revision)report(status);
    }).catch(()=>{if(revision===this.revision)report('failed');});
  }
  test():Promise<PresetNotifyStatus> {
    const job=this.chain.then(async():Promise<PresetNotifyStatus>=>{
      let existing=0;
      try{
        if(!await notificationManager.isNotificationEnabled())return 'blocked';
        const rows=await this.active();existing=rows.length;
        for(const row of rows)if(row.reminderReq.notificationId===PRESET_ALARM_TEST_ID)await this.cancel(row.reminderId);
        await this.publish({id:PRESET_ALARM_TEST_ID,uri:PRESET_ALARM_TEST_URI,at:Date.now()+PRESET_NOTIFY_TEST_SECONDS*1000},true);
        this.systemStatus='ready';return 'ready';
      }catch(error){return this.statusFor(error as BusinessError,existing);}
    });
    this.chain=job.then(()=>{}).catch(()=>{});
    return job;
  }
  private async active():Promise<reminderAgentManager.ReminderInfo[]> {
    try{return await reminderAgentManager.getAllValidReminders();}
    catch(error){if((error as BusinessError).code===1700004)return [];throw new Error(String((error as BusinessError).code??0));}
  }
  private async cancel(id:number):Promise<void> {
    try{await reminderAgentManager.cancelReminder(id);}
    catch(error){const code=(error as BusinessError).code;if(code!==1700003&&code!==1700004)throw new Error(String((error as BusinessError).code??0));}
  }
  private statusFor(error:BusinessError,existing:number):PresetNotifyStatus {
    const code=error.code??Number(error.message);
    hilog.warn(0x0000,LOG_TAG,'OS reminder operation failed: %{public}d',code||0);
    if(code===1700002){
      if(existing===0&&this.systemStatus!=='ready'){this.systemStatus='restricted';return 'restricted';}
      return 'limited';
    }
    if(code===201){this.systemStatus='restricted';return 'restricted';}
    return code===1700001?'blocked':'failed';
  }
  private async publish(alarm:PresetAlarm,test:boolean=false):Promise<void> {
    const seconds=Math.max(1,Math.ceil((alarm.at-Date.now())/1000));
    const request:reminderAgentManager.ReminderRequestTimer={
      reminderType:reminderAgentManager.ReminderType.REMINDER_TYPE_TIMER,triggerTimeInSeconds:seconds,
      wantAgent:{pkgName:this.context.abilityInfo.bundleName,abilityName:this.context.abilityInfo.name,uri:alarm.uri},
      notificationId:alarm.id,ringDuration:0,slotType:notificationManager.SlotType.SERVICE_INFORMATION,
      title:'此生',content:test?'这是一条息屏测试通知。':'有一条生活提醒，打开《此生》查看。',
      tapDismissed:true,autoDeletedTime:alarm.at+DAY
    };
    const id=await reminderAgentManager.publishReminder(request);
    hilog.info(0x0000,LOG_TAG,'OS accepted reminder: %{public}d, test=%{public}s',id,test?'true':'false');
  }
  private keepDisplayed(book:LifeBook,state:DelegationState,engine:EngineState,uri:string,now:number):boolean {
    const target=parsePresetAlarmUri(uri);
    if(!target||target.at>now||target.at+DAY<=now)return false;
    if(isEngineAlarmEntry(target.entry))return !!resolveEngineAlarm(book,engine,target,now);
    const id=resolvePresetAlarm(book,state,target,now);
    const item=state.occurrences.find(o=>o.id===id);
    // The business check may not have run since the system delivered an unmaterialized month.
    if(!item){const r=state.rules.find(r=>r.id===target.ruleId);return !!r&&r.definition.kind==='monthly'&&r.archivedAt===undefined&&canConnectRoom(book,r.roomId??r.definition.roomId);}
    return item.status==='open'&&item.deliveryAt===target.at&&(item.notice==='sent'||item.notice==='scheduled');
  }
  private async apply(book:LifeBook,state:DelegationState,engine:EngineState,revision:number):Promise<PresetNotifyStatus> {
    let existing=0;
    try{
      if(!await notificationManager.isNotificationEnabled())return 'blocked';
      const now=Date.now(), plan=projectPresetAlarms(book,state,now,24,engine), wanted=new Map<number,PresetAlarm>();
      for(const alarm of plan.alarms)wanted.set(alarm.id,alarm);
      const rows=await this.active();existing=rows.length;
      for(const row of rows){
        if(revision!==this.revision)return 'checking';
        const id=row.reminderReq.notificationId??0;
        if(!isPresetAlarmId(id))continue;
        const uri=row.reminderReq.wantAgent?.uri??'', alarm=wanted.get(id);
        // A same-ID entry from this reserved range represents the same opaque target, even if an OEM omits the Want in its readback.
        if(alarm&&(!uri||uri===alarm.uri)){wanted.delete(id);this.systemStatus='ready';continue;}
        if(uri&&this.keepDisplayed(book,state,engine,uri,now))continue;
        await this.cancel(row.reminderId);
      }
      for(const alarm of wanted.values()){
        if(revision!==this.revision)return 'checking';
        if(alarm.at>=Date.now()-1000){await this.publish(alarm);this.systemStatus='ready';existing++;}
      }
      return plan.limited?'limited':this.systemStatus;
    }catch(error){return this.statusFor(error as BusinessError,existing);}
  }
}
