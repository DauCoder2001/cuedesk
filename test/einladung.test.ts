import { describe, expect, test } from 'vitest';
import { erneuteEinladung } from '../supabase/functions/einladung/erneut';

const ANGENOMMEN = '2026-11-07T07:17:10Z';

describe('Erneute Einladung derselben Adresse', () => {
  test('angenommen: nur die neuen Rollen, entzogene kommen nicht zurück', () => {
    const alt = { rollen: ['vereinsadmin'], person_id: 'p1', angenommen_am: ANGENOMMEN };
    expect(erneuteEinladung(alt, ['mitglied'], null)).toEqual({ rollen: ['mitglied'], person_id: null });
  });
  test('offen: Administrator bleibt, wenn jemand als Mitglied nachlädt', () => {
    const alt = { rollen: ['vereinsadmin'], person_id: null, angenommen_am: null };
    expect(erneuteEinladung(alt, ['mitglied'], 'p2')).toEqual({ rollen: ['vereinsadmin', 'mitglied'], person_id: 'p2' });
  });
  test('offen: Spieler bleibt, Rollen ohne Doppelte', () => {
    const alt = { rollen: ['mitglied'], person_id: 'p1', angenommen_am: null };
    expect(erneuteEinladung(alt, ['mitglied', 'vereinsadmin'], 'p2')).toEqual({ rollen: ['mitglied', 'vereinsadmin'], person_id: 'p1' });
  });
});
