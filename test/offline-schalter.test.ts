import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

// Je Test frisch geladen, weil sich das Modul die Antwort merkt
const laden = async () => {
  vi.resetModules();
  return import('../scoreboards/js/offline-schalter');
};
const antwort = (zeilen: unknown, ok = true) => vi.fn(async () => ({ ok, json: async () => zeilen }));

describe('Training in den Offline-Scoreboards', () => {
  let speicher: Record<string, string>;
  beforeEach(() => {
    speicher = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => speicher[k] ?? null,
      setItem: (k: string, v: string) => void (speicher[k] = v)
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  test('noch nie abgefragt: aus', async () => {
    const m = await laden();
    expect(m.trainingGemerkt()).toBe(false);
    expect(await m.trainingAbfragen(undefined, undefined)).toBeNull();
  });
  test('Antwort wird gemerkt und nur einmal geholt', async () => {
    const holen = antwort([{ an: true }]);
    vi.stubGlobal('fetch', holen);
    const m = await laden();
    expect(await m.trainingAbfragen('https://x', 'k')).toBe(true);
    expect(await m.trainingAbfragen('https://x', 'k')).toBe(true);
    expect(holen).toHaveBeenCalledTimes(1);
    expect(m.trainingGemerkt()).toBe(true);
  });
  test('ausgeschaltet ueberschreibt den alten Stand', async () => {
    speicher['cuedesk-offline-training'] = '1';
    vi.stubGlobal('fetch', antwort([{ an: false }]));
    const m = await laden();
    expect(await m.trainingAbfragen('https://x', 'k')).toBe(false);
    expect(m.trainingGemerkt()).toBe(false);
  });
  test('ohne Netz oder bei falscher Antwort bleibt der letzte Stand', async () => {
    speicher['cuedesk-offline-training'] = '1';
    for (const holen of [vi.fn(async () => Promise.reject(new Error('Netz'))), antwort([]), antwort({ message: 'x' }, false)]) {
      vi.stubGlobal('fetch', holen);
      const m = await laden();
      expect(await m.trainingAbfragen('https://x', 'k')).toBeNull();
      expect(m.trainingGemerkt()).toBe(true);
    }
  });
});
