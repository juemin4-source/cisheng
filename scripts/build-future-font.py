"""Subset Adobe Source Han Serif CN for fixed editorial headings on Future.

Pass the unmodified SourceHanSerifCN-Regular.otf from upstream tag 2.003R.
This script is only a design-asset maintenance tool; app builds use the checked-in font.
"""
import hashlib
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
ETS = ROOT / 'entry/src/main/ets'
OUTPUT = ETS.parent / 'resources/rawfile/fonts/life_future_serif.otf'
UPSTREAM_SHA256 = '3754ea669c530e2473354f8f6d9f79680a44d7e26ec7d00eeabee4a7e0753c5d'
FAMILY = 'Life Future Serif'


def build(source: Path) -> None:
    if hashlib.sha256(source.read_bytes()).hexdigest() != UPSTREAM_SHA256:
        raise ValueError('Expected Adobe SourceHanSerifCN-Regular.otf from tag 2.003R')
    chars = set(chr(i) for i in range(0x20, 0x7f)) | set('未来，。·／—…『』「」（）')
    for name in ['components/Future.ets', 'components/FutureHub.ets', 'model/FutureCatalog.ts']:
        chars.update(c for c in (ETS / name).read_text(encoding='utf8') if '\u3400' <= c <= '\u9fff')
    options = subset.Options()
    options.name_IDs = ['*']
    worker = subset.Subsetter(options)
    worker.populate(text=''.join(sorted(chars)))
    font = TTFont(source, recalcTimestamp=False)
    worker.subset(font)
    names = {1: FAMILY, 3: 'LifeFutureSerif-Regular-v1', 4: FAMILY, 6: 'LifeFutureSerif-Regular',
             16: FAMILY, 18: FAMILY, 20: 'LifeFutureSerif-Regular', 21: FAMILY, 25: 'LifeFutureSerif'}
    for record in font['name'].names:
        if record.nameID in names:
            record.string = names[record.nameID]
    cff = font['CFF '].cff
    cff.fontNames[0] = names[6]
    for top in cff.topDictIndex:
        top.FamilyName = FAMILY
        top.FullName = FAMILY
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    font.save(OUTPUT)


if __name__ == '__main__':
    build(Path(sys.argv[1]))
