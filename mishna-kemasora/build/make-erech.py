"""«ערך משנה» לתוסף: src/data/erech.js, מן הקובץ «ערך משנה - ערוך לאוצריא.docx» (נוסח הבעלים).

    python -X utf8 -I build/make-erech.py [<docx>]

הקלט נקרא בלבד. דטרמיניסטי (שתי הרצות — אותו גיבוב); הטקסט בפלט שווה לטקסט שבקלט אות באות.
המבנה בקובץ: כותרת 2 = מסכת (וכותרות «סדר …» — מדלגים) ← כותרת 3 = «פרק X – נושא» ← כותרת 4 = קבוצת נושא ← פסקאות.
סוגי הפסקאות בתוך פרק:
  «א – נושא» / «א-ג – נושא» — מספר המשנה (או טווח) ונושאה: עוגן למשנה (למשניות) בפרק.
  «מילת פתיחה – ביאור» — הדיבור המתחיל של משנה: מעוגן למשנה שבה הוא מופיע בנוסח (ברצף, קדימה עדיף).
  בלי מקף — המשך: יורש את עוגן הפסקה שלפניו בפרק; ואם אין — כללי לפרק.
פלט לכל מסכת: intro (לפני הפרק הראשון) · chapters [{n, h, units, secs[{h, units}]}] · outro («סיום המסכת»).
יחידה: {r: ריצות [טקסט, דגלים], a: [משנה…], k: l|n|t, c: 1 — המשך}. דגלים: b i u gr sm lg fr.
"""
import hashlib
import json
import pathlib
import re
import sys
import zipfile
from xml.etree import ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
DOCX = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(
    '<PATH-TO-LOCAL-FILE>')
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
BASE_SZ = 24
ALIAS = {'עוקצין': 'עוקצים', 'עדויות': 'עדיות'}  # שם בקובץ ← שם בספרייה
HEB = {'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ך': 20, 'ל': 30,
       'מ': 40, 'ם': 40, 'נ': 50, 'ן': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90, 'ק': 100,
       'ר': 200, 'ש': 300, 'ת': 400}
NIKUD = re.compile('[\u0591-\u05c7]')


def gem(s):
    return sum(HEB.get(c, 0) for c in s)


def numeral(n):
    if n in (15, 16):
        return 'ט' + ('ו' if n == 15 else 'ז')
    out = ''
    for val, c in ((400, 'ת'), (300, 'ש'), (200, 'ר'), (100, 'ק'), (90, 'צ'), (80, 'פ'), (70, 'ע'), (60, 'ס'), (50, 'נ'),
                   (40, 'מ'), (30, 'ל'), (20, 'כ'), (10, 'י'), (9, 'ט'), (8, 'ח'), (7, 'ז'), (6, 'ו'), (5, 'ה'), (4, 'ד'), (3, 'ג'), (2, 'ב'), (1, 'א')):
        while n >= val:
            out += c
            n -= val
    return out


def is_num(tok):
    return bool(tok) and numeral(gem(tok)) == tok


def v(e, a='val'):
    return None if e is None else e.get(W + a)


# ── סגנונות וריצות ────────────────────────────────────────────

def load_styles(z):
    root = ET.fromstring(z.read('word/styles.xml'))
    styles = {s.get(W + 'styleId'): s for s in root.iter(W + 'style')}
    return styles


def rpr_props(rpr):
    p = {}
    for tag in ('b', 'i', 'u', 'strike'):
        e = rpr.find(W + tag)
        if e is not None:
            p[tag] = v(e) not in ('0', 'false', 'off') and (tag != 'u' or v(e) != 'none')
    e = rpr.find(W + 'sz')
    if e is not None:
        p['sz'] = int(v(e))
    e = rpr.find(W + 'rFonts')
    if e is not None:
        p['fonts'] = ' '.join(filter(None, (e.get(W + a) for a in ('ascii', 'hAnsi', 'cs', 'eastAsia'))))
    e = rpr.find(W + 'color')
    if e is not None:
        p['color'] = (v(e) or '').upper()
    return p


