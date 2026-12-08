"""Real Chrome: create, act, reload and verify each applicable numbered rhythm instance.
Only isolated, temporary private host notebooks; no direct business API calls by the driver.
"""
import argparse
import concurrent.futures
import datetime as dt
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]

ACTIONS={'cycle':('实际完成','实际完成'),'check':('记录核实结果','实际检查'),'invite':('其实做过了','补记实际活动'),'follow':('记录实际询问（不代发消息）','已实际询问'),'once':('已完成','确认完成')}
FIXED="""
import {createPrivateWebServers} from './desktop/server.mjs';
import {desktopTls} from './desktop/phone-tls.mjs';
import {createInterface} from 'node:readline';
const proof=process.env.SMOKE_PROOF;
const {desktopServer,lanServer,approveScene}=createPrivateWebServers({directory:process.env.SMOKE_DIR,now:()=>1796691600000,
 origin:'https://127.0.0.1',...desktopTls('127.0.0.1'),hostControlProof:proof});
lanServer.listen(0,'127.0.0.1',()=>desktopServer.listen(0,'127.0.0.1',()=>console.log('http://127.0.0.1:'+desktopServer.address().port)));
createInterface({input:process.stdin}).on('line',ref=>console.log(approveScene(proof,ref)?'approved':'denied')).on('close',()=>{desktopServer.close();lanServer.close()});
"""

from contextlib import contextmanager

@contextmanager
def private_page():
    with tempfile.TemporaryDirectory(prefix='this-life-chrome-effects-') as tmp, sync_playwright() as pw:
        proof=secrets.token_urlsafe(32)
        proc=subprocess.Popen(['node','--input-type=module','-e',FIXED],cwd=ROOT,env={**os.environ,'SMOKE_DIR':tmp,'SMOKE_PROOF':proof},stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
        try:
            url=proc.stdout.readline().strip(); assert url.startswith('http://127.0.0.1:')
            browser=pw.chromium.launch(channel='chrome',headless=True)
            page=browser.new_page(timezone_id='Asia/Shanghai',reduced_motion='reduce');page.set_default_timeout(5500)
            dlg=page.locator('#scene-dialog')
            def unlock():
                page.goto(url,wait_until='domcontentloaded');page.locator('#scene-open').click();dlg.get_by_role('button',name='申请本机控制台批准').click()
                ref=dlg.locator('code').inner_text().split(' ')[1];proc.stdin.write(ref+'\n');proc.stdin.flush();assert proc.stdout.readline().strip()=='approved';dlg.get_by_role('button',name='已在控制台批准，进入').click()
            yield page,dlg,unlock
            browser.close()
        finally:
            proc.stdin.close()
            try:proc.wait(8)
            except subprocess.TimeoutExpired:proc.kill();proc.wait()

def verify_batch(batch):
    evidence, failures={},{}
    with private_page() as (page,dlg,unlock):
        for s in batch:
            key=s['id'];kind=s['kind'];title='验收 '+key
            try:
                unlock();dlg.get_by_label('搜索场景').fill(key);dlg.get_by_role('button',name='搜索',exact=True).click();dlg.locator('.scene-grid button').filter(has_text=key).first.click()
                dlg.get_by_label('本次名称').fill(title)
                gap=json.loads(s['defaultsJson']).get('gap')
                if kind in ('cycle','check','invite','follow') and not gap:
                    gap=11;dlg.get_by_role('spinbutton',name='间隔（天，按自己的计划填写）',exact=True).fill(str(gap))
                if kind=='once': dlg.get_by_label('提醒日期与时间').fill('2026-12-09T09:00')
                if kind=='follow':
                    dlg.get_by_label('具体在等什么').fill('等本人核实 '+key);dlg.get_by_label('跟进方式').select_option('memo')
                dlg.get_by_role('button',name='保存场景',exact=True).click();act,history=ACTIONS[kind];dlg.get_by_role('button',name=act,exact=True).click()
                for sel in dlg.locator('form select[required]').all():
                    if not sel.input_value(): sel.select_option(index=1)
                dlg.get_by_role('button',name='确认'+act,exact=True).click()
                # The exact business record must exist both immediately and in a freshly loaded document.
                def fact(): return dlg.locator('article').filter(has=page.get_by_text(history,exact=True))
                expect(fact()).to_have_count(1,timeout=5000); unlock();dlg.get_by_role('button',name=title,exact=True).click();expect(fact()).to_have_count(1,timeout=5000)
                detail=fact().inner_text(); assert '2026-12-08' in detail, detail
                outcome=history+'（重载后仅一条）'
                if kind in ('cycle','check','invite'):
                    date=dt.date(2026,12,8)+dt.timedelta(days=gap);label=('下次邀请：' if kind=='invite' else '下次核实：')+str(date)
                    expect(dlg.get_by_text(label,exact=False).first).to_be_visible();outcome+='；'+label
                evidence[key]=f'Chrome 正式表单：新建 → {act} → 重载 → {outcome}'
            except Exception as exc:
                failures[key]=str(exc).split('Call log:')[0][:300]
    return evidence,failures

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--only',nargs='+');ap.add_argument('--workers',type=int,default=3);a=ap.parse_args()
    code="import {SCENES_471 as ss} from './entry/src/main/ets/model/Scene471Catalog.ts';import {scene471PresetId as route} from './entry/src/main/ets/model/Scene471Routing.ts'; console.log(JSON.stringify(ss.filter(s=>route(s).startsWith('scene-'))));"
    cases=[s for s in json.loads(subprocess.check_output(['node','--input-type=module','-e',code],cwd=ROOT)) if s['kind'] in ACTIONS and (not a.only or s['id'] in a.only)]
    assert cases and (not a.only or len(cases)==len(set(a.only)));all_e, failures={},{}
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1,min(6,a.workers))) as pool:
        for e,f in pool.map(verify_batch,[cases[i:i+12] for i in range(0,len(cases),12)]):all_e.update(e);failures.update(f);print('Chrome:',len(all_e),'passed;',len(failures),'failed',flush=True)
    if not a.only:(ROOT/'docs/life-engine/SCENE471_BROWSER_EVIDENCE.json').write_text(json.dumps(dict(sorted(all_e.items())),ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    if failures:print(json.dumps(failures,ensure_ascii=False,indent=2));raise SystemExit(1)
if __name__=='__main__':main()
