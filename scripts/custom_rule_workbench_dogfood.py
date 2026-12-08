"""Dogfood the rule workbench through Chrome, starting with an empty trial ledger.

With --record, capture the editor's exported evidence as the cumulative round 02 ledger.
No case data is injected via browser evaluation. Only read-only assertions use evaluate.
"""
from argparse import ArgumentParser
from datetime import datetime, timedelta
from pathlib import Path
import json
import re

from playwright.sync_api import expect, sync_playwright
from build_custom_rule_workbench import DESIGN, ROOT, SRC, read_catalog

SOURCE = {r['id']: r for r in read_catalog()}
OUT = ROOT / '.local/custom-rule-workbench'
HTML = DESIGN / 'THIS_LIFE_custom_rule_workbench_v01.html'


class Bench:
    def __init__(self, p):
        self.p = p
        self.preview = p.locator('#preview')
        self.status = p.locator('#rule-message')

    def action(self, action):
        return self.p.locator(f'[data-act={action}]')

    def field(self, k):
        return self.p.locator(f'[data-key="{k}"]')

    def sample(self, k):
        return self.p.locator(f'[data-sample="{k}"]')

    def open(self, id_, kind=None):
        if not self.p.locator('#search').is_visible():
            self.action('back').click()
        self.p.locator('#search').fill(id_)
        self.p.locator(f'[data-open="{id_}"]').click()
        expect(self.p.locator('#case-title')).to_have_text(SOURCE[id_]['title'])
        if kind:
            self.field('name').fill(SOURCE[id_]['title'])
            self.field('kind').select_option(kind)

    def borrow(self, source):
        self.p.locator('.borrow summary').click()
        self.p.locator('[data-borrow=source]').select_option(source)
        self.action('borrow').click()
        expect(self.status).to_contain_text('仅带入配置结构')
        expect(self.field('name')).to_have_value('')
        expect(self.field('scope')).to_have_value('')
        expect(self.p.locator('#evidence')).to_have_value('')

    def choose_actions(self, *actions):
        for kind in ('ack', 'complete', 'snooze', 'skip'):
            self.p.locator(f'[data-action={kind}]').set_checked(kind in actions)

    def save(self):
        self.action('save').click()
        expect(self.status).to_have_text('已保存，等待推演核对。')

    def verify(self, evidence):
        self.p.locator('#evidence').fill(evidence)
        self.action('verify').click()
        expect(self.status).to_have_text('已记录试配验收。')

    def gap(self, evidence):
        self.p.locator('#evidence').fill(evidence)
        self.action('gap').click()
        expect(self.status).to_have_text('已记下缺口，不计为配完。')

    def offset(self, i, value, unit, side='before'):
        self.field(f'trigger.offsets.{i}.amount').fill(str(value))
        self.field(f'trigger.offsets.{i}.unit').select_option(unit)
        self.field(f'trigger.offsets.{i}.side').select_option(side)


