import { Scene471 } from '../model/Scene471Catalog';
import { SceneNativeCatalog, SceneNativeInstances } from '../components/SceneNative471';
import { SceneNativeFilter, sceneDiscoveryTitle, sceneNativeFilter, sceneNativeInitialRoom, sceneNativeInstances, sceneNativeMaintenance, sceneNativeScene, sceneNativeSetup } from '../components/SceneNativeData';
import { PlusLocalDraft, plusSetupEnabled } from '../model/PlusPresetSetup';
import { PlusLegacySetup } from '../components/PlusLegacySetup';
import { PlusSetupSuccess } from '../components/PlusPresetChrome';
import { MyLifePage } from '../components/MyLife';
import { MyLifeConfigured, MyLifeGuideState, emptyMyLife, myLifeConfigured, myLifePageTitle, myLifeRemovePending, myLifeWriteSetupDraft } from '../model/MyLifeGuide';
import { MY_LIFE_SAMPLES, MyLifeSample } from '../model/MyLifeCatalog';
import { LifeInspectionPage } from '../components/LifeInspectionPage';
import { EnginePresetSetup, EnginePresetDetail } from '../components/EnginePresets';
import { EngineState } from '../model/LifeEngineTypes';
import { emptyLifeEngine, isEngineOperation } from '../model/LifeEngine';
import { enginePresetTitle } from '../model/EnginePresetView';
import { isEngineAlarmEntry, resolveEngineAlarm } from '../model/EnginePresetAlarms';
import { PhoneWorkbenchSession } from '../model/PhoneLanClient';
import { PhoneLanStore } from '../model/PhoneLanStore';
import { PhoneWorkbenchPanel } from '../components/PhoneWorkbench';
import { PhoneAttachment, PhoneLanJob, PhoneLanOffer, PhoneLanResult, PhoneLanSnapshot, applyPhoneLanJob, phoneAttachment, phoneLanSnapshot } from '../model/PhoneLan';
import { SharedNotebookPanel } from '../components/SharedNotebook';
import { HarmonyBinding } from '../model/HarmonyConnection';
import { HarmonyBindingStore } from '../model/HarmonyNotebookClient';
import { LifeMessageDetail, LifeChatCleanup, LifeChatSettings, LifeHiddenChats, LifeMessageFollowup } from '../components/ChatManage';
import { visibleChatNote } from '../model/Chat';
import { ChatPhotoPreview, ChatVoicePage } from '../components/ChatMedia';
import { diaryPhotoUri } from '../model/DiaryPhotos';
import { nativeMediaExists } from '../model/ChatMedia';
import { nativeAttachmentExists } from '../model/Attachments';
import { window } from '@kit.ArkUI';
import { bundleManager, common } from '@kit.AbilityKit';
import { deviceInfo } from '@kit.BasicServicesKit';
import { accessibility } from '@kit.AccessibilityKit';
import { LifeBook, LifeOpen, LifeRoute, LifeRoom, LifeDrawer, LifeNote, freshBook, key, dateKey, diaryDayAt } from '../model/Journal';
import { LifeStore, LifeDesignStore, MyLifeGuideStore } from '../model/LifeStore';
import { LifeDesignPreferences, defaultDesignPreferences, designSize, designTone } from '../model/DesignPreferences';
import { greetingBannerId } from '../model/Proactive';
import { LifeApplication } from '../model/LifeApplication';
import { LifeCommand, LifeDispatch, LifeReply } from '../model/LifeContracts';
import { PRESET_ALARM_TEST_URI, parsePresetAlarmUri, resolvePresetAlarm } from '../model/PresetAlarmPlan';
import { PRESET_NOTIFY_TEST_SECONDS, PresetNotifications, PresetNotifyStatus } from '../model/PresetNotifications';
import { allowLifeNotifications, openLifeNotificationSettings, publishLifeBanner } from '../model/GreetingNotification';
import { emptyDelegations, isDelegationOperation } from '../model/Delegations';
import { DelegationState } from '../model/DelegationTypes';
import { lifePreset } from '../model/LifePresets';
import { LifeReminderHome, LifePresetSetup, LifePresetDetail } from '../components/LifePresets';
import { ProactiveEditor } from '../components/ProactiveEditor';
import { canConnectRoom, linkedDrawers } from '../model/ChatDrawers';
import { ChatDrawerLinks, DrawerChatRecords, ChatCounterPage, ChatCountDetail, ChatGoalOutcome, TaskChatActions } from '../components/ChatDrawers';
import { ChatHome, LifeChat } from '../components/Chat';
import { NearPlanList, NearPlanDetail } from '../components/NearPlans';
import { DrawerHome, DrawerContents, TaskCard, BudgetEditor, BudgetSummary, BudgetActual, DrawerManager, WorkEdit, DreamWritingDraft, JournalForm } from '../components/Drawers';
import { FUTURE_SERIF, FutureHistoryPosition, firstFutureHistory, copyFutureHistory, FutureHome, FutureForm, FutureCatalogPage, FutureTopicPage, FutureReview, FutureHistory, FutureSnapshot, LegacyFutureAnswer, FutureFieldDraft, initialFutureFields } from '../components/Future';
import { FutureCalendarPage, FutureCustomPage, FutureLegacyHistoryPage, FutureManagePage, FutureSurveyIntro } from '../components/FutureHub';
import { futureSurveyIds } from '../model/Future';
import { FutureToolsIndex, FutureToolDetail, FutureSourcesPage, FutureBindPage, FutureInvitesPage, FutureChatToolsPage, FutureRecordEditor, FutureFactPage } from '../components/FutureRecords';
import { WantRelationsPage, GoalMeasurePage } from '../components/WantProgress';
import { FutureInputs } from '../model/FutureTypes';
import { DreamAtlasPage, DreamOutcome, DreamBrowseMemory, firstDreamBrowse, isDreamAtlasRoute } from '../components/DreamAtlas';
import { WantDreamPage, WantHabitPage, WantHabitEdit } from '../components/WantObjects';
import { PastHome, TraceCard, TraceEditor, HistorySourcesPage, PastState, firstPast, copyPast } from '../components/Past';
import { NowStrip, NowDesk } from '../components/Now';
import { LifeSearch, SearchState, emptySearch } from '../components/Search';
import { LifeAction, LifeHint, LifeIconButton, LifeLine, LifePanel, LifePortrait } from '../components/Paper';
import { LifeInbox, LifeLetter, LifeLetterMonth, LifeLetterPreferences, InboxPosition, firstInboxPosition } from '../components/NativeMail';
import { LifeLetterCompose, LifeLetterSchedule, LifeLetterSchedules } from '../components/NativeScheduled';
import { LifeDailyDoor, DiaryHistory, LifeDiaryLetter } from '../components/DailyMail';
import { LifeDiaryEditor, DiaryEditorMemory } from '../components/DiaryEditor';
import { DiaryFormatList, DiaryFormatPreview, DiaryCustomFormat, DiarySpecial, DiarySettings, DiaryPreferenceDraft } from '../components/DiaryFormats';
import { DiaryMaterialPicker, DiaryPickerMemory } from '../components/DiaryMaterials';
import { DiarySourceDetail } from '../components/DiaryBlocks';
import { letterUnread, mailView, nativeMailDueChecks } from '../model/Mail';
import { DiarySearchHit, MailSource, MailPreferences } from '../model/MailTypes';
import { diaryPhotoExists } from '../model/DiaryPhotos';
import { LifeNativeSettings, settingsTitle } from '../components/NativeSettings';
import { LIFE_PHYSICAL_TABS, LifePhysicalTab, LifePhysicalTabs } from '../components/PhysicalControls';
import { LIFE_SCROLL_EDGE_OPTIONS, LifeMotionTrack, lifeMotionReduced, lifeScrollEdge, lifeTapEffect } from '../components/LifeMotion';

interface PastHubMemory { reviewKey: string; room: string; review: PastState; favorites: SearchState }
interface NavigationFrame extends LifeRoute { offset: number; chatAnchor: string; search?:SearchState; pastHub?:PastHubMemory; answers?:FutureHistoryPosition; dreamDraft?:DreamWritingDraft }

@Entry
@Component
struct Index {
  @State journal:LifeBook=freshBook();
  @State route:LifeRoute={page:'chat',id:''};
  @State storageError:string='';
  @State private sharedBinding: HarmonyBinding | undefined = undefined;
  @State private sharedSetup: boolean = false;
  @State private phoneState: string='idle';
  @State private phoneStatusText: string='';
  private phoneSession?: PhoneWorkbenchSession;
  @State private sharedStorageIssue: string = '';
  private handleSharedBack: () => boolean = () => false;
  private chatPanelBack: () => boolean = () => false;
  @State private chatPhotoPreviewUri: string = '';
  @State lifeIntroVisible:boolean=false;
  @StorageLink('lifeDesignPrefs') designPrefs: LifeDesignPreferences = defaultDesignPreferences();
  @StorageLink('lifeSystemMotion') systemMotion: number = -1;
  @State designStorageIssue: string = '';
  private designStore: LifeDesignStore | null = null;
  private observingMotion: boolean = false;
  private appVersion: string = '';
  private motionUpdate = (reduce: boolean): void => { this.systemMotion = reduce ? 1 : 0; };
  @StorageProp('lifeAppForeground') @Watch('updateProactiveTimer') appForeground:boolean=false;
  @State private lifeEngine:EngineState=emptyLifeEngine();
  @State private presetReminders:DelegationState=emptyDelegations();
  @State private myLifeGuide:MyLifeGuideState=emptyMyLife();
  @State private myLifeQuery:string='';
  @State private myLifeHistory:boolean=false;
  private myLifeRoom:string='';
  @State private catalogFilter:SceneNativeFilter=sceneNativeFilter();
  private filterScenes=(f:SceneNativeFilter):void=>{this.catalogFilter=f;};
  @State private discoveryFilter:SceneNativeFilter=sceneNativeFilter();
  private filterDiscovery=(f:SceneNativeFilter):void=>{this.discoveryFilter=f;};
  private myLifeStore?:MyLifeGuideStore;
  private saveMyLife=(next:MyLifeGuideState):boolean=>{
    try {
      if(!this.myLifeStore)throw new Error('未能打开生活情况存储。');
      this.myLifeStore.save(next);this.myLifeGuide=next;return true;
    } catch {
      this.getUIContext().getPromptAction().showToast({message:'无法保存本机生活情况。原数据未被覆盖。'});return false;
    }
  };
  private configuredRows():MyLifeConfigured[] {return myLifeConfigured(this.journal,this.presetReminders,this.lifeEngine,Date.now());}
  private myLifeRows():MyLifeConfigured[] {return this.configuredRows().filter((r:MyLifeConfigured):boolean=>!sceneNativeMaintenance(r.presetId)&&(!this.myLifeRoom||r.roomId===this.myLifeRoom));}
  private sceneRoom():string {return this.route.page==='presetLibrary'?this.route.id:this.route.page==='sceneMaintenance'?'':this.myLifeRoom;}
  private chooseScene=(s:Scene471):void=>{
    const system=s.kind==='system';if(system!==(this.route.page==='sceneMaintenance'))return;
    if(system){this.open('sceneMaintenanceInstances',s.id+'|');return;}
    const room=sceneNativeInitialRoom(this.journal,this.sceneRoom());
    if(!room){this.getUIContext().getPromptAction().showToast({message:'请先恢复一个可接收提醒的聊天。'});return;}
    this.open('presetSetup',sceneNativeSetup(s,room));
  };
  private hasSceneInstances=(sceneId:string,room:string):boolean=>{
    const s=sceneNativeScene(sceneId);
    return !!s&&s.kind!=='system'&&canConnectRoom(this.journal,room)&&sceneNativeInstances(s,room,this.configuredRows()).length>0;
  };
  private viewSceneInstances=(sceneId:string,room:string):void=>{
    if(this.hasSceneInstances(sceneId,room))this.open('sceneInstances',sceneId+'|'+room);
  };
  private selectSceneRoom=(room:string):void=>{
    if(!canConnectRoom(this.journal,room))return;
    this.open(this.route.page,this.route.id.split('|')[0]+'|'+room);
  };
  private openClassic=(s:MyLifeSample):void=>{
    if(this.route.page==='presetLibrary')this.open('presetSetup',s.presetId+'|'+this.route.id);
    else if(this.myLifeRows().some((r:MyLifeConfigured):boolean=>r.presetId===s.presetId))this.open('myLifeSample',s.id);
    else this.myLifePreset(s.presetId);
  };
  private myLifePreset=(id:string):void=>{
    const room=this.journal.rooms.find(r=>r.id===(this.myLifeRoom||'life')&&canConnectRoom(this.journal,r.id))??
      (this.myLifeRoom?undefined:this.journal.rooms.find(r=>canConnectRoom(this.journal,r.id)));
    if(!room){this.getUIContext().getPromptAction().showToast({message:'请先恢复一个可接收提醒的聊天。'});return;}
    this.open('presetSetup',id+'|'+room.id);
  };
  @State private plusSavedPage:string='';
  @State private plusSavedId:string='';
  @State private plusSavedRoom:string='';
  @State private plusSavedTitle:string='';
  @State private plusSavedTool:boolean=false;
  private savePlusDraft=(draft:PlusLocalDraft|undefined):boolean=>{
    if(!draft&&!this.myLifeGuide.setupDrafts?.[this.route.id])return true;
    return this.saveMyLife(myLifeWriteSetupDraft(this.myLifeGuide,this.route.id,draft));
  };
  private finishPlusSetup=(page:string,id:string,room:string,title:string,tool:boolean):void=>{
    this.plusSavedPage=page;this.plusSavedId=id;this.plusSavedRoom=room;this.plusSavedTitle=title;this.plusSavedTool=tool;
    const next=myLifeWriteSetupDraft(this.myLifeGuide,this.route.id,undefined),presetId=this.route.id.split('|')[0];
    const sample=this.route.id.split('|')[2]?undefined:MY_LIFE_SAMPLES.find(s=>s.presetId===presetId)?.id;
    if(this.myLifeGuide.setupDrafts?.[this.route.id]||(sample&&next.pending.includes(sample))){
      if(sample)next.pending=next.pending.filter(x=>x!==sample);
      this.saveMyLife(next);
    }
    this.popRoute();this.open('plusSetupSuccess',id);
  };
  private followPlusSetup(page:string,id:string):void {this.popRoute();this.open(page,id);}
  private didSetMyLifePreset():boolean {
    const parent=this.trail[this.trail.length-1];
    if(this.route.id.split('|')[2]||!parent?.page.startsWith('myLife'))return false;
    const id=MY_LIFE_SAMPLES.find(s=>s.presetId===this.route.id.split('|')[0])?.id;
    if(id&&this.myLifeGuide.pending.includes(id))this.saveMyLife(myLifeRemovePending(this.myLifeGuide,id));
    this.popRoute();this.getUIContext().getPromptAction().showToast({message:'已交代'});return true;
  };

