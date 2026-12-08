"""Run the 368 remaining LIFE cases through the actual offline workbench UI.

Application code never dispatches on LS IDs. This runner is the trial operator:
per-case sample parameters live here, and the only written ledger is a UI export.
"""
from argparse import ArgumentParser
from collections import Counter
from datetime import datetime, timedelta
from pathlib import Path
import json
import re

from playwright.sync_api import sync_playwright, expect
from custom_rule_workbench_dogfood import Bench, HTML, OUT, SOURCE, SRC

BASE = json.loads((SRC/'round-02.json').read_text(encoding='utf8'))
REMAINING = [r for id_,r in SOURCE.items() if id_ not in BASE and not r['system']]

def group(*mechanisms):
    return [r['id'] for r in REMAINING if r['mechanism'] in mechanisms]

def num(id_): return int(id_[3:])
def stamp(date): return date.strftime('%Y-%m-%d %H:%M')
def local(date): return date.isoformat(timespec='minutes')

EXPIRY=group('到期预警')
FIRST=group('完成后循环','相对事件')+EXPIRY[:17]
SECOND=group('日历周期','状态跟进','数值阈值','复合条件','记录间隔','持续时长','测量序列','多阶段执行')+EXPIRY[17:]+['LS-080']
THIRD=[r['id'] for r in REMAINING if r['id'] not in FIRST+SECOND]
assert list(map(len,(FIRST,SECOND,THIRD)))==[123,123,122], list(map(len,(FIRST,SECOND,THIRD)))
assert len(set(FIRST+SECOND+THIRD))==368

PREP={
  109:('会议开始','核对议程与附件',2,'带齐材料',2),
  110:('面试开始','确认作品资料',2,'检查面试设备',1),
  111:('演出开始','核对曲目与道具',3,'现场走台复核',2),
  112:('预定出发','核实证件有效期',10,'带上所需证件',6),
  113:('婚礼日期','核对名单',14,'核对现场布置',2),
  114:('搬家公司上门','封箱并标注物品',3,'单独整理随身物品',12),
  115:('考试开始','整理复习材料',7,'核对准考证和用品',10),
  116:('拜访时间','准备演示材料',3,'确认地址和联系人',6),
  117:('家庭活动开始','核对到场人员',4,'准备现场用品',8),
  118:('出差出发','确认行程与预约',6,'检查随身资料',8),
  119:('开学日','整理资料',5,'核对当天携带物品',12),
  108:('旅行出发','整理常用物品',3,'复核证件与随身物品',8),
  452:('搬家交接','按房间分类',5,'封箱贴签',10),
  457:('旅行出发','主行李装包',2,'检查随身包',6),
  458:('预定离开时间','核对照护说明',5,'确认已交接',6),
}
AFTER_EVENT={120:'读完这本书',121:'项目结束',122:'会议结束',123:'旅行归来',124:'活动结束',125:'访谈结束',126:'交付完成',127:'毕业活动结束'}
PLANNED={54:'今年确认的庆生安排',55:'本次纪念日安排',56:'已知节日日期',57:'家庭聚餐开始'}
AFTER_BLOCK={
    234:'检查湿度后才决定是否浇水；只按浇水的完成日滚动不能表达干湿判断。',
    237:'检查结果决定是否换盆；缺「检查后分支」，不能把检查完成等同换盆完成。',
    368:'缺备份样本与可恢复性检查结果的关联；本规则只演示安排提醒，不执行恢复测试。',
    369:'需从设备读可用空间，不能把打开一次固定提醒当成容量核实。',
    459:'应当以本次旅行归来为锚点，只整理该次素材；按完成滚动会在无新旅行时继续催。',
    461:'共同清洁需要成员分工和实际执行人，本机的对象说明和完成时刻没有这层关系。',
}
EXPIRY_BLOCK={303,304,305,306,307,355,356,357,358,359}

def note_verified(b, text):
    b.save(); b.verify(text)

def field_choice(b,title,choices):
    b.action('field-add').click();f=b.field
    f('fields.0.title').fill(title);f('fields.0.kind').select_option('choice');f('fields.0.choices').fill('、'.join(choices))
    expect(b.preview).to_contain_text(title)

