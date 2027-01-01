// 부동산: 매매, 세금, 이사 같은 일마다 지출을 표로 적고, 끝나면 가계부의 부동산 지출로 넣습니다
import { button, dayName, dialog, el, formDialog, moneyInput, newId, num, toast, today, won } from './common.js?v=2';
import { openReceipts, picker, receiptBox, receiptsOf, upload } from './receipts.js?v=2';
import { S, amountOf, bookCat, books, cash, cat, change, linesOf, sumOf } from './store.js?v=2';
import { clean, ready } from './trip.js?v=2';

// [이름, 자주 쓰는 지출내역]
const SORTS = { deal: ['매매', '계약금,중도금,잔금,중개 수수료,취득세,등기 비용,인지세,옵션,대출 상환,대출 이자'], tax: ['세금', '취득세,재산세 1기,재산세 2기,종합부동산세,양도소득세,지방소득세,세무사 수수료'], move: ['이사', '이사 비용,입주 청소,관리비 정산,가전,가구,커튼,인터넷 이전,폐기물 처리'], fix: ['수리', '도배,장판,욕실,주방,보일러,에어컨,전기,방수'], etc: ['기타', '관리비,보험,임대료,보증금'] };
const POST = [['one', '끝낸 날 한 건으로'], ['month', '지출한 달마다 나누어'], ['none', '넣지 않음']];
const ui = { sort: 'deal' };
const dot = (d) => `${+d.slice(0, 4)}. ${+d.slice(5, 7)}. ${+d.slice(8)}.`;
const line = (b, v) => { const l = { id: newId(), book: b.id, sort: '', cur: 'KRW', rate: 1, on: '', manual: 0, off: 0, due: 0, note: '', at: Date.now(), ...v }; l.price = Math.round(l.price); l.memo = clean(l.memo).slice(0, 100); l.note = clean(l.note).slice(0, 200); l.amount = amountOf(l); return l; };