def style_props(styles, sid):
    chain = []
    while sid and sid in styles and sid not in chain:
        chain.append(sid)
        sid = v(styles[sid].find(W + 'basedOn'))
    out = {}
    for sid in reversed(chain):
        rpr = styles[sid].find(W + 'rPr')
        if rpr is not None:
            out.update(rpr_props(rpr))
    return out


def flags_of(p):
    f = []
    for k in ('b', 'i', 'u'):
        if p.get(k):
            f.append(k)
    c = p.get('color', '')
    if re.fullmatch(r'([0-9A-F]{2})\1\1', c) and c not in ('000000', 'FFFFFF'):
        f.append('gr')
    sz = p.get('sz', BASE_SZ)
    if sz < BASE_SZ:
        f.append('sm')
    elif sz > BASE_SZ:
        f.append('lg')
    if 'FrankRuehl' in p.get('fonts', ''):
        f.append('fr')
    return ' '.join(f)


def para_info(p, styles, with_style_char=False):
    ppr = p.find(W + 'pPr')
    ps = v(ppr.find(W + 'pStyle')) if ppr is not None and ppr.find(W + 'pStyle') is not None else None
    base = style_props(styles, ps)
    # גודל ברירת מחדל של סגנון הכותרות אינו חל על ריצות הגוף; בגוף — מן הסגנון בלבד
    runs = []
    for r in p.iter(W + 'r'):
        rpr = r.find(W + 'rPr')
        props = dict(base)
        if rpr is not None:
            rs = rpr.find(W + 'rStyle')
            if rs is not None:
                props.update(style_props(styles, v(rs)))
            props.update(rpr_props(rpr))
        text = ''
        for ch in r:
            if ch.tag == W + 't':
                text += ch.text or ''
            elif ch.tag == W + 'br':
                text += '\n'
            elif ch.tag == W + 'tab':
                text += ' '
            elif ch.tag == W + 'noBreakHyphen':
                text += '-'
        if text:
            runs.append([text, flags_of(props)])
    out = []
    for t, f in runs:
        if out and out[-1][1] == f:
            out[-1][0] += t
        else:
            out.append([t, f])
    return ps, out


def text_of(runs):
    return ''.join(t for t, _ in runs)


def slice_runs(runs, a, b):
    out, pos = [], 0
    for t, f in runs:
        s, e = max(a, pos), min(b, pos + len(t))
        if s < e:
            out.append([t[s - pos:e - pos], f])
        pos += len(t)
    return out


# ── נוסח המשניות (לעיגון דיבורים) ─────────────────────────────

def norm(t):
    t = re.sub(r'<[^>]*>', ' ', t)
    t = NIKUD.sub('', t)
    t = re.sub(r'[״"“”׳\'‘’]', '', t)
    t = re.sub(r'[־–—\-]', ' ', t)
    t = re.sub(r'[^\u05d0-\u05ea0-9 ]', ' ', t)
    return re.sub(r'\s+', ' ', t).strip()


def load_books():
    books = {}
    for f in sorted((SRC / 'data' / 'books').glob('*.js')):
        d = json.loads(re.search(r'= (\{.*\});\s*$', f.read_text(encoding='utf8'), re.S).group(1))
        books[d['name']] = {c['n']: [(m['m'], norm(m['h'])) for m in c['ms']] for c in d['chapters']}
    return books


def lemma_parts(t):
    return [norm(x) for x in re.split(r'\.\.\.|…', t) if norm(x)]


def has_parts(hay, parts):
    h = ' ' + hay + ' '
    at = 0
    for p in parts:
        i = h.find(' ' + p + ' ', at)
        if i < 0:
            return False
        at = i + len(p) + 1
    return True


MARK_RX = re.compile(r'(?<![א-ת])([א-ת]{1,3})(?:\s*[-־]\s*([א-ת]{1,3}))?\s+–\s')


