# otzaria-plugins

קוד המקור של שני תוספים לאוצריא, מאת Bshlomecha (איש-שלו'): **המשנה המסורה** ו**המקרא כמסורה**.
הועלה כדי לאפשר ל-י. פל. ולאחרים לשלוח PR-ים ליעילות (זיכרון · GPU · זמן טעינה) — ראו
[השרשור בפורום](https://otzaria.org/forum/post/50793).

Source code of two Otzaria plugins (HTML/JS, no framework, no network): `mishna-kemasora`, `mikra-kemasora`.

## מבנה

| תיקייה | מה |
| --- | --- |
| `mishna-kemasora/src` | התוסף עצמו (`manifest.json`, `index.html`, `app.js`, `app.css`, `host.js`) |
| `mikra-kemasora/src` | כנ"ל, ובנוסף מודולי המקרא (`mikra-structure.js` · `mikra-citation.js` · …) |
| `*/build` | סקריפטי הבנייה של קובצי הנתונים (Python) |
| `*/tests` | בדיקות (`node tests/*.test.js`) |

## מה לא כלול (במכוון)

- **נתוני הספרים** — `src/data/books/*` (נוסח המשנה והמקרא): נוצרים מן מסד הספרייה של אוצריא באמצעות `build/make-*.py`. נוסח המקרא ברישיון CC BY-SA 4.0 (ראו `src/CREDITS.txt`).
- **ערך משנה וערך מקרא** (`src/data/erech.js`) — זכויות יוצרים של בעליהם, אינם מופצים כאן.
- `dorot.html` («קורא הדורות») — קובץ שנוצר מנתוני «נתינת הדורות»; נבנה על ידי `build/make-dorot.py`.
- חבילות מוכנות (`.otzplugin`).

לכן התוסף **אינו רץ ישירות** מן הריפו בלי יצירת הנתונים (`build/make-*.py` קורא מסד של אוצריא מקומי). מי שצריך את הנתונים לצורך בדיקת ביצועים — יכתוב בפורום ויקבל חבילה בנויה.

## ארגון הקוד למי שבא לייעל

- הדפדפן מקבל את **כל הספר בבת אחת** (`renderBook` במשנה; `mesoraTokens` במקרא). זה העלות הגדולה: בראשית = כ-22,000 צמתי DOM, מהם כ-6,000 תוויות גליון ממוקמות באופן מוחלט.
- בסרק אין עבודה: נמדד אפס שינויי DOM, אפס אנימציות ואפס משימות ארוכות; זיכרון JS 12–14MB. מה שנצרך מעבר לכך הוא תהליך ה-WebView עצמו (תהליך נפרד לכל תוסף).
- רעיונות: טעינה מדורגת (`content-visibility: auto` / IntersectionObserver), הפחתת `background-clip: text` ו-`box-shadow`, מניעת `getBoundingClientRect` בלולאה על כל הצמתים בכל גלילה (`currentPlace` במשנה).

## רישיון

הרישיון של הקוד טרם נקבע על ידי הבעלים; לפני מיזוג PR יש לתאם עימו. נוסח המקרא: CC BY-SA 4.0. גופן Drugulin CLM: ראו `src/CREDITS.txt`.
