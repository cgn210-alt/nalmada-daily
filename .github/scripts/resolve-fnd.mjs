// data/*.json 안의 퐁당 짧은 주소(fnd.my/…)를 바로 재생 화면 주소로 바꾼다.
// 브라우저에서는 짧은 주소를 풀 수 없어서, 저장(푸시) 때마다 GitHub Actions에서 돌린다.
import fs from 'node:fs';
import path from 'node:path';

const dir = 'data';
const cache = new Map();

function fondantPlay(u) {
  let x; try { x = new URL(u); } catch { return u; }
  if (!/(^|\.)fondant\.kr$/.test(x.hostname)) return u;
  const m = x.pathname.match(/^\/series\/([^/]+)\/?$/), ep = x.searchParams.get('ep');
  return m && ep ? `https://www.fondant.kr/series/${m[1]}/play?ep=${encodeURIComponent(ep)}` : u;
}

async function resolve(u) {
  if (cache.has(u)) return cache.get(u);
  let out = u;
  try {
    let cur = u;
    for (let i = 0; i < 5; i++) {
      const r = await fetch(cur, { redirect: 'manual' });
      const loc = r.headers.get('location');
      if (!loc || r.status < 300 || r.status >= 400) break;
      cur = new URL(loc, cur).toString();
      if (/(^|\.)fondant\.kr$/.test(new URL(cur).hostname)) break;
    }
    const play = fondantPlay(cur);
    if (play !== cur) out = play;
  } catch (e) { console.log('풀지 못함', u, e.message); }
  cache.set(u, out);
  return out;
}

const isShort = u => { try { return new URL(u).hostname === 'fnd.my'; } catch { return false; } };

let changed = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json'))) {
  const p = path.join(dir, f);
  const data = JSON.parse(fs.readFileSync(p, 'utf8'));
  let touched = false;
  for (const it of data?.d?.items || []) {
    if (it.url && isShort(it.url)) {
      const n = await resolve(it.url);
      if (n !== it.url) { console.log(f, it.url, '->', n); it.url = n; touched = true; }
    }
  }
  if (touched) { fs.writeFileSync(p, JSON.stringify(data) + '\n'); changed++; }
}
console.log('바꾼 파일', changed);
