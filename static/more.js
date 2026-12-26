// 설정: 자료 올리기, 항목, 이월 금액, 주식투자전략 연결, 로그인한 기기
import { logout } from './app.js';
import { ask, button, dialog, el, formDialog, newId, num, toast, today, won } from './common.js';
import { chooseFile } from './importer.js';
import { ACCT, AMT, CAT, DAY, KIND, KIND_NAME, MEMO, S, WHO, cat, needYear, reload, saveSet, yearList } from './store.js';

function editCat(c) {
  const list = S.set.cats, i = list.indexOf(c);
  formDialog(c ? '항목 고치기' : '항목 추가', [{ key: 'name', label: '이름', type: 'text', need: true, half: true }, { key: 'kind', label: '종류', type: 'pick', options: Object.entries(KIND_NAME), need: true, half: true }, { key: 'group', label: '묶음', type: 'text', half: true }, { key: 'budget', label: '한 달 예산', type: 'money', half: true, hint: '비우면 예산을 두지 않습니다' }, { key: 'words', label: '이 말이 들어가면 이 항목으로 (쉼표로 나눔)', type: 'long' }],
    c ? { ...c, words: c.words.join(', '), budget: c.budget || '' } : { group: '생활' }, async (d) => {
      const n = { from: [], ...c, ...d, id: c?.id || newId('c'), words: d.words.split(/[,\n]/).map((x) => x.trim()).filter(Boolean) };
      await saveSet({ cats: c ? list.map((x) => (x === c ? n : x)) : [...list, n] }); toast('저장했습니다.');
    }, c && [button('위로', async (e) => { const up = list.findLastIndex((x, k) => k < i && x.kind === c.kind); if (up < 0) return; const l = [...list]; [l[up], l[i]] = [l[i], l[up]]; try { await saveSet({ cats: l }); e.target.closest('dialog').close(); } catch (x) { toast(x.message); } }, { class: 'btn' }),
    button(c.off ? '다시 쓰기' : '숨기기', async (e) => { try { await saveSet({ cats: list.map((x) => (x === c ? { ...x, off: c.off ? 0 : 1 } : x)) }); e.target.closest('dialog').close(); } catch (x) { toast(x.message); } }, { class: 'btn' })]);
}
async function showDevices() {
  const ul = el('ul', { class: 'rows plain' }, el('li', { class: 'row' }, '불러오는 중')), d = dialog('로그인한 기기', el('p', { class: 'dim' }, '계속 로그인을 고른 기기입니다. 잃어버린 기기는 끊으세요. 길어도 한 시간 안에 로그인이 풀립니다.'), ul);
  const day = (t) => new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
  const paint = (l) => ul.replaceChildren(...(l.length ? l.map((x) => el('li', { class: 'row' }, el('span', { class: 'what' }, el('b', {}, x.device), el('small', {}, x.me ? '지금 이 기기' : `${day(x.at)} 로그인, ${day(x.used)} 사용`)), !x.me && button('끊기', async (e) => { e.target.disabled = true; try { paint((await ask('kick', { id: x.id })).list); } catch (z) { toast(z.message); e.target.disabled = false; } }, { class: 'btn small' }))) : [el('li', { class: 'row' }, '없습니다.')]));
  try { paint((await ask('devices')).list); } catch (e) { d.close(); toast(e.message); }
}
function link() {
  if (S.linked && confirm('주식투자전략과의 연결을 끊을까요?')) { ask('link', {}).then(reload).then(() => toast('연결을 끊었습니다.')).catch((e) => toast(e.message)); return; }
  if (S.linked) return;
  formDialog('주식투자전략 연결', [{ key: 'code', label: '연결 코드', type: 'long', need: true, hint: '주식투자전략의 투자전략 화면 아래 ‘가계부 연결 코드 복사’를 눌러 붙여 넣으세요' }], {}, async (d) => { await ask('link', { code: d.code }); await reload(); toast('연결했습니다.'); });
}
// 엑셀에서 바로 열리는 CSV로 모든 해의 내역을 내려받습니다
async function download(e) {
  const b = e.target; b.disabled = true;
  try {
    for (const y of yearList()) await needYear(y);
    const safe = (v) => `"${String(v).replace(/^[=+@-](?!\d+$)/, "'export function more(view) {").replace(/"/g, '""')}"`, rows = [...S.tx.values()].sort((x, y) => (x[DAY] < y[DAY] ? -1 : 1)).map((x) => [x[DAY], KIND_NAME[x[KIND]], cat(x[CAT]).name, x[WHO], x[MEMO], x[AMT], S.set.accts.find((a) => a.id === x[ACCT])?.name || '']);
    const url = URL.createObjectURL(new Blob(['\ufeff', [['날짜', '종류', '항목', '누구', '내용', '금액', '계좌'], ...rows].map((r) => r.map(safe).join(',')).join('\r\n')], { type: 'text/csv' }));
    el('a', { href: url, download: `가계부 ${today()}.csv` }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (x) { toast(x.message); }
  b.disabled = false;
}
export function more(view) {
  const s = S.set, item = (title, note, label, fn) => el('li', {}, el('span', { class: 'what' }, el('b', {}, title), el('small', {}, note)), button(label, fn, { class: 'btn small' }));
  view.replaceChildren(el('div', { class: 'narrow' }, el('h1', {}, '설정'),
    el('section', { class: 'card' }, el('ul', { class: 'items' },
      item('자료 올리기', '예전 가계부 시트(xlsx)나 카드·은행 내역(xlsx, csv)', '파일 고르기', chooseFile),
      item('자료 내려받기', '모든 해의 내역을 엑셀에서 열 수 있는 파일로 저장합니다', '내려받기', download),
      item('이월 금액', s.open.day ? `${s.open.day.slice(0, 7).replace('-', '년 ')}월부터 ${won(s.open.amount)}으로 시작` : `${won(s.open.amount)}으로 시작`, '고치기', () => formDialog('이월 금액', [{ key: 'amount', label: '처음에 있던 현금', type: 'money' }, { key: 'day', label: '언제부터', type: 'month', hint: '이 달부터의 내역으로 남은 현금을 셉니다. 비우면 모두 셉니다' }], { amount: s.open.amount, day: s.open.day.slice(0, 7) }, async (d) => { if (d.day && !/^\d{4}-\d{2}$/.test(d.day)) throw new Error('달은 2026-01처럼 적어 주세요.'); await saveSet({ open: { amount: d.amount, day: d.day ? `${d.day}-01` : '' } }); toast('저장했습니다.'); })),
      item('가족 이름', s.people.join(', '), '고치기', () => formDialog('가족 이름', [{ key: 'people', label: '쉼표로 나눠 적으세요', type: 'text', need: true, hint: '이미 적은 내역의 이름은 바뀌지 않습니다' }], { people: s.people.join(', ') }, async (d) => { await saveSet({ people: d.people.split(',').map((x) => x.trim()) }); toast('저장했습니다.'); })),
      item('주식투자전략 연결', S.linked ? '연결되어 있습니다' : '보유 주식의 평가 금액을 자산에 더합니다', S.linked ? '끊기' : '연결', link),
      item('로그인한 기기', '잃어버린 휴대폰의 로그인을 끊을 수 있습니다', '보기', showDevices),
      item('로그아웃', '이 기기에 저장한 내역도 함께 지웁니다', '로그아웃', logout))),
    Object.entries(KIND_NAME).map(([k, n]) => el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, `${n} 항목`), k === 'out' && button('항목 추가', () => editCat(), { class: 'btn small' })),
      el('ul', { class: 'rows' }, s.cats.filter((c) => c.kind === k).map((c) => el('li', {}, button([el('span', { class: `what${c.off ? ' off' : ''}` }, el('b', {}, c.name, c.off ? ' (숨김)' : ''), el('small', {}, c.words.slice(0, 6).join(', ') || '찾을 말이 없습니다')), c.budget > 0 && el('span', { class: 'sum' }, num(c.budget), el('small', {}, '한 달 예산'))], () => editCat(c), { class: 'row' })))))),
    el('p', { class: 'links' }, el('a', { href: '../seven-eleven/' }, '세븐일레븐 플랜'), el('a', { href: '../stock/' }, '주식투자전략'))));
}
