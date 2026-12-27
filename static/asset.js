// 자산과 연금: 계좌, 주식 연결, 빌린 돈과 빌려준 돈, 정기 내역과 앞으로 받을 연금
import { button, dialog, el, formDialog, local, moneyInput, newId, num, shift, short, toast, today, won } from './common.js';
import { S, cat, cats, later, leftOf, loose, ruleAmount, saveSet, total, worth } from './store.js';

const TYPES = ['예금', '적금', '청약', '주식', 'ISA', '연금저축', 'IRP', '퇴직연금', '부동산', '기타'];
const DEBT = { borrow: '빌린 돈', lend: '빌려준 돈', keep: '맡겨둔 돈' };
const pick = (list) => list.map((x) => [x, x]);
const save = async (key, item, gone) => { const l = S.set[key], i = l.findIndex((x) => x.id === item.id); await saveSet({ [key]: gone ? l.filter((x) => x.id !== item.id) : i < 0 ? [...l, item] : l.map((x) => (x.id === item.id ? item : x)) }); toast(gone ? '지웠습니다.' : '저장했습니다.'); };
const erase = (key, item, name) => item && button('지우기', async (e) => { if (!confirm(`${name}을(를) 지울까요?`)) return; try { await save(key, item, true); e.target.closest('dialog').close(); } catch (x) { toast(x.message); } }, { class: 'btn' });

