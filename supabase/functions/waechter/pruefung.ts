// Regeln der Ueberwachung: Was ist auffaellig, wann geht eine Mail raus, was
// steht darin. Reine Rechnung ohne Datenbank und Mailversand, geprueft in
// test/waechter.test.ts.

export type Lage = {
  sicherung: { zeit: string; erfolg: boolean } | null;
  rating_lauf: { status: string; start: string | null } | null;
  rating_ergebnis: { zeit: string; erfolg: boolean } | null;
  aufgaben: { name: string; status: string; start: string | null }[];
  groesse_bytes: number;
  letzte_mail: { zeit: string; text: string } | null;
};

export type Punkt = { schluessel: string; name: string; problem: string | null; stand: string; tun: string };
export type Mailart = 'warnung' | 'erinnerung' | 'entwarnung' | 'lebenszeichen' | 'probe';

const STUNDE_MS = 60 * 60 * 1000;
// Naechtliche Laeufe: nach 36 Stunden ist sicher einer ausgefallen
export const HOECHSTENS_STUNDEN = 36;
// Die Test-Datenbank wird nur montags gesichert
export const SICHERUNG_STUNDEN_TEST = 8 * 24;
// Grenze des Gratis-Tarifs, gleich DATENBANK_GRENZE_BYTES in src/mandanten.ts
export const GRENZE_BYTES = 500 * 1024 * 1024;
export const WARNEN_AB = 0.8;
// Etwas unter 7 Tagen, damit ein paar Minuten Abweichung keinen Tag kosten
const ERINNERN_NACH_STUNDEN = 7 * 24 - 2;

const AUFGABEN: Record<string, string> = {
  'vereine-loeschen': 'Vereine löschen',
  'fristen-loeschen': 'Alte Daten löschen',
  'tischstaende-loeschen': 'Tischstände löschen'
};

