"""המרת «ערך מקרא — לאוצריא» (docx) לנתוני התוסף: src/data/erech.js.

    python -X utf8 -I build/make-erech.py [<docx>]

הקלט נקרא בלבד. הפלט: src/data/erech.js ו-build/erech-report.md (מניינים, כיסוי, חריגות).
ההיררכיה: ספר (כותרת 1) ← פרשה (כותרת 2) ← חלק (כותרת 3) ← פסקאות. כל פסקה: ריצות [טקסט, דגלים];
דגלים: b i u hl gr sm lg fr ta. «מילת מפתח» = הריצות שלפני « – » הראשון, כשהן בגופן FrankRuehl/טעמים;
היא ממופה לפסוק לפי הנוסח שבתוסף (data/books/01–05.js), ברצף ובתוך גבולות הפרשה.
"""
import json
import pathlib
import re
import sys
import zipfile
from collections import Counter
from xml.etree import ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / 'src'
DOCX = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(
    '<PATH-TO-LOCAL-FILE>')
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
BASE_SZ = 22


def v(e, attr='val'):
    return None if e is None else e.get(W + attr)


# ── סגנונות ───────────────────────────────────────────────────

def load_styles(z):
    root = ET.fromstring(z.read('word/styles.xml'))
    styles = {}
    for s in root.iter(W + 'style'):
        styles[s.get(W + 'styleId')] = s
    dd = root.find(W + 'docDefaults')
    default_sz = BASE_SZ
    if dd is not None:
        sz = dd.find(f'{W}rPrDefault/{W}rPr/{W}sz')
        if sz is not None:
            default_sz = int(v(sz))
    return styles, default_sz


def style_props(styles, sid, seen=None):
    """תכונות תו אפקטיביות מן הסגנון ושרשרת basedOn: {b, i, u, sz, fonts}."""
    out = {}
    chain = []
    while sid and sid in styles and sid not in chain:
        chain.append(sid)
        b = styles[sid].find(W + 'basedOn')
        sid = v(b)
    for sid in reversed(chain):
        rpr = styles[sid].find(W + 'rPr')
        if rpr is not None:
            out.update(rpr_props(rpr))
    return out


def on(e):
    return v(e) not in ('0', 'false', 'off')


def rpr_props(rpr):
    p = {}
    for tag, key in (('b', 'b'), ('i', 'i'), ('u', 'u'), ('strike', 'strike')):
        e = rpr.find(W + tag)
        if e is not None:
            p[key] = on(e) and (key != 'u' or v(e) != 'none')
    e = rpr.find(W + 'sz')
    if e is not None:
        p['sz'] = int(v(e))
    e = rpr.find(W + 'rFonts')
    if e is not None:
        p['fonts'] = ' '.join(filter(None, (e.get(W + a) for a in ('ascii', 'hAnsi', 'cs', 'eastAsia'))))
    e = rpr.find(W + 'color')
    if e is not None:
        p['color'] = (v(e) or '').upper()
    e = rpr.find(W + 'highlight')
    if e is not None and v(e) not in (None, 'none'):
        p['hl'] = True
    return p


def flags_of(p, default_sz):
    f = []
    if p.get('b'):
        f.append('b')
    if p.get('i'):
        f.append('i')
    if p.get('u'):
        f.append('u')
    if p.get('hl'):
        f.append('hl')
    c = p.get('color', '')
    if re.fullmatch(r'([0-9A-F]{2})\1\1', c) and c not in ('000000', 'FFFFFF'):
        f.append('gr')
    sz = p.get('sz', default_sz)
    if sz < BASE_SZ:
        f.append('sm')
    elif sz > BASE_SZ:
        f.append('lg')
    fonts = p.get('fonts', '')
    if 'FrankRuehl' in fonts:
        f.append('fr')
    if 'טעמים' in fonts:
        f.append('ta')
    return ' '.join(f)


# ── פסקאות ────────────────────────────────────────────────────