// ---------- 저축, 예금, 주식 표 ----------
// 사람마다 탭을 나누고 원금과 현재수익을 직접 적습니다. 적은 숫자는 다시 고칠 때까지 바뀌지 않습니다.
const GROUP = { 예금: '예금', 적금: '예금', 청약: '예금', 주식: '투자', ISA: '투자', 연금저축: '투자', IRP: '투자', 퇴직연금: '투자' }, ORDER = ['예금', '투자', '기타'];
export const groupOf = (type) => GROUP[type] || '기타';
const ui = { who: null, draft: {}, day: {} }; // draft: 아직 저장하지 않은 금액 { 계좌: [원금, 수익] }
const dayText = (d) => { const [y, m, n] = d.split('-').map(Number); return `${y}. ${m}. ${n}.`; };
const rowsOf = (who) => S.set.accts.filter((a) => a.who === who).sort((a, b) => ORDER.indexOf(groupOf(a.type)) - ORDER.indexOf(groupOf(b.type)));
function editAcct(a, who) {
  const move = async (e, by) => {
    const l = [...S.set.accts], near = rowsOf(a.who).filter((x) => groupOf(x.type) === groupOf(a.type)), to = near[near.findIndex((x) => x.id === a.id) + by];
    if (!to) return;
    const i = l.findIndex((x) => x.id === a.id), j = l.findIndex((x) => x.id === to.id); [l[i], l[j]] = [l[j], l[i]];
    try { await saveSet({ accts: l }); e.target.closest('dialog').close(); } catch (x) { toast(x.message); }
  };
  formDialog(a ? '줄 고치기' : '줄 추가', [{ key: 'name', label: '이름 (예: 토스증권, 연금(1))', type: 'text', need: true, half: true }, { key: 'type', label: '종류', type: 'pick', options: pick(TYPES), need: true, half: true, hint: '예금, 적금, 청약은 예금 칸에, 주식과 연금은 투자 칸에 나옵니다' }, { key: 'who', label: '누구', type: 'pick', options: pick(S.set.people), need: true, half: true }, { key: 'org', label: '은행이나 증권사', type: 'text', half: true },
    { key: 'start', label: '가입한 날', type: 'date', half: true }, { key: 'end', label: '만기일', type: 'date', half: true }, { key: 'memo', label: '메모', type: 'text' }],
  a || { who, type: '예금' }, async (d) => { const id = a?.id || newId(); await save('accts', { base: 0, gain: 0, day: '', seen: S.saved[id] || 0, ...a, ...d, id }); }, a && [button('위로', (e) => move(e, -1), { class: 'btn' }), button('아래로', (e) => move(e, 1), { class: 'btn' }), erase('accts', a, a.name)]);
}
// 주식투자전략의 보유 금액으로 표를 채웁니다. 저장은 확인한 뒤 직접 누릅니다.
function fill(rows, redraw) {
  const list = S.stock.accounts, flat = (x) => x.replace(/\s/g, '').toLowerCase();
  formDialog('주식투자전략에서 불러오기', list.map((x, i) => ({ key: `a${i}`, label: `${x.name} · 원금 ${won(x.cost)} · 수익 ${won(x.value - x.cost)}`, type: 'pick', options: rows.map((a) => [a.id, a.name || a.type]) })), Object.fromEntries(list.map((x, i) => [`a${i}`, rows.find((a) => flat(a.name) === flat(x.name))?.id || ''])), async (d) => {
    const sum = {};
    list.forEach((x, i) => { const id = d[`a${i}`]; if (id) { const s = (sum[id] ||= [0, 0]); s[0] += x.cost; s[1] += x.value - x.cost; } });
    if (!Object.keys(sum).length) throw new Error('어느 줄에 넣을지 골라 주세요.');
    Object.assign(ui.draft, sum); redraw(); toast('금액을 채웠습니다. 확인하고 저장을 눌러 주세요.');
  });
}
function sheet(redraw) {
  const s = S.set, whos = [...new Set([...s.people.filter((p) => p !== '함께' || s.accts.some((a) => a.who === p)), ...s.accts.map((a) => a.who)])];
  if (!whos.includes(ui.who)) ui.who = whos[0];
  const who = ui.who, rows = rowsOf(who), old = (a) => ui.draft[a.id] || [a.base, a.gain], last = rows.reduce((d, a) => (a.day > d ? a.day : d), '');
  const boxes = new Map(), foot = { base: el('td'), gain: el('td'), all: el('td', { colspan: 2 }), part: el('p', { class: 'dim' }) }, error = el('p', { class: 'error', role: 'alert', hidden: true }), ok = el('button', { class: 'btn main' }, '저장');
  const day = el('input', { type: 'date', value: ui.day[who] || today(), required: true, onchange: () => { ui.day[who] = day.value; } });
  const now = (a) => boxes.get(a.id).map((i) => i.amount()), changed = (a) => { const [b, g] = now(a); return b !== a.base || g !== a.gain; };
  const tell = () => {
    const by = {}; let b = 0, g = 0;
    for (const a of rows) { const n = now(a); b += n[0]; g += n[1]; by[groupOf(a.type)] = (by[groupOf(a.type)] || 0) + n[0] + n[1]; if (changed(a)) ui.draft[a.id] = n; else delete ui.draft[a.id]; }
    foot.base.textContent = num(b); foot.gain.textContent = num(g); foot.gain.className = g > 0 ? 'up' : g < 0 ? 'down' : ''; foot.all.textContent = won(b + g);
    foot.part.textContent = ORDER.filter((k) => by[k]).map((k) => `${k} ${won(by[k])}`).join(' · ');
    const dirty = rows.some(changed);
    if (dirty) form.dataset.busy = 1; else delete form.dataset.busy;
    ok.textContent = dirty ? '저장' : last ? '이 날짜로 저장' : '저장';
  };
  const cell = (a, k) => {
    const i = moneyInput({ 'aria-label': `${a.name} ${k ? '현재수익' : '원금'}`, placeholder: '0', oninput: () => tell() });
    i.put(old(a)[k] || '');
    // 휴대폰 숫자판에는 빼기가 없어 단추로 바꿉니다
    return [i, k ? el('span', { class: 'signed' }, button('±', () => { i.put(-i.amount() || ''); tell(); }, { 'aria-label': `${a.name} 수익과 손실 바꾸기` }), i) : i];
  };
  const extra = rows.reduce((n, a) => n + later(a), 0);
  // more: 표를 적은 뒤에 내역으로 적은 저축을 원금에 더합니다
  async function store(more) {
    error.hidden = true; ok.disabled = true;
    try {
      if (!day.value) throw new Error('기준일을 골라 주세요.');
      const next = new Map(rows.map((a) => { const [b, g] = now(a), base = b + (more ? later(a) : 0); return [a.id, { ...a, base, gain: g, day: day.value, seen: more || b !== a.base ? S.saved[a.id] || 0 : a.seen }]; }));
      for (const a of rows) delete ui.draft[a.id];
      delete ui.day[who]; delete form.dataset.busy; document.activeElement?.blur();
      try { await saveSet({ accts: S.set.accts.map((a) => next.get(a.id) || a) }); } catch (x) { for (const a of rows) ui.draft[a.id] = [next.get(a.id).base - (more ? later(a) : 0), next.get(a.id).gain]; throw x; }
      toast('저장했습니다.');
    } catch (x) { error.textContent = x.message; error.hidden = false; ok.disabled = false; tell(); }
  }
  const body = ORDER.map((g) => rows.filter((a) => groupOf(a.type) === g)).filter((l) => l.length).map((l) => el('tbody', {}, l.map((a, i) => {
    const [b, bCell] = cell(a, 0), [g, gCell] = cell(a, 1), plus = later(a);
    boxes.set(a.id, [b, g]);
    return el('tr', {}, i === 0 && el('th', { scope: 'rowgroup', rowspan: l.length, class: 'group' }, groupOf(a.type)), el('th', { scope: 'row' }, button([a.name || a.type, (a.org || a.end) && el('small', {}, [a.org, a.end && `만기 ${a.end}`].filter(Boolean).join(' · ')), plus !== 0 && el('small', { class: 'plus-later' }, `저축 ${plus > 0 ? '+' : ''}${num(plus)}`)], () => editAcct(a), { class: 'name', 'aria-label': `${a.name || a.type} 줄 고치기` })), el('td', {}, bCell), el('td', {}, gCell));
  })));
  const form = el('form', { class: 'card sheet', onsubmit: (e) => { e.preventDefault(); store(false); } },
    el('div', { class: 'head' }, el('h2', {}, '저축·예금·주식'), whos.length > 1 && el('div', { class: 'seg', role: 'group', 'aria-label': '누구' }, whos.map((w) => button(w || '정하지 않음', () => { ui.who = w; redraw(); }, { 'aria-pressed': String(w === who) })))),
    el('div', { class: 'basis' }, el('label', { class: 'field' }, el('span', {}, '기준일'), day), el('p', { class: 'dim' }, last ? `지금 표는 ${dayText(last)} 금액입니다.` : '원금과 현재수익을 직접 적습니다. 손실은 ±를 누릅니다.')),
    rows.length ? el('table', {}, el('colgroup', {}, ['c-group', 'c-name', 'c-base', 'c-gain'].map((c) => el('col', { class: c }))), el('thead', {}, el('tr', {}, el('th', { scope: 'col', colspan: 2 }, `${who || '정하지 않음'} 투자`), el('th', { scope: 'col' }, '원금'), el('th', { scope: 'col' }, '현재수익'))), body,
      el('tfoot', {}, el('tr', {}, el('th', { scope: 'row', colspan: 2 }, '합계'), foot.base, foot.gain), el('tr', {}, el('th', { scope: 'row', colspan: 2 }, '원금 + 수익'), foot.all))) : el('p', { class: 'empty' }, '줄을 추가해 주세요.'), foot.part,
    extra !== 0 && el('div', { class: 'later' }, el('p', {}, `표를 적은 뒤 내역에 적은 저축 ${won(extra)}이 아직 원금에 없습니다. 자산 합계에는 들어 있습니다.`), button('원금에 더하고 저장', () => store(true), { class: 'btn small' })),
    error, el('div', { class: 'actions' }, button('줄 추가', () => editAcct(null, who), { class: 'btn' }), S.linked && S.stock?.accounts.length > 0 && button('주식투자전략에서 불러오기', () => fill(rows, redraw), { class: 'btn' }), rows.length > 0 && ok));
  tell();
  return form;
}
// ---------- 빌린 돈, 빌려준 돈 ----------
const setCount = async (d, on) => saveSet({ debts: S.set.debts.map((x) => (x.id === d.id ? { ...x, count: on ? 1 : 0 } : x)) });
function editDebt(d) {
  formDialog(d ? '고치기' : '빌린 돈, 빌려준 돈, 맡겨둔 돈', [{ key: 'kind', label: '종류', type: 'pick', options: Object.entries(DEBT), need: true, half: true }, { key: 'name', label: '은행이나 사람', type: 'text', need: true, half: true }, { key: 'amount', label: '금액', type: 'money', need: true, half: true }, { key: 'paid', label: '지금까지 갚은 금액', type: 'money', half: true }, { key: 'rate', label: '이자(연 %)', type: 'number', half: true }, { key: 'start', label: '시작한 날', type: 'date', half: true }, { key: 'end', label: '갚을 날', type: 'date', half: true }, { key: 'count', label: '자산에 반영', type: 'pick', options: [['1', '반영'], ['0', '반영하지 않음']], need: true, half: true, hint: '반영하지 않으면 목록에만 남고 자산 합계에서 빠집니다' }, { key: 'memo', label: '메모', type: 'text' }], { ...d, count: d?.count === 0 ? '0' : '1' }, (v) => save('debts', { ...v, count: +v.count, id: d?.id || newId() }), erase('debts', d, d?.name));
}
export function editRule(r, pension) {
  const list = pension ? cats('in').filter((c) => c.group === '연금') : S.set.cats.filter((c) => !c.off);
  formDialog(pension ? (r ? '연금 고치기' : '연금 추가') : r ? '정기 내역 고치기' : '정기 내역 추가', [{ key: 'name', label: pension ? '이름 (예: 국민연금 부)' : '이름 (예: 휴대폰 요금)', type: 'text', need: true }, { key: 'cat', label: '항목', type: 'pick', options: (list.length ? list : cats('in')).map((c) => [c.id, c.name]), need: true, half: true }, { key: 'who', label: '누구', type: 'pick', options: pick(S.set.people), half: true },
    { key: 'amount', label: pension ? '한 달에 받을 금액' : '한 달 금액', type: 'money', need: true, half: true }, { key: 'day', label: '매달 며칠', type: 'number', half: true }, { key: 'start', label: pension ? '받기 시작하는 달' : '시작하는 달', type: 'month', need: true, half: true }, { key: 'end', label: '끝나는 달', type: 'month', half: true, hint: pension ? '평생 받으면 비워 두세요' : '계속되면 비워 두세요' }, { key: 'up', label: '해마다 오르는 비율(%)', type: 'number', half: true, hint: pension ? '물가에 맞춰 오르는 연금이면 넣으세요' : '' },
    !pension && S.set.accts.length > 0 && { key: 'acct', label: '저축이면 어느 계좌에', type: 'pick', options: S.set.accts.map((a) => [a.id, `${a.who} ${a.name}`]), half: true }].filter(Boolean),
  r || { day: 25, start: today().slice(0, 7), up: 0 }, (v) => { if (!/^\d{4}-\d{2}$/.test(v.start) || (v.end && !/^\d{4}-\d{2}$/.test(v.end))) throw new Error('달은 2030-03처럼 적어 주세요.'); return save('rules', { acct: '', skip: [], ...r, ...v, id: r?.id || newId() }); }, erase('rules', r, r?.name));
}
function editDoc(d) { formDialog(d ? '서류 고치기' : '서류 추가', [{ key: 'name', label: '이름', type: 'text', need: true }, { key: 'org', label: '발급하는 곳', type: 'text' }, { key: 'memo', label: '메모', type: 'text' }], d || {}, (v) => save('docs', { done: 0, ...d, ...v, id: d?.id || newId() }), erase('docs', d, d?.name)); }

