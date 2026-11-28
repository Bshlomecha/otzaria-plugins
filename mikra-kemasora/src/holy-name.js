/**
 * החלפת שם הוי"ה בתצוגה ובמסמכים: «ידוד» (ה' ← ד'), «יקוק» (ה' ← ק') או «ה'».
 *
 * אותו כלל זיהוי כמו באוצריא (lib/utils/text/text_manipulation.dart):
 *   - י, ה, ו, ה, ואחרי כל אות סימני ניקוד וטעמים (Mn) בכל מספר.
 *   - עד שתי אותיות שימוש לפני השם מותרות ("לַיהוה", "וּבַיהוה"); שלוש אותיות
 *     עבריות רצופות לפני השם — זו מילה אחרת ("ויגביהוהו"), ואינה מוחלפת.
 *   - ביקוק ובידוד הניקוד והטעמים נשמרים, ורק שתי אותיות ה' מתחלפות.
 *
 * אפשר להמיר גם צורה שכבר הוחלפה: למשל «יקוק» קיים במסמך ← «ידוד».
 *
 * מודול עצמאי: Node (require), דף של תוסף (window.HolyName), מאקרו או סקריפט.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HolyName = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const TARGET_LETTER = { dalet: 'ד', kuf: 'ק' };
  const ALL_SOURCES = ['ה', 'ק', 'ד'];
  const MARK = /\p{Mn}/u;

  function isHebrewLetter(ch) {
    const c = ch.charCodeAt(0);
    return c >= 0x05d0 && c <= 0x05ea;
  }

  /** שלוש אותיות עבריות רצופות לפני [start] (בדילוג על סימנים) — כמו באוצריא. */
  function hasThreeLettersBefore(text, start) {
    let letters = 0;
    for (let i = start - 1; i >= 0; i--) {
      const ch = text[i];
      if (isHebrewLetter(ch)) {
        if (++letters >= 3) return true;
        continue;
      }
      if (MARK.test(ch)) continue;
      break;
    }
    return false;
  }

  /**
   * מופעי שם הוי"ה בטקסט. [sources] — אילו צורות לזהות: 'ה' (השם ככתבו),
   * 'ק' (יקוק), 'ד' (ידוד). מחזיר לכל מופע את גבולותיו, את האות שבו, ואת
   * מיקומי שתי האותיות המתחלפות — כדי שמאקרו יוכל להחליף אות-אות במקומה
   * ולשמור כך על העיצוב.
   */
  function findHolyNames(text, sources) {
    const allowed = (sources || ['ה']).filter((s) => ALL_SOURCES.includes(s));
    const pattern = /י(\p{Mn}*)([הקד])(\p{Mn}*)ו(\p{Mn}*)\2(\p{Mn}*)/gu;
    const found = [];
    let m;
    while ((m = pattern.exec(text)) !== null) {
      const letter = m[2];
      if (!allowed.includes(letter)) {
        pattern.lastIndex = m.index + 1;
        continue;
      }
      if (hasThreeLettersBefore(text, m.index)) continue;
      const second = m.index + 1 + m[1].length;
      const fourth = second + 1 + m[3].length + 1 + m[4].length;
      found.push({
        start: m.index,
        end: m.index + m[0].length,
        letter,
        letterPositions: [second, fourth],
      });
    }
    return found;
  }

  /**
   * מחליף את שם הוי"ה בכל הטקסט.
   * options:
   *   style    'dalet' (ברירת מחדל: ידוד) | 'kuf' (יקוק) | 'heh' (ה')
   *   sources  אילו צורות להמיר; ברירת המחדל: השם ככתבו וגם הצורה החלופית
   *            האחרת (לידוד: יהוה ויקוק; ליקוק: יהוה וידוד; לה': יהוה בלבד)
   */
  function replaceHolyNames(text, options) {
    const opts = Object.assign({ style: 'dalet' }, options || {});
    const source = String(text);
    const target = TARGET_LETTER[opts.style];
    const sources =
      opts.sources ||
      (opts.style === 'heh' ? ['ה'] : ALL_SOURCES.filter((s) => s !== target));
    const matches = findHolyNames(source, sources);
    if (matches.length === 0) return source;
    let out = '';
    let cursor = 0;
    for (const match of matches) {
      out += source.slice(cursor, match.start);
      if (opts.style === 'heh') {
        out += "ה'";
      } else {
        const chars = Array.from(source.slice(match.start, match.end));
        // אינדקסים יחסיים בתוך המופע (כל התווים כאן ביחידת UTF-16 אחת).
        for (const pos of match.letterPositions) chars[pos - match.start] = target;
        out += chars.join('');
      }
      cursor = match.end;
    }
    return out + source.slice(cursor);
  }

  return { replaceHolyNames, findHolyNames, hasThreeLettersBefore };
});
