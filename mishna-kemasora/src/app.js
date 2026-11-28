/**
 * «משנה כמסורה» — ההצגה: האילן (סדר ← מסכת ← פרק ← משנה), הדף, חלונית המפרשים משמאל
 * וחלונית «ערך משנה» מימין. המבנה והעיצוב כב«מקרא כמסורה».
 * כל פנייה לסביבה עוברת דרך MikraHost (host.js). הנוסח בא כמות שהוא מן הקבצים שב-data/books.
 */
(function () {
  'use strict';

  const VERSION = '0.1.8';
  const CM = window.MishnaCommentary;
  const Host = window.MikraHost;
  const SEDARIM = window.MISHNA_INDEX || [];
  const BOOKS = SEDARIM.flatMap((s) => s.books.map((b) => Object.assign({ seder: s.title }, b)));
  const ERECH = (window.MISHNA_ERECH && window.MISHNA_ERECH.masechtot) || {};

  const $ = (sel) => document.querySelector(sel);
  const el = (tag, attrs, children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of [].concat(children || [])) if (c != null) node.append(c);
    return node;
  };

  // ── מספרים עבריים ─────────────────────────────────────────────
  const HEB = { 'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9, 'י': 10, 'כ': 20, 'ך': 20, 'ל': 30, 'מ': 40, 'ם': 40, 'נ': 50, 'ן': 50, 'ס': 60, 'ע': 70, 'פ': 80, 'ף': 80, 'צ': 90, 'ץ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400 };
  const gem = (s) => [...String(s)].reduce((a, c) => a + (HEB[c] || 0), 0);
  function numeral(n) {
    if (n === 15) return 'טו';
    if (n === 16) return 'טז';
    let out = '';
    for (const [v, c] of [[400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'], [60, 'ס'], [50, 'נ'], [40, 'מ'], [30, 'ל'], [20, 'כ'], [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א']]) {
      while (n >= v) { out += c; n -= v; }
    }
    return out;
  }

  const DEFAULT_PREFS = { startup: 'last', nav: true, erech: { on: false }, comm: { on: false, sel: null }, font: {} };
  const state = {
    prefs: JSON.parse(JSON.stringify(DEFAULT_PREFS)),
    entry: null, // רשומת המסכת מן האינדקס
    book: null, // נתוני המסכת (נוסח)
    place: null, // { c, m } — המשנה בשורה העליונה הנראית
    pick: null, // { c, m } — משנה שהלומד הקיש עליה
    els: [], // [{ c, m, node }]
    themeTypography: null,
  };

  // ── ערכת הנושא ───────────────────────────────────────────────
  const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
  function applyTheme(theme) {
    if (!theme) return;
    const root = document.documentElement;
    try {
      const cs = theme.colorScheme;
      if (cs && typeof cs === 'object') {
        for (const [key, value] of Object.entries(cs)) {
          if (typeof value === 'string' && value) root.style.setProperty('--color-' + kebab(key), value);
        }
      }
    } catch (e) { /* צבע פגום אינו מפיל את הדף */ }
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
  }

  /** גופן הכתוב וגודלו: הבחירה שב«תצוגה» גוברת; בלעדיה — של אוצריא (typography). */
  function applyReadingFont() {
    const root = document.documentElement;
    const t = state.themeTypography || {};
    const f = state.prefs.font || {};
    const chain = [f.family, t.fontFamily].filter(Boolean).map((n) => `'${n}'`);
    if (chain.length) root.style.setProperty('--font-main', `${chain.join(', ')}, 'FrankRuhlCLM', 'David', serif`);
    const size = Number(f.size) > 0 ? Number(f.size) : Number(t.fontSize);
    if (size > 0) root.style.setProperty('--reading-size', `${size}px`);
  }

  // גופני אוצריא המובנים (כבהגדרותיה), וגופני מערכת עם ניקוד שאולי מותקנים — כב«מקרא כמסורה»
  const OTZARIA_FONTS = [['TaameyDavidCLM', 'דוד'], ['FrankRuhlCLM', 'פרנק-רוהל'], ['TaameyAshkenaz', 'טעמי אשכנז'],
    ['KeterYG', 'כתר'], ['Shofar', 'שופר'], ['NotoSerifHebrew', 'נוטו'], ['Tinos', 'טינוס'], ['NotoRashiHebrew', 'רש"י']];
  const SYSTEM_FONTS = ['Taamey Frank CLM', 'Frank Ruehl CLM', 'David CLM', 'SBL Hebrew', 'Ezra SIL', 'David', 'Narkisim', 'Times New Roman'];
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
  function fontChoices() {
    const builtIn = OTZARIA_FONTS.filter(([v]) => Host.inOtzaria || fontAvailable(v));
    return [...builtIn, ...SYSTEM_FONTS.filter(fontAvailable).map((v) => [v, v])];
  }

  // גופן הגליון: דרוגולין הארוז (Culmus, GPL v2 — CREDITS.txt), מן הבתים שב-data/font-drugulin.js
  const DRUGULIN = window.MIKRA_FONT_DRUGULIN;
  if (window.FontFace && document.fonts && DRUGULIN && DRUGULIN.base64) {
    try {
      const bin = atob(DRUGULIN.base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      document.fonts.add(new FontFace(DRUGULIN.family, bytes.buffer, { weight: '100 900' }));
    } catch (e) { console.warn('המשנה המסורה: גופן הגליון לא נטען', e); }
  }

  // ── סמלים (Fluent UI System Icons, MIT — CREDITS.txt) ─────────
  const svgIcon = (inner, viewBox) =>
    `<svg class="icon" viewBox="${viewBox || '0 0 24 24'}" fill="currentColor" aria-hidden="true" focusable="false">${inner}</svg>`;
  const CHEVRON = svgIcon('<path d="M4.224 8.448Q4.416 8.256 4.728 8.256Q5.04 8.256 5.28 8.448L12 15.168L18.72 8.448Q19.008 8.16 19.44 8.256Q19.872 8.352 19.992 8.784Q20.112 9.216 19.776 9.552L12.528 16.8Q12.288 16.992 12 16.992Q11.712 16.992 11.472 16.8L4.224 9.552Q3.984 9.312 3.984 9Q3.984 8.688 4.224 8.448Z"/>');
  const COLLAPSE_ALL = svgIcon('<path d="M2.016 4.752Q2.016 4.416 2.232 4.2Q2.448 3.984 2.736 3.984L21.264 3.984Q21.552 3.984 21.768 4.2Q21.984 4.416 21.984 4.728Q21.984 5.04 21.768 5.28Q21.552 5.52 21.264 5.52L2.736 5.52Q2.448 5.52 2.232 5.28Q2.016 5.04 2.016 4.752Z M12 8.736Q12 8.448 12.216 8.232Q12.432 8.016 12.768 8.016L21.264 8.016Q21.552 8.016 21.768 8.232Q21.984 8.448 21.984 8.76Q21.984 9.072 21.768 9.288Q21.552 9.504 21.264 9.504L12.768 9.504Q12.432 9.504 12.216 9.288Q12 9.072 12 8.736Z M7.296 8.208Q7.056 8.016 6.744 8.016Q6.432 8.016 6.24 8.208L3.216 11.232Q2.88 11.52 3 11.952Q3.12 12.384 3.552 12.504Q3.984 12.624 4.272 12.288L6 10.56L6 19.248Q6 19.584 6.216 19.8Q6.432 20.016 6.744 20.016Q7.056 20.016 7.272 19.8Q7.488 19.584 7.488 19.248L7.488 10.56L9.216 12.288Q9.504 12.624 9.936 12.504Q10.368 12.384 10.488 11.952Q10.608 11.52 10.272 11.232L7.296 8.208Z"/>');
  const NAV_ICON = {
    closed: '<path transform="matrix(-1 0 0 1 24 0)" d="M3.744 4.992Q3.456 4.992 3.24 5.208Q3.024 5.424 3.024 5.736Q3.024 6.048 3.24 6.264Q3.456 6.48 3.744 6.48L20.256 6.48Q20.544 6.48 20.784 6.264Q21.024 6.048 21.024 5.736Q21.024 5.424 20.784 5.208Q20.544 4.992 20.256 4.992L3.744 4.992Z M8.736 8.976Q8.448 8.976 8.232 9.216Q8.016 9.456 8.016 9.768Q8.016 10.08 8.232 10.296Q8.448 10.512 8.736 10.512L20.256 10.512Q20.544 10.512 20.784 10.296Q21.024 10.08 21.024 9.768Q21.024 9.456 20.784 9.216Q20.544 8.976 20.256 8.976L8.736 8.976Z M8.016 13.728Q8.016 13.44 8.232 13.224Q8.448 13.008 8.736 13.008L20.256 13.008Q20.544 13.008 20.784 13.224Q21.024 13.44 21.024 13.752Q21.024 14.064 20.784 14.28Q20.544 14.496 20.256 14.496L8.736 14.496Q8.448 14.496 8.232 14.28Q8.016 14.064 8.016 13.728Z M3.744 16.992Q3.456 16.992 3.24 17.208Q3.024 17.424 3.024 17.736Q3.024 18.048 3.24 18.264Q3.456 18.48 3.744 18.48L20.256 18.48Q20.544 18.48 20.784 18.264Q21.024 18.048 21.024 17.736Q21.024 17.424 20.784 17.208Q20.544 16.992 20.256 16.992L3.744 16.992Z M3.216 11.04Q2.88 10.704 3 10.296Q3.12 9.888 3.552 9.768Q3.984 9.648 4.272 9.984L5.76 11.472Q6 11.712 6 12Q6 12.288 5.76 12.528L4.272 14.016Q4.08 14.256 3.768 14.232Q3.456 14.208 3.24 13.992Q3.024 13.776 3.024 13.488Q3.024 13.2 3.216 12.96L4.176 12L3.216 11.04Z"/>',
    open: '<path d="M3.024 6Q3.024 5.568 3.312 5.28Q3.6 4.992 3.984 4.992L20.016 4.992Q20.4 4.992 20.688 5.28Q20.976 5.568 21 6Q21.024 6.432 20.712 6.72Q20.4 7.008 20.016 7.008L3.984 7.008Q3.6 7.008 3.312 6.72Q3.024 6.432 3.024 6Z M8.016 9.984Q8.016 9.6 8.304 9.288Q8.592 8.976 9.024 8.976L20.016 8.976Q20.592 8.976 20.88 9.48Q21.168 9.984 20.88 10.488Q20.592 10.992 20.016 10.992L9.024 10.992Q8.592 10.992 8.304 10.704Q8.016 10.416 8.016 9.984Z M8.016 14.016Q8.016 13.584 8.304 13.296Q8.592 13.008 9.024 13.008L20.016 13.008Q20.4 13.008 20.688 13.296Q20.976 13.584 21 13.992Q21.024 14.4 20.712 14.688Q20.4 14.976 20.016 14.976L9.024 14.976Q8.592 14.976 8.304 14.688Q8.016 14.4 8.016 14.016Z M20.016 19.008L3.984 19.008Q3.6 19.008 3.288 18.72Q2.976 18.432 2.976 18Q2.976 17.568 3.288 17.28Q3.6 16.992 3.984 16.992L20.016 16.992Q20.4 16.992 20.688 17.28Q20.976 17.568 21 18Q21.024 18.432 20.712 18.72Q20.4 19.008 20.016 19.008Z M3.312 11.184Q3.024 10.896 3.024 10.488Q3.024 10.08 3.312 9.792Q3.6 9.504 4.008 9.504Q4.416 9.504 4.704 9.792L6.192 11.28Q6.48 11.568 6.48 12Q6.48 12.432 6.192 12.72L4.704 14.208Q4.416 14.496 4.008 14.496Q3.6 14.496 3.312 14.208Q3.024 13.92 3.024 13.512Q3.024 13.104 3.312 12.816L4.08 12L3.312 11.184Z"/>',
  };
  const BOOK_ICON = svgIcon('<path d="M7.4 27.9V13Q7.4 11.4 9 11.4C13 11.6 16.9 13 20 16.3C23.1 13 27 11.6 31 11.4Q32.6 11.4 32.6 13V27.9Z"/><path d="M20 16.3V27.9" fill="none" stroke="var(--color-surface-container-high)" stroke-width="1.6"/>', '6 6 28 28');
  const ABOUT_ICON = svgIcon('<path d="M8.736 11.52Q8.448 11.52 8.232 11.736Q8.016 11.952 8.016 12.264Q8.016 12.576 8.232 12.792Q8.448 13.008 8.736 13.008L15.264 13.008Q15.552 13.008 15.768 12.792Q15.984 12.576 15.984 12.264Q15.984 11.952 15.768 11.736Q15.552 11.52 15.264 11.52L8.736 11.52Z M8.736 14.256Q8.448 14.256 8.232 14.472Q8.016 14.688 8.016 15Q8.016 15.312 8.232 15.528Q8.448 15.744 8.736 15.744L15.264 15.744Q15.552 15.744 15.768 15.528Q15.984 15.312 15.984 15Q15.984 14.688 15.768 14.472Q15.552 14.256 15.264 14.256L8.736 14.256Z M13.584 2.592L19.392 8.4Q20.016 8.976 20.016 9.84L20.016 20.016Q20.016 20.832 19.416 21.408Q18.816 21.984 18 21.984L6 21.984Q5.184 21.984 4.584 21.408Q3.984 20.832 3.984 20.016L3.984 3.984Q3.984 3.168 4.584 2.592Q5.184 2.016 6 2.016L12.336 2.016Q12.672 2.016 12.96 2.16L13.296 2.352L13.584 2.592Z"/>');
  const commIcon = svgIcon('<path d="M4 5.5Q4 4 5.5 4L10 4Q11 4 11 5L11 19Q11 20 10 20L5.5 20Q4 20 4 18.5Z M13 5Q13 4 14 4L18.5 4Q20 4 20 5.5L20 18.5Q20 20 18.5 20L14 20Q13 20 13 19Z"/>');
  const erechIcon = svgIcon('<path d="M6 3Q4 3 4 5L4 19Q4 21 6 21L19 21L19 19L6 19L6 17L19 17L19 3Z M8 6L16 6L16 8L8 8Z M8 10L14 10L14 12L8 12Z"/>');

  function toast(message) {
    const t = $('#toast');
    t.textContent = message;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => { t.hidden = true; }, 3000);
  }

  async function setPref(key, value) {
    state.prefs[key] = value;
    Host.save('prefs', state.prefs);
  }

  // ── טעינת מסכת והצגתה ─────────────────────────────────────────
  function loadBookScript(entry) {
    return new Promise((resolve, reject) => {
      const have = window.MISHNA_BOOKS && window.MISHNA_BOOKS[entry.id];
      if (have) { resolve(have); return; }
      const s = document.createElement('script');
      s.src = entry.file;
      s.onload = () => (window.MISHNA_BOOKS && window.MISHNA_BOOKS[entry.id] ? resolve(window.MISHNA_BOOKS[entry.id]) : reject(new Error('נתוני המסכת חסרים')));
      s.onerror = () => reject(new Error('טעינת המסכת נכשלה'));
      document.head.append(s);
    });
  }

  const mishnaNode = (c, m) => (state.els.find((x) => x.c === c && x.m === m) || {}).node || null;

  /** כל הכתוב בסוגריים עגולים בגוף המשנה (מראי מקומות, ציונים, מספור המשניות) — בכתב מוקטן (הבעלים, 16.11). */
  function shrinkParens(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let depth = 0;
    for (const node of nodes) {
      const text = node.nodeValue;
      const pieces = [];
      let cur = '';
      let curIn = depth > 0;
      for (const ch of text) {
        const opens = ch === '(';
        const closes = ch === ')';
        const inside = opens ? true : (depth > 0 || closes);
        if (inside !== curIn && cur) { pieces.push([cur, curIn]); cur = ''; }
        curIn = inside;
        cur += ch;
        if (opens) depth++;
        else if (closes && depth > 0) depth--;
      }
      if (cur) pieces.push([cur, curIn]);
      if (!pieces.some(([, i]) => i)) continue;
      const frag = document.createDocumentFragment();
      for (const [t, i] of pieces) frag.append(i ? el('span', { class: 'm-paren', text: t }) : document.createTextNode(t));
      node.replaceWith(frag);
    }
  }

  function renderBook() {
    const page = $('#page');
    page.textContent = '';
    state.els = [];
    const book = state.book;
    page.append(el('h1', { class: 'book-title', text: book.title }));
    for (const ch of book.chapters) {
      page.append(el('h2', { class: 'ch-head', id: 'ch-' + ch.n, 'data-c': ch.n, text: 'פרק ' + numeral(ch.n) }));
      for (const ms of ch.ms) {
        const node = el('div', { class: 'm', id: `m-${ch.n}-${ms.m}`, 'data-c': ch.n, 'data-m': ms.m, 'data-line': ms.line });
        node.innerHTML = CM.sanitize(ms.h);
        shrinkParens(node);
        page.append(node);
        state.els.push({ c: ch.n, m: ms.m, line: ms.line, node });
      }
    }
  }

  async function openBook(bookId, at) {
    const entry = BOOKS.find((b) => b.id === bookId) || BOOKS[0];
    $('#page').textContent = '';
    $('#page').append(el('p', { class: 'status', text: 'טוען…' }));
    try {
      state.book = await loadBookScript(entry);
    } catch (e) {
      $('#page').textContent = '';
      $('#page').append(el('p', { class: 'status error', text: 'לא הצלחתי לטעון את המסכת.' }));
      return;
    }
    state.entry = entry;
    state.pick = null;
    state.place = null;
    erechCache.key = null;
    renderBook();
    const c = at && at.c ? at.c : 1;
    const m = at && at.m ? at.m : 1;
    goTo(c, at && at.m === 0 ? 0 : m);
    renderNav();
    updateCurrent();
  }

  function goTo(c, m) {
    const node = m ? mishnaNode(c, m) : $('#ch-' + c);
    const content = $('#content');
    if (!node) return;
    content.scrollTop = node.offsetTop - content.offsetTop - (m ? 8 : 4);
  }

  // ── המקום הנוכחי ──────────────────────────────────────────────
  let updTimer = null;
  function currentPlace() {
    const content = $('#content');
    const box = content.getBoundingClientRect();
    if (state.pick) {
      const node = mishnaNode(state.pick.c, state.pick.m);
      const r = node && node.getBoundingClientRect();
      if (r && r.bottom > box.top + 8 && r.top < box.bottom - 24) return state.pick;
      state.pick = null;
    }
    // המשנה הראשונה שראשה נראה; ואם אין — האחרונה שלפניה
    let best = null;
    for (const x of state.els) {
      const r = x.node.getBoundingClientRect();
      if (r.top >= box.top - 1) { best = x; break; }
      best = x;
    }
    return best ? { c: best.c, m: best.m } : null;
  }

  function updateCurrent() {
    if (!state.book) return;
    const p = currentPlace();
    if (!p) return;
    const changed = !state.place || state.place.c !== p.c || state.place.m !== p.m;
    state.place = p;
    $('#subtitle').textContent = `${state.entry.seder} · ${state.entry.name} ${numeral(p.c)}, ${numeral(p.m)}`;
    if (changed) {
      highlightNav();
      Host.save('position', { bookId: state.entry.id, c: p.c, m: p.m });
      scheduleComm();
      scheduleErech();
    }
  }

  function scheduleUpdate() {
    clearTimeout(updTimer);
    updTimer = setTimeout(updateCurrent, 60);
  }

  function lineOfNode(node) {
    const e = node && (node.nodeType === 1 ? node : node.parentElement);
    const m = e && e.closest && e.closest('.m');
    return m ? { c: Number(m.dataset.c), m: Number(m.dataset.m) } : null;
  }

  /** הקשה או סמן בתוך המשנה: המפרשים ו«ערך משנה» עוברים אליה. */
  function pickFromSelection() {
    if (!state.prefs.comm.on && !state.prefs.erech.on) return;
    const sel = document.getSelection();
    if (!sel || !sel.anchorNode || !$('#content').contains(sel.anchorNode)) return;
    const p = lineOfNode(sel.anchorNode);
    if (!p || (state.pick && state.pick.c === p.c && state.pick.m === p.m)) return;
    state.pick = p;
    state.place = p;
    $('#subtitle').textContent = `${state.entry.seder} · ${state.entry.name} ${numeral(p.c)}, ${numeral(p.m)}`;
    highlightNav();
    scheduleComm();
    scheduleErech();
  }

  // ── האילן: סדר ← מסכת ← פרק ← משנה ────────────────────────────
  const navOpen = new Map();
  const navKeys = new Set();

  function navNode(key, dflt, row, children) {
    navKeys.add(key);
    let open = navOpen.has(key) ? navOpen.get(key) : dflt;
    const body = el('div', { class: 'nav-children', hidden: !open });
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
    const toggle = (force) => {
      open = typeof force === 'boolean' ? force : !open;
      navOpen.set(key, open);
      sync();
    };
    chev.addEventListener('click', () => toggle());
    sync();
    return el('div', { class: 'nav-node' }, [el('div', { class: 'nav-row' }, [chev, row(toggle)]), body]);
  }

  function navLeaf(button) {
    return el('div', { class: 'nav-row' }, [el('span', { class: 'nav-chev nav-leaf', 'aria-hidden': 'true' }), button]);
  }

  function chapterNodes(entry) {
    const cur = state.place;
    return entry.chapters.map((ch) => { const node = navNode(`ch:${entry.id}:${ch.n}`, !!cur && cur.c === ch.n,
      (toggle) => el('button', { class: 'nav-chapter', type: 'button', 'data-c': ch.n, text: 'פרק ' + numeral(ch.n), onclick: () => { goTo(ch.n, 0); toggle(true); } }),
      () => {
        const grid = el('div', { class: 'nav-chapters' });
        for (let m = 1; m <= ch.count; m++) {
          grid.append(el('button', {
            type: 'button', 'data-c': ch.n, 'data-m': m, title: `${entry.name} ${numeral(ch.n)}, ${numeral(m)}`,
            text: numeral(m), onclick: () => { state.pick = null; goTo(ch.n, m); updateCurrent(); },
          }));
        }
        return [grid];
      }); node.classList.add('nav-ch'); return node; });
  }

  function renderNav() {
    const nav = $('#nav');
    nav.textContent = '';
    for (const seder of SEDARIM) {
      const here = state.entry && state.entry.seder === seder.title;
      nav.append(navNode('seder:' + seder.title, !!here,
        (toggle) => el('button', { class: 'nav-section', type: 'button', text: seder.title, onclick: () => toggle() }),
        () => seder.books.map((b) => {
          const entry = BOOKS.find((x) => x.id === b.id);
          if (state.entry && state.entry.id === b.id) {
            return navNode('book:' + b.id, true,
              (toggle) => el('button', { class: 'nav-book current', type: 'button', text: b.name, onclick: () => toggle() }),
              () => chapterNodes(entry));
          }
          return navLeaf(el('button', { class: 'nav-book', type: 'button', text: b.name, onclick: () => openBook(b.id, { c: 1, m: 1 }) }));
        })));
    }
    highlightNav();
  }

  function collapseAll() {
    for (const key of navKeys) navOpen.set(key, false);
    renderNav();
  }

  function highlightNav() {
    const nav = $('#nav');
    if (!nav || nav.hidden || !state.place) return;
    const { c, m } = state.place;
    for (const b of nav.querySelectorAll('[aria-current]')) b.removeAttribute('aria-current');
    const btn = nav.querySelector(`button[data-c="${c}"][data-m="${m}"]`);
    const chap = nav.querySelector(`button.nav-chapter[data-c="${c}"]`);
    for (const b of [btn, chap]) {
      if (!b) continue;
      b.setAttribute('aria-current', 'true');
    }
    if (btn && btn.offsetParent) btn.scrollIntoView({ block: 'nearest' });
  }

  // ── איתור מקום: «ברכות ב ג» · «שבת י, ד» ──────────────────────
  function parsePlace(query) {
    const q = String(query || '').replace(/[,:.׳'"״]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) return null;
    const names = BOOKS.map((b) => b.name).sort((a, b) => b.length - a.length);
    const name = names.find((n) => q === n || q.startsWith(n + ' '));
    if (!name) return null;
    const rest = q.slice(name.length).trim().split(' ').filter(Boolean);
    const toNum = (t) => (/^\d+$/.test(t) ? Number(t) : gem(t));
    return { entry: BOOKS.find((b) => b.name === name), c: rest[0] ? toNum(rest[0]) : 1, m: rest[1] ? toNum(rest[1]) : 1 };
  }

  async function runPlace() {
    const place = parsePlace($('#place-q').value);
    if (!place) { toast('לא הבנתי את המקום. למשל: «ברכות ב ג»'); return; }
    const ch = place.entry.chapters.find((c) => c.n === place.c);
    if (!ch) { toast('אין פרק כזה במסכת'); return; }
    const m = Math.min(Math.max(place.m, 1), ch.count);
    if (!state.entry || state.entry.id !== place.entry.id) await openBook(place.entry.id, { c: place.c, m });
    else { state.pick = null; goTo(place.c, m); updateCurrent(); }
    showSideTab('nav');
  }

  function buildPlacePanel() {
    return el('div', { id: 'place', class: 'find', role: 'tabpanel', hidden: true }, [
      el('div', { class: 'find-form' }, [
        el('input', { id: 'place-q', class: 'input', type: 'search', placeholder: 'מסכת, פרק ומשנה — למשל: ברכות ב ג', 'aria-label': 'איתור מקום', autocomplete: 'off',
          onkeydown: (e) => { if (e.key === 'Enter') runPlace(); } }),
        el('button', { class: 'btn-primary', type: 'button', text: 'עבור', onclick: runPlace }),
      ]),
    ]);
  }

  // ── חיפוש: מילים במסכת הפתוחה או בכל המשנה (כב«מקרא כמסורה») ─────────
  const plainText = (html) => String(html || '').replace(/<[^>]*>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  const normText = (t) => plainText(t).replace(/[֑-ׇ]/g, '').replace(/[״"“”]/g, '"').replace(/[׳'‘’]/g, "'")
    .replace(/[־–—-]/g, ' ').replace(/[(){}\[\],.:;!?]/g, ' ').replace(/\s+/g, ' ').trim();
  /** «א ב ... ג» — חלקים; כל חלק מילים שלמות ברצף, והחלקים לפי הסדר. */
  const quoteParts = (q) => String(q || '').split('...').map(normText).filter(Boolean);
  function containsParts(norm, parts) {
    const hay = ' ' + norm + ' ';
    let at = 0;
    for (const p of parts) {
      const i = hay.indexOf(' ' + p + ' ', at);
      if (i < 0) return false;
      at = i + p.length + 1;
    }
    return true;
  }
  function markedText(text, parts) {
    const node = document.createDocumentFragment();
    let rest = text;
    for (const p of parts) {
      const i = rest.indexOf(p);
      if (i < 0) continue;
      node.append(rest.slice(0, i), el('mark', { class: 'find-hit', text: p }));
      rest = rest.slice(i + p.length);
    }
    node.append(rest);
    return node;
  }

  let searchSeq = 0;
  async function runSearch() {
    const results = $('#search-results');
    results.textContent = '';
    const parts = quoteParts($('#search-q').value);
    if (!parts.length) return;
    const seq = ++searchSeq;
    const all = $('#search-all').checked;
    const entries = all ? BOOKS : BOOKS.filter((b) => state.entry && b.id === state.entry.id);
    if (all) results.append(el('p', { class: 'small', text: 'טוען את המסכתות…' }));
    const loaded = new Map();
    await Promise.all(entries.map((b) => loadBookScript(b).then((d) => loaded.set(b.id, d), () => null)));
    if (seq !== searchSeq) return;
    results.textContent = '';
    let total = 0;
    const list = el('ul', { class: 'find-list' });
    for (const entry of entries) {
      const data = loaded.get(entry.id);
      if (!data) continue;
      const found = [];
      for (const ch of data.chapters) {
        for (const ms of ch.ms) {
          const norm = normText(ms.h);
          if (containsParts(norm, parts)) found.push({ c: ch.n, m: ms.m, norm });
        }
      }
      if (!found.length) continue;
      if (all) list.append(el('li', { class: 'find-book', text: `${entry.name} (${found.length})` }));
      for (const f of found) {
        total++;
        if (total > 400) continue;
        list.append(el('li', {}, [el('button', { onclick: async () => {
          state.pick = null;
          if (!state.entry || state.entry.id !== entry.id) await openBook(entry.id, { c: f.c, m: f.m });
          else { goTo(f.c, f.m); updateCurrent(); }
        } }, [
          el('span', { class: 'find-ref', text: `${all ? entry.name + ' ' : ''}${numeral(f.c)}, ${numeral(f.m)}` }),
          el('span', { class: 'find-text' }, [markedText(f.norm, parts)]),
        ])]));
      }
    }
    const where = all ? 'במשנה' : `ב${state.entry ? 'מסכת ' + state.entry.name : ''}`;
    const count = total === 1 ? 'במשנה אחת' : `ב־${total} משניות`;
    results.append(el('p', { class: 'small', text: total ? `נמצא ${count} ${where}` + (total > 400 ? ' (מוצגות 400 הראשונות)' : '') : `לא נמצא ${where}` }));
    results.append(list);
  }

  function buildSearchPanel() {
    return el('div', { id: 'search', class: 'find', role: 'tabpanel', 'aria-labelledby': 'tab-search', hidden: true }, [
      el('form', { class: 'find-form', onsubmit: (e) => { e.preventDefault(); runSearch(); } }, [
        el('label', { for: 'search-q', class: 'sr-only', text: 'חיפוש' }),
        el('input', { id: 'search-q', class: 'input', type: 'search', placeholder: 'מילים לחיפוש…', autocomplete: 'off' }),
        el('button', { class: 'btn-primary', type: 'submit', text: 'חפש' }),
      ]),
      el('label', { class: 'find-scope' }, [el('input', { id: 'search-all', type: 'checkbox' }), 'בכל המשנה']),
      el('p', { class: 'hint', text: 'בלי ניקוד וטעמים; מילים שלמות, לפי הסדר. «...» בין חלקים.' }),
      el('div', { id: 'search-results', 'aria-live': 'polite' }),
    ]);
  }

  const SIDE_TABS = [['nav', 'ניווט'], ['place', 'איתור'], ['search', 'חיפוש']];
  function showSideTab(tab) {
    for (const [id] of SIDE_TABS) {
      const on = id === tab;
      $('#tab-' + id).setAttribute('aria-selected', String(on));
      $('#' + id).hidden = !on;
    }
    $('#nav-collapse').hidden = tab !== 'nav';
    if (tab === 'nav') highlightNav();
    if (tab === 'place') $('#place-q').focus();
    else if (tab === 'search') $('#search-q').focus();
  }

  function setNavToggle(open) {
    const btn = $('#btn-nav');
    const label = open ? 'הסתר ניווט' : 'הצג ניווט';
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', label);
    btn.title = label;
    btn.firstChild.innerHTML = open ? NAV_ICON.open : NAV_ICON.closed;
  }

  function setSideOpen(open) {
    $('#side').hidden = !open;
    setNavToggle(open);
    setPref('nav', open);
  }

  // ── מפרשים לצד המשנה ──────────────────────────────────────────
  const commCache = { targets: new Map(), entries: new Map() };
  const commFolded = new Set(); // מפרשים מכווצים (לפי תווית)
  let commToken = 0;
  let commTimer = null;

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
    b.title = on ? 'הסתר מפרשים' : 'הצג מפרשים לצד המשנה';
    if (on) refreshComm();
  }

  function setCommSelection(labels) {
    state.prefs.comm = Object.assign({}, state.prefs.comm, { sel: labels });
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

  async function refreshComm() {
    const pane = $('#comm');
    if (!pane || pane.hidden || !state.book || !state.place) return;
    const token = ++commToken;
    const { c, m } = state.place;
    const ms = state.book.chapters.find((x) => x.n === c).ms.find((x) => x.m === m);
    const dbTitle = state.book.title;
    $('#comm-ref').textContent = `${state.entry.name} ${numeral(c)}, ${numeral(m)}`;
    const targets = Host.inOtzaria ? await commTargets(dbTitle) : null;
    if (token !== commToken) return;
    if (!targets) {
      $('#comm-bar').textContent = '';
      commNote(Host.inOtzaria ? 'לא הצלחתי לקרוא את המפרשים מאוצריא.' : 'המפרשים נקראים מאוצריא, ואינם זמינים מחוץ לה.');
      return;
    }
    const cands = CM.candidates(targets);
    const picked = CM.selected(cands, state.prefs.comm.sel);
    renderCommBar(cands, picked);
    if (!picked.length) { commNote('לא נבחר מפרש.'); return; }
    const titles = cands.filter((x) => picked.includes(x.label)).map((x) => x.title);
    const key = `${dbTitle}|${ms.line}|${titles.join(',')}`;
    let entries = commCache.entries.get(key);
    if (!entries) {
      const links = await Host.linksOf(dbTitle, ms.line, titles);
      if (token !== commToken) return;
      if (!links) { commNote('לא הצלחתי לקרוא את המפרשים מאוצריא.'); return; }
      links.sort((a, b) => titles.indexOf(a.targetTitle) - titles.indexOf(b.targetTitle) || a.targetLine - b.targetLine);
      const contents = await Host.linkContent(links);
      if (token !== commToken) return;
      entries = links.map((l, i) => ({ link: l, content: contents[i] }));
      if (commCache.entries.size > 200) commCache.entries.clear();
      commCache.entries.set(key, entries);
    }
    const body = $('#comm-body');
    body.textContent = '';
    for (const label of picked) {
      const mine = entries.filter((e) => CM.labelOf(e.link.targetTitle) === label && !(typeof e.content === 'string' && /^\s*שגיאה/.test(e.content)));
      // הכותרת מתכווצת כבאילן ובכותרות «ערך משנה»: עיגול עם חץ מימין לכותרת
      const chev = el('button', { class: 'nav-chev c-chev', type: 'button' });
      chev.innerHTML = CHEVRON;
      const h3 = el('h3', { text: CM.displayLabel(label) });
      const bodyBox = el('div', { class: 'comm-sec-body' });
      const sync = () => {
        const open = !commFolded.has(label);
        chev.setAttribute('aria-expanded', String(open));
        chev.setAttribute('aria-label', open ? 'צמצום' : 'הרחבה');
        chev.title = open ? 'צמצום' : 'הרחבה';
        bodyBox.hidden = !open;
      };
      const toggle = () => { if (commFolded.has(label)) commFolded.delete(label); else commFolded.add(label); sync(); };
      chev.addEventListener('click', toggle);
      h3.addEventListener('click', toggle);
      const sec = el('section', { class: 'comm-sec comm-frank' }, [el('div', { class: 'c-h3-row' }, [chev, h3]), bodyBox]);
      sync();
      if (!mine.length) bodyBox.append(el('p', { class: 'comm-note', text: 'אין על משנה זו.' }));
      for (const e of mine) {
        const text = el('div', { class: 'comm-text' });
        if (e.content == null) text.textContent = 'לא נטען.';
        else text.innerHTML = CM.sanitize(e.content);
        const open = el('button', {
          type: 'button', class: 'comm-open', title: 'פתח באוצריא לצד הקורא', 'aria-label': 'פתח באוצריא',
          text: '↗', onclick: async () => { if (!(await Host.openBesideAt(e.link.targetTitle, e.link.targetLine))) toast('לא הצלחתי לפתוח באוצריא'); },
        });
        bodyBox.append(el('div', { class: 'comm-entry' }, [text, open]));
      }
      body.append(sec);
    }
  }

  function renderCommBar(cands, picked) {
    const bar = $('#comm-bar');
    bar.textContent = '';
    for (const label of picked) {
      bar.append(el('button', {
        type: 'button', class: 'comm-chip', 'aria-pressed': 'true', title: 'הסרה',
        text: CM.displayLabel(label), onclick: () => setCommSelection(picked.filter((l) => l !== label)),
      }));
    }
    const rest = cands.filter((x) => !picked.includes(x.label));
    if (rest.length) {
      bar.append(el('select', { class: 'comm-add', 'aria-label': 'הוספת מפרש', onchange: (ev) => { if (ev.target.value) setCommSelection([...picked, ev.target.value]); } },
        [el('option', { value: '', text: '＋ מפרש' }), ...rest.map((x) => el('option', { value: x.label, text: CM.displayLabel(x.label) }))]));
    }
  }

  function buildCommPane() {
    return el('aside', { id: 'comm', class: 'comm', 'aria-label': 'מפרשים', hidden: !state.prefs.comm.on }, [
      el('div', { class: 'comm-head' }, [
        el('strong', { text: 'מפרשים' }),
        el('span', { id: 'comm-ref', class: 'comm-ref' }),
        el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: () => setCommOpen(false) }),
      ]),
      el('div', { id: 'comm-bar', class: 'comm-bar' }),
      el('div', { id: 'comm-body', class: 'comm-body' }),
    ]);
  }

  // ── ערך משנה: חלונית מימין (נתונים: data/erech.js, מקובץ «ערך משנה - ערוך לאוצריא») ──
  // לכל מסכת: פתיחה · פרקים (כותרת «פרק X – נושא») · קבוצות נושא · פסקאות. הפסקאות המעוגנות למשנה הנוכחית מודגשות,
  // והחלונית נגללת אליהן ופותחת את הפרק; בכל מעבר של המשנה היא עוברת עמה.
  const erechCache = { key: null, fold: new Map(), chap: null };
  let erechTimer = null;
  const erechSearch = { active: false, timer: null, flat: null };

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

  const runsText = (runs) => runs.map(([t]) => t).join('').trim();

  /** מוסיף דגל לטווחי תווים [[מ, עד), …] בטקסט המשורשר של הריצות; הנתונים אינם משתנים. */
  function flagRanges(runs, ranges, flag) {
    if (!ranges.length) return runs;
    const cuts = new Set();
    for (const [a, b] of ranges) { cuts.add(a); cuts.add(b); }
    const out = [];
    let pos = 0;
    for (const [t, f] of runs) {
      let from = 0;
      const pts = [...cuts].filter((x) => x > pos && x < pos + t.length).map((x) => x - pos).sort((x, y) => x - y);
      for (const cut of [...pts, t.length]) {
        const seg = t.slice(from, cut);
        if (seg) {
          const at = pos + from;
          const on = ranges.some(([a, b]) => at >= a && at < b);
          out.push([seg, on ? (f ? f + ' ' + flag : flag) : f]);
        }
        from = cut;
      }
      pos += t.length;
    }
    return out;
  }

  const MARK_RX = /(?<![א-ת])([א-ת]{1,3})(?:\s*[-־]\s*([א-ת]{1,3}))?\s+–\s/g;
  const isNumeral = (t) => !!t && numeral(gem(t)) === t;

  /**
   * איזון ההדגשות (הבעלים, 16.11): בפסקה שיש בה רשימת מספרים «א-ו – … ז-טז – …» — כל ציון מספר מודגש מעט (sb),
   * וגם הכותרת שלפניה («המסכת נחלקת לג' חלקים», בלי הנקודותיים) מודגשת. פסקה בלי רשימה: הדיבור המתחיל, עד המקף
   * המפריד «–», מודגש. שורה שהיא כולה «מספר – נושא»: המספר מודגש מעט. בפסקאות שהפיצול הפריד בין הכותרת לרשימה
   * (כותרת שאחריה יחידת מספר) — הכותרת מודגשת בלי הנקודותיים.
   */
  function emphasize(u, next) {
    const runs = u.r;
    if (u.c) return runs;
    const text = runs.map(([t]) => t).join('');
    const marks = [];
    let last = 0;
    for (const m of text.matchAll(MARK_RX)) {
      if (!isNumeral(m[1]) || (m[2] && !isNumeral(m[2]))) continue;
      const lo = gem(m[1]);
      const hi = m[2] ? gem(m[2]) : lo;
      if (lo > hi || lo < last) continue;
      last = hi;
      // «פרק א – …»: המילה «פרק» שלפני המספר נכללת בציון
      // «ה-ו, ח-ט – …»: מספרים מופרדים בפסיק לפני הציון — כולם בציון
      const lead = /(?:^|[\s(])((?:[א-ת]{1,3}(?:\s*[-־]\s*[א-ת]{1,3})?,\s*)+)$/.exec(text.slice(0, m.index));
      if (lead && lead[1].split(',').filter((x) => x.trim()).every((x) => x.trim().split(/\s*[-־]\s*/).every(isNumeral))) {
        marks.push([m.index - lead[1].length, m.index + m[1].length + (m[2] ? m[0].indexOf(m[2], m[1].length) - m[1].length + m[2].length : 0)]);
        continue;
      }
      const pre = /(?:פרק|פרקים)\s$/.exec(text.slice(0, m.index));
      marks.push([m.index - (pre ? pre[0].length : 0), m.index + m[1].length + (m[2] ? m[0].indexOf(m[2], m[1].length) - m[1].length + m[2].length : 0)]);
    }
    if (marks.length >= 2 || (marks.length === 1 && marks[0][0] === 0)) {
      const semi = flagRanges(runs, marks, 'sb');
      const head = text.slice(0, marks[0][0]).replace(/\s+$/, '');
      if (marks[0][0] > 0 && head.length <= 111 && /[:.]$/.test(head) && !/\.\s/.test(head.slice(0, -1))) {
        return flagRanges(semi, [[0, head.length - 1]], 'b'); // משפט אחד לפני הרשימה (בלי הנקודותיים או הנקודה)
      }
      if (marks[0][0] > 0 && head.endsWith(':')) {
        // כמה משפטים לפני הרשימה: מודגש המשפט האחרון, המציג אותה (בלי הנקודותיים)
        const cut = head.slice(0, -1).lastIndexOf('. ');
        const start = cut < 0 ? 0 : cut + 2;
        if (head.length - 1 - start <= 111) return flagRanges(semi, [[start, head.length - 1]], 'b');
      }
      const dash = text.indexOf(' – ');
      if (dash > 0 && dash <= 110 && dash < marks[0][0]) return flagRanges(semi, [[0, dash]], 'b'); // דיבור מתחיל לפני הרשימה
      return semi;
    }
    if (u.k === 't' && next && next.k === 'n' && /:\s*$/.test(text) && text.trim().length <= 111) {
      return flagRanges(runs, [[0, text.lastIndexOf(':')]], 'b');
    }
    const at = text.indexOf(' – ');
    if (at <= 0 || at > 110) return runs;
    return flagRanges(runs, [[0, at]], 'b');
  }

  function erechUnit(u, path, next) {
    const node = el('p', { class: 'e-p' + (u.k === 'n' ? ' e-num' : '') + (u.c ? ' e-cont' : '') + (u.a && u.a.length ? ' e-anch' : ''), 'data-path': path });
    if (u.a && u.a.length) node.dataset.a = u.a.join(' ');
    node.append(erechRuns(emphasize(u, next)));
    return node;
  }

  /** כותרת מתכווצת (details): [key] — מצב הפתיחה נשמר בין רענונים. */
  function foldBox(key, cls, title, dflt) {
    // המקף המפריד בשם הפרק — באותו רוחב ובקו דק (הבעלים, 16.11)
    const summary = el('summary', { class: 'e-h3' });
    const at = title.indexOf(' – ');
    if (at > 0) summary.append(title.slice(0, at), el('span', { class: 'e-dash', 'aria-hidden': 'true' }), title.slice(at + 3));
    else summary.textContent = title;
    const box = el('details', { class: cls, 'data-key': key }, [summary]);
    box.open = erechCache.fold.has(key) ? erechCache.fold.get(key) : dflt;
    box.addEventListener('toggle', () => erechCache.fold.set(key, box.open));
    return box;
  }

  function buildErechBook(name) {
    const data = ERECH[name];
    const frag = el('div', { class: 'e-parasha' });
    const pkey = 'm:' + name;
    let open = erechCache.fold.has(pkey) ? erechCache.fold.get(pkey) : true;
    const chev = el('button', { class: 'nav-chev e-chev', type: 'button' });
    chev.innerHTML = CHEVRON;
    const content = el('div', { class: 'e-par-body' }); // רק ההגדרה הכללית של המסכת; הפרקים נשארים גלויים
    const sync = () => {
      chev.setAttribute('aria-expanded', String(open));
      chev.setAttribute('aria-label', open ? 'צמצום' : 'הרחבה');
      chev.title = open ? 'צמצום' : 'הרחבה';
      content.hidden = !open;
    };
    const toggle = () => { open = !open; erechCache.fold.set(pkey, open); sync(); };
    chev.addEventListener('click', toggle);
    const h2 = el('h2', { class: 'e-h2', text: 'מסכת ' + name });
    h2.addEventListener('click', toggle);
    frag.append(el('div', { class: 'e-h2-row' }, [chev, h2]), content);
    data.intro.forEach((u, ui) => content.append(erechUnit(u, `i:${ui}`, data.intro[ui + 1])));
    if (!content.firstChild) chev.hidden = true; // אין הגדרה כללית לצמצם
    data.chapters.forEach((ch, ci) => {
      const title = runsText(ch.h);
      const box = foldBox(`c:${name}:${ci}`, 'e-sec e-chap', title, false);
      if (ch.n) box.dataset.c = ch.n;
      ch.units.forEach((u, ui) => box.append(erechUnit(u, `${ci}:-1:${ui}`, ch.units[ui + 1])));
      ch.secs.forEach((sc, si) => {
        const sbox = foldBox(`s:${name}:${ci}:${si}`, 'e-sec e-sub', runsText(sc.h), false);
        sc.units.forEach((u, ui) => sbox.append(erechUnit(u, `${ci}:${si}:${ui}`, sc.units[ui + 1])));
        box.append(sbox);
      });
      frag.append(box);
    });
    const outro = el('div', { class: 'e-intro' });
    data.outro.forEach((u, ui) => outro.append(erechUnit(u, `o:${ui}`, data.outro[ui + 1])));
    if (outro.firstChild) frag.append(outro);
    sync();
    return frag;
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
    if (!pane || pane.hidden || !state.book || !state.place) return;
    if (erechSearch.active) return;
    const name = state.entry.name;
    const body = $('#erech-body');
    if (!ERECH[name]) { erechNote('אין «ערך משנה» למסכת זו.'); return; }
    if (erechCache.key !== name) {
      body.textContent = '';
      body.append(buildErechBook(name));
      erechCache.key = name;
      erechCache.chap = null;
    }
    const { c, m } = state.place;
    // במעבר פרק — הפרק הקודם נסגר (אם נפתח אוטומטית), והנוכחי נפתח
    if (erechCache.chap !== c) {
      for (const box of body.querySelectorAll('.e-chap[open]')) {
        if (Number(box.dataset.c) !== c) { box.open = false; }
      }
      for (const box of body.querySelectorAll('.e-chap > .e-sub[open]')) box.open = false;
      erechCache.chap = c;
    }
    const chBox = body.querySelector(`.e-chap[data-c="${c}"]`);
    if (chBox) chBox.open = true;
    for (const n of body.querySelectorAll('.e-hit-m')) n.classList.remove('e-hit-m');
    let first = null;
    for (const node of body.querySelectorAll('.e-p[data-a]')) {
      const owner = node.closest('.e-chap');
      if (!owner || Number(owner.dataset.c) !== c) continue;
      if (!node.dataset.a.split(' ').map(Number).includes(m)) continue;
      node.classList.add('e-hit-m');
      for (let box = node.closest('.e-sec'); box; box = box.parentElement && box.parentElement.closest('.e-sec')) box.open = true;
      if (!first) first = node;
    }
    $('#erech-ref').textContent = `${name} ${numeral(c)}, ${numeral(m)}`;
    const target = first || chBox;
    if (target) {
      const top = target.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 60;
      body.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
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
    b.title = on ? 'הסתר ערך משנה' : 'הצג ערך משנה';
    if (on) refreshErech();
  }

  /** לחיצה על פסקה מעוגנת — המשנה עוברת למקומה. */
  function onErechClick(ev) {
    const p = ev.target.closest && ev.target.closest('.e-p[data-a]');
    if (!p || document.getSelection().toString()) return;
    const owner = p.closest('.e-chap');
    const c = owner ? Number(owner.dataset.c) : 0;
    if (!c) return;
    const m = Number(p.dataset.a.split(' ')[0]);
    state.pick = null;
    goTo(c, m);
    updateCurrent();
  }

  // ── חיפוש ב«ערך משנה»: בכותרות (מסכת · פרק · קבוצה) ובתוכן ──────────────
  const erechNorm = (t) => String(t || '').replace(/[֑-ׇ]/g, '').replace(/[״"“”]/g, '"').replace(/[׳'‘’]/g, "'")
    .replace(/[־–—-]/g, ' ').replace(/\s+/g, ' ').trim();

  function erechFlat() {
    if (erechSearch.flat) return erechSearch.flat;
    const out = [];
    for (const [name, data] of Object.entries(ERECH)) {
      out.push({ kind: 'h', text: 'מסכת ' + name, name });
      data.intro.forEach((u, ui) => out.push({ kind: 'p', text: runsText(u.r), name, path: `i:${ui}` }));
      data.chapters.forEach((ch, ci) => {
        out.push({ kind: 'h', text: runsText(ch.h), name, c: ch.n, ci });
        ch.units.forEach((u, ui) => out.push({ kind: 'p', text: runsText(u.r), name, c: ch.n, ci, path: `${ci}:-1:${ui}`, m: u.a[0] }));
        ch.secs.forEach((sc, si) => {
          out.push({ kind: 'h', text: runsText(sc.h), name, c: ch.n, ci, si });
          sc.units.forEach((u, ui) => out.push({ kind: 'p', text: runsText(u.r), name, c: ch.n, ci, path: `${ci}:${si}:${ui}`, m: u.a[0] }));
        });
      });
      data.outro.forEach((u, ui) => out.push({ kind: 'p', text: runsText(u.r), name, path: `o:${ui}` }));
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
      if (erechSearch.active) { erechSearch.active = false; erechCache.key = null; refreshErech(); }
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
      const where = u.c ? ` · פרק ${numeral(u.c)}${u.m ? ', משנה ' + numeral(u.m) : ''}` : '';
      const b = el('button', { type: 'button', class: 'e-result' + (u.kind === 'h' ? ' e-result-h' : '') }, [
        el('span', { class: 'e-result-place', text: 'מסכת ' + u.name + where }),
        u.kind === 'p' ? erechSnippet(u.text, q) : el('span', { class: 'e-snip', text: u.text }),
      ]);
      b.addEventListener('click', () => openErechHit(u));
      list.append(el('li', {}, [b]));
    }
    body.append(list);
  }

  async function openErechHit(u) {
    const entry = BOOKS.find((b) => b.name === u.name);
    if (!entry) return;
    erechSearch.active = false;
    $('#erech-q').value = '';
    erechCache.key = null;
    state.pick = null;
    await openBook(entry.id, u.c ? { c: u.c, m: u.m || 0 || 1 } : { c: 1, m: 1 });
    refreshErech();
    const body = $('#erech-body');
    let target = null;
    if (u.kind === 'p') target = body.querySelector(`.e-p[data-path="${u.path}"]`);
    else if (u.ci != null) {
      const chap = body.querySelectorAll('.e-chap')[u.ci];
      target = u.si != null ? chap && chap.querySelectorAll('.e-sub')[u.si] : chap;
    }
    if (!target) return;
    for (let box = target.closest('.e-sec'); box; box = box.parentElement && box.parentElement.closest('.e-sec')) box.open = true;
    const top = target.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop - 40;
    body.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    target.classList.add('flash');
    setTimeout(() => target.classList.remove('flash'), 1600);
  }

  function buildErechPane() {
    const pane = el('aside', { id: 'erech', class: 'erech', 'aria-label': 'ערך משנה', hidden: !state.prefs.erech.on }, [
      el('div', { class: 'comm-head' }, [
        el('strong', { text: 'ערך משנה' }),
        el('span', { id: 'erech-ref', class: 'comm-ref' }),
        el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: () => setErechOpen(false) }),
      ]),
      el('div', { class: 'e-search' }, [
        el('input', {
          id: 'erech-q', type: 'search', placeholder: 'חיפוש בכותרות ובתוכן', 'aria-label': 'חיפוש בערך משנה', autocomplete: 'off',
          oninput: () => { clearTimeout(erechSearch.timer); erechSearch.timer = setTimeout(runErechSearch, 200); },
          onkeydown: (e) => { if (e.key === 'Escape' && e.target.value) { e.stopPropagation(); e.target.value = ''; runErechSearch(); } },
        }),
      ]),
      el('div', { id: 'erech-body', class: 'erech-body' }),
    ]);
    pane.addEventListener('click', onErechClick);
    return pane;
  }

  // ── פתיחה באוצריא ─────────────────────────────────────────────
  async function openInOtzaria() {
    if (!state.place || !state.book) return;
    const { c, m } = state.place;
    const ms = state.book.chapters.find((x) => x.n === c).ms.find((x) => x.m === m);
    const ok = await Host.openAt(state.book.title, ms.line);
    if (!ok) { toast('לא הצלחתי לפתוח את המקום באוצריא'); return; }
    if (state.prefs.comm.on) {
      const targets = await commTargets(state.book.title);
      const picked = targets ? CM.selected(CM.candidates(targets), state.prefs.comm.sel) : [];
      if (picked.length) await Host.activateCommentators(picked, CM.labelOf);
    }
  }

  // ── אודות ─────────────────────────────────────────────────────
  // «ערך משנה» — שורת הקרדיט כבתוסף «מקרא כמסורה» (הבעלים, 15.11), בהתאמה
  const ERECH_CREDIT = "© נערך ונסדר על ידי הרב שמואל וויס שליט\"א מקהילת 'אדרת אליהו' בעיר העתיקה תובב\"א";

  function buildAboutBody() {
    const body = $('#about-body');
    body.append(
      el('p', {}, [el('b', { text: 'המשנה המסורה' }), ` · גרסה ${VERSION} · Bshlomecha`]),
      el('p', { text: 'ששת סדרי המשנה, מסכת אחר מסכת, פרק ומשנה. נוסח המשניות מספרי «משנה …» שבאוצריא, כמות שהוא.' }),
      el('h3', { text: 'מפרשים' }),
      el('p', { text: 'המפרשים נקראים מאוצריא ומוצגים לפי המשנה שבראש הדף או שהסמן בה. ברירת המחדל: ברטנורא ו«יכין» של «תפארת ישראל»; אפשר להוסיף ולהסיר.' }),
      el('h3', { text: 'ערך משנה' }),
      el('p', { class: 'small attribution', text: 'ערך משנה: ' + ERECH_CREDIT }),
      el('p', { text: 'לכל מסכת: פתיחה, פרקים עם נושאיהם, קבוצות נושא וביאורים. הביאורים המעוגנים למשנה הנוכחית מודגשים, והחלונית עוברת עם המשנה.' }),
      el('p', { class: 'small', text: 'גופן הכותרות: Drugulin CLM (Culmus, GPL v2). סמלים: Fluent UI System Icons (MIT). הפירוט — CREDITS.txt.' }));
  }

  // ── השלד ──────────────────────────────────────────────────────
  function paneToggle(id, label, icon, title, onclick, on, end) {
    const b = el('button', { id, type: 'button', class: 'pane-toggle' + (end ? ' pane-end' : ''), 'aria-pressed': String(on), title: on ? title.replace('הצג', 'הסתר') : title, onclick });
    b.innerHTML = icon;
    b.append(el('span', { text: label }));
    return b;
  }

  function barIcon(attrs, iconHtml) {
    const btn = el('button', Object.assign({ type: 'button', class: 'topbar-icon', title: attrs['aria-label'] }, attrs));
    btn.innerHTML = iconHtml;
    return btn;
  }

  function closeAll() {
    for (const n of document.querySelectorAll('.overlay-panel')) n.hidden = true;
    $('#scrim').hidden = true;
    $('#view-pop').hidden = true;
    $('#btn-view').setAttribute('aria-expanded', 'false');
  }

  function radios(name, legend, options, value, onChange) {
    const fs = el('fieldset', {}, [el('legend', { text: legend })]);
    for (const [v, label] of options) {
      fs.append(el('label', {}, [el('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => onChange(v) }), label]));
    }
    return fs;
  }

  function buildViewPopover() {
    const pop = $('#view-pop');
    pop.textContent = '';
    const p = state.prefs;
    pop.append(radios('startup', 'בפתיחה', [['beginning', 'תחילת ברכות'], ['last', 'המקום האחרון']], p.startup, (v) => setPref('startup', v)));
    pop.append(el('div', { class: 'hint', text: 'הבחירה תחול בפתיחה הבאה של התוסף.' }));
    const t = state.themeTypography || {};
    const f = p.font || {};
    const fontBox = el('fieldset', {}, [el('legend', { text: 'גופן המשנה וגודלו' })]);
    const label = (v) => (OTZARIA_FONTS.find(([n]) => n === v) || [v, v])[1];
    const choices = fontChoices().filter(([v]) => v !== t.fontFamily);
    if (f.family && !choices.some(([v]) => v === f.family)) choices.push([f.family, label(f.family)]);
    const family = el('select', { class: 'select', 'aria-label': 'גופן' }, [
      el('option', { value: '', text: 'כבאוצריא' + (t.fontFamily ? ` (${label(t.fontFamily)})` : '') }),
      ...choices.map(([v, l]) => el('option', { value: v, text: l })),
    ]);
    family.value = f.family || '';
    const size = el('select', { class: 'select', 'aria-label': 'גודל' }, [
      el('option', { value: '0', text: 'כבאוצריא' + (t.fontSize ? ` (${t.fontSize})` : '') }),
      ...[16, 18, 20, 22, 24, 26, 28, 30, 32, 36, 40, 44, 48].map((n) => el('option', { value: String(n), text: String(n) })),
    ]);
    size.value = String(Number(f.size) || 0);
    const onFont = async () => { await setPref('font', { family: family.value, size: Number(size.value) }); applyReadingFont(); };
    family.addEventListener('change', onFont);
    size.addEventListener('change', onFont);
    fontBox.append(el('div', { class: 'font-row' }, [family, size]));
    pop.append(fontBox);
  }

  function toggleView() {
    const pop = $('#view-pop');
    if (!pop.hidden) { closeAll(); return; }
    closeAll();
    buildViewPopover();
    pop.hidden = false;
    $('#btn-view').setAttribute('aria-expanded', 'true');
  }

  const SETTINGS_ICON = svgIcon('<path d="M12 2.256Q13.104 2.256 14.208 2.496Q14.448 2.544 14.592 2.736Q14.736 2.928 14.784 3.168L14.928 4.656Q15.024 5.376 15.624 5.736Q16.224 6.096 16.896 5.808L18.288 5.184Q18.48 5.088 18.72 5.136Q18.96 5.184 19.104 5.376Q20.64 7.008 21.312 9.168Q21.408 9.36 21.336 9.6Q21.264 9.84 21.072 9.984L19.824 10.896Q19.248 11.28 19.248 12Q19.248 12.72 19.824 13.104L21.072 14.016Q21.264 14.16 21.336 14.4Q21.408 14.64 21.312 14.832Q20.64 16.992 19.104 18.624Q18.96 18.816 18.72 18.864Q18.48 18.912 18.288 18.816L16.848 18.192Q16.224 17.904 15.624 18.264Q15.024 18.624 14.928 19.296L14.784 20.832Q14.736 21.072 14.592 21.264Q14.448 21.456 14.208 21.504Q12 22.032 9.792 21.504Q9.552 21.456 9.408 21.264Q9.264 21.072 9.216 20.832L9.072 19.296Q8.976 18.624 8.376 18.288Q7.776 17.952 7.152 18.192L5.712 18.816Q5.52 18.912 5.28 18.864Q5.04 18.816 4.896 18.672Q3.36 16.992 2.688 14.832Q2.592 14.64 2.664 14.4Q2.736 14.16 2.928 14.016L4.176 13.104Q4.752 12.72 4.752 12Q4.752 11.28 4.176 10.896L2.928 9.984Q2.736 9.84 2.664 9.6Q2.592 9.36 2.688 9.168Q3.36 7.008 4.896 5.376Q5.04 5.184 5.28 5.136Q5.52 5.088 5.712 5.184L7.152 5.808Q7.776 6.096 8.376 5.736Q8.976 5.376 9.072 4.656L9.216 3.168Q9.264 2.928 9.408 2.736Q9.552 2.544 9.792 2.496Q10.896 2.256 12 2.256Z M12 3.744Q11.328 3.744 10.656 3.888L10.56 4.848Q10.464 5.52 10.08 6.096Q9.696 6.672 9.12 7.008Q8.544 7.344 7.848 7.392Q7.152 7.44 6.528 7.152L5.616 6.768Q4.752 7.824 4.272 9.072L5.088 9.696Q5.616 10.08 5.928 10.704Q6.24 11.328 6.24 12Q6.24 12.672 5.928 13.296Q5.616 13.92 5.088 14.304L4.272 14.928Q4.752 16.176 5.616 17.232L6.528 16.848Q7.152 16.56 7.848 16.608Q8.544 16.656 9.12 16.992Q9.696 17.328 10.08 17.904Q10.464 18.48 10.56 19.152L10.656 20.16Q12 20.352 13.344 20.16L13.44 19.152Q13.536 18.48 13.92 17.904Q14.304 17.328 14.88 16.992Q15.456 16.656 16.152 16.608Q16.848 16.56 17.472 16.848L18.384 17.232Q19.248 16.176 19.728 14.928L18.912 14.304Q18.384 13.92 18.072 13.296Q17.76 12.672 17.76 12Q17.76 11.328 18.072 10.704Q18.384 10.08 18.912 9.696L19.728 9.072Q19.248 7.824 18.384 6.768L17.472 7.152Q16.848 7.44 16.152 7.392Q15.456 7.344 14.88 7.008Q14.304 6.672 13.92 6.096Q13.536 5.52 13.44 4.848L13.344 3.888Q12.672 3.744 12 3.744Z M12 8.256Q13.536 8.256 14.64 9.36Q15.744 10.464 15.744 12Q15.744 13.536 14.64 14.64Q13.536 15.744 12 15.744Q10.464 15.744 9.36 14.64Q8.256 13.536 8.256 12Q8.256 10.464 9.36 9.36Q10.464 8.256 12 8.256Z M12 9.744Q11.088 9.744 10.416 10.416Q9.744 11.088 9.744 12Q9.744 12.912 10.416 13.584Q11.088 14.256 12 14.256Q12.912 14.256 13.584 13.584Q14.256 12.912 14.256 12Q14.256 11.088 13.584 10.416Q12.912 9.744 12 9.744Z"/>');

  /** שורת ההסבר — בשתי שורות לשמאל השם, כצורת «חלקי בתורה» (הוראת הבעלים, 24.11); הנוסח
   *  כלשונו, והשבירה אחר «ששה סדרי משנה,». הפסיקים בגופן הממשק — פסיק הדרוגולין יורד
   *  מתחת לשורה ומעקם אותה. */
  function tagline() {
    const line = (text) => {
      const s = el('span');
      const parts = text.split(',');
      parts.forEach((t, i) => { s.append(t); if (i < parts.length - 1) s.append(el('span', { class: 'brand-comma', text: ',' })); });
      return s;
    };
    return [line('ששה סדרי משנה,'), line('עם נושאי המסכתות והפרקים, וביאור סדריהם')];
  }

  function buildShell() {
    const app = $('#app');
    const navBtn = el('button', { id: 'btn-nav', class: 'icon-btn', type: 'button', 'aria-controls': 'side', onclick: () => setSideOpen($('#side').hidden) });
    navBtn.innerHTML = '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"></svg>';
    app.append(el('div', { class: 'app-shell' }, [
      el('header', { class: 'topbar' }, [
        el('div', { class: 'topbar-brand' }, [
          el('img', { class: 'brand-mark', src: 'assets/mishna-mark.png', alt: '', 'aria-hidden': 'true', decoding: 'async' }),
          el('h1', { class: 'brand-name', text: 'המשנה המסורה' }),
          el('div', { class: 'brand-tagline' }, tagline()),
        ]),
        el('span', { id: 'subtitle', class: 'subtitle', 'aria-live': 'polite' }),
        el('div', { class: 'topbar-actions' }, [
          barIcon({ id: 'btn-view', 'aria-label': 'תצוגה והגדרות', 'aria-haspopup': 'true', 'aria-expanded': 'false', 'aria-controls': 'view-pop', onclick: toggleView }, SETTINGS_ICON),
          Host.inOtzaria ? barIcon({ id: 'btn-open', 'aria-label': 'פתח באוצריא — המקום הנוכחי בקורא', onclick: openInOtzaria }, BOOK_ICON) : null,
          barIcon({ id: 'btn-about', 'aria-label': 'אודות', onclick: () => { $('#about-panel').hidden = false; $('#scrim').hidden = false; } }, ABOUT_ICON),
        ]),
      ]),
      el('div', { class: 'subbar' }, [
        navBtn,
        paneToggle('btn-erech', 'ערך משנה', erechIcon, 'הצג ערך משנה', () => setErechOpen($('#erech').hidden), !!state.prefs.erech.on, false),
        paneToggle('btn-comm', 'מפרשים', commIcon, 'הצג מפרשים לצד המשנה', () => setCommOpen($('#comm').hidden), !!state.prefs.comm.on, true),
      ]),
      el('div', { class: 'body' }, [
        el('aside', { id: 'side', class: 'side', 'aria-label': 'ניווט ואיתור', hidden: !state.prefs.nav }, [
          el('div', { class: 'side-tabs', role: 'tablist' }, [
            ...SIDE_TABS.map(([id, label], i) => el('button', {
              id: 'tab-' + id, role: 'tab', 'aria-selected': String(i === 0), 'aria-controls': id, text: label, onclick: () => showSideTab(id),
            })),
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
      ]),
    ]));
    app.append(
      el('div', { id: 'view-pop', class: 'popover', role: 'dialog', 'aria-label': 'תצוגה', hidden: true }),
      el('div', { id: 'scrim', class: 'overlay-scrim', hidden: true, onclick: closeAll }),
      el('section', { id: 'about-panel', class: 'overlay-panel', role: 'dialog', 'aria-label': 'אודות', hidden: true }, [
        el('div', { class: 'overlay-head' }, [el('h2', { text: 'אודות' }), el('button', { class: 'icon-close', 'aria-label': 'סגירה', text: '✕', onclick: closeAll })]),
        el('div', { id: 'about-body', class: 'overlay-body' }),
      ]),
      el('div', { id: 'toast', class: 'toast', role: 'status', hidden: true }));
    buildAboutBody();
    setNavToggle(!!state.prefs.nav);
    const content = $('#content');
    content.addEventListener('scroll', scheduleUpdate, { passive: true });
    content.addEventListener('click', () => setTimeout(pickFromSelection, 0));
    document.addEventListener('selectionchange', pickFromSelection);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
    document.addEventListener('click', (e) => {
      const pop = $('#view-pop');
      if (!pop.hidden && !pop.contains(e.target) && !(e.target.closest && e.target.closest('#btn-view'))) closeAll();
    });
  }

  // ── כפתור בקורא של אוצריא: «פתח במשנה כמסורה» (startup.toolbarItems; reader.toolbar) ─────────
  // הלחיצה פותחת את התוסף ומוסרת לו את הספר והשורה שבקורא; בספר משנה — נפתחת אותה משנה.
  let booted = false;
  let pendingToolbar = null;

  async function handleToolbar(ev) {
    if (!ev) return;
    const entry = BOOKS.find((b) => b.title === ev.currentBook || b.title === ev.currentBookId);
    if (!entry) return; // ספר אחר: התוסף נפתח במקומו האחרון
    let at = { c: 1, m: 1 };
    const idx = Number(ev.currentIndex);
    if (Number.isFinite(idx)) {
      const data = await loadBookScript(entry);
      let best = null;
      for (const ch of data.chapters) for (const ms of ch.ms) if (ms.line <= idx) best = { c: ch.n, m: ms.m };
      if (best) at = best;
    }
    state.pick = null;
    await openBook(entry.id, at);
  }

  Host.onEvent('reader.toolbar_item_clicked', (ev) => {
    if (booted) handleToolbar(ev).catch(() => {});
    else pendingToolbar = ev;
  });

  // ── האתחול ────────────────────────────────────────────────────
  async function boot(payload) {
    applyTheme(payload && payload.theme);
    if (Host.inOtzaria && !(payload && payload.theme)) applyTheme(await Host.getTheme());
    const saved = await Host.load('prefs');
    if (saved && typeof saved === 'object') {
      for (const key of Object.keys(DEFAULT_PREFS)) {
        if (saved[key] != null && typeof saved[key] === typeof DEFAULT_PREFS[key]) state.prefs[key] = saved[key];
      }
    }
    buildShell();
    const pos = state.prefs.startup === 'beginning' ? null : await Host.load('position');
    const book = pos && BOOKS.find((b) => b.id === pos.bookId) ? pos.bookId : BOOKS[0].id;
    await openBook(book, pos && pos.bookId === book ? { c: pos.c, m: pos.m } : { c: 1, m: 1 });
    $('#content').focus({ preventScroll: true });
    booted = true;
    if (pendingToolbar) { const ev = pendingToolbar; pendingToolbar = null; await handleToolbar(ev); }
  }

  Host.start(
    (payload) => {
      boot(payload).catch((e) => {
        console.error(e);
        const app = $('#app');
        app.textContent = '';
        app.append(el('div', { class: 'status error', text: 'אירעה שגיאה בפתיחת התוסף.' }));
      });
    },
    applyTheme,
  );
})();
