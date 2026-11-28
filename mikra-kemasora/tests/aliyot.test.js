// העליות בחבילה (data/divisions.js) זהות לקובץ של hebcal-leyning, עלייה עלייה:
// 54 פרשות בודדות בסדרן, שבע עליות לכל אחת, פסוק פתיחה ופסוק סיום.
// הקובץ של hebcal נמצא בתיקיית הממיר (third_party), ואינו נארז.
// הפעלה: node tests/aliyot.test.js
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const SRC = path.join(__dirname, '..', 'src');
const HEBCAL = path.join(__dirname, '..', '..', 'ממיר ציוני מקור', 'third_party', 'hebcal-leyning', 'aliyot.json');
const TORAH = ['בראשית', 'שמות', 'ויקרא', 'במדבר', 'דברים'];

function packaged() {
  const ctx = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(SRC, 'data', 'divisions.js'), 'utf8'), ctx);
  return ctx.window.MIKRA_DIVISIONS;
}

test('378 העליות בחבילה זהות ל-hebcal-leyning', () => {
  const hebcal = JSON.parse(fs.readFileSync(HEBCAL, 'utf8'));
  const singles = Object.values(hebcal)
    .filter((p) => Number.isInteger(p.num))
    .sort((a, b) => a.num - b.num);
  assert.equal(singles.length, 54);
  const expected = [];
  for (const p of singles) {
    for (const k of ['1', '2', '3', '4', '5', '6', '7']) {
      const [from, to] = p.fullkriyah[k];
      expected.push({ book: TORAH[p.book - 1], from, to });
    }
  }
  const got = [];
  for (const b of packaged().books) {
    for (const a of (b.divisions && b.divisions.aliyot) || []) {
      got.push({ book: b.name, from: a.from, to: a.to });
    }
  }
  assert.equal(got.length, 378);
  assert.deepEqual(got, expected);
});

test('שבע עליות לכל פרשה, בשמות ראשון…שביעי', () => {
  const names = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'ששי', 'שביעי'];
  for (const b of packaged().books) {
    const aliyot = (b.divisions && b.divisions.aliyot) || [];
    for (let i = 0; i < aliyot.length; i += 7) {
      const group = aliyot.slice(i, i + 7);
      assert.equal(new Set(group.map((a) => a.parasha)).size, 1, `${b.name}: פרשה אחת לשבע`);
      // Array.from — מערך של הסביבה הזו, ולא של סביבת ה-vm שבה נטען הקובץ
      assert.deepEqual(Array.from(group, (a) => a.aliyah), names);
    }
  }
});

test('49 העליות בפרשות המחוברות זהות ל-hebcal-leyning, בשבע פרשות', () => {
  const hebcal = JSON.parse(fs.readFileSync(HEBCAL, 'utf8'));
  const pairs = Object.values(hebcal)
    .filter((p) => Array.isArray(p.num) && p.combined)
    .sort((a, b) => a.num[0] - b.num[0]);
  assert.equal(pairs.length, 7);
  const expected = [];
  for (const p of pairs) {
    for (const k of ['1', '2', '3', '4', '5', '6', '7']) {
      const [from, to] = p.fullkriyah[k];
      expected.push({ book: TORAH[p.book - 1], from, to });
    }
  }
  const got = [];
  for (const b of packaged().books) {
    for (const a of (b.divisions && b.divisions.combinedAliyot) || []) {
      got.push({ book: b.name, from: a.from, to: a.to });
    }
  }
  assert.equal(got.length, 49);
  assert.deepEqual(got, expected);
});

test('פרשה מחוברת: שתי פרשות סמוכות, מתחילת הראשונה עד סוף השנייה', () => {
  const names = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'ששי', 'שביעי'];
  let count = 0;
  for (const b of packaged().books) {
    const singles = (b.divisions && b.divisions.aliyot) || [];
    const combined = (b.divisions && b.divisions.combinedAliyot) || [];
    for (let i = 0; i < combined.length; i += 7) {
      const group = combined.slice(i, i + 7);
      const [p1, p2] = Array.from(group[0].parts);
      assert.equal(group[0].parasha, `${p1}־${p2}`);
      assert.ok(group.every((a) => a.parasha === group[0].parasha), b.name);
      assert.deepEqual(Array.from(group, (a) => a.aliyah), names);
      const first = singles.filter((a) => a.parasha === p1);
      const second = singles.filter((a) => a.parasha === p2);
      assert.equal(first.length, 7, p1);
      assert.equal(second.length, 7, p2);
      assert.equal(singles.indexOf(second[0]), singles.indexOf(first[6]) + 1, `${p1} ו${p2} סמוכות`);
      assert.equal(group[0].from, first[0].from, `${group[0].parasha}: התחלה`);
      assert.equal(group[6].to, second[6].to, `${group[0].parasha}: סוף`);
      count++;
    }
  }
  assert.equal(count, 7);
});

