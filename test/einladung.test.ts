import { describe, expect, test } from 'vitest';
import { erneuteEinladung } from '../supabase/functions/einladung/erneut';
import { hinweisMail, hinweisNoetig, kontoVorhandenText, sichereAdresse } from '../supabase/functions/einladung/hinweis';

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

describe('Hinweis-Mail bei vorhandenem Konto', () => {
  test('nur wer neu in den Verein kommt', () => {
    expect(hinweisNoetig(0, 2)).toBe(true);
    expect(hinweisNoetig(1, 2)).toBe(false);
    expect(hinweisNoetig(0, 0)).toBe(false);
  });
  test('nur eigene Adressen kommen in die Mail', () => {
    expect(sichereAdresse('https://app.cuedesk.de/')).toBe('https://app.cuedesk.de/');
    expect(sichereAdresse('https://app.cuedesk.de.boese.example/')).toBeNull();
    expect(sichereAdresse(undefined)).toBeNull();
  });
  test('Produktion: ohne Kennung, Vereinsname entschärft', () => {
    const mail = hinweisMail('A & <b>B</b>\r\nBcc: x', 'https://app.cuedesk.de/', '');
    expect(mail.absender).toBe('CueDesk');
    expect(mail.betreff).toBe('Neuer Zugang bei CueDesk');
    expect(mail.html).toContain('A &amp; &lt;b&gt;B&lt;/b&gt; Bcc: x');
    expect(mail.html).toContain('<a href="https://app.cuedesk.de/">Zu CueDesk</a>');
    expect(mail.html + mail.text).not.toContain('Test-System');
  });
  test('Test-System: gekennzeichnet, ohne Adresse kein Link', () => {
    const mail = hinweisMail('MyCueDesk', null, 'TEST');
    expect(mail.absender).toBe('CueDesk-Test');
    expect(mail.betreff).toBe('[TEST] Neuer Zugang bei CueDesk');
    expect(mail.text).toContain('Test-System');
    expect(mail.html).not.toContain('<a ');
  });
  test('Meldung nennt den Stand der Mail', () => {
    expect(kontoVorhandenText('verschickt')).toContain('ist unterwegs');
    expect(kontoVorhandenText('nicht_noetig')).toContain('nicht verschickt');
    expect(kontoVorhandenText('fehler')).toContain('sag selbst Bescheid');
  });
});
