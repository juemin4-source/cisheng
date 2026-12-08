"""Dogfood stable object references and per-object writeback with offline Chromium."""
from argparse import ArgumentParser
import json

from playwright.sync_api import expect, sync_playwright
from custom_rule_workbench_dogfood import Bench, HTML, OUT, SRC

KEY='this-life-inspection-v1'
LENS_A,LENS_B='sample-lens-a','sample-lens-b'
FOOD_A,FOOD_B='sample-yogurt-a','sample-yogurt-b'

class InspectionBench(Bench):
    def command(self, action, ref=None):
        return self.p.locator(f'[data-inspect="{action}"]'+(f'[data-ref="{ref}"]' if ref is not None else ''))

    def dialog(self):
        return self.p.get_by_role('dialog')

    def doc(self, name):
        return self.dialog().locator(f'[data-obj="{name}"]')

    def draft_value(self, object_id, field):
        return self.p.locator(f'[data-entry="{object_id}"] [name="{field}"]')

    def row(self, object_id):
        return self.p.locator(f'[data-object="{object_id}"]')

    def configure(self, catalog_id, objects, fields):
        if catalog_id=='scratch':
            self.action('scratch').click()
        else:
            self.open(catalog_id)
        self.action('blank').click()
        self.field('name').fill('另一条独立规则' if catalog_id=='scratch' else self.p.locator('#case-title').inner_text())
        self.field('kind').select_option('inspect')
        for values, key in ((objects,'subjectIds'),(fields,'fieldIds')):
            for value in values:
                self.p.locator(f'[data-inspect-pick="{key}"][value="{value}"]').check()
        self.save()

    def state(self):
        return self.p.evaluate('(key)=>JSON.parse(localStorage.getItem(key))', KEY)

    @property
    def feedback(self):
        return self.p.locator('#inspection-message')

    def close_dialog(self):
        self.command('dismiss').click()
        expect(self.dialog()).not_to_be_visible()


