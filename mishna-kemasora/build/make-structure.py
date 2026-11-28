"""בניית מבנה המשנה ונוסחה לתוסף «משנה כמסורה» ממסד אוצריא (קריאה בלבד).

    python -X utf8 -I build/make-structure.py [<seforim.db>]

הפלט: src/data/index.js (סדרים ← מסכתות ← פרקים), src/data/books/NN.js (נוסח כל מסכת),
build/structure-report.md (מניינים בלבד). המסד נפתח ב-?mode=ro&immutable=1; אין כותבים בו.
כל משנה נושאת את `line` — מספר השורה במסד (lineIndex), שבו מזוהים הקישורים אל המפרשים.
הנוסח נלקח כמות שהוא מספרי «משנה X» שבאוצריא (בלי שינוי); זו הצעה בלבד, והכרעת מקור הנוסח — לבעלים.
"""
import json
import pathlib
import re
import sqlite3
import sys
from compression.zstd import ZstdDict, decompress

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
DB = sys.argv[1] if len(sys.argv) > 1 else '<PATH-TO-LOCAL-FILE>'

# הסדרים כסדרם באוצריא (קטגוריות 6–11 תחת «משנה»)
SEDER_CATS = [6, 7, 8, 9, 10, 11]
HEB = {'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ך': 20, 'ל': 30,
       'מ': 40, 'ם': 40, 'נ': 50, 'ן': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90, 'ק': 100,
       'ר': 200, 'ש': 300, 'ת': 400}


def gematria(s):
    return sum(HEB.get(c, 0) for c in s)


def numeral(n):
    """מספר ← אותיות עבריות (טו, טז כמקובל)."""
    if n in (15, 16):
        return 'ט' + ('ו' if n == 15 else 'ז')
    out = ''
    for v, c in ((400, 'ת'), (300, 'ש'), (200, 'ר'), (100, 'ק'), (90, 'צ'), (80, 'פ'), (70, 'ע'), (60, 'ס'),
                 (50, 'נ'), (40, 'מ'), (30, 'ל'), (20, 'כ'), (10, 'י'), (9, 'ט'), (8, 'ח'), (7, 'ז'), (6, 'ו'),
                 (5, 'ה'), (4, 'ד'), (3, 'ג'), (2, 'ב'), (1, 'א')):
        while n >= v:
            out += c
            n -= v
    return out


def main():
    db = sqlite3.connect('file:' + DB.replace('\\', '/') + '?mode=ro&immutable=1', uri=True)
    zd = ZstdDict(db.execute('select dict from zstd_dict').fetchone()[0])
    sedarim = []
    report = []
    total_m = 0
    for cat in SEDER_CATS:
        stitle = db.execute('select title from category where id=?', (cat,)).fetchone()[0]
        seder = {'title': stitle, 'books': []}
        for bid, title, total in db.execute(
                'select id,title,totalLines from book where categoryId=? order by orderIndex', (cat,)).fetchall():
            name = re.sub(r'^משנה\s+', '', title)
            chapters = {}
            for idx, he, comp in db.execute(
                    'select l.lineIndex,l.heRef,lc.content from line l join line_content lc on lc.id=l.id '
                    'where l.bookId=? order by l.lineIndex', (bid,)):
                if not he:
                    continue
                parts = [p.strip() for p in he.split(',')]
                c, m = gematria(parts[-2]), gematria(parts[-1])
                html = decompress(comp, zstd_dict=zd).decode('utf8')
                chapters.setdefault(c, []).append({'m': m, 'line': idx, 'h': html})
            chs = [{'n': c, 'ms': ms} for c, ms in sorted(chapters.items())]
            nm = sum(len(c['ms']) for c in chs)
            total_m += nm
            # שלמות: פרקים רצופים מ-1; משניות רצופות מ-1
            gaps = [c['n'] for c in chs if [m['m'] for m in c['ms']] != list(range(1, len(c['ms']) + 1))]
            seq = [c['n'] for c in chs] == list(range(1, len(chs) + 1))
            (SRC / 'data' / 'books').mkdir(parents=True, exist_ok=True)
            fn = f'{bid:03d}.js'
            payload = {'id': bid, 'title': title, 'name': name, 'chapters': chs}
            (SRC / 'data' / 'books' / fn).write_text(
                '/* נוצר בידי build/make-structure.py ממסד אוצריא; אין לערוך ידנית. */\n'
                'window.MISHNA_BOOKS = window.MISHNA_BOOKS || {};\n'
                f'window.MISHNA_BOOKS[{bid}] = ' + json.dumps(payload, ensure_ascii=False, separators=(',', ':')) + ';\n',
                encoding='utf8')
            seder['books'].append({
                'id': bid, 'title': title, 'name': name, 'file': 'data/books/' + fn,
                'chapters': [{'n': c['n'], 'count': len(c['ms'])} for c in chs],
            })
            report.append(f'| {name} | {stitle} | {len(chs)} | {nm} | {"כן" if seq and not gaps else "לא"} |')
        sedarim.append(seder)
    (SRC / 'data' / 'index.js').write_text(
        '/* נוצר בידי build/make-structure.py; אין לערוך ידנית. סדרים ← מסכתות ← פרקים. */\n'
        'window.MISHNA_INDEX = ' + json.dumps(sedarim, ensure_ascii=False, separators=(',', ':')) + ';\n',
        encoding='utf8')
    rep = ['<div dir="rtl">', '', '# מבנה המשנה לתוסף — דוח המרה', '',
           f'ששה סדרים, {sum(len(s["books"]) for s in sedarim)} מסכתות, {total_m} משניות. מסד: אוצריא (קריאה בלבד).', '',
           '| המסכת | הסדר | פרקים | משניות | רצף שלם |', '| ---: | ---: | ---: | ---: | ---: |'] + report + ['', '</div>']
    (ROOT / 'build' / 'structure-report.md').write_text('\n'.join(rep) + '\n', encoding='utf8')
    print('מסכתות', sum(len(s['books']) for s in sedarim), 'משניות', total_m, 'לא-שלמות', sum(1 for r in report if r.endswith('לא |')))


if __name__ == '__main__':
    main()
