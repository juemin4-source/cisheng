import type { EnginePreset, PresetAction, PresetField, PresetOption } from './EnginePresetCatalog';
const f=(key:string,label:string,kind:PresetField['kind']='text',initial?:string,optional:boolean=false,options?:PresetOption[]):PresetField=>({key,label,kind,initial,optional,options});
const ch=(key:string,label:string,pairs:PresetOption[],initial:string):PresetField=>f(key,label,'choice',initial,false,pairs);
const at=f('at','实际发生时间','date','now');
const next=f('next','首次提醒时间','date');
const memo=f('memo','备注（选填）','longtext',undefined,true);
const name=f('name','名称');
const sum=f('amount','实际金额','number');
const currency=ch('currency','币种',[{id:'CNY',label:'人民币'},{id:'USD',label:'美元'},{id:'EUR',label:'欧元'}],'CNY');
const amount=f('amount','每期金额（留空为待核实）','number',undefined,true);
const start=f('start','开始日期与时间','date');
const end=f('end','结束日期与时间','date');
const items=(label:string,initial?:string):PresetField=>f('items',label,'planList',initial);
const roster=(label:string):PresetField=>f('people',label,'planList');
const timeList=f('slots','每天哪些时间提醒？','timeSlots');
const dayGap=(initial:string):PresetField=>f('days','间隔天数','number',initial);
const drawer=f('drawer','来源抽屉','drawer');
const fmt=(id:string,_family:string,title:string,category:string,icon:string,summary:string,setup:PresetField[]):EnginePreset=>({id,benchmark:'',title,category,icon,summary,keywords:summary,dateLabel:'',kind:'engine',setup});
const routine=(label:string):PresetField=>ch('privacy',label,[{id:'local',label:'仅在此页确认，不写入聊天正文'}],'local');
export const PLUS_V02_BATCH3:EnginePreset[]=[
  fmt('LS-030','multi-daily','按计划服药','身体','heart','按你已有的计划逐次记录，不建议剂量或补服。通知只显示通用提示。',[name,f('memo','已确定的用药备忘（仅此页显示）','longtext',undefined,true),timeList,start,f('end','结束时间（长期计划可留空）','date',undefined,true)]),
  fmt('LS-239','multi-daily','喂食确认','宠物','heart','每只宠物、每个餐次各自确认；未确认不等于没喂。',[f('name','宠物名字'),f('pets','还有哪些宠物（选填）','planList',undefined,true),f('slots','每天的喂食时段','timeSlots'),start]),
  fmt('MY-catbath','care-check','猫咪护理','宠物','heart','按实际需要检查，把检查和护理分开记录。',[f('name','猫咪名字'),items('要检查的护理项'),f('next','检查提醒（选填）','date',undefined,true),f('days','提醒间隔天数（选填）','number',undefined,true)]),
  fmt('LS-391','handoff','交接宠物照护','宠物','heart','只记录交接，不发送邀请或自动授予照护人权限。',[f('name','宠物名字'),f('person','照护人'),start,end,items('照护责任')]),
  fmt('MY-bill','monthly','固定账单','财务','calendar','按本地账期查看与核实，不执行付款。短月按月末提醒。',[name,f('next','第一期实际到期时间','date'),f('dueDay','以后每月账单日（1–31）','number','1'),amount,currency,f('advance','提前提醒天数（到期当天也提醒）','number','0',true)]),
  fmt('LS-314','monthly','房贷还款','财务','calendar','剩余期数与实付分开；提前结清只结束未来账期。',[f('next','第一期实际还款时间','date'),f('dueDay','以后每月还款日（1–31）','number','1'),amount,currency,f('count','剩余期数','number'),f('advance','提前提醒天数（到期当天也提醒）','number','3',true)]),
  fmt('LS-325','split','家庭共同账单','财务','calendar','保留实际付款人和确认时的分摊比例，不把份额重复计入支出。',[f('people','谁一起承担？','shares'),currency]),
  fmt('LS-352','subscription','检查自动续费','财务','calendar','逐项核对续费与取消状态；费用按币种估算。',[next,dayGap('30')]),
  fmt('LS-084','schedule-gap','寻找空闲时段','安排','calendar','只从已登记的起止时间推算；选中后仍需确认预留。',[start,end,f('minutes','至少多少分钟','number','30'),f('buffer','安排前后缓冲分钟数','number','0')]),
  fmt('LS-083','schedule-overlap','日程冲突检查','安排','calendar','检查真实时间重叠，不把只有截止日的事项算成占用。',[next,dayGap('7'),f('window','检查未来多少天','number','14'),f('buffer','安排前后缓冲分钟数','number','0')]),
  fmt('LS-017','timer-break','连续工作休息','此刻','calendar','只按此刻实际运行的计时判断，不自动结束时迹。',[drawer,f('minutes','计时满多少分钟提醒','number','50'),f('rest','建议休息分钟数','number','10')]),
  fmt('LS-016','timer-break','起来活动一下','此刻','heart','按计时提醒，不检测坐姿或活动数据。',[drawer,f('minutes','计时满多少分钟提醒','number','45'),f('rest','建议休息分钟数','number','5'),f('memo','提醒时建议做什么','text','起来走一走')]),
  fmt('LS-397','plan','准备搬家','变化','bag','围绕搬家日安排检查项；改期不动其他委托。',[f('at','计划搬家时间','date'),f('items','准备节点与提前小时数','travelItems','[{"label":"整理打包","hours":"168"},{"label":"确认搬运安排","hours":"24"},{"label":"核对新家交接","hours":"0"}]')]),
  fmt('LS-406','plan','准备离职','变化','bag','离职后仍可核实未完成的交接与结算。',[f('end','预计最后工作时间','date'),f('lead','提前多少天开始核实','number','7'),dayGap('7'),items('交接与结算事项')]),
  fmt('LS-410','plan','出售物品','变化','bag','核实实际交付后才停明确关联的保养提醒，历史与账单保留。',[name,items('需要核实的交付事项'),f('source','车辆保养（选填）','presetLink',undefined,true),currency,f('amount','约定收款金额（可留空）','number',undefined,true)]),
  fmt('MY-rotation','rotation','轮流负责','同住','heart','预定与实际执行人分开，延后不自动算完成。',[name,roster('参与人（按轮换顺序）'),next,dayGap('1'),ch('mode','何时轮换',[{id:'calendar',label:'按日历轮换'},{id:'done',label:'确认完成后轮换'}],'done')]),
  fmt('LS-149','trace-report','投入时间简报','行动','calendar','只从原时迹读取；待确认时长不计入合计。',[drawer,next,dayGap('7')]),
  fmt('LS-144','delegation-report','每日事务简报','安排','calendar','仅汇总所选委托，不混入每日信箱或私人记录。',[f('sources','纳入简报的委托','presetLinks'),next]),
  fmt('MY-privatehabit','private-check','私人的小改变','自己','heart','由你确认达成、未达成或不记；空白不算失败。不上聊天、不发通知。',[name,routine('记录方式')]),
  fmt('MY-fan','local-fan','模拟粉丝','自己','heart','这是本机预写的小纸条，不是真实联系人，也不读取聊天。',[next,dayGap('3'),ch('tone','纸条语气',[{id:'warm',label:'温和鼓励'},{id:'light',label:'轻松一点'}],'warm')])
];
const outcome=(key:string,label:string,options:PresetOption[]):PresetField=>ch(key,label,options,options[0].id);
const person=f('person','实际执行人','text','我');
export const batch3Forms:Record<string,PresetField[]>={
  b3Dose:[outcome('result','这次记录',[{id:'done',label:'已按计划服用'},{id:'unknown',label:'不确定'},{id:'skipped',label:'未服用'}])],
  b3Feed:[person,outcome('result','这次记录',[{id:'done',label:'已喂食'},{id:'unknown',label:'不确定'}])],
  b3Check:[outcome('result','本次检查',[{id:'ok',label:'暂不需要护理'},{id:'needs',label:'需要护理'},{id:'unknown',label:'还不确定'}]),memo],b3Care:[at,memo],
  b3Accept:[at],b3Return:[at],b3Part:[],b3UndoPart:[],b3PlanMove:[f('end','新的计划时间','date')],b3Left:[at],b3Later:[f('next','下次提醒时间','date')],
  b3Due:[sum,at],b3Known:[f('amount','本期应付金额','number')],b3PaidOff:[at,sum],
  b3Split:[name,sum,person,at],b3Settle:[at],b3Sub:[name,end,amount,currency,ch('period','续费频率',[{id:'month',label:'每月'},{id:'year',label:'每年'}],'month')],
  b3SubState:[outcome('result','处理结果',[{id:'keep',label:'保留'},{id:'intend',label:'打算取消'},{id:'cancelled',label:'确认已取消'},{id:'unknown',label:'待核实'}])],
  b3SubDate:[end],b3Appointment:[name,start,end],b3MoveSlot:[name,start,end],b3RemoveSlot:[],b3Reserve:[name,start,end],b3Dismiss:[],b3Read:[],
  b3Break:[outcome('result','如何处理',[{id:'rest',label:'准备休息'},{id:'delay',label:'稍后提醒'},{id:'skip',label:'本轮略过'},{id:'done',label:'已起来活动'}])],
  b3Delivered:[at],b3Income:[sum,at],b3Turn:[person],b3Private:[outcome('result','今天想怎么记？',[{id:'done',label:'达成'},{id:'not_done',label:'未达成'},{id:'omit',label:'今天不记'}])],
  b3FanPause:[],b3FanResume:[]
};
export function batch3Action(id:string,label:string,targetId?:string,fields?:PresetField[]):PresetAction{return {id,label,targetId,fields:fields??batch3Forms[id]??[]};}
