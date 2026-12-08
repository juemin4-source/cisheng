"""Offline interaction QA. Requires Python Playwright and installed Chrome."""
from pathlib import Path
from zipfile import ZipFile
import re
import xml.etree.ElementTree as ET

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
HTML = ROOT / 'docs/design/THIS_LIFE_configuration_lab_v01.html'
URL = HTML.as_uri()
RESEARCH = HTML.with_name('THIS_LIFE_configuration_research_02.html').as_uri()
CASES = ('313', '079', '030', '166', '299', '249', '108', '230', '152', '136', '279', '370')
SHOTS = ROOT / '.local/configuration-lab-v01'


def verify_catalog(page):
    workbook = next((ROOT / 'docs/user').glob('*生活场景库*.xlsx'))
    with ZipFile(workbook) as z:
        source = ET.fromstring(z.read('xl/worksheets/sheet2.xml'))
    source_ids = {''.join(r[0].itertext()) for r in source.findall('.//{*}row') if len(r) and re.fullmatch(r'LS-\d{3}', ''.join(r[0].itertext()))}
    assert len(source_ids) == 471
    expect(page.locator('.tile')).to_have_count(12)
    all_ids = set(page.locator('.tile .id').evaluate_all("els=>els.map(el=>el.textContent.split(' / ')[1]).filter(Boolean)"))
    assert all_ids == {'LS-'+x for x in CASES}
    page.get_by_role('button', name='待研究 26').click()
    expect(page.locator('.queue .id')).to_have_count(26)
    all_ids |= set(page.locator('.queue .id').all_text_contents())
    assert len(all_ids) == 38 and all_ids <= source_ids
    expect(page.get_by_role('link', name='打开配置研究手册')).to_have_attribute('href', 'THIS_LIFE_configuration_research_02.html')
    page.get_by_role('button', name='系统维护 9').click()
    ids = set(page.locator('.queue .id').all_text_contents())
    assert ids == {'LS-'+str(i) for i in range(424, 433)} and ids <= source_ids and not all_ids & ids
    page.get_by_role('button', name='首批实验 12').click()


def layout(page, width):
    for id_ in ('home', *CASES):
        page.goto(f'{URL}#{id_}')
        expect(page.locator('h1')).to_be_visible()
        for selector in ('html', '#app'):
            assert page.locator(selector).evaluate('el => el.scrollWidth <= el.clientWidth+1'), (width, id_, selector)
        if id_ != 'home':
            expect(page.locator('#preview h2').first).to_be_visible()
            expect(page.locator('#preview')).not_to_contain_text('配置还没完整')
        if width in (390, 1440) and id_ in ('home', '079', '108'):
            page.screenshot(path=str(SHOTS / f'{width}-{id_}.png'), full_page=True)