def run_batch(b):
    p, pr, f, sample = b.p, b.preview, b.field, b.sample
    for ls, when, actions in (
        ('071','2026-12-07T19:00',('complete','snooze')), ('072','2026-12-08T10:00',('ack','snooze')),
        ('073','2026-12-08T15:30',('complete','snooze')), ('074','2026-12-09T12:00',('ack','snooze')),
        ('075','2026-12-08T08:00',('ack','snooze')), ('076','2026-12-07T20:00',('complete','snooze')),
        ('077','2026-12-11T17:15',('complete','snooze')), ('078','2026-12-10T17:00',('complete','snooze')),
        ('451','2026-12-18T14:30',('complete','snooze')), ('453','2026-12-10T12:15',('complete','snooze')),
        ('456','2026-12-19T08:30',('ack','snooze')),
    ):
        b.open('LS-'+ls, 'once');f('trigger.at').fill(when);b.choose_actions(*actions)
        expect(pr.locator('time')).to_have_text([when.replace('T',' ')]);b.save()
        b.verify(f'从空白配置单次提醒，预览只有 {when.replace("T"," ")} 一项；已核对选定的处理动作。')

    for ls, time, due, weekdays in (
        ('001','08:00','2026-12-08',()), ('002','12:15','2026-12-07',()), ('004','15:20','2026-12-07',()),
        ('009','22:40','2026-12-07',(1,2,3,4,5)), ('013','21:20','2026-12-07',()),
    ):
        b.open('LS-'+ls,'period');f('trigger.slots.0').fill(time)
        if weekdays:
            f('trigger.cadence').select_option('weekly')
            for day in weekdays:p.locator(f'[data-week="{day}"]').check()
            expect(pr).not_to_contain_text('2026-12-12')
        b.choose_actions('ack','snooze','skip')
        expect(pr.locator('time').first).to_have_text(f'{due} {time}');b.save()
        b.verify(f'从空白试配周期，下一次为 {due} {time}；过去时段不补发。'+('周末排除。' if weekdays else '各天独立显示。'))

    b.open('LS-030','period');f('trigger.starts').fill('2026-12-08');f('trigger.ends').fill('2026-12-09');f('trigger.slots.0').fill('08:00')
    b.action('slot-add').click(); f('trigger.slots.1').fill('08:00');expect(pr).to_contain_text('时段不能为空、重复')
    f('trigger.slots.1').fill('20:00');b.choose_actions('complete','snooze')
    expect(pr.locator('time')).to_have_text(['2026-12-08 08:00','2026-12-08 20:00','2026-12-09 08:00','2026-12-09 20:00'])
    ids=p.evaluate('Rules.projection(d,s).dates.map(x=>x.key)');assert len(ids)==len(set(ids))==4
    b.save();b.verify('从空白放进同一条计划，示例两天四个时段分别生成独立键；同日重复时段被拦，结束日后无预约。仅演示按已有计划提醒。')

    for ls, scope, days in (
        ('021','洗手间用品',90),('022','个人护理',14),('023','个人护理',42),('025','洗手间用品',28),
        ('026','洗手间梳子',21),('157','主卧床单',14),('158','主卧被套',28),('159','主卧枕套',10),
        ('163','主卧床底',14),('187','客厅窗帘',120),('217','书房换气设备',60),('235','窗台盆栽',45),
        ('245','客厅宠物窝',14),('309','通勤车辆',28),('361','项目 A',7),
    ):
        b.open('LS-'+ls,'after');f('scope').fill(scope);f('trigger.days').fill(str(days));b.choose_actions('complete','snooze','skip')
        expect(pr).to_contain_text('等待核实');expect(pr.locator('time')).to_have_count(0)
        f('trigger.firstAt').fill('2026-12-08T19:00');expect(pr.locator('time')).to_have_text(['2026-12-08 19:00'])
        recent='2026-12-06T11:20';sample('completed').fill(recent)
        shifted=(datetime.fromisoformat(recent)+timedelta(days=days)).strftime('%Y-%m-%d %H:%M')
        expect(pr.locator('time')).to_have_text([shifted]);expect(pr).to_contain_text('延后本次不改基准');b.save()
        b.verify(f'无历史时明确设首次，不伪造完成；补录实际完成后按 {days} 天得到 {shifted}，首次预约不再并列。间隔只作示例参数。')

    for ls, name, days, second in (
        ('041','预约日期',2,0), ('042','预约日期',1,0),('045','约定的复诊时间',3,1),
        ('085','项目交付截止',7,1),('086','作业提交截止',3,0),('087','报名截止',4,1),
        ('091','图书约定归还时间',3,0),('285','已有租约截止',10,3),('287','设备证书到期日',10,3),
        ('360','证件核实截止',7,2),
    ):
        b.open('LS-'+ls,'relative');f('trigger.anchor').fill(name);f('trigger.basis').select_option('deadline');b.offset(0,days,'days')
        if second:b.action('offset-add').click();b.offset(1,second,'days')
        b.choose_actions('complete','snooze');expect(pr.locator('time')).to_have_count(0)
        sample('anchor').fill('2026-12-26T09:00');expect(pr.locator('time')).to_have_count(2 if second else 1)
        sample('anchor').fill('2026-12-28T09:00')
        dates=[(datetime(2026,12,28,9)-timedelta(days=n)).strftime('%Y-%m-%d %H:%M') for n in ([days,second] if second else [days])]
        expect(pr.locator('time')).to_have_text(dates)
        assert len(set(p.evaluate('Rules.projection(d,s).dates.map(x=>x.key)')))==1
        b.save();b.verify('锚点未知无预约；示例日期由 12 月 26 日改到 28 日，偏移跟着移动。同一截止事项的多次提示不拆成多个事务。')

    # Try richer cases, record inability only after contrasting it with the generic editor.
    b.open('LS-015','period');f('trigger.cadence').select_option('weekly'); f('trigger.slots.0').fill('08:00')
    p.locator('[data-week="6"]').check();expect(pr).to_contain_text('每周指定星期')
    b.gap('每周可选多个星期，但时段套在所有已选日上。周末和工作日不同模板，以及只改本周六的例外，仍不能在同一规则表达。')
    b.open('LS-016','condition');f('trigger.conditions.0.kind').select_option('age');f('trigger.conditions.0.source').fill('专注时迹');f('trigger.conditions.0.value').fill('1');expect(pr).to_contain_text('没有有效记录')
    b.gap('只支持距上次记录的天数或数值，无法表达进行中时迹的连续分钟数与暂停。活动传感器也未接入。')
    b.open('LS-037','period');f('trigger.slots.0').fill('20:00');b.choose_actions('complete','snooze')
    for i, name in enumerate(['同次读数 A','同次读数 B']):
        b.action('field-add').click(); f(f'fields.{i}.title').fill(name);f(f'fields.{i}.kind').select_option('number');f(f'fields.{i}.unit').fill('示例单位')
    expect(pr).to_contain_text('同次读数 A（数值）');b.save()
    b.gap('能配置同屏两个读数字段，但不能表达成组观测的整组保存、同日多次和逐笔更正语义；不把两个通用字段记成完成。')
    b.open('LS-046','condition');f('trigger.conditions.0.kind').select_option('age');f('trigger.conditions.0.source').fill('最近实际通话');f('trigger.conditions.0.value').fill('14');expect(pr).to_contain_text('数据待核实')
    sample('observed.0.at').fill('2026-11-21T09:00');expect(pr).to_contain_text('将开一项待处理');b.save()
    b.gap('通用间隔能推演，但来源只是标签，无法绑定「有效通话、见面」而忽略未接通，也没有联系邀请的冷却期。')
    b.open('LS-053','relative');f('trigger.anchor').fill('家人生日');sample('anchor').fill('2026-12-28T09:00');expect(pr).to_contain_text('多次提示')
    b.gap('可以模拟某年已知生日的提前量，但不能确定每年公历／农历重现、闰月规则或当年例外；不能用一次性日期冒充。')
    b.open('LS-079','relative');f('trigger.anchor').fill('当日下班');f('trigger.basis').select_option('actual');b.offset(0,30,'minutes','after');sample('anchor').fill('2026-12-07T08:30');expect(pr).to_contain_text('2026-12-07 09:00')
    b.gap('能表达相对实际下班的偏移，但缺班次源、夜班模板与临时换班；目前是手填单次时间，不能标完成。')
    b.open('LS-108','relative');f('trigger.anchor').fill('出发');b.action('offset-add').click();b.offset(1,3,'hours');sample('anchor').fill('2026-12-25T09:00');expect(pr.locator('time')).to_have_count(2)
    b.gap('能给一个锚点排多次提示，但两个准备项要分别确认、一项已完成后改期不动。当前偏移属于同一事项，缺独立清单动作。')
    b.open('LS-166','after');b.choose_actions('complete','snooze');expect(pr).to_contain_text('等待核实')
    b.gap('这里的「完成后」是下一次循环，不是一次洗衣里的机器等待。缺阶段和人手确认；不能让等待结束等同于完成。')
    b.open('LS-233','after');b.choose_actions('complete','snooze');b.action('field-add').click();f('fields.0.title').fill('观察结果');f('fields.0.kind').select_option('choice');f('fields.0.choices').fill('还湿,需处理');expect(pr).to_contain_text('观察结果（选项）');b.save()
    b.gap('能记录检查结果并重算检查周期，但不能根据「需处理」建立独立后续动作；浇水不应与完成检查共享一个事实。')
    b.open('LS-239','period');f('scope').fill('一只宠物');f('trigger.slots.0').fill('18:30');b.choose_actions('complete','snooze');expect(pr).to_contain_text('时段独立确认')
    b.gap('能列一个对象的时段，缺可引用的多个宠物及餐次级去重和实际执行人；仅改对象标签不会把历史隔离。')
    b.open('LS-249','condition');f('trigger.conditions.0.source').fill('最近盘点');f('trigger.conditions.0.unit').fill('kg');f('trigger.conditions.0.compare').select_option('lte');f('trigger.conditions.0.value').fill('0.5');f('trigger.conditions.0.fresh').fill('3')
    expect(pr).to_contain_text('数据待核实');sample('observed.0.at').fill('2026-11-20T11:00');sample('observed.0.value').fill('0.3');expect(pr).to_contain_text('读数过期')
    sample('observed.0.at').fill('2026-12-06T12:00');expect(pr).to_contain_text('将开一项待处理');sample('open').check();expect(pr).to_contain_text('不再新建');b.save()
    b.gap('低库存、过期读数和去重可用同一条件预演；工具还不能表达下单、实际收货、盘点和消耗等有不同写入含义的库存动作。')
    b.open('LS-299','condition');f('trigger.conditions.0.source').fill('累计里程');f('trigger.conditions.0.unit').fill('km');f('trigger.conditions.0.value').fill('28500');b.action('condition-add').click();f('trigger.conditions.1.source').fill('上次保养');f('trigger.conditions.1.kind').select_option('age');f('trigger.conditions.1.value').fill('180')
    sample('observed.1.at').fill('2026-05-04T09:00');expect(pr).to_contain_text('将开一项待处理');f('trigger.combine').select_option('all');expect(pr).to_contain_text('数据待核实')
    sample('observed.0.at').fill('2026-12-06T09:00');sample('observed.0.value').fill('28000');expect(pr).to_contain_text('尚未满足');b.save()
    b.gap('任一／同时条件均可推演，缺「相对上次保养里程」和结案后基准重置；不能把手填的绝对里程阈值和天数冒充完整规则。')
    b.open('LS-313','period');f('trigger.cadence').select_option('monthly');f('trigger.monthDay').fill('31');f('trigger.slots.0').fill('20:00');f('trigger.starts').fill('2027-02-01');f('trigger.ends').fill('2027-03-31');expect(pr.locator('time')).to_have_text(['2027-02-28 20:00','2027-03-31 20:00']);f('trigger.shortMonth').select_option('skip');expect(pr.locator('time')).to_have_text(['2027-03-31 20:00'])
    b.gap('短月处理可预演，但月度提醒不等于账期。缺账单日与还款日的归属、按期金额及部分付款，不能标成已做完信用卡。')
    b.open('LS-342','relative');f('trigger.anchor').fill('试用截止');b.offset(0,3,'days');sample('anchor').fill('2026-12-16T09:00');expect(pr.locator('time')).to_have_text(['2026-12-13 09:00'])
    b.gap('一个截止支持多次提示，取消截止和转付费却是两个各自存在的节点，不一定相隔固定天数。通用工具缺多锚点简编。')
    b.open('LS-354','relative');f('trigger.anchor').fill('护照到期');b.offset(0,30,'days');b.action('offset-add').click();b.offset(1,7,'days');sample('anchor').fill('2027-01-20T09:00');expect(pr.locator('time')).to_have_count(2)
    b.gap('通用时间可配多阶段预警；证件接续需要新旧对象及去重关系，不能只改旧证截止日。已有专用 LC08 不等于编辑器支持。')
    b.open('LS-383','after');b.choose_actions('complete','snooze');f('scope').fill('书房/柜子/盒子');expect(pr).to_contain_text('等待核实');b.save()
    b.gap('对象字段是文字标签，不能引用空间树或移动容器后沿用同一物品身份。改文字不会自动迁移引用。')

    b.open('LS-424');expect(p.locator('#work')).to_contain_text('由系统维护');expect(b.action('save')).to_have_count(0)
    # Out-of-catalog example proves the editor is not dispatching by LS ID.
    b.action('scratch').click();f('name').fill('磨豆机用满 200 次或保养超过 180 天');f('kind').select_option('condition')
    f('trigger.conditions.0.source').fill('磨豆机累计使用');f('trigger.conditions.0.unit').fill('次');f('trigger.conditions.0.value').fill('200')
    b.action('condition-add').click();f('trigger.conditions.1.source').fill('上次实际保养');f('trigger.conditions.1.kind').select_option('age');f('trigger.conditions.1.value').fill('180')
    expect(pr).to_contain_text('数据待核实'); sample('observed.0.value').fill('201');sample('observed.0.at').fill('2026-12-06T10:00');expect(pr).to_contain_text('将开一项待处理');sample('open').check();expect(pr).to_contain_text('不再新建')
    b.choose_actions('complete','snooze');b.action('field-add').click();f('fields.0.title').fill('保养备注');b.save();b.verify('从空白组合累计次数与间隔条件，缺数据不当零、已有待处理不再开；可加结果备注。不在 Excel 471 条内。')


