// Hilfen fuer mehrere Vereine (docs/Mandanten.md). Reine Rechnung, getestet in
// test/mandanten.test.ts.

// Adresse (slug) aus dem Vereinsnamen: klein, ohne Umlaute, Bindestriche statt
// Leerzeichen, hoechstens 30 Zeichen - wie es die Datenbank verlangt.
export function adresseAusName(name: string): string {
  return name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/g, '');
}

// Beim Tippen der Web-Adresse: wie adresseAusName, aber ein Bindestrich am
// Ende bleibt stehen, sonst liesse sich "pbc-" nie weitertippen.
export function webAdresseEingabe(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/g, '')
    .slice(0, 30);
}

// Homepage als Link: "www.verein.de" -> "https://www.verein.de"; leer bleibt leer
export function homepageLink(text: string): string {
  const t = text.trim();
  if (!t) return '';
  return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

// ---------- Konsole: Ergebnis einer Einladung ----------

// Hat die Adresse schon ein Konto, verschickt die Serverfunktion keine
// Einladung, aber eine Hinweis-Mail, wenn das Konto neu in den Verein kommt.
// Ob die Rolle da ist, sieht die Konsole danach in der Datenbank nach.
export type EinladungsErgebnis = 'verschickt' | 'konto_mit_rolle' | 'konto_ohne_rolle';

// Angabe "hinweis" der Serverfunktion (supabase/functions/einladung/hinweis.ts)
export type HinweisMail = 'verschickt' | 'nicht_noetig' | 'fehler';

export function einladungText(ergebnis: EinladungsErgebnis, adresse: string, hinweis?: HinweisMail): string {
  if (ergebnis === 'verschickt') return `Einladung an ${adresse} verschickt. Kommt nichts an, bitte die Schreibweise prüfen.`;
  const konto = `Zu ${adresse} gibt es schon ein Konto.`;
  if (ergebnis === 'konto_mit_rolle') {
    const mail =
      hinweis === 'verschickt'
        ? 'eine Mail mit dem Hinweis ist unterwegs.'
        : hinweis === 'fehler'
          ? 'die Hinweis-Mail ließ sich aber nicht verschicken. Bitte sag selbst Bescheid.'
          : 'eine Mail wurde nicht verschickt.';
    return `${konto} Es ist jetzt Vereins-Administrator, ${mail}`;
  }
  return `${konto} Es ist aber nicht Vereins-Administrator geworden, und eine Mail wurde nicht verschickt.`;
}

// ---------- Konten und Rollen: eingeladen, aber noch nie angemeldet ----------

// CueDesk erfaehrt nicht, ob eine Mail ankam (Unzustellbar-Meldungen gehen ans
// Absender-Postfach). Nach drei Tagen ohne Anmeldung faellt das Konto deshalb auf.
export const EINLADUNG_WARNUNG_TAGE = 3;

export function einladungsMarke(eingeladenAm: string | null, jetzt: Date = new Date()): { text: string; warnung: boolean; tipp: string } {
  if (!eingeladenAm) return { text: 'eingeladen', warnung: false, tipp: 'Hat sich noch nie angemeldet.' };
  const am = new Date(eingeladenAm);
  const tag = am.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
  const datum = am.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const warnung = jetzt.getTime() - am.getTime() >= EINLADUNG_WARNUNG_TAGE * TAG_MS;
  return {
    text: `eingeladen am ${tag}`,
    warnung,
    tipp: warnung
      ? `Eingeladen am ${datum}, seitdem nicht angemeldet. Stimmt die Schreibweise der Adresse? Sonst nachfragen oder den Link erneut schicken.`
      : `Eingeladen am ${datum}, noch nicht angemeldet.`
  };
}

// ---------- Konsole: Zustand von Sicherung und Rating ----------

export const TAG_MS = 24 * 60 * 60 * 1000;
// Die Sicherung laeuft taeglich (app.cuedesk.de); nach 36 Stunden ohne Meldung
// ist ein Lauf ausgefallen. Die Test-Datenbank wird nur montags gesichert: dort 8 Tage.
export const SICHERUNG_HOECHSTENS_TAGE = 1.5;
export const SICHERUNG_HOECHSTENS_TAGE_TEST = 8;
// Grenze des Gratis-Tarifs von Supabase fuer die Datenbank
export const DATENBANK_GRENZE_BYTES = 500 * 1024 * 1024;

export type SicherungsMeldung = { zeit: string; erfolg: boolean };
export type RatingLauf = { status: string; start: string };

// Warnung zur Sicherung oder null, wenn alles in Ordnung ist
export function sicherungsWarnung(
  letzte: SicherungsMeldung | null,
  jetzt: Date,
  hoechstensTage = SICHERUNG_HOECHSTENS_TAGE
): string | null {
  if (!letzte) return 'Von der Sicherung ist noch keine Meldung angekommen.';
  if (!letzte.erfolg) return 'Die letzte Sicherung ist fehlgeschlagen.';
  const tage = (jetzt.getTime() - new Date(letzte.zeit).getTime()) / TAG_MS;
  if (tage > hoechstensTage) return `Die letzte Sicherung ist ${tage < 2 ? `${Math.floor(tage * 24)} Stunden` : `${Math.floor(tage)} Tage`} alt.`;
  return null;
}

// Warnung zum naechtlichen Rating: der juengste Lauf zaehlt. Der Lauf stoesst
// die Rechnung nur an; ob sie durchlief, steht im gemeldeten Ergebnis. Ohne ein
// einziges Ergebnis (vor 0.29.0) bleibt es beim Lauf.
export function ratingWarnung(laeufe: RatingLauf[], jetzt: Date, ergebnis: SicherungsMeldung | null = null): string | null {
  if (laeufe.length === 0) return 'Das nächtliche Rating ist noch nie gelaufen.';
  const juengster = [...laeufe].sort((a, b) => b.start.localeCompare(a.start))[0];
  if (juengster.status !== 'succeeded') return 'Der letzte Lauf des nächtlichen Ratings ist fehlgeschlagen.';
  if ((jetzt.getTime() - new Date(juengster.start).getTime()) / TAG_MS > 2) return 'Das nächtliche Rating ist seit mehr als zwei Tagen nicht gelaufen.';
  if (!ergebnis) return null;
  if (new Date(ergebnis.zeit) < new Date(juengster.start)) {
    // Fuenf Minuten Zeit zum Rechnen
    const wartet = jetzt.getTime() - new Date(juengster.start).getTime() < 5 * 60 * 1000;
    return wartet ? null : 'Der letzte Lauf hat kein Ergebnis gemeldet.';
  }
  return ergebnis.erfolg ? null : 'Die letzte Berechnung ist fehlgeschlagen.';
}

// Ueberwachung per E-Mail (Serverfunktion "waechter"): Kurztext der Kachel
const WAECHTER_TEXT: Record<string, string> = {
  sicherung: 'Sicherung',
  rating: 'Rating',
  aufgaben: 'nächtliche Aufgaben',
  datenbank: 'Datenbank'
};

export function ueberwachungsWarnung(
  pruefung: (SicherungsMeldung & { text: string | null }) | null,
  mail: SicherungsMeldung | null,
  jetzt: Date
): string | null {
  if (!pruefung) return 'Es wurde noch nie geprüft.';
  if ((jetzt.getTime() - new Date(pruefung.zeit).getTime()) / TAG_MS > 1.5) return 'Die letzte Prüfung ist mehr als 36 Stunden her.';
  if (mail && !mail.erfolg) return 'Die letzte Mail ließ sich nicht versenden.';
  if (pruefung.erfolg) return null;
  return `Auffällig: ${(pruefung.text ?? '').split(',').map((s) => WAECHTER_TEXT[s] ?? s).join(', ')}`;
}

// Groesse lesbar: 17058963 -> "16,3 MB"
export function groesseText(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return '–';
  const einheiten = ['B', 'KB', 'MB', 'GB'];
  let wert = bytes;
  let stufe = 0;
  while (wert >= 1024 && stufe < einheiten.length - 1) {
    wert /= 1024;
    stufe += 1;
  }
  return `${wert.toLocaleString('de-DE', { maximumFractionDigits: stufe === 0 ? 0 : 1 })} ${einheiten[stufe]}`;
}

// Protokoll "Verein geändert": nur die Felder, die sich geändert haben,
// z. B. "Kurzname: Bassum → PBC · Test-Verein: nein → ja"
const FELD_TEXT: Record<string, string> = {
  name: 'Name',
  kurzname: 'Kurzname',
  slug: 'Web-Adresse',
  test: 'Test-Verein',
  strasse: 'Straße',
  plz: 'PLZ',
  ort: 'Ort',
  homepage: 'Homepage',
  kontakt_email: 'Kontakt-E-Mail'
};

export function aenderungText(details: Record<string, unknown>): string {
  const vorher = (details.vorher ?? {}) as Record<string, unknown>;
  const nachher = (details.nachher ?? {}) as Record<string, unknown>;
  const wert = (x: unknown) => (typeof x === 'boolean' ? (x ? 'ja' : 'nein') : String(x ?? '–'));
  return Object.keys(FELD_TEXT)
    .filter((k) => k in nachher && (vorher[k] ?? null) !== (nachher[k] ?? null))
    .map((k) => `${FELD_TEXT[k]}: ${wert(vorher[k])} → ${wert(nachher[k])}`)
    .join(' · ');
}

// Abfrage kam nie beim Server an (Verbindung abgebrochen). Der Browser meldet das
// je nach Hersteller verschieden; supabase-js reicht den Text durch.
export function istVerbindungsfehler(text: string | null | undefined): boolean {
  return /Failed to fetch|NetworkError|Load failed|Network request failed/i.test(text ?? '');
}

// Auf der Anmeldeseite hilft Neuladen nicht: Sie ist schon geladen, nur die
// Anfragen kommen nicht durch (kein Netz, Werbeblocker, Schutz im Browser).
export const ANMELDUNG_OHNE_VERBINDUNG =
  'Keine Verbindung zum Server. Bitte die Internetverbindung prüfen. Klappt es in einem anderen Browser, blockiert hier eine Erweiterung oder der Schutz vor Aktivitätenverfolgung.';

export function anmeldeFehlerText(text: string): string {
  return istVerbindungsfehler(text) ? ANMELDUNG_OHNE_VERBINDUNG : text;
}

export function fehlerText(text: string): string {
  return istVerbindungsfehler(text) ? 'Keine Verbindung zum Server. Bitte die Seite neu laden.' : text;
}
