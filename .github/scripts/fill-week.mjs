// 다음 주(월~주일) 7일분의 퐁당 콘텐츠를 data/YYYYMMDD.json 에 채운다. 매주 화요일 저녁에 돌린다.
// 사용: node .github/scripts/fill-week.mjs [--week=YYYY-MM-DD(월요일)] [--dry]
// - 요일마다 지난주 같은 요일에 쓴 퐁당 회차를 찾아, 같은 시리즈의 바로 다음 회차를 넣는다. 편수도 1씩 늘린다.
// - Firebase에 없는 날은 사이트와 관리자 화면이 data/ 사본을 읽으므로, 로그인 없이 파일만 써도 반영된다.
// - 관리자가 이미 저장한 날(Firebase에 있는 날)은 건드리지 않는다.
// - 다음 회차가 아직 퐁당에 없으면 링크를 비워 두고 알린다. 나중에 다시 돌리면 그날만 채운다.
import fs from 'node:fs';

const DB = 'https://cgn-hub-9ce32-default-rtdb.asia-southeast1.firebasedatabase.app';
const API = 'https://api.fondant.kr/v1/contents/program';
const SITE = 'https://cgn210-alt.github.io/nalmada-daily/';
const SUPPORT = 'https://online.mrm.or.kr/DhDGO0b?roselect=regular';
const DAYS = ['월', '화', '수', '목', '금', '토', '주일'];
const arg = n => process.argv.find(a => a.startsWith(`--${n}=`))?.split('=')[1];
const dry = process.argv.includes('--dry');

const utc = s => new Date(s + 'T00:00:00Z');
const add = (s, n) => new Date(utc(s).getTime() + n * 864e5).toISOString().slice(0, 10);
const ymd = s => s.replace(/-/g, '');
const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const start = arg('week') || add(today, 7 - (utc(today).getUTCDay() + 6) % 7);
if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || utc(start).getUTCDay() !== 1) throw new Error('주 시작일은 월요일이어야 합니다: ' + start);

const json = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} ${r.status}`); return r.json(); };
const local = d => { try { return JSON.parse(fs.readFileSync(`data/${ymd(d)}.json`, 'utf8')); } catch { return null; } };
const fondant = p => Object.values(p?.d?.items || {}).find(x => x?.k?.startsWith('퐁당'));

// 회차 주소에서 시리즈와 회차를 꺼낸다(짧은 주소는 한 번 풀어서)
async function ids(url) {
  let u = url;
  if (/^https:\/\/fnd\.my\//.test(u)) u = (await fetch(u, { redirect: 'manual' })).headers.get('location') || '';
  const m = u.match(/^https:\/\/www\.fondant\.kr\/series\/([^/?]+)(?:\/play)?\?(?:.*&)?ep=([^&]+)/);
  return m && { series: m[1], ep: m[2] };
}
async function episodes(series) {
  const all = [];
  for (let p = 1; p <= 200; p++) {
    const r = await fetch(`${API}/${series}/media?type=episode&sort=asc&page=${p}`);
    if (r.status === 404 && p > 1) break;  // 마지막 쪽 다음
    if (!r.ok) throw new Error(`퐁당 회차 목록 ${r.status}`);
    const { list } = await r.json();
    all.push(...list);
    if (list.length < 10) break;
  }
  return all;
}

const from = add(start, -56);
const saved = await json(`${DB}/nalmada/days.json?orderBy=${encodeURIComponent('"$key"')}&startAt=${encodeURIComponent(`"${ymd(from)}"`)}&endAt=${encodeURIComponent(`"${ymd(add(start, 6))}"`)}`) || {};
const day = d => saved[ymd(d)] || local(d);

const lines = [], problems = [];
for (let i = 0; i < 7; i++) {
  const date = add(start, i), label = `${+date.slice(5, 7)}/${+date.slice(8)}(${DAYS[i]})`, link = `${SITE}${ymd(date)}/`;
  const now = fondant(day(date));
  if (now?.url) { lines.push(`${label} ${now.h}${now.t ? ' - ' + now.t : ''}\n${link}`); continue; }
  if (saved[ymd(date)]) { problems.push(`${label} 관리자가 퐁당 링크 없이 저장해 둔 날이라 채우지 않음`); continue; }
  let prev = null, at = null;
  for (let w = 1; w <= 8 && !at; w++) {
    prev = fondant(day(add(date, -7 * w)));
    if (prev?.url) at = await ids(prev.url);
  }
  if (!at) { problems.push(`${label} 이전 회차를 찾지 못함`); continue; }
  const list = await episodes(at.series), n = list.findIndex(x => x.id === at.ep);
  const next = n < 0 ? null : list[n + 1];
  const h = prev.h.trim().replace(/(\d+)편$/, (_, x) => `${+x + 1}편`);
  if (!next) { problems.push(`${label} ${h}: ${n < 0 ? '이전 회차가 퐁당 목록에 없음' : '다음 회차가 아직 퐁당에 없음'}`); continue; }
  const t = next.info.title.trim(), url = `https://www.fondant.kr/series/${at.series}/play?ep=${next.id}`;
  const dayNo = Math.round((utc(date) - utc(date.slice(0, 4) + '-01-01')) / 864e5) + 1;
  const out = { v: 3, date, sup: day(add(date, -7))?.sup || SUPPORT, d: { items: [
    { k: '일일통독 · CGN과 함께', sr: '', h: `${dayNo}일차`, url: '' },
    { k: '생명의 삶 · 영적 회복', sr: '', h: '생명의 삶 큐티', url: '' },
    { k: '퐁당 · 복음에 빠지다', sr: '', h, url, t },
  ] } };
  if (!dry) fs.writeFileSync(`data/${ymd(date)}.json`, JSON.stringify(out) + '\n');
  lines.push(`${label} ${h} - ${t}\n${link}`);
}
if (!dry) {
  const codes = fs.readdirSync('data').map(f => f.slice(0, -5)).filter(c => /^\d{8}$/.test(c)).sort();
  fs.writeFileSync('data/days.json', JSON.stringify(codes) + '\n');
}
const end = add(start, 6), md = s => `${+s.slice(5, 7)}월 ${+s.slice(8)}일`;
console.log(`[날마다 퐁당] ${md(start)}~${md(end)}\n\n${lines.join('\n\n')}`);
if (problems.length) { console.log(`\n확인 필요\n${problems.join('\n')}`); process.exitCode = 2; }
