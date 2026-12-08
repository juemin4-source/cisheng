"""Click both new-parent entrances in each standalone design. No real journal access."""
from pathlib import Path
import re

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1] / 'docs/user'
FILES = ('THIS_LIFE_life_assistant_high_fidelity_02.html', 'THIS_LIFE_Plus_complete_interactive_v02.html')
PET = re.compile('猫粮|猫猫|猫砂|喂食|照护交接|库存补货')


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome', headless=True)
        for filename in FILES:
            url = next(ROOT.rglob(filename)).as_uri()
            for entrance in ('方案', '生活变化'):
                with browser.new_context(viewport={'width': 390, 'height': 844}, offline=True) as ctx:
                    page = ctx.new_page()
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    page.goto(url)
                    content = page.locator('#content')
                    if entrance == '生活变化':
                        content.get_by_role('button', name='更多', exact=True).click()
                        expect(page.locator('.top strong')).to_have_text('生活变化')
                    content.get_by_role('button', name=re.compile('初为父母')).click()
                    expect(content).to_contain_text('重要期限')
                    expect(content).to_contain_text('家庭清洁')
                    expect(content).not_to_contain_text(PET, use_inner_text=True)
                    content.get_by_role('button', name='直接配置', exact=True).first.click()
                    expect(content).to_contain_text('实际截止日期')
                    expect(content).not_to_contain_text(PET, use_inner_text=True)
                    for item in content.locator('input[type="text"]').all():
                        expect(item).not_to_have_value(PET)
                    assert page.evaluate('selected') == 'deadline'
                    assert errors == [], errors
                    print(f'{filename}: {entrance} / 初为父母 / 重要期限 OK')


if __name__ == '__main__':
    main()
