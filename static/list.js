// 내역: 한 달씩 날짜별로 보고, 찾고, 고칩니다
import { editTx, row } from './add.js';
import { button, dayName, el, shift, today, won } from './common.js';
import { AMT, AT, CAT, DAY, KIND, KIND_NAME, MEMO, S, WHO, cat, needYear } from './store.js';

const ui = { ym: '', cat: '', q: '', all: false };
// 주소: #list/2026-12/food
export function list(view, [ym, c]) {
  if (/^\d{4}(-\d{2})?$/.test(ym || '')) { ui.ym = ym; ui.cat = c || ''; ui.q = ''; history.replaceState(null, '', '#list'); }
  ui.ym ||= today().slice(0, 7);
  const y = +ui.ym.slice(0, 4), whole = ui.ym.length === 4;
  const go = (v) => { ui.ym = v; list(view, []); };
  const out = el('div', {}), sum = el('p', { class: 'dim', role: 'status' });
  const used = S.set.cats.filter((x) => !x.off || x.id === ui.cat);
  const paint = () => {
    const q = ui.q.toLowerCase().replace(/[\s,]/g, ''), a = [...S.tx.values()].filter((t) => t[DAY].startsWith(ui.ym) && (!ui.cat || t[CAT] === ui.cat || t[KIND] === ui.cat) && (!q || `${t[MEMO]}${cat(t[CAT]).name}${t[WHO]}${t[AMT]}`.toLowerCase().replace(/\s/g, '').includes(q))).sort((x, z) => (z[DAY] < x[DAY] ? -1 : z[DAY] > x[DAY] ? 1 : z[AT] - x[AT]));
    const by = (k) => a.filter((t) => t[KIND] === k).reduce((n, t) => n + t[AMT], 0);
    sum.textContent = `${a.length}건${Object.entries(KIND_NAME).map(([k, n]) => (by(k) ? ` · ${n} ${won(by(k))}` : '')).join('')}`;
    const days = Map.groupBy ? Map.groupBy(a.slice(0, ui.all ? 1e9 : 200), (t) => t[DAY]) : a.slice(0, ui.all ? 1e9 : 200).reduce((m, t) => m.set(t[DAY], [...(m.get(t[DAY]) || []), t]), new Map());
    out.replaceChildren(...(a.length ? [...days].map(([d, l]) => { const n = l.filter((t) => t[KIND] === 'out').reduce((s, t) => s + t[AMT], 0); return el('section', { class: 'day' }, el('h2', {}, dayName(d), n !== 0 && el('span', {}, won(n))), el('ul', { class: 'rows' }, l.map((t) => row(t, editTx)))); }) : [el('p', { class: 'empty' }, ui.q || ui.cat ? '찾는 내역이 없습니다.' : '이 기간에는 적은 내역이 없습니다.')]), a.length > 200 && !ui.all ? button(`나머지 ${a.length - 200}건 더 보기`, () => { ui.all = true; paint(); }, { class: 'btn wide' }) : '');
  };
  view.replaceChildren(el('div', { class: 'narrow' },
    el('div', { class: 'month' }, button('‹', () => go(whole ? String(y - 1) : shift(ui.ym, -1)), { 'aria-label': whole ? '지난해' : '지난달' }), el('h1', {}, whole ? `${y}년` : `${y}년 ${+ui.ym.slice(5)}월`), button('›', () => go(whole ? String(y + 1) : shift(ui.ym, 1)), { 'aria-label': whole ? '다음 해' : '다음 달' }), button(whole ? '달로 보기' : '한 해 보기', () => go(whole ? `${y}-${today().slice(5, 7)}` : String(y)), { class: 'btn small' })),
    el('div', { class: 'tools' }, el('input', { type: 'search', placeholder: '내용이나 금액 찾기', 'aria-label': '내역 찾기', value: ui.q, oninput: (e) => { ui.q = e.target.value; ui.all = false; paint(); } }),
      el('select', { 'aria-label': '항목 고르기', value: ui.cat, onchange: (e) => { ui.cat = e.target.value; ui.all = false; paint(); } }, el('option', { value: '' }, '모든 항목'), Object.entries(KIND_NAME).map(([k, n]) => el('optgroup', { label: n }, el('option', { value: k }, `${n} 모두`), used.filter((x) => x.kind === k).map((x) => el('option', { value: x.id }, x.name)))))), sum, out));
  paint();
  if (!S.years.has(y)) needYear(y).then(() => { if (+ui.ym.slice(0, 4) === y && location.hash === '#list') paint(); }).catch((e) => { out.replaceChildren(el('p', { class: 'empty' }, e.message)); });
}
