// 적기: 금액과 내용을 넣으면 항목을 스스로 찾습니다
import { button, dayName, el, iso, moneyInput, newId, num, shift, short, toast, today, won } from './common.js';
import { pace, soonCard } from './month.js';
import { ACCT, AMT, AT, CAT, DAY, ID, KIND, KIND_NAME, MEMO, S, WHO, cat, cats, del, due, guess, matchAcct, parseLine, put, saveSet, total } from './store.js';

const last = { kind: 'out', who: '' };
// 적기 화면과 고치기 창이 함께 쓰는 양식. t: 고칠 내역
export function txForm(t, done) {
  const v = t ? { kind: t[KIND], cat: t[CAT], who: t[WHO], day: t[DAY], acct: t[ACCT] } : { kind: last.kind, cat: '', who: last.who, day: today(), acct: '' };
  let chosen = !!t, all = false, picked = !!t, home = v.kind, fixed = false, auto = ''; // picked: 계좌를 직접 골랐으면 바꾸지 않습니다. fixed: 종류를 직접 골랐으면 옮기지 않습니다. auto: 예전 내역에서 찾은 계좌
  const money = moneyInput({ class: 'big', id: t ? 'amount-edit' : 'amount', placeholder: '0', 'aria-label': '금액', enterkeyhint: 'next' }), memo = el('input', { type: 'text', maxlength: 100, autocomplete: 'off', placeholder: '예: 이마트, 어제 약국 4500', 'aria-label': '내용', enterkeyhint: 'done' });
  if (t) { money.put(t[AMT]); memo.value = t[MEMO]; }
  const day = el('input', { type: 'date', value: v.day, 'aria-label': '날짜', required: true, onchange: () => { v.day = day.value; paint(); } });
  const kinds = el('div', { class: 'seg kinds', role: 'group', 'aria-label': '종류' }), chips = el('div', { class: 'chips', role: 'group', 'aria-label': '항목' }), who = el('div', { class: 'seg', role: 'group', 'aria-label': '누구' }), days = el('div', { class: 'seg', role: 'group', 'aria-label': '날짜 고르기' }), acct = el('label', { class: 'field' }), error = el('p', { class: 'error', role: 'alert', hidden: true }), hint = el('span', { class: 'dim', role: 'status' }), ok = el('button', { class: 'btn main wide' }, t ? '고치기' : '저장');
  const plus = el('div', { class: 'plus' }, [[1e3, '+1천'], [5e3, '+5천'], [1e4, '+1만'], [5e4, '+5만'], [1e5, '+10만']].map(([n, l]) => button(l, () => { money.put(money.amount() + n); busy(); })), button('지우기', () => { money.put(''); busy(); }));
  const form = el('form', { class: 'tx card', oninput: () => busy(), onsubmit: submit },
    kinds, el('div', { class: 'amount' }, money, el('span', {}, '원')), plus, el('label', { class: 'field' }, el('span', {}, '내용'), memo),
    el('div', { class: 'pick' }, el('div', { class: 'head' }, el('b', {}, '항목'), hint), chips), el('div', { class: 'line' }, days, day), who, acct, error,
    el('div', { class: 'actions' }, t && button('지우기', () => { del([t[ID]]); done?.(); toast('내역을 지웠습니다.', '되돌리기', () => put([t])); }, { class: 'btn' }), ok));
  const busy = () => { if (!t) { if (money.value || memo.value) form.dataset.busy = 1; else delete form.dataset.busy; } };
  const freq = () => { const n = {}; for (const x of S.tx.values()) n[x[CAT]] = (n[x[CAT]] || 0) + 1; return n; };
  const press = (on) => ({ 'aria-pressed': String(on) });
  function paint() {
    form.dataset.kind = v.kind;
    kinds.replaceChildren(...Object.entries(KIND_NAME).map(([k, n]) => button(n, () => { v.kind = home = k; fixed = true; v.cat = ''; chosen = false; all = false; picked = false; auto = ''; look(); paint(); }, press(v.kind === k))));
    const n = freq(), group = cats(v.kind), order = [...group].sort((a, b) => (n[b.id] || 0) - (n[a.id] || 0)), max = 9;
    let show = all || group.length <= max + 1 ? group : order.slice(0, max);
    // 찾은 항목은 맨 앞으로 옮깁니다
    if (v.cat && !all) show = [cat(v.cat), ...show.filter((c) => c.id !== v.cat)].slice(0, Math.max(max, show.length));
    chips.replaceChildren(...show.map((c) => button(c.name, () => { v.cat = c.id; chosen = true; auto = ''; hint.textContent = ''; paint(); }, press(v.cat === c.id))), ...(show.length < group.length ? [button(`모두 보기 (${group.length})`, () => { all = true; paint(); }, { class: 'more' })] : []));
    who.replaceChildren(...S.set.people.map((p) => button(p, () => { v.who = v.who === p ? '' : p; paint(); }, press(v.who === p))));
    const d = new Date(), back = (k) => iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - k));
    days.replaceChildren(...[['오늘', 0], ['어제', 1], ['그제', 2]].map(([l, k]) => button(l, () => { v.day = day.value = back(k); paint(); }, press(v.day === back(k)))));
    const list = S.set.accts;
    acct.hidden = v.kind !== 'save' || !list.length;
    if (!acct.hidden && !picked) v.acct = auto || (v.cat ? matchAcct(v.cat, v.who) : '');
    if (!acct.hidden) acct.replaceChildren(el('span', {}, '어느 계좌에 (자산·연금의 그 계좌 옆에 저축한 금액이 나옵니다)'), el('select', { value: v.acct, onchange: (e) => { v.acct = e.target.value; picked = true; } }, el('option', { value: '' }, '고르지 않음'), list.map((a) => el('option', { value: a.id }, `${a.who} ${a.name || a.type}`))));
    ok.textContent = t ? '고치기' : `${KIND_NAME[v.kind]} 저장`;
  }
  function look() {
    if (chosen) return;
    const p = parseLine(memo.value), g = guess(p.memo, home), was = v.kind;
    auto = '';
    if (g) { v.kind = home; v.cat = g.cat; if (g.who && !v.who) v.who = g.who; if (g.acct && S.set.accts.some((a) => a.id === g.acct)) auto = g.acct; hint.textContent = `‘${cat(g.cat).name}’ 항목을 찾았습니다`; }
    else {
      // 지출에서 못 찾았는데 수입이나 저축의 말이면 그쪽으로 옮깁니다
      const other = p.memo && !t && !fixed && Object.keys(KIND_NAME).filter((k) => k !== home).map((k) => [k, guess(p.memo, k)]).find((x) => x[1]);
      if (other) { v.kind = other[0]; v.cat = other[1].cat; hint.textContent = `${KIND_NAME[v.kind]}의 ‘${cat(v.cat).name}’ 항목을 찾았습니다`; }
      else { v.kind = home; v.cat = ''; hint.textContent = p.memo ? '맞는 항목을 골라 주세요. 다음부터 기억합니다' : ''; }
    }
    if (v.kind !== was) all = false;
  }
  memo.addEventListener('input', () => { look(); paint(); });
  // 내용 칸에 함께 적은 금액과 날짜를 제자리로 옮깁니다
  const split = () => { const p = parseLine(memo.value); if (p.amount && !money.amount()) { money.put(p.amount); memo.value = p.memo; } if (p.day) { v.day = day.value = p.day; memo.value = memo.value === p.memo ? p.memo : parseLine(memo.value).memo; } if (p.amount || p.day) { look(); paint(); } };
  memo.addEventListener('blur', split);
  function submit(e) {
    e.preventDefault(); split();
    const amount = money.amount(), bad = !amount ? ['금액을 적어 주세요.', money] : !v.cat ? ['항목을 골라 주세요.', chips.querySelector('button')] : !v.day ? ['날짜를 골라 주세요.', day] : null;
    error.hidden = !bad;
    if (bad) { error.textContent = bad[0]; bad[1]?.focus(); return; }
    const tx = [t ? t[ID] : newId(), v.day, v.kind, v.cat, v.who, memo.value.trim(), amount, v.kind === 'save' ? v.acct : '', t ? t[AT] : Date.now()];
    // 뮤즈나 정기 내역으로 이미 넣은 것을 또 적지 않게 묻습니다
    const twin = !t && [...S.tx.values()].find((x) => x[DAY] === v.day && x[AMT] === amount && x[KIND] === v.kind);
    if (twin && !confirm(`${dayName(v.day)}에 같은 금액의 내역이 이미 있습니다.\n${twin[MEMO] || cat(twin[CAT]).name} ${won(amount)}\n하나 더 넣을까요?`)) return;
    if (!t) { Object.assign(last, { kind: v.kind, who: v.who }); delete form.dataset.busy; document.activeElement?.blur(); }
    put([tx]); done?.();
    if (t) toast('고쳤습니다.'); else toast(`${cat(v.cat).name}에 ${won(amount)}을 넣었습니다.`, '되돌리기', () => del([tx[ID]]));
  }
  paint();
  return form;
}
export function row(t, open) {
  return el('li', {}, button([el('span', { class: 'what' }, el('b', {}, t[MEMO] || cat(t[CAT]).name), el('small', {}, [cat(t[CAT]).name, t[WHO]].filter(Boolean).join(' · '))), el('span', { class: `sum ${t[KIND]}` }, `${t[KIND] === 'in' ? '+' : ''}${num(t[AMT])}`)], () => open(t), { class: 'row' }));
}
export function editTx(t) {
  const d = el('dialog', { class: 'dialog', 'aria-label': '내역 고치기' }), shut = () => d.close();
  d.append(el('div', { class: 'head' }, el('h2', {}, '내역 고치기'), button('닫기', shut, { class: 'text' })), txForm(t, shut));
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
}