def interactions(page):
    preview = page.locator('#preview')
    status = page.locator('#status')
    demo = page.locator('#demo-status')

    def go(id_):
        page.goto(f'{URL}#{id_}')
        # Wait for routing even when moving between hash-only URLs.
        expect(page.locator('.titlemeta')).to_contain_text(f'LS-{id_}')

    def field(key):
        return page.locator(f'[data-key="{key}"]')

    def button(text, scope=page):
        return scope.get_by_role('button', name=text, exact=True)

    go('313')
    expect(preview).to_contain_text('2026-12-15')
    expect(preview).to_contain_text('金额待确认')
    field('amount').fill('150')
    field('paid').fill('80')
    expect(preview).to_contain_text('¥70.00')
    field('bill').fill('31')
    expect(preview).to_contain_text('2026-11-30')
    expect(preview).to_contain_text('金额待确认')
    field('bill').fill('32')
    button('保存这份示例').click()
    expect(status).to_contain_text('未保存')
    button('重置为示例').click()
    button('保存这份示例').click()
    expect(status).to_contain_text('已保存示例')

    go('079')
    expect(preview).to_contain_text('2026-12-10 06:30')
    field('swapDate').fill('2026-12-09')
    expect(preview).not_to_contain_text('2026-12-10 06:30')
    button('＋ 添加班次模板').click()
    field('templates.2.name').fill('中班')
    expect(field('swap')).to_contain_text('中班')
    button('移除班次 3').click()
    expect(field('swap')).not_to_contain_text('中班')
    button('＋ 加一天').click()
    expect(page.locator('[data-act=rotateShift]')).to_have_count(7)

    go('030')
    button('模拟确认', preview).first.click()
    expect(button('撤销已确认', preview)).to_have_count(1)
    expect(button('模拟确认', preview)).to_have_count(1)
    button('＋ 加一个时段').click()
    field('times.2').fill('08:00')
    expect(preview).to_contain_text('不能重复')
    button('移除时段 3').click()
    expect(button('撤销已确认', preview)).to_have_count(1)
    field('start').fill('2026-12-08')
    expect(button('撤销已确认', preview)).to_have_count(0)

    go('166')
    button('移除步骤 3').click()
    button('完成主动操作', preview).click()
    button('开始等待', preview).click()
    button('模拟等待结束', preview).click()
    expect(preview).not_to_contain_text('本次流程完成')
    button('确认结束本次', preview).click()
    expect(preview).to_contain_text('本次流程完成')

    go('299')
    field('mode').select_option('any')
    field('nowKm').fill('28501')
    expect(preview).to_contain_text('满足规则')
    field('mode').select_option('all')
    expect(preview).to_contain_text('当前未达到')
    field('last').fill('2026-05-15')
    field('source').select_option('unknown')
    expect(preview).to_contain_text('暂不能判断')
    field('mode').select_option('any')
    expect(preview).to_contain_text('满足规则')

    go('249')
    button('模拟记一笔', preview).click()
    expect(preview.locator('.metric')).to_have_text('2 kg')
    expect(preview).to_contain_text('1 kg')
    field('kind').select_option('receipt')
    button('模拟记一笔', preview).click()
    expect(preview.locator('.metric')).to_have_text('3 kg')
    field('kind').select_option('consume')
    field('txn').fill('4')
    button('模拟记一笔', preview).click()
    expect(demo).to_contain_text('不能超过')
    field('mode').select_option('rough')
    field('threshold').fill('2')
    expect(preview).to_contain_text('库存待核实')
    field('txn').fill('1')
    button('模拟记一笔', preview).click()
    expect(preview).to_contain_text('达到阈值，可以考虑补货')

    go('108')
    button('模拟完成', preview).first.click()
    field('date').fill('2026-12-22T09:00')
    expect(preview).to_contain_text('2026-12-20 09:00')
    expect(preview).to_contain_text('完成于 2026-12-07 10:00')
    expect(button('撤销完成', preview)).to_have_count(1)

    go('230')
    field('batch').fill('21')
    button('应用到勾选的房间').click()
    expect(field('rooms.0.days')).to_have_value('21')
    expect(field('rooms.2.days')).to_have_value('28')
    expect(preview).to_contain_text('未排期')
    field('rooms.1.on').uncheck()
    expect(preview).to_contain_text('未纳入：客厅、储物间')

    go('152')
    field('sourceB').uncheck()
    expect(preview.locator('.metric')).to_have_text('2 条')
    button('尝试召回', preview).click()
    hit = preview.locator('.preview-frame strong').inner_text()
    button('尝试召回', preview).click()
    assert preview.locator('.preview-frame strong').inner_text() != hit
    expect(preview).to_contain_text('冷却期')
    button('跳过并模拟下一次', preview).click()
    expect(preview).to_contain_text('第 4 次尝试')
    field('topic').select_option('日常')
    expect(preview).to_contain_text('没有符合范围')

    go('136')
    field('draftPage').fill('20')
    button('模拟记一段', preview).click()
    expect(preview).to_contain_text('20 / 164 页')
    expect(preview).to_contain_text('43 分钟')
    field('draftPage').fill('164')
    button('模拟记一段', preview).click()
    button('确认读完本轮', preview).click()
    button('开始重读', preview).click()
    expect(preview).to_contain_text('0 / 164 页')
    expect(preview).to_contain_text('61 分钟')

    go('279')
    field('mode').select_option('none')
    expect(preview).to_contain_text('无提醒')
    field('mode').select_option('check')
    button('模拟问过，仍未归还', preview).click()
    expect(preview).to_contain_text('2026-12-14')
    field('back').fill('1')
    button('模拟记录归还', preview).click()
    expect(preview).to_contain_text('1 件待还')
    field('back').fill('1')
    button('模拟记录归还', preview).click()
    expect(preview).to_contain_text('已全部归还')

    go('370')
    field('checks.0').uncheck()
    button('模拟确认更换', preview).click()
    expect(preview).to_contain_text('1 条已继承')
    expect(preview).to_contain_text('5 条执行记录')
    expect(preview).to_contain_text('0 条执行记录')

    go('313')
    expect(status).to_contain_text('已保存示例')
    page.reload()
    expect(status).not_to_contain_text('已保存示例')


