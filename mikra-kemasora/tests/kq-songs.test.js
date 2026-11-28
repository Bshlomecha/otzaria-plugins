// בדיקות הכתיב והקרי, נתוני צורות השירה, והקישורים (אופליין תחילה).
// על הנוסח הארוז, כפי שהדף טוען אותו. הפעלה: node tests/kq-songs.test.js
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const S = require('../src/mikra-structure.js');

const SRC = path.join(__dirname, '..', 'src');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

function load(rel) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(read(rel), ctx, { filename: rel });
  return ctx.window;
}

const books = new Map();
function book(id) {
  if (!books.has(id)) books.set(id, Object.values(load(`data/books/${String(id).padStart(2, '0')}.js`).MIKRA_BOOKS)[0]);
  return books.get(id);
}
const line = (id, i) => book(id).lines[i][2];

/** [html] בלי כל <span class="[cls]"…>…</span> (מאוזן, כולל תגיות פנימיות). */
function dropSpans(html, cls) {
  const open = `<span class="${cls}`;
  let out = '';
  let i = 0;
  for (;;) {
    const at = html.indexOf(open, i);
    if (at < 0) return out + html.slice(i);
    out += html.slice(i, at);
    let depth = 0;
    let j = at;
    for (;;) {
      const o = html.indexOf('<span', j);
      const c = html.indexOf('</span>', j);
      if (c < 0) throw new Error('span לא סגור');
      if (o >= 0 && o < c) { depth++; j = o + 5; } else { depth--; j = c + 7; if (!depth) break; }
    }
    i = j;
  }
}
/** התוכן הפנימי של כל <span class="[cls]">…</span> (מאוזן). */
function spansOf(html, cls) {
  const open = `<span class="${cls}">`;
  const out = [];
  let i = 0;
  for (;;) {
    const at = html.indexOf(open, i);
    if (at < 0) return out;
    let depth = 0;
    let j = at;
    for (;;) {
      const o = html.indexOf('<span', j);
      const c = html.indexOf('</span>', j);
      if (c < 0) throw new Error('span לא סגור');
      if (o >= 0 && o < c) { depth++; j = o + 5; } else { depth--; j = c + 7; if (!depth) break; }
    }
    out.push(html.slice(at + open.length, j - 7));
    i = j;
  }
}
const letters = (html) => html.replace(/<[^>]+>/g, '').replace(/[^א-ת]/g, '');
const labelOf = (html) => /<span class="gl g-kq"[^>]*><span class="t">(.*?)<\/span><\/span>/.exec(html)[1];

test('כתיב וקרי: הכתיב בגוף בלי סוגריים, והקרי בגליון (בראשית ח, יז)', () => {
  const out = S.ketivQere(line(1, 209));
  assert.match(out, /<span class="kq"><span class="gl g-kq" data-nocopy aria-hidden="true"><span class="t">הַיְצֵ֣א<\/span><\/span><span class="kq-k">הוצא<\/span><\/span>/);
  assert.ok(!out.includes('mam-kq'));
  assert.ok(!/[()[\]]/.test(dropSpans(out, 'gl g-kq').replace(/^\([^)]*\) /, '')), 'סוגריים בגוף');
});

test('כתיב וקרי: קרי שקודם לכתיב במסד — אותה צורה', () => {
  const raw = line(1, 1082);
  assert.ok(raw.indexOf('mam-kq-q') < raw.indexOf('mam-kq-k'), 'במסד הקרי ראשון');
  const out = S.ketivQere(raw);
  const k = /<span class="kq-k">([^<]*)<\/span>/.exec(out)[1];
  const q = labelOf(out);
  assert.ok(raw.includes(`(${k})`) && raw.includes(`[${q}]`), `${k} / ${q}`);
  assert.ok(out.indexOf('g-kq') < out.indexOf('kq-k'), 'הקרי (בגליון) לפני הכתיב');
});

test('כתיב וקרי: מקף שבין הכתיב לקרי נשאר אחרי הכתיב', () => {
  for (const [id, i] of [[12, 522], [38, 376]]) {
    const out = S.ketivQere(line(id, i));
    assert.match(out, /<span class="kq-k">[^<]*<\/span>־<\/span>/, `${id}:${i}`);
  }
});

test('כתיב ולא קרי: הכתיב בגוף, ו«כתיב ולא קרי» בגליון (שמואל ב יט, ח)', () => {
  const raw = line(9, 403);
  assert.ok(raw.includes('<span class="mam-kq-k">(אם)</span>'));
  const out = S.ketivQere(raw);
  assert.ok(out.includes('<span class="kq kq-only"><span class="gl g-kq" data-nocopy aria-hidden="true"><span class="t"><span class="kq-note">כתיב ולא קרי</span></span></span><span class="kq-k">אם</span></span>'));
});