const head = (title, label, fn, ...more) => el('div', { class: 'head' }, el('h2', {}, title), ...more, button(label, fn, { class: 'btn small' }));
export function asset(view) {
  if (S.version < 2) { view.replaceChildren(el('h1', {}, '자산·연금'), el('section', { class: 'card' }, el('h2', {}, '구글 서버 코드를 새 버전으로 배포해 주세요'), el('p', { class: 'dim' }, '새 Code.gs를 붙여 넣고 배포 관리에서 새 버전으로 배포한 뒤 화면을 새로 고치면 나옵니다. 적은 내역은 그대로 있습니다.'))); return; }
  const s = S.set, w = worth(), now = w.cash, free = loose(), redraw = () => { const at = scrollY; asset(view); scrollTo(0, at); };
  const each = [...new Set(s.accts.map((a) => a.who))].map((who) => [`${who || '그 밖'} 저축·투자`, rowsOf(who).reduce((n, a) => n + a.base + a.gain, 0)]).filter((x) => x[1]);
  // 앞으로 받을 연금: 해마다 한 달 평균
  const plans = s.rules.filter((r) => cat(r.cat).group === '연금' && cat(r.cat).kind === 'in'), y0 = +today().slice(0, 4), first = plans.length ? Math.max(y0, Math.min(...plans.map((r) => +r.start.slice(0, 4)))) : y0, year = (y) => plans.reduce((n, r) => n + Array.from({ length: 12 }, (_, i) => ruleAmount(r, `${y}-${String(i + 1).padStart(2, '0')}`)).reduce((a, b) => a + b, 0), 0) / 12;
  const ys = plans.length ? Array.from({ length: 20 }, (_, i) => first + i) : [], top = Math.max(1, ...ys.map(year)), ym = today().slice(0, 7), past = Array.from({ length: 12 }, (_, i) => shift(ym, -1 - i)).filter((m) => S.sums[m]), spend = past.length ? total(past, 'out') / past.length : 0;
  const full = ys.find((y) => plans.every((r) => ruleAmount(r, `${y}-12`) || (r.end && r.end < `${y}-12`)));
  view.replaceChildren(el('div', { class: 'title' }, el('h1', {}, '자산·연금')),
    el('section', { class: 'book wide' }, el('p', {}, '지금 우리 집 자산'), el('strong', {}, won(w.total)), el('dl', {}, [['남은 현금', now], ...each, ['표에 없는 저축', w.late], ['받을 돈', w.get], ['갚을 돈', -w.owe]].filter((x, i) => !i || x[1]).map(([k, n]) => el('div', {}, el('dt', {}, k), el('dd', {}, won(n)))))),
    el('div', { class: 'cols even' },
      el('div', {},
        sheet(redraw),
        free !== 0 && el('section', { class: 'card' }, el('h2', {}, `계좌를 고르지 않은 저축 ${won(free)}`), el('p', { class: 'dim' }, '현금에서는 빠졌지만 어느 줄에도 없어 자산에 따로 더해 두었습니다. 내역에서 계좌를 고르거나, 이미 위 표에 적은 돈이면 알려 주세요.'), el('div', { class: 'actions' }, button('내역 보기', () => { location.hash = `list/${today().slice(0, 4)}/save`; }, { class: 'btn' }), button('이미 표에 적었음', async (e) => { e.target.disabled = true; try { await saveSet({ loose: S.saved[''] || 0 }); } catch (x) { toast(x.message); e.target.disabled = false; } }, { class: 'btn' }))),
        el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '주식투자전략'), S.linked && el('span', { class: 'dim' }, '연결됨')), S.linked ? [S.stock?.accounts.length ? el('ul', { class: 'rows' }, S.stock.accounts.map((x) => el('li', {}, button([el('span', { class: 'what' }, el('b', {}, x.name), el('small', {}, `${x.items.length}종목`)), el('span', { class: 'sum' }, num(x.value), el('small', { class: x.value >= x.cost ? 'up' : 'down' }, `${x.value >= x.cost ? '+' : ''}${num(x.value - x.cost)}`))], () => dialog(x.name, el('ul', { class: 'rows plain' }, x.items.map((i) => el('li', { class: 'row' }, el('span', { class: 'what' }, el('b', {}, i.name), el('small', {}, `${i.qty.toLocaleString('ko-KR')}주`)), el('span', { class: 'sum' }, num(i.value), el('small', { class: i.value >= i.cost ? 'up' : 'down' }, `${i.value >= i.cost ? '+' : ''}${num(i.value - i.cost)}`)))))), { class: 'row' })))) : el('p', { class: 'dim' }, '주식투자전략의 시세 화면에서 종목마다 보유 수량을 적으면 여기에 나옵니다.'), S.stock?.accounts.length > 0 && el('p', { class: 'dim' }, '참고용입니다. 위 표의 ‘주식투자전략에서 불러오기’로 옮겨 적고 저장해야 자산에 들어갑니다.')] : el('p', { class: 'dim' }, '연결하면 보유 주식의 원금과 수익을 표에 불러올 수 있습니다. 설정의 ‘주식투자전략 연결’에서 합니다.'),
          now > 0 && button(`남은 현금 ${short(now)}원으로 투자전략 짜 보기`, () => { local.set('stock-amount', String(Math.floor(now))); open('../stock/#strategy', '_blank', 'noopener'); }, { class: 'btn wide' })),
        el('section', { class: 'card' }, head('빌린 돈, 빌려준 돈, 맡겨둔 돈', '추가', () => editDebt()), s.debts.length ? el('ul', { class: 'rows' }, s.debts.map((d) => el('li', { class: `debt${d.count === 0 ? ' out-of' : ''}` }, button([el('span', { class: 'what' }, el('b', {}, d.name), el('small', {}, [DEBT[d.kind], d.rate && `연 ${d.rate}%`, d.end && `${d.end}까지`].filter(Boolean).join(' · '))), el('span', { class: 'sum' }, num(leftOf(d)), d.paid > 0 && el('small', {}, `${num(d.amount)} 중`))], () => editDebt(d), { class: 'row' }), el('label', { class: 'count' }, el('input', { type: 'checkbox', checked: d.count !== 0, onchange: async (e) => { e.target.disabled = true; try { await setCount(d, e.target.checked); } catch (x) { toast(x.message); e.target.checked = !e.target.checked; e.target.disabled = false; } } }), '자산에 반영')))) : el('p', { class: 'dim' }, '없습니다.'))),
      el('div', {},
        el('section', { class: 'card' }, head('연금', '연금 추가', () => editRule(null, true)), plans.length ? [el('ul', { class: 'rows' }, plans.map((r) => el('li', {}, button([el('span', { class: 'what' }, el('b', {}, r.name), el('small', {}, `${r.start.replace('-', '년 ')}월부터${r.end ? ` ${r.end.replace('-', '년 ')}월까지` : ' 평생'}${r.up ? ` · 해마다 ${r.up}%` : ''}`)), el('span', { class: 'sum' }, num(r.amount), el('small', {}, '한 달'))], () => editRule(r, true), { class: 'row' })))),
          el('h3', {}, '해마다 받을 연금 (한 달 평균)'), el('ul', { class: 'years' }, ys.map((y) => el('li', {}, el('span', {}, `${y}`), el('i', { style: { '--w': `${year(y) / top * 100}%` } }), el('b', {}, `${short(year(y))}원`)))),
          spend > 0 && full && el('p', { class: 'dim' }, `최근 ${past.length}달은 한 달에 평균 ${short(spend)}원을 썼습니다. ${full}년의 연금은 그 ${Math.round(year(full) / spend * 100)}%입니다.`), el('p', { class: 'dim' }, '받기 시작하는 달부터 적기 화면의 정기 내역에 나옵니다. 세금과 물가는 넣지 않은 금액입니다.')] : el('p', { class: 'dim' }, '국민연금, 퇴직연금, 개인연금의 예상 금액과 받기 시작하는 달을 넣어 두면 해마다 얼마를 받을지 보이고, 그달부터는 수입으로 바로 넣을 수 있습니다.')),
        el('section', { class: 'card' }, head('정기 내역', '추가', () => editRule()), s.rules.length > plans.length ? el('ul', { class: 'rows' }, s.rules.filter((r) => !plans.includes(r)).map((r) => el('li', {}, button([el('span', { class: 'what' }, el('b', {}, r.name), el('small', {}, `매달 ${r.day}일 · ${cat(r.cat).name}${r.end ? ` · ${r.end}까지` : ''}`)), el('span', { class: `sum ${cat(r.cat).kind}` }, num(r.amount))], () => editRule(r), { class: 'row' })))) : el('p', { class: 'dim' }, '급여, 보험료, 통신비, 적금처럼 달마다 같은 내역을 넣어 두면 그날부터 적기 화면에서 한 번에 넣습니다.')),
        el('section', { class: 'card' }, head('준비할 서류', '추가', () => editDoc()), s.docs.length ? el('ul', { class: 'docs' }, s.docs.map((d) => el('li', {}, el('label', {}, el('input', { type: 'checkbox', checked: !!d.done, onchange: async (e) => { e.target.disabled = true; try { await saveSet({ docs: S.set.docs.map((x) => (x.id === d.id ? { ...x, done: e.target.checked ? 1 : 0 } : x)) }); } catch (x) { toast(x.message); e.target.checked = !e.target.checked; e.target.disabled = false; } } }), el('span', {}, d.name, (d.org || d.memo) && el('small', {}, [d.org, d.memo].filter(Boolean).join(' · ')))), button('고치기', () => editDoc(d), { class: 'text' })))) : el('p', { class: 'dim' }, '대출이나 계약에 필요한 서류를 적어 두고 하나씩 표시합니다.')))));
}
