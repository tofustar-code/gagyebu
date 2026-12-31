// 한눈에: 한 해의 흐름, 항목별 합계, 연도별 누계
import { button, el, num, short, today, won } from './common.js';
import { budgetCard, closingCard } from './month.js';
import { KIND_NAME, S, cash, cat, monthsOf, startYear, total, yearList } from './store.js';

const ui = { year: 0, kind: 'out' };
const KINDS = ['in', 'out', 'save'];
const sumCat = (months, id) => months.reduce((n, m) => n + (S.sums[m]?.[id] || 0), 0);
// 묶은 막대: rows [[이름, {in, out, save}, 누르면]]
export function bars(rows, keys, label) {
  const max = Math.max(1, ...rows.flatMap((r) => keys.map((k) => r[1][k] || 0)));
  const read = el('p', { class: 'read', 'aria-hidden': 'true' }), tell = (name, v) => { read.textContent = `${name} · ${keys.map((k) => `${KIND_NAME[k]} ${won(v[k] || 0)}`).join(' · ')}`; }, clear = () => { read.textContent = ''; };
  return [el('div', { class: 'bars', role: 'group', 'aria-label': label, style: { '--n': rows.length } }, rows.map(([name, v, go, now]) => el(go ? 'button' : 'div', { type: go ? 'button' : null, onclick: go, onpointerenter: () => tell(name, v), onfocus: () => tell(name, v), onpointerleave: clear, onblur: clear, class: `bar${now ? ' now' : ''}`, 'aria-label': `${name} ${keys.map((k) => `${KIND_NAME[k] || k} ${won(v[k] || 0)}`).join(', ')}` },
    el('span', { class: 'stack' }, keys.map((k) => el('i', { class: k, style: { '--h': `${Math.max(0, (v[k] || 0) / max * 100)}%` } }))), el('small', {}, name)))), read];
}
export const legend = (keys) => el('ul', { class: 'legend' }, keys.map((k) => el('li', {}, el('i', { class: k }), KIND_NAME[k])));

