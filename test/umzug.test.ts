import { afterEach, describe, expect, test, vi } from 'vitest';
import { auspacken, einpacken, hinweg, rueckweg, uebernehmen } from '../scoreboards/js/umzug';

const speicher = (inhalt: Record<string, string> = {}) => ({
  inhalt,
  get length() { return Object.keys(inhalt).length; },
  key: (i: number) => Object.keys(inhalt)[i] ?? null,
  getItem: (k: string) => inhalt[k] ?? null,
  setItem: (k: string, v: string) => void (inhalt[k] = v),
  removeItem: (k: string) => void delete inhalt[k]
});
const spiel = (owner: string, mehr = {}) => JSON.stringify({ player1: 'Jörg & Co #1', score1: 3, owner, ...mehr });
const protokoll = JSON.stringify([{ player1: 'A', player2: 'B', score1: 5, score2: 2 }]);
const training = JSON.stringify([{ spiel: 'rotation', kennung: 'k', zeit: 1, namen: ['A'], ids: [], ergebnis: '21', einzelheiten: '' }]);
const ALT = {
  boardId: 'alt',
  'cuedesk-scoreboard-tisch-1': spiel('alt'),
  'cuedesk-scoreboard-tisch-12': spiel('fremd'),
  'cuedesk-scoreboard-protokoll-tisch-1': protokoll,
  'cuedesk-training-protokoll-tisch-1': training,
  'cuedesk-training-einblenden': '1',
  'sb-test-auth-token': 'geheim',
  'cuedesk-offline-training': '1'
};
const anker = (adresse: string) => new URL(adresse).hash;

describe('Uebergabe der Spielstaende', () => {
  test('hin und zurueck: Spiele, Protokoll und Einstellung kommen an, sonst nichts', () => {
    const alt = speicher({ ...ALT });
    const hin = new URL(hinweg('/index_pool.html', '?table=12', 'abc'));
    expect(hin.origin + hin.pathname).toBe('https://daucoder2001.github.io/scoreboards/uebergabe.html');
    const zurueck = rueckweg(hin.search, alt);
    expect(zurueck.startsWith('https://scoreboards.cuedesk.de/index_pool.html?table=12#')).toBe(true);
    // Vor dem # steht nichts aus dem Speicher
    expect(zurueck.split('#')[0]).not.toContain('J');
    const neu = speicher();
    uebernehmen(neu, auspacken(anker(zurueck), 'abc') ?? {});
    const { 'sb-test-auth-token': _s, 'cuedesk-offline-training': _k, ...erwartet } = ALT;
    expect(neu.inhalt).toEqual(erwartet);
    expect(alt.inhalt).toEqual(ALT);
  });
  test('Vorhandenes bleibt, das Geraet der uebernommenen Spiele wird angepasst', () => {
    const neu = speicher({ boardId: 'neu', 'cuedesk-scoreboard-tisch-12': spiel('neu'), 'cuedesk-training-einblenden': '0' });
    uebernehmen(neu, ALT);
    expect(neu.inhalt.boardId).toBe('neu');
    expect(neu.inhalt['cuedesk-training-einblenden']).toBe('0');
    expect(neu.inhalt['cuedesk-scoreboard-tisch-12']).toBe(spiel('neu'));
    expect(JSON.parse(neu.inhalt['cuedesk-scoreboard-tisch-1']).owner).toBe('neu');
  });
  test('fremde, kaputte und unbekannte Angaben werden nicht angenommen', () => {
    const paket = `#uebergabe=${einpacken(speicher({ ...ALT }), 'abc')}`;
    expect(auspacken(paket, null)).toBeNull();
    expect(auspacken(paket, 'anderer')).toBeNull();
    expect(auspacken('#uebergabe=%7Bkaputt', 'abc')).toBeNull();
    const neu = speicher();
    uebernehmen(neu, { 'cuedesk-scoreboard-tisch-1': 'kaputt', 'cuedesk-scoreboard-protokoll-tisch-1': '{}', 'cuedesk-training-protokoll-tisch-1': '[{}]', 'sb-x-auth-token': 'y', 'cuedesk-training-einblenden': 'ja' });
    expect(neu.inhalt).toEqual({});
  });
  test('unbekannte Seite fuehrt zur Startseite, ein falscher Tisch entfaellt', () => {
    expect(new URL(hinweg('/', '?table=x', 'a')).searchParams.get('seite')).toBe('index.html');
    expect(rueckweg('?seite=//boese.example&table=1%23&lauf=a', speicher()).split('#')[0]).toBe('https://scoreboards.cuedesk.de/index.html');
  });
  test('passt nicht alles hinein, gehen laufende Spiele vor', () => {
    const voll = speicher({ 'cuedesk-scoreboard-protokoll-tisch-1': JSON.stringify([{ player1: 'x'.repeat(2000) }]), 'cuedesk-scoreboard-tisch-1': spiel('a') });
    const werte = auspacken(`#uebergabe=${einpacken(voll, 'a', 1000)}`, 'a');
    expect(Object.keys(werte ?? {})).toEqual(['cuedesk-scoreboard-tisch-1']);
  });
});

