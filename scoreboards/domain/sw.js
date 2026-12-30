// Legt die Boards auf dem Geraet ab, damit sie ohne Internet starten.
// Nur auf scoreboards.cuedesk.de; skripte/offline-bauen.mjs setzt STAND und
// DATEIEN ein. Mit Netz gilt immer die neueste Fassung, sonst die abgelegte.
const STAND = '__STAND__';
const DATEIEN = '__DATEIEN__';
const WARTEN_MS = 3000;

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(STAND).then((c) => c.addAll(DATEIEN.map((d) => new Request(d, { cache: 'no-cache' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const name of await caches.keys()) if (name !== STAND) await caches.delete(name);
    await self.clients.claim();
  })());
});

async function liefern(ereignis, datei) {
  const abgelegt = await caches.open(STAND);
  const ausNetz = fetch(datei, { cache: 'no-cache' }).then(async (antwort) => {
    if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
    await abgelegt.put(datei, antwort.clone());
    return antwort;
  });
  ereignis.waitUntil(ausNetz.catch(() => {}));
  // Schwaches WLAN: nicht ewig auf das Netz warten
  const zuLange = new Promise((_, ab) => setTimeout(() => ab(new Error('Netz zu langsam')), WARTEN_MS));
  try {
    return await Promise.race([ausNetz, zuLange]);
  } catch {
    return (await abgelegt.match(datei)) ?? ausNetz;
  }
}

self.addEventListener('fetch', (e) => {
  const adresse = new URL(e.request.url);
  if (e.request.method !== 'GET' || adresse.origin !== self.location.origin) return;
  // ?table= gehoert nicht zur Datei
  const datei = adresse.pathname.slice(1) || 'index.html';
  if (DATEIEN.includes(datei)) e.respondWith(liefern(e, datei));
});
