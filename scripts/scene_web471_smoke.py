"""Real private Web form smoke (Playwright + Chrome). No device, account or real notebook."""
from pathlib import Path
import os
import re
import sys
import time
from datetime import datetime, timedelta
from queue import Queue
from threading import Thread
import subprocess
import tempfile
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
def start_private(tmp):
    cli = ['node', 'desktop/server.mjs', '--private', '--no-open']
    if os.name == 'nt':
        args = ['conhost.exe', '--headless', '--width', '160', '--height', '40',
                'cmd.exe', '/d', '/c', 'Start-THIS-LIFE.cmd', '--private', '--no-open']
    elif sys.platform == 'darwin':
        args = ['script', '-q', '/dev/null', *cli]
    else:
        args = ['script', '-qec', 'exec ' + ' '.join(cli), '/dev/null']
    env = {k: v for k, v in os.environ.items() if not k.startswith('LIFE_WEB_')}
    proc = subprocess.Popen(args, cwd=ROOT, env={**env, 'LIFE_WEB_DIRECTORY': tmp, 'LIFE_WEB_CONTROLLER_PORT': '0'},
                            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    origin = Queue(1)

    def read_console():
        output = b''
        while chunk := proc.stdout.read1(4096):
            if output is not None:
                output += chunk
                match = re.search(rb'http://127\.0\.0\.1:\d+\r?\n', output)
                if match:
                    origin.put(match[0].decode().strip())
                    output = None

    Thread(target=read_console, daemon=True).start()
    return proc, origin


def main():
    with tempfile.TemporaryDirectory(prefix='scene471-web-smoke-') as tmp, sync_playwright() as pw:
        proc, origin = start_private(tmp)

        def command(line):
            proc.stdin.write(line.encode('ascii') + (b'\r' if os.name == 'nt' else b'\n'))
            proc.stdin.flush()

        try:
            url = origin.get(timeout=12)
            browser = pw.chromium.launch(channel='chrome', headless=True)
            page = browser.new_page(viewport={'width': 1240, 'height': 880})
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(url)
            dlg = page.locator('#scene-dialog')

            def unlock(trigger):
                page.locator(trigger).click()
                dlg.get_by_role('button', name='申请本机控制台批准').click()
                ref = dlg.locator('code').inner_text()
                assert re.fullmatch(r'approve [SM]-[0-9A-F]{12}', ref)
                # Only the inherited OS terminal can approve. No browser secret injection.
                command(ref)
                enter = dlg.get_by_role('button', name='已在控制台批准，进入')
                deadline = time.monotonic() + 6
                while not dlg.get_by_label('搜索场景').is_visible():
                    assert time.monotonic() < deadline, 'console approval was not accepted'
                    enter.click()
                    if enter.is_visible():
                        page.wait_for_timeout(50)

            def search(value):
                dlg.get_by_label('搜索场景').fill(value)
                dlg.get_by_role('button', name='搜索', exact=True).click()

            unlock('#scene-open')
            search('LS-034')
            dlg.locator('.scene-grid button').first.click()
            dlg.get_by_label('本次名称').fill('Web 验收体重')
            dlg.get_by_role('spinbutton').fill('14')
            dlg.get_by_role('button', name='保存场景').click()
            dlg.get_by_role('button', name='新增测量', exact=True).click()
            dlg.get_by_label('本次测量值').fill('65.25')
            dlg.get_by_role('button', name='确认新增测量').click()
            expect(dlg.locator('article').filter(has_text='65.25 kg')).to_be_visible()
            page.reload()
            unlock('#scene-open')
            dlg.get_by_role('button', name='Web 验收体重').click()
            expect(dlg.locator('article').filter(has_text='65.25 kg')).to_be_visible()
            dlg.get_by_role('button', name='关闭并锁定').click()
            # A new catalog scene, including editing its structured list of times.
            unlock('#scene-open')
            times = dlg.locator('input[type=time]')
            for scene in ('LS-030', 'LS-239', 'LS-032', 'LS-242'):
                search(scene)
                dlg.locator('.scene-grid button').filter(has_text=scene).first.click()
                expect(times).to_have_count(1)
                expect(times.first).to_have_value('')
                assert times.first.evaluate('t => t.validity.valueMissing && !t.form.checkValidity()'), scene
                times.first.fill('11:17')
                dlg.get_by_role('button', name='＋ 添加一项').click()
                expect(times).to_have_count(2)
                expect(times.first).to_have_value('11:17')
                expect(times.last).to_have_value('')
                assert times.last.evaluate('t => t.validity.valueMissing && !t.form.checkValidity()'), scene
                dlg.get_by_role('button', name='‹ 返回目录').click()
            search('LS-001')
            dlg.locator('.scene-grid button').first.click()
            expect(times.first).to_have_value('08:00')  # breakfast's explicit business default
            dlg.get_by_label('本次名称').fill('工作日早餐')
            dlg.locator('input[type=time]').first.fill('07:35')
            dlg.get_by_role('button', name='＋ 添加一项').click()
            expect(times.last).to_have_value('')  # adding a slot must not clone the initial time
            dlg.locator('input[type=time]').last.fill('08:20')
            dlg.get_by_role('button', name='保存场景').click()
            expect(dlg.get_by_text('周 1,2,3,4,5,6,7 · 07:35,08:20')).to_be_visible()
            dlg.get_by_role('button', name='修改时段', exact=False).click()
            dlg.locator('input[type=time]').first.fill('07:45')
            dlg.get_by_role('button', name='确认修改时段', exact=False).click()
            expect(dlg.get_by_text('周 1,2,3,4,5,6,7 · 07:45,08:20', exact=True)).to_be_visible()
            page.reload()
            unlock('#scene-open')
            dlg.get_by_role('button', name='工作日早餐').click()
            expect(dlg.get_by_text('周 1,2,3,4,5,6,7 · 07:45,08:20', exact=True)).to_be_visible()
            expect(dlg.locator('article').filter(has_text='07:45').last).to_be_visible()
            dlg.get_by_role('button', name='关闭并锁定').click()
            # Select two real, business-eligible sources using the rendered checkboxes.
            unlock('#scene-open')
            tomorrow = (datetime.now() + timedelta(days=1)).strftime('%Y-%m-%dT%H:00')
            for scene, title in [('LS-072', '周例会'), ('LS-073', '接家人')]:
                search(scene)
                dlg.locator('.scene-grid button').first.click()
                dlg.get_by_label('本次名称').fill(title)
                dlg.locator('input[type=datetime-local]').first.fill(tomorrow)
                dlg.get_by_role('button', name='保存场景').click()
                dlg.get_by_role('button', name='‹ 返回目录').click()
            search('LS-143')
            dlg.locator('.scene-grid button').first.click()
            dlg.get_by_label('本次名称').fill('两项来源周报')
            dlg.get_by_label('观察方向').select_option('future')
            dlg.get_by_role('button', name='保存场景').click()
            dlg.get_by_role('button', name='选择授权来源', exact=True).click()
            for title in ['周例会', '接家人']:
                dlg.get_by_role('checkbox', name=title, exact=True).check()
            dlg.get_by_role('button', name='确认选择授权来源').click()
            expect(dlg.get_by_text('2 个授权来源', exact=False)).to_be_visible()
            dlg.get_by_role('button', name='保存本期简报', exact=True).click()
            dlg.get_by_role('button', name='确认保存本期简报').click()
            expect(dlg.locator('article').filter(has_text='保存的简报')).to_contain_text('周例会')
            page.reload()
            unlock('#scene-open')
            dlg.get_by_role('button', name='两项来源周报').click()
            expect(dlg.locator('article').filter(has_text='保存的简报')).to_contain_text('接家人')
            dlg.get_by_role('button', name='选择授权来源', exact=True).click()
            for title in ['周例会', '接家人']:
                expect(dlg.get_by_role('checkbox', name=title, exact=True)).to_be_checked()
            dlg.get_by_role('button', name='关闭并锁定').click()
            # The reviewed LS-095 catalog entry has an engine follow-up form, not the classic refund fields.
            unlock('#scene-open')
            search('LS-095')
            dlg.locator('.scene-grid button').first.click()
            dlg.get_by_label('本次名称').fill('新路由退款')
            dlg.get_by_label('具体在等什么？').fill('退运费')
            dlg.get_by_label('已知总额或总量', exact=False).fill('32.16')
            dlg.get_by_role('button', name='保存场景').click()
            dlg.get_by_role('button', name='确认一部分到账', exact=True).click()
            dlg.get_by_label('本次实际数量', exact=False).fill('3.20')
            dlg.get_by_role('button', name='确认确认一部分到账', exact=True).click()
            expect(dlg.get_by_text('3.2 / 32.16 CNY', exact=False)).to_be_visible()
            page.reload()
            unlock('#scene-open')
            dlg.get_by_role('button', name='新路由退款').click()
            expect(dlg.get_by_text('3.2 / 32.16 CNY', exact=False)).to_be_visible()
            dlg.get_by_role('button', name='关闭并锁定').click()
            unlock('#scene-maintain')
            search('LS-429')
            dlg.locator('.scene-grid button').first.click()
            dlg.get_by_role('button', name='保存维护安排').click()
            expect(dlg.get_by_text('系统通知权限未经核实', exact=False).first).to_be_visible()
            assert dlg.get_by_role('button', name='保存场景').count() == 0
            assert not errors, errors
            browser.close()
            print('PASS: private launcher + console approval, form save/action, LS-143 multi-select, reviewed LS-095 partial receipt, reopened history, separate maintenance')
        finally:
            if proc.poll() is None:
                command('quit')
            proc.stdin.close()
            try:
                proc.wait(timeout=8)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()


if __name__ == '__main__':
    main()