  @StorageLink('lifePresetOpenUri') @Watch('openFromPresetAlarm') presetOpenUri:string='';
  @State private presetNotifyStatus:PresetNotifyStatus='checking';
  @State private presetTestFeedback:string='';
  private presetNotifications?:PresetNotifications;
  private presetTestBusy:boolean=false;
  private proactiveTimer:number=-1;
  private pageReady:boolean=false;
  private application: LifeApplication | null = null;
  private trail:NavigationFrame[]=[];
  @State private scheduleHistory:boolean=false;
  private inboxPosition:InboxPosition=firstInboxPosition();
  private setInboxPosition = (folder:string,kind:string):void => {
    this.inboxPosition={folder:folder,kind:kind,y:this.routeOffset()};
  };
  private letterFlush: () => boolean = () => true;
  private registerLetterFlush = (fn:()=>boolean):void => { this.letterFlush=fn; };
  private unregisterLetterFlush = ():void => { this.letterFlush=()=>true; };
  private showScheduled = (id:string):void => {
    if (this.route.page!=='letterCompose') return;
    this.popRoute(); this.open('letterSchedule',id);
  };
  private flushDiary: () => boolean = () => true;
  private saveDiary: () => void = () => {};
  @State private diarySaveVisible: boolean = false;
  private showDiarySave = (visible: boolean): void => { this.diarySaveVisible = visible; };
  private interceptDiaryBack: () => boolean = () => false;
  private pendingDiarySources: MailSource[] = [];
  private diarySettingsDraft?: DiaryPreferenceDraft;
  private storeDiaryPreferences = (p:MailPreferences):void => {
    if(this.diarySettingsDraft)this.diarySettingsDraft.prefs=p;
  };
  private stageDiaryFormat:LifeDispatch = (cmd:LifeCommand):LifeReply => {
    const state=this.diarySettingsDraft;
    if(!state || cmd.op!=='select_diary_template')return this.dispatch(cmd);
    if(!cmd.templateId)return {code:'INVALID_ARGUMENT'};
    state.prefs.template=cmd.templateId;
    if(cmd.customTemplate)state.custom=cmd.customTemplate;
    state.changeToday=cmd.done; state.diaryRevision=cmd.expectedDiaryRevision;
    return {code:'OK'};
  };
  private standalonePickerReturn: DiaryPickerMemory | undefined = undefined;
  private standalonePickerBack: () => boolean = () => false;
  private registerStandalonePicker = (back:()=>boolean):void => { this.standalonePickerBack=back; };
  private openStandaloneOriginal = (page:string,id:string,memory:DiaryPickerMemory):void => {
    this.standalonePickerReturn=memory; this.open(page,id);
  };
  private diaryReturn: DiaryEditorMemory | undefined = undefined;
  private routeScroll: Scroller = new Scroller();
  private routeInitialOffset: number = 0;
  private routeVersion: number = 0;
  private rootOffsets: Map<string, number> = new Map<string, number>();
  private resumeChatAnchor: string = '';
  private visibleChatAnchor: string = '';
  private pageMotion: LifeMotionTrack = new LifeMotionTrack(0);
  @State private pageDisplacement: number = 0;
  @State private pageDirection: number = 0;
  private routeOffset = (): number => this.inChat() ? 0 : Math.max(0, this.routeScroll.currentOffset().yOffset);
  private reduceMotion = (): boolean => lifeMotionReduced(this.designPrefs, this.systemMotion);
  private placeRoute(page: string, id: string, offset: number = 0, direction: number = 1, chatAnchor: string = '', dreamDraft?: DreamWritingDraft): void {
    this.diarySaveVisible = false;
    this.dreamWritingDraft = dreamDraft ?? { title: '', why: '' };
    this.routeVersion++;
    this.routeInitialOffset = offset;
    this.resumeChatAnchor = chatAnchor;
    this.visibleChatAnchor = chatAnchor;
    this.pageDirection = direction;
    this.pageDisplacement = this.reduceMotion() ? 0 : 1;
    this.pageMotion.reset(this.pageDisplacement);
    this.route = {page:page,id:id};
    this.pageMotion.aim(this.getUIContext(), 0, () => this.designPrefs, this.reduceMotion,
      (x:number) => { this.pageDisplacement = x; });
  }
  private chooseTab = (page: string): void => {
    if (this.route.page === page) return;
    if (this.home()) this.rootOffsets.set(this.route.page, this.routeOffset());
    this.trail = [];
    this.placeRoute(page, '', this.rootOffsets.get(page) ?? 0, 0);
  };
  private noteVisible = (id: string): void => { this.visibleChatAnchor = id; };
  private restoreRouteOffset = (y: number): void => {
    // Used only for local editor/picker changes within an already mounted route.
    const version = this.routeVersion;
    setTimeout(() => {
      if (this.pageReady && this.routeVersion===version) this.routeScroll.scrollTo({xOffset:0,yOffset:y,animation:false});
    },80);
  };
  private openDiaryOriginal = (page: string, id: string, memory: DiaryEditorMemory): void => {
    if (!this.flushDiary()) return;
    this.diaryReturn = memory;
    this.open(page,id);
  };
  private registerDiaryFlush = (flush: () => boolean, intercept: () => boolean, save: () => void): void => {
    this.flushDiary = flush; this.interceptDiaryBack = intercept; this.saveDiary = save;
    this.pendingDiarySources = [];
    this.diaryReturn = undefined;
  };
  private chatReplies:Map<string,string>=new Map<string,string>();
  private loadReply=(room:string):string=>this.chatReplies.get(room)??'';
  private rememberReply=(room:string,id:string):void=>{if(id)this.chatReplies.set(room,id);else this.chatReplies.delete(room);};
  private chatDrafts: Map<string, string> = new Map<string, string>();
  private loadDraft = (room: string): string => this.chatDrafts.get(room) ?? '';
  private saveDraft = (room: string, text: string): void => {
    if (!text) this.chatDrafts.delete(room);
    else this.chatDrafts.set(room, text);
  };
  private engineFormBack:()=>boolean=()=>false;
  private registerEngineFormBack=(handler:()=>boolean):void=>{this.engineFormBack=handler;};
  private nearPlanBack:()=>boolean=()=>false;
  private registerNearPlanBack=(fn:()=>boolean):void=>{this.nearPlanBack=fn;};
  private nearPlanGoals: Map<string, string> = new Map<string, string>();
  private nearPlanQueries: Map<string, string> = new Map<string, string>();
  private drawerTabs: Map<string, string> = new Map<string, string>();
  private dreamWritingDraft: DreamWritingDraft = { title: '', why: '' };
  private exploreDreamInspirations = (draft: DreamWritingDraft): void => {
    if (this.route.page === 'newDream') this.open('dreamBrowse','',draft);
  };
  private dreamFromWantHome(): boolean { return this.trail[this.trail.length - 1]?.page === 'drawers'; }
  private dreamBrowse: DreamBrowseMemory = firstDreamBrowse();
  private dreamBrowseOffset: number = 0;
  private rememberDreamBrowse = (memory: DreamBrowseMemory): void => { this.dreamBrowse = memory; };
  private switchDreamStep = (page: string, id: string): void => {
    if (!isDreamAtlasRoute(page) || (page === this.route.page && id === this.route.id)) return;
    if (this.route.page === 'dreamBrowse') this.dreamBrowseOffset = this.routeOffset();
    this.placeRoute(page,id,page === 'dreamBrowse' ? this.dreamBrowseOffset : 0,0);
  };
  private workTab: string = '全览';
  private rememberWorkTab = (label: string): void => { this.workTab = label; };
  private rememberDrawerTab = (id: string, label: string): void => { this.drawerTabs.set(id,label); };
  private futureQuery: string = '';
  private rememberFutureQuery = (query: string): void => { this.futureQuery = query; };
  private futureDrafts: Map<string, FutureFieldDraft> = new Map<string, FutureFieldDraft>();
  private reviewValues: FutureInputs = {};
  private reviewTime: number = 0;
  private getFutureDraft = (id: string): FutureFieldDraft => this.futureDrafts.get(id) ?? initialFutureFields(this.journal,id);
  private rememberFutureDraft = (id: string, fields: FutureFieldDraft): void => { this.futureDrafts.set(id,fields); };
  private startFuture = (id: string): void => { this.open('question',id); };
  private reviewFuture = (id: string, values: FutureInputs): void => {
    this.reviewValues = values; this.reviewTime = Date.now();
    this.open(this.route.page === 'futureSurveyQuestion' ? 'futureSurveyReview' : 'futureReview', id);
  };
  private saveFuture = (id: string): void => {
    this.futureDrafts.delete(this.route.id);
    const form = this.trail[this.trail.length - 1];
    const survey = this.route.page === 'futureSurveyReview';
    if (form?.page === (survey ? 'futureSurveyQuestion' : 'question') && form.id === this.route.id) this.trail.pop();
    this.placeRoute(survey ? 'futureSurveySaved' : 'futureSaved', id);
  };
  private beginFutureSurvey = (): void => { this.open('futureSurveyQuestion', futureSurveyIds[0]); };
  private nextFutureSurvey = (topicId: string): void => {
    const next = futureSurveyIds.indexOf(topicId) + 1;
    if (next >= futureSurveyIds.length) this.placeRoute('futureSurveyDone', '');
    else this.placeRoute('futureSurveyQuestion', futureSurveyIds[next]);
  };
  private exitFutureSurvey = (): void => {
    if (this.trail[this.trail.length - 1]?.page === 'futureSurvey') this.trail.pop();
    this.popRoute();
  };
  private createdFutureObservation = (id: string): void => { this.placeRoute('futureTopic', id); };
  private replaceWorkEdit = (page: string, id: string): void => {
    this.placeRoute(page,id);
  };
  private answersState:FutureHistoryPosition=firstFutureHistory();
  private rememberAnswers=(a:FutureHistoryPosition):void=>{this.answersState=copyFutureHistory(a,this.routeOffset());};
  private pastState:PastState=firstPast();
  private favoriteState:SearchState=emptySearch();
  private pastReviewKey:string='';
  private pastFavoriteRoom:string='';
  private rememberPast=(s:PastState):void=>{this.pastState=copyPast(s,this.routeOffset());};
  private rememberFavorites=(text:string,filter:string):void=>{this.favoriteState={text:text,filter:filter,y:this.routeOffset()};};
  private inPastHub():boolean { return this.route.page==='past'||this.route.page==='chatFavorites'; }
  private pastHubMemory():PastHubMemory {
    return {reviewKey:this.pastReviewKey,room:this.pastFavoriteRoom,
      review:copyPast(this.pastState,this.route.page==='past'?this.routeOffset():this.pastState.y),
      favorites:{text:this.favoriteState.text,filter:this.favoriteState.filter,
        y:this.route.page==='chatFavorites'?this.routeOffset():this.favoriteState.y}};
  }
  private restorePastHub(m:PastHubMemory):void {
    this.pastReviewKey=m.reviewKey; this.pastFavoriteRoom=m.room; this.pastState=m.review; this.favoriteState=m.favorites;
  }
  private switchPast(page:string):void {
    if (this.route.page===page) return;
    this.restorePastHub(this.pastHubMemory());
    const favorites=page==='chatFavorites';
    this.placeRoute(page,favorites?this.pastFavoriteRoom:this.pastReviewKey,favorites?this.favoriteState.y:this.pastState.y,0);
  }
  private showAllFavorites=():void=>{
    this.pastFavoriteRoom='';
    this.favoriteState.y=0;
    this.placeRoute('chatFavorites','',0,0);
  };
  private searchState:SearchState=emptySearch();
  private searchStart = (): void => { this.open('search',''); };
  private rememberSearch = (text:string,filter:string):void => {
    this.searchState={text:text,filter:filter,y:this.routeOffset()};
  };
  aboutToAppear(): void {
    this.pageReady = true;
    try { this.getUIContext().getFont().registerFont({ familyName: FUTURE_SERIF, familySrc: $rawfile('fonts/life_future_serif.otf') }); }
    catch { /* ArkUI keeps its fallback font if the optional face cannot load. */ }
    const context = this.getUIContext().getHostContext();
    if (context) {
      this.designStore = new LifeDesignStore(context.filesDir);
      try { this.designPrefs = this.designStore.load(); }
      catch { this.designStorageIssue = '无法读取此前的设计配置，当前使用默认设置。'; }
    }
    try { this.appVersion = bundleManager.getBundleInfoForSelfSync(bundleManager.BundleFlag.GET_BUNDLE_INFO_DEFAULT).versionName; }
    catch { this.appVersion = ''; }
    if (deviceInfo.sdkApiVersion >= 23) {
      try {
        this.motionUpdate(accessibility.isAnimationReduceEnabledSync());
        accessibility.onAnimationReduceStateChange(this.motionUpdate);
        this.observingMotion = true;
      } catch { /* Local switch remains available. */ }
    }
    this.updateSystemBars();
    this.loadNotebookMode();
  }
  aboutToDisappear(): void {
    this.pageReady = false; this.pageMotion.cancel(); this.updateProactiveTimer();
    if (this.observingMotion) {
      try { accessibility.offAnimationReduceStateChange(this.motionUpdate); } catch { /* Already disposed. */ }
      this.observingMotion = false;
    }
  }
  private updateSystemBars(): void {
    try {
      const name = this.getUIContext().getWindowName();
      if (!name) return;
      const tone = designTone(this.designPrefs.tone);
      void window.findWindow(name).setWindowSystemBarProperties({ statusBarColor: tone.canvas,
        statusBarContentColor: tone.ink, navigationBarColor: tone.canvas, navigationBarContentColor: tone.ink }).catch(() => {});
    } catch { /* System bars are optional on hosts without a main window. */ }
  }
  private saveDesign = (next: LifeDesignPreferences): boolean => {
    try {
      if (!this.designStore) throw new Error('no storage');
      this.designStore.save(next);
      this.designPrefs = next;
      this.designStorageIssue = '';
      this.updateSystemBars();
      return true;
    } catch {
      this.designStorageIssue = '本机写入失败，未变更设计配置。';
      this.getUIContext().getPromptAction().showToast({ message: this.designStorageIssue });
      return false;
    }
  };
  private loadNotebookMode(): void {
    const ctx=this.getUIContext().getHostContext();
    try {
      if (!ctx) throw new Error('no context');
      this.sharedBinding=new HarmonyBindingStore(ctx.filesDir).load();
      this.sharedStorageIssue='';
      if (!this.sharedBinding) {this.load();return;}
    } catch { this.sharedStorageIssue='无法读取共享手帐配置。为避免误写另一份手帐，已停止读写。'; }
    this.updateProactiveTimer();
  }
  private openSharedSetup = (): void => {
    if (this.application && !this.storageError && !this.sharedBinding && !this.sharedStorageIssue) this.sharedSetup=true;
  };
  private phoneRevision=():number=>this.application&&this.pageReady&&this.appForeground&&!this.storageError&&!this.sharedBinding&&!this.sharedStorageIssue ? this.application.ownerAuditLast() : -1;
  private phoneAttachmentIds: Set<string>=new Set<string>();
  private phoneSnapshot=():PhoneLanSnapshot|undefined=>{
    if(!this.application||this.phoneRevision()<0)return undefined;
    const snapshot=phoneLanSnapshot(this.application), items:PhoneAttachment[]=[];
    this.phoneAttachmentIds.forEach((id:string)=>{const found=phoneAttachment(this.journal,id);if(found)items.push(found.item);});
    snapshot.attachments=items;
    return snapshot;
  };
  private phoneAttachmentPath=(id:string):string=>{
    if(this.phoneRevision()<0||!this.phoneAttachmentIds.has(id))return '';
    const source=phoneAttachment(this.journal,id), ctx=this.getUIContext().getHostContext();
    return source&&ctx?ctx.filesDir+'/'+source.localName:'';
  };
  private offerPhoneAttachment=(id:string,quiet:boolean=false):void=>{
    if((this.phoneState!=='connected'&&this.phoneState!=='offline')||!phoneAttachment(this.journal,id)){
      if(!quiet)this.getUIContext().getPromptAction().showToast({message:'请先配对电脑；隐藏聊天中的附件不共享。'});
      return;
    }
    const ids=Array.from(this.phoneAttachmentIds).filter(old=>old!==id);ids.push(id);
    const recent=ids.slice(-500);
    if(!this.phoneSession?.saveAttachmentIds(recent)){
      if(!quiet)this.getUIContext().getPromptAction().showToast({message:'未能加入同步，请重试。'});
      return;
    }
    this.phoneAttachmentIds=new Set<string>(recent);
    if(!quiet)this.getUIContext().getPromptAction().showToast({message:'已加入同步，会出现在电脑的同一聊天里。'});
  };
  private phoneCommand = (desktopId: string, job: PhoneLanJob, digest: string): PhoneLanResult => {
    if (!this.application || this.phoneRevision()<0) return {id:job.id,code:'FORBIDDEN',entityId:''};
    const previous=this.application.ownerAuditLast();
    const result=applyPhoneLanJob(this.application,desktopId,job,digest);
    if (previous!==this.application.ownerAuditLast()) {
      this.journal=this.application.ownerView();
      if(job.command?.op==='start_session')this.lifeEngine=this.application.ownerLifeEngine();
      if(job.command?.op==='start_session'||job.command?.op==='pause_session'||job.command?.op==='resume_session'||job.command?.op==='finish_session'||job.command?.op==='send_message'||job.command?.op==='move_message'||job.command?.op==='remove_chat_message')this.reconcilePresetNotifications();
    }
    return result;
  };
  private loadPhoneSession(directory:string):void {
    if(this.phoneSession)return;
    const store=new PhoneLanStore(directory);
    try {
      const binding=store.load();
      if(binding&&!binding.revoked)this.phoneAttachmentIds=new Set<string>(binding.attachmentIds??[]);
      this.phoneSession=new PhoneWorkbenchSession(this.phoneRevision,this.phoneSnapshot,this.phoneCommand,this.phoneAttachmentPath,
        (state:string,message:string):void=>{
          const justPaired=this.phoneState==='joining'&&state==='connected';
          this.phoneState=state;this.phoneStatusText=message;
          if(state==='idle')this.phoneAttachmentIds.clear();
          if(justPaired)this.sharedSetup=false;
        },next=>store.save(next),binding); 
    }catch{this.phoneState='unavailable';this.phoneStatusText='无法读取本机的配对信息，原授权未被覆盖。';}
  }
  private phoneConnect=(offer:PhoneLanOffer):void=>{
    if(this.phoneRevision()>=0)void this.phoneSession?.connect(offer);
  };
  private chatPickerActive:boolean=false;
  private beginChatPicker=async():Promise<void>=>{
    this.chatPickerActive=true;
    if(this.phoneState==='connected')await this.phoneSession?.beginPicker();
  };
  private endChatPicker=():void=>{
    this.chatPickerActive=false;
    this.updatePhoneConnection();
  };
  private phoneDisconnect=():void=>{this.phoneSession?.disconnect();};
  private activateShared = (binding: HarmonyBinding): void => {
    this.sharedBinding=binding;
    this.application=null;
    this.journal=freshBook();
    this.updateProactiveTimer();
  };
  private hasChatRules(dueBy:number=Number.MAX_SAFE_INTEGER):boolean {
    return this.journal.chat?.facts.some(f=>f.kind==='reminder'&&!f.delivered&&f.dueAt<=dueBy)===true ||
      this.journal.chat?.configs.some(c=>c.observations&&!c.hidden)===true;
  }
  private updatePhoneConnection():void {
    if(!this.pageReady||this.storageError||this.sharedBinding||this.sharedStorageIssue){this.phoneSession?.suspend();return;}
    if(!this.appForeground){
      if(!this.chatPickerActive||!this.phoneSession?.isPickerPaused())this.phoneSession?.suspend();
      return;
    }
    if(!this.chatPickerActive){this.phoneSession?.finishPicker();this.phoneSession?.wake();}
  }
  private reconcilePresetNotifications():void {
    if(!this.presetNotifications||!this.application||this.storageError||this.sharedBinding||this.sharedStorageIssue)return;
    this.presetNotifications.reconcile(this.journal,this.presetReminders,this.lifeEngine,(status:PresetNotifyStatus)=>{this.presetNotifyStatus=status;});
  }
  private openFromPresetAlarm():void {
    if(!this.presetOpenUri||!this.pageReady||!this.appForeground||!this.application||this.sharedBinding||this.sharedStorageIssue||this.storageError)return;
    const uri=this.presetOpenUri;this.presetOpenUri='';
    if(uri===PRESET_ALARM_TEST_URI){
      this.getUIContext().getPromptAction().showToast({message:'已从息屏通知返回《此生》'});return;
    }
    const target=parsePresetAlarmUri(uri);if(!target)return;
    this.deliverProactive();
    if(isEngineAlarmEntry(target.entry)){
      const instance=resolveEngineAlarm(this.journal,this.lifeEngine,target,Date.now());
      if(instance&&!(this.route.page==='presetEngine'&&this.route.id===instance))this.open('presetEngine',instance);
      return;
    }
    const id=resolvePresetAlarm(this.journal,this.presetReminders,target,Date.now());
    if(id&&!(this.route.page==='presetCase'&&this.route.id===id))this.open('presetCase',id);
  }
  private presetNotificationSettings=():void=>{
    const ctx=this.getUIContext().getHostContext() as common.UIAbilityContext;
    if(!ctx)return;
    if(this.presetNotifyStatus!=='blocked'){this.reconcilePresetNotifications();return;}
    void this.enablePresetNotifications(ctx);
  };
  private async enablePresetNotifications(ctx:common.UIAbilityContext):Promise<void>{
    try{if(!await allowLifeNotifications(ctx))await openLifeNotificationSettings(ctx);}
    catch{this.presetTestFeedback='请在手机设置 → 通知 → 此生，允许通知和锁屏显示。';}
    this.reconcilePresetNotifications();
  }
  private presetNotificationTest=():void=>{void this.schedulePresetNotificationTest();};
  private async schedulePresetNotificationTest():Promise<void>{
    if(!this.presetNotifications||this.presetTestBusy)return;
    this.presetTestBusy=true;this.presetTestFeedback='正在预约测试通知…';
    try{
      const status=await this.presetNotifications.test();
      this.presetNotifyStatus=status;
      this.presetTestFeedback=status==='ready'?String(PRESET_NOTIFY_TEST_SECONDS)+' 秒后通知。现在可以锁屏；此测试不写入手帐。':
        status==='blocked'?'系统未允许通知，请先开启。':status==='restricted'?'系统拒绝了本次后台预约。':status==='limited'?'系统预约已满，未发出测试通知。':'测试通知未能预约。';
    }finally{this.presetTestBusy=false;}
  }
  private updateProactiveTimer():void{
    this.updatePhoneConnection();
    if(this.proactiveTimer!==-1){clearInterval(this.proactiveTimer);this.proactiveTimer=-1;}
    if (this.sharedBinding || this.sharedStorageIssue) return;
    if (!this.appForeground && this.route.page === 'diaryEdit') this.flushDiary();
    if (!this.appForeground && this.route.page==='letterCompose') this.letterFlush();
    if(!this.pageReady || !this.appForeground || this.storageError)return;
    this.deliverProactive();
    this.reconcilePresetNotifications();
    this.openFromPresetAlarm();
    if(this.application?.ownerHasDelegationSchedule() || this.application?.ownerHasLifeEngineSchedule() || this.hasChatRules() || nativeMailDueChecks(this.journal) || this.journal.future?.invitations || this.journal.want?.rules.some(r=>r.enabled) || this.journal.proactive?.diaryInvitation!==false || this.journal.proactive?.morning.enabled || this.journal.proactive?.evening.enabled){
      this.proactiveTimer=setInterval(()=>this.deliverProactive(),15000);
    }
  }
  private deliverProactive(): void {
    if (!this.pageReady || !this.appForeground || !this.application || this.storageError || this.sharedBinding || this.sharedStorageIssue) return;
    if(this.application.ownerHasDelegationSchedule()&&this.application.refreshDelegations().changed){
      this.presetReminders=this.application.ownerDelegations();
      this.journal=this.application.ownerView();
      this.reconcilePresetNotifications();
    }
    if(this.application.ownerHasLifeEngineSchedule()&&this.application.refreshLifeEngine().changed){
      this.lifeEngine=this.application.ownerLifeEngine();this.journal=this.application.ownerView();this.reconcilePresetNotifications();
    }
    if (this.hasChatRules(Date.now()) && this.application.refreshChatRules().changed) this.journal = this.application.ownerView();
    if (this.journal.future?.invitations && this.application.refreshObservationInvites().changed) this.journal = this.application.ownerView();
    if (this.journal.want?.rules.some(r=>r.enabled) && this.application.refreshWantReminders().changed) this.journal = this.application.ownerView();
    if (nativeMailDueChecks(this.journal) && this.application.refreshMail(true).changed) this.journal = this.application.ownerView();
    const reading = this.inChat() && this.activeRoom() === 'life';
    const reply = this.application.refreshGreetings(reading);
    if (reply.code !== 'OK' || !reply.changed) return;
    this.journal = this.application.ownerView();
    // Publish only an already-committed greeting; the platform side effect never creates one.
    const message = reply.greeting;
    if (!message) return;
    const id = greetingBannerId(this.journal.proactive, message);
    const context = this.getUIContext().getHostContext() as common.UIAbilityContext;
    if (id !== undefined && context) void publishLifeBanner(context, id, message.text);
  }
  private load(): void {
    try {
      const ctx = this.getUIContext().getHostContext();
      if (!ctx) throw new Error('no context');
      this.application = new LifeApplication(new LifeStore(ctx.filesDir), {
        now: () => Date.now(), id: () => key(), roll: () => Math.random(), mailImageExists: (id: string): boolean => diaryPhotoExists(ctx.filesDir,id),
        chatAssetExists: (id:string): boolean => nativeAttachmentExists(ctx.filesDir,id)||nativeMediaExists(ctx.filesDir,id)
      });
      this.journal = this.application.ownerView();
      this.presetReminders=this.application.ownerDelegations();
      this.lifeEngine=this.application.ownerLifeEngine();
      this.presetNotifications=new PresetNotifications(ctx as common.UIAbilityContext);
      this.myLifeStore=undefined;
      try {const guideStore=new MyLifeGuideStore(ctx.filesDir);this.myLifeGuide=guideStore.load();this.myLifeStore=guideStore;} catch {this.myLifeGuide=emptyMyLife();}
      this.storageError = '';
      this.loadPhoneSession(ctx.filesDir);
    } catch {
      this.application = null;
      this.storageError = '未能读取本机手帐。原文件未被覆盖，请重试。';
    }
    this.updateProactiveTimer();
  }
  private dispatch: LifeDispatch = (cmd: LifeCommand): LifeReply => {
    if (!this.application || this.storageError || this.sharedBinding || this.sharedStorageIssue) return { code: 'STORAGE_ERROR' };
    const reply = this.application.runOwner(cmd);
    if (reply.changed && reply.code === 'OK') this.journal = this.application.ownerView();
    if(reply.code==='OK'&&reply.changed&&isDelegationOperation(cmd.op)){
      this.presetReminders=this.application.ownerDelegations();this.updateProactiveTimer();
    }
    if(reply.code==='OK'&&reply.changed&&cmd.op==='start_session')this.lifeEngine=this.application.ownerLifeEngine();
    if(reply.code==='OK'&&reply.changed&&isEngineOperation(cmd.op)){this.lifeEngine=this.application.ownerLifeEngine();this.updateProactiveTimer();}
    if(reply.code==='OK'&&reply.changed&&(cmd.op==='start_session'||cmd.op==='pause_session'||cmd.op==='resume_session'||cmd.op==='finish_session'||cmd.op==='hide_chat'||cmd.op==='remove_chat'||cmd.op==='remove_chat_message'||cmd.op==='purge_chat_message'||cmd.op==='exclude_recall_source'||cmd.op==='remove_mail_source'||cmd.op==='move_message'||cmd.op==='set_history_source'||cmd.op==='send_message'||cmd.op==='save_mail_preferences'))this.reconcilePresetNotifications();
    if(reply.code==='OK'&&reply.entityId&&(cmd.op==='send_photo'||cmd.op==='attach_file'))this.offerPhoneAttachment(reply.entityId,true);
    if (reply.code === 'STORAGE_ERROR' && cmd.op !== 'update_diary_draft' && cmd.op !== 'save_diary_page') {
      this.getUIContext().getPromptAction().showToast({ message: '保存失败，请检查可用空间后重试' });
    }
    if (reply.code === 'OK' && (cmd.op === 'capture_chat_record' || cmd.op === 'configure_chat' || cmd.op === 'save_mail_preferences' || cmd.op === 'schedule_letter' || cmd.op === 'set_greetings' || cmd.op === 'save_want_reminder' || cmd.op === 'set_observation_invite_budget' || cmd.op === 'set_observation_invites')) this.updateProactiveTimer();
    return reply;
  };
  private openNewPreset:LifeOpen=(page:string,id:string):void=>{if(!this.didSetMyLifePreset()){this.popRoute();this.open(page,id);}};
  private presetSaved=():void=>{
    if(this.route.page!=='presetSetup'||this.didSetMyLifePreset())return;
    this.popRoute();
    if(this.trail[this.trail.length-1]?.page==='presetHome')this.popRoute();
    this.getUIContext().getPromptAction().showToast({message:'提醒已启用'});
  };
  private searchDiaries = (query: string): DiarySearchHit[] => this.application?.ownerSearchDiaries(query) ?? [];
  private searchNotes = (query: string): LifeNote[] => this.application?.ownerSearchNotes(query) ?? [];
  private open=(page:string,id:string,dreamDraft?:DreamWritingDraft):void=>{
    // Only local settings exposes maintenance; ordinary catalogs, chat links and drafts cannot open it.
    if(page==='sceneMaintenance'&&(this.route.page!=='settingsData'||!this.application||this.storageError||this.sharedBinding||this.sharedStorageIssue))return;
    if(page==='sceneMaintenanceInstances'&&this.route.page!=='sceneMaintenance'&&this.route.page!=='sceneMaintenanceInstances')return;
    if(page==='presetSetup'){
      const parts=id.split('|'),source=parts[2]?sceneNativeScene(parts[2]):undefined;
      if(!canConnectRoom(this.journal,parts[1])||(parts.length>2&&(!source||sceneNativeSetup(source,parts[1])!==id)))return;
      if(sceneNativeMaintenance(parts[0])&&this.route.page!=='sceneMaintenanceInstances')return;
    }
    if(page==='presetEngine'){
      const instance=this.lifeEngine.presets?.find(p=>p.id===id);
      if(instance&&sceneNativeMaintenance(instance.presetId)&&this.route.page!=='sceneMaintenanceInstances')return;
    }
    if(page==='myLife'){this.myLifeRoom=id;this.myLifeQuery='';}
    if(['myLife','myLifeAll','presetLibrary','sceneMaintenance'].includes(page))this.catalogFilter=sceneNativeFilter();
    if(page==='myLifeSceneGroup')this.discoveryFilter=sceneNativeFilter();
    if(page==='myLifeConfigured')this.myLifeHistory=false;
    if (page === 'chatPhoto' && this.inChat()) {
      const note = visibleChatNote(this.journal,id);
      const context = this.getUIContext().getHostContext();
      const uri = note?.room === this.activeRoom() && note.kind === 'photo' && context ? diaryPhotoUri(context.filesDir,note.ref) : '';
      if (uri) { this.chatPhotoPreviewUri = uri; return; }
      page = 'chatMessage';
    }
    if (page==='sharedNotebook') { this.openSharedSetup(); return; }
    const frame:NavigationFrame={page:this.route.page,id:this.route.id,offset:this.routeOffset(),chatAnchor:this.visibleChatAnchor};
    if (dreamDraft && this.route.page === 'newDream' && page === 'dreamBrowse') frame.dreamDraft = dreamDraft;
    if(this.route.page==='search')frame.search={text:this.searchState.text,filter:this.searchState.filter,y:this.routeOffset()};
    if(this.inPastHub())frame.pastHub=this.pastHubMemory();
    if(this.route.page==='answers')frame.answers=copyFutureHistory(this.answersState,this.routeOffset());
    if (page==='mailLetter') {
      const r=this.dispatch({op:'read_letter',targetId:id});
      if(r.code!=='OK')return;
    }
    if (page==='diarySettings') {
      const v=mailView(this.journal,Date.now(),'');
      this.diarySettingsDraft={prefs:JSON.parse(JSON.stringify(v.prefs)) as MailPreferences,revision:v.prefsRevision};
    }
    if (page==='inbox') this.inboxPosition=firstInboxPosition();
    if (page==='letterSchedules') this.scheduleHistory=false;
    if (page==='diaryMaterial' || page==='diaryReviewMaterial') this.standalonePickerReturn=undefined;
    if (this.route.page==='inbox') this.inboxPosition.y=this.routeOffset();
    if (page === 'room' && id === 'daily') page = 'daily';
    if (page === 'diaryDay') { this.openDiaryDay(id); return; }
    if (this.route.page === 'diaryEdit' && !this.flushDiary()) return;
    this.lifeIntroVisible = false;
    if (page === 'room' && id === 'life' && !this.journal.lifeIntroSeen) {
      const reply = this.dispatch({ op: 'mark_life_intro' });
      this.lifeIntroVisible = reply.code === 'OK' && reply.changed === true;
    }
    if(page==='search')this.searchState=emptySearch();
    if(page==='past'||page==='chatFavorites') {
      this.pastReviewKey=page==='past'?id:'';
      this.pastFavoriteRoom=page==='chatFavorites'?id:'';
      this.pastState=firstPast(); this.favoriteState=emptySearch();
    }
    if(page==='past'){
      const start=firstPast();
      if(id.startsWith('drawer:')){start.drawer=id.slice(7);start.kind='time';}
      if(id==='time'){start.kind='time';}
      if(id==='future'||id==='mail'){start.source=id;start.period='全部';}
      if(id.startsWith('day:')){
        const day=id.slice(4);
        if(Number.isFinite(diaryDayAt(day))&&day<=dateKey(Date.now())){start.period='自定';start.from=day;start.to=day;}
      }
      if(id.startsWith('month:')&&/^\d{4}-\d{2}$/.test(id.slice(6))){
        const from=id.slice(6)+'-01', at=diaryDayAt(from);
        if(Number.isFinite(at)&&from<=dateKey(Date.now())){
          const d=new Date(at);start.period='自定';start.from=from;start.to=dateKey(new Date(d.getFullYear(),d.getMonth()+1,0).getTime());
        }
      }
      this.pastState=start;
    }
    if(page==='answers')this.answersState=firstFutureHistory();
    this.trail.push(frame);this.placeRoute(page,id,page === 'dreamBrowse' ? this.dreamBrowseOffset : 0);this.deliverProactive();
  };
  private back=():void=>{
    if (this.route.page === 'diaryEdit' && (this.interceptDiaryBack() || !this.flushDiary())) return;
    if (this.route.page==='letterCompose' && !this.letterFlush()) return;
    if ((this.route.page==='diaryMaterial'||this.route.page==='diaryReviewMaterial') && this.standalonePickerBack()) return;
    if(this.route.page==='presetEngine'&&this.engineFormBack())return;
    if((this.route.page==='nearPlan'||this.route.page==='nearPlans'||this.route.page==='goalNearPlans')&&this.nearPlanBack())return;
    this.popRoute();
  };
  private popRoute = (): void => {
    if (this.route.page === 'dreamBrowse') this.dreamBrowseOffset = this.routeOffset();
    const prev=this.trail.pop();
    if (this.route.page==='diarySettings') this.diarySettingsDraft=undefined;
    if(prev) {
      if(prev.search)this.searchState=prev.search;
      if(prev.pastHub)this.restorePastHub(prev.pastHub);
      if(prev.answers)this.answersState=prev.answers;
      this.lifeIntroVisible=false;
      this.placeRoute(prev.page,prev.id,prev.offset,-1,prev.chatAnchor,prev.dreamDraft);
      this.deliverProactive();
    }
  };
  private openDiaryDay(day: string, items: MailSource[] = []): void {
    if (!Number.isFinite(diaryDayAt(day)) || day > dateKey(Date.now())) {
      this.getUIContext().getPromptAction().showToast({message:'这一天还不能写信。'}); return;
    }
    const reply = this.dispatch({op:'open_diary',diaryDay:day});
    if (reply.code !== 'OK' || !reply.entityId) {
      this.getUIContext().getPromptAction().showToast({message:'未能打开这天的信纸，请稍后重试。'}); return;
    }
    const p = mailView(this.journal,Date.now(),day).pages.find(x=>x.id===reply.entityId);
    if (!p) return;
    this.pendingDiarySources = items;
    this.open(p.saved && !items.length ? 'diaryRead' : 'diaryEdit',p.id);
  }
  private insertDiaryMaterial = (items: MailSource[]): void => { if (items.length) this.openDiaryDay(items[0].day,items); };
  private finishDiaryFormat = (): void => {
    while (this.trail.length && ['diaryFormats','diaryPreview'].includes(this.trail[this.trail.length-1].page)) this.trail.pop();
    this.popRoute();
  };
  private closeChatPhoto = (): void => { this.chatPhotoPreviewUri = ''; };
  onBackPress():boolean {
    if (this.chatPhotoPreviewUri) { this.closeChatPhoto(); return true; }
    if(this.sharedBinding)return this.handleSharedBack();
    if(this.sharedSetup){this.sharedSetup=false;return true;}
    if(this.inChat() && this.chatPanelBack())return true;
    if(this.trail.length){this.back();return true;}
    return false;
  }
  private home():boolean{return LIFE_PHYSICAL_TABS.some((t:LifePhysicalTab):boolean=>t.id===this.route.page);}
  private tab(): LifePhysicalTab { return LIFE_PHYSICAL_TABS.find((t: LifePhysicalTab): boolean => t.id === this.route.page) ?? LIFE_PHYSICAL_TABS[0]; }
  private inChat(): boolean { return this.route.page === 'room' || this.route.page === 'roomNote'; }
  private activeRoom(): string {
    if (this.route.page !== 'roomNote') return this.route.id;
    return visibleChatNote(this.journal,this.route.id)?.room ?? '';
  }
  private roomTitle(id: string): string { return this.journal.rooms.find((r: LifeRoom): boolean => r.id === id)?.title ?? '聊天'; }
  private roomArt(id: string): string { return this.journal.rooms.find((r: LifeRoom): boolean => r.id === id)?.art ?? 'life'; }
  private todayCaption(): string {
    const now = new Date();
    return (now.getMonth() + 1) + '月' + now.getDate() + '日星期' + '日一二三四五六'.charAt(now.getDay());
  }
  private isSettings(): boolean { return this.route.page.startsWith('settings'); }
  private closeSettings = (): void => {
    do { this.back(); } while (this.trail.length && this.isSettings());
  };
  private title(): string {
    if (this.isSettings()) return settingsTitle(this.route.page);
    switch (this.route.page) {
      case 'room': case 'roomNote': return this.roomTitle(this.activeRoom());
      case 'goalNearPlans':
      case 'nearPlans': return '近期计划';
      case 'nearPlan': return '计划详情';
      case 'drawerManage': return '管理抽屉';
      case 'drawer': return this.journal.drawers.find((d: LifeDrawer): boolean => d.id === this.route.id)?.title ?? '抽屉';
      case 'daily': return '每日信箱';
      case 'diaryEdit': return '日记信纸';
      case 'diaryRead': return '阅读日记';
      case 'diaryHistory': return this.route.id === 'special' ? '全部专项日记' : '全部日记';
      case 'diaryFormats': return '选择日记格式';
      case 'diaryPreview': return '格式预览';
      case 'diaryCustom': return '自定义信纸';
      case 'diarySpecial': return '专项日记';
      case 'diaryMaterial': case 'diaryReviewMaterial': return '生活底稿';
      case 'diarySource': return '原始素材';
      case 'diarySettings': return '信箱设置';
      case 'diarySources': return '来源授权';
      case 'roomActions': return '聊天选项';
      case 'roomDrawers': return '关联抽屉';
      case 'drawerRooms': return '关联聊天';
      case 'drawerChatRecords': return '聊天记录与成果';
      case 'drawerChatTimer': return '从抽屉开始计时';
      case 'chatCounter': return '计数器';
      case 'chatCountDetail': return '计数记录';
      case 'chatOutcome': return '记录目标成果';
      case 'chatConvert': return '从消息新建事项';
      case 'taskChatComplete': return '完成并记到聊天';
      case 'habitReminder':return '习惯提醒';
      case 'dreamReminder':return '梦想提醒';
      case 'taskChatReminder': return '行动提醒';
      case 'past': case 'chatFavorites': return '曾经';
      case 'historySources':return '来源管理';
      case 'traceEdit':return this.route.id?'修正时迹':'补记时迹';
      case 'proactive': return '主动消息';
      case 'myLife': return '我的生活';
      case 'myLifeQuestion': return '认识我的生活';
      case 'myLifeProfile': return '生活情况';
      case 'myLifeRecommend': return this.route.id==='profile'?'生活建议':'选择需要的帮助';
      case 'myLifePending': return '待配置';
      case 'myLifeConfigured': return '已交代的事情';
      case 'myLifeSceneGroup': return sceneDiscoveryTitle(this.route.id);
      case 'myLifeAll': return this.route.id==='all'?'全部生活场景':this.route.id==='tool'?'生活工具':'更多生活委托';
      case 'myLifeTopic': case 'myLifePlan': case 'myLifeSample': return myLifePageTitle(this.route.id);
      case 'myLifeGroups': return this.route.id==='changes'?'生活变化':'从困扰开始';
      case 'sceneMaintenance': return '本机维护';
      case 'sceneMaintenanceInstances': case 'sceneInstances': return sceneNativeScene(this.route.id.split('|')[0])?.name??'选择实例';
      case 'presetHome': return '提醒我';
      case 'inspectionHome': return '逐项核实';
      case 'inspectionNew': return '新建核实规则';
      case 'inspectionRule': return '核实清单';
      case 'inspectionObject': return '原对象';
      case 'presetLibrary': return '生活预设';
      case 'presetSetup': return plusSetupEnabled(this.route.id.split('|')[0])?'交代一件事':lifePreset(this.route.id.split('|')[0])?.title??'提醒设置';
      case 'plusSetupSuccess': return this.plusSavedTool?'生活工具':'交代一件事';
      case 'presetCase': return '提醒详情';
      case 'presetEngine': {const row=this.lifeEngine.presets?.find(p=>p.id===this.route.id);return row?enginePresetTitle(this.lifeEngine,row):'生活预设';}
      case 'presetRule': return '还款计划';
      case 'search': return this.route.id?'搜索当前聊天':'搜索';
      case 'chatVoice':return '录制语音';
      case 'chatMessage': return '消息详情';
      case 'chatReminderFrom': return '消息提醒';
      case 'chatPlaceFrom': return '更新物品位置';
      case 'chatAction': return this.route.id.startsWith('forward|')?'转发引用':this.route.id.startsWith('move|')?'移动消息':'管理消息';
      case 'chatCleanup': return '清理文件助手';
      case 'chatShortcuts': return '自定义快捷工具';
      case 'chatSettings': return '聊天设置';
      case 'hiddenChats': return '隐藏的聊天';
      case 'nowReview': return '收工核对';
      case 'now': return '此刻';
      case 'task': return '事项详情';
      case 'trace': return '时迹详情';
      case 'futureCatalog': return '全部问题';
      case 'futureManage': return '管理观察';
      case 'futureManageOne': return '管理这项观察';
      case 'futureCustom': return '添加自己的观察';
      case 'futureCalendar': return '四季和特别的日子';
      case 'futureSurvey': return '可选问卷';
      case 'futureSurveyDone': return '问卷到这里就好';
      case 'futureLegacyHistory': return '历次旧版回答';
      case 'futureTools': case 'futureToolDetail': return '记录工具';
      case 'futureTopic': return '生活观察';
      case 'question': case 'futureSurveyQuestion': return '回答问题';
      case 'futureTrial':return '临时试算';
      case 'futureReview': case 'futureSurveyReview': return '确认这次设想';
      case 'futureSaved': case 'futureSurveySaved': return '已保存的设想';
      case 'futureSnapshot': return '当时的回答';
      case 'legacyAnswer': return '旧版设想';
      case 'answers': return '历次回答';
      case 'budget': return '时间余额';
      case 'budgetEdit': return '编辑本周规划';
      case 'budgetActual':return '该周实际时迹';
      case 'budgetVersion': return '规划版本';
      case 'newRoom': return '新建空间';
      case 'newDrawer': return '新建抽屉';
      case 'editDrawer': return '编辑抽屉';
      case 'newTask': return '新建事项';
      case 'editTask': return '编辑事项';
      case 'newGoal': case 'newDreamGoal': return '新建目标';
      case 'dreamBrowse': return '梦想图鉴';
      case 'dreamMine': return '我的梦想';
      case 'dreamReflect': return '反向取舍';
      case 'dreamStage': return '阶段梦想';
      case 'dreamMap': return '完整梦想版图';
      case 'deriveDream': return '由此想到';
      case 'dream': return '梦想';
      case 'goalLinks': case 'dreamLinks': return '管理关联';
      case 'goalMeasure': return '目标成果计量';
      case 'futureSources': return '关联聊天记录';
      case 'futureBind': return '选择记录工具';
      case 'futureInvites': return '观察邀请设置';
      case 'futureInviteBudget': return '生活观察邀请';
      case 'futureChatTools': return '观察记录工具';
      case 'futureRecord': return '记录这次经历';
      case 'futureInviteCard': return '观察邀请';
      case 'futureFact': return '真实记录';
      case 'futureFactEdit': return '编辑记录';
      case 'newDream': return '写下梦想';
      case 'editDream': return '编辑梦想';
      case 'habit': return '习惯详情';
      case 'newHabit': return '新建习惯';
      case 'editHabit': return '编辑习惯';
      case 'editNote': return '编辑记录';
      case 'inbox': return '收信箱';
      case 'mailLetter': return '读信';
      case 'letterCompose': return '写给未来';
      case 'letterSchedule': return '预约详情';
      case 'letterSchedules': return '预约信件';
      case 'inboxPrefs': return '来信偏好';
      case 'letterMonth': return '当月记录';
      default: return '想做的事';
    }
  }
  private showDiary = (): void => {
    const day = this.route.id;
    const previous = this.trail[this.trail.length - 1];
    this.placeRoute('diaryRead',day);
    // Editing an already open letter should return to the mailbox, not another copy of the letter.
    if (previous?.page === 'diaryRead' && previous.id === day) this.trail.pop();
  };
  @Builder header() {
    if (this.home()) {
      Row() {
        Column({ space: 3 }) {
          if (this.route.page === 'chat') Text('THIS LIFE / 此生').fontSize(10).fontWeight(FontWeight.Bold).fontColor(designTone(this.designPrefs.tone).muted).letterSpacing(1.5)
          Text(this.tab().label).fontSize(36).fontColor(designTone(this.designPrefs.tone).ink).fontFamily(this.route.page === 'future' ? FUTURE_SERIF : 'serif')
          if (this.route.page === 'chat') Text(this.todayCaption()).fontSize(12).fontColor(designTone(this.designPrefs.tone).muted).margin({ top: 3 })
        }.alignItems(HorizontalAlign.Start).layoutWeight(1)
        if (this.route.page === 'chat') {
          Row({ space: 4 }) {
            LifeIconButton({ picture: 'mail', label: '收信箱', controlId: 'inbox-entry', amount: letterUnread(this.journal), action: () => this.open('inbox','') })
            LifeIconButton({ picture: 'settings', label: '设置', controlId: 'settings-entry', action: () => this.open('settings','') })
            LifeIconButton({ picture: 'plus', label: '新建空间', controlId: 'new-room', action: () => this.open('newRoom','') })
          }
        } else if (this.route.page === 'drawers') {
          LifeIconButton({ picture: 'plus', label: '新建抽屉', action: () => this.open('newDrawer','') })
        }
      }.width('100%').constraintSize({ maxWidth: 720 }).padding({ left: 20, right: 20, top: 12, bottom: 16 })
        .alignItems(VerticalAlign.Top)
    } else if (this.inChat()) {
      Row({ space: 7 }) {
        LifeIconButton({ picture: 'back', label: '返回', action: this.back })
        LifePortrait({ kind: this.roomArt(this.activeRoom()), edgeSize: 36 })
        Text(this.title()).fontSize(designSize(this.designPrefs.size).body + 4).fontWeight(FontWeight.Bold).fontColor(designTone(this.designPrefs.tone).ink).maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis }).layoutWeight(1)
        LifeIconButton({ picture: 'calendar', label: '历史回顾', controlId: 'history-entry', action: () => this.open('past','') })
        LifeIconButton({ picture: 'more', label: '聊天选项', controlId: 'room-options', action: () => this.open('roomActions',this.activeRoom()) })
      }.width('100%').height(59).padding({ left: 10, right: 10 }).backgroundColor(designTone(this.designPrefs.tone).surface).border({ width: { bottom: 0.5 }, color: designTone(this.designPrefs.tone).line })
    } else if (this.isSettings()) {
      Row({ space: 8 }) {
        if (this.route.page !== 'settings') LifeIconButton({ picture: 'back', label: '返回', action: this.back })
        Text(this.title()).fontSize(24).fontFamily((this.route.page.toLowerCase().includes('dream') || this.route.page === 'newDreamGoal') ? 'sans-serif' : 'serif').fontColor(designTone(this.designPrefs.tone).ink).layoutWeight(1)
        LifeIconButton({ picture: 'settingsClose', label: '关闭设置', controlId: 'settings-close', action: this.closeSettings })
      }.width('100%').constraintSize({ maxWidth: 720, minHeight: 62 }).padding({ left: 16, right: 16 })
        .border({ width: { bottom: 0.5 }, color: designTone(this.designPrefs.tone).line })
    } else {
      Row({ space: 7 }) {
        LifeIconButton({ picture: 'back', label: '返回', action: this.back })
        Text(this.title()).fontSize(23).fontFamily(this.route.page.startsWith('future') || this.route.page === 'question' || this.route.page === 'answers' || this.route.page === 'legacyAnswer' ? FUTURE_SERIF : 'serif').fontColor(designTone(this.designPrefs.tone).ink).maxLines(1)
          .textOverflow({ overflow: TextOverflow.Ellipsis }).layoutWeight(1)
        if (this.route.page === 'diaryEdit' && this.diarySaveVisible) {
          LifeAction({label:'保存日记',primary:true,controlId:'diary-save',action:() => this.saveDiary()})
        }
      }.width('100%').constraintSize({ maxWidth: 720, minHeight: 58 }).padding({ left: 14, right: 20 })
    }
  }
  @Builder pastTab(label:string,page:string,id:string) {
    Button(label,{type:ButtonType.Capsule}).layoutWeight(1).height(44).padding(0).id(id)
      .fontSize(designSize(this.designPrefs.size).body).fontWeight(this.route.page===page?FontWeight.Medium:FontWeight.Regular)
      .fontColor(this.route.page===page?Color.White:designTone(this.designPrefs.tone).ink)
      .backgroundColor(this.route.page===page?designTone(this.designPrefs.tone).action:Color.Transparent)
      .clickEffect(lifeTapEffect(this.designPrefs,this.systemMotion)).onClick(()=>this.switchPast(page))
  }
  @Builder pastTabs() {
    Column() {
      Row({space:4}) {
        this.pastTab('回顾','past','past-tab-review')
        this.pastTab('收藏','chatFavorites','past-tab-favorites')
      }.padding(4).backgroundColor(designTone(this.designPrefs.tone).soft).borderRadius(26).width('100%')
    }.width('100%').constraintSize({maxWidth:720}).padding({left:20,right:20,top:4,bottom:8})
  }
  @Builder nav() {
    LifePhysicalTabs({ activeTab: this.route.page, motionPrefs: this.designPrefs,
      motionReduced: this.designPrefs.reduce || this.systemMotion === 1,
      choose: this.chooseTab })
  }
  @Builder content(){
    if(this.route.page==='chat'){
      LifePanel() {
        LifeLine({icon:'settingsData',label:'连接电脑手帐',
          detail:this.phoneState==='connected'?'已连接 · 点此管理':this.phoneState==='offline'?'已配对 · 等待重新连接':'扫码后在电脑使用，记录仍留在手机',
          controlId:'shared-notebook-entry',action:this.openSharedSetup})
      }
      ChatHome({journal:this.journal,open:(page: string, id: string) => { if (page === 'search') this.searchStart(); else this.open(page,id); }})
        .margin({ top: 12 })
    }
    else if(this.route.page==='drawers'){DrawerHome({journal:this.journal,open:this.open,dispatch:this.dispatch,initialTab:this.workTab,remember:this.rememberWorkTab})}
    else if(this.route.page==='nearPlans'||this.route.page==='goalNearPlans'){NearPlanList({journal:this.journal,
      drawerId:this.route.page==='nearPlans'?this.route.id:'',fixedGoal:this.route.page==='goalNearPlans'?this.route.id:'',open:this.open,dispatch:this.dispatch,
      registerBack:this.registerNearPlanBack,scrollTo:this.restoreRouteOffset,savedGoal:this.nearPlanGoals.get(this.route.id)??'',savedQuery:this.nearPlanQueries.get(this.route.id)??'',
      remember:(goal:string,query:string)=>{this.nearPlanGoals.set(this.route.id,goal);this.nearPlanQueries.set(this.route.id,query);}})}
    else if(this.route.page==='nearPlan'){NearPlanDetail({journal:this.journal,planId:this.route.id,open:this.open,dispatch:this.dispatch,registerBack:this.registerNearPlanBack,readOffset:this.routeOffset,scrollTo:this.restoreRouteOffset})}
    else if(this.route.page==='drawer'){DrawerContents({journal:this.journal,drawerId:this.route.id,open:this.open,dispatch:this.dispatch,initialFilter:this.drawerTabs.get(this.route.id) ?? '想做的事',remember:this.rememberDrawerTab,closeRemoved:this.back})}
    else if(this.route.page==='roomDrawers'||this.route.page==='drawerRooms'){
      ChatDrawerLinks({journal:this.journal,entity:this.route.id,fromDrawer:this.route.page==='drawerRooms',dispatch:this.dispatch,open:this.open})
    }
    else if(this.route.page==='drawerChatRecords') DrawerChatRecords({journal:this.journal,drawerId:this.route.id,open:this.open})
    else if(this.route.page==='chatCounter') ChatCounterPage({journal:this.journal,roomId:this.route.id,dispatch:this.dispatch,back:this.back})
    else if(this.route.page==='chatCountDetail') ChatCountDetail({journal:this.journal,noteId:this.route.id,dispatch:this.dispatch,open:this.open})
    else if(this.route.page==='chatOutcome') ChatGoalOutcome({journal:this.journal,roomId:this.route.id,dispatch:this.dispatch,back:this.back})
    else if(this.route.page==='habitReminder'||this.route.page==='dreamReminder'){
      TaskChatActions({journal:this.journal,taskId:this.route.id,reminder:true,objectKind:this.route.page==='habitReminder'?'habit':'dream',dispatch:this.dispatch,back:this.back})
    }
    else if(this.route.page==='taskChatComplete'||this.route.page==='taskChatReminder'){
      TaskChatActions({journal:this.journal,taskId:this.route.id,reminder:this.route.page==='taskChatReminder',dispatch:this.dispatch,back:this.back})
    }
    else if(this.route.page==='task'){TaskCard({journal:this.journal,taskId:this.route.id,open:this.open,dispatch:this.dispatch})}
    else if(this.route.page==='drawerManage'){DrawerManager({journal:this.journal,open:this.open})}
    else if(this.route.page==='newDrawer'||this.route.page==='editDrawer'||this.route.page==='newTask'||this.route.page==='editTask'||
      this.route.page==='newGoal'||this.route.page==='newDreamGoal'||this.route.page==='newDream'||
      this.route.page==='editDream'||this.route.page==='deriveDream'){
      WorkEdit({journal:this.journal,kind:this.route.page,entity:this.route.id,dispatch:this.dispatch,back:this.back,saved:this.replaceWorkEdit,
        writingDraft:this.dreamWritingDraft,offerInspirations:this.dreamFromWantHome(),exploreInspirations:this.exploreDreamInspirations})
    }
    else if (isDreamAtlasRoute(this.route.page)) {
      DreamAtlasPage({ journal:this.journal, pageName:this.route.page, focusedId:this.route.id, open:this.open, switchStep:this.switchDreamStep,
        dispatch:this.dispatch, initialBrowse:this.dreamBrowse, remember:this.rememberDreamBrowse, toTop:this.restoreRouteOffset })
    }
    else if (this.route.page==='dreamMap') { DreamOutcome({ journal:this.journal, full:true, open:this.open }) }
    else if(this.route.page==='dream'){WantDreamPage({journal:this.journal,dreamId:this.route.id,open:this.open,dispatch:this.dispatch,back:this.back})}
    else if(this.route.page==='dreamLinks'||this.route.page==='goalLinks'){
      WantRelationsPage({journal:this.journal,entityId:this.route.id,fromGoal:this.route.page==='goalLinks',open:this.open,dispatch:this.dispatch})
    }
    else if(this.route.page==='goalMeasure'){GoalMeasurePage({journal:this.journal,goalId:this.route.id,dispatch:this.dispatch})}
    else if(this.route.page==='habit'){WantHabitPage({journal:this.journal,habitId:this.route.id,open:this.open,dispatch:this.dispatch})}
    else if(this.route.page==='newHabit'||this.route.page==='editHabit'){
      WantHabitEdit({journal:this.journal,habitId:this.route.id,dispatch:this.dispatch,back:this.back,saved:(id: string) => this.replaceWorkEdit('habit',id)})
    }
    else if(this.route.page==='future'){FutureHome({journal:this.journal,open:this.open})}
    else if(this.route.page==='futureCatalog'){FutureCatalogPage({journal:this.journal,open:this.open,initialQuery:this.futureQuery,remember:this.rememberFutureQuery})}
    else if(this.route.page==='futureManage'){FutureManagePage({journal:this.journal,open:this.open})}
    else if(this.route.page==='futureCustom'){FutureCustomPage({dispatch:this.dispatch,created:this.createdFutureObservation})}
    else if(this.route.page==='futureCalendar'){FutureCalendarPage({journal:this.journal,open:this.open,begin:this.startFuture})}
    else if(this.route.page==='futureSurvey'){FutureSurveyIntro({begin:this.beginFutureSurvey})}
    else if(this.route.page==='futureSurveyDone'){
      Column({space:14}) {
        LifeHint({label:'确认保存过的回答会留在各个观察下面。'})
        LifeAction({label:'回到未来', controlId:'future-survey-finish', primary:true, action:this.exitFutureSurvey})
      }.width('100%').alignItems(HorizontalAlign.Start)
    }
    else if(this.route.page==='futureLegacyHistory'){FutureLegacyHistoryPage({journal:this.journal,open:this.open})}
    else if(this.route.page==='futureTools'){FutureToolsIndex({journal:this.journal,open:this.open})}
    else if(this.route.page==='futureToolDetail'){FutureToolDetail({journal:this.journal,sourceId:this.route.id,open:this.open})}
    else if(this.route.page==='futureTopic'||this.route.page==='futureManageOne'){
      FutureTopicPage({journal:this.journal,topicId:this.route.id,open:this.open,dispatch:this.dispatch,begin:this.startFuture,manageOnly:this.route.page==='futureManageOne'})
    }
    else if(this.route.page==='futureSources'){FutureSourcesPage({journal:this.journal,topicId:this.route.id,open:this.open,dispatch:this.dispatch})}
    else if(this.route.page==='futureBind'){FutureBindPage({journal:this.journal,topicId:this.route.id,back:this.back,dispatch:this.dispatch})}
    else if(this.route.page==='futureInvites'||this.route.page==='futureInviteBudget'){
      FutureInvitesPage({journal:this.journal,topicId:this.route.id,back:this.back,dispatch:this.dispatch,open:this.open})
    }
    else if(this.route.page==='futureChatTools'){FutureChatToolsPage({journal:this.journal,roomId:this.route.id,open:this.open})}
    else if(this.route.page==='futureRecord'||this.route.page==='futureFactEdit'||this.route.page==='futureInviteCard'){
      FutureRecordEditor({journal:this.journal,routeId:this.route.id,routeKind:this.route.page,dispatch:this.dispatch,back:this.back,open:this.open})
    }
    else if(this.route.page==='roomNote') LifeHint({label:'原聊天记录已不可用。'})
    else if(this.route.page==='futureFact'){FutureFactPage({journal:this.journal,factKey:this.route.id,dispatch:this.dispatch,open:this.open})}
    else if(this.route.page==='question'||this.route.page==='futureSurveyQuestion'){
      FutureForm({journal:this.journal,topicId:this.route.id,getDraft:this.getFutureDraft,saveDraft:this.rememberFutureDraft,preview:this.reviewFuture,
        surveyStep:this.route.page==='futureSurveyQuestion'?futureSurveyIds.indexOf(this.route.id)+1:0,surveyTotal:futureSurveyIds.length,
        skip:()=>this.nextFutureSurvey(this.route.id),leaveSurvey:this.exitFutureSurvey})
    }
    else if(this.route.page==='futureTrial') FutureForm({journal:this.journal,topicId:this.route.id,trial:true})
    else if(this.route.page==='futureReview'||this.route.page==='futureSurveyReview'){FutureReview({journal:this.journal,topicId:this.route.id,values:this.reviewValues,reviewedAt:this.reviewTime,dispatch:this.dispatch,back:this.back,saved:this.saveFuture})}
    else if(this.route.page==='answers'){FutureHistory({journal:this.journal,topicId:this.route.id,open:this.open,initial:this.answersState,remember:this.rememberAnswers})}
    else if(this.route.page==='futureSaved'||this.route.page==='futureSnapshot'||this.route.page==='futureSurveySaved'){
      FutureSnapshot({journal:this.journal,snapshotId:this.route.id,justSaved:this.route.page!=='futureSnapshot',
        inSurvey:this.route.page==='futureSurveySaved',advanceSurvey:this.nextFutureSurvey,open:this.open})
    }
    else if(this.route.page==='legacyAnswer'){LegacyFutureAnswer({journal:this.journal,snapshotId:this.route.id})}
    else if(this.route.page==='past'){PastHome({journal:this.journal,open:this.open,initial:this.pastState,remember:this.rememberPast})}
    else if(this.route.page==='trace'){TraceCard({journal:this.journal,traceId:this.route.id,dispatch:this.dispatch,open:this.open})}
    else if(this.route.page==='traceEdit') TraceEditor({journal:this.journal,traceId:this.route.id,dispatch:this.dispatch,back:this.back})
    else if(this.route.page==='historySources') HistorySourcesPage({journal:this.journal,dispatch:this.dispatch})
    else if(this.route.page==='now'||this.route.page==='nowReview'||this.route.page==='drawerChatTimer'){NowDesk({journal:this.journal,roomId:this.route.page==='drawerChatTimer'?'life':this.route.id||'life',drawerId:this.route.page==='drawerChatTimer'?this.route.id:'',dispatch:this.dispatch,back:this.back,open:this.open,beginReview:this.route.page==='nowReview'})}
    else if(this.route.page==='budget'||this.route.page==='budgetVersion'){BudgetSummary({journal:this.journal,versionId:this.route.id,open:this.open})}
    else if(this.route.page==='budgetActual') BudgetActual({journal:this.journal,selection:this.route.id,open:this.open})
    else if(this.route.page==='budgetEdit'){BudgetEditor({journal:this.journal,dispatch:this.dispatch,back:this.back})}
    else if(this.route.page==='search'){LifeSearch({journal:this.journal,roomKey:this.route.id,open:this.open,searchNotes:this.searchNotes,searchDiaries:this.searchDiaries,initial:this.searchState,remember:this.rememberSearch})}
    else if(this.route.page==='chatFavorites'){LifeSearch({journal:this.journal,roomKey:this.route.id,favorites:true,open:this.open,initial:this.favoriteState,remember:this.rememberFavorites,showAllFavorites:this.showAllFavorites})}
    else if(this.route.page==='chatVoice') ChatVoicePage({roomId:this.route.id,dispatch:this.dispatch,back:this.back})
    else if(this.route.page==='chatMessage') LifeMessageDetail({journal:this.journal,offerComputer:this.offerPhoneAttachment,noteId:this.route.id,dispatch:this.dispatch,open:this.open,back:this.back})
    else if(this.route.page==='chatAction') LifeMessageDetail({journal:this.journal,offerComputer:this.offerPhoneAttachment,noteId:this.route.id.split('|')[1],startMode:this.route.id.split('|')[0],dispatch:this.dispatch,open:this.open,back:this.back})
    else if(this.route.page==='chatReminderFrom'||this.route.page==='chatPlaceFrom')
      LifeMessageFollowup({journal:this.journal,noteId:this.route.id,placeMode:this.route.page==='chatPlaceFrom',dispatch:this.dispatch,back:this.back})
    else if(this.route.page==='chatCleanup') LifeChatCleanup({journal:this.journal,dispatch:this.dispatch})
    else if(this.route.page==='chatSettings'||this.route.page==='chatShortcuts') LifeChatSettings({journal:this.journal,roomId:this.route.id,shortcutsOnly:this.route.page==='chatShortcuts',dispatch:this.dispatch,back:this.back})
    else if(this.route.page==='hiddenChats') LifeHiddenChats({journal:this.journal,dispatch:this.dispatch})
    else if(this.route.page==='myLifeSceneGroup') SceneNativeCatalog({groupId:this.route.id,filter:this.discoveryFilter,
      update:this.filterDiscovery,choose:this.chooseScene})
    else if(this.route.page==='myLifeAll'||this.route.page==='presetLibrary'||this.route.page==='sceneMaintenance') SceneNativeCatalog({
      scope:this.route.page==='myLifeAll'?this.route.id:this.route.page==='sceneMaintenance'?'system':'all',filter:this.catalogFilter,
      update:this.filterScenes,choose:this.chooseScene,classic:this.openClassic})
    else if(this.route.page==='sceneInstances'||this.route.page==='sceneMaintenanceInstances') SceneNativeInstances({sceneId:this.route.id.split('|')[0],roomId:this.route.id.split('|')[1],
      rows:this.configuredRows(),journal:this.journal,open:this.open,selectRoom:this.selectSceneRoom})
    else if(this.route.page.startsWith('myLife')) MyLifePage({view:this.route.page,target:this.route.id,query:this.myLifeQuery,roomId:this.myLifeRoom,sceneFilter:this.catalogFilter,chooseScene:this.chooseScene,filterScenes:this.filterScenes,
      guide:this.myLifeGuide,configured:this.myLifeRows(),history:this.myLifeHistory,open:this.open,back:this.back,save:this.saveMyLife,
      search:(text:string)=>{this.myLifeQuery=text;this.catalogFilter=sceneNativeFilter();},openPreset:this.myLifePreset,resetScroll:()=>this.restoreRouteOffset(0),
      finishQuestions:()=>this.placeRoute('myLifeRecommend','profile'),showHistory:(history:boolean)=>{this.myLifeHistory=history;}})
    else if(this.route.page==='presetHome') LifeReminderHome({roomId:this.route.id,roomTitle:this.roomTitle(this.route.id),reminders:this.presetReminders,journal:this.journal,engine:this.lifeEngine,open:this.open,
      notifyStatus:this.presetNotifyStatus,testFeedback:this.presetTestFeedback,notifySettings:this.presetNotificationSettings,testNotification:this.presetNotificationTest})
    else if(this.route.page==='inspectionHome') LifeInspectionPage({mode:'home',target:this.route.id,engine:this.lifeEngine,dispatch:this.dispatch,open:this.open})
    else if(this.route.page==='inspectionNew') LifeInspectionPage({mode:'new',target:this.route.id,engine:this.lifeEngine,dispatch:this.dispatch,open:(page:string,id:string)=>this.placeRoute(page,id)})
    else if(this.route.page==='inspectionRule') LifeInspectionPage({mode:'rule',target:this.route.id,engine:this.lifeEngine,dispatch:this.dispatch,open:this.open})
    else if(this.route.page==='inspectionObject') LifeInspectionPage({mode:'object',target:this.route.id,engine:this.lifeEngine,dispatch:this.dispatch,open:this.open})
    else if(this.route.page==='plusSetupSuccess') PlusSetupSuccess({heading:this.plusSavedTitle,roomName:this.roomTitle(this.plusSavedRoom),tool:this.plusSavedTool,
      view:()=>this.followPlusSetup(this.plusSavedPage,this.plusSavedId),chat:()=>this.followPlusSetup('room',this.plusSavedRoom),back:this.back})
    else if(this.route.page==='presetSetup'&&lifePreset(this.route.id.split('|')[0])?.kind==='engine') EnginePresetSetup({sourceSceneId:this.route.id.split('|')[2]??'',presetId:this.route.id.split('|')[0],roomId:this.route.id.split('|')[1],
      roomTitle:this.roomTitle(this.route.id.split('|')[1]),journal:this.journal,engine:this.lifeEngine,notifyStatus:this.presetNotifyStatus,dispatch:this.dispatch,back:this.back,open:this.openNewPreset,hasSceneInstances:this.hasSceneInstances,viewSceneInstances:this.viewSceneInstances,
      plusMode:!!this.route.id.split('|')[2]||plusSetupEnabled(this.route.id.split('|')[0]),initialDraft:this.myLifeGuide.setupDrafts?.[this.route.id],saveDraft:this.savePlusDraft,plusSaved:this.finishPlusSetup})
    else if(this.route.page==='presetSetup'&&plusSetupEnabled(this.route.id.split('|')[0])) PlusLegacySetup({sourceSceneId:this.route.id.split('|')[2]??'',presetId:this.route.id.split('|')[0],initialRoom:this.route.id.split('|')[1],
      journal:this.journal,noticeStatus:this.presetNotifyStatus,initialDraft:this.myLifeGuide.setupDrafts?.[this.route.id],dispatch:this.dispatch,back:this.back,saveDraft:this.savePlusDraft,saved:this.finishPlusSetup,hasSceneInstances:this.hasSceneInstances,viewSceneInstances:this.viewSceneInstances})
    else if(this.route.page==='presetEngine') EnginePresetDetail({instanceId:this.route.id,journal:this.journal,engine:this.lifeEngine,reminders:this.presetReminders,dispatch:this.dispatch,open:this.open,
      registerBack:this.registerEngineFormBack,readOffset:this.routeOffset,scrollTo:this.restoreRouteOffset})
    else if(this.route.page==='presetSetup') LifePresetSetup({sourceSceneId:this.route.id.split('|')[2]??'',presetId:this.route.id.split('|')[0],roomId:this.route.id.split('|')[1],
      roomTitle:this.roomTitle(this.route.id.split('|')[1]),notifyStatus:this.presetNotifyStatus,dispatch:this.dispatch,saved:this.presetSaved})
    else if(this.route.page==='presetCase'||this.route.page==='presetRule') LifePresetDetail({targetId:this.route.id,ruleOnly:this.route.page==='presetRule',reminders:this.presetReminders,dispatch:this.dispatch,open:this.open})
    else if(this.route.page==='proactive'){ProactiveEditor({journal:this.journal,dispatch:this.dispatch,back:this.back})}
    else if (this.route.page === 'daily') LifeDailyDoor({ journal: this.journal, open: this.open })
    else if (this.route.page === 'diaryEdit') LifeDiaryEditor({ journal: this.journal, pageId: this.route.id, dispatch: this.dispatch,
      initialSources: this.pendingDiarySources, resume:this.diaryReturn, openOriginal:this.openDiaryOriginal, readOffset:this.routeOffset, scrollTo:this.restoreRouteOffset, afterSave: this.showDiary, leave: this.popRoute, registerFlush: this.registerDiaryFlush, showSave: this.showDiarySave })
    else if (this.route.page === 'diaryRead') LifeDiaryLetter({ journal: this.journal, pageId: this.route.id, open: this.open })
    else if (this.route.page === 'diaryHistory') DiaryHistory({ journal: this.journal, specialty: this.route.id === 'special', open: this.open })
    else if (this.route.page === 'diaryFormats') DiaryFormatList({ journal: this.journal, staged:this.diarySettingsDraft,open: this.open })
    else if (this.route.page === 'diaryPreview') DiaryFormatPreview({ journal: this.journal, staged:this.diarySettingsDraft,templateId: this.route.id, open: this.open, dispatch: this.stageDiaryFormat, finish: this.finishDiaryFormat })
    else if (this.route.page === 'diaryCustom') DiaryCustomFormat({ journal: this.journal, staged:this.diarySettingsDraft,templateId: this.route.id, dispatch: this.stageDiaryFormat, finish: this.finishDiaryFormat })
    else if (this.route.page === 'diarySpecial') DiarySpecial({ journal: this.journal, day: this.route.id, dispatch: this.dispatch, created: (id: string) => this.placeRoute('diaryEdit',id) })
    else if (this.route.page === 'diaryMaterial' || this.route.page === 'diaryReviewMaterial') DiaryMaterialPicker({ journal: this.journal, day: this.route.id,
      readOnly:this.route.page==='diaryReviewMaterial', open:this.open, insert:this.insertDiaryMaterial,dispatch:this.dispatch,
      saveBack:this.registerStandalonePicker,openOriginal:this.openStandaloneOriginal,readOffset:this.routeOffset,scrollTo:this.restoreRouteOffset,resume:this.standalonePickerReturn })
    else if (this.route.page === 'diarySource') DiarySourceDetail({journal:this.journal,sourceId:this.route.id,dispatch:this.dispatch,open:this.open})
    else if (this.route.page === 'diarySettings' || this.route.page === 'diarySources') DiarySettings({ journal: this.journal,staged:this.diarySettingsDraft,storePreferences:this.storeDiaryPreferences,sources: this.route.page === 'diarySources', dispatch: this.dispatch, open: this.open, back: this.back })
    else if (this.route.page === 'inbox') LifeInbox({journal:this.journal,initial:this.inboxPosition,open:this.open,remember:this.setInboxPosition})
    else if (this.route.page === 'mailLetter') LifeLetter({journal:this.journal,letterId:this.route.id,dispatch:this.dispatch,open:this.open})
    else if (this.route.page === 'letterCompose') LifeLetterCompose({journal:this.journal,contextKey:this.route.id,dispatch:this.dispatch,
      register:this.registerLetterFlush,unregister:this.unregisterLetterFlush,scheduled:this.showScheduled})
    else if (this.route.page === 'letterSchedule') LifeLetterSchedule({journal:this.journal,scheduleId:this.route.id,dispatch:this.dispatch,open:this.open})
    else if (this.route.page === 'letterSchedules') LifeLetterSchedules({journal:this.journal,history:this.scheduleHistory,
      selectTab:(history:boolean)=>{this.scheduleHistory=history;},open:this.open})
    else if (this.route.page === 'inboxPrefs') LifeLetterPreferences({journal:this.journal,dispatch:this.dispatch,back:this.back})
    else if (this.route.page === 'letterMonth') LifeLetterMonth({journal:this.journal,monthKey:this.route.id,open:this.open})
    else if (this.isSettings()) {
      LifeNativeSettings({ section: this.route.page, prefs: this.designPrefs, systemMotion: this.systemMotion,
        storageIssue: this.designStorageIssue, buildVersion: this.appVersion, open: this.open, back: this.back, save: this.saveDesign })
    } else if (this.route.page === 'roomActions') {
      LifePanel({ heading: this.roomTitle(this.route.id) }) {
        LifeLine({icon:'search',label:'搜索当前聊天',action:()=>this.open('search',this.route.id)})
        LifeLine({icon:'star',label:'本聊天的收藏',controlId:'room-favorites-entry',action:()=>this.open('chatFavorites',this.route.id)})
        LifeLine({label:'聊天名称、背景与授权',action:()=>this.open('chatSettings',this.route.id)})
        if(this.route.id==='files') LifeLine({icon:'files',label:'清理未保留附件',action:()=>this.open('chatCleanup','')})
        else if(this.route.id!=='life') LifeLine({label:'从聊天列表隐藏',action:()=>{
          if(this.dispatch({op:'hide_chat',roomId:this.route.id,done:true}).code==='OK'){this.trail=[];this.placeRoute('chat','',this.rootOffsets.get('chat')??0,-1);}
        }})
        LifeLine({ icon: 'clock', label: '此刻', action: () => this.open('now',this.route.id) })
        if (canConnectRoom(this.journal,this.route.id)) {
          LifeLine({ icon: 'bell', label: '提醒我', controlId:'room-preset-entry', action: () => this.open('presetHome',this.route.id) })
          LifeLine({ icon: 'drawers', label: '关联抽屉', detail: String(linkedDrawers(this.journal,this.route.id).length)+' 个', controlId: 'room-drawers', action: () => this.open('roomDrawers',this.route.id) })
          LifeLine({ icon: 'count', label: '计数器', action: () => this.open('chatCounter',this.route.id) })
        }
        if (this.route.id === 'life') LifeLine({ icon: 'bell', label: '主动消息', action: () => this.open('proactive','') })
      }
    }
    else{JournalForm({journal:this.journal,kind:this.route.page,entity:this.route.id,dispatch:this.dispatch,back:this.back})}
  }
  @Builder pageShell() {
    Column() {
      if (this.sharedStorageIssue) {
        LifeHint({label:this.sharedStorageIssue})
        LifeAction({label:'重试',action:()=>this.loadNotebookMode()})
      } else if (this.sharedBinding) {
        SharedNotebookPanel({initial:this.sharedBinding, activated:this.activateShared, closeBeforePair:()=>{this.sharedSetup=false;},
          registerBack:(action:()=>boolean)=>{this.handleSharedBack=action;}})
      } else if (this.sharedSetup) {
        PhoneWorkbenchPanel({state:this.phoneState,statusText:this.phoneStatusText,connect:this.phoneConnect,disconnect:this.phoneDisconnect,closePage:()=>{this.sharedSetup=false;}})
      } else if (this.storageError) {
        LifeHint({ label: this.storageError })
        LifeAction({ label: '重新读取', action: () => this.load() })
      } else {
        this.header()
        if (this.inPastHub()) this.pastTabs()
        if (this.inChat() && this.activeRoom()) {
          if (this.journal.clock?.room !== this.activeRoom()) {
            NowStrip({ journal: this.journal, compactChat: true, controlId: 'chat-now-strip', action: () => this.open('now',this.activeRoom()) })
              .constraintSize({ maxWidth: 680 })
          }
          ForEach([this.route], (r: LifeRoute) => {
            Column() {
              LifeChat({ roomId: this.activeRoom(), focusNoteId: r.page === 'roomNote' ? r.id : '', resumeNoteId: this.resumeChatAnchor,
                roomTitle: this.title(), journal: this.journal, presetReminders:this.presetReminders, engine:this.lifeEngine, offerComputer:this.offerPhoneAttachment, beginPicker:this.beginChatPicker, endPicker:this.endChatPicker, showIntro: this.lifeIntroVisible, dispatch: this.dispatch, open: this.open,
                getDraft: this.loadDraft, saveDraft: this.saveDraft, getReply:this.loadReply, saveReply:this.rememberReply, noteVisible: this.noteVisible,
                registerPanelBack: (action: () => boolean) => { this.chatPanelBack = action; } })
            }.layoutWeight(1).width('100%').translate({ x: this.pageDisplacement * this.pageDirection * 9 })
          }, (r: LifeRoute): string => r.page + ':' + r.id)
        } else {
          ForEach([this.route], (r: LifeRoute) => {
            Scroll(this.routeScroll) {
              Column() { this.content() }.width('100%').constraintSize({ maxWidth: 720 })
                .padding({ left: this.isSettings() ? 16 : 20, right: this.isSettings() ? 16 : 20, top: this.isSettings() ? 16 : 6, bottom: 20 })
            }.id('life-page-scroll').layoutWeight(1).width('100%').align(Alignment.Top).scrollBar(BarState.Off)
              .initialOffset({ yOffset: this.routeInitialOffset })
              .edgeEffect(lifeScrollEdge(this.designPrefs, this.systemMotion), LIFE_SCROLL_EDGE_OPTIONS)
              .translate({ x: this.pageDisplacement * this.pageDirection * 9, y: this.pageDirection === 0 ? this.pageDisplacement * 4 : 0 })
          }, (r: LifeRoute): string => r.page + ':' + r.id)
        }
        if (this.home()) {
          Column({ space: 8 }) {
            NowStrip({ journal: this.journal, workMode: this.route.page === 'drawers', action: () => this.open('now','life') })
            this.nav()
          }.width('100%').constraintSize({ maxWidth: 720 }).padding({ left: 20, right: 20, bottom: 5 })
        }
      }
    }.width('100%').height('100%').clip(true).backgroundColor(designTone(this.designPrefs.tone).canvas)
      .accessibilityLevel(this.chatPhotoPreviewUri ? 'no-hide-descendants' : 'auto')
  }
  build() {
    Stack() {
      this.pageShell()
      if (this.chatPhotoPreviewUri) {
        ChatPhotoPreview({uri: this.chatPhotoPreviewUri, dismiss: this.closeChatPhoto})
      }
    }.width('100%').height('100%')
  }
}
