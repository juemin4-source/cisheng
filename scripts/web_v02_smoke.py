"""Verify the v0.2 UI against the actual server and a disposable notebook."""
import base64
import os
import re
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
START = """
import { createDesktopServer } from './desktop/server.mjs';
const server = createDesktopServer({ directory: process.env.LIFE_THEME_SMOKE });
server.listen(0, '127.0.0.1', () => console.log(`http://127.0.0.1:${server.address().port}`));
"""


def capture(page, name):
    directory = os.getenv('LIFE_THEME_SCREENSHOTS')
    if directory:
        dest = Path(directory)
        dest.mkdir(parents=True, exist_ok=True)
        page.evaluate('''() => {
        if (document.activeElement?.matches('textarea,input')) document.activeElement.blur();
        document.getElementById('workspace').scrollTop = 0;
    }''')
        # Allow screen transition and layout to settle before taking evidence.
        page.evaluate("""() => Promise.allSettled(document.getAnimations()
        .filter(a => a.playState === 'running' && Number.isFinite(a.effect.getTiming().iterations))
        .map(a => a.finished))""")
        page.screenshot(path=dest / f'deep-{name}-{page.viewport_size["width"]}.png')


def fits(page, selector):
    assert page.locator(selector).evaluate('el => el.scrollWidth <= el.clientWidth + 1'), selector


def smoke(browser, origin):
    with browser.new_context() as context:
        normal = context.new_page()
        normal.goto(origin + '/?theme=pixel')
        expect(normal.locator('#life-open-daily')).to_be_hidden()
        expect(normal.locator('#chat-home-clock')).to_be_hidden()
        expect(normal.locator('[data-room=daily]')).to_be_visible()
        expect(normal.locator('html')).to_have_attribute('data-theme', 'pixel')
        expect(normal.locator('.sidebar .brand img')).to_have_attribute('src', '/media/brand_this_life_logo.png')
        expect(normal.locator('[data-room=life] img')).to_be_visible()
        normal.locator('[data-room=life]').click()
        expect(normal.locator('#chat-thread-clock')).to_be_hidden()
        normal.locator('#back-to-chats').click()
        mail = normal.request.get(origin + '/ui/v2/mail').json()
        prefs = {**mail['prefs'], 'invite': True, 'time': '00:00', 'weekdays': list(range(7))}
        reply = normal.request.post(origin + '/ui/v2/mail/command', headers={'Origin': origin}, data={
            'op': 'save_mail_preferences', 'expectedMailRevision': mail['prefsRevision'], 'mailPreferences': prefs,
        })
        assert reply.ok, reply.text()
    for width in (320, 360, 680, 681, 860, 390, 1100, 1101, 1440):
        reduced = width == 860
        with browser.new_context(viewport={'width': width, 'height': 844 if width <= 390 else 900},
                                 reduced_motion='reduce' if reduced else 'no-preference') as context:
            page = context.new_page()
            errors = []
            legacy_requests = []
            page.on('request', lambda req: legacy_requests.append(req.url) if req.url.startswith((origin + '/media/', origin + '/mail/')) else None)
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('response', lambda res: errors.append(f'{res.status} {res.url}') if res.status >= 400 else None)
            assert page.goto(origin + '/?theme=life-v02').ok
            expect(page.locator('html')).to_have_attribute('data-theme', 'life-v02')
            expect(page.get_by_role('heading', name='我的生活')).to_be_visible()
            expect(page.get_by_role('heading', name='我的空间')).to_be_visible()
            expect(page.locator('.life-chat-letter .art-organic')).to_be_visible()
            expect(page.locator('.life-chat-letter .art-base')).to_be_hidden()
            expect(page.locator('#life-open-daily')).to_be_enabled()
            expect(page.locator('[data-room=daily]')).to_have_count(0)
            expect(page.locator('#life-chat-date')).to_have_attribute('datetime', re.compile(r'^\d{4}-\d{2}-\d{2}$'))
            if width > 680:
                expect(page.locator('.brand .life-wordmark')).to_be_visible()
            expect(page.locator('[data-room=life] .life-avatar svg')).to_be_visible()
            expect(page.locator('link[rel=icon]')).to_have_attribute('href', '/life-mark.svg')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), width
            if width <= 680:
                expect(page.locator('#workspace')).to_have_css('padding-left', '16px' if width <= 360 else '20px')
            if width >= 1101:
                expect(page.locator('#clock')).to_be_visible()
            else:
                expect(page.locator('#clock')).to_be_hidden()
            if width in (390, 860):
                exercise(page, reduced)
            if width in (320, 390, 1440):
                exercise_deep_chat(page)
                exercise_mail_routes(page, edit=width == 390)
            assert not page.locator('img[src^="/media/"], img[src^="/mail/"]').count(), width
            assert not legacy_requests, (width, legacy_requests)
            assert not errors, (width, errors)


