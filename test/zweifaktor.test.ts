import { describe, expect, test, vi } from 'vitest';
import { codePruefen, eintragName, geraetenameFehler, nurCodeZiffern, schluesselLesbar, zweifaktorFehler } from '../src/zweifaktor';

const geraete = [
  { id: 'a', name: 'Handy', seit: '2026-12-28T10:00:00Z' },
  { id: 'b', name: 'iPad', seit: '2026-12-28T10:05:00Z' }
];
const falsch = { message: 'Invalid TOTP code entered', code: 'mfa_verification_failed' };

describe('Zwei-Faktor-Anmeldung', () => {
  test('Code: nur 6 Ziffern, Leerzeichen aus der App stoeren nicht', () => {
    expect(nurCodeZiffern('123 456')).toBe('123456');
    expect(nurCodeZiffern('12a34567')).toBe('123456');
  });
  test('Schluessel in Vierergruppen', () => expect(schluesselLesbar('ABCDEFGHIJ')).toBe('ABCD EFGH IJ'));
  test('Geraetename nur einmal', () => {
    expect(geraetenameFehler(' ipad ', geraete)).toContain('gibt es schon');
    expect(geraetenameFehler('Laptop', geraete)).toBeNull();
  });

  test('Eintrag in der App traegt den Geraetenamen', () => {
    expect(eintragName('Handy', false)).toBe('CueDesk Handy');
    expect(eintragName(' iPad: Gen11 ', true)).toBe('CueDesk Test iPad Gen11');
  });

  test('findet das passende Geraet selbst', async () => {
    const versuch = vi.fn(async (id: string) => (id === 'b' ? null : falsch));
    expect(await codePruefen(geraete, versuch)).toBeNull();
    expect(versuch.mock.calls.map((c) => c[0])).toEqual(['a', 'b']);
  });
  test('nach dem richtigen Geraet ist Schluss', async () => {
    const versuch = vi.fn(async () => null);
    await codePruefen(geraete, versuch);
    expect(versuch).toHaveBeenCalledTimes(1);
  });
  test('kein Geraet passt; andere Fehler brechen sofort ab', async () => {
    expect(await codePruefen(geraete, async () => falsch)).toContain('Der Code stimmt nicht');
    const gesperrt = vi.fn(async () => ({ message: 'x', code: 'over_request_rate_limit' }));
    expect(await codePruefen(geraete, gesperrt)).toContain('Zu viele Versuche');
    expect(gesperrt).toHaveBeenCalledTimes(1);
    expect(await codePruefen([], async () => null)).toContain('kein Gerät');
  });
  test('unbekannte Fehler bleiben lesbar', () => expect(zweifaktorFehler({ message: 'Failed to fetch' })).toBe('Failed to fetch'));
});
