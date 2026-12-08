import { plusDefaultTravelItems } from './PlusTravelPlan.ts';
import { PLUS_V02_BATCH3, batch3Forms } from './PlusBatch3Catalog.ts';
import type { LifePreset } from './LifePresets';

export type PresetFieldKind='text'|'number'|'date'|'drawer'|'room'|'choice'|'policies'|'task'|'dreams'|'objects'|'longtext'|'roomNote'|'travelItems'|'planList'|'areaList'|'multiChoice'|'places'|'objectOne'|'presetLink'|'presetLinks'|'timeSlots'|'shares';
export interface PresetOption { id:string; label:string }
export interface PresetDayRange { min:number; max:number }
export interface PresetField { key:string; label:string; kind:PresetFieldKind; initial?:string; optional?:boolean; options?:PresetOption[]; dayRange?:PresetDayRange }
export function presetDaysInRange(raw:string,range:PresetDayRange):boolean {
  const v=raw.trim(),n=Number(v);
  return /^\d+(\.0+)?$/.test(v)&&Number.isSafeInteger(n)&&n>=range.min&&n<=range.max;
}
// Only an action field with an actual-time default can use the supplement-time control.
export function presetUsesRecordedTime(field:PresetField):boolean {
  return field.kind==='date'&&(field.initial==='now'||field.initial==='keep');
}
export interface PresetAction { id:string; label:string; fields:PresetField[]; targetId?:string }
export interface EnginePreset extends LifePreset { kind:'engine'; setup:PresetField[] }
const D=(key:string,label:string,optional:boolean=false,initial?:string):PresetField=>({key,label,kind:'date',optional,initial});
const N=(key:string,label:string,initial?:string,optional:boolean=false):PresetField=>({key,label,kind:'number',initial,optional});
const T=(key:string,label:string,optional:boolean=false,initial?:string):PresetField=>({key,label,kind:'text',optional,initial});
const C=(key:string,label:string,options:PresetOption[],initial?:string):PresetField=>({key,label,kind:'choice',initial,options});
const chooseDrawer:PresetField={key:'drawer',label:'计时归入抽屉',kind:'drawer'};
const reminder=D('at','第一次检查时间');
const people:PresetOption[]=[{id:'owner',label:'我'},{id:'helper',label:'家人／朋友'},{id:'provider',label:'维修人员'}];
export const presetUnits:PresetOption[]=[{id:'kg',label:'kg'},{id:'g',label:'g'},{id:'mg',label:'mg'}];
const weight=C('unit','单位',presetUnits,'kg');
const mk=(id:string,benchmark:string,title:string,category:string,icon:string,summary:string,keywords:string,setup:PresetField[]):EnginePreset=>
  ({id,benchmark,kind:'engine',title,category,icon,summary,keywords,dateLabel:'',setup});