def rehearsal_recurrence(b,id_):
    r=SOURCE[id_]; i=num(id_); f=b.field; pr=b.preview
    b.open(id_,'after'); b.choose_actions('complete','snooze')
    area=r['needs'].split('、')[0].split('／')[0]
    f('scope').fill(area+' · 示例 A')
    days=(7,10,14,21,28)[i%5]; f('trigger.days').fill(str(days))
    timed='计时' in r['response']; sample=b.sample
    if timed: f('trigger.capture').select_option('duration')
    expect(pr).to_contain_text('等待核实')
    first='2026-12-08T19:00'; f('trigger.firstAt').fill(first)
    expect(pr.locator('time')).to_have_text([first.replace('T',' ')])
    ended=datetime(2026,12,6,17+i%4,5+i%50)
    sample('completed').fill(local(ended))
    minutes=10+i%31
    if timed:
        sample('started').fill(local(ended+timedelta(minutes=1)))
        expect(pr).to_contain_text('先开始后结束');expect(pr.locator('time')).to_have_count(0)
        sample('started').fill(local(ended-timedelta(minutes=minutes)))
        expect(pr).to_contain_text(f'实际投入 {minutes} 分钟')
    next_=stamp(ended+timedelta(days=days)); expect(pr.locator('time')).to_have_text([next_])
    if i in AFTER_BLOCK: return b.gap('已试配完成后循环，'+AFTER_BLOCK[i])
    note_verified(b,f'「{r["title"]}」用 {area} 示例对象；没有旧记录先排一次。示例补录 {stamp(ended)} 完成，{days} 天后为 {next_}。'+(f'起止倒置不入账；合法区间计算出 {minutes} 分钟。' if timed else '仅配置人为确认后的再次核实，不自动执行操作。'))

def rehearsal_timeline(b,id_):
    i=num(id_); anchor,a,da,z,dz=PREP[i]; f=b.field;pr=b.preview
    b.open(id_,'timeline');b.choose_actions('complete','snooze')
    f('trigger.anchor').fill(anchor)
    f('trigger.items.0.name').fill(a); f('trigger.items.0.amount').fill(str(da))
    b.action('item-add').click();f('trigger.items.1.name').fill(z);f('trigger.items.1.amount').fill(str(dz));f('trigger.items.1.unit').select_option('hours')
    f('trigger.anchorAt').fill('');b.sample('anchor').fill('');b.sample('finished.1').fill('')
    expect(pr.locator('time')).to_have_count(0)
    when=datetime(2026,12,26,9+i%9);f('trigger.anchorAt').fill(local(when))
    due=when-timedelta(hours=dz)
    expect(pr.locator('time')).to_have_text([stamp(when-timedelta(days=da)),stamp(due)])
    b.sample('finished.1').fill('2026-12-06T19:00')
    expect(pr).to_contain_text('已完成于 2026-12-06 19:00')
    expect(pr.locator('time')).to_have_text([stamp(due)])
    b.sample('anchor').fill(local(when+timedelta(days=1)))
    expect(pr.locator('time')).to_have_text([stamp(due+timedelta(days=1))])
    expect(pr).to_contain_text('已完成于 2026-12-06 19:00')
    if i in (113,458):
        return b.gap('已试配两个独立里程碑，已完成项不随整体改期。'+('婚礼还需要依赖和多人责任。' if i==113 else '照护交接还需实际承接人确认和责任生效，清单不能替代。'))
    note_verified(b,f'「{a}」和「{z}」各自可确认，未来安排分别提前 {da} 天／{dz} 小时。{anchor}改期一天只挪动未完成的「{z}」，「{a}」保留旧完成事实。')

def rehearsal_anchor(b,id_):
    r=SOURCE[id_]; i=num(id_); f=b.field;pr=b.preview
    b.open(id_,'relative');b.choose_actions('complete','snooze')
    exp=r['mechanism']=='到期预警'
    anchor=(r['title']+' · 核实日') if exp else AFTER_EVENT.get(i,PLANNED.get(i,''))
    assert anchor,id_
    f('trigger.anchor').fill(anchor);f('scope').fill(r['title']+' · 示例')
    if i in AFTER_EVENT:
        f('trigger.basis').select_option('actual'); hours=24+i%3*12;b.offset(0,hours,'hours','after')
        b.sample('anchor').fill('2026-12-11T09:30');expect(pr.locator('time')).to_have_count(0)
        actual=datetime(2026,12,7,7,i%60);f('trigger.anchorAt').fill(local(actual));b.sample('anchor').fill('')
        expected=stamp(actual+timedelta(hours=hours));expect(pr.locator('time')).to_have_text([expected])
        if i in (124,126,127):return b.gap(f'以「{anchor}」的完成时间能算出 {expected}。还缺'+{124:'报销中的材料及凭证归属。',126:'交付后的等待状态和反馈接续。',127:'资料分组与归档动作，不应生成空资料。'}[i])
        return note_verified(b,f'用已发生的「{anchor}」作为依据，{hours} 小时后安排到 {expected}；输入未来的声称实际时间不排期，仅提醒人工处理。')
    days=7+i%14 if exp else 1+i%5
    if exp: f('trigger.basis').select_option('deadline')
    b.offset(0,days,'days');when=datetime(2027,1,17+(i%7),10+(i%7));f('trigger.anchorAt').fill(local(when))
    expected=stamp(when-timedelta(days=days));expect(pr.locator('time')).to_have_text([expected])
    if i in EXPIRY_BLOCK:return b.gap(f'当前证件或许可可按用户录入期限提前 {days} 天核实；换发后须保存旧件并换锚点，还未支持对象接续。')
    if exp:field_choice(b,'本次核实结论',['保留或续期','不再继续','待核实'])
    note_verified(b,f'「{anchor}」{stamp(when)} 已知，本规则提前 {days} 天出现一次（{expected}）；'+('可配置核实结论字段，不替用户办理。' if exp else '只配置这次已知日期，不假定下一年同日。'))

