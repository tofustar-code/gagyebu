// 여행: 여행마다 경비를 적습니다. 외화는 쓴 날의 환율로 원화를 세고, 합계는 가계부의 여행비로 들어갑니다
import { button, dayName, el, formDialog, newId, num, toast, today, won } from './common.js?v=2';
import { near, rateOn } from './fx.js?v=2';
import { ALL, curName, findPlaces } from './places.js?v=2';
import { openReceipts, receiptBox, receiptsOf } from './receipts.js?v=2';
import { S, amountOf, bookCat, books, cat, change, linesOf, saveSet, sumOf } from './store.js?v=2';

const SORTS = { 교통: '항공,비행기,기차,ktx,srt,버스,지하철,택시,렌트,주유,톨비,통행료,주차,페리,우버,그랩,교통', 숙박: '숙박,호텔,펜션,리조트,에어비앤비,민박,료칸,호스텔', 식비: '식당,점심,저녁,아침,카페,커피,간식,맥주,마트,편의점,빵,술,식사,밥,조식', 관광: '입장,투어,박물관,미술관,공연,체험,관광,티켓,마사지,가이드,케이블카', 쇼핑: '선물,기념품,면세,쇼핑,옷', 기타: '유심,esim,보험,환전,비자,로밍,팁' };
const gap = (a, b) => Math.round((new Date(`${b}T00:00`) - new Date(`${a}T00:00`)) / 864e5);
const span = (b) => { const f = (d) => `${+d.slice(0, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8)}.`; return b.end > b.start ? `${f(b.start)} ~ ${f(b.end)}` : f(b.start); };
const live = () => books('trip').filter((b) => !b.done).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : a.at - b.at));
const mem = { id: '', cur: {} }; // 적기 화면에서 고른 여행과 화폐
export const ready = () => { if (S.version >= 5) return true; toast('구글 서버 코드를 새 버전으로 배포한 뒤 쓸 수 있습니다.'); return false; };
export const clean = (s) => s.replace(/^[=+@'\s]+/, ''); // 서버와 같은 방법으로 다듬어야 합계와 이름이 그대로입니다
const when = (b) => { const t = today(); return t < b.start ? `${gap(t, b.start)}일 뒤 출발` : t > b.end ? '여행이 끝났습니다. 다 적었으면 완료를 누르세요' : `여행 ${gap(b.start, t) + 1}일째`; };
const unit = (rate) => (rate < 1 ? 1000 : rate < 50 ? 100 : 1); // 1동 0.05원보다 1,000동 51원이 읽기 쉽습니다
const fine = (n) => n.toLocaleString('ko-KR', { maximumFractionDigits: 3 });
const rateText = (code, rate) => { const u = unit(rate), v = rate * u; return `${num(u)}${curName(code)} ${v.toLocaleString('ko-KR', { maximumFractionDigits: 2 })}원`; };
const priceText = (l) => `${fine(l.price)}${curName(l.cur)}`;

// 금액 칸: 소수점까지 적습니다
function priceInput(props) {
  const i = el('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', maxlength: 18, placeholder: '0', ...props });
  i.addEventListener('input', () => { const minus = /^\s*-/.test(i.value), at = i.value.length - (i.selectionEnd ?? i.value.length), [a, ...b] = i.value.replace(/[^\d.]/g, '').split('.'), head = a.replace(/^0+(?=\d)/, '').slice(0, 12); i.value = `${minus ? '-' : ''}${head ? (+head).toLocaleString('ko-KR') : b.length ? '0' : ''}${b.length ? `.${b.join('').slice(0, 2)}` : ''}`; const p = Math.max(0, i.value.length - at); i.setSelectionRange(p, p); });
  i.price = () => +i.value.replace(/,/g, '') || 0;
  return i;
}
// 지금 쓸 환율: 직접 적은 환율이 먼저입니다
async function rateFor(b, code, day) { return b.fix?.[code] ? { rate: b.fix[code], on: '', fixed: true } : (await rateOn(code, day)) || near(code, day); }
const quickRate = (b, code, day) => (b.fix?.[code] ? { rate: b.fix[code], on: '', fixed: true } : near(code, day));
const guessSort = (memo) => { const q = memo.toLowerCase().replace(/\s/g, ''); let best = '', len = 0; for (const [k, l] of Object.entries(SORTS)) for (const w of l.split(',')) if (w.length > len && q.includes(w)) { best = k; len = w.length; } return best; };

// 경비 입력창. after: 저장한 뒤 할 일
function lineForm(b, after) {
  const codes = b.codes.length ? ['KRW', ...new Set(['USD', ...b.codes])] : [], t = today();
  let cur = codes.includes(mem.cur[b.id]) ? mem.cur[b.id] : 'KRW', sort = '', chosen = false, rate = null, turn = 0;
  const price = priceInput({ class: 'big', 'aria-label': '여행 경비 금액', enterkeyhint: 'next' }), memo = el('input', { type: 'text', maxlength: 100, autocomplete: 'off', placeholder: '예: 점심, 기차표, 호텔', 'aria-label': '여행 경비 내용', enterkeyhint: 'done' }), day = el('input', { type: 'date', value: t, 'aria-label': '쓴 날', required: true });
  const name = el('span', {}), curs = el('div', { class: 'seg', role: 'group', 'aria-label': '화폐' }), chips = el('div', { class: 'chips', role: 'group', 'aria-label': '구분' }), sum = el('p', { class: 'dim change', role: 'status', hidden: !codes.length }), error = el('p', { class: 'error', role: 'alert', hidden: true });
  function paint() {
    name.textContent = curName(cur);
    curs.replaceChildren(...codes.map((c) => button(c === 'KRW' ? '원화' : curName(c), () => { cur = mem.cur[b.id] = c; find(); }, { 'aria-pressed': String(cur === c) })));
    chips.replaceChildren(...Object.keys(SORTS).map((k) => button(k, () => { sort = k; chosen = true; paint(); }, { 'aria-pressed': String(sort === k) })));
    sum.textContent = cur === 'KRW' ? '현지 돈으로 적으려면 화폐를 고르세요.' : !rate ? '환율을 받는 중입니다. 지금 저장하면 환율을 받은 뒤 원화로 셉니다.' : `${price.price() ? `${won(price.price() * rate.rate)} · ` : ''}${rateText(cur, rate.rate)} (${rate.fixed ? '직접 적은 환율' : `${dayName(rate.on).replace(/ .요일$/, '')} 환율`})`;
  }
  async function find() {
    const me = ++turn;
    rate = cur === 'KRW' ? null : quickRate(b, cur, day.value || t); paint();
    if (cur === 'KRW' || rate?.fixed) return;
    const got = await rateFor(b, cur, day.value || t);
    if (me === turn) { rate = got; paint(); if (!got) sum.textContent = '환율을 받지 못했습니다. 그대로 저장하면 나중에 셉니다. 여행 고치기에서 환율을 직접 적을 수도 있습니다.'; }
  }
  const form = el('form', { class: 'tx trip-form', oninput: () => { if (price.value || memo.value) form.dataset.busy = 1; else delete form.dataset.busy; }, onsubmit: (e) => {
    e.preventDefault();
    const n = price.price(), bad = !n ? ['금액을 적어 주세요.', price] : !day.value ? ['날짜를 골라 주세요.', day] : null;
    error.hidden = !bad; if (bad) { error.textContent = bad[0]; bad[1].focus(); return; }
    const l = { id: newId(), book: b.id, day: day.value, sort: sort || '기타', memo: clean(memo.value.trim()), price: cur === 'KRW' ? Math.round(n) : n, cur, rate: cur === 'KRW' ? 1 : rate?.rate || 0, on: rate?.on || '', manual: 0, note: '', off: 0, at: Date.now() };
    l.amount = amountOf(l);
    delete form.dataset.busy; document.activeElement?.blur();
    change([{ i: l }]); toast(`${b.name}에 ${l.cur === 'KRW' ? won(l.amount) : `${priceText(l)}${l.amount ? `(${won(l.amount)})` : ''}`}을 넣었습니다.`, '되돌리기', () => change([{ k: l.id }]));
    if (form.isConnected) { price.value = memo.value = ''; sort = ''; chosen = false; paint(); after?.(); }
  } },
  el('div', { class: 'amount' }, price, name), codes.length > 0 && curs, sum,
  el('div', { class: 'line two' }, el('label', { class: 'field' }, el('span', {}, '내용'), memo), el('label', { class: 'field' }, el('span', {}, '쓴 날'), day)), chips, error, el('button', { class: 'btn main wide' }, '여행 경비 저장'));
  price.addEventListener('input', paint); day.addEventListener('change', find);
  memo.addEventListener('input', () => { if (!chosen) { sort = guessSort(memo.value); paint(); } });
  paint(); if (cur !== 'KRW') find();
  return form;
}

// ---------- 여행 추가와 고치기 ----------
function edit(b) {
  if (!ready()) return;
  const fixed = b ? b.codes.filter((c) => c !== 'USD').concat(b.codes.length ? ['USD'] : []) : [], first = !b || String(findPlaces(`${b.place} ${b.name}`).codes) === String(b.codes) ? '' : b.codes[0] || 'KRW'; // 저절로 찾은 것과 같으면 '자동'
  const d = formDialog(b ? '여행 고치기' : '여행 추가', [{ key: 'name', label: '여행 이름', type: 'text', need: true }, { key: 'place', label: '어디로 가나요', type: 'text', hint: '나라나 도시를 적으세요. 여러 곳이면 쉼표로 나눕니다' }, { key: 'cur', label: '화폐', type: 'pick', options: [['KRW', '국내 여행 (원화만)'], ...ALL] },
    { key: 'start', label: '떠나는 날', type: 'date', need: true, half: true }, { key: 'end', label: '돌아오는 날', type: 'date', need: true, half: true }, { key: 'budget', label: '예산 (적지 않아도 됩니다)', type: 'money' }, ...fixed.map((c) => ({ key: `fix-${c}`, label: `1${curName(c)}의 원화 환율`, type: 'number', half: true, hint: '비우면 쓴 날의 환율로 저절로 셉니다' })), { key: 'memo', label: '메모', type: 'text' }],
  b ? { ...b, cur: first, budget: b.budget || '', ...Object.fromEntries(fixed.map((c) => [`fix-${c}`, b.fix?.[c] || ''])) } : { start: today(), end: today(), cur: '' }, async (v) => {
    if (v.end < v.start) throw new Error('돌아오는 날이 떠나는 날보다 앞입니다.');
    const codes = v.cur === 'KRW' ? [] : v.cur ? [v.cur] : findPlaces(`${v.place} ${v.name}`).codes, fix = {};
    for (const c of fixed) if (v[`fix-${c}`] > 0) fix[c] = v[`fix-${c}`];
    const n = { done: '', at: Date.now(), ...b, id: b?.id || newId(), type: 'trip', name: clean(v.name).slice(0, 40), place: clean(v.place).slice(0, 60), codes, fix, start: v.start, end: v.end, budget: Math.max(0, v.budget), memo: v.memo };
    if (!n.name) throw new Error('이름을 적어 주세요.');
    // 직접 적은 환율이 바뀌면 그 화폐로 적은 경비를 다시 셉니다
    const again = b ? linesOf(b.id).filter((l) => l.cur !== 'KRW' && !l.manual && (b.fix?.[l.cur] || 0) !== (fix[l.cur] || 0)).map((l) => { const x = fix[l.cur] ? { rate: fix[l.cur], on: '' } : near(l.cur, l.day) || { rate: l.rate, on: '' }, m = { ...l, rate: x.rate, on: x.on }; m.amount = amountOf(m); return { i: m }; }) : [];
    change([{ m: n }, ...again]);
    if (b) { toast('고쳤습니다.'); heal(); return; }
    mem.id = n.id; for (const c of codes) rateOn(c, today());
    const hidden = S.set.hideTrip; if (hidden) saveSet({ hideTrip: 0 }).catch(() => {}); // 새 여행을 넣으면 입력창을 다시 보입니다
    location.hash = 'add'; toast(`${n.name}을(를) 시작합니다. 적기 화면 위에서 경비를 적으세요.`);
  }, b && button('지우기', (e) => { const n = linesOf(b.id).length; if (!confirm(`${b.name}을(를) 지울까요?${n ? `\n적은 경비 ${n}건과 가계부에 넣은 금액도 함께 지웁니다.` : ''}`)) return; e.target.closest('dialog').close(); change([{ x: b.id }]); location.hash = 'trip'; toast('여행을 지웠습니다.'); }, { class: 'btn' }));
  // 여행지를 적으면 어느 나라 돈인지 바로 알려 줍니다
  const f = d.querySelector('form'), cur = f.elements.cur, auto = cur.querySelector('option[value=""]'), tell = () => { const g = findPlaces(`${f.elements.place.value} ${f.elements.name.value}`); auto.textContent = g.codes.length ? `자동: ${g.words.slice(0, 3).join(', ')} → ${g.codes.map(curName).join(', ')}` : '자동: 국내 여행 (원화만)'; };
  f.addEventListener('input', tell); tell();
}
function editLine(b, l) {
  const abroad = l.cur !== 'KRW', d = formDialog('경비 고치기', [{ key: 'price', label: `금액 (${curName(l.cur)})`, type: 'text', need: true, half: true }, { key: 'day', label: '쓴 날', type: 'date', need: true, half: true }, { key: 'memo', label: '내용', type: 'text' }, { key: 'sort', label: '구분', type: 'pick', options: Object.keys(SORTS).map((x) => [x, x]), need: true, half: true }, abroad && { key: 'won', label: '원화', type: 'money', half: true, hint: '카드 청구액이 다르면 고치세요. 비우면 환율로 다시 셉니다' }, { key: 'note', label: '비고', type: 'text' }, { key: 'off', label: '가계부에 넣지 않기', type: 'tick', hint: '이미 다른 내역으로 적은 돈이면 고르세요' }].filter(Boolean),
    { ...l, price: fine(l.price), won: l.amount || '', sort: SORTS[l.sort] ? l.sort : '기타' }, async (v) => {
      const price = Math.round(+v.price.replace(/[,\s]/g, '') * (abroad ? 1000 : 1)) / (abroad ? 1000 : 1);
      if (!price) throw new Error('금액을 숫자로 적어 주세요.');
      const n = { ...l, price, day: v.day, memo: clean(v.memo).slice(0, 100), sort: v.sort, note: clean(v.note), off: v.off };
      if (abroad) {
        n.manual = v.won && v.won !== l.amount ? 1 : v.won ? l.manual : 0;
        if (n.manual) n.amount = v.won;
        else if (v.day !== l.day || !l.rate || l.manual) { const r = await rateFor(b, l.cur, v.day); if (r) { n.rate = r.rate; n.on = r.on; } }
      }
      n.amount = amountOf(n); change([{ i: n }]); toast('고쳤습니다.');
    }, button('지우기', () => { d.close(); change([{ k: l.id }]); toast('지웠습니다.', '되돌리기', () => change([{ i: l }])); }, { class: 'btn' }));
  d.querySelector('form .actions').before(receiptBox(l.id, l.memo || l.sort));
}
// 환율을 나중에 받은 경비(앞날에 미리 적었거나 인터넷이 없던 때)를 그날의 환율로 다시 셉니다
let healing = false;
export async function heal() {
  if (healing || navigator.onLine === false || S.version < 5) return;
  healing = true;
  try {
    const t = today(), ops = [];
    for (const l of [...S.lines.values()]) {
      const b = S.books.get(l.book); if (b?.type !== 'trip' || l.cur === 'KRW' || l.manual || b.fix?.[l.cur]) continue;
      if (l.rate && (l.on === l.day || l.day > t || gap(l.day, t) > 10)) continue;
      const r = await rateOn(l.cur, l.day); if (!r || (r.on === l.on && l.rate)) continue;
      if (S.lines.get(l.id) !== l) continue; // 그 사이에 고쳤으면 건너뜁니다
      const n = { ...l, rate: r.rate, on: r.on }; n.amount = amountOf(n); ops.push({ i: n });
    }
    if (ops.length) change(ops);
  } finally { healing = false; }
}
const finish = (b) => {
  const total = sumOf(linesOf(b.id)), miss = linesOf(b.id).filter((l) => !l.amount).length;
  if (!confirm(`${b.name}을(를) 완료할까요?\n${total ? `경비 ${won(total)}이 가계부의 ‘${cat(bookCat('trip')).name}’에 들어 있습니다.` : '적은 경비가 없습니다.'}${miss ? `\n환율을 받지 못한 경비가 ${miss}건 있습니다.` : ''}\n적기 화면의 여행 경비 입력창이 사라집니다.`)) return;
  change([{ m: { ...b, done: today() } }]); location.hash = 'add'; scrollTo(0, 0);
  toast(`${b.name}을(를) 완료했습니다.`, '되돌리기', () => change([{ m: { ...S.books.get(b.id), done: '' } }]));
};

// ---------- 적기 화면의 입력창 ----------
export const showBox = async (on) => { try { await saveSet({ hideTrip: on ? 0 : 1 }); toast(on ? '적기 화면에 여행 경비 입력창을 보입니다.' : '입력창을 숨겼습니다. 설정에서 다시 보이게 할 수 있습니다.', on ? '' : '되돌리기', () => showBox(true)); } catch (x) { toast(x.message); } };
export function tripBox() {
  const l = live(); if (!l.length || S.set.hideTrip || S.version < 5) return null;
  const b = l.find((x) => x.id === mem.id) || l.find((x) => x.start <= today() && x.end >= today()) || l[0], status = el('p', { class: 'dim' });
  const tell = () => { const n = sumOf(linesOf(b.id)); status.textContent = `${when(b)} · 지금까지 ${won(n)}${b.budget ? ` · 예산의 ${Math.round(n / b.budget * 100)}%` : ''}`; };
  tell();
  const box = el('section', { class: 'card trip-in' }, el('div', { class: 'head' }, l.length > 1 ? el('select', { 'aria-label': '여행 고르기', value: b.id, onchange: (e) => { mem.id = e.target.value; box.replaceWith(tripBox()); } }, l.map((x) => el('option', { value: x.id }, x.name))) : el('h2', {}, b.name), el('span', { class: 'tools-in' }, el('a', { class: 'btn small', href: `#trip/${b.id}` }, '경비 보기'), button('여행 완료', () => finish(b), { class: 'btn small' }), button('숨기기', () => showBox(false), { class: 'text' }))), status, lineForm(b, tell));
  return box;
}

// ---------- 여행 화면 ----------
function one(view, b) {
  const all = linesOf(b.id), total = sumOf(all), paid = sumOf(all, true), t = today(), days = gap(b.start, b.end) + 1, by = {}, curs = {};
  for (const l of all) { by[l.sort] = (by[l.sort] || 0) + l.amount; if (l.cur !== 'KRW') curs[l.cur] = (curs[l.cur] || 0) + l.price; }
  const ranks = Object.entries(by).sort((a, c) => c[1] - a[1]), top = Math.max(1, ...ranks.map((x) => x[1])), groups = new Map(); for (const l of [...all].reverse()) groups.set(l.day, [...(groups.get(l.day) || []), l]);
  const miss = all.filter((l) => !l.amount).length, left = b.budget - paid, rest = t < b.start ? days : t > b.end ? 0 : gap(t, b.end) + 1;
  view.replaceChildren(el('div', { class: 'title' }, el('div', {}, el('a', { class: 'back', href: '#trip' }, '‹ 모든 여행'), el('h1', {}, b.name), el('p', { class: 'dim' }, `${span(b)} (${days}일)${b.place ? ` · ${b.place}` : ''}${b.done ? ' · 완료' : ` · ${when(b)}`}`)),
    el('div', { class: 'acts' }, button('고치기', () => edit(b), { class: 'btn small' }), b.done ? button('다시 열기', () => { change([{ m: { ...b, done: '' } }]); toast('적기 화면에서 다시 경비를 적을 수 있습니다.'); }, { class: 'btn small' }) : button('여행 완료', () => finish(b), { class: 'btn small main' }))),
  el('div', { class: 'cols' }, el('div', {},
    el('section', { class: 'book' }, el('p', {}, '여행 경비'), el('strong', {}, won(paid)), b.budget > 0 && el('div', { class: `meter${left < 0 ? ' over' : ''}`, role: 'img', 'aria-label': `예산의 ${Math.round(paid / b.budget * 100)}%` }, el('i', { style: { '--w': `${Math.max(0, Math.min(100, paid / b.budget * 100))}%` } })), b.budget > 0 && el('p', {}, left >= 0 ? `예산 ${won(b.budget)}에서 ${won(left)} 남았습니다${!b.done && rest > 0 ? `. 하루에 ${won(left / rest)}씩 쓸 수 있습니다` : ''}` : `예산 ${won(b.budget)}보다 ${won(-left)} 더 썼습니다`),
      el('dl', {}, el('div', {}, el('dt', {}, '하루 평균'), el('dd', {}, won(paid / days))), Object.entries(curs).map(([c, n]) => el('div', {}, el('dt', {}, `${curName(c)}로 쓴 돈`), el('dd', {}, fine(n)))))),
    miss > 0 && el('p', { class: 'later' }, `환율을 받지 못해 원화로 세지 못한 경비가 ${miss}건 있습니다. 인터넷에 연결되면 다시 셉니다. 오래된 여행이면 고치기에서 환율을 직접 적어 주세요.`),
    el('p', { class: 'dim note' }, total ? `가계부의 ‘${cat(bookCat('trip')).name}’ 지출에 ${won(total)}이 ${dayName(b.start)} 날짜로 들어 있습니다.${total !== paid ? ` 넣지 않기로 한 ${won(paid - total)}은 뺐습니다.` : ''}` : '경비를 적으면 합계가 가계부의 지출에 저절로 들어갑니다.'),
    el('section', { class: 'card' }, el('h2', {}, '경비 적기'), lineForm(b))),
  el('div', {}, ranks.length > 0 && el('section', { class: 'card kind out' }, el('h2', {}, '어디에 썼나'), el('ul', { class: 'ranks' }, ranks.map(([k, n]) => el('li', {}, el('div', { class: 'rank' }, el('span', {}, k, el('small', {}, `${paid ? Math.round(n / paid * 100) : 0}%`)), el('b', {}, won(n)), el('i', { class: 'out', style: { '--w': `${Math.max(0, n / top * 100)}%` } })))))),
    groups.size ? [...groups].map(([d, l]) => el('section', { class: 'day' }, el('h2', {}, `${d >= b.start && d <= b.end ? `${gap(b.start, d) + 1}일째 · ` : ''}${dayName(d)}`, el('span', {}, won(sumOf(l, true)))), el('ul', { class: 'rows' }, l.map((x) => el('li', {}, button([el('span', { class: 'what' }, el('b', {}, x.memo || x.sort), el('small', {}, [x.sort, x.cur !== 'KRW' && priceText(x), x.manual && '원화 직접 적음', x.off && '가계부에 넣지 않음', receiptsOf(x.id).length && `영수증 ${receiptsOf(x.id).length}`, x.note].filter(Boolean).join(' · '))), el('span', { class: 'sum out' }, x.amount ? num(x.amount) : '환율 기다림')], () => editLine(b, x), { class: 'row' })))))) : el('p', { class: 'empty' }, '아직 적은 경비가 없습니다.'))));
}
// ---------- 여행 견주기 ----------
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'], cmp = { per: 'day', where: '' }; // 색은 구분마다 정해 두고 바꾸지 않습니다
function compare() {
  const names = Object.keys(SORTS), every = books('trip').map((b) => { const l = linesOf(b.id), days = gap(b.start, b.end) + 1, by = names.map((k) => l.filter((x) => (SORTS[x.sort] ? x.sort : '기타') === k).reduce((n, x) => n + x.amount, 0)), sum = sumOf(l, true); return { b, days, by, sum, per: sum / days }; }).filter((x) => x.sum > 0).sort((a, c) => (a.b.start < c.b.start ? 1 : -1));
  if (every.length < 2) return null;
  const abroad = every.some((x) => x.b.codes.length), home = every.some((x) => !x.b.codes.length), box = el('section', { class: 'card compare' });
  const paint = () => {
    const all = every.filter((x) => !(abroad && home) || !cmp.where || (cmp.where === 'out') === !!x.b.codes.length), v = (x) => (cmp.per === 'day' ? x.per : x.sum), list = all.slice(0, 8), top = Math.max(...list.map(v)), few = list.reduce((a, x) => (x.per < a.per ? x : a)), many = list.reduce((a, x) => (x.per > a.per ? x : a)), part = (x, i) => Math.max(0, x.by[i]), tell = el('p', { class: 'dim read', role: 'status' }, list.length > 1 ? `하루에 가장 적게 쓴 여행은 ${few.b.name}(${won(few.per)}), 가장 많이 쓴 여행은 ${many.b.name}(${won(many.per)})입니다.` : ''), seg = (now, opts, set) => el('div', { class: 'seg', role: 'group' }, opts.map(([k, n]) => button(n, () => { set(k); paint(); }, { 'aria-pressed': String(now === k) })));
    const used = names.map((n, i) => [n, i]).filter(([, i]) => list.some((x) => part(x, i)));
    box.replaceChildren(el('div', { class: 'head' }, el('h2', {}, '여행 견주기'), el('div', { class: 'tools-in' }, abroad && home && seg(cmp.where, [['', '모두'], ['in', '국내'], ['out', '해외']], (k) => { cmp.where = k; }), seg(cmp.per, [['day', '하루 평균'], ['all', '전체']], (k) => { cmp.per = k; }))),
      el('ul', { class: 'legend' }, used.map(([n, i]) => el('li', {}, el('i', { style: { background: COLORS[i] } }), n))),
      el('ul', { class: 'trips-bars' }, list.map((x) => { const sum = names.reduce((n, _, i) => n + part(x, i), 0) || 1; return el('li', {}, el('div', { class: 'rank' }, el('a', { href: `#trip/${x.b.id}` }, x.b.name, el('small', {}, `${x.b.start.slice(0, 4)}년 · ${x.days}일`)), el('b', {}, won(v(x)))),
        el('div', { class: 'stackbar', style: { '--w': `${Math.max(1, v(x) / top * 100)}%` } }, used.filter(([, i]) => part(x, i)).map(([n, i]) => { const say = `${x.b.name} ${n} ${won(part(x, i) / (cmp.per === 'day' ? x.days : 1))} (${Math.round(part(x, i) / sum * 100)}%)`, show = () => { tell.textContent = say; }; return button('', show, { 'aria-label': say, title: say, onpointerenter: show, onfocus: show, style: { 'flex-grow': part(x, i), background: COLORS[i] } }); }))); })), tell,
      el('details', {}, el('summary', {}, '표로 보기'), el('div', { class: 'scroll' }, el('table', {}, el('thead', {}, el('tr', {}, ['여행', '날수', ...used.map((u) => u[0]), '전체', '하루 평균'].map((h) => el('th', { scope: 'col' }, h)))), el('tbody', {}, all.map((x) => el('tr', {}, el('th', { scope: 'row' }, x.b.name), el('td', {}, `${x.days}일`), used.map(([, i]) => el('td', {}, num(x.by[i]))), el('td', {}, num(x.sum)), el('td', {}, num(x.per)))))))),
      all.length > 8 ? el('p', { class: 'dim' }, '막대는 최근 여행 여덟 개입니다. 표에는 모두 있습니다.') : '');
  };
  paint(); return box;
}
export function trip(view, [id]) {
  heal();
  const b = id && S.books.get(id); if (b?.type === 'trip') { one(view, b); return; }
  const now = live(), past = books('trip').filter((x) => x.done).sort((a, c) => (a.start < c.start ? 1 : -1)), year = today().slice(0, 4), sum = (x) => sumOf(linesOf(x.id), true), spent = books('trip').filter((x) => x.start.startsWith(year)).reduce((n, x) => n + sum(x), 0);
  const card = (x) => el('li', {}, el('a', { class: `pass${x.done ? ' done' : ''}`, href: `#trip/${x.id}` }, el('span', { class: 'what' }, el('small', {}, x.place || '여행'), el('b', {}, x.name), el('small', {}, `${span(x)}${x.done ? '' : ` · ${when(x).split('.')[0]}`}`)), el('span', { class: 'fare' }, el('small', {}, `${linesOf(x.id).length}건`), el('b', {}, won(sum(x))))));
  view.replaceChildren(el('div', { class: 'narrow' }, el('div', { class: 'title' }, el('h1', {}, '여행'), button('여행 추가', () => edit(null), { class: 'btn main' })),
    S.version < 5 && el('p', { class: 'later' }, '구글 서버 코드를 새 버전으로 배포하면 쓸 수 있습니다.'),
    spent > 0 && el('p', { class: 'dim note' }, `${year}년에 떠난 여행의 경비는 모두 ${won(spent)}입니다.`),
    now.length > 0 && el('section', {}, el('h2', { class: 'part' }, '진행 중인 여행'), el('ul', { class: 'passes' }, now.map(card))),
    compare(),
    past.length > 0 && el('section', {}, el('h2', { class: 'part' }, '다녀온 여행'), el('ul', { class: 'passes' }, past.map(card))),
    !now.length && !past.length && el('p', { class: 'empty' }, '여행을 추가하면 적기 화면 위에 경비 입력창이 나타납니다. 해외 여행은 그 나라 돈으로 적어도 원화로 바꿔 셉니다.')));
}
