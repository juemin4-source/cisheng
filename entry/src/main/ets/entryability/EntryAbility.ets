import { AbilityConstant, UIAbility, Want } from '@kit.AbilityKit';
import { window } from '@kit.ArkUI';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { PRESET_ALARM_TEST_URI, parsePresetAlarmUri } from '../model/PresetAlarmPlan';
import { PAPER, INK } from '../components/DesignTokens';

export default class EntryAbility extends UIAbility {
  private receivePresetLink(want:Want):void {
    const uri=want.uri??'';
    if(uri===PRESET_ALARM_TEST_URI||parsePresetAlarmUri(uri))AppStorage.setOrCreate<string>('lifePresetOpenUri',uri);
  }
  onCreate(want:Want, _launch:AbilityConstant.LaunchParam):void {this.receivePresetLink(want);}
  onNewWant(want:Want, _launch:AbilityConstant.LaunchParam):void {this.receivePresetLink(want);}
  onForeground():void { AppStorage.setOrCreate<boolean>('lifeAppForeground',true); }
  onBackground():void { AppStorage.setOrCreate<boolean>('lifeAppForeground',false); }
  onDestroy():void { AppStorage.setOrCreate<boolean>('lifeAppForeground',false); }

  async onWindowStageCreate(stage: window.WindowStage): Promise<void> {
    try {
      const mainWindow = stage.getMainWindowSync();
      await mainWindow.setWindowLayoutFullScreen(false);
      await mainWindow.setWindowSystemBarProperties({ statusBarColor: PAPER, statusBarContentColor: INK, navigationBarColor: PAPER, navigationBarContentColor: INK });
    } catch { hilog.warn(0x0000, 'ThisLife', 'System bar styling unavailable'); }
    await stage.loadContent('pages/Index');
  }
}
