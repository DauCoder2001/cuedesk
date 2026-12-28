import { describe, expect, test } from 'vitest';
import { MODUS_ERKLAERUNG, MODUS_OFFEN_TEXT, MODUS_TEXT, modusName, modusTooltip } from '../src/modus-text';
import { KO_MAX, weiterOptionen } from '../src/ko';
import { dkoEndrunde } from '../src/doppelko';

describe('Namen und Erklaerungen der Modi', () => {
  test('Namen ohne Klammern', () => {
    for (const name of [...Object.values(MODUS_TEXT), MODUS_OFFEN_TEXT]) expect(name).not.toContain('(');
    expect(modusName('einzelgruppe')).toBe('Eine Gruppe');
    expect(modusName('offen')).toBe('Am Turniertag festlegen');
  });

  test('die Zahlen in den Texten stimmen mit der Berechnung', () => {
    expect(weiterOptionen(KO_MAX, 2)).toEqual([2, 4, 8]);
    expect(weiterOptionen(KO_MAX, 4)).toEqual([1, 2, 4]);
    expect(MODUS_ERKLAERUNG['gruppen-ko']).toContain('Bei 2 Gruppen kommen je 2, 4 oder 8 weiter, bei 4 Gruppen je 1, 2 oder 4. 6 bis 32');
    expect([dkoEndrunde(23), dkoEndrunde(24)]).toEqual([4, 8]);
    expect(MODUS_ERKLAERUNG['doppel-ko']).toContain('8 bis 64 Teilnehmer');
  });

  test('Tooltip: nur die angebotenen Modi, je eine Zeile', () => {
    expect(modusTooltip(['einzelgruppe', 'teamvergleich'])).toBe(
      'Eine Gruppe: Jeder gegen jeden. 3 bis 12 Teilnehmer.\nTeamvergleich: Team gegen Team im Mosconi-Format.'
    );
  });
});
