// Bietet die Offline-Fassung die Trainingsspiele an? Das stellt der Super-Admin
// in der Konsole ein. Einzige Abfrage der Offline-Boards nach draussen: ein
// Ja/Nein aus der Tabelle oeffentliche_schalter, ohne Anmeldung und ohne etwas
// zu senden. Ohne Netz gilt der letzte bekannte Stand, ganz ohne: aus.
//
// Adresse und oeffentlicher Schluessel kommen beim Bauen aus
// skripte/offline-bauen.mjs.

export const NUR_OFFLINE = import.meta.env.VITE_NUR_OFFLINE === '1';

const MERKER = 'cuedesk-offline-training';

export function trainingGemerkt(): boolean {
  try {
    return localStorage.getItem(MERKER) === '1';
  } catch {
    return false;
  }
}

let gelesen: boolean | null = null;

// Fragt je Seitenaufruf hoechstens einmal erfolgreich; null: nicht erreichbar
export async function trainingAbfragen(
  adresse: string | undefined = import.meta.env.VITE_SCHALTER_ADRESSE,
  schluessel: string | undefined = import.meta.env.VITE_SCHALTER_SCHLUESSEL
): Promise<boolean | null> {
  if (gelesen !== null) return gelesen;
  if (!adresse || !schluessel) return null;
  try {
    const antwort = await fetch(adresse, { headers: { apikey: schluessel }, cache: 'no-store' });
    const zeilen: unknown = antwort.ok ? await antwort.json() : null;
    const an: unknown = Array.isArray(zeilen) ? zeilen[0]?.an : null;
    if (typeof an !== 'boolean') return null;
    gelesen = an;
  } catch {
    return null;
  }
  try {
    localStorage.setItem(MERKER, gelesen ? '1' : '0');
  } catch {
    // Speicher gesperrt: gilt nur fuer diese Seite
  }
  return gelesen;
}
