"""Offline interaction and responsive smoke for the timer design, not the app."""
from base64 import b64decode
from io import BytesIO
from pathlib import Path
import wave

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DESIGN = (ROOT / 'docs/design/THIS_LIFE_timer_high_fidelity_01.html').as_uri()
SHOTS = ROOT / 'docs/design/timer-preview'
CASES = ('idle','countdown','work','pause','rest','over','finish','drawer','review')
KEY = 'this-life-timer-high-fidelity-01'


def btn(scope, label):
    return scope.get_by_role('button', name=label, exact=True)


def fit(page, name):
    result = page.evaluate('''() => {
      const nav = document.querySelector('#mobile'), dock = document.querySelector('#sticky');
      const rect = e => e?.getBoundingClientRect();
      const selectors = ['#main','#right','.timer-paper','.timer-actions','.audio-row',
        '.review-date','.drawer-grid','.modal-body','.modal','.sticky'];
      return [document.documentElement.scrollWidth - innerWidth,
        ...selectors.flatMap(s => [...document.querySelectorAll(s)].filter(e=>e.getClientRects().length)
          .map(e=>e.scrollWidth - e.clientWidth)),
        nav.offsetHeight && dock.offsetHeight ? rect(dock).bottom - rect(nav).top : 0];
    }''')
    assert max(result) <= 1, (name, result)


def save_shot(page, width, name):
    page.screenshot(path=SHOTS / f'{width}-{name}.png', animations='disabled')


def sample(page, name):
    btn(page, '原型评审').click()
    scope=page.get_by_role('dialog')
    scope.locator(f'.option[onclick="enterReview(\'{name}\')"]').click()
    expect(scope).to_have_count(0)