export function add(view) {
  const t = today(), ym = t.slice(0, 7), spent = total([ym], 'out'), limit = cats('out').filter((c) => c.budget), budget = limit.reduce((a, c) => a + c.budget, 0), used = limit.reduce((a, c) => a + (S.sums[ym]?.[c.id] || 0), 0), before = total([shift(ym, -1)], 'out');
  const recent = [...S.tx.values()].filter((x) => !x[ID].startsWith('x')).sort((a, b) => b[AT] - a[AT]).slice(0, 6), list = due();
  // 자주 쓰는 내역: 최근 90일 안에 두 번 넘게 적은 것
  const since = iso(new Date(Date.now() - 90 * 864e5)), often = {};
  for (const x of S.tx.values()) if (x[KIND] === 'out' && x[AMT] > 0 && x[DAY] >= since && x[MEMO] && !x[ID].startsWith('r-')) { const k = `${x[MEMO]}|${x[CAT]}`; (often[k] ||= { n: 0, x }).n++; if (x[AT] >= often[k].x[AT]) often[k].x = x; }
  const quick = Object.values(often).filter((o) => o.n > 1).sort((a, b) => b.n - a.n).slice(0, 8);
  const form = txForm();
  view.replaceChildren(el('div', { class: 'cols' },
    el('div', {},
      el('section', { class: 'book' }, el('p', {}, `${+ym.slice(5)}월에 쓴 돈`), el('strong', {}, won(spent)),
        budget > 0 ? [el('div', { class: `meter${used > budget ? ' over' : ''}` }, el('i', { style: { '--w': `${Math.min(100, used / budget * 100)}%` } })), el('p', {}, `${limit.length < 4 ? limit.map((c) => c.name).join(', ') : `${limit.length}개 항목`} 예산 ${short(budget)}원${used > budget ? `을 ${won(used - budget)} 넘었습니다` : `에서 ${won(budget - used)} 남았습니다`}`)] : before > 0 && el('p', {}, `지난달에는 ${won(before)}을 썼습니다`), pace(ym)),
      quick.length > 0 && el('div', { class: 'quick', role: 'group', 'aria-label': '자주 쓰는 내역' }, quick.map(({ x }) => button([x[MEMO], el('small', {}, num(x[AMT]))], () => {
        const n = [newId(), today(), 'out', x[CAT], x[WHO], x[MEMO], x[AMT], '', Date.now()];
        put([n]); toast(`${x[MEMO]} ${won(x[AMT])}을 넣었습니다.`, '되돌리기', () => del([n[ID]]));
      }))),
      form),
    el('div', {},
      t < S.set.open.day && el('section', { class: 'card' }, el('h2', {}, `${S.set.open.day.slice(0, 4)}년 ${+S.set.open.day.slice(5, 7)}월 1일에 시작합니다`), el('p', { class: 'dim' }, '그 전에는 자산·연금에서 계좌와 정기 내역을, 설정에서 항목과 이월 금액을 준비해 두세요. 시작일 전에 적은 내역은 남은 현금에 더하지 않습니다.')),
      list.length > 0 && el('section', { class: 'card due' }, el('div', { class: 'head' }, el('h2', {}, '정기 내역'), list.length > 1 && button('모두 넣기', () => { put(list.map((d) => d.tx)); toast(`${list.length}건을 넣었습니다.`); }, { class: 'btn small' })),
        el('ul', {}, list.map((d) => el('li', {}, el('span', { class: 'what' }, el('b', {}, d.r.name), el('small', {}, dayName(d.tx[DAY]))), el('span', { class: `sum ${d.tx[KIND]}` }, num(d.tx[AMT])),
          button('넣기', () => put([d.tx]), { class: 'btn small' }), button('건너뛰기', async (e) => { e.target.disabled = true; try { await saveSet({ rules: S.set.rules.map((r) => (r.id === d.r.id ? { ...r, skip: [...r.skip, d.ym] } : r)) }); } catch (x) { toast(x.message); e.target.disabled = false; } }, { class: 'text' }))))),
      soonCard(),
      el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '방금 적은 내역'), el('a', { href: '#list' }, '모두 보기')), recent.length ? el('ul', { class: 'rows' }, recent.map((x) => row(x, editTx))) : el('p', { class: 'dim' }, '아직 적은 내역이 없습니다. 예전 가계부가 있으면 설정의 자료 올리기에서 한 번에 넣을 수 있습니다.')))));
}
