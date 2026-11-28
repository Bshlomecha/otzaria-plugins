"""בניית נתוני «מקרא כמסורה»: נוסח 39 ספרי המקרא, אות באות כמסד.

    python -I build/build.py [--db <mikra39.db>] [--live <seforim.db>]

הכלי קורא את המסד בקריאה בלבד (mode=ro&immutable=1), וכותב לתוך src/data:
  books/NN.js     ספר לקובץ (NN = מזהה הספר במסד), נטען בתגית <script>
  index.js        רשימת הספרים לניווט
  divisions.js    החלוקות המסורתיות (עליות), מתוך ממיר ציוני המקור
  makor.json      המקור, המהדורה, הרישיון וגיבובי הספרים
  makor.js        אותם נתונים לדף (fetch לקובץ מקומי נחסם ב-file://)

הנוסח אינו משתנה כאן כלל: כל שורה נשמרת כ-[lineIndex, id, content] בדיוק
כמסד. «ידוד», הפסקאות והשוליים נעשים בשעת ההצגה בלבד.

הגיבוב של ספר: sha256 על "lineIndex\\tid\\tcontent\\n" לכל שורה לפי הסדר.
אחרי הכתיבה הכלי קורא את הקבצים שכתב, מפענח אותם ומשווה את הגיבובים
למסד. הציפייה: 39 מ-39 זהים. --live משווה גם למסד החי של אוצריא.
"""

import argparse
import hashlib
import json
import pathlib
import re
import sqlite3
import sys
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORK = ROOT.parent
SRC = ROOT / 'src'
DATA = SRC / 'data'
DEFAULT_DB = WORK / 'נתונים' / 'mikra39.db'
DIVISIONS = WORK / 'ממיר ציוני מקור' / 'data' / 'mikra-divisions.json'
# שני המודולים נכנסים לתוסף כמות שהם, מתיקיותיהם; עותק אחד של הלוגיקה.
MODULES = {
    'mikra-citation.js': WORK / 'ממיר ציוני מקור' / 'mikra-citation.js',
    'holy-name.js': WORK / 'שם הויה — ידוד' / 'holy-name.js',
}

EDITION = {
    'versionTitle': 'Miqra according to the Masorah',
    'heTitle': 'מקרא על פי המסורה',
    # המקור כרשום במסד אוצריא (book_version.versionSource); הדף מפנה לדף המהדורה.
    'versionSource': 'https://he.wikisource.org/wiki/%D7%9E%D7%A9%D7%AA%D7%9E%D7%A9:Dovi/%D7%9E%D7%A7%D7%A8%D7%90_%D7%A2%D7%9C_%D7%A4%D7%99_%D7%94%D7%9E%D7%A1%D7%95%D7%A8%D7%94',
    # הצהרת הרישיון והייחוס של המהדורה עצמה (מועתקת כלשונה ב-bdenckla/MAM-basics,
    # DATA-LICENSES.md), ותואמת את הרישיון שבתחתית דף המהדורה בוויקיטקסט.
    'preparedBy': 'אבי קדיש, על בסיס הפרויקט שהכין באתר ויקיטקסט, '
                  'ובעזרת תמיכה טכנית מכרעת מאת אראל סגל-הלוי ובנימין דנקלה',
    'attribution': 'ויקיטקסט',
    'attributionUrl': 'https://he.wikisource.org/wiki/%D7%9E%D7%A7%D7%A8%D7%90_%D7%A2%D7%9C_%D7%A4%D7%99_%D7%94%D7%9E%D7%A1%D7%95%D7%A8%D7%94#%D7%A8%D7%90%D7%A9',
    'license': 'CC BY-SA 4.0',
    'licenseUrl': 'https://creativecommons.org/licenses/by-sa/4.0/deed.he',
    'licenseStatement': 'https://github.com/bdenckla/MAM-basics/blob/main/DATA-LICENSES.md',
    'via': 'ספריא (Sefaria) ← אוצריא',
    'evidence': 'book_version במסד אוצריא 32: המהדורה העיקרית (priority 2.0) בכל 39 הספרים, '
                'ברישיון CC-BY-SA; ובנוסח עצמו סימוני mam-* של המהדורה.',
}

