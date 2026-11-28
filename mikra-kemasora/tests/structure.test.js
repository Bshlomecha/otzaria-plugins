// בדיקות מבנה המקרא, על הווקטורים המשותפים. הפעלה: node tests/structure.test.js
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const S = require('../src/mikra-structure.js');

const vectors = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'vectors', 'mikra-structure.json'), 'utf8'),
);

for (const c of vectors.cases) {
  test(c.name, () => {
    const s = S.parse(c.lines, { divisions: c.divisions });
    assert.ok(s, 'המבנה לא זוהה');
    const pos = (lineIndex) => {
      const p = c.lines.findIndex((l) => l[0] === Number(lineIndex));
      assert.ok(p >= 0, `שורה ${lineIndex} חסרה בפרוסה`);
      return p;
    };
    const e = c.expect;
    for (const [line, want] of Object.entries(e.gutter || {})) {
      const g = s.gutterAt(pos(line));
      assert.equal(g && (g.chapter ? `${g.chapter}:${g.verse}` : g.verse), want, `גליון ${line}`);
    }
    for (const [line, want] of Object.entries(e.division || {})) {
      const d = s.divisionAt(pos(line));
      assert.deepEqual(d && [d.parasha, d.aliyah], want, `עלייה ${line}`);
    }
    for (const [line, want] of Object.entries(e.endsParagraph || {})) {
      assert.equal(s.endsParagraph(pos(line)), want, `פתוחה ${line}`);
    }
    for (const [line, want] of Object.entries(e.citation || {})) {
      const got = s.citationAt(pos(line));
      assert.deepEqual(got && [got.parasha, got.aliyah], want, `ציון ${line}`);
    }
    for (const [line, want] of Object.entries(e.verse || {})) {
      const v = s.verseAt(pos(line));
      assert.deepEqual(v && [v.chapter, v.verse], want, `פסוק ${line}`);
    }
    for (const [line, want] of Object.entries(e.pieces || {})) {
      const got = S.versePieces(c.lines[pos(line)][2]).map((p) => p.endsParagraph);
      assert.deepEqual(got, want, `קטעים ${line}`);
    }
    for (const [line, want] of Object.entries(e.gaps || {})) {
      const html = S.versePieces(c.lines[pos(line)][2]).map((p) => p.html).join('');
      assert.equal((html.match(/class="gap"/g) || []).length, want, `ריווחים ${line}`);
    }
    for (const [line, want] of Object.entries(e.markAttached || {})) {
      const html = S.versePieces(c.lines[pos(line)][2]).map((p) => p.html).join('');
      const marks = html.match(/(.{0,6})<span class="mk"/g) || [];
      assert.ok(marks.length > 0, `אין סימון ${line}`);
      assert.equal(marks.every((m) => /&nbsp;<span class="mk"$/.test(m)), want, `סימון צמוד ${line}`);
    }
    for (const [line, want] of Object.entries(e.gapIsSpace || {})) {
      const html = S.versePieces(c.lines[pos(line)][2]).map((p) => p.html).join('');
      const gaps = html.match(/<span class="gap">[^<]*<\/span>/g) || [];
      assert.ok(gaps.length > 0, `אין ריווח ${line}`);
      assert.equal(gaps.every((g) => g === '<span class="gap"> </span>'), want, `ריווח כרווח ${line}`);
    }
    const paragraphs = S.paragraphs(c.lines, s).filter((b) => b.type === 'paragraph');
    const asLines = paragraphs.map((p) => p.pieces.map((x) => c.lines[x.line][0]));
    if (e.firstParagraphs) {
      assert.deepEqual(asLines.slice(0, e.firstParagraphs.length), e.firstParagraphs, 'הפסקאות');
    }
    for (const [line, want] of Object.entries(e.paragraphsWithLine || {})) {
      assert.equal(asLines.filter((ls) => ls.includes(Number(line))).length, want, `פסקאות עם ${line}`);
    }
  });
}

test('העתקה: בלי {פ} ו-{ס} ובלי ריווח הסתומה', () => {
  for (const [input, want] of vectors.copyText) assert.equal(S.copyText(input), want);
});