def exercise(page, reduced):
    page.evaluate('''() => {
        globalThis.motionLog=[];
        const animate=Element.prototype.animate;
        Element.prototype.animate=function(...args){
            const animation=animate.apply(this,args);
            motionLog.push(animation); return animation;
        };
    }''')
    page.locator('[data-room=life]').click()
    expect(page.locator('#chat')).to_be_visible()
    expect(page.locator('#room-avatar[data-life-icon=leaf] svg')).to_be_visible()
    expect(page.locator('#chat .transcript')).to_have_css('background-image', 'none')
    if not reduced:
        page.locator('#message').fill('v0.2 验收记录')
        page.locator('#send').click()
        expect(page.locator('#messages')).to_contain_text('v0.2 验收记录')
    page.locator('#back-to-chats').click()
    page.locator('#life-open-daily').click()
    expect(page.locator('.mail-hero .life-reference-envelope')).to_be_visible()
    assert page.locator('#chat-home-life-mail-env').count() == page.locator('#life-mail-env').count() == 1
    page.get_by_role('button', name='拆开今天的信').click()
    expect(page.locator('.mail-paper')).to_be_visible()
    effects = page.evaluate('motionLog.map(a=>a.id)')
    if reduced:
        assert not effects, effects
    else:
        assert effects.count('life-unseal') == effects.count('life-envelope-flight') == 1, effects
        page.locator('#mailbox-back').click()
        page.get_by_role('button', name='拆开今天的信').click()
        expect(page.locator('.mail-paper')).to_be_visible()
        assert page.evaluate('motionLog.filter(a=>a.id==="life-unseal").length') == 1
    page.locator('#mailbox-back').click()
    page.locator('#mailbox-back').click()
    page.locator('#now-strip' if reduced else '#chat-home-clock').click()
    page.locator('#clock-toggle').click()
    expect(page.locator('.clockart')).to_have_attribute('data-running', 'true')
    sand = page.locator('.motion-sand circle').first
    expect(sand).to_have_css('animation-name', 'none' if reduced else 'life-sand')
    page.locator('#clock-toggle').click()
    expect(page.locator('.clockart')).to_have_attribute('data-running', 'false')
    expect(sand).to_have_css('animation-name', 'none')
    page.locator('#finish').click()
    page.locator('#chat-dialog').get_by_role('button', name='保存时迹').click()
    expect(page.locator('#clock-status')).to_have_text('尚未开始')
    if not reduced:
        exercise_chat_home(page)
        exercise_materials(page)


def exercise_chat_home(page):
    page.reload()
    dialog = page.locator('#chat-dialog')
    page.locator('#home-search').click()
    dialog.get_by_label('关键词').fill('v0.2 验收记录')
    dialog.get_by_role('button', name=re.compile('v0.2 验收记录')).click()
    expect(page.locator('#chat-search-return')).to_be_visible()
    expect(page.locator('#messages')).to_contain_text('v0.2 验收记录')
    page.reload()
    page.locator('#header-add').click()
    dialog.get_by_role('button', name='管理每日信箱').click()
    expect(dialog.get_by_role('button', name='置顶聊天')).to_be_visible()
    page.keyboard.press('Escape')
    page.locator('#life-create-chat').click()
    dialog.get_by_label('聊天名称').fill('新空间验收')
    dialog.get_by_role('button', name='创建聊天').click()
    expect(page.locator('#room-title')).to_have_text('新空间验收')
    page.locator('#back-to-chats').click()
    expect(page.locator('#room-list')).to_contain_text('新空间验收')