export function overview(view) {
  const years = yearList(), now = +today().slice(0, 4);
  if (!years.includes(ui.year)) ui.year = startYear();
  const y = ui.year, ms = monthsOf(y), v = Object.fromEntries(KINDS.map((k) => [k, total(ms, k)])), left = v.in - v.out - v.save, passed = y === now ? +today().slice(5, 7) : 12, first = Math.max(0, ms.findIndex((m) => Object.values(S.sums[m] || {}).some(Boolean))), span = Math.max(1, passed - first), done = ms.slice(0, passed); // 아직 오지 않은 달에 미리 적은 내역은 평균에서 뺍니다. 처음 적은 달부터 평균을 냅니다
  const has = S.set.cats.map((c) => ({ c, n: sumCat(ms, c.id) })), list = has.filter((x) => x.c.kind === ui.kind && x.n).sort((a, b) => b.n - a.n), top = Math.max(1, ...list.map((x) => x.n)), before = monthsOf(y - 1).slice(0, passed), had = total(before, ui.kind);
  const redraw = (k, x) => { ui[k] = x; const at = scrollY; overview(view); scrollTo(0, at); };
  // 연도별 누계
  let a = S.set.open.amount, b = 0;
  const from = S.set.open.day.slice(0, 7), rows = years.map((yy) => { const m = monthsOf(yy), r = Object.fromEntries(KINDS.map((k) => [k, total(m, k)])), c = m.filter((x) => x >= from); a += total(c, 'in') - total(c, 'out') - total(c, 'save'); b += r.save; return { yy, ...r, cash: c.length ? a : 0, saved: b }; });
  const cell = (n) => el('td', { class: n ? '' : 'zero' }, n ? num(n) : '-');
  const table = KINDS.map((k) => { const l = has.filter((x) => x.c.kind === k && x.n); return l.length ? el('tbody', { class: k }, el('tr', { class: 'sub' }, el('th', { scope: 'row' }, KIND_NAME[k]), ms.map((m) => cell(total([m], k))), cell(v[k])), l.map(({ c, n }) => el('tr', {}, el('th', { scope: 'row' }, c.name), ms.map((m) => cell(S.sums[m]?.[c.id] || 0)), cell(n)))) : null; });
  view.replaceChildren(
    el('div', { class: 'title' }, el('h1', {}, '한눈에'), years.length > 1 ? el('div', { class: 'seg scroll', role: 'group', 'aria-label': '연도' }, years.map((x) => button(`${x}년`, () => redraw('year', x), { 'aria-pressed': String(x === y) }))) : el('span', { class: 'dim' }, `${y}년`)),
    el('div', { class: 'cards' }, KINDS.map((k) => el('div', { class: `fig ${k}` }, el('span', {}, KIND_NAME[k]), el('b', {}, won(v[k])), el('small', {}, `한 달 평균 ${short(total(done, k) / span)}원`))), el('div', { class: 'fig left' }, el('span', {}, '쓰고 남은 돈'), el('b', { class: left < 0 ? 'out' : '' }, won(left)), el('small', {}, v.in > 0 ? (v.out <= v.in ? `수입의 ${Math.round((v.in - v.out) / v.in * 100)}%를 쓰지 않음` : `수입보다 ${short(v.out - v.in)}원 더 씀`) : `${y}년 1월부터`))),
    el('div', { class: 'cols even pair' }, closingCard(y, () => redraw('year', y)), budgetCard(y)),
    el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '달마다'), legend(KINDS)), bars(ms.map((m) => [`${+m.slice(5)}월`, Object.fromEntries(KINDS.map((k) => [k, total([m], k)])), () => { location.hash = `list/${m}`; }, m === today().slice(0, 7)]), KINDS, `${y}년 달마다 수입, 지출, 저축`), el('p', { class: 'dim' }, '막대를 누르면 그달 내역으로 갑니다.')),
    el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '항목마다'), el('div', { class: 'seg', role: 'group', 'aria-label': '종류' }, KINDS.map((k) => button(KIND_NAME[k], () => redraw('kind', k), { 'aria-pressed': String(ui.kind === k) })))),
      list.length ? el('ul', { class: 'ranks' }, list.map(({ c, n }) => { const p = sumCat(before, c.id), d = p ? Math.round((sumCat(ms.slice(0, passed), c.id) / p - 1) * 100) : null; return el('li', {}, el('a', { href: `#list/${y}/${c.id}` }, el('span', {}, el('b', {}, c.name), el('small', {}, `${v[ui.kind] > 0 ? `${Math.round(n / v[ui.kind] * 100)}%` : ''}${d == null || Math.abs(d) < 1 ? '' : ` · 지난해보다 ${Math.abs(d)}% ${d > 0 ? '많음' : '적음'}`}`)), el('span', { class: 'sum' }, num(n)), el('i', { class: ui.kind, style: { '--w': `${Math.max(0, n / top * 100)}%` } }))); })) : el('p', { class: 'empty' }, `${y}년에 적은 ${KIND_NAME[ui.kind]}이 없습니다.`),
      had > 0 && el('p', { class: 'dim' }, `지난해 같은 기간에는 모두 ${won(had)}이었습니다.`)),
    el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '연도별 누계'), rows.length > 1 && legend(KINDS)),
      rows.length > 1 && bars(rows.map((r) => [`${r.yy}`, r, () => redraw('year', r.yy), r.yy === y]), KINDS, '연도별 수입, 지출, 저축'),
      el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['연도', '수입', '지출', '저축·투자', '저축 누계', '남은 현금'].map((t) => el('th', { scope: 'col' }, t)))), el('tbody', {}, rows.map((r) => el('tr', {}, el('th', { scope: 'row' }, `${r.yy}년`), cell(r.in), cell(r.out), cell(r.save), cell(r.saved), cell(r.cash)))),
        rows.length > 1 && el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, '모두'), ...['in', 'out', 'save'].map((k) => cell(rows.reduce((n, r) => n + r[k], 0))), cell(b), cell(cash()))))), el('p', { class: 'dim' }, `남은 현금은 이월 금액 ${won(S.set.open.amount)}에서 시작해 해마다 이어서 더합니다.`)),
    el('section', { class: 'card' }, el('h2', {}, `${y}년 전체 표`), table.some(Boolean) ? el('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': `${y}년 전체 표` }, el('table', { class: 'year' }, el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, '항목'), ms.map((m) => el('th', { scope: 'col' }, `${+m.slice(5)}월`)), el('th', { scope: 'col' }, '합계'))), table.filter(Boolean))) : el('p', { class: 'empty' }, '적은 내역이 없습니다.')));
}
