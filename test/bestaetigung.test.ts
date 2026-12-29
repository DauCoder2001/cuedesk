import { describe, expect, test } from 'vitest';
import {
  bestaetigungAusSuche,
  bestaetigungsFehlerText,
  linkVerbraucht,
  sucheOhneBestaetigung,
  verbrauchtText
} from '../src/bestaetigung';
import { ANMELDUNG_OHNE_VERBINDUNG } from '../src/mandanten';

describe('Links aus den Mails', () => {
  test('Einmalcode und Art aus der Adresse', () => {
    expect(bestaetigungAusSuche('?bestaetigen=abc123&art=invite')).toEqual({ code: 'abc123', art: 'invite' });
    expect(bestaetigungAusSuche('?bestaetigen=abc123&art=email')).toEqual({ code: 'abc123', art: 'email' });
    expect(bestaetigungAusSuche('?bestaetigen=abc123&art=email_change')).toEqual({ code: 'abc123', art: 'email_change' });
  });
  test('unvollstaendig oder unbekannt: normale Seite', () => {
    expect(bestaetigungAusSuche('')).toBeNull();
    expect(bestaetigungAusSuche('?bestaetigen=&art=invite')).toBeNull();
    expect(bestaetigungAusSuche('?bestaetigen=abc123')).toBeNull();
    expect(bestaetigungAusSuche('?bestaetigen=abc123&art=recovery')).toBeNull();
    expect(bestaetigungAusSuche('?anmeldung=t1')).toBeNull();
  });
  test('der Einmalcode verschwindet aus der Adresse, anderes bleibt', () => {
    expect(sucheOhneBestaetigung('?bestaetigen=abc123&art=invite')).toBe('');
    expect(sucheOhneBestaetigung('?anmeldung=t1&bestaetigen=abc123&art=email')).toBe('?anmeldung=t1');
  });
});

describe('Bestaetigung klappt nicht', () => {
  test('verbrauchter Link oder anderer Fehler', () => {
    expect(linkVerbraucht({ code: 'otp_expired', message: 'x' })).toBe(true);
    expect(linkVerbraucht({ message: 'Email link is invalid or has expired' })).toBe(true);
    expect(linkVerbraucht({ message: 'Failed to fetch' })).toBe(false);
  });
  test('Texte', () => {
    expect(bestaetigungsFehlerText('Failed to fetch')).toBe(ANMELDUNG_OHNE_VERBINDUNG);
    expect(bestaetigungsFehlerText('rate limit')).toContain('rate limit');
    expect(verbrauchtText('invite', null)).toContain('neuen Anmeldelink');
    expect(verbrauchtText('email', 'a@b.de')).toContain('schon angemeldet als a@b.de');
    expect(verbrauchtText('email_change', 'a@b.de')).toContain('Mein Konto');
  });
});