test('כתיב ולא קרי עם מקף: המקף אחרי הכתיב, בלי סוגריים (מלכים ב ה, יח)', () => {
  const out = S.ketivQere(line(11, 137));
  assert.ok(out.includes('<span class="kq-k">נא</span>־</span>'));
});

test('קרי ולא כתיב: מקום ריק בגוף, והקרי בגליון (שופטים כ, יג)', () => {
  const raw = line(7, 578);
  const [q] = spansOf(raw, 'mam-kq-q');
  assert.equal(letters(q), 'בני');
  const word = q.slice(1, -1); // בלי []
  const out = S.ketivQere(raw);
  const gap = `<span class="kq kq-only"><span class="gl g-kq" data-nocopy aria-hidden="true"><span class="t">${word}<span class="kq-note">קרי ולא כתיב</span></span></span><span class="kq-gap"> </span></span>`;
  const at = out.indexOf(gap);
  assert.ok(at > 0, 'המקום הריק והקרי');
  assert.notEqual(out[at - 1], ' ', 'הרווח שלפני המקום הריק נבלע בו');
  assert.equal(out[at + gap.length], ' ');
});

test('כל המקרא: כל כתיב וקרי מומר, והאותיות שבגוף הן אותיות הכתיב', () => {
  let pairs = 0;
  let only = 0;
  let trivial = 0;
  for (let id = 1; id <= 39; id++) {
    for (const [i, , raw] of book(id).lines) {
      if (!raw.includes('mam-kq')) continue;
      const out = S.ketivQere(raw);
      pairs += (out.match(/<span class="kq">/g) || []).length;
      only += (out.match(/<span class="kq kq-only">/g) || []).length;
      trivial += (raw.match(/mam-kq-trivial/g) || []).length;
      assert.ok(!/mam-kq(?!-trivial)/.test(out), `${id}:${i} — לא הומר`);
      // בגוף: האותיות כמו במסד, בלי הקרי
      assert.equal(letters(dropSpans(out, 'gl g-kq')), letters(dropSpans(raw, 'mam-kq-q')), `${id}:${i} — אותיות הגוף`);
      // בגליון: הקרי, אות באות
      const q = spansOf(raw, 'mam-kq-q').map(letters).join('');
      const g = spansOf(out, 'gl g-kq" data-nocopy aria-hidden="true')
        .map((label) => letters(dropSpans(label, 'kq-note'))).join('');
      assert.equal(g, q, `${id}:${i} — הקרי בגליון`);
    }
  }
  assert.equal(pairs, 1045);
  assert.equal(only, 17); // 8 כתיב ולא קרי, 9 קרי ולא כתיב
  assert.equal(trivial, 130);
});

test('כנדפס: הכתיב והקרי כבמהדורה — showPrintedHtml אינו עובר ב-ketivQere', () => {
  const app = read('app.js');
  assert.match(app, /const showHtml = \(html\) => S\.nekudot\(holyNameHtml\(editionHtml\(S\.ketivQere\(html\)\)\)\);/);
  assert.match(app, /const showPrintedHtml = \(html\) => S\.nekudot\(holyNameHtml\(editionHtml\(html\)\)\);/);
});

// ── נקוד על ─────────────────────────────────────────────────

test('נקוד על: 15 מקומות, 53 נקודות עליונות ו-4 תחתונות; נקודה מצוירת לכל אות, והנוסח שב-data-src', () => {
  const places = [];
  let up = 0;
  let down = 0;
  for (let id = 1; id <= 39; id++) {
    for (const [i, , raw] of book(id).lines) {
      if (!/[\u05C4\u05C5]/.test(raw)) continue;
      places.push(`${id}:${i}`);
      const out = S.nekudot(raw);
      up += (out.match(/class="nk[^"]*nk-up/g) || []).length;
      down += (out.match(/class="nk[^"]*nk-down/g) || []).length;
      assert.equal((out.match(/class="nk[^"]*nk-up/g) || []).length, (raw.match(/\u05C4/g) || []).length, `${id}:${i} — עליונות`);
      // בטקסט המוצג — אין הנקודה שבנוסח
      assert.ok(!/[\u05C4\u05C5]/.test(out.replace(/data-src="[^"]*"/g, '')), `${id}:${i} — נקודה מקורית מוצגת`);
      // האות כמו במהדורה — ב-data-src, ובהחזרתה מתקבל הנוסח עצמו
      const back = out.replace(/<span class="nk[^"]*" data-src="([^"]*)">[^<]*<\/span>/g, '$1');
      assert.equal(back, raw, `${id}:${i} — הנוסח`);
    }
  }
  // עשרה בתורה, וחמישה בנ"ך (שמואל ב, ישעיהו, יחזקאל ×2, תהלים)
  assert.deepEqual(places.slice(0, 10), ['1:403', '1:452', '1:510', '1:998', '1:1133', '4:130', '4:380', '4:787', '4:1048', '5:842']);
  assert.equal(places.length, 15);
  assert.equal(up, 53);
  assert.equal(down, 4);
});

