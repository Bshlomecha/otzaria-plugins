"""אייקון התוסף, 64×64: יריעת ספר תורה בין שני עמודים, ושלוש עמודות כתב.

    python -I build/make-icon.py

נכתב ל-src/icon/icon.png. מצויר בהגדלה פי 4 ומוקטן, לקצוות חלקים.
"""

import pathlib

from PIL import Image, ImageDraw

OUT = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'icon' / 'icon.png'
K = 4
W = 64 * K

PARCHMENT = (244, 234, 211, 255)
EDGE = (176, 150, 104, 255)
ROLLER = (122, 75, 40, 255)
HANDLE = (92, 55, 28, 255)
INK = (52, 44, 38, 255)


def box(x0, y0, x1, y1):
    return [x0 * K, y0 * K, x1 * K, y1 * K]


def main():
    img = Image.new('RGBA', (W, W), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # היריעה
    d.rounded_rectangle(box(15, 12, 49, 52), radius=1.5 * K, fill=PARCHMENT, outline=EDGE, width=K)
    # שלוש עמודות כתב
    for col in range(3):
        x1 = 45 - col * 10.5
        for row in range(7):
            y = 17 + row * 4.6
            short = (row == 6 and col == 1)
            d.rectangle(box(x1 - (5 if short else 8), y, x1, y + 1.6), fill=INK)
    # שני העמודים (עצי חיים)
    for x in (10, 54):
        d.rounded_rectangle(box(x - 4, 9, x + 4, 55), radius=3.5 * K, fill=ROLLER)
        d.rounded_rectangle(box(x - 1.5, 3, x + 1.5, 11), radius=1.5 * K, fill=HANDLE)
        d.rounded_rectangle(box(x - 1.5, 53, x + 1.5, 61), radius=1.5 * K, fill=HANDLE)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.resize((64, 64), Image.LANCZOS).save(OUT, optimize=True)
    print(OUT, OUT.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