# מקור העליות: hebcal-leyning (דרך נתוני הממיר); נוסח הרישיון המלא ב-CREDITS.txt.
ALIYOT_SOURCE = {
    'name': 'hebcal-leyning',
    'url': 'https://github.com/hebcal/hebcal-leyning',
    'file': 'src/aliyot.json (fullkriyah)',
    'commit': 'dc3e46a15ccf4e1bdc9802e32d7c807ffb8065b5',
    'copyright': 'Copyright (c) 2020, hebcal',
    'license': 'BSD 2-Clause',
    'note': 'עד 18.10.2026 מקוד אוצריא (aliyot_index.g.dart); הוחלף בהכרעת הבעלים, '
            'אחרי השוואה: 378 מ-378 עליות זהות.',
}


def open_ro(path):
    uri = 'file:' + urllib.parse.quote(str(path).replace('\\', '/')) + '?mode=ro&immutable=1'
    return sqlite3.connect(uri, uri=True)


def book_hash(lines):
    h = hashlib.sha256()
    for index, line_id, content in lines:
        h.update(f'{index}\t{line_id}\t{content}\n'.encode('utf-8'))
    return h.hexdigest()


def bad_chars(text):
    """תווי בקרה (מלבד \\t\\n\\r) ומפרידי שורה של JS — אסורים בפלט."""
    return [hex(ord(c)) for c in text
            if (ord(c) < 0x20 and c not in '\t\n\r') or c in '  ']


def js_book(book, lines):
    head = {k: book[k] for k in ('id', 'title', 'order')}
    body = ',\n'.join(json.dumps(line, ensure_ascii=False) for line in lines)
    meta = json.dumps(head, ensure_ascii=False)[:-1]
    return (
        f'/* {book["title"]} — נוסח המסד כמות שהוא; אין לערוך ידנית (build/build.py). */\n'
        f'(window.MIKRA_BOOKS = window.MIKRA_BOOKS || {{}})[{book["id"]}] = '
        f'{meta}, "lines": [\n{body}\n]}};\n'
    )