const advance=T('advance','提前提醒的天数（用顿号或逗号分隔，到期当天也会提醒）',true,'7、1');
const followAt=D('followAt','第一次跟进时间');
const repeat=N('days','建议再次跟进间隔（天）','3');
const trialRenew=C('renewal','试用结束时自动续费？',[{id:'unknown',label:'还不确定'},{id:'yes',label:'会自动续费'},{id:'no',label:'不会自动续费'}],'unknown');
const soil=C('result','土壤情况',[{id:'dry',label:'偏干'},{id:'moist',label:'仍湿'},{id:'unknown',label:'不确定'}],'unknown');
const recover=C('result','恢复验证结果',[{id:'verified',label:'可恢复'},{id:'partial',label:'部分可恢复'},{id:'failed',label:'未通过'},{id:'untested',label:'还没验证'}],'untested');
const wordsTime=D('at','实际记录时间',false,'now');
const currencyField=C('currency','币种',[{id:'CNY',label:'人民币 CNY'},{id:'USD',label:'美元 USD'},{id:'EUR',label:'欧元 EUR'}],'CNY');
const memo:PresetField={key:'memo',label:'想写点什么（选填）',kind:'longtext',optional:true};
const feeling=C('feeling','今天的感受',[{id:'happy',label:'开心'},{id:'calm',label:'平静'},{id:'tired',label:'疲惫'},{id:'irritated',label:'烦躁'},{id:'sad',label:'难过'},{id:'mixed',label:'复杂'}]);
const place:PresetField={key:'place',label:'存放位置（不确定可留空）',kind:'places',optional:true};
export const ENGINE_PRESETS:EnginePreset[]=[
  mk('LS-166','LC05','洗衣服','家务','clock','从实际启动洗衣机开始等待，到点提醒晾晒，不替你确认完成。','洗衣 晾衣 清单 被动等待',[N('minutes','默认洗衣档位（分钟）','45'),T('otherMinutes','其他常用档位（分钟，逗号分隔）',true),{key:'drawer',label:'主动家务的计时抽屉（可选）',kind:'drawer',optional:true}]),
  mk('LS-249','LC06','猫粮库存','照护','files','盘点、记消耗和实收。下单不增加库存。','宠物 猫粮 库存 阈值 补货',[T('stockUnit','平时用什么单位数？',true),{key:'scope',label:'你想记录哪一种库存？',kind:'choice',optional:true,options:[{id:'all',label:'全部剩余量'},{id:'sealed',label:'未开封的储备'}]},N('grams','现在还有多少？不知道可留空',undefined,true),N('threshold','低于多少时提醒购买？'),N('days','盘点结果有效几天？','7')]),
  mk('LS-299','LC07','汽车保养','出行','clock','时间或累计里程先达到就提醒，同一次保养不重复开单。','车 车辆 里程 维修',[D('at','上次保养时间',false,'now'),N('km','上次保养总里程（公里）'),N('days','间隔天数','180'),N('threshold','间隔里程（公里）','5000')]),
  mk('LS-354','LC08','护照到期','证件','note','各提前量只提醒一次；办理中不改有效期，拿到新证才开启下一期。','签证 证件 更新 预警',[D('end','证件有效期'),T('leads','提前几天核实（可用顿号分隔，0 表示当天）',true,'30、7、1')]),
  mk('LS-108','LC09','旅行前准备','出行','files','为每项准备设定提前时间。改期只移动未完成事项。','行李 旅游 清单 出发 改期',[D('at','计划出发时间'),{key:'items',label:'出发之前，要准备什么？',kind:'travelItems',optional:true,initial:JSON.stringify(plusDefaultTravelItems())}]),
  mk('LS-128','LC10','创作断点恢复','创作','note','选定一个抽屉，按原有时迹累计；开始时引用当前聊天的上次断点。','创作 项目 计时 中断 继续',[chooseDrawer]),
  mk('LS-334','LC11','未来 30 天财务简报','财务','note','按币种分列应付、应收和金额未知的义务。只汇总，不付款。','财务 应付 应收 汇总',[reminder,N('days','每隔几天提醒查看','7')]),
  mk('LS-272','LC12','食品临期检查','家务','files','逐批登记，同名也分开。临期合并提醒；没填日期的单列。','食品 保质期 临期 牛奶',[reminder,N('days','提前几天检查','3')]),
  mk('LS-046','LC13','联系父母','关系','bell','久无已确认记录时轻声提醒。未接通不计，缺记录不等于没联系。','父母 电话 见面 联系',[reminder,
    {key:'days',label:'多久没有联系记录才提醒（天）',kind:'number',initial:'14',dayRange:{min:1,max:3650}},
    {key:'cooldown',label:'两次提醒至少间隔（天）',kind:'number',initial:'7',dayRange:{min:1,max:365}}]),
  mk('LS-152','LC14','灵感召回','创作','note','仅在你选的聊天找旧文字，没有符合条件的就不提醒。','灵感 召回 历史 梦想',[reminder,{key:'source',label:'允许召回的聊天',kind:'room'},N('days','内容至少已过去（天）','180'),N('cooldown','两次召回间隔（天）','7')]),
  mk('LS-079','LC15','轮班收工提醒','工作','clock','逐班录入，支持跨日和调班；计划与实际收工可以独立提醒。','轮班 倒班 夜班 收工',[N('planned','计划下班后几分钟提醒（留空关闭）','30',true),N('actual','实际收工后几分钟提醒（留空关闭）',undefined,true)]),
  mk('LS-136','LC16','阅读进度','学习','books','记录读到的最高页码；回读只计时。达到目标后由你确认读完。','读书 页码 回读 重读 计时',[N('pages','目标页数'),chooseDrawer]),
  mk('LS-370','LC17','更换主力电脑','设备','files','设备身份独立；换机可选择重设备份，不迁移旧保修与维修事实。','电脑 换机 保修 备份',[T('name','当前主力电脑'),D('end','保修截止（可不填）',true),D('at','首次备份提醒（可不填）',true)]),
  mk('LS-416','LC18','旅行模式','出行','bell','只静默当前聊天中明确选中的日常提醒；选择要交接的照护提醒。','旅行 暂停 照护 模式',[D('at','开始时间',false,'now'),D('end','结束时间'),{key:'policies',label:'选择本聊天的提醒规则',kind:'policies'}]),
  mk('LS-034','LC19','长期测量记录','健康','note','保留原始单位，可更正某一笔；按窗口计算平均，缺失日不填 0。','体重 测量 更正 统计',[N('days','统计最近多少天','7')]),
  mk('LS-384','LC20','设备维修','设备','bell','跟进外部维修，可转交；收回时一并记录执行人、费用和保修。','维修 送修 交接 保修',[T('name','送修设备'),N('days','隔几天跟进','4'),T('vendor','维修方（可后补）',true),D('followAt','第一次跟进时间',true),{...currencyField,optional:true}]),
  mk('LS-279','','借出物品','物品','files','记下借给谁。约定归还和下次询问是两回事。','借出 归还',[T('contact','借给谁'),D('start','实际借出时间',false,'now'),D('end','约定归还时间（可留空）',true),followAt,repeat]),
  mk('MY-waiting','','等待回复','关系','bell','到你选择的时间问一句；收到后由你结束跟进。','回复 确认 结果 承诺',[T('contact','等待谁的回复'),T('content','在等哪件事的回复',true),{key:'note',label:'关联这个聊天里的原消息（选填）',kind:'roomNote',optional:true},followAt,repeat]),
  mk('LS-096','','客户反馈跟进','工作','bell','每次跟进对应一个版本，不把后来一轮当成上一轮的结果。','客户 反馈 版本 验收',[T('contact','客户或反馈人'),T('version','交付版本'),D('start','实际发送时间',false,'now'),followAt,repeat]),
  mk('LS-342','','试用结束与续费','财务','note','分别记住试用结束和最晚取消时间；只提醒，不替你取消或续费。','试用 取消 续费',[D('end','试用结束时间'),D('cutoff','最晚取消时间（可留空）',true),trialRenew,T('amount','预计续费金额（留空为未知）',true),{...currencyField,optional:true},advance]),
  mk('LS-285','','租约续签','家务','note','分别核实通知期限和租约到期；确认新租期后保留旧租期。','租约 续签 房东 搬离',[D('end','本期租约到期时间'),D('cutoff','约定通知期限（可留空）',true),advance]),
  mk('MY-deadline','','重要期限','日常','bell','对你明确填入的到期时间分阶段提醒。','保险 合同 域名 保修 到期',[D('end','截止时间'),advance]),
  mk('MY-gameevent','','游戏限时活动','日常','clock','填写公告时间和 UTC 偏移；不指定时区则用本机时间。不会读取游戏或自动兑换。','游戏 卡池 活动 兑换码',[T('contact','游戏名称'),D('end','官方截止时间（填公告上的时间）'),T('zone','官方时区 UTC 偏移（例如 +09:00、Z，可留空）',true),T('content','活动或兑换说明（选填）',true),advance]),
  mk('LS-233','','植物养护','家务','clock','定期查土壤；确认检查与确认浇水分别记录。','植物 土壤 浇水',[D('followAt','第一次检查时间'),N('days','检查间隔（天）','7')]),
  mk('LS-368','','备份恢复性检查','设备','files','只跟进恢复验证，不替你读取、覆盖或恢复文件。','备份 恢复 验证 文件',[D('followAt','第一次验证时间'),N('days','验证间隔（天）','30'),T('items','自选核实项（用顿号分隔，可留空）',true)]),
  mk('LS-121','','项目结束复盘','工作','files','实际完成才开始算复盘时间；一次计时结束不等于项目完成。','复盘 收尾 项目',[
    {key:'task',label:'关联事项（选填；不选则手动确认结束）',kind:'task',optional:true},
    {...chooseDrawer,label:'关联抽屉（选填）',optional:true},N('delay','确认结束多久后提醒（天）','1'),T('reference','资料索引或备注（选填）',true)]),
  mk('LS-376','','收藏品盘点','物品','files','选已有实物逐件盘点。未核实的物品会继续留在清单里。','收藏 盘点 实物',[
    {key:'objects',label:'选已有实物（可多选）',kind:'objects'},C('position','核实范围',[{id:'status',label:'只核实在不在位'},{id:'location',label:'核实在位与存放位置'}],'status'),
    D('followAt','首次盘点提醒（选填）',true),N('days','盘点完成后再隔多少天提醒（选填）',undefined,true)]),
  mk('LS-065','','愿望重访','想做','clock','只回看你实际写下的梦想；没有符合条件的梦想就不发。','愿望 梦想 重访',[
    {key:'dreams',label:'选要关注的梦想（不选则看全部）',kind:'dreams',optional:true},
    {key:'exclude',label:'排除这些梦想（可多选）',kind:'dreams',optional:true},D('at','从哪天哪个时间开始看'),N('age','至少写下多少天','30'),N('days','至少隔多少天提一次','7'),N('repeat','同一梦想至少隔多少天再提','90')]),
  mk('LS-058','','重拾爱好','想做','clock','根据已确认时迹或手动活动检查记录，只提示最近没有记录。','爱好 久未 记录',[
    {...chooseDrawer,label:'关联活动抽屉（留空则手动记录）',optional:true},D('last','最近一次实际活动（不记得可空）',true),D('at','从哪天哪个时间开始检查'),N('days','多少天没有记录才提醒','14'),N('cooldown','两次提醒至少间隔（天）','14')]),
  mk('LS-231','','换季维护','家务','clock','按你设置的日期逐项核实，不按天气推断。','换季 维护 清单 季节',[
    T('area','维护区域'),T('items','要检查的事项（用顿号分隔）'),D('followAt','本次换季节点'),D('nextAt','下个换季节点（选填）',true)]),
  mk('LS-230','','家庭清洁','家务','house','按区域管理清洁节奏。可以一起确认，每个地方仍从自己的实际完成日重新算。','区域 清洁 打扫 家务',[
    {key:'items',label:'哪些地方需要定期清洁？',kind:'areaList'},D('followAt','首次提醒日期与时间')]),
  mk('LS-383','','物品放在哪','物品','files','按家、房间、柜子、抽屉逐层登记；可以引用已有实物，不必记两份。','位置 容器 存放 寻找',[
    T('home','最外层的空间名称',false,'家')]),
  mk('LS-140','','写作字数进度','创作','report','增加、删除和当前稿件分开记。核对总数不会被算成新增创作。','稿件 写作 统计 进度',[
    T('unit','计量单位',false,'字'),N('initial','目前已有多少？','0'),N('goal','目标（选填）',undefined,true),{...chooseDrawer,optional:true}]),
  mk('LS-039','','心情记录','日常','heart','想到就写；也可以约个时间。提醒不会包含心情或日记正文。','情绪 心情 日记',[
    C('cadence','想什么时候记录？',[{id:'0',label:'想到就记'},{id:'1',label:'每天'},{id:'7',label:'每周'}],'0'),D('followAt','第一次提醒（选择定期记录时填写）',true)]),
  mk('LS-085','','项目交付与验收','工作','check','把交付和验收分开；每件成果都可以经历修改、重发和重新核实。','交付 清单 验收 修改',[
    D('end','约定交付日期'),C('lead','提前几天核实准备情况',[{id:'1',label:'1 天'},{id:'3',label:'3 天'},{id:'7',label:'一周'}],'3'),
    {key:'items',label:'约定交付的内容',kind:'planList'},N('days','送出后隔几天跟进验收','3')]),
  mk('LS-053','','生日准备','关系','heart','按公历月日安排每年的准备。2 月 29 日在非闰年不替你更改日期。','生日 公历 礼物 家人',[
    D('birthday','公历生日（只取月日）'),C('lead','提前多久准备',[{id:'0',label:'当天'},{id:'3',label:'3 天'},{id:'7',label:'一周'},{id:'14',label:'两周'},{id:'30',label:'一个月'}],'7'),
    {key:'items',label:'每年想准备什么？',kind:'planList'}])
];
ENGINE_PRESETS.push(...PLUS_V02_BATCH3);
export function presetAction(id:string,label:string,fields:PresetField[]=[],targetId?:string):PresetAction{return {id,label,fields,targetId};}
export const presetActionForms:Record<string,PresetField[]>={
  ...batch3Forms,
  cleaningDone:[{key:'zones',label:'这次做了哪些地方？',kind:'multiChoice'},C('person','谁实际完成？',people.slice(0,2),'owner'),wordsTime],cleaningUndo:[],
  storagePlace:[T('name','新位置名称'),{...place,label:'放在哪个上级空间？',optional:false}],
  storageItem:[{key:'object',label:'引用已有物品（选填）',kind:'objectOne',optional:true},T('name','新物品名称（引用已有时留空）',true),place,memo,wordsTime],
  storageMove:[place,memo,wordsTime],storageUnknown:[],
  writingChange:[N('added','新增','0'),N('removed','删除','0'),wordsTime],writingTotal:[N('total','核对后的当前总数'),wordsTime],
  moodRecord:[feeling,memo,wordsTime],moodSkip:[],
  deliverySend:[T('version','本次送出的版本或说明（选填）',true),wordsTime],deliveryAccept:[memo,wordsTime],
  deliveryRevise:[memo,wordsTime],deliveryReopen:[],deliveryWait:[D('followAt','下次跟进验收时间')],deliveryClose:[],
  birthdayDone:[],birthdayUndo:[],
  repairSend:[T('vendor','实际维修方（选填）',true),wordsTime],repairQuote:[N('amount','报价（尚未付款）'),wordsTime],
  repairApprove:[],repairReady:[],repairWait:[D('followAt','下次跟进')],repairCancel:[memo],
  repairPickup:[N('amount','实际付款（无费用填 0）'),D('end','保修到期（可留空）',true),C('person','实际处理人',people,'owner'),wordsTime],
  trialKeep:[],trialPaid:[N('amount','实际已付金额（未知可空）',undefined,true),wordsTime],
  load:[],startWash:[],hang:[C('person','实际处理人',people.slice(0,2),'owner')],
  count:[N('grams','盘点后的库存'),D('at','实际盘点时间',false,'now')], use:[N('grams','消耗数量'),D('at','实际消耗时间',false,'now')],
  receive:[N('grams','实收数量'),D('at','实际收货时间',false,'now')],order:[],void:[],
  odometer:[N('km','当前累计里程（公里）'),D('at','实际读数时间',false,'now')],service:[N('km','完工时的累计里程（公里）')],
  renew:[],replacePassport:[D('end','新证件有效期')], buy:[],check:[], travelDone:[], depart:[D('at','新的出发时间')],
  obligation:[T('name','款项名称'),C('direction','收支方向',[{id:'out',label:'应付'},{id:'in',label:'应收'}],'out'),T('currency','币种（如 CNY / USD）',false,'CNY'),N('amount','金额（留空为未知）',undefined,true),D('at','到期时间')], cancelObligation:[],
  batch:[T('name','食品名称'),D('end','有效期（未知可留空）',true)],consume:[],batchExpiry:[D('end','补填有效期')],
  contact:[C('contact','联系结果',[{id:'call',label:'已通话'},{id:'visit',label:'已见面'},{id:'message',label:'已联系'},{id:'missed',label:'未接通'}]),D('at','实际联系时间',false,'now')],
  pause:[],resume:[],adopt:[T('name','梦想名称')],project:[T('name','项目名称'),{key:'drawer',label:'项目归入抽屉',kind:'drawer'}],
  shift:[T('name','班次名称（如周五夜班）'),D('start','计划上班时间'),D('at','计划下班时间（夜班选实际跨到的日期）')],reschedule:[D('start','调整后计划上班时间'),D('at','调整后计划下班时间')],rest:[],off:[D('at','实际下班时间',false,'now')],
  pages:[N('pages','已读到第几页')],finishReading:[],reread:[],
  replaceComputer:[T('name','新主力电脑名称'),D('end','新机保修截止（可不填）',true),D('at','为新机安排备份提醒（不填则不继承）',true)],
  backup:[D('at','下次备份提醒')],
  doneBackup:[],extend:[D('end','新的结束时间')],exit:[],
  weigh:[N('reading','本次测量值'),weight,D('at','实际测量时间',false,'now')],correct:[N('reading','更正为'),weight,D('at','实际测量时间',false,'keep')],
  reviewEnd:[D('at','项目实际结束时间',false,'now')],reviewWrite:[{key:'memo',label:'复盘内容',kind:'longtext'}],reviewLater:[D('followAt','改在什么时候复盘')],reviewSkip:[],reviewCorrect:[D('at','修正为哪个实际结束时间')],reviewStructured:[
    {key:'good',label:'哪些事做得不错？',kind:'longtext',optional:true},
    {key:'hard',label:'哪些地方不顺利？',kind:'longtext',optional:true},
    {key:'nextStep',label:'下一次想怎么做？',kind:'longtext',optional:true}],
  checkStart:[],checkConfirm:[C('result','本项结果',[{id:'ok',label:'核实完成'},{id:'issue',label:'已核实，有异常'}],'ok'),T('position','实际位置（未变则留空）',true),T('memo','异常或核实备注（选填）',true)],
  checkAbandon:[],checkNext:[D('followAt','下一个换季节点')],checkFinish:[],
  wishHide:[],wishScope:[{key:'dreams',label:'关注的梦想（不选则看全部）',kind:'dreams',optional:true},{key:'exclude',label:'不再提示这些梦想（可多选）',kind:'dreams',optional:true}],
  hobbyDone:[D('at','实际做这项活动的时间',false,'now')],hobbyLater:[D('followAt','暂停提醒至')],hobbyPause:[],hobbyResume:[],
  deadlineLater:[D('followAt','额外提醒时间（不改截止日）')],
  gameDue:[D('end','新的官方截止时间'),T('zone','官方时区 UTC 偏移（留空沿用）',true),advance],
  localLater:[D('followAt','下一次提醒时间')], localDue:[D('end','新的截止时间'),advance],
  localLoanDue:[D('end','新的约定归还时间（留空则移除）',true)],
  localLeaseRenew:[D('end','新租期到期时间'),D('cutoff','新租期通知期限（可留空）',true),advance],
  localDone:[D('at','实际发生时间',false,'now')], localDismiss:[], localContinue:[],
  localIntentCancel:[], localCancelled:[D('at','实际取消时间',false,'now')],localUndecided:[],
  localSoil:[soil,D('at','实际检查时间',false,'now')],localWater:[D('at','实际浇水时间',false,'now')],
  localRestore:[recover,D('at','实际确认时间',false,'now')],
  assign:[C('person','现在由谁跟进',people,'owner')],close:[C('person','实际执行人',people,'provider'),N('amount','实际费用（元，无费用填 0）'),D('end','保修截止（没有保修可留空）',true)],stop:[]
};
