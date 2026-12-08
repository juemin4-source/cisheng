"""Offline visual and interaction smoke for the standalone assistant design, not Life Engine tests."""
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DESIGN = (ROOT / 'docs/design/THIS_LIFE_assistant_high_fidelity_01.html').as_uri()
SHOTS = ROOT / 'docs/design/assistant-preview'
ROUTES = ('home', 'chat', 'now05', 'intent05', 'newchat', 'chatcfg', 'global04', 'setup',
          'objects', 'brief', 'modes', 'library', 'rules', 'facts', 'settings', 'plus',
          'drawers', 'future', 'letters')


def button(scope, name):
    return scope.get_by_role('button', name=name, exact=True)


def check_layout(page, context):
    data = page.evaluate('''() => {
        const r = document.documentElement;
        const pane = document.querySelector('#device');
        const f = document.querySelector('#footer');
        const scrolls = ['#content', '#header', '#chat-top', '.sheet', '#footer'];
        return [r.scrollWidth - innerWidth, r.scrollHeight - innerHeight,
          pane.getBoundingClientRect().bottom - innerHeight,
          f.getClientRects().length ? f.getBoundingClientRect().bottom - innerHeight : 0,
          ...scrolls.map(s => { const e = document.querySelector(s); return e ? e.scrollWidth - e.clientWidth : 0; })];
    }''')
    assert max(data) <= 1, (context, data)


