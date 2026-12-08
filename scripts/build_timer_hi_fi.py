from base64 import b64encode
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
DESIGN = ROOT / 'docs/design'
SOURCE = ROOT / 'THIS_LIFE_timer_wireframe_v04.html'
OUTPUT = DESIGN / 'THIS_LIFE_timer_high_fidelity_01.html'


def build():
    source = SOURCE.read_text(encoding='utf-8-sig')
    script, = re.findall(r'<script>(.*?)</script>', source, re.S)
    bootstrap = 'render();checkClock();setInterval(checkClock,250);'
    if not script.rstrip().endswith(bootstrap):
        raise ValueError('Timer v0.4 bootstrap changed; inspect the prototype before rebuilding.')
    script = script.rstrip().removesuffix(bootstrap)
    script = script.replace("}function navHtml(", "}\nfunction navHtml(", 1)
    script = script.replace("}function checkpoint(", "}\nfunction checkpoint(", 1)
    script = script.replace("}function addSegment(", "}\nfunction addSegment(", 1)
    # Presentation hooks replace whole, single-line functions in the v0.4 source.
    hooks = ('render', 'navHtml', 'dial', 'nowPage', 'drawersPage', 'reviewPage',
             'rightPage', 'recordHtml', 'finishCard', 'showModal', 'soundRow', 'notify', 'segmentField')
    for name in hooks:
        pattern = rf'^function {name}\([^\n]*\n'
        script, count = re.subn(pattern, '', script, flags=re.M)
        if count != 1:
            raise ValueError(f'Timer presentation hook changed: {name}')
    # showModal and closeModal share one line in v0.4; both are provided by the new shell.
    script = script.replace('this-life-timer-v04', 'this-life-timer-high-fidelity-01')
    script = script.replace('function save(){try{', 'function save(){if(reviewBackup)return;try{', 1)
    script = script.replace('stroke-dasharray\',`${d.frac*754} 754`', 'stroke-dasharray\',`${d.frac*100} 100`')
    script = script.replace("if($('#clock'))$('#clock').textContent=(d.over?'+':'')+fmt(d.ms);", 'renderDialTime(d);')
    if 'function closeModal' in script or '${d.frac*754}' in script:
        raise ValueError('Timer v0.4 modal or progress hooks changed.')
    tokens = (DESIGN / 'v02/life-tokens.css').read_text(encoding='utf-8-sig')
    style = (DESIGN / 'timer-hi-fi.css').read_text(encoding='utf-8-sig')
    view = (DESIGN / 'timer-hi-fi.js').read_text(encoding='utf-8-sig')
    logo = b64encode((ROOT / 'entry/src/main/resources/base/media/brand_this_life_logo.png').read_bytes()).decode('ascii')
    OUTPUT.write_text(f'''<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>此生 · 计时高保真</title><style>{tokens}\n{style}</style></head><body>
<header class="compact-head"><img src="data:image/png;base64,{logo}" alt="此生"><button class="review-entry" onclick="reviewControls()">原型评审</button></header>
<div class="app"><aside class="side" id="side" aria-label="计时导航"></aside><main class="main" id="main"></main><aside class="right" id="right" aria-label="今天和提醒"></aside></div>
<div class="sticky" id="sticky"></div><nav class="mobile-nav" id="mobile" aria-label="计时导航"></nav><div id="dialogs"></div><div id="toast"></div>
<template id="brand"><img src="data:image/png;base64,{logo}" alt="此生"></template>
<script>{script}\n{view}\n{bootstrap}</script></body></html>''', encoding='utf-8')
    print(OUTPUT)


if __name__ == '__main__':
    build()

