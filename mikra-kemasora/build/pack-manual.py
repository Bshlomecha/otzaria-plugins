# -*- coding: utf-8 -*-
"""אריזה ידנית (כש-`otzaria.exe pack-plugin` אינו מותקן): אותם קבצים כבחבילה הקודמת, מ-src/. שימוש: python -I build/pack-manual.py <גרסה חדשה> <גרסה קודמת> [קבצים חדשים, יחסית ל-src …]
אחריה — `build/verify-package.py`. החבילה הרשמית — ב-pack-plugin, לפני פרסום."""
import os
import sys
import zipfile

new, old = sys.argv[1], sys.argv[2]
out = 'dist/org.bshlomecha.mikra-kemasora-%s.otzplugin' % new
if os.path.exists(out):
    raise SystemExit('קיימת כבר: ' + out)
names = [i.filename for i in zipfile.ZipFile('dist/org.bshlomecha.mikra-kemasora-%s.otzplugin' % old).infolist()]
names += [n for n in sys.argv[3:] if n not in names]  # קבצים שנוספו מאז החבילה הקודמת
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for n in names:
        z.write('src/' + n, n)
print('נכתב', out, len(names), os.path.getsize(out))