def run(browser, width, height):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, offline=True,
                              reduced_motion='reduce' if width == 320 else 'no-preference')
    page = ctx.new_page()
    page.set_default_timeout(5500)
    errors, external = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: external.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page.goto(DESIGN)
    pane, content, head, foot = [page.locator(s) for s in ['#device', '#content', '#header', '#footer']]
    dialog = page.get_by_role('dialog')

    def view(name):
        expect(pane).to_have_attribute('data-screen', name)
        check_layout(page, (width, name))

    def snap(name):
        if width in (1440, 390):
            page.mouse.move(0, 0)
            page.locator('.toast').last.wait_for(state='hidden')
            page.screenshot(path=SHOTS / f'{width}-{name}.png', animations='disabled')

    view('home')
    expect(head.get_by_role('heading', name='聊天', exact=True)).to_be_visible()
    expect(content.get_by_role('heading', name='聊天 · 我的空间')).to_be_visible()
    expect(pane.locator('#home-now')).to_contain_text('今日自然剩余')
    if width <= 760:
        expect(foot.get_by_role('navigation').get_by_role('button')).to_have_count(3)
    snap('home')
    button(head, '设置').click()
    view('settings')
    expect(foot.get_by_role('navigation')).to_have_count(0)
    snap('settings')
    button(head, '关闭设置').click()
    view('home')
    search = page.get_by_role('textbox', name='搜索聊天')
    search.fill('财务')
    expect(content.locator('.chatline04')).to_have_count(1)
    content.locator('.chatline04').first.press('Enter')
    view('chat')
    expect(head.get_by_role('heading')).to_have_text('财务')
    expect(page.locator('#chat-top .quick05')).to_be_visible()
    assert content.evaluate("n => getComputedStyle(n).backgroundImage.startsWith('url(')")
    page.locator('#chat-top .quick05').click()
    view('quick05')
    button(content, '核实 / 处理').first.click()
    expect(dialog.get_by_role('heading')).to_have_text('核实本期付款')
    check_layout(page, (width, '核实本期'))
    snap('verify')
    page.keyboard.press('Escape')
    expect(dialog).not_to_be_visible()
    expect(button(content, '核实 / 处理').first).to_be_focused()
    button(content, '核实 / 处理').first.click()
    page.locator('#obAmount').fill('289')
    button(dialog, '只更新预计金额').click()
    assert page.evaluate('state.facts.length') == 0
    expect(content.get_by_text('¥289', exact=True)).to_be_visible()
    button(content, '核实 / 处理').first.click()
    button(dialog, '确认实际付款').click()
    assert page.evaluate('state.facts.length') == 1

    button(head, '返回').click()
    button(foot, '聊天工具').click()
    tools = page.get_by_role('region', name='聊天工具面板')
    expect(tools).to_be_visible()
    expect(dialog).not_to_be_visible()
    expect(button(foot, '聊天工具')).to_have_attribute('aria-expanded', 'true')
    check_layout(page, (width, '聊天工具'))
    snap('tools')
    button(tools, '提醒我').click()
    view('intent05')
    button(content, '定期做一件事 按日历重复，或完成后重新计算').click()
    expect(dialog.get_by_role('heading')).to_have_text('定期提醒')
    page.locator('#qName05').fill('测试 · 换床单')
    button(dialog, '保存').click()
    view('chat')
    expect(content.get_by_text('已经记下「测试 · 换床单」。从实际完成后重新计算周期。')).to_be_visible()
    button(head, '聊天设置').click()
    view('chatcfg')
    content.get_by_role('button', name='全局规则管理', exact=False).click()
    view('global04')
    rule = content.locator('.rule-row').filter(has_text='测试 · 换床单')
    expect(rule).to_have_count(1)
    button(rule, '编辑').click()
    view('editor')
    button(foot, '上一步').click()
    for _ in range(3):
        button(foot, '下一步').click()
        view('editor')
    expect(content.get_by_role('heading', name='确认交代的事情')).to_be_visible()
    snap('rule-confirm')
    button(foot, '保存修改').click()
    view('rules')
    button(content.locator('.rule-row').filter(has_text='测试 · 换床单'), '移交').click()
    view('transfer04')
    content.locator('.chatline04').filter(has_text='秘书').click()
    if page.evaluate('!!modal'):
        button(dialog, '确认移交').click()
    assert page.evaluate("state.rules.find(r => r.name === '测试 · 换床单').chatId") == 'secretary'

    page.evaluate("go('home')")
    page.locator('input[placeholder="搜索聊天"]').fill('')
    button(head, '新建聊天').click()
    view('newchat')
    page.locator('#createName04').fill('原型测试聊天')
    button(foot, '创建聊天').click()
    view('chat')
    expect(head.get_by_role('heading')).to_have_text('原型测试聊天')
    expect(button(foot, '发送')).not_to_be_visible()
    page.locator('#note04').fill('一条测试记录')
    button(foot, '发送').click()
    expect(content.get_by_text('一条测试记录')).to_be_visible()
    button(foot, '聊天工具').click()
    button(tools, '计时').click()
    page.locator('#activityName05').fill('读一页书')
    dialog.locator('button.primary').click()
    expect(page.locator('#nowbar')).to_contain_text('读一页书')
    check_layout(page, (width, 'running'))
    snap('active-chat')
    button(page.locator('#nowbar'), '查看').click()
    view('now05')
    expect(content.get_by_text('读一页书').first).to_be_visible()
    button(content.locator('.panel').filter(has_text='读一页书').first, '回到聊天').click()
    view('chat')
    expect(head.get_by_role('heading')).to_have_text('原型测试聊天')
    button(head, '返回').click()
    button(content, 'PLUS').click()
    view('plus')
    button(content, '预览 Standard').click()
    expect(button(content, '预览 Plus')).to_be_visible()
    assert page.evaluate('state.facts.length') == 1
    button(foot, '普通提醒').click()
    expect(dialog.get_by_role('heading')).to_have_text('普通提醒')
    page.locator('#ordinaryText').fill('Standard 验收 · 关窗')
    button(dialog, '预约提醒').click()
    view('chat')
    expect(content.get_by_text('Standard 验收 · 关窗')).to_be_visible()
    assert page.evaluate("localStorage.getItem('tl-assistant-v05') === null")
    page.reload()
    view('home')
    expect(button(content, 'STANDARD')).to_be_visible()
    assert page.evaluate("state.ordinary.some(o => o.text === 'Standard 验收 · 关窗')")
    button(content, 'STANDARD').click()
    button(content, '预览 Plus').click()
    for route in ROUTES:
        page.evaluate('(r)=>go(r)', route)
        view(route)
    page.evaluate("go('home')")
    button(head, '新建聊天').click()
    button(content, '财 财务').click()
    page.locator('#createName04').fill('账单测试')
    content.get_by_role('checkbox', name='信用卡还款').check()
    button(foot, '创建聊天').click()
    view('chat')
    assert not page.evaluate("state.rules.some(r => r.chatId === currentChat)")
    button(content, '现在设置').click()
    expect(dialog.get_by_role('heading')).to_have_text('信用卡还款')
    page.locator('#finName05').fill('测试信用卡')
    check_layout(page, (width, '信用卡续配'))
    button(dialog, '记下来').click()
    expect(dialog).not_to_be_visible()
    assert page.evaluate("state.obligations.some(o => o.amount == null && getObject(o.objectId)?.name === '测试信用卡')")
    assert not errors, errors
    assert not external, external
    ctx.close()
    print(f'{width}px: offline route layout and interaction passed')


if __name__ == '__main__':
    SHOTS.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='chrome', headless=True)
        for w, h in [(390, 844), (320, 720), (768, 1024), (1440, 900)]:
            run(browser, w, h)
        browser.close()