def para_runs(p, styles, default_sz):
    ppr = p.find(W + 'pPr')
    pstyle = v(ppr.find(W + 'pStyle')) if ppr is not None and ppr.find(W + 'pStyle') is not None else None
    base = style_props(styles, pstyle)
    if ppr is not None:  # תכונות תו ברמת הפסקה (סימן הפסקה) אינן חלות על הריצות
        pass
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
            t = ch.tag
            if t == W + 't':
                text += ch.text or ''
            elif t == W + 'br':
                text += '\n'
            elif t == W + 'tab':
                text += ' '
            elif t == W + 'noBreakHyphen':
                text += '-'
        if text:
            runs.append([text, flags_of(props, default_sz)])
    return pstyle, runs


def merge(runs):
    out = []
    for t, f in runs:
        if out and out[-1][1] == f and t != '\n' and out[-1][0] != '\n':
            out[-1][0] += t
        else:
            out.append([t, f])
    return out


def split_lemma(runs):
    """(מילת המפתח כריצות, שאר הריצות) — או (None, runs). הפיצול ב-«–» הראשון, ובלבד שלפניו רק גופן FrankRuehl/טעמים."""
    text = ''.join(t for t, _ in runs)
    pos = text.find('–')
    if pos <= 0:
        return None, runs
    acc = 0
    lem, rest = [], []
    for t, f in runs:
        if acc + len(t) <= pos:
            lem.append([t, f])
        elif acc >= pos:
            rest.append([t, f])
        else:
            cut = pos - acc
            if t[:cut]:
                lem.append([t[:cut], f])
            rest.append([t[cut:], f])
        acc += len(t)
    # רווחים בסוף מילת המפתח עוברים לשאר
    while lem and not lem[-1][0].strip():
        rest.insert(0, lem.pop())
    if lem:
        tail = lem[-1][0]
        stripped = tail.rstrip()
        if stripped != tail:
            rest.insert(0, [tail[len(stripped):], lem[-1][1]])
            lem[-1][0] = stripped
    if not lem:
        return None, runs
    # בבראשית ובשמות מילת המפתח בגופן FrankRuehl/טעמים; בויקרא–דברים — בכתב מוגדל (lg) (נמדד 15.11)
    for t, f in lem:
        if t.strip() and not ({'fr', 'ta', 'lg'} & set(f.split())):
            return None, runs
    return lem, rest


# ── נוסח התורה ────────────────────────────────────────────────

NIKUD = re.compile('[\u0591-\u05bd\u05bf\u05c1-\u05c7]')
HEB = {'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ך': 20, 'ל': 30,
       'מ': 40, 'ם': 40, 'נ': 50, 'ן': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90, 'ק': 100,
       'ר': 200, 'ש': 300, 'ת': 400}


def heb_num(s):
    return sum(HEB.get(c, 0) for c in s if c in HEB)


def norm(s):
    s = re.sub(r'<[^>]+>', '', s)
    s = re.sub(r'\{[פס]\}', ' ', s)
    s = s.replace('\u05be', ' ').replace('-', ' ').replace('־', ' ')
    s = NIKUD.sub('', s)
    s = re.sub(r"[^\u05d0-\u05ea\s]", ' ', s)  # רק אותיות; פיסוק, גרשים ומספרים — רווח
    return ' '.join(s.split())


def load_books():
    books = {}
    for n, title in enumerate(['בראשית', 'שמות', 'ויקרא', 'במדבר', 'דברים'], 1):
        raw = (SRC / 'data' / 'books' / f'{n:02d}.js').read_text(encoding='utf-8')
        data = json.loads(raw[raw.index('= {') + 2:raw.rindex('}') + 1])
        verses, chapter = [], 0
        for _, _, html in data['lines']:
            m = re.match(r'<h2>פרק ([^<]+)</h2>', html)
            if m:
                chapter = heb_num(m.group(1))
                continue
            m = re.match(r'\(([א-ת]+)\)\s*(.*)', html, re.S)
            if m and chapter:
                verses.append((chapter, heb_num(m.group(1)), norm(m.group(2))))
        books[title] = verses
    return books