def read_js_book(path):
    """מפענח קובץ ספר כפי שנכתב, בלי להריץ אותו: החלק שאחרי '= ' הוא JSON."""
    text = path.read_text(encoding='utf-8')
    m = re.search(r'\] = (\{.*\});\s*$', text, re.S)
    if not m:
        raise SystemExit(f'קובץ פגום: {path}')
    return json.loads(m.group(1)), text


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--db', default=str(DEFAULT_DB))
    ap.add_argument('--live', default=None, help='מסד אוצריא החי, להשוואה (אופציונלי)')
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')

    con = open_ro(args.db)
    meta = dict(con.execute('select k, v from meta'))
    divisions = json.loads(DIVISIONS.read_text(encoding='utf-8'))
    section_of = {b['name']: b.get('section') for b in divisions['books']}

    (DATA / 'books').mkdir(parents=True, exist_ok=True)
    books = []
    for book_id, title, order, total in con.execute(
            'select id, title, orderIndex, totalLines from book order by orderIndex'):
        lines = [list(r) for r in con.execute(
            'select lineIndex, id, content from line where bookId=? order by lineIndex', (book_id,))]
        if [l[0] for l in lines] != list(range(len(lines))):
            raise SystemExit(f'{title}: מספור השורות אינו רציף')
        if total and total != len(lines):
            raise SystemExit(f'{title}: totalLines={total} אך יש {len(lines)} שורות')
        book = {'id': book_id, 'title': title, 'order': order}
        name = f'{book_id:02d}.js'
        text = js_book(book, lines)
        bad = bad_chars(text)
        if bad:
            raise SystemExit(f'{title}: תווים אסורים בפלט {bad[:5]}')
        (DATA / 'books' / name).write_text(text, encoding='utf-8', newline='\n')
        books.append({
            **book,
            'section': section_of.get(title),
            'file': f'data/books/{name}',
            'lines': len(lines),
            'sha256': book_hash(lines),
            'bytes': len(text.encode('utf-8')),
        })

    missing = [b['title'] for b in books if not b['section']]
    if missing:
        raise SystemExit(f'ספרים בלי חלק (תורה/נביאים/כתובים): {missing}')

    # בדיקת הזהות: קוראים את מה שנכתב ומשווים למסד.
    identical = 0
    for b in books:
        data, _ = read_js_book(SRC / b['file'])
        if data['id'] == b['id'] and book_hash(data['lines']) == b['sha256']:
            identical += 1
        else:
            print('לא זהה:', b['title'])

    live_report = None
    if args.live:
        import zstandard
        live = open_ro(args.live)
        zd = zstandard.ZstdCompressionDict(live.execute('select dict from zstd_dict').fetchone()[0])
        dctx = zstandard.ZstdDecompressor(dict_data=zd)
        same = 0
        for b in books:
            rows = live.execute(
                'select l.lineIndex, l.id, lc.content from line l join line_content lc on lc.id=l.id '
                'where l.bookId=? order by l.lineIndex', (b['id'],)).fetchall()
            lines = [[i, lid, dctx.decompress(c).decode('utf-8')] for i, lid, c in rows]
            same += book_hash(lines) == b['sha256']
        live_db = dict(live.execute('select key, value from schema_meta'))
        live_report = {'db_version': live_db.get('db_version'), 'identicalBooks': same}

    makor = {
        'name': 'מקרא כמסורה — נוסח הספרים',
        'db': {k: meta.get(k) for k in ('db_version', 'project_commit', 'corpus_seal')},
        'edition': EDITION,
        'aliyot': ALIYOT_SOURCE,
        'hash': 'sha256 על "lineIndex\\tid\\tcontent\\n" לכל שורה לפי הסדר',
        'lineFormat': '[lineIndex, id, content] — מזהי השורות המקוריים של המסד',
        'books': books,
        'totalLines': sum(b['lines'] for b in books),
        'liveCheck': live_report,
    }
    (DATA / 'makor.json').write_text(
        json.dumps(makor, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    (DATA / 'makor.js').write_text(
        '/* נוצר בידי build/build.py */\nwindow.MIKRA_MAKOR = '
        + json.dumps(makor, ensure_ascii=False) + ';\n', encoding='utf-8', newline='\n')
    index = [{k: b[k] for k in ('id', 'title', 'order', 'section', 'file', 'lines')} for b in books]
    (DATA / 'index.js').write_text(
        '/* נוצר בידי build/build.py */\nwindow.MIKRA_INDEX = '
        + json.dumps(index, ensure_ascii=False) + ';\n', encoding='utf-8', newline='\n')
    (DATA / 'divisions.js').write_text(
        '/* מתוך ממיר ציוני המקור, data/mikra-divisions.json; נוצר בידי build/build.py */\n'
        'window.MIKRA_DIVISIONS = ' + json.dumps(divisions, ensure_ascii=False) + ';\n',
        encoding='utf-8', newline='\n')

    for name, source in MODULES.items():
        data = source.read_bytes()
        (SRC / name).write_bytes(data)
        if (SRC / name).read_bytes() != data:
            raise SystemExit(f'העתקת {name} נכשלה')

    total_bytes = sum(b['bytes'] for b in books)
    print(f'ספרים: {len(books)} · שורות: {makor["totalLines"]} · גודל הנוסח: {total_bytes / 1e6:.2f} מ"ב')
    print(f'זהים למסד: {identical} מתוך {len(books)}')
    if live_report:
        print(f'זהים למסד החי ({live_report["db_version"]}): {live_report["identicalBooks"]} מתוך {len(books)}')
    if identical != len(books) or (live_report and live_report['identicalBooks'] != len(books)):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
