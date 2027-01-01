// 화면이 함께 쓰는 기능
import { SERVER } from './config.js?v=3';
AbortSignal.timeout ??= (ms) => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
export const $ = (sel, root = document) => root.querySelector(sel);
if (window.top !== window) { document.documentElement.replaceChildren(); throw new Error('허용되지 않는 화면입니다.'); }

// 글자는 항상 텍스트로만 넣습니다.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k === 'value') node.value = v;
    else if (k === 'style') Object.entries(v).forEach(([p, x]) => node.style.setProperty(p, x));
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat(Infinity).filter((c) => c != null && c !== false && c !== ''));
  if (tag === 'select' && props.value != null) node.value = props.value;
  return node;
}
export const button = (label, onclick, props = {}) => el('button', { type: 'button', onclick, ...props }, label);

// ---------- 기기에 두는 것 ----------
const KEY = 'gagyebu-admin';
const box = (s) => ({ get: (k) => { try { return s().getItem(k); } catch { return null; } }, set: (k, v) => { try { if (v == null) s().removeItem(k); else s().setItem(k, v); return true; } catch { return false; } } });
export const local = box(() => localStorage), tab = box(() => sessionStorage);
export const session = {
  get: () => tab.get(KEY) || local.get(KEY) || '',
  kept: () => !tab.get(KEY) && !!local.get(KEY),
  set: (v, keep) => { tab.set(KEY, v && !keep ? v : null); local.set(KEY, v && keep ? v : null); },
  ended: () => {},
};
function device() {
  const ua = navigator.userAgent;
  return `${/Windows/.test(ua) ? 'Windows PC' : /Android/.test(ua) ? '안드로이드' : /iPhone/.test(ua) ? '아이폰' : /iPad|Macintosh/.test(ua) ? (navigator.maxTouchPoints > 1 ? '아이패드' : '맥') : '기타 기기'} ${/Edg\//.test(ua) ? 'Edge' : /Whale\//.test(ua) ? '웨일' : /SamsungBrowser/.test(ua) ? '삼성 인터넷' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '브라우저'}`;
}
// 읽기와 put은 여러 번 보내도 결과가 같아 끊기면 다시 보냅니다.
const AGAIN = new Set(['state', 'year', 'stock', 'devices', 'put', 'books', 'receipt', 'receipt/add', 'receipt/del']);
export async function ask(action, body = {}) {
  if (!SERVER) throw new Error('아직 서버 주소가 없습니다. 설치 안내에 따라 config.js에 주소를 넣어 주세요.');
  for (let left = AGAIN.has(action) ? 1 : 0; ; left--) {
    let data;
    try {
      data = await (await fetch(SERVER, { method: 'POST', body: JSON.stringify({ action, admin: session.get(), body: action === 'login' ? { ...body, device: device() } : body }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45000) })).json();
    } catch {
      if (left > 0 && navigator.onLine !== false) { await new Promise((r) => setTimeout(r, 900)); continue; }
      throw Object.assign(new Error('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.'), { status: 0 });
    }
    if (data.error) { if (data.status === 401 && action !== 'login') session.ended(); throw Object.assign(new Error(data.error), { status: data.status }); }
    return data;
  }
}

// ---------- 안내와 창 ----------
let timer;
export function toast(message, label, action) {
  $('.toast')?.remove();
  const t = el('div', { class: 'toast', role: 'status' }, el('span', {}, message), label && button(label, () => { t.remove(); action(); }));
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(t);
  clearTimeout(timer);
  timer = setTimeout(() => t.remove(), label ? 7000 : 4000);
}
export function dialog(title, ...content) {
  const d = el('dialog', { class: 'dialog', 'aria-label': title }, el('div', { class: 'head' }, el('h2', {}, title), button('닫기', () => d.dispatchEvent(new Event('cancel', { cancelable: true })) && d.close(), { class: 'text' })), ...content);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}
