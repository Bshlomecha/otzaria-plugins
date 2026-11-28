"""וקטורי הבדיקה המשותפים: tests/vectors/mikra-structure.json.

    python -I build/make-vectors.py [--db <mikra39.db>]

אותם וקטורים רצים בבדיקות ה-JS של התוסף (tests/structure.test.js) ובבדיקות
ה-Dart של התיקון באוצריא, כדי שהתוסף והאפליקציה לא ייפרדו בהתנהגותם.

הקלט: פרוסות של שורות אמיתיות מן המסד, [lineIndex, id, content] כמות שהן.
כל פרוסה מתחילה בשורת הספר ובשורת הפרק, כדי שהמבנה ייקרא נכון.
הציפיות כתובות כאן ביד, ונבדקו מול הנוסח; הן ממופות לפי lineIndex המקורי.
"""

import argparse
import json
import pathlib
import sqlite3
import sys
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEFAULT_DB = ROOT.parent / 'נתונים' / 'mikra39.db'
OUT = ROOT / 'tests' / 'vectors' / 'mikra-structure.json'

# (שם, ספר, שורת הפרק, טווח השורות, עוגנים לאימות הפרוסה, ציפיות)
CASES = [
    {
        'name': 'בראשית א–ב: גליון, פרשה ועלייה, ופתוחות בסוף פסוק',
        'book': 'בראשית', 'bookId': 1, 'withDivisions': True,
        'chapterLine': None, 'from': 0, 'to': 40,
        'anchors': {2: '(א)', 34: '(א)', 37: '(ד)'},
        'expect': {
            'gutter': {'2': 'א:א', '3': 'ב', '34': 'ב:א', '37': 'ד'},
            'division': {'2': ['בראשית', 'ראשון'], '37': [None, 'שני']},
            'endsParagraph': {'5': False, '6': True, '9': True, '36': True},
            'citation': {'36': ['בראשית', 'ראשון'], '37': ['בראשית', 'שני']},
            'firstParagraphs': [[2, 3, 4, 5, 6], [7, 8, 9]],
        },
    },
    {
        'name': 'בראשית לה, כב: פתוחה באמצע פסוק (אחד מ-24 מקומות) — הפסקה נחתכת בתוך הפסוק',
        'book': 'בראשית', 'bookId': 1, 'withDivisions': False,
        'chapterLine': 'פרק לה', 'from': 1068, 'to': 1070,
        'anchors': {1068: '(כא)', 1069: '(כב)', 1070: '(כג)'},
        'expect': {
            'gutter': {'1069': 'כב'},
            'pieces': {'1069': [True, False]},
            'endsParagraph': {'1069': False},
            'paragraphsWithLine': {'1069': 2},
        },
    },
    {
        # פתוחה בסוף פסוק שאחריה רק הערת מהדורה (על הפתוחה עצמה): זו פתוחה בסוף
        # פסוק, וההערה נשארת בסופו. שלושה מקומות: שמות לג, כג; ויקרא ז, כא ו-כז.
        'name': 'ויקרא ז, כא: פתוחה בסוף פסוק ואחריה הערת מהדורה — חיתוך אחרי הפסוק, וההערה בסופו',
        'book': 'ויקרא', 'bookId': 3, 'withDivisions': False,
        'chapterLine': 'פרק ז', 'from': 162, 'to': 163,
        'anchors': {162: '(כא)', 163: '(כב)'},
        'expect': {
            'gutter': {'162': 'ז:כא', '163': 'כב'},
            'endsParagraph': {'162': True},
            'pieces': {'162': [True]},
            'paragraphsWithLine': {'162': 1},
            'firstParagraphs': [[162], [163]],
        },
    },
    {
        'name': 'שמות כ, יג–יד: סתומות באמצע פסוק — ריווח ברצף, בלי חיתוך',
        'book': 'שמות', 'bookId': 2, 'withDivisions': False,
        'chapterLine': 'פרק כ', 'from': 551, 'to': 554,
        'anchors': {552: '(יג)', 553: '(יד)'},
        'expect': {
            'gaps': {'552': 4, '553': 1},
            'pieces': {'552': [False], '553': [True]},
            'endsParagraph': {'552': False, '553': True},
        },
    },
    {
        'name': 'במדבר י, לה–לו: נו"ן הפוכה, ופתוחה אחריה',
        'book': 'במדבר', 'bookId': 4, 'withDivisions': False,
        'chapterLine': 'פרק י', 'from': 429, 'to': 430,
        'anchors': {429: '(לה)', 430: '(לו)'},
        'expect': {
            # בפרוסה, לה הוא הפסוק הראשון אחרי שורת הפרק, ולכן הפרק מוצג בו.
            'gutter': {'429': 'י:לה', '430': 'לו'},
            'endsParagraph': {'429': False, '430': True},
        },
    },
    {
        'name': 'יהושע כא, לו: פסוק שאין בו כתוב במהדורה — עדיין פסוק',
        'book': 'יהושע', 'bookId': 6, 'withDivisions': False,
        'chapterLine': 'פרק כא', 'from': 586, 'to': 588,
        'anchors': {587: '(לו)'},
        'expect': {
            'verse': {'587': [21, 36]},
            'gutter': {'587': 'לו'},
        },
    },
    {
        # הפגם שמצא הבעלים ב-0.1.2: ריווח הסתומה (אז inline-block) עבר לראש השורה
        # הבאה, ושורות לא הגיעו לקו הימני. markAttached ו-gapIsSpace — לתוסף
        # בלבד (בתיקון באוצריא הסתומה מצוירת אחרת).
        'name': 'בראשית מו, כז–כט: סתומה בסוף פסוק — הסימון צמוד, והריווח רווח רגיל',
        'book': 'בראשית', 'bookId': 1, 'withDivisions': False,
        'chapterLine': 'פרק מו', 'from': 1460, 'to': 1462,
        'anchors': {1460: '(כז)', 1461: '(כח)', 1462: '(כט)'},
        'expect': {
            'gutter': {'1460': 'מו:כז', '1461': 'כח'},
            'gaps': {'1460': 1},
            'endsParagraph': {'1460': False},
            'markAttached': {'1460': True},
            'gapIsSpace': {'1460': True},
        },
    },
    {
        'name': 'תהילים א: מחוץ לתורה — פרק ופסוק, בלי פרשות ועליות',
        'book': 'תהילים', 'bookId': 28, 'withDivisions': True,
        'chapterLine': None, 'from': 0, 'to': 4,
        'anchors': {2: '(א)'},
        'expect': {
            'gutter': {'2': 'א:א', '3': 'ב'},
            'citation': {'2': None},
        },
    },
]