def run(record=False):
    OUT.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel='chrome',headless=True)
        ctx=browser.new_context(offline=True,accept_downloads=True,viewport={'width':1360,'height':900})
        errors=[]; network=[]
        def make_page():
            p=ctx.new_page();p.set_default_timeout(7000)
            p.on('pageerror',lambda e:errors.append(str(e)))
            p.on('request',lambda r:network.append(r.url) if not r.url.startswith('file:') else None)
            p.goto(HTML.as_uri());return p,InspectionBench(p)

        page,b=make_page()
        b.configure('LS-383',[LENS_A,LENS_B],['location','condition'])
        b.action('verify').click()
        expect(b.status).to_contain_text('完整跑完一轮')
        b.command('start').click()
        expect(b.row(LENS_A)).to_contain_text('49 mm')
        expect(b.row(LENS_B)).to_contain_text('58 mm')
        b.command('fill',LENS_A).click()
        b.draft_value(LENS_A,'location').fill('这个草稿不会写入')
        b.command('defer',LENS_A).click()
        assert not b.state()['records']
        b.command('fill',LENS_A).click()
        expect(b.draft_value(LENS_A,'location')).to_have_value('')
        b.draft_value(LENS_A,'location').fill('书房 / 矮柜 / 上层')
        b.draft_value(LENS_A,'condition').select_option('完好')
        b.command('confirm',LENS_A).dblclick()
        expect(b.row(LENS_A)).to_contain_text('已核实')
        assert len(b.state()['records'])==1
        expect(b.row(LENS_B)).to_contain_text('待核实')
        b.command('detail',LENS_A).click()
        expect(b.dialog()).to_contain_text('书房 / 矮柜 / 上层')
        expect(b.dialog()).to_contain_text('来源：物品存放位置核实')
        b.close_dialog()
        b.command('detail',LENS_B).click()
        expect(b.dialog()).to_contain_text('还没有核实结果')
        b.close_dialog()

        # Real second tab changes metadata while first tab has an open form.
        b.command('fill',LENS_B).click()
        b.draft_value(LENS_B,'location').fill('旧草稿的地址')
        b.draft_value(LENS_B,'condition').select_option('未找到')
        other,w=make_page()
        w.command('library').click()
        w.command('detail',LENS_B).click()
        w.command('edit-object',LENS_B).click()
        w.doc('name').fill('定焦镜头（随行）')
        w.doc('group').fill('外出装备')
        w.command('save-object',LENS_B).click()
        expect(w.dialog()).to_contain_text('外出装备')
        b.command('confirm',LENS_B).click()
        expect(b.feedback).to_contain_text('旧草稿不会写入')
        assert len(b.state()['records'])==1
        page.reload();b.open('LS-383')
        expect(b.row(LENS_B)).to_contain_text('定焦镜头（随行）')
        expect(b.row(LENS_B)).to_contain_text('对象已变更')
        b.command('rebase',LENS_B).click()
        expect(b.draft_value(LENS_B,'location')).to_have_value('')
        b.draft_value(LENS_B,'location').fill('外出包 / 前袋')
        b.draft_value(LENS_B,'condition').select_option('完好')
        b.command('confirm',LENS_B).click()
        expect(page.locator('#inspection-run')).to_contain_text('2 / 2 项已记录')
        b.verify('两个同名物品通过 ID 分开核实位置和状态；改名换组后引用仍有效，跨窗口旧草稿被拒绝，重开原对象能核对本轮结果及来源。')
        b.command('start').click()
        b.command('fill',LENS_A).click()
        expect(b.draft_value(LENS_A,'location')).to_have_value('书房 / 矮柜 / 上层')
        b.draft_value(LENS_A,'location').fill('客厅 / 高柜 / 中层')
        b.command('confirm',LENS_A).click()
        b.command('detail',LENS_A).click()
        expect(b.dialog()).to_contain_text('客厅 / 高柜 / 中层')
        expect(b.dialog()).to_contain_text('书房 / 矮柜 / 上层')
        b.close_dialog()
        page.once('dialog',lambda dlg:dlg.accept())
        b.command('close-run').click()
        expect(page.locator('#inspection-run')).to_contain_text('已提前结束')
        assert len(b.state()['records'])==3

        # Same editor with a different collection and field types.
        b.configure('LS-272',[FOOD_A,FOOD_B],['best-before','remaining','disposition'])
        b.command('start').click()
        b.command('fill',FOOD_A).click()
        b.draft_value(FOOD_A,'best-before').fill('2026-12-15')
        b.draft_value(FOOD_A,'remaining').fill('-1')
        b.draft_value(FOOD_A,'disposition').select_option('优先使用')
        b.command('confirm',FOOD_A).click()
        expect(b.feedback).to_contain_text('填写有效的「剩余量」')
        assert len(b.state()['records'])==3
        b.draft_value(FOOD_A,'remaining').fill('2')
        b.command('confirm',FOOD_A).click()
        b.command('fill',FOOD_B).click()
        b.draft_value(FOOD_B,'best-before').fill('2026-12-05')
        b.draft_value(FOOD_B,'remaining').fill('0')
        b.draft_value(FOOD_B,'disposition').select_option('丢弃')
        b.command('confirm',FOOD_B).click()
        expect(page.locator('#inspection-run')).to_contain_text('2 / 2 项已记录')
        b.verify('用同一工作台逐项记录同名食品的批次、标注有效期、非负剩余量和处理决定；核实后可归档一个批次，其历史可查，另一批次不受影响。')
        b.command('start').click()
        b.command('fill',FOOD_B).click()

        # Another rule archives only this ID, rejecting the old form even though other rows remain open.
        other.reload();w.configure('scratch',[FOOD_B],['disposition'])
        w.command('start').click()
        w.command('fill',FOOD_B).click()
        other.once('dialog',lambda dlg:dlg.accept())
        w.command('archive',FOOD_B).click()
        expect(w.row(FOOD_B)).to_contain_text('已归档')
        b.command('confirm',FOOD_B).click()
        expect(b.feedback).to_contain_text('已归档，不能再写入')
        b.command('defer',FOOD_B).click()
        b.command('detail',FOOD_B).click()
        expect(b.dialog()).to_contain_text('已归档，可查历史')
        expect(b.dialog()).to_contain_text('2026-12-05')
        expect(b.dialog()).to_contain_text('丢弃')
        b.close_dialog()
        b.command('detail',FOOD_A).click()
        expect(b.dialog()).to_contain_text('2026-12-15')
        expect(b.dialog()).not_to_contain_text('已归档，可查历史')
        b.close_dialog()
        page.once('dialog',lambda dlg:dlg.accept())
        b.command('close-run').click()
        expect(page.locator('#inspection-run')).to_contain_text('排除 1 个已归档对象')
        b.command('start').click()
        expect(b.row(FOOD_B)).to_have_count(0)
        expect(b.row(FOOD_A)).to_contain_text('待核实')

        # The operator can extend the vocabulary. Import/export does not carry any of these facts.
        b.command('library','').first.click()
        b.command('add-field').click()
        b.doc('name').fill('返还条数')
        b.doc('kind').select_option('number')
        b.doc('unit').fill('条')
        b.doc('min').fill('0')
        b.doc('max').fill('10')
        b.command('save-field').click()
        b.command('add-object').click()
        b.doc('name').fill('临时试验对象')
        b.doc('group').fill('临时分组')
        b.command('save-object','').click()
        expect(b.dialog()).to_contain_text('临时分组')
        b.close_dialog()
        expect(page.get_by_text('返还条数')).to_be_visible()
        sample=b.state();created_object=next(o['id'] for o in sample['objects'] if o['name']=='临时试验对象')
        created_field=next(f['id'] for f in sample['fields'] if f['name']=='返还条数')
        b.configure('scratch',[created_object],[created_field])
        b.command('start').click()
        b.command('fill',created_object).click()
        b.draft_value(created_object,created_field).fill('11')
        b.command('confirm',created_object).click()
        expect(b.feedback).to_contain_text('填写有效的「返还条数」')
        b.draft_value(created_object,created_field).fill('10')
        b.command('confirm',created_object).click()
        b.command('detail',created_object).click()
        expect(b.dialog()).to_contain_text('返还条数')
        expect(b.dialog()).to_contain_text('10')
        b.close_dialog()
        with page.expect_download() as download:
            b.action('export').click()
        target=OUT/'inspection-export.json';download.value.save_as(target)
        data=json.loads(target.read_text(encoding='utf8'))
        assert set(data)=={'schema','kind','trials'}
        trials=data['trials']
        for ls,ids in [('LS-383',[LENS_A,LENS_B]),('LS-272',[FOOD_A,FOOD_B])]:
            assert trials[ls]['result']=='verified' and trials[ls]['rule']['trigger']['subjectIds']==ids
        assert '客厅 / 高柜 / 中层' not in target.read_text(encoding='utf8')
        # Borrowing drops all object references, including when the previous editor is already an inspection.
        b.action('scratch').click()
        page.locator('.borrow summary').click()
        page.locator('[data-borrow=source]').select_option('LS-383')
        b.action('borrow').click()
        expect(page.locator('[data-inspect-pick=subjectIds]:checked')).to_have_count(0)
        expect(page.locator('[data-inspect-pick=fieldIds]:checked')).to_have_count(2)
        for width in (320,390,768,1440):
            page.set_viewport_size({'width':width,'height':830})
            assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth'),width
            b.command('library','').first.click()
            assert b.dialog().evaluate('el=>el.scrollWidth <= el.clientWidth'),width
            b.close_dialog()
        facts=b.state()['records'];assert len(facts)==len({r['id'] for r in facts})==7
        assert not errors and not network,(errors,network)
        if record:
            evidence={k:trials[k] for k in ('LS-383','LS-272')}
            (SRC/'inspection-trials.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
        browser.close()
    print('Inspection: LS-383 + LS-272 real offline UI, stable IDs, explicit writes, stale-tab/archived rejection, distinct rounds, field definition, export, no network, 320–1440 px OK.')

if __name__=='__main__':
    parser=ArgumentParser();parser.add_argument('--record',action='store_true');run(parser.parse_args().record)