def first(b):
    for i,id_ in enumerate(FIRST+['LS-108','LS-109','LS-118','LS-160'],1):
        m=SOURCE[id_]['mechanism']
        if m=='完成后循环': rehearsal_recurrence(b,id_)
        elif num(id_) in PREP: rehearsal_timeline(b,id_)
        else: rehearsal_anchor(b,id_)
        if i%25==0: print(f'1: {i} UI trials',flush=True)


WAIT_FOR={95:'已受理的退款',96:'已发出的方案',97:'已提交的申请',98:'在途包裹',99:'面试反馈',100:'送审材料',101:'售后工单',102:'待回复的消息',103:'维修单',104:'原租约押金',105:'已经借出的书',106:'确认订出的样品',107:'已提交的报销',279:'借出的物品',280:'借入的物品',281:'借出的相机',282:'借出的书籍',283:'租赁设备',284:'待交接的共享物品',328:'合同尾款',329:'已确认的应收款',330:'待退押金',331:'待核实的报销',332:'约定归还的借款',333:'已核准的赔付',464:'项目意见'}
SUPPLY={250:'包',251:'袋',252:'盒',253:'卷',254:'包',255:'瓶',256:'支',257:'瓶',258:'瓶',259:'卷',260:'桶',261:'袋',262:'盒',263:'支',264:'套',265:'件',441:'袋',449:'件'}
METERS={291:('净水累计出水','L'),292:('净化器运行','小时'),293:('累计打印页数','页'),294:('累计冲煮','次'),295:('自行车累计里程','km'),296:('累计设备使用','小时'),297:('硬盘累计运行','小时'),298:('累计使用','次'),300:('上车后累计行驶','km'),301:('车辆累计行驶','km'),302:('自行车累计里程','km'),439:('车辆累计行驶','km')}

def follow(b,id_):
    i=num(id_);r=SOURCE[id_];f=b.field; t=b.sample; pr=b.preview
    b.open(id_,'follow'); f('scope').fill(WAIT_FOR[i]);f('trigger.counterparty').fill('约定相关方 A')
    wait=2+i%11;f('trigger.days').fill(str(wait));f('trigger.followAt').fill('2026-12-12T16:00')
    b.choose_actions('complete','snooze');expect(pr.locator('time')).to_have_text(['2026-12-12 16:00'])
    t('lastCheck').fill('2026-12-07T09:20');next_=stamp(datetime(2026,12,7,9,20)+timedelta(days=wait))
    expect(pr.locator('time')).to_have_text([next_])
    involves_money=i in {95,104,107,328,329,330,331,332,333}
    if involves_money:
        f('trigger.expected').fill('298.35');expect(pr).to_contain_text('实际结清额未知')
        t('settled').fill('128.10');expect(pr).to_contain_text('170.25 CNY');expect(pr.locator('time')).to_have_count(1)
    for state,text in [('stopped','不把停止当作完成'),('resolved','已解决：未来不再提醒')]:
        t('followState').select_option(state);expect(pr).to_contain_text(text);expect(pr.locator('time')).to_have_count(0)
    if i in (284,325) or 328<=i<=333:
        return b.gap(f'「{WAIT_FOR[i]}」通过继续等待、解决和停止推演；'+('还缺交接双方各自确认与权限。' if i==284 else '累计确认额可试算差额，但缺每笔收/付款凭证与账务历史。'))
    t('followState').select_option('waiting');expect(pr.locator('time')).to_have_text([next_])
    note_verified(b,f'「{WAIT_FOR[i]}」首次到期后，实际询问起隔 {wait} 天，仅保留下一次 {next_}；解决或主动停止均不再排期。'+('部分金额仅试算差额，未自动认定结清或收款。' if involves_money else '不自动联络对方。'))