test('נקוד על: אות בלי נקודה אינה נעטפת, ובתוך תגיות אין שינוי', () => {
  const html = '<span class="x" title="א\u05C4">בְּ\u05C4ר</span>אשית';
  const out = S.nekudot(html);
  assert.ok(out.startsWith('<span class="x" title="א\u05C4">'), 'תגית');
  assert.equal((out.match(/class="nk/g) || []).length, 1);
  assert.ok(out.includes('<span class="nk nk-up" data-src="בְּ\u05C4">בְּ</span>ר</span>אשית'));
});

// ── צורות השירה ─────────────────────────────────────────────

const SONGS = load('data/songs.js').MIKRA_SONGS;

/** האותיות המוצגות בשורה — כ-display_letters שב-build/make-songs.py. */
function displayLetters(html) {
  return letters(html
    .replace(/^((?:\s*<[^>]+>)*)\s*\([א-ת'"׳״]{1,5}\)\s*/, '$1')
    .replace(/<i class="footnote">[\s\S]*?<\/i>/g, '')
    .replace(/<sup class="footnote-marker">[^<]*<\/sup>/g, '')
    .replace(/<span class="mam-spi-(?:pe|samekh|invnun)">[^<]*<\/span>/g, ''));
}

test('צורות השירה: שמונה שירות, ממקור אחד וקומיט אחד', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(SONGS.songs.map((s) => s.id))),
    ['song-sea', 'song-haazinu', 'canaan-kings', 'song-deborah', 'song-david', 'song-asaph', 'song-times', 'ten-sons-haman']);
  const commit = fs.readFileSync(path.join(__dirname, '..', 'build', 'third_party', 'mam-song-layouts', 'COMMIT.txt'), 'utf8').trim();
  assert.equal(SONGS.commit, commit);
  assert.match(SONGS.about, /CC BY-SA 4\.0/);
  assert.match(SONGS.about, /MAM-basics/);
});

test('צורות השירה: התאים רצופים ובסדר, מתחילת השירה ועד סופה', () => {
  const cmp = (a, b) => a[0] - b[0] || a[1] - b[1];
  for (const s of SONGS.songs) {
    const title = Array.from(load('data/index.js').MIKRA_INDEX).find((b) => b.id === s.bookId).title;
    assert.equal(title, s.book, s.id);
    let at = s.from;
    for (const [r, row] of s.rows.entries()) {
      assert.ok(row.length >= 1, `${s.id} שורה ${r}`);
      const widths = row.reduce((sum, c) => sum + (c.width || 0), 0);
      assert.ok(widths <= 100, `${s.id} שורה ${r}: רוחב ${widths}`);
      for (const c of row) {
        assert.ok(['right', 'left', 'center'].includes(c.align), `${s.id} שורה ${r}: ${c.align}`);
        if (!c.from) continue; // תא ריק
        if (c.from[0] !== at[0]) {
          // מעבר לשורה הבאה: התא הקודם נגמר בסוף שורתו
          assert.equal(at[1], displayLetters(book(s.bookId).lines[at[0]][2]).length, `${s.id} שורה ${r}: סוף שורה ${at[0]}`);
          assert.equal(c.from[1], 0, `${s.id} שורה ${r}: ראש שורה`);
          assert.ok(c.from[0] > at[0] && c.from[0] - at[0] <= 2, `${s.id} שורה ${r}: דילוג`);
        } else {
          assert.equal(c.from[1], at[1], `${s.id} שורה ${r}: רצף`);
        }
        assert.ok(cmp(c.from, c.to) < 0, `${s.id} שורה ${r}: תא ריק או הפוך`);
        at = c.to;
      }
    }
    assert.deepEqual(at, s.to, `${s.id}: סוף השירה`);
    // השורות שבתחום — פסוקים של הספר
    const lines = book(s.bookId).lines;
    assert.ok(s.to[0] < lines.length, s.id);
  }
});

test('צורות השירה: הייחוס ב-CREDITS וב«אודות»', () => {
  const credits = read('CREDITS.txt');
  for (const t of ['צורות השירה', 'https://github.com/bdenckla/MAM-basics', 'in/mam-ws-special', SONGS.commit]) {
    assert.ok(credits.includes(t), t);
  }
  assert.ok(read('app.js').includes("'צורות השירה: «צורת השיר» שבמהדורה · '"));
});

// ── אופליין תחילה ─────────────────────────────────────────────

test('הקישורים מועתקים בלבד: אין app.openUrl, אין הרשאה לדפדפן ואין רשת', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.equal(m.network.enabled, false);
  assert.ok(!m.permissions.some((p) => /open_url|network/.test(p)), m.permissions.join(','));
  for (const f of ['host.js', 'app.js']) {
    assert.ok(!/openUrl|open_url/.test(read(f)), f);
  }
  // הכתובת אינה ב-href, ולכן גם לחיצה אמצעית אינה יוצאת לרשת
  assert.match(read('app.js'), /class: 'ext', href: '#', role: 'button', 'data-url': url/);
});

const crypto = require('node:crypto');
const flat = (s) => s.replace(/\s+/g, ' ').trim();

test('נוסחי הרישיון ב-CREDITS — אות באות כקובצי המקור (אחרי השוואת רווחים)', () => {
  const credits = flat(read('CREDITS.txt'));
  // MIT של Fluent: עותק נעוץ, וגיבובו רשום ב-SOURCE.txt שלצדו
  const fluent = path.join(__dirname, '..', 'build', 'third_party', 'fluentui-system-icons');
  const mit = fs.readFileSync(path.join(fluent, 'LICENSE'));
  const sum = crypto.createHash('sha256').update(mit).digest('hex');
  assert.ok(fs.readFileSync(path.join(fluent, 'SOURCE.txt'), 'utf8').includes(sum), 'Fluent: הגיבוב ב-SOURCE.txt');
  assert.ok(credits.includes(flat(mit.toString('utf8'))), 'Fluent: נוסח MIT המלא');
  // BSD של hebcal: מתיקיית הממיר
  const hebcal = path.join(__dirname, '..', '..', 'ממיר ציוני מקור', 'third_party', 'hebcal-leyning', 'LICENSE');
  assert.ok(credits.includes(flat(fs.readFileSync(hebcal, 'utf8'))), 'hebcal: נוסח BSD המלא');
  // GPL v2 של גופן הגליון (Drugulin CLM): הנוסח המלא, והגופן — הקובץ שגיבובו רשום
  const drugulin = path.join(__dirname, '..', 'build', 'third_party', 'drugulin-clm');
  const gplRaw = fs.readFileSync(path.join(drugulin, 'COPYING.GPLv2'));
  const source = fs.readFileSync(path.join(drugulin, 'SOURCE.txt'), 'utf8');
  assert.ok(source.includes(crypto.createHash('sha256').update(gplRaw).digest('hex')), 'GPL: הגיבוב ב-SOURCE.txt');
  assert.ok(credits.includes(flat(gplRaw.toString('utf8'))), 'Drugulin: נוסח GPL v2 המלא');
  const font = fs.readFileSync(path.join(SRC, 'fonts', 'drugulinclm-bold-webfont.ttf'));
  assert.ok(source.includes(crypto.createHash('sha256').update(font).digest('hex')), 'Drugulin: הגופן שבתוסף הוא הקובץ הרשום');
  assert.ok(credits.includes('Maxim Iorsh') && credits.includes('(URW)++'), 'Drugulin: הודעת זכויות היוצרים');
  // הגופן גם בבסיס 64 (data/font-drugulin.js) — אותם בתים בדיוק
  const b64 = load('data/font-drugulin.js').MIKRA_FONT_DRUGULIN;
  assert.ok(Buffer.from(b64.base64, 'base64').equals(font), 'data/font-drugulin.js — בתי הגופן');
  assert.equal(b64.sha256, crypto.createHash('sha256').update(font).digest('hex'));
  assert.equal(b64.family, 'Drugulin CLM');
});

test('סמל כפתור החלונית: Fluent (MIT), והרישיון המלא ב-CREDITS', () => {
  const credits = read('CREDITS.txt');
  assert.ok(credits.includes('Fluent UI System Icons'));
  assert.ok(credits.includes('Copyright (c) Microsoft Corporation.'));
  assert.ok(credits.includes('Permission is hereby granted, free of charge'));
  const app = read('app.js');
  assert.match(app, /fill="currentColor"/);
  assert.ok(!/otzaria_icons/.test(app), 'סמל מאוסף אוצריא (GPL)');
});

test('כפתור «תצוגה»: לחיצה על הסמל שבתוכו אינה סוגרת את החלונית מיד (closest)', () => {
  // ב-0.1.11–0.1.13: e.target היה ה-SVG, ולא הכפתור, והחלונית נסגרה מיד אחרי שנפתחה
  const app = read('app.js');
  assert.match(app, /e\.target\.closest && e\.target\.closest\('#btn-view'\)/);
  assert.ok(!/e\.target !== \$\('#btn-view'\)/.test(app), 'ההשוואה הישירה ליעד');
});