def run_round_02(b):
    p, pr, f = b.p, b.preview, b.field

    # Reproduce the round-01 gap, then replace it with a genuine one-rule configuration.
    b.open('LS-015', 'period')
    f('trigger.cadence').select_option('weeklySplit')
    expect(pr).to_contain_text('至少一天添加常规时段')
    for day, time in [(1,'07:10'),(5,'07:35'),(6,'09:00'),(0,'09:30')]:
        p.locator(f'[data-act=day-slot-add][data-i="{day}"]').click()
        f(f'trigger.daySlots.{day}.0').fill(time)
    sat_add=p.locator('[data-act=day-slot-add][data-i="6"]')
    sat_add.click(); f('trigger.daySlots.6.1').fill('09:00')
    expect(pr).to_contain_text('同一天的时段不能为空、重复')
    f('trigger.daySlots.6.1').fill('13:00')
    f('trigger.starts').fill('2026-12-07');f('trigger.ends').fill('2026-12-20')
    for i,date,mode in [(0,'2026-12-12','replace'),(1,'2026-12-13','skip'),(2,'2026-12-08','replace')]:
        b.action('override-add').click();f(f'trigger.overrides.{i}.date').fill(date)
        f(f'trigger.overrides.{i}.mode').select_option(mode)
    f('trigger.overrides.0.slots.0').fill('08:10');f('trigger.overrides.2.slots.0').fill('11:15')
    f('trigger.overrides.2.date').fill('2026-12-12');expect(pr).to_contain_text('同一天只能有一条临时调整')
    f('trigger.overrides.2.date').fill('2026-12-22');expect(pr).to_contain_text('必须在周期起止范围内')
    f('trigger.overrides.2.date').fill('2026-12-08')
    expect(pr.locator('time')).to_have_text(['2026-12-08 11:15','2026-12-11 07:35','2026-12-12 08:10','2026-12-14 07:10','2026-12-18 07:35','2026-12-19 09:00','2026-12-19 13:00','2026-12-20 09:30'])
    expect(pr.get_by_text('临时时段',exact=True)).to_have_count(2)
    b.save();b.verify('同一周规则可分别设周一／五／六／日。临时周六整日换时段、周日跳过、原先不排的周二加一次；下周自动回常规，不补过去时段。重复日期、重复时段、范围外日期都拒绝。')

    b.open('LS-012');b.borrow('LS-015')
    expect(f('trigger.cadence')).to_have_value('weeklySplit')
    expect(f('trigger.daySlots.6.1')).to_have_value('')
    expect(f('trigger.overrides.0.date')).to_have_count(0)
    expect(p.locator('#verification .badge')).to_have_text('未试配')
    f('name').fill(SOURCE['LS-012']['title'])
    p.locator('[data-act=day-slot-remove][data-i="1:0"]').click()
    p.locator('[data-act=day-slot-remove][data-i="6:1"]').click()
    f('trigger.starts').fill('2026-12-11'); f('trigger.ends').fill('2026-12-13')
    for day,time in [(5,'23:00'),(6,'23:40'),(0,'22:35')]:
        f(f'trigger.daySlots.{day}.0').fill(time)
    b.action('override-add').click(); f('trigger.overrides.0.date').fill('2026-12-12')
    expect(pr.locator('time')).to_have_text(['2026-12-11 23:00','2026-12-13 22:35'])
    b.save();b.verify('周五、六、日分别设屏幕收尾时段；临时跳过周六，不影响周五和周日。提醒不尝试控制手机。')

    b.open('LS-006','period');f('trigger.cadence').select_option('weeklySplit')
    f('trigger.starts').fill('2026-12-07');f('trigger.ends').fill('2026-12-14')
    for day,time in [(1,'18:50'),(3,'21:15')]:
        p.locator(f'[data-act=day-slot-add][data-i="{day}"]').click();f(f'trigger.daySlots.{day}.0').fill(time)
    b.action('override-add').click();f('trigger.overrides.0.date').fill('2026-12-13')
    f('trigger.overrides.0.mode').select_option('replace');f('trigger.overrides.0.slots.0').fill('17:00')
    b.choose_actions('complete','snooze','skip')
    expect(pr.locator('time')).to_have_text(['2026-12-07 18:50','2026-12-09 21:15','2026-12-13 17:00','2026-12-14 18:50'])
    b.save();b.verify('按实际备餐日配周一早档、周三晚档；这周日临时加做，下周不自动重复；有截止日。')

    for ls, clock, actions in (
        ('003','18:40',('ack','snooze','skip')), ('005','21:05',('complete','snooze','skip')),
        ('007','13:10',('complete','snooze','skip')),('010','07:35',('ack','snooze')),
        ('011','13:25',('ack','snooze')),('014','08:10',('ack','snooze')),
    ):
        b.open('LS-'+ls); b.borrow('LS-002');f('name').fill(SOURCE['LS-'+ls]['title'])
        expect(f('kind')).to_have_value('period');expect(f('trigger.slots.0')).to_have_value('')
        f('trigger.slots.0').fill(clock);b.choose_actions(*actions)
        expected=('2026-12-08' if clock<'10:00' else '2026-12-07')+' '+clock
        expect(pr.locator('time').first).to_have_text(expected);b.save()
        b.verify(f'复用每日结构，自己填写 {clock} 与对应处理动作；示例下一次为 {expected}，不补今天已过去的时段。')

    # These are date-based reminders, not services that renew, pay, or transfer anything.
    for ls,scope,anchor,base,days in (
        ('043','验光预约','用户确认的验光日期','2026-12-18T14:30',(2,)),
        ('044','待核实的预约','已安排的核实日期','2026-12-19T09:00',(3,1)),
        ('088','工作室租赁','确认的续签截止','2027-01-20T18:00',(10,2)),
        ('089','项目出差','本期报销截止','2026-12-28T17:00',(4,1)),
        ('090','课程报名','申请材料截止','2026-12-30T20:00',(7,2)),
        ('092','合作邀约','约定回复期限','2026-12-16T16:00',(3,)),
        ('093','作品征集','作品提交截止','2027-01-08T22:00',(5,2)),
        ('094','工作室 L 资料','缴交资料期限','2026-12-22T18:00',(2,1)),
        ('286','工作室物业','合同有效期','2027-02-15T18:00',(30,7)),
        ('288','客厅设备 A','延保有效期','2027-03-05T09:00',(21,5)),
        ('289','家庭网络','当前网络合约到期','2027-01-31T19:00',(20,3)),
        ('290','住所 A','当前保单到期','2027-02-22T16:50',(28,7)),
        ('437','车辆 A','本期保单到期','2027-01-25T09:25',(18,3)),
        ('440','车辆 B','本次核实的年检期限','2027-03-12T14:00',(30,10)),
    ):
        id_='LS-'+ls;b.open(id_);b.borrow('LS-041' if len(days)==1 else 'LS-285')
        expect(f('kind')).to_have_value('relative');expect(f('trigger.anchor')).to_have_value('');expect(f('trigger.anchorAt')).to_have_value('')
        expect(b.sample('anchor')).to_have_value('');expect(p.locator('#verification .badge')).to_have_text('未试配')
        f('name').fill(SOURCE[id_]['title']);f('scope').fill(scope);f('trigger.anchor').fill(anchor)
        for i,day in enumerate(days): b.offset(i,day,'days')
        expect(pr.locator('time')).to_have_count(0)
        f('trigger.anchorAt').fill(base);stamp=datetime.fromisoformat(base)
        dates=[(stamp-timedelta(days=n)).strftime('%Y-%m-%d %H:%M') for n in days]
        expect(pr.locator('time')).to_have_text(dates);b.save()
        moved=stamp+timedelta(days=2);b.sample('anchor').fill(moved.isoformat(timespec='minutes'))
        expect(pr.locator('time')).to_have_text([(moved-timedelta(days=n)).strftime('%Y-%m-%d %H:%M') for n in days])
        b.sample('anchor').fill('');expect(pr.locator('time')).to_have_text(dates)
        b.verify(f'规则保存已知的{anchor}（{base.replace("T"," ")}）；提前{"、".join(map(str,days))}天。临时试算改期后二者同步挪动，清掉试算回到保存值；不执行实际业务。')

    b.open('LS-442');b.borrow('LS-453');expect(f('trigger.at')).to_have_value('')
    f('name').fill('兽医预约');f('scope').fill('宠物 A');f('trigger.at').fill('2026-12-16T14:40')
    expect(pr.locator('time')).to_have_text(['2026-12-16 14:40']);b.save()
    b.verify('一条用户已确认预约的单次提醒，保留宠物标签，不替用户预约。')

    for ls,scope,days,recent in (
        ('436','次卧床单',12,'2026-12-05T16:00'), ('444','项目归档盘',7,'2026-12-06T21:45'),
        ('465','片段素材盘',9,'2026-12-07T07:20'),('466','独立项目 A',5,'2026-12-07T09:00'),
        ('469','窗台草本',10,'2026-12-05T07:50'),
    ):
        id_='LS-'+ls;b.open(id_);b.borrow('LS-157')
        expect(f('kind')).to_have_value('after');expect(b.sample('completed')).to_have_value('');expect(f('trigger.firstAt')).to_have_value('')
        f('name').fill(SOURCE[id_]['title']);f('scope').fill(scope);f('trigger.days').fill(str(days))
        expect(pr).to_contain_text('等待核实');f('trigger.firstAt').fill('2026-12-09T08:20')
        expect(pr.locator('time')).to_have_text(['2026-12-09 08:20']);b.sample('completed').fill(recent)
        target=(datetime.fromisoformat(recent)+timedelta(days=days)).strftime('%Y-%m-%d %H:%M')
        expect(pr.locator('time')).to_have_text([target]);b.save()
        b.verify(f'{scope}按确认完成后的 {days} 天滚动；缺记录时可显式预约第一次。模拟补录后只按真实完成时点推算，下一次 {target}；不自动备份或养护。')

    for ls,kind,details in (
        ('079','period','按星期分别设时段通过，但轮班跨周循环需要按相对班期，不等同每七天重复；还缺从班次下班节点取偏移。'),
        ('081','relative','手填一个结束时间可推演一次，无法跟随后续跨日夜班的实际下班事件。'),
        ('109','relative','同一会议可多次提醒，但资料准备项要各自确认；多提醒属于同一发生项，不是清单。'),
        ('118','relative','可以改出发日并平移偏移，但多个准备项不能单独改期或完成。不能靠多个提醒模拟检查清单。'),
        ('136','condition','页数阈值可以试算，但缺当前页／总页的关联、每次阅读、已读完和重新阅读的状态。'),
        ('160','after','循环与补录日期可推演，但此条的计时要能保存一次实际投入，目前只有完成时刻。'),
        ('334','condition','可以比较两个单独读数，不能选择未来一段时间的财务对象集合、分币种汇总并保留未知金额。'),
        ('352','period','周期只会安排一次提醒，未能选择订阅集合，也不能逐一核实保留或取消。'),
        ('370','once','可以安排换电脑的日期，但选不出旧新对象，无法对配置继承与历史隔离逐项确认。'),
    ):
        b.open('LS-'+ls,kind)
        if kind=='relative':
            f('trigger.anchor').fill({'081':'夜班结束','109':'会议开始','118':'出差出发'}[ls])
            side='after' if ls=='081' else 'before'
            if ls=='081': f('trigger.basis').select_option('actual');f('trigger.anchorAt').fill('2026-12-07T08:00')
            else: f('trigger.anchorAt').fill('2026-12-18T16:00')
            b.offset(0,3,'hours',side);b.action('offset-add').click();b.offset(1,5,'hours',side)
            expect(pr.get_by_text('同一事项的提醒',exact=True)).to_have_count(2)
        elif kind=='period':
            if ls=='079':
                f('trigger.cadence').select_option('weeklySplit');p.locator('[data-act=day-slot-add][data-i="1"]').click();f('trigger.daySlots.1.0').fill('19:15')
                expect(pr.locator('time').nth(1)).to_have_text('2026-12-14 19:15')
            else:f('trigger.slots.0').fill('20:00');expect(pr.locator('time').first).to_have_text('2026-12-07 20:00')
        elif kind=='condition':
            f('trigger.conditions.0.source').fill('未来待付金额' if ls=='334' else '当前页码')
            f('trigger.conditions.0.unit').fill('元' if ls=='334' else '页');f('trigger.conditions.0.value').fill('120')
            b.sample('observed.0.at').fill('2026-12-06T16:00');b.sample('observed.0.value').fill('121')
            expect(pr).to_contain_text('将开一项待处理')
        elif kind=='after':
            b.choose_actions('complete');b.sample('completed').fill('2026-12-06T20:00')
            expect(pr.locator('time')).to_have_text(['2026-12-20 20:00'])
        else: f('trigger.at').fill('2026-12-08T15:30');expect(pr.locator('time')).to_have_text(['2026-12-08 15:30'])
        b.gap(details)


