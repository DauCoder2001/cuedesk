import { ANMELDUNG_OHNE_VERBINDUNG, istVerbindungsfehler } from './mandanten';

// Links aus den Mails fuehren auf CueDesk selbst (docs/Mailvorlagen.md):
// ?bestaetigen=<Einmalcode>&art=<invite|email|email_change>. Eingeloest wird
// der Code erst mit dem Knopf auf der Seite, damit ein Mailfilter, der Links
// vorab oeffnet, ihn nicht verbraucht.

export type BestaetigungsArt = 'invite' | 'email' | 'email_change';
export type Bestaetigung = { code: string; art: BestaetigungsArt };

const ARTEN: BestaetigungsArt[] = ['invite', 'email', 'email_change'];

export function bestaetigungAusSuche(suche: string): Bestaetigung | null {
  const teile = new URLSearchParams(suche);
  const code = (teile.get('bestaetigen') ?? '').trim();
  const art = ARTEN.find((a) => a === teile.get('art'));
  return code && art ? { code, art } : null;
}

// Adresse ohne den Einmalcode, andere Angaben bleiben stehen
export function sucheOhneBestaetigung(suche: string): string {
  const teile = new URLSearchParams(suche);
  teile.delete('bestaetigen');
  teile.delete('art');
  const rest = teile.toString();
  return rest ? `?${rest}` : '';
}

export const BESTAETIGUNG_TEXTE: Record<BestaetigungsArt, { titel: string; text: string; knopf: string; tipp: string; fremd: string }> = {
  invite: {
    titel: 'Willkommen bei CueDesk',
    text: 'Dein Verein hat dich eingeladen. Mit einem Klick ist dein Zugang eingerichtet.',
    knopf: 'Einladung annehmen',
    tipp: 'Richtet deinen Zugang ein und meldet dich an',
    fremd: 'Du kennst den Verein nicht? Dann schließe diese Seite einfach.'
  },
  email: {
    titel: 'Anmeldung bei CueDesk',
    text: 'Klicke auf „Anmelden“, dann bist du drin.',
    knopf: 'Anmelden',
    tipp: 'Mit dem Link aus der E-Mail anmelden',
    fremd: 'Du hast keine Anmeldung angefordert? Dann schließe diese Seite einfach.'
  },
  email_change: {
    titel: 'Neue E-Mail-Adresse',
    text: 'Bestätige hier den Wechsel deiner E-Mail-Adresse. Er gilt erst, wenn du ihn aus beiden Mails bestätigt hast.',
    knopf: 'Wechsel bestätigen',
    tipp: 'Bestätigt den Wechsel für die Mail, aus der du kommst',
    fremd: 'Du hast keinen Wechsel angefordert? Dann schließe diese Seite und sag deinem Verein Bescheid.'
  }
};

export function linkVerbraucht(fehler: { code?: string; message: string }): boolean {
  return fehler.code === 'otp_expired' || /has expired|is invalid/i.test(fehler.message);
}

export function bestaetigungsFehlerText(text: string): string {
  return istVerbindungsfehler(text)
    ? ANMELDUNG_OHNE_VERBINDUNG
    : `Das hat nicht geklappt. Bitte in ein paar Minuten noch einmal versuchen. (${text})`;
}

// Text auf der Seite "Link gilt nicht mehr"
export function verbrauchtText(art: BestaetigungsArt, angemeldetAls: string | null): string {
  const grund = 'Der Link wurde schon benutzt oder ist abgelaufen.';
  if (art === 'email_change') {
    return `${grund} Welche Adresse gilt, steht unter „Mein Konto“. Dort kannst du den Wechsel noch einmal starten.`;
  }
  if (angemeldetAls) return `${grund} Du bist hier aber schon angemeldet als ${angemeldetAls}.`;
  return `${grund} Fordere mit deiner E-Mail-Adresse einen neuen Anmeldelink an.`;
}