def parasha_ranges():
    s = (SRC / 'data' / 'divisions.js').read_text(encoding='utf-8')
    j = json.loads(s[s.index('{', s.index('MIKRA_DIVISIONS')):s.rindex('}') + 1].rstrip(';'))
    out = {}
    for b in j['books']:
        for a in b['divisions'].get('aliyot', []):
            lo = tuple(map(int, a['from'].split(':')))
            hi = tuple(map(int, a['to'].split(':')))
            cur = out.setdefault((b['name'], a['parasha']), [lo, hi])
            cur[0] = min(cur[0], lo)
            cur[1] = max(cur[1], hi)
    return out


SOFIYOT = str.maketrans('ךםןףץ', 'כמנפצ')


def skel(word):
    """שלד המילה: אותיות סופיות ← רגילות, ובלי אמות הקריאה ו/י שאחרי האות הראשונה."""
    w = word.translate(SOFIYOT)
    return w[0] + w[1:].replace('ו', '').replace('י', '') if w else w


_FLAT = {}


def flat(verses, lo, hi):
    """מילות הפרשה ברצף: (מילים, שלדים, אינדקס הפסוק של כל מילה, אינדקס המילה הראשונה של כל פסוק)."""
    key = (id(verses), lo, hi)
    if key not in _FLAT:
        words, owner, first = [], [], {}
        for i in range(lo, hi):
            first[i] = len(words)
            for w in verses[i][2].split():
                words.append(w)
                owner.append(i)
        _FLAT[key] = (words, [skel(w) for w in words], owner, first)
    return _FLAT[key]


def _eq0(h, n):
    """השוואת המילה הראשונה בשלד: ו' החיבור בראש אחת מהן אינה מעכבת."""
    return h == n or (len(n) > 2 and n[0] == 'ו' and h == n[1:]) or (len(h) > 2 and h[0] == 'ו' and h[1:] == n)


def _find(seq, needle, start, end, loose):
    n = len(needle)
    for i in range(start, max(start, end - n + 1)):
        if loose:
            if seq[i + 1:i + n] == needle[1:] and _eq0(seq[i], needle[0]):
                return i
        elif seq[i:i + n] == needle:
            return i
    return -1


def find_words(hay, needle):
    """אינדקס המילה הראשונה של needle (רשימת מילים) בתוך hay (רשימת מילים), או -1."""
    return _find(hay, needle, 0, len(hay), False)


SHEM = re.compile(r"(?<![א-ת])([ובלמשכה]?)ה['׳](?![א-ת])")
ELOKIM = re.compile(r"(?<![א-ת])([ובלמשכה]?)אלו?ק(ים|ינו|יך|יכם|יהם|י)(?![א-ת])")


def lemma_pieces(text):
    """הדיבור כרשימות מילים מנורמלות. כינויי השם שבקובץ («ה'», «אלקים») ← כבנוסח המקרא; אות בודדת
    (סימון סעיף: «א», «ב») אינה דיבור."""
    text = SHEM.sub(lambda m: m.group(1) + 'יהוה', text)
    text = ELOKIM.sub(lambda m: m.group(1) + 'אלה' + m.group(2), text)
    text = text.replace('…', '...')
    parts = [norm(x) for x in re.split(r'\.{2,}', text)]
    return [p.split() for p in parts if p]


