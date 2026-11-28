/**
 * מבנה ספר מקרא כפי ששמור במסד אוצריא, והתצוגה «כמסורה».
 *
 * השורות במסד: שורת ספר (<h1>), שורת פרק (<h2>), ושורת פסוק שמספרו באותיות
 * בתחילתה («(א) ...»), ובסופה, או באמצעה, פתוחה או סתומה.
 *
 * הכללים זהים לתיקון באוצריא עצמה (lib/text_book/utils/mikra_structure.dart),
 * ונבדקים בשני הצדדים באותם וקטורים (tests/vectors):
 *   - הפרק והפסוק אינם בגוף הכתוב. הם עוברים לגליון השמאלי.
 *   - הפרשה והעלייה (בתורה) בגליון הימני.
 *   - הפסקה נחתכת רק בפתוחה, גם כשהפתוחה באמצע פסוק. הסתומה היא ריווח ברצף.
 *
 * תצוגה בלבד: הנוסח, השורות ומזהיהן אינם משתנים. כל פונקציה כאן מקבלת את
 * השורה כמות שהיא, ומחזירה HTML לתצוגה.
 *
 * מודול עצמאי בלי תלויות: ב-Node (require) ובדף (window.MikraStructure).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MikraStructure = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const NUM = "[\\u05D0-\\u05EA'\"\\u05F3\\u05F4]{1,5}";
  const TAGS = /<[^>]*>/g;
  const VERSE_PREFIX_TEXT = new RegExp(`^\\s*\\((${NUM})\\)\\s*`);
  const VERSE_PREFIX_HTML = new RegExp(`^((?:\\s*<[^>]+>)*)\\s*\\(${NUM}\\)\\s*`);
  const CHAPTER_TITLE = new RegExp(`^\\s*\\u05E4\\u05E8\\u05E7\\s+(${NUM})\\s*$`);
  /** פתוחה: הסימון, ואחריו שבירת השורה שבמסד. */
  const PE = /<span class="mam-spi-pe">([^<]*)<\/span>\s*(?:<br\s*\/?>)?/g;
  /** סתומה: הסימון, ואחריו רווחי הריווח שבמסד. */
  const SAMEKH = /<span class="mam-spi-samekh">([^<]*)<\/span>(?:\s|&nbsp;|\u00A0)*/g;
  /** הערת המהדורה: הסימן וההערה שאחריו. */
  const FOOTNOTE_SRC = '<sup class="footnote-marker">[^<]*</sup><i class="footnote">(?:(?!</i>)[\\s\\S])*</i>';
  const FOOTNOTES = new RegExp(FOOTNOTE_SRC, 'g');
  /**
   * פתוחה בסוף הפסוק. אחריה מותרות רק הערות המהדורה, שהן על הפתוחה עצמה
   * («אין פרשה בספרי ספרד ואשכנז»; שמות לג, כג ויקרא ז, כא ו-כז).
   */
  const PE_AT_END = new RegExp(
    `<span class="mam-spi-pe">[^<]*</span>\\s*(?:<br\\s*/?>)?\\s*(?:${FOOTNOTE_SRC}\\s*)*$`,
  );
  const onlyFootnotes = (html) => html.replace(FOOTNOTES, '').trim() === '';

  const LETTER_VALUES = {
    'א': 1, 'ב': 2, 'ג': 3, 'ד': 4, 'ה': 5, 'ו': 6, 'ז': 7, 'ח': 8, 'ט': 9,
    'י': 10, 'כ': 20, 'ל': 30, 'מ': 40, 'נ': 50, 'ס': 60, 'ע': 70, 'פ': 80,
    'צ': 90, 'ק': 100, 'ר': 200, 'ש': 300, 'ת': 400,
  };
  const ONES = ['', 'א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח', 'ט'];
  const TENS = ['', 'י', 'כ', 'ל', 'מ', 'נ', 'ס', 'ע', 'פ', 'צ'];
  const HUNDREDS = ['', 'ק', 'ר', 'ש', 'ת'];

  /** ערך גימטרי של מספר באותיות («יא» = 11); 0 אם אינו מספר. */
  function parseHebrewNumeral(letters) {
    let total = 0;
    for (const ch of String(letters)) total += LETTER_VALUES[ch] || 0;
    return total;
  }

  /** מספר באותיות, בלי גרשיים (15 = טו, 16 = טז). */
  function toHebrewNumeral(n) {
    if (!Number.isInteger(n) || n <= 0 || n >= 500) return String(n);
    const out = HUNDREDS[Math.floor(n / 100)];
    const rest = n % 100;
    if (rest === 15) return out + 'טו';
    if (rest === 16) return out + 'טז';
    return out + TENS[Math.floor(rest / 10)] + ONES[rest % 10];
  }

  function plainText(html) {
    return String(html).replace(TAGS, '').replace(/&nbsp;/g, ' ').trim();
  }

  /** הסרת מספר הפסוק «(א)» מתחילת השורה, בלי לגעת בתגיות שלפניו. */
  function stripVersePrefix(html) {
    return String(html).replace(VERSE_PREFIX_HTML, (m, tags) => tags || '');
  }

  // הסימון נצמד לסוף הפסוק ברווח הקשיח שלפניו במסד (בכל 3,552 הסימונים), ולכן
  // אין מוסיפים לפניו רווח שבור: שורה לא תתחיל ב-{פ} או ב-{ס}.
  const MARK = (sign) => `<span class="mk" data-nocopy>${sign}</span>`;
  // ריווח הסתומה: רווח רגיל ומורחב (word-spacing ב-CSS), ולא תיבה. רווח נבלע
  // כשהשורה נשברת בו; תיבה (inline-block) היתה עוברת לראש השורה הבאה.
  const GAP = '<span class="gap"> </span>';

  /**
   * שורת פסוק לתצוגה רציפה, מחולקת לקטעים בפתוחה שבאמצע הפסוק.
   * כל קטע: { html, endsParagraph }. בדרך כלל קטע אחד; פסוק שיש בו פתוחה
   * באמצעו («פסקא באמצע פסוק») — שניים או יותר.
   *
   * options.marks — להציג את הסימונים {פ} ו-{ס} (ברירת מחדל: כן).
   */
  function versePieces(html, options) {
    const marks = !options || options.marks !== false;
    const body = stripVersePrefix(html);
    const pieces = [];
    let cursor = 0;
    PE.lastIndex = 0;
    let m;
    while ((m = PE.exec(body)) !== null) {
      const end = PE.lastIndex;
      const rest = body.slice(end);
      // פתוחה בסוף הפסוק שאחריה רק הערת מהדורה: ההערה נשארת בסוף הפסוק.
      const tail = rest.trim() !== '' && onlyFootnotes(rest) ? rest : '';
      pieces.push({
        html: body.slice(cursor, m.index) + (marks ? MARK(m[1]) : '') + tail,
        endsParagraph: true,
      });
      cursor = tail ? body.length : end;
      if (tail) break;
    }
    const rest = body.slice(cursor);
    if (pieces.length === 0 || rest.trim() !== '') {
      pieces.push({ html: rest, endsParagraph: false });
    }
    for (const piece of pieces) {
      piece.html = piece.html.replace(SAMEKH, (_, sign) => (marks ? MARK(sign) : '') + GAP);
    }
    return pieces;
  }

  /**
   * ספר מקרא מן המסד: [[lineIndex, id, content], ...].
   * options.divisions — רשומת הספר מנתוני החלוקות (mikra-divisions.json), אם
   * יש לו עליות. options.parts — לספר תצוגה מכמה ספרים (התורה ברצף):
   * [{ offset, count, divisions }], והחלוקות של כל ספר — בתחום שורותיו (הפרק
   * והפסוק חוזרים בכל ספר). מחזיר null כשהשורות אינן במבנה של ספר מקרא.
   */
  function parse(lines, options) {
    const opts = options || {};
    const kinds = [];
    const verses = new Map(); // lineIndex → { chapter, verse }
    const gutter = new Map(); // lineIndex → { chapter: 'א' | null, verse: 'א' }
    const chapters = []; // { chapter, line } — שורת הפרק
    let chapter = 0;
    let chapterAnnounced = true;
    let verseCount = 0;
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i][2];
      const head = raw.trimStart();
      if (head.startsWith('<h1')) {
        kinds.push('book');
        continue;
      }
      const text = plainText(raw);
      if (head.startsWith('<h2')) {
        const match = CHAPTER_TITLE.exec(text);
        chapter = match ? parseHebrewNumeral(match[1]) : chapter + 1;
        chapterAnnounced = false;
        kinds.push('chapter');
        chapters.push({ chapter, line: i });
        continue;
      }
      const match = VERSE_PREFIX_TEXT.exec(text);
      if (!match) {
        kinds.push('other');
        continue;
      }
      const verse = parseHebrewNumeral(match[1]);
      verseCount++;
      kinds.push('verse');
      verses.set(i, { chapter, verse });
      gutter.set(i, {
        chapter: chapterAnnounced ? null : toHebrewNumeral(chapter),
        verse: toHebrewNumeral(verse),
      });
      chapterAnnounced = true;
    }
    if (chapters.length === 0 || verseCount === 0) return null;
    if (kinds.includes('other')) return null;

    // התחומים: הספר כולו, או כל ספר שבספר התצוגה לחוד
    const ranges = (opts.parts && opts.parts.length)
      ? opts.parts.map((part) => ({ from: part.offset, to: part.offset + part.count, divisions: part.divisions }))
      : [{ from: 0, to: lines.length, divisions: opts.divisions }];
    const lineOfIn = (range) => {
      const firstLineOfVerse = new Map();
      for (const [line, cv] of verses) {
        if (line < range.from || line >= range.to) continue;
        const key = cv.chapter * 1000 + cv.verse;
        if (!firstLineOfVerse.has(key)) firstLineOfVerse.set(key, line);
      }
      return (point) => {
        const [c, v] = String(point).split(':').map(Number);
        return firstLineOfVerse.get(c * 1000 + v);
      };
    };
    const divisionList = (key) => ranges.flatMap((range) => {
      const list = (range.divisions && range.divisions.divisions && range.divisions.divisions[key]) || [];
      const lineOf = lineOfIn(range);
      return list.map((a) => ({ a, line: lineOf(a.from) }));
    });

    // הפרשות והעליות: שורת הפסוק שבה כל עלייה מתחילה.
    const divisions = new Map(); // lineIndex → { parasha: string | null, aliyah }
    const parashot = []; // { parasha, line, aliyot: [{ aliyah, line, from, to }] }
    for (const { a, line } of divisionList('aliyot')) {
      if (line === undefined) continue;
      let p = parashot[parashot.length - 1];
      const first = !p || p.parasha !== a.parasha;
      if (first) {
        p = { parasha: a.parasha, line, aliyot: [] };
        parashot.push(p);
      }
      p.aliyot.push({ aliyah: a.aliyah, line, from: a.from, to: a.to });
      divisions.set(line, { parasha: first ? a.parasha : null, aliyah: a.aliyah });
    }
    const divisionStarts = [...divisions.keys()].sort((a, b) => a - b);

    // העליות כשהפרשות מחוברות (בהר־בחוקותי וחברותיה): חלוקה נוספת, לצד הרגילה.
    const combined = new Map(); // lineIndex → { parasha: string | null, aliyah }
    const combinedParashot = []; // כמו parashot, ו-parts: שתי הפרשות
    for (const { a, line } of divisionList('combinedAliyot')) {
      if (line === undefined) continue;
      let p = combinedParashot[combinedParashot.length - 1];
      const first = !p || p.parasha !== a.parasha;
      if (first) {
        p = { parasha: a.parasha, parts: a.parts || [], line, aliyot: [] };
        combinedParashot.push(p);
      }
      p.aliyot.push({ aliyah: a.aliyah, line, from: a.from, to: a.to });
      combined.set(line, { parasha: first ? a.parasha : null, name: a.parasha, aliyah: a.aliyah });
    }

    return {
      kinds,
      chapters,
      parashot,
      combinedParashot,
      /** עלייה של פרשות מחוברות שמתחילה בשורה: { parasha | null, name, aliyah }, או null. */
      combinedAt: (line) => combined.get(line) || null,
      /** פרק ופסוק של שורת פסוק, או null. */
      verseAt: (line) => verses.get(line) || null,
      /** ציון הגליון: { chapter | null, verse }, או null לשורה שאינה פסוק. */
      gutterAt: (line) => gutter.get(line) || null,
      /** פרשה ועלייה שמתחילות בשורה, או null. */
      divisionAt: (line) => divisions.get(line) || null,
      /** הפרשה והעלייה שהשורה בתוכן; null מחוץ לתורה ולפני העלייה הראשונה. */
      citationAt(line) {
        let parasha = null;
        let aliyah = null;
        for (const start of divisionStarts) {
          if (start > line) break;
          const d = divisions.get(start);
          aliyah = d.aliyah;
          parasha = d.parasha || parasha;
        }
        return parasha && aliyah ? { parasha, aliyah } : null;
      },
      /** הפסוק מסתיים בפתוחה: הפסקה נחתכת אחריו. */
      endsParagraph: (line) => kinds[line] === 'verse' && PE_AT_END.test(lines[line][2]),
    };
  }

  /**
   * הפסקאות «כמסורה»: [{ type: 'book', line } | { type: 'paragraph',
   * pieces: [{ line, html, first }] }]. first — הקטע הראשון של השורה (בו
   * ציוני הגליון).
   */
  function paragraphs(lines, structure, options) {
    const out = [];
    let current = null;
    const close = () => {
      if (current && current.pieces.length) out.push(current);
      current = null;
    };
    for (let i = 0; i < lines.length; i++) {
      const kind = structure.kinds[i];
      if (kind === 'book') {
        close();
        out.push({ type: 'book', line: i });
        continue;
      }
      if (kind !== 'verse') continue; // שורת פרק אינה בגוף הכתוב
      const pieces = versePieces(lines[i][2], options);
      pieces.forEach((piece, k) => {
        if (!current) current = { type: 'paragraph', pieces: [] };
        current.pieces.push({ line: i, html: piece.html, first: k === 0 });
        if (piece.endsParagraph) close();
      });
    }
    close();
    return out;
  }

  /** מיקום ה-</span> שסוגר את ה-<span> שמתחיל ב-[start]. */
  function spanEnd(html, start) {
    const re = /<(\/?)span\b[^>]*>/g;
    re.lastIndex = start;
    let depth = 0;
    let m;
    while ((m = re.exec(html)) !== null) {
      depth += m[1] ? -1 : 1;
      if (depth === 0) return re.lastIndex;
    }
    return -1;
  }

  /** התוכן שבתוך <span class="[cls]">…</span> הראשון שב-[html], או null. */
  function spanContent(html, cls) {
    const open = `<span class="${cls}">`;
    const at = html.indexOf(open);
    if (at < 0) return null;
    const end = spanEnd(html, at);
    return end < 0 ? null : html.slice(at + open.length, end - '</span>'.length);
  }

  /**
   * כתיב וקרי «כמסורה»: בגוף הכתוב — הכתיב, בלי סוגריים; והקרי, מנוקד ומוטעם,
   * בגליון הימני (תווית .g-kq בשורה שבה הכתיב). מקף שבין הכתיב לקרי («(יעבור)־
   * [יַעֲבׇר־]») נשאר אחרי הכתיב, שמחובר למילה שאחריו. סדר הכתיב והקרי במסד
   * (כתיב ואחריו קרי, או להפך) אינו משנה.
   *
   * כתיב ולא קרי («(אם)», mam-kq-k לבדו): הכתיב בגוף, ובגליון — «כתיב ולא קרי».
   * קרי ולא כתיב («[בְּנֵ֣י]», mam-kq-q לבדו): בגוף — מקום ריק, כבדפוס; והקרי
   * בגליון, ותחתיו «קרי ולא כתיב». mam-kq-trivial — כמות שהוא.
   */
  function ketivQere(html) {
    const OPEN = /<span class="mam-kq(-[kq])?">/g;
    const label = (t) => `<span class="gl g-kq" data-nocopy aria-hidden="true"><span class="t">${t}</span></span>`;
    const note = (t) => `<span class="kq-note">${t}</span>`;
    const bare = (s, a, b) => {
      let w = s.trim();
      const maqaf = w.endsWith('־') ? '־' : '';
      if (maqaf) w = w.slice(0, -1);
      if (w.startsWith(a)) w = w.slice(1);
      if (w.endsWith(b)) w = w.slice(0, -1);
      return { word: w, maqaf };
    };
    let out = '';
    let cursor = 0;
    let m;
    while ((m = OPEN.exec(html))) {
      const at = m.index;
      const end = spanEnd(html, at);
      if (end < 0) break;
      const inner = html.slice(at + m[0].length, end - '</span>'.length);
      out += html.slice(cursor, at);
      if (m[1] === '-k') {
        const { word, maqaf } = bare(inner, '(', ')');
        out += `<span class="kq kq-only">${label(note('כתיב ולא קרי'))}<span class="kq-k">${word}</span>${maqaf}</span>`;
      } else if (m[1] === '-q') {
        // הרווח שלפני המקום הריק נבלע בו, כדי שהריווח שלו לא יתמזג ברווח רגיל
        const { word } = bare(inner, '[', ']');
        out = out.replace(/ $/, '');
        out += `<span class="kq kq-only">${label(word + note('קרי ולא כתיב'))}<span class="kq-gap"> </span></span>`;
      } else {
        const k = spanContent(inner, 'mam-kq-k');
        const q = spanContent(inner, 'mam-kq-q');
        if (k == null || q == null) {
          out += html.slice(at, end);
        } else {
          const ketiv = k.trim().replace(/^\(/, '').replace(/\)$/, '');
          const qere = q.trim().replace(/^\[/, '').replace(/\]$/, '');
          const maqaf = /<\/span>\s*־\s*<span/.test(inner) ? '־' : '';
          out += `<span class="kq">${label(qere)}<span class="kq-k">${ketiv}</span>${maqaf}</span>`;
        }
      }
      cursor = end;
      OPEN.lastIndex = end;
    }
    return out + html.slice(cursor);
  }

  /**
   * נקוד על (עשרה מקומות בתורה, וחמישה בנ"ך): במהדורה — U+05C4 (נקודה עליונה)
   * על כל אות מנוקדת, ובתהלים כז, יג גם U+05C5 (תחתונה). הגופן ממקם אותן כסימן
   * צרוף, בגבהים שונים ועם הטעמים; כאן — כל אות מנוקדת בתוך <span class="nk">
   * בלי הנקודה, והנקודה מצוירת ב-CSS: אחת לאות, בגובה אחיד לכל המילה. האות
   * כמו שהיא במהדורה — ב-data-src, להעתקה. בטקסט שבין התגיות בלבד.
   */
  function nekudot(html) {
    const DOTTED = /([\u05D0-\u05EA])([\u0591-\u05C7]*)/g;
    return String(html).split(/(<[^>]*>)/).map((part, i) => {
      if (i % 2 || !/[\u05C4\u05C5]/.test(part)) return part;
      return part.replace(DOTTED, (cluster, letter, marks) => {
        const up = marks.includes('\u05C4');
        const down = marks.includes('\u05C5');
        if (!up && !down) return cluster;
        const cls = 'nk' + (up ? ' nk-up' : '') + (down ? ' nk-down' : '');
        return `<span class="${cls}" data-src="${cluster}">${letter}${marks.replace(/[\u05C4\u05C5]/g, '')}</span>`;
      });
    }).join('');
  }

  /**
   * ספרי אמ"ת: מספר האותיות בחצי הראשון של הפסוק [text] — עד סוף המילה שבה
   * הטעם המפסיק הראשי. עולה ויורד (היורד במילה שלו או במילה שאחריה); בלעדיו —
   * אתנח; בפסוק קצר בלי שניהם — רביע. 0 = הפסוק אינו נחלק.
   */
  function emetSplit(text) {
    const OLEH = '\u05AB';
    const YORED = '\u05A5';
    const isSpace = (ch) => ch === ' ' || ch === '\u00A0' || ch === '\u2009';
    const wordEnd = (p) => {
      while (p < text.length && !isSpace(text[p])) p++;
      return p;
    };
    let at;
    const oleh = text.indexOf(OLEH);
    if (oleh >= 0) {
      at = oleh;
      if (!text.slice(oleh, wordEnd(oleh)).includes(YORED)) {
        let next = wordEnd(oleh);
        while (next < text.length && isSpace(text[next])) next++;
        const yored = text.slice(next, wordEnd(next)).indexOf(YORED);
        if (yored >= 0) at = next + yored;
      }
    } else {
      at = text.indexOf('\u0591'); // אתנח
      if (at < 0) at = text.indexOf('\u0597'); // רביע
    }
    if (at < 0) return 0;
    const letters = (t) => (t.match(/[א-ת]/g) || []).length;
    const k = letters(text.slice(0, wordEnd(at)));
    return k > 0 && k < letters(text) ? k : 0;
  }

  /** טקסט נבחר להעתקה: בלי {פ} ו-{ס} ובלי ריווח הסתומה. */
  function copyText(text) {
    return String(text)
      .replace(/[ \t\u00A0\u2003]*\{[פס]\}[ \t\u00A0\u2003]*/g, ' ')
      .replace(/[ \t\u00A0]+/g, ' ')
      .replace(/ *\n */g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  return {
    parse,
    paragraphs,
    versePieces,
    ketivQere,
    nekudot,
    stripVersePrefix,
    plainText,
    emetSplit,
    copyText,
    parseHebrewNumeral,
    toHebrewNumeral,
  };
});
