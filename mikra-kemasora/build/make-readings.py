"""קריאות מיוחדות ← src/data/readings.js.

קריאות המועדים: src/holiday-readings.json מאותו קומיט (הורד בהיתר הבעלים, 19.10.2026),
בשמות עבריים ובסדר השנה (HOLIDAYS). מה שאינו נלקח — HOLIDAYS_SKIPPED, עם הטעם.

המקור: hebcal-leyning, ‏src/aliyot.json, אותו עותק נעוץ שממנו נבנות העליות
(«ממיר ציוני מקור/third_party/hebcal-leyning», ‏BSD 2-Clause). נלקחים:
- קריאת שני וחמישי (weekday): שלוש העליות של כל פרשה.
- ההפטרות: נוסח אשכנז (haft) ונוסח ספרד (seph; כשחסר — כאשכנז). לפרשות
  המחוברות — רק כשבמקור יש להן הפטרה משלהן (אחרי מות־קדושים).

    python -I build/make-readings.py
"""
import hashlib
import importlib.util
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
PLUGIN = HERE.parent
CONVERTER = PLUGIN.parent / "ממיר ציוני מקור"
OUT = PLUGIN / "src" / "data" / "readings.js"

# שמות הפרשות, ספרי התורה, מקום הקובץ וגיבובו — מ-build-data.py של הממיר
_spec = importlib.util.spec_from_file_location("build_data", CONVERTER / "build-data.py")
_bd = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_bd)

BOOKS_HE = {
    "Joshua": "יהושע", "Judges": "שופטים", "I Samuel": "שמואל א", "II Samuel": "שמואל ב",
    "I Kings": "מלכים א", "II Kings": "מלכים ב", "Isaiah": "ישעיהו", "Jeremiah": "ירמיהו",
    "Ezekiel": "יחזקאל", "Hosea": "הושע", "Joel": "יואל", "Amos": "עמוס", "Obadiah": "עובדיה",
    "Jonah": "יונה", "Micah": "מיכה", "Nahum": "נחום", "Habakkuk": "חבקוק",
    "Zephaniah": "צפניה", "Haggai": "חגי", "Zechariah": "זכריה", "Malachi": "מלאכי",
}


HOLIDAYS_SHA256 = "3c889b90149745391e0428cf918de316181236058a23bc11a98ab508c80deb6a"