function edit(b) {
  if (!ready()) return;
  formDialog(b ? '프로젝트 고치기' : '부동산 프로젝트 추가', [{ key: 'name', label: '이름', type: 'text', need: true, hint: '예: 새 아파트 매매, 2027년 재산세' }, { key: 'sort', label: '종류', type: 'pick', options: Object.entries(SORTS).map(([k, v]) => [k, v[0]]), need: true, half: true }, { key: 'start', label: '시작한 날', type: 'date', half: true }, { key: 'budget', label: '예상 금액 (적지 않아도 됩니다)', type: 'money' }, { key: 'memo', label: '설명', type: 'text', hint: '예: 2026~29년 매매, 2029년 1월 입주' }], b ? { ...b, budget: b.budget || '' } : { sort: ui.sort, start: today() }, async (v) => {
    const n = { done: '', end: '', post: 'one', at: Date.now(), ...b, ...v, id: b?.id || newId(), type: 'estate', name: clean(v.name).slice(0, 40), budget: Math.max(0, v.budget) };
    if (!n.name) throw new Error('이름을 적어 주세요.');
    ui.sort = n.sort; change([{ m: n }]); if (!b) location.hash = `estate/${n.id}`; toast(b ? '고쳤습니다.' : '추가했습니다. 지출을 적어 주세요.');
  }, b && button('지우기', (e) => { const n = linesOf(b.id).length; if (!confirm(`${b.name}을(를) 지울까요?${n ? `\n적은 지출 ${n}건과 가계부에 넣은 금액도 함께 지웁니다.` : ''}`)) return; e.target.closest('dialog').close(); change([{ x: b.id }]); location.hash = 'estate'; toast('지웠습니다.'); }, { class: 'btn' }));
}
// ---------- 앞으로 낼 돈 ----------
const gap = (d) => Math.round((new Date(`${d}T00:00`) - new Date(`${today()}T00:00`)) / 864e5);
const dday = (d) => { const n = gap(d); return n < 0 ? `${-n}일 지남` : n ? `${n.toLocaleString('ko-KR')}일 뒤` : '오늘'; };
export const dues = () => [...S.lines.values()].filter((l) => l.due && S.books.get(l.book)?.type === 'estate').map((l) => ({ l, b: S.books.get(l.book), left: gap(l.day) })).sort((a, c) => a.left - c.left);
const paid = (l) => { const day = l.day > today() ? today() : l.day; change([{ i: { ...l, due: 0, day } }]); toast(`${l.memo} ${won(l.amount)}을 ${dot(day)}에 낸 것으로 적었습니다.`, '되돌리기', () => change([{ i: l }])); };
// 휴대폰 달력 파일: 한 달 전, 일주일 전, 하루 전 아침 9시에 알립니다
function calendar(list) {
  const t = (v) => String(v || '').replace(/([\\,;])/g, '\\$1'), d = (s, n = 0) => { const [y, m, x] = s.split('-').map(Number), e = new Date(y, m - 1, x + n); return `${e.getFullYear()}${String(e.getMonth() + 1).padStart(2, '0')}${String(e.getDate()).padStart(2, '0')}`; };
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gagyebu//KO', ...list.flatMap(({ l, b }) => ['BEGIN:VEVENT', `UID:${l.id}@gagyebu`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${d(l.day)}`, `DTEND;VALUE=DATE:${d(l.day, 1)}`, `SUMMARY:${t(`${b.name} ${l.memo} ${won(l.amount)}`)}`, `DESCRIPTION:${t(l.note)}`, ...[30, 7, 1].flatMap((n) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${t(`${l.memo} ${n}일 전`)}`, `TRIGGER:-P${n - 1}DT15H`, 'END:VALARM']), 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })); el('a', { href: url, download: '앞으로 낼 돈.ics' }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  toast('달력 파일을 내려받았습니다. 열어서 달력에 추가하면 한 달 전, 일주일 전, 하루 전에 알립니다.');
}
// 낼 돈과 지금 남은 현금을 견줍니다
function need(list) {
  const sum = list.reduce((n, x) => n + x.l.amount, 0), have = Math.max(0, cash()), lack = sum - have, last = list.at(-1).left, months = Math.max(1, Math.floor(last / 30.4));
  return lack > 0 ? `모두 ${won(sum)}입니다. 지금 남은 현금보다 ${won(lack)} 많습니다.${last > 45 ? ` ${dot(list.at(-1).l.day)}까지 한 달에 ${won(Math.ceil(lack / months / 1e4) * 1e4)}쯤 모으면 됩니다.` : ''}` : `모두 ${won(sum)}이고, 지금 남은 현금으로 낼 수 있습니다.`;
}
const dueRow = (x, name) => el('li', {}, el('span', { class: `when${x.left <= 30 ? ' past' : ''}` }, dday(x.l.day)), button([el('b', {}, x.l.memo), el('small', {}, `${dot(x.l.day)}${name ? ` · ${x.b.name}` : ''}${x.l.off ? ' · 가계부에 넣지 않음' : ''}`)], () => (name ? (location.hash = `estate/${x.b.id}`) : editLine(x.l)), { class: 'what name' }), el('span', { class: 'sum out' }, num(x.l.amount)), button('냈어요', () => paid(x.l), { class: 'btn small' }));
// 적기 화면: 한 해 안에 낼 돈. 그보다 멀면 가장 가까운 한 건만 보입니다
export function dueCard() {
  const all = dues(); if (!all.length) return null;
  const year = all.filter((x) => x.left <= 365), list = year.length ? year : all.slice(0, 1);
  return el('section', { class: 'card dues' }, el('div', { class: 'head' }, el('h2', {}, '앞으로 낼 부동산 돈'), button('달력에 넣기', () => calendar(all), { class: 'text' })), el('ul', { class: 'soon' }, list.slice(0, 5).map((x) => dueRow(x, true))), list.length > 5 && el('p', { class: 'dim' }, `이 밖에 ${list.length - 5}건이 더 있습니다.`), el('p', { class: 'dim' }, need(list)));
}

