// data/*.json 의 퐁당 링크를 손본다. 저장(푸시) 때마다 GitHub Actions에서 돌린다.
// 1) 짧은 주소(fnd.my/…)를 바로 재생 화면 주소로 바꾼다(브라우저에서는 풀 수 없음).
// 2) 퐁당 회차의 썸네일 이미지 주소를 찾아 thumb 에 넣는다(카드에 재생 버튼과 함께 보임).
import fs from 'node:fs';
import path from 'node:path';

const dir = 'data';
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; nalmada-bot)' };
const host = u => { try { return new URL(u).hostname; } catch { return ''; } };
const isFondant = u => /(^|\.)fondant\.kr$/.test(host(u));

function fondantPlay(u) {
  let x; try { x = new URL(u); } catch { return u; }
  if (!isFondant(u)) return u;
  const m = x.pathname.match(/^\/series\/([^/]+)\/?$/), ep = x.searchParams.get('ep');
  return m && ep ? `https://www.fondant.kr/series/${m[1]}/play?ep=${encodeURIComponent(ep)}` : u;
}

async function resolveShort(u) {
  let cur = u;
  try {
    for (let i = 0; i < 5; i++) {
      const r = await fetch(cur, { redirect: 'manual', headers: UA });
      const loc = r.headers.get('location');
      if (!loc || r.status < 300 || r.status >= 400) break;
      cur = new URL(loc, cur).toString();
      if (isFondant(cur)) break;
    }
  } catch (e) { console.log('풀지 못함', u, e.message); return u; }
  const play = fondantPlay(cur);
  return play !== cur ? play : u;
}

async function ogImage(u) {
  try {
    const html = await (await fetch(u, { headers: UA })).text();
    const m = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/) || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/);
    return m && /^https:\/\//.test(m[1]) ? m[1] : null;
  } catch (e) { console.log('썸네일 못 찾음', u, e.message); return null; }
}

const memo = new Map();
const once = (key, fn) => { if (!memo.has(key)) memo.set(key, fn()); return memo.get(key); };

let changed = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
  const p = path.join(dir, f);
  const data = JSON.parse(fs.readFileSync(p, 'utf8'));
  let touched = false;
  for (const it of data?.d?.items || []) {
    if (!it.url) continue;
    if (host(it.url) === 'fnd.my') {
      const n = await once('s:' + it.url, () => resolveShort(it.url));
      if (n !== it.url) { console.log(f, it.url, '->', n); it.from = it.url; it.url = n; touched = true; }
    }
    if (isFondant(it.url)) {
      const play = fondantPlay(it.url);
      if (it.thumbFor !== play || !it.thumb) {
        const img = await once('i:' + play, () => ogImage(play));
        if (img) { it.thumb = img; it.thumbFor = play; touched = true; console.log(f, '썸네일', img); }
      }
    } else if (it.thumb) { delete it.thumb; delete it.thumbFor; touched = true; }
  }
  if (touched) { fs.writeFileSync(p, JSON.stringify(data) + '\n'); changed++; }
}
console.log('바꾼 파일', changed);