def _locate(pieces, F, lo_w, hi_w, loose, start_v=None):
    """מיקום הרצף (חלקים מופרדים ב-«...» — האחרון עד 60 מילים אחרי הראשון) בתחום המילים.
    בלי start_v — המופע הראשון; עם start_v — המופע הקרוב ביותר למצביע (קדימה עדיף; אחורה — פי שלושה)."""
    words, sk, owner, _ = F
    seq = sk if loose else words
    pcs = [[skel(w) for w in p] for p in pieces] if loose else pieces
    best = None
    k = _find(seq, pcs[0], lo_w, hi_w, loose)
    while k >= 0:
        end = k + len(pcs[0]) - 1
        hit = None
        if len(pcs) > 1:
            k2 = _find(seq, pcs[-1], end + 1, min(hi_w, end + 61), loose)
            if k2 >= 0:
                hit = (owner[k], owner[k2 + len(pcs[-1]) - 1])
        else:
            hit = (owner[k], owner[end])
        if hit:
            if start_v is None:
                return hit
            d = hit[0] - start_v if hit[0] >= start_v else 3 * (start_v - hit[0])
            if best is None or d < best[0]:
                best = (d, hit)
        k = _find(seq, pcs[0], k + 1, hi_w, loose)
    return best[1] if best else None


def match_lemma(text, verses, lo, hi, start):
    """מחזיר (אינדקס פסוק ראשון, אחרון, חלש?) או None. verses[lo:hi] — טווח הפרשה; start — המצביע.

    שלושה מעברים, כל אחד רק אם הקודם לא מצא, ובכל אחד קודם מן המצביע והלאה ואחר כך מראש
    הפרשה: (1) התאמה מדויקת; (2) בשלד המילים (כתיב מלא/חסר, אותיות סופיות, ו' החיבור);
    (3) הרצף הארוך ביותר של שלוש מילים לפחות מן הדיבור, בחלון של 40 פסוקים מן המצביע.
    דיבור של מילה אחת — רק בחלון של 12 פסוקים מן המצביע.
    """
    pieces = lemma_pieces(text)
    if not pieces or hi <= lo or (len(pieces) == 1 and len(pieces[0]) == 1 and len(pieces[0][0]) < 2):
        return None
    F = flat(verses, lo, hi)
    words, _, owner, first = F
    start = min(max(lo, start), hi - 1)
    s_w = first[start]
    nwords = sum(len(p) for p in pieces)
    if nwords < 2:
        end_v = min(hi, start + 12)
        end_w = first[end_v] if end_v < hi else len(words)
        for loose in (False, True):
            r = _locate(pieces, F, s_w, end_w, loose)
            if r:
                return r[0], r[1], True
        return None
    # (1)+(2): מדויק, ואחר כך בשלד — בכל הפרשה, והמופע הקרוב ביותר למצביע
    for loose in (False, True):
        r = _locate(pieces, F, 0, len(words), loose, start)
        if r:
            return r[0], r[1], False
    # (3): הפסוק שחולק עם הדיבור רצף של שלוש מילים לפחות, ושבו רוב מילות הדיבור (60%);
    # הטוב ביותר לפי שיעור המילים, ובשוויון — הקרוב ביותר מן המצביע והלאה
    flat_words = [skel(w) for p in pieces for w in p][:14]
    if len(flat_words) >= 4:
        want = set(flat_words)
        best = None
        for vi in range(lo, hi):
            vs = [skel(w) for w in verses[vi][2].split()]
            ratio = len(want & set(vs)) / len(want)
            if ratio < 0.6:
                continue
            if not any(_find(vs, flat_words[k:k + 3], 0, len(vs), True) >= 0 for k in range(len(flat_words) - 2)):
                continue
            dist = vi - start if vi >= start else 1000 + (start - vi)
            key = (-ratio, dist)
            if best is None or key < best[0]:
                best = (key, vi)
        if best:
            return best[1], best[1], False
    return None



def unify_lemma_style(books):
    """ספר שבו הדיבור המתחיל מסומן בכתב מוגדל (lg) ולא בגופן (fr): הדיבור ← fr, ובשאר הפסקה lg יורד —
    כדי שהעיצוב יהיה כבבראשית (הוראת הבעלים, 15.11). מחזיר מניין ריצות ששונו."""
    changed = 0
    for b in books:
        lems = [f for par in b['pars'] for sec in par['secs'] for q in sec['ps']
                for f in (x[1] for x in q['r'][:q.get('lem', 0)] if x[0].strip())]
        if not lems or any('fr' in f.split() for f in lems):
            continue

        def fix(ps):
            nonlocal changed
            for q in ps:
                for i, run in enumerate(q['r']):
                    fl = run[1].split()
                    if 'lg' not in fl:
                        continue
                    fl.remove('lg')
                    if i < q.get('lem', 0):
                        fl.append('fr')
                    run[1] = ' '.join(fl)
                    changed += 1
        fix(b['ps'])
        for par in b['pars']:
            fix(par['ps'])
            for sec in par['secs']:
                fix(sec['ps'])
    return changed