COPY_TEXT = [
    ['אֶחָֽד׃ {פ}\nוַיֹּאמֶר', 'אֶחָֽד׃\nוַיֹּאמֶר'],
    ['עָקֵֽב׃ {ס}    אֶֽל־הָאִשָּׁה', 'עָקֵֽב׃ אֶֽל־הָאִשָּׁה'],
    ['  וְהָאָרֶץ  ', 'וְהָאָרֶץ'],
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--db', default=str(DEFAULT_DB))
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')
    uri = 'file:' + urllib.parse.quote(str(args.db).replace('\\', '/')) + '?mode=ro&immutable=1'
    con = sqlite3.connect(uri, uri=True)
    meta = dict(con.execute('select k, v from meta'))
    divisions = json.loads((ROOT / 'src' / 'data' / 'divisions.js').read_text(encoding='utf-8')
                           .split('window.MIKRA_DIVISIONS = ', 1)[1].rstrip().rstrip(';'))
    by_name = {b['name']: b for b in divisions['books']}

    cases = []
    for case in CASES:
        rows = {r[0]: list(r) for r in con.execute(
            'select lineIndex, id, content from line where bookId=? order by lineIndex', (case['bookId'],))}
        picked = [rows[0]]  # שורת הספר
        if case['chapterLine']:
            chapter = [r for r in rows.values() if r[2] == f'<h2>{case["chapterLine"]}</h2>']
            if len(chapter) != 1:
                raise SystemExit(f'{case["name"]}: שורת הפרק לא נמצאה')
            picked.append(chapter[0])
        for i in range(case['from'], case['to'] + 1):
            if rows[i] not in picked:
                picked.append(rows[i])
        for index, prefix in case['anchors'].items():
            if not rows[index][2].startswith(prefix):
                raise SystemExit(f'{case["name"]}: שורה {index} אינה {prefix}')
        cases.append({
            'name': case['name'],
            'book': case['book'],
            'divisions': by_name[case['book']] if case['withDivisions'] else None,
            'lines': picked,
            'expect': case['expect'],
        })

    OUT.parent.mkdir(parents=True, exist_ok=True)
    doc = {
        'about': 'וקטורי בדיקה משותפים לתוסף «המקרא כמסורה» ולתיקון המקרא באוצריא. '
                 'הקלט: שורות המסד כמות שהן; הציפיות לפי lineIndex המקורי.',
        'source': {k: meta.get(k) for k in ('db_version', 'corpus_seal', 'project_commit')},
        'rules': {
            'gutter': 'פרק:פסוק בפסוק הראשון אחרי שורת הפרק (בפרוסה — גם כשאינו א), '
                      'ואחרת הפסוק לבדו; באותיות, בלי גרשיים',
            'division': '[פרשה או null, עלייה] בשורה שבה העלייה מתחילה',
            'endsParagraph': 'הפסוק מסתיים בפתוחה',
            'pieces': 'קטעי הפסוק בתצוגה רציפה; true — הקטע מסתיים בפתוחה',
            'gaps': 'מספר ריווחי הסתומה בפסוק',
            'citation': '[פרשה, עלייה] שהשורה בתוכן, או null',
            'firstParagraphs': 'השורות של הפסקאות הראשונות',
            'paragraphsWithLine': 'במספר פסקאות מופיעה השורה (פתוחה באמצע פסוק: 2)',
            'verse': '[פרק, פסוק]',
            'markAttached': 'תוסף בלבד: כל סימון {פ}/{ס} בא אחרי רווח קשיח, ולא אחרי רווח שבור',
            'gapIsSpace': 'תוסף בלבד: ריווח הסתומה הוא רווח רגיל אחד (שנבלע בשבירת שורה), ולא תיבה',
        },
        'cases': cases,
        'copyText': COPY_TEXT,
    }
    OUT.write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(OUT, '—', len(cases), 'מקרים,', sum(len(c['lines']) for c in cases), 'שורות')


if __name__ == '__main__':
    main()
