// 자료 올리기: 예전 가계부 시트와 카드·은행 내역을 기기 안에서 읽고, 확인한 뒤 저장합니다
import { button, dialog, el, num, toast, today, won } from './common.js';
import { AMT, CAT, DAY, ID, KIND, KIND_NAME, MEMO, S, cat, cats, del, guess, needYear, oldAcct, put, saveSet } from './store.js';

// ---------- 파일 읽기 ----------
// 결과: [{ name, cell: (열, 줄) => { v, f }, rows: 줄 수, cols: 열 수 }]
const colNo = (s) => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
export const colName = (n) => { let s = ''; while (n > 0) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
const NONE = { v: '', f: '' };
function sheetOf(name, map) { let rows = 0, cols = 0; for (const k of map.keys()) { const [c, r] = k.split(',').map(Number); rows = Math.max(rows, r); cols = Math.max(cols, c); } return { name, rows, cols, cell: (c, r) => map.get(`${c},${r}`) || NONE }; }
async function unzip(buf) {
  const v = new DataView(buf), dec = new TextDecoder();
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('파일이 손상되었습니다.');
  const files = {};
  for (let p = v.getUint32(e + 16, true), n = v.getUint16(e + 10, true); n > 0; n--) {
    const how = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true), name = dec.decode(new Uint8Array(buf, p + 46, nl)), from = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true), part = new Blob([new Uint8Array(buf, from, size)]);
    files[name] = () => new Response(how ? part.stream().pipeThrough(new DecompressionStream('deflate-raw')) : part).text();
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return files;
}
const xml = (s) => new DOMParser().parseFromString(s, 'text/xml');
async function xlsx(buf) {
  if (!('DecompressionStream' in window)) throw new Error('이 브라우저에서는 엑셀 파일을 읽을 수 없습니다. 브라우저를 새 버전으로 바꾸거나 CSV로 저장해 올려 주세요.');
  const f = await unzip(buf), all = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  if (!f['xl/workbook.xml']) throw new Error('엑셀 파일이 아닙니다.');
  const strings = f['xl/sharedStrings.xml'] ? all(xml(await f['xl/sharedStrings.xml']()), 'si').map((si) => all(si, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('')) : [];
  const rel = Object.fromEntries(all(xml(await f['xl/_rels/workbook.xml.rels']()), 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/')]));
  const out = [];
  for (const s of all(xml(await f['xl/workbook.xml']()), 'sheet')) {
    const id = s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'), read = f[rel[id]], map = new Map();
    if (!read) continue;
    for (const c of all(xml(await read()), 'c')) {
      const m = /^([A-Z]+)(\d+)$/.exec(c.getAttribute('r') || ''), kid = (t) => [...c.children].find((x) => x.localName === t), t = c.getAttribute('t'), raw = kid('v')?.textContent;
      if (!m) continue;
      const v = t === 's' ? strings[+raw] ?? '' : t === 'inlineStr' ? kid('is')?.textContent ?? '' : t === 'str' ? raw ?? '' : t === 'e' || raw == null ? '' : +raw, form = kid('f') ? kid('f').textContent || '=' : '';
      if (v !== '' || form) map.set(`${colNo(m[1])},${m[2]}`, { v, f: form });
    }
    out.push(sheetOf(s.getAttribute('name'), map));
  }
  return out;
}
function decode(buf) { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('euc-kr').decode(buf); } }
const grid = (name, lines) => { const m = new Map(); lines.forEach((l, r) => l.forEach((v, c) => { const s = String(v).trim(); if (s) m.set(`${c + 1},${r + 1}`, { v: s, f: '' }); })); return sheetOf(name, m); };
function csv(text) {
  const out = [[]], sep = (text.split('\n')[0].match(/\t/g) || []).length > 1 ? '\t' : ',';
  let cur = '', q = false;
  for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"' && !cur) q = true; else if (c === sep) { out.at(-1).push(cur); cur = ''; } else if (c === '\n') { out.at(-1).push(cur); cur = ''; out.push([]); } else if (c !== '\r') cur += c; }
  out.at(-1).push(cur);
  return out;
}
export async function readFile(file) {
  if (file.size > 20e6) throw new Error('파일이 너무 큽니다(20MB까지).');
  const buf = await file.arrayBuffer(), h = new Uint8Array(buf.slice(0, 4));
  if (h[0] === 0x50 && h[1] === 0x4b) return xlsx(buf);
  if (h[0] === 0xd0 && h[1] === 0xcf) throw new Error('예전 엑셀(.xls) 파일이거나 암호가 걸린 파일입니다. 엑셀에서 열어 .xlsx나 .csv로 다시 저장한 뒤 올려 주세요.');
  const text = decode(buf);
  if (/<table/i.test(text)) return [...new DOMParser().parseFromString(text, 'text/html').querySelectorAll('table')].map((t, i) => grid(`표 ${i + 1}`, [...t.rows].map((r) => [...r.cells].map((c) => c.textContent))));
  return [grid(file.name.replace(/\.\w+$/, ''), csv(text))];
}

// ---------- 뜻 알아내기 ----------
const tidy = (s) => String(s).toLowerCase().replace(/[\s()[\]·.,_\-/*▷▶]/g, '');
const p2 = (n) => String(n).padStart(2, '0');
const amountOf = (v) => { if (typeof v === 'number') return Math.round(v); const s = String(v).replace(/[\s,원₩+]/g, ''); return /^-?\d+(\.\d+)?$/.test(s) ? Math.round(+s) : /^\(\d+\)$/.test(s) ? -Number(s.slice(1, -1)) : 0; };
const real = (y, m, d) => { const t = new Date(y, m - 1, d); return m >= 1 && m <= 12 && t.getDate() === d && t.getMonth() === m - 1 ? [y, m, d] : null; };
// 날짜 칸: 엑셀 날짜 숫자, '2026-03-05', '26.3.5', '3/5', '5일'
function dateOf(v, y, m) {
  if (typeof v === 'number') { if (v > 20000 && v < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 864e5); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), true]; } return Number.isInteger(v) && m ? real(y, m, v) : null; }
  const s = String(v).trim(); let r;
  if ((r = /^(\d{4}|\d{2})\s?[-./년]\s?(\d{1,2})\s?[-./월]\s?(\d{1,2})/.exec(s))) { const x = real(+r[1] + (r[1].length === 2 ? 2000 : 0), +r[2], +r[3]); return x && [...x, true]; }
  if ((r = /^(20\d\d)(\d\d)(\d\d)/.exec(s))) { const x = real(+r[1], +r[2], +r[3]); return x && [...x, true]; }
  if ((r = /^(\d{1,2})\s?[-./월]\s?(\d{1,2})/.exec(s))) return real(y, +r[1], +r[2]);
  if ((r = /^(\d{1,2})일?$/.exec(s)) && m) return real(y, m, +r[1]);
  return null;
}
const day = (d) => `${d[0]}-${p2(d[1])}-${p2(d[2])}`;
const stamp = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };
export function hash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of s) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36); }
function byName(label, kinds) { const q = tidy(label); let best = null, len = 0; for (const c of S.set.cats) if (kinds.includes(c.kind)) for (const n of [c.name, ...c.from]) { const x = tidy(n); if (x && x.length > len && q.startsWith(x)) { best = c; len = x.length; } } return best; }
const whoOf = (label) => S.set.people.find((p) => String(label).trim().startsWith(`${p} `)) || '';
const TOTAL = /^(소계|총계|총합계|합계|계)$/;
function monthRow(s) { for (let r = 1; r <= Math.min(8, s.rows); r++) { const m = []; for (let c = 1; c <= s.cols; c++) { const x = /^(\d{1,2})월$/.exec(String(s.cell(c, r).v).trim()); if (x && +x[1] <= 12) m.push([c, +x[1]]); } if (m.length > 5) return { r, m }; } return null; }
function yearOf(s) { for (let r = 1; r <= 4; r++) for (let c = 1; c <= Math.min(s.cols, 20); c++) { const n = +String(s.cell(c, r).v).replace(/년$/, ''); if (n >= 1990 && n <= 2100) return n; } return 0; }

// 예전 가계부인지 보고, 맞으면 내역과 계좌를 모읍니다. years: { in, out }을 주면 그 해로 봅니다
export function readBook(sheets, years = {}) {
  const at = (n) => sheets.find((s) => tidy(s.name) === tidy(n)), income = at('수입'), spend = at('지출'), names = new Set(sheets.map((s) => tidy(s.name)));
  if (!(income && monthRow(income)) && !(spend && monthRow(spend))) return null;
  const now = new Date().getFullYear(), yi = years.in || (income && yearOf(income)) || now, yo = years.out || (spend && yearOf(spend)) || yi, tx = [], notes = [], words = [], undated = [], unknown = new Set();
  const push = (y, key, c, r, d, item, who, memo, amount) => { const s = day(d); tx.push([`x${y}-${key}-${colName(c)}${r}`, s, item.kind, item.id, who, String(memo).trim().slice(0, 100), amount, '', stamp(s)]); };
  // 달마다 한 칸씩 적는 시트
  const monthly = (s, y, key, kinds) => {
    const h = monthRow(s); if (!h) return;
    let part = '';
    for (let r = h.r + 1; r <= s.rows; r++) {
      const a = String(s.cell(1, r).v).trim(), label = String(s.cell(2, r).v).trim();
      if (S.set.people.includes(a)) part = a; else if (a) part = '';
      if (!label || TOTAL.test(label)) continue;
      const item = byName(label, kinds);
      for (const [c, m] of h.m) {
        const x = s.cell(c, r), ref = /'?([^'!=(+,]+)'?!/.exec(x.f);
        if (ref && names.has(tidy(ref[1]))) continue; // 세부 시트의 합계는 세부 시트에서 읽습니다
        const n = amountOf(x.v);
        if (n && item) push(y, key, c, r, [y, m, 1], item, part || whoOf(label), '', n);
        else if (n) unknown.add(label); else if (typeof x.v === 'string' && x.v.trim() && !/^[-–0]$/.test(x.v.trim())) words.push(`${s.name} ${colName(c)}${r}`);
      }
    }
  };
  if (income) monthly(income, yi, 'i', ['in']);
  if (spend) monthly(spend, yo, 'o', ['out', 'save']);
  // 항목별 세부 시트: 달마다 날짜, 내용, 금액
  for (const s of sheets) {
    if ([income, spend].includes(s)) continue;
    const item = S.set.cats.find((c) => c.kind === 'out' && [c.name, ...c.from].some((n) => tidy(n) === tidy(s.name)));
    if (!item) continue;
    const key = `${item.id}${tidy(s.name) === tidy(item.from[0] || item.name) ? '' : hash(s.name).slice(0, 4)}`, h = monthRow(s);
    if (h) {
      h.m.forEach(([c0, m], i) => {
        const end = h.m[i + 1]?.[0] ?? c0 + 4, find = (re, or) => { for (let c = c0; c < end; c++) if (re.test(String(s.cell(c, h.r + 1).v))) return c; return or; }, cd = find(/날짜|일자/, c0), cm = find(/내용|업소|내역|적요/, c0 + 1), ca = find(/금액/, c0 + 2);
        for (let r = h.r + 2; r <= s.rows; r++) {
          const first = String(s.cell(cd, r).v).trim();
          if (TOTAL.test(first)) break;
          const n = amountOf(s.cell(ca, r).v);
          if (!n) continue;
          const d = dateOf(s.cell(cd, r).v, yo, m) || [yo, m, 1];
          push(yo, key, ca, r, [yo + (m === 1 && d[1] === 12 ? -1 : m === 12 && d[1] === 1 ? 1 : 0), d[1], d[2]], item, '', s.cell(cm, r).v, n);
        }
      });
    } else dated(s, item, key);
  }
  // 날짜, 내역, 금액이 세로로 이어지는 표(부동산)
  function dated(s, item, key, only) {
    for (let r = 1; r <= Math.min(20, s.rows); r++) for (let c = only || 1; c <= s.cols; c++) {
      if (!/^(지출일|날짜)$/.test(String(s.cell(c, r).v).trim())) continue;
      let ca = 0, cm = 0, cn = 0;
      for (let k = c + 1; k < c + 5; k++) { const t = String(s.cell(k, r).v).trim(); if (/^(지출액|금액)$/.test(t)) ca ||= k; else if (/내역|내용/.test(t)) cm ||= k; else if (/비고/.test(t)) cn ||= k; }
      for (let q = r + 1; ca && q <= s.rows; q++) {
        if (/계$/.test(String(s.cell(c, q).v).trim())) break;
        const n = amountOf(s.cell(ca, q).v), d = dateOf(s.cell(c, q).v, yo);
        if (!n) continue;
        if (d) push(d[0], key, ca, q, d, item, '', [cm && s.cell(cm, q).v, cn && s.cell(cn, q).v].filter(Boolean).join(' '), n); else undated.push(`${s.name} ${colName(ca)}${q}`);
      }
    }
  }
  const sum = at('총괄'), inv = at('투자'), loan = at('대출'), papers = at('대출서류'), estate = S.set.cats.find((c) => c.kind === 'out' && c.from.includes('부동산'));
  if (sum && estate && !tx.some((t) => t[CAT] === estate.id)) dated(sum, estate, 'est', 7);
  // 계좌: 투자 시트의 줄마다 원금, 오른쪽 요약에서 누구의 어떤 계좌인지와 지금 수익
  const accts = [], owner = {};
  const TYPE = (l) => (/청약/.test(l) ? '청약' : /ISA/i.test(l) ? 'ISA' : /IRP/i.test(l) ? 'IRP' : /연금/.test(l) ? '연금저축' : /증권|주식/.test(l) ? '주식' : /적금/.test(l) ? '적금' : /예금/.test(l) ? '예금' : '기타');
  const summary = (s) => { // '부 투자 … 원금 현재수익' 묶음
    const out = [];
    for (let r = 1; r <= Math.min(20, s.rows); r++) for (let c = 1; c <= s.cols; c++) {
      const p = /^(\S+) 투자$/.exec(String(s.cell(c, r).v).trim()); if (!p || !S.set.people.includes(p[1])) continue;
      for (let q = r + 1; q <= r + 12; q++) { const l = String(s.cell(c + 1, q).v).trim(); if (/합계/.test(l)) break; if (l) out.push({ who: p[1], label: l, cost: s.cell(c + 2, q), gain: amountOf(s.cell(c + 3, q).v) }); }
    }
    return out;
  };
  const add = (who, label, name, more) => accts.push({ id: `xa${hash(`${who}|${label}|${name}|${accts.filter((a) => a.who === who && a.name === name).length}`)}`, who, type: TYPE(label), name, org: '', base: 0, gain: 0, day: '', seen: 0, start: '', end: '', memo: '', ...more });
  if (inv) {
    const groups = summary(inv);
    for (const g of groups) for (const m of g.cost.f.matchAll(/E(\d+)/g)) owner[m[1]] = g;
    for (let r = 3; r <= Math.min(29, inv.rows); r++) {
      const n = amountOf(inv.cell(5, r).v), g = owner[r], text = (c) => String(inv.cell(c, r).v).trim(), d = (c) => { const x = dateOf(inv.cell(c, r).v, yi); return x ? day(x) : ''; };
      if (!n || /계$/.test(text(2))) continue;
      const label = g?.label || text(2) || '투자', first = g && !g.used; if (g) g.used = true;
      add(g?.who || '', label, (text(7) || label).slice(0, 40), { org: text(6).slice(0, 30), base: n, gain: first ? g.gain : 0, start: d(3), end: d(4), memo: [text(8), text(9)].filter(Boolean).join(' ').slice(0, 200) });
    }
  }
  const seen = new Set(accts.map((a) => `${a.who}|${a.type}`)); // 투자 시트에서 읽은 종류만 건너뜁니다. 총괄의 연금(1), 연금(2)는 둘 다 읽습니다
  if (sum) for (const g of summary(sum)) { const n = amountOf(g.cost.v); if ((n || g.gain) && !seen.has(`${g.who}|${TYPE(g.label)}`)) add(g.who, g.label, g.label, { base: n, gain: g.gain }); }
  // 이월 금액, 맡겨둔 돈, 대출, 서류
  let open = null; const debts = [], docs = [];
  if (sum) {
    for (let r = 14; r <= sum.rows; r++) if (/이월/.test(sum.cell(1, r).v)) { const n = amountOf(sum.cell(2, r).v); if (n) open = { amount: n, day: `${yi}-01-01` }; }
    for (let c = 1; c <= sum.cols; c++) if (/^맡겨둔 돈/.test(sum.cell(c, 2).v)) for (let r = 3; r < 6; r++) { const n = amountOf(sum.cell(c + 1, r).v), l = String(sum.cell(c, r).v).trim(); if (n) debts.push({ id: `xd${hash(`keep|${l}|${r}`)}`, kind: 'keep', name: l || '맡겨둔 돈', amount: n, paid: 0, rate: 0, start: '', end: '', memo: '' }); }
  }
  if (loan) for (let c = 3; c <= loan.cols; c++) {
    let cur = null;
    for (let r = 2; r <= loan.rows; r++) {
      const l = tidy(loan.cell(2, r).v), v = loan.cell(c, r).v, d = () => { const x = dateOf(v, yi); return x ? day(x) : ''; };
      if (l === '빌린곳' || l === '빌려준곳') { cur = { id: `xd${hash(`${l}|${c}|${r}`)}`, kind: l === '빌린곳' ? 'borrow' : 'lend', name: String(v).trim().slice(0, 40), amount: 0, paid: 0, rate: 0, start: '', end: '', memo: '' }; debts.push(cur); }
      else if (!cur) continue; else if (/돈$/.test(l)) cur.amount = amountOf(v); else if (/^빌린날|^빌려준날/.test(l)) cur.start = d(); else if (l === '갚은날') { if (v !== '') cur.paid = cur.amount; } else if (l === '이자') cur.rate = typeof v === 'number' ? (v < 1 ? +(v * 100).toFixed(3) : v < 100 ? v : 0) : parseFloat(v) || 0; else if (l === '상환일') cur.end = d();
    }
  }
  if (papers) for (let r = 3; r <= papers.rows; r++) { const n = String(papers.cell(3, r).v).trim(); if (n && papers.cell(2, r).v !== '') docs.push({ id: `xp${hash(n)}`, name: n.slice(0, 80), org: String(papers.cell(4, r).v).trim().slice(0, 40), memo: String(papers.cell(5, r).v).trim().slice(0, 100), done: 0 }); }
  if (words.length) notes.push(`금액이 아니라 글자가 적힌 ${words.length}칸은 건너뜁니다. (${words.slice(0, 4).join(', ')}${words.length > 4 ? ' 등' : ''})`);
  if (undated.length) notes.push(`날짜를 알 수 없는 ${undated.length}건은 건너뜁니다. (${undated.slice(0, 4).join(', ')})`);
  if (unknown.size) notes.push(`맞는 항목이 없어 건너뜁니다: ${[...unknown].slice(0, 6).join(', ')}. 설정에서 항목을 추가한 뒤 다시 올리면 들어갑니다.`);
  if (inv && Array.from({ length: Math.max(0, inv.rows - 30) }, (_, i) => amountOf(inv.cell(5, i + 31).v)).some(Boolean)) notes.push('투자 시트 아래쪽의 수익금, 인출, 재투자 기록은 옮기지 않습니다. 수입 시트의 주식투자 줄에 적은 수익은 옮깁니다.');
  return { yi, yo, hasIn: !!income, hasOut: !!spend, tx, accts, debts: debts.filter((d) => d.amount), docs, open, notes };
}

// 카드·은행 내역 표
export function readBank(sheets) {
  const seen = {}, out = [];
  let skipped = 0;
  for (const s of sheets) for (let r = 1; r <= Math.min(40, s.rows); r++) {
    const h = Array.from({ length: s.cols }, (_, i) => tidy(s.cell(i + 1, r).v)), find = (re, not) => h.findIndex((x) => re.test(x) && !not?.test(x)) + 1;
    const cd = find(/^(이용|거래|승인|매출|사용|지출)?(날짜|일자|일시|일)$|거래일|이용일|승인일/), co = find(/출금|찾으신|지급|나간/, /일/), ci = find(/입금|맡기신|들어온/, /일/), ca = co || ci ? 0 : find(/(이용|승인|사용|거래|결제|매출|국내)금액|^금액/, /잔액|취소|수수료|할인|외화|포인트/), cm = find(/가맹점(명)?$|이용처|사용처|업소|상호|이용하신/) || find(/적요|내용|기재|거래처|내역|메모|보낸분|받는분/), cx = find(/취소|상태|승인구분|매출구분/);
    if (!cd || !(co || ci || ca)) continue;
    for (let q = r + 1; q <= s.rows; q++) {
      const d = dateOf(s.cell(cd, q).v, new Date().getFullYear()); if (!d) continue;
      if (cx && /취소/.test(s.cell(cx, q).v)) { skipped++; continue; }
      const minus = co ? amountOf(s.cell(co, q).v) : 0, plus = ci ? amountOf(s.cell(ci, q).v) : 0, one = ca ? amountOf(s.cell(ca, q).v) : 0, amount = minus || one || plus; if (!amount) continue;
      const kind = plus && !minus ? 'in' : 'out', memo = String(cm ? s.cell(cm, q).v : '').replace(/\s+/g, ' ').trim().slice(0, 100), g = guess(memo, kind) || (kind === 'out' && guess(memo, 'save')) || null, key = `${day(d)}|${amount}|${memo}|${kind}`;
      seen[key] = (seen[key] || 0) + 1;
      const c = g?.cat || (cat(kind === 'in' ? 'in9' : 'etc').name === '지운 항목' ? cats(kind)[0].id : kind === 'in' ? 'in9' : 'etc');
      out.push({ t: [`b${hash(key)}-${seen[key]}`, day(d), cat(c).kind, c, g?.who || '', memo, amount, '', stamp(day(d))], sure: !!g });
    }
    break;
  }
  return { list: out, skipped };
}

// ---------- 확인하고 저장 ----------
export function chooseFile() {
  const i = el('input', { type: 'file', accept: '.json,.xlsx,.xlsm,.csv,.txt,.tsv,.xls,.html,.htm', hidden: true, onchange: async () => {
    const f = i.files[0]; i.remove(); if (!f) return;
    toast('파일을 읽고 있습니다.');
    try { if (/\.json$/i.test(f.name)) { await showBackup(await f.text()); document.querySelector('.toast')?.remove(); return; } const sheets = await readFile(f); if (readBook(sheets)) await showBook(sheets); else await showBank(sheets); document.querySelector('.toast')?.remove(); } catch (e) { toast(e.message); }
  } });
  document.body.append(i); i.click();
}
const sumBy = (list, k) => list.filter((t) => t[KIND] === k).reduce((n, t) => n + t[AMT], 0);
export const tick = (label, note, checked, props = {}) => { const box = el('input', { type: 'checkbox', checked, ...props }); return [box, el('label', { class: 'tick' }, box, el('span', {}, label, note && el('small', {}, note)))]; };
// 올린 계좌를 표의 줄과 맞춥니다. 같은 번호, 같은 이름, 같은 종류(아직 짝이 없는 줄) 순서로 찾고 없으면 새 줄을 만듭니다
function mergeAccts(old, add) {
  const out = old.map((a) => ({ ...a })), used = new Set(), ids = new Set(), flat = (s) => tidy(s);
  const find = (a) => out.find((o) => !used.has(o.id) && o.id === a.id) || out.find((o) => !used.has(o.id) && o.who === a.who && flat(o.name) === flat(a.name)) || out.find((o) => !used.has(o.id) && o.who === a.who && o.type === a.type && !o.base && !o.gain && !add.some((x) => x !== a && x.who === o.who && flat(x.name) === flat(o.name)));
  for (const a of add) { const o = find(a), row = o || { ...a }; if (o) Object.assign(o, { base: a.base, gain: a.gain, org: a.org || o.org, start: a.start || o.start, end: a.end || o.end, memo: a.memo || o.memo }); else out.push(row); row.day = today(); used.add(row.id); ids.add(row.id); }
  return [out, ids];
}
// 표의 원금에 이미 들어 있는 저축을 다시 더하지 않게 표시합니다
const settle = (ids) => saveSet({ accts: S.set.accts.map((a) => (ids.has(a.id) ? { ...a, seen: S.saved[a.id] || 0 } : a)), loose: S.saved[''] || 0 });
const merge = (old, add) => [...old.filter((o) => !add.some((a) => a.id === o.id)), ...add];

// 전체 백업 파일(json)을 되돌립니다
export async function showBackup(text) {
  let b; try { b = JSON.parse(text); } catch { /* 아래에서 알림 */ }
  if (b?.app !== 'gagyebu' || !Array.isArray(b.tx) || !b.set) throw new Error('가계부 백업 파일이 아닙니다.');
  const ys = [...new Set(b.tx.map((t) => t[DAY].slice(0, 4)))].sort(), [c, l] = tick('계좌, 정기 내역, 연금, 대출, 서류, 이월 금액도 백업한 때로 되돌리기', '지금 가계부에 적힌 것은 바뀝니다. 지난 내역만 보려면 고르지 마세요', false);
  const ok = button('되돌리기', async () => {
    ok.disabled = true;
    try {
      for (const y of ys) await needYear(+y);
      const add = b.set.cats.filter((x) => !S.set.cats.some((y) => y.id === x.id)), old = b.set.accts.some((a) => a.gain === undefined), accts = b.set.accts.map((a) => oldAcct(a, b.tx)), v = c.checked ? { accts: [...accts, ...(old ? S.set.accts.filter((x) => !accts.some((a) => a.id === x.id || (a.who === x.who && a.type === x.type))).map((x) => ({ ...x, base: 0, gain: 0, day: '' })) : [])], rules: b.set.rules, debts: b.set.debts, docs: b.set.docs, open: b.set.open, loose: b.set.loose || 0 } : {};
      if (add.length) v.cats = [...S.set.cats, ...add];
      if (Object.keys(v).length) await saveSet(v);
      // 지금 없는 계좌에 이어진 내역은 계좌 없이 넣고, 지난 자료만 볼 때는 지금 계좌의 원금을 바꾸지 않습니다
      put(b.tx.map((t) => t.map((x, i) => (i === 7 && !(c.checked && S.set.accts.some((a) => a.id === x)) ? '' : x))));
      if (c.checked && old) await settle(new Set(S.set.accts.map((a) => a.id)));
      d.close(); location.hash = 'view'; toast('백업한 자료를 넣었습니다. 저장이 끝날 때까지 창을 닫지 마세요.');
    } catch (e) { toast(e.message); ok.disabled = false; }
  }, { class: 'btn main' }), d = dialog('백업 되돌리기', el('div', { class: 'found' }, el('p', {}, `${ys.join(', ')}년의 내역 ${b.tx.length}건이 들어 있습니다.`), l, el('div', { class: 'actions' }, ok)));
}
export async function showBook(sheets) {
  const box = el('div', { class: 'found' }), d = dialog('예전 가계부 올리기', box), pick = {};
  d.classList.add('big');
  async function paint() {
    const b = readBook(sheets, pick), ys = [...new Set(b.tx.map((t) => +t[DAY].slice(0, 4)))];
    for (const y of new Set([...ys, b.yi, b.yo])) await needYear(y);
    const ids = new Set(b.tx.map((t) => t[ID])), again = b.tx.filter((t) => S.tx.has(t[ID])).length, stale = [...S.tx.keys()].filter((k) => (b.hasIn && k.startsWith(`x${b.yi}-i-`) || b.hasOut && k.startsWith(`x${b.yo}-`) && !k.startsWith(`x${b.yo}-i-`)) && !ids.has(k));
    const now = new Date().getFullYear(), yearBox = (key, label, v) => el('label', { class: 'field half' }, el('span', {}, label), el('select', { value: v, onchange: (e) => { pick[key] = +e.target.value; paint(); } }, Array.from({ length: 25 }, (_, i) => now + 1 - i).concat(v > now + 1 || v < now - 23 ? [v] : []).map((y) => el('option', { value: y }, `${y}년`))));
    const [cTx, lTx] = tick(`내역 ${b.tx.length}건`, ['in', 'out', 'save'].map((k) => `${KIND_NAME[k]} ${won(sumBy(b.tx, k))}`).join(' · '), b.tx.length > 0, { disabled: !b.tx.length }), [cOld, lOld] = tick(`파일에서 없어진 ${stale.length}건 지우기`, '지난번에 이 파일로 올렸지만 지금 파일에는 없는 내역입니다', true);
    const fresh = Math.max(b.yi, b.yo) >= now, [cA, lA] = tick(`계좌 ${b.accts.length}개`, b.accts.map((a) => `${a.who} ${a.name}`).join(', '), !S.set.accts.some((a) => a.base || a.gain) || fresh), [cD, lD] = tick(`빌린 돈과 맡겨둔 돈 ${b.debts.length}건`, '', !S.set.debts.length || fresh), [cP, lP] = tick(`준비할 서류 ${b.docs.length}개`, '', !S.set.docs.length), [cO, lO] = tick(`이월 금액 ${b.open ? won(b.open.amount) : ''}`, `${b.open?.day.slice(0, 4)}년 1월에 이 금액으로 시작합니다`, !!b.open && (!S.set.open.day || S.set.open.day >= b.open.day));
    const by = new Map(); for (const t of b.tx) { const k = t[CAT], x = by.get(k) || [0, 0]; x[0]++; x[1] += t[AMT]; by.set(k, x); }
    const ok = button('올리기', async () => {
      ok.disabled = true;
      try {
        const v = {}; let rows = null;
        if (cA.checked && b.accts.length) [v.accts, rows] = mergeAccts(S.set.accts, b.accts);
        if (cD.checked && b.debts.length) v.debts = merge(S.set.debts, b.debts.map((x) => ({ ...x, count: S.set.debts.find((o) => o.id === x.id)?.count ?? 1 })));
        if (cP.checked && b.docs.length) v.docs = merge(S.set.docs, b.docs.map((x) => ({ ...x, done: S.set.docs.find((o) => o.id === x.id)?.done || 0 })));
        if (cO.checked && b.open) v.open = b.open;
        if (Object.keys(v).length) await saveSet(v);
        if (cTx.checked && b.tx.length) put(b.tx);
        if (stale.length && cOld.checked) del(stale);
        if (rows) await settle(rows);
        d.close(); location.hash = 'view'; toast('자료를 올렸습니다. 저장이 끝날 때까지 창을 닫지 마세요.');
      } catch (e) { toast(e.message); ok.disabled = false; }
    }, { class: 'btn main', disabled: !(b.tx.length || b.accts.length || b.debts.length || b.docs.length || b.open) });
    box.replaceChildren(el('div', { class: 'fields' }, b.hasIn && yearBox('in', '수입 시트의 연도', b.yi), b.hasOut && yearBox('out', '지출 시트의 연도', b.yo)), b.hasIn && b.hasOut && b.yi !== b.yo && el('p', { class: 'error' }, `수입은 ${b.yi}년, 지출은 ${b.yo}년으로 적혀 있습니다. 같은 해라면 위에서 맞춰 주세요.`),
      el('section', {}, lTx, again > 0 && el('p', { class: 'dim' }, `이 가운데 ${again}건은 이미 올린 칸이라 새로 더하지 않고 고칩니다.`), by.size > 0 && el('div', { class: 'preview' }, el('table', {}, el('tbody', {}, [...by].map(([k, [n, a]]) => el('tr', {}, el('td', {}, KIND_NAME[cat(k).kind]), el('td', {}, cat(k).name), el('td', {}, `${n}건`), el('td', {}, num(a))))))), stale.length > 0 && lOld),
      b.open && el('section', {}, lO), b.accts.length > 0 && el('section', {}, lA), b.debts.length > 0 && el('section', {}, lD), b.docs.length > 0 && el('section', {}, lP), b.notes.length > 0 && el('ul', { class: 'notes' }, b.notes.map((n) => el('li', {}, n))), el('div', { class: 'actions' }, ok));
  }
  await paint();
}

export async function showBank(sheets) {
  const { list, skipped } = readBank(sheets);
  if (!list.length) throw new Error('알아볼 수 있는 내역이 없습니다. 날짜와 금액 줄이 있는 표인지 확인해 주세요.');
  for (const y of new Set(list.map((x) => +x.t[DAY].slice(0, 4)))) await needYear(y);
  const mine = new Set([...S.tx.values()].map((t) => `${t[DAY]}|${t[AMT]}`));
  for (const x of list) { x.same = S.tx.has(x.t[ID]); x.like = !x.same && mine.has(`${x.t[DAY]}|${x.t[AMT]}`); x.on = !x.same && !x.like; }
  // 고른 항목은 같은 내용의 다른 줄에도 함께 넣습니다
  const count = el('p', { class: 'dim', role: 'status' }), ok = button('올리기', () => { put(list.filter((x) => x.on).map((x) => x.t)); d.close(); location.hash = `list/${list[0].t[DAY].slice(0, 7)}`; toast('내역을 올렸습니다.'); }, { class: 'btn main' }), body = el('tbody');
  const tell = () => { const a = list.filter((x) => x.on); count.textContent = `${a.length}건을 올립니다. 합계 지출 ${won(sumBy(a.map((x) => x.t), 'out'))}`; ok.disabled = !a.length; };
  const paint = () => { body.replaceChildren(...list.map((x) => el('tr', {}, el('td', {}, el('input', { type: 'checkbox', checked: x.on, 'aria-label': `${x.t[MEMO]} 올리기`, onchange: (e) => { x.on = e.target.checked; tell(); } })), el('td', {}, x.t[DAY].slice(5).replace('-', '/')), el('td', {}, x.t[MEMO], (x.same || x.like) && el('small', {}, x.same ? ' 이미 올림' : ' 같은 날 같은 금액이 있음')), el('td', {}, el('select', { value: x.t[CAT], 'aria-label': `${x.t[MEMO]} 항목`, onchange: (e) => { for (const o of list) if (o.t[MEMO] === x.t[MEMO] && o.t[KIND] === x.t[KIND] || o === x) { o.t[CAT] = e.target.value; o.sure = true; } for (const o of list) o.t[KIND] = cat(o.t[CAT]).kind; paint(); } }, Object.entries(KIND_NAME).map(([k, n]) => el('optgroup', { label: n }, cats(k).map((c) => el('option', { value: c.id }, c.name)))))), el('td', {}, num(x.t[AMT]))))); tell(); };
  const vague = list.filter((x) => !x.sure).length, d = dialog('카드·은행 내역 올리기', el('div', { class: 'found' }, el('p', {}, `${list.length}건을 찾았습니다.`, vague ? ` 항목을 찾지 못한 ${vague}건은 ‘기타’로 두었습니다. 여기서 바꾸면 다음부터 기억합니다.` : ''), skipped > 0 && el('p', { class: 'dim' }, `취소된 ${skipped}건은 뺐습니다.`), el('div', { class: 'preview' }, el('table', { class: 'cards-table' }, el('thead', {}, el('tr', {}, ['', '날짜', '내용', '항목', '금액'].map((t) => el('th', { scope: 'col' }, t)))), body)), count, el('div', { class: 'actions' }, ok)));
  d.classList.add('big'); paint();
}