def run(browser, width, height):
    ctx = browser.new_context(viewport={'width':width,'height':height}, offline=True)
    page = ctx.new_page()
    page.set_default_timeout(3800)
    errors=[]; external=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:external.append(r.url) if r.url.startswith(('http:','https:')) else None)
    page.goto(DESIGN)
    page.clock.install()
    main=page.locator('#main')
    dlg=page.get_by_role('dialog')
    nav=page.locator('#mobile' if width<=680 else '#side .nav')
    fit(page,(width,'fresh'))
    if width in (390,1440): save_shot(page,width,'idle')
    for name in CASES:
        sample(page,name)
        expect(main.locator('.sample-banner')).to_be_visible()
        fit(page,(width,name))
        if (width,name) in ((1440,'rest'),(390,'rest'),(390,'review'),(390,'finish'),(390,'drawer')): save_shot(page,width,name)
        if name=='review':
            btn(main,'补录').click();fit(page,(width,'supplement'))
            if width==390: save_shot(page,width,'supplement')
            page.keyboard.press('Escape');expect(dlg).to_have_count(0)
        if name=='drawer':
            btn(main,'抽屉计时偏好').first.click();expect(dlg).to_contain_text('跟随全局');fit(page,(width,'defaults'))
            btn(dlg,'关闭').click();btn(main,'全部抽屉').click();expect(main.locator('.drawer-grid .drawer-card')).to_have_count(4)
    assert page.evaluate(f'localStorage.getItem("{KEY}")') is None
    btn(main,'退出示例').click()

    # A countdown can end itself; its confirmed invested interval is retained.
    btn(main,'倒计时').click();fit(page,(width,'inline countdown'))
    page.locator('#inline-m').fill('0');page.locator('#inline-s').fill('7')
    page.locator('.end-rule select').select_option('stop')
    btn(main,'开始').click();page.clock.fast_forward(8_000)
    expect(main.get_by_role('region',name='收工回执')).to_contain_text('7秒')
    btn(main,'关闭收工卡片').click()
    btn(main,'正计时').click()
    main.locator('#activity').fill('回归测试的活动')
    btn(main,'归属抽屉').click();btn(dlg,'视频创作').click()
    btn(main,'开始').click();page.clock.fast_forward(12_000)
    btn(main,'暂停').click();previous=main.locator('#live-total').inner_text()
    page.clock.fast_forward(9000);expect(main.locator('#live-total')).to_have_text(previous)
    btn(main,'切换').click();page.locator('#switch-name').fill('临时接电话');btn(dlg,'切换并开始').click()
    expect(main.get_by_role('heading',name='之前在做')).to_be_visible()
    btn(nav,'回顾').click();expect(page.locator('#sticky')).to_contain_text('临时接电话');fit(page,(width,'docked'))
    btn(nav,'此刻').click();btn(main.locator('.suspended-row').first,'继续').click()
    expect(main.locator('.activity-name')).to_contain_text('回归测试的活动')
    page.clock.fast_forward(3000);btn(main.locator('.timer-actions'),'收工').click()
    receipt=main.get_by_role('region',name='收工回执')
    expect(receipt).to_contain_text('回归测试的活动')
    btn(receipt,'记一句').click();page.locator('#record-note').fill('已对齐计时刻度。');btn(dlg,'保存').click()
    btn(receipt,'留下断点').click();page.locator('#cp-note').fill('下次检查休息样式。');btn(dlg,'保存').click()
    btn(receipt,'留个快照').click();btn(dlg,'保存图片').click();expect(dlg.get_by_role('status')).to_have_text('先选择图片')
    png=b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lZsAAAAASUVORK5CYII=')
    page.locator('#snap-file').set_input_files({'name':'snapshot.png','mimeType':'image/png','buffer':png});btn(dlg,'保存图片').click();expect(dlg).to_have_count(0)
    btn(receipt,'修正').click();expect(dlg.locator('.seg-field')).to_have_count(2);page.keyboard.press('Escape')
    btn(nav,'回顾').click();expect(main).to_contain_text('下次检查休息样式。');expect(main.get_by_alt_text('工作快照')).to_be_visible()
    btn(main,'补录').click();page.locator('#rec-mode').select_option('estimate');page.locator('#rec-name').fill('估时测试');page.locator('#rec-minutes').fill('18');btn(dlg,'保存').click();expect(main.locator('.estimate')).to_contain_text('18分钟')
    btn(main,'修改：估时测试').click();page.once('dialog',lambda d:d.accept());btn(dlg,'删除记录').click();expect(main.locator('.estimate')).to_have_count(0)
    btn(main,'撤销').click();expect(main.locator('.estimate')).to_contain_text('18分钟')

    btn(nav,'此刻').click();btn(main,'节奏').click();dlg.get_by_role('button',name='自定义节奏',exact=False).click()
    page.locator('#custom-work').fill('0.1');page.locator('#custom-rest').fill('0.2');page.locator('#custom-kind').select_option('strict');btn(dlg,'使用').click()
    btn(main,'开始').click();page.clock.fast_forward(7000);expect(main.locator('#phase-label')).to_have_text('休息中')
    previous=main.locator('#live-total').inner_text();page.clock.fast_forward(2000);expect(main.locator('#live-total')).to_have_text(previous)
    btn(main,'下一段').click();expect(main.locator('#phase-label')).to_contain_text('正在投入')
    btn(main,'更多操作').click();btn(main,'独立提醒').click();page.locator('#reminder-name').fill('取样品');page.locator('#reminder-min').fill('0.1');btn(dlg,'开始提醒').click()
    if width<=680: expect(main.locator('.mobile-reminder')).to_contain_text('取样品')
    page.clock.fast_forward(6500);expect(page.locator('#reminders')).to_contain_text('已到点')
    main.get_by_role('button',name='音乐与提示',exact=False).click();fit(page,(width,'sound settings'))
    dlg.get_by_role('button',name='本地音乐',exact=False).click();expect(dlg).to_have_count(1)
    bio=BytesIO()
    with wave.open(bio,'wb') as wav:
        wav.setnchannels(1);wav.setsampwidth(1);wav.setframerate(8000);wav.writeframes(b'\x80'*8000)
    page.locator('#local-file').set_input_files({'name':'Demo tone.wav','mimeType':'audio/wav','buffer':bio.getvalue()})
    btn(dlg,'使用').click();expect(dlg).to_contain_text('1 首')
    dlg.locator('summary').click();expect(dlg).to_contain_text('导入休息音乐');fit(page,(width,'phase sound'))
    if width==390: save_shot(page,width,'sound')
    page.keyboard.press('Escape')
    saved=page.evaluate(f'localStorage.getItem("{KEY}")')
    sample(page,'finish');btn(main.get_by_role('region',name='收工回执'),'继续刚才的活动').click();btn(main,'退出示例').click()
    assert saved==page.evaluate(f'localStorage.getItem("{KEY}")')
    assert not errors, errors
    assert not external, external
    print(f'{width} × {height}: 9 review states + timer, switch, dock, receipt, log edit, reminder, sound OK',flush=True)
    ctx.close()


if __name__=='__main__':
    SHOTS.mkdir(exist_ok=True)
    with sync_playwright() as p:
        browser=p.chromium.launch(channel='chrome',headless=True)
        for size in ((320,740),(390,844),(768,1024),(1440,950)):
            run(browser,*size)
