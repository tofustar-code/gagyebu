// 설정: 항목, 자료 올리기, 이월 금액, 주식투자전략 연결, 로그인한 기기
import { logout } from './app.js?v=3';
import { ask, button, dialog, el, formDialog, moneyInput, newId, toast, today, won } from './common.js?v=3';
import { SERVER } from './config.js?v=3';
import { tick, chooseFile } from './importer.js?v=3';
import { showBox } from './trip.js?v=3';
import { ACCT, AMT, CAT, DAY, ID, KIND, KIND_NAME, MEMO, S, WHO, cash, cat, cats, change, everything, flush, later, reload, saveSet, startOver, waiting } from './store.js?v=3';

// ---------- 지출, 수입, 저축·투자 항목 ----------
const tab = { kind: 'out' }, FIRST = { out: '생활', in: '기타', save: '저축' }, flat = (x) => x.replace(/\s/g, '');
const usedCat = (id) => Object.values(S.sums).some((m) => m[id] !== undefined) || S.set.rules.some((r) => r.cat === id);
// 마지막 하나는 남겨야 적을 항목이 있습니다
const lastOne = (c) => !c.off && cats(c.kind).length < 2;
function editCat(c, kind) {
  const list = S.set.cats;
  formDialog(c ? '항목 고치기' : `${KIND_NAME[kind]} 항목 추가`, [{ key: 'name', label: '이름', type: 'text', need: true, half: true }, { key: 'kind', label: '종류', type: 'pick', options: Object.entries(KIND_NAME), need: true, half: true }, { key: 'group', label: '묶음', type: 'text', hint: '지출에서 묶음을 ‘고정’으로 적으면 달마다 나가는 고정 지출로 셉니다' }, { key: 'words', label: '이 말이 들어가면 이 항목으로 (쉼표로 나눔)', type: 'long' }],
    c ? { ...c, words: c.words.join(', ') } : { kind, group: FIRST[kind] }, async (d) => {
      if (list.some((x) => x !== c && x.kind === d.kind && flat(x.name) === flat(d.name))) throw new Error(`‘${d.name}’ 항목이 이미 있습니다.${list.some((x) => x.off && x.kind === d.kind && flat(x.name) === flat(d.name)) ? ' 숨긴 항목에서 다시 쓰기를 누르세요.' : ''}`);
      if (c && d.kind !== c.kind) {
        if (lastOne(c)) throw new Error(`${KIND_NAME[c.kind]} 항목이 하나뿐이라 종류를 바꿀 수 없습니다.`);
        if (usedCat(c.id) && !confirm(`‘${c.name}’에 적은 내역이 모두 ${KIND_NAME[c.kind]}에서 ${KIND_NAME[d.kind]}(으)로 바뀌어 합계와 남은 현금이 달라집니다. 바꿀까요?`)) throw new Error('바꾸지 않았습니다.');
      }
      const n = { from: [], budget: 0, off: 0, ...c, ...d, id: c?.id || newId('c'), words: d.words.split(/[,\n]/).map((x) => x.trim()).filter(Boolean) };
      tab.kind = n.kind;
      await saveSet({ cats: c ? list.map((x) => (x === c ? n : x)) : [...list, n] }); toast(c ? '고쳤습니다. 이미 적은 내역에도 함께 바뀌었습니다.' : '추가했습니다. 적기 화면에서 바로 쓸 수 있습니다.');
    }, c && button(c.off ? '다시 쓰기' : '숨기기', async (e) => { if (lastOne(c)) { toast('마지막 항목은 숨길 수 없습니다.'); return; } try { await saveSet({ cats: list.map((x) => (x === c ? { ...x, off: c.off ? 0 : 1 } : x)) }); e.target.closest('dialog').close(); } catch (x) { toast(x.message); } }, { class: 'btn' }));
}
// 지우기: 적은 내역이 있으면 옮길 항목을 고릅니다. 서버가 내역, 정기 내역까지 한 번에 옮깁니다
function removeCat(c) {
  if (S.version < 3) { toast('구글 서버 코드를 새 버전으로 배포한 뒤 쓸 수 있습니다.'); return; }
  const to = cats(c.kind).filter((x) => x !== c), used = usedCat(c.id), sum = Object.values(S.sums).reduce((n, m) => n + (m[c.id] || 0), 0);
  if (!to.length) { toast(`${KIND_NAME[c.kind]} 항목이 하나는 있어야 합니다. 새 항목을 먼저 추가해 주세요.`); return; }
  const pick = used && el('select', { 'aria-label': '옮길 항목' }, el('option', { value: '' }, '고르세요'), to.map((x) => el('option', { value: x.id }, x.name))), error = el('p', { class: 'error', role: 'alert', hidden: true });
  const ok = button('삭제', async () => {
    error.hidden = true;
    try {
      if (used && !pick.value) throw new Error('내역을 옮길 항목을 골라 주세요.');
      ok.disabled = true;
      await flush(); // 아직 보내지 못한 내역이 지운 항목으로 남지 않게 먼저 보냅니다
      if (waiting()) throw new Error('아직 저장하지 못한 내역이 있습니다. 인터넷 연결을 확인하고 다시 해 주세요.');
      await saveSet({ cats: S.set.cats.filter((x) => x.id !== c.id).map((x) => (used && x.id === pick.value ? { ...x, words: [...new Set([...x.words, ...c.words, c.name])], from: [...new Set([...x.from, c.name, ...c.from])] } : x)) }, used ? { [c.id]: pick.value } : undefined);
      d.close(); toast(used ? `‘${c.name}’을(를) 지우고 내역을 ‘${cat(pick.value).name}’(으)로 옮겼습니다.` : `‘${c.name}’을(를) 지웠습니다.`);
    } catch (x) { error.textContent = x.message; error.hidden = false; ok.disabled = false; }
  }, { class: 'btn main' });
  const d = dialog(`‘${c.name}’ 삭제`, el('div', { class: 'fields' }, used ? [el('p', {}, sum ? `이 항목에는 모두 ${won(sum)}이 적혀 있습니다. 내역은 지우지 않고 고른 항목으로 옮깁니다. 합계와 남은 현금은 그대로입니다.` : '이 항목을 쓰는 내역이나 정기 내역이 있습니다. 고른 항목으로 옮깁니다.'), el('label', { class: 'field' }, el('span', {}, '옮길 항목'), pick)] : el('p', {}, '이 항목으로 적은 내역이 없습니다. 지울까요?'), el('p', { class: 'dim' }, '지난 내역은 두고 적기 화면에서만 빼려면 고치기의 ‘숨기기’를 쓰세요.'), error, el('div', { class: 'actions' }, button('취소', () => d.close(), { class: 'btn' }), ok)));
}
async function moveCat(c, by) {
  const l = [...S.set.cats], same = l.filter((x) => x.kind === c.kind), to = same[same.indexOf(c) + by];
  if (!to) return;
  const i = l.indexOf(c), j = l.indexOf(to); [l[i], l[j]] = [l[j], l[i]];
  try { await saveSet({ cats: l }); } catch (x) { toast(x.message); }
}
function catCard() {
  const k = tab.kind, l = S.set.cats.filter((c) => c.kind === k), box = el('section', { class: 'card cats' }, el('h2', {}, '항목'),
    el('div', { class: 'head' }, el('div', { class: 'seg', role: 'group', 'aria-label': '항목 종류' }, Object.entries(KIND_NAME).map(([x, n]) => button(`${n} 항목`, () => { tab.kind = x; box.replaceWith(catCard()); }, { 'aria-pressed': String(x === k) }))), button('항목 추가', () => editCat(null, k), { class: 'btn small add' })),
    el('ul', { class: 'items' }, l.map((c, i) => el('li', {}, el('span', { class: `what${c.off ? ' off' : ''}` }, el('b', {}, c.name, c.off ? ' (숨김)' : ''), el('small', {}, `${c.group}${c.words.length ? ` · ${c.words.slice(0, 4).join(', ')}` : ''}`)),
      el('span', { class: 'tools-in' }, button('↑', () => moveCat(c, -1), { class: 'btn small', 'aria-label': `${c.name} 위로`, disabled: i === 0 }), button('↓', () => moveCat(c, 1), { class: 'btn small', 'aria-label': `${c.name} 아래로`, disabled: i === l.length - 1 }), button('고치기', () => editCat(c), { class: 'btn small', 'aria-label': `${c.name} 고치기` }), button('삭제', () => removeCat(c), { class: 'btn small', 'aria-label': `${c.name} 삭제` })))))
  );
  return box;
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
// 모임에 보여 주기: 고른 것만 모임 서버로 보냅니다
const SHOW = [['sum', '한 해의 수입, 지출, 저축 합계', '고르지 않은 항목의 금액도 합계에는 들어갑니다'], ['months', '달마다 수입, 지출, 저축', '고르지 않은 항목의 금액도 합계에는 들어갑니다'], ['cash', '남은 현금', ''], ['total', '우리 집 자산 합계', ''], ['list', '아래에서 고른 항목의 내역', '날짜, 내용, 금액이 한 건씩 보입니다. 고르지 않으면 항목마다 합계만 보입니다']];
const OWE = [['borrow', '빌린 돈'], ['lend', '빌려준 돈'], ['keep', '맡겨둔 돈']];
const owes = (share, k) => share.show.includes(k) || share.show.includes('debts'); // 예전에는 셋을 하나로 골랐습니다
// 고른 가짓수. 셋을 하나로 고른 예전 것은 세 가지로 셉니다
const shareCount = (x) => x.show.filter((k) => k !== 'debts' && !OWE.some(([o]) => o === k)).length + OWE.filter(([k]) => owes(x, k)).length + x.cats.length + x.who.length;
function shareForm() {
  if (S.version < 2) { toast('구글 서버 코드를 새 버전으로 배포한 뒤 쓸 수 있습니다.'); return; }
  const s = S.set, old = s.share, whos = [...new Set(s.accts.map((a) => a.who))].filter(Boolean), error = el('p', { class: 'error', role: 'alert', hidden: true });
  const show = SHOW.map(([k, n, note]) => [k, tick(n, note, old.show.includes(k))]), who = whos.map((w) => [w, tick(`${w}의 저축·예금·주식 표`, '', old.who.includes(w))]), cats = s.cats.filter((c) => !c.off || old.cats.includes(c.id)).map((c) => [c, tick(c.name, '', old.cats.includes(c.id))]);
  const on = (l) => l.filter((x) => x[1][0].checked).map((x) => x[0]);
  // 빌린 돈, 빌려준 돈, 맡겨둔 돈: 종류마다 고르고, 그 안에서 한 건씩 뺄 수 있습니다
  const owe = OWE.map(([k, n]) => {
    const all = tick(n, '', owes(old, k)), each = s.debts.filter((x) => x.kind === k).map((x) => [x, tick(x.name, '', !(old.hide || []).includes(x.id))]), box = el('div', { class: 'ticks', role: 'group', 'aria-label': `${n}에서 보일 것` }, each.map((x) => x[1][1]));
    const fit = () => { box.hidden = !all[0].checked || !each.length; };
    all[0].addEventListener('change', () => { if (all[0].checked && each.every((x) => !x[1][0].checked)) each.forEach((x) => { x[1][0].checked = true; }); fit(); });
    fit();
    return { k, on: () => all[0].checked && (!each.length || each.some((x) => x[1][0].checked)), hide: () => each.filter((x) => !x[1][0].checked).map((x) => x[0].id), node: el('div', { class: 'owe' }, all[1], box) };
  });
  const group = (k, n) => { const l = cats.filter(([c]) => c.kind === k); return el('fieldset', {}, el('legend', {}, `${n} 항목`), button('모두 고르기 / 풀기', () => { const all = l.every((x) => x[1][0].checked); l.forEach((x) => { x[1][0].checked = !all; }); }, { class: 'text' }), el('div', { class: 'ticks' }, l.map((x) => x[1][1]))); };
  const ok = button('저장', async () => {
    const owed = owe.filter((x) => x.on()).map((x) => x.k), hide = owe.flatMap((x) => x.hide()), v = { show: [...on(show), ...owed], who: on(who), cats: on(cats).map((c) => c.id), hide };
    if (S.version < 6) { // 예전 서버는 셋을 한꺼번에만 보여 줄 수 있습니다
      if (owed.length && (owed.length < 3 || hide.length)) { error.textContent = '빌린 돈, 빌려준 돈, 맡겨둔 돈을 나누어 보이려면 가계부의 구글 서버 코드를 새 버전으로 배포해 주세요.'; error.hidden = false; return; }
      v.show = [...on(show), ...(owed.length ? ['debts'] : [])];
    }
    error.hidden = true;
    if (v.show.includes('list') && !v.cats.length) { error.textContent = '내역을 보이려면 항목을 하나 넘게 골라 주세요.'; error.hidden = false; return; }
    ok.disabled = true;
    try { await saveSet({ share: v }); d.close(); toast('저장했습니다. 영앤부에는 길어도 3분 안에 바뀝니다.'); } catch (x) { error.textContent = x.message; error.hidden = false; ok.disabled = false; }
  }, { class: 'btn main' });
  const code = async (renew) => { try { const { key } = await ask('shareCode', { renew }); await navigator.clipboard.writeText(`${SERVER}|${key}`); toast('연결 코드를 복사했습니다. 모임 관리의 영앤부 > 가계부에 붙여 넣으세요.'); } catch (x) { toast(x.status ? x.message : `복사하지 못했습니다. ${x.message}`); } };
  const d = dialog('모임에 보여 주기', el('div', { class: 'share' }, el('p', { class: 'dim' }, '고른 것만 영앤부 회원에게 보입니다. 고르지 않은 것은 모임 서버로 보내지 않습니다. 회원은 고칠 수 없습니다.'),
    el('fieldset', {}, el('legend', {}, '합계와 자산'), show.map((x) => x[1][1]), who.map((x) => x[1][1])), el('fieldset', {}, el('legend', {}, '빌린 돈, 빌려준 돈, 맡겨둔 돈'), el('p', { class: 'dim' }, '고른 것의 이름과 남은 금액이 보입니다. 고른 종류에 나중에 더한 것도 보입니다.'), owe.map((x) => x.node)), Object.entries(KIND_NAME).map(([k, n]) => group(k, n)), error, el('div', { class: 'actions' }, ok),
    el('div', { class: 'code' }, el('p', { class: 'dim' }, '처음 한 번은 연결 코드를 복사해 모임 관리 화면의 영앤부 > 가계부에 붙여 넣습니다. 코드는 다른 사람에게 보내지 마세요.'), button('연결 코드 복사', () => code(false), { class: 'btn small' }), button('코드 새로 만들기', () => { if (confirm('예전 코드로 연결한 모임은 끊깁니다. 새로 만들까요?')) code(true); }, { class: 'btn small' }))));
  d.classList.add('big');
}
const give = (name, parts, type) => { const url = URL.createObjectURL(new Blob(parts, { type })); el('a', { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
// 전체 백업: 내역과 계좌, 연금, 항목까지 한 파일에. 자료 올리기에서 되돌릴 수 있습니다
async function backup() { const tx = await everything(); give(`가계부 백업 ${today()}.json`, [JSON.stringify({ app: 'gagyebu', version: 1, at: Date.now(), set: S.set, tx, books: [...S.books.values()], lines: [...S.lines.values()] })], 'application/json'); return tx; }
// 새로 시작하기: 백업을 받은 뒤에만 지울 수 있습니다
function fresh() {
  const y = today() >= `${today().slice(0, 4)}-07-01` ? +today().slice(0, 4) + 1 : +today().slice(0, 4), start = el('input', { type: 'month', value: `${y}-01`, placeholder: '2027-01', required: true }), money = moneyInput({ placeholder: '0' }), info = el('p', { class: 'dim', role: 'status' }, '먼저 백업을 받아야 지울 수 있습니다.');
  const keep = { accts: tick('저축·예금·주식 표의 금액', '고르지 않으면 줄은 두고 금액만 비웁니다', false), rules: tick('정기 내역과 연금', '', false), debts: tick('빌린 돈, 빌려준 돈, 맡겨둔 돈', '', false), books: tick('여행과 부동산 기록', '고르지 않으면 적은 경비와 지출까지 모두 지웁니다', true) };
  let tx = null, accts = [];
  const save = button('1. 백업 받기', async () => {
    save.disabled = true;
    try { tx = await backup(); accts = S.set.accts.map((a) => ({ ...a, base: a.base + later(a), seen: 0 })); info.textContent = `내역 ${tx.length}건을 백업했습니다. 내려받은 파일을 확인한 뒤 지우세요. 지금 남은 현금은 ${won(cash())}입니다.`; go.disabled = false; } catch (e) { toast(e.message); }
    save.disabled = false;
  }, { class: 'btn' });
  const go = button('2. 지우고 새로 시작', async () => {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(start.value)) { toast('시작하는 달을 2027-01처럼 적어 주세요.'); return; }
    if (!confirm(`백업한 내역 ${tx.length}건을 가계부에서 모두 지우고 ${start.value.replace('-', '년 ')}월 1일부터 새로 시작합니다.\n지운 자료는 백업 파일로만 되돌릴 수 있습니다. 백업 파일을 확인했나요?`)) return;
    go.disabled = save.disabled = true; go.textContent = '지우는 중';
    try {
      const v = { open: { amount: money.amount(), day: `${start.value}-01` }, accts: keep.accts[0].checked ? accts : accts.map((a) => ({ ...a, base: 0, gain: 0, day: '' })), loose: 0, docs: [] };
      for (const k of ['rules', 'debts']) if (!keep[k][0].checked) v[k] = [];
      await startOver(tx.map((t) => t[ID]).filter((id) => !id.startsWith('b-')), v);
      if (!keep.books[0].checked && S.books.size) change([...S.books.keys()].map((x) => ({ x })));
      d.close(); location.hash = 'add'; toast('새로 시작할 준비가 끝났습니다.');
    } catch (e) { toast(`끝내지 못했습니다. 다시 눌러 주세요. ${e.message}`); go.disabled = save.disabled = false; go.textContent = '2. 지우고 새로 시작'; }
  }, { class: 'btn main', disabled: true });
  const d = dialog('새로 시작하기', el('div', { class: 'fields' }, el('label', { class: 'field half' }, el('span', {}, '시작하는 달'), start), el('label', { class: 'field half' }, el('span', {}, '이월 금액(시작할 때 현금)'), money), el('p', { class: 'dim' }, '내역을 모두 지웁니다. 항목과 찾을 말, 가족 이름은 남습니다. 아래에서 고른 것도 남깁니다.'), Object.values(keep).map((x) => x[1]), info, el('div', { class: 'actions' }, save, go)));
}
// 엑셀에서 바로 열리는 CSV로 모든 해의 내역을 내려받습니다
async function download(e) {
  const b = e.target; b.disabled = true;
  try {
    const safe = (v) => `"${String(v).replace(/^[=+@-](?!\d+$)/, "'$&").replace(/"/g, '""')}"`, rows = (await everything()).map((x) => [x[DAY], KIND_NAME[x[KIND]], cat(x[CAT]).name, x[WHO], x[MEMO], x[AMT], S.set.accts.find((a) => a.id === x[ACCT])?.name || '']);
    give(`가계부 ${today()}.csv`, ['\ufeff', [['날짜', '종류', '항목', '누구', '내용', '금액', '계좌'], ...rows].map((r) => r.map(safe).join(',')).join('\r\n')], 'text/csv');
  } catch (x) { toast(x.message); }
  b.disabled = false;
}
export function more(view) {
  const s = S.set, item = (title, note, label, fn) => el('li', {}, el('span', { class: 'what' }, el('b', {}, title), el('small', {}, note)), button(label, fn, { class: 'btn small' })), install = window.appInstall?.('btn small');
  view.replaceChildren(el('div', { class: 'narrow' }, el('h1', {}, '설정'), catCard(),
    el('section', { class: 'card' }, el('ul', { class: 'items' },
      item('자료 올리기', '예전 가계부 시트(xlsx), 카드·은행 내역(xlsx, csv), 백업 파일(json)', '파일 고르기', chooseFile),
      item('자료 내려받기', '모든 해의 내역을 엑셀에서 열 수 있는 파일로 저장합니다', '내려받기', download),
      item('전체 백업', '내역, 계좌, 연금, 항목을 한 파일로 저장합니다. 자료 올리기에서 되돌립니다', '백업', (e) => { const b = e.target; b.disabled = true; backup().catch((x) => toast(x.message)).finally(() => { b.disabled = false; }); }),
      item('새로 시작하기', '백업을 받고 기존 자료를 모두 지운 뒤 새해부터 시작합니다', '시작', fresh),
      s && S.version >= 5 && item('적기 화면의 여행 경비 입력창', s.hideTrip ? '숨겨 두었습니다. 여행 화면에서는 그대로 적을 수 있습니다' : '진행 중인 여행이 있을 때 입력창 위에 보입니다', s.hideTrip ? '보이기' : '숨기기', () => showBox(!!s.hideTrip)),
      item('이월 금액', s.open.day ? `${s.open.day.slice(0, 7).replace('-', '년 ')}월부터 ${won(s.open.amount)}으로 시작` : `${won(s.open.amount)}으로 시작`, '고치기', () => formDialog('이월 금액', [{ key: 'amount', label: '처음에 있던 현금', type: 'money' }, { key: 'day', label: '언제부터', type: 'month', hint: '이 달부터의 내역으로 남은 현금을 셉니다. 비우면 모두 셉니다' }], { amount: s.open.amount, day: s.open.day.slice(0, 7) }, async (d) => { if (d.day && !/^\d{4}-\d{2}$/.test(d.day)) throw new Error('달은 2026-01처럼 적어 주세요.'); await saveSet({ open: { amount: d.amount, day: d.day ? `${d.day}-01` : '' } }); toast('저장했습니다.'); })),
      item('가족 이름', s.people.join(', '), '고치기', () => formDialog('가족 이름', [{ key: 'people', label: '쉼표로 나눠 적으세요', type: 'text', need: true, hint: '이미 적은 내역의 이름은 바뀌지 않습니다' }], { people: s.people.join(', ') }, async (d) => { await saveSet({ people: d.people.split(',').map((x) => x.trim()) }); toast('저장했습니다.'); })),
      item('주식투자전략 연결', S.linked ? '연결되어 있습니다' : '보유 주식의 원금과 수익을 자산 표에 불러옵니다', S.linked ? '끊기' : '연결', link),
      item('모임에 보여 주기', s.share && shareCount(s.share) ? `${shareCount(s.share)}가지를 골랐습니다. 고른 것만 영앤부 회원에게 보입니다` : '영앤부의 가계부 탭에 보일 것을 고릅니다. 지금은 아무것도 보이지 않습니다', '고르기', shareForm),
      install && el('li', {}, el('span', { class: 'what' }, el('b', {}, '앱 설치'), el('small', {}, '홈 화면의 아이콘으로 바로 엽니다')), install),
      item('로그인한 기기', '잃어버린 휴대폰의 로그인을 끊을 수 있습니다', '보기', showDevices),
      item('로그아웃', '이 기기에 저장한 내역도 함께 지웁니다', '로그아웃', logout))),
    el('p', { class: 'links' }, el('a', { href: '../seven-eleven/' }, '세븐일레븐 플랜'), el('a', { href: '../stock/' }, '주식투자전략'))));
}
