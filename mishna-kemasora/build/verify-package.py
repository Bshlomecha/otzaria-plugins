"""מדידה בפלט הבנוי («משנה כמסורה»), ולא בתיקיית העבודה.

    python -X utf8 -I build/verify-package.py <file.otzplugin>

- testzip; המניפסט בשורש וגרסתו מול `VERSION` שב-app.js; ההרשאות הצפויות; אין קבצים מעבר לרשימה.
- שלמות הנתונים בארכיון: 63 מסכתות, 4,192 משניות; הנתונים שבארכיון זהים לקובצי המקור (גיבוב).
- בדיקת תחביר JS: node --check אם node מותקן; אחרת — מדווח שלא הורץ (אין node במחשב זה).
- סריקת תווי בקרה בקובצי הטקסט.
"""
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
EXPECTED_TOP = {
    'manifest.json', 'index.html', 'app.css', 'app.js', 'host.js', 'mishna-commentary.js', 'CREDITS.txt',
    'icon/icon.png', 'data/index.js', 'data/erech.js', 'data/font-drugulin.js',
    'fonts/drugulinclm-bold-webfont.ttf', 'assets/mishna-mark.png',
}
EXPECTED_PERMS = {'reader.open', 'settings.read', 'library.links.read', 'library.content.read',
                  'app.startup_contributions', 'reader.toolbar'}


def sha(b):
    return hashlib.sha256(b).hexdigest()


def main():
    package = pathlib.Path(sys.argv[1])
    problems, notes = [], []
    with zipfile.ZipFile(package) as z:
        bad = z.testzip()
        if bad:
            problems.append(f'testzip: {bad}')
        names = {n.replace('\\', '/') for n in z.namelist() if not n.endswith('/')}
        books = {n for n in names if re.fullmatch(r'data/books/\d{3}\.js', n)}
        if names - EXPECTED_TOP - books:
            problems.append(f'קבצים מיותרים: {sorted(names - EXPECTED_TOP - books)}')
        if EXPECTED_TOP - names:
            problems.append(f'קבצים חסרים: {sorted(EXPECTED_TOP - names)}')
        if len(books) != 63:
            problems.append(f'מסכתות בארכיון: {len(books)} (צפוי 63)')
        manifest = json.loads(z.read('manifest.json').decode('utf-8'))
        ver = re.search(r"VERSION = '([^']+)'", z.read('app.js').decode('utf-8')).group(1)
        if manifest['version'] != ver:
            problems.append(f'גרסה: מניפסט {manifest["version"]} מול app.js {ver}')
        if set(manifest['permissions']) != EXPECTED_PERMS:
            problems.append(f'הרשאות: {sorted(manifest["permissions"])}')
        # זהות הנתונים לקובצי המקור
        diff = [n for n in sorted(names) if n in {str(p.relative_to(SRC)).replace('\\', '/') for p in SRC.rglob('*') if p.is_file()}
                and sha(z.read(n)) != sha((SRC / n).read_bytes())]
        if diff:
            problems.append(f'קבצים שונים מן המקור: {diff[:5]}')
        total = 0
        for n in sorted(books):
            total += len(re.findall(r'"m":\d+,"line"', z.read(n).decode('utf-8')))
        if total != 4192:
            problems.append(f'משניות בארכיון: {total} (צפוי 4192)')
        for n in names:
            if n.endswith(('.js', '.css', '.html', '.json', '.txt')):
                text = z.read(n).decode('utf-8')
                if re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f]', text):
                    problems.append(f'תו בקרה ב-{n}')
        if shutil.which('node'):
            with tempfile.TemporaryDirectory() as tmp:
                z.extractall(tmp)
                for js in ['app.js', 'host.js', 'mishna-commentary.js']:
                    r = subprocess.run(['node', '--check', str(pathlib.Path(tmp) / js)], capture_output=True, text=True)
                    if r.returncode:
                        problems.append(f'node --check {js}: {r.stderr[:200]}')
        else:
            notes.append('node אינו מותקן: node --check לא הורץ')
    print(f'{package.name}: גרסה {manifest["version"]}, {len(names)} קבצים, {total} משניות')
    for n in notes:
        print('הערה:', n)
    for p in problems:
        print('בעיה:', p)
    sys.exit(1 if problems else 0)


if __name__ == '__main__':
    main()