def test_rehearsal_after_reload(b):
    p,pr,f=b.p,b.preview,b.field
    b.open('LS-466');expect(b.sample('completed')).to_have_value('2026-12-07T09:00')
    expect(pr.locator('time')).to_have_text(['2026-12-12 09:00'])
    b.open('LS-043');expect(f('trigger.anchorAt')).to_have_value('2026-12-18T14:30')
    expect(b.sample('anchor')).to_have_value('');expect(pr.locator('time')).to_have_text(['2026-12-16 14:30'])
    b.open('LS-015');expect(f('trigger.overrides.0.date')).to_have_value('2026-12-08')
    expect(pr.get_by_text('临时时段',exact=True)).to_have_count(2)
    b.open('LS-467') # not trialed; do not change the ledger after verifying isolated draft state
    b.borrow('scratch')
    expect(f('kind')).to_have_value('condition');expect(f('trigger.conditions.0.source')).to_have_value('')
    expect(f('fields.0.title')).to_have_value('保养备注')
    expect(p.locator('[data-action=complete]')).to_be_checked();expect(b.sample('observed.0.at')).to_have_value('')
    expect(b.sample('open')).not_to_be_checked();expect(p.locator('#verification .badge')).to_have_text('未试配')
    b.action('verify').click();expect(b.status).to_have_text('填写提醒标题。')