test('הנוסח אינו משתנה: התצוגה רק מסירה את מספר הפסוק ומחליפה סימונים', () => {
  const line = vectors.cases[0].lines.find((l) => l[0] === 6)[2];
  const shown = S.versePieces(line, { marks: false }).map((p) => p.html).join('');
  const strip = (h) => h.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  assert.equal(strip(shown), strip(S.stripVersePrefix(line)).replace(/\s*\{פ\}\s*$/, ''));
});

test('ריווח הסתומה ב-CSS: word-spacing על רווח, ולא תיבה (inline-block עובר לראש שורה)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.css'), 'utf8');
  const rule = /\.gap\s*\{([^}]*)\}/.exec(css);
  assert.ok(rule, 'אין כלל .gap');
  assert.ok(!/inline-block|width\s*:/.test(rule[1]), rule[1]);
  assert.match(rule[1], /word-spacing\s*:/);
});

test('מספרים באותיות: טו, טז, ובלי גרשיים', () => {
  assert.equal(S.toHebrewNumeral(15), 'טו');
  assert.equal(S.toHebrewNumeral(16), 'טז');
  assert.equal(S.toHebrewNumeral(150), 'קנ');
  assert.equal(S.parseHebrewNumeral('קנ'), 150);
});

test('פרשות מחוברות: combinedAt בשורת הפסוק, ו-combinedParashot לניווט (ויקרא)', () => {
  const ctx = vm.createContext({ window: {} });
  for (const f of ['data/divisions.js', 'data/books/03.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
  }
  const book = Object.values(ctx.window.MIKRA_BOOKS)[0];
  const div = Array.from(ctx.window.MIKRA_DIVISIONS.books).find((b) => b.name === 'ויקרא');
  const s = S.parse(book.lines, { divisions: div });
  assert.deepEqual(s.combinedParashot.map((p) => p.parasha), ['תזריע־מצורע', 'אחרי מות־קדושים', 'בהר־בחוקותי']);
  const behar = s.parashot.find((p) => p.parasha === 'בהר');
  const joined = s.combinedParashot[2];
  assert.equal(joined.line, behar.line, 'ראשון של בהר־בחוקותי — בפסוק הראשון של בהר');
  assert.deepEqual({ ...s.combinedAt(joined.line) }, { parasha: 'בהר־בחוקותי', name: 'בהר־בחוקותי', aliyah: 'ראשון' });
  const fourth = joined.aliyot[3];
  assert.equal(fourth.from, '25:39');
  assert.deepEqual(s.verseAt(fourth.line), { chapter: 25, verse: 39 });
  assert.deepEqual({ ...s.combinedAt(fourth.line) }, { parasha: null, name: 'בהר־בחוקותי', aliyah: 'רביעי' });
  // החלוקה הרגילה וציון המקור אינם משתנים
  assert.deepEqual({ ...s.citationAt(fourth.line) }, { parasha: 'בהר', aliyah: 'ששי' });
});

test('בלי נתוני פרשות מחוברות (ספר שאינו בתורה): combinedParashot ריק', () => {
  const s = S.parse(vectors.cases[0].lines, {});
  assert.deepEqual(s.combinedParashot, []);
  assert.equal(s.combinedAt(0), null);
});

test('ספר תצוגה מכמה ספרים (התורה ברצף): החלוקות לכל חומש בתחום שורותיו', () => {
  const ctx = vm.createContext({ window: {} });
  for (const f of ['data/divisions.js', 'data/books/01.js', 'data/books/02.js', 'data/books/03.js', 'data/books/04.js', 'data/books/05.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
  }
  const byName = new Map(Array.from(ctx.window.MIKRA_DIVISIONS.books, (b) => [b.name, b]));
  const books = [1, 2, 3, 4, 5].map((id) => ctx.window.MIKRA_BOOKS[id]);
  const lines = [];
  const parts = books.map((b) => {
    const part = { offset: lines.length, count: b.lines.length, divisions: byName.get(b.title) };
    lines.push(...b.lines);
    return part;
  });
  const s = S.parse(lines, { parts });
  assert.equal(s.parashot.length, 54);
  assert.equal(s.combinedParashot.length, 7);
  // כל פרשה — באותו מקום כמו בחומש לבדו, בתוספת ההיסט שלו
  books.forEach((b, k) => {
    const alone = S.parse(b.lines, { divisions: byName.get(b.title) });
    for (const p of alone.parashot) {
      const merged = s.parashot.find((x) => x.parasha === p.parasha);
      assert.equal(merged.line, p.line + parts[k].offset, p.parasha);
      assert.deepEqual(merged.aliyot.map((a) => a.line), p.aliyot.map((a) => a.line + parts[k].offset), p.parasha);
    }
  });
  // שמות א, א — «פרשת שמות, ראשון», ולא פסוק א, א של בראשית
  const shemot = s.parashot.find((p) => p.parasha === 'שמות');
  assert.deepEqual(s.verseAt(shemot.line), { chapter: 1, verse: 1 });
  assert.ok(shemot.line > parts[1].offset);
  assert.deepEqual({ ...s.citationAt(shemot.line) }, { parasha: 'שמות', aliyah: 'ראשון' });
});

test('ספרי אמ"ת: חלוקה לחצאי פסוק — עולה ויורד, ובלעדיו אתנח, ובלעדיהם רביע', () => {
  // תהלים א, ב: עולה ויורד ב«חֶ֫פְצ֥וֹ» — החצי הראשון עד סוף המילה
  const ps1_2 = 'כִּ֤י אִ֥ם־בְּתוֹרַ֥ת יְהֹוָ֗ה חֶ֫פְצ֥וֹ וּֽבְתוֹרָת֥וֹ יֶהְגֶּ֗ה יוֹמָ֥ם וָלָֽיְלָה׃';
  assert.equal(S.emetSplit(ps1_2), 'כיאםבתורתיהוהחפצו'.length);
  // תהלים ב, א: אתנח ב«גוֹיִ֑ם»
  assert.equal(S.emetSplit('לָ֭מָּה רָגְשׁ֣וּ גוֹיִ֑ם וּ֝לְאֻמִּ֗ים יֶהְגּוּ־רִֽיק׃'), 'למהרגשוגוים'.length);
  // איוב ג, ב: בלי עולה ויורד ובלי אתנח — ברביע
  assert.equal(S.emetSplit('וַיַּ֥עַן אִיּ֗וֹב וַיֹּאמַֽר׃'), 'ויעןאיוב'.length);
  // בלי טעם מפסיק — אינו נחלק
  assert.equal(S.emetSplit('אבג דהו'), 0);

  const ctx = vm.createContext({ window: {} });
  for (const id of ['28', '29', '30']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'data', 'books', id + '.js'), 'utf8'), ctx);
  }
  // האותיות שבספירה, כמו בתצוגה (NOT_COUNTED): בלי הערות המהדורה ובלי {פ}/{ס}
  const counted = (raw) => S.plainText(S.stripVersePrefix(raw)
    .replace(/<i class="footnote">[\s\S]*?<\/i>/g, '')
    .replace(/<sup class="footnote-marker">[\s\S]*?<\/sup>/g, '')
    .replace(/<span class="mam-spi-[^"]*">[^<]*<\/span>/g, '')).replace(/&thinsp;/g, '\u2009');
  const poetic = { 28: () => true, 30: () => true, 29: (v) => (v.chapter > 3 || (v.chapter === 3 && v.verse >= 2)) && (v.chapter < 42 || (v.chapter === 42 && v.verse <= 6)) };
  const result = {};
  for (const id of [28, 29, 30]) {
    const book = ctx.window.MIKRA_BOOKS[id];
    const s = S.parse(book.lines);
    let verses = 0;
    let whole = 0;
    book.lines.forEach((line, i) => {
      const v = s.verseAt(i);
      if (!v || !poetic[id](v)) return;
      verses++;
      if (!S.emetSplit(counted(line[2]))) whole++;
    });
    result[book.title] = [verses, whole];
  }
  // איוב: 1070 פסוקים, מהם 47 במסגרת שבפרוזה (א–ב, ג, א; מב, ז–יז)
  assert.deepEqual(result, { 'תהילים': [2527, 13], 'איוב': [1023, 0], 'משלי': [915, 0] });
});

