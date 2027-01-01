// 자료: 서버에서 받은 것과 아직 보내지 못한 것을 합쳐 들고 있습니다.
import { ask, local, session, toast, today } from './common.js?v=3';
export const S = { set: null, sums: {}, saved: {}, tx: new Map(), years: new Set(), stock: null, linked: false, version: 0, books: new Map(), lines: new Map(), receipts: [] }; // receipts: [사진 번호, 지출 번호], books: 여행과 부동산 묶음, lines: 묶음에 적은 지출
export const [ID, DAY, KIND, CAT, WHO, MEMO, AMT, ACCT, AT] = [0, 1, 2, 3, 4, 5, 6, 7, 8];
export const KIND_NAME = { out: '지출', in: '수입', save: '저축·투자' };
const CACHE = 'gagyebu-state', WAIT = 'gagyebu-wait';
let raw = null, changed = () => {}, syncing = null, sent = 0;
let wait = [];
try { wait = JSON.parse(local.get(WAIT)) || []; } catch { /* 처음 */ }
export const onchange = (fn) => { changed = fn; };
export const waiting = () => wait.length;
let book = null, index = new Map(); // 항목은 셈할 때마다 찾으므로 표로 만들어 둡니다
export const cat = (id) => { if (book !== S.set.cats) { book = S.set.cats; index = new Map(book.map((c) => [c.id, c])); } return index.get(id) || { id, name: '지운 항목', kind: 'out', group: '기타', words: [], from: [], budget: 0 }; };
export const cats = (kind) => S.set.cats.filter((c) => c.kind === kind && !c.off);

// saved: 시작하는 달부터 계좌마다 적은 저축. 계좌를 고르지 않았거나 지운 계좌면 ''에 모읍니다(서버의 savedOf와 같음)
function bump(t, sign) {
  lined = {};
  const m = t[DAY].slice(0, 7), b = (S.sums[m] ||= {});
  b[t[CAT]] = (b[t[CAT]] || 0) + sign * t[AMT];
  if (cat(t[CAT]).kind === 'save' && m >= S.set.open.day.slice(0, 7)) { const k = S.set.accts.some((a) => a.id === t[ACCT]) ? t[ACCT] : ''; S.saved[k] = (S.saved[k] || 0) + sign * t[AMT]; }
}
const fit = (t) => { const k = cat(t[CAT]).kind; if (t[KIND] !== k) { t = [...t]; t[KIND] = k; } return t; }; // 항목의 종류를 바꿨으면 예전 내역도 따라갑니다
function lay(t) { const old = S.tx.get(t[ID]); if (old) bump(old, -1); t = [...t]; t[KIND] = cat(t[CAT]).kind; S.tx.set(t[ID], t); bump(t, 1); }
function lift(id) { const old = S.tx.get(id); if (old) { bump(old, -1); S.tx.delete(id); } }
export function take(s) {
  raw = s; lined = {};
  S.set = s.set; S.sums = structuredClone(s.sums); S.saved = { ...s.saved }; S.version = s.version || 0; S.stock = s.stock; S.linked = s.linked;
  S.tx = new Map(s.tx.map((t) => [t[ID], fit(t)])); S.years = new Set([s.from, s.from + 1]);
  S.books = new Map((s.books || []).map((b) => [b.id, b])); S.lines = new Map((s.lines || []).map((l) => [l.id, l])); S.receipts = s.receipts || [];
  for (const w of wait) if (w.d) lift(w.d); else if (w.t) lay(w.t);
  const hit = new Set(); wait.forEach((w) => apply(w, hit)); hit.forEach(post);
}
export function keepCopy() { if (session.kept() && raw) local.set(CACHE, JSON.stringify(raw)); }
export function cached() { try { const c = session.kept() ? JSON.parse(local.get(CACHE)) : null; return c?.version >= 2 ? c : null; } catch { return null; } }
// 받는 사이에 다른 내역을 저장했으면 그 내역이 빠진 자료일 수 있어 다시 받습니다
export async function getState() { for (let i = 0; ; i++) { const n = sent, s = await ask('state'); if (n === sent || i > 2) return s; } }
export function forget(all) { S.set = null; raw = null; lined = {}; S.tx = new Map(); S.books = new Map(); S.lines = new Map(); S.receipts = []; local.set(CACHE, null); if (all) { wait = []; local.set(WAIT, null); } }
export async function reload() { await flush(); take(await getState()); keepCopy(); changed(); }
export async function needYear(y) {
  if (S.years.has(y) || !Object.keys(S.sums).some((m) => m.startsWith(`${y}-`))) return;
  const got = await ask('year', { year: y });
  S.years.add(y); lined = {};
  const later = new Set(wait.map(key));
  for (const t of got.tx) if (!later.has(t[ID]) && !t[ID].startsWith('b-')) S.tx.set(t[ID], fit(t)); // 합계에는 이미 들어 있습니다
}

