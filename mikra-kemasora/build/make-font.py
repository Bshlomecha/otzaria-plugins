# -*- coding: utf-8 -*-
"""גופן הגליון בבסיס 64: src/fonts/drugulinclm-bold-webfont.ttf ← src/data/font-drugulin.js.

באוצריא הדף נטען מ-file://, ושם גופן שנטען ב-url() מקובץ סמוך עלול להיחסם
(מקור null), בלי שגיאה גלויה. לכן הגופן — אותם בתים בדיוק — נטען גם מ-<script>,
כמו הספרים, ונבנה ב-new FontFace(שם, ArrayBuffer) שב-app.js. קובץ ה-TTF נשאר
בתוסף כמות שהוא (GPL v2 — CREDITS.txt).

הפעלה:  python -I build/make-font.py
"""
import base64
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FONT = ROOT / 'src' / 'fonts' / 'drugulinclm-bold-webfont.ttf'
OUT = ROOT / 'src' / 'data' / 'font-drugulin.js'


def main():
    raw = FONT.read_bytes()
    data = {
        'family': 'Drugulin CLM',
        'file': 'fonts/' + FONT.name,
        'bytes': len(raw),
        'sha256': hashlib.sha256(raw).hexdigest(),
        'base64': base64.b64encode(raw).decode('ascii'),
    }
    OUT.write_text(
        '/* נוצר בידי build/make-font.py; אין לערוך ידנית. גופן הגליון, Drugulin CLM Bold\n'
        '   (Culmus, GPL v2 — CREDITS.txt): אותם בתים כמו ' + data['file'] + ', בבסיס 64. */\n'
        'window.MIKRA_FONT_DRUGULIN = ' + json.dumps(data, ensure_ascii=False) + ';\n',
        encoding='utf-8', newline='\n',
    )
    print(OUT, data['bytes'], 'בתים', data['sha256'])


if __name__ == '__main__':
    main()
