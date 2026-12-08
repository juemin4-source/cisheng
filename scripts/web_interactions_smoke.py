"""Regression checks for the responsive Web layout and scroll behavior (isolated notebook)."""
import os
import subprocess
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright
from web_v02_smoke import ROOT, START, capture, fits

TABS = {'梦想': 'dream', '目标': 'goals', '习惯': 'habits'}


def command(page, origin, op, **fields):
    response = page.request.post(origin + '/ui/v2/command', headers={'Origin': origin},
                                 data={'op': op, **fields})
    assert response.ok, response.text()
    return response.json()['entityId']


def want(page):
    page.locator('#navigation [data-page=drawers]').click()
    expect(page.locator('#want-do .want-top h2')).to_have_text('想做')


def select(page, name):
    page.locator('#want-do .want-tabs').get_by_role('button', name=name, exact=True).click()


def layout(page):
    want(page)
    grid = page.locator('.want-home-grid')
    expect(grid).to_have_attribute('data-layout', 'full')
    if page.viewport_size['width'] >= 1150:
        assert grid.evaluate("el => getComputedStyle(el).gridTemplateColumns.split(' ').length") == 2
    for name, role in TABS.items():
        select(page, name)
        expect(grid).to_have_attribute('data-layout', 'filter')
        expect(grid.locator(f':scope > [data-home-role={role}]')).to_have_count(1)
        sizing = grid.evaluate('''el => {
          const child = el.firstElementChild.getBoundingClientRect(), rect = el.getBoundingClientRect();
          return [child.left - rect.left, rect.width - child.width, getComputedStyle(el).gridTemplateColumns];
        }''')
        assert abs(sizing[0]) <= 1 and abs(sizing[1]) <= 1 and len(sizing[2].split()) == 1, (name, sizing)
        fits(page, '#workspace')
    select(page, '梦想')


def y(page, selector='#workspace'):
    return page.locator(selector).evaluate('el => el.scrollTop')


def assert_y(page, expected, selector='#workspace'):
    # Verify after the same render/decoration cycle the user sees.
    page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    assert abs(y(page, selector) - expected) <= 1, (selector, expected, y(page, selector))


def center(page, item):
    item.evaluate("el => el.scrollIntoView({block:'center',behavior:'instant'})")
    top = y(page)
    assert top > 100
    return top


def navigation(page):
    heading = page.locator('#want-do .want-top h2')
    back = page.locator('#want-do .want-top button').first
    tile = page.locator('.want-dream-tile').get_by_text('验收梦想 25', exact=True)
    top = center(page, tile)
    tile.click()
    expect(heading).to_have_text('梦想')
    assert_y(page, 0)
    back.click()
    expect(heading).to_have_text('想做')
    expect(page.locator('#want-do .want-chip.current')).to_have_text('梦想')
    assert_y(page, top)
    page.locator('#navigation [data-page=home]').click()
    want(page)
    expect(page.locator('#want-do .want-chip.current')).to_have_text('梦想')
    assert_y(page, top)

    page.locator('#want-do .want-section-head').get_by_role('button', name='全部').click()
    expect(heading).to_have_text('梦想与目标')
    target = page.locator('#want-do .want-open').filter(has_text='验收梦想 25')
    second_top = center(page, target)
    target.click()
    expect(heading).to_have_text('梦想')
    assert_y(page, 0)
    back.click()
    expect(heading).to_have_text('梦想与目标')
    assert_y(page, second_top)
    back.click()
    expect(page.locator('#want-do .want-chip.current')).to_have_text('梦想')


