/**
 * כלי מדידה לדף הפיתוח (build/dev.html), ואינו נארז.
 *
 * שורה תקינה בפסקה מימין לשמאל מתחילה בקו הימני של הפסקה. הכלי אוסף את
 * ה«דיו» של כל פסקה (רצפי תווים שאינם רווח, מחוץ לציוני הגליון), מקבץ לפי
 * שורה, ומודד בכל שורה את המרחק בין הקצה הימני של הדיו לקצה הפנימי של הפסקה.
 * בכל שורה שחסר בה יותר מפיקסל אחד, הכלי רושם מה יושב בתחילתה: מה שבין הדיו
 * האחרון של השורה הקודמת לדיו הראשון של השורה הזו — צומת רווח (נקודות הקוד),
 * ‏.gl, ‏.gap, ‏.mk, הערה, או תו סמוי.
 *
 *   __measureLines()            — הדף הנוכחי
 *   __measureAll({ widths, modes, books }) — אסינכרוני; התוצאה ב-window.__measure
 */
(function () {
  'use strict';

  const SPACE = /\s/; // כולל nbsp, thin space ושאר הרווחים

  function inkRects(p) {
    const out = [];
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, {
      // ציוני הגליון מחוץ לשורה; וסימן ההערה מוגבה, ואינו מתחיל שורה בעצמו.
      acceptNode: (n) => (n.parentElement.closest('.gl, .footnote-marker') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const range = document.createRange();
    let node;
    while ((node = walker.nextNode())) {
      const re = /\S+/g;
      let m;
      while ((m = re.exec(node.data)) !== null) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        for (const r of range.getClientRects()) {
          if (r.width > 0 && r.height > 0) out.push({ r, node, offset: m.index });
        }
      }
    }
    return out;
  }

  function groupLines(items) {
    items.sort((a, b) => a.r.top - b.r.top);
    const lines = [];
    // שורה אחת: חפיפה אנכית של שליש מן הנמוך שבשניים (אות מוגבהת, סימון מוקטן).
    const overlaps = (l, r) =>
      Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top) > Math.min(l.bottom - l.top, r.height) / 3;
    for (const it of items) {
      const line = lines.find((l) => overlaps(l, it.r));
      if (line) {
        line.items.push(it);
        line.top = Math.min(line.top, it.r.top);
        line.bottom = Math.max(line.bottom, it.r.bottom);
      } else {
        lines.push({ top: it.r.top, bottom: it.r.bottom, items: [it] });
      }
    }
    lines.sort((a, b) => a.top - b.top);
    return lines;
  }

  /** מה שבין סוף הדיו הקודם לתחילת הדיו הזה, בסדר המסמך. */
  function leadOf(p, first, prevLast) {
    const parts = [];
    const range = document.createRange();
    range.setStart(p, 0);
    if (prevLast) range.setStart(prevLast.node, prevLast.offset);
    range.setEnd(first.node, first.offset);
    const frag = range.cloneContents();
    const describe = (n) => {
      if (n.nodeType === 3) {
        const cps = [...n.data].map((c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0'));
        if (n.data.trim() === '' && cps.length) parts.push('רווח[' + cps.join(' ') + ']');
        else if (cps.length) parts.push('טקסט[' + cps.slice(-6).join(' ') + ']');
        return;
      }
      if (n.nodeType !== 1) return;
      const cls = n.classList;
      if (cls.contains('gl')) parts.push(cls.contains('g-dv') ? '.gl(עלייה)' : '.gl(פסוק)');
      else if (cls.contains('gap')) parts.push('.gap');
      else if (cls.contains('mk')) parts.push('.mk');
      else if (cls.contains('footnote') || cls.contains('footnote-marker')) parts.push('הערה');
      else for (const c of n.childNodes) describe(c);
    };
    for (const c of frag.childNodes) describe(c);
    return parts;
  }

  function measureLines() {
    const results = [];
    // ספרי אמ"ת: כל חצי פסוק הוא טור, והקו הימני שלו — בתוך הריפוד של התא
    for (const p of document.querySelectorAll('#page p.para, #page p.verse-line, #page .stich .song-cell')) {
      const rect = p.getBoundingClientRect();
      const cs = getComputedStyle(p);
      const cell = p.classList.contains('song-cell');
      const box = cell
        ? { right: rect.right - parseFloat(cs.paddingRight), left: rect.left + parseFloat(cs.paddingLeft) }
        : { right: rect.right, left: -Infinity };
      // הזחה תלויה (text-indent שלילי): השורה הראשונה מתחילה מימין לקו הריפוד
      const indent = cell ? parseFloat(cs.textIndent) || 0 : 0;
      const lines = groupLines(inkRects(p));
      lines.forEach((line, i) => {
        let first = line.items[0];
        for (const it of line.items) if (it.r.right > first.r.right) first = it;
        const edge = i === 0 ? box.right - indent : box.right;
        // דיו שחורג מן הטור (מימין או משמאל)
        for (const it of line.items) {
          // ימינה — מעבר לגבול התא עצמו (גם השורה הראשונה, שההזחה התלויה מוציאה מן הריפוד)
          if (it.r.right > Math.min(edge, rect.right) + 1 || it.r.left < box.left - 1) {
            const v = it.node.parentElement.closest('[data-l]');
            results.push({ line: v ? Number(v.dataset.l) : null, overflow: true, missing: 0, lineInPara: i, lead: ['חריגה מן הטור'], word: it.node.data.slice(it.offset, it.offset + 12) });
          }
        }
        const missing = edge - first.r.right;
        if (missing > 1) {
          let prevLast = null;
          if (i > 0) {
            prevLast = lines[i - 1].items[0];
            for (const it of lines[i - 1].items) if (it.r.left < prevLast.r.left) prevLast = it;
            // סוף הדיו של השורה הקודמת: אחרי הרצף כולו
            prevLast = { node: prevLast.node, offset: prevLast.offset + (/\S+/.exec(prevLast.node.data.slice(prevLast.offset)) || [''])[0].length };
          }
          const v = first.node.parentElement.closest('[data-l]');
          results.push({
            line: v ? Number(v.dataset.l) : null,
            missing: Math.round(missing * 10) / 10,
            lineInPara: i,
            lead: leadOf(p, first, prevLast),
            word: first.node.data.slice(first.offset, first.offset + 12),
          });
        }
      });
    }
    return results;
  }

  // המתנה בתור ההודעות (MessageChannel): בלשונית מוסתרת setTimeout מואט עד
  // שנייה ויותר לקריאה, וההודעות — לא.
  const tick = () => new Promise((r) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => r();
    c.port2.postMessage(0);
  });
  async function wait(ms) {
    const until = performance.now() + ms;
    do await tick(); while (performance.now() < until);
  }

  // ספרי התצוגה: שמואל, מלכים ודברי הימים — כל זוג ספר אחד (app.js, MERGED)
  const MERGED = { 'בראשית': 'תורה', 'שמות': null, 'ויקרא': null, 'במדבר': null, 'דברים': null, 'שמואל א': 'שמואל', 'שמואל ב': null, 'מלכים א': 'מלכים', 'מלכים ב': null, 'הושע': 'תרי עשר', 'יואל': null, 'עמוס': null, 'עובדיה': null, 'יונה': null, 'מיכה': null, 'נחום': null, 'חבקוק': null, 'צפניה': null, 'חגי': null, 'זכריה': null, 'מלאכי': null, 'עזרא': 'עזרא ונחמיה', 'נחמיה': null, 'דברי הימים א': 'דברי הימים', 'דברי הימים ב': null };
  const viewBooks = () => (window.MIKRA_INDEX || [])
    .map((b) => ({ section: b.section, title: b.title in MERGED ? MERGED[b.title] : b.title }))
    .filter((b) => b.title);

  /** פתיחת ספר באילן: פתיחת החלק (תורה / נביאים / כתובים) ובחירת הספר. */
  async function openBook(section, title) {
    if (document.getElementById('side').hidden) document.getElementById('btn-nav').click();
    const nav = document.getElementById('nav');
    if (nav.hidden) document.getElementById('tab-nav').click(); // לשונית «ניווט» — האילן גלוי
    // התורה ברצף: באילן — חמשה חומשים, והתורה נפתחת מן הראשון
    const label = title === 'תורה' ? 'בראשית' : title;
    const find = () => [...nav.querySelectorAll('.nav-book')].find((x) => x.textContent === label && x.offsetParent);
    let btn = find();
    if (!btn) {
      [...nav.querySelectorAll('.nav-section')].find((x) => x.textContent === section).click();
      await tick();
      btn = find();
    }
    if (!btn.classList.contains('current')) btn.click();
    for (let i = 0; i < 2000; i++) {
      await wait(10);
      const h = document.querySelector('#page .book-title');
      if (h && h.textContent === title && document.querySelector('#page .para, #page .verse-line, #page .stich')) return;
    }
    throw new Error('לא נפתח: ' + title);
  }

  async function setMode(mode) {
    const btn = document.getElementById('btn-view');
    if (document.getElementById('view-pop').hidden) btn.click();
    const input = document.querySelector(`#view-pop input[name=layout][value=${mode}]`);
    if (!input.checked) input.click();
    btn.click();
    await wait(50);
  }

  async function measureAll(options) {
    // fonts — גופני קריאה לבדיקה (למשל 'Frank Ruehl CLM', הגופן של אוצריא); null — הגופן הרגיל
    const opts = Object.assign({ widths: ['30rem', '40rem', '52rem'], modes: ['mesora', 'printed'], books: null, fonts: [null] }, options || {});
    const books = viewBooks().filter((b) => !opts.books || opts.books.includes(b.title));
    const state = { done: 0, total: books.length * opts.widths.length * opts.modes.length * opts.fonts.length, rows: [], started: Date.now() };
    window.__measure = state;
    const page = document.getElementById('page');
    const fontStyle = document.createElement('style');
    document.head.append(fontStyle);
    for (const font of opts.fonts) {
      fontStyle.textContent = font ? `.book { font-family: '${font}', serif !important; }` : '';
      for (const mode of opts.modes) {
        await setMode(mode);
        for (const width of opts.widths) {
          page.style.maxWidth = width;
          for (const b of books) {
            await openBook(b.section, b.title);
            await wait(20);
            for (const r of measureLines()) state.rows.push(Object.assign({ book: b.title, mode, width, font }, r));
            state.done++;
          }
        }
      }
    }
    fontStyle.remove();
    page.style.maxWidth = '';
    state.finished = Date.now();
    return state;
  }

  /** סיכום לפי סיבה: הצירוף של מה שיושב בתחילת השורה. */
  function summarize(rows) {
    const by = {};
    for (const r of rows) {
      const key = r.lead.join(' + ') || '(כלום)';
      (by[key] = by[key] || { count: 0, examples: [] }).count++;
      if (by[key].examples.length < 3) by[key].examples.push(`${r.book} ${r.mode} ${r.width} שורה ${r.line} −${r.missing}px «${r.word}»`);
    }
    return by;
  }

  window.__measureLines = measureLines;
  window.__measureAll = measureAll;
  window.__measureSummary = summarize;
})();
