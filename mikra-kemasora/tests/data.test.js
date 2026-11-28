// בדיקות הנתונים הארוזים: גיבובי 39 הספרים מול data/makor.json, כפי שהדף
// טוען אותם (הרצת הקבצים, ולא קריאתם כטקסט). הפעלה: node tests/data.test.js
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');
const WORK = path.join(__dirname, '..', '..');
const makor = JSON.parse(fs.readFileSync(path.join(SRC, 'data', 'makor.json'), 'utf8'));

function load(rel, ctx) {
  vm.runInContext(fs.readFileSync(path.join(SRC, rel), 'utf8'), ctx, { filename: rel });
}

function bookHash(lines) {
  const h = crypto.createHash('sha256');
  for (const [index, id, content] of lines) h.update(`${index}\t${id}\t${content}\n`, 'utf8');
  return h.digest('hex');
}

test('39 ספרים, ולכל אחד גיבוב זהה לרשום', () => {
  const ctx = vm.createContext({ window: {} });
  load('data/index.js', ctx);
  assert.equal(ctx.window.MIKRA_INDEX.length, 39);
  assert.equal(makor.books.length, 39);
  let identical = 0;
  let lines = 0;
  for (const b of makor.books) {
    load(b.file, ctx);
    const book = ctx.window.MIKRA_BOOKS[b.id];
    assert.equal(book.title, b.title);
    assert.deepEqual(book.lines.map((l) => l[0]), book.lines.map((_, i) => i), `${b.title}: מספור השורות`);
    if (bookHash(book.lines) === b.sha256) identical++;
    lines += book.lines.length;
  }
  assert.equal(identical, 39);
  assert.equal(lines, makor.totalLines);
});

test('makor.js זהה ל-makor.json', () => {
  const ctx = vm.createContext({ window: {} });
  load('data/makor.js', ctx);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.window.MIKRA_MAKOR)), makor);
});

test('המודולים בתוסף זהים למקורם (עותק אחד של הלוגיקה)', () => {
  const pairs = [
    ['mikra-citation.js', path.join(WORK, 'ממיר ציוני מקור', 'mikra-citation.js')],
    ['holy-name.js', path.join(WORK, 'שם הויה — ידוד', 'holy-name.js')],
  ];
  for (const [name, source] of pairs) {
    assert.ok(fs.readFileSync(path.join(SRC, name)).equals(fs.readFileSync(source)), name);
  }
});

test('המניפסט: שם עד 14 תווים וזהה לכותרת הטאב, בלי רשת', () => {
  const m = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.json'), 'utf8'));
  assert.ok([...m.name].length <= 14);
  assert.equal(m.name, m.contributes.toolTab.title);
  assert.equal(m.network.enabled, false);
  assert.ok(!m.permissions.includes('library.content.read'));
  assert.match(m.version, /^\d+\.\d+\.\d+$/);
  const app = fs.readFileSync(path.join(SRC, 'app.js'), 'utf8');
  assert.equal(/const VERSION = '([^']+)'/.exec(app)[1], m.version, 'הגרסה ב-app.js');
});

test('הקרדיטים: מהדורה, עורך, גרסת הרישיון והייחוס; ורישיון BSD המלא לעליות', () => {
  const credits = fs.readFileSync(path.join(SRC, 'CREDITS.txt'), 'utf8');
  for (const s of [
    'אבי קדיש', 'CC BY-SA 4.0', 'by-sa/4.0', 'ויקיטקסט',
    'hebcal-leyning', 'Copyright (c) 2020, hebcal', 'BSD 2-Clause',
    'Redistributions in binary form must reproduce', 'IN NO EVENT SHALL THE COPYRIGHT HOLDER',
  ]) {
    assert.ok(credits.includes(s), s);
  }
  // ההערה הפנימית ופסקת קוד אוצריא — אינן בחבילה
  assert.ok(!credits.includes('ממתינה'), 'הערה פנימית');
  assert.ok(!credits.includes('Personal Use License'), 'קוד אוצריא');
  assert.equal(makor.edition.license, 'CC BY-SA 4.0');
  assert.equal(makor.aliyot.license, 'BSD 2-Clause');
});
