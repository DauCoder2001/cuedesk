import type { GastWeg, Person } from './datenbank.types';

// Herkunft eines Gastes (Seite "Spieler"): sein Verein als freier Text und der
// Weg, auf dem der Eintrag entstanden ist. Den Weg setzt CueDesk beim Anlegen;
// bei Gaesten aus der Zeit davor fehlt er.
export const GAST_VEREIN_MAX = 80; // wie der Check in der Datenbank

export const GAST_WEG_TEXT: Record<GastWeg, string> = {
  mannschaftspass: 'aus Mannschaftspass',
  spielbericht: 'aus Spielbericht',
  ligaspieltag: 'am Ligaspieltag',
  turnier: 'im Turnier',
  teamvergleich: 'im Teamvergleich',
  turnier_datei: 'aus Turnier-Datei',
  excel: 'aus Excel-Serie',
  tablet: 'am Tablet',
  von_hand: 'von Hand'
};

export function gastWegLesen(wert: unknown): GastWeg | null {
  return typeof wert === 'string' && Object.hasOwn(GAST_WEG_TEXT, wert) ? (wert as GastWeg) : null;
}

// Leerraum glaetten, leer wird null, zu lang wird gekuerzt
export function gastVereinSauber(text: string | null | undefined): string | null {
  return (text ?? '').trim().replace(/\s+/g, ' ').slice(0, GAST_VEREIN_MAX).trim() || null;
}

// "BC Musterstadt 2" -> "BC Musterstadt": der Gegner eines Spieltags ist eine
// Mannschaft. Nur eine einzelne Ziffer oder I bis IV faellt weg, damit
// Jahreszahlen im Vereinsnamen ("SC 98") stehen bleiben.
export function vereinAusGegner(gegner: string | null | undefined): string | null {
  return gastVereinSauber((gegner ?? '').trim().replace(/\s+([1-9]|I{1,3}|IV)$/, ''));
}

// Schon eingetragene Vereine als Vorschlag, damit nicht mehrere Schreibweisen entstehen
export function gastVereine(personen: Pick<Person, 'gast_verein'>[]): string[] {
  return [...new Set(personen.flatMap((p) => (p.gast_verein ? [p.gast_verein] : [])))].sort((a, b) => a.localeCompare(b, 'de'));
}

// Suche auf der Seite "Spieler": Name, Kuerzel und bei Gaesten der Verein
export function spielerPasst(p: Pick<Person, 'vorname' | 'nachname' | 'kuerzel' | 'status' | 'gast_verein'>, suche: string): boolean {
  const text = suche.trim().toLowerCase();
  const verein = p.status === 'gast' ? (p.gast_verein ?? '') : '';
  return text === '' || `${p.nachname} ${p.vorname} ${p.kuerzel ?? ''} ${verein}`.toLowerCase().includes(text);
}

export function gastAngelegtText(p: Pick<Person, 'erstellt_am' | 'gast_weg'>): string {
  const tag = new Date(p.erstellt_am).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `Angelegt am ${tag}${p.gast_weg ? ` · ${GAST_WEG_TEXT[p.gast_weg]}` : ''}`;
}