def main():
    z = zipfile.ZipFile(DOCX)
    styles, default_sz = load_styles(z)
    body = ET.fromstring(z.read('word/document.xml')).find(W + 'body')
    paras = list(body.iter(W + 'p'))
    books_text = load_books()
    ranges = parasha_ranges()

    meta, books = [], []
    cur_book = cur_par = cur_sec = None
    full_in = ''
    full_out = ''
    counts = Counter()
    report = {'unmapped': [], 'weak': [], 'order': []}
    stats = {}
    pointer = 0
    prev_p = None

    for p in paras:
        pstyle, runs = para_runs(p, styles, default_sz)
        text = ''.join(t for t, _ in runs)
        full_in += ''.join(text.split())
        if not text.strip():
            counts['ריקות'] += 1
            continue
        runs = merge(runs)
        if pstyle == '1':
            cur_book = {'h': text.strip(), 'ps': [], 'pars': []}
            books.append(cur_book)
            cur_par = cur_sec = None
            full_out += ''.join(text.split())
            counts['ספרים'] += 1
            continue
        if pstyle == '21':
            cur_par = {'h': text.strip(), 'ps': [], 'secs': []}
            cur_book['pars'].append(cur_par)
            cur_sec = None
            full_out += ''.join(text.split())
            counts['פרשות'] += 1
            title = cur_book['h']
            rg = ranges.get((title, cur_par['h'].replace('פרשת ', '').strip()))
            verses = books_text.get(title, [])
            if rg:
                lo = next((i for i, x in enumerate(verses) if (x[0], x[1]) >= rg[0]), 0)
                hi = next((i for i, x in enumerate(verses) if (x[0], x[1]) > rg[1]), len(verses))
            else:
                lo, hi = 0, len(verses)
            cur_par['_rg'] = (lo, hi)
            pointer = lo
            prev_p = None
            continue
        if pstyle == '31':
            if cur_par is None:  # חלק לפני כל פרשה בספר: פרשה מרומזת בשם הספר
                cur_par = {'h': cur_book['h'], 'ps': [], 'secs': [], '_rg': (0, 0)}
                cur_book['pars'].append(cur_par)
                counts['פרשות מרומזות'] += 1
            cur_sec = {'h': text.strip(), 'ps': []}
            cur_par['secs'].append(cur_sec)
            full_out += ''.join(text.split())
            counts['חלקים'] += 1
            prev_p = None
            continue
        if cur_book is None:
            meta.append(runs)
            full_out += ''.join(text.split())
            counts['מטא'] += 1
            continue
        lem, rest = split_lemma(runs)
        item = {'r': runs, 'lem': 0, 'v': None, 've': None}
        if lem is not None:
            item['r'] = lem + rest
            item['lem'] = len(lem)
            counts['עם מילת מפתח'] += 1
            lo, hi = cur_par['_rg'] if cur_par else (0, 0)
            verses = books_text.get(cur_book['h'], [])
            res = match_lemma(''.join(t for t, _ in lem), verses, lo, hi, pointer) if cur_par else None
            if res:
                a, b, weak = res
                item['v'] = f'{verses[a][0]}:{verses[a][1]}'
                if b != a:
                    item['ve'] = f'{verses[b][0]}:{verses[b][1]}'
                if a < pointer:
                    report['order'].append((cur_par['h'], ''.join(t for t, _ in lem)))
                pointer = max(pointer, a)
                counts['מופו'] += 1
                if weak:
                    counts['חלשות'] += 1
                    report['weak'].append((cur_par['h'], ''.join(t for t, _ in lem)))
                stats.setdefault(cur_book['h'], [0, 0])[0] += 1
            else:
                counts['לא מופו'] += 1
                report['unmapped'].append((cur_book['h'], cur_par['h'] if cur_par else '', ''.join(t for t, _ in lem)))
            stats.setdefault(cur_book['h'], [0, 0])[1] += 1
        elif prev_p is not None and cur_sec is not None:
            item['c'] = 1
            item['v'], item['ve'] = prev_p.get('v'), prev_p.get('ve')
            counts['המשכים'] += 1
        counts['פסקאות גוף'] += 1
        for t, f in item['r']:
            full_out += ''.join(t.split())
        item = {k: val for k, val in item.items() if val not in (None, 0)}
        item.setdefault('lem', 0) if False else None
        target = cur_sec['ps'] if cur_sec is not None else (cur_par['ps'] if cur_par is not None else cur_book['ps'])
        target.append(item)
        # פסקת המשך יורשת מן הקודמת רק אם יש לה מילת מפתח (או היא עצמה המשך שירש)
        prev_p = item if (item.get('lem') or item.get('c')) else None

    for b in books:
        for par in b['pars']:
            par.pop('_rg', None)

    counts['ריצות שעוצבו כבבראשית'] = unify_lemma_style(books)
    out = {'meta': {'runs': meta}, 'books': books}
    js = '/* נוצר בידי build/make-erech.py מן «ערך מקרא — לאוצריא» (נערך ונסדר על ידי הרב שמואל וויס); אין לערוך ידנית. */\n' \
         'window.MIKRA_ERECH = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n'
    (SRC / 'data' / 'erech.js').write_text(js, encoding='utf-8', newline='\n')

    flag_counts = Counter()
    for b in books:
        def walk(ps):
            for q in ps:
                for _, f in q['r']:
                    for x in f.split():
                        flag_counts[x] += 1
        walk(b['ps'])
        for par in b['pars']:
            walk(par['ps'])
            for sec in par['secs']:
                walk(sec['ps'])
    loss_ok = full_in == full_out
    lines = ['# דוח המרה — ערך מקרא', '', f'- הקלט: `{DOCX.name}`', f'- הפלט: `src/data/erech.js` ({len(js) / 1e6:.2f} מ"ב)', '',
             '## שימור טקסט', f'- הטקסט שבקלט שווה לטקסט שבפלט (בלי רווחים): **{"כן" if loss_ok else "לא"}** ({len(full_in)} אותיות)', '',
             '## מניינים']
    for k, n in counts.items():
        lines.append(f'- {k}: {n}')
    lines += ['', '## כיסוי מיפוי לכל ספר (ממופות מתוך מילות מפתח)']
    for k, (m, t) in stats.items():
        lines.append(f'- {k}: {m} מתוך {t} ({100 * m / max(t, 1):.1f}%)')
    lines += ['', '## ריצות לפי דגל']
    for k, n in flag_counts.most_common():
        lines.append(f'- {k}: {n}')
    lines += ['', f'## לא ממופות (עד 60 מתוך {len(report["unmapped"])})']
    for b_, p_, l_ in report['unmapped'][:60]:
        lines.append(f'- {b_} · {p_}: {l_[:60]}')
    lines += ['', f'## חלשות (עד 30 מתוך {len(report["weak"])})']
    for p_, l_ in report['weak'][:30]:
        lines.append(f'- {p_}: {l_[:60]}')
    lines += ['', f'## חריגות סדר — מילת מפתח לפני המצביע ({len(report["order"])}; עד 30)']
    for p_, l_ in report['order'][:30]:
        lines.append(f'- {p_}: {l_[:60]}')
    (ROOT / 'build' / 'erech-report.md').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print('שימור טקסט:', loss_ok)
    for k, n in counts.items():
        print(k, n)
    for k, (m, t) in stats.items():
        print(k, m, t)


if __name__ == '__main__':
    main()