# קריאות המועדים (src/holiday-readings.json): המפתח במקור ← (השם בעברית, הקבוצה),
# בסדר השנה מתשרי. כינויים (alias) אינם נלקחים — הם מפנים לערך אחר שכבר כאן.
HOLIDAYS = [
    ("Rosh Hashana I", "ראש השנה — יום א", "ראש השנה ויום הכיפורים"),
    ("Rosh Hashana I (on Shabbat)", "ראש השנה — יום א שחל בשבת", "ראש השנה ויום הכיפורים"),
    ("Rosh Hashana II", "ראש השנה — יום ב", "ראש השנה ויום הכיפורים"),
    ("Shabbat Shuva", "שבת שובה", "ראש השנה ויום הכיפורים"),
    ("Shabbat Shuva (with Vayeilech)", "שבת שובה — בפרשת וילך", "ראש השנה ויום הכיפורים"),
    ("Shabbat Shuva (with Ha'azinu)", "שבת שובה — בפרשת האזינו", "ראש השנה ויום הכיפורים"),
    ("Yom Kippur", "יום הכיפורים — שחרית", "ראש השנה ויום הכיפורים"),
    ("Yom Kippur (on Shabbat)", "יום הכיפורים שחל בשבת — שחרית", "ראש השנה ויום הכיפורים"),
    ("Yom Kippur (Mincha, Traditional)", "יום הכיפורים — מנחה", "ראש השנה ויום הכיפורים"),
    ("Sukkot I", "סוכות — יום א", "סוכות ושמחת תורה"),
    ("Sukkot I (on Shabbat)", "סוכות — יום א שחל בשבת", "סוכות ושמחת תורה"),
    ("Sukkot II", "סוכות — יום ב", "סוכות ושמחת תורה"),
    ("Sukkot Chol ha-Moed Day 1", "סוכות — חול המועד, יום א", "סוכות ושמחת תורה"),
    ("Sukkot Chol ha-Moed Day 2", "סוכות — חול המועד, יום ב", "סוכות ושמחת תורה"),
    ("Sukkot Chol ha-Moed Day 3", "סוכות — חול המועד, יום ג", "סוכות ושמחת תורה"),
    ("Sukkot Chol ha-Moed Day 4", "סוכות — חול המועד, יום ד", "סוכות ושמחת תורה"),
    ("Sukkot Chol ha-Moed Day 5", "סוכות — חול המועד, יום ה", "סוכות ושמחת תורה"),
    ("Sukkot Shabbat Chol ha-Moed", "סוכות — שבת חול המועד", "סוכות ושמחת תורה"),
    ("Sukkot Final Day (Hoshana Raba)", "הושענא רבה", "סוכות ושמחת תורה"),
    ("Shmini Atzeret", "שמיני עצרת", "סוכות ושמחת תורה"),
    ("Shmini Atzeret (on Shabbat)", "שמיני עצרת שחל בשבת", "סוכות ושמחת תורה"),
    ("Erev Simchat Torah", "ליל שמחת תורה", "סוכות ושמחת תורה"),
    ("Simchat Torah", "שמחת תורה", "סוכות ושמחת תורה"),
    ("Simchat Torah (on Shabbat)", "שמחת תורה שחל בשבת", "סוכות ושמחת תורה"),
    ("Chanukah Day 1", "חנוכה — יום א", "חנוכה"),
    ("Chanukah Day 1 (on Shabbat)", "חנוכה — יום א שחל בשבת", "חנוכה"),
    ("Chanukah Day 2", "חנוכה — יום ב", "חנוכה"),
    ("Chanukah Day 2 (on Shabbat)", "חנוכה — יום ב שחל בשבת", "חנוכה"),
    ("Chanukah Day 3", "חנוכה — יום ג", "חנוכה"),
    ("Chanukah Day 3 (on Shabbat)", "חנוכה — יום ג שחל בשבת", "חנוכה"),
    ("Chanukah Day 4", "חנוכה — יום ד", "חנוכה"),
    ("Chanukah Day 4 (on Shabbat)", "חנוכה — יום ד שחל בשבת", "חנוכה"),
    ("Chanukah Day 5", "חנוכה — יום ה", "חנוכה"),
    ("Chanukah Day 5 (on Shabbat)", "חנוכה — יום ה שחל בשבת", "חנוכה"),
    ("Chanukah Day 6", "חנוכה — יום ו (ראש חודש)", "חנוכה"),
    ("Shabbat Rosh Chodesh Chanukah", "חנוכה — שבת ראש חודש", "חנוכה"),
    ("Chanukah Day 7", "חנוכה — יום ז", "חנוכה"),
    ("Chanukah Day 7 (on Rosh Chodesh)", "חנוכה — יום ז שחל בראש חודש", "חנוכה"),
    ("Chanukah Day 7 (on Shabbat)", "חנוכה — יום ז שחל בשבת", "חנוכה"),
    ("Chanukah Day 8", "חנוכה — יום ח", "חנוכה"),
    ("Chanukah Day 8 (on Shabbat)", "חנוכה — יום ח שחל בשבת", "חנוכה"),
    ("Shabbat Shekalim", "שבת שקלים", "ארבע פרשיות ופורים"),
    ("Shabbat Shekalim (on Rosh Chodesh)", "שבת שקלים שחלה בראש חודש", "ארבע פרשיות ופורים"),
    ("Shabbat Zachor", "שבת זכור", "ארבע פרשיות ופורים"),
    ("Erev Purim", "ליל פורים", "ארבע פרשיות ופורים"),
    ("Purim", "פורים", "ארבע פרשיות ופורים"),
    ("Shushan Purim", "שושן פורים (בערים המוקפות חומה)", "ארבע פרשיות ופורים"),
    ("Shabbat Parah", "שבת פרה", "ארבע פרשיות ופורים"),
    ("Shabbat HaChodesh", "שבת החודש", "ארבע פרשיות ופורים"),
    ("Shabbat HaChodesh (on Rosh Chodesh)", "שבת החודש שחלה בראש חודש", "ארבע פרשיות ופורים"),
    ("Shabbat HaGadol", "שבת הגדול", "פסח"),
    ("Pesach I", "פסח — יום א", "פסח"),
    ("Pesach I (on Shabbat)", "פסח — יום א שחל בשבת", "פסח"),
    ("Pesach II", "פסח — יום ב", "פסח"),
    ("Pesach Chol ha-Moed Day 1", "פסח — חול המועד, יום א", "פסח"),
    ("Pesach Chol ha-Moed Day 2", "פסח — חול המועד, יום ב", "פסח"),
    ("Pesach Chol ha-Moed Day 3", "פסח — חול המועד, יום ג", "פסח"),
    ("Pesach Chol ha-Moed Day 4", "פסח — חול המועד, יום ד", "פסח"),
    ("Pesach Shabbat Chol ha-Moed", "פסח — שבת חול המועד", "פסח"),
    ("Pesach VII", "שביעי של פסח", "פסח"),
    ("Pesach VII (on Shabbat)", "שביעי של פסח שחל בשבת", "פסח"),
    ("Pesach VIII", "אחרון של פסח", "פסח"),
    ("Pesach VIII (on Shabbat)", "אחרון של פסח שחל בשבת", "פסח"),
    ("Shavuot", "שבועות (בארץ ישראל)", "שבועות"),
    ("Shavuot I", "שבועות — יום א", "שבועות"),
    ("Shavuot II", "שבועות — יום ב", "שבועות"),
    ("Shavuot II (on Shabbat)", "שבועות — יום ב שחל בשבת", "שבועות"),
    ("Fast Day (Morning)", "תענית ציבור — שחרית", "תעניות"),
    ("Fast Day (Afternoon)", "תענית ציבור — מנחה", "תעניות"),
    ("Erev Tish'a B'Av", "ליל תשעה באב", "תעניות"),
    ("Tish'a B'Av", "תשעה באב — שחרית", "תעניות"),
    ("Rosh Chodesh", "ראש חודש", "ראש חודש ושבתות מיוחדות"),
    ("Shabbat Rosh Chodesh", "שבת ראש חודש", "ראש חודש ושבתות מיוחדות"),
    ("Shabbat Machar Chodesh", "שבת ערב ראש חודש («מחר חודש»)", "ראש חודש ושבתות מיוחדות"),
    ("Masei on Shabbat Rosh Chodesh", "מסעי (או מטות־מסעי) בשבת ראש חודש", "ראש חודש ושבתות מיוחדות"),
    ("Pinchas occurring after 17 Tammuz", "פנחס שאחרי שבעה עשר בתמוז", "ראש חודש ושבתות מיוחדות"),
    ("Kedoshim following Special Shabbat", "קדושים שאחרי שבת מיוחדת", "ראש חודש ושבתות מיוחדות"),
    ("Ki Teitzei with 3rd Haftarah of Consolation", "כי תצא, עם ההפטרה השלישית דנחמתא", "ראש חודש ושבתות מיוחדות"),
]
# מה שאינו נלקח, ולמה (כל מפתח שאינו כינוי חייב להיות כאן או ב-HOLIDAYS)
HOLIDAYS_SKIPPED = {
    "Yom HaAtzma'ut": "אינו מן הקריאות המסורתיות",
    "Yom Kippur (Mincha, Alternate)": "קריאה חלופית שאינה המסורתית (ויקרא יט)",
    "Pesach II (CH''M)": "חול המועד בארץ ישראל לפי סידור מסוים בלבד",
    "Shushan Purim (on Shabbat)": "אין בו קריאה",
}
MEGILLOT = {"Song of Songs": "שיר השירים", "Ruth": "רות", "Lamentations": "איכה",
            "Ecclesiastes": "קהלת", "Esther": "אסתר"}