def test_legacy_upgrade(browser, url):
    context=browser.new_context(offline=True)
    page=context.new_page()
    legacy=json.loads((SRC/'round-01.json').read_text(encoding='utf8'))
    legacy['LS-001']['rule']['name']='本机改过的早餐提醒'
    page.add_init_script(f"""try {{
        const key='this-life-custom-rule-workbench-v1';
        if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({json.dumps(legacy,ensure_ascii=True)}));
    }} catch {{}}""")
    page.goto(url)
    b=Bench(page)
    shown=page.locator('#initial-trials').text_content()
    count=sum(r['result']=='verified' for k,r in json.loads(shown).items() if k.startswith('LS-'))
    expect(page.locator('[data-stat=verified]')).to_have_text(str(count))
    expect(b.field('name')).to_have_value('本机改过的早餐提醒')
    b.open('LS-015');expect(page.locator('#verification .badge')).to_have_text('试配通过')
    b.open('LS-001');b.save();page.reload();expect(b.field('name')).to_have_value('本机改过的早餐提醒')
    assert page.evaluate("Object.keys(JSON.parse(localStorage.getItem('this-life-custom-rule-workbench-v2')))")==['LS-001']
    context.close()


def test_layout(browser, url):
    for width, height in ((320,650),(390,844),(760,820),(768,820),(1024,768),(1180,860),(1440,900)):
        c=browser.new_context(viewport={'width':width,'height':height},offline=True)
        p=c.new_page(); p.goto(url); b=Bench(p)
        compact=width<=760
        rail=p.get_by_role('complementary',name='场景台账')
        expect(rail).to_be_visible()
        if compact:
            expect(p.locator('#work')).not_to_be_visible()
        for id_ in ('LS-030','LS-015','LS-109','LS-157','LS-299','LS-152','LS-424'):
            b.open(id_)
            assert p.locator('html').evaluate('e=>e.scrollWidth<=e.clientWidth+1'),(id_,width)
            if compact:
                expect(rail).not_to_be_visible()
                expect(b.action('back')).to_be_visible()
        b.open('LS-015')
        if width in (390,1024,1440):
            p.screenshot(path=OUT/f'responsive-{width}-editor.png')
        if width>=1180:
            assert p.locator('#projection').bounding_box()['x']>p.locator('#editor').bounding_box()['x']
        if 760<width<1180:
            assert abs(p.locator('#projection').bounding_box()['x']-p.locator('#editor').bounding_box()['x'])<=1
            p.locator('[data-act=jump][data-i=preview]').click()
            expect(p.locator('#preview h3')).to_be_focused()
        if compact:
            b.action('back').click()
            p.locator('#search').fill('')
            b.action('page-next').click()
            row=p.locator('#queue [data-open]').nth(10)
            row.scroll_into_view_if_needed()
            p.wait_for_function('window.scrollY > 200')
            old_y=p.evaluate('window.scrollY')
            old_count=p.locator('#queue-count').inner_text()
            row.click()
            p.locator('[data-act=jump][data-i=preview]').click()
            expect(p.locator('#preview h3')).to_be_focused()
            assert p.locator('.case-nav').bounding_box()['y']>=-1
            assert p.locator('#preview').bounding_box()['y']>=p.locator('.case-nav').bounding_box()['height']
            p.locator('[data-act=jump][data-i=verification]').click()
            expect(p.locator('#verification h3')).to_be_focused()
            b.action('back').click()
            expect(p.locator('#queue-count')).to_have_text(old_count)
            assert abs(p.evaluate('window.scrollY')-old_y)<6,(width,old_y,p.evaluate('window.scrollY'))
            if width==390:
                p.evaluate('window.scrollTo(0,0)')
                p.screenshot(path=OUT/'responsive-390-directory.png')
        p.locator('[data-inspect=library]').first.click()
        dialog=p.get_by_role('dialog')
        expect(dialog).to_be_visible()
        assert dialog.evaluate('el=>el.scrollWidth<=el.clientWidth'),width
        p.keyboard.press('Escape');expect(dialog).not_to_be_visible()
        p.goto(url+'#LS-383');expect(p.locator('#case-title')).to_have_text(SOURCE['LS-383']['title'])
        expect(p.locator('[data-act=jump][data-i=inspection-run]')).to_be_visible()
        if compact:
            expect(rail).not_to_be_visible()
        c.close()


