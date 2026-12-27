// 로그인과 화면 이동
import { add } from './add.js';
import { asset } from './asset.js';
import { $, ask, el, local, session, toast } from './common.js';
import { list } from './list.js';
import { more } from './more.js';
import { S, cached, flush, forget, getState, keepCopy, onchange, take, waiting } from './store.js';
import { overview } from './view.js';

const ICON = { add: 'M12 5v14M5 12h14', list: 'M4 6h16M4 12h16M4 18h10', view: 'M5 20V10M12 20V4M19 20v-7', asset: 'M3 8h18v12H3zM3 8l3-4h12l3 4M15 14h3', more: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1' };
const PAGES = { add: ['적기', add], list: ['내역', list], view: ['한눈에', overview], asset: ['자산·연금', asset], more: ['설정', more] };
const view = $('#view');
let page = '';
function icon(d) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', d); s.append(p); return s; }
$('#nav').append(...Object.entries(PAGES).map(([k, v]) => el('a', { href: `#${k}` }, icon(ICON[k]), v[0])));

function draw() {
  if (!S.set) return;
  const [p, ...rest] = decodeURIComponent(location.hash.slice(1)).split('/');
  page = PAGES[p] ? p : 'add';
  document.title = `${PAGES[page][0]} | 가계부`;
  for (const a of $('#nav').children) if (a.hash === `#${page}`) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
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
  take(s); keepCopy();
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