ALIYAH_HE = {"1": "ראשון", "2": "שני", "3": "שלישי", "4": "רביעי", "5": "חמישי",
             "6": "ששי", "7": "שביעי", "8": "שמיני", "M": "מפטיר"}
CHOL_HAMOED_DAY = {"1": "א", "2": "ב", "3": "ג", "4": "ד", "5": "ה"}


def aliyot(kriyah):
    """{"1": {k, b, e}, ...} ← [{label, book, from, to}], בסדר שבמקור."""
    out = []
    for key, a in kriyah.items():
        if key.startswith("M-day"):
            label = f"מפטיר — כשהשבת ביום {CHOL_HAMOED_DAY[key[5:]]} של חול המועד"
        else:
            label = ALIYAH_HE[key]
        out.append({"label": label, "book": _bd.TORAH[a["k"] - 1], "from": a["b"], "to": a["e"]})
    return out


def holidays():
    raw = (_bd.HEBCAL / "holiday-readings.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != HOLIDAYS_SHA256:
        raise SystemExit("holiday-readings.json אינו הקובץ הנעוץ (הגיבוב השתנה)")
    data = json.loads(raw.decode("utf8"))
    wanted = {key for key, _, _ in HOLIDAYS}
    for key, v in data.items():
        if not v.get("alias") and key not in wanted and key not in HOLIDAYS_SKIPPED:
            raise SystemExit(f"מועד במקור שאינו ממופה: {key}")
    out = []
    for key, name, group in HOLIDAYS:
        v = data[key]
        if v.get("alias"):
            raise SystemExit(f"{key}: כינוי, ולא ערך")
        item = {"name": name, "group": group, "aliyot": aliyot(v.get("fullkriyah", {}))}
        if "alt" in v:
            item["alt"] = aliyot(v["alt"])
        if "haft" in v:
            item["haftara"] = {"ashkenaz": segments(v["haft"]), "sefarad": segments(v.get("seph", v["haft"]))}
        if "megillah" in v:
            item["megillah"] = MEGILLOT[v["megillah"]]
        if not (item["aliyot"] or "haftara" in item or "megillah" in item):
            raise SystemExit(f"{key}: אין בו קריאה")
        out.append(item)
    return out


def segments(value):
    """הפטרה (עצם אחד או רשימה) ← [{book, from, to}]."""
    out = []
    for seg in value if isinstance(value, list) else [value]:
        if seg["k"] not in BOOKS_HE:
            raise SystemExit(f"ספר הפטרה לא מוכר: {seg['k']}")
        out.append({"book": BOOKS_HE[seg["k"]], "from": seg["b"], "to": seg["e"]})
    return out


def main():
    raw = (_bd.HEBCAL / "aliyot.json").read_bytes()
    if hashlib.sha256(raw).hexdigest() != _bd.HEBCAL_SHA256:
        raise SystemExit("aliyot.json אינו הקובץ הנעוץ (הגיבוב השתנה)")
    data = json.loads(raw.decode("utf8"))

    weekday, haftarot = [], []
    singles = sorted((v["num"], v) for v in data.values() if isinstance(v.get("num"), int))
    for num, v in singles:
        name = _bd.PARASHOT[num - 1]
        book = _bd.TORAH[v["book"] - 1]
        weekday.append({
            "parasha": name,
            "book": book,
            "aliyot": [v["weekday"][k][:2] for k in ("1", "2", "3")],
        })
        if "haft" in v:
            haftarot.append({
                "parasha": name,
                "ashkenaz": segments(v["haft"]),
                "sefarad": segments(v.get("seph", v["haft"])),
            })
    # פרשה מחוברת שיש לה הפטרה משלה במקור
    for v in data.values():
        if v.get("combined") and "haft" in v:
            name = _bd.PARASHOT[v["num1"] - 1] + "־" + _bd.PARASHOT[v["num2"] - 1]
            haftarot.append({
                "parasha": name,
                "ashkenaz": segments(v["haft"]),
                "sefarad": segments(v.get("seph", v["haft"])),
            })

    holiday = holidays()
    payload = {
        "source": f"hebcal-leyning src/aliyot.json, src/holiday-readings.json @{_bd.HEBCAL_COMMIT[:7]} (BSD 2-Clause)",
        "holidays": holiday,
        "weekday": weekday,
        "haftarot": haftarot,
    }
    text = ("/* נוצר בידי build/make-readings.py מ-hebcal-leyning (BSD 2-Clause); אין לערוך ידנית. */\n"
            "window.MIKRA_READINGS = " + json.dumps(payload, ensure_ascii=False) + ";\n")
    OUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{OUT.name}: מועדים — {len(holiday)}, קריאת שני וחמישי — {len(weekday)}, הפטרות — {len(haftarot)}")


if __name__ == "__main__":
    main()
