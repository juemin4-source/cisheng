"""Offline browser regression for My Life high fidelity; never writes app data."""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / 'docs/design/THIS_LIFE_my_life_high_fidelity_01.html').as_uri()
PREVIEWS = ROOT / 'docs/design/my-life-preview'
WIREFRAME = (ROOT / 'docs/user/低保真/THIS_LIFE_life_assistant_guide_v03.html').as_uri()
HOME_ORDER = '''() => {
    const home = document.querySelector('.discover');
    return [...home.querySelectorAll('.discover-search,.life-hero,.life-shortcuts,.life-summary,.mydelegations,.disctitle,.discovery-end')].map(e=>e.matches('.disctitle')?e.textContent.trim():e.className);
}'''


def phone_button(page, label):
    return page.locator('#phone').get_by_role('button', name=label, exact=True).first


def title(page, label):
    expect(page.locator('.top strong')).to_have_text(label)


def fit(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert page.locator('#content').evaluate('e=>e.scrollWidth<=e.clientWidth+1')


def main():
    PREVIEWS.mkdir(exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel='chrome', headless=True)
        with browser.new_context(offline=True) as wire_context:
            wire = wire_context.new_page()
            wire.goto(WIREFRAME)
            home_order = wire.evaluate(HOME_ORDER)
            wire.evaluate("lifeState().pending=['bed'];lifeState().profile.home=['独居'];render()")
            configured_home_order = wire.evaluate(HOME_ORDER)
        for w, h in [(320, 750), (390, 844), (768, 900), (1440, 920)]:
            with browser.new_context(viewport={'width': w, 'height': h}, offline=True) as context:
                page = context.new_page()
                errors = []
                requests = []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('request', lambda r: requests.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
                page.goto(URL)
                title(page, '我的生活')
                fit(page)
                expect(page.locator('#content button:visible').first).to_have_text('从认识我的生活开始')
                assert page.evaluate(HOME_ORDER) == home_order
                if w == 1440:
                    expect(page.get_by_role('complementary', name='当前页面相关操作').get_by_text('两个可试的例子')).to_be_visible()
                if w in (390, 1440):
                    page.screenshot(path=PREVIEWS / ('mobile.png' if w == 390 else 'desktop.png'))
                if w == 390:
                    content = page.locator('#content')
                    search = page.get_by_role('searchbox')
                    results = page.locator('#discover-results')
                    content.get_by_role('button', name='经常忘记重要日期').click()
                    title(page, '挑选帮助')
                    for preset in ('deadline', 'cc'):
                        row = content.locator(f'[data-preset="{preset}"]')
                        expect(row.locator('label small')).to_have_count(1)
                    expect(content.locator('.guide-reason')).to_have_count(0)
                    phone_button(page, '返回').click()
                    phone_button(page, '返回').click()
                    search.focus()
                    phone_button(page, '猫粮快没了').click()
                    expect(search).to_have_value('猫粮快没了')
                    expect(results).to_contain_text('库存补货')
                    expect(phone_button(page, '从认识我的生活开始')).to_be_in_viewport()
                    for term, label in [('我想换床单', '定期换床单'), ('忘了还信用卡', '信用卡还款'), ('猫粮快没了', '库存补货')]:
                        search.fill(term)
                        expect(results).to_contain_text(label)
                        expect(phone_button(page, '从认识我的生活开始')).to_be_in_viewport()
                    expect(search).to_be_focused()
                    results.locator('.option').first.click()
                    page.locator('#food-qty').fill('2')
                    phone_button(page, '确认交代').click()
                    title(page, '我的生活')
                    expect(search).to_have_value('猫粮快没了')
                    expect(phone_button(page, '从认识我的生活开始')).to_be_in_viewport()
                    expect(results).to_contain_text('已交代')
                    results.locator('.option').first.click()
                    title(page, '委托详情')
                    phone_button(page, '返回').click()
                    assert page.evaluate('Object.keys(S.rules).length') == 1
                    phone_button(page, '返回').click()
                    phone_button(page, '从认识我的生活开始').click()
                    title(page, '认识我的生活')
                    phone_button(page, '稍后继续').click()
                    title(page, '我的生活')
                    expect(page.locator('#content button:visible').first).to_have_text('继续上次问答')
                    phone_button(page, '继续上次问答').click()
                    phone_button(page, '独居').click()
                    phone_button(page, '继续').click()
                    phone_button(page, '猫').click()
                    phone_button(page, '继续').click()
                    for _ in range(6):
                        phone_button(page, '跳过').click()
                    title(page, '挑选帮助')
                    fit(page)
                    expect(page.locator('.life-pickbar')).to_contain_text('已选择 0 项')
                    expect(phone_button(page, '先选择需要的帮助')).to_be_disabled()
                    expect(content.locator('[data-preset="bed"] .guide-reason')).to_have_text('与你选择的「独居」相关')
                    page.screenshot(path=PREVIEWS / 'recommend.png')
                    page.locator('#pick-bed').check()
                    phone_button(page, '将 1 项加入待配置').click()
                    title(page, '待配置')
                    assert page.evaluate("!R('bed') && lifePending()[0] === 'bed'")
                    phone_button(page, '返回').click()
                    title(page, '我的生活')
                    assert page.evaluate(HOME_ORDER) == configured_home_order
                    content.get_by_role('button', name='继续上次配置').click()
                    phone_button(page, '继续配置').click()
                    fit(page)
                    page.screenshot(path=PREVIEWS / 'configure.png')
                    phone_button(page, '确认交代').click()
                    title(page, '待配置')
                    expect(content).to_contain_text('没有待配置事项')
                    assert page.evaluate("!!R('bed') && !lifePending().length")
                    phone_button(page, '返回').click()
                    card = page.locator('.plan-card').filter(has_text='独立创作')
                    card.scroll_into_view_if_needed()
                    before = content.evaluate('e=>e.scrollTop')
                    card.click()
                    title(page, '生活方案')
                    expect(content.locator('.guide-reason')).to_have_count(0)
                    phone_button(page, '返回').click()
                    assert before > 500 and abs(before - content.evaluate('e=>e.scrollTop')) < 5
                    search.fill('继续写稿')
                    results.locator('.option').first.click()
                    content.locator('input').first.fill('写短片')
                    page.get_by_role('combobox', name='投入记在哪个抽屉？').select_option('creative')
                    page.get_by_role('combobox', name='断点和时迹发到哪里？').select_option('studio')
                    phone_button(page, '确认交代').click()
                    results.locator('.option').first.click()
                    phone_button(page, '继续创作').click()
                    title(page, '此刻')
                    phone_button(page, '开始计时').click()
                    phone_button(page, '模拟经过 10 分钟').click()
                    phone_button(page, '收工 · 留下断点').click()
                    dialog = page.get_by_role('dialog')
                    dialog.locator('textarea').fill('写到出门前一场')
                    dialog.get_by_role('button', name='确认', exact=True).click()
                    assert page.evaluate("R('creative').sessions.length === 1 && R('creative').sessions[0].minutes === 10 && R('creative').lifeDrawer === 'creative'")
                    expect(content).to_contain_text('写到出门前一场')
                    page.screenshot(path=PREVIEWS / 'timer.png')
                    phone_button(page, '到抽屉看投入').click()
                    title(page, '归属抽屉')
                    expect(content).to_contain_text('10 分钟')
                    expect(content).to_contain_text('写到出门前一场')
                    phone_button(page, '返回').click()
                    title(page, '此刻')
                    for _ in range(3):
                        phone_button(page, '返回').click()
                    search.fill('洗衣机好了提醒我')
                    results.locator('.option').first.click()
                    expect(content).to_contain_text('等待不是实际投入')
                    phone_button(page, '保存并使用').click()
                    phone_button(page, '45分钟').click()
                    expect(content).to_contain_text('不计个人劳动')
                    page.evaluate('advance(45)')
                    expect(content).to_contain_text('预计运行时间已到，请核实')
                    phone_button(page, '已经取衣处理').click()
                    assert page.get_by_role('dialog').is_visible()
                    page.get_by_role('dialog').get_by_role('button', name='确认完成', exact=True).click()
                    assert page.evaluate("R('wash').runs[0].done && R('wash').runs[0].activeMin===null && R('creative').sessions.length===1")
                    phone_button(page, '返回').click()
                    expect(search).to_have_value('洗衣机好了提醒我')
                    page.reload()
                    assert page.evaluate("Object.keys(localStorage).length===1 && !!R('bed') && !!R('creative') && !lifePending().length")
                assert not requests and not errors, (requests, errors)
                print(f'{w}x{h} OK')
        browser.close()


if __name__ == '__main__':
    main()