def delta(b,id_):
    i=num(id_); name,unit=METERS[i]; f=b.field; pr=b.preview; t=b.sample
    b.open(id_,'condition'); prefix='trigger.conditions.0.'
    f(prefix+'source').fill(name);f(prefix+'kind').select_option('delta');f(prefix+'unit').fill(unit)
    threshold=120+5*(i%20);baseline=3200+i*3
    f(prefix+'value').fill(str(threshold));f(prefix+'fresh').fill('14');b.choose_actions('complete','snooze')
    t('observed.0.at').fill('2026-12-07T09:00');t('observed.0.value').fill(str(baseline+threshold));expect(pr).to_contain_text('缺可核实的同单位基准')
    t('observed.0.baseAt').fill('2026-11-14T09:00');t('observed.0.base').fill(str(baseline));expect(pr).to_contain_text(f'较基准 +{threshold}')
    if i!=439:
        if f('trigger.conditions.1.kind').count()==0:b.action('condition-add').click()
        f('trigger.conditions.1.kind').select_option('age');f('trigger.conditions.1.source').fill('上次实际维护');f('trigger.conditions.1.value').fill('90')
        f('trigger.combine').select_option('any');t('observed.1.at').fill('2026-11-14T09:00')
    expect(pr).to_contain_text('将开一项待处理');t('open').check();expect(pr).to_contain_text('不再新建');t('open').uncheck()
    t('observed.0.value').fill(str(baseline-1));expect(pr).to_contain_text('计量已重置')
    t('observed.0.value').fill(str(baseline+threshold));t('observed.0.baseAt').fill('2026-12-07T09:00');t('observed.0.base').fill(str(baseline+threshold))
    expect(pr).to_contain_text('条件尚未满足')
    t('observed.0.baseAt').fill('2026-11-14T09:00');t('observed.0.base').fill(str(baseline));expect(pr).to_contain_text('将开一项待处理')
    if i==297:return b.gap('运行时长与到期能比较；硬盘空间及健康状态还需要独立观测来源，不能把两个数字冒充检查完成。')
    note_verified(b,f'{name}较手工核实基准增加 {threshold} {unit} 时触发'+('或距上次维护满 90 天' if i!=439 else '')+'。重复发生项不新增；读数回退变待核实；模拟更新基准后不再触发，不自动采样。')

def threshold(b,id_):
    r=SOURCE[id_];unit=SUPPLY[num(id_)];f=b.field; t=b.sample;pr=b.preview
    b.open(id_,'condition');k='trigger.conditions.0.';f(k+'source').fill(r['title']+' · 人工盘点');f(k+'unit').fill(unit);f(k+'compare').select_option('lte');f(k+'value').fill('2');f(k+'fresh').fill('7')
    t('observed.0.at').fill('2026-11-25T09:00');t('observed.0.value').fill('1');expect(pr).to_contain_text('读数过期')
    t('observed.0.at').fill('2026-12-07T09:00');expect(pr).to_contain_text('将开一项待处理')
    t('observed.0.value').fill('4');expect(pr).to_contain_text('条件尚未满足')
    b.gap(f'人工盘点的「{r["title"]}」可判 ≤2{unit}，过期不按零；当前无法分清待购、在途、实际入库与消耗，不作完整库存。')

def periodic(b,id_):
    i=num(id_); f=b.field;pr=b.preview; r=SOURCE[id_]
    b.open(id_,'period');b.choose_actions('complete','snooze','skip')
    clock=f'{(15+i%8):02}:{i%60:02}';f('trigger.slots.0').fill(clock)
    if i>=310:
        f('trigger.starts').fill('2027-01-01');f('trigger.cadence').select_option('monthly'); f('trigger.monthDay').fill(str(5+i%23))
        expected=f'2027-01-{5+i%23:02} {clock}';expect(pr.locator('time').first).to_have_text(expected)
        if i not in (446,470):
            why=('需要账单日、还款日归期和分次确认' if i in (312,434,435) else '需要分摊、付款人和个人承担额' if i in (325,460) else '需要按年/所选历法重复而不是每月' if i in (326,462) else '需要每期金额、状态和部分处理')
            return b.gap(f'「{r["title"]}」可试配下次预定时间 {expected}，但{why}。固定提醒不能替代该配置。')
        return note_verified(b,f'按用户给定的月日安排「{r["title"]}」核实提醒；下一次 {expected}；不当作自动扣款，也不代为续订。')
    for day in [1,2,3,4,5] if i==8 else [1,4] if i in (225,226) else [6] if i in (227,228) else []:
        f('trigger.cadence').select_option('weekly');b.p.locator(f'[data-week="{day}"]').check()
    if i in (227,228):b.p.locator('[data-week="1"]').uncheck()
    expect(pr.locator('time').first).to_be_visible()
    if i in (31,32,33):return b.gap('用已有日期能建立提醒；既定计划的每期状态、结果未知与事后补录尚不等同于打勾。试配不推断医学计划。')
    if 240<=i<=244:return b.gap('单宠物单时段可排「'+r['title']+'」；仍缺照护者代完成、补录及同一餐次／事项防重复。')
    if i==227:return b.gap('能定期提示联系清洁服务；真正安排需已预约时间和外部服务状态，不能把提示算预约。')
    first_=pr.locator('time').first.inner_text();note_verified(b,f'按用户自定时间 {clock} 配好「{r["title"]}」，下一次为 {first_}；动作是真正确认、延后或跳过，不擅改下次周期。')

