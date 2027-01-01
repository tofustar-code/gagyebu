// 영수증 사진: 기기에서 줄여 내 구글 드라이브의 비공개 폴더에 둡니다. 사진은 기기에 남기지 않습니다
import { ask, button, dialog, el, newId, toast } from './common.js?v=3';
import { S, flush, setReceipts, waiting } from './store.js?v=3';
const seen = new Map(); // 이 창에서 이미 받은 사진
export const receiptsOf = (line) => S.receipts.filter((r) => r[1] === line).map((r) => r[0]);
const MAX = 860000;
// 글자를 읽을 수 있는 크기로 줄입니다. 그래도 크면 한 단계씩 더 줄입니다
async function shrink(file) {
  let pic; try { pic = await createImageBitmap(file); } catch { throw new Error(`${file.name || '사진'}을 열 수 없습니다. 사진 파일(JPG, PNG)을 골라 주세요.`); }
  const c = document.createElement('canvas'), x = c.getContext('2d');
  for (const [side, q] of [[1700, .72], [1500, .62], [1200, .55], [900, .5]]) {
    const k = Math.min(1, side / Math.max(pic.width, pic.height));
    c.width = Math.max(1, Math.round(pic.width * k)); c.height = Math.max(1, Math.round(pic.height * k));
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(pic, 0, 0, c.width, c.height);
    const d = c.toDataURL('image/jpeg', q); if (d.length <= MAX) { pic.close?.(); return d; }
  }
  throw new Error('사진이 너무 큽니다.');
}
export async function upload(line, files) {
  if (!files.length) return 0;
  await flush(); // 지출이 서버에 있어야 사진을 붙일 수 있습니다
  if (waiting()) throw new Error('인터넷에 연결된 뒤 사진을 붙여 주세요. 지출은 기기에 저장해 두었습니다.');
  let n = 0;
  for (const f of files) { const id = newId('p'), data = await shrink(f), r = await ask('receipt/add', { id, line, data }); seen.set(id, data); setReceipts(r.receipts); n++; }
  return n;
}
async function load(id) { if (!seen.has(id)) seen.set(id, (await ask('receipt', { id })).data); return seen.get(id); }
function view(ids, at, name) {
  const img = el('img', { alt: `${name} 영수증` }), info = el('p', { class: 'dim', role: 'status' }), save = el('a', { class: 'btn small', download: `${name} 영수증.jpg` }, '내려받기');
  const show = async (n) => { at = (n + ids.length) % ids.length; const me = at; img.removeAttribute('src'); save.hidden = true; info.textContent = '불러오는 중'; try { const d = await load(ids[at]); if (me !== at) return; img.src = save.href = d; save.hidden = false; info.textContent = ids.length > 1 ? `${at + 1} / ${ids.length}` : ''; } catch (e) { info.textContent = e.message; } };
  const d = dialog(name, el('div', { class: 'receipt-big' }, img), el('div', { class: 'actions' }, info, save, ids.length > 1 && [button('이전', () => show(at - 1), { class: 'btn small' }), button('다음', () => show(at + 1), { class: 'btn small' })]));
  d.classList.add('big'); show(at);
}
export const openReceipts = (line, name) => view(receiptsOf(line), 0, name || '지출');
export const picker = (props = {}) => el('input', { type: 'file', accept: 'image/*', multiple: true, ...props });
// 지출 고치기 창에 넣는 칸
export function receiptBox(line, name) {
  const list = el('ul', { class: 'receipts' }), info = el('p', { class: 'dim', role: 'status' }), input = picker({ hidden: true, onchange: async () => {
    const files = [...input.files]; input.value = ''; add.disabled = true; info.textContent = '사진을 저장하는 중';
    try { await upload(line, files); info.textContent = ''; } catch (e) { info.textContent = e.message; }
    add.disabled = false; paint();
  } }), add = button('사진 붙이기', () => input.click(), { class: 'btn small' });
  function paint() {
    const ids = receiptsOf(line);
    list.replaceChildren(...ids.map((id, i) => { const img = el('img', { alt: '' }); load(id).then((d) => { img.src = d; }).catch(() => { img.alt = '받지 못함'; });
      return el('li', {}, button(img, () => view(ids, i, name || '지출'), { 'aria-label': `영수증 ${i + 1} 크게 보기` }), button('지우기', async (e) => { if (!confirm('이 영수증 사진을 지울까요? 구글 드라이브 휴지통에서 30일 동안 되살릴 수 있습니다.')) return; e.target.disabled = true; try { setReceipts((await ask('receipt/del', { id })).receipts); } catch (x) { toast(x.message); } paint(); }, { class: 'text' })); }));
    add.hidden = ids.length >= 10;
  }
  paint();
  return el('div', { class: 'field' }, el('span', {}, '영수증 사진'), list, el('div', { class: 'head' }, add, info), input);
}
