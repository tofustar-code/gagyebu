// 로그인과 화면 이동
import { add } from './add.js?v=3';
import { asset } from './asset.js?v=3';
import { $, ask, el, local, session, toast } from './common.js?v=3';
import { list } from './list.js?v=3';
import { more } from './more.js?v=3';
import { dues, estate } from './estate.js?v=3';
import { S, cached, flush, forget, getState, keepCopy, onchange, take, waiting } from './store.js?v=3';
import { heal, trip } from './trip.js?v=3';
import { overview, start } from './view.js?v=3';

const ICON = { trip: 'M10 20l2-6-8-3 1-2 9 2 4-5a1.8 1.8 0 0 1 3 2l-4 5 1 8-2 1-3-7-3 5z', estate: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6', add: 'M12 5v14M5 12h14', list: 'M4 6h16M4 12h16M4 18h10', view: 'M5 20V10M12 20V4M19 20v-7', young: 'M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 11a3 3 0 1 0 0-6M17 14c3 .4 5 2.7 5 6', asset: 'M3 8h18v12H3zM3 8l3-4h12l3 4M15 14h3', more: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1' };
const PAGES = { add: ['적기', add], view: ['한눈에', overview], list: ['내역', list], asset: ['자산·연금', asset], trip: ['여행', trip], estate: ['부동산', estate], more: ['설정', more] };
// 한눈에를 누르면 늘 연도별부터 보여 줍니다. 뒤로 가기로 돌아오면 보던 달이 그대로 있습니다
const MENU = ['add', 'view', 'list', 'asset', 'trip', 'estate', 'young', 'more'], LINK = { young: ['영앤부', '../moim/young/'] }; // 영앤부는 모임 사이트로 갑니다
const view = $('#view');
let page = '';
function icon(d) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; }
$('#nav').append(...MENU.map((k) => el('a', { href: LINK[k]?.[1] || `#${k}`, onclick: k === 'view' ? () => { start(); if (page === 'view') { draw(); scrollTo(0, 0); } } : null }, icon(ICON[k]), (LINK[k] || PAGES[k])[0])));

function draw() {
  if (!S.set) return;
  const [p, ...rest] = decodeURIComponent(location.hash.slice(1)).split('/');
  page = PAGES[p] ? p : 'add';
  document.title = `${PAGES[page][0]} | 가계부`;
  for (const a of $('#nav').children) if (a.hash === `#${page}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  const near = dues().filter((x) => x.left <= 30).length, mark = [...$('#nav').children].find((a) => a.hash === '#estate'); // 한 달 안에 낼 돈이 있으면 메뉴에 표시합니다
  if (near) { mark.dataset.near = near; mark.setAttribute('aria-label', `부동산, 한 달 안에 낼 돈 ${near}건`); } else { delete mark.dataset.near; mark.removeAttribute('aria-label'); }
  PAGES[page][1](view, rest);
}
function badge() { const n = waiting(); $('#sync').textContent = n ? (navigator.onLine === false ? `연결되면 저장 ${n}건` : `저장 중 ${n}건`) : ''; }
// 적는 중이면 화면을 다시 그리지 않습니다
const typing = () => { const f = view.querySelector('form[data-busy]'); return !!f && (page === 'add' || f.contains(document.activeElement)); };
onchange((why) => { badge(); if (why !== 'sync' && !typing()) draw(); });
addEventListener('hashchange', () => { draw(); scrollTo(0, 0); });
addEventListener('online', badge); addEventListener('offline', badge);

function show() { $('#login').hidden = true; $('#app').hidden = false; draw(); badge(); }
let asked = 0;
async function fresh() {
  asked = Date.now();
  await flush();
  const s = await getState();
  // 받아 오는 사이에 적은 내역은 take가 다시 얹습니다
  take(s); keepCopy(); heal().catch(() => {}); // 나중에 나온 환율로 외화 경비를 다시 셉니다
  if (!typing() && !$('dialog[open]')) draw();
  if (S.linked) ask('stock').then((r) => { if (r.stock && r.stock.at !== S.stock?.at) { S.stock = r.stock; if (page === 'asset' && !typing() && !$('dialog[open]')) draw(); } }).catch(() => {});
}
// 휴대폰에서 다시 열었을 때 10분이 지났으면 새로 받습니다
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.set && Date.now() - asked > 600000) fresh().catch(() => {}); });

session.ended = () => { session.set(''); forget(false); document.querySelectorAll('dialog').forEach((d) => d.remove()); view.replaceChildren(); $('#app').hidden = true; $('#login').hidden = false; };
export async function logout() {
  await flush();
  if (waiting() && !confirm(`아직 저장하지 못한 내역이 ${waiting()}건 있습니다. 로그아웃하면 사라집니다. 로그아웃할까요?`)) return;
  await ask('logout').catch(() => {});
  forget(true); session.ended();
}
$('#login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, b = $('button', f), err = $('.error', f), keep = f.keep.checked;
  err.hidden = true; b.disabled = true; b.textContent = '확인하는 중';
  try {
    const r = await ask('login', { password: f.password.value, keep });
    session.set(r.admin, keep); local.set('gagyebu-keep', keep ? '1' : null);
    if (keep) navigator.storage?.persist?.().catch(() => {}); // 기기에 둔 자료를 브라우저가 마음대로 지우지 않게 부탁합니다
    f.password.value = ''; asked = Date.now(); take(r.state); keepCopy(); show(); flush();
    if (S.linked) fresh().catch(() => {});
  } catch (x) { err.textContent = x.message; err.hidden = false; }
  b.disabled = false; b.textContent = '로그인';
});
$('#login').keep.checked = !!local.get('gagyebu-keep');
if (session.get()) {
  const old = cached();
  if (old) { take(old); show(); } else { $('#login').hidden = false; $('#login button').textContent = '여는 중'; $('#login button').disabled = true; }
  fresh().then(() => { if (!old) show(); }).catch((x) => { if (x.status === 401) return; if (old) toast('서버에 연결하지 못해 지난번 자료를 보여 드립니다.'); else { $('#login .error').textContent = x.message; $('#login .error').hidden = false; } }).finally(() => { $('#login button').textContent = '로그인'; $('#login button').disabled = false; });
} else $('#login').hidden = false;
