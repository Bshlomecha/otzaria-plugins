// בדיקה ל-mishna-commentary.js (node --test). טרם הורצה — אין node במחשב; הלוגיקה נבדקה בדפדפן (build/comm-test.html).
const test = require('node:test');
const assert = require('node:assert');
const CM = require('../src/mishna-commentary.js');

test('שמות מפרשים לפי מסד אוצריא', () => {
  assert.strictEqual(CM.labelOf('ברטנורא על משנה ברכות'), 'ברטנורא');
  assert.strictEqual(CM.labelOf('יכין ברכות'), 'יכין');
  assert.strictEqual(CM.labelOf('רמב"ם על משנה ברכות'), 'רמב״ם');
});

test('ברירת מחדל: ברטנורא ויכין, רק מה שקיים', () => {
  const c = CM.candidates([
    { targetTitle: 'יכין ברכות', connectionType: 'COMMENTARY', linkCount: 300 },
    { targetTitle: 'ברטנורא על משנה ברכות', connectionType: 'COMMENTARY', linkCount: 223 },
    { targetTitle: 'תוספתא ברכות', connectionType: 'RELATED', linkCount: 74 },
  ]);
  assert.deepStrictEqual(CM.selected(c, null), ['ברטנורא', 'יכין']);
  assert.deepStrictEqual(CM.selected(c, ['יכין']), ['יכין']);
});

test('סינון HTML זר', () => {
  assert.strictEqual(CM.sanitize('<b>א</b><script>x</script>'), '<b>א</b>x');
});
