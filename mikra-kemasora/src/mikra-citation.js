/**
 * ממיר ציוני מקור: מציון כנדפס (ספר, פרק ופסוק) לציון מקורי אמיתי
 * (פרשה ועלייה), למשל «בראשית א, יג» ← «(פרשת בראשית, ראשון)».
 *
 * מודול עצמאי בלי תלויות: עובד ב-Node (require), בדף של תוסף אוצריא
 * (<script>, כ-window.MikraCitation) ובכל סקריפט או מאקרו שמריץ JavaScript.
 * הנתונים (מספר הפסוקים בכל פרק, והחלוקות המסורתיות) מגיעים מבחוץ, מקובץ
 * data/mikra-divisions.json, כדי שאפשר יהיה להוסיף סדרים או פרשיות בלי לגעת
 * בקוד.
 *
 * כרגע יש חלוקה מסורתית רק בחמשה חומשי תורה (עליות). ציון בספר אחר מזוהה,
 * מאומת, ומדווח כ«אין חלוקה» — בלי להחליף אותו.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MikraCitation = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LETTER_VALUES = {
    'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9,
    'י': 10, 'כ': 20, 'ל': 30, 'מ': 40, 'נ': 50, 'ס': 60, 'ע': 70, 'פ': 80,
    'צ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400,
  };
  const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת'];
  const QUOTES = /['"׳״]/g;

  /** מספר באותיות, בלי גרשיים (15 = טו, 16 = טז). */
  function toHebrewNumeral(n) {
    if (!Number.isInteger(n) || n <= 0 || n >= 500) return String(n);
    let out = HUNDREDS[Math.floor(n / 100)];
    const rest = n % 100;
    if (rest === 15) return out + 'טו';
    if (rest === 16) return out + 'טז';
    return out + TENS[Math.floor(rest / 10)] + ONES[rest % 10];
  }

  /**
   * מספר באותיות או בספרות; null כשאינו מספר בצורתו הקנונית — כך מילה
   * רגילה ("ברא", "רבה") אינה נקראת כמספר.
   */
  function parseNumeral(token) {
    if (token == null) return null;
    const plain = String(token).replace(QUOTES, '');
    if (/^\d{1,3}$/.test(plain)) {
      const n = Number(plain);
      return n > 0 ? n : null;
    }
    let total = 0;
    for (const ch of plain) {
      const v = LETTER_VALUES[ch];
      if (v === undefined) return null;
      total += v;
    }
    return total > 0 && toHebrewNumeral(total) === plain ? total : null;
  }

  function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  /** שם ספר לביטוי: גרש וגרשיים בשתי צורותיהם, ורווח גמיש. */
  function namePattern(name) {
    return escapeRegExp(name)
      .replace(/'/g, "['׳]")
      .replace(/"/g, '["״]')
      .replace(/ /g, '\\s+');
  }

  function normalizeName(name) {
    return name
      .replace(/׳/g, "'")
      .replace(/״/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const HEB = 'א-ת';
  const NUM = `(?:\\d{1,3}|[${HEB}]{1,4}(?:["״][${HEB}])?['׳]?)`;
  const SEP = `(?:\\s*[,:]\\s*|\\s+)`;
  const CHAPTER_WORD = `(?:(?:פרק|פ['׳])\\s*)?`;
  const VERSE_WORD = `(?:(?:פסוק|פס['׳])\\s*)?`;
  const DASH = `\\s*[-–—־]\\s*`;

  /**
   * תבניות הציון בשמן. כל אחת היא צירוף של הבחירות שהלומד בוחר: שם הספר (בלי,
   * «בראשית», «ספר בראשית»), הפרשה (עם המילה «פרשת» או בלעדיה), והעלייה.
   */
  const STYLE_PARTS = {
    parasha: { book: 'none', parasha: true, parashaWord: true, aliyah: true }, //            פרשת נח, שני
    book_parasha: { book: 'name', parasha: true, parashaWord: true, aliyah: true }, //       בראשית, פרשת נח, שני
    sefer_parasha: { book: 'sefer', parasha: true, parashaWord: true, aliyah: true }, //     ספר בראשית, פרשת נח, שני
    short: { book: 'none', parasha: true, parashaWord: false, aliyah: true }, //             נח, שני
    parasha_only: { book: 'none', parasha: true, parashaWord: true, aliyah: false }, //      פרשת נח
    book_parasha_only: { book: 'name', parasha: true, parashaWord: true, aliyah: false }, // בראשית, פרשת נח
    sefer_parasha_only: { book: 'sefer', parasha: true, parashaWord: true, aliyah: false }, // ספר בראשית, פרשת נח
  };
  const STYLES = Object.keys(STYLE_PARTS);

  /**
   * שם של תבנית, או צירוף { book, parasha, parashaWord, aliyah } ← צירוף שלם.
   * בלי פרשה ובלי עלייה אין ציון — ולכן אז הפרשה מוצגת.
   */
  function styleOf(style) {
    if (style && typeof style === 'object') {
      const s = {
        book: ['none', 'name', 'sefer'].includes(style.book) ? style.book : 'none',
        parasha: style.parasha !== false,
        parashaWord: style.parashaWord !== false,
        aliyah: style.aliyah !== false,
      };
      if (!s.parasha && !s.aliyah) s.parasha = true;
      return s;
    }
    return STYLE_PARTS[style] || STYLE_PARTS.parasha;
  }

  /**
   * יוצר ממיר מנתוני החלוקות (התוכן של data/mikra-divisions.json).
   */
  function create(data) {
    if (!data || !Array.isArray(data.books)) {
      throw new Error('נתוני חלוקות חסרים או פגומים');
    }
    const byName = new Map();
    const names = [];
    for (const book of data.books) {
      for (const name of [book.name, ...(book.aliases || [])]) {
        byName.set(normalizeName(name), book);
        names.push(name);
      }
    }
    // הארוך קודם: «שמואל א» לפני «שמ'», «דברי הימים א» לפני «דברים».
    names.sort((a, b) => b.length - a.length);
    const bookAlt = names.map(namePattern).join('|');
    const base =
      `(?<![${HEB}])(${bookAlt})(?:\\s*,\\s*|\\s+)${CHAPTER_WORD}(${NUM})` +
      `${SEP}${VERSE_WORD}(${NUM})`;
    const pattern = new RegExp(
      `${base}(?:${DASH}(${NUM})(?:${SEP}(${NUM}))?)?(?![${HEB}])`,
      'gu',
    );
    // ציון עם אות שימוש לפני שם הספר («ובראשית א, ב», «כבר' א, ב»): אינו
    // מוחלף אוטומטית (ההחלפה הייתה משבשת את המשפט), אלא מדווח לבדיקה ידנית.
    const prefixedPattern = new RegExp(
      `(?<![${HEB}])[ובכלמהש]{1,2}(${bookAlt})(?:\\s*,\\s*|\\s+)` +
        `${CHAPTER_WORD}(${NUM})${SEP}${VERSE_WORD}(${NUM})(?![${HEB}])`,
      'gu',
    );
    // אותו ציון בלי טווח, במיקום נתון — כשמה שאחרי המקף אינו מספר
    // («בראשית א, יג - והוא»), הציון עצמו עדיין תקף.
    const singlePattern = new RegExp(`${base}(?![${HEB}])`, 'uy');

    /** ההתאמה [m], ואם הטווח שבה אינו תקף — אותה התאמה בלעדיו. */
    function resolveMatch(source, m) {
      const ref = refFromMatch(m);
      if (ref || m[4] == null) return { match: m, ref };
      // אחרי המקף מספרים — זה טווח, והוא שגוי (הפוך או מחוץ לספר): הציון כולו
      // אינו תקף, ואין לנחש.
      const endIsNumber =
        parseNumeral(m[4]) != null && (m[5] == null || parseNumeral(m[5]) != null);
      if (endIsNumber) return { match: m, ref: null };
      singlePattern.lastIndex = m.index;
      const single = singlePattern.exec(source);
      if (!single) return { match: m, ref: null };
      return { match: single, ref: refFromMatch(single) };
    }

    function bookOf(name) {
      return byName.get(normalizeName(name)) || null;
    }

    function validVerse(book, chapter, verse) {
      return (
        chapter >= 1 &&
        chapter <= book.verses.length &&
        verse >= 1 &&
        verse <= book.verses[chapter - 1]
      );
    }

    /** הפסוק כמספר רץ להשוואה. */
    function key(chapter, verse) {
      return chapter * 1000 + verse;
    }

    function parsePoint(text) {
      const [c, v] = String(text).split(':').map(Number);
      return key(c, v);
    }

    /** העלייה (עם הפרשה) שהפסוק בתוכה, או null. */
    function aliyahOf(book, chapter, verse) {
      const aliyot = book.divisions && book.divisions.aliyot;
      if (!aliyot) return null;
      const k = key(chapter, verse);
      for (let i = 0; i < aliyot.length; i++) {
        const a = aliyot[i];
        if (k >= parsePoint(a.from) && k <= parsePoint(a.to)) {
          return { parasha: a.parasha, aliyah: a.aliyah, index: i };
        }
      }
      return null;
    }

    /**
     * ציון כנדפס בודד ← אובייקט. «בראשית א, יג», «בראשית פרק א פסוק יג»,
     * «בר' א:יג», «בראשית א, יג-טו», «בראשית א, יג – ב, ג».
     * null כשאינו ציון תקין.
     */
    function parseReference(text) {
      const source = String(text).trim();
      pattern.lastIndex = 0;
      const m = pattern.exec(source);
      if (!m || m.index !== 0) return null;
      return resolveMatch(source, m).ref;
    }

    function refFromMatch(m) {
      const book = bookOf(m[1]);
      if (!book) return null;
      const chapter = parseNumeral(m[2]);
      const verse = parseNumeral(m[3]);
      if (chapter == null || verse == null) return null;
      if (!validVerse(book, chapter, verse)) return null;
      let toChapter = chapter;
      let toVerse = verse;
      if (m[4] != null && m[5] != null) {
        toChapter = parseNumeral(m[4]);
        toVerse = parseNumeral(m[5]);
      } else if (m[4] != null) {
        toVerse = parseNumeral(m[4]);
      }
      if (toChapter == null || toVerse == null) return null;
      if (!validVerse(book, toChapter, toVerse)) return null;
      if (key(toChapter, toVerse) < key(chapter, verse)) return null;
      return {
        book: book.name,
        chapter,
        verse,
        toChapter,
        toVerse,
        isRange: toChapter !== chapter || toVerse !== verse,
      };
    }

    /**
     * הציון המסורתי של [ref]: { from, to } של העליות, או null כשאין לספר
     * חלוקה מסורתית (כרגע: מחוץ לתורה).
     */
    function traditionalOf(ref) {
      const book = bookOf(ref.book);
      if (!book) return null;
      const from = aliyahOf(book, ref.chapter, ref.verse);
      const to = aliyahOf(book, ref.toChapter, ref.toVerse);
      if (!from || !to) return null;
      return { book: book.name, from, to };
    }

    function part(s, book, a, withBook) {
      const pieces = [];
      if (withBook && s.book !== 'none') pieces.push(`${s.book === 'sefer' ? 'ספר ' : ''}${book}`);
      if (s.parasha) pieces.push(s.parashaWord ? `פרשת ${a.parasha}` : a.parasha);
      if (s.aliyah) pieces.push(a.aliyah);
      return pieces.join(', ');
    }

    /**
     * טקסט הציון המסורתי, בלי סוגריים. [style] — שם של תבנית (STYLES), או
     * צירוף שהלומד בוחר: { book: 'none' | 'name' | 'sefer', parasha,
     * parashaWord, aliyah }.
     */
    function formatTraditional(trad, style) {
      const s = styleOf(style);
      const { from, to, book } = trad;
      if (from.index === to.index) return part(s, book, from, true);
      if (from.parasha === to.parasha) {
        // בלי עלייה: טווח בתוך פרשה אחת הוא הפרשה עצמה.
        if (!s.aliyah) return part(s, book, from, true);
        return `${part(s, book, from, true)}–${to.aliyah}`;
      }
      // טווח שחוצה פרשות: שמות הפרשות תמיד מוצגים («שביעי – ראשון» בלבד אינו אומר כלום).
      const withParasha = Object.assign({}, s, { parasha: true });
      return `${part(withParasha, book, from, true)} – ${part(withParasha, book, to, false)}`;
    }

    /**
     * ציון כנדפס בודד ← ציון מסורתי (טקסט), או null.
     * convertReference('בראשית א, יג') === 'פרשת בראשית, ראשון'
     */
    function convertReference(text, options) {
      const ref = parseReference(text);
      if (!ref) return null;
      const trad = traditionalOf(ref);
      return trad ? formatTraditional(trad, (options || {}).style) : null;
    }

    /**
     * ציון של פרק בלי פסוק, רק בצורה של ציון: בתוך סוגריים («(בראשית א)»,
     * «(בראשית פרק א)»), או עם המילה «פרק» («בראשית פרק א'»). שם ספר ואות אחת
     * בפרוזה חופשית אינם מזוהים.
     */
    const chapterPattern = new RegExp(
      `\\(\\s*(${bookAlt})(?:\\s*,\\s*|\\s+)${CHAPTER_WORD}(${NUM})\\s*\\)` +
        `|(?<![${HEB}])(${bookAlt})(?:\\s*,\\s*|\\s+)(?:פרק|פ['׳])\\s*(${NUM})(?![${HEB}\\d])`,
      'gu',
    );

    /** מובאה במירכאות שצמודה לפני [index] (אחרי רווח, פסיק או נקודתיים), או null. */
    function quoteBefore(source, index) {
      let i = index - 1;
      while (i >= 0 && /[ \t,:–—-]/.test(source[i])) i--;
      const close = source[i];
      const openers = { '»': '«', '”': '“„', '"': '"', '״': '״' };
      if (!(close in openers)) return null;
      const from = Math.max(0, i - 400);
      for (let j = i - 1; j >= from; j--) {
        if (source[j] === '\n') return null;
        if (openers[close].includes(source[j])) {
          const text = source.slice(j + 1, i).trim();
          return text ? { text, start: j, end: i + 1 } : null;
        }
      }
      return null;
    }

    /**
     * ממיר את כל הציונים שבטקסט שלם. מחזיר את הטקסט החדש, את ההחלפות
     * (עם מיקומן בטקסט המקורי), ואת הציונים שזוהו ולא הוחלפו ומדוע.
     *
     * options:
     *   style     'parasha' (ברירת מחדל: «פרשת בראשית, ראשון»),
     *             'book_parasha' («בראשית, פרשת בראשית, ראשון»),
     *             'short' («בראשית, ראשון»),
     *             'parasha_only' («פרשת בראשית», בלי עלייה),
     *             'book_parasha_only' («בראשית, פרשת בראשית»), 'sefer_parasha' ו-
     *             'sefer_parasha_only' («ספר בראשית, …»); או צירוף
     *             { book: 'none'|'name'|'sefer', parashaWord, aliyah }
     *   mode      'replace' (ברירת מחדל) — הציון המסורתי במקום הנדפס;
     *             'append' — הנדפס נשאר והמסורתי אחריו בסוגריים
     *   brackets  'auto' (ברירת מחדל) — סוגריים אלא אם הציון כבר בתוך סוגריים;
     *             'always' | 'never'
     *   locate    רשות: (ספר, פרק, מובאה) ← מספרי הפסוקים שבהם המובאה נמצאת.
     *             בלעדיה, ציון של פרק בלי פסוק מומר כציון של פרק.
     *   choices   רשות: { [מיקום הציון]: מספר פסוק | 'chapter' } — הכרעת המשתמש
     *             בציון שלא הוכרע.
     *   nach      רשות: 'book' — בספר שאין לו עדיין חלוקה מסורתית (נביאים וכתובים,
     *             עד שיהיו סדרים): שם הספר בלבד, «(ישעיהו)»; ובתבנית «ספר» —
     *             «(ספר ישעיהו)». בלעדיה — הציון נשאר כמות שהוא (no-divisions).
     *   bookName  רשות: שם הספר במסד ← השם שיוצג («שמואל א» ← «שמואל»).
     */
    function convertText(text, options) {
      const opts = Object.assign(
        { style: 'parasha', mode: 'replace', brackets: 'auto', locate: null, choices: null },
        options || {},
      );
      const source = String(text);
      const replacements = [];
      const skipped = [];
      const taken = [];
      const invalid = [];
      const overlaps = (s, e) => taken.some(([a, b]) => s < b && e > a);

      function emit(start, original, ref, trad, kind) {
        emitCitation(start, original, ref, formatTraditional(trad, opts.style), kind);
      }

      /** שם הספר בלבד — לספר שאין לו חלוקה (nach: 'book'). */
      function emitBook(start, original, ref) {
        const name = typeof opts.bookName === 'function' ? opts.bookName(ref.book) || ref.book : ref.book;
        const citation = styleOf(opts.style).book === 'sefer' ? `ספר ${name}` : name;
        emitCitation(start, original, ref, citation, 'book');
      }
      const bookOnly = (book) => opts.nach === 'book' && !(book && book.divisions && book.divisions.aliyot);

      function emitCitation(start, original, ref, citation, kind) {
        const end = start + original.length;
        const ownParens = original.startsWith('(') && original.endsWith(')');
        const enclosed =
          ownParens ||
          (source[start - 1] === '(' && source[end] === ')' && opts.mode === 'replace');
        const wrap =
          ownParens ||
          opts.brackets === 'always' ||
          (opts.brackets === 'auto' && !enclosed) ||
          opts.mode === 'append';
        const inner = wrap ? `(${citation})` : citation;
        const replacement = opts.mode === 'append' ? `${original} ${inner}` : inner;
        replacements.push({ index: start, length: original.length, original, replacement, ref, citation, kind });
        taken.push([start, end]);
      }

      pattern.lastIndex = 0;
      let m;
      while ((m = pattern.exec(source)) !== null) {
        const resolved = resolveMatch(source, m);
        const original = resolved.match[0];
        const start = m.index;
        const end = start + original.length;
        pattern.lastIndex = end;
        const ref = resolved.ref;
        if (!ref) {
          // ציון של פסוק שאינו תקין עשוי להיות ציון של פרק («בראשית פרק ב׳
          // נאמר», «ויקרא פ' יט»). הוא נבדק קודם כפרק, ורק אם אינו כזה —
          // מדווח כלא תקין. מילה שבמקום הפסוק אינה מספר: אין כאן ציון כלל.
          if (parseNumeral(resolved.match[3]) != null) invalid.push({ index: start, end, original });
          continue;
        }
        taken.push([start, end]);
        if (bookOnly(bookOf(ref.book))) {
          emitBook(start, original, ref);
          continue;
        }
        const trad = traditionalOf(ref);
        if (!trad) {
          skipped.push({ index: start, original, reason: 'no-divisions', ref });
          continue;
        }
        emit(start, original, ref, trad, 'verse');
      }

      // ציון של פרק בלי פסוק: איתור הפסוק לפי המובאה, ובלעדיה — ציון של פרק.
      chapterPattern.lastIndex = 0;
      let c;
      while ((c = chapterPattern.exec(source)) !== null) {
        const original = c[0];
        const start = c.index;
        const end = start + original.length;
        if (overlaps(start, end)) continue;
        const book = bookOf(c[1] || c[3]);
        const chapter = parseNumeral(c[2] || c[4]);
        if (!book || chapter == null) continue;
        taken.push([start, end]);
        if (chapter > book.verses.length) {
          skipped.push({ index: start, original, reason: 'invalid' });
          continue;
        }
        if (bookOnly(book)) {
          // שם הספר בלבד: אין צורך לאתר את הפסוק
          emitBook(start, original, { book: book.name, chapter, verse: 1, toChapter: chapter, toVerse: book.verses[chapter - 1], isRange: true, wholeChapter: true });
          continue;
        }
        const last = book.verses[chapter - 1];
        const choice = opts.choices ? opts.choices[start] : undefined;
        let verse = null;
        if (Number.isInteger(choice) && choice >= 1 && choice <= last) {
          verse = choice;
        } else if (choice !== 'chapter' && typeof opts.locate === 'function') {
          const quote = quoteBefore(source, start);
          if (quote) {
            const found = (opts.locate(book.name, chapter, quote.text) || [])
              .filter((v) => Number.isInteger(v) && v >= 1 && v <= last);
            if (found.length !== 1) {
              skipped.push({
                index: start,
                original,
                reason: found.length ? 'ambiguous' : 'not-found',
                candidates: found,
                quote: quote.text,
                ref: { book: book.name, chapter },
              });
              continue;
            }
            verse = found[0];
          }
        }
        const ref = verse
          ? { book: book.name, chapter, verse, toChapter: chapter, toVerse: verse, isRange: false }
          : { book: book.name, chapter, verse: 1, toChapter: chapter, toVerse: last, isRange: true, wholeChapter: true };
        const trad = traditionalOf(ref);
        if (!trad) {
          skipped.push({ index: start, original, reason: 'no-divisions', ref });
          continue;
        }
        emit(start, original, ref, trad, verse ? 'located' : 'chapter');
      }

      for (const v of invalid) {
        if (!overlaps(v.index, v.end)) skipped.push({ index: v.index, original: v.original, reason: 'invalid' });
      }

      replacements.sort((a, b) => a.index - b.index);
      let out = '';
      let cursor = 0;
      for (const r of replacements) {
        out += source.slice(cursor, r.index) + r.replacement;
        cursor = r.index + r.length;
      }
      out += source.slice(cursor);

      prefixedPattern.lastIndex = 0;
      let p;
      while ((p = prefixedPattern.exec(source)) !== null) {
        // רק ציון אמיתי (ספר, פרק ופסוק קיימים) — לא «ובראשית רבה».
        const book = bookOf(p[1]);
        const chapter = parseNumeral(p[2]);
        const verse = parseNumeral(p[3]);
        if (book && chapter && verse && validVerse(book, chapter, verse)) {
          skipped.push({ index: p.index, original: p[0], reason: 'prefixed' });
        }
      }
      skipped.sort((a, b) => a.index - b.index);
      return { text: out, replacements, skipped };
    }

    return {
      parseReference,
      traditionalOf,
      formatTraditional,
      convertReference,
      convertText,
      books: data.books.map((b) => b.name),
    };
  }

  /**
   * נרמול לחיפוש מובאה בפסוק (כלל 448): בלי ניקוד וטעמים, אותיות סופיות
   * מקופלות, גרש וגרשיים אל הריק, ושאר הפיסוק (ובו המקף) אל רווח. שם הוי"ה
   * («יקוק», «ידוד», «ה'») ו«אלקים» מאוחדים עם צורתם בכתוב.
   */
  function normalizeForSearch(text) {
    return String(text)
      .normalize('NFKD')
      .replace(/[\u0591-\u05BD\u05BF\u05C1\u05C2\u05C4\u05C5\u05C7]/g, '')
      .replace(/(^|[^\u05D0-\u05EA])([\u05D5\u05D1\u05DB\u05DC\u05DE\u05E9]{0,2})ה['׳](?![\u05D0-\u05EA])/g, '$1$2יהוה')
      .replace(/['"׳״]/g, '')
      .replace(/[^\u05D0-\u05EA\d]+/g, ' ')
      .replace(/[\u05DA\u05DD\u05DF\u05E3\u05E5]/g, (ch) => ({ 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' })[ch])
      .replace(/י([\u05D4\u05E7\u05D3])ו\1/g, 'יהוה')
      .replace(/אלו?ק(?=י)/g, 'אלה')
      .replace(/\s+/g, ' ')
      .trim();
  }

  return { create, parseNumeral, toHebrewNumeral, normalizeForSearch, STYLES };
});