test('קריאות מיוחדות (data/readings.js): שני וחמישי וההפטרות — כקובץ של hebcal-leyning', () => {
  const rctx = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(SRC, 'data', 'readings.js'), 'utf8'), rctx);
  vm.runInContext(fs.readFileSync(path.join(SRC, 'data', 'index.js'), 'utf8'), rctx);
  // מערכים מסביבת vm אינם שווים בקפדנות למערכים רגילים — העתקה דרך JSON
  const R = JSON.parse(JSON.stringify(rctx.window.MIKRA_READINGS));
  const titles = new Set(Array.from(rctx.window.MIKRA_INDEX, (b) => b.title));
  const hebcal = JSON.parse(fs.readFileSync(HEBCAL, 'utf8'));
  const singles = Object.values(hebcal).filter((v) => Number.isInteger(v.num)).sort((a, b) => a.num - b.num);

  assert.equal(R.weekday.length, 54);
  R.weekday.forEach((w, i) => {
    assert.deepEqual(w.aliyot, ['1', '2', '3'].map((k) => singles[i].weekday[k].slice(0, 2)), w.parasha);
    assert.ok(titles.has(w.book), w.book);
  });
  // 54 פרשות, ועוד אחרי מות־קדושים — הפרשה המחוברת היחידה שיש לה הפטרה משלה במקור
  assert.equal(R.haftarot.length, 55);
  assert.equal(R.haftarot[54].parasha, 'אחרי מות־קדושים');
  for (const h of R.haftarot) {
    for (const seg of [...h.ashkenaz, ...h.sefarad]) {
      assert.ok(titles.has(seg.book), `${h.parasha}: ${seg.book}`);
      assert.match(seg.from, /^\d+:\d+$/);
      assert.match(seg.to, /^\d+:\d+$/);
    }
  }
  // שמות: באשכנז שני קטעים בישעיהו, ובספרד — ירמיהו א, א – ב, ג
  const shemot = R.haftarot.find((h) => h.parasha === 'שמות');
  assert.deepEqual(shemot.ashkenaz.map((s) => s.book), ['ישעיהו', 'ישעיהו']);
  assert.deepEqual(shemot.sefarad, [{ book: 'ירמיהו', from: '1:1', to: '2:3' }]);
  assert.equal(R.haftarot.filter((h) => JSON.stringify(h.ashkenaz) !== JSON.stringify(h.sefarad)).length, 16);
});

test('קריאות המועדים (data/readings.js): 78 מועדים, בסדר השנה, וכל הספרים קיימים', () => {
  const rctx = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(SRC, 'data', 'readings.js'), 'utf8'), rctx);
  vm.runInContext(fs.readFileSync(path.join(SRC, 'data', 'index.js'), 'utf8'), rctx);
  const H = JSON.parse(JSON.stringify(rctx.window.MIKRA_READINGS.holidays));
  const titles = new Set(Array.from(rctx.window.MIKRA_INDEX, (b) => b.title));
  assert.equal(H.length, 78);
  assert.deepEqual([...new Set(H.map((h) => h.group))], [
    'ראש השנה ויום הכיפורים', 'סוכות ושמחת תורה', 'חנוכה', 'ארבע פרשיות ופורים',
    'פסח', 'שבועות', 'תעניות', 'ראש חודש ושבתות מיוחדות',
  ]);
  for (const h of H) {
    assert.ok(h.aliyot.length || h.haftara || h.megillah, h.name);
    for (const a of [...h.aliyot, ...(h.alt || [])]) assert.ok(titles.has(a.book), `${h.name}: ${a.book}`);
    if (h.haftara) for (const s of [...h.haftara.ashkenaz, ...h.haftara.sefarad]) assert.ok(titles.has(s.book), `${h.name}: ${s.book}`);
    if (h.megillah) assert.ok(titles.has(h.megillah), h.megillah);
  }
  const yk = H.find((h) => h.name === 'יום הכיפורים — שחרית');
  assert.deepEqual(yk.aliyot.map((a) => a.label), ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'ששי', 'מפטיר']);
  assert.deepEqual(yk.aliyot[6], { label: 'מפטיר', book: 'במדבר', from: '29:7', to: '29:11' });
  assert.deepEqual(yk.haftara.ashkenaz, [{ book: 'ישעיהו', from: '57:14', to: '58:14' }]);
  // פסח יום א: באשכנז שלושה קטעים ביהושע, ובספרד שניים
  const pesach = H.find((h) => h.name === 'פסח — יום א');
  assert.equal(pesach.haftara.ashkenaz.length, 3);
  assert.equal(pesach.haftara.sefarad.length, 2);
  assert.equal(H.find((h) => h.name === 'ליל פורים').megillah, 'אסתר');
  // מה שאינו נלקח
  for (const name of ['יום העצמאות']) assert.ok(!H.some((h) => h.name.includes(name)), name);
});