function zeitText(zeit: string): string {
  return new Date(zeit).toLocaleString('de-DE', {
    timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
}

const stundenSeit = (zeit: string, jetzt: Date) => (jetzt.getTime() - new Date(zeit).getTime()) / STUNDE_MS;
const alterText = (stunden: number) =>
  stunden < 48 ? `${Math.floor(stunden)} Stunden` : `${Math.floor(stunden / 24)} Tage`;
const zuAlt = (start: string | null, jetzt: Date) => !start || stundenSeit(start, jetzt) > HOECHSTENS_STUNDEN;

function sicherung(lage: Lage, jetzt: Date, test: boolean): string | null {
  const letzte = lage.sicherung;
  if (!letzte) return 'Es ist noch keine Meldung einer Sicherung angekommen.';
  if (!letzte.erfolg) return `Die letzte Sicherung ist fehlgeschlagen (${zeitText(letzte.zeit)}).`;
  const alter = stundenSeit(letzte.zeit, jetzt);
  if (alter <= (test ? SICHERUNG_STUNDEN_TEST : HOECHSTENS_STUNDEN)) return null;
  return `Die letzte Sicherung ist ${alterText(alter)} alt (${zeitText(letzte.zeit)}).`;
}

function rating(lage: Lage, jetzt: Date): string | null {
  const lauf = lage.rating_lauf;
  if (!lauf || zuAlt(lauf.start, jetzt)) return 'Das nächtliche Rating ist nicht gelaufen.';
  if (lauf.status === 'failed') return 'Das nächtliche Rating ließ sich nicht starten.';
  const ergebnis = lage.rating_ergebnis;
  // Der Zeitplan meldet Erfolg, sobald die Rechnung angestossen ist. Ob sie
  // durchlief, schreibt erst die Serverfunktion "rating" selbst.
  if (!ergebnis || new Date(ergebnis.zeit) < new Date(lauf.start!)) {
    return 'Das nächtliche Rating wurde gestartet, hat aber kein Ergebnis gemeldet.';
  }
  return ergebnis.erfolg ? null : 'Die Berechnung des nächtlichen Ratings ist fehlgeschlagen.';
}

function aufgaben(lage: Lage, jetzt: Date): string | null {
  // Ganz ohne Lauf: gerade erst eingerichtet, noch nichts zu melden
  const schlecht = lage.aufgaben.filter((a) => a.status !== 'nie' && (a.status === 'failed' || zuAlt(a.start, jetzt)));
  if (schlecht.length === 0) return null;
  return `Fehlgeschlagen oder nicht gelaufen: ${schlecht.map((a) => AUFGABEN[a.name] ?? a.name).join(', ')}.`;
}

export function pruefen(lage: Lage, jetzt: Date, test: boolean): Punkt[] {
  const anteil = lage.groesse_bytes / GRENZE_BYTES;
  const groesse = `${Math.round(lage.groesse_bytes / 1024 / 1024)} MB, ${Math.round(anteil * 100)} %`;
  return [
    {
      schluessel: 'sicherung',
      name: 'Sicherung',
      problem: sicherung(lage, jetzt, test),
      stand: lage.sicherung ? `zuletzt ${zeitText(lage.sicherung.zeit)}` : '',
      tun: 'Bei GitHub unter Actions den Ablauf „Sicherung“ ansehen und von Hand starten.'
    },
    {
      schluessel: 'rating',
      name: 'Rating',
      problem: rating(lage, jetzt),
      stand: lage.rating_ergebnis ? `zuletzt ${zeitText(lage.rating_ergebnis.zeit)}` : '',
      tun: 'In CueDesk auf der Seite Rating „Jetzt neu berechnen“ klicken. Einen gemeldeten Grund zeigt die Konsole unter „Sicherung und Rating“.'
    },
    {
      schluessel: 'aufgaben',
      name: 'Nächtliche Aufgaben',
      problem: aufgaben(lage, jetzt),
      stand: '',
      tun: 'Im Supabase-Dashboard bei den Zeitplänen (Cron) den letzten Lauf ansehen.'
    },
    {
      schluessel: 'datenbank',
      name: 'Datenbank',
      problem: anteil > WARNEN_AB ? `Die Datenbank ist zu mehr als 80 % voll (${groesse}).` : null,
      stand: groesse,
      tun: 'In der Konsole unter „Datenbank“ die größten Tabellen ansehen und unter „Aufräumen“ verwaiste Daten entfernen.'
    }
  ];
}

// Merkmal der auffaelligen Punkte, z. B. "rating,sicherung"; sonst "ok".
// Steht in system_ereignisse.text und ist der Vergleich fuer die naechste Mail.
export function merkmal(punkte: Punkt[]): string {
  return punkte.filter((p) => p.problem).map((p) => p.schluessel).sort().join(',') || 'ok';
}

const monat = (zeit: Date) =>
  zeit.toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin', month: '2-digit', year: 'numeric' });

// Welche Mail ist faellig? Verglichen wird mit der letzten versendeten; eine
// gescheiterte zaehlt nicht und wird deshalb in der naechsten Nacht nachgeholt.
export function faelligeMail(jetztMerkmal: string, letzte: Lage['letzte_mail'], jetzt: Date): Mailart | null {
  if (jetztMerkmal !== 'ok') {
    if (!letzte || letzte.text !== jetztMerkmal) return 'warnung';
    return stundenSeit(letzte.zeit, jetzt) >= ERINNERN_NACH_STUNDEN ? 'erinnerung' : null;
  }
  if (letzte && letzte.text !== 'ok') return 'entwarnung';
  return !letzte || monat(new Date(letzte.zeit)) !== monat(jetzt) ? 'lebenszeichen' : null;
}

export function mailText(art: Mailart, punkte: Punkt[]): { betreff: string; text: string } {
  const schlecht = punkte.filter((p) => p.problem);
  const gut = punkte.filter((p) => !p.problem);
  const namen = schlecht.map((p) => p.name).join(', ');
  const betreff = {
    warnung: `CueDesk-Warnung: ${namen}`,
    erinnerung: `CueDesk-Erinnerung: ${namen}`,
    entwarnung: 'CueDesk: wieder in Ordnung',
    lebenszeichen: 'CueDesk: alles in Ordnung',
    probe: 'CueDesk-Überwachung: Probemail'
  }[art];
  const vorweg = {
    warnung: [],
    erinnerung: ['Das Problem besteht weiter.', ''],
    entwarnung: ['Alle gemeldeten Probleme sind behoben.', ''],
    lebenszeichen: ['Die Überwachung läuft. Diese Mail kommt einmal im Monat, solange nichts auffällt.', ''],
    probe: ['Der Mailversand der Überwachung funktioniert.', '']
  }[art];
  const probleme = schlecht.flatMap((p) => [`${p.name}: ${p.problem}`, `  Was tun: ${p.tun}`, '']);
  const rest = gut.map((p) => (p.stand ? `${p.name} (${p.stand})` : p.name)).join(', ');
  return {
    betreff,
    text: [
      ...vorweg,
      ...probleme,
      ...(rest ? [`In Ordnung: ${rest}`, ''] : []),
      '--',
      'Gesendet von der Überwachung in CueDesk. Einzelheiten: Konsole, „Sicherung und Rating“.'
    ].join('\n')
  };
}
