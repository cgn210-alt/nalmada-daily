# 날짜별 카톡 썸네일(og/YYYYMMDD.jpg)을 만든다.
# 사용법: python day-image.py <폰트 폴더>
# data/*.json 이 있는 날과 오늘부터 앞으로 AHEAD일 중 og/ 에 그림이 없는 날만 만든다.
# python day-image.py --count : 만들 그림 수만 출력(Pillow 없이 돈다)
import sys, os, glob, datetime, json

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
FONTS = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.fonts')
BOLD = os.path.join(FONTS, 'NotoSansKR-Bold.otf')
MED = os.path.join(FONTS, 'NotoSansKR-Medium.otf')
WD = ['월', '화', '수', '목', '금', '토', '주일']
INK = (59, 110, 214)  # 오늘 요일 동그라미 안 글자색
AHEAD = 31


def anniv(year):
    # 주년은 시작 연도로 해마다 1월 1일에 자동 계산(site.json 의 cgnFrom·fndFrom, 마스터 설정). 2026년 CGN 21주년·퐁당 5주년
    try:
        s = json.load(open(os.path.join(ROOT, 'site.json'), encoding='utf-8'))
    except Exception:
        s = {}
    a, b = int(s.get('cgnFrom') or 2005), int(s.get('fndFrom') or 2021)
    return max(year - a, 0), max(year - b, 0)


def codes():
    out = set()
    for p in glob.glob(os.path.join(ROOT, 'data', '*.json')):
        c = os.path.basename(p)[:-5]
        if len(c) == 8 and c.isdigit():
            out.add(c)
    today = (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=9)).date()  # 한국 시각
    for i in range(-1, AHEAD):
        out.add((today + datetime.timedelta(days=i)).strftime('%Y%m%d'))
    return sorted(out)


def missing():
    return [c for c in codes() if not os.path.exists(os.path.join(ROOT, 'og', c + '.jpg'))]


def font(path, size):
    from PIL import ImageFont
    return ImageFont.truetype(path, size)


def center(d, y, text, f, fill=(255, 255, 255)):
    w = d.textlength(text, font=f)
    d.text(((1200 - w) / 2, y), text, font=f, fill=fill, anchor='la')


def make(code, out):
    from PIL import Image, ImageDraw
    day = datetime.date(int(code[:4]), int(code[4:6]), int(code[6:]))
    wi = day.weekday()  # 월=0 … 일=6
    im = Image.open(os.path.join(ROOT, 'og-day-base.png')).convert('RGBA')
    S = 2  # 두 배로 그린 뒤 줄여서 가장자리를 부드럽게
    lay = Image.new('RGBA', (1200 * S, 630 * S), (0, 0, 0, 0))
    d = ImageDraw.Draw(lay)

    def c(y, text, f, fill=(255, 255, 255, 255)):
        w = d.textlength(text, font=f)
        d.text(((1200 * S - w) / 2, y * S), text, font=f, fill=fill)

    # 로고 아래 주년 알약: 그 날짜의 연도로 계산
    ca, fa = anniv(day.year)
    parts = ([f'CGN  {ca}주년'] if ca else []) + ([f'퐁당  {fa}주년'] if fa else [])
    if parts:
        text = '     |     '.join(parts)
        fa_ = font(BOLD, 24 * S)
        w = d.textlength(text, font=fa_)
        pad = 22 * S
        d.rounded_rectangle([(1200 * S - w) / 2 - pad, 118 * S, (1200 * S + w) / 2 + pad, 161 * S], radius=21 * S,
                            fill=(255, 255, 255, 48), outline=(255, 255, 255, 95), width=2 * S)
        d.text((600 * S, 139.5 * S), text, font=fa_, fill=(255, 255, 255, 255), anchor='mm')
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
    im.convert('RGB').save(out, quality=88, optimize=True, progressive=True)


def main():
    os.makedirs(os.path.join(ROOT, 'og'), exist_ok=True)
    made = 0
    for code in missing():
        make(code, os.path.join(ROOT, 'og', code + '.jpg'))
        made += 1
        print('썸네일', code)
    print('새 썸네일', made, '개')


if __name__ == '__main__':
    if sys.argv[1:2] == ['--count']:
        print(len(missing()))
    elif sys.argv[2:3] == ['--all']:  # 바탕이나 주년 기준을 바꿨을 때: python day-image.py <폰트 폴더> --all
        for p in glob.glob(os.path.join(ROOT, 'og', '*.jpg')):
            os.remove(p)
        main()
    elif len(sys.argv) > 2:  # 시험용: python day-image.py <폰트 폴더> <날짜> <저장 파일>
        make(sys.argv[2], sys.argv[3])
    else:
        main()
