// 설정: 자료 올리기, 항목, 이월 금액, 주식투자전략 연결, 로그인한 기기
import { logout } from './app.js';
import { ask, button, dialog, el, formDialog, moneyInput, newId, num, toast, today, won } from './common.js';
import { tick, chooseFile } from './importer.js';
import { ACCT, AMT, CAT, DAY, ID, KIND, KIND_NAME, MEMO, S, WHO, acct, cash, cat, everything, reload, saveSet, startOver } from './store.js';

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
const give = (name, parts, type) => { const url = URL.createObjectURL(new Blob(parts, { type })); el('a', { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
// 전체 백업: 내역과 계좌, 연금, 항목까지 한 파일에. 자료 올리기에서 되돌릴 수 있습니다
async function backup() { const tx = await everything(); give(`가계부 백업 ${today()}.json`, [JSON.stringify({ app: 'gagyebu', version: 1, at: Date.now(), set: S.set, tx })], 'application/json'); return tx; }
// 새로 시작하기: 백업을 받은 뒤에만 지울 수 있습니다
function fresh() {
  const y = today() >= `${today().slice(0, 4)}-07-01` ? +today().slice(0, 4) + 1 : +today().slice(0, 4), start = el('input', { type: 'month', value: `${y}-01`, placeholder: '2027-01', required: true }), money = moneyInput({ placeholder: '0' }), info = el('p', { class: 'dim', role: 'status' }, '먼저 백업을 받아야 지울 수 있습니다.');
  const keep = { accts: tick('계좌', '지금 금액을 원금과 평가 금액으로 이어 갑니다', false), rules: tick('정기 내역과 연금', '', false), debts: tick('빌린 돈, 빌려준 돈', '', false), docs: tick('준비할 서류', '', false) };
  let tx = null, accts = [];
  const save = button('1. 백업 받기', async () => {
    save.disabled = true;
    try { tx = await backup(); accts = S.set.accts.map((a) => { const n = acct(a); return n.live ? a : { ...a, base: n.cost, val: a.val == null ? null : n.value, valAt: Date.now() }; }); info.textContent = `내역 ${tx.length}건을 백업했습니다. 내려받은 파일을 확인한 뒤 지우세요. 지금 남은 현금은 ${won(cash())}입니다.`; go.disabled = false; } catch (e) { toast(e.message); }
    save.disabled = false;
  }, { class: 'btn' });
  const go = button('2. 지우고 새로 시작', async () => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(start.value)) { toast('시작하는 달을 2027-01처럼 적어 주세요.'); return; }
    if (!confirm(`백업한 내역 ${tx.length}건을 가계부에서 모두 지우고 ${start.value.replace('-', '년 ')}월 1일부터 새로 시작합니다.\n지운 자료는 백업 파일로만 되돌릴 수 있습니다. 백업 파일을 확인했나요?`)) return;
    go.disabled = save.disabled = true; go.textContent = '지우는 중';
    try {
      const v = { open: { amount: money.amount(), day: `${start.value}-01` }, accts: keep.accts[0].checked ? accts : [] };
      for (const k of ['rules', 'debts', 'docs']) if (!keep[k][0].checked) v[k] = [];
      if (v.rules === undefined && !v.accts.length) v.rules = S.set.rules.map((r) => ({ ...r, acct: '' }));
      await startOver(tx.map((t) => t[ID]), v);
      d.close(); location.hash = 'add'; toast('새로 시작할 준비가 끝났습니다.');
    } catch (e) { toast(`끝내지 못했습니다. 다시 눌러 주세요. ${e.message}`); go.disabled = save.disabled = false; go.textContent = '2. 지우고 새로 시작'; }
  }, { class: 'btn main', disabled: true });
  const d = dialog('새로 시작하기', el('div', { class: 'fields' }, el('label', { class: 'field half' }, el('span', {}, '시작하는 달'), start), el('label', { class: 'field half' }, el('span', {}, '이월 금액(시작할 때 현금)'), money), el('p', { class: 'dim' }, '내역을 모두 지웁니다. 항목과 찾을 말, 예산, 가족 이름은 남습니다. 아래에서 고른 것도 남깁니다.'), Object.values(keep).map((x) => x[1]), info, el('div', { class: 'actions' }, save, go)));
}
// 엑셀에서 바로 열리는 CSV로 모든 해의 내역을 내려받습니다
async function download(e) {
  const b = e.target; b.disabled = true;
  try {
    const safe = (v) => `"${String(v).replace(/^[=+@-](?!\d+$)/, "'export function more(view) {").replace(/"/g, '""')}"`, rows = (await everything()).map((x) => [x[DAY], KIND_NAME[x[KIND]], cat(x[CAT]).name, x[WHO], x[MEMO], x[AMT], S.set.accts.find((a) => a.id === x[ACCT])?.name || '']);
    give(`가계부 ${today()}.csv`, ['\ufeff', [['날짜', '종류', '항목', '누구', '내용', '금액', '계좌'], ...rows].map((r) => r.map(safe).join(',')).join('\r\n')], 'text/csv');
  } catch (x) { toast(x.message); }
  b.disabled = false;
}
export function more(view) {
  const s = S.set, item = (title, note, label, fn) => el('li', {}, el('span', { class: 'what' }, el('b', {}, title), el('small', {}, note)), button(label, fn, { class: 'btn small' }));
  view.replaceChildren(el('div', { class: 'narrow' }, el('h1', {}, '설정'),
    el('section', { class: 'card' }, el('ul', { class: 'items' },
      item('자료 올리기', '예전 가계부 시트(xlsx), 카드·은행 내역(xlsx, csv), 백업 파일(json)', '파일 고르기', chooseFile),
      item('자료 내려받기', '모든 해의 내역을 엑셀에서 열 수 있는 파일로 저장합니다', '내려받기', download),
      item('전체 백업', '내역, 계좌, 연금, 항목을 한 파일로 저장합니다. 자료 올리기에서 되돌립니다', '백업', (e) => { const b = e.target; b.disabled = true; backup().catch((x) => toast(x.message)).finally(() => { b.disabled = false; }); }),
      item('새로 시작하기', '백업을 받고 기존 자료를 모두 지운 뒤 새해부터 시작합니다', '시작', fresh),
      item('이월 금액', s.open.day ? `${s.open.day.slice(0, 7).replace('-', '년 ')}월부터 ${won(s.open.amount)}으로 시작` : `${won(s.open.amount)}으로 시작`, '고치기', () => formDialog('이월 금액', [{ key: 'amount', label: '처음에 있던 현금', type: 'money' }, { key: 'day', label: '언제부터', type: 'month', hint: '이 달부터의 내역으로 남은 현금을 셉니다. 비우면 모두 셉니다' }], { amount: s.open.amount, day: s.open.day.slice(0, 7) }, async (d) => { if (d.day && !/^\d{4}-\d{2}$/.test(d.day)) throw new Error('달은 2026-01처럼 적어 주세요.'); await saveSet({ open: { amount: d.amount, day: d.day ? `${d.day}-01` : '' } }); toast('저장했습니다.'); })),
      item('가족 이름', s.people.join(', '), '고치기', () => formDialog('가족 이름', [{ key: 'people', label: '쉼표로 나눠 적으세요', type: 'text', need: true, hint: '이미 적은 내역의 이름은 바뀌지 않습니다' }], { people: s.people.join(', ') }, async (d) => { await saveSet({ people: d.people.split(',').map((x) => x.trim()) }); toast('저장했습니다.'); })),
      item('주식투자전략 연결', S.linked ? '연결되어 있습니다' : '보유 주식의 평가 금액을 자산에 더합니다', S.linked ? '끊기' : '연결', link),
      item('로그인한 기기', '잃어버린 휴대폰의 로그인을 끊을 수 있습니다', '보기', showDevices),
      item('로그아웃', '이 기기에 저장한 내역도 함께 지웁니다', '로그아웃', logout))),
    Object.entries(KIND_NAME).map(([k, n]) => el('section', { class: 'card' }, el('div', { class: 'head' }, el('h2', {}, `${n} 항목`), k === 'out' && button('항목 추가', () => editCat(), { class: 'btn small' })),
      el('ul', { class: 'rows' }, s.cats.filter((c) => c.kind === k).map((c) => el('li', {}, button([el('span', { class: `what${c.off ? ' off' : ''}` }, el('b', {}, c.name, c.off ? ' (숨김)' : ''), el('small', {}, c.words.slice(0, 6).join(', ') || '찾을 말이 없습니다')), c.budget > 0 && el('span', { class: 'sum' }, num(c.budget), el('small', {}, '한 달 예산'))], () => editCat(c), { class: 'row' })))))),
    el('p', { class: 'links' }, el('a', { href: '../seven-eleven/' }, '세븐일레븐 플랜'), el('a', { href: '../stock/' }, '주식투자전략'))));
}
