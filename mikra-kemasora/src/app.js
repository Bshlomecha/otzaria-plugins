/**
 * «המקרא כמסורה» — ההצגה: הדף, הגליונות, הניווט, ההעתקה, הממיר ו«אודות».
 * כל פנייה לסביבה עוברת דרך MikraHost (host.js). הנוסח בא כמות שהוא מן
 * הקבצים שב-data/books, וכל שינוי בו — כאן, בשעת ההצגה בלבד.
 */
(function () {
  'use strict';

  const S = window.MikraStructure;
  const CM = window.MikraCommentary;
  const Host = window.MikraHost;
  const HolyName = window.HolyName;
  const converter = window.MikraCitation.create(window.MIKRA_DIVISIONS);
  const INDEX = window.MIKRA_INDEX.slice().sort((a, b) => a.order - b.order);

  /**
   * הספרים הכפולים: החלוקה לא/ב בשמואל, מלכים ודברי הימים אינה מן המסורה,
   * ולכן כל זוג מוצג כספר אחד (הוראת הבעלים). בנתונים — שני ספרים, כבמסד,
   * באותם מזהי שורות ובאותם גיבובים; האיחוד בתצוגה בלבד. ספר התצוגה נושא את
   * מזהה החלק הראשון. כך גם עזרא ונחמיה (הכרעת הבעלים, 19 באוקטובר).
   */
  // תרי עשר — ספר אחד (הוראת הבעלים): כל נביא ספר בפני עצמו בתוכו
  const TREI_ASAR = ['הושע', 'יואל', 'עמוס', 'עובדיה', 'יונה', 'מיכה', 'נחום', 'חבקוק', 'צפניה', 'חגי', 'זכריה', 'מלאכי'];
  // [שם ספר התצוגה, ...הספרים שבמסד]. עזרא ונחמיה — ספר אחד במסורה; הכותרת «עזרא ונחמיה»,
  // בלי סוגריים (הוראת הבעלים, 19 באוקטובר)
  const TORAH = ['בראשית', 'שמות', 'ויקרא', 'במדבר', 'דברים'];
  const MERGED = [['תורה', ...TORAH], ['שמואל', 'שמואל א', 'שמואל ב'], ['מלכים', 'מלכים א', 'מלכים ב'], ['תרי עשר', ...TREI_ASAR],
    ['עזרא ונחמיה', 'עזרא', 'נחמיה'], ['דברי הימים', 'דברי הימים א', 'דברי הימים ב']];
  /**
   * ספר תצוגה שחלקיו ספרים בפני עצמם — התורה ברצף, ותרי עשר: ביניהם שיטין
   * ריקות, והספר הבא מתחיל בראש שורה; שם כל ספר — בגליון הימני, בדרוגולין.
   * מספר השיטין — הכרעות הבעלים, כבבא בתרא יג, ב: «בין כל ספר וספר של תורה
   * ארבעה שיטין… ובין נביא לנביא של שנים עשר שלשה».
   */
  const GAP_LINES = { 'תורה': 4, 'תרי עשר': 3 };
  /** באילן — כל חלק כספר לעצמו (חמשה חומשים; כ"ד הספרים). */
  const TREE_PARTS = new Set(['תורה']);
  /**
   * תווית החלק בגליון הימני. בתורה — אין (הכרעת הבעלים): שם החומש כלול בשם
   * הפרשה הראשונה, ושם הפרשה מספיק. בתרי עשר — שם הנביא.
   */
  const PART_LABEL = { 'תורה': () => '' };
  /**
   * שם הספר בציון בלי פרק ופסוק, כשאינו שם ספר התצוגה (הכרעות הבעלים): בעזרא
   * ונחמיה — כל ספר בשמו («בהעתקה יצויין המקור עזרא / נחמיה בהתאמה», 19 באוקטובר);
   * ובתרי עשר ובתורה — גוף הספר, «(הושע)».
   */
  const CITE_NAME = Object.assign({ 'עזרא': 'עזרא', 'נחמיה': 'נחמיה' },
    Object.fromEntries([...TREI_ASAR, ...TORAH].map((n) => [n, n])));
  const VIEW_INDEX = [];
  for (const entry of INDEX) {
    const group = MERGED.find((m) => m.indexOf(entry.title) > 0);
    if (!group) {
      VIEW_INDEX.push(Object.assign({}, entry, { parts: [entry] }));
    } else if (group[1] === entry.title) {
      const parts = group.slice(1).map((t) => INDEX.find((b) => b.title === t));
      VIEW_INDEX.push(Object.assign({}, entry, {
        title: group[0], parts, separate: group[0] in GAP_LINES, gapLines: GAP_LINES[group[0]] || 0, treeParts: TREE_PARTS.has(group[0]),
      }));
    }
  }
  /** ספר התצוגה שהספר שבמסד (או ספר התצוגה עצמו) נמצא בו. */
  const viewOf = (id) => VIEW_INDEX.find((v) => v.parts.some((p) => p.id === id)) || null;
  const MAKOR = window.MIKRA_MAKOR || {};
  const DIVISIONS_BY_TITLE = new Map(window.MIKRA_DIVISIONS.books.map((b) => [b.name, b]));
  const VERSION = '0.1.40'; // זהה ל-manifest.json (נבדק ב-tests/data.test.js)
  const SECTIONS = ['תורה', 'נביאים', 'כתובים'];

  const DEFAULT_PREFS = {
    startup: 'last', // beginning | last | parasha
    layout: 'mesora', // mesora | printed
    marks: true, // {פ} {ס}
    dorotYears: true, // «קורא הדורות»: השנים בגליון לצד הפסוקים (הבעלים 24.11: לבחירת המשתמש, כ{פ} {ס})
    holyName: 'otzaria', // otzaria | asIs | dalet | kuf | heh
    copyCite: true, // ציון מקור בהעתקה; צורתו — כבחלון ההחלפה (prefs.conv)
    nav: true,
    font: { family: '', size: 0 }, // '' / 0 — כבאוצריא (typography)
    joined: false, // העליות כשהפרשות מחוברות (בהר־בחוקותי וחברותיה)
    erech: { on: false }, // «ערך מקרא»: חלונית מימין
    dorot: { on: false }, // «קורא הדורות» (1409): הסרגל הכרונולוגי בחלונית
    comm: { on: false, sel: {} }, // מפרשים לצד הכתוב: מתג, ובחירת המשתמש לכל חלק
    conv: { book: 'none', parasha: true, parashaWord: true, aliyah: true, mode: 'replace', scope: 'torah' },
  };

  const state = {
    prefs: Object.assign({}, DEFAULT_PREFS),
    otzariaHolyName: undefined, // asIs | kuf | heh | dalet, או undefined כשאינו נגיש
    bookId: null,
    book: null, // { id, title, lines }
    structure: null,
    verseTops: [], // [{ line, top }] לפי סדר, לאיתור המקום הנוכחי
    currentLine: null,
  };

  const $ = (sel, el) => (el || document).querySelector(sel);
  const el = (tag, attrs, children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children || [])) {
      if (c != null) node.append(c);
    }
    return node;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  // ── ערכת הנושא ───────────────────────────────────────────────

  const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

  function applyTheme(theme) {
    if (!theme) return;
    const root = document.documentElement;
    try {
      const cs = theme.colorScheme;
      if (cs && typeof cs === 'object') {
        // הגוונים העדינים והצללים נגזרים מאלה ב-CSS (color-mix).
        for (const [key, value] of Object.entries(cs)) {
          if (typeof value === 'string' && value) root.style.setProperty('--color-' + kebab(key), value);
        }
      }
    } catch (e) { /* צבע פגום אינו מפיל את הדף */ }
    // ערכה כהה: לפי mode; ובלעדיו — לפי בהירות הרקע (צבע המדפים באילן תלוי בזה)
    let dark = theme.mode ? theme.mode === 'dark' : null;
    const surface = theme.colorScheme && theme.colorScheme.surface;
    if (dark === null && typeof surface === 'string' && /^#[0-9a-f]{6}$/i.test(surface)) {
      const n = parseInt(surface.slice(1), 16);
      dark = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) < 128;
    }
    if (dark !== null) document.body.classList.toggle('dark-mode', dark);
    const t = theme.typography;
    if (t && typeof t === 'object') {
      if (t.uiFontFamily) root.style.setProperty('--font-ui', `'${t.uiFontFamily}', system-ui, sans-serif`);
      state.themeTypography = t;
      if (Number(t.lineHeight) > 0) root.style.setProperty('--line-height', String(Number(t.lineHeight)));
    }
    applyReadingFont();
    scheduleLayout();
  }

  /**
   * גופן הכתוב וגודלו: הבחירה שב«תצוגה» גוברת; בלעדיה — של אוצריא (typography).
   * הגופן שנבחר — ואחריו גופן אוצריא, כגיבוי לאותיות שאין בו.
   */
  function applyReadingFont() {
    const root = document.documentElement;
    const t = state.themeTypography || {};
    const f = state.prefs.font || {};
    const chain = [f.family, t.fontFamily].filter(Boolean).map((n) => `'${n}'`);
    if (chain.length) root.style.setProperty('--font-main', `${chain.join(', ')}, 'David', serif`);
    const size = Number(f.size) > 0 ? Number(f.size) : Number(t.fontSize);
    if (size > 0) root.style.setProperty('--reading-size', `${size}px`);
  }

  /**
   * הגופנים המובנים של אוצריא — באותו סדר ובאותן תוויות כבהגדרותיה
   * (lib/theme/app_fonts.dart), בלי רוביק, שאין בו טעמים. אוצריא מזריקה אותם
   * ל-WebView לפני plugin.boot (DESIGN_GUIDE), ולכן באוצריא הם תמיד מוצעים.
   */
  const OTZARIA_FONTS = [['TaameyDavidCLM', 'דוד'], ['FrankRuhlCLM', 'פרנק-רוהל'], ['TaameyAshkenaz', 'טעמי אשכנז'],
    ['KeterYG', 'כתר'], ['Shofar', 'שופר'], ['NotoSerifHebrew', 'נוטו'], ['Tinos', 'טינוס'], ['NotoRashiHebrew', 'רש"י']];
  /** גופני מערכת עם ניקוד וטעמים, שאולי מותקנים; מוצעים רק אלה שנמצאו. */
  const SYSTEM_FONTS = ['Taamey Frank CLM', 'Frank Ruehl CLM', 'David CLM', 'SBL Hebrew', 'Ezra SIL', 'David', 'Narkisim', 'Times New Roman'];
  /** [[ערך, תווית]] — מה שמוצע בבחירת הגופן. */
  function fontChoices() {
    const builtIn = OTZARIA_FONTS.filter(([v]) => Host.inOtzaria || fontAvailable(v));
    return [...builtIn, ...SYSTEM_FONTS.filter(fontAvailable).map((v) => [v, v])];
  }
  const fontProbe = document.createElement('canvas').getContext('2d');
  function fontAvailable(name) {
    const text = 'אבגדהוזחטיכלמנסעפצקרשת abcxyz 0123';
    return ['monospace', 'serif', 'sans-serif'].some((base) => {
      fontProbe.font = `32px ${base}`;
      const plain = fontProbe.measureText(text).width;
      fontProbe.font = `32px '${name}', ${base}`;
      return fontProbe.measureText(text).width !== plain;
    });
  }

  /**
   * גופן הגליון: דרוגולין הארוז (Culmus, GPL v2 — CREDITS.txt). נבנה מן הבתים
   * שב-data/font-drugulin.js (build/make-font.py), ולא ב-url(): באוצריא הדף
   * נטען מ-file://, ושם גופן מקובץ סמוך עלול להיחסם בשקט. ב-FontFace ולא ב-
   * @font-face — כדי שב-CSS כל font-family יהיה דרך משתנה (--font-gutter).
   */
  const DRUGULIN = window.MIKRA_FONT_DRUGULIN;
  if (window.FontFace && document.fonts && DRUGULIN && DRUGULIN.base64) {
    try {
      const bin = atob(DRUGULIN.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const face = new FontFace(DRUGULIN.family, bytes.buffer, { weight: '100 900' });
      document.fonts.add(face);
      face.load().then(() => scheduleLayout(), (e) => console.warn('המקרא כמסורה: גופן הגליון לא נטען', e));
    } catch (e) {
      console.warn('המקרא כמסורה: גופן הגליון לא נטען', e);
    }
  }

  // ── שם הוי"ה ─────────────────────────────────────────────────

  const HOLY_STYLE = { dalet: 'dalet', kuf: 'kuf', heh: 'heh' };

  function holyNameStyle() {
    const pref = state.prefs.holyName;
    const v = pref === 'otzaria' ? state.otzariaHolyName : pref;
    return HOLY_STYLE[v] || null;
  }

  /** החלפת שם הוי"ה בטקסט שבין התגיות בלבד. */
  function holyNameHtml(html) {
    const style = holyNameStyle();
    if (!style || !HolyName) return html;
    return html
      .split(/(<[^>]*>)/)
      .map((part) => (part.startsWith('<') ? part : HolyName.replaceHolyNames(part, { style })))
      .join('');
  }

  /** הגדרת שם הוי"ה באוצריא, אם נגישה (הרשאת settings.read). */
  async function readOtzariaHolyName() {
    const replace = await Host.setting('key-replace-holy-names');
    if (replace === undefined) return undefined;
    if (replace === false) return 'asIs';
    const style = await Host.setting('key-holy-name-style');
    return style === 'heh' ? 'heh' : style === 'dalet' ? 'dalet' : 'kuf';
  }

  // ── הצגת השורה ────────────────────────────────────────────────

  /** תיקוני תצוגה במבנים של המהדורה: ההערות נפתחות בלחיצה. */
  function editionHtml(html) {
    return html
      .replace(/<sup class="footnote-marker">/g,
        '<sup class="footnote-marker" data-nocopy role="button" tabindex="0" aria-expanded="false" title="הערת המהדורה">')
      .replace(/<i class="footnote">/g, '<i class="footnote" data-nocopy>');
  }

  // נקוד על — בשתי התצוגות: זו צורת הנקודות, ולא שינוי בנוסח
  const showHtml = (html) => S.nekudot(holyNameHtml(editionHtml(S.ketivQere(html))));
  const showPrintedHtml = (html) => S.nekudot(holyNameHtml(editionHtml(html)));

  function gutterLabelHtml(first, last) {
    let out = first.part ? `<span class="bk">${esc(first.part)}</span><br>` : '';
    // פרק ופסוק — בפסיק וריווח קטן, כמקובל («ה, א»), ולא בנקודתיים
    if (first.chapter) out += `<b>${first.chapter}</b>,\u2009`;
    out += first.verse;
    if (last && last !== first) out += '־' + (last.chapter ? `${last.chapter},\u2009${last.verse}` : last.verse);
    return out;
  }

  function divisionHtml(d) {
    return '<span class="t">' + (d.parasha ? `<b>${esc(d.parasha)}</b><br>` : '') +
      `<span>${esc(d.aliyah)}</span></span>`;
  }

  /**
   * עלייה כשהפרשות מחוברות — תווית נוספת בגליון הימני, תחת הרגילה. שם שתי
   * הפרשות בכל עלייה, כדי שלא תתחלף בעלייה של החלוקה הרגילה.
   */
  function combinedLabel(s, line) {
    const j = state.prefs.joined && s.combinedAt(line);
    if (!j) return '';
    return `<span class="gl g-dv g-jn" data-nocopy aria-hidden="true"><span class="t">` +
      `<span class="jn-name">${esc(j.name)}</span><br><span>${esc(j.aliyah)}</span></span></span>`;
  }

  // ── צורות השירה (build/make-songs.py ← data/songs.js) ─────────

  const SONGS = (window.MIKRA_SONGS && window.MIKRA_SONGS.songs) || [];
  const HEB_LETTER = /[א-ת]/;
  /** אותיות שאינן בספירה — כמו ב-build/make-songs.py (display_letters). */
  const NOT_COUNTED = '.mk, .footnote, .footnote-marker, .g-cv, .g-dv, .kq-note';

  /**
   * [html] של שורה, חתוך לפי מספרי אותיות: [ks] (בסדר עולה) ← ks.length+1
   * קטעים. החיתוך אחרי סוף המילה של האות הקודמת: סימנים, פסק, {פ}/{ס} ורווח
   * קשיח נשארים בקטע שלפני; הרווח הרגיל — בקטע שאחרי, ונגזם בשולי התא.
   */
  function splitByLetters(html, ks) {
    const box = document.createElement('div');
    box.innerHTML = html;
    const nodes = [];
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) nodes.push(n);
    const counted = (node) => !node.parentElement.closest(NOT_COUNTED);
    // מיקום ההתחלה של כל אות
    const letters = [];
    for (let i = 0; i < nodes.length; i++) {
      if (!counted(nodes[i])) continue;
      const t = nodes[i].data;
      for (let j = 0; j < t.length; j++) if (HEB_LETTER.test(t[j])) letters.push([i, j]);
    }
    const PASEQ = '\u05C0';
    const MAQAF = String.fromCharCode(0x05BE);
    const THIN = '\u2009';
    const SPACE = (ch) => ch === ' ' || ch === '\u00A0';
    const inMark = (i) => !!nodes[i].parentElement.closest('.mk');
    /** התו הבא, החל מ-[i,j], מדלג על [skip]: [i,j], או null בסוף השורה. */
    const nextChar = (i, j, skip) => {
      for (; i < nodes.length; i++, j = 0) {
        const t = nodes[i].data;
        while (j < t.length && skip(t[j])) j++;
        if (j < t.length) return [i, j];
      }
      return null;
    };
    const charAt = (pos) => (pos ? nodes[pos[0]].data[pos[1]] : '');
    /**
     * מפריד מילים: רווח, רגיל או קשיח; ורווח צר — אלא אם אחריו פסק («ואת ׀»
     * במסד: ואת + רווח צר + פסק + רווח צר), שאז הוא והפסק שייכים למילה שלפניו.
     */
    const separatorAt = (i, j) => {
      const ch = nodes[i].data[j];
      if (SPACE(ch)) return true;
      if (ch !== THIN) return false;
      return charAt(nextChar(i, j + 1, (c) => c === THIN)) !== PASEQ;
    };
    const boundary = (k) => {
      if (k <= 0) return [nodes[0] || box, 0];
      if (k >= letters.length) return null;
      let [i, j] = letters[k - 1];
      j += 1;
      // סוף המילה: עד המפריד. סימון {פ}/{ס} שאחרי הרווחים הקשיחים שייך לסוף
      // הפסוק, ולכן נכלל.
      for (;;) {
        const t = nodes[i].data;
        while (j < t.length && !separatorAt(i, j)) {
          // מילה שמחוברת במקף ומתחלקת בין שורות («כְּמוֹ־ | אָבֶן», כבספר
          // תורה): הגבול מיד אחרי המקף.
          if (t[j] === MAQAF) return [nodes[i], j + 1];
          j++;
        }
        if (j < t.length) {
          const next = nextChar(i, j, (c) => SPACE(c) || c === THIN);
          if (next && inMark(next[0])) {
            [i, j] = [next[0], nodes[next[0]].data.length];
            continue;
          }
          return [nodes[i], j];
        }
        if (i === nodes.length - 1) return [nodes[i], j];
        i++;
        j = 0;
      }
    };
    const points = [[nodes[0] || box, 0], ...ks.map(boundary)];
    const out = [];
    for (let p = 0; p < points.length; p++) {
      const range = document.createRange();
      const a = points[p];
      const b = p + 1 < points.length ? points[p + 1] : null;
      if (!a) { out.push(''); continue; }
      range.setStart(a[0], a[1]);
      if (b) range.setEnd(b[0], b[1]);
      else range.setEndAfter(box.lastChild || box);
      const holder = document.createElement('div');
      holder.append(range.cloneContents());
      out.push(holder.innerHTML.replace(/^(?:\s|&nbsp;|\u00A0)+|(?:\s|&nbsp;|\u00A0)+$/g, ''));
    }
    return out;
  }

  // ── ספרי אמ"ת: כל פסוק בשורה, בשני חצאים (הוראת הבעלים) ──────

  /** תהלים, איוב ומשלי. באיוב — רק השירה (ג, ב – מב, ו); המסגרת בפרוזה. */
  const EMET_BOOKS = new Set([28, 29, 30]);
  const JOB_ID = 29;

  function isEmetLine(bookId, s, line) {
    if (!EMET_BOOKS.has(bookId)) return false;
    if (bookId !== JOB_ID) return true;
    const v = s.verseAt(line);
    if (!v) return false;
    const { chapter, verse } = v;
    return (chapter > 3 || (chapter === 3 && verse >= 2)) && (chapter < 42 || (chapter === 42 && verse <= 6));
  }

  /** מקום החלוקה (S.emetSplit) לפי האותיות שבספירה, כמו ב-splitByLetters. */
  function emetSplitAt(html) {
    const box = document.createElement('div');
    box.innerHTML = html;
    let text = '';
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) if (!n.parentElement.closest(NOT_COUNTED)) text += n.data;
    return S.emetSplit(text);
  }

  /** קטעי הפסוקים של ספר אמ"ת ← שורה אחת לכל פסוק ('stich'), וסוף פסקה בסוף הפסוק. */
  function emetTokens(book, s, tokens, display) {
    if (!EMET_BOOKS.has(book.id)) return tokens;
    const out = [];
    for (const tok of tokens) {
      if (tok.kind !== 'piece' || !isEmetLine(book.id, s, tok.line)) {
        out.push(tok);
        continue;
      }
      const last = out[out.length - 1];
      if (last && last.kind === 'stich' && last.line === tok.line) {
        last.end = tok.end;
      } else {
        out.push({ kind: 'stich', line: tok.line, end: tok.end, display });
      }
    }
    return out;
  }

  function renderStich(line, s, display) {
    const html = display(line);
    const k = emetSplitAt(html);
    const [a, b] = k ? splitByLetters(html, [k]) : [html, ''];
    const row = el('p', { class: 'song-row stich' });
    row.innerHTML = `<span class="song-cell al-right">${pieceHtml(s, line, a, true)}</span> ` +
      `<span class="song-cell al-right">${b ? pieceHtml(s, line, b, false) : ''}</span>`;
    return row;
  }

  /** ציוני הגליון של פסוק שמתחיל כאן: פרק ופסוק משמאל, פרשה ועלייה מימין. */
  function gutterLabels(s, line) {
    let labels = '';
    const g = s.gutterAt(line);
    const part = state.partStarts && state.partStarts.get(line);
    // תרי עשר: שם הנביא בגליון הימני, בדרוגולין, כשם פרשה (הוראת הבעלים)
    const separate = !!(state.book && state.book.separate);
    if (part && separate) {
      labels += `<span class="gl g-dv g-bk" data-nocopy aria-hidden="true"><span class="t"><b>${esc(part)}</b></span></span>`;
    }
    if (g) {
      const label = Object.assign({}, g, { part: separate ? null : part || null });
      labels += `<span class="gl g-cv" data-nocopy aria-hidden="true" data-c="${g.chapter || ''}" data-v="${g.verse}"` +
        (label.part ? ` data-part="${esc(label.part)}"` : '') + `><span class="t">${gutterLabelHtml(label)}</span></span>`;
    }
    const d = s.divisionAt(line);
    if (d) labels += `<span class="gl g-dv" data-nocopy aria-hidden="true">${divisionHtml(d)}</span>`;
    return labels + combinedLabel(s, line) + dorotHtml(s, line);
  }

  /**
   * «קורא הדורות» (פריט 1409; הבעלים 24.11): השנה לבריאת העולם בגליון השמאלי, מתחת לציון הפרק והפסוק —
   * קטנה, בגוון חום־זהב בהיר, ואינה בגוף הכתוב ואינה נכנסת להעתקה. מקור: «נתינת הדורות על סדר הדורות»
   * (data/dorot.js) — ההצמדות הוודאיות בלבד; מקום ברמת פרק — בראש הפרק (פסוק א). לחיצה פותחת את הסרגל.
   */
  function dorotHtml(s, line) {
    const D = window.MIKRA_DOROT;
    if (!D || !state.book || state.prefs.dorotYears === false) return '';
    const cv = s.verseAt(line);
    if (!cv) return '';
    const pt = partOf(state.book, line);
    const ev = D[`${pt ? pt.entry.id : state.book.id}:${cv.chapter}:${cv.verse}`];
    if (!ev || !ev.length) return '';
    const tip = ev.map((e) => `${e.y} — ${e.t}` + (e.lv === 'פרק' ? ' (על הפרק)' : '')).join('\n') + '\n«נתינת הדורות על סדר הדורות»';
    return `<span class="gl g-dr" data-nocopy title="${esc(tip)}"><span class="t">${ev.map((e) => esc(e.y)).join(' · ')}</span></span>`;
  }

  function pieceHtml(s, line, html, first) {
    const attrs = `class="v" data-l="${line}"` + (first ? ` id="l-${line}"` : '');
    return `<span ${attrs}>${first ? gutterLabels(s, line) : ''}${showHtml(html)}</span>`;
  }

  /**
   * רצף התצוגה: ספר, קטעי פסוק (עם סוף פסקה), ושירות. שירה מחליפה את קטעי
   * הפסוקים שבתחומה; שורה שהשירה מתחילה או נגמרת באמצעה נחתכת לפי האותיות.
   */
  function mesoraTokens(book, s) {
    const tokens = [];
    for (const block of S.paragraphs(book.lines, s, { marks: state.prefs.marks })) {
      if (block.type === 'book') {
        tokens.push({ kind: 'book', line: block.line });
        continue;
      }
      block.pieces.forEach((p, i) => tokens.push({
        kind: 'piece', line: p.line, html: p.html, first: p.first, end: i === block.pieces.length - 1,
      }));
    }
    const songs = songsOf(book);
    const display = (line) => S.versePieces(book.lines[line][2], { marks: state.prefs.marks }).map((p) => p.html).join('');
    if (!songs.length) return emetTokens(book, s, tokens, display);
    const out = [];
    let t = 0;
    for (const song of songs) {
      const [fromLine, fromK] = song.from;
      const [toLine, toK] = song.to;
      while (t < tokens.length && tokens[t].line < fromLine) out.push(tokens[t++]);
      // השורה שבה השירה מתחילה: מה שלפני השירה נשאר בפסקה, והיא נסגרת
      if (fromK > 0) {
        const [before] = splitByLetters(display(fromLine), [fromK]);
        if (before) out.push({ kind: 'piece', line: fromLine, html: before, first: true, end: true });
      } else if (out.length && out[out.length - 1].kind === 'piece') {
        out[out.length - 1].end = true;
      }
      let lastEnd = false;
      while (t < tokens.length && tokens[t].line <= toLine) lastEnd = tokens[t++].end;
      out.push({ kind: 'song', song, display });
      // השורה שבה השירה נגמרת: מה שאחריה פותח פסקה
      const after = splitByLetters(display(toLine), [toK])[1];
      if (after && after.replace(/<[^>]*>/g, '').trim()) {
        out.push({ kind: 'piece', line: toLine, html: after, first: false, end: lastEnd });
      }
    }
    while (t < tokens.length) out.push(tokens[t++]);
    return emetTokens(book, s, out, display);
  }

  /** השירות שבספר; בספר כפול — שורות החלק השני מוזזות במספר שורות החלק הראשון. */
  function songsOf(book) {
    const parts = book.parts || [{ entry: { id: book.id }, offset: 0 }];
    const at = (p, d) => [p[0] + d, p[1]];
    const out = [];
    for (const part of parts) {
      for (const song of SONGS) {
        if (song.bookId !== part.entry.id) continue;
        const d = part.offset;
        out.push(d ? Object.assign({}, song, {
          from: at(song.from, d),
          to: at(song.to, d),
          rows: song.rows.map((row) => row.map((c) => (c.from ? Object.assign({}, c, { from: at(c.from, d), to: at(c.to, d) }) : c))),
        }) : song);
      }
    }
    return out;
  }

  function renderSong(song, s, display) {
    const box = el('div', { class: 'song', 'data-song': song.id });
    // לכל שורה בתחום השירה — חיתוכים לפי גבולות התאים
    const cuts = new Map();
    for (const row of song.rows) {
      for (const c of row) {
        if (!c.from) continue;
        for (const [line, k] of [c.from, c.to]) {
          if (!cuts.has(line)) cuts.set(line, new Set());
          cuts.get(line).add(k);
        }
      }
    }
    const pieces = new Map(); // line ← { ks, parts }
    for (const [line, set] of cuts) {
      const ks = [...set].filter((k) => k > 0).sort((a, b) => a - b);
      pieces.set(line, { ks, parts: splitByLetters(display(line), ks) });
    }
    const slice = (line, a, b) => {
      // הקטע של השורה בין האות a לאות b (b=null — עד סוף השורה)
      const { ks, parts } = pieces.get(line) || { ks: [], parts: splitByLetters(display(line), []) };
      const ia = a > 0 ? ks.indexOf(a) + 1 : 0;
      const ib = b == null ? parts.length : ks.indexOf(b) + 1;
      return parts.slice(ia, ib).join(' ');
    };
    for (const row of song.rows) {
      const p = el('p', { class: 'song-row' });
      let html = '';
      row.forEach((c, i) => {
        const style = c.width ? ` style="flex: 0 0 ${c.width}%"` : '';
        let inner = '';
        if (c.from) {
          for (let line = c.from[0]; line <= c.to[0]; line++) {
            if (s.kinds[line] !== 'verse') continue;
            const a = line === c.from[0] ? c.from[1] : 0;
            const b = line === c.to[0] ? c.to[1] : null;
            const part = slice(line, a, b);
            if (part) inner += pieceHtml(s, line, part, a === 0) + ' ';
          }
        }
        html += (i ? ' ' : '') + `<span class="song-cell al-${c.align || 'right'}"${style}>${inner.trim()}</span>`;
      });
      p.innerHTML = html;
      box.append(p);
    }
    return box;
  }

  function renderMesora(book, s) {
    const article = el('article', { class: 'book mesora', lang: 'he' });
    let p = null;
    let html = '';
    let stiches = null; // ספרי אמ"ת: פסקה של שורות-פסוק
    const close = () => {
      if (p) {
        p.innerHTML = html;
        article.append(p);
      }
      p = null;
      html = '';
      stiches = null;
    };
    for (const tok of mesoraTokens(book, s)) {
      if (tok.kind === 'stich') {
        if (!stiches) {
          close();
          stiches = el('div', { class: 'song stiches' });
          article.append(stiches);
        }
        stiches.append(renderStich(tok.line, s, tok.display));
        if (tok.end) stiches = null;
        continue;
      }
      stiches = null;
      if (tok.kind === 'book') {
        close();
        // ספר כפול: הכותרת — רק בתחילתו; תחילת החלק השני — בגליון (partStarts)
        if (book.treeParts) {
          // התורה (הבעלים, 19.11): לכל חומש כותרת בגוף הספר, כבנביאים ובכתובים — בראש הספר, ובין החומשים — בתוך השיטין הריקות (מספרן נשמר)
          const pt = partOf(book, tok.line);
          const h = el('h2', { class: 'book-title', 'data-part': pt.entry.id, text: pt.title });
          if (tok.line === 0) { h.id = 'l-0'; h.dataset.l = 0; article.append(h); }
          else article.append(el('div', { class: 'book-gap book-gap-titled', id: 'l-' + tok.line, 'data-l': tok.line, style: `height: ${book.gapLines}lh` }, [h]));
        } else if (book.parts && book.separate) {
          // תרי עשר (הבעלים, 19.11): בראש כל נביא כותרת קטנה ואפורה, ולצדה סמל המידע שלו; בין הנביאים — בתוך השיטין הריקות
          const pt = partOf(book, tok.line);
          const h = el('h3', { class: 'part-head', 'data-part': pt.entry.id, text: pt.title });
          if (tok.line === 0) {
            article.append(el('h2', { class: 'book-title', id: 'l-0', 'data-l': 0, text: book.title }), h);
          } else {
            article.append(el('div', { class: 'book-gap book-gap-titled', id: 'l-' + tok.line, 'data-l': tok.line, style: `height: ${book.gapLines}lh` }, [h]));
          }
        } else if (!book.parts || tok.line === 0) {
          article.append(el('h2', { class: 'book-title', id: 'l-' + tok.line, 'data-l': tok.line, text: book.title }));
        } else if (book.separate) {
          // בין חומש לחומש ובין נביא לנביא — שיטין ריקות, והבא מתחיל בראש שורה
          article.append(el('div', { class: 'book-gap', id: 'l-' + tok.line, 'data-l': tok.line, 'aria-hidden': 'true', style: `height: ${book.gapLines}lh` }));
        }
        continue;
      }
      if (tok.kind === 'song') {
        close();
        article.append(renderSong(tok.song, s, tok.display));
        continue;
      }
      if (!p) {
        p = document.createElement('p');
        p.className = 'para';
      }
      html += pieceHtml(s, tok.line, tok.html, tok.first) + ' ';
      if (tok.end) close();
    }
    close();
    return article;
  }

  function renderPrinted(book, s) {
    const article = el('article', { class: 'book printed', lang: 'he' });
    const parts = [];
    book.lines.forEach((line, i) => {
      const kind = s.kinds[i];
      if (kind === 'book') {
        if (book.treeParts) {
          const pt = partOf(book, i);
          parts.push(`<h2 class="book-title" id="l-${i}" data-l="${i}" data-part="${pt.entry.id}">${esc(pt.title)}</h2>`);
          return;
        }
        if (book.parts && book.separate) {
          const pt = partOf(book, i);
          if (i === 0) parts.push(`<h2 class="book-title" id="l-0" data-l="0">${esc(book.title)}</h2>`);
          parts.push(`<h3 class="part-head" ${i > 0 ? `id="l-${i}" data-l="${i}" ` : ''}data-part="${pt.entry.id}">${esc(pt.title)}</h3>`);
          return;
        }
        parts.push(book.parts && i > 0
          ? `<h3 class="chapter-title part-title" id="l-${i}" data-l="${i}">${esc(partOf(book, i).title)}</h3>`
          : `<h2 class="book-title" id="l-${i}" data-l="${i}">${esc(book.title)}</h2>`);
      } else if (kind === 'chapter') {
        parts.push(`<h3 class="chapter-title" id="l-${i}" data-l="${i}">${esc(S.plainText(line[2]))}</h3>`);
      } else {
        const d = s.divisionAt(i);
        const label = (d ? `<span class="gl g-dv" data-nocopy aria-hidden="true">${divisionHtml(d)}</span>` : '') +
          combinedLabel(s, i) + dorotHtml(s, i);
        const marks = state.prefs.marks ? line[2] : line[2].replace(/<span class="mam-spi-(?:pe|samekh)">[^<]*<\/span>/g, '');
        parts.push(`<p class="verse-line v" id="l-${i}" data-l="${i}">${label}${showPrintedHtml(marks)}</p>`);
      }
    });
    article.innerHTML = parts.join('');
    return article;
  }

  // ── פריסת הגליונות ────────────────────────────────────────────

  let layoutPending = false;
  function scheduleLayout() {
    if (layoutPending) return;
    layoutPending = true;
    requestAnimationFrame(() => {
      layoutPending = false;
      layoutGutters();
    });
  }

  /**
   * ציון אחד לכל שורת תצוגה: כשכמה פסוקים מתחילים באותה שורה, הראשון מציג
   * את הטווח (הפרק מודגש, הפסוק דק) והשאר מוסתרים. פרשה ועלייה סמוכות אינן
   * חופפות: השנייה יורדת מתחת לראשונה. כמו בתיקון לאוצריא.
   */
  /**
   * נקוד על: הנקודות של פסוק — בגובה אחד, מעל הדיו הגבוה ביותר של אותיותיו
   * המנוקדות (עם הטעמים), בגופן ובגודל שמוצגים עכשיו; והתחתונות — מתחת לנמוך
   * ביותר. המדידה בקנבס, באותה שרשרת גופנים כמו הדף.
   */
  const nkCanvas = document.createElement('canvas').getContext('2d');
  function placeNekudot(page) {
    const groups = new Map(); // הפסוק ← אותיותיו המנוקדות
    for (const n of page.querySelectorAll('.nk')) {
      const v = n.closest('[data-l]') || n.parentElement;
      if (!groups.has(v)) groups.set(v, []);
      groups.get(v).push(n);
    }
    for (const letters of groups.values()) {
      const cs = getComputedStyle(letters[0]);
      const size = parseFloat(cs.fontSize);
      nkCanvas.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const box = nkCanvas.measureText('א');
      let ink = 0;
      let inkDown = 0;
      for (const n of letters) {
        const m = nkCanvas.measureText(n.textContent);
        ink = Math.max(ink, m.actualBoundingBoxAscent);
        inkDown = Math.max(inkDown, m.actualBoundingBoxDescent);
      }
      const gap = 0.1 * size;
      const dot = 0.13 * size;
      // ::after ממוקם יחסית לראש תיבת התוכן (קו הבסיס פחות עליית הגופן)
      const top = box.fontBoundingBoxAscent - (ink + gap + dot);
      const bottom = box.fontBoundingBoxDescent - (inkDown + gap + dot);
      for (const n of letters) {
        n.style.setProperty('--nk-top', `${top}px`);
        n.style.setProperty('--nk-bottom', `${bottom}px`);
      }
    }
  }

  /**
   * ריווח הסתומה כשיעורו (הוראת הבעלים): מקום לכתוב «למשפחותיכם» — תשע
   * אותיות — ברווח רגיל לפניה ואחריה. ב-.gap רווח אחד, ו-word-spacing מוסיף
   * לו את המילה ואת הרווח השני. נמדד בגופן ובגודל של הכתוב, ומתעדכן בכל
   * פריסה (שינוי גופן, גודל או רוחב). הרווח עצמו נשאר רווח: נבלע בשבירת שורה.
   */
  const SETUMA_WORD = 'למשפחותיכם';
  function setSetumaGap(page) {
    const text = page.querySelector('.book');
    if (!text) return;
    const cs = getComputedStyle(text);
    nkCanvas.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const word = nkCanvas.measureText(SETUMA_WORD).width;
    const space = nkCanvas.measureText(' ').width;
    page.style.setProperty('--setuma-ws', `${(word + space).toFixed(2)}px`);
  }

  /**
   * ספרי אמ"ת בשני טורים (הוראת הבעלים): כשהחצי הימני גולש לכמה שורות, החצי
   * השמאלי מתחיל מול שורתו האחרונה — העין גומרת את הימני, ורק אז עוברת לשמאלי.
   */
  function layoutStiches(page) {
    const rows = [...page.querySelectorAll('.stich')].filter((row) => row.children[1]);
    if (!rows.length) return;
    // כתיבה: איפוס
    for (const row of rows) row.children[1].style.paddingTop = '';
    if (getComputedStyle(rows[0]).display !== 'flex') return; // ברוחב צר — זה מתחת לזה
    // קריאה
    const cs = getComputedStyle(rows[0].children[0]);
    const lh = parseFloat(cs.lineHeight);
    const em = parseFloat(cs.fontSize);
    if (!(lh > 0 && em > 0)) return;
    const extra = rows.map((row) => Math.round(row.children[0].getBoundingClientRect().height / lh) - 1);
    // כתיבה
    rows.forEach((row, i) => {
      if (extra[i] > 0) row.children[1].style.paddingTop = `${(extra[i] * lh / em).toFixed(3)}em`;
    });
  }

  function layoutGutters() {
    const page = $('#page');
    if (!page) return;
    setSetumaGap(page);
    layoutStiches(page);
    placeNekudot(page);
    const cv = [...page.querySelectorAll('.g-cv')];
    const dv = [...page.querySelectorAll('.g-dv, .g-kq')];
    // כתיבה: איפוס
    const text = (g) => g.querySelector('.t');
    for (const g of cv) {
      g.classList.remove('merged');
      text(g).innerHTML = gutterLabelHtml(labelOf(g));
    }
    for (const g of dv) g.style.top = '';
    // קריאה
    const cvTops = cv.map((g) => ({ g, parent: g.offsetParent, top: g.offsetTop }));
    const dvBoxes = dv.map((g) => ({ g, parent: g.offsetParent, top: g.offsetTop, height: g.offsetHeight }));
    // כתיבה: מיזוג וערימה
    let head = null;
    let last = null;
    const flush = () => {
      if (head && last && last.g !== head.g) text(head.g).innerHTML = gutterLabelHtml(labelOf(head.g), labelOf(last.g));
    };
    for (const item of cvTops) {
      if (head && item.parent === head.parent && Math.abs(item.top - head.top) < 2) {
        item.g.classList.add('merged');
        last = item;
      } else {
        flush();
        head = item;
        last = item;
      }
    }
    flush();
    let prev = null;
    for (const box of dvBoxes) {
      if (prev && box.parent === prev.parent && box.top < prev.bottom) {
        box.g.style.top = prev.bottom + 'px';
        box.top = prev.bottom;
      }
      prev = { parent: box.parent, bottom: box.top + box.height };
    }
    measureVerses();
    updateCurrent();
  }

  function labelOf(g) {
    return { chapter: g.dataset.c || null, verse: g.dataset.v, part: g.dataset.part || null };
  }

  function measureVerses() {
    const content = $('#content');
    const base = content.getBoundingClientRect().top - content.scrollTop;
    state.verseTops = [...$('#page').querySelectorAll('[id^="l-"]')].map((node) => ({
      line: Number(node.dataset.l),
      top: node.getBoundingClientRect().top - base,
    }));
  }

  // ── המקום הנוכחי ──────────────────────────────────────────────

  function lineAtScroll() {
    const tops = state.verseTops;
    if (!tops.length) return null;
    const y = $('#content').scrollTop + 12;
    let lo = 0;
    let hi = tops.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (tops[mid].top <= y) lo = mid;
      else hi = mid - 1;
    }
    return tops[lo].line;
  }

  /** שורת הפסוק הראשונה מ-[line] והלאה (כותרת ספר או פרק ← הפסוק שאחריה). */
  function verseLineFrom(line) {
    const s = state.structure;
    if (!s) return null;
    for (let i = Math.max(0, line); i < s.kinds.length; i++) if (s.kinds[i] === 'verse') return i;
    return null;
  }

  function placeName(line) {
    const s = state.structure;
    const book = state.book;
    if (!s || !book) return '';
    const v = verseLineFrom(line);
    const c = v == null ? null : s.citationAt(v);
    if (c) return `${chapterTitle(book, v)} · פרשת ${c.parasha} · ${c.aliyah}`;
    const cv = v == null ? null : s.verseAt(v);
    return cv ? `${chapterTitle(book, v)} · פרק ${S.toHebrewNumeral(cv.chapter)}` : book.title;
  }

  let savePositionTimer = null;
  function updateCurrent() {
    const line = lineAtScroll();
    if (line == null) return;
    state.currentLine = line;
    $('#subtitle').textContent = placeName(line);
    highlightNav(line);
    scheduleComm();
    scheduleErech();
    clearTimeout(savePositionTimer);
    savePositionTimer = setTimeout(() => {
      Host.save('position', { bookId: state.bookId, line });
    }, 600);
  }

  function scrollToLine(line, smooth) {
    let node = document.getElementById('l-' + line);
    const content = $('#content');
    if (!node) return;
    // הכותרות שמעל השורה (שם הספר/החומש, הפרק) — נראות אף הן, בפתיחת ספר דרך הניווט או האיתור (הבעלים, 19.11)
    let anchor = node.closest('article > *') || node;
    const isHead = (e) => e && (e.matches('h2.book-title, h3.chapter-title, h3.part-head') || e.classList.contains('book-gap-titled'));
    while (isHead(anchor.previousElementSibling)) anchor = anchor.previousElementSibling;
    if (anchor !== (node.closest('article > *') || node)) node = anchor.classList.contains('book-gap-titled') ? (anchor.querySelector('h2, h3.part-head') || anchor) : anchor;
    const top = node.getBoundingClientRect().top - content.getBoundingClientRect().top + content.scrollTop - 12;
    content.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
  }

  // ── הניווט ────────────────────────────────────────────────────

  function rangeText(from, to) {
    const fmt = (p) => {
      const [c, v] = String(p).split(':').map(Number);
      return `${S.toHebrewNumeral(c)},\u2009${S.toHebrewNumeral(v)}`;
    };
    return `${fmt(from)}–${fmt(to)}`;
  }

  // ── האילן: רשימת הספרים, ובתוכה הספר הפתוח (הוראת הבעלים) ────

  /** פתוח/סגור של צומת באילן (מפתח ← בוליאני); בלי ערך — ברירת המחדל שלו. */
  const navOpen = new Map();
  // chevron_down_24_regular מ-Fluent UI System Icons (MIT; CREDITS.txt), כ-ExpandingChevron של אוצריא
  const CHEVRON = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">' +
    '<path d="M4.224 8.448Q4.416 8.256 4.728 8.256Q5.04 8.256 5.28 8.448L12 15.168L18.72 8.448Q19.008 8.16 19.44 8.256Q19.872 8.352 19.992 8.784Q20.112 9.216 19.776 9.552L12.528 16.8Q12.288 16.992 12 16.992Q11.712 16.992 11.472 16.8L4.224 9.552Q3.984 9.312 3.984 9Q3.984 8.688 4.224 8.448Z"/></svg>';

  // arrow_collapse_all_24_regular מ-Fluent UI System Icons (MIT; CREDITS.txt)
  const COLLAPSE_ALL = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">' +
    '<path d="M2.016 4.752Q2.016 4.416 2.232 4.2Q2.448 3.984 2.736 3.984L21.264 3.984Q21.552 3.984 21.768 4.2Q21.984 4.416 21.984 4.728Q21.984 5.04 21.768 5.28Q21.552 5.52 21.264 5.52L2.736 5.52Q2.448 5.52 2.232 5.28Q2.016 5.04 2.016 4.752Z M12 8.736Q12 8.448 12.216 8.232Q12.432 8.016 12.768 8.016L21.264 8.016Q21.552 8.016 21.768 8.232Q21.984 8.448 21.984 8.76Q21.984 9.072 21.768 9.288Q21.552 9.504 21.264 9.504L12.768 9.504Q12.432 9.504 12.216 9.288Q12 9.072 12 8.736Z M7.296 8.208Q7.056 8.016 6.744 8.016Q6.432 8.016 6.24 8.208L3.216 11.232Q2.88 11.52 3 11.952Q3.12 12.384 3.552 12.504Q3.984 12.624 4.272 12.288L6 10.56L6 19.248Q6 19.584 6.216 19.8Q6.432 20.016 6.744 20.016Q7.056 20.016 7.272 19.8Q7.488 19.584 7.488 19.248L7.488 10.56L9.216 12.288Q9.504 12.624 9.936 12.504Q10.368 12.384 10.488 11.952Q10.608 11.52 10.272 11.232L7.296 8.208Z"/></svg>';
  /** כל הצמתים שנבנו — ל«סגירת הכל». */
  const navKeys = new Set();

  /**
   * צומת באילן, כ-NavTreeTile של אוצריא: השורה, וכפתור חץ בקצה — חץ למטה,
   * שמסתובב חצי סיבוב כשהצומת פתוח; הילדים — מתחת, ונבנים בפתיחה הראשונה.
   * [row] מקבל את פעולת הפתיחה/הסגירה, לשורה שלחיצתה פותחת.
   */
  function navNode(key, dflt, row, children, flush) {
    navKeys.add(key);
    let open = navOpen.has(key) ? navOpen.get(key) : dflt;
    // [flush] — ילדים בלי הזחה: שמות המדפים והספרים מיושרים לימין (הוראת הבעלים)
    const body = el('div', { class: flush ? 'nav-children nav-flush' : 'nav-children', hidden: !open });
    const chev = el('button', { class: 'nav-chev', type: 'button' });
    chev.innerHTML = CHEVRON;
    const sync = () => {
      const label = open ? 'צמצום' : 'הרחבה';
      chev.setAttribute('aria-expanded', String(open));
      chev.setAttribute('aria-label', label);
      chev.title = label;
      body.hidden = !open;
      if (open && !body.firstChild) body.append(...[].concat(children()));
    };
    /** [force] — true/false: פתיחה או סגירה; בלי — היפוך. */
    const toggle = (force) => {
      open = typeof force === 'boolean' ? force : !open;
      navOpen.set(key, open);
      sync();
    };
    chev.addEventListener('click', toggle);
    sync();
    // העיגול עם החץ — מימין לכותרת, כבאילן של «כתובה ומסורה»
    return el('div', { class: 'nav-node' }, [el('div', { class: 'nav-row' }, [chev, row(toggle)]), body]);
  }

  /** שורת עלה באילן (ספר סגור): מקום העיגול נשמר, והכותרת מיושרת עם השאר. */
  function navLeaf(button) {
    return el('div', { class: 'nav-row' }, [el('span', { class: 'nav-chev nav-leaf', 'aria-hidden': 'true' }), button]);
  }

  function aliyahButtons(aliyot, mark, part) {
    return aliyot.map((a) => el('button', {
      class: 'nav-aliyah', type: 'button', 'data-line': a.line, 'data-aliyah': mark ? '1' : null,
      onclick: () => part ? goToPartLine(part, a.line) : goTo(a.line),
    }, [a.aliyah, el('span', { class: 'range', text: rangeText(a.from, a.to) })]));
  }

  /** בחירת מקום בניווט מצומצם לחומש לא תגלוש לחומש אחר. */
  function goToPartLine(part, line) {
    if (!part || line < part.offset || line >= part.offset + part.count) return;
    const verse = verseLineFrom(line);
    if (verse == null || verse < part.offset || verse >= part.offset + part.count) return;
    goTo(verse);
  }

  /** הספר הפתוח: פרשות ועליות (בתורה), והפרקים כנדפס — כל אחד צומת. */
  /** הספר הפתוח באילן — כולו, או חלק אחד ממנו ([part]: חומש בתורה שברצף). */
  function bookTree(part) {
    const s = state.structure;
    const book = state.book;
    if (!s) return [];
    const out = [];
    const k = (name) => `${state.bookId}:${name}`;
    const inPart = (line) => !part || (line >= part.offset && line < part.offset + part.count);
    for (const p of s.parashot) {
      if (!inPart(p.line)) continue;
      out.push(navNode(k('p' + p.line), false,
        () => el('button', { class: 'nav-parasha', type: 'button', 'data-line': p.line, text: 'פרשת ' + p.parasha, onclick: () => part ? goToPartLine(part, p.line) : goTo(p.line) }),
        () => aliyahButtons(p.aliyot.filter((a) => inPart(a.line)), true, part)));
      // הפרשות המחוברות — אחרי השנייה שבהן. בלי הדגשת המקום: היא בחלוקה הרגילה.
      const joined = state.prefs.joined && s.combinedParashot.find((c) => c.parts[1] === p.parasha && inPart(c.line));
      if (joined) {
        const node = navNode(k('j' + joined.line), false,
          () => el('button', { class: 'nav-parasha', type: 'button', 'data-line': joined.line, text: `${joined.parasha} (מחוברות)`, onclick: () => part ? goToPartLine(part, joined.line) : goTo(joined.line) }),
          () => aliyahButtons(joined.aliyot.filter((a) => inPart(a.line)), false, part));
        node.classList.add('nav-joined');
        out.push(node);
      }
    }
    // תרי עשר: כל נביא — צומת, ובו פרקיו; השם בדרוגולין, ולחיצה עליו — לתחילתו
    if (book.parts && book.separate && !part) {
      for (const part of book.parts) {
        const first = verseLineFrom(part.offset);
        out.push(navNode(k('part' + part.offset), false,
          (toggle) => el('button', { class: 'nav-subbook', type: 'button', 'data-line': first, text: part.title, onclick: () => { goTo(first); toggle(true); } }),
          () => {
            const grid = el('div', { class: 'nav-chapters' });
            for (const ch of s.chapters) {
              if (ch.line < part.offset || ch.line >= part.offset + part.count) continue;
              const target = verseLineFrom(ch.line);
              grid.append(el('button', {
                type: 'button', 'data-line': target, 'data-chapter': '1', title: `${part.title} פרק ${S.toHebrewNumeral(ch.chapter)}`,
                text: S.toHebrewNumeral(ch.chapter), onclick: () => goToPartLine(part, target),
              }));
            }
            return [grid];
          }));
      }
      return out;
    }
    // הפרקים — בשלב אחד (הוראת הבעלים): הכותרת מופיעה רק עם הרשימה, ובסגירת
    // הספר נסגר הכול
    // רשימת הפרקים — צומת סגור כברירת מחדל (הבעלים, 19.11); נפתח בלחיצה על הכותרת או על החץ
    out.push(navNode(k('chapters' + (part ? ':' + part.offset : '')), false,
      (toggle) => el('button', { class: 'nav-parasha nav-chlist', type: 'button', text: 'פרקים (כנדפס)', onclick: toggle }),
      () => (part ? [part] : book.parts || [null]).flatMap((pt) => {
        const grid = el('div', { class: 'nav-chapters' });
        for (const ch of s.chapters) {
          if (pt && (ch.line < pt.offset || ch.line >= pt.offset + pt.count)) continue;
          const target = verseLineFrom(ch.line);
          grid.append(el('button', {
            type: 'button', 'data-line': target, 'data-chapter': '1',
            title: (pt ? pt.title + ' ' : '') + 'פרק ' + S.toHebrewNumeral(ch.chapter),
            text: S.toHebrewNumeral(ch.chapter), onclick: () => pt ? goToPartLine(pt, target) : goTo(target),
          }));
        }
        return pt && !part ? [el('div', { class: 'nav-part', text: pt.title }), grid] : [grid];
      })));
    return out;
  }

  /**
   * חומש באילן (התורה ברצף): כשהתורה פתוחה — צומת, ובו פרשותיו ופרקיו; פתוח
   * החומש שבו המקום. כשאינה פתוחה — לחיצה פותחת אותה בתחילת החומש.
   */
  function treePartNode(view, entry) {
    const book = state.book;
    if (state.bookId !== view.id || !book || !book.parts) {
      return navLeaf(el('button', { class: 'nav-book', type: 'button', text: entry.title, onclick: () => goToVerse(entry.id, 1, 1) }));
    }
    const part = book.parts.find((p) => p.entry.id === entry.id);
    const here = partOf(book, state.navLine == null ? 0 : state.navLine);
    return navNode('book:' + entry.id, false,
      (toggle) => el('button', { class: 'nav-book current', type: 'button', text: entry.title, onclick: () => { goTo(verseLineFrom(part.offset)); toggle(true); } }),
      () => bookTree(part));
  }

  /**
   * האילן: תורה, נביאים וכתובים, ובכל אחד ספריו; הספר הפתוח — מורחב במקומו.
   * בפתיחה: החלק שבו הספר הפתוח פתוח, והשאר מצומצמים.
   */
  function renderNav() {
    const nav = $('#nav');
    nav.textContent = '';
    const current = VIEW_INDEX.find((v) => v.id === state.bookId);
    for (const section of SECTIONS) {
      nav.append(navNode('sec:' + section, false,
        (toggle) => el('button', { class: 'nav-section', type: 'button', text: section, onclick: toggle }),
        () => VIEW_INDEX.filter((v) => v.section === section).flatMap((v) => {
          if (v.treeParts) return v.parts.map((entry) => treePartNode(v, entry));
          return [v.id === state.bookId
            ? navNode('book:' + v.id, false,
              (toggle) => el('button', { class: 'nav-book current', type: 'button', text: v.title, onclick: toggle }),
              () => bookTree(), !!v.separate)
            : navLeaf(el('button', { class: 'nav-book', type: 'button', text: v.title, onclick: () => openBook(v.id, null) }))];
        }), true));
    }
  }

  function collapseAll() {
    for (const key of navKeys) navOpen.set(key, false);
    renderNav();
  }

  let navBranchSig = null;
  /**
   * האילן מכווץ כברירת מחדל, ורק בעמידה על גוף הטקסט נפתח הענף הפרטי שבו המקום (הוראת הבעלים, 19.11):
   * מדף ← ספר ← פרשה (או נביא בתרי עשר). אותו ענף נפתח פעם אחת — «סגירת הכל» נשארת סגורה עד שהמקום עובר לענף אחר.
   */
  function ensureNavBranch(atLine) {
    const cur = VIEW_INDEX.find((v) => v.id === state.bookId);
    const st = state.structure;
    const book = state.book;
    if (!cur || !st || !book || atLine == null) return false;
    const verse = verseLineFrom(atLine);
    const line = verse == null ? atLine : verse;
    const part = book.parts ? partOf(book, line) : null;
    const keys = ['sec:' + cur.section, 'book:' + (cur.treeParts && part ? part.entry.id : cur.id)];
    let pr = null;
    for (const q of st.parashot || []) { if (q.line <= line) pr = q; else break; }
    if (pr) keys.push(state.bookId + ':p' + pr.line);
    if (book.parts && book.separate && part) keys.push(state.bookId + ':part' + part.offset);
    const sig = keys.join('|');
    if (sig === navBranchSig) return false;
    navBranchSig = sig;
    let changed = false;
    for (const key of keys) {
      if (navOpen.get(key) !== true) { navOpen.set(key, true); changed = true; }
    }
    if (changed) renderNav();
    return changed;
  }

  function highlightNav(atLine) {
    const nav = $('#nav');
    if (nav.hidden) return;
    ensureNavBranch(atLine);
    const verse = verseLineFrom(atLine);
    const line = verse == null ? atLine : verse;
    const pick = (selector) => {
      let best = null;
      for (const b of nav.querySelectorAll(selector)) {
        if (Number(b.dataset.line) <= line) best = b;
      }
      return best;
    };
    const current = [pick('[data-aliyah]'), pick('[data-chapter]')];
    for (const b of nav.querySelectorAll('button[data-line][aria-current]')) {
      if (!current.includes(b)) b.removeAttribute('aria-current');
    }
    for (const b of current) {
      if (!b || b.hasAttribute('aria-current')) continue;
      b.setAttribute('aria-current', 'true');
      if (b.offsetParent) b.scrollIntoView({ block: 'nearest' }); // לא בצומת מצומצם
    }
  }

  function goTo(line) {
    scrollToLine(line, false);
    updateCurrent(); // הגלילה המיידית כבר חלה; המקום הנוכחי מתעדכן מיד
    $('#content').focus({ preventScroll: true });
  }

  /** הבא או הקודם: עלייה בתורה, ופרק בשאר הספרים. dir = 1 | -1 */
  function step(dir) {
    const s = state.structure;
    if (!s) return;
    const starts = s.parashot.length
      ? s.parashot.flatMap((p) => p.aliyot.map((a) => a.line))
      : s.chapters.map((c) => verseLineFrom(c.line));
    const here = state.currentLine == null ? 0 : state.currentLine;
    const target = dir > 0 ? starts.find((l) => l > here) : [...starts].reverse().find((l) => l < here - 1);
    if (target != null) goTo(target);
  }

  // ── טעינת ספר ─────────────────────────────────────────────────

  function loadBookScript(entry) {
    const books = window.MIKRA_BOOKS || {};
    if (books[entry.id]) return Promise.resolve(books[entry.id]);
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = entry.file;
      script.onload = () => {
        const book = (window.MIKRA_BOOKS || {})[entry.id];
        book ? resolve(book) : reject(new Error('missing'));
      };
      script.onerror = () => reject(new Error('load'));
      document.head.append(script);
    });
  }

  const viewBooks = new Map(); // מזהה תצוגה ← הספר המאוחד

  /**
   * ספר התצוגה: ספר אחד — כמות שהוא; זוג — שורות שני החלקים ברצף, ו-parts:
   * [{ entry, title, offset, count }] (offset — מספר השורה הראשונה של החלק).
   */
  async function loadView(view) {
    if (view.parts.length === 1) return loadBookScript(view.parts[0]);
    if (viewBooks.has(view.id)) return viewBooks.get(view.id);
    const books = await Promise.all(view.parts.map(loadBookScript));
    const lines = [];
    const parts = books.map((b, k) => {
      const part = { entry: view.parts[k], title: b.title, offset: lines.length, count: b.lines.length };
      lines.push(...b.lines);
      return part;
    });
    const book = { id: view.id, title: view.title, lines, parts, separate: !!view.separate, gapLines: view.gapLines || 0, treeParts: !!view.treeParts };
    viewBooks.set(view.id, book);
    return book;
  }

  /** החלק (א/ב) שהשורה בתוכו, או null בספר שאינו כפול. */
  function partOf(book, line) {
    if (!book || !book.parts) return null;
    let part = book.parts[0];
    for (const p of book.parts) if (line >= p.offset) part = p;
    return part;
  }

  /** שם הספר לציון לפי פרק ופסוק: בספר כפול — שם החלק (שמואל ב), שהפרקים לפיו. */
  const chapterTitle = (book, line) => (partOf(book, line) || book).title;

  async function openBook(bookId, line) {
    const entry = viewOf(bookId) || VIEW_INDEX[0];
    const page = $('#page');
    page.textContent = '';
    page.append(el('div', { class: 'status', text: 'טוען את ' + entry.title + '…' }));
    let book;
    try {
      book = await loadView(entry);
    } catch (e) {
      page.textContent = '';
      page.append(el('div', { class: 'status error', text: `לא הצלחתי לטעון את ${entry.title}.` }));
      return;
    }
    // מקום שנשמר בחלק השני של ספר כפול (לפני האיחוד): במספור של ספר התצוגה
    if (line != null && book.parts && bookId !== entry.id) {
      const part = book.parts.find((p) => p.entry.id === bookId);
      if (part) line += part.offset;
    }
    // ספר תצוגה מכמה ספרים: החלוקות (פרשות ועליות) — לכל ספר בתחום שורותיו
    const structure = S.parse(book.lines, book.parts
      ? { parts: book.parts.map((p) => ({ offset: p.offset, count: p.count, divisions: DIVISIONS_BY_TITLE.get(p.title) })) }
      : { divisions: DIVISIONS_BY_TITLE.get(book.title) });
    state.navLine = line; // לאילן: החומש שבו המקום
    state.bookId = entry.id;
    state.book = book;
    state.structure = structure;
    // תחילת כל חלק בספר כפול: הפסוק הראשון שלו ← «שמואל א», «שמואל ב» בגליון
    state.partStarts = new Map();
    if (structure && book.parts) {
      for (const p of book.parts) {
        for (let i = p.offset; i < p.offset + p.count; i++) {
          if (structure.kinds[i] === 'verse') {
            const label = PART_LABEL[book.title] ? PART_LABEL[book.title](p.title) : p.title;
            if (label) state.partStarts.set(i, label);
            break;
          }
        }
      }
    }
    page.textContent = '';
    if (!structure) {
      page.append(el('div', { class: 'status error', text: 'מבנה הספר אינו מוכר.' }));
      return;
    }
    page.append(state.prefs.layout === 'printed' ? renderPrinted(book, structure) : renderMesora(book, structure));
    decorateBookTitles(page, book);
    renderNav();
    layoutGutters();
    if (line != null) scrollToLine(line, false);
    else $('#content').scrollTop = 0;
    measureVerses();
    updateCurrent();
  }

  function rerender() {
    const line = state.currentLine;
    if (state.bookId != null) openBook(state.bookId, line);
  }

  // ── העתקה עם ציון מקור ───────────────────────────────────────

  function lineOfNode(node) {
    const e = node && (node.nodeType === 1 ? node : node.parentElement);
    const host = e && e.closest('[data-l]');
    return host ? Number(host.dataset.l) : null;
  }

  /** הטקסט המוצג שבבחירה, בלי ציוני הגליון, ההערות והסימונים. */
  function selectedText(range) {
    const frag = range.cloneContents();
    for (const n of frag.querySelectorAll('[data-nocopy]')) n.remove();
    // נקוד על: האות כמו במהדורה, עם הנקודה
    for (const n of frag.querySelectorAll('.nk[data-src]')) n.textContent = n.dataset.src;
    const blocks = frag.querySelectorAll('p, h2, h3');
    const text = blocks.length
      ? [...blocks].map((b) => b.textContent).join('\n')
      : frag.textContent;
    return S.copyText(text);
  }

  /**
   * ציון המקור בהעתקה — בצורה שנבחרה בחלון ההחלפה (מקור אחד, הוראת הבעלים):
   * בתורה — ספר, פרשה ועלייה כפי שנבחרו; בנביאים ובכתובים, ב«כל המקרא» — שם
   * הספר בלבד (ספר כפול — בלי א/ב); ואחרת — ספר, פרק ופסוק (בספר כפול — שם
   * החלק, שהפרקים לפיו).
   */
  function citationFor(fromLine, toLine) {
    if (!state.prefs.copyCite) return null;
    const s = state.structure;
    const title = chapterTitle(state.book, fromLine);
    const conv = state.prefs.conv || {};
    const a = s.verseAt(verseLineFrom(fromLine));
    let endLine = toLine;
    while (endLine > 0 && s.kinds[endLine] !== 'verse') endLine--;
    const b = s.verseAt(endLine) || a;
    if (!a) return null;
    const ref = { book: title, chapter: a.chapter, verse: a.verse, toChapter: b.chapter, toVerse: b.verse };
    const trad = converter.traditionalOf(ref);
    if (trad) return converter.formatTraditional(trad, conv);
    if (conv.scope === 'all') {
      const name = viewTitle(title); // ספר כפול — בלי א/ב; עזרא ונחמיה — כל ספר בשמו
      return conv.book === 'sefer' ? `ספר ${name}` : name;
    }
    const h = S.toHebrewNumeral;
    let out = `${title} ${h(a.chapter)}, ${h(a.verse)}`;
    if (b.chapter !== a.chapter) out += ` – ${h(b.chapter)}, ${h(b.verse)}`;
    else if (b.verse !== a.verse) out += `–${h(b.verse)}`;
    return out;
  }

  function onCopy(event) {
    const sel = document.getSelection();
    if (!sel || sel.isCollapsed || !state.structure) return;
    const range = sel.getRangeAt(0);
    if (!$('#page').contains(range.commonAncestorContainer)) return;
    try {
      const text = selectedText(range);
      if (!text) return;
      const from = lineOfNode(range.startContainer);
      const to = lineOfNode(range.endContainer);
      const cite = from == null ? null : citationFor(from, to == null ? from : to);
      event.clipboardData.setData('text/plain', cite ? `${text} (${cite})` : text);
      event.preventDefault();
      toast(cite ? `הועתק, בציון (${cite})` : 'הועתק');
    } catch (e) {
      /* אם משהו נכשל — ההעתקה הרגילה של הדפדפן */
    }
  }

  // ── חלוניות ───────────────────────────────────────────────────

  let toastTimer = null;
  function toast(message) {
    const t = $('#toast');
    t.textContent = message;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  let returnFocus = null;
  function openOverlay(id) {
    closeAll();
    returnFocus = document.activeElement;
    $('#scrim').hidden = false;
    const panel = $(id);
    panel.hidden = false;
    const first = panel.querySelector('[autofocus]') || panel.querySelector('.overlay-body button, .icon-close');
    if (first) first.focus();
  }

  // ── «מקור נפתח»: המידע על הספר — חלון פנימי (הבעלים, 18–19.11: סמל ספר פתוח לצד הכותרת, משמאל; ההקשה פותחת חלון פנימי: קצר#ארוך, נכתב עליו).
  //    הנתונים: data/bookinfo.js — ייצוא חד־כיווני מ«מקור נפתח» בשעת הבנייה (build/make-bookinfo.py); אין תלות בזמן ריצה. ──
  const BOOKINFO = (window.MIKRA_BOOKINFO || { books: {} }).books;
  const biIds = (book) => (book.parts ? book.parts.map((p) => p.entry.id) : [book.id]);

  /** מפלסי הצבע שבנוסח: שחור מאומת · אפור (U+2062…U+2063) · חום (U+2061…U+2064) — החום אינו מוצג ללומד. */
  function biRich(text, parent) {
    const segs = [];
    let level = 'b';
    let buf = '';
    const flush = () => { if (buf.trim() && level !== 'h') segs.push([level, buf]); buf = ''; };
    for (const ch of String(text || '')) {
      if (ch === '⁢') { flush(); level = 'g'; }
      else if (ch === '⁡') { flush(); level = 'h'; }
      else if (ch === '⁣' || ch === '⁤') { flush(); level = 'b'; }
      else if (ch >= '⁠' && ch <= '⁤') { /* סימן אחר — מושמט */ }
      else buf += ch;
    }
    flush();
    for (const [lv, t] of segs) parent.append(lv === 'g' ? el('span', { class: 'bi-grey', text: t }) : document.createTextNode(t));
  }

  /** פריטי «נכתב עליו» שבכל חלקי הספר המחולק (בתרי עשר — «נכתב עליו» של כללות תרי עשר). */
  function biSharedAq(ids) {
    const infos = ids.map((id) => BOOKINFO[id]);
    if (infos.some((x) => !x)) return [];
    const sets = infos.map((x) => new Set((x.aq || []).map(biKey)));
    return (infos[0].aq || []).filter((it) => sets.every((s) => s.has(biKey(it))));
  }

  function biSection(id, withTitle, hideKeys) {
    const info = BOOKINFO[id];
    const sec = el('section', { class: 'bi-sec' });
    const idx = INDEX.find((x) => x.id === id);
    if (withTitle) sec.append(el('h3', { class: 'bi-h', text: idx ? idx.title : String(id) }));
    if (!info) {
      sec.append(el('p', { class: 'bi-none', text: 'אין מידע על ספר זה ב«מקור נפתח».' }));
      return sec;
    }
    if (info.short) {
      const p = el('p', { class: 'bi-short' });
      biRich(info.short, p);
      sec.append(p);
    }
    if (info.long) {
      const p = el('p', { class: 'bi-long' });
      biRich(info.long, p);
      sec.append(p);
    }
    if (info.qb && info.qb.p && info.qb.p.length) {
      sec.append(el('div', { class: 'bi-qbox' }, [
        el('span', { text: '«' + info.qb.p.join(' ... ') + '»' }),
        info.qb.c ? el('span', { class: 'bi-qbox-c', text: ' (' + info.qb.c + ')' }) : null,
      ]));
    }
    const aq = (info.aq || []).filter((it) => !(hideKeys && hideKeys.has(biKey(it))));
    if (aq.length) sec.append(biAqBox(aq));
    return sec;
  }

  /** «נכתב עליו»: הציטוטים, ואחריהם ההפניות («אוצר מדרשים» וכד') — בסוף, באפור (הבעלים, 19.11). */
  function biAqBox(items) {
    const box = el('div', { class: 'bi-aq' }, [el('h4', { class: 'bi-aqh', text: items[0].h || 'נכתב עליו' })]);
    const links = [];
    for (const it of items) {
      if (it.kind === 'see_also' || it.kind === 'link') {
        links.push(el('p', { class: 'bi-link', text: (it.n ? it.n + ': ' : '') + (it.cite || '') }));
        continue;
      }
      if (!it.text) continue;
      box.append(el('p', { class: 'bi-q' + (it.l === 'b' ? ' bi-q-b' : ''), text: '«' + String(it.text).replace(/[⁠-⁤]/g, '') + '»' }));
      if (it.cite) box.append(el('p', { class: 'bi-cite', text: '(' + it.cite + ')' }));
    }
    links.forEach((p) => box.append(p));
    return box;
  }

  // ── ספר מחולק (שמואל א–ב, מלכים, עזרא ונחמיה, דברי הימים, תרי עשר): מה ששווה בחלקיו — פעם אחת (הבעלים, 19.11) ──
  const biKey = (it) => [it.kind || '', it.n || '', it.cite || '', it.text || ''].join('\u0001');
  const BI_MARKS = /[⁠-⁤]/g;

  /**
   * הפתיחה המשותפת לכל הנוסחים: רצף מילים זהה (בלי פסיק/נקודה בסוף מילה), הנחתך בסוף משפט או הערה מרובעת.
   * מחזיר { lead, rests } — ה-rests הם מה שנשאר בכל נוסח; מפלס הצבע נשמר בחיתוך.
   */
  function biCommonLead(texts, minWords) {
    if (texts.some((t) => !t)) return null;
    const toks = texts.map((t) => { const out = []; const re = /\S+/g; let m; while ((m = re.exec(t))) out.push({ raw: m[0], end: m.index + m[0].length }); return out; });
    const norm = (x) => x.raw.replace(BI_MARKS, '').replace(/[,.;:]+$/, '');
    const cut = (x) => /[.\]]$/.test(x.raw.replace(BI_MARKS, ''));
    let n = 0;
    const max = Math.min(...toks.map((a) => a.length));
    while (n < max && toks.every((a) => norm(a[n]) === norm(toks[0][n]))) n++;
    let k = n;
    while (k >= minWords && !toks.some((a) => cut(a[k - 1]))) k--;
    if (k < minWords) return null;
    let lead = texts[0].slice(0, toks[0][k - 1].end);
    // מפלס הצבע בנקודת החיתוך
    let lastMark = null;
    for (const ch of lead) if (ch >= '⁠' && ch <= '⁤') lastMark = ch;
    const reopen = lastMark === '⁢' ? '⁢' : lastMark === '⁡' ? '⁡' : '';
    if (reopen) lead += reopen === '⁢' ? '⁣' : '⁤';
    lead = lead.replace(/[,;:]+$/, '');
    if (!/\.$/.test(lead.replace(BI_MARKS, ''))) lead += '.';
    // «עוסק…» ולא «והוא עוסק…» (הבעלים, 19.11): המשפט הנמשך אינו נפתח בוי"ו החיבור
    const rests = texts.map((t, i) => reopen + t.slice(toks[i][k - 1].end).replace(/^[\s,.;:]+/, '').replace(/^([⁠-⁤]*)והוא\s+/, '$1'));
    return { lead, rests: rests.map((r) => (r.replace(BI_MARKS, '').trim() ? r : '')) };
  }

  function biMerged(ids) {
    const infos = ids.map((id) => BOOKINFO[id]);
    if (infos.some((x) => !x)) return ids.map((id) => biSection(id, true));
    const shortL = biCommonLead(infos.map((x) => x.short), 4);
    const longL = biCommonLead(infos.map((x) => x.long), 6);
    const aqSets = infos.map((x) => new Set((x.aq || []).map(biKey)));
    const sharedAq = (infos[0].aq || []).filter((it) => aqSets.every((s) => s.has(biKey(it))));
    const sharedKeys = new Set(sharedAq.map(biKey));
    const qbSame = infos[0].qb && infos[0].qb.p && infos[0].qb.p.length && infos.every((x) => JSON.stringify(x.qb) === JSON.stringify(infos[0].qb));
    const out = [];
    const head = el('section', { class: 'bi-sec' });
    if (shortL) { const p = el('p', { class: 'bi-short' }); biRich(shortL.lead, p); head.append(p); }
    if (longL) { const p = el('p', { class: 'bi-long' }); biRich(longL.lead, p); head.append(p); }
    if (head.children.length) out.push(head);
    ids.forEach((id, i) => {
      const info = infos[i];
      const sec = el('section', { class: 'bi-sec' });
      const idx = INDEX.find((x) => x.id === id);
      sec.append(el('h3', { class: 'bi-h', text: idx ? idx.title : String(id) }));
      const sh = shortL ? shortL.rests[i] : info.short;
      const lg = longL ? longL.rests[i] : info.long;
      if (sh) { const p = el('p', { class: 'bi-short' }); biRich(sh, p); sec.append(p); }
      if (lg) { const p = el('p', { class: 'bi-long' }); biRich(lg, p); sec.append(p); }
      if (info.qb && info.qb.p && info.qb.p.length && !qbSame) {
        sec.append(el('div', { class: 'bi-qbox' }, [el('span', { text: '«' + info.qb.p.join(' ... ') + '»' }), info.qb.c ? el('span', { class: 'bi-qbox-c', text: ' (' + info.qb.c + ')' }) : null]));
      }
      const own = (info.aq || []).filter((it) => !sharedKeys.has(biKey(it)));
      if (own.length) sec.append(biAqBox(own));
      out.push(sec);
    });
    const tail = el('section', { class: 'bi-sec' });
    if (qbSame) tail.append(el('div', { class: 'bi-qbox' }, [el('span', { text: '«' + infos[0].qb.p.join(' ... ') + '»' }), infos[0].qb.c ? el('span', { class: 'bi-qbox-c', text: ' (' + infos[0].qb.c + ')' }) : null]));
    if (sharedAq.length) tail.append(biAqBox(sharedAq));
    if (tail.children.length) out.push(tail);
    return out;
  }

  function buildBookInfoDialog() {
    return el('div', { id: 'bi-scrim', class: 'dialog-scrim', hidden: true, onclick: (e) => { if (e.target.id === 'bi-scrim') closeAll(); } }, [
      el('section', { id: 'bi-dialog', class: 'dialog bi-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bi-title' }, [
        el('header', { class: 'dialog-head' }, [
          el('h2', { id: 'bi-title', text: '' }),
          el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: closeAll }),
        ]),
        el('div', { id: 'bi-body', class: 'bi-body' }),
      ]),
    ]);
  }

  /** partId — חומש/ספר אחד מתוך ספר התצוגה: המידע שלו בלבד (הבעלים, 19.11: «לכל ספר המידע שלו»). */
  function openBookInfo(book, partId) {
    closeAll();
    returnFocus = document.activeElement;
    const ids = partId ? [partId] : biIds(book);
    const one = partId && INDEX.find((x) => x.id === partId);
    $('#bi-title').textContent = (one ? one.title : book.title) + ' — מקור נפתח';
    const body = $('#bi-body');
    body.textContent = '';
    const collective = !!(book.parts && book.separate && !book.treeParts); // תרי עשר (הבעלים, 19.11)
    if (collective && !partId) {
      // כותרת תרי עשר: רק מה שנוגע לכללות (ה«נכתב עליו» המשותף לכל הנביאים) — לא ספריו
      const shared = biSharedAq(ids);
      const sec = el('section', { class: 'bi-sec' });
      if (shared.length) sec.append(biAqBox(shared));
      else sec.append(el('p', { class: 'bi-none', text: 'אין מידע על כללות «' + book.title + '» ב«מקור נפתח».' }));
      body.append(sec);
    } else if (ids.length > 1) biMerged(ids).forEach((s) => body.append(s));
    else body.append(biSection(ids[0], false, collective ? new Set(biSharedAq(biIds(book)).map(biKey)) : null));
    $('#bi-scrim').hidden = false;
    const x = $('#bi-dialog .icon-close');
    if (x) x.focus();
  }

  /** סמל ספר פתוח (עיצוב מקורי), משמאל לכותרת הספר; אינו נכנס להעתקה. */
  function biButton(book, partId) {
    const ico = el('span', { class: 'bi-ico', 'aria-hidden': 'true' });
    ico.innerHTML = '<svg viewBox="0 0 24 24" width="1em" height="1em" focusable="false"><path d="M3 5.5c3-1.2 6-1.2 9 .7 3-1.9 6-1.9 9-.7V19c-3-1.2-6-1.2-9 .7-3-1.9-6-1.9-9-.7z M12 6.2V19.7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/></svg>';
    return el('button', {
      class: 'bi-btn', type: 'button', 'data-nocopy': true, 'aria-label': 'מידע על הספר — «מקור נפתח»', title: 'מידע על הספר — «מקור נפתח»',
      onclick: (e) => { e.stopPropagation(); openBookInfo(book, partId); },
    }, [ico]);
  }

  /** הסמל — בכל כותרת ספר שבדף הנוכחי (בשני מצבי התצוגה). */
  function decorateBookTitles(root, book) {
    for (const h of root.querySelectorAll('h2.book-title, h3.part-head')) {
      if (!h.querySelector('.bi-btn')) h.append(biButton(book, h.dataset.part ? Number(h.dataset.part) : null));
    }
  }

  function closeAll() {
    const wasOpen = !$('#scrim').hidden || !$('#view-pop').hidden || !$('#conv-scrim').hidden || !$('#bi-scrim').hidden;
    $('#scrim').hidden = true;
    $('#conv-scrim').hidden = true;
    $('#bi-scrim').hidden = true;
    for (const p of document.querySelectorAll('.overlay-panel')) p.hidden = true;
    $('#view-pop').hidden = true;
    $('#btn-view').setAttribute('aria-expanded', 'false');
    if (wasOpen && returnFocus && document.contains(returnFocus)) returnFocus.focus();
    returnFocus = null;
  }

  function radios(name, legend, options, value, onChange) {
    const fs = el('fieldset', {}, [el('legend', { text: legend })]);
    for (const [v, label, hint] of options) {
      fs.append(el('label', {}, [
        el('input', {
          type: 'radio', name, value: v, checked: v === value,
          onchange: () => onChange(v),
        }),
        label,
      ]));
      if (hint) fs.append(el('div', { class: 'hint', text: hint }));
    }
    return fs;
  }

  async function setPref(key, value) {
    state.prefs[key] = value;
    await Host.save('prefs', state.prefs);
  }

  function buildViewPopover() {
    const pop = $('#view-pop');
    pop.textContent = '';
    const p = state.prefs;
    pop.append(radios('startup', 'בפתיחה', [
      ['beginning', 'תחילת בראשית'],
      ['last', 'המקום האחרון'],
      ['parasha', 'פרשת השבוע (לוח אוצריא)'],
    ], p.startup, async (v) => { await setPref('startup', v); }));
    pop.append(el('div', { class: 'hint', text: 'הבחירה תחול בפתיחה הבאה של התוסף.' }));
    pop.append(radios('layout', 'גוף הטקסט', [
      ['mesora', 'כמסורה — רצוף, ופרק ופסוק בגליון'],
      ['printed', 'כנדפס — פרקים, ופסוק לשורה'],
    ], p.layout, async (v) => { await setPref('layout', v); rerender(); }));

    const marks = el('fieldset', {}, [el('legend', { text: 'סימוני הפרשיות' })]);
    marks.append(el('label', {}, [
      el('input', {
        type: 'checkbox', checked: p.marks,
        onchange: async (e) => { await setPref('marks', e.target.checked); rerender(); },
      }),
      'להציג {פ} ו־{ס}',
    ]));
    // «קורא הדורות» (הבעלים 24.11): השנים לבריאת העולם בגליון — לבחירת המשתמש, כסימוני הפרשיות
    if (window.MIKRA_DOROT) marks.append(el('label', {}, [
      el('input', {
        type: 'checkbox', checked: p.dorotYears !== false,
        onchange: async (e) => { await setPref('dorotYears', e.target.checked); rerender(); },
      }),
      'להציג את השנים («קורא הדורות») לצד הפסוקים',
    ]));
    pop.append(marks);

    // 1 · גופן הכתוב וגודלו — ברירת המחדל: של אוצריא
    const t = state.themeTypography || {};
    const f = p.font || {};
    const fontBox = el('fieldset', {}, [el('legend', { text: 'גופן הכתוב וגודלו' })]);
    const label = (v) => (OTZARIA_FONTS.find(([n]) => n === v) || [v, v])[1];
    const choices = fontChoices().filter(([v]) => v !== t.fontFamily);
    if (f.family && !choices.some(([v]) => v === f.family)) choices.push([f.family, label(f.family)]);
    const family = el('select', { class: 'select', 'aria-label': 'גופן' }, [
      el('option', { value: '', text: 'כבאוצריא' + (t.fontFamily ? ` (${label(t.fontFamily)})` : '') }),
      ...choices.map(([v, l]) => el('option', { value: v, text: l })),
    ]);
    family.value = f.family || '';
    const SIZES = [16, 18, 20, 22, 24, 26, 28, 30, 32, 36, 40, 44, 48];
    const size = el('select', { class: 'select', 'aria-label': 'גודל' }, [
      el('option', { value: '0', text: 'כבאוצריא' + (t.fontSize ? ` (${t.fontSize})` : '') }),
      ...SIZES.map((n) => el('option', { value: String(n), text: String(n) })),
    ]);
    size.value = String(Number(f.size) || 0);
    const onFont = async () => {
      await setPref('font', { family: family.value, size: Number(size.value) });
      applyReadingFont();
      layoutGutters(); // מיד: הגליונות, הנקוד וריווח הסתומה — לפי הגופן החדש
    };
    family.addEventListener('change', onFont);
    size.addEventListener('change', onFont);
    fontBox.append(el('div', { class: 'font-row' }, [family, size]));
    pop.append(fontBox);

    const joined = el('fieldset', {}, [el('legend', { text: 'פרשות מחוברות' })]);
    joined.append(el('label', {}, [
      el('input', {
        type: 'checkbox', checked: !!p.joined,
        onchange: async (e) => { await setPref('joined', e.target.checked); rerender(); },
      }),
      'להציג את העליות כשהפרשות מחוברות',
    ]));
    joined.append(el('div', { class: 'hint', text: 'בהר־בחוקותי וחברותיה: בגליון הימני, תחת החלוקה הרגילה, ובניווט. ההעתקה — לפי החלוקה הרגילה.' }));
    pop.append(joined);

    const holy = [
      ['asIs', 'ככתבו'],
      ['dalet', 'ידוד'],
      ['kuf', 'יקוק'],
      ['heh', "ה'"],
    ];
    if (state.otzariaHolyName !== undefined) {
      const names = { asIs: 'ככתבו', dalet: 'ידוד', kuf: 'יקוק', heh: "ה'" };
      holy.unshift(['otzaria', `כבאוצריא (${names[state.otzariaHolyName] || 'יקוק'})`]);
    }
    pop.append(radios('holy', 'שם הוי"ה', holy,
      p.holyName === 'otzaria' && state.otzariaHolyName === undefined ? 'asIs' : p.holyName,
      async (v) => { await setPref('holyName', v); rerender(); }));

    // צורת הציון — רק בחלון ההחלפה (הוראת הבעלים: מקור אחד); כאן — אם להוסיף
    const cite = el('fieldset', {}, [el('legend', { text: 'ציון המקור בהעתקה' })]);
    cite.append(el('label', {}, [
      el('input', { type: 'checkbox', checked: p.copyCite !== false, onchange: (e) => setPref('copyCite', e.target.checked) }),
      'להוסיף ציון מקור לטקסט המועתק',
    ]));
    cite.append(el('div', { class: 'hint', text: 'הצורה — כפי שנבחרה בחלון «החלפת ציונים».' }));
    pop.append(cite);
  }

  function toggleView() {
    const pop = $('#view-pop');
    if (!pop.hidden) {
      closeAll();
      return;
    }
    closeAll();
    buildViewPopover();
    returnFocus = $('#btn-view');
    pop.hidden = false;
    $('#btn-view').setAttribute('aria-expanded', 'true');
    const first = pop.querySelector('input:checked') || pop.querySelector('input');
    if (first) first.focus();
  }

  // ── חיפוש בנוסח: איתור מובאות ומילים ─────────────────────────

  const norm = window.MikraCitation.normalizeForSearch;
  const TORAH_IDS = INDEX.filter((b) => b.section === 'תורה').map((b) => b.id);

  /** ישויות HTML שבנוסח (במהדורה: &nbsp; ו-&thinsp; בלבד) — לתווים. */
  const ENTITIES = { nbsp: '\u00A0', thinsp: '\u2009', amp: '&', lt: '<', gt: '>', quot: '"' };
  const decodeEntities = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENTITIES[e.toLowerCase()] || m;
  });

  /** טקסט הפסוק לחיפוש: בלי מספר הפסוק, סימוני הפרשיות והערות המהדורה; טקסט נקי. */
  function verseSearchText(html) {
    return decodeEntities(S.plainText(
      S.stripVersePrefix(html)
        .replace(/<i class="footnote">[\s\S]*?<\/i>/g, '')
        .replace(/<sup class="footnote-marker">[^<]*<\/sup>/g, '')
        .replace(/<span class="mam-spi-[^"]*">[^<]*<\/span>/g, ''),
    ));
  }

  /**
   * [text] כצמתים, וההתאמה ל-[parts] מסומנת ב-<mark>: מילים שלמות, לפי הסדר,
   * כמו containsParts. בלי innerHTML — הטקסט נכנס כצומת טקסט בלבד.
   */
  function markedText(text, parts) {
    const WORD = /[\u05D0-\u05EA\d\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7'"׳״]+/g;
    const words = [];
    let m;
    while ((m = WORD.exec(text))) {
      const n = norm(m[0]);
      if (n) words.push({ start: m.index, end: m.index + m[0].length, norm: n });
    }
    const hits = [];
    let pos = 0;
    for (const part of parts) {
      const pw = part.split(' ');
      for (let i = pos; i + pw.length <= words.length; i++) {
        if (pw.every((w, k) => words[i + k].norm === w)) {
          hits.push([words[i].start, words[i + pw.length - 1].end]);
          pos = i + pw.length;
          break;
        }
      }
    }
    const frag = document.createDocumentFragment();
    let at = 0;
    for (const [a, b] of hits) {
      if (a > at) frag.append(text.slice(at, a));
      frag.append(el('mark', { class: 'find-hit', text: text.slice(a, b) }));
      at = b;
    }
    if (at < text.length) frag.append(text.slice(at));
    return frag;
  }

  const searchIndexes = new Map(); // ספר (העצם) ← [{ line, chapter, verse, text, norm }]
  function searchIndex(book) {
    let idx = searchIndexes.get(book);
    if (idx) return idx;
    const s = S.parse(book.lines, {});
    idx = [];
    book.lines.forEach((l, i) => {
      const cv = s && s.verseAt(i);
      if (!cv) return;
      const text = verseSearchText(l[2]);
      idx.push({ line: i, chapter: cv.chapter, verse: cv.verse, text, norm: ` ${norm(text)} ` });
    });
    searchIndexes.set(book, idx);
    return idx;
  }

  /** החלקים של מובאה (מופרדים ב-«...»), מנורמלים, בלי «וגו'» ו«וכו'» שבסופם. */
  function quoteParts(quote) {
    return String(quote)
      .split(/\.{3}|…/)
      .map((p) => norm(p).replace(/(?:^| )(?:וגו|וכו)$/, '').trim())
      .filter(Boolean);
  }

  /** כל החלקים מופיעים בפסוק, כמילים שלמות ולפי הסדר. */
  function containsParts(entryNorm, parts) {
    let pos = 0;
    for (const p of parts) {
      const at = entryNorm.indexOf(` ${p} `, pos);
      if (at < 0) return false;
      pos = at + p.length + 1;
    }
    return parts.length > 0;
  }

  /** לממיר: (ספר, פרק, מובאה) ← הפסוקים שבהם המובאה נמצאת. רק בספר שנטען. */
  function locateQuote(bookTitle, chapter, quote) {
    const entry = INDEX.find((b) => b.title === bookTitle);
    const book = entry && (window.MIKRA_BOOKS || {})[entry.id];
    if (!book) return [];
    const parts = quoteParts(quote);
    return searchIndex(book)
      .filter((v) => v.chapter === chapter && containsParts(v.norm, parts))
      .map((v) => v.verse);
  }

  // ── הממיר: חלון במרכז ─────────────────────────────────────────

  const SKIP_REASON = {
    invalid: 'אין פסוק כזה',
    'no-divisions': 'אין עדיין חלוקה מסורתית לספר הזה (שם הספר בלבד — ב«כל המקרא»)',
    prefixed: 'אות שימוש לפני שם הספר — לבדיקה ידנית',
    ambiguous: 'לא הוכרע — המובאה נמצאת בכמה פסוקים בפרק. בחר:',
    'not-found': 'לא הוכרע — המובאה לא נמצאה בפרק.',
  };

  const conv = { choices: {}, timer: null, ready: false, lastText: '' };

  /** מה יוצג בציון — הלומד בוחר: ספר / פרשה / עלייה, ולכל אחד צורתו. */
  function convStyle() {
    const on = (id) => $('#' + id).checked;
    const style = {
      book: on('cs-book') ? (on('cs-sefer') ? 'sefer' : 'name') : 'none',
      parasha: on('cs-parasha'),
      parashaWord: on('cs-parasha-word'),
      aliyah: on('cs-aliyah'),
    };
    // בלי פרשה ובלי עלייה אין ציון: הפרשה חוזרת.
    if (!style.parasha && !style.aliyah) {
      $('#cs-parasha').checked = true;
      style.parasha = true;
    }
    // אפשרות משנה של מה שלא נבחר — מוסתרת: מה שלא מוצג אינו נזכר (הוראת הבעלים)
    $('#cs-sefer').closest('label').hidden = !on('cs-book');
    $('#cs-parasha-word').closest('label').hidden = !on('cs-parasha');
    return style;
  }

  /** שם הספר בציון בלי פרק ופסוק: ספר כפול — בלי א/ב («שמואל»); עזרא ונחמיה — כל ספר בשמו. */
  const viewTitle = (name) => CITE_NAME[name] || (MERGED.find((m) => m.includes(name)) || [name])[0];

  function convOptions() {
    const mode = document.querySelector('#convert-dialog input[name=conv-mode]:checked');
    const scopeInput = document.querySelector('#convert-dialog input[name=conv-scope]:checked');
    const scope = scopeInput ? scopeInput.value : 'torah';
    const style = convStyle();
    const example = converter.convertReference('בראשית ו, ט', { style });
    $('#cs-example').textContent = example ? `לדוגמה: (${example})` : '';
    const lead = converter.convertReference('בראשית א, יג', { style });
    $('#conv-lead-example').textContent = lead ? `(${lead})` : '';
    const saved = Object.assign({}, style, { mode: mode ? mode.value : 'replace', scope });
    if (JSON.stringify(saved) !== JSON.stringify(state.prefs.conv)) setPref('conv', saved);
    // «כל המקרא»: בנביאים ובכתובים — שם הספר בלבד, עד שיהיו סדרים
    return { style, mode: mode ? mode.value : 'replace', nach: scope === 'all' ? 'book' : null, bookName: viewTitle };
  }

  function citeGroup() {
    const c = state.prefs.conv || {};
    const box = (id, label, checked, onchange) => el('label', { class: 'cs-box' }, [
      el('input', { id, type: 'checkbox', checked, onchange: onchange || runConverter }),
      label,
    ]);
    return el('fieldset', { class: 'seg-group cite-group' }, [
      el('legend', { text: 'מה יוצג בציון' }),
      el('div', { class: 'cs-row' }, [
        el('div', { class: 'cs-item' }, [
          box('cs-book', 'ספר', c.book !== 'none'),
          box('cs-sefer', '«ספר בראשית»', c.book === 'sefer'),
        ]),
        el('div', { class: 'cs-item' }, [
          box('cs-parasha', 'פרשה', c.parasha !== false),
          box('cs-parasha-word', '«פרשת נח»', c.parashaWord !== false),
        ]),
        el('div', { class: 'cs-item' }, [box('cs-aliyah', 'עלייה', c.aliyah !== false)]),
      ]),
      el('div', { id: 'cs-example', class: 'hint', 'aria-live': 'polite' }),
    ]);
  }

  function runConverter() {
    const input = $('#conv-in').value;
    if (input !== conv.lastText) {
      conv.choices = {}; // ההכרעות לפי מיקום בטקסט, ולכן מתאפסות כשהוא משתנה
      conv.lastText = input;
    }
    const result = converter.convertText(input, Object.assign(convOptions(), {
      locate: conv.ready ? locateQuote : null,
      choices: conv.choices,
    }));
    renderConverted(input, result);
    renderConvReport(result);
  }

  function scheduleConvert() {
    clearTimeout(conv.timer);
    conv.timer = setTimeout(runConverter, 250);
  }

  /** הטקסט המתוקן, וההחלפות והציונים שלא הוכרעו מסומנים בו. */
  function renderConverted(source, result) {
    const out = $('#conv-out');
    out.textContent = '';
    const marks = [
      ...result.replacements.map((r) => ({ index: r.index, length: r.length, text: r.replacement, cls: 'conv-new', title: r.original })),
      ...result.skipped
        .filter((s) => s.reason === 'ambiguous' || s.reason === 'not-found' || s.reason === 'prefixed')
        .map((s) => ({ index: s.index, length: s.original.length, text: s.original, cls: 'conv-warn', title: SKIP_REASON[s.reason] })),
    ].sort((a, b) => a.index - b.index);
    let cursor = 0;
    for (const m of marks) {
      if (m.index < cursor) continue;
      out.append(source.slice(cursor, m.index));
      out.append(el('mark', { class: m.cls, title: m.title }, [m.text]));
      cursor = m.index + m.length;
    }
    out.append(source.slice(cursor));
    out.dataset.text = result.text;
  }

  function renderConvReport(result) {
    const report = $('#conv-report');
    report.textContent = '';
    const counts = `ציונים שהוחלפו: ${result.replacements.length}` +
      (result.skipped.length ? ` · שזוהו ולא הוחלפו: ${result.skipped.length}` : '');
    report.append(el('p', { class: 'small conv-counts', text: counts }));
    if (!result.skipped.length) return;
    const ul = el('ul', { class: 'report' });
    for (const s of result.skipped) {
      const li = el('li', {}, [el('b', { text: s.original }), ' ', el('span', { class: 'why', text: SKIP_REASON[s.reason] || s.reason })]);
      if (s.reason === 'ambiguous') {
        for (const v of s.candidates) {
          li.append(' ', el('button', {
            class: 'chip', text: `${S.toHebrewNumeral(s.ref.chapter)}, ${S.toHebrewNumeral(v)}`,
            onclick: () => { conv.choices[s.index] = v; runConverter(); },
          }));
        }
      }
      if (s.reason === 'ambiguous' || s.reason === 'not-found') {
        li.append(' ', el('button', {
          class: 'chip', text: 'כציון פרק',
          onclick: () => { conv.choices[s.index] = 'chapter'; runConverter(); },
        }));
      }
      ul.append(li);
    }
    report.append(ul);
  }

  async function openConverter() {
    closeAll();
    returnFocus = document.activeElement;
    $('#conv-scrim').hidden = false;
    $('#conv-in').focus();
    if (!conv.ready) {
      $('#conv-status').textContent = 'טוען את חמשת החומשים, לאיתור מובאות…';
      try {
        await Promise.all(TORAH_IDS.map((id) => loadBookScript(INDEX.find((b) => b.id === id))));
        conv.ready = true;
        $('#conv-status').textContent = '';
      } catch (e) {
        $('#conv-status').textContent = 'טעינת החומשים נכשלה: ציון של פרק בלי פסוק יומר כציון של פרק.';
      }
      runConverter();
    }
  }

  function buildConverterDialog() {
    const radio = (name, value, label, checked, disabled) => el('label', { class: 'seg' + (disabled ? ' disabled' : '') }, [
      el('input', { type: 'radio', name, value, checked, disabled, onchange: runConverter }),
      el('span', { text: label }),
    ]);
    const group = (legend, children, hint) => el('fieldset', { class: 'seg-group' }, [
      el('legend', { text: legend }), el('div', { class: 'seg-row' }, children),
      hint ? el('div', { class: 'hint', text: hint }) : null,
    ]);
    return el('div', { id: 'conv-scrim', class: 'dialog-scrim', hidden: true, onclick: (e) => { if (e.target.id === 'conv-scrim') closeAll(); } }, [
      el('section', { id: 'convert-dialog', class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'conv-title' }, [
        el('header', { class: 'dialog-head' }, [
          el('h2', { id: 'conv-title', text: 'החלפת ציוני מקור' }),
          el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: closeAll }),
        ]),
        // הדוגמה שבהסבר — לפי מה שנבחר להציג (convOptions)
        el('p', { class: 'dialog-lead' }, [
          'במקום ציון כנדפס, לפי פרק ופסוק, יבוא ציון אמיתי, לפי החלוקה המסורתית: «בראשית א, יג» ← «',
          el('span', { id: 'conv-lead-example', text: '(פרשת בראשית, ראשון)' }),
          '».',
        ]),
        // השורה השנייה — בהירה וקטנה יותר (הוראת הבעלים)
        el('p', { class: 'dialog-lead dialog-lead-2', text: 'ציון של פרק בלי פסוק: אם צמודה לו מובאה במירכאות, הפסוק מאותר בנוסח; ואם לא — יבוא ציון לפי העליות שהפרק משתרע עליהן.' }),
        el('div', { class: 'dialog-options' }, [
          group('מה להחליף', [
            radio('conv-scope', 'torah', 'תורה — פרשות ועליות', (state.prefs.conv || {}).scope !== 'all'),
            radio('conv-scope', 'all', 'כל המקרא', (state.prefs.conv || {}).scope === 'all'),
          ], 'בנביאים ובכתובים — שם הספר בלבד, «(ישעיהו)», עד שתיכנס חלוקת הסדרים. בשמואל, מלכים ודברי הימים — בלי א/ב; בעזרא ובנחמיה — כל ספר בשמו; ובתרי עשר — שם הנביא.'),
          group('אופי ההחלפה', [
            radio('conv-mode', 'replace', 'במקום הנדפס', (state.prefs.conv || {}).mode !== 'append'),
            radio('conv-mode', 'append', 'הנדפס נשאר, והאמיתי אחריו', (state.prefs.conv || {}).mode === 'append'),
          ]),
          citeGroup(),
        ]),
        el('div', { class: 'dialog-panes' }, [
          el('div', { class: 'pane' }, [
            el('label', { for: 'conv-in', class: 'pane-title', text: 'הטקסט המקורי' }),
            el('textarea', { id: 'conv-in', class: 'input pane-text', placeholder: 'הדבק כאן טקסט שיש בו ציוני מקור…', oninput: scheduleConvert }),
          ]),
          el('div', { class: 'pane' }, [
            el('div', { class: 'pane-title', id: 'conv-out-title', text: 'הטקסט המתוקן' }),
            el('div', { id: 'conv-out', class: 'input pane-text pane-out', role: 'textbox', 'aria-readonly': 'true', 'aria-labelledby': 'conv-out-title', tabindex: '0' }),
          ]),
        ]),
        el('footer', { class: 'dialog-foot' }, [
          el('div', { class: 'dialog-report' }, [el('p', { id: 'conv-status', class: 'small', 'aria-live': 'polite' }), el('div', { id: 'conv-report' })]),
          el('div', { class: 'dialog-actions' }, [
            el('button', {
              class: 'btn-primary', text: 'העתק את המתוקן',
              onclick: async () => {
                const text = $('#conv-out').dataset.text || '';
                if (!text) return;
                try {
                  await navigator.clipboard.writeText(text);
                  toast('הטקסט המתוקן הועתק');
                } catch (e) {
                  toast('ההעתקה נכשלה; סמן את הטקסט והעתק (Ctrl+C)');
                }
              },
            }),
          ]),
        ]),
      ]),
    ]);
  }

  // ── איתור: מקום — פרק ופסוק, פרשה ועלייה, ספר ופרק ────────────

  /** מקום שמוקלד: «מו, כז», «מו», «פרק מו», «בראשית מו, כז», «ויגש ששי». */
  function parsePlace(query) {
    const q = query.trim().replace(/^פרשת\s+/, '');
    if (!q) return null;
    for (const book of window.MIKRA_DIVISIONS.books) {
      for (const a of (book.divisions && book.divisions.aliyot) || []) {
        const p = a.parasha;
        if (q === p || q.replace(/,?\s+/g, ' ') === `${p} ${a.aliyah}`) {
          if (q === p && a.aliyah !== 'ראשון') continue;
          return { book: book.name, point: a.from, label: `פרשת ${p}${q === p ? '' : ', ' + a.aliyah}` };
        }
      }
    }
    // פרשות מחוברות: «בהר בחוקותי רביעי», «בהר־בחוקותי», «פרשות חקת-בלק, ששי»
    const flat = (s) => s.replace(/^פרשו?ת\s+/, '').replace(/[-־–,]/g, ' ').replace(/\s+/g, ' ').trim();
    const fq = flat(q);
    for (const book of window.MIKRA_DIVISIONS.books) {
      for (const a of (book.divisions && book.divisions.combinedAliyot) || []) {
        const p = flat(a.parasha);
        if (fq === p ? a.aliyah === 'ראשון' : fq === `${p} ${a.aliyah}`) {
          return { book: book.name, point: a.from, label: `${a.parasha} (מחוברות)${fq === p ? '' : ', ' + a.aliyah}` };
        }
      }
    }
    const title = state.book && chapterTitle(state.book, state.currentLine == null ? 0 : state.currentLine);
    const ref = converter.parseReference(q) || (title && converter.parseReference(`${title} ${q}`));
    if (ref) return { book: ref.book, point: `${ref.chapter}:${ref.verse}`, label: `${ref.book} ${S.toHebrewNumeral(ref.chapter)}, ${S.toHebrewNumeral(ref.verse)}` };
    const m = /^(?:(.+?)\s+)?(?:פרק\s*)?([א-ת]{1,3}['׳"״]?|\d{1,3})$/.exec(q);
    if (m) {
      const bookTitle = m[1] ? (INDEX.find((b) => b.title === m[1].trim()) || {}).title : title;
      const chapter = window.MikraCitation.parseNumeral(m[2]);
      if (bookTitle && chapter) return { book: bookTitle, point: `${chapter}:1`, label: `${bookTitle} פרק ${S.toHebrewNumeral(chapter)}` };
    }
    return null;
  }

  // ── קריאות מיוחדות (הוראת הבעלים): מועדים, הפטרות ושני וחמישי ─────────
  // build/make-readings.py ← hebcal-leyning (BSD 2-Clause)

  const READINGS = window.MIKRA_READINGS || { weekday: [], haftarot: [] };

  /** «ישעיהו מב, ה – מג, י» / «בראשית א, א – ה» / פסוק אחד: «יהושע ו, כז». */
  function rangeLabel(book, from, to) {
    const [c1, v1] = from.split(':').map(Number);
    const [c2, v2] = to.split(':').map(Number);
    const n = S.toHebrewNumeral;
    if (c1 === c2 && v1 === v2) return `${book} ${n(c1)}, ${n(v1)}`;
    return `${book} ${n(c1)}, ${n(v1)} – ` + (c1 === c2 ? n(v2) : `${n(c2)}, ${n(v2)}`);
  }

  /** הפרשה שבה הקורא נמצא, אם הוא בתורה. */
  function currentParasha() {
    const s = state.structure;
    if (!s || state.currentLine == null || !s.citationAt) return null;
    const c = s.citationAt(state.currentLine);
    return c && c.parasha;
  }

  /** הדגשת טווח הקריאה בספר הפתוח; נמחקת בבחירה הבאה. */
  function markReading(entryId, from, to) {
    for (const node of document.querySelectorAll('.reading-mark')) node.classList.remove('reading-mark');
    const s = state.structure;
    if (!s) return;
    const part = state.book.parts && state.book.parts.find((p) => p.entry.id === entryId);
    const start = part ? part.offset : 0;
    const end = part ? part.offset + part.count : s.kinds.length;
    const [c1, v1] = from.split(':').map(Number);
    const [c2, v2] = to.split(':').map(Number);
    const key = (c, v) => c * 1000 + v;
    for (let i = start; i < end; i++) {
      const cv = s.verseAt(i);
      if (!cv || key(cv.chapter, cv.verse) < key(c1, v1) || key(cv.chapter, cv.verse) > key(c2, v2)) continue;
      for (const node of document.querySelectorAll(`#page [data-l="${i}"]`)) node.classList.add('reading-mark');
    }
  }

  async function goToReading(seg, label) {
    const entry = INDEX.find((b) => b.title === seg.book);
    if (!entry) return;
    closeAll();
    const [c, v] = seg.from.split(':').map(Number);
    if (await goToVerse(entry.id, c, v)) {
      markReading(entry.id, seg.from, seg.to);
      toast(`${label}: ${rangeLabel(seg.book, seg.from, seg.to)}`);
    }
  }

  function readingButton(seg, label, prefix) {
    return el('li', {}, [el('button', {
      type: 'button', class: 'reading-link',
      text: (prefix ? prefix + ' — ' : '') + rangeLabel(seg.book, seg.from, seg.to),
      onclick: () => goToReading(seg, label),
    })]);
  }

  const ALIYAH_LABELS = ['ראשון', 'שני', 'שלישי'];
  const NUSACH = { ashkenaz: 'אשכנז', sefarad: 'ספרד' };

  /** <select> עם רשימת שמות; [groupOf] — לחלוקה ל-optgroup לפי קבוצה. */
  function readingSelect(id, label, items, nameOf, groupOf) {
    const sel = el('select', { id, class: 'select', 'aria-label': label });
    let group = null;
    items.forEach((item, i) => {
      const option = el('option', { value: String(i), text: nameOf(item) });
      if (!groupOf) {
        sel.append(option);
        return;
      }
      if (!group || group.label !== groupOf(item)) {
        group = el('optgroup', { label: groupOf(item) });
        sel.append(group);
      }
      group.append(option);
    });
    return sel;
  }

  function buildReadingsPanel() {
    const body = el('div', { id: 'readings-body', class: 'overlay-body' });
    let nusach = state.prefs.haftaraNusach === 'sefarad' ? 'sefarad' : 'ashkenaz';
    const haftaraButtons = (haftara, title) => haftara[nusach].map((seg) =>
      readingButton(seg, `${title} (${NUSACH[nusach]})`, ''));

    // מועדים
    const dSel = readingSelect('rd-holiday', 'מועד', READINGS.holidays || [], (d) => d.name, (d) => d.group);
    const dBox = el('div', { class: 'reading-holiday' });
    const showHoliday = () => {
      const d = (READINGS.holidays || [])[Number(dSel.value)];
      if (!d) return;
      const parts = [];
      if (d.aliyot.length) {
        parts.push(el('ol', { class: 'reading-list' }, d.aliyot.map((a) =>
          readingButton(a, `${d.name}, ${a.label}`, a.label))));
      }
      if (d.alt) {
        parts.push(el('p', { class: 'small', text: 'חלוקה אחרת, כמנהג אחר:' }));
        parts.push(el('ol', { class: 'reading-list' }, d.alt.map((a) =>
          readingButton(a, `${d.name}, ${a.label} (חלוקה אחרת)`, a.label))));
      }
      if (d.megillah) {
        const entry = INDEX.find((b) => b.title === d.megillah);
        parts.push(el('p', { class: 'small', text: 'מגילה:' }));
        parts.push(el('ul', { class: 'reading-list' }, [el('li', {}, [el('button', {
          type: 'button', class: 'reading-link', text: `מגילת ${d.megillah}`,
          onclick: async () => {
            closeAll();
            if (entry && await goToVerse(entry.id, 1, 1)) toast(`${d.name}: מגילת ${d.megillah}`);
          },
        })])]));
      }
      if (d.haftara) {
        parts.push(el('p', { class: 'small', text: `הפטרה (${NUSACH[nusach]}):` }));
        parts.push(el('ul', { class: 'reading-list' }, haftaraButtons(d.haftara, `הפטרת ${d.name}`)));
      }
      dBox.replaceChildren(...parts);
    };
    dSel.addEventListener('change', showHoliday);

    // הפטרות הפרשות
    const hSel = readingSelect('rd-haftara', 'פרשה להפטרה', READINGS.haftarot, (h) => h.parasha);
    const hList = el('ul', { class: 'reading-list' });
    const same = el('p', { class: 'small', text: 'בפרשה זו ההפטרה שווה באשכנז ובספרד.' });
    const showHaftara = () => {
      const h = READINGS.haftarot[Number(hSel.value)];
      hList.replaceChildren(...haftaraButtons({ ashkenaz: h.ashkenaz, sefarad: h.sefarad }, `הפטרת פרשת ${h.parasha}`));
      same.hidden = JSON.stringify(h.ashkenaz) !== JSON.stringify(h.sefarad);
    };
    hSel.addEventListener('change', showHaftara);

    // קריאת שני וחמישי
    const wSel = readingSelect('rd-weekday', 'פרשה לקריאת שני וחמישי', READINGS.weekday, (w) => w.parasha);
    const wList = el('ol', { class: 'reading-list' });
    const showWeekday = () => {
      const w = READINGS.weekday[Number(wSel.value)];
      wList.replaceChildren(...w.aliyot.map(([from, to], i) =>
        readingButton({ book: w.book, from, to }, `שני וחמישי, פרשת ${w.parasha}, ${ALIYAH_LABELS[i]}`, ALIYAH_LABELS[i])));
    };
    wSel.addEventListener('change', showWeekday);

    // נוסח ההפטרות — לכל ההפטרות שבחלון
    const nusachBox = radios('rd-nusach', 'נוסח ההפטרות', [['ashkenaz', 'אשכנז'], ['sefarad', 'ספרד']], nusach, (v) => {
      nusach = v;
      showHoliday();
      showHaftara();
      setPref('haftaraNusach', v);
    });

    body.append(
      el('div', { class: 'field-row' }, [nusachBox]),
      el('h3', { text: 'מועדים' }),
      el('div', { class: 'field-row' }, [el('label', { for: 'rd-holiday', text: 'מועד' }), dSel]),
      dBox,
      el('h3', { text: 'הפטרות הפרשות' }),
      el('div', { class: 'field-row' }, [el('label', { for: 'rd-haftara', text: 'פרשה' }), hSel]),
      hList,
      same,
      el('h3', { text: 'קריאת שני וחמישי' }),
      el('p', { class: 'small', text: 'שלוש העליות מתחילת הפרשה, הנקראות בשני ובחמישי ובמנחה של שבת.' }),
      el('div', { class: 'field-row' }, [el('label', { for: 'rd-weekday', text: 'פרשה' }), wSel]),
      wList,
      el('p', { class: 'small attribution', text: `המקור: ${READINGS.source || 'hebcal-leyning'}.` }),
    );
    // פתיחה: הפרשה שבה הקורא נמצא
    body.refresh = () => {
      const p = currentParasha();
      const wi = READINGS.weekday.findIndex((w) => w.parasha === p);
      const hi = READINGS.haftarot.findIndex((h) => h.parasha === p);
      if (wi >= 0) wSel.value = String(wi);
      if (hi >= 0) hSel.value = String(hi);
      showHoliday();
      showWeekday();
      showHaftara();
    };
    return el('section', { id: 'readings-panel', class: 'overlay-panel', role: 'dialog', 'aria-label': 'קריאות מיוחדות', hidden: true }, [
      el('div', { class: 'overlay-head' }, [
        el('h2', { text: 'קריאות מיוחדות' }),
        el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: closeAll }),
      ]),
      body,
    ]);
  }

  function openReadings() {
    if (!READINGS.weekday.length) return;
    $('#readings-body').refresh();
    openOverlay('#readings-panel');
  }

  /** [entryId] — ספר שבמסד (שמואל ב) או ספר תצוגה; בספר כפול — בתוך החלק שלו. */
  async function goToVerse(entryId, chapter, verse) {
    const view = viewOf(entryId);
    if (!view) return false;
    if (state.bookId !== view.id) await openBook(view.id, null);
    const s = state.structure;
    if (!s) return false;
    const part = state.book.parts && state.book.parts.find((p) => p.entry.id === entryId);
    const from = part ? part.offset : 0;
    const to = part ? part.offset + part.count : s.kinds.length;
    for (let i = from; i < to; i++) {
      const cv = s.verseAt(i);
      if (cv && cv.chapter === chapter && cv.verse === verse) {
        goTo(i);
        flash(i);
        return true;
      }
    }
    return false;
  }

  async function goToLine(viewId, line) {
    if (state.bookId !== viewId) await openBook(viewId, null);
    goTo(line);
    flash(line);
  }

  function flash(line) {
    const node = document.getElementById('l-' + line);
    if (!node) return;
    node.classList.add('flash');
    setTimeout(() => node.classList.remove('flash'), 1800);
  }

  async function runPlace() {
    const q = $('#place-q').value;
    const out = $('#place-result');
    out.textContent = '';
    if (!q.trim()) return;
    const place = parsePlace(q);
    const entry = place && INDEX.find((b) => b.title === place.book);
    if (!entry) {
      out.append(el('p', { class: 'small', text: 'לא זוהה מקום. לחיפוש מילים — הלשונית «חיפוש».' }));
      return;
    }
    const [c, v] = place.point.split(':').map(Number);
    const ok = await goToVerse(entry.id, c, v);
    out.append(el('p', { class: 'small', text: ok ? 'עבר אל ' + place.label : 'המקום לא נמצא.' }));
  }

  function buildPlacePanel() {
    return el('div', { id: 'place', class: 'find', role: 'tabpanel', 'aria-labelledby': 'tab-place', hidden: true }, [
      el('form', { class: 'find-form', onsubmit: (e) => { e.preventDefault(); runPlace(); } }, [
        el('label', { for: 'place-q', class: 'sr-only', text: 'איתור מקום' }),
        el('input', { id: 'place-q', class: 'input', type: 'search', placeholder: '«מו, כז» · «ויגש ששי» · «שמות פרק כ»', autocomplete: 'off' }),
        el('button', { class: 'btn-primary', type: 'submit', text: 'אתר' }),
      ]),
      el('p', { class: 'hint', text: 'פרק ופסוק בספר הפתוח, פרשה ועלייה (גם מחוברות: «בהר בחוקותי רביעי»), או ספר, פרק ופסוק.' }),
      el('div', { id: 'place-result', 'aria-live': 'polite' }),
    ]);
  }

  // ── חיפוש: מילים בספר הפתוח או בכל המקרא ─────────────────────

  let searchSeq = 0;
  async function runSearch() {
    const q = $('#search-q').value;
    const results = $('#search-results');
    results.textContent = '';
    const parts = quoteParts(q);
    if (!parts.length) return;
    const seq = ++searchSeq;
    const all = $('#search-all').checked;
    const entries = all ? VIEW_INDEX : VIEW_INDEX.filter((b) => b.id === state.bookId);
    const books = new Map();
    if (all) results.append(el('p', { class: 'small', text: 'טוען את ספרי המקרא…' }));
    await Promise.all(entries.map((v) => loadView(v).then((b) => books.set(v.id, b), () => null)));
    if (seq !== searchSeq) return;
    results.textContent = '';
    let total = 0;
    const list = el('ul', { class: 'find-list' });
    for (const entry of entries) {
      const book = books.get(entry.id);
      if (!book) continue;
      const found = searchIndex(book).filter((v) => containsParts(v.norm, parts));
      if (!found.length) continue;
      if (all) list.append(el('li', { class: 'find-book', text: `${entry.title} (${found.length})` }));
      for (const v of found) {
        total++;
        if (total > 400) continue;
        // בספר כפול — שם החלק, שהפרקים לפיו
        const where = book.parts ? chapterTitle(book, v.line) + ' ' : (all ? entry.title + ' ' : '');
        list.append(el('li', {}, [el('button', {
          onclick: () => goToLine(entry.id, v.line),
        }, [
          el('span', { class: 'find-ref', text: `${where}${S.toHebrewNumeral(v.chapter)}, ${S.toHebrewNumeral(v.verse)}` }),
          el('span', { class: 'find-text' }, [markedText(holyNameText(v.text), parts)]),
        ])]));
      }
    }
    const where = all ? 'במקרא' : `ב${state.book ? state.book.title : ''}`;
    const count = total === 1 ? 'בפסוק אחד' : `ב־${total} פסוקים`;
    results.append(el('p', { class: 'small', text: total ? `נמצא ${count} ${where}` + (total > 400 ? ' (מוצגים 400 הראשונים)' : '') : `לא נמצא ${where}` }));
    results.append(list);
  }

  /** «ידוד» וכו' גם בתוצאות החיפוש, כמו בתצוגה. */
  function holyNameText(text) {
    const style = holyNameStyle();
    return style && HolyName ? HolyName.replaceHolyNames(text, { style }) : text;
  }

  function buildSearchPanel() {
    return el('div', { id: 'search', class: 'find', role: 'tabpanel', 'aria-labelledby': 'tab-search', hidden: true }, [
      el('form', { class: 'find-form', onsubmit: (e) => { e.preventDefault(); runSearch(); } }, [
        el('label', { for: 'search-q', class: 'sr-only', text: 'חיפוש' }),
        el('input', { id: 'search-q', class: 'input', type: 'search', placeholder: 'מילים לחיפוש…', autocomplete: 'off' }),
        el('button', { class: 'btn-primary', type: 'submit', text: 'חפש' }),
      ]),
      el('label', { class: 'find-scope' }, [el('input', { id: 'search-all', type: 'checkbox' }), 'בכל המקרא']),
      el('p', { class: 'hint', text: 'בלי ניקוד וטעמים; מילים שלמות, לפי הסדר. «...» בין חלקים.' }),
      el('div', { id: 'search-results', 'aria-live': 'polite' }),
    ]);
  }

  const SIDE_TABS = [['nav', 'ניווט'], ['place', 'איתור'], ['search', 'חיפוש']];

  function showSideTab(tab) {
    for (const [t] of SIDE_TABS) {
      $('#' + t).hidden = t !== tab;
      $('#tab-' + t).setAttribute('aria-selected', String(t === tab));
    }
    state.sideTab = tab;
    $('#nav-collapse').hidden = tab !== 'nav';
    if (tab === 'place') $('#place-q').focus();
    else if (tab === 'search') $('#search-q').focus();
    else highlightNav(state.currentLine == null ? 0 : state.currentLine);
  }

  async function setSideOpen(open) {
    $('#side').hidden = !open;
    setNavToggle(open);
    await setPref('nav', open);
    scheduleLayout();
  }

  /**
   * קישור חיצוני — הכתובת מועתקת בלבד, ואינה נפתחת (אופליין תחילה: התוסף אינו
   * פונה לרשת ואינו מבקש הרשאה לפתוח דפדפן). הכרעת הבעלים.
   */
  function extLink(text, url) {
    return el('a', {
      // בלי הכתובת ב-href: לחיצה אמצעית או «פתח בכרטיסייה» אינן יוצאות לרשת
      class: 'ext', href: '#', role: 'button', 'data-url': url || '', title: 'העתקת הכתובת: ' + decodeURI(url || ''),
      onclick: async (e) => {
        e.preventDefault();
        if (!url) return;
        try {
          await navigator.clipboard.writeText(decodeURI(url));
          toast('הקישור הועתק: ' + decodeURI(url));
        } catch (err) {
          toast(decodeURI(url));
        }
      },
    }, [text]);
  }

  const ERECH_CREDIT = '© נערך ונסדר על ידי הרב שמואל וויס שליט"א מקהילת \'אדרת אליהו\' בעיר העתיקה תובב"א (הובא במדור \'ויבינו במקרא\' בעלון \'מבשר ציון\' תשפ"ד)';

  function buildAboutPanel() {
    const body = $('#about-body');
    const ed = MAKOR.edition || {};
    const db = MAKOR.db || {};
    const books = MAKOR.books || [];
    const live = MAKOR.liveCheck;
    body.append(
      el('p', {}, [el('b', { text: 'המקרא כמסורה' }), ` · גרסה ${VERSION} · Bshlomecha`]),
      el('p', { text: 'ספרי המקרא ברצף, כמסורה: הפסקה נחתכת רק בפתוחה, והסתומה ריווח ברצף. הפרק והפסוק — ציון בגליון השמאלי בלבד, והפרשה והעלייה בגליון הימני. בהעתקה — הטקסט כמו שהוא מוצג, וציון מקור אמיתי.' }),
      // הייחוס בשורה אחת קטנה (הוראת הבעלים). היוצרים, הדרך אל התוסף ונוסחי
      // הרישיון המלאים — ב-CREDITS.txt.
      el('p', { class: 'small attribution' }, [
        `הנוסח: ${ed.heTitle || ''} · `,
        extLink('ויקיטקסט', ed.attributionUrl),
        ' · ',
        extLink(ed.license || 'CC BY-SA 4.0', ed.licenseUrl),
      ]),
      el('p', { class: 'small attribution' }, [
        'צורות השירה: «צורת השיר» שבמהדורה · ',
        extLink('ויקיטקסט', ed.attributionUrl),
        ` · ${ed.license || 'CC BY-SA 4.0'}`,
      ]),
      el('p', { class: 'small attribution' }, [
        'העליות, קריאות המועדים, שני וחמישי וההפטרות: hebcal-leyning · ',
        `${(MAKOR.aliyot && MAKOR.aliyot.copyright) || 'Copyright (c) 2020, hebcal'} · ${(MAKOR.aliyot && MAKOR.aliyot.license) || 'BSD 2-Clause'}`,
      ]),
      // «ערך מקרא» — שורת הקרדיט מראש הקובץ, כלשונה (הבעלים, 15.11; ברשות העורך)
      el('p', { class: 'small attribution', text: 'ערך מקרא: ' + ERECH_CREDIT }),
      el('p', {
        class: 'small',
        text: `הנוסח ארוז אות באות כמסד אוצריא ${db.db_version || ''} (${books.length} ספרים, ${(MAKOR.totalLines || 0).toLocaleString('he-IL')} שורות), ושינויי התצוגה נעשים בשעת ההצגה בלבד` +
          (live ? `; זהה גם למסד ${live.db_version}.` : '.') +
          ' היוצרים, הדרך אל התוסף ונוסחי הרישיון המלאים — ב־CREDITS.txt שבתוסף.',
      }),
      el('h3', { text: 'מקשים' }),
      el('p', { class: 'small', text: 'Alt+← — העלייה הבאה (ובשאר הספרים: הפרק הבא) · Alt+→ — הקודמת · Esc — סגירת חלונית. ההעתקה (Ctrl+C) מוסיפה את ציון המקור, בצורה שנבחרה בחלון «החלפת ציונים».' }),
    );
  }

  // ── השלד ──────────────────────────────────────────────────────

  /**
   * סמלי כפתורי הפס (הוראת הבעלים): הגדרות, החלפה (חיצים במעגל) ודף כתוב —
   * settings_24_regular, arrow_sync_24_regular ו-document_text_24_regular מ-Fluent
   * UI System Icons (MIT; CREDITS.txt). הספר — כסמל הספרייה של «מקור נפתח»,
   * תוסף הבעלים: ספר פתוח, והשדרה בצבע הפס.
   */
  const svgIcon = (inner, viewBox) =>
    `<svg class="icon" viewBox="${viewBox || '0 0 24 24'}" fill="currentColor" aria-hidden="true" focusable="false">${inner}</svg>`;
  const BAR_ICONS = {
    settings: svgIcon('<path d="M12 2.256Q13.104 2.256 14.208 2.496Q14.448 2.544 14.592 2.736Q14.736 2.928 14.784 3.168L14.928 4.656Q15.024 5.376 15.624 5.736Q16.224 6.096 16.896 5.808L18.288 5.184Q18.48 5.088 18.72 5.136Q18.96 5.184 19.104 5.376Q20.64 7.008 21.312 9.168Q21.408 9.36 21.336 9.6Q21.264 9.84 21.072 9.984L19.824 10.896Q19.248 11.28 19.248 12Q19.248 12.72 19.824 13.104L21.072 14.016Q21.264 14.16 21.336 14.4Q21.408 14.64 21.312 14.832Q20.64 16.992 19.104 18.624Q18.96 18.816 18.72 18.864Q18.48 18.912 18.288 18.816L16.848 18.192Q16.224 17.904 15.624 18.264Q15.024 18.624 14.928 19.296L14.784 20.832Q14.736 21.072 14.592 21.264Q14.448 21.456 14.208 21.504Q12 22.032 9.792 21.504Q9.552 21.456 9.408 21.264Q9.264 21.072 9.216 20.832L9.072 19.296Q8.976 18.624 8.376 18.288Q7.776 17.952 7.152 18.192L5.712 18.816Q5.52 18.912 5.28 18.864Q5.04 18.816 4.896 18.672Q3.36 16.992 2.688 14.832Q2.592 14.64 2.664 14.4Q2.736 14.16 2.928 14.016L4.176 13.104Q4.752 12.72 4.752 12Q4.752 11.28 4.176 10.896L2.928 9.984Q2.736 9.84 2.664 9.6Q2.592 9.36 2.688 9.168Q3.36 7.008 4.896 5.376Q5.04 5.184 5.28 5.136Q5.52 5.088 5.712 5.184L7.152 5.808Q7.776 6.096 8.376 5.736Q8.976 5.376 9.072 4.656L9.216 3.168Q9.264 2.928 9.408 2.736Q9.552 2.544 9.792 2.496Q10.896 2.256 12 2.256Z M12 3.744Q11.328 3.744 10.656 3.888L10.56 4.848Q10.464 5.52 10.08 6.096Q9.696 6.672 9.12 7.008Q8.544 7.344 7.848 7.392Q7.152 7.44 6.528 7.152L5.616 6.768Q4.752 7.824 4.272 9.072L5.088 9.696Q5.616 10.08 5.928 10.704Q6.24 11.328 6.24 12Q6.24 12.672 5.928 13.296Q5.616 13.92 5.088 14.304L4.272 14.928Q4.752 16.176 5.616 17.232L6.528 16.848Q7.152 16.56 7.848 16.608Q8.544 16.656 9.12 16.992Q9.696 17.328 10.08 17.904Q10.464 18.48 10.56 19.152L10.656 20.16Q12 20.352 13.344 20.16L13.44 19.152Q13.536 18.48 13.92 17.904Q14.304 17.328 14.88 16.992Q15.456 16.656 16.152 16.608Q16.848 16.56 17.472 16.848L18.384 17.232Q19.248 16.176 19.728 14.928L18.912 14.304Q18.384 13.92 18.072 13.296Q17.76 12.672 17.76 12Q17.76 11.328 18.072 10.704Q18.384 10.08 18.912 9.696L19.728 9.072Q19.248 7.824 18.384 6.768L17.472 7.152Q16.848 7.44 16.152 7.392Q15.456 7.344 14.88 7.008Q14.304 6.672 13.92 6.096Q13.536 5.52 13.44 4.848L13.344 3.888Q12.672 3.744 12 3.744Z M12 8.256Q13.536 8.256 14.64 9.36Q15.744 10.464 15.744 12Q15.744 13.536 14.64 14.64Q13.536 15.744 12 15.744Q10.464 15.744 9.36 14.64Q8.256 13.536 8.256 12Q8.256 10.464 9.36 9.36Q10.464 8.256 12 8.256Z M12 9.744Q11.088 9.744 10.416 10.416Q9.744 11.088 9.744 12Q9.744 12.912 10.416 13.584Q11.088 14.256 12 14.256Q12.912 14.256 13.584 13.584Q14.256 12.912 14.256 12Q14.256 11.088 13.584 10.416Q12.912 9.744 12 9.744Z"/>'),
    replace: svgIcon('<path d="M16.272 5.184Q16.08 5.424 16.104 5.736Q16.128 6.048 16.416 6.24Q18.144 7.584 18.864 9.696Q19.584 11.808 18.984 13.944Q18.384 16.08 16.704 17.52Q15.024 18.96 12.816 19.2L13.488 18.528Q13.68 18.336 13.68 18.024Q13.68 17.712 13.488 17.496Q13.296 17.28 13.008 17.256Q12.72 17.232 12.48 17.376L10.416 19.488Q10.224 19.68 10.2 19.944Q10.176 20.208 10.32 20.448L12.432 22.512Q12.624 22.752 12.912 22.752Q13.2 22.752 13.416 22.56Q13.632 22.368 13.68 22.08Q13.728 21.792 13.536 21.552L12.72 20.736Q15.408 20.496 17.52 18.768Q19.632 17.04 20.4 14.448Q21.168 11.856 20.304 9.264Q19.44 6.672 17.28 5.04Q17.04 4.848 16.728 4.896Q16.416 4.944 16.272 5.184Z M10.512 1.488Q10.32 1.68 10.32 1.992Q10.32 2.304 10.512 2.544L11.28 3.264Q8.64 3.504 6.552 5.16Q4.464 6.816 3.648 9.384Q2.832 11.952 3.6 14.496Q4.368 17.04 6.432 18.768Q6.672 18.96 6.984 18.936Q7.296 18.912 7.488 18.672Q7.68 18.432 7.656 18.12Q7.632 17.808 7.392 17.616Q5.712 16.224 5.064 14.112Q4.416 12 5.04 9.912Q5.664 7.824 7.344 6.432Q9.024 5.04 11.184 4.8L10.512 5.472Q10.224 5.76 10.32 6.192Q10.416 6.624 10.848 6.744Q11.28 6.864 11.568 6.528L13.584 4.512Q13.824 4.32 13.824 4.008Q13.824 3.696 13.584 3.456L11.568 1.488Q11.376 1.248 11.064 1.248Q10.752 1.248 10.512 1.488Z"/>'),
    about: svgIcon('<path d="M8.736 11.52Q8.448 11.52 8.232 11.736Q8.016 11.952 8.016 12.264Q8.016 12.576 8.232 12.792Q8.448 13.008 8.736 13.008L15.264 13.008Q15.552 13.008 15.768 12.792Q15.984 12.576 15.984 12.264Q15.984 11.952 15.768 11.736Q15.552 11.52 15.264 11.52L8.736 11.52Z M8.736 14.256Q8.448 14.256 8.232 14.472Q8.016 14.688 8.016 15Q8.016 15.312 8.232 15.528Q8.448 15.744 8.736 15.744L15.264 15.744Q15.552 15.744 15.768 15.528Q15.984 15.312 15.984 15Q15.984 14.688 15.768 14.472Q15.552 14.256 15.264 14.256L8.736 14.256Z M8.736 16.992Q8.448 16.992 8.232 17.208Q8.016 17.424 8.016 17.736Q8.016 18.048 8.232 18.264Q8.448 18.48 8.736 18.48L15.264 18.48Q15.552 18.48 15.768 18.264Q15.984 18.048 15.984 17.736Q15.984 17.424 15.768 17.208Q15.552 16.992 15.264 16.992L8.736 16.992Z M13.584 2.592L19.392 8.4Q20.016 8.976 20.016 9.84L20.016 20.016Q20.016 20.832 19.416 21.408Q18.816 21.984 18 21.984L6 21.984Q5.184 21.984 4.584 21.408Q3.984 20.832 3.984 20.016L3.984 3.984Q3.984 3.168 4.584 2.592Q5.184 2.016 6 2.016L12.336 2.016Q12.672 2.016 12.96 2.16L13.296 2.352L13.584 2.592Z M18 20.496Q18.192 20.496 18.336 20.352Q18.48 20.208 18.48 20.016L18.48 9.984L14.016 9.984Q13.152 9.984 12.576 9.408Q12 8.832 12 8.016L12 3.504L6 3.504Q5.808 3.504 5.664 3.648Q5.52 3.792 5.52 3.984L5.52 20.016Q5.52 20.208 5.664 20.352Q5.808 20.496 6 20.496L18 20.496Z M17.376 8.496L13.488 4.608L13.488 8.016Q13.488 8.208 13.632 8.352Q13.776 8.496 14.016 8.496L17.376 8.496Z"/>'),
    // «קריאות מיוחדות»: calendar_star_24_regular (Fluent, MIT)
    readings: svgIcon('<path d="M17.52 12Q19.008 12 20.256 12.744Q21.504 13.488 22.248 14.736Q22.992 15.984 22.992 17.496Q22.992 19.008 22.248 20.256Q21.504 21.504 20.256 22.248Q19.008 22.992 17.496 22.992Q15.984 22.992 14.736 22.248Q13.488 21.504 12.744 20.256Q12 19.008 12 17.496Q12 15.984 12.744 14.736Q13.488 13.488 14.736 12.744Q15.984 12 17.52 12Z M17.76 2.976Q19.104 2.976 20.064 3.936Q21.024 4.896 21.024 6.24L21.024 12Q20.304 11.568 19.488 11.328L19.488 8.496L4.512 8.496L4.512 17.76Q4.512 18.48 5.016 18.984Q5.52 19.488 6.24 19.488L11.328 19.488Q11.568 20.304 12 21.024L6.24 20.976Q4.896 20.976 3.936 20.04Q2.976 19.104 3.024 17.76L3.024 6.24Q3.024 4.896 3.96 3.96Q4.896 3.024 6.24 2.976L17.76 2.976Z M16.992 14.064L16.944 14.16L16.368 15.936L14.592 15.936Q14.208 15.936 14.064 16.32Q13.92 16.704 14.16 16.944L15.696 18.144L15.12 19.92Q15.024 20.304 15.336 20.568Q15.648 20.832 15.984 20.64L17.52 19.488L18.96 20.592Q19.296 20.832 19.608 20.616Q19.92 20.4 19.872 20.016L19.296 18.144L20.736 17.04Q21.072 16.8 20.976 16.392Q20.88 15.984 20.496 15.936L18.624 15.936L18.048 14.16Q17.952 13.776 17.544 13.728Q17.136 13.68 16.992 14.064Z M17.76 4.512L6.24 4.512Q5.52 4.512 5.016 5.016Q4.512 5.52 4.512 6.24L4.512 7.008L19.488 7.008L19.488 6.24Q19.488 5.52 18.984 5.016Q18.48 4.512 17.76 4.512Z"/>'),
    book: svgIcon('<path d="M7.4 27.9V13Q7.4 11.4 9 11.4C13 11.6 16.9 13 20 16.3C23.1 13 27 11.6 31 11.4Q32.6 11.4 32.6 13V27.9Z"/>' +
      '<path d="M20 16.3V27.9" fill="none" stroke="var(--color-surface-container-high)" stroke-width="1.6"/>', '6 6 28 28'),
  };
  /** כפתור סמל בפס: הסמל, ותיאור (title) ושם נגיש (aria-label). */
  function barIcon(attrs, icon) {
    const btn = el('button', Object.assign({ type: 'button', class: 'topbar-icon', title: attrs['aria-label'] }, attrs));
    btn.innerHTML = BAR_ICONS[icon];
    return btn;
  }

  /**
   * סמל כפתור החלונית, כ-NavPanelToggleButton של אוצריא: החץ מורה לאן החלונית
   * תזוז. סגורה — חץ שמאלה (פתיחה); פתוחה — ימינה (סגירה), בסמל המלא.
   * text_continuous_24_regular / _24_filled מ-Fluent UI System Icons
   * (Microsoft, MIT; CREDITS.txt), כפי שהם ב-fluentui_system_icons 1.1.273;
   * לסגורה — בשיקוף.
   */
  const NAV_ICON = {
    closed: '<path transform="matrix(-1 0 0 1 24 0)" d="M3.744 4.992Q3.456 4.992 3.24 5.208Q3.024 5.424 3.024 5.736Q3.024 6.048 3.24 6.264Q3.456 6.48 3.744 6.48L20.256 6.48Q20.544 6.48 20.784 6.264Q21.024 6.048 21.024 5.736Q21.024 5.424 20.784 5.208Q20.544 4.992 20.256 4.992L3.744 4.992Z M8.736 8.976Q8.448 8.976 8.232 9.216Q8.016 9.456 8.016 9.768Q8.016 10.08 8.232 10.296Q8.448 10.512 8.736 10.512L20.256 10.512Q20.544 10.512 20.784 10.296Q21.024 10.08 21.024 9.768Q21.024 9.456 20.784 9.216Q20.544 8.976 20.256 8.976L8.736 8.976Z M8.016 13.728Q8.016 13.44 8.232 13.224Q8.448 13.008 8.736 13.008L20.256 13.008Q20.544 13.008 20.784 13.224Q21.024 13.44 21.024 13.752Q21.024 14.064 20.784 14.28Q20.544 14.496 20.256 14.496L8.736 14.496Q8.448 14.496 8.232 14.28Q8.016 14.064 8.016 13.728Z M3.744 16.992Q3.456 16.992 3.24 17.208Q3.024 17.424 3.024 17.736Q3.024 18.048 3.24 18.264Q3.456 18.48 3.744 18.48L20.256 18.48Q20.544 18.48 20.784 18.264Q21.024 18.048 21.024 17.736Q21.024 17.424 20.784 17.208Q20.544 16.992 20.256 16.992L3.744 16.992Z M3.216 11.04Q2.88 10.704 3 10.296Q3.12 9.888 3.552 9.768Q3.984 9.648 4.272 9.984L5.76 11.472Q6 11.712 6 12Q6 12.288 5.76 12.528L4.272 14.016Q4.08 14.256 3.768 14.232Q3.456 14.208 3.24 13.992Q3.024 13.776 3.024 13.488Q3.024 13.2 3.216 12.96L4.176 12L3.216 11.04Z"/>',
    open: '<path d="M3.024 6Q3.024 5.568 3.312 5.28Q3.6 4.992 3.984 4.992L20.016 4.992Q20.4 4.992 20.688 5.28Q20.976 5.568 21 6Q21.024 6.432 20.712 6.72Q20.4 7.008 20.016 7.008L3.984 7.008Q3.6 7.008 3.312 6.72Q3.024 6.432 3.024 6Z M8.016 9.984Q8.016 9.6 8.304 9.288Q8.592 8.976 9.024 8.976L20.016 8.976Q20.592 8.976 20.88 9.48Q21.168 9.984 20.88 10.488Q20.592 10.992 20.016 10.992L9.024 10.992Q8.592 10.992 8.304 10.704Q8.016 10.416 8.016 9.984Z M8.016 14.016Q8.016 13.584 8.304 13.296Q8.592 13.008 9.024 13.008L20.016 13.008Q20.4 13.008 20.688 13.296Q20.976 13.584 21 13.992Q21.024 14.4 20.712 14.688Q20.4 14.976 20.016 14.976L9.024 14.976Q8.592 14.976 8.304 14.688Q8.016 14.4 8.016 14.016Z M20.016 19.008L3.984 19.008Q3.6 19.008 3.288 18.72Q2.976 18.432 2.976 18Q2.976 17.568 3.288 17.28Q3.6 16.992 3.984 16.992L20.016 16.992Q20.4 16.992 20.688 17.28Q20.976 17.568 21 18Q21.024 18.432 20.712 18.72Q20.4 19.008 20.016 19.008Z M3.312 11.184Q3.024 10.896 3.024 10.488Q3.024 10.08 3.312 9.792Q3.6 9.504 4.008 9.504Q4.416 9.504 4.704 9.792L6.192 11.28Q6.48 11.568 6.48 12Q6.48 12.432 6.192 12.72L4.704 14.208Q4.416 14.496 4.008 14.496Q3.6 14.496 3.312 14.208Q3.024 13.92 3.024 13.512Q3.024 13.104 3.312 12.816L4.08 12L3.312 11.184Z"/>',
  };

  function setNavToggle(open) {
    const btn = $('#btn-nav');
    const label = open ? 'הסתר ניווט' : 'הצג ניווט';
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.firstChild.innerHTML = open ? NAV_ICON.open : NAV_ICON.closed;
  }

  /** כפתור חלונית בשורה שמתחת לפס: סמל ושם גלוי; [end] — בקצה השמאלי. */
  function paneToggle(id, label, icon, title, onclick, on, end) {
    const b = el('button', { id, type: 'button', class: 'pane-toggle' + (end ? ' pane-end' : ''), 'aria-pressed': String(on), title: on ? title.replace('הצג', 'הסתר') : title, onclick });
    b.innerHTML = icon;
    b.append(el('span', { text: label }));
    return b;
  }

  function buildShell(payload) {
    const app = $('#app');
    // כפתור חלונית הצד — בשורה שמתחת לפס, בקצה הימני, מעל החלונית: כבקורא של
    // אוצריא (NavPanelToggleButton). הסמל והתיאור — setNavToggle.
    const navBtn = el('button', {
      id: 'btn-nav', class: 'icon-btn', type: 'button', 'aria-controls': 'side',
      onclick: () => setSideOpen($('#side').hidden),
    });
    navBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"></svg>';

    app.append(el('div', { class: 'app-shell' }, [
      el('header', { class: 'topbar' }, [
        // הלוגו בימין, ואחריו — משמאל — הכיתוב (הוראת הבעלים). גובה בלבד, ורוחב
        // אוטומטי: האותיות ביחסן המקורי, ואינן נמתחות.
        el('div', { class: 'topbar-brand' }, [
          el('img', { class: 'brand-mark', src: 'assets/mikra-mark.png', alt: '', 'aria-hidden': 'true', decoding: 'async' }),
          el('h1', { class: 'brand-title' }, [
            el('span', { class: 'brand-name', text: 'המקרא כמסורה' }),
          ]),
        ]),
        el('div', { class: 'topbar-titles' }, [
          el('span', { id: 'subtitle', class: 'subtitle', 'aria-live': 'polite' }),
        ]),
        el('div', { class: 'topbar-actions' }, [
          // «קריאות מיוחדות» (הוראת הבעלים): שני וחמישי וההפטרות
          (() => {
            const b = el('button', { id: 'btn-readings', type: 'button', class: 'topbar-replace', title: 'קריאות מיוחדות', 'aria-label': 'קריאות מיוחדות', onclick: openReadings });
            b.innerHTML = BAR_ICONS.readings;
            b.append(el('span', { text: 'קריאות מיוחדות' }));
            return b;
          })(),
          // «החלפת ציונים» — נבדל מכולם: סמל, ושמו גלוי בקביעות לצדו
          (() => {
            const b = el('button', { id: 'btn-convert', type: 'button', class: 'topbar-replace', title: 'החלפת ציונים', 'aria-label': 'החלפת ציונים', onclick: openConverter });
            b.innerHTML = BAR_ICONS.replace;
            b.append(el('span', { text: 'החלפת ציונים' }));
            return b;
          })(),
          barIcon({ id: 'btn-view', 'aria-label': 'תצוגה והגדרות', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-controls': 'view-pop', onclick: toggleView }, 'settings'),
          Host.inOtzaria
            ? barIcon({ id: 'btn-open', 'aria-label': 'פתח באוצריא — המקום הנוכחי בקורא', onclick: openInOtzaria }, 'book')
            : null,
          barIcon({ id: 'btn-about', 'aria-label': 'אודות', onclick: () => openOverlay('#about-panel') }, 'about'),
        ]),
      ]),
      el('div', { class: 'subbar' }, [navBtn, paneToggle('btn-erech', 'ערך מקרא', erechIcon, 'הצג ערך מקרא', () => setErechOpen($('#erech').hidden), !!state.prefs.erech.on, false),
        paneToggle('btn-dorot', 'קורא הדורות', dorotIcon, 'הצג את קורא הדורות', () => setDorotOpen($('#dorot').hidden), !!state.prefs.dorot.on, true),
        paneToggle('btn-comm', 'מפרשים', commIcon, 'הצג מפרשים לצד הכתוב', () => setCommOpen($('#comm').hidden), !!state.prefs.comm.on, true)]),
      el('div', { class: 'body' }, [
        el('aside', { id: 'side', class: 'side', 'aria-label': 'ניווט, איתור וחיפוש', hidden: !state.prefs.nav }, [
          el('div', { class: 'side-tabs', role: 'tablist' }, [
            ...SIDE_TABS.map(([id, label], i) => el('button', {
              id: 'tab-' + id, role: 'tab', 'aria-selected': String(i === 0), 'aria-controls': id,
              text: label, onclick: () => showSideTab(id),
            })),
            // «סגירת הכל» (הוראת הבעלים): כפתור עדין בקצה שורת הלשוניות — אינו תופס מקום ברשימה
            (() => {
              const b = el('button', { id: 'nav-collapse', type: 'button', class: 'nav-collapse', title: 'סגירת כל הכותרות', 'aria-label': 'סגירת כל הכותרות', onclick: collapseAll });
              b.innerHTML = COLLAPSE_ALL;
              return b;
            })(),
          ]),
          el('nav', { id: 'nav', class: 'nav', role: 'tabpanel', 'aria-labelledby': 'tab-nav' }),
          buildPlacePanel(),
          buildSearchPanel(),
        ]),
        buildErechPane(),
        el('main', { id: 'content', class: 'app-content', tabindex: '0' }, [el('div', { id: 'page', class: 'page' })]),
        buildCommPane(),
        buildDorotPane(),
      ]),
    ]));
    app.append(
      el('div', { id: 'view-pop', class: 'popover', role: 'dialog', 'aria-label': 'תצוגה', hidden: true }),
      el('div', { id: 'scrim', class: 'overlay-scrim', hidden: true, onclick: closeAll }),
      buildConverterDialog(),
      buildBookInfoDialog(),
      buildReadingsPanel(),
      el('section', { id: 'about-panel', class: 'overlay-panel', role: 'dialog', 'aria-label': 'אודות', hidden: true }, [
        el('div', { class: 'overlay-head' }, [
          el('h2', { text: 'אודות' }),
          el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: closeAll }),
        ]),
        el('div', { id: 'about-body', class: 'overlay-body' }),
      ]),
      el('div', { id: 'toast', class: 'toast', role: 'status', hidden: true }),
    );
    buildAboutPanel();
    setNavToggle(!!state.prefs.nav);

    const content = $('#content');
    content.addEventListener('scroll', () => requestAnimationFrame(updateCurrent), { passive: true });
    content.addEventListener('click', onFootnote);
    content.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('footnote-marker')) {
        e.preventDefault();
        toggleFootnote(e.target);
      }
    });
    document.addEventListener('selectionchange', pickCommFromSelection);
    content.addEventListener('click', () => requestAnimationFrame(pickCommFromSelection));
    document.addEventListener('copy', onCopy);
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', (e) => {
      const pop = $('#view-pop');
      // לחיצה על הסמל שבתוך הכפתור — e.target הוא ה-SVG, ולא הכפתור (בלי closest
      // החלונית נפתחה ונסגרה מיד; כך היה ב-0.1.11–0.1.13)
      if (!pop.hidden && !pop.contains(e.target) && !(e.target.closest && e.target.closest('#btn-view'))) closeAll();
    });
    if (window.ResizeObserver) new ResizeObserver(scheduleLayout).observe($('#page'));
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleLayout);
  }

  function toggleFootnote(marker) {
    const note = marker.nextElementSibling;
    if (!note || !note.classList.contains('footnote')) return;
    const open = !note.classList.contains('open');
    note.classList.toggle('open', open);
    marker.setAttribute('aria-expanded', String(open));
    scheduleLayout();
  }

  function onFootnote(e) {
    const marker = e.target.closest && e.target.closest('.footnote-marker');
    if (marker) toggleFootnote(marker);
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      closeAll();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'f' || e.key === 'F' || e.key === 'כ')) {
      e.preventDefault();
      if ($('#side').hidden) setSideOpen(true);
      showSideTab('search');
      return;
    }
    if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      step(e.key === 'ArrowLeft' ? 1 : -1);
    }
  }


  // ── מפרשים לצד הכתוב ────────────────────────────────────────────
  // חלונית נפרדת משמאל לכתוב; עיצוב המקרא עצמו אינו משתנה. התוכן נקרא מאוצריא.
  const commCache = { targets: new Map(), entries: new Map() };
  let commToken = 0;
  let commTimer = null;

  const commSection = () => (viewOf(state.bookId) || {}).section || 'תורה';
  const commIcon = svgIcon('<path d="M4 5.5Q4 4 5.5 4L10 4Q11 4 11 5L11 19Q11 20 10 20L5.5 20Q4 20 4 18.5Z M13 5Q13 4 14 4L18.5 4Q20 4 20 5.5L20 18.5Q20 20 18.5 20L14 20Q13 20 13 19Z"/>');

  async function commTargets(dbTitle) {
    if (!commCache.targets.has(dbTitle)) commCache.targets.set(dbTitle, await Host.linkTargets(dbTitle));
    return commCache.targets.get(dbTitle);
  }

  function setCommOpen(on) {
    state.prefs.comm = Object.assign({}, state.prefs.comm, { on });
    Host.save('prefs', state.prefs);
    $('#comm').hidden = !on;
    const b = $('#btn-comm');
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'הסתר מפרשים' : 'הצג מפרשים לצד הכתוב';
    scheduleLayout();
    if (on) refreshComm();
  }

  function setCommSelection(labels) {
    const sel = Object.assign({}, state.prefs.comm.sel, { [commSection()]: labels });
    state.prefs.comm = Object.assign({}, state.prefs.comm, { sel });
    Host.save('prefs', state.prefs);
    refreshComm();
  }

  function scheduleComm() {
    if (!state.prefs.comm.on) return;
    clearTimeout(commTimer);
    commTimer = setTimeout(refreshComm, 250);
  }

  function commNote(text) {
    const body = $('#comm-body');
    body.textContent = '';
    body.append(el('p', { class: 'comm-note', text }));
  }

  /**
   * הפסוק שהמפרשים עליו: הפסוק שהלומד הקיש עליו (או שהסמן בו) כל עוד הוא נראה במסך;
   * ובלעדיו — הפסוק הראשון שנראה כולו, ולא השורה העליונה, שנחתכת בגלילה.
   */
  function commLine() {
    const content = $('#content');
    const box = content.getBoundingClientRect();
    if (state.commPick != null) {
      const node = document.getElementById('l-' + state.commPick);
      const r = node && node.getBoundingClientRect();
      if (r && r.top >= box.top - 1 && r.top < box.bottom - 24) return state.commPick;
      state.commPick = null;
    }
    const y = content.scrollTop - 1;
    const hit = state.verseTops.find((t) => t.top >= y && verseLineFrom(t.line) === t.line);
    return hit ? hit.line : state.currentLine;
  }

  /** הקשה או סמן בתוך הכתוב: המפרשים עוברים לפסוק שהוא בו. */
  function pickCommFromSelection() {
    if (!state.prefs.comm.on && !state.prefs.erech.on) return;
    const sel = document.getSelection();
    const line = sel && sel.anchorNode ? lineOfNode(sel.anchorNode) : null;
    if (line == null || !$('#content').contains(sel.anchorNode)) return;
    const v = verseLineFrom(line);
    if (v == null || v === state.commPick) return;
    state.commPick = v;
    scheduleComm();
    scheduleErech();
  }

  async function refreshComm() {
    const pane = $('#comm');
    if (!pane || pane.hidden || !state.structure || state.currentLine == null) return;
    const token = ++commToken;
    const body = $('#comm-body');
    const line = verseLineFrom(commLine());
    const cv = line == null ? null : state.structure.verseAt(line);
    if (!cv) return;
    const dbTitle = chapterTitle(state.book, line);
    const lineIndex = state.book.lines[line][0];
    $('#comm-ref').textContent = `${dbTitle} ${S.toHebrewNumeral(cv.chapter)}, ${S.toHebrewNumeral(cv.verse)}`;
    const targets = Host.inOtzaria ? await commTargets(dbTitle) : null;
    if (token !== commToken) return;
    if (!targets) {
      $('#comm-bar').textContent = '';
      commNote(Host.inOtzaria ? 'לא הצלחתי לקרוא את המפרשים מאוצריא.' : 'המפרשים נקראים מאוצריא, ואינם זמינים מחוץ לה.');
      return;
    }
    const cands = CM.candidates(targets);
    const picked = CM.selected(cands, commSection(), state.prefs.comm.sel[commSection()]);
    renderCommBar(cands, picked);
    if (!picked.length) { commNote('לא נבחר מפרש.'); return; }
    const titles = cands.filter((c) => picked.includes(c.label)).map((c) => c.title);
    const key = `${dbTitle}|${lineIndex}|${titles.join(',')}`;
    let entries = commCache.entries.get(key);
    if (!entries) {
      const links = await Host.linksOf(dbTitle, lineIndex, titles);
      if (token !== commToken) return;
      if (!links) { commNote('לא הצלחתי לקרוא את המפרשים מאוצריא.'); return; }
      links.sort((a, b) => titles.indexOf(a.targetTitle) - titles.indexOf(b.targetTitle) || a.targetLine - b.targetLine);
      const contents = await Host.linkContent(links);
      if (token !== commToken) return;
      entries = links.map((l, i) => ({ link: l, content: contents[i] }));
      if (commCache.entries.size > 200) commCache.entries.clear();
      commCache.entries.set(key, entries);
    }
    body.textContent = '';
    for (const label of picked) {
      // קטע שאוצריא החזירה במקומו הודעת שגיאה («שגיאה: הספר לא נמצא במסד הנתונים») — אינו מוצג
      const mine = entries.filter((e) => CM.labelOf(e.link.targetTitle) === label && !(typeof e.content === 'string' && /^\s*שגיאה/.test(e.content)));
      const sec = el('section', { class: 'comm-sec comm-' + CM.fontKind(label) });
      const secBody = el('div', { class: 'comm-sec-body' });
      commSecHead(sec, secBody, label);
      sec.append(secBody);
      if (!mine.length) secBody.append(el('p', { class: 'comm-note', text: 'אין על פסוק זה.' }));
      for (const e of mine) {
        const text = el('div', { class: 'comm-text' });
        if (e.content == null) text.textContent = 'לא נטען.';
        else text.innerHTML = CM.sanitize(e.content);
        const open = el('button', {
          type: 'button', class: 'comm-open', title: 'פתח באוצריא לצד הקורא', 'aria-label': 'פתח באוצריא',
          text: '↗', onclick: async () => { if (!(await Host.openBesideAt(e.link.targetTitle, e.link.targetLine))) toast('לא הצלחתי לפתוח באוצריא'); },
        });
        secBody.append(el('div', { class: 'comm-entry' }, [text, open]));
      }
      body.append(sec);
    }
  }

  /** כותרת מפרש מתכווצת, כבאילן (הוראת הבעלים, 19.11): העיגול עם החץ מימין לכותרת; הבחירה נשמרת לפי שם המפרש. */
  const commOpen = new Map();
  function commSecHead(sec, secBody, label) {
    let open = commOpen.has(label) ? commOpen.get(label) : true;
    const chev = el('button', { class: 'nav-chev e-chev', type: 'button' });
    chev.innerHTML = CHEVRON;
    const h3 = el('h3', { text: label });
    const sync = () => {
      chev.setAttribute('aria-expanded', String(open));
      chev.setAttribute('aria-label', open ? 'צמצום' : 'הרחבה');
      chev.title = open ? 'צמצום' : 'הרחבה';
      secBody.hidden = !open;
    };
    const toggle = () => { open = !(commOpen.has(label) ? commOpen.get(label) : true); commOpen.set(label, open); sync(); };
    chev.addEventListener('click', toggle);
    h3.addEventListener('click', toggle);
    sec.append(el('div', { class: 'e-h2-row comm-h-row' }, [chev, h3]));
    sync();
  }

  /** «כווץ הכל» במפרשים: כל המפרשים שבחלונית נסגרים, ונשארים סגורים בפסוקים הבאים עד שיפתחו. */
  function commCollapseAll() {
    for (const sec of document.querySelectorAll('#comm-body .comm-sec')) {
      const h3 = sec.querySelector('h3');
      if (h3) commOpen.set(h3.textContent, false);
      const b = sec.querySelector('.comm-sec-body');
      if (b) b.hidden = true;
      const ch = sec.querySelector('.e-chev');
      if (ch) { ch.setAttribute('aria-expanded', 'false'); ch.setAttribute('aria-label', 'הרחבה'); ch.title = 'הרחבה'; }
    }
  }

  /** כפתור «כווץ הכל» בכותרת חלונית — אותו סמל של הניווט. */
  function paneCollapseBtn(onclick) {
    const b = el('button', { type: 'button', class: 'pane-collapse', title: 'כווץ הכל', 'aria-label': 'כווץ הכל', onclick });
    b.innerHTML = COLLAPSE_ALL;
    return b;
  }

  function renderCommBar(cands, picked) {
    const bar = $('#comm-bar');
    bar.textContent = '';
    for (const label of picked) {
      bar.append(el('button', {
        type: 'button', class: 'comm-chip', 'aria-pressed': 'true', title: 'הסרה',
        text: label, onclick: () => setCommSelection(picked.filter((l) => l !== label)),
      }));
    }
    const rest = cands.filter((c) => !picked.includes(c.label));
    if (rest.length) {
      bar.append(el('select', { class: 'comm-add', 'aria-label': 'הוספת מפרש', onchange: (ev) => { if (ev.target.value) setCommSelection([...picked, ev.target.value]); } },
        [el('option', { value: '', text: '＋ מפרש' }), ...rest.map((c) => el('option', { value: c.label, text: c.label }))]));
    }
  }

  // ── «קורא הדורות» (1409): הסרגל הכרונולוגי של «נתינת הדורות» בחלונית משמאל; נטען רק בפתיחה הראשונה ──
  const dorotIcon = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M3 12h18"/><path d="M6 9v6M11 7v10M16 10v4M20 8v8"/></svg>';
  function setDorotOpen(on) {
    state.prefs.dorot = Object.assign({}, state.prefs.dorot, { on });
    Host.save('prefs', state.prefs);
    $('#dorot').hidden = !on;
    const b = $('#btn-dorot');
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'הסתר את קורא הדורות' : 'הצג את קורא הדורות';
    const f = $('#dorot-frame');
    if (on && f && !f.getAttribute('src')) f.setAttribute('src', 'dorot.html');
    scheduleLayout();
  }
  function buildDorotPane() {
    // הבעלים 25.11: החלונית צפופה — הרחבה בגרירת הקצה, ופריסה על כל המסך
    const pane = el('aside', { id: 'dorot', class: 'dorot', 'aria-label': 'קורא הדורות', hidden: !state.prefs.dorot.on }, [
      el('div', { class: 'dorot-resize', title: 'גרירה להרחבת קורא הדורות' }),
      el('div', { class: 'comm-head' }, [
        el('strong', { text: 'קורא הדורות' }),
        el('span', { class: 'comm-ref', text: '«נתינת הדורות על סדר הדורות»' }),
        el('span', { class: 'dorot-tools' }, [
          el('button', { id: 'dorot-full', title: 'פריסה על כל המסך', 'aria-label': 'פריסה על כל המסך', text: '⤢', onclick: () => setDorotFull(!$('#dorot').classList.contains('is-full')) }),
          el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: () => { setDorotFull(false); setDorotOpen(false); } }),
        ]),
      ]),
      el('iframe', { id: 'dorot-frame', class: 'dorot-frame', title: 'קורא הדורות', src: state.prefs.dorot.on ? 'dorot.html' : null }),
    ]);
    const w = Number(state.prefs.dorot.width);
    if (w >= 320) pane.style.width = w + 'px';
    if (state.prefs.dorot.full) pane.classList.add('is-full');
    const grip = pane.querySelector('.dorot-resize');
    grip.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      grip.classList.add('on');
      const frame = pane.querySelector('iframe');
      if (frame) frame.style.pointerEvents = 'none';
      const rightEdge = pane.getBoundingClientRect().right; // החלונית בשמאל: הקצה הימני הוא הגריר
      const move = (ev) => {
        const nw = Math.max(320, Math.min(window.innerWidth - 120, ev.clientX < rightEdge ? rightEdge - ev.clientX : 320));
        pane.style.width = nw + 'px';
      };
      const up = () => {
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
        grip.classList.remove('on');
        if (frame) frame.style.pointerEvents = '';
        state.prefs.dorot = Object.assign({}, state.prefs.dorot, { width: Math.round(pane.getBoundingClientRect().width) });
        Host.save('prefs', state.prefs);
        scheduleLayout();
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up);
    });
    return pane;
  }
  function setDorotFull(on) {
    const p = $('#dorot');
    if (!p) return;
    p.classList.toggle('is-full', !!on);
    const b = $('#dorot-full');
    if (b) { b.textContent = on ? '⤡' : '⤢'; b.title = on ? 'חזרה לגודל החלונית' : 'פריסה על כל המסך'; }
    state.prefs.dorot = Object.assign({}, state.prefs.dorot, { full: !!on });
    Host.save('prefs', state.prefs);
    scheduleLayout();
  }

  document.addEventListener('click', (ev) => {
    const t = ev.target && ev.target.closest && ev.target.closest('.g-dr');
    if (t) setDorotOpen(true);
  });

  function buildCommPane() {
    return el('aside', { id: 'comm', class: 'comm', 'aria-label': 'מפרשים', hidden: !state.prefs.comm.on }, [
      el('div', { class: 'comm-head' }, [
        el('strong', { text: 'מפרשים' }),
        el('span', { id: 'comm-ref', class: 'comm-ref' }),
        paneCollapseBtn(commCollapseAll),
        el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: () => setCommOpen(false) }),
      ]),
      el('div', { id: 'comm-bar', class: 'comm-bar' }),
      el('div', { id: 'comm-body', class: 'comm-body' }),
    ]);
  }


  // ── ערך מקרא: חלונית מימין (נתונים: data/erech.js, מקובץ «ערך מקרא — לאוצריא») ────
  // כותרות ופסקאות כפי שבמסמך: ספר ← פרשה ← חלק ← ביאורים; ביאורי הפסוק הנוכחי מודגשים.
  const erechCache = { rendered: null, key: null, index: new Map(), parOpen: new Map() };
  let erechTimer = null;
  const erechIcon = svgIcon('<path d="M6 3Q4 3 4 5L4 19Q4 21 6 21L19 21L19 19L6 19L6 17L19 17L19 3Z M8 6L16 6L16 8L8 8Z M8 10L14 10L14 12L8 12Z"/>');

  /** הריצות כ-DOM: כל דגל — מחלקה. */
  function erechRuns(runs) {
    const out = document.createDocumentFragment();
    for (const [text, flags] of runs) {
      if (text === '\n') { out.append(document.createElement('br')); continue; }
      if (!flags) { out.append(document.createTextNode(text)); continue; }
      const span = document.createElement('span');
      span.className = flags.split(' ').map((f) => 'e-' + f).join(' ');
      span.textContent = text;
      out.append(span);
    }
    return out;
  }

  /** אינדקס ספר: מפתח פסוק ← [פסקאות], ומיקום הפרשה/החלק של כל פסקה. */
  function erechBookIndex(title) {
    if (erechCache.index.has(title)) return erechCache.index.get(title);
    const data = window.MIKRA_ERECH;
    const book = data && data.books.find((b) => b.h === title);
    const idx = { book, verses: new Map() };
    if (book) {
      book.pars.forEach((par, pi) => par.secs.forEach((sec, si) => sec.ps.forEach((p, k) => {
        if (!p.v) return;
        const [c1, v1] = p.v.split(':').map(Number);
        const [c2, v2] = (p.ve || p.v).split(':').map(Number);
        // טווח בתוך פרק אחד, או בין שני פרקים — מפתח לכל פסוק בטווח שבפרק הראשון, ולקצה האחרון
        const keys = new Set();
        if (c1 === c2) for (let v = v1; v <= v2; v++) keys.add(c1 + ':' + v);
        else { keys.add(c1 + ':' + v1); keys.add(c2 + ':' + v2); }
        for (const key of keys) {
          if (!idx.verses.has(key)) idx.verses.set(key, []);
          idx.verses.get(key).push({ pi, si, k });
        }
      })));
    }
    erechCache.index.set(title, idx);
    return idx;
  }

  function erechPara(p, pi, si, k) {
    const node = el('p', { class: 'e-p' + (p.lem ? ' e-lem' : '') + (p.c ? ' e-cont' : ''), 'data-pi': pi, 'data-si': si, 'data-k': k });
    if (p.v) node.dataset.v = p.v;
    node.append(erechRuns(p.r));
    return node;
  }

  function buildErechParasha(book, pi) {
    const par = book.pars[pi];
    const frag = el('div', { class: 'e-parasha' });
    // כותרת הפרשה מתכווצת כבאילן הניווט (הוראת הבעלים, 15.11): העיגול עם החץ מימין לכותרת
    const pkey = `${book.h}|${pi}`;
    frag.dataset.pkey = pkey;
    let open = erechCache.parOpen.has(pkey) ? erechCache.parOpen.get(pkey) : true;
    const chev = el('button', { class: 'nav-chev e-chev', type: 'button' });
    chev.innerHTML = CHEVRON;
    const content = el('div', { class: 'e-intro e-par-body' }); // רק התוכן הכללי על הפרשה מתכווץ; כותרות הנושאים נשארות גלויות
    const sync = () => {
      chev.setAttribute('aria-expanded', String(open));
      chev.setAttribute('aria-label', open ? 'צמצום' : 'הרחבה');
      chev.title = open ? 'צמצום' : 'הרחבה';
      content.hidden = !open;
    };
    const toggle = () => { open = !(erechCache.parOpen.has(pkey) ? erechCache.parOpen.get(pkey) : true); erechCache.parOpen.set(pkey, open); sync(); };
    chev.addEventListener('click', toggle);
    const h2 = el('h2', { class: 'e-h2', text: par.h });
    h2.addEventListener('click', toggle);
    frag.append(el('div', { class: 'e-h2-row' }, [chev, h2]));
    if (par.ps.length) {
      const intro = content;
      par.ps.forEach((p, k) => intro.append(erechPara(p, pi, -1, k)));
      frag.append(content);
    }
    par.secs.forEach((sec, si) => {
      const box = el('details', { class: 'e-sec', 'data-si': si }, [el('summary', { class: 'e-h3', text: sec.h })]);
      sec.ps.forEach((p, k) => box.append(erechPara(p, pi, si, k)));
      frag.append(box);
    });
    if (!par.ps.length) chev.hidden = true; // אין תוכן כללי לצמצם
    sync();
    return frag;
  }

  /** «כווץ הכל» ב«ערך מקרא» (הוראת הבעלים, 19.11): תוכן הפרשה וכל הנושאים נסגרים; הפסוק הבא ייפתח כרגיל. */
  function erechCollapseAll() {
    const body = $('#erech-body');
    if (!body) return;
    for (const par of body.querySelectorAll('.e-parasha')) {
      if (par.dataset.pkey) erechCache.parOpen.set(par.dataset.pkey, false);
      const c = par.querySelector('.e-par-body');
      if (c) c.hidden = true;
      const ch = par.querySelector('.e-chev');
      if (ch) { ch.setAttribute('aria-expanded', 'false'); ch.setAttribute('aria-label', 'הרחבה'); ch.title = 'הרחבה'; }
    }
    for (const d of body.querySelectorAll('details.e-sec')) d.open = false;
  }

  function erechNote(text) {
    const body = $('#erech-body');
    body.textContent = '';
    body.append(el('p', { class: 'comm-note', text }));
    $('#erech-ref').textContent = '';
    erechCache.key = null;
  }

  function refreshErech() {
    const pane = $('#erech');
    if (!pane || pane.hidden || !state.structure || state.currentLine == null) return;
    if (erechSearch.active) return;
    const line = verseLineFrom(commLine());
    const cv = line == null ? null : state.structure.verseAt(line);
    if (!cv) return;
    const title = chapterTitle(state.book, line);
    if (!window.MIKRA_ERECH) { erechNote('נתוני «ערך מקרא» אינם בחבילה.'); return; }
    const idx = erechBookIndex(title);
    if (!idx.book) { erechNote(''); return; }
    const cit = state.structure.citationAt(line);
    let pi = cit ? idx.book.pars.findIndex((p) => p.h.replace(/^פרשת\s+/, '') === cit.parasha) : -1;
    const key = `${title}|${pi}`;
    const body = $('#erech-body');
    if (pi < 0) { erechNote(''); return; }
    if (erechCache.key !== key) {
      body.textContent = '';
      body.append(buildErechParasha(idx.book, pi));
      erechCache.key = key;
    }
    const verseKey = `${cv.chapter}:${cv.verse}`;
    const hits = idx.verses.get(verseKey) || [];
    for (const n of body.querySelectorAll('.e-hit')) n.classList.remove('e-hit');
    let first = null;
    const open = new Set();
    for (const h of hits) {
      if (h.pi !== pi) continue;
      const node = body.querySelector(`.e-p[data-si="${h.si}"][data-k="${h.k}"]`);
      if (!node) continue;
      node.classList.add('e-hit');
      // המשכים (בלא מילת מפתח) שאחריה — מודגשים עמה
      let nx = node.nextElementSibling;
      while (nx && nx.classList.contains('e-cont')) { nx.classList.add('e-hit'); nx = nx.nextElementSibling; }
      open.add(h.si);
      if (!first) first = node;
    }
    for (const sec of body.querySelectorAll('.e-sec')) {
      const si = Number(sec.dataset.si);
      if (open.has(si)) sec.open = true;
    }
    $('#erech-ref').textContent = `${title} · ${idx.book.pars[pi].h} · ${S.toHebrewNumeral(cv.chapter)}, ${S.toHebrewNumeral(cv.verse)}`;
    if (first) {
      const box = $('#erech-body');
      const top = first.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - 60;
      box.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    }
  }

  function scheduleErech() {
    if (!state.prefs.erech.on) return;
    clearTimeout(erechTimer);
    erechTimer = setTimeout(refreshErech, 250);
  }

  function setErechOpen(on) {
    state.prefs.erech = Object.assign({}, state.prefs.erech, { on });
    Host.save('prefs', state.prefs);
    $('#erech').hidden = !on;
    const b = $('#btn-erech');
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'הסתר ערך מקרא' : 'הצג ערך מקרא';
    scheduleLayout();
    if (on) refreshErech();
  }

  /** לחיצה על ביאור בעל מילת מפתח — הכתוב עובר לפסוקו. */
  function onErechClick(ev) {
    const p = ev.target.closest && ev.target.closest('.e-p[data-v]');
    if (!p || document.getSelection().toString()) return;
    const [c, v] = p.dataset.v.split(':').map(Number);
    const title = chapterTitle(state.book, verseLineFrom(commLine()) || 0);
    const entry = INDEX.find((b) => b.title === title);
    if (entry) goToVerse(entry.id, c, v);
  }

  // ── חיפוש ב«ערך מקרא»: בכותרות (ספר · פרשה · חלק) ובתוכן הביאורים (הוראת הבעלים, 15.11) ──
  const erechSearch = { active: false, timer: null, flat: null };
  /** נרמול לחיפוש: בלי ניקוד וטעמים, גרשיים וגרש אחידים, רווחים מכווצים. */
  const erechNorm = (t) => String(t || '').replace(/[\u0591-\u05C7]/g, '').replace(/[״"“”]/g, '"').replace(/[׳'‘’]/g, "'")
    .replace(/[־–—-]/g, ' ').replace(/\s+/g, ' ').trim();

  /** כל היחידות הניתנות לחיפוש, פעם אחת: כותרות ופסקאות, עם מקומן. */
  function erechFlat() {
    if (erechSearch.flat) return erechSearch.flat;
    const out = [];
    const text = (p) => p.r.map(([t]) => t).join('');
    for (const book of (window.MIKRA_ERECH || { books: [] }).books) {
      out.push({ kind: 'h', text: book.h, book });
      book.pars.forEach((par, pi) => {
        out.push({ kind: 'h', text: par.h, book, pi });
        par.ps.forEach((p, k) => out.push({ kind: 'p', text: text(p), book, pi, si: -1, k, v: p.v }));
        par.secs.forEach((sec, si) => {
          out.push({ kind: 'h', text: sec.h, book, pi, si });
          sec.ps.forEach((p, k) => out.push({ kind: 'p', text: text(p), book, pi, si, k, v: p.v }));
        });
      });
    }
    for (const u of out) u.norm = erechNorm(u.text);
    erechSearch.flat = out;
    return out;
  }

  function erechSnippet(text, q) {
    const n = erechNorm(text);
    const at = n.indexOf(q);
    const from = Math.max(0, at - 40);
    const piece = (from > 0 ? '…' : '') + n.slice(from, at + q.length + 80) + (at + q.length + 80 < n.length ? '…' : '');
    const node = el('span', { class: 'e-snip' });
    const i = piece.indexOf(q);
    if (i < 0) { node.textContent = piece; return node; }
    node.append(piece.slice(0, i), el('mark', { class: 'find-hit', text: piece.slice(i, i + q.length) }), piece.slice(i + q.length));
    return node;
  }

  function runErechSearch() {
    const q = erechNorm($('#erech-q').value);
    const body = $('#erech-body');
    if (q.length < 2) {
      if (erechSearch.active) {
        erechSearch.active = false;
        erechCache.key = null;
        refreshErech();
      }
      return;
    }
    erechSearch.active = true;
    erechCache.key = null;
    body.textContent = '';
    const hits = erechFlat().filter((u) => u.norm.includes(q));
    const LIMIT = 200;
    body.append(el('p', { class: 'comm-note', text: hits.length ? `${hits.length} תוצאות${hits.length > LIMIT ? ` (מוצגות ${LIMIT} הראשונות)` : ''}` : 'לא נמצא.' }));
    const list = el('ul', { class: 'e-results' });
    for (const u of hits.slice(0, LIMIT)) {
      const par = u.pi != null ? u.book.pars[u.pi] : null;
      const sec = par && u.si != null && u.si >= 0 ? par.secs[u.si] : null;
      const place = [u.book.h, par && par.h, sec && sec.h].filter(Boolean).join(' · ');
      const b = el('button', { type: 'button', class: 'e-result' + (u.kind === 'h' ? ' e-result-h' : '') }, [
        el('span', { class: 'e-result-place', text: place }),
        u.kind === 'p' ? erechSnippet(u.text, q) : null,
      ]);
      b.addEventListener('click', () => openErechHit(u));
      list.append(el('li', {}, [b]));
    }
    body.append(list);
  }

  /** מעבר מתוצאה: אל הפסוק (או לראש הפרשה), והחלונית מציגה את הפרשה ומסמנת את הפסקה. */
  async function openErechHit(u) {
    const entry = INDEX.find((b) => b.title === u.book.h);
    if (!entry) return;
    let v = u.v;
    if (!v && u.pi != null) {
      const par = u.book.pars[u.pi];
      const all = [...par.ps, ...par.secs.flatMap((s) => s.ps)];
      const sec = u.si != null && u.si >= 0 ? par.secs[u.si].ps : [];
      const found = sec.find((p) => p.v) || all.find((p) => p.v);
      v = found && found.v;
    }
    erechSearch.active = false;
    $('#erech-q').value = '';
    erechCache.key = null;
    if (v) {
      const [c, vv] = v.split(':').map(Number);
      await goToVerse(entry.id, c, vv);
    } else {
      await goToVerse(entry.id, 1, 1);
    }
    refreshErech();
    if (u.pi == null) return;
    const body = $('#erech-body');
    let target = null;
    if (u.kind === 'p') target = body.querySelector(`.e-p[data-si="${u.si}"][data-k="${u.k}"]`);
    else if (u.si != null) target = body.querySelector(`.e-sec[data-si="${u.si}"]`);
    if (!target) return;
    const sec = target.closest('.e-sec');
    if (sec) sec.open = true;
    const wrap = target.closest('.e-par-body');
    if (wrap && wrap.hidden) wrap.previousElementSibling.querySelector('.e-chev').click();
    const top = target.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 40;
    body.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    target.classList.add('flash');
    setTimeout(() => target.classList.remove('flash'), 1600);
  }

  function buildErechPane() {
    const pane = el('aside', { id: 'erech', class: 'erech', 'aria-label': 'ערך מקרא', hidden: !state.prefs.erech.on }, [
      el('div', { class: 'comm-head' }, [
        el('strong', { text: 'ערך מקרא' }),
        el('span', { id: 'erech-ref', class: 'comm-ref' }),
        paneCollapseBtn(erechCollapseAll),
        el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: () => setErechOpen(false) }),
      ]),
      el('div', { class: 'e-search' }, [
        el('input', {
          id: 'erech-q', type: 'search', placeholder: 'חיפוש בכותרות ובביאורים', 'aria-label': 'חיפוש בערך מקרא', autocomplete: 'off',
          oninput: () => { clearTimeout(erechSearch.timer); erechSearch.timer = setTimeout(runErechSearch, 200); },
          onkeydown: (e) => { if (e.key === 'Escape' && e.target.value) { e.stopPropagation(); e.target.value = ''; runErechSearch(); } },
        }),
      ]),
      el('div', { id: 'erech-body', class: 'erech-body' }),
    ]);
    pane.addEventListener('click', onErechClick);
    return pane;
  }

  async function openInOtzaria() {
    const s = state.structure;
    const line = verseLineFrom(state.currentLine == null ? 0 : state.currentLine);
    const cv = line == null ? null : s.verseAt(line);
    if (!cv) return;
    // ספר כפול: הספר שבמסד — החלק (שמואל א או ב) שהמקום בו
    const ok = await Host.openRef(chapterTitle(state.book, line), `${S.toHebrewNumeral(cv.chapter)}:${S.toHebrewNumeral(cv.verse)}`);
    if (!ok) { toast('לא הצלחתי לפתוח את המקום באוצריא'); return; }
    // אם מתג המפרשים דלוק — המפרשים הנבחרים נפתחים גם בקורא של אוצריא
    if (state.prefs.comm.on) {
      const targets = await commTargets(chapterTitle(state.book, line));
      const picked = targets ? CM.selected(CM.candidates(targets), commSection(), state.prefs.comm.sel[commSection()]) : [];
      if (picked.length) await Host.activateCommentators(picked, CM.labelOf);
    }
  }

  function normalizeParashaName(value) {
    return String(value || '').replace(/^\s*פרשת\s+/, '')
      .replace(/[־–—-]/g, ' ').replace(/[\s.,:׳״'"()]/g, '').toLowerCase();
  }

  function parashaFromCalendar(events, structure) {
    const names = [
      ...structure.parashot.map((p) => ({ name: p.parasha, line: p.line })),
      ...structure.combinedParashot.map((p) => ({ name: p.parasha, line: p.line })),
    ].sort((a, b) => normalizeParashaName(b.name).length - normalizeParashaName(a.name).length);
    const fields = ['title', 'heTitle', 'text', 'name', 'description'];
    const eventText = (Array.isArray(events) ? events : []).flatMap((event) =>
      fields.map((field) => event && event[field]).filter((value) => typeof value === 'string'))
      .map(normalizeParashaName).filter(Boolean);
    return names.find((candidate) => {
      const key = normalizeParashaName(candidate.name);
      return key && eventText.some((text) => text.includes(key));
    }) || null;
  }

  async function openWeeklyParasha() {
    const torah = VIEW_INDEX.find((view) => view.title === 'תורה') || VIEW_INDEX[0];
    await openBook(torah.id, null);
    if (!state.structure) return;
    const events = await Host.weeklyEvents();
    const target = parashaFromCalendar(events, state.structure);
    if (target) {
      goTo(target.line);
      return;
    }
    toast('לוח אוצריא לא החזיר פרשה לשבת הקרובה; נפתח תחילת בראשית.');
  }

  // ── האתחול ────────────────────────────────────────────────────

  async function boot(payload) {
    applyTheme(payload && payload.theme);
    if (Host.inOtzaria && !(payload && payload.theme)) applyTheme(await Host.getTheme());
    const saved = await Host.load('prefs');
    if (saved && typeof saved === 'object') {
      for (const key of Object.keys(DEFAULT_PREFS)) {
        if (typeof saved[key] === typeof DEFAULT_PREFS[key]) state.prefs[key] = saved[key];
      }
      // עד 0.1.7 — citation: 'none' היה «בלי ציון»
      if (saved.citation === 'none' && saved.copyCite === undefined) state.prefs.copyCite = false;
    }
    state.otzariaHolyName = await readOtzariaHolyName();
    buildShell(payload);
    const position = await Host.load('position');
    if (state.prefs.startup === 'parasha') {
      await openWeeklyParasha();
    } else {
      const useLast = state.prefs.startup !== 'beginning';
      const bookId = useLast && position && viewOf(position.bookId) ? position.bookId : VIEW_INDEX[0].id;
      const line = useLast && position && position.bookId === bookId ? position.line : null;
      await openBook(bookId, line);
    }
    $('#content').focus({ preventScroll: true });
  }

  Host.start(
    (payload) => {
      boot(payload).catch(() => {
        const app = $('#app');
        app.textContent = '';
        app.append(el('div', { class: 'status error', text: 'אירעה שגיאה בפתיחת התוסף.' }));
      });
    },
    applyTheme,
  );
})();
