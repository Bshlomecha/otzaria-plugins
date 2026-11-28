# -*- coding: utf-8 -*-
"""מדור «קורא הדורות» (פריט 1409; הבעלים 24.11: «תקבל את המכתב מ1409 ותצרף לתוסף 'מקרא כמסורה' — מדור 'קורא הדורות'»).

קורא (בלבד) את מסירת חלון 1409, וכותב שני קבצים בתוסף:
  src/data/dorot.js — התאריכים לצד הכתוב: רק `verses` (ההצמדות הוודאיות), ולא ההצעות שלא הוכרעו.
                      המפתח `<bookId>:<פרק>:<פסוק>`; מקום ברמת פרק — פסוק א שלו (בראש הפרק).
  src/dorot.html    — הסרגל הכרונולוגי, עותק של אב־הטיפוס של 1409 כמות שהוא.
הרצה מן התיקייה `המקרא כמסורה`:  python -X utf8 build/make-dorot.py
"""
import json
import os
import re
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
PLG = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(PLG, '..', '..', '..'))
SRC = os.path.join(ROOT, 'חלונות', '1409-מקרא-וסרגל-כרונולוגי')

GEM = dict(zip('אבגדהוזחטיכלמנסעפצקרשת', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 200, 300, 400]))


def num(s):
    s = re.sub('[״׳"\'\\s]', '', s)
    if not s or any(c not in GEM for c in s):
        raise ValueError('אינו מספר עברי: %r' % s)
    return sum(GEM[c] for c in s)


def main():
    d = json.load(open(os.path.join(SRC, 'netinat_1409.json'), encoding='utf-8'))
    out, n = {}, 0
    for v in d['verses']:
        parts = [p.strip() for p in v['heRef'].split(',')]
        ch = num(parts[1])
        vs = num(parts[2]) if len(parts) > 2 else 1
        if (v['level'] == 'פרק') != (len(parts) == 2):
            raise ValueError('רמה וציון אינם מתאימים: %s' % v['heRef'])
        k = '%d:%d:%d' % (v['bookId'], ch, vs)
        for e in v['events']:
            row = {'y': e['heb'], 't': e['title'], 'lv': v['level'], 'ln': e['line']}
            if row not in out.setdefault(k, []):
                out[k].append(row)
                n += 1
    js = ('/* נוצר בידי build/make-dorot.py — «נתינת הדורות על סדר הדורות» (המהדורה המתוקנת, 1406), מסירת חלון 1409. '
          'רק ההצמדות הוודאיות. */\nwindow.MIKRA_DOROT = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
    open(os.path.join(PLG, 'src', 'data', 'dorot.js'), 'w', encoding='utf-8', newline='\n').write(js)
    # הבעלים 25.11: «קורא הדורות», ולא «סרגל כרונולוגי»
    h = open(os.path.join(SRC, 'סרגל כרונולוגי — אב-טיפוס.html'), encoding='utf-8').read().replace('סרגל כרונולוגי', 'קורא הדורות')
    open(os.path.join(PLG, 'src', 'dorot.html'), 'w', encoding='utf-8', newline='\n').write(h)
    print('מקומות: %d · תאריכים: %d · סרגל: %d KB' % (len(out), n, os.path.getsize(os.path.join(PLG, 'src', 'dorot.html')) // 1024))


if __name__ == '__main__':
    main()