test('ספרי אמ"ת ברוחב צר: החצי השני בשורה הבאה, מוזח; מ-22em של טקסט — זה לצד זה', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.css'), 'utf8');
  assert.match(css, /\.book\.mesora \{ container-type: inline-size; \}/);
  assert.match(css, /\.stich \{ display: block; \}/);
  // החצי השני: 2em, ועוד 1.5em של ההזחה התלויה (שורתו הראשונה — ב-2em)
  assert.match(css, /\.stich \.song-cell \+ \.song-cell \{ padding-inline-start: 3\.5em; \}/);
  assert.match(css, /@container \(min-width: 22em\) \{\n {2}\.stich \{ display: flex; align-items: flex-start; \}/);
});

test('האילן: פרקים בשלב אחד, «סגירת הכל», ושמות המדפים והספרים מיושרים לימין', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.css'), 'utf8');
  // כותרת הפרקים — תווית, לא צומת שצריך לפתוח בנפרד
  assert.match(app, /out\.push\(el\('div', \{ class: 'nav-head' \}, \['פרקים \(כנדפס\)'\]\),/);
  assert.doesNotMatch(app, /class: 'nav-head', type: 'button'/);
  // «סגירת הכל» סוגר כל צומת שנבנה
  assert.match(app, /function collapseAll\(\) \{\n {4}for \(const key of navKeys\) navOpen\.set\(key, false\);\n {4}renderNav\(\);/);
  // הספרים — מוזחים מעט מן המדפים (הוראת הבעלים); בתרי עשר — גם הנביאים
  assert.match(app, /\}\), true\)\);\n {4}\}\n {2}\}/);
  assert.match(app, /\(\) => bookTree\(\), !!v\.separate\)/);
  assert.match(css, /\.nav-children\.nav-flush \{ padding-inline-start: 0\.6rem; \}/);
  // «סגירת הכל» — דבוק לראש החלונית, גלוי גם בגלילה
  assert.match(css, /position: sticky; top: 0; z-index: 2; background: var\(--color-surface-container-low\);/);
});

