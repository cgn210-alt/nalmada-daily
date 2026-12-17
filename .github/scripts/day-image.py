# 날짜별 카톡 썸네일(og/YYYYMMDD.png)을 만든다.
# 사용법: python day-image.py <폰트 폴더>
# data/*.json 이 있는 날 중 og/ 에 그림이 없는 날만 만든다.
import sys, os, glob, datetime
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONTS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.fonts')
BOLD = os.path.join(FONTS, 'NotoSansKR-Bold.otf')
MED = os.path.join(FONTS, 'NotoSansKR-Medium.otf')
WD = ['월', '화', '수', '목', '금', '토', '주일']
INK = (59, 110, 214)  # 오늘 요일 동그라미 안 글자색


def font(path, size):
    return ImageFont.truetype(path, size)


def center(d, y, text, f, fill=(255, 255, 255)):
    w = d.textlength(text, font=f)
    d.text(((1200 - w) / 2, y), text, font=f, fill=fill, anchor='la')


def make(code, out):
    day = datetime.date(int(code[:4]), int(code[4:6]), int(code[6:]))
    wi = day.weekday()  # 월=0 … 일=6
    im = Image.open(os.path.join(ROOT, 'og-day-base.png')).convert('RGBA')
    S = 2  # 두 배로 그린 뒤 줄여서 가장자리를 부드럽게
    lay = Image.new('RGBA', (1200 * S, 630 * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)

    def c(y, text, f, fill=(255, 255, 255, 255)):
        w = d.textlength(text, font=f)
        d.text(((1200 * S - w) / 2, y * S), text, font=f, fill=fill)

    c(168, f'{day.month}월 {day.day}일', font(BOLD, 128 * S))
    c(338, f'{"주일" if wi == 6 else WD[wi] + "요일"}  ·  날마다', font(MED, 42 * S), (255, 255, 255, 235))
    # 요일 동그라미: 오늘만 흰색으로 채운다
    r, gap, cy = 37, 96, 470
    x0 = 600 - gap * 3
    for i, t in enumerate(WD):
        cx = x0 + gap * i
        box = [(cx - r) * S, (cy - r) * S, (cx + r) * S, (cy + r) * S]
        f = font(BOLD, (26 if len(t) > 1 else 30) * S)
        if i == wi:
            d.ellipse(box, fill=(255, 255, 255, 255))
            col = INK + (255,)
        else:
            d.ellipse(box, outline=(255, 255, 255, 200), width=3 * S)
            col = (255, 255, 255, 230)
        d.text((cx * S, cy * S), t, font=f, fill=col, anchor='mm')
    c(545, '일일통독   ·   생명의 삶   ·   퐁당', font(MED, 32 * S), (255, 255, 255, 235))
    lay = lay.resize((1200, 630), Image.LANCZOS)
    im.alpha_composite(lay)
    im.convert('RGB').save(out, optimize=True)


def main():
    os.makedirs(os.path.join(ROOT, 'og'), exist_ok=True)
    made = 0
    for p in sorted(glob.glob(os.path.join(ROOT, 'data', '*.json'))):
        code = os.path.basename(p)[:-5]
        if not (len(code) == 8 and code.isdigit()):
            continue
        out = os.path.join(ROOT, 'og', code + '.png')
        if os.path.exists(out):
            continue
        make(code, out)
        made += 1
        print('썸네일', code)
    print('새 썸네일', made, '개')


if __name__ == '__main__':
    if len(sys.argv) > 2:  # 시험용: python day-image.py <폰트 폴더> <날짜> <저장 파일>
        make(sys.argv[2], sys.argv[3])
    else:
        main()