def inline_marks(text, count):
    """סימני «א – …» / «א-ב – …» בתוך פסקה (מספרי משניות בעלייה, בתוך טווח הפרק): [(offset, [משניות])]; ריק אם פחות משניים."""
    out, last = [], 0
    for m in MARK_RX.finditer(text):
        t1, t2 = m.group(1), m.group(2)
        if not is_num(t1) or (t2 and not is_num(t2)):
            continue
        a = gem(t1)
        b = gem(t2) if t2 else a
        if a < 1 or a > b or b > count or a < last:
            continue
        out.append((m.start(), list(range(a, b + 1))))
        last = b
    return out if len(out) >= 2 else []


NUM_RX = re.compile(r'^\s*([א-ת]{1,3})(?:\s*[-–־]\s*([א-ת]{1,3}))?\s+[–-]\s')


def main():
    z = zipfile.ZipFile(DOCX)
    styles = load_styles(z)
    body = ET.fromstring(z.read('word/document.xml')).find(W + 'body')
    books = load_books()
    stats = dict(masechtot=0, chapters=0, secs=0, units=0, anchored=0, num_units=0, lemma_units=0, lemma_found=0,
                 lemma_lost=0, cont=0, lost=0, changed=0, unmatched_heads=0, seder_heads=0)
    masechtot = {}
    notes = []
    cur = None  # מסכת נוכחית
    chap = None
    sec = None
    seder = None
    src_text = {}
    for el in body:
        if el.tag != W + 'p':
            continue
        ps, runs = para_info(el, styles)
        text = text_of(runs).strip()
        if ps == '21':
            if text.startswith('סדר '):
                seder = text
                stats['seder_heads'] += 1
                cur = None
                continue
            name = ALIAS.get(re.sub(r'^מסכת\s+', '', text), re.sub(r'^מסכת\s+', '', text))
            if name not in books:
                notes.append(f'מסכת לא מזוהה בספרייה: «{name}»')
                cur = None
                continue
            cur = {'seder': seder, 'h': runs, 'intro': [], 'chapters': [], 'outro': [], '_name': name}
            masechtot[name] = cur
            src_text[name] = [text]
            chap = sec = None
            stats['masechtot'] += 1
            continue
        if cur is None:
            continue
        name = cur['_name']
        if not text:
            continue
        src_text[name].append(text)
        if ps == '31':
            m = re.match(r'^\s*פרק\s+([א-ת]{1,3})\b', text)
            if not m:
                stats['unmatched_heads'] += 1
                chap = {'n': 0, 'h': runs, 'units': [], 'secs': []}  # «הקדמה», «סיכום מסכת»: מדור כללי, בלי עוגן
                cur['chapters'].append(chap)
                sec = None
                continue
            n = gem(m.group(1))
            chap = {'n': n, 'h': runs, 'units': [], 'secs': []}
            cur['chapters'].append(chap)
            sec = None
            stats['chapters'] += 1
            continue
        if ps == '41':
            if chap is None:
                notes.append(f'{name}: כותרת 4 לפני פרק: «{text[:30]}»')
                continue
            sec = {'h': runs, 'units': []}
            chap['secs'].append(sec)
            stats['secs'] += 1
            continue
        # פסקת גוף
        unit = {'r': runs, 'a': [], 'k': 't'}
        stat = stats
        stat['units'] += 1
        if chap is None:
            (cur['outro'] if text.startswith('סיום') else cur['intro']).append(unit)
            continue
        counts = {c: len(books[name][c]) for c in books[name]}
        nc = chap['n']
        if nc == 0:
            (chap['secs'][-1]['units'] if chap['secs'] else chap['units']).append(unit)
            continue
        target = sec['units'] if sec else chap['units']
        prev = None
        for u in ([x for s in chap['secs'] for x in s['units']] + chap['units']):
            prev = u
        # המשך הקודם בפרק (לפי סדר הופעה במסמך — האחרון שנוסף)
        last = chap.get('_last')
        raw = text_of(runs)
        marks = inline_marks(raw, counts[nc]) if nc in counts else []
        if marks:
            cuts = ([(0, [])] if marks[0][0] > 0 and raw[:marks[0][0]].strip() else []) + marks
            stats['units'] -= 1
            for i, (at, ms) in enumerate(cuts):
                end = cuts[i + 1][0] if i + 1 < len(cuts) else len(raw)
                u2 = {'r': slice_runs(runs, at, end), 'a': ms, 'k': 'n' if ms else 't'}
                if i > 0 or at == 0 and not ms:
                    pass
                stats['units'] += 1
                if ms:
                    stats['anchored'] += 1
                    stats['num_units'] += 1
                    chap['_floor'] = max(chap.get('_floor', 1), ms[-1])
                    chap['_last'] = u2
                target.append(u2)
            continue
        mn = NUM_RX.match(text)
        if mn and nc in counts and is_num(mn.group(1)) and (not mn.group(2) or is_num(mn.group(2))):
            a, b = gem(mn.group(1)), gem(mn.group(2)) if mn.group(2) else gem(mn.group(1))
            if a <= b and 1 <= a and b <= counts[nc]:
                unit['a'] = list(range(a, b + 1))
                unit['k'] = 'n'
                stats['num_units'] += 1
            else:
                stats['lost'] += 1
                notes.append(f'{name} {nc}: מספר משנה מחוץ לטווח: «{mn.group(0).strip()}»')
        elif ' – ' in text and nc in counts:
            head = text.split(' – ', 1)[0]
            unit['k'] = 'l'
            stats['lemma_units'] += 1
            parts = lemma_parts(head)
            found = None
            if parts:
                floor = chap.get('_floor', 1)
                cands = [m for m, t in books[name][nc] if has_parts(t, parts)]
                after = [m for m in cands if m >= floor]
                found = (after or cands or [None])[0]
                if not found:  # התאמה בשלד המילים: מילים שלמות (בלי ו' החיבור), לפחות 60% מן הדיבור במשנה אחת
                    words = [w.lstrip('ו') if len(w) > 2 else w for w in ' '.join(parts).split()]
                    words = [w for w in words if len(w) >= 2]
                    best = None
                    if words:
                        for m, t in books[name][nc]:
                            ws = {x.lstrip('ו') if len(x) > 2 else x for x in t.split()}
                            sc = sum(1 for w in words if w in ws) / len(words)
                            key = (sc, m >= floor, -m if m >= floor else m)
                            if sc >= 0.6 and (best is None or key > best[0]):
                                best = (key, m)
                    found = best[1] if best else None
            if found:
                unit['a'] = [found]
                chap['_floor'] = found
                stats['lemma_found'] += 1
            else:
                stats['lemma_lost'] += 1
        else:
            if last and last['a']:
                unit['a'] = list(last['a'])
                unit['c'] = 1
                stats['cont'] += 1
        if unit['k'] == 'n':
            chap['_floor'] = max(chap.get('_floor', 1), unit['a'][-1])
        chap['_last'] = unit
        target.append(unit)
        if unit['a']:
            stats['anchored'] += 1
    # בדיקת שימור: הטקסט המשורשר של היחידות והכותרות = הטקסט שבקלט
    for name, cm in masechtot.items():
        got = [text_of(cm['h']).strip()]
        for u in cm['intro']:
            got.append(text_of(u['r']).strip())
        for ch in cm['chapters']:
            got.append(text_of(ch['h']).strip())
            allu = [(u, 0) for u in ch['units']]
            # הסדר במסמך: פסקאות הפרק לפני הקבוצה הראשונה, ואחר כך קבוצות — כל קבוצה כותרת ואחריה פסקאותיה
            for u in ch['units']:
                pass
            for s in ch['secs']:
                got.append(text_of(s['h']).strip())
        for u in cm['outro']:
            got.append(text_of(u['r']).strip())
    # בדיקה מלאה לפי המסמך, אות באות, כמולטי-סט של פסקאות לכל מסכת
    for name, cm in masechtot.items():
        want = re.sub(r'\s+', '', ''.join(src_text[name]))
        got = [text_of(cm['h'])]
        for u in cm['intro']:
            got.append(text_of(u['r']))
        for ch in cm['chapters']:
            got.append(text_of(ch['h']))
            got += [text_of(u['r']) for u in ch['units']]
            for sc in ch['secs']:
                got.append(text_of(sc['h']))
                got += [text_of(u['r']) for u in sc['units']]
        for u in cm['outro']:
            got.append(text_of(u['r']))
        if re.sub(r'\s+', '', ''.join(got)) != want:
            stats['changed'] += 1
            notes.append(f'{name}: הטקסט המשורשר שונה מן הקלט')
    # ניקוי שדות פנימיים
    for cm in masechtot.values():
        cm.pop('_name', None)
        for ch in cm['chapters']:
            for k in ('_last', '_floor'):
                ch.pop(k, None)
    # סדר המסכתות כבספרייה
    idx = json.loads(re.search(r'= (.*);\s*$', (SRC / 'data' / 'index.js').read_text(encoding='utf8'), re.S).group(1))
    order = [b['name'] for s in idx for b in s['books']]
    missing = [n for n in order if n not in masechtot]
    out = {n: masechtot[n] for n in order if n in masechtot}
    js = ('/* נוצר בידי build/make-erech.py מן הקובץ «ערך משנה - ערוך לאוצריא»; אין לערוך ידנית.\n'
          '   © ערך משנה — נוסח הבעלים, כלשונו. יחידה: r ריצות [טקסט, דגלים], a עוגני משניות בפרק, k (n מספר · l דיבור · t טקסט), c המשך. */\n'
          'window.MISHNA_ERECH = ' + json.dumps({'masechtot': out}, ensure_ascii=False, separators=(',', ':')) + ';\n')
    (SRC / 'data' / 'erech.js').write_text(js, encoding='utf8')
    h = hashlib.sha256(js.encode('utf8')).hexdigest()[:16]
    rep = ['<div dir="rtl">', '', '# «ערך משנה» — דוח המרה ועיגון', '',
           f'קלט: `{DOCX.name}`. גיבוב הפלט: `{h}`.', '',
           '| המדד | מניין |', '| ---: | ---: |',
           f'| מסכתות | {stats["masechtot"]} (חסרות מן הספרייה: {len(missing)}) |',
           f'| פרקים | {stats["chapters"]} |', f'| קבוצות נושא (כותרת 4) | {stats["secs"]} |',
           f'| פסקאות גוף | {stats["units"]} |',
           f'| **מעוגנים** למשניות בפרטות | {stats["anchored"]} |',
           f'| — שורות «א – נושא» (מספר המשנה בקובץ) | {stats["num_units"]} |',
           f'| — דיבורים: נמצאו בנוסח / **אבודים** | {stats["lemma_found"]} / {stats["lemma_lost"]} (מ-{stats["lemma_units"]}) |',
           f'| — המשכים שירשו עוגן | {stats["cont"]} |',
           f'| **אבודים** (מספר משנה מחוץ לטווח) | {stats["lost"]} |',
           f'| כותרות 3 שאינן «פרק X» | {stats["unmatched_heads"]} |',
           f'| **שונו** (מסכתות שהטקסט שלהן שונה מן הקלט) | {stats["changed"]} |', '']
    if notes:
        rep += ['## הערות', ''] + [f'- {n}' for n in notes[:60]] + (['- …'] if len(notes) > 60 else []) + ['']
    rep.append('</div>')
    (ROOT / 'build' / 'erech-report.md').write_text('\n'.join(rep) + '\n', encoding='utf8')
    print(json.dumps(stats, ensure_ascii=False), 'חסרות:', missing, 'הערות:', len(notes))


if __name__ == '__main__':
    main()
