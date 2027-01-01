// 한 달 살피기: 곧 챙길 것, 달력, 결산
import { button, dayName, el, num, shift, short, toast, today, won } from './common.js?v=1';
import { AMT, CAT, DAY, KIND, MEMO, S, cat, later, leftOf, needYear, ruleAmount, ruleDay, ruleId, total } from './store.js?v=1';

const FIXED = '고정'; // 휴대폰, 관리비, 보험처럼 달마다 나가는 항목의 묶음 이름
const daysIn = (ym) => new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate();
const spentOn = (ym, id) => S.sums[ym]?.[id] || 0;
const gap = (a, b) => Math.round((new Date(`${b}T00:00`) - new Date(`${a}T00:00`)) / 864e5); // a에서 b까지 며칠

// ---------- 적기 ----------
// 정기 내역은 한 달, 만기와 갚을 날은 두 달 앞까지 봅니다. 오늘까지의 정기 내역은 '정기 내역' 칸에 나옵니다
export function soon() {
  const t = today(), ym = t.slice(0, 7), out = [];
  for (const m of [ym, shift(ym, 1)]) for (const r of S.set.rules) {
    const amount = ruleAmount(r, m), day = ruleDay(r, m);
    if (amount && day > t && gap(t, day) <= 31 && day >= S.set.open.day && !r.skip.includes(m) && !S.tx.has(ruleId(r, m))) out.push({ day, name: r.name, note: cat(r.cat).name, amount, kind: cat(r.cat).kind });
  }
  for (const a of S.set.accts) if (a.end && a.end >= t && gap(t, a.end) <= 60) out.push({ day: a.end, name: `${a.who} ${a.name || a.type} 만기`.trim(), note: a.org || a.type, amount: a.base + a.gain + later(a), kind: 'save' });
  for (const d of S.set.debts) if (d.end && leftOf(d) > 0 && gap(t, d.end) <= 60) out.push({ day: d.end, name: d.name, note: d.kind === 'borrow' ? '갚을 날' : '받을 날', amount: leftOf(d), kind: d.kind === 'borrow' ? 'out' : 'in' });
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0)).map((x) => ({ ...x, left: gap(t, x.day) }));
}
export function soonCard() {
  const l = soon(); if (!l.length) return null;
  const end = `${today().slice(0, 7)}-31`, rest = l.filter((x) => x.kind === 'out' && x.day <= end && x.left >= 0).reduce((n, x) => n + x.amount, 0);
  const line = (x) => el('li', {}, el('span', { class: `when${x.left < 0 ? ' past' : ''}` }, x.left < 0 ? '지남' : x.left ? `${x.left}일 뒤` : '오늘'), el('span', { class: 'what' }, el('b', {}, x.name), el('small', {}, `${dayName(x.day)} · ${x.note}`)), el('span', { class: `sum ${x.kind}` }, num(x.amount)));
  const ul = el('ul', { class: 'soon' }, l.slice(0, 5).map(line));
  return el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '곧 챙길 것'), l.length > 5 && button(`모두 보기 (${l.length})`, (e) => { ul.replaceChildren(...l.map(line)); e.target.remove(); }, { class: 'text' })), ul, rest > 0 && el('p', { class: 'dim' }, `이번 달 안에 ${won(rest)}이 더 나갈 예정입니다.`));
}

// ---------- 내역의 달력 ----------
// 쓰지 않은 날: 시작일부터 오늘까지, 고정 지출 말고는 지출이 없는 날
function quietDays(ym) {
  const t = today(), used = new Set(), out = new Set();
  let any = false;
  for (const x of S.tx.values()) if (x[DAY].startsWith(ym)) { any = true; if (x[KIND] === 'out' && cat(x[CAT]).group !== FIXED) used.add(x[DAY]); }
  if (any) for (let i = 1; i <= daysIn(ym); i++) { const d = `${ym}-${String(i).padStart(2, '0')}`; if (d <= t && d >= S.set.open.day && !used.has(d)) out.add(d); }
  return out;
}
export const quiet = (ym) => quietDays(ym).size;
export function calendar(ym, list, chosen, pick) {
  const by = new Map(), free = quietDays(ym), t = today();
  for (const x of list) { const v = by.get(x[DAY]) || { out: 0, in: 0, save: 0 }; v[x[KIND]] += x[AMT]; by.set(x[DAY], v); }
  return el('div', { class: 'calendar', role: 'group', 'aria-label': '날짜마다 쓴 돈' }, [...'일월화수목금토'].map((d) => el('b', { 'aria-hidden': 'true' }, d)), Array.from({ length: new Date(+ym.slice(0, 4), +ym.slice(5) - 1, 1).getDay() }, () => el('i')),
    Array.from({ length: daysIn(ym) }, (_, i) => { const d = `${ym}-${String(i + 1).padStart(2, '0')}`, v = by.get(d) || {}; return button([el('span', {}, `${i + 1}`), ['out', 'in', 'save'].map((k) => v[k] ? el('small', { class: k }, `${k === 'in' ? '+' : ''}${short(v[k])}`) : null)], () => pick(d), { class: [free.has(d) && 'free', d === t && 'now'].filter(Boolean).join(' '), 'aria-pressed': String(d === chosen), 'aria-label': `${dayName(d)}${v.out ? ` 지출 ${won(v.out)}` : ''}${v.in ? ` 수입 ${won(v.in)}` : ''}${v.save ? ` 저축 ${won(v.save)}` : ''}${free.has(d) ? ' 쓰지 않은 날' : ''}` }); }));
}

