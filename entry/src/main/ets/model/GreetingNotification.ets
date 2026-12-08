import { common, wantAgent } from '@kit.AbilityKit';
import { notificationManager } from '@kit.NotificationKit';

export type LifeBannerResult='submitted'|'blocked'|'failed';
const GREETING_SLOT=notificationManager.SlotType.SOCIAL_COMMUNICATION;
export const LIFE_TEST_BANNER_ID=101;
export const LIFE_TEST_BANNER_TEXT='hi，这是《此生》的测试通知。';
let greetingSlotReady=false;

// Only call this from a deliberate action in settings, never an automatic tick.
export async function allowLifeNotifications(context:common.UIAbilityContext):Promise<boolean>{
  if(await notificationManager.isNotificationEnabled())return true;
  try{await notificationManager.requestEnableNotification(context);}catch{}
  return await notificationManager.isNotificationEnabled();
}

export async function openLifeNotificationSettings(context:common.UIAbilityContext):Promise<void>{
  await notificationManager.openNotificationSettings(context);
}

export async function publishLifeBanner(context:common.UIAbilityContext,id:number,text:string):Promise<LifeBannerResult>{
  try{
    if(!await notificationManager.isNotificationEnabled())return 'blocked';
    if(!greetingSlotReady){await notificationManager.addSlot(GREETING_SLOT);greetingSlotReady=true;}
    const opener=await wantAgent.getWantAgent({
      wants:[{bundleName:context.abilityInfo.bundleName,abilityName:context.abilityInfo.name}],
      actionType:wantAgent.OperationType.START_ABILITY, requestCode:1800,
      actionFlags:[wantAgent.WantAgentFlags.UPDATE_PRESENT_FLAG]
    });
    const request:notificationManager.NotificationRequest={
      id:id, label:'this-life-greeting', notificationSlotType:GREETING_SLOT,
      content:{notificationContentType:notificationManager.ContentType.NOTIFICATION_CONTENT_BASIC_TEXT,normal:{title:'此生',text:text}},
      wantAgent:opener, tapDismissed:true
    };
    await notificationManager.publish(request);
    return 'submitted';
  }catch{return 'failed';}
}