def research(page, width):
    workbook = next((ROOT / 'docs/user').glob('*生活场景库*.xlsx'))
    with ZipFile(workbook) as z:
        source = ET.fromstring(z.read('xl/worksheets/sheet2.xml'))
    names = {''.join(r[0].itertext()): ''.join(r[3].itertext()) for r in source.findall('.//{*}row') if len(r) > 3}
    page.goto(URL)
    page.get_by_role('button', name='待研究 26').click()
    expected_ids = set(page.locator('.queue .id').all_text_contents())
    page.get_by_role('link', name='打开配置研究手册').click()
    page.wait_for_url(RESEARCH)
    page.get_by_role('link', name='看这轮抽出的通用选项').click()
    expect(page.locator('#capabilities .flow li')).to_have_count(6)
    expect(page.locator('#capabilities .flow li').first).to_be_visible()
    page.locator('#capabilities summary').click()
    expect(page.locator('#list a')).to_have_count(26)
    assert set(page.locator('#list .mono').all_text_contents()) == expected_ids
    for label, n in [('独立交互', 7), ('生活协议', 4), ('复用并补齐', 13), ('集合视图', 2)]:
        page.get_by_role('button', name=f'{label} {n}').click()
        expect(page.locator('#list a')).to_have_count(n)
    page.get_by_role('button', name='全部 26').click()
    search = page.get_by_role('searchbox')
    search.fill('LS-325')
    expect(page.locator('#list a')).to_have_count(1)
    page.locator('#list a').click()
    expect(page.locator('#study-title')).to_have_text('家庭共同账单')
    expect(page.locator('#detail')).to_contain_text('乙补 100 后未结 50')
    search.fill('不存在的场景')
    expect(page.locator('#nothing')).to_be_visible()
    if width <= 700:
        page.get_by_role('button', name='返回目录').click()
        expect(search).to_be_focused()
    search.fill('')
    for ls in sorted(expected_ids):
        page.locator(f'#list a[data-case="{ls[3:]}"]').click()
        expect(page.locator('#study-title')).to_have_text(names[ls])
        expect(page.locator('#detail .flow li')).to_have_count(3)
        for title in ('验收试例', '明确不做', '能复用什么 · 还缺什么'):
            expect(page.locator('#detail').get_by_role('heading', name=title)).to_be_visible()
        assert page.locator('html').evaluate('el => el.scrollWidth <= el.clientWidth+1'), (width, ls)
    page.goto(f'{RESEARCH}#383')
    expect(page.locator('#study-title')).to_have_text(names['LS-383'])
    if width == 1440:
        page.screenshot(path=str(SHOTS / '1440-research-383.png'), full_page=True)
    page.get_by_role('link', name='对照首批：家庭清洁').click()
    expect(page.locator('h1')).to_have_text('家庭清洁')


if __name__ == '__main__':
    SHOTS.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        for width in (320, 390, 768, 1440):
            context = browser.new_context(viewport={'width': width, 'height': 900}, offline=True)
            page = context.new_page()
            external, errors = [], []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('request', lambda request: external.append(request.url) if not request.url.startswith('file:') else None)
            page.goto(URL)
            if width == 1440:
                verify_catalog(page)
            layout(page, width)
            if width in (390, 1440):
                page.reload()
                interactions(page)
            if width in (320, 1440):
                research(page, width)
            assert not errors and not external, (errors, external)
            context.close()
            print(f'{width}px: {len(CASES)} routes OK; no horizontal overflow, runtime errors, or network requests')
        browser.close()
    print('Catalog: 471 source IDs, 38 candidates, 9 system entries; all 12 experiment paths and all 26 research entries passed at mobile and desktop widths.')
