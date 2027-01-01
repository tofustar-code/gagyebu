// 화면 파일을 기기에 내려받아 두고, 다시 들어올 때 바로 엽니다.
// 보관하는 것: 주소에 ?v=가 붙은 화면 파일과 그림, 화면 틀(HTML), 글꼴. 내역과 금액, 서버 응답은 여기에 보관하지 않습니다.
// 파일을 고쳐 올릴 때는 모든 ?v= 값을 함께 바꿉니다. 그래야 새 판이 바로 나옵니다.
const BOX = 'gagyebu-files', WAIT = 1000, DAY = 864e5, FONT = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@';
const open = () => caches.open(BOX).catch(() => null);
const good = (res) => res.ok && !res.redirected && (res.type === 'basic' || res.type === 'cors');
// 같은 파일의 예전 판은 새 판을 받은 뒤에 지웁니다.
async function keep(key, res) {
  if (!good(res)) return;
  try {
    const box = await open(), url = new URL(key);
    await box.put(key, res);
    for (const k of await box.keys()) { const u = new URL(k.url); if (k.url !== key && u.origin === url.origin && u.pathname === url.pathname) await box.delete(k); }
  } catch { /* 저장 공간이 부족하면 건너뜁니다 */ }
}
// 처음 들어왔을 때 화면 틀에 적힌 파일을 모두 내려받습니다. 하나를 못 받아도 설치는 끝냅니다.
async function load() {
  try {
    const key = new URL('index.html', self.registration.scope).href, res = await fetch(key, { cache: 'no-cache' }), html = await res.clone().text();
    await keep(key, res);
    const list = [...new Set([...html.matchAll(/(?:href|src)="(static\/[^"]+\?v=[^"]+)"/g)].map((m) => new URL(m[1], self.registration.scope).href))], box = await open();
    await Promise.all(list.map(async (u) => { if (!await box?.match(u)) await keep(u, await fetch(u)); }));
  } catch { /* 다음에 열 때 받습니다 */ }
}
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(load()); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url), mine = url.origin === location.origin;
  if (e.request.method !== 'GET' || e.request.cache === 'reload' || e.request.cache === 'no-cache') return;
  if (mine && e.request.mode === 'navigate') {
    // 화면 틀: 새것을 먼저 받고, 1초 안에 오지 않거나 연결이 끊기면 보관한 것을 보여 줍니다.
    const key = url.origin + url.pathname.replace(/\/$/, '/index.html'), fresh = fetch(e.request);
    e.waitUntil(fresh.then((res) => keep(key, res.clone())).catch(() => {}));
    e.respondWith((async () => {
      const saved = await (await open())?.match(key);
      return saved ? Promise.race([fresh.then((res) => (res.ok ? res.clone() : saved.clone()), () => saved.clone()), new Promise((done) => setTimeout(() => done(saved), WAIT))]) : fresh.then((res) => res.clone());
    })());
  } else if (mine ? url.searchParams.has('v') && /\.(js|css|png|webmanifest)$/.test(url.pathname) : url.href.startsWith(FONT)) {
    // 보관한 것을 바로 씁니다. 화면 파일은 하루가 지났으면 뒤에서 새로 받아 둡니다.
    e.respondWith((async () => {
      const saved = await (await open())?.match(url.href);
      if (!saved) { const res = await fetch(e.request); e.waitUntil(keep(url.href, res.clone())); return res; }
      if (mine && !(Date.now() - Date.parse(saved.headers.get('date')) < DAY)) e.waitUntil(fetch(url.href, { cache: 'no-cache' }).then((res) => keep(url.href, res)).catch(() => {}));
      return saved;
    })());
  }
});