test('גוף הספר: בלי kerning (שולי ימין ישרים בפרנק־רוהל), וכותרת הספר בדרוגולין', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.css'), 'utf8');
  assert.match(css, /line-height: max\(var\(--line-height\), 1\.75\);\n[\s\S]{0,400}font-kerning: none;/);
  assert.match(css, /font-family: var\(--font-gutter\); font-size: 1\.78em; font-weight: 700;/);
});

test('ספרי אמ"ת: גלישה בתוך חצי פסוק — בחצי מרווח ובהזחה, והחצי השמאלי מול השורה התחתונה', () => {
  const app = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'app.css'), 'utf8');
  // חצי מרווח בתוך החצי; המרווח המלא בין פסוק לפסוק — בריפוד
  assert.match(css, /--stich-gap: calc\(max\(var\(--line-height\), 1\.75\) - 1\);\n {2}line-height: calc\(1 \+ var\(--stich-gap\) \/ 2\);\n {2}padding-block: calc\(var\(--stich-gap\) \/ 4 \* 1em\);/);
  // הזחה תלויה
  assert.match(css, /\.stich \.song-cell \{ display: block; padding: 0; padding-inline-start: 1\.5em; text-indent: -1\.5em; \}/);
  // החצי השמאלי — מול השורה האחרונה של הימני, לפני ציור הגליונות
  assert.match(app, /setSetumaGap\(page\);\n {4}layoutStiches\(page\);/);
  assert.match(app, /row\.children\[1\]\.style\.paddingTop = `\$\{\(extra\[i\] \* lh \/ em\)\.toFixed\(3\)\}em`/);
  // המדפים — באפור בהיר של ערכת אוצריא (outline)
  assert.match(css, /--color-shelf: var\(--color-outline\);/);
  // ציוני הגליון אינם יורשים את ההזחה התלויה
  assert.match(css, /\.gl \{[^}]*text-indent: 0;/);
});
