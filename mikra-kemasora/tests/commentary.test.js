'use strict';
const assert = require('assert');
const path = require('path');
const CM = require(path.join(__dirname, '..', 'src', 'mikra-commentary.js'));

const torah = [
  { targetTitle: 'רש״י על בראשית', connectionType: 'COMMENTARY', linkCount: 9 },
  { targetTitle: 'תרגום אונקלוס על בראשית', connectionType: 'TARGUM', linkCount: 9 },
  { targetTitle: 'רמב״ן על בראשית', connectionType: 'COMMENTARY', linkCount: 9 },
  { targetTitle: 'מראי מקומות על בראשית', connectionType: 'REFERENCE', linkCount: 9 },
];
const cands = CM.candidates(torah);
assert.deepEqual(cands.map((c) => c.label), ['רש״י', 'תרגום אונקלוס', 'רמב״ן'], 'הפניות אינן מפרשים');
assert.deepEqual(CM.selected(cands, 'תורה'), ['תרגום אונקלוס', 'רש״י'], 'ברירת מחדל בתורה: תרגום ורש"י');
assert.deepEqual(CM.selected(cands, 'נביאים'), [], 'מה שאינו על הספר — אינו נבחר');
const nach = CM.candidates([
  { targetTitle: 'מצודת ציון על ישעיהו', connectionType: 'COMMENTARY' },
  { targetTitle: 'מצודת דוד על ישעיהו', connectionType: 'COMMENTARY' },
]);
assert.deepEqual(CM.selected(nach, 'נביאים'), ['מצודת דוד', 'מצודת ציון']);
assert.deepEqual(CM.selected(nach, 'כתובים'), ['מצודת דוד', 'מצודת ציון']);
assert.deepEqual(CM.selected(cands, 'תורה', ['רמב״ן', 'לא קיים']), ['רמב״ן'], 'בחירת המשתמש גוברת');
assert.equal(CM.fontKind('רש״י'), 'rashi');
assert.equal(CM.fontKind('תרגום אונקלוס'), 'frank');
assert.equal(CM.sanitize('<b>א</b><script>x</script><a href="u">ב</a><br/>'), '<b>א</b>xב<br>');
console.log('commentary.test.js — עבר');
