import { describe, expect, test } from 'vitest';
import {
  adresseAusName,
  aenderungText,
  anmeldeFehlerText,
  einladungText,
  einladungsMarke,
  fehlerText,
  groesseText,
  homepageLink,
  ratingWarnung,
  sicherungsWarnung,
  ueberwachungsWarnung,
  webAdresseEingabe
} from '../src/mandanten';

describe('Web-Adresse und Homepage', () => {
  test('beim Tippen umgeschrieben, Bindestrich am Ende bleibt', () => {
    expect(webAdresseEingabe('Am Schützenplatz')).toBe('am-schuetzenplatz');
    expect(webAdresseEingabe('pbc ')).toBe('pbc-');
    expect(webAdresseEingabe('  Bassum')).toBe('bassum');
  });
  test('Homepage bekommt https://', () => {
    expect(homepageLink('www.pbc-bassum.de')).toBe('https://www.pbc-bassum.de');
    expect(homepageLink('http://alt.de')).toBe('http://alt.de');
    expect(homepageLink('  ')).toBe('');
  });
});

describe('Konsole: Ergebnis einer Einladung', () => {
  test('nur ohne Konto heißt es „verschickt“', () => {
    expect(einladungText('verschickt', 'a@b.de')).toBe(
      'Einladung an a@b.de verschickt. Kommt nichts an, bitte die Schreibweise prüfen.'
    );
  });
  test('Konto vorhanden: Rolle ja, Mail nein', () => {
    expect(einladungText('konto_mit_rolle', 'a@b.de')).toBe(
      'Zu a@b.de gibt es schon ein Konto. Es ist jetzt Vereins-Administrator, eine Mail wurde nicht verschickt.'
    );
  });
  test('Konto vorhanden: Hinweis-Mail unterwegs oder gescheitert', () => {
    expect(einladungText('konto_mit_rolle', 'a@b.de', 'verschickt')).toBe(
      'Zu a@b.de gibt es schon ein Konto. Es ist jetzt Vereins-Administrator, eine Mail mit dem Hinweis ist unterwegs.'
    );
    expect(einladungText('konto_mit_rolle', 'a@b.de', 'fehler')).toContain('Bitte sag selbst Bescheid.');
    expect(einladungText('konto_mit_rolle', 'a@b.de', 'nicht_noetig')).toContain('nicht verschickt');
  });
  test('Konto vorhanden, Rolle nicht vergeben', () => {
    expect(einladungText('konto_ohne_rolle', 'a@b.de')).toBe(
      'Zu a@b.de gibt es schon ein Konto. Es ist aber nicht Vereins-Administrator geworden, und eine Mail wurde nicht verschickt.'
    );
  });
});

describe('Marke „eingeladen am“', () => {
  const am = '2026-12-29T11:13:45Z';
  test('in den ersten drei Tagen ohne Warnung', () => {
    const m = einladungsMarke(am, new Date('2027-01-01T11:13:44Z'));
    expect(m.text).toBe('eingeladen am 29.12.');
    expect(m.warnung).toBe(false);
  });
  test('ab drei Tagen Warnung mit Hinweis auf die Schreibweise', () => {
    const m = einladungsMarke(am, new Date('2027-01-01T11:13:45Z'));
    expect(m.warnung).toBe(true);
    expect(m.tipp).toContain('29.12.2026');
    expect(m.tipp).toContain('Schreibweise');
  });
  test('ohne Einladung nur „eingeladen“', () => {
    expect(einladungsMarke(null)).toMatchObject({ text: 'eingeladen', warnung: false });
  });
});

describe('Protokoll: Verein geändert', () => {
  test('nennt nur geänderte Felder', () => {
    const details = {
      name: 'PBC Bassum',
      vorher: { name: 'PBC Bassum', kurzname: 'Bassum', slug: 'bassum', test: false },
      nachher: { name: 'PBC Bassum', kurzname: 'PBC', slug: 'bassum', test: true }
    };
    expect(aenderungText(details)).toBe('Kurzname: Bassum → PBC · Test-Verein: nein → ja');
  });
  test('ohne Änderung leer', () => {
    const gleich = { name: 'A', kurzname: 'A', slug: 'a', test: false };
    expect(aenderungText({ vorher: gleich, nachher: gleich })).toBe('');
  });
  test('neue Felder: leer gegen fehlend zählt nicht als Änderung', () => {
    expect(
      aenderungText({ vorher: { ort: null, plz: null }, nachher: { ort: 'Bassum', plz: null, strasse: null } })
    ).toBe('Ort: – → Bassum');
  });
});

describe('Adresse aus dem Vereinsnamen', () => {
  test('Umlaute, Leer- und Sonderzeichen', () => {
    expect(adresseAusName('B&W Verden')).toBe('b-w-verden');
    expect(adresseAusName('BC Grün-Weiß Süd 1911 e.V.')).toBe('bc-gruen-weiss-sued-1911-e-v');
  });

  test('passt zur Regel der Datenbank (2 bis 30 Zeichen)', () => {
    const lang = adresseAusName('Billardverein Musterstadt von 1927 und Umgebung');
    expect(lang.length).toBeLessThanOrEqual(30);
    expect(lang).toMatch(/^[a-z0-9-]{2,30}$/);
    expect(lang.endsWith('-')).toBe(false);
  });
});