// ---------- 한눈에의 결산 ----------
export function closing(ym) {
  const t = today(), cur = ym === t.slice(0, 7), last = shift(ym, -1), upto = cur ? t.slice(8) : '31', now = {}, before = {}, o = { in: total([ym], 'in'), out: total([ym], 'out'), save: total([ym], 'save'), fixed: 0, cur, top: null, now: 0, before: 0, more: null };
  for (const c of S.set.cats) if (c.kind === 'out' && c.group === FIXED) o.fixed += spentOn(ym, c.id);
  // 이번 달은 아직 끝나지 않았으므로 지난달도 같은 날까지만 견줍니다
  for (const x of S.tx.values()) if (x[KIND] === 'out') {
    if (x[DAY].startsWith(ym)) { if (!o.top || x[AMT] > o.top[AMT]) o.top = x; if (x[DAY].slice(8) <= upto) { now[x[CAT]] = (now[x[CAT]] || 0) + x[AMT]; o.now += x[AMT]; } }
    else if (x[DAY].startsWith(last) && x[DAY].slice(8) <= upto) { before[x[CAT]] = (before[x[CAT]] || 0) + x[AMT]; o.before += x[AMT]; }
  }
  for (const [id, n] of Object.entries(now)) { const d = n - (before[id] || 0); if (d > 0 && (!o.more || d > o.more.d)) o.more = { id, d }; }
  o.had = Object.keys(before).length > 0; o.quiet = quiet(ym);
  return o;
}
export function closingCard(ym, redraw) {
  const miss = [...new Set([ym, shift(ym, -1)].map((x) => +x.slice(0, 4)))].filter((x) => !S.years.has(x) && Object.keys(S.sums).some((k) => k.startsWith(`${x}-`)));
  const head = el('h2', {}, `${+ym.slice(5)}월 결산`);
  if (miss.length) { Promise.all(miss.map(needYear)).then(() => { if (location.hash === '#view') redraw(); }).catch((e) => toast(e.message)); return el('section', { class: 'card' }, head, el('p', { class: 'empty' }, '불러오는 중')); }
  const o = closing(ym), diff = o.now - o.before, left = o.in - o.out - o.save;
  if (!o.in && !o.out && !o.save) return el('section', { class: 'card' }, head, el('p', { class: 'empty' }, '이달에는 적은 내역이 없습니다.'));
  const rows = [['이달에 남긴 돈', won(left), '이월은 빼고 수입에서 지출과 저축을 뺀 돈'], o.in > 0 && ['저축률', `${Math.round(o.save / o.in * 100)}%`, `수입 ${short(o.in)}원 가운데 ${short(o.save)}원`], o.out > 0 && ['고정 지출', won(o.fixed), `그 밖의 지출 ${won(o.out - o.fixed)}`],
    o.had && [o.cur ? '지난달 같은 날까지보다' : '지난달보다', diff ? `${won(Math.abs(diff))} ${diff > 0 ? '더 씀' : '덜 씀'}` : '같음', `${won(o.before)}에서 ${won(o.now)}`], o.had && o.more && ['가장 많이 늘어난 항목', cat(o.more.id).name, `${won(o.more.d)} 늘어남`], o.top && o.top[AMT] > 0 && ['가장 큰 지출', won(o.top[AMT]), `${dayName(o.top[DAY])} · ${o.top[MEMO] || cat(o.top[CAT]).name}`], o.quiet > 0 && ['쓰지 않은 날', `${o.quiet}일`, '고정 지출은 빼고 셉니다']].filter(Boolean);
  return el('section', { class: 'card' }, head, el('dl', { class: 'facts' }, rows.map(([k, v, note]) => el('div', {}, el('dt', {}, k), el('dd', {}, v, el('small', {}, note))))));
}