def elasticity(page):
    workspace = page.locator('#workspace')
    workspace.hover(position={'x': 30, 'y': 180})
    offset = "parseFloat(document.querySelector('#want-do').style.getPropertyValue('--life-edge-offset')) || 0"
    workspace.evaluate('el => el.scrollTop = 300')
    page.mouse.wheel(0, -120)
    page.wait_for_function("() => document.querySelector('#workspace').scrollTop < 300")
    assert page.evaluate(offset) == 0
    for top, delta, direction in [(0, -175, '>'), (10**6, 175, '<')]:
        workspace.evaluate('(el,top) => el.scrollTop = top', top)
        real = y(page)
        page.mouse.wheel(0, delta)
        page.wait_for_function(f'() => ({offset}) {direction} 2' if top == 0 else f'() => ({offset}) {direction} -2')
        assert abs(page.evaluate(offset)) <= 22
        page.wait_for_function(f'() => ({offset}) === 0')
        assert_y(page, real)

    workspace.evaluate('el => el.scrollTop = 0')
    page.emulate_media(reduced_motion='reduce')
    page.mouse.wheel(0, -200)
    page.wait_for_timeout(100)
    assert page.evaluate(offset) == 0
    page.emulate_media(reduced_motion='no-preference')


def touch_elasticity(page):
    workspace = page.locator('#workspace')
    workspace.evaluate('el => el.scrollTop = 0')
    cdp = page.context.new_cdp_session(page)
    rect = workspace.bounding_box()
    x, start = round(rect['x'] + rect['width'] / 2), round(rect['y'] + 180)

    def dispatch(kind, y=None):
        cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if y is None else [{'x': x, 'y': y}]})

    dispatch('touchStart', start)
    for distance in (16, 35, 65, 115):
        dispatch('touchMove', start + distance)
    offset = "parseFloat(document.querySelector('#want-do').style.getPropertyValue('--life-edge-offset')) || 0"
    page.wait_for_function(f'() => ({offset}) > 2')
    dispatch('touchEnd')
    page.wait_for_function(f'() => ({offset}) === 0')
    assert_y(page, 0)
    cdp.detach()


def latest(page):
    return page.locator('#transcript').evaluate('el => el.scrollHeight - el.clientHeight - el.scrollTop')


def chat(page, origin, old_id):
    room = page.locator('#room-list [data-room=life]')
    page.locator('#navigation [data-page=home]').click()
    room.wait_for()
    page.wait_for_function("() => document.querySelector('#chat').classList.contains('chat-modern')")
    # Take the measurement at the first animation frame when the conversation can paint.
    first = room.evaluate('''el => new Promise(resolve => {
      el.click();
      requestAnimationFrame(() => {
        const t = document.getElementById('transcript');
        resolve([t.clientHeight, t.scrollHeight - t.clientHeight - t.scrollTop]);
      });
    })''')
    assert first[0] > 0 and abs(first[1]) <= 1, first
    transcript = page.locator('#transcript')
    transcript.evaluate('el => el.scrollTop = 210')
    assert_y(page, 210, '#transcript')
    new_id = command(page, origin, 'send_message', roomId='life', text='测试另一端写入，不能抢旧消息位置')
    page.locator(f'#note-{new_id}').wait_for(state='attached')
    assert_y(page, 210, '#transcript')
    transcript.evaluate('el => el.scrollTop = el.scrollHeight')
    assert latest(page) <= 1
    new_id = command(page, origin, 'send_message', roomId='life', text='测试位于底部时跟随新消息')
    page.locator(f'#note-{new_id}').wait_for(state='attached')
    assert latest(page) <= 1

    page.locator('#back-to-chats').click()
    page.locator('#home-search').click()
    dialog = page.locator('#chat-dialog')
    dialog.locator('input[type=search]').fill('旧消息定位验收')
    dialog.locator('.chat-search-result').get_by_text('旧消息定位验收').click()
    old = page.locator(f'#note-{old_id}')
    expect(old).to_be_focused()
    assert old.evaluate('''row => {
      const a = row.getBoundingClientRect(), b = document.querySelector('#transcript').getBoundingClientRect();
      return a.top >= b.top - 1 && a.bottom <= b.bottom + 1;
    }''') and latest(page) > 200
    page.locator('#back-to-chats').click()
    expect(dialog).to_be_visible()
    dialog.press('Escape')
    expect(dialog).to_be_hidden()
    room.click()
    assert latest(page) <= 1