describe('Konsole: Warnungen', () => {
  const jetzt = new Date('2026-09-25T10:00:00Z');

  test('Sicherung', () => {
    expect(sicherungsWarnung(null, jetzt)).toContain('noch keine Meldung');
    expect(sicherungsWarnung({ zeit: '2026-09-21T03:30:00Z', erfolg: false }, jetzt)).toContain('fehlgeschlagen');
    // taeglich (Produktion): nach 36 Stunden ohne Meldung
    expect(sicherungsWarnung({ zeit: '2026-09-23T16:00:00Z', erfolg: true }, jetzt)).toBe('Die letzte Sicherung ist 42 Stunden alt.');
    expect(sicherungsWarnung({ zeit: '2026-09-24T03:30:00Z', erfolg: true }, jetzt)).toBeNull();
    expect(sicherungsWarnung({ zeit: '2026-09-21T03:30:00Z', erfolg: true }, jetzt)).toBe('Die letzte Sicherung ist 4 Tage alt.');
    // montags (Testfassung): nach 8 Tagen
    expect(sicherungsWarnung({ zeit: '2026-09-21T03:30:00Z', erfolg: true }, jetzt, 8)).toBeNull();
    expect(sicherungsWarnung({ zeit: '2026-09-14T03:30:00Z', erfolg: true }, jetzt, 8)).toBe('Die letzte Sicherung ist 11 Tage alt.');
  });

  test('Rating: der juengste Lauf zaehlt', () => {
    const laeufe = [
      { status: 'failed', start: '2026-09-21T02:30:00Z' },
      { status: 'succeeded', start: '2026-09-25T02:30:00Z' }
    ];
    expect(ratingWarnung(laeufe, jetzt)).toBeNull();
    expect(ratingWarnung([{ status: 'failed', start: '2026-09-25T02:30:00Z' }], jetzt)).toContain('fehlgeschlagen');
    expect(ratingWarnung([{ status: 'succeeded', start: '2026-09-21T02:30:00Z' }], jetzt)).toContain('mehr als zwei Tagen');
    expect(ratingWarnung([], jetzt)).toContain('noch nie');
  });

  test('Rating: das gemeldete Ergebnis zaehlt mit', () => {
    const lauf = [{ status: 'succeeded', start: '2026-09-25T02:30:00Z' }];
    expect(ratingWarnung(lauf, jetzt, { zeit: '2026-09-25T02:30:03Z', erfolg: true })).toBeNull();
    expect(ratingWarnung(lauf, jetzt, { zeit: '2026-09-25T02:30:03Z', erfolg: false })).toContain('Berechnung');
    expect(ratingWarnung(lauf, jetzt, { zeit: '2026-09-24T02:30:03Z', erfolg: true })).toContain('kein Ergebnis');
    expect(ratingWarnung(lauf, new Date('2026-09-25T02:31:00Z'), { zeit: '2026-09-24T02:30:03Z', erfolg: true })).toBeNull();
  });

  test('Ueberwachung', () => {
    const ok = { zeit: '2026-09-25T05:00:00Z', erfolg: true, text: 'ok' };
    expect(ueberwachungsWarnung(null, null, jetzt)).toContain('noch nie');
    expect(ueberwachungsWarnung(ok, null, jetzt)).toBeNull();
    expect(ueberwachungsWarnung({ ...ok, zeit: '2026-09-23T05:00:00Z' }, null, jetzt)).toContain('36 Stunden');
    expect(ueberwachungsWarnung(ok, { zeit: ok.zeit, erfolg: false }, jetzt)).toContain('nicht versenden');
    expect(ueberwachungsWarnung({ ...ok, erfolg: false, text: 'aufgaben,sicherung' }, null, jetzt)).toBe('Auffällig: nächtliche Aufgaben, Sicherung');
  });

  test('Groesse lesbar', () => {
    expect(groesseText(17058963)).toBe('16,3 MB');
    expect(groesseText(512)).toBe('512 B');
    expect(groesseText(null)).toBe('–');
  });

  test('Verbindungsfehler verstaendlich melden', () => {
    expect(fehlerText('TypeError: Failed to fetch')).toBe('Keine Verbindung zum Server. Bitte die Seite neu laden.');
    expect(fehlerText('TypeError: Load failed')).toBe('Keine Verbindung zum Server. Bitte die Seite neu laden.');
    expect(fehlerText('permission denied')).toBe('permission denied');
  });
  test('Anmeldeseite nennt den Browser als mögliche Ursache', () => {
    expect(anmeldeFehlerText('NetworkError when attempting to fetch resource.')).toContain('blockiert hier eine Erweiterung');
    expect(anmeldeFehlerText('Failed to fetch')).toContain('Keine Verbindung zum Server.');
    expect(anmeldeFehlerText('Email rate limit exceeded')).toBe('Email rate limit exceeded');
  });
});