function editLine(l) {
  const d = formDialog('지출 고치기', [{ key: 'day', label: '지출일', type: 'date', need: true, half: true }, { key: 'price', label: '지출액', type: 'money', need: true, half: true }, { key: 'memo', label: '지출내역', type: 'text', need: true }, { key: 'note', label: '비고', type: 'text' }, { key: 'due', label: '앞으로 낼 돈', type: 'tick', hint: '낼 때까지 합계에 넣지 않고 적기 화면에서 미리 알립니다' }, { key: 'off', label: '가계부에 넣지 않기', type: 'tick', hint: '대출 상환이나 이미 가계부에 적은 돈처럼 지출로 다시 세지 않을 것' }], l, async (v) => {
    if (!v.price) throw new Error('금액을 적어 주세요.');
    change([{ i: line({ id: l.book }, { ...l, ...v }) }]); toast('고쳤습니다.');
  }, button('지우기', () => { d.close(); change([{ k: l.id }]); toast('지웠습니다.', '되돌리기', () => change([{ i: l }])); }, { class: 'btn' }));
  d.querySelector('form .actions').before(receiptBox(l.id, l.memo));
}
// 구글 시트에서 복사한 표를 읽습니다: 지출일, 지출내역, 지출액, 비고. 제목 줄과 합계 줄은 건너뜁니다
export function readSheet(text) {
  const out = [], skip = []; let year = '', last = '';
  for (const raw of text.split(/\r?\n/)) {
    const c = raw.split('\t').map((x) => x.trim().replace(/^"|"$/g, '')); if (!c.some(Boolean)) continue;
    const full = /^((?:19|20)?\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})/.exec(c[0]), part = !full && /^(\d{1,2})\s*[.\-/월]\s*(\d{1,2})\s*[.일]?/.exec(c[0]);
    let day = '';
    if (full) { year = full[1].length === 2 ? `20${full[1]}` : full[1]; day = `${year}-${full[2].padStart(2, '0')}-${full[3].padStart(2, '0')}`; } else if (part && year) day = `${year}-${part[1].padStart(2, '0')}-${part[2].padStart(2, '0')}`; else if (!c[0]) day = last; // 날짜 칸이 비었으면 윗줄과 같은 날
    const t = new Date(`${day}T00:00`), ok = day && !Number.isNaN(+t) && t.getDate() === +day.slice(8), price = /^[-−]?\s*[₩\\]?\s*[-−]?[\d,]+(?:\.0+)?\s*원?$/.test(c[2] || '') ? +c[2].replace(/−/g, '-').replace(/[^\d.-]/g, '') : 0;
    if (!ok || !price || !c[1] || /합계|총액|총합/.test(`${c[0]}${c[1]}`)) { if (/\d/.test(raw) && !/합계|총액|총합/.test(raw)) skip.push(raw.replace(/\t/g, ' ').slice(0, 60)); continue; }
    last = day; out.push({ day, memo: c[1], price, note: c.slice(3).filter(Boolean).join(' ') });
  }
  return { out, skip };
}
function paste(b) {
  const area = el('textarea', { rows: 7, 'aria-label': '붙여 넣을 표', placeholder: '구글 시트에서 지출일, 지출내역, 지출액, 비고 칸을 끌어 복사한 뒤 여기에 붙여 넣으세요' }), info = el('p', { class: 'dim', role: 'status' }), ok = button('넣기', () => {
    const g = readSheet(area.value), had = new Set(linesOf(b.id).map((l) => `${l.day}|${l.memo}|${l.price}`)), now = Date.now(), add = g.out.filter((x) => !had.has(`${x.day}|${clean(x.memo).slice(0, 100)}|${x.price}`));
    d.close(); if (!add.length) { toast('이미 모두 들어 있습니다.'); return; }
    const l = add.map((x, i) => line(b, { ...x, due: x.day > today() ? 1 : 0, at: now + i })); change(l.map((i) => ({ i }))); toast(`${l.length}건을 넣었습니다.`, '되돌리기', () => change(l.map((x) => ({ k: x.id }))));
  }, { class: 'btn main', disabled: true }), d = dialog('구글 시트에서 가져오기', el('div', { class: 'fields' }, area, info, el('div', { class: 'actions' }, ok)));
  area.addEventListener('input', () => { const g = readSheet(area.value); ok.disabled = !g.out.length; info.textContent = g.out.length ? `${g.out.length}건, 합계 ${won(g.out.reduce((n, x) => n + x.price, 0))}을 읽었습니다.${g.skip.length ? ` 읽지 못한 줄: ${g.skip.slice(0, 3).join(' / ')}${g.skip.length > 3 ? ` 외 ${g.skip.length - 3}줄` : ''}` : ''}` : area.value.trim() ? '날짜와 금액이 있는 줄을 찾지 못했습니다.' : ''; });
}
function finish(b) {
  const use = sumOf(linesOf(b.id)), name = cat(bookCat('estate')).name, rest = linesOf(b.id).filter((l) => l.due);
  if (!b.done && rest.length && !confirm(`아직 내지 않은 돈이 ${rest.length}건 있습니다. 이 금액은 가계부에 들어가지 않습니다. 그래도 끝낼까요?`)) return;
  formDialog(b.done ? '가계부에 넣는 방법' : '프로젝트 끝내기', [{ key: 'post', label: `가계부의 ‘${name}’ 지출로 (${won(use)})`, type: 'pick', options: POST, need: true, hint: '지출한 달마다 나누면 그 달의 마지막 지출일로 한 건씩 들어갑니다' }, { key: 'done', label: '끝낸 날', type: 'date', need: true }], { post: b.post || 'one', done: b.done || today() }, async (v) => { change([{ m: { ...b, ...v } }]); toast(v.post === 'none' || !use ? '끝냈습니다. 가계부에는 넣지 않았습니다.' : `가계부의 ‘${name}’에 ${won(use)}을 넣었습니다.`); });
}
function lineForm(b) {
  const day = el('input', { type: 'date', value: today(), required: true }), memo = el('input', { type: 'text', maxlength: 100, autocomplete: 'off', placeholder: '예: 계약금' }), price = moneyInput({ placeholder: '0' }), note = el('input', { type: 'text', maxlength: 200, autocomplete: 'off' }), off = el('input', { type: 'checkbox' }), due = el('input', { type: 'checkbox' }), files = picker(), error = el('p', { class: 'error', role: 'alert', hidden: true });
  const form = el('form', { class: 'fields', oninput: () => { if (price.value || memo.value || note.value) form.dataset.busy = 1; else delete form.dataset.busy; }, onsubmit: (e) => {
    e.preventDefault(); const bad = !day.value ? ['지출일을 골라 주세요.', day] : !memo.value.trim() ? ['지출내역을 적어 주세요.', memo] : !price.amount() ? ['지출액을 적어 주세요.', price] : null;
    error.hidden = !bad; if (bad) { error.textContent = bad[0]; bad[1].focus(); return; }
    const l = line(b, { day: day.value, memo: memo.value.trim(), price: price.amount(), note: note.value.trim(), off: off.checked ? 1 : 0, due: due.checked ? 1 : 0 }), pics = [...files.files];
    delete form.dataset.busy; document.activeElement?.blur(); change([{ i: l }]);
    if (pics.length) { toast(`${l.memo} ${won(l.amount)}을 적고 사진을 저장하는 중입니다.`); upload(l.id, pics).then((n) => toast(`영수증 ${n}장을 붙였습니다.`)).catch((x) => toast(`사진을 붙이지 못했습니다. ${x.message}`)); return; }
    toast(`${l.memo} ${won(l.amount)}을 ${l.due ? '앞으로 낼 돈으로 ' : ''}적었습니다.`, '되돌리기', () => change([{ k: l.id }]));
  } }, el('label', { class: 'field half' }, el('span', {}, '지출일'), day), el('label', { class: 'field half' }, el('span', {}, '지출액'), price), el('label', { class: 'field' }, el('span', {}, '지출내역'), memo),
  el('div', { class: 'chips' }, SORTS[b.sort][1].split(',').map((w) => button(w, () => { memo.value = w; off.checked = /^대출/.test(w); form.dataset.busy = 1; price.focus(); }))), el('label', { class: 'field' }, el('span', {}, '비고'), note), el('label', { class: 'field' }, el('span', {}, '영수증 사진'), files), el('label', { class: 'tick' }, due, el('span', {}, '앞으로 낼 돈', el('small', {}, '지출일을 낼 날로 적으세요. 적기 화면에서 미리 알립니다'))), el('label', { class: 'tick' }, off, el('span', {}, '가계부에 넣지 않기', el('small', {}, '대출 상환이나 이미 가계부에 적은 돈'))), error, el('button', { class: 'btn main wide' }, '지출 저장'));
  day.addEventListener('change', () => { due.checked = day.value > today(); }); // 앞날을 고르면 저절로 켜집니다
  return form;
}
function one(view, b) {
  const every = linesOf(b.id), all = every.filter((l) => !l.due), ahead = dues().filter((x) => x.b.id === b.id), rest = ahead.reduce((n, x) => n + x.l.amount, 0), sum = sumOf(all, true), use = sumOf(all), name = cat(bookCat('estate')).name;
  view.replaceChildren(el('div', { class: 'title' }, el('div', {}, el('a', { class: 'back', href: '#estate' }, '‹ 모든 부동산'), el('h1', {}, b.name), el('p', { class: 'dim' }, [SORTS[b.sort][0], b.memo, b.done ? `${dot(b.done)} 끝냄` : '진행 중'].filter(Boolean).join(' · '))),
    el('div', { class: 'acts' }, button('고치기', () => edit(b), { class: 'btn small' }), b.done ? [button('넣는 방법', () => finish(b), { class: 'btn small' }), button('다시 열기', () => { if (confirm('다시 진행 중으로 바꿀까요? 가계부에 넣은 금액은 빠지고, 끝내면 다시 들어갑니다.')) { change([{ m: { ...b, done: '' } }]); toast('다시 열었습니다.'); } }, { class: 'btn small' })] : button('끝내고 가계부에 넣기', () => finish(b), { class: 'btn small main' }))),
  el('div', { class: 'cols' }, el('div', {},
    el('section', { class: 'book' }, el('p', {}, '현재까지 지출내역 합계'), el('strong', {}, won(sum)), b.budget > 0 && el('div', { class: `meter${sum > b.budget ? ' over' : ''}`, role: 'img', 'aria-label': `예상 금액의 ${Math.round(sum / b.budget * 100)}%` }, el('i', { style: { '--w': `${Math.max(0, Math.min(100, sum / b.budget * 100))}%` } })), b.budget > 0 && el('p', {}, `예상 금액 ${won(b.budget)}의 ${Math.round(sum / b.budget * 100)}%`), (sum !== use || rest > 0) && el('dl', {}, rest > 0 && [el('div', {}, el('dt', {}, '앞으로 낼 돈'), el('dd', {}, won(rest))), el('div', {}, el('dt', {}, '모두 더하면'), el('dd', {}, won(sum + rest)))], sum !== use && [el('div', {}, el('dt', {}, '가계부에 넣을 돈'), el('dd', {}, won(use))), el('div', {}, el('dt', {}, '넣지 않을 돈'), el('dd', {}, won(sum - use)))])),
    el('p', { class: 'dim note' }, !b.done ? `끝내면 ${won(use)}이 가계부의 ‘${name}’ 지출로 들어갑니다. 지금은 들어 있지 않습니다.` : b.post === 'none' || !use ? '가계부에는 넣지 않았습니다.' : `가계부의 ‘${name}’ 지출에 ${won(use)}이 ${b.post === 'month' ? '지출한 달마다 나누어' : `${dayName(b.done)} 날짜로`} 들어 있습니다.`),
    el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, '지출 적기'), button('구글 시트에서 가져오기', () => paste(b), { class: 'text' })), lineForm(b))),
  el('div', {}, ahead.length > 0 && el('section', { class: 'card dues' }, el('div', { class: 'head' }, el('h2', {}, '앞으로 낼 돈'), button('달력에 넣기', () => calendar(ahead), { class: 'text' })), el('ul', { class: 'soon' }, ahead.map((x) => dueRow(x, false))), el('p', { class: 'dim' }, need(ahead))),
  el('section', { class: 'card ledger' }, el('h2', {}, '지출 내역'), all.length ? el('table', {}, el('thead', {}, el('tr', {}, ['지출일', '지출내역', '지출액'].map((x) => el('th', { scope: 'col' }, x)))), el('tbody', {}, all.map((l) => el('tr', { class: l.off ? 'off' : null }, el('td', {}, dot(l.day)), el('td', {}, button([l.memo || '내용 없음', (l.note || !!l.off) && el('small', {}, [l.off && '가계부에 넣지 않음', l.note].filter(Boolean).join(' · '))], () => editLine(l), { class: 'name' }), receiptsOf(l.id).length > 0 && button(`영수증 ${receiptsOf(l.id).length}`, () => openReceipts(l.id, l.memo), { class: 'slip' })), el('td', {}, num(l.amount))))), el('tfoot', {}, el('tr', {}, el('th', { colspan: 2, scope: 'row' }, '합계'), el('td', {}, num(sum))))) : el('p', { class: 'empty' }, '아직 적은 지출이 없습니다. 이미 시트에 적은 것이 있으면 ‘구글 시트에서 가져오기’로 한 번에 넣으세요.')))));
}
export function estate(view, [id]) {
  const b = id && S.books.get(id); if (b?.type === 'estate') { one(view, b); return; }
  if (SORTS[id]) ui.sort = id;
  const all = books('estate'), mine = all.filter((x) => x.sort === ui.sort).sort((a, c) => (!!a.done - !!c.done) || c.at - a.at), sum = (l) => l.reduce((n, x) => n + sumOf(linesOf(x.id), true), 0);
  view.replaceChildren(el('div', { class: 'narrow' }, el('div', { class: 'title' }, el('h1', {}, '부동산'), button('프로젝트 추가', () => edit(null), { class: 'btn main' })),
    S.version < 5 && el('p', { class: 'later' }, '구글 서버 코드를 새 버전으로 배포하면 쓸 수 있습니다.'),
    el('div', { class: 'seg kinds-5', role: 'group', 'aria-label': '부동산 종류' }, Object.entries(SORTS).map(([k, [n]]) => { const c = all.filter((x) => x.sort === k).length; return button(c ? `${n} ${c}` : n, () => { ui.sort = k; estate(view, []); }, { 'aria-pressed': String(ui.sort === k) }); })),
    mine.length ? [el('p', { class: 'dim note' }, `${SORTS[ui.sort][0]}에 쓴 돈은 모두 ${won(sum(mine))}입니다.`), el('ul', { class: 'passes' }, mine.map((x) => el('li', {}, el('a', { class: `pass${x.done ? ' done' : ''}`, href: `#estate/${x.id}` }, el('span', { class: 'what' }, el('small', {}, x.done ? `${dot(x.done)} 끝냄` : '진행 중'), el('b', {}, x.name), (x.memo || dues().some((u) => u.b === x)) && el('small', {}, [dues().filter((u) => u.b === x).slice(0, 1).map((u) => `${u.l.memo} ${dday(u.l.day)}`)[0], x.memo].filter(Boolean).join(' · '))), el('span', { class: 'fare' }, el('small', {}, `${linesOf(x.id).length}건`), el('b', {}, won(sum([x]))))))))] : el('p', { class: 'empty' }, `${SORTS[ui.sort][0]} 프로젝트가 없습니다. 추가한 뒤 지출을 적으면 합계를 셉니다.`)));
}
