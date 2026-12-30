import { JSDOM } from 'jsdom';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const HTML = '<button id="trainingKnopf" hidden></button><ul><li data-nur-offline hidden>Hilfe</li></ul>';

describe('Training in den Offline-Scoreboards', () => {
  let fenster: JSDOM;
  const laden = async (nurOffline: string) => {
    vi.stubEnv('VITE_NUR_OFFLINE', nurOffline);
    vi.resetModules();
    return import('../scoreboards/js/offline-schalter');
  };
  beforeEach(() => {
    fenster = new JSDOM(HTML, { url: 'https://scoreboards.cuedesk.de/' });
    vi.stubGlobal('document', fenster.window.document);
    vi.stubGlobal('localStorage', fenster.window.localStorage);
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const knopf = () => fenster.window.document.getElementById('trainingKnopf') as HTMLButtonElement;

  test('am Anfang aus, auch wenn die Konsole frueher eingeschaltet hatte', async () => {
    localStorage.setItem('cuedesk-offline-training', '1');
    expect((await laden('1')).trainingEingeblendet()).toBe(false);
  });
  test('Knopf schaltet um und sagt, was er als Naechstes tut', async () => {
    const m = await laden('1');
    m.trainingKnopfEinrichten();
    expect(knopf().hidden).toBe(false);
    expect(knopf().textContent).toBe('Training einblenden');
    knopf().click();
    expect(m.trainingEingeblendet()).toBe(true);
    expect(knopf().textContent).toBe('Training ausblenden');
    knopf().click();
    expect(m.trainingEingeblendet()).toBe(false);
    expect(fenster.window.document.querySelector<HTMLElement>('[data-nur-offline]')?.hidden).toBe(false);
  });
  test('mit CueDesk verbunden bleiben Knopf und Hilfetext verborgen', async () => {
    (await laden('')).trainingKnopfEinrichten();
    expect(knopf().hidden).toBe(true);
    expect(fenster.window.document.querySelector<HTMLElement>('[data-nur-offline]')?.hidden).toBe(true);
  });
  test('gesperrter Speicher: aus, ohne Fehler', async () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } });
    const m = await laden('1');
    m.trainingEinblenden(true);
    expect(m.trainingEingeblendet()).toBe(false);
  });
});
