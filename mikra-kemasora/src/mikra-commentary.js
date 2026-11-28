/**
 * מפרשים לצד הכתוב: הלוגיקה הטהורה (בלי DOM ובלי מארח), לבדיקה ב-node.
 * הנתונים עצמם באים מאוצריא (library.getLinks / getLinkContent) — התוסף אינו נושא נוסח מפרשים.
 */
(function (root) {
  'use strict';

  /** גרשיים וגרש — לצורה אחת, להשוואת שמות (אוצריא שומרת ״ ו־׳). */
  const norm = (s) => String(s || '').replace(/[״"]/g, '״').replace(/[׳']/g, '׳').replace(/\s+/g, ' ').trim();

  /** «רש״י על בראשית» ← «רש״י». */
  const labelOf = (title) => norm(title).split(' על ')[0];

  /** ברירות המחדל לפי חלק: תרגום ורש"י בתורה; מצודת דוד ומצודת ציון בנביאים ובכתובים. */
  const DEFAULT_LABELS = {
    'תורה': [/^תרגום אונקלוס/, /^רש״י$/],
    'נביאים': [/^מצודת דוד/, /^מצודת ציון/],
    'כתובים': [/^מצודת דוד/, /^מצודת ציון/],
  };

  /** המועמדים: מפרשים ותרגומים בלבד. targets — כפי ש-getLinkTargetsSummary מחזירה. */
  function candidates(targets) {
    const seen = new Set();
    const out = [];
    for (const t of targets || []) {
      const type = String(t.connectionType || '').toUpperCase();
      if (type !== 'COMMENTARY' && type !== 'TARGUM') continue;
      if (seen.has(t.targetTitle)) continue;
      seen.add(t.targetTitle);
      out.push({ title: t.targetTitle, label: labelOf(t.targetTitle), count: t.linkCount || 0, type });
    }
    return out;
  }

  /** התוויות הנבחרות: בחירת המשתמש לחלק, ובלעדיה — ברירת המחדל; רק מה שקיים על הספר. */
  function selected(cands, section, userPick) {
    const labels = Array.isArray(userPick) ? userPick : null;
    if (labels) return labels.filter((l) => cands.some((c) => c.label === l));
    const out = [];
    for (const re of DEFAULT_LABELS[section] || []) {
      const hit = cands.find((c) => re.test(c.label) && !out.includes(c.label));
      if (hit) out.push(hit.label);
    }
    return out;
  }

  /** גופן הכתיבה לפי המפרש: רש"י — «רש"י אמיתי»; השאר — פרנק של אוצריא. */
  const fontKind = (label) => (label === 'רש״י' ? 'rashi' : 'frank');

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

  const api = { norm, labelOf, candidates, selected, fontKind, sanitize, DEFAULT_LABELS };
  root.MikraCommentary = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
