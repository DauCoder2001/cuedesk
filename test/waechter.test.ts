import { describe, expect, test } from 'vitest';
import { DATENBANK_GRENZE_BYTES, SICHERUNG_HOECHSTENS_TAGE, SICHERUNG_HOECHSTENS_TAGE_TEST } from '../src/mandanten';
import {
  GRENZE_BYTES,
  HOECHSTENS_STUNDEN,
  SICHERUNG_STUNDEN_TEST,
  faelligeMail,
  mailText,
  merkmal,
  pruefen
} from '../supabase/functions/waechter/pruefung';
import type { Lage } from '../supabase/functions/waechter/pruefung';

const jetzt = new Date('2026-12-29T05:00:00Z');
const gut: Lage = {
  sicherung: { zeit: '2026-12-28T10:30:00Z', erfolg: true },
  rating_lauf: { status: 'succeeded', start: '2026-12-29T02:30:00Z' },
  rating_ergebnis: { zeit: '2026-12-29T02:30:02Z', erfolg: true },
  aufgaben: [{ name: 'fristen-loeschen', status: 'succeeded', start: '2026-12-29T03:45:00Z' }],
  groesse_bytes: 31 * 1024 * 1024,
  letzte_mail: null
};
const stand = (aenderung: Partial<Lage>, test = false) => merkmal(pruefen({ ...gut, ...aenderung }, jetzt, test));
const problem = (aenderung: Partial<Lage>) => pruefen({ ...gut, ...aenderung }, jetzt, false).find((p) => p.problem)?.problem;

describe('Ueberwachung: Pruefung', () => {
  test('alles in Ordnung', () => expect(stand({})).toBe('ok'));

  test('Sicherung: fehlt, fehlgeschlagen, zu alt', () => {
    expect(stand({ sicherung: null })).toBe('sicherung');
    expect(stand({ sicherung: { zeit: '2026-12-28T10:30:00Z', erfolg: false } })).toBe('sicherung');
    // Der Lauf vom 28. ist ausgefallen
    expect(problem({ sicherung: { zeit: '2026-12-27T10:30:00Z', erfolg: true } })).toBe('Die letzte Sicherung ist 42 Stunden alt (27.12.2026, 11:30).');
    // Test-Datenbank: nur montags
    expect(stand({ sicherung: { zeit: '2026-12-21T10:30:00Z', erfolg: true } }, true)).toBe('ok');
    expect(stand({ sicherung: { zeit: '2026-12-20T10:30:00Z', erfolg: true } }, true)).toBe('sicherung');
  });

  test('Rating: angestossen reicht nicht, das Ergebnis zaehlt', () => {
    expect(problem({ rating_ergebnis: { zeit: '2026-12-28T02:30:02Z', erfolg: true } })).toContain('kein Ergebnis gemeldet');
    expect(problem({ rating_ergebnis: null })).toContain('kein Ergebnis gemeldet');
    expect(problem({ rating_ergebnis: { zeit: '2026-12-29T02:30:02Z', erfolg: false } })).toContain('Berechnung');
    expect(problem({ rating_lauf: { status: 'failed', start: '2026-12-29T02:30:00Z' } })).toContain('nicht starten');
    expect(problem({ rating_lauf: { status: 'succeeded', start: '2026-12-27T02:30:00Z' } })).toContain('nicht gelaufen');
    expect(problem({ rating_lauf: null })).toContain('nicht gelaufen');
  });

  test('Aufgaben: fehlgeschlagen oder ausgeblieben, eine neue ohne Lauf zaehlt nicht', () => {
    const mit = (status: string, start: string | null) => stand({ aufgaben: [{ name: 'fristen-loeschen', status, start }] });
    expect(mit('failed', '2026-12-29T03:45:00Z')).toBe('aufgaben');
    expect(mit('succeeded', '2026-12-27T03:45:00Z')).toBe('aufgaben');
    expect(mit('starting', null)).toBe('aufgaben');
    expect(mit('nie', null)).toBe('ok');
  });

  test('Datenbank ueber 80 %', () => {
    expect(stand({ groesse_bytes: 0.8 * GRENZE_BYTES })).toBe('ok');
    expect(problem({ groesse_bytes: 0.85 * GRENZE_BYTES })).toContain('(425 MB, 85 %)');
  });

  test('gleiche Grenzen wie in der Konsole', () => {
    expect(GRENZE_BYTES).toBe(DATENBANK_GRENZE_BYTES);
    expect(HOECHSTENS_STUNDEN).toBe(SICHERUNG_HOECHSTENS_TAGE * 24);
    expect(SICHERUNG_STUNDEN_TEST).toBe(SICHERUNG_HOECHSTENS_TAGE_TEST * 24);
  });
});

describe('Ueberwachung: wann eine Mail kommt', () => {
  const am = (tag: string, text: string) => ({ zeit: `2026-12-${tag}T05:00:01Z`, text });
  test('neu sofort, danach woechentlich', () => {
    expect(faelligeMail('rating', null, jetzt)).toBe('warnung');
    expect(faelligeMail('rating', am('10', 'ok'), jetzt)).toBe('warnung');
    expect(faelligeMail('rating', am('28', 'rating'), jetzt)).toBeNull();
    expect(faelligeMail('rating', am('23', 'rating'), jetzt)).toBeNull();
    expect(faelligeMail('rating', am('22', 'rating'), jetzt)).toBe('erinnerung');
    expect(faelligeMail('rating,sicherung', am('28', 'rating'), jetzt)).toBe('warnung');
  });
  test('behoben: eine Entwarnung', () => {
    expect(faelligeMail('ok', am('28', 'rating'), jetzt)).toBe('entwarnung');
    expect(faelligeMail('ok', am('28', 'ok'), jetzt)).toBeNull();
  });
  test('Lebenszeichen: einmal je Monat, nach deutscher Zeit', () => {
    expect(faelligeMail('ok', null, jetzt)).toBe('lebenszeichen');
    expect(faelligeMail('ok', am('28', 'ok'), new Date('2026-12-31T05:00:00Z'))).toBeNull();
    expect(faelligeMail('ok', am('28', 'ok'), new Date('2027-01-01T05:00:00Z'))).toBe('lebenszeichen');
  });
});

test('Mailtext: Problem mit Rat, der Rest als in Ordnung', () => {
  const punkte = pruefen({ ...gut, sicherung: { zeit: '2026-12-27T10:30:00Z', erfolg: true } }, jetzt, false);
  const mail = mailText('warnung', punkte);
  expect(mail.betreff).toBe('CueDesk-Warnung: Sicherung');
  expect(mail.text).toContain('Sicherung: Die letzte Sicherung ist 42 Stunden alt (27.12.2026, 11:30).\n  Was tun: Bei GitHub');
  expect(mail.text).toContain('In Ordnung: Rating (zuletzt 29.12.2026, 03:30), Nächtliche Aufgaben, Datenbank (31 MB, 6 %)');
  expect(mailText('lebenszeichen', pruefen(gut, jetzt, false)).betreff).toBe('CueDesk: alles in Ordnung');
});