// 입력 창. fields: { key, label, type: text|money|date|month|number|long|pick|tick, options: [[값, 이름]], need, hint }
export function formDialog(title, fields, value, onsave, extra) {
  const error = el('p', { class: 'error', role: 'alert', hidden: true }), ok = el('button', { class: 'btn main' }, '저장');
  let dirty = false;
  const box = {};
  const nodes = fields.map((f) => {
    const v = value[f.key], first = f.need && f.type === 'pick' ? f.options[0]?.[0] : '';
    const input = f.type === 'tick' ? el('input', { type: 'checkbox' }) : f.type === 'long' ? el('textarea', { rows: 4, maxlength: 6000 }) : f.type === 'pick' ? el('select', {}, !f.need && el('option', { value: '' }, '고르지 않음'), f.options.map(([k, n]) => el('option', { value: k }, n)))
      : f.type === 'money' ? moneyInput() : el('input', { type: ['date', 'month'].includes(f.type) ? f.type : 'text', inputmode: f.type === 'number' ? 'decimal' : null, maxlength: 200, autocomplete: 'off', placeholder: f.type === 'month' ? '2030-03' : null });
    input.name = f.key;
    if (f.type === 'tick') { input.checked = !!v; box[f.key] = input; return el('label', { class: 'tick' }, input, el('span', {}, f.label, f.hint && el('small', {}, f.hint))); }
    if (f.type === 'money') input.put(v); else input.value = v ?? first ?? '';
    input.required = !!f.need;
    box[f.key] = input;
    return el('label', { class: `field${f.half ? ' half' : ''}` }, el('span', {}, f.label), input, f.hint && el('small', {}, f.hint));
  });
  const form = el('form', { class: 'fields', oninput: () => { dirty = true; }, onsubmit: async (e) => {
    e.preventDefault();
    error.hidden = true; ok.disabled = true;
    const out = {};
    for (const f of fields) out[f.key] = f.type === 'tick' ? (box[f.key].checked ? 1 : 0) : f.type === 'money' ? box[f.key].amount() : f.type === 'number' ? parseFloat(box[f.key].value.replace(/,/g, '')) || 0 : box[f.key].value.trim();
    try { await onsave(out); d.close(); } catch (err) { error.textContent = err.message; error.hidden = false; }
    ok.disabled = false;
  } }, nodes, error, el('div', { class: 'actions' }, extra, ok));
  const d = dialog(title, form);
  d.addEventListener('cancel', (e) => { if (dirty && !confirm('저장하지 않은 내용이 사라집니다. 닫을까요?')) e.preventDefault(); });
  return d;
}
// 금액 칸: 쉼표를 저절로 넣습니다. 빼는 금액은 앞에 -를 붙입니다.
export function moneyInput(props = {}) {
  const i = el('input', { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 18, ...props });
  const digits = (s) => s.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 12);
  const paint = () => { const d = digits(i.value), minus = /^\s*-/.test(i.value), tail = i.value.length - (i.selectionEnd ?? i.value.length); i.value = `${minus ? '-' : ''}${d ? (+d).toLocaleString('ko-KR') : ''}`; if (document.activeElement === i) { const at = Math.max(0, i.value.length - tail); i.setSelectionRange(at, at); } };
  i.addEventListener('input', paint);
  i.amount = () => (+digits(i.value) || 0) * (/^\s*-/.test(i.value) ? -1 : 1);
  i.put = (n) => { i.value = n == null || n === '' ? '' : (+n).toLocaleString('ko-KR'); };
  return i;
}

// ---------- 글자 ----------
export const num = (n) => (Math.round(n) || 0).toLocaleString('ko-KR');
export const won = (n) => `${num(n)}원`;
export const short = (n) => { const a = Math.abs(n), s = n < 0 ? '-' : ''; return a >= 99995000 ? `${s}${+(a / 1e8).toFixed(a >= 1e10 ? 0 : 2)}억` : a >= 1e4 ? `${s}${Math.round(a / 1e4).toLocaleString('ko-KR')}만` : `${s}${num(a)}`; };
const p2 = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const today = () => iso(new Date());
export const shift = (ym, n) => { const [y, m] = ym.split('-').map(Number), d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}`; };
export const dayName = (s) => { const [y, m, d] = s.split('-').map(Number), t = new Date(y, m - 1, d); return `${m}월 ${d}일 ${'일월화수목금토'[t.getDay()]}요일`; };
export const newId = (p = 'a') => p + [...crypto.getRandomValues(new Uint8Array(9))].map((b) => b.toString(36).padStart(2, '0')).join('');