def rejected_second(b,id_):
    r=SOURCE[id_];i=num(id_);f=b.field;pr=b.preview
    if r['mechanism']=='记录间隔':
        b.open(id_,'condition');k='trigger.conditions.0.';f(k+'kind').select_option('age');f(k+'source').fill(r['title']+' · 最近真实记录');f(k+'value').fill('14')
        expect(pr).to_contain_text('数据待核实');b.sample('observed.0.at').fill('2026-11-18T09:00');expect(pr).to_contain_text('将开一项待处理')
        return b.gap('可试算距「'+r['title']+'」上次记录 14 天；缺实际人物/爱好对象与互动/活动事实引用，暂停与恢复也不等同跳过。')
    if r['mechanism']=='持续时长':
        b.open(id_,'condition');f('trigger.conditions.0.source').fill(r['title']+' · 累计分钟');f('trigger.conditions.0.unit').fill('分钟');f('trigger.conditions.0.value').fill('45')
        b.sample('observed.0.at').fill('2026-12-07T09:15');b.sample('observed.0.value').fill('46');expect(pr).to_contain_text('将开一项待处理')
        return b.gap('手填累计分钟可越阈值；不识别「'+r['title']+'」进行中活动的暂停、恢复或离开后的连续区间。')
    if r['mechanism']=='测量序列':
        b.open(id_,'period');f('trigger.slots.0').fill('20:15');b.choose_actions('complete','snooze')
        field_choice(b,r['title']+' · 模拟标记',['已录入','待复核']);expect(pr.locator('time').first).to_have_text('2026-12-07 20:15')
        return b.gap('能安排一次「'+r['title']+'」入口并配置结果字段；原场景需要带日期的结构化记录、更正和趋势，不能靠提醒回复代替。')
    if r['mechanism']=='多阶段执行':
        b.open(id_,'timeline');f('trigger.anchor').fill('本轮开始');b.choose_actions('complete','snooze')
        f('trigger.anchorAt').fill('2026-12-07T13:00');f('trigger.items.0.name').fill('检查并收尾');f('trigger.items.0.side').select_option('after');f('trigger.items.0.amount').fill('40');f('trigger.items.0.unit').select_option('minutes')
        expect(pr.locator('time')).to_have_text(['2026-12-07 13:40'])
        return b.gap('为「'+r['title']+'」可以做相对收尾提醒；实际阶段需要从确认启动起算、等待与人工阶段分开，还不能管理同日多轮。')
    b.open(id_,'relative');f('trigger.anchor').fill('约定班次开始');f('trigger.anchorAt').fill('2026-12-08T09:00');b.offset(0,1,'hours');expect(pr.locator('time')).to_have_text(['2026-12-08 08:00'])
    b.gap('能领先一个已知上班时间；不能引用循环班表，未来每班次需动态重算。')

def second(b):
    for j,id_ in enumerate(SECOND+['LS-299'],1):
        i=num(id_);m=SOURCE[id_]['mechanism']
        if m=='状态跟进':follow(b,id_)
        elif i in METERS or i==299:
            if i==299: METERS[i]=('车辆累计里程','km')
            delta(b,id_)
        elif m=='数值阈值':threshold(b,id_)
        elif m=='日历周期':periodic(b,id_)
        elif m=='到期预警':rehearsal_anchor(b,id_)
        else:rejected_second(b,id_)
        if j%25==0: print(f'2: {j} UI trials',flush=True)


POOL_RECALL={65:('个人梦想','曾经想做'),66:('旧照片','旧相册'),67:('明确选择的日记样本','可召回'),68:('旅行记忆','旅途'),69:('喜欢的音乐','轻音乐'),70:('个人收藏','乐趣'),151:('收藏文章','稍后重读'),152:('手工挑选的笔记','灵感'),153:('项目记录','断点'),154:('个人藏书','未读'),155:('历史笔记','随记'),156:('收藏视频','影片'),443:('宠物相册','成长'),463:('家庭活动','家庭')}

def sample_rows(b, rows): b.sample('poolRows').fill('\n'.join(' | '.join(row) for row in rows))

def recall(b,id_):
    i=num(id_); origin,tag=POOL_RECALL[i];f=b.field;p=b.preview
    b.open(id_,'pool');f('trigger.poolName').fill(origin);f('trigger.poolTag').fill(tag);f('trigger.poolMode').select_option('recall')
    f('trigger.poolDays').fill('90');f('trigger.cooldown').fill('14');f('trigger.days').fill(str(4+i%7));f('trigger.firstAt').fill('2026-12-09T19:00')
    if i==154:f('trigger.poolStatus').select_option('open')
    expect(p.locator('time')).to_have_text(['2026-12-09 19:00']);expect(p).to_contain_text('本次不召回')
    rows=[('A1',tag+'示例甲','2026-11-19','待处理',tag,'2026-12-06'),('A2',tag+'示例乙','2026-10-18','待处理',tag),('A3','同名异类','2026-11-18','待处理','无关'),('A4','过早条目','2026-07-12','待处理',tag),('A5','未来条目','2026-12-18','待处理',tag)]
    sample_rows(b,rows)
    expect(p).to_contain_text('在 1 条满足筛选与冷却');expect(p).to_contain_text(tag+'示例乙');expect(p).not_to_contain_text(tag+'示例甲')
    sample_rows(b,rows+[rows[1]]);expect(p).to_contain_text('重复编号');expect(p).not_to_contain_text(tag+'示例乙')
    fresh=[(row if row[0]!='A1' else row[:-1]) for row in rows]
    sample_rows(b,fresh);expect(p).to_contain_text('在 2 条满足筛选与冷却')
    answer=p.locator('.rows .result-row').last.inner_text(); sample_rows(b,list(reversed(fresh)))
    assert p.locator('.rows .result-row').last.inner_text()==answer
    sample_rows(b,rows)
    if i==153:return b.gap('旧项目断点可以入候选池并避开冷却。仍需从结果跳回真实项目／时迹和断点附件，召回提示不能替代恢复。')
    note_verified(b,f'取「{origin}」中标签「{tag}」且在过去 90 天的样本；排除 14 天内召回过的记录及未来/异类条目。候选编号重复时不出结果；同池换顺序仍选同一条。')


