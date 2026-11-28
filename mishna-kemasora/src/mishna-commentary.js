/**
 * מפרשים לצד המשנה: הלוגיקה הטהורה (בלי DOM ובלי מארח), לבדיקה ב-node.
 * הנתונים עצמם באים מאוצריא (library.getLinks / getLinkContent) — התוסף אינו נושא נוסח מפרשים.
 * שמות במסד (נבדקו, 63 מסכתות): «ברטנורא על משנה X» · «יכין X» (תפארת ישראל — «יכין ובועז»; חלק «יכין») ·
 * «רמב"ם על משנה X» · «תוספות יום טוב על משנה X» · «בועז על משנה X» ועוד.
 */
(function (root) {
  'use strict';

  /** גרשיים וגרש — לצורה אחת, להשוואת שמות (אוצריא שומרת ״ ו־׳, ולעיתים " ו-'). */
  const norm = (s) => String(s || '').replace(/[״"]/g, '״').replace(/[׳']/g, '׳').replace(/\s+/g, ' ').trim();

  /** «ברטנורא על משנה ברכות» ← «ברטנורא»; «יכין ברכות» ← «יכין». */
  const labelOf = (title) => {
    const t = norm(title);
    if (/^יכין(\s|$)/.test(t)) return 'יכין';
    return t.split(' על ')[0];
  };

  /** ברירות המחדל (הוראת הבעלים): ברטנורא, ו«יכין» של «תפארת ישראל». */
  const DEFAULT_LABELS = [/^ברטנורא$/, /^יכין$/];

  /** המועמדים: מפרשים בלבד (COMMENTARY). targets — כפי ש-getLinkTargetsSummary מחזירה. */
  function candidates(targets) {
    const seen = new Set();
    const out = [];
    for (const t of targets || []) {
      const type = String(t.connectionType || '').toUpperCase();
      if (type !== 'COMMENTARY') continue;
      if (seen.has(t.targetTitle)) continue;
      seen.add(t.targetTitle);
      out.push({ title: t.targetTitle, label: labelOf(t.targetTitle), count: t.linkCount || 0, type });
    }
    return out;
  }

  /** התוויות הנבחרות: בחירת המשתמש, ובלעדיה — ברירת המחדל; רק מה שקיים על המסכת. */
  function selected(cands, userPick) {
    if (Array.isArray(userPick)) return userPick.filter((l) => cands.some((c) => c.label === l));
    const out = [];
    for (const re of DEFAULT_LABELS) {
      const hit = cands.find((c) => re.test(c.label) && !out.includes(c.label));
      if (hit) out.push(hit.label);
    }
    return out;
  }

  /** שם התצוגה של המפרש: «יכין» — «יכין (תפארת ישראל)». */
  const displayLabel = (label) => (label === 'יכין' ? 'יכין (תפארת ישראל)' : label);

  /** משאיר רק עיצוב עדין (b, i, u, small, big, br); כל השאר — הטקסט בלבד. */
  function sanitize(html) {
    const allowed = new Set(['b', 'i', 'u', 'small', 'big', 'br']);
    return String(html == null ? '' : html)
      .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (m, tag) => {
        const t = tag.toLowerCase();
        if (!allowed.has(t)) return '';
        return t === 'br' ? '<br>' : (m.startsWith('</') ? `</${t}>` : `<${t}>`);
      })
      .replace(/<(?![/]?(?:b|i|u|small|big|br)>)/g, '&lt;');
  }

  const api = { norm, labelOf, candidates, selected, displayLabel, sanitize, DEFAULT_LABELS };
  root.MishnaCommentary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
