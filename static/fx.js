// 지출한 날의 환율로 원화를 셉니다. 공개된 환율 자료(하루에 하나)를 받으며, 보내는 것은 날짜뿐입니다.
import { iso, local, today } from './common.js?v=3';
const KEY = 'gagyebu-fx', FIRST = '2024-03-06', KEEP = 60; // 이 날보다 앞선 환율은 자료에 없습니다
let box = {}; try { box = JSON.parse(local.get(KEY)) || {}; } catch { /* 처음 */ }
const asked = new Map(), want = new Set(['USD']);
const back = (day, n) => { const [y, m, d] = day.split('-').map(Number); return iso(new Date(y, m - 1, d - n)); };
function one(day) {
  if (!asked.has(day)) asked.set(day, (async () => {
    const r = await fetch(`https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${day}/v1/currencies/krw.min.json`, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(day);
    return (await r.json()).krw;
  })().catch(() => { asked.delete(day); return null; }));
  return asked.get(day);
}
const good = (v) => v > 0 && Number.isFinite(v);
// 그날의 환율. 앞으로 쓸 날이나 아직 자료가 없는 날은 가장 가까운 앞날의 것. 못 받으면 null. → { rate: 1단위의 원화, on: 환율 날짜 }
export async function rateOn(code, day) {
  want.add(code);
  const saved = box[day]?.[code]; if (good(saved)) return { rate: saved, on: day };
  const from = day > today() ? today() : day;
  for (let i = 0; i < 4; i++) {
    const on = back(from, i); if (on < FIRST) return null;
    const had = box[on]?.[code]; if (good(had)) return { rate: had, on };
    const all = await one(on), rate = all && +(1 / all[code.toLowerCase()]).toPrecision(7);
    if (good(rate)) {
      const b = (box[on] ||= {}); for (const c of want) { const v = +(1 / all[c.toLowerCase()]).toPrecision(7); if (good(v)) b[c] = v; }
      const days = Object.keys(box).sort(); while (days.length > KEEP) delete box[days.shift()];
      local.set(KEY, JSON.stringify(box));
      return { rate, on };
    }
    if (all) return null; // 자료는 있는데 이 화폐가 없습니다
    if (navigator.onLine === false) return null;
  }
  return null;
}
// 인터넷이 없을 때: 기기에 받아 둔 것 가운데 가장 가까운 날의 환율
export function near(code, day) {
  const days = Object.keys(box).filter((d) => good(box[d][code])).sort(), on = days.filter((d) => d <= day).pop() || days[0];
  return on ? { rate: box[on][code], on } : null;
}
