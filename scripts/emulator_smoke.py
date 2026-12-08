"""Native UI smoke test. Only run against the disposable .smoke bundle (see README)."""
import argparse, json, os, re, subprocess, tempfile, time, sys
from pathlib import Path

BUNDLE = 'com.thislife.journal.smoke'
parser = argparse.ArgumentParser()
parser.add_argument('--target', required=True, help='explicit HDC emulator serial')
parser.add_argument('--studio', default=os.environ.get('DEVECO_STUDIO_HOME', 'G:/Huawei/DevEco Studio'))
parser.add_argument('--bundle', default=BUNDLE)
parser.add_argument('--screenshots', type=Path, help='Optional destination for native screenshots')
parser.add_argument('--scenario', choices=['All','FutureLinks','InviteDelivery','ChatDrawers','Settings','DailyMail','DiaryTyping','NativeLetters','BatchTwo','FutureAnswers','HistoryBatch','MotionBatch','MobileMicro','ScrollSpring','MessageActions','FavoritesHub','SharedEntry','MyLifeQuestion','ContactReminder','NearPlans','CleaningForm','QuickRecords','RoundedSurfaces','FutureHome','Scene471'], default='All')
args = parser.parse_args()
if not re.fullmatch(r'com\.thislife\.journal\.smoke[0-9]*', args.bundle): parser.error('only isolated smoke bundles are accepted')
if args.scenario == 'Scene471':
    if not re.fullmatch(r'com\.thislife\.journal\.smoke[0-9]+', args.bundle): parser.error('Scene471 requires a disposable per-run bundle')
    subprocess.run(['powershell.exe','-NoProfile','-ExecutionPolicy','Bypass','-File',str(Path(__file__).with_name('assert-smoke-emulator.ps1')),'-Target',args.target], check=True)
BUNDLE = args.bundle
hdc = str(Path(args.studio) / 'sdk/default/openharmony/toolchains/hdc.exe')
local = Path(tempfile.mkdtemp(prefix='life-ui-test-'))

def cmd(*parts):
    return subprocess.check_output([hdc, '-t', args.target, *parts], encoding='utf8', errors='replace', timeout=20)

def nodes():
    out = cmd('shell','uitest','dumpLayout','-p','/data/local/tmp/this_life_smoke.json')
    if 'saved' not in out: raise RuntimeError(out)
    cmd('file','recv','/data/local/tmp/this_life_smoke.json',str(local/'tree.json'))
    def walk(n):
        yield n['attributes']
        for c in n['children']: yield from walk(c)
    return list(walk(json.loads((local/'tree.json').read_text(encoding='utf8'))))

def find(label=None, typ=None, nth=0):
    for attempt in range(5):
        tree = nodes()
        matches=[a for a in tree if (label is None or any(a.get(k)==label for k in ('text', 'id', 'description'))) and (not typ or a.get('type')==typ) and a.get('visible')=='true']
        if len(matches)>nth: return matches[nth]
        time.sleep(.2)
    raise AssertionError(f'Not found: {label}, {typ}, {nth}. On-screen: '+str([a['text'] for a in tree if a['text']]))

