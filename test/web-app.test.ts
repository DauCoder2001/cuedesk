import { JSDOM } from 'jsdom';
import { afterEach, describe, expect, test, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

async function seite(adresse: string, lokal: Record<string, string> = {}) {
  const { window } = new JSDOM('<div id="z" hidden><button id="k"></button><button id="w"></button></div>', { url: adresse });
  Object.entries(lokal).forEach(([k, v]) => window.localStorage.setItem(k, v));
  Object.defineProperty(window, 'matchMedia', { value: () => ({ matches: false }) });
  vi.stubEnv('VITE_NUR_OFFLINE', '1');
  vi.stubGlobal('window', window);
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('localStorage', window.localStorage);
  vi.resetModules();
  const [zeile, knopf, weg] = ['z', 'k', 'w'].map((id) => window.document.getElementById(id) as HTMLElement);
  (await import('../scoreboards/js/web-app')).installierenAnbieten(zeile, knopf, weg);
  const prompt = vi.fn(async () => ({ outcome: 'dismissed' }));
  const melden = () => window.dispatchEvent(Object.assign(new window.Event('beforeinstallprompt', { cancelable: true }), { prompt }));
  return { window, zeile, knopf, weg, prompt, melden };
}
const NEU = 'https://scoreboards.cuedesk.de/';

describe('Als App installieren', () => {
  test('erscheint erst, wenn der Browser es anbietet, und fragt ihn dann', async () => {
    const s = await seite(NEU);
    expect(s.zeile.hidden).toBe(true);
    s.melden();
    expect(s.zeile.hidden).toBe(false);
    s.knopf.click();
    expect(s.prompt).toHaveBeenCalledTimes(1);
    expect(s.zeile.hidden).toBe(true);
  });
  test('mit dem Kreuz bleibt er auf diesem Geraet weg', async () => {
    const s = await seite(NEU);
    s.melden();
    s.weg.click();
    expect(s.zeile.hidden).toBe(true);
    expect(s.prompt).not.toHaveBeenCalled();
    const wieder = await seite(NEU, { ...s.window.localStorage });
    wieder.melden();
    expect(wieder.zeile.hidden).toBe(true);
  });
  test('auf der alten Adresse nie', async () => {
    const s = await seite('https://daucoder2001.github.io/scoreboards/');
    s.melden();
    expect(s.zeile.hidden).toBe(true);
  });
});