def collection(b,id_):
    r=SOURCE[id_];i=num(id_); f=b.field;pr=b.preview
    b.open(id_,'pool');f('trigger.poolName').fill(r['needs'].split('、')[0]);f('trigger.poolTag').fill(r['title'][:18]);f('trigger.poolStatus').select_option('open')
    forward=i in (144,145,146,232,272,273,274,275,276,277,278,334,340)
    window={143:'week',144:'today',145:'week',148:'month',335:'month',336:'month',337:'year'}.get(i,'future' if forward else 'past')
    f('trigger.poolWindow').select_option(window)
    monetary=i==334 or 336<=i<=340; duration=i in (149,150);summation=monetary or duration
    units=('CNY','USD') if monetary else ('分钟','分钟') if duration else ('件','件')
    if summation:f('trigger.poolMeasure').select_option('sum')
    if window in ('past','future'):f('trigger.poolDays').fill('31')
    chosen,wrong={'today':('2026-12-07','2026-12-08'),'week':('2026-12-13','2026-12-14'),'month':('2026-12-19','2027-01-01'),'year':('2026-09-01','2027-01-01'),'future':('2026-12-13','2026-12-01'),'past':('2026-12-03','2026-12-15')}[window]
    tag=r['title'][:18];name=r['title']
    sample_rows(b,[('X1',name+' A',chosen,'待处理',tag,'','12.5',units[0]),('X2',name+' B',chosen,'待处理',tag,'','7.25',units[1]),('X3',name+' C',chosen,'待处理',tag),('X4','不符时间',wrong,'待处理',tag),('X5','已处理排除',chosen,'已处理',tag),('X6','标签外',chosen,'待处理','其他')])
    expect(pr).to_contain_text('命中 3 条');expect(pr).not_to_contain_text('不符时间');expect(pr).not_to_contain_text('标签外')
    expect(pr.locator('time')).to_have_count(0)
    if summation:
        expect(pr).to_contain_text('1 条未录入数值或单位')
        if monetary:
            expect(pr).to_contain_text('12.5 CNY');expect(pr).to_contain_text('7.25 USD')
        else:expect(pr).to_contain_text('19.75 分钟')
    if r['mechanism']=='集合巡视':
        need=('按批次独立核实与归档' if 272<=i<=278 else '写入逐项保留、取消或待核实决定' if i in (350,351,352,353,471) else '每件物品的位置和移动记录' if 376<=i<=382 else '把单项实际结果记回原记录，并按对象接续')
        return b.gap(f'「{name}」可以按状态和日期列出，但缺{need}；不能把列出三条当成三条都已执行。')
    if i in (230,231,232,334,337,340):return b.gap(f'已试配「{name}」的范围和筛选，但还缺'+{230:'按房间及清洁周期分组。',231:'季节口径与逐项确认。',232:'节日锚点和逐项真实处理。',334:'实际义务来源以及应收／应付分组。',337:'订阅周期换算年度成本。',340:'按金额阈值筛选大额，并区分未知。'}[i])
    note_verified(b,f'「{name}」用同一候选表筛选状态、标签和时间，无关样本剔除，命中 3 条；只读预览不制造待办。'+('按单位分别合计，未知不计零。' if summation else '没有自动办理或真实数据接入。'))


