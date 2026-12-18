// 관리자가 Firebase(앱 모음 프로젝트의 nalmada 경로)에 저장한 날짜별 콘텐츠를 사이트 파일로 옮긴다.
// - data/YYYYMMDD.json : 그날 내용(퐁당 썸네일·짧은 주소 풀이는 resolve-fnd.mjs 가 이어서 채움)
// - YYYYMMDD/index.html : 카톡 미리보기용 날짜별 페이지(열면 그날 화면으로 넘어감)
// - site.json : 주년 표기
// 날짜별 썸네일 og/YYYYMMDD.jpg 는 day-image.py 가 만들고, 있으면 미리보기 그림으로 쓴다.
// 읽기는 공개라 로그인 없이 가져온다. GitHub Actions에서 5분마다 돈다.
import fs from 'node:fs';
import path from 'node:path';

const DB = 'https://cgn-hub-9ce32-default-rtdb.asia-southeast1.firebasedatabase.app';
const BASE = 'https://cgn210-alt.github.io/nalmada-daily/';
const OG_IMAGE = 'og-image-v5.png';
const OG_VER = 2;  // 날짜 썸네일을 다시 만들면 올린다(카카오톡이 예전 그림을 기억하지 않게)
const DAYS = ['월','화','수','목','금','토','주일'];

const get = async p => {
  const r = await fetch(`${DB}/${p}.json`);
  // 규칙을 아직 게시하지 않았으면(읽기 거부) 실패로 끝내지 않고 넘어간다
  if (r.status === 401) { console.log('Firebase 읽기 권한 없음(규칙 확인 필요):', p); process.exit(0); }
  if (!r.ok) throw new Error(`${p} ${r.status}`);
  return r.json();
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const list = v => Array.isArray(v) ? v.filter(Boolean) : Object.keys(v || {}).sort((a, b) => a - b).map(k => v[k]).filter(Boolean);
const read = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
let changed = 0;
const write = (f, s) => { if (read(f) === s) return; fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); changed++; console.log('저장', f); };

function sharePage(p, code) {
  const [y, m, d] = p.date.split('-').map(Number), x = new Date(y, m - 1, d), n = DAYS[(x.getDay() + 6) % 7];
  const title = `날마다 · ${m}월 ${d}일 ${n}${n === '주일' ? '' : '요일'}`;
  // 카톡은 처음 올린 때의 미리보기를 오래 기억하므로, 나중에 채우는 항목과 상관없이 늘 같은 설명을 쓴다
  const desc = '일일통독 · 생명의 삶 · 퐁당';
  const img = fs.existsSync(`og/${code}.jpg`) ? `og/${code}.jpg?v=${OG_VER}` : OG_IMAGE;
  const go = `${BASE}?d=${code}`;
  return `<!DOCTYPE html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(BASE + code + '/')}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(BASE + img)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=${esc(go)}">
<script>location.replace(${JSON.stringify(go)})<\/script>
</head><body><a href="${esc(go)}">${esc(title)}</a></body></html>
`;
}

const days = (await get('nalmada/days')) || {};
for (const [code, p] of Object.entries(days)) {
  if (!/^\d{8}$/.test(code) || !p || !p.d || !p.date) continue;
  const file = `data/${code}.json`;
  let old = null; try { old = JSON.parse(read(file)); } catch {}
  const oldItems = old?.d?.items || [];
  const items = list(p.d.items).map((x, i) => {
    const it = { k: x.k || '', sr: x.sr || '', h: x.h || '', url: x.url || '' };
    if (x.t) it.t = x.t;
    const o = oldItems[i];
    // 같은 링크면 이미 찾아 둔 재생 주소·썸네일을 그대로 쓴다
    if (o && (o.url === it.url || (o.from && o.from === it.url))) {
      if (o.from === it.url) { it.from = o.from; it.url = o.url; }
      if (o.thumb) { it.thumb = o.thumb; it.thumbFor = o.thumbFor; }
    }
    return it;
  });
  const out = { v: 3, date: p.date, sup: p.sup || '', d: { items } };
  write(file, JSON.stringify(out) + '\n');
  write(`${code}/index.html`, sharePage(out, code));
}
// 날짜별 카톡 페이지는 내용과 상관없이 같으므로, 오늘부터 앞으로 31일치를 미리 만들어 둔다
// (관리자가 저장하기 전에 링크를 올려도 날짜 썸네일이 붙는다)
const kst = new Date(Date.now() + 9 * 3600e3);
for (let i = -1; i < 31; i++) {
  const x = new Date(Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate() + i));
  const date = x.toISOString().slice(0, 10), code = date.replace(/-/g, '');
  if (!days[code]) write(`${code}/index.html`, sharePage({ date, d: { items: [] } }, code));
}
// 공개 화면이 '가장 가까운 다음 날짜'를 찾을 수 있도록 저장된 날짜 목록을 둔다
write('data/days.json', JSON.stringify(fs.readdirSync('data').map(f => f.slice(0, -5)).filter(c => /^\d{8}$/.test(c)).sort()) + '\n');
const site = await get('nalmada/site');
// 사이트 설정(마스터): 주년 시작 연도(해마다 1월 1일에 자동 계산)와 후원신청 링크
if (site) write('site.json', JSON.stringify({ cgnFrom: +site.cgnFrom || 2005, fndFrom: +site.fndFrom || 2021, sup: String(site.sup || '').trim() }) + '\n');
console.log('바꾼 파일', changed);
