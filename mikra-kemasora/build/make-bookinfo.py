# -*- coding: utf-8 -*-
"""«מקור נפתח» ← «מקרא כמסורה»: המידע על 39 ספרי המקרא, לחלון הפנימי שליד כותרת הספר (הבעלים, 18–19.11).

    python -I build/make-bookinfo.py [<mikra_books_info.json>]

קלט: `גירסת ביקורת/1353טז — ייצוא המקרא/mikra_books_info.json` — ייצוא חד־כיווני של «מקור נפתח» (`export_mikra_info.py`), שנבנה בכל בנייה שלה.
פלט: `src/data/bookinfo.js` — `window.MIKRA_BOOKINFO = {meta, books: {id: {short, long, author, aq}}}`.
אין תלות בזמן ריצה: התוסף אינו קורא ל«מקור נפתח»; הנתון נארז כמות שהוא. אין לערוך את הפלט ידנית.
"""
import io
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
PROJECT = ROOT.parent.parent.parent
SRC = PROJECT / 'גירסת ביקורת' / '1353טז — ייצוא המקרא' / 'mikra_books_info.json'
OUT = ROOT / 'src' / 'data' / 'bookinfo.js'


def main():
    src = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else SRC
    d = json.loads(src.read_text(encoding='utf-8'))
    books = {}
    for b in d['books']:
        books[b['id']] = {'short': b['short'], 'long': b['long'], 'author': b['author'], 'aq': b['aq'], 'qb': b.get('qb')}
    meta = {'מקור': 'מקור נפתח', 'גרסה': d['_meta']['גרסה'], 'חותם הקורפוס': d['_meta']['חותם הקורפוס']}
    body = json.dumps({'meta': meta, 'books': books}, ensure_ascii=False, separators=(',', ':'))
    OUT.write_text('/* נוצר בידי build/make-bookinfo.py מ«מקור נפתח» %s; אין לערוך ידנית. */\nwindow.MIKRA_BOOKINFO = %s;\n'
                   % (meta['גרסה'], body), encoding='utf-8', newline='\n')
    print('ספרים', len(books), 'גרסת «מקור נפתח»', meta['גרסה'], 'בתים', OUT.stat().st_size)


main()
