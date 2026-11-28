/**
 * שכבת המארח של «משנה כמסורה»: כל מה שתלוי בסביבה — ערכת נושא, העדפות,
 * הגדרות אוצריא ופתיחת מקום בקורא — נמצא כאן, ושאר הקוד אינו פונה
 * ל-window.Otzaria ישירות.
 *
 * הענף «באוצריא» הוא הענף שנבנה ונבדק עכשיו. מחוץ לאוצריא (פתיחת הדף בדפדפן
 * לבדיקה) יש כאן רק ברירות מחדל: ערכת הנושא שב-CSS והעדפות ב-localStorage.
 * הכלי העצמאי המלא (בהיר/כהה, גופן ארוז) יתווסף כאן בבוא העת.
 */
(function (root) {
  'use strict';

  const O = root.Otzaria;
  const inOtzaria = !!(O && typeof O.call === 'function' && typeof O.on === 'function');
  const LOCAL_PREFIX = 'mishna-kemasora:';
  const BOOT_WAIT_MS = 4000;

  /** קריאה למארח שלעולם אינה זורקת: { success, data, error }. */
  async function call(method, payload) {
    if (!inOtzaria) {
      return { success: false, data: null, error: { code: 'no-host', message: 'אין מארח' } };
    }
    try {
      const res = await O.call(method, payload || {});
      return res && typeof res === 'object'
        ? res
        : { success: false, data: null, error: { code: 'bad-response', message: '' } };
    } catch (e) {
      return {
        success: false,
        data: null,
        error: { code: 'exception', message: String((e && e.message) || e) },
      };
    }
  }

  const Host = {
    inOtzaria,

    /**
     * מתחיל את הדף: onBoot(payload) פעם אחת, onTheme(theme) בכל שינוי ערכה.
     * באוצריא — אחרי plugin.boot. אם האירוע לא הגיע בזמן, ממשיכים בכל זאת,
     * כדי שהדף לא יישאר ריק; ערכת הנושא תגיע ב-theme.changed או ב-boot המאוחר.
     */
    start(onBoot, onTheme) {
      let booted = false;
      const boot = (payload) => {
        if (booted) {
          if (payload && payload.theme) onTheme(payload.theme);
          return;
        }
        booted = true;
        onBoot(payload || {});
      };
      if (!inOtzaria) {
        setTimeout(() => boot({ standalone: true }), 0);
        return;
      }
      try {
        O.on('plugin.boot', boot);
        O.on('theme.changed', (theme) => onTheme(theme));
      } catch (e) {
        setTimeout(() => boot({}), 0);
        return;
      }
      setTimeout(() => {
        if (!booted) boot({ late: true });
      }, BOOT_WAIT_MS);
    },

    /** מנוי לאירוע של אוצריא (באוצריא בלבד); בלי מארח — אינו עושה דבר. */
    onEvent(name, fn) {
      if (!inOtzaria) return;
      try { O.on(name, fn); } catch (e) { /* אירוע לא נתמך */ }
    },

    async getTheme() {
      const res = await call('app.getTheme');
      return res.success ? res.data : null;
    },

    /** העדפה שמורה, או null. */
    async load(key) {
      if (inOtzaria) {
        const res = await call('storage.get', { key });
        return res.success ? res.data : null;
      }
      try {
        const raw = root.localStorage.getItem(LOCAL_PREFIX + key);
        return raw == null ? null : JSON.parse(raw);
      } catch (e) {
        return null;
      }
    },

    /** שמירת העדפה. true כשנשמרה. */
    async save(key, value) {
      if (value == null) return false;
      if (inOtzaria) {
        const res = await call('storage.set', { key, value });
        return !!res.success;
      }
      try {
        root.localStorage.setItem(LOCAL_PREFIX + key, JSON.stringify(value));
        return true;
      } catch (e) {
        return false;
      }
    },

    /** הגדרה של אוצריא; undefined כשאינה נגישה (אין הרשאה, אין מארח). */
    async setting(key) {
      const res = await call('settings.get', { key });
      return res.success ? res.data : undefined;
    },

    /** פתיחת ספר בקורא של אוצריא, בפסוק («א:יג»), עם הדגשה. */
    async openRef(bookTitle, ref) {
      const res = await call('reader.openBookAtRef', { bookId: bookTitle, ref, highlight: true });
      return !!(res.success && res.data !== false);
    },

    /** ספרי היעד (מפרשים ותרגומים) של ספר שבמסד: [{targetTitle, connectionType, linkCount}], או null. */
    async linkTargets(bookTitle) {
      const res = await call('library.getLinkTargetsSummary', { bookId: bookTitle });
      return res.success && res.data ? res.data.targets || [] : null;
    },

    /** הקישורים היוצאים משורה אחת (lineIndex של המסד, 0-based) אל ספרי היעד שנבחרו. */
    async linksOf(bookTitle, lineIndex, targetTitles) {
      const res = await call('library.getLinks', { bookId: bookTitle, startLine: lineIndex, endLine: lineIndex, targetTitles });
      return res.success && res.data ? res.data.links || [] : null;
    },

    /** תוכן הצד המקושר, במנות של עד 25; מחזיר מערך תוכן באותו סדר (null לפריט שלא נטען). */
    async linkContent(links) {
      const out = [];
      for (let i = 0; i < links.length; i += 25) {
        const batch = links.slice(i, i + 25).map((l) => ({
          targetTitle: l.targetTitle, targetLine: l.targetLine, targetLineEnd: l.targetLineEnd,
          targetIsUserBook: l.targetIsUserBook, targetCategoryId: l.targetCategoryId,
        }));
        const res = await call('library.getLinkContent', { links: batch });
        const items = res.success && res.data ? res.data.items || [] : [];
        for (let j = 0; j < batch.length; j++) out.push(items[j] && !items[j].error ? items[j].content : null);
      }
      return out;
    },

    /** פתיחת ספר בקורא של אוצריא בשורה (lineIndex של המסד). */
    async openAt(bookTitle, index) {
      const res = await call('reader.openBook', { bookId: bookTitle, index });
      return !!(res.success && res.data !== false);
    },

    /** פתיחת ספר מפרש בשורה, כחלונית לצד הקורא. */
    async openBesideAt(bookTitle, index) {
      const res = await call('reader.openBook', { bookId: bookTitle, index, openInSidePane: true });
      return !!(res.success && res.data !== false);
    },

    /** מפרשים פעילים בקורא של אוצריא: מוסיף את מה שקיים ברשימת הזמינים (לפי תווית). */
    async activateCommentators(labels, labelOf) {
      const cur = await call('reader.getActiveCommentators');
      if (!(cur.success && cur.data && Array.isArray(cur.data.available))) return false;
      const add = cur.data.available.filter((t) => labels.includes(labelOf(t)) && !(cur.data.active || []).includes(t));
      if (!add.length) return true;
      const res = await call('reader.setActiveCommentators', { add });
      return !!res.success;
    },

    /** אירועי לוח השנה לשבת הקרובה, לאיתור פרשת השבוע לפי לוח אוצריא. */
    async weeklyEvents() {
      const date = new Date();
      const daysUntilShabbat = (6 - date.getDay() + 7) % 7;
      date.setDate(date.getDate() + daysUntilShabbat);
      const key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
      const res = await call('calendar.getEvents', { date: key });
      return res.success && Array.isArray(res.data) ? res.data : [];
    },
  };

  root.MikraHost = Host;
})(typeof self !== 'undefined' ? self : this);
