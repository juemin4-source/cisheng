"""Build and exercise the single-file prototype without the server or real data."""
import argparse
import os
import re
from pathlib import Path
import subprocess
import tempfile

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def check_chat_routes(page):
    dialog, mail = page.locator('#chat-dialog'), page.locator('#mailbox')
    parent = dialog.locator('#chat-dialog-parent')
    heading = dialog.locator('#chat-dialog-title')
    back = dialog.locator('.chat-dialog-back')
    mail_back = mail.locator('#mailbox-back')
    mail_parent = mail.locator('#mailbox-parent')
    life = page.locator('[data-room=life]')

    page.locator('#header-add').click()
    dialog.get_by_role('button', name='全局设置').click()
    expect(parent).to_have_text('聊天管理')
    dialog.get_by_role('button', name='我的收藏').click()
    dialog.get_by_label('搜索收藏').fill('空白')
    dialog.get_by_role('button', name=re.compile('把窗边的一小块空白')).click()
    expect(heading).to_have_text('收藏快照')
    back.click()
    expect(dialog.get_by_label('搜索收藏')).to_have_value('空白')
    back.click()
    dialog.get_by_role('button', name='日记素材权限').click()
    expect(mail).to_have_attribute('data-mail-view', 'daily-settings')
    expect(mail_parent).to_have_text('聊天全局设置')
    mail_back.click()
    expect(heading).to_have_text('聊天全局设置')
    page.keyboard.press('Escape')

    page.locator('#home-search').click()
    dialog.get_by_label('关键词').fill('桂花')
    dialog.locator('.chat-search-result').filter(has_text='闻到桂花').click()
    expect(page.locator('#messages')).to_contain_text('闻到桂花')
    page.locator('#chat-search-return').click()
    expect(dialog.get_by_label('关键词')).to_have_value('桂花')
    page.keyboard.press('Escape')
    life.click()
    page.locator('#chat-settings-button').click()
    dialog.get_by_role('button', name='名称、头像与背景').click()
    expect(parent).to_have_text('生活')
    expect(dialog.locator('.chat-avatar-options')).not_to_contain_text('null')
    dialog.get_by_role('button', name='行为与授权').click()
    expect(parent).to_have_text('生活')
    back.click()
    expect(heading).to_have_text('生活')
    page.keyboard.press('Escape')
    page.get_by_role('button', name=re.compile('消息操作：今天下楼买咖啡')).click()
    dialog.get_by_role('button', name='查看详情').click()
    expect(parent).to_have_text('消息操作')
    dialog.get_by_role('button', name='编辑消息').click()
    dialog.get_by_label('消息正文').fill('不保存的试写')
    back.click()
    expect(dialog.locator('.chat-detail-text')).to_contain_text('闻到桂花')
    page.keyboard.press('Escape')
    page.locator('#back-to-chats').click()

    page.locator('#life-open-daily').click()
    expect(mail.locator('.mail-organic-envelope .art-organic')).to_be_visible()
    mail.get_by_role('button', name='更换格式').click()
    mail.locator('.mail-template').filter(has_text='经典日记').click()
    expect(mail_parent).to_have_text('选择日记格式')
    mail.get_by_role('button', name='复制为自定义').click()
    expect(mail_parent).to_have_text('格式预览')
    mail_back.click()
    mail_back.click()
    mail_back.click()
    mail.get_by_role('button', name='拆开今天的信').click()
    expect(mail.locator('.mail-paper-plant')).to_be_visible()
    draft_button = mail.get_by_role('button', name='今日底稿')
    assert draft_button.evaluate('btn => btn.getBoundingClientRect().top >= document.querySelector(".mailbox-heading").getBoundingClientRect().bottom - 1'), 'diary entry action clipped under the heading'
    text = mail.get_by_label('今天发生了什么？ · 文字', exact=True)
    text.fill('日记验收：今天闻到了桂花。')
    mail.get_by_role('button', name='今日底稿').click()
    expect(mail_parent).to_have_text('日记信纸')
    mail.locator('.mail-card').filter(has_text='闻到桂花').last.get_by_role('button', name='查看来源', exact=True).click()
    expect(mail_parent).to_have_text('日记底稿')
    mail.get_by_role('button', name='跳到原聊天').click()
    page.get_by_role('button', name='返回原始素材').click()
    expect(mail).to_have_attribute('data-mail-view', 'source')
    mail_back.click()
    mail_back.click()
    expect(text).to_have_value('日记验收：今天闻到了桂花。')
    mail.get_by_role('button', name='从素材挑选').click()
    expect(mail).to_have_attribute('data-mail-view', 'materials')
    mail_back.click()
    mail.get_by_role('button', name='保存日记', exact=True).click()
    expect(mail).to_have_attribute('data-mail-view', 'read-diary')
    expect(mail.locator('.mail-paper')).to_contain_text('日记验收：今天闻到了桂花。')
    mail_back.click()
    mail_back.click()

    page.locator('#open-inbox').click()
    mail.get_by_role('button', name=re.compile('给走慢一点的今天')).click()
    expect(mail_parent).to_have_text('收件箱')
    expect(mail.locator('.mail-letter')).to_contain_text('今天不必把每件事都做完。')
    mail.get_by_role('button', name='收藏这封信').click()
    expect(mail.get_by_role('button', name='取消收藏', exact=True)).to_be_visible()
    mail.get_by_role('button', name='稍后再看', exact=True).click()
    expect(mail.get_by_role('button', name='移回来信', exact=True)).to_be_visible()
    mail_back.click()
    folders = mail.locator('.mail-inbox-folders')
    folders.get_by_role('button', name='稍后', exact=True).click()
    expect(mail.locator('.mail-inbox-list')).to_contain_text('给走慢一点的今天')
    mail.get_by_role('button', name=re.compile('给走慢一点的今天')).click()
    mail_back.click()
    expect(folders.get_by_role('button', name='稍后', exact=True)).to_have_attribute('aria-pressed', 'true')
    mail.get_by_role('button', name='预约信件').click()
    expect(mail).to_contain_text('七天后，给自己')
    mail_back.click()
    mail.get_by_role('button', name='来信偏好').click()
    expect(mail_parent).to_have_text('收件箱')
    mail_back.click()
    mail_back.click()

    page.locator('#open-history').click()
    fact = page.locator('.history-fact').filter(has_text='日记验收：今天闻到了桂花。')
    fact.click()
    expect(page.locator('.history-detail-copy')).to_contain_text('日记验收：今天闻到了桂花。')
    page.get_by_role('button', name='打开原始来源').click()
    expect(mail_parent).to_have_text('历史回顾')
    mail_back.click()
    expect(page.locator('.history-detail-copy')).to_contain_text('日记验收：今天闻到了桂花。')
    for _ in range(2):
        page.locator('.history-head').get_by_role('button', name='‹ 返回').click()