// ---------- 저장 ----------
// 화면에는 바로 반영하고 뒤에서 보냅니다. 연결이 끊기면 기기에 두었다가 이어지면 보냅니다.
const key = (w) => w.d || w.t?.[ID] || w.x || w.m?.id || w.k || w.i.id;
const kindOf = (w) => (w.d ? 'd' : w.t ? 't' : 'b');
function queue(ops) { const ids = new Set(ops.map(key)); wait = [...wait.filter((w) => !ids.has(key(w))), ...ops]; local.set(WAIT, wait.length ? JSON.stringify(wait) : null); }
export function put(list) { list.forEach(lay); queue(list.map((t) => ({ t }))); changed(); flush(); }
export function del(ids) { ids.forEach(lift); queue(ids.map((d) => ({ d }))); changed(); flush(); }
const obj = (t) => ({ id: t[ID], day: t[DAY], cat: t[CAT], who: t[WHO], memo: t[MEMO], amount: t[AMT], acct: t[ACCT], at: t[AT] });
export function flush() { return (syncing ||= send().finally(() => { syncing = null; changed('sync'); })); }
async function send() {
  let most = 300; // 서버가 받지 않은 묶음은 반씩 나눠, 잘못된 내역 하나만 빼고 나머지는 저장합니다
  while (wait.length && session.get()) {
    changed('sync');
    const kind = kindOf(wait[0]), part = [];
    for (const w of wait) { if (kindOf(w) !== kind || part.length >= most) break; part.push(w); }
    try { if (kind === 'd') await ask('del', { ids: part.map((w) => w.d) }); else if (kind === 'b') await ask('books', { ops: part }); else await ask('put', { list: part.map((w) => obj(w.t)) }); }
    catch (e) {
      if (e.status === 400 && part.length > 1) { most = Math.ceil(part.length / 2); continue; }
      if (e.status === 400) { drop(part); toast(`저장하지 못했습니다. ${e.message}`); getState().then((s) => { take(s); changed(); }).catch(() => {}); continue; }
      return; // 연결 문제나 다시 로그인: 기기에 두고 다음에 보냅니다
    }
    sent++; most = Math.min(300, most * 2);
    drop(part);
    if (!wait.length && raw) { raw = { ...raw, set: S.set, sums: S.sums, saved: S.saved, tx: [...S.tx.values()].filter((t) => +t[DAY].slice(0, 4) >= raw.from || t[ID].startsWith('b-')), books: [...S.books.values()], lines: [...S.lines.values()] }; raw = structuredClone(raw); keepCopy(); }
  }
}
function drop(part) { const gone = new Set(part); wait = wait.filter((w) => !gone.has(w)); local.set(WAIT, wait.length ? JSON.stringify(wait) : null); }
addEventListener('online', () => flush());
setInterval(() => { if (wait.length && navigator.onLine !== false) flush(); }, 30000);