def rejected_third(b,id_):
    r=SOURCE[id_];m=r['mechanism'];i=num(id_);f=b.field;pr=b.preview
    if m=='动态时间':
        b.open(id_,'relative');f('trigger.anchor').fill('已知会议结束时间');f('trigger.anchorAt').fill('2026-12-18T13:05');b.offset(0,15,'minutes','after')
        expect(pr.locator('time')).to_have_text(['2026-12-18 13:20'])
        why={82:'相邻两场会议的真实间隙',83:'多个日程区间及交叠关系',84:'搜索窗口、最低时长和排除区间'}[i]
        return b.gap(f'从一个已知会议可以偏移到 13:20；「{r["title"]}」还要计算{why}。')
    if m=='活动过程':
        b.open(id_,'after');b.choose_actions('complete','snooze');f('trigger.capture').select_option('duration')
        b.sample('started').fill('2026-12-07T08:15');b.sample('completed').fill('2026-12-07T09:15');expect(pr).to_contain_text('实际投入 60 分钟')
        return b.gap(f'「{r["title"]}」能试算一次已结束区间；没法保存进行中、暂停区间和断点/文件引用，不等于可恢复活动。')
    if m=='进度与活动':
        b.open(id_,'condition');f('trigger.conditions.0.source').fill(r['title']+' · 最新进度');f('trigger.conditions.0.unit').fill('字' if i==140 else '%');f('trigger.conditions.0.value').fill('1000' if i==140 else '50')
        b.sample('observed.0.at').fill('2026-12-06T10:00');b.sample('observed.0.value').fill('1100' if i==140 else '53');expect(pr).to_contain_text('将开一项待处理')
        return b.gap('可比较一个进度读数；仍没有'+('写入、删除、净变化三套口径及活动记录。' if i==140 else '实际完成量、目标基数、累计时迹和真实结束状态。'))
    if m=='责任交接':
        b.open(id_,'follow');f('scope').fill('待交接的'+r['title']);f('trigger.counterparty').fill('相关方 A');f('trigger.days').fill('3');f('trigger.followAt').fill('2026-12-09T17:30')
        expect(pr.locator('time')).to_have_text(['2026-12-09 17:30']);b.sample('followState').select_option('stopped');expect(pr.locator('time')).to_have_count(0)
        return b.gap('能向本人提示跟进「'+r['title']+'」；仍缺'+('责任期间、对方实际接受、恢复原照护规则。' if i==391 else '真正授权给对方、承接确认与结果交回，不把相关方文字当权限。'))
    if m=='临时模式':
        b.open(id_,'period');f('trigger.slots.0').fill('20:00');f('trigger.starts').fill('2026-12-12');f('trigger.ends').fill('2026-12-13')
        expect(pr.locator('time')).to_have_text(['2026-12-12 20:00','2026-12-13 20:00'])
        return b.gap(f'能让单条提醒只在设定窗口内出现；「{r["title"]}」要预览受影响的多条规则、保留必要义务，结束或延长时恢复原配置。')
    b.open(id_,'timeline');f('trigger.anchor').fill(r['title']+' · 交接时间');f('trigger.anchorAt').fill('2026-12-15T09:00');b.choose_actions('complete','snooze')
    label='核实保留的历史' if i>=405 else '核实旧新对象与关联规则'
    f('trigger.items.0.name').fill(label);expect(pr.locator('time')).to_have_text(['2026-12-14 09:00'])
    why=('旧新对象的明确引用、挑选继承规则和历史隔离' if i<=375 else '确定结束的是哪些规则、保留实际历史与未结事项' if i>=405 else '创建真实对象、逐条核对是否建立或迁移关联')
    b.gap(f'能给「{r["title"]}」建提醒核对项，但仍要{why}；不能用同名文字替代业务操作。')


def third(b):
    for j,id_ in enumerate(THIRD+['LS-334','LS-352'],1):
        m=SOURCE[id_]['mechanism']
        if m=='随机召回':recall(b,id_)
        elif m in ('集合汇总','集合巡视'):collection(b,id_)
        else:rejected_third(b,id_)
        if j%25==0: print(f'3: {j} UI trials',flush=True)


