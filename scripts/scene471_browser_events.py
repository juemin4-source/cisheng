"""Drive the shipping Web event forms, reload, reauthorize and read the same instance."""
import argparse
import concurrent.futures
import json
import subprocess
from playwright.sync_api import expect
from scene471_browser_effects import ROOT, private_page

KINDS={'event','plan','expiry','contract','handoff','asset','bill','dual'}

def verify(batch):
    passed, errors = {}, {}
    with private_page() as (_,dlg,unlock):
        def button(label): return dlg.get_by_role('button',name=label,exact=True)
        def fill(label,value): dlg.get_by_label(label,exact=False).first.fill(value)
        def action(label,fields=()):
            button(label).first.click()
            for k,v in fields: fill(k,v)
            button('确认'+label).click()
        for s in batch:
            k=s['kind']; code=s['id']; name='实测 '+code; d=json.loads(s['defaultsJson']); done=''; details=[]
            try:
                unlock();fill('搜索场景',code);button('搜索').click();dlg.locator('.scene-grid button').filter(has_text=code).first.click();fill('本次名称',name)
                date='2026-12-08T09:00';later='2026-12-28T09:00'
                if k=='event' and d['anchorType']!='actual': fill('事件日期',later)
                elif k=='plan':fill('具体阶段或对象','待确认阶段')
                elif k=='expiry':fill('实际到期日',date)
                elif k=='contract': fill('实际到期日',later);fill('通知／取消截止日','2026-12-16T09:00')
                elif k=='handoff':fill('具体事项或物品','本次交出物');fill('对方称呼','接手人')
                elif k=='asset':fill('旧'+d['role'],'原件');fill('新'+d['role'],'替换件')
                elif k=='bill':
                    fill('账单或账户名称','核帐');fill('参考付款日','8')
                    if d.get('statement'):fill('参考出账日','1')
                    if d.get('finite'):fill('总期数','3')
                elif k=='dual':fill('保养对象','被核实对象')
                button('保存场景').click()
                if k in ('event','plan'):
                    if k=='event' and d['anchorType']=='actual': action('确认事件日期',[('事件日期','2026-12-07T09:00')])
                    done='确认完成';action(done,[('备注','逐项确认 '+code)]); item=d['items'][0];item=item['name'] if isinstance(item,dict) else item
                    details=['实际完成 2026-12-08','逐项确认 '+code];evidence=item+'：实际完成，备注与编号一致'
                elif k=='expiry':done='核实当前已到提醒';action(done);details=['实际已核实 2026-12-08'];evidence=details[0]
                elif k=='handoff':done='实际交出';action(done,[('备注','当面交给接手人 '+code)]);details=['已交出，待对方确认','当面交给接手人 '+code];evidence='已交出而非已接收；备注保留'
                elif k=='asset':done='确认实际更换';action(done);details=['已实际更换','原件 → 替换件','实际 2026-12-08'];evidence='原件 → 替换件，实际更换日期保留'
                elif k=='contract':done='记录实际通知';action(done);details=['实际通知 2026-12-08'];evidence=details[0]
                elif k=='dual':done='核实累计读数';action(done,[('实际读数','478.5')]);details=['→ 478.5 '+d['unit'],'上次实际保养 未知'];evidence='478.5 '+d['unit']+'，未产生保养事实'
                elif k=='bill':
                    action('核实本期实际金额与期限',[('实际付款期限',later),('实际账单总额','28.61')]);done='记录实际付款';action(done,[('实付金额','4.21')]);details=['待付 24.4 · 已付 4.21'];evidence=details[0]
                def check():
                    for text in details:expect(dlg.get_by_text(text,exact=False).first).to_be_visible(timeout=4500)
                check();unlock();button(name).click();check();passed[code]=f'Chrome 正式表单：新建 → {done} → 重载 → {evidence}'
            except Exception as exc:errors[code]=str(exc).split('Call log:')[0][:240]
    return passed,errors

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--sample',action='store_true');ap.add_argument('--only',nargs='+');ap.add_argument('--workers',type=int,default=3);a=ap.parse_args()
    js="import {SCENES_471 as ss} from './entry/src/main/ets/model/Scene471Catalog.ts';import {scene471PresetId as route} from './entry/src/main/ets/model/Scene471Routing.ts'; console.log(JSON.stringify(ss.filter(s=>route(s).startsWith('scene-'))));"
    cases=[s for s in json.loads(subprocess.check_output(['node','--input-type=module','-e',js],cwd=ROOT)) if s['kind'] in KINDS and (not a.only or s['id'] in a.only)]
    if a.sample: cases=list({s['kind']:s for s in cases}.values())
    assert cases and (not a.only or set(a.only)=={s['id'] for s in cases});passed,errors={},{}
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1,min(6,a.workers))) as pool:
        for good,bad in pool.map(verify,[cases[i:i+8] for i in range(0,len(cases),8)]):
            passed.update(good);errors.update(bad);print(len(passed),'passed,',len(errors),'failed',flush=True)
    if not a.sample and not a.only:(ROOT/'docs/life-engine/SCENE471_BROWSER_EVENTS.json').write_text(json.dumps(dict(sorted(passed.items())),ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    if errors:print(json.dumps(errors,ensure_ascii=False,indent=2));raise SystemExit(1)
if __name__=='__main__':main()
