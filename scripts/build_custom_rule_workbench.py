"""Build the self-contained offline configuration workbench from its sources and Excel."""
from pathlib import Path
from zipfile import ZipFile
import json
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DESIGN = ROOT / 'docs/design'
SRC = DESIGN / 'custom-rule-workbench'


def read_catalog():
    workbook = next((ROOT / 'docs/user').glob('*生活场景库*.xlsx'))
    with ZipFile(workbook) as z:
        book = ET.fromstring(z.read('xl/workbook.xml'))
        assert book.findall('.//{*}sheet')[1].attrib['name'] == '生活场景总库'
        sheet = ET.fromstring(z.read('xl/worksheets/sheet2.xml'))
    rows = []
    for row in sheet.findall('.//{*}row'):
        cells = {re.match(r'[A-Z]+', x.attrib['r']).group(): ''.join(x.itertext()) for x in row}
        if re.fullmatch(r'LS-\d{3}', cells.get('A', '')):
            rows.append(dict(id=cells['A'], domain=cells['C'], title=cells['D'], mechanism=cells['E'],
                             needs=cells['F'], response=cells['G'], baselines=cells.get('H', ''),
                             system=cells['C'] == '助手自身管理'))
    assert len(rows) == 471 and len({r['id'] for r in rows}) == 471
    assert sum(r['system'] for r in rows) == 9
    return rows


def json_script(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')


def main():
    html = (SRC / 'shell.html').read_text(encoding='utf-8-sig')
    def read_trials(batch):
        dataset = SRC / f'round-{batch}.json'
        return json.loads(dataset.read_text(encoding='utf-8-sig')) if dataset.exists() else None

    previous = read_trials('01') or {}
    defaults = next((x for i in (5,4,3,2) if (x:=read_trials(f'{i:02}'))), previous)
    inspection = SRC / 'inspection-trials.json'
    if inspection.exists() and read_trials('05') is not None:
        defaults = {**defaults, **json.loads(inspection.read_text(encoding='utf-8-sig'))}
    plan = SRC / 'campaign-batches.json'
    batches = json.loads(plan.read_text(encoding='utf-8-sig')) if plan.exists() else {}
    for key, value in {
        'CSS': (SRC / 'ui.css').read_text(encoding='utf-8-sig'),
        'CORE': (SRC / 'rules.js').read_text(encoding='utf-8-sig'),
        'INSPECTION': (SRC / 'inspection.js').read_text(encoding='utf-8-sig'),
        'INSPECTION_UI': (SRC / 'inspection-ui.js').read_text(encoding='utf-8-sig'),
        'UI': (SRC / 'ui.js').read_text(encoding='utf-8-sig'),
        'CATALOG': json_script(read_catalog()), 'TRIALS': json_script(defaults), 'PREVIOUS': json_script(previous), 'BATCHES': json_script(batches),
    }.items():
        html = html.replace(f'<!--{key}-->', value)
    (DESIGN / 'THIS_LIFE_custom_rule_workbench_v01.html').write_text(html, encoding='utf-8')


if __name__ == '__main__':
    main()
