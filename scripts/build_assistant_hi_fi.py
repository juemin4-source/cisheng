from base64 import b64encode
from pathlib import Path
import re
import json

ROOT = Path(__file__).resolve().parents[1]
DESIGN = ROOT / 'docs/design'
SOURCE = ROOT / 'docs/user/THIS_LIFE_assistant_wireframe_v05.html'
OUTPUT = DESIGN / 'THIS_LIFE_assistant_high_fidelity_01.html'

MEDIA = ROOT / 'entry/src/main/resources/base/media'
NATIVE_TOKENS = ROOT / 'entry/src/main/ets/components/DesignTokens.ets'
NATIVE_ICONS = {
    'chat': 'chat', 'drawer': 'drawers', 'future': 'remaining', 'history': 'calendar', 'mail': 'daily',
    'clock': 'clock', 'sliders': 'chat_customize', 'right': None, 'back': 'back', 'more': 'more',
    'search': 'search', 'plus': 'plus', 'bell': 'bell', 'check': 'want_check', 'box': 'things',
    'list': 'chat_task', 'settings': 'settings', 'close': 'settings_close', 'life': 'life',
    'books': 'books', 'work': 'work', 'files': 'files', 'star': 'star', 'privacy': 'settings_privacy',
    'record': 'settings_record', 'data': 'settings_data', 'appearance': 'settings_appearance',
}


def uri(path, mime):
    return f'data:{mime};base64,{b64encode(path.read_bytes()).decode("ascii")}'


def native_assets():
    assets = {name: uri(MEDIA / f'life_design_{file}.svg', 'image/svg+xml')
              for name, file in NATIVE_ICONS.items() if file}
    native_tokens = re.findall(r"export const ((?:ROOM_|CHAT_)[A-Z_]+) = '(#[0-9a-fA-F]+)';", NATIVE_TOKENS.read_text(encoding='utf-8-sig'))
    css = ':root{' + ''.join(f'--{name.lower().replace("_", "-")}:{color};' for name, color in native_tokens)
    return assets, css + f'--native-grid:url("{uri(MEDIA / "life_design_grid.png", "image/png")}");}}'


ICONS = {
    'chat': '<path d="M20.5 11.5a8.5 8.5 0 0 1-8.5 8.5H5l1.5-3A8.5 8.5 0 1 1 20.5 11.5Z"/><path d="M9 11.5h6"/>',
    'drawer': '<rect x="4" y="7" width="16" height="13" rx="2"/><path d="M3 7V5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2M10 12h4"/>',
    'future': '<circle cx="12" cy="12" r="8.5"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
    'history': '<path d="M4 11a8 8 0 1 1 2 6.5M4 6v5h5m3-3v4l2.5 1.5"/>',
    'mail': '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="m4 7 8 6 8-6"/>',
    'clock': '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.5"/>',
    'sliders': '<path d="M4 6h3m4 0h9M4 12h9m4 0h3M4 18h3m4 0h9"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="18" r="2"/>',
    'spark': '<path d="M12 3c.8 6 3 8.2 9 9-6 .8-8.2 3-9 9-.8-6-3-8.2-9-9 6-.8 8.2-3 9-9Z"/>',
    'lock': '<rect x="5.5" y="10" width="13" height="10" rx="2"/><path d="M8.5 10V7a3.5 3.5 0 1 1 7 0v3m-3.5 4v2"/>',
    'right': '<path d="m10 6 6 6-6 6"/>',
    'back': '<path d="m14 6-6 6 6 6"/>',
    'more': '<circle cx="5" cy="12" r=".8"/><circle cx="12" cy="12" r=".8"/><circle cx="19" cy="12" r=".8"/>',
    'search': '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/>',
    'plus': '<path d="M12 5v14M5 12h14"/>',
    'check': '<path d="m5.5 12.5 4 4 9-9"/>',
    'box': '<rect x="4.5" y="5.5" width="15" height="13" rx="2"/><path d="M4.5 10h15m-7.5 0v4"/>',
    'list': '<path d="M9 6h10M9 12h10M9 18h10M5 6h.1M5 12h.1M5 18h.1"/>',
    'bell': '<path d="M18 10a6 6 0 0 0-12 0c0 4-2 5-2 7h16c0-2-2-3-2-7ZM10 20h4"/>',
}

SHELL = '''<main class="layout">
  <aside class="side" aria-label="此生工作台">
    <div class="brand"><img src="data:image/png;base64,{logo}" alt="此生"><small>生活小助手</small></div>
    <nav id="product-nav" class="product-nav" aria-label="主导航"></nav>
    <details class="review-settings">
      <summary>原型评审</summary>
      <div class="nav-jumps" id="nav"></div>
      <div class="review-controls"><button id="planSwitch" onclick="togglePlan()"></button><button onclick="resetDemo()">重置示例数据</button></div>
    </details>
    <p id="review-dock" class="review-dock"></p>
  </aside>
  <section id="device" class="device" aria-label="此生应用">
    <header id="header" class="top"></header>
    <div id="chat-top" class="chat-top" hidden></div>
    <div id="content" class="content"></div>
    <div id="home-now" class="home-now" hidden></div>
    <footer id="footer" class="foot"></footer>
    <div id="overlay"></div>
  </section>
  <aside class="notes-rail" aria-label="页面提示" id="notes"></aside>
</main>'''


def build():
    source = SOURCE.read_text(encoding='utf-8-sig')
    style, = re.findall(r'<style>(.*?)</style>', source, re.S)
    script, = re.findall(r'<script>(.*?)</script>', source, re.S)
    bootstrap = "screen='home';\nrender();"
    if not script.strip().endswith(bootstrap):
        raise ValueError('v0.5 bootstrap changed: check the presentation hook before rebuilding')
    script = (script[:script.rfind(bootstrap)]
              .replace('tl-assistant-v05', 'tl-assistant-hifi-01')
              .replace('const avatar04=', 'let avatar04=', 1)
              .replace('id="ordinaryDate" type="date" value="2026-12-07"',
                       'id="ordinaryDate" type="date" value="${today()}"')
              .replace('一次购买 · 本地运行', '权益预览 · 交互原型')
              .replace('<p style="font-size:32px;margin:15px 0 0">¥88</p><small>买断定价占位 · 非实际售价</small>',
                       '<p class="plan-price">定价待定</p>'))
    tokens = (DESIGN / 'v02/life-tokens.css').read_text(encoding='utf-8-sig')
    css = (DESIGN / 'assistant-hi-fi.css').read_text(encoding='utf-8-sig')
    js = (DESIGN / 'assistant-hi-fi.js').read_text(encoding='utf-8-sig')
    logo = b64encode((MEDIA / 'brand_this_life_logo.png').read_bytes()).decode('ascii')
    assets, native_css = native_assets()
    symbols = ''.join(f'<symbol id="hf-{name}" viewBox="0 0 24 24">{icon}</symbol>' for name, icon in ICONS.items())
    OUTPUT.write_text(f'''<!doctype html>
<!-- Generated by scripts/build_assistant_hi_fi.py. Edit the presentation sources, not this file. -->
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>此生 Plus · 生活小助手｜高保真 01</title>
<style>{style}\n{tokens}\n{native_css}\n{css}</style></head><body>
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" aria-hidden="true" class="icon-library">{symbols}</svg>
{SHELL.format(logo=logo)}
<script>{script}\nconst hfNativeAssets={json.dumps(assets)};\n{js}\n{bootstrap}</script></body></html>
''', encoding='utf-8', newline='\n')


if __name__ == '__main__':
    build()
    print(OUTPUT)
