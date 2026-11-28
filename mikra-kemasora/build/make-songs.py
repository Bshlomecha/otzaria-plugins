"""צורות השירה: src/data/songs.js מתוך דפי «צורת השיר» של מקרא על פי המסורה.

    python -I build/make-songs.py [--db <mikra39.db>]

המקור: build/third_party/mam-song-layouts/*-layout.mediawiki — שמונה דפים מן
bdenckla/MAM-basics, ‏in/mam-ws-special, בקומיט שב-COMMIT.txt (CC BY-SA 4.0,
ייחוס לוויקיטקסט). הורדו בהיתר הבעלים, 18 באוקטובר 2026.

מן הדפים נלקחת הצורה בלבד: השורות, התאים, יישורם ורוחבם, והמילים שבכל תא.
הנוסח עצמו נשאר זה שבמסד, אות באות. כל תא מאותר בנוסח לפי רצף האותיות שבו
(בלי ניקוד, טעמים וסימנים): הכלי מחפש את רצף האותיות של השיר כולו ברצף
האותיות של הספר, ומוצא לכל תא את [שורה, אות] של תחילתו ושל סופו.

האותיות נספרות בדיוק כמו בזמן ההצגה (app.js): בלי מספר הפסוק, בלי סימוני
{פ}/{ס}, ובלי הערות המהדורה; כתיב וקרי — שניהם.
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
SRC_DIR = ROOT / 'build' / 'third_party' / 'mam-song-layouts'
DEFAULT_DB = ROOT.parent / 'נתונים' / 'mikra39.db'
OUT = ROOT / 'src' / 'data' / 'songs.js'

SONGS = [
    # (מזהה, שם, ספר, קובץ)
    ('song-sea', 'שירת הים', 'שמות', 'song-sea-layout.mediawiki'),
    ('song-haazinu', 'שירת האזינו', 'דברים', 'song-haazinu-layout.mediawiki'),
    ('canaan-kings', 'מלכי כנען', 'יהושע', 'canaan-kings-layout.mediawiki'),
    ('song-deborah', 'שירת דבורה', 'שופטים', 'song-deborah-layout.mediawiki'),
    ('song-david', 'שירת דוד', 'שמואל ב', 'song-david-layout.mediawiki'),
    ('song-asaph', 'שירת אסף', 'דברי הימים א', 'song-asaph-layout.mediawiki'),
    ('song-times', 'שירת העתים', 'קהלת', 'song-times-layout.mediawiki'),
    ('ten-sons-haman', 'עשרת בני המן', 'אסתר', 'ten-sons-haman-layout.mediawiki'),
]

LETTER = re.compile('[א-ת]')
PASEQ = ' ׀'


# ── תבניות הוויקי ──────────────────────────────────────────────

def split_args(inner):
    """«שם|א|ב» ← [שם, א, ב], בלי לפצל בתוך תבניות או קישורים מקוננים."""
    parts, depth, cur, i = [], 0, '', 0
    while i < len(inner):
        two = inner[i:i + 2]
        if two in ('{{', '[['):
            depth += 1
            cur += two
            i += 2
            continue
        if two in ('}}', ']]'):
            depth -= 1
            cur += two
            i += 2
            continue
        if inner[i] == '|' and depth == 0:
            parts.append(cur)
            cur = ''
        else:
            cur += inner[i]
        i += 1
    parts.append(cur)
    return parts


def find_close(text, start):
    """מיקום ה-«}}» שסוגר את «{{» שב-start."""
    depth, i = 0, start
    while i < len(text):
        if text.startswith('{{', i):
            depth += 1
            i += 2
            continue
        if text.startswith('}}', i):
            depth -= 1
            i += 2
            if depth == 0:
                return i
            continue
        i += 1
    raise ValueError('תבנית לא נסגרה')


UNKNOWN = set()


def expand(text):
    """הטקסט שמוצג במקום התבניות — האותיות והסימנים בלבד, בלי הערות."""
    out, i = '', 0
    while i < len(text):
        if text.startswith('{{', i):
            end = find_close(text, i)
            args = split_args(text[i + 2:end - 2])
            name = args[0].strip()
            out += template(name, args[1:])
            i = end
            continue
        out += text[i]
        i += 1
    return out


def template(name, args):
    if name == 'מ:פסוק-שירה':
        return f'\x01{args[2]}\x02' if len(args) >= 3 else ''  # סימן תחילת פסוק, לאימות
    if name in ('מ:פסק', 'מ:לגרמיה'):
        return PASEQ
    if name in ('מ:אות-ק', 'מ:אות-ג', 'נוסח'):
        return expand(args[0]) if args else ''
    if name == 'כו"ק':  # כתיב ואחריו קרי — כמו במסד
        return ' '.join(expand(a) for a in args[:2])
    if name == 'קו"כ':  # קרי ואחריו כתיב (הפרמטרים: כתיב, קרי) — כמו במסד
        return ' '.join(expand(a) for a in reversed(args[:2]))
    if name == 'קמץ':
        named = dict(a.split('=', 1) for a in args if '=' in a)
        return expand(named.get('ד') or (args[0] if args else ''))
    if name == 'מ:ירושלם':
        return ''.join(expand(a) for a in args)
    if name == 'גודל גופן':
        return expand(args[1]) if len(args) > 1 else ''
    if name in ('הערה', 'עוגן בשורה', 'קק', 'פפ-שורה', 'ססס', 'סס', 'פפפ',
                'מ:יישור-בשני-הצדדים', 'מ:יישור-בשני-הצדדים-סוף'):
        return ''
    UNKNOWN.add(name)
    return ''


# ── הטבלה ──────────────────────────────────────────────────────

ATTR = re.compile(r'^\s*(?:[a-z]+=[^|]*?)+\s*$')


def parse_table(page):
    body = page.split('<קטע התחלה=צורת-השיר/>', 1)[1].split('<קטע סוף=צורת-השיר/>', 1)[0]
    body = re.sub(r'<!--.*?-->', '', body, flags=re.S)
    body = re.sub(r'<קטע [^>]*/>', '', body)
    rows, row = [], None
    for raw in body.split('\n'):
        line = raw.rstrip()
        if line.startswith('{|') or line.startswith('|}'):
            continue
        if line.startswith('|-'):
            if row is not None:
                rows.append(row)
            row = []
            continue
        if not line.startswith('|') or row is None:
            continue
        rest = line[1:]
        parts = split_args(rest)
        attrs, content = '', rest
        if len(parts) > 1 and ATTR.match(parts[0]):
            attrs, content = parts[0], '|'.join(parts[1:])
        align = (re.search(r'align=(\w+)', attrs) or [None, 'right'])[1]
        width = re.search(r'width=(\d+)%', attrs)
        text = expand(content)
        row.append({
            'align': align,
            'width': int(width.group(1)) if width else None,
            'text': text,
            # סימני הפסוק (\x01…\x02) נושאים את מספר הפסוק באותיות — אינם בספירה
            'letters': ''.join(LETTER.findall(re.sub('\x01[^\x02]*\x02', '', text))),
            'verses': re.findall('\x01([^\x02]*)\x02', text),
        })
    if row:
        rows.append(row)
    return rows


# ── הנוסח שבמסד ────────────────────────────────────────────────

VERSE_PREFIX = re.compile(r'^((?:\s*<[^>]+>)*)\s*\([א-ת\'"׳״]{1,5}\)\s*')


def display_letters(html):
    """האותיות שמוצגות בשורה — כמו הספירה ב-app.js."""
    h = VERSE_PREFIX.sub(lambda m: m.group(1) or '', html, count=1)
    h = re.sub(r'<i class="footnote">.*?</i>', '', h, flags=re.S)
    h = re.sub(r'<sup class="footnote-marker">[^<]*</sup>', '', h)
    h = re.sub(r'<span class="mam-spi-(?:pe|samekh|invnun)">[^<]*</span>', '', h)
    h = re.sub(r'<[^>]+>', '', h)
    return ''.join(LETTER.findall(h))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--db', default=str(DEFAULT_DB))
    args = ap.parse_args()
    sys.stdout.reconfigure(encoding='utf-8')
    con = sqlite3.connect('file:' + urllib.parse.quote(str(args.db).replace('\\', '/')) + '?mode=ro&immutable=1', uri=True)
    commit = (SRC_DIR / 'COMMIT.txt').read_text(encoding='utf-8').strip()

    songs, problems = [], []
    for sid, name, book_title, fname in SONGS:
        raw = (SRC_DIR / fname).read_bytes()
        rows = parse_table(raw.decode('utf-8'))
        book_id = con.execute('select id from book where title=?', (book_title,)).fetchone()[0]
        lines = con.execute('select lineIndex, content from line where bookId=? order by lineIndex', (book_id,)).fetchall()
        # רצף האותיות של הספר, ולכל אות — [שורה, מספר האות בשורה]
        stream, where = [], []
        for idx, content in lines:
            if content.lstrip().startswith('<h'):
                continue
            for k, ch in enumerate(display_letters(content)):
                stream.append(ch)
                where.append((idx, k))
        stream = ''.join(stream)
        song = ''.join(c['letters'] for r in rows for c in r)
        at = stream.find(song)
        if at < 0 or stream.find(song, at + 1) >= 0:
            # היכן נפרדו: ההתאמה הארוכה ביותר מתחילת השיר
            best = 0
            for n in range(len(song), 0, -1):
                if stream.find(song[:n]) >= 0:
                    best = n
                    break
            problems.append(f'{name}: הצורה אינה תואמת לנוסח (תאמו {best} מתוך {len(song)} אותיות; '
                            f'בצורה: «{song[best:best + 20]}»)')
            continue
        pos = at
        out_rows = []
        for r in rows:
            cells = []
            for c in r:
                n = len(c['letters'])
                cell = {'align': c['align']}
                if c['width']:
                    cell['width'] = c['width']
                if n:
                    cell['from'] = list(where[pos])
                    last = where[pos + n - 1]
                    cell['to'] = [last[0], last[1] + 1]
                cells.append(cell)
                pos += n
            out_rows.append(cells)
        first, last = where[at], where[at + len(song) - 1]
        songs.append({
            'id': sid, 'name': name, 'bookId': book_id, 'book': book_title,
            'from': list(first), 'to': [last[0], last[1] + 1],
            'rows': out_rows,
            'source': {'file': fname, 'sha256': hashlib.sha256(raw).hexdigest()},
        })
        print(f'{name}: {len(out_rows)} שורות, {len(song)} אותיות, שורות {first[0]}–{last[0]}')

    if UNKNOWN:
        problems.append('תבניות לא מוכרות: ' + ', '.join(sorted(UNKNOWN)))
    for p in problems:
        print('בעיה:', p)
    doc = {
        'about': 'צורות השירה לפי «מקרא על פי המסורה» (ויקיטקסט), CC BY-SA 4.0; מן bdenckla/MAM-basics, in/mam-ws-special',
        'commit': commit,
        'cell': '[lineIndex, אות] — from כולל, to לא כולל; אותיות בלי ניקוד, טעמים, מספר פסוק, סימוני {פ}/{ס} והערות',
        'songs': songs,
    }
    OUT.write_text('/* נוצר בידי build/make-songs.py; אין לערוך ידנית */\nwindow.MIKRA_SONGS = '
                   + json.dumps(doc, ensure_ascii=False) + ';\n', encoding='utf-8', newline='\n')
    print(OUT, len(songs), 'שירות')
    if problems:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