describe('Ablauf beim Oeffnen', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  async function oeffnen(o: { host?: string; hash?: string; app?: boolean; netz?: boolean; lokal?: Record<string, string>; tab?: Record<string, string> }) {
    vi.stubEnv('VITE_NUR_OFFLINE', '1');
    vi.resetModules();
    const lokal = speicher(o.lokal);
    const tab = speicher(o.tab);
    const replace = vi.fn();
    const replaceState = vi.fn();
    vi.stubGlobal('localStorage', lokal);
    vi.stubGlobal('sessionStorage', tab);
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('fetch', vi.fn(async () => { if (o.netz === false) throw new Error('Netz'); return { ok: true }; }));
    vi.stubGlobal('window', {
      location: { hostname: o.host ?? 'scoreboards.cuedesk.de', hash: o.hash ?? '', pathname: '/index141.html', search: '', replace },
      history: { replaceState },
      matchMedia: (q: string) => ({ matches: !!o.app && q.includes('fullscreen') })
    });
    const m = await import('../scoreboards/js/umzug');
    const fertig = await Promise.race([m.umzugPruefen().then(() => true), new Promise((f) => setTimeout(() => f(false), 30))]);
    return { fertig, replace, replaceState, lokal: lokal.inhalt, tab: tab.inhalt };
  }

  test('erstes Oeffnen verlaesst die Seite Richtung alte Adresse', async () => {
    const r = await oeffnen({});
    expect(r.fertig).toBe(false);
    expect(r.replace.mock.calls[0][0]).toContain(`uebergabe.html?lauf=${r.tab['cuedesk-umzug-lauf']}&seite=index141.html`);
  });
  test('kein Umweg: schon erledigt, als App, ohne Netz, auf der alten Adresse', async () => {
    for (const o of [{ lokal: { 'cuedesk-umzug-erledigt': 'x' } }, { app: true }, { netz: false }, { host: 'daucoder2001.github.io' }]) {
      const r = await oeffnen(o);
      expect(r.fertig).toBe(true);
      expect(r.replace).not.toHaveBeenCalled();
    }
    expect((await oeffnen({ netz: false })).lokal).toEqual({});
  });
  test('Rueckkehr: uebernehmen, merken, Adresse saeubern', async () => {
    const r = await oeffnen({ hash: `#uebergabe=${einpacken(speicher({ ...ALT }), 'abc')}`, tab: { 'cuedesk-umzug-lauf': 'abc' } });
    expect(r.fertig).toBe(true);
    expect(r.lokal['cuedesk-scoreboard-tisch-1']).toBe(ALT['cuedesk-scoreboard-tisch-1']);
    expect(r.lokal['cuedesk-umzug-erledigt']).toBeTruthy();
    expect(r.replaceState).toHaveBeenCalledWith(null, '', '/index141.html');
    expect(r.tab).toEqual({});
  });
  test('untergeschobenes Paket: nichts uebernehmen', async () => {
    const r = await oeffnen({ hash: `#uebergabe=${einpacken(speicher({ ...ALT }), 'abc')}` });
    expect(r.lokal).toEqual({});
    expect(r.replace).not.toHaveBeenCalled();
  });
});
