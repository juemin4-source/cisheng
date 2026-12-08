"""Run Settings 01 and the new default skin against the real Web service and an isolated notebook."""
import json
import os
import re
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from web_v02_smoke import ROOT, START, capture, fits


def smoke(browser, origin):
    for width in (320, 390, 860, 1440):
        with browser.new_context(viewport={'width': width, 'height': 844 if width <= 390 else 900},
                                 has_touch=width <= 390, reduced_motion='no-preference') as context:
            page = context.new_page()
            page.set_default_timeout(8000)
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('console', lambda event: errors.append(event.text) if event.type == 'error' else None)
            assert page.goto(origin).ok
            expect(page.locator('html')).to_have_attribute('data-theme', 'life-v03')
            expect(page.locator('#hero')).to_be_visible()
            expect(page.locator('#hero .life-prism')).to_have_count(1)
            expect(page.locator('[data-room=life] .life-room-icon')).to_be_visible()
            fits(page, 'html')
            expect(page.locator('#chat-home-clock')).to_be_hidden()
            expect(page.locator('.brand > .life-v02-only')).to_be_hidden()
            capture(page, 'design-home')
            settings(page)
            if width in (390, 1440):
                chat_and_mail(page, width)
            for root, heading in [('drawers', '想做'), ('remaining', '未来')]:
                page.locator(f'#navigation [data-page={root}]').click()
                expect(page.get_by_role('heading', name=heading, exact=True)).to_be_visible()
                fits(page, 'html')
                capture(page, f'design-{root}')
            if width == 1440:
                future_main_figure(page)
            assert not errors, (width, errors)
            print(f'Passed {width}px', flush=True)


def future_main_figure(page):
    root = page.locator('#future-module')
    figure = root.locator('[data-role=main-figure]')
    prompt = '选一个你关心的生活图景'

    def control(name):
        return root.get_by_role('button', name=name, exact=True)

    def check_order(after_discovery, title):
        expect(figure.locator('h3')).to_have_text(title)
        expect(figure.locator(':scope > .future-art')).to_have_count(1)
        assert figure.evaluate("""el => {
            const blocks = Array.from(el.parentElement.children);
            const discovery = blocks.find(n => n.tagName === 'H3' && n.textContent === '发现新的生活图景');
            return blocks.indexOf(el) > blocks.indexOf(discovery);
        }""") == after_discovery

    check_order(False, prompt)
    control('管理 / 全部观察').click()
    control('我的人生').click()
    control('设为主图景').click()
    expect(control('收起主图景')).to_be_visible()
    control('‹ 返回').click()
    control('‹ 返回').click()
    check_order(True, '我的人生')
    control('更换 / 收起').click()
    root.get_by_role('button', name='我的人生 当前主图景').click()
    control('收起主图景').click()
    expect(control('设为主图景')).to_be_visible()
    page.reload()
    page.locator('#navigation [data-page=remaining]').click()
    check_order(True, prompt)


def settings(page):
    d = page.locator('#life-settings-dialog')
    entry = page.locator('#life-settings-entry' if page.viewport_size['width'] <= 680 else '#life-settings-side')
    title = d.locator('#ls-title')
    back = d.locator('#ls-back')
    close = d.locator('#ls-close')
    nav = d.locator('.ls-nav')
    entry.click()
    expect(title).to_have_text('设置')

    def go(key, label):
        if nav.is_visible():
            nav.locator(f'[data-ls-nav={key}]').click()
        else:
            if back.is_visible():
                back.click()
            d.locator(f'[data-ls-page=home] [data-ls-nav={key}]').click()
        expect(title).to_have_text(label)
        fits(page, '#ls-scroll')

    def token(name):
        return page.evaluate('name => getComputedStyle(document.documentElement).getPropertyValue(name).trim()', name)

    go('appearance', '外观与排版')
    d.locator('[data-tone=cool]').click()
    d.locator('[data-size=large]').click()
    assert (token('--life-canvas').lower(), token('--life-body-size')) == ('#eaf0f2', '16px')
    capture(page, 'design-settings')
    go('motion', '交互手感')
    d.locator('[data-mat=soft]').click()
    expect(d.locator('#ls-freq-out')).to_have_text('4.2 Hz')
    d.locator('#ls-reduce').click()
    expect(d.locator('#ls-reduce')).to_have_attribute('aria-checked', 'true')
    go('privacy', '隐私与权限')
    go('about', '关于此生')
    go('data', '数据与设备')
    d.locator('#ls-export').click()
    box = d.locator('#ls-json')
    out = json.loads(box.input_value())
    assert set(out) == {'version', 'tone', 'size', 'frequency', 'damping', 'compression', 'reduce'}
    d.locator('#ls-json-cancel').click()
    d.locator('#ls-import-btn').click()
    box.fill('{broken')
    d.locator('#ls-json-apply').click()
    expect(d.locator('#ls-data-status')).to_contain_text('配置无效')
    box.fill(json.dumps(dict(out, tone='warm')))
    d.locator('#ls-json-apply').click()
    expect(d.locator('#ls-data-status')).to_have_text('已应用配置')
    page.reload()
    expect(entry).to_be_visible()
    page.wait_for_function("document.documentElement.style.getPropertyValue('--life-canvas')==='#F1EEE8'")
    assert token('--life-body-size') == '16px'
    entry.click()
    go('data', '数据与设备')
    d.locator('#ls-reset').click()
    d.locator('#ls-reset-cancel').click()
    assert token('--life-body-size') == '16px'
    d.locator('#ls-reset').click()
    d.locator('#ls-reset-confirm').click()
    assert (token('--life-canvas').lower(), token('--life-body-size')) == ('#f0f2ed', '14px')
    close.click()
    expect(entry).to_be_focused()
    for target, dest, exit_button in [
        ('daily', page.locator('#mailbox-title'), page.locator('#mailbox-back')),
        ('review', page.locator('#history-workbench'), page.locator('#history-workbench').get_by_role('button', name='‹ 返回').first),
    ]:
        entry.click()
        go('record', '记录与提醒')
        jump = d.locator(f'[data-ls-go={target}]')
        jump.click()
        expect(dest).to_be_visible()
        exit_button.click()
        expect(title).to_have_text('记录与提醒')
        expect(jump).to_be_focused()
        close.click()
    entry.click()
    go('motion', '交互手感')
    page.emulate_media(reduced_motion='reduce')
    expect(d.locator('#ls-os-motion')).to_contain_text('系统已要求')
    page.keyboard.press('Escape')
    expect(title).to_have_text('设置')
    page.keyboard.press('Escape')
    expect(d).to_be_hidden()
    page.emulate_media(reduced_motion='no-preference')