if __name__=='__main__':
    parser=ArgumentParser();parser.add_argument('--record',action='store_true');args=parser.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    empty=OUT/'blank.html'
    text=HTML.read_text(encoding='utf8')
    empty.write_text(re.sub(r'(<script type="application/json" id="initial-trials">).*?(</script>)',r'\1{}\2',text, count=1, flags=re.S),encoding='utf8')
    with sync_playwright() as x:
        browser=x.chromium.launch(channel='chrome',headless=True)
        context=browser.new_context(accept_downloads=True,offline=True,viewport={'width':1440,'height':900})
        p=context.new_page();errors=[];external=[]
        p.on('pageerror',lambda e:errors.append(str(e)));p.on('request',lambda r:external.append(r.url) if not r.url.startswith('file:') else None)
        p.goto(empty.as_uri());b=Bench(p)
        expect(p.locator('[data-stat=todo]')).to_have_text('462');expect(p.locator('[data-stat=system]')).to_have_text('9')
        run_batch(b)
        run_round_02(b)
        with p.expect_download() as event:b.action('export').click()
        exported=OUT/'trial-export.json';event.value.save_as(exported)
        obj=json.loads(exported.read_text(encoding='utf8'));trials=obj['trials']
        ids=[k for k,v in trials.items() if k.startswith('LS-') and v['result']=='verified'];gaps=[k for k,v in trials.items() if v['result']=='gap']
        assert len(ids)==71 and len(gaps)==23 and trials['scratch']['result']=='verified',(len(ids),len(gaps))
        assert trials['LS-466']['rehearsal']['completed']=='2026-12-07T09:00' and 'completed' not in trials['LS-466']['rule']['trigger']
        assert 'anchorAt' in trials['LS-043']['rule']['trigger'] and trials['LS-043']['rehearsal']['anchor']==''
        expect(p.locator('[data-stat=verified]')).to_have_text('71');expect(p.locator('[data-stat=gap]')).to_have_text('23');expect(p.locator('[data-stat=todo]')).to_have_text('368')
        p.reload();expect(p.locator('[data-stat=verified]')).to_have_text('71');test_rehearsal_after_reload(b);context.close()
        fresh=browser.new_context(offline=True);pg=fresh.new_page();pg.goto(empty.as_uri());pg.locator('#import-file').set_input_files(exported)
        expect(pg.locator('[data-stat=verified]')).to_have_text('71');expect(pg.locator('#transfer-status')).to_contain_text('已载入 95 条');fresh.close()
        assert not errors and not external,(errors,external)
        test_layout(browser,HTML.as_uri())
        if not args.record: test_legacy_upgrade(browser,HTML.as_uri())
        browser.close()
    if args.record:(SRC/'round-02.json').write_text(json.dumps(trials,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(f'{len(SOURCE)} indexed; {len(ids)} in-catalog rules passed example runs; {len(gaps)} capability gaps; 9 excluded system cases; one new rule, local reload and export/import, 320–1440px layout OK.')