// ---------- 여행과 부동산 ----------
// 묶음에 지출을 적으면 합계를 가계부 내역 한 건(b-묶음번호)으로 넣습니다. 서버도 같은 방법으로 세므로 내역은 따로 보내지 않습니다.
export const books = (type) => [...S.books.values()].filter((b) => b.type === type);
export const linesOf = (id) => [...S.lines.values()].filter((l) => l.book === id).sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.at - b.at));
export const sumOf = (list, all) => list.reduce((n, l) => n + (!l.due && (all || !l.off) ? l.amount : 0), 0); // 앞으로 낼 돈(due)은 낸 뒤에 셉니다
export function setReceipts(list) { S.receipts = list; if (raw) raw.receipts = list; keepCopy(); changed(); }
export const bookOf = (txId) => S.books.get(/^b-([A-Za-z0-9]+)/.exec(txId)?.[1]);
function apply(w, hit) {
  if (w.m) { S.books.set(w.m.id, w.m); hit.add(w.m.id); }
  else if (w.i) { const o = S.lines.get(w.i.id); if (o) hit.add(o.book); S.lines.set(w.i.id, w.i); hit.add(w.i.book); }
  else if (w.k) { const o = S.lines.get(w.k); if (o) hit.add(o.book); S.lines.delete(w.k); }
  else if (w.x) { S.books.delete(w.x); for (const l of S.lines.values()) if (l.book === w.x) S.lines.delete(l.id); hit.add(w.x); }
}
export function bookCat(type) {
  const name = type === 'trip' ? '여행비' : '부동산', has = (id) => S.set.cats.some((c) => c.id === id);
  let id = type === 'trip' ? 'trip' : 'house';
  for (let i = 0; i < 50 && !has(id) && S.set.gone?.[id]; i++) id = S.set.gone[id];
  if (has(id)) return id;
  const out = S.set.cats.filter((c) => c.kind === 'out');
  return (out.find((c) => c.name.replace(/\s/g, '') === name) || out.find((c) => c.id === 'etc') || out[0] || S.set.cats[0]).id;
}
// 가계부에 넣을 내역. 서버의 posts와 같은 방법으로 셉니다
function post(id) {
  for (const k of [...S.tx.keys()]) if (k === `b-${id}` || k.startsWith(`b-${id}-`)) lift(k);
  const b = S.books.get(id), by = {};
  if (!b || (b.type === 'estate' && (!b.done || b.post === 'none'))) return;
  for (const l of linesOf(id)) if (!l.off && !l.due) { const k = b.type === 'estate' && b.post === 'month' ? `-${l.day.slice(0, 7)}` : '', o = (by[k] ||= { day: '', amount: 0, at: b.at }); o.amount += l.amount; o.at = Math.max(o.at, l.at); if (l.day > o.day) o.day = l.day; }
  for (const [k, o] of Object.entries(by)) if (o.amount) lay([`b-${id}${k}`, b.type === 'trip' ? b.start : k ? o.day : b.done, 'out', bookCat(b.type), S.set.people.includes('함께') ? '함께' : '', b.name, o.amount, '', o.at]);
}
// ops: { m: 묶음 }, { x: 지울 묶음 번호 }, { i: 지출 }, { k: 지울 지출 번호 }
// 묶음을 먼저, 지출을 나중에 보내야 서버가 어느 묶음의 지출인지 압니다
export function change(ops) { const hit = new Set(); ops.forEach((w) => apply(w, hit)); hit.forEach(post); queue(ops); const own = wait.filter((w) => w.m), rest = wait.filter((w) => !w.m); wait = [...own, ...rest]; local.set(WAIT, JSON.stringify(wait)); changed(); flush(); }
export const amountOf = (l) => (l.cur === 'KRW' ? Math.round(l.price) : l.manual ? Math.round(l.amount) : Math.round(l.price * l.rate));

// 항목, 자산, 정기 내역처럼 한꺼번에 저장하는 것
// move: 지우는 항목의 내역을 옮길 곳 { 지울 항목: 옮길 항목 }
export async function saveSet(value, move) {
  try { S.set = (await ask('set', { rev: S.set.rev, value, move })).set; } catch (e) { if (e.status === 409 && await reload().then(() => true, () => false)) e.message = '다른 창에서 먼저 저장해 새 내용을 받았습니다. 확인하고 한 번 더 저장해 주세요.'; throw e; } // 다른 창에서 먼저 저장했으면 새로 받아 둡니다
  if (raw) { raw.set = S.set; }
  if (value.accts || value.open || value.cats) { await flush(); take(await getState()); } // 계좌, 시작일, 항목이 바뀌면 합계를 다시 셉니다
  keepCopy(); changed();
}

// 모든 해의 내역을 서버에서 새로 받습니다
export async function everything() {
  await reload();
  if (wait.length) throw new Error('아직 저장하지 못한 내역이 있습니다. 인터넷 연결을 확인하고 다시 해 주세요.');
  for (const y of new Set(Object.keys(S.sums).map((m) => +m.slice(0, 4)))) await needYear(y);
  return [...S.tx.values()].sort((a, b) => (a[DAY] < b[DAY] ? -1 : 1));
}
// 새로 시작: 백업한 내역만 지우고 시작일을 정합니다
// value에 계좌를 넣을 때는 seen을 0으로 둡니다(지운 내역이 없으니까)
export async function startOver(ids, value) {
  for (let i = 0; i < ids.length; i += 4000) await ask('del', { ids: ids.slice(i, i + 4000) });
  await reload();
  await saveSet(value);
}