def chat_and_mail(page, width):
    text = f'新版真 Web 验收 · 桂花 {width}'
    chat = page.locator('#chat')
    dialog = page.locator('#chat-dialog')
    mail = page.locator('#mailbox')
    back = page.locator('#mailbox-back')
    page.locator('[data-room=life]').click()
    page.locator('#message').fill(text)
    page.locator('#send').click()
    expect(page.locator('#messages')).to_contain_text(text)
    menu = chat.get_by_role('button', name=f'消息操作：{text}')
    menu.click()
    expect(dialog).to_have_class(re.compile('life-message-menu'))
    dialog.get_by_role('button', name='查看详情', exact=True).click()
    dialog.get_by_role('button', name='编辑消息', exact=True).click()
    dialog.get_by_label('消息正文').fill('这段不应提交')
    dialog.locator('.chat-dialog-back').click()
    expect(dialog.locator('.chat-detail-text')).to_have_text(text)
    dialog.locator('.chat-dialog-back').click()
    dialog.get_by_role('button', name='收藏快照', exact=True).click()
    expect(dialog).to_be_hidden()
    expect(chat.locator('#chat-voice svg')).to_have_count(1)
    expect(chat.locator('#chat-tool-button svg')).to_have_count(1)
    capture(page, 'design-chat')
    page.locator('#back-to-chats').click()
    page.locator('#header-add').click()
    dialog.get_by_role('button', name='我的收藏', exact=True).click()
    search = dialog.get_by_label('搜索收藏')
    search.fill(text)
    dialog.get_by_role('button', name=text, exact=True).click()
    dialog.get_by_role('button', name='返回收藏', exact=True).click()
    expect(search).to_have_value(text)
    page.keyboard.press('Escape')

    page.locator('[data-room=daily]').click()
    expect(mail.locator('.life-mail-object')).to_be_visible()
    capture(page, 'design-mail')
    mail.get_by_role('button', name=re.compile('拆开今天的信|写今天的日记')).click()
    draft=mail.get_by_label('今天发生了什么？ · 文字', exact=True)
    draft.fill(f'草稿原样返回 {width}')
    mail.get_by_role('button', name='今日底稿').click()
    card = mail.locator('.mail-card').filter(has_text=text).last
    card.get_by_role('button', name='查看来源', exact=True).click()
    mail.get_by_role('button', name='跳到原聊天').click()
    chat.get_by_role('button', name='返回原始素材').click()
    expect(mail).to_be_visible()
    expect(mail).to_have_attribute('data-mail-route', 'source')
    back.click()
    expect(mail).to_have_attribute('data-mail-route', 'draft')
    back.click()
    expect(mail).to_have_attribute('data-mail-route', 'edit')
    expect(draft).to_have_value(f'草稿原样返回 {width}')
    back.click()
    back.click()
    page.locator('#open-inbox').click()
    expect(mail.locator('#mailbox-title')).to_have_text('收信箱')
    back.click()


if __name__ == '__main__':
    with TemporaryDirectory(prefix='this-life-design-web-') as directory, sync_playwright() as playwright:
        runner = subprocess.Popen(['node', '--input-type=module', '-e', START], cwd=ROOT,
                                  stdout=subprocess.PIPE, text=True, env={**os.environ, 'LIFE_THEME_SMOKE': directory})
        try:
            origin = runner.stdout.readline().strip()
            assert origin.startswith('http://127.0.0.1:'), origin
            browser = playwright.chromium.launch(channel='chrome', headless=True)
            smoke(browser, origin)
            browser.close()
        finally:
            runner.terminate()
            runner.wait(timeout=5)
