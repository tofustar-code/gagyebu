// 한눈에: 연도별과 월별 총괄. 이월 + 수입 - 지출 - 저축·투자 = 남은 돈
import { button, el, num, shift, short, toast, today, won } from './common.js?v=3';
import { closingCard } from './month.js?v=3';
import { KIND_NAME, S, cash, flow, monthsOf, startYear, total, yearList } from './store.js?v=3';

const KINDS = ['in', 'out', 'save'], ui = { tab: 'year', year: 0, ym: '' };
export function start() { ui.tab = 'year'; ui.year = startYear(); ui.ym = ''; }
const sumCat = (months, id) => months.reduce((n, m) => n + (S.sums[m]?.[id] || 0), 0);
const cell = (n) => el('td', { class: n ? '' : 'zero' }, n ? num(n) : '-'), none = () => el('td', { class: 'zero' }, '-');
const heads = (list) => el('thead', {}, el('tr', {}, list.map((t) => el('th', { scope: 'col' }, t))));
const table = (label, cls, ...body) => el('div', { class: 'scroll', tabindex: 0, role: 'region', 'aria-label': label }, el('table', { class: cls }, body));

// 묶은 막대: rows [[이름, {in, out, save}, 누르면, 지금]]
function bars(rows, label) {
  const max = Math.max(1, ...rows.flatMap((r) => KINDS.map((k) => r[1][k] || 0)));
  const read = el('p', { class: 'read', 'aria-hidden': 'true' }), say = (name, v, sep) => `${name}${sep}${KINDS.map((k) => `${KIND_NAME[k]} ${won(v[k] || 0)}`).join(sep)}`, clear = () => { read.textContent = ''; };
  return [el('div', { class: 'bars', role: 'group', 'aria-label': label, style: { '--n': rows.length } }, rows.map(([name, v, go, now]) => { const tell = () => { read.textContent = say(name, v, ' · '); }; return button([el('span', { class: 'stack' }, KINDS.map((k) => el('i', { class: k, style: { '--h': `${Math.max(0, (v[k] || 0) / max * 100)}%` } }))), el('small', {}, name)], go, { onpointerenter: tell, onfocus: tell, onpointerleave: clear, onblur: clear, class: `bar${now ? ' now' : ''}`, 'aria-label': say(name, v, ', ') }); })), read];
}
// 이월, 수입, 지출, 저축, 남은 돈을 한 줄에. 사랑나라 회비의 총괄과 같은 모양입니다
function sums(f, span, now) {
  const list = [!f.old && [f.first ? '처음에 있던 돈' : `지난${span}에서 이월`, f.carry], ['수입', f.in, f.old ? '' : '+', 'in'], ['지출', f.out, '−', 'out'], ['저축·투자', f.save, '−', 'save'], [f.old ? '쓰고 남은 돈' : now ? '지금 남은 현금' : '남은 현금', f.left, '=']].filter(Boolean);
  const later = now ? cash() - f.left : 0;
  return [el('dl', { class: 'sums', style: { '--n': list.length } }, list.map(([k, v, sign, cls]) => el('div', { 'data-sign': sign || null, class: cls }, el('dt', {}, k), el('dd', { class: v < 0 ? 'minus' : '' }, won(v))))),
    el('p', { class: 'dim note' }, [!f.old && `이월과 수입을 더하면 ${won(f.carry + f.in)}입니다.`, f.in > 0 && f.out >= 0 && (f.out <= f.in ? `수입의 ${Math.round((f.in - f.out) / f.in * 100)}%를 쓰지 않았습니다.` : `수입보다 ${won(f.out - f.in)} 더 썼습니다.`),
      later !== 0 && `${span === '달' ? '다음 달부터의' : '내년'} 날짜로 미리 적은 내역까지 셈하면 남은 현금은 ${won(cash())}입니다.`, f.old && '가계부를 시작하기 전의 기록이라 남은 현금에는 더하지 않았습니다.', f.cut && `${S.set.open.day.slice(0, 7).replace('-', '년 ')}월 전에 적은 내역은 넣지 않았습니다.`].filter(Boolean).join(' '))];
}
const ranked = (ms, k) => S.set.cats.filter((c) => c.kind === k).map((c) => ({ c, n: sumCat(ms, c.id) })).concat(k === 'out' ? lostCats(ms) : []).filter((x) => x.n).sort((a, b) => b.n - a.n);
// 항목 표에 없는 번호로 남은 내역도 빠뜨리지 않고 보여 줍니다(합계에는 지출로 들어 있습니다)
const lostCats = (ms) => { const has = new Set(S.set.cats.map((c) => c.id)), ids = new Set(ms.flatMap((m) => Object.keys(S.sums[m] || {}))); return [...ids].filter((id) => !has.has(id)).map((id) => ({ c: { id, name: '지운 항목' }, n: sumCat(ms, id) })); };
// 분류: 항목마다 금액과 막대. before가 있으면 같은 기간끼리 견줍니다
function kinds(f, period, before, done) {
  return el('div', { class: 'three' }, KINDS.map((k) => { const l = ranked(f.use, k), top = Math.max(1, ...l.map((x) => x.n)); return el('section', { class: `card kind ${k}` }, el('div', { class: 'side' }, el('h2', {}, KIND_NAME[k]), el('strong', {}, won(f[k]))),
    l.length ? el('ul', { class: 'ranks' }, l.map(({ c, n }) => { const p = before ? sumCat(before, c.id) : 0, d = p > 0 ? Math.round((sumCat(done, c.id) / p - 1) * 100) : 0; return el('li', {}, el('a', { href: `#list/${period}/${c.id}` }, el('span', {}, el('b', {}, c.name), el('small', {}, [f[k] > 0 && `${Math.round(n / f[k] * 100)}%`, d !== 0 && `지난해보다 ${Math.abs(d)}% ${d > 0 ? '많음' : '적음'}`].filter(Boolean).join(' · '))), el('span', { class: 'sum' }, num(n)), el('i', { class: k, style: { '--w': `${Math.max(0, n / top * 100)}%` } }))); })) : el('p', { class: 'dim' }, '아직 없습니다.')); }));
}
async function copyText(f, name, now) {
  const t = today().split('-').map(Number), part = (k) => ranked(f.use, k).map(({ c, n }) => `\n- ${c.name}: ${won(n)}`).join('');
  const s = [`[가계부] ${name} ${now ? `현황(${t[1]}. ${t[2]}. 현재)` : '결산'}`, !f.old && `이월: ${won(f.carry)}`, ...KINDS.map((k) => `${KIND_NAME[k]}: ${won(f[k])}${part(k)}`), `남은 돈: ${won(f.left)}`].filter(Boolean).join('\n');
  try { await navigator.clipboard.writeText(s); toast('복사했습니다. 메모나 메신저에 붙여 넣으세요.'); } catch { prompt('아래 글을 복사해 주세요.', s); }
}
const acts = (f, name, now) => el('div', { class: 'acts' }, button('결산 글 복사', () => copyText(f, name, now), { class: 'btn small' }), button('인쇄', () => print(), { class: 'btn small' }));

