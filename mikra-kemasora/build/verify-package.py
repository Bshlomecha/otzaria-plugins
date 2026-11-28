"""מדידה בפלט הבנוי, ולא בתיקיית העבודה.

    python -I build/verify-package.py <file.otzplugin>

הכלי פותח את הארכיון ומריץ עליו את הבדיקות הבאות:
- testzip.
- המניפסט בשורש, והגרסה שבו.
- אין קבצים מעבר לרשימה הצפויה.
אחר כך הוא מחלץ לתיקייה זמנית חדשה ובודק את החילוץ:
- node --check לכל קובץ JS.
- סריקת תווי בקרה.
- גיבובי 39 הספרים מול makor.json שבחבילה, ומול המסד.
"""

import hashlib
import json
import pathlib
import re
import sqlite3
import subprocess
import sys
import tempfile
import urllib.parse
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DB = ROOT.parent / 'נתונים' / 'mikra39.db'
EXPECTED_TOP = {
    'manifest.json', 'index.html', 'app.css', 'app.js', 'host.js', 'mikra-structure.js',
    'mikra-citation.js', 'holy-name.js', 'mikra-commentary.js', 'CREDITS.txt', 'icon/icon.png',
    'data/index.js', 'data/divisions.js', 'data/makor.js', 'data/makor.json', 'data/songs.js', 'data/readings.js', 'data/erech.js', 'data/bookinfo.js', 'data/dorot.js', 'dorot.html',
    'fonts/drugulinclm-bold-webfont.ttf', 'data/font-drugulin.js',
    'assets/mikra-mark.png', 'assets/mikra-wordmark.png',
}


def book_hash(lines):
    h = hashlib.sha256()
    for index, line_id, content in lines:
        h.update(f'{index}\t{line_id}\t{content}\n'.encode('utf-8'))
    return h.hexdigest()


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    package = pathlib.Path(sys.argv[1])
    problems = []
    with zipfile.ZipFile(package) as z:
        bad = z.testzip()
        if bad:
            problems.append(f'testzip: {bad}')
        names = {n.replace('\\', '/') for n in z.namelist() if not n.endswith('/')}
        manifest = json.loads(z.read('manifest.json').decode('utf-8'))
        books = {n for n in names if re.fullmatch(r'data/books/\d\d\.js', n)}
        extra = names - EXPECTED_TOP - books
        missing = EXPECTED_TOP - names
        if extra:
            problems.append(f'קבצים מיותרים: {sorted(extra)}')
        if missing:
            problems.append(f'קבצים חסרים: {sorted(missing)}')
        if len(books) != 39:
            problems.append(f'קובצי ספרים: {len(books)}')
        with tempfile.TemporaryDirectory(prefix='mikra-pkg-') as tmp:
            out = pathlib.Path(tmp)
            for info in z.infolist():
                target = (out / info.filename.replace('\\', '/')).resolve()
                if not str(target).startswith(str(out.resolve())):
                    problems.append(f'נתיב חשוד: {info.filename}')
                    continue
                if info.is_dir():
                    continue
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(z.read(info))
            # תחביר ותווי בקרה
            for js in sorted(out.rglob('*.js')):
                r = subprocess.run(['node', '--check', str(js)], capture_output=True, text=True)
                if r.returncode != 0:
                    problems.append(f'node --check: {js.relative_to(out)}')
            for f in sorted(list(out.rglob('*.js')) + list(out.rglob('*.html')) + list(out.rglob('*.css'))
                            + list(out.rglob('*.json')) + list(out.rglob('*.txt'))):
                text = f.read_text(encoding='utf-8')
                ctrl = [hex(ord(c)) for c in text if ord(c) < 0x20 and c not in '\t\n\r']
                if ctrl:
                    problems.append(f'תווי בקרה ב-{f.relative_to(out)}: {ctrl[:3]}')
            # גיבובים: מול makor.json שבחבילה, ומול המסד
            makor = json.loads((out / 'data' / 'makor.json').read_text(encoding='utf-8'))
            uri = 'file:' + urllib.parse.quote(str(DB).replace('\\', '/')) + '?mode=ro&immutable=1'
            con = sqlite3.connect(uri, uri=True)
            same_makor = same_db = 0
            for b in makor['books']:
                text = (out / b['file']).read_text(encoding='utf-8')
                data = json.loads(re.search(r'\] = (\{.*\});\s*$', text, re.S).group(1))
                h = book_hash(data['lines'])
                same_makor += h == b['sha256']
                rows = con.execute('select lineIndex, id, content from line where bookId=? order by lineIndex',
                                   (b['id'],)).fetchall()
                same_db += h == book_hash(rows)
    size = package.stat().st_size
    print(f'חבילה: {package.name} · {size / 1e6:.2f} מ"ב · קבצים: {len(names)} · גרסה: {manifest["version"]}')
    print(f'גיבובים: זהים ל-makor.json {same_makor}/39 · זהים למסד {same_db}/39')
    if same_makor != 39 or same_db != 39:
        problems.append('גיבובים')
    if problems:
        print('בעיות:')
        for p in problems:
            print(' -', p)
        raise SystemExit(1)
    print('הכול תקין: testzip, מניפסט בשורש, אין קבצים מיותרים, node --check, אפס תווי בקרה.')


if __name__ == '__main__':
    main()