def chat_attachments(page, origin):
    page.goto(origin)
    page.locator('#room-list [data-room=life]').click()
    tools = page.locator('#chat-tool-button')
    panel = page.locator('#chat-dialog')
    tools.click(); panel.get_by_role('button',name='自定义').click()
    panel.get_by_label('文件', exact=True).check()
    panel.get_by_role('button',name='保存快捷工具').click()
    expect(panel).to_be_hidden()
    page.locator('#chat-shortcuts').get_by_role('button',name='文件').click()
    files=panel.locator('input[type=file]')
    assert files.evaluate('(el) => el.multiple')
    files.set_input_files([{'name':f'upload-{i:03}.txt','mimeType':'text/plain','buffer':f'fixture {i}'.encode()} for i in range(100)])
    panel.get_by_role('button',name='发送文件',exact=True).click()
    expect(panel).to_be_hidden(timeout=45000)
    notes=page.request.get(origin+'/ui/v2/notebook').json()['notes']
    assert len([n for n in notes if n['kind']=='file' and n['text'].startswith('upload-')])==100
    print('Web customized shortcut and 100-file batch passed.',flush=True)


def smoke(browser, origin):
    for width in (390, 860, 1149, 1150, 1440):
        with browser.new_context(viewport={'width': width, 'height': 800}, has_touch=width==390) as context:
            page=context.new_page()
            page.set_default_timeout(6000)
            errors=[]
            page.on('pageerror', lambda error: errors.append(str(error)))
            assert page.goto(origin).ok
            layout(page)
            if width in (390, 1440):
                capture(page,'want-dream-empty')
            assert not errors, errors
            print(f'Empty category layout: {width}px', flush=True)

    with browser.new_context() as context:
        page=context.new_page()
        for i in range(32):
            command(page, origin, 'save_want_dream', title=f'验收梦想 {i:02}')
        command(page, origin, 'save_want_item', title='验收目标', itemKind='goal')
        command(page, origin, 'save_want_habit', title='验收习惯', mode='check', period='day', target=1)
        for i in range(38):
            note = command(page, origin, 'send_message', roomId='life', text='旧消息定位验收' if i==3 else f'滚动验收消息 {i:02}')
            if i==3:
                old_id=note

    for width in (390, 1440):
        with browser.new_context(viewport={'width': width, 'height': 800}, has_touch=width==390) as context:
            page=context.new_page()
            page.set_default_timeout(6000)
            errors=[]
            page.on('pageerror', lambda error: errors.append(str(error)))
            assert page.goto(origin).ok
            layout(page)
            capture(page, 'want-dream-list')
            navigation(page)
            elasticity(page)
            if width == 390:
                touch_elasticity(page)
            chat(page, origin, old_id)
            assert not errors, errors
            print(f'Scroll restore, elastic edges, and chat anchor: {width}px', flush=True)


if __name__ == '__main__':
    with TemporaryDirectory(prefix='this-life-interactions-') as directory, sync_playwright() as playwright:
        runner = subprocess.Popen(['node', '--input-type=module', '-e', START], cwd=ROOT,
                                  stdout=subprocess.PIPE, text=True, env={**os.environ, 'LIFE_THEME_SMOKE': directory})
        try:
            origin = runner.stdout.readline().strip()
            assert origin.startswith('http://127.0.0.1:'), origin
            browser = playwright.chromium.launch(channel='chrome', headless=True)
            smoke(browser, origin)
            with browser.new_context(viewport={'width':1440,'height':850}) as context:
                chat_attachments(context.new_page(), origin)
        finally:
            runner.terminate()
            runner.wait(timeout=5)