function yearView(redraw, toMonth) {
  const years = yearList(), y = ui.year, now = +today().slice(0, 4), ms = monthsOf(y), f = flow(ms), passed = y === now ? +today().slice(5, 7) : 12;
  const done = ms.slice(0, passed), before = monthsOf(y - 1).slice(0, passed), rows = years.map((x) => ({ y: x, ...flow(monthsOf(x)) })), live = rows.filter((r) => !r.old), all = (k) => live.reduce((n, r) => n + r[k], 0), i = years.indexOf(y);
  const go = (x) => redraw({ year: x });
  return [el('div', { class: 'head' }, el('div', { class: 'month' }, button('‹', () => go(years[i - 1]), { 'aria-label': '앞 해', disabled: i <= 0 }), el('h2', {}, `${y}년 총괄`), button('›', () => go(years[i + 1]), { 'aria-label': '다음 해', disabled: i >= years.length - 1 }), years.length > 2 && el('select', { 'aria-label': '보는 해', value: y, onchange: (e) => go(+e.target.value) }, years.map((x) => el('option', { value: x }, `${x}년`)))), acts(f, `${y}년`, y === now)),
    sums(f, '해', y === now), kinds(f, y, before, done),
    el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '달마다'), el('ul', { class: 'legend' }, KINDS.map((k) => el('li', {}, el('i', { class: k }), KIND_NAME[k])))), bars(ms.map((m) => [`${+m.slice(5)}월`, f.use.includes(m) ? Object.fromEntries(KINDS.map((k) => [k, total([m], k)])) : {}, () => toMonth(m), m === today().slice(0, 7)]), `${y}년 달마다 수입, 지출, 저축`), el('p', { class: 'dim' }, '막대를 누르면 그달의 총괄로 갑니다.')),
    el('section', { class: 'card' }, el('h2', {}, '해마다의 합계'), table('해마다의 합계', 'wide', heads(['해', '이월', '수입', '이월과 수입', '지출', '저축·투자', '남은 현금']),
      el('tbody', {}, rows.map((r) => el('tr', { class: r.y === y ? 'here' : '' }, el('th', { scope: 'row' }, button(`${r.y}년`, () => go(r.y), { class: 'text' })), r.old ? none() : cell(r.carry), cell(r.in), r.old ? none() : cell(r.carry + r.in), cell(r.out), cell(r.save), r.old ? none() : cell(r.left)))),
      live.length > 0 && el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, '전체'), cell(S.set.open.amount), cell(all('in')), cell(S.set.open.amount + all('in')), cell(all('out')), cell(all('save')), cell(cash())))),
      el('p', { class: 'dim' }, `단위는 원입니다. 전체의 이월은 가계부를 시작할 때의 금액 ${won(S.set.open.amount)}입니다.${rows.length > live.length ? ' 시작하기 전의 해는 전체에 넣지 않았습니다.' : ''}`))];
}
function monthView(redraw, toMonth) {
  const ym = ui.ym, now = today().slice(0, 7), y = ym.slice(0, 4), f = flow([ym]), ms = monthsOf(y), year = flow(ms), name = `${y}년 ${+ym.slice(5)}월`;
  const full = KINDS.map((k) => { const l = ranked(year.use, k); return l.length ? el('tbody', { class: k }, el('tr', { class: 'sub' }, el('th', { scope: 'row' }, KIND_NAME[k]), year.use.map((m) => cell(total([m], k))), cell(year[k])), l.map(({ c, n }) => el('tr', {}, el('th', { scope: 'row' }, c.name), year.use.map((m) => cell(S.sums[m]?.[c.id] || 0)), cell(n)))) : null; }).filter(Boolean);
  return [el('div', { class: 'head' }, el('div', { class: 'month' }, button('‹', () => toMonth(shift(ym, -1)), { 'aria-label': '앞 달' }), el('h2', {}, `${name} 총괄`), button('›', () => toMonth(shift(ym, 1)), { 'aria-label': '다음 달' }), ym !== now && button('이번 달', () => toMonth(now), { class: 'btn small' })), acts(f, name, ym === now)),
    sums(f, '달', ym === now), kinds(f, ym), closingCard(ym, () => redraw({})),
    el('section', { class: 'card' }, el('h2', {}, `${y}년 달마다의 합계`), table(`${y}년 달마다의 합계`, 'wide', heads(['달', '이월', '수입', '지출', '저축·투자', '남은 현금']),
      el('tbody', {}, year.use.map((m) => { const r = flow([m]); return el('tr', { class: m === ym ? 'here' : '' }, el('th', { scope: 'row' }, button(`${+m.slice(5)}월`, () => toMonth(m), { class: 'text' })), r.old ? none() : cell(r.carry), cell(r.in), cell(r.out), cell(r.save), r.old ? none() : cell(r.left)); })),
      el('tfoot', {}, el('tr', {}, el('th', { scope: 'row' }, '전체'), year.old ? none() : cell(year.carry), cell(year.in), cell(year.out), cell(year.save), year.old ? none() : cell(year.left))))),
    el('section', { class: 'card' }, el('h2', {}, `${y}년 항목마다 달마다`), full.length ? table(`${y}년 항목마다 달마다`, 'year', heads(['항목', ...year.use.map((m) => `${+m.slice(5)}월`), '합계']), full) : el('p', { class: 'empty' }, '적은 내역이 없습니다.'))];
}
export function overview(view) {
  if (!yearList().includes(ui.year)) ui.year = startYear();
  const redraw = (v) => { Object.assign(ui, v); const at = scrollY; overview(view); scrollTo(0, at); }, toMonth = (ym) => { const jump = ui.tab !== 'month'; redraw({ tab: 'month', ym }); if (jump) scrollTo(0, 0); };
  const now = today(), first = () => (String(ui.year) === now.slice(0, 4) ? now.slice(0, 7) : `${ui.year}-${ui.year > +now.slice(0, 4) ? '01' : '12'}`), d = now.split('-').map(Number);
  if (ui.tab === 'month' && !ui.ym) ui.ym = first();
  view.replaceChildren(el('div', { class: 'title' }, el('h1', {}, '한눈에'), el('div', { class: 'seg tabs', role: 'group', 'aria-label': '보는 방법' }, [['year', '연도별'], ['month', '월별']].map(([k, n]) => button(n, () => { if (k !== ui.tab) redraw(k === 'year' ? { tab: k, year: yearList().includes(+ui.ym.slice(0, 4)) ? +ui.ym.slice(0, 4) : ui.year } : { tab: k, ym: first() }); }, { 'aria-pressed': String(ui.tab === k) })))),
    el('section', { class: 'book' }, el('p', {}, `${d[0]}. ${d[1]}. ${d[2]}. 남은 현금`), el('strong', {}, won(cash()))), el('div', { class: 'over' }, ui.tab === 'year' ? yearView(redraw, toMonth) : monthView(redraw, toMonth)));
}