def center(node):
    x1,y1,x2,y2=map(int,re.findall(r'-?\d+',node['bounds']));return str((x1+x2)//2),str((y1+y2)//2)

def tap(label,typ=None):
    cmd('shell','uitest','uiInput','click',*center(find(label,typ))); time.sleep(.22)

def type_into(kind,text,nth=0):
    cmd('shell','uitest','uiInput','inputText',*center(find(typ=kind,nth=nth)),text);time.sleep(.35)
    cmd('shell','uitest','uiInput','keyEvent','Back');time.sleep(.25)

def tap_answer():
    answer = next(a for a in nodes() if a.get('id','').startswith('future-answer-') and a.get('visible')=='true')
    tap(answer['id'])

def field(label,text):
    cmd('shell','uitest','uiInput','inputText',*center(find(label)),text);time.sleep(.35)
    cmd('shell','uitest','uiInput','keyEvent','Back');time.sleep(.25)

def replace_field(label,text):
    # Input injection otherwise appends to a prefilled ArkUI field.
    tap_reveal(label,'TextInput')
    cmd('shell','uitest','uiInput','keyEvent','2072','2017')  # Ctrl+A
    cmd('shell','uitest','uiInput','keyEvent','2055')  # Backspace
    cmd('shell','uitest','uiInput','text',text);time.sleep(.35)
    back()
    assert find(label,'TextInput')['text']==text, find(label,'TextInput')

def reveal(label, typ=None, *, toward_top=False, prefix=False, text_prefix=False):
    # Use the current UI bounds so the swipe works across emulator densities.
    for i in range(7):
        tree=nodes()
        for a in tree:
            if (a.get('visible')=='true' and (not typ or a.get('type')==typ)
                and (a.get('id','').startswith(label) if prefix else a.get('text','').startswith(label) if text_prefix else label in (a.get('text'),a.get('id'),a.get('description')))):
                return a
        scrolls=[a for a in tree if a.get('type')=='Scroll' and a.get('visible')=='true']
        surface=max(scrolls,key=lambda a: int(re.findall(r'\d+',a['bounds'])[3])-int(re.findall(r'\d+',a['bounds'])[1]))
        x1,y1,x2,y2=map(int,re.findall(r'\d+',surface['bounds'])); x=str(x1+int((x2-x1)*.035)) if args.scenario in ('Settings','DailyMail','DiaryTyping','NativeLetters','BatchTwo','FutureAnswers','HistoryBatch','MotionBatch','NearPlans','CleaningForm','QuickRecords','RoundedSurfaces','ContactReminder','FutureHome','Scene471') else str((x1+x2)//2)
        low, high = str(y1+int((y2-y1)*.83)), str(y1+int((y2-y1)*.29))
        start, end = (high, low) if toward_top else (low, high)
        cmd('shell','uitest','uiInput','swipe',x,start,x,end);time.sleep(.35)
    raise AssertionError(f'Cannot scroll to {label}. Current labels: '+str([a['text'] for a in tree if a['text']]))

def tap_reveal(label, typ=None, *, toward_top=False, prefix=False):
    cmd('shell','uitest','uiInput','click',*center(reveal(label,typ,toward_top=toward_top,prefix=prefix)));time.sleep(.25)

def shot(name):
    if not args.screenshots: return
    args.screenshots.mkdir(parents=True, exist_ok=True)
    remote = '/data/local/tmp/this_life_smoke.jpeg'
    out = cmd('shell', 'snapshot_display', '-f', remote)
    assert 'success' in out.lower(), out
    cmd('file','recv',remote,str((args.screenshots / (name+'.jpeg')).resolve()))

def back():
    cmd('shell','uitest','uiInput','keyEvent','Back');time.sleep(.25)

def start():
    assert 'successfully' in cmd('shell','aa','start','-a','EntryAbility','-b',BUNDLE);time.sleep(.6)

def relaunch():
    cmd('shell','aa','force-stop',BUNDLE);start()

if __name__=='__main__':
    relaunch()
    if args.scenario == 'Scene471':
        # No seeded facts, clock changes, backup or direct commands: both visits go through the ArkUI catalog.
        code='LS-369'; title='DiskSmoke'+str(time.time_ns()); unit='GiB'; reading='23.75'
        def open_catalog_scene():
            tap('生活'); tap('room-options'); tap_reveal('room-preset-entry'); tap_reveal('life-preset-library-open')
            field('life-preset-search',code); tap_reveal('life-preset-'+code)
        open_catalog_scene()
        find('plus-engine-title') # Catalog always opens the new form first.
        replace_field('plus-engine-title',title); replace_field('engine-preset-field-unit',unit)
        tap_reveal('engine-preset-confirm'); tap_reveal('plus-confirm',toward_top=True); tap_reveal('plus-success-view')
        reveal('尚无实际记录'); tap_reveal('engine-preset-action-d471Record'); field('engine-preset-field-value',reading)
        tap_reveal('engine-preset-confirm'); tap_reveal('确认保存')
        reveal('已记录 1 条'); fact=reveal(reading+' '+unit+' · ',text_prefix=True)['text']
        assert re.search(r'\d{4}-\d\d-\d\d \d\d:\d\d',fact),fact
        shot('scene471-saved-fact'); relaunch(); open_catalog_scene()
        # Do not silently open the first matching instance. Pick this run's explicit title after restart.
        tap_reveal('scene-view-existing'); tap_reveal(title); reveal('来源场景：看看硬盘还剩多少')
        reveal('已记录 1 条'); reveal(fact); shot('scene471-restored-fact')
        print(f'PASS: {code} / {title}: same fact after restart: {fact}',flush=True); sys.exit(0)
    if args.scenario == 'RoundedSurfaces':
        tap('未来'); reveal('future-invite-budget', 'Button'); shot('rounded-future-invite')
        tap('future-invite-budget', 'Button'); find('观察邀请总开关'); find('总开关已关闭'); tap('允许邀请'); tap('future-invites-save')
        tap_reveal('future-invite-budget', 'Button'); find('总开关已开启'); back()
        tap('想做'); reveal('drawer-add-tile', 'Button'); shot('rounded-drawer-grid')
        tap('drawer-add-tile','Button'); find('work-title','TextInput'); shot('rounded-drawer-editor')
        back(); tap('聊天'); tap('生活')
        field('chat-composer-input','RoundTrip'); tap('chat-send'); find('RoundTrip'); shot('rounded-chat-bubble')
        tap('room-options'); tap_reveal('room-preset-entry'); tap('life-preset-library-open')
        tap_reveal('原有预设'); field('life-preset-search','LS-046'); tap_reveal('classic-preset-LS-046')
        find('plus-days-7','Button'); shot('rounded-plus-options')
        tap('plus-days-7','Button'); assert find('plus-days-7','Button')['description']=='已选中'
        tap_reveal('plus-change-room'); reveal('plus-destination-life'); shot('rounded-plus-route')
        tap('plus-destination-life'); find('plus-change-room'); assert not any(
            n.get('id')=='plus-destination-life' and n.get('visible')=='true' for n in nodes())
        tap_reveal('engine-preset-confirm'); tap_reveal('plus-confirm',toward_top=True); tap('plus-success-view')
        tap_reveal('engine-preset-action-contact'); find('engine-preset-choice-contact-missed'); shot('rounded-quick-choices')
        tap('engine-preset-choice-contact-missed'); tap('engine-preset-confirm'); find('最近已确认联系：尚无记录')
        print('PASS: rounded future settings, drawer tile, chat bubble, reminder choices, destination and quick record workflows',flush=True)
        sys.exit(0)
    if args.scenario == 'NearPlans':
        tap('想做'); tap_reveal('near-home'); tap('near-create'); field('near-new-title','WeeklySmoke')
        tap('near-choose-template'); tap_reveal('near-template-t4-4'); tap_reveal('空白样张'); tap_reveal('near-template-use')
        find('WeeklySmoke'); tap_reveal('near-create-save'); find('WeeklySmoke'); tap('near-begin')
        find('暂时搁置'); shot('near-plan-week')
        tap_reveal('near-add-task-',prefix=True); field('near-task-title','SameItem'); tap_reveal('near-editor-save'); reveal('SameItem',toward_top=True)
        tap_reveal('near-date-add-',prefix=True); tap_reveal('near-link-',prefix=True); tap_reveal('near-editor-save')
        shot('near-plan-linked'); tap_reveal('near-check-',prefix=True,toward_top=True); reveal('✓',toward_top=True); shot('near-plan-done-item')
        relaunch(); tap('想做'); tap_reveal('near-home'); tap_reveal('WeeklySmoke'); reveal('SameItem'); reveal('✓')
        print('PASS: native template selection preserves title; checklist and calendar reference one item; state persists across relaunch',flush=True)
        sys.exit(0)
    if args.scenario == 'CleaningForm':
        def has_id(prefix):
            return any(a.get('visible')=='true' and a.get('id','').startswith(prefix) for a in nodes())
        tap('生活'); tap('room-options'); tap_reveal('room-preset-entry'); tap('life-preset-library-open')
        tap_reveal('原有预设'); field('life-preset-search','LS-230'); tap_reveal('classic-preset-LS-230')
        tap_reveal('engine-preset-day-followAt'); tap('确定' if any(a.get('text')=='确定' for a in nodes()) else 'OK')
        tap_reveal('engine-preset-confirm'); tap_reveal('plus-confirm',toward_top=True); find('已经交代好了'); tap('plus-success-view')
        tap_reveal('engine-preset-action-cleaningDone'); find('勾选这次清洁过的地方'); find('记录清洁')
        assert find('engine-preset-confirm')['enabled']=='false'
        assert not has_id('engine-preset-day-at') and not has_id('engine-preset-choice-person-')
        shot('cleaning-start')
        tap('厨房'); find('记录 1 处'); tap('卫生间'); find('记录 2 处'); tap('厨房'); find('记录 1 处')
        tap('cleaning-record-details'); tap('engine-preset-choice-person-helper'); find('家人／朋友 · 刚刚')
        tap('engine-preset-day-at'); back(); find('记录 1 处')
        tap('engine-preset-confirm'); find('engine-preset-action-cleaningDone')
        assert any(a.get('text','').startswith('卫生间 · ') and a.get('text','').endswith('家人／朋友完成') for a in nodes())
        assert not any(a.get('text','').startswith('厨房 · ') and a.get('text','').endswith('完成') for a in nodes())
        tap_reveal('engine-preset-action-cleaningDone',toward_top=True); assert find('engine-preset-confirm')['enabled']=='false'; back()
        find('engine-preset-action-cleaningDone'); print('PASS: compact cleaning form saves only checked areas with selected performer in one submission; back discards the form',flush=True)
        sys.exit(0)
    if args.scenario == 'QuickRecords':
        def shown(control_id):
            return any(a.get('visible')=='true' and a.get('id')==control_id for a in nodes())
        def setup(code):
            tap('生活'); tap('room-options'); tap_reveal('room-preset-entry'); tap('life-preset-library-open')
            tap_reveal('原有预设'); field('life-preset-search',code); tap_reveal('classic-preset-'+code)
        def enable():
            tap_reveal('engine-preset-confirm'); tap_reveal('plus-confirm',toward_top=True); tap('plus-success-view')
        def pick_day(k):
            tap_reveal('engine-preset-day-'+k); tap('确定' if any(a.get('text')=='确定' for a in nodes()) else 'OK')
        def no_seeded_fact(action):
            tap_reveal('engine-preset-action-'+action)
            assert find('engine-preset-confirm')['enabled']=='false'
            find('engine-preset-expand-at'); assert not shown('engine-preset-day-at')
        setup('LS-046')
        find('contact-reminder-advanced'); assert not shown('engine-preset-day-at') and not shown('engine-preset-field-days')
        shot('contact-setup-compact'); tap('contact-reminder-advanced'); find('engine-preset-day-at')
        tap_reveal('plus-cooldown-custom'); replace_field('engine-preset-field-cooldown','0')
        reveal('请输入 1–365 天（整数）。'); tap_reveal('engine-preset-confirm'); find('「两次提醒至少间隔（天）」请输入 1–365 天（整数）。')
        assert not shown('plus-confirm')
        tap_reveal('plus-cooldown-7',toward_top=True); tap_reveal('contact-reminder-advanced',toward_top=True); enable()
        no_seeded_fact('contact'); shot('contact-quick'); tap('engine-preset-choice-contact-missed'); tap('engine-preset-confirm')
        find('engine-preset-action-contact'); find('最近已确认联系：尚无记录')
        assert any(a.get('text','').startswith('未接通 · ') for a in nodes())
        relaunch(); setup('LS-039'); enable()
        no_seeded_fact('moodRecord'); assert not shown('preset-mood-note'); shot('mood-quick')
        tap('preset-mood-memo'); find('preset-mood-note'); tap('preset-mood-memo'); assert not shown('preset-mood-note')
        tap('engine-preset-choice-feeling-happy'); tap('engine-preset-confirm'); find('engine-preset-action-moodRecord')
        assert any('开心' in a.get('text','') for a in nodes())
        relaunch(); setup('LS-249'); tap_reveal('engine-preset-field-threshold'); field('engine-preset-field-threshold','1'); enable()
        no_seeded_fact('count'); find('现在还剩'); find('袋'); shot('stock-quick')
        field('engine-preset-field-grams','0'); tap('engine-preset-confirm'); find('当前库存：0 袋')
        relaunch(); setup('LS-079'); enable(); tap_reveal('engine-preset-action-shift')
        find('engine-preset-day-start'); find('engine-preset-day-at'); assert not shown('engine-preset-expand-at'); shot('shift-planned-times')
        relaunch(); setup('LS-108'); pick_day('at'); enable(); tap_reveal('engine-preset-action-depart')
        find('engine-preset-day-at'); find('新的出发时间'); assert not shown('engine-preset-expand-at'); shot('travel-planned-time')
        print('PASS: contact, mood and stock save directly; planned shift and travel times stay explicit',flush=True)
        sys.exit(0)
    if args.scenario == 'ContactReminder':
        tap('生活'); tap('room-options'); tap_reveal('room-preset-entry'); tap('life-preset-library-open')
        tap_reveal('原有预设'); field('life-preset-search','LS-046'); tap_reveal('classic-preset-LS-046'); find('联系父母')
        tap('contact-reminder-advanced'); tap_reveal('plus-cooldown-custom'); replace_field('engine-preset-field-cooldown','0')
        reveal('请输入 1–365 天（整数）。')
        tap_reveal('engine-preset-confirm'); find('「两次提醒至少间隔（天）」请输入 1–365 天（整数）。')
        assert not any(a.get('id')=='plus-confirm' and a.get('visible')=='true' for a in nodes())
        tap_reveal('plus-cooldown-1', toward_top=True)
        tap_reveal('engine-preset-confirm'); tap_reveal('plus-confirm', toward_top=True)
        find('已经交代好了'); tap('plus-success-view'); reveal('最近已确认联系：尚无记录')
        print('PASS: Contact Parents rejects zero with field guidance and saves after choosing one day',flush=True)
        sys.exit(0)
    if args.scenario == 'MyLifeQuestion':
        questions = [
            ('你跟谁一起住？家里有哪些事想有人帮忙记着？', '独居'),
            ('家里有哪些需要照顾的小生命？', '猫'),
            ('你有哪些需要定期留意的费用？', '信用卡'),
            ('哪些事情是你愿意长期投入的？', '阅读'),
            ('现在主要有哪些工作或学习安排？', '固定上班'),
            ('有哪些事情你希望有人帮你记着？', '饮食饮水'),
            ('你有哪些交通工具或出行习惯？', '汽车'),
            ('你希望管理哪些物品或资料？', '电脑与手机'),
        ]
        tap_reveal('my-life-entry'); tap('my-life-intro')
        for i, (prompt, option) in enumerate(questions, 1):
            find(f'认识我的生活 · {i} / {len(questions)}'); find(prompt); find(option, 'Button')
            if i == 1:
                tap(option, 'Button'); tap_reveal('my-life-next', 'Button')
            elif i == 6:
                tap(option, 'Button'); tap('稍后继续'); find('继续上次问答', 'Button')
                tap('my-life-intro'); find(f'认识我的生活 · {i} / {len(questions)}'); find(prompt); find('✓  ' + option, 'Button')
                tap_reveal('跳过', 'Button')
            elif i == len(questions):
                tap(option, 'Button'); find('查看推荐', 'Button'); tap_reveal('my-life-next', 'Button')
            else:
                tap_reveal('跳过', 'Button')
        find('生活建议'); find('my-life-guide-browse'); find('居住与家务'); reveal('my-life-recommend-LS-392'); back(); find('我的生活', 'Text')
        tap_reveal('my-life-profile'); tap_reveal('居住与家务', 'Text')
        find(questions[0][0]); find('✓  独居', 'Button')
        tap('与伴侣同住', 'Button'); tap_reveal('保存回答', 'Button')
        find('生活情况', 'Text'); find('独居、与伴侣同住', 'Text')
        print('PASS: all eight questionnaire prompts and options follow progress; pause, finish and single-question edit work',flush=True)
        sys.exit(0)
    if args.scenario == 'SharedEntry':
        connection = [int(v) for v in re.findall(r'\d+', find('shared-notebook-entry')['bounds'])]
        # The Past button shares the 44vp search row and exposes its bounds via a stable ID.
        search_row = [int(v) for v in re.findall(r'\d+', find('history-entry','Button')['bounds'])]
        assert abs((search_row[1]-connection[3])/(search_row[3]-search_row[1]) - 12/44) < .06, (connection,search_row)
        shot('shared-00-home-spacing')
        tap('shared-notebook-entry'); find('连接电脑手帐'); find('phone-lan-scan'); find('手帐留在手机'); shot('shared-01-scan')
        assert not any(n.get('id')=='settings-entry' and n.get('visible')=='true' for n in nodes())
        back(); find('shared-notebook-entry')
        tap('settings-entry'); tap_reveal('settingsData'); tap_reveal('settings-shared-notebook')
        find('phone-lan-scan'); back(); find('settings-shared-notebook'); shot('shared-02-settings')
        print('PASS: native phone workbench entry from chat and settings, cancel and back preserve local mode',flush=True)
        sys.exit(0)
    if args.scenario == 'Settings':
        tap('settings-entry'); find('自己的此生'); shot('01-overview')
        tap('settingsAppearance'); tap('settings-tone-warm'); tap_reveal('settings-size-large'); shot('02-appearance')
        find('矿物暖白'); find('舒展'); tap_reveal('settings-appearance-preview'); reveal('预览反馈 · 未写入生活记录'); back()
        tap('settingsMotion'); tap('settings-material-soft'); tap('settings-motion-tab-future'); find('settings-motion-tab-future')
        shot('03-motion-future'); tap('settings-motion-tab-chat'); find('settings-motion-tab-chat'); shot('04-motion-chat'); tap_reveal('settings-reduce'); back()
        tap('settingsRecord'); tap('主动消息'); reveal('发送测试通知'); back(); find('主动消息')
        tap('每日信箱'); find('今天的信纸'); back(); tap('历史回顾'); find('曾经'); back(); back()
        tap_reveal('settingsPrivacy'); find('应用锁与敏感内容'); back()
        tap_reveal('settingsAbout'); find('设计原则'); back()
        tap_reveal('settingsData'); tap('settings-export')
        exported = next(a['text'] for a in nodes() if '\"version\": 1' in a['text']); config = json.loads(exported)
        assert (config['tone'], config['size'], config['frequency'], config['damping'], config['compression'], config['reduce']) == ('warm','large',4.2,.9,2.5,True), config
        tap('settings-copy'); reveal('已复制配置 JSON'); back()
        tap('settings-import'); tap('settings-apply'); find('配置无效：请粘贴有效的 JSON 配置'); back()
        relaunch(); tap('settings-entry'); tap_reveal('settingsData'); tap('settings-export')
        find(exported); tap('settings-copy'); reveal('已复制配置 JSON'); back()
        tap('settings-reset'); tap('settings-reset-confirm'); find('本地设计偏好')
        tap('settings-import'); tap('settings-json'); cmd('shell','uitest','uiInput','keyEvent','2072','2038'); time.sleep(.35)
        if not any(a.get('id')=='settings-json' and a.get('text','').lstrip().startswith('{') for a in nodes()):
            cmd('shell','uitest','uiInput','longClick',*center(find('settings-json'))); time.sleep(.35)
            menu = next((a for a in nodes() if (a.get('text','').lower() in ('粘贴','paste') or
                         a.get('description','').lower() in ('粘贴','paste')) and a.get('visible')=='true'), None)
            assert menu, 'Clipboard paste action not available in the test editor.'
            cmd('shell','uitest','uiInput','click',*center(menu)); time.sleep(.35)
        back(); tap('settings-apply'); find('本地设计偏好')
        tap('settings-export'); find(exported); back(); tap('settings-reset'); tap('settings-reset-cancel'); find('本地设计偏好')
        tap('settings-reset'); tap('settings-reset-confirm'); find('本地设计偏好'); tap('settings-export')
        reset = json.loads(next(a['text'] for a in nodes() if '\"version\": 1' in a['text']))
        assert (reset['tone'], reset['size'], reset['frequency'], reset['reduce']) == ('original','normal',5.2,False), reset
        tap('settings-close'); find('settings-entry'); tap('main-tab-future'); find('main-tab-future'); tap('main-tab-chat'); find('settings-entry')
        print('PASS: all six settings sections, shared motion preview, preferences change and relaunch, export/copy, valid and invalid import, reset and navigation',flush=True)
        sys.exit(0)
    if args.scenario == 'MessageActions':
        def hold(label):
            cmd('shell','uitest','uiInput','longClick',*center(find(label,'Text')));time.sleep(.4)
        def shown(label):
            return any(n.get('visible')=='true' and label in (n.get('text'),n.get('id'),n.get('description')) for n in nodes())
        def more(): tap('更多…')
        tap('生活'); hold('LongPressSource'); find('复制'); find('引用回复'); find('收藏'); find('转发引用'); shot('01-chat-message-menu')
        tap('收藏'); hold('LongPressSource'); find('取消收藏'); tap('引用回复'); find('引用 · LongPressSource')
        field('chat-composer-input','LongPressReply'); tap('发送'); find('LongPressReply'); find('回应 · LongPressSource')
        hold('LongPressSource'); tap('转发引用'); tap('chat-destination-books'); find('已选中'); tap_reveal('chat-confirm-transfer'); find('LongPressReply')
        back(); tap('读书'); find('LongPressSource'); tap('LongPressSource'); find('LongPressSource'); find('chat-transcript'); back(); back()
        tap('生活'); hold('LongPressCount +1 items'); more(); tap('撤销计数'); tap('取消'); find('LongPressCount +1 items')
        hold('LongPressCount +1 items'); more(); tap('撤销计数'); tap('确认撤销'); find('LongPressCount +1 items · 已撤销')
        hold('LongPressKeys'); more(); tap('更新物品位置'); field('chat-new-place','Shelf'); tap('chat-save-followup')
        find('位置 · Shelf'); find('位置 · Entrance'); shot('02-chat-record-actions')
        hold('LongPressReply'); more(); tap('设个提醒'); find('消息提醒'); tap_reveal('chat-save-followup'); find('chat-transcript')
        assert any(n.get('text','').startswith('提醒 · ') and n.get('visible')=='true' for n in nodes()), 'scheduled chat card missing'
        hold('LongPressSource'); more(); tap('从聊天移除'); find('从聊天移除这条消息？'); tap('取消'); find('LongPressSource')
        hold('LongPressSource'); more(); tap('从聊天移除'); tap('chat-confirm-remove'); assert not shown('LongPressSource')
        back(); tap('history-entry'); tap('past-tab-favorites'); tap_reveal('LongPressSource'); find('收藏时的快照'); find('取消收藏')
        print('PASS: long press, favorites, reply, reference forward, type-specific actions, removal confirmation and preserved snapshot',flush=True)
        sys.exit(0)
    if args.scenario == 'FavoritesHub':
        def shown(label):
            return any(a.get('visible')=='true' and label in (a.get('text'),a.get('id'),a.get('description')) for a in nodes())
        find('曾经'); assert not shown('chat-favorites-entry'); shot('01-chat-home')
        tap('history-entry'); find('曾经'); find('本周'); assert not shown('OldFavorite')
        tap('今日'); field('history-query','reviewonly'); tap('past-tab-favorites'); find('聊天收藏 · 2 条')
        assert int(center(find('OldFavorite','Text'))[1]) < int(center(find('NewerMessage','Text'))[1])
        assert any(re.fullmatch(r'生活 · 收藏于 \d{4}-\d{2}-\d{2}',a.get('text','')) for a in nodes())
        assert any(re.fullmatch(r'读书 · 收藏于 \d{4}-\d{2}-\d{2}',a.get('text','')) for a in nodes())
        shot('02-favorites')
        field('search-query','OldFavorite'); find('聊天收藏 · 1 条'); assert not shown('NewerMessage')
        tap('past-tab-review'); find('reviewonly','TextInput'); find('今日')
        tap('past-tab-favorites'); find('OldFavorite','TextInput')
        tap('OldFavorite','Text'); tap_reveal('chat-message-locate'); find('chat-transcript'); find('OldFavorite','Text')
        back(); find('消息详情'); back(); find('OldFavorite','TextInput'); find('聊天收藏 · 1 条')
        back(); find('history-entry'); assert not shown('past-tab-favorites')
        tap('读书'); tap('room-options'); tap('room-favorites-entry'); find('曾经'); find('仅看「读书」')
        find('本聊天的收藏 · 1 条'); find('NewerMessage','Text'); assert not shown('OldFavorite')
        shot('03-room-favorites'); tap('favorites-show-all'); find('聊天收藏 · 2 条'); find('OldFavorite','Text')
        back(); find('room-favorites-entry'); back(); find('chat-transcript')
        print('PASS: visible Past entry, all dates by save order, chat source, search and tab memory, locate and back, room scope and clear',flush=True)
        sys.exit(0)
    if args.scenario == 'ScrollSpring':
        def rect(element):
            return tuple(map(int, re.findall(r'-?\d+', element['bounds'])))
        def held_pull(scroll, marker, elastic):
            # A settled screenshot cannot distinguish spring from a hard stop. Sample while the finger is held.
            time.sleep(.35)
            before = rect(find(marker))
            left, top, right, bottom = rect(find(scroll))
            x = left + (right-left)//25
            start = top + (bottom-top)//4
            end = start + (bottom-top)//6
            command = [hdc, '-t', args.target, 'shell', 'uinput', '-T', '-m', str(x), str(start),
                       str(x), str(end), '-k', '2600', '450']
            with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT) as drag:
                time.sleep(.8)
                held = rect(find(marker))
                output, _ = drag.communicate(timeout=10)
                assert drag.returncode == 0, output.decode('utf8', 'replace')
            time.sleep(.75)
            rest = rect(find(marker))
            if elastic:
                assert held[1] - before[1] >= 6, (marker, before, held, rest)
            else:
                assert abs(held[1] - before[1]) <= 2, (marker, before, held, rest)
            assert abs(rest[1] - before[1]) <= 2, (marker, before, held, rest)
            print(f'{marker}: {held[1] - before[1]:+d}px held, {rest[1] - before[1]:+d}px settled', flush=True)
        tap('settings-entry'); find('自己的此生')
        held_pull('life-page-scroll', '自己的此生', True)
        tap_reveal('settingsAbout'); held_pull('life-page-scroll', '此生 · THIS LIFE', True); back()
        tap_reveal('settingsData'); tap_reveal('settings-shared-notebook')
        held_pull('phone-workbench-scroll', '手帐留在手机', True); back(); back()
        tap_reveal('settingsMotion'); tap_reveal('settings-reduce'); back()
        held_pull('life-page-scroll', '自己的此生', False)
        print('PASS: real settings and computer-connection drags overscroll then settle; reduced motion stops overscroll', flush=True)
        sys.exit(0)
    if args.scenario == 'MobileMicro':
        def motion_find(value, typ=None):
            rows=[item for item in nodes() if item.get('visible')=='true' and (not typ or item.get('type')==typ)
                  and value in (item.get('text'),item.get('id'),item.get('description'))]
            return next((item for item in rows if item.get('bounds') and item['bounds'] not in ('[0,0][0,0]', '')), None)
        def move(list_id, down):
            scroller = find(list_id) if list_id else next(a for a in nodes() if a.get('type')=='Scroll' and a.get('visible')=='true')
            x1,y1,x2,y2=map(int,re.findall(r'\d+',scroller['bounds']))
            x=str(x1+int((x2-x1)*.06)); a=str(y1+int((y2-y1)*.23)); b=str(y1+int((y2-y1)*.8))
            cmd('shell','uitest','uiInput','swipe',x,b if down else a,x,a if down else b,'1250'); time.sleep(.3)
        tap('生活'); find('MotionChatLatest'); assert not motion_find('MotionChatFirst')
        def vertical(node):
            _, top, _, bottom = map(int, re.findall(r'-?\d+', node['bounds']))
            return top, bottom
        header_bottom = vertical(find('room-options'))[1]
        strip_bounds = vertical(find('chat-now-strip'))
        assert header_bottom <= strip_bounds[0] < strip_bounds[1] <= vertical(find('chat-transcript'))[0], strip_bounds
        tap('chat-now-strip'); find('开始计时'); back(); find('MotionChatLatest')
        shot('01-chat-latest')
        move('chat-transcript', False)
        assert vertical(find('chat-now-strip')) == strip_bounds, 'countdown moved with messages'
        assert not motion_find('MotionChatLatest'), 'drag did not leave the end'
        tap('room-options'); back()
        assert not motion_find('MotionChatLatest'), 'return from options lost the old reading anchor'
        back(); tap('生活'); find('MotionChatLatest'); assert not motion_find('MotionChatFirst')
        def box(node):
            return tuple(map(int, re.findall(r'-?\d+',node['bounds'])))
        voice, text, plus = (box(find(k)) for k in ('chat-voice','chat-composer-input','chat-tools-toggle'))
        assert voice[2] <= text[0] < text[2] <= plus[0], (voice,text,plus)
        assert max(voice[1],text[1],plus[1]) < min(voice[3],text[3],plus[3]), (voice,text,plus)
        assert not motion_find('chat-send')
        tap('chat-tools-toggle'); find('MotionChatLatest'); find('计数器'); assert not motion_find('咖啡 +1')
        first=[box(find(k)) for k in ('chat-photo','chat-camera','chat-video','chat-file')]
        second=[box(find(k)) for k in ('chat-timer','chat-task','chat-counter','chat-customize')]
        assert [b[0:3:2] for b in first] == [b[0:3:2] for b in second], (first,second)
        back(); find('MotionChatLatest'); assert not motion_find('chat-tool-grid')
        move('chat-transcript', False); assert not motion_find('MotionChatLatest')
        old=next(a['text'] for a in nodes() if a.get('visible')=='true' and re.fullmatch(r'MotionChatRow\d+',a.get('text','')))
        tap('chat-tools-toggle'); assert not motion_find('MotionChatLatest'); back(); find(old)
        assert not motion_find('MotionChatLatest')
        tap('chat-voice'); find('开始录音'); back(); find(old)
        cmd('shell','uitest','uiInput','inputText',*center(find('chat-composer-input')),'PolishedComposerDraft'); time.sleep(.35)
        find('chat-send'); tap('chat-tools-toggle'); find('chat-customize'); back()
        assert find('chat-composer-input')['text']=='PolishedComposerDraft' and not motion_find('chat-tool-grid')
        tap('chat-send'); find('PolishedComposerDraft','Text'); assert not motion_find('chat-send')
        tap('chat-now-strip'); tap_reveal('开始计时'); find('收工'); back()
        find('chat-active-clock'); assert not motion_find('chat-now-strip')
        tap('chat-clock-toggle'); find('继续'); tap('chat-clock-finish')
        tap_reveal('丢弃计时…'); tap_reveal('确认丢弃 · 不留时迹'); find('chat-now-strip')
        back(); tap('搜索聊天、记录、素材'); field('search-query','MotionChatFirst'); tap_reveal('MotionChatFirst'); find('MotionChatFirst'); assert not motion_find('MotionChatLatest')
        shot('02-chat-search-anchor'); back(); back()
        tap('想做'); tap('梦想')
        # The detail dream is created first; use a distant row for the home-page restore.
        for _ in range(4): move(None, True)
        marker=next(a['text'] for a in nodes() if a.get('visible')=='true' and re.fullmatch(r'MotionDreamRow\d+',a.get('text','')))
        before=find(marker)['bounds']; tap(marker); find('梦想'); back()
        assert find(marker)['bounds']==before, (marker,before,find(marker)['bounds'])
        shot('03-want-restore')
        tap('聊天'); tap('想做'); assert find(marker)['bounds']==before
        for _ in range(8):
            if motion_find('MotionDreamDetail'): break
            move(None, False)
        tap('MotionDreamDetail')
        for _ in range(3): move(None, True)
        item=next(a['text'] for a in nodes() if a.get('visible')=='true' and re.fullmatch(r'MotionNestedGoal\d+',a.get('text','')))
        nested=find(item)['bounds']; tap(item); back()
        assert find(item)['bounds']==nested, (item,nested,find(item)['bounds'])
        shot('04-want-nested-restore')
        print('PASS: pinned chat countdown opens Now, direct chat tail, older reading anchor, explicit search, tool panel, two levels of scroll restore and main tabs',flush=True)
        sys.exit(0)
    if args.scenario == 'MotionBatch':
        def daily():
            tap('每日信箱'); find('拆开今天的信'); tap('daily-open-envelope'); reveal('保存日记'); back(); back()
        daily()
        tap('settings-entry'); tap('settingsMotion'); tap_reveal('settings-reduce'); tap('settings-close')
        relaunch(); daily()
        tap('想做'); goal='MotionGoal'; tap_reveal('＋ 目标'); field('work-title',goal); tap('保存'); find(goal)
        tap_reveal('goal-measure'); field('goal-measure-target','5'); field('goal-measure-unit','pg'); tap_reveal('goal-measure-save')
        tap_reveal('goal-outcome-add'); reveal('1 / 5 pg'); shot('motion-outcome-reduced'); tap_reveal('撤销这次','Button'); tap_reveal('goal-outcome-confirm'); reveal('0 / 5 pg')
        relaunch(); tap('settings-entry'); tap('settingsMotion'); tap_reveal('settings-reduce'); tap('settings-close')
        tap('想做'); tap_reveal(goal); tap_reveal('goal-measure'); tap_reveal('goal-outcome-add'); reveal('1 / 5 pg'); shot('motion-outcome-normal')
        relaunch(); tap('未来'); tap('future-life'); tap_reveal('回答这个问题'); field('future-birth','1990-01-01'); field('future-age','90')
        tap_reveal('预览这次设想'); tap_reveal('确认保存新回答'); back(); tap_reveal('月','Button')
        def age():
            return next(a['text'] for a in nodes() if a.get('visible')=='true' and re.match(r'^\d+ 岁 · ',a.get('text','')))
        before=age(); surface=reveal('future-age-scrub')
        x1,y1,x2,y2=map(int,re.findall(r'\d+',surface['bounds'])); y=str((y1+y2)//2)
        cmd('shell','uitest','uiInput','swipe',str(x2-5),y,str(x1+5),y,'1000'); time.sleep(.75)
        assert int(age().split()[0])>int(before.split()[0]), (before,age()); shot('motion-future-real-gesture')
        print('PASS: animated and reduced real envelope, actual goal outcome add/undo, reduced setting across restart, real future-age gesture',flush=True)
        sys.exit(0)
    if args.scenario == 'InviteDelivery':
        # The disposable app alone seeds the authorized rule eight days earlier.
        prompt='最近有关于「读完的书」的经历，想留下来吗？'
        tap_reveal('工作随记'); find(prompt); shot('16-invite-in-chat'); tap('打开邀请 ›'); find('记录发到：工作随记')
        field('future-record-name','InviteBook'); tap_reveal('future-record-save'); find('InviteBook +1 本'); reveal('回应 · '+prompt)
        relaunch(); tap_reveal('工作随记'); find('InviteBook +1 本'); assert sum(a.get('text')==prompt for a in nodes())==1
        print('PASS: authorized invite delivered to selected chat in foreground, record replies to original, relaunch does not re-send',flush=True)
        sys.exit(0)
    if args.scenario == 'ChatDrawers':
        diary='来写今天的日记吧！'
        tap('生活'); find(diary); assert any(a.get('text','').startswith('晚安') for a in nodes()); tap(diary); find('日记信纸')
        type_into('TextArea','DailySmoke'); tap('diary-save'); find('DailySmoke')
        back(); find(diary); tap(diary); find('阅读日记'); find('DailySmoke'); back(); back()
        tap('读书'); tap('room-options'); tap('room-drawers'); tap_reveal('link-add-books-study'); tap_reveal('link-default-books-study')
        back(); back(); tap('chat-linked-drawer'); find('学习'); tap_reveal('从抽屉开始计时并记到聊天'); find('归入「学习」 · 收工后发到')
        tap('开始计时'); find('暂停'); tap('now-review'); tap_reveal('收工并保存'); find('学习')
        tap_reveal('drawer-chat-records'); find('相关聊天记录');
        record=next(a['text'] for a in nodes() if a.get('text','').startswith('学习 · ') and a.get('visible')=='true'); tap(record); find('读书')
        find('时迹 · '+record)
        tap('chat-tools-toggle'); tap('计数器'); field('chat-counter-title','VocabSmoke'); field('chat-counter-unit','words'); tap_reveal('新建并设为默认'); back()
        tap('chat-tools-toggle'); tap('快速计数'); tap('VocabSmoke +1 words'); find('计数记录'); tap('查看归属抽屉')
        tap_reveal('drawer-chat-records'); find('VocabSmoke'); find('1 words'); back(); back(); back()
        type_into('TextArea','ReviewKana'); tap('发送');
        cmd('shell','uitest','uiInput','longClick',*center(find('ReviewKana','Text'))); time.sleep(.3)
        tap('更多…'); tap('转为事项'); find('从消息新建事项'); tap('保存'); tap('已转为事项 ›'); find('事项详情'); find('ReviewKana')
        relaunch(); tap('生活'); assert sum(a.get('text')==diary for a in nodes())==1
        print('PASS: independent diary message → save → reopen exact date; link/default UI, drawer timer → same trace in chat, counter → drawer total, explicit message conversion, reload dedupe',flush=True)
        sys.exit(0)
    if args.scenario == 'FutureHome':
        tap('未来'); find('偶尔问问自己')
        assert int(center(find('浏览全部问题'))[1]) < int(center(find('future-life'))[1]), 'First-time prompt must precede My Life'
        assert not any(a.get('id','').startswith('future-day-') for a in nodes()), 'No numbers before an effective life answer'
        shot('future-unanswered')
        tap('future-life'); tap_reveal('回答这个问题'); field('future-birth','1990-05-12'); field('future-age','90')
        tap_reveal('预览这次设想'); tap_reveal('确认保存新回答'); back(); back()
        for label in ('夏天','星期六','生日'): reveal('future-day-'+label)
        shot('future-home-days')
        tap('future-day-夏天'); find('四季和特别的日子'); reveal('星期日'); reveal('元旦'); back()
        tap_reveal('future-discover-books'); tap_reveal('添加到首页'); back()
        reveal('future-observation-books', toward_top=True); assert not any(a.get('id')=='future-discover-books' for a in nodes())
        shot('future-observations'); reveal('future-discover-mom'); shot('future-discovery')
        tap_reveal('future-custom', toward_top=True); field('future-custom-title','NightWalk'); field('future-custom-unit','km'); tap_reveal('future-custom-save')
        find('NightWalk'); back(); tap_reveal('future-manage'); tap_reveal('NightWalk'); tap_reveal('从首页收起'); back(); reveal('已收起'); tap_reveal('NightWalk'); tap_reveal('恢复到首页'); back(); back()
        tap_reveal('future-invite-budget'); find('总开关已关闭'); back()
        tap_reveal('future-tools'); find('还没有关联过记录工具。先打开一项观察，选择已有工具或新建工具。'); back()
        tap_reveal('future-observation-books', toward_top=True); tap_reveal('future-sources'); tap_reveal('future-source-bind'); tap_reveal('future-bind-save')
        back(); back(); tap_reveal('future-tools'); tap_reveal('future-global-source-', prefix=True); reveal('当前关联的观察'); back(); back()
        tap_reveal('可选问卷'); tap('future-survey-start'); find('可选问卷 · 1 / 6')
        tap_reveal('future-survey-skip'); find('可选问卷 · 2 / 6'); find('与妈妈见面')
        tap_reveal('future-survey-skip'); find('可选问卷 · 3 / 6'); find('读完的书')
        field('future-years','5'); field('future-rate','20'); tap_reveal('预览这次设想'); tap_reveal('确认保存新回答'); tap_reveal('future-survey-next')
        for n in (4,5,6):
            find(f'可选问卷 · {n} / 6'); tap_reveal('future-survey-skip')
        tap('future-survey-finish'); tap_reveal('future-all-answers'); find('全部回答'); reveal('读完的书'); reveal('我的人生')
        relaunch(); tap('未来'); tap_reveal('future-manage'); tap_reveal('future-manage-books'); tap_reveal('设为主要图景')
        relaunch(); tap('未来'); find('future-life')
        assert not any(a['text']=='我最关心的图景' and a['visible']=='true' for a in nodes()), 'Chosen figure must leave the top of the home page'
        reveal('发现新的生活图景'); tap_reveal('更换 / 收起'); tap_reveal('future-manage-books'); tap_reveal('取消主要图景')
        relaunch(); tap('未来'); find('future-life')
        assert not any(a['text']=='选一个你关心的生活图景' and a['visible']=='true' for a in nodes()), 'Clearing the main figure must not promote the prompt'
        reveal('发现新的生活图景'); reveal('选一个你关心的生活图景'); shot('future-previously-selected')
        print('PASS: First-time prompt is above My Life; selected and cleared figures are below discovery',flush=True)
        print('PASS: Future home blank & answered, calendar, discovery, manage/archive/restore, custom, scoped invites, global tools, six-question survey and answer history',flush=True)
        sys.exit(0)
    if args.scenario == 'FutureAnswers':
        tap('未来'); tap('future-life'); tap_reveal('回答这个问题')
        field('future-birth','1990-01-01'); field('future-age','80'); tap_reveal('预览这次设想'); tap_reveal('确认保存新回答'); find('已保存的设想')
        back(); tap_reveal('重新回答'); replace_field('future-age','85'); tap_reveal('预览这次设想'); tap_reveal('确认保存新回答'); back()
        tap_reveal('临时试算'); replace_field('future-age','95'); tap_reveal('计算这次试算'); reveal('上次试算结果 · 未保存'); back()
        tap_reveal('历次回答'); tap_reveal('对照两次回答');
        answer_ids=[a['id'] for a in nodes() if a.get('id','').startswith('future-answer-') and a.get('visible')=='true']
        assert len(answer_ids)==2, answer_ids
        for a in answer_ids: tap_reveal(a)
        reveal('两次回答 · 当时的快照'); back(); tap_reveal('撤回当前设想…'); tap_reveal('确认撤回'); tap_reveal('历次回答')
        assert len([a for a in nodes() if a.get('id','').startswith('future-answer-') and a.get('visible')=='true'])==3
        print('PASS: two immutable answers, local trial does not create a snapshot, compare two, withdraw retains both',flush=True)
        sys.exit(0)
    if args.scenario == 'BatchTwo':
        tag=str(int(time.time()))[-6:]; note='Source'+tag; reply='Reply'+tag
        tap('生活'); type_into('TextArea',note); tap('发送'); find(note,'Text')
        cmd('shell','uitest','uiInput','longClick',*center(find(note,'Text'))); time.sleep(.35)
        tap('引用回复'); type_into('TextArea',reply); tap('发送'); find('回应 · '+note)
        cmd('shell','uitest','uiInput','longClick',*center(find(note,'Text'))); time.sleep(.35)
        tap('消息详情'); tap_reveal('chat-message-star'); find('取消收藏'); back()
        tap('room-options'); tap('搜索当前聊天'); type_into('TextInput',note); tap('search-filter-text'); tap(note,'Text')
        find(note,'Text'); back(); find(note,'TextInput'); find('当前聊天的搜索结果')
        back(); tap('本聊天的收藏'); tap(note,'Text'); tap_reveal('chat-remove'); tap_reveal('chat-confirm-remove')
        assert any(a.get('text','').endswith(' · 收藏快照') for a in nodes()); tap(note,'Text'); tap_reveal('chat-purge'); tap_reveal('chat-confirm-remove')
        find('这段聊天还没有收藏。'); back(); back(); find(reply,'Text')
        tap('chat-tools-toggle'); tap('计时'); tap('开始计时'); tap('now-review'); tap_reveal('now-cancel-review'); find('继续'); back()
        tap('chat-clock-toggle'); tap('chat-clock-finish'); tap_reveal('收工并保存'); find('生活')
        back(); tap('history-entry'); tap('今日'); type_into('TextInput',reply); tap(reply,'Text'); find(reply,'Text'); back(); find(reply,'TextInput')
        print('PASS: chat reply/favorite/search/remove/purge, freeze/cancel/resume and history query return',flush=True)
        sys.exit(0)
    if args.scenario == 'HistoryBatch':
        tap('生活'); tap('chat-tools-toggle'); tap('计时'); tap('开始计时'); tap('now-review'); tap_reveal('收工并保存')
        tap('history-entry'); tap('日历')
        selected=next(a['text'] for a in nodes() if a.get('type')=='Text' and re.fullmatch(r'\d{4}-\d{2}-\d{2}',a.get('text','')))
        mark=str(int(selected[-2:]))+' ·'; tap(mark,'Button'); tap('统计'); tap_reveal('查看待核对与已确认时迹')
        reveal('生活时间线 · 1 条'); tap_reveal('无名时迹'); find('时迹详情'); back()
        reveal('生活时间线 · 1 条'); assert any(a.get('text','').startswith(selected+' · 生活') for a in nodes())
        print('PASS: calendar to stats to one trace and back retains date and type',flush=True)
        sys.exit(0)
    if args.scenario == 'NativeLetters':
        tap('inbox-entry'); tap_reveal('来信偏好'); tap('mail-prefs-enabled','Toggle'); tap_reveal('保存来信偏好')
        tap_reveal('翻到一条旧记录'); find('FixtureRecall'); tap_reveal('letter-star'); tap_reveal('letter-archive')
        back(); tap_reveal('inbox-folder-star'); tap_reveal('翻到一条旧记录'); tap_reveal('letter-restore')
        tap_reveal('查看原始记录'); find('FixtureRecall'); back(); find('翻到一条旧记录')
        tap_reveal('在曾经查看原记录当天'); find('曾经'); reveal('FixtureRecall'); back(); find('翻到一条旧记录')
        back(); tap_reveal('翻到一条旧记录'); back()
        tap_reveal('inbox-folder-in'); tap_reveal('FixtureDue'); find('FixtureArrival'); tap_reveal('查看预约记录'); find('FixtureDue'); back(); back()
        back(); tap('inbox-entry'); tap('写给未来'); tap('mail-tomorrow'); reveal('mail-compose-text'); field('mail-compose-text','SealedSmoke'); back()
        tap('写给未来'); assert reveal('SealedSmoke','TextArea'); tap_reveal('mail-compose-sealed','Toggle'); tap_reveal('mail-compose-schedule'); tap_reveal('mail-compose-confirm')
        find('这封信已封存。封存不是加密。'); tap_reveal('mail-peek'); tap_reveal('mail-schedule-confirm'); find('SealedSmoke')
        tap_reveal('mail-reschedule'); tap_reveal('mail-reschedule-next'); tap_reveal('mail-schedule-confirm'); reveal('已改期。')
        tap_reveal('mail-cancel-schedule'); tap_reveal('mail-schedule-confirm'); reveal('已取消，仍可在预约历史找到。'); back()
        tap_reveal('mail-scheduled'); tap('mail-schedule-history'); find('FixtureDue'); tap_reveal('写给未来的自己'); find('这封信已封存。封存不是加密。')
        print('PASS: native auto recall opt-in, read/star/archive/restore with original source and retained filter; overdue displayed, draft persisted, scheduled seal / peek / reschedule / cancel history')
        sys.exit(0)
    if args.scenario == 'DiaryTyping':
        tap('每日信箱'); find('今天的信纸')
        tap('拆开今天的信' if any(a.get('text')=='拆开今天的信' for a in nodes()) else '写今天的日记')
        find('日记信纸')
        first = find(typ='TextArea')['id']; second = find(typ='TextArea',nth=1)['id']
        tap(first,'TextArea')
        cmd('shell','uitest','uiInput','text','First'); find('First','TextArea')
        time.sleep(1.2)
        cmd('shell','uitest','uiInput','text','Line'); find('FirstLine','TextArea')
        back(); find('日记信纸')
        tap(second,'TextArea'); cmd('shell','uitest','uiInput','text','Other'); find('Other','TextArea')
        time.sleep(1.2); cmd('shell','uitest','uiInput','text','Line'); find('OtherLine','TextArea')
        back(); time.sleep(1.2)
        assert not any(a.get('visible')=='true' and (a.get('text')=='草稿已暂存' or a.get('id')=='diary-draft') for a in nodes())
        shot('diary-writing')
        relaunch(); tap('每日信箱'); tap('继续写今天的信')
        find('FirstLine','TextArea'); find('OtherLine','TextArea'); tap('diary-save')
        find('diary-read-paper'); find('FirstLine'); find('OtherLine'); shot('diary-reading-paper')
        back(); tap_reveal('更换格式'); tap_reveal('diary-format-classic'); find('格式预览'); find('diary-preview-paper')
        assert not any(a.get('visible')=='true' and a.get('type')=='TextArea' for a in nodes()), 'Preview contains editor controls'
        shot('diary-format-preview')
        tap_reveal('diary-use-format'); find('每日信箱'); find('经典日记')
        # Daily Mail remembers the position of the format entry near the bottom.
        tap_reveal('查看今天的日记', toward_top=True); find('FirstLine'); find('OtherLine')
        print('PASS: typing after autosave, relaunch, continuous reading paper and read-only template preview; applying it preserves the saved diary',flush=True)
        sys.exit(0)
    if args.scenario == 'DailyMail':
        tap('生活'); type_into('TextArea','SourceForDiary'); tap('发送'); find('SourceForDiary')
        cmd('shell','uitest','uiInput','longClick',*center(find('SourceForDiary','Text'))); time.sleep(.4)
        tap('更多…'); tap('留作日记素材'); back(); tap('每日信箱'); find('今天的信纸'); shot('diary-door')
        tap_reveal('更换格式'); tap_reveal('diary-format-free'); find('格式预览'); tap('diary-use-format')
        tap('拆开今天的信' if any(a.get('text')=='拆开今天的信' for a in nodes()) else '写今天的日记'); find('自由书写'); type_into('TextArea','FirstVersion'); tap('diary-save'); find('FirstVersion'); shot('diary-reader')
        tap('继续编辑'); before = find('FirstVersion','TextArea')['bounds']; type_into('TextArea','SecondVersion'); time.sleep(1.2)
        assert find('FirstVersionSecondVersion','TextArea')['bounds'] == before, 'Silent autosave shifted the writing area'
        assert not any(a['visible']=='true' and (a['text']=='草稿已暂存' or a['id']=='diary-draft') for a in nodes())
        shot('diary-writing')
        relaunch(); tap('每日信箱'); tap('查看今天的日记'); find('FirstVersion'); tap('继续未保存的修改'); find('FirstVersionSecondVersion','TextArea')
        block = find('FirstVersionSecondVersion','TextArea')['id'].removeprefix('diary-')
        tap('diary-section-tools-body'); tap('管理内容块')
        tap_reveal('diary-insert-after-'+block); tap_reveal('diary-pick-material'); find('选择素材'); tap('已标记'); tap_reveal('选择此条')
        tap_reveal('查看来源'); find('原始素材'); tap_reveal('diary-open-original'); find('SourceForDiary'); back()
        tap_reveal('diary-peek-back'); reveal('取消勾选'); tap_reveal('diary-confirm-material')
        find('日记信纸'); tap('diary-save'); find('FirstVersionSecondVersion'); reveal('SourceForDiary'); tap_reveal('查看原聊天'); find('SourceForDiary'); back(); find('阅读日记'); tap_reveal('diary-read-draft-material'); reveal('原始时间线'); back(); back()
        tap_reveal('写一篇专项日记'); tap_reveal('diary-special-dream'); find('梦见了什么？'); type_into('TextArea','DreamOnly'); tap('diary-save'); find('DreamOnly'); back()
        tap_reveal('全部专项日记'); tap_reveal(next(a['text'] for a in nodes() if a.get('text','').startswith('梦境日记 · ') and a.get('visible')=='true')); find('DreamOnly'); back(); back()
        tap('查看今天的日记'); find('FirstVersionSecondVersion'); back()
        tap_reveal('信箱设置'); tap_reveal('来源授权'); find('哪些聊天可以成为写信素材？'); tap_reveal('diary-source-switch-life','Toggle'); tap_reveal('diary-settings-save')
        find('信箱设置'); tap_reveal('更换格式'); tap_reveal('diary-format-free'); tap_reveal('复制为自定义'); tap_reveal('保存自定义格式'); find('信箱设置')
        tap_reveal('diary-settings-save'); tap_reveal('生活底稿'); reveal('这一天没有符合条件的素材。'); back()
        tap('查看今天的日记'); find('FirstVersionSecondVersion'); back(); back()
        tap('搜索聊天、记录、素材'); type_into('TextInput','DreamOnly'); tap_reveal(next(a['text'] for a in nodes() if a.get('text','').startswith('梦境日记 · ') and a.get('visible')=='true')); find('DreamOnly')
        print('PASS: template preview and apply; saved/draft split across relaunch; anchor insertion, selection → original chat → restored picker, source snapshot and day draft; independently saved same-day specialty; source authorization and owner-only diary search',flush=True)
        sys.exit(0)
    tag=str(int(time.time()))[-7:]
    if args.scenario == 'All':
        note='Note'+tag; task='Task'+tag; diary='Diary'+tag
        find('聊天'); find('想做'); find('未来'); shot('01-chat-home')
        tap('生活'); type_into('TextArea',note); tap('发送'); find(note); shot('02-chat-thread')
        draft='Draft'+tag
        type_into('TextArea',draft); tap(note,'Text'); find('编辑记录'); back(); find(note); find(draft,'TextArea')
        tap('room-options'); tap('搜索当前聊天'); type_into('TextInput',note); tap(note,'Text'); find(note,'Text')
        back(); find(note,'Text'); back(); find('聊天选项'); back(); find(note)
        relaunch(); tap('生活'); find(note); back()
        print('PASS: native chat, edit/back, search/back and process restart',flush=True)

        tap('settings-entry'); tap('记录与提醒'); tap('主动消息'); reveal('发送测试通知'); back(); find('记录与提醒')
        tap('每日信箱'); find('按日期查找 / 补记'); shot('03-daily-door'); tap('写今天的日记'); type_into('TextArea',diary); tap('保存日记'); find(diary); shot('04-diary-letter')
        tap('继续编辑'); find('日记信纸'); back(); find(diary); back(); find('每日信箱'); back(); find('记录与提醒')
        tap('历史回顾'); find('曾经'); back(); find('记录与提醒'); shot('05-record-settings'); back(); back()
        tap('inbox-entry'); tap('欢迎来到此生'); find('读信'); back(); find('收信箱'); back()
        print('PASS: settings, notifications entry, daily letter save/read/edit, inbox, history return',flush=True)

        tap('想做'); shot('06-want-home'); tap('工作'); shot('07-drawer')
        tap_reveal('＋ 新建事项'); field('work-title',task); field('work-note','A real note'); tap('保存'); find(task); shot('08-task')
        tap('标为完成'); back(); tap_reveal('已完成'); tap(task); find('重新打开'); back(); find(task)
        tap(task); tap('重新打开'); tap('task-start'); find('暂停'); tap('暂停'); find('继续'); relaunch()
        # Resuming after process death must show a paused global clock, not an idle one.
        bar=next(a for a in nodes() if a.get('text','').startswith('此刻 · 暂停中'))
        cmd('shell','uitest','uiInput','click',*center(bar)); tap('继续'); tap('now-review'); type_into('TextArea','Resume here'); tap_reveal('收工并保存'); tap('history-entry'); find(task)
        back(); tap('想做'); tap_reveal('工作'); tap_reveal(task); find('Resume here'); tap_reveal('编辑 / 移动事项'); find('A real note'); back(); find(task)
        print('PASS: drawer task → complete/reopen + filter return → paused clock/relaunch → save checkpoint → history/edit',flush=True)

        back(); back();
        tap_reveal('时间余额'); tap('开启本周规划'); field('budget-capacity','40'); field('budget-work','5')
        tap_reveal('保存本周分配'); find('已分配 5 h · 留白 35 h'); shot('08b-budget'); back()
        print('PASS: weekly allocation save and updated remaining capacity',flush=True)
        tap('未来'); shot('09-future-home'); tap('future-life'); tap('回答这个问题'); shot('10-future-question')
        tap('预览这次设想'); find('检查出生日期（YYYY-MM-DD）和设想年龄。出生日期不能晚于今天，设想终点须晚于今天。')
        field('future-birth','1990-05-12'); field('future-age','90'); tap('预览这次设想'); find('确认这次设想'); shot('11-future-preview')
        tap('返回修改'); find('1990-05-12','TextInput'); find('90','TextInput'); tap('预览这次设想'); tap('确认保存新回答'); find('已保存的设想')
        tap_reveal('历次回答'); tap_answer(); find('当时的回答'); find('出生 1990-05-12 · 假设至 90 岁'); shot('12-future-history-answer'); back(); find('历次回答')
        back(); find('已保存的设想'); back(); find('重新回答'); back(); tap('浏览全部问题'); find('全部问题'); field('future-search','books'); find('没有符合这个关键词的问题。'); back()
        relaunch(); tap('未来'); tap('future-life'); find('重新回答'); tap_reveal('历次回答'); tap_answer(); find('出生 1990-05-12 · 假设至 90 岁')
        print('PASS: future topic → validation → preview/back preserves answers → commit → history snapshot → relaunch',flush=True)

        relaunch(); tap('想做'); tap('写下梦想'); dream='Dream'+tag; goal='Goal'+tag
        field('work-title',dream); tap('保存'); find(dream); back()
        tap_reveal('＋ 目标'); field('work-title',goal); tap('保存'); find(goal); tap_reveal('goal-links')
        tap_reveal('关联','Button'); tap_reveal('解除关联','Button'); tap_reveal('关联','Button'); back()
        tap_reveal(dream); find('关联目标'); tap_reveal('dream-links'); reveal(goal); shot('13-dream-goal-links'); back(); back()
        tap_reveal('goal-measure'); field('goal-measure-target','5'); field('goal-measure-unit','pg'); tap_reveal('goal-measure-save')
        tap_reveal('goal-outcome-add'); reveal('1 / 5 pg'); tap_reveal('撤销这次','Button'); tap_reveal('goal-outcome-confirm'); shot('14-outcome-undo'); back(); reveal('0 / 5 pg')
        print('PASS: dream and goal link/unlink in both views; measure, record and undo update actuals',flush=True)

    relaunch(); tap('未来'); tap_reveal('future-invite-budget'); find('关闭邀请'); tap('允许邀请'); tap('future-invites-save')
    tap('浏览全部问题'); field('future-search','读完的书'); tap_reveal('future-catalog-books'); tap_reveal('future-sources'); tap('future-source-bind'); tap('future-bind-save')
    tap('future-source-record'); book='Book'+tag; edited=book+'Plus'
    field('future-record-name',book); tap_reveal('future-record-save'); reveal('1 本 · 1 条真实记录'); tap_reveal(book)
    reveal('原聊天记录'); tap_reveal('编辑记录','Button'); field('future-record-name','Plus'); tap_reveal('future-record-save'); reveal(edited)
    tap_reveal('打开「生活」'); find(edited+' +1 本'); tap('chat-tools-toggle'); tap('chat-future-tools'); tap('future-tool-books'); find('记录发到：生活'); back(); back(); back()
    tap_reveal('撤销记录','Button'); tap_reveal('future-fact-confirm'); reveal('已撤销'); back(); reveal('0 本 · 0 条真实记录')
    tap('解除关联'); tap('future-unbind-confirm'); reveal(edited); shot('15-future-preserved-history')
    back(); tap_reveal('future-invites'); find('关闭重答'); tap('允许重答'); tap_reveal('future-invites-save'); reveal('future-invites')
    print('PASS: future source → shared chat count → edit/undo → unlink retains history; chat tools and invite settings',flush=True)
