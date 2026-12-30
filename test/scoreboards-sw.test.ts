import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, test, vi } from 'vitest';

const QUELLE = readFileSync('scoreboards/domain/sw.js', 'utf8')
  .replace("'__STAND__'", "'scoreboards-neu'")
  .replace("'__DATEIEN__'", '["index.html","index_pool.html"]');

type Antwort = { ok: boolean; status: number; text: string; clone: () => Antwort };
const antwort = (text: string, ok = true): Antwort => ({ ok, status: ok ? 200 : 500, text, clone: () => antwort(text, ok) });

function starten(holen: (datei: string) => Promise<Antwort>) {
  const ablage = new Map([['index.html', antwort('abgelegt')], ['index_pool.html', antwort('abgelegt')]]);
  const hoerer: Record<string, (e: unknown) => void> = {};
  const geloescht: string[] = [];
  runInNewContext(QUELLE, {
    self: { location: { origin: 'https://s' }, addEventListener: (n: string, f: (e: unknown) => void) => { hoerer[n] = f; }, clients: { claim: async () => {} } },
    caches: {
      open: async () => ({ match: async (d: string) => ablage.get(d), put: async (d: string, a: Antwort) => void ablage.set(d, a) }),
      keys: async () => ['scoreboards-alt', 'scoreboards-neu'],
      delete: async (n: string) => geloescht.push(n)
    },
    fetch: holen, URL, setTimeout, Error, Promise
  });
  const anfragen = (url: string, method = 'GET') => {
    let ergebnis: Promise<Antwort> | null = null;
    hoerer.fetch({ request: { url, method }, respondWith: (p: Promise<Antwort>) => { ergebnis = p; }, waitUntil: () => {} });
    return ergebnis as Promise<Antwort> | null;
  };
  return { anfragen, ablage, hoerer, geloescht };
}

describe('Boards ohne Internet (sw.js)', () => {
  test('mit Netz die neueste Fassung, sie wird auch abgelegt', async () => {
    const s = starten(async () => antwort('neu'));
    expect((await s.anfragen('https://s/index_pool.html?table=3'))?.text).toBe('neu');
    expect(s.ablage.get('index_pool.html')?.text).toBe('neu');
  });
  test('ohne Netz oder bei Serverfehler die abgelegte, auch fuer die Startadresse', async () => {
    for (const holen of [async () => Promise.reject(new Error('Netz')), async () => antwort('kaputt', false)]) {
      const s = starten(holen);
      expect((await s.anfragen('https://s/'))?.text).toBe('abgelegt');
      expect(s.ablage.get('index.html')?.text).toBe('abgelegt');
    }
  });
  test('zu langsames Netz: nach 3 Sekunden die abgelegte', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('setTimeout', setTimeout);
    const p = starten(() => new Promise(() => {})).anfragen('https://s/index.html');
    await vi.advanceTimersByTimeAsync(3000);
    expect((await p)?.text).toBe('abgelegt');
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  test('Fremdes und Unbekanntes bleibt unberuehrt, alte Ablagen werden geloescht', async () => {
    const s = starten(async () => antwort('neu'));
    expect(s.anfragen('https://andere/index.html')).toBeNull();
    expect(s.anfragen('https://s/unbekannt.html')).toBeNull();
    expect(s.anfragen('https://s/index.html', 'POST')).toBeNull();
    let fertig: Promise<unknown> = Promise.resolve();
    s.hoerer.activate({ waitUntil: (p: Promise<unknown>) => { fertig = p; } });
    await fertig;
    expect(s.geloescht).toEqual(['scoreboards-alt']);
  });
});