def smoke(artifact, theme='life-v02'):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel='chrome', headless=True)
        url = artifact.as_uri()
        for width in ((320, 390, 860, 1440) if theme == 'life-v02' else (390,)):
            context = browser.new_context(offline=True, viewport={'width': width, 'height': 900},
                                          is_mobile=width <= 390, has_touch=width <= 390)
            page = context.new_page()
            page.set_default_timeout(7000)
            requests, failures = [], []
            page.on('request', lambda request: requests.append(request.url))
            page.on('pageerror', lambda error: failures.append(str(error)))
            page.on('console', lambda event: failures.append(event.text) if event.type == 'error' else None)
            home = page.locator('[data-page=home]')
            life = page.locator('[data-room=life]')
            messages = page.locator('#messages')
            mail = page.locator('#mailbox')
            page.goto(url)
            expect(page.locator('#connection')).to_have_text('演示中 · 不保存')
            expect(page.locator('html')).to_have_attribute('data-theme', theme)
            expect(page.locator('#login-screen')).to_be_hidden()
            expect(page.locator('#connect-phone')).to_be_hidden()
            expect(page.locator('#navigation button[data-page]')).to_have_count(3)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'home overflow at {width}px'
            page.locator('#open-history').click()
            archive = page.locator('#history-workbench')
            expect(archive.locator('.history-head')).to_be_visible()
            archive.get_by_role('button', name='‹ 返回').click()
            if theme == 'life-v02':
                check_chat_routes(page)
            else:
                page.locator('[data-room=daily]').click()
                expect(mail).to_be_visible()
                mail.locator('#mailbox-back').click()
            page.locator('[data-page=drawers]').click()
            expect(page.locator('#want-do').get_by_role('heading', name='想做', exact=True)).to_be_visible()
            page.locator('[data-page=remaining]').click()
            expect(page.locator('#future-module').get_by_role('heading', name='未来', exact=True)).to_be_visible()
            home.click()
            life.click()
            photo = messages.get_by_role('img', name='信纸与铃兰 · 示例图片', exact=True)
            expect(photo).to_have_attribute('src', re.compile(r'^data:'))
            expect(photo).to_be_visible()
            assert photo.evaluate('image => image.complete && image.naturalWidth > 0'), 'embedded sample image failed'
            sample = f'只存在内存的验收记录 {width}'
            page.locator('#message').fill(sample)
            page.locator('#send').click()
            expect(messages).to_contain_text(sample)
            page.reload()
            life.click()
            expect(messages).not_to_contain_text(sample)
            assert page.evaluate('localStorage.length === 0 && sessionStorage.length === 0')
            assert not context.cookies()
            assert all(request.split('#')[0] == url or request.startswith(('data:', 'blob:')) for request in requests), requests
            assert not failures, failures
            context.close()
        browser.close()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--artifact', type=Path, help='Test an existing v0.2 review file instead of rebuilding')
    parser.add_argument('--esbuild', default=os.environ.get('ESBUILD') or 'esbuild')
    options = parser.parse_args()
    if options.artifact:
        smoke(options.artifact.resolve())
    else:
        with tempfile.TemporaryDirectory(prefix='this-life-static-smoke-') as work:
            for theme in ('life-v02', 'pixel'):
                artifact = Path(work) / f'{theme}.html'
                subprocess.run(['node', 'scripts/static-life/build.mjs', options.esbuild, str(artifact), theme], cwd=ROOT, check=True)
                smoke(artifact, theme)
    print('Static Web smoke passed: 320 / 390 / 860 / 1440px, deep chat and mail routes, no network or persistence.')


if __name__ == '__main__':
    main()