def exercise_materials(page):
    page.reload()
    page.locator('#open-inbox').click()
    expect(page.locator('[data-mail-view=inbox] .mail-inbox-list')).to_be_visible()
    expect(page.locator('.mail-envelope [data-life-icon=mail] svg')).to_be_visible()
    page.locator('.mail-envelope').first.click()
    expect(page.locator('.mail-letter')).to_contain_text('欢迎来到此生')
    expect(page.locator('.mail-letter img')).to_have_count(0)
    page.get_by_role('button', name='收藏这封信').click()
    expect(page.get_by_role('button', name='取消收藏', exact=True)).to_be_visible()
    page.locator('#mailbox-back').click()
    page.locator('.mail-inbox-folders').get_by_role('button', name='收藏', exact=True).click()
    expect(page.locator('.mail-inbox-list')).to_contain_text('欢迎来到此生')
    page.locator('#mailbox-back').click()
    page.locator('[data-page=drawers]').click()
    expect(page.locator('.want-invite[data-life-ambient=lake]')).to_be_visible()
    expect(page.locator('.want-drawer-grid .life-avatar svg').first).to_be_visible()
    page.locator('[data-page=remaining]').click()
    expect(page.locator('.future-header[data-life-ambient=rain]')).to_be_visible()
    page.locator('[data-page=home]').click()
    page.locator('#open-history').click()
    expect(page.locator('.history-intro[data-life-ambient=mineral]')).to_be_visible()
    page.locator('.history-head').get_by_role('button', name='‹ 返回').click()
    page.locator('[data-room=books]').click()
    dialog = page.locator('#chat-dialog')

    def appearance():
        page.locator('#chat-settings-button').click()
        dialog.get_by_role('button', name='名称、头像与背景').click()

    appearance()
    dialog.get_by_label('头像文字（选填）').fill('📚')
    dialog.get_by_label('背景样式').select_option('sage')
    dialog.get_by_role('button', name='保存', exact=True).click()
    expect(dialog).to_be_hidden()
    expect(page.locator('#room-avatar')).to_have_text('📚')
    expect(page.locator('#chat .transcript')).to_have_css('background-color', 'rgb(231, 242, 231)')

    # Upload via the real commands and check that custom media still decode and survive reload.
    image = {'name': 'personal.png', 'mimeType': 'image/png', 'buffer': base64.b64decode(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aYioAAAAASUVORK5CYII=')}
    appearance()
    dialog.get_by_label('上传头像（选填）').set_input_files(image)
    dialog.get_by_label('上传背景图（选填）').set_input_files(image)
    dialog.get_by_role('button', name='保存', exact=True).click()
    expect(dialog).to_be_hidden()
    page.reload()
    page.locator('[data-room=books]').click()
    for selector in ('img#room-avatar', '#chat-backdrop'):
        image_node = page.locator(selector)
        expect(image_node).to_be_visible()
        expect(image_node).to_have_css('image-rendering', 'auto')
        image_node.evaluate('img => img.decode()')
        assert image_node.get_attribute('src').startswith('/ui/v2/mail/image?')


def exercise_deep_chat(page):
    page.reload()
    dialog = page.locator('#chat-dialog')
    back = dialog.locator('.chat-dialog-back')
    heading = dialog.get_by_role('heading', level=2)
    parent = dialog.locator('#chat-dialog-parent')

    page.locator('#header-add').click()
    dialog.get_by_role('button', name='全局设置').click()
    expect(parent).to_have_text('聊天管理')
    dialog.get_by_role('button', name='日记素材权限').click()
    expect(page.locator('#mailbox')).to_have_attribute('data-mail-view', 'daily-settings')
    expect(page.locator('#mailbox-parent')).to_have_text('聊天全局设置')
    page.locator('#mailbox-back').click()
    expect(heading).to_have_text('聊天全局设置')
    dialog.get_by_role('button', name='已移除的消息').click()
    expect(parent).to_have_text('聊天全局设置')
    back.click()
    back.click()
    expect(heading).to_have_text('聊天管理')
    expect(back).to_be_hidden()
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()

    page.locator('[data-room=life]').click()
    page.locator('#chat-settings-button').click()
    dialog.get_by_role('button', name='名称、头像与背景').click()
    expect(parent).to_have_text('生活')
    expect(dialog.locator('.chat-avatar-options')).not_to_contain_text('null')
    fits(page, '#chat-dialog .chat-dialog-body')
    capture(page, 'appearance')
    dialog.get_by_role('button', name='行为与授权').click()
    expect(parent).to_have_text('生活')
    back.click()
    expect(heading).to_have_text('生活')
    expect(back).to_be_hidden()
    page.keyboard.press('Escape')
    if page.viewport_size['width'] == 390:
        page.locator('#chat-settings-button').click()
        dialog.get_by_role('button', name='在聊天中搜索').click()
        dialog.get_by_label('关键词').fill('v0.2 验收记录')
        dialog.locator('.chat-search-result').get_by_text('v0.2 验收记录').click()
        page.locator('#chat-search-return').click()
        expect(parent).to_have_text('生活')
        expect(dialog.get_by_label('关键词')).to_have_value('v0.2 验收记录')
        back.click()
        expect(heading).to_have_text('生活')
        page.keyboard.press('Escape')
    page.locator('#chat-tool-button').click()
    dialog.locator('.chat-tool').filter(has_text='计时').click()
    expect(parent).to_have_text('聊天工具')
    expect(heading).to_have_text('开始计时')
    back.click()
    expect(heading).to_have_text('聊天工具')
    dialog.locator('.chat-tool').filter(has_text='未来信').click()
    expect(page.locator('#mailbox')).to_have_attribute('data-mail-view', 'future')
    page.locator('#mailbox-back').click()
    expect(heading).to_have_text('聊天工具')
    page.keyboard.press('Escape')

    if page.viewport_size['width'] == 390:
        message = page.get_by_role('button', name='消息操作：v0.2 验收记录')
        message.click()
        dialog.get_by_role('button', name='查看详情').click()
        expect(parent).to_have_text('消息操作')
        dialog.get_by_role('button', name='编辑消息').click()
        expect(dialog.get_by_label('消息正文')).to_have_value('v0.2 验收记录')
        dialog.get_by_label('消息正文').fill('取消时不应提交')
        back.click()
        expect(dialog.locator('.chat-detail-text')).to_have_text('v0.2 验收记录')
        back.click()
        dialog.get_by_role('button', name='收藏快照', exact=True).click()
        expect(dialog).to_be_hidden()
        page.locator('#back-to-chats').click()
        page.locator('#home-search').click()
        dialog.get_by_label('关键词').fill('v0.2 验收记录')
        dialog.get_by_label('类型').select_option('favorite')
        dialog.locator('.chat-search-result').get_by_text('v0.2 验收记录').click()
        expect(parent).to_have_text('搜索手帐')
        back.click()
        expect(dialog.get_by_label('关键词')).to_have_value('v0.2 验收记录')
        expect(dialog.get_by_label('类型')).to_have_value('favorite')
        expect(dialog.locator('.chat-search-result')).to_have_count(1)
        page.keyboard.press('Escape')


def exercise_mail_routes(page, *, edit):
    page.reload()
    mailbox = page.locator('#mailbox')
    back = mailbox.locator('#mailbox-back')
    parent = mailbox.locator('#mailbox-parent')
    def view(name):
        expect(mailbox).to_be_visible()
        expect(mailbox).to_have_attribute('data-mail-view', name)
        fits(page, '#workspace')

    page.locator('#life-open-daily').click()
    view('daily')
    expect(mailbox.locator('.mail-organic-envelope')).to_be_visible()
    capture(page, 'daily')
    mailbox.get_by_role('button', name='更换格式').click()
    view('templates')
    mailbox.locator('.mail-template').filter(has_text='经典日记').click()
    view('preview')
    expect(parent).to_have_text('选择日记格式')
    capture(page, 'template')
    mailbox.get_by_role('button', name='复制为自定义').click()
    view('custom')
    expect(parent).to_have_text('格式预览')
    back.click()
    view('preview')
    back.click()
    back.click()
    view('daily')
    if edit:
        mailbox.get_by_role('button', name='拆开今天的信').click()
        view('edit')
        expect(mailbox.locator('.mail-paper-masthead .mail-paper-plant')).to_be_visible()
        field = mailbox.locator('.mail-paper textarea').first
        field.fill('这里是一段日记验收正文。')
        capture(page, 'diary')
        mailbox.get_by_role('button', name='今日底稿').click()
        view('draft')
        expect(parent).to_have_text('日记信纸')
        mailbox.locator('.mail-card').filter(has_text='v0.2 验收记录').last.get_by_role('button', name='查看来源', exact=True).click()
        view('source')
        expect(parent).to_have_text('日记底稿')
        mailbox.get_by_role('button', name='跳到原聊天').click()
        expect(page.locator('#messages')).to_contain_text('v0.2 验收记录')
        page.get_by_role('button', name='返回原始素材').click()
        view('source')
        back.click()
        view('draft')
        back.click()
        expect(field).to_have_value('这里是一段日记验收正文。')
        mailbox.get_by_role('button', name='从素材挑选').click()
        view('materials')
        expect(parent).to_have_text('日记信纸')
        back.click()
        expect(field).to_have_value('这里是一段日记验收正文。')
        mailbox.get_by_role('button', name='保存日记', exact=True).click()
        view('read-diary')
        expect(mailbox.locator('.mail-paper')).to_contain_text('这里是一段日记验收正文。')
        back.click()
        mailbox.get_by_role('button', name='查看今天的日记').click()
        view('read-diary')
        expect(mailbox.locator('.mail-paper')).to_contain_text('这里是一段日记验收正文。')
        back.click()
    back.click()
    page.locator('#open-inbox').click()
    view('inbox')
    expect(mailbox.locator('.mail-inbox-list')).to_be_visible()
    capture(page, 'inbox')
    mailbox.locator('.mail-envelope').first.click()
    view('letter')
    expect(parent).to_have_text('收件箱')
    capture(page, 'letter')
    mailbox.get_by_role('button', name='稍后再看', exact=True).click()
    expect(mailbox.get_by_role('button', name='移回来信')).to_be_visible()
    back.click()
    view('inbox')
    mailbox.locator('.mail-inbox-folders').get_by_role('button', name='稍后', exact=True).click()
    mailbox.locator('.mail-envelope').first.click()
    view('letter')
    mailbox.get_by_role('button', name='移回来信').click()
    expect(mailbox.get_by_role('button', name='稍后再看', exact=True)).to_be_visible()
    back.click()
    view('inbox')
    expect(mailbox.locator('.mail-inbox-folders').get_by_role('button', name='稍后', exact=True)).to_have_attribute('aria-pressed', 'true')
    mailbox.get_by_role('button', name='来信偏好').click()
    view('mail-settings')
    expect(parent).to_have_text('收件箱')
    back.click()
    mailbox.get_by_role('button', name='预约信件').click()
    view('scheduled')
    expect(parent).to_have_text('收件箱')
    back.click()
    back.click()
    if edit:
        page.locator('#open-history').click()
        fact = page.locator('.history-fact').filter(has_text='这里是一段日记验收正文。')
        fact.click()
        expect(page.locator('.history-detail-copy')).to_contain_text('这里是一段日记验收正文。')
        page.get_by_role('button', name='打开原始来源').click()
        view('read-diary')
        expect(parent).to_have_text('历史回顾')
        back.click()
        expect(page.locator('.history-detail-copy')).to_contain_text('这里是一段日记验收正文。')
        page.locator('.history-head').get_by_role('button', name='‹ 返回').click()
        expect(fact).to_be_visible()


if __name__ == '__main__':
    with TemporaryDirectory(prefix='this-life-v02-smoke-') as work, sync_playwright() as playwright:
        runner = subprocess.Popen(['node', '--input-type=module', '-e', START], cwd=ROOT,
                                  stdout=subprocess.PIPE, text=True, env={**os.environ, 'LIFE_THEME_SMOKE': work})
        try:
            origin = runner.stdout.readline().strip()
            assert origin.startswith('http://127.0.0.1:'), origin
            browser = playwright.chromium.launch(channel='chrome', headless=True)
            smoke(browser, origin)
            browser.close()
        finally:
            runner.terminate()
            runner.wait(timeout=5)
    print('v0.2 Web passed: 9 widths, no legacy art, preserved user media, chat, mail, Want, Future, History and motion.')