// ---------- 셈 ----------
export function total(months, kind) { let n = 0; for (const m of months) for (const [c, v] of Object.entries(S.sums[m] || {})) if (cat(c).kind === kind) n += v; return n; }
export const monthsOf = (y) => Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`);
export const startYear = () => Math.max(+today().slice(0, 4), +S.set.open.day.slice(0, 4) || 0); // 시작일이 내년이면 내년
export const yearList = () => [...new Set([+today().slice(0, 4), startYear(), ...Object.keys(S.sums).filter((m) => Object.values(S.sums[m]).some(Boolean)).map((m) => +m.slice(0, 4))])].sort((a, b) => a - b);
// 이어진 달 ms의 셈: 이월 + 수입 - 지출 - 저축 = 남은 돈. 시작하는 달 전의 내역은 현금에 더하지 않으므로 이월을 셈하지 않습니다(old)
export function flow(ms) {
  const from = S.set.open.day.slice(0, 7), old = ms.at(-1) < from, use = old ? ms : ms.filter((m) => m >= from), past = Object.keys(S.sums).filter((m) => m >= from && m < use[0] && Object.values(S.sums[m]).some(Boolean));
  const o = { old, use, first: !past.length, in: total(use, 'in'), out: total(use, 'out'), save: total(use, 'save'), cut: ms.some((m) => !use.includes(m) && Object.values(S.sums[m] || {}).some(Boolean)) };
  o.carry = old ? 0 : S.set.open.amount + total(past, 'in') - total(past, 'out') - total(past, 'save');
  o.left = o.carry + o.in - o.out - o.save;
  return o;
}
export function cash() { const from = S.set.open.day.slice(0, 7), ms = Object.keys(S.sums).filter((m) => m >= from); return S.set.open.amount + total(ms, 'in') - total(ms, 'out') - total(ms, 'save'); }
// 표를 적은 뒤에 내역으로 적은 저축. 표의 숫자는 저절로 바뀌지 않고, 이만큼을 자산에 따로 더합니다
export const later = (a) => (S.saved[a.id] || 0) - a.seen;
export const loose = () => (S.saved[''] || 0) - (S.set.loose || 0);
export const leftOf = (d) => Math.max(0, d.amount - d.paid);
export function worth() {
  const now = cash(), table = S.set.accts.reduce((n, a) => n + a.base + a.gain, 0), late = S.set.accts.reduce((n, a) => n + later(a), loose()), on = S.set.debts.filter((d) => d.count !== 0), sum = (yes) => on.filter((d) => (d.kind !== 'borrow') === yes).reduce((n, d) => n + leftOf(d), 0);
  return { cash: now, table, late, get: sum(true), owe: sum(false), total: now + table + late + sum(true) - sum(false) };
}
// 저축 항목과 이름이 맞는 계좌가 하나뿐이면 미리 고릅니다
export function matchAcct(id, who) {
  const n = tidy(cat(id).name), l = S.set.accts.filter((a) => (!who || a.who === who) && (n === tidy(a.name) || n.includes(tidy(a.type)))), same = l.filter((a) => n === tidy(a.name));
  return same.length === 1 ? same[0].id : l.length === 1 ? l[0].id : '';
}
// 예전 백업의 계좌(저절로 늘던 원금, 평가 금액)를 직접 적는 표의 줄로 바꿉니다
export function oldAcct(a, tx) {
  if (a.gain !== undefined) return a;
  const mine = tx.filter((t) => t[ACCT] === a.id), sum = (l) => l.reduce((n, t) => n + t[AMT], 0), cost = a.base + sum(mine), value = a.val == null ? cost : a.val + sum(mine.filter((t) => t[AT] > (a.valAt || 0)));
  return { id: a.id, who: a.who, type: a.type, name: a.name, org: a.org, base: cost, gain: value - cost, day: '', seen: 0, start: a.start, end: a.end, memo: a.memo };
}
// 정기 내역: 그 달의 금액(해마다 오르는 비율 반영). 그 달에 없으면 0
export function ruleAmount(r, ym) {
  if (!r.start || ym < r.start || (r.end && ym > r.end)) return 0;
  const [a, b] = r.start.split('-').map(Number), [y, m] = ym.split('-').map(Number), years = Math.floor(((y - a) * 12 + m - b) / 12);
  return r.up && years ? Math.round(r.amount * (1 + r.up / 100) ** years / 10) * 10 : r.amount; // 오른 해에만 10원 단위로 맞춥니다
}
export const ruleDay = (r, ym) => `${ym}-${String(Math.min(r.day, new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate())).padStart(2, '0')}`; // 31일이 없는 달은 마지막 날
export const ruleId = (r, ym) => `r-${r.id}-${ym}`;
export function due() {
  const t = today(), out = [], all = [...S.tx.values()], met = new Set(); // 직접 적은 내역 하나는 정기 내역 하나와만 짝을 짓습니다. 직접 적었거나 파일로 올린 같은 내역이 있으면 다시 묻지 않습니다
  for (const ym of [prev(t), t.slice(0, 7)]) for (const r of S.set.rules) {
    const amount = ruleAmount(r, ym), day = ruleDay(r, ym), id = ruleId(r, ym);
    if (!amount || day > t || day < S.set.open.day || r.skip.includes(ym) || S.tx.has(id) || !S.set.cats.some((c) => c.id === r.cat)) continue;
    const mine = all.find((x) => !met.has(x[ID]) && !/^[rb]-/.test(x[ID]) && x[CAT] === r.cat && x[AMT] === amount && x[DAY].startsWith(ym));
    if (mine) met.add(mine[ID]); else out.push({ r, ym, tx: [id, day, cat(r.cat).kind, r.cat, r.who, r.name, amount, r.acct, Date.now()] });
  }
  return out;
}
const prev = (t) => { const d = new Date(+t.slice(0, 4), +t.slice(5, 7) - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

// ---------- 내용으로 항목 찾기 ----------
const tidy = (s) => String(s).toLowerCase().replace(/[\s()[\]·.,_\-/*]/g, '');
// 글자를 칠 때마다 모든 내역을 다시 줄 세우지 않게, 내역이 바뀔 때만 만듭니다
let lined = {};
function recent(kind) { return (lined[kind] ||= [...S.tx.values()].filter((t) => t[KIND] === kind && t[MEMO]).sort((a, b) => b[AT] - a[AT])); }
// 1) 전에 같은 내용을 넣은 항목 2) 항목마다 적어 둔 말 가운데 가장 길게 맞는 것 3) 비슷한 예전 내용
export function guess(memo, kind) {
  const q = tidy(memo);
  if (!q) return null;
  const list = recent(kind);
  const same = list.find((t) => tidy(t[MEMO]) === q && !cat(t[CAT]).off);
  if (same) return { cat: same[CAT], who: same[WHO], acct: same[ACCT] };
  let best = null, len = 0;
  for (const c of cats(kind)) for (const w of [c.name, ...c.words]) { const x = tidy(w); if (x && x.length > len && (x.length > 1 ? q.includes(x) : q === x)) { best = c.id; len = x.length; } }
  if (best) return { cat: best };
  const like = q.length > 1 && list.find((t) => { const m = tidy(t[MEMO]); return m.length > 1 && (m.includes(q) || q.includes(m)) && !cat(t[CAT]).off; });
  return like ? { cat: like[CAT], who: like[WHO] } : null;
}
// '1억 2천만', '3천5백만', '3만2천': 억과 만에서 끊고, 그 안의 천, 백, 십을 더합니다
function korean(s) {
  let all = 0, part = 0;
  for (const [, n, u] of s.matchAll(/(\d[\d,]*(?:\.\d+)?)?\s?([억만천백십])?/g)) {
    const v = n ? parseFloat(n.replace(/,/g, '')) : 0;
    if (u === '억' || u === '만') { all += (part + v) * (u === '억' ? 1e8 : 1e4); part = 0; } else part += v * ({ 천: 1e3, 백: 100, 십: 10 }[u] || 1);
  }
  return Math.round(all + part);
}
// '어제 이마트 3만2천', '3/5 약국 4,500원'처럼 한 줄로 적은 글을 나눕니다
export function parseLine(s) {
  let memo = ` ${s} `, day = '', amount = 0;
  const now = new Date(), back = (n) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n); return d; }, f = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  memo = memo.replace(/\s(오늘|어제|그제|그저께|엊그제)\s/, (m, w) => { day = f(back({ 오늘: 0, 어제: 1 }[w] ?? 2)); return ' '; });
  if (!day) memo = memo.replace(/\s(?:(\d{1,2})\s?[/월]\s?)(\d{1,2})일?\s/, (m, a, b) => { const d = new Date(now.getFullYear(), a - 1, +b); if (+a < 1 || +a > 12 || d.getDate() !== +b) return m; if (d > now) d.setFullYear(d.getFullYear() - 1); day = f(d); return ' '; });
  memo = memo.replace(/\s((?:\d[\d,]*(?:\.\d+)?\s?[억만천백십]{1,2}\s?)+(?:\d[\d,]*)?)원?\s(?!.*\d)/, (m, a) => { amount = korean(a); return ' '; });
  if (!amount) memo = memo.replace(/\s(\d{1,3}(?:,\d{3})+|\d{3,10})\s?원?\s*$/, (m, a) => { amount = +a.replace(/,/g, ''); return ' '; });
  return { memo: memo.replace(/\s+/g, ' ').trim(), day, amount };
}
