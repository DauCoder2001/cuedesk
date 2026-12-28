// Filter der Turnierliste: Name (Teil, ohne Gross/Klein), Jahr, Disziplin,
// Modus und Stand. Gefiltert wird nach den Texten, die in der Liste stehen,
// damit Auswahl und Anzeige immer zusammenpassen. '' heisst jeweils "alle".

export type ListenZeile = { name: string; datum: string; disziplin: string; modus: string; stand: string };

export type ListenFilter = { suche: string; jahr: string; disziplin: string; modus: string; stand: string };

export const KEIN_FILTER: ListenFilter = { suche: '', jahr: '', disziplin: '', modus: '', stand: '' };

export const filterAktiv = (f: ListenFilter) => Object.values(f).some((w) => w.trim() !== '');

export function passt(z: ListenZeile, f: ListenFilter): boolean {
  const suche = f.suche.trim().toLocaleLowerCase('de');
  return (
    (!suche || z.name.toLocaleLowerCase('de').includes(suche)) &&
    (!f.jahr || z.datum.slice(0, 4) === f.jahr) &&
    (!f.disziplin || z.disziplin === f.disziplin) &&
    (!f.modus || z.modus === f.modus) &&
    (!f.stand || z.stand === f.stand)
  );
}

// Auswahl der Felder: nur Werte, die in der Liste vorkommen; Jahre neueste zuerst
export function auswahl(zeilen: ListenZeile[]) {
  const werte = (feld: keyof ListenZeile) => [...new Set(zeilen.map((z) => z[feld]))].sort((a, b) => a.localeCompare(b, 'de'));
  return {
    jahre: [...new Set(zeilen.map((z) => z.datum.slice(0, 4)))].sort((a, b) => b.localeCompare(a)),
    disziplinen: werte('disziplin'),
    modi: werte('modus'),
    staende: werte('stand')
  };
}

// ---------- Turnierart in Spalte und Chips ----------

// Ein Liga-Spieltag ist durch seinen Modus bestimmt und braucht keine
// Turnierart; ein frueher gewaehltes Etikett zaehlt nicht (wie im Archiv).
export const LIGA_ART = 'Liga';

type MitArt = { modus: string; art?: string };

export function artInListe(modus: string, art: string | undefined): string | null {
  return modus === 'liga' ? LIGA_ART : art || null;
}

// Die Liste des Vereins und alles, was an Turnieren steht (auch Arten, die
// inzwischen aus der Liste genommen sind), dazu "Liga", wenn es Spieltage gibt.
// Ohne eigene Arten leer: dann gibt es weder Spalte noch Chips, und
// Liga-Spieltage findet der Filter Modus.
export function artenFuerListe(vomVerein: string[], turniere: MitArt[]): string[] {
  const eigene = [...vomVerein, ...turniere.filter((t) => t.modus !== 'liga' && t.art).map((t) => t.art as string)];
  if (eigene.length === 0) return [];
  return [...new Set([...eigene, ...(turniere.some((t) => t.modus === 'liga') ? [LIGA_ART] : [])])];
}

// ---------- Fruehere Gegner als Vorschlag im Feld "Gegner" ----------

const GEGNER_HOECHSTENS = 30;

// Gegner der bisherigen Liga-Spieltage in der Reihenfolge der Turniere
// (neueste zuerst), jeder einmal
export function fruehereGegner(turniere: { modus: string; gegner?: string }[]): string[] {
  const liste: string[] = [];
  for (const t of turniere) {
    const name = t.modus === 'liga' ? (t.gegner ?? '').trim() : '';
    if (name && !liste.some((x) => x.toLowerCase() === name.toLowerCase())) liste.push(name);
  }
  return liste.slice(0, GEGNER_HOECHSTENS);
}