def run(batch,record):
    source=json.loads((SRC/f'round-{batch+1:02}.json').read_text(encoding='utf8'))
    planned=(FIRST,SECOND,THIRD)[batch-1]
    outro=(first,globals().get('second'),globals().get('third'))[batch-1]
    assert outro is not None,'batch implementation required'
    core=HTML.read_text(encoding='utf8')
    raw=json.dumps(source,ensure_ascii=False).replace('<','\\u003c')
    html=re.sub(r'(<script type="application/json" id="initial-trials">).*?(</script>)',lambda m:m[1]+raw+m[2],core,count=1,flags=re.S)
    OUT.mkdir(parents=True,exist_ok=True)
    page_path=OUT/f'campaign-{batch}.html';page_path.write_text(html,encoding='utf8')
    exported=OUT/f'campaign-{batch}-export.json'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True)
        context=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1440,'height':925},reduced_motion='reduce')
        page=context.new_page();err=[];external=[]
        page.on('pageerror',lambda e:err.append(str(e)));page.on('request',lambda r:external.append(r.url) if not r.url.startswith('file:') else None)
        page.goto(page_path.as_uri());page.set_default_timeout(7000)
        bench=Bench(page);outro(bench)
        with page.expect_download() as event:bench.action('export').click()
        event.value.save_as(exported)
        trial=json.loads(exported.read_text(encoding='utf8'))['trials']
        assert set(trial)-set(source)==set(planned),(set(planned)-set(trial),set(trial)-set(source)-set(planned))
        results=Counter(trial[id_]['result'] for id_ in planned)
        counts=Counter(x['result'] for id_,x in trial.items() if id_!='scratch')
        assert sum(results.values())==len(planned) and set(results)<= {'verified','gap'},results
        assert sum(counts.values())==94+sum(map(len,(FIRST,SECOND,THIRD)[:batch]))
        page.reload();expect(page.locator('[data-stat=todo]')).to_have_text(str(462-sum(counts.values())))
        for k,v in counts.items():expect(page.locator(f'[data-stat={k}]')).to_have_text(str(v))
        assert not err and not external,(err,external)
        if batch==1:
            bench.open('LS-109');expect(bench.sample('finished.1')).to_have_value('2026-12-06T19:00')
            expect(bench.preview).to_contain_text('已完成于 2026-12-06 19:00');expect(bench.preview.locator('time')).to_have_count(1)
            assert 'finished' not in trial['LS-109']['rule']['trigger']
            bench.open('LS-160');expect(bench.preview).to_contain_text('实际投入')
        browser.close()
    if record:(SRC/f'round-{batch+2:02}.json').write_text(json.dumps(trial,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(f'Batch {batch}: {dict(results)}; cumulative {dict(counts)}; untried {462-sum(counts.values())}',flush=True)


def check_delivery():
    expected=Counter({'verified':244,'gap':218})
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True)
        ctx=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1440,'height':900})
        page=ctx.new_page();errors=[];network=[]
        page.on('pageerror',lambda e:errors.append(str(e)));page.on('request',lambda r:network.append(r.url) if not r.url.startswith('file:') else None)
        page.goto(HTML.as_uri());b=Bench(page)
        expect(page.locator('[data-stat=todo]')).to_have_text('0')
        for key,n in expected.items():expect(page.locator(f'[data-stat={key}]')).to_have_text(str(n))
        expect(page.locator('[data-stat=system]')).to_have_text('9')
        for index, size in enumerate((123,123,122),1):
            page.locator('#batch-filter').select_option(str(index))
            expect(page.locator('#rail-total')).to_have_text(f'共 {size} 条')
            expect(page.locator('#queue-count')).to_contain_text(f'匹配 {size} 条')
            page.locator('#filter').select_option('gap');expect(page.locator('#queue')).not_to_contain_text('试配通过')
            page.locator('#filter').select_option('all')
        page.locator('#batch-filter').select_option('all')
        b.open('LS-109');expect(b.preview).to_contain_text('已完成于 2026-12-06 19:00')
        b.open('LS-095');expect(b.preview).to_contain_text('170.25 CNY')
        b.open('LS-299');expect(b.preview).to_contain_text('较基准 +')
        b.open('LS-152');expect(b.preview).to_contain_text('满足筛选与冷却的历史记录')
        b.open('LS-336');expect(b.preview).to_contain_text('1 条未录入数值或单位')
        b.open('LS-414');expect(page.locator('#verification .badge')).to_have_text('缺能力')
        with page.expect_download() as event:b.action('export').click()
        path=OUT/'campaign-delivery-export.json';event.value.save_as(path)
        trial=json.loads(path.read_text(encoding='utf8'))['trials']
        assert set(trial)-{'scratch'}=={k for k,r in SOURCE.items() if not r['system']}
        assert len(trial)==463 and len([k for k,v in trial.items() if v['result']=='verified' and k!='scratch'])==244
        assert 'poolRows' not in trial['LS-152']['rule']['trigger'] and trial['LS-152']['rehearsal']['poolRows']
        assert 'poolRows' in trial['LS-352']['rehearsal'] and trial['LS-352']['rehearsal']['poolRows']
        for case in ('LS-272','LS-383'):
            assert trial[case]['result']=='verified' and trial[case]['rule']['kind']=='inspect' and trial[case]['rule']['channel']=='local'
            assert 'rehearsal' not in trial[case]
        assert not errors and not network,(errors,network)
        blank=OUT/'campaign-delivery-blank.html';raw=HTML.read_text(encoding='utf8')
        blank.write_text(re.sub(r'(<script type="application/json" id="initial-trials">).*?(</script>)',r'\1{}\2',raw,count=1,flags=re.S),encoding='utf8')
        newctx=browser.new_context(offline=True);import_page=newctx.new_page();import_page.goto(blank.as_uri())
        import_page.locator('#import-file').set_input_files(path)
        expect(import_page.locator('#transfer-status')).to_contain_text('已载入 463 条')
        expect(import_page.locator('[data-stat=todo]')).to_have_text('0')
        import_page.reload();expect(import_page.locator('[data-stat=verified]')).to_have_text('244')
        browser.close()
    print('Delivery: three filters, complete ledger, gap samples, full export/import/reload, zero external requests OK.')


if __name__=='__main__':
    parser=ArgumentParser();parser.add_argument('batch',type=int,choices=(1,2,3),nargs='?');parser.add_argument('--record',action='store_true');parser.add_argument('--check-delivery',action='store_true');args=parser.parse_args()
    if args.check_delivery: check_delivery()
    elif args.batch: run(args.batch,args.record)
    else: parser.error('specify a batch or --check-delivery')
