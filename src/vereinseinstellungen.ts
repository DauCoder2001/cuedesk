// Einstellungen eines Vereins (vereine.einstellungen), gepflegt auf der Seite
// "System". Gespeichert wird nur, was vom Standard abweicht; gelesen wird immer
// ueber vereinsEinstellungen(), das fehlende oder unbrauchbare Werte mit
// STANDARD_EINSTELLUNGEN auffuellt. Handicap und Rating sind dort aus; ein
// Verein schaltet sie bewusst ein.

import type { Disziplin, TurnierModus } from './datenbank.types';
import type { LigaKennung } from './liga';
import { STANDARD_MINUTEN_JE_PARTIE } from './zeitprognose';

export const MINUTEN_JE_PARTIE_MIN = 5;
export const MINUTEN_JE_PARTIE_MAX = 240;

export type VereinsEinstellungen = {
  turnier: {
    raceTo: number;
    disziplin: Disziplin;
    modus: TurnierModus;
    vorgabe: boolean;
    staerke: number | null; // null: Wert aus den Rating-Einstellungen
    obergrenze: number; // 0 = ohne Grenze
    ratingWerten: boolean;
    art: string | null; // vorgewaehlte Turnierart, null: keine
    // Modus am Turniertag: Vorschlag nach Teilnehmerzahl (src/modus-wahl.ts)
    einzelBis: number; // bis hier Einzelgruppe
    zweiBis: number; // bis hier Zwei Gruppen, darueber Gruppen mit KO
    minutenJePartie: number; // Zeitschaetzung, bei Race to 3 (src/zeitprognose.ts)
  };
  // Turnierarten des Vereins, z. B. "Pokal", "Vereinsmeisterschaft".
  // Nur eine Bezeichnung - Spiel, Rating und Scoreboard bleiben unberuehrt.
  turnierarten: string[];
  // Erklaerung je Turnierart (Schluessel: Bezeichnung), leer: keine
  artErklaerungen: Record<string, string>;
  liga: {
    liga: LigaKennung;
    mannschaftRang: number | null; // Nummer im Mannschaftspass, null: erste der Saison
  };
  saisonbeginn: number; // Monat 1 bis 12
  // Chat fuer Zuschauer (Stufe 24); der Verein schaltet ihn bewusst ein
  chat: boolean;
  // Trainingsspiele am Tablet; der Verein schaltet sie bewusst frei. Prueft
  // auch die Datenbank (training_freigeschaltet)
  training: boolean;
  // Vereins-Rating sichtbar. Aus: alles zum Rating und das Handicap sind
  // ausgeblendet; gerechnet und gewertet wird im Hintergrund weiter.
  rating: boolean;
};

export const STANDARD_EINSTELLUNGEN: VereinsEinstellungen = {
  turnier: {
    raceTo: 5,
    disziplin: '9-ball',
    modus: 'einzelgruppe',
    vorgabe: false,
    staerke: null,
    obergrenze: 0,
    ratingWerten: false,
    art: null,
    einzelBis: 7,
    zweiBis: 15,
    minutenJePartie: STANDARD_MINUTEN_JE_PARTIE
  },
  turnierarten: [],
  artErklaerungen: {},
  liga: { liga: 'kreisliga', mannschaftRang: null },
  saisonbeginn: 7,
  chat: false,
  training: false,
  rating: true
};

const DISZIPLINEN: Disziplin[] = ['8-ball', '9-ball', '10-ball'];
const MODI: TurnierModus[] = ['einzelgruppe', 'zwei-gruppen', 'gruppen-ko', 'doppel-ko', 'liga'];
const LIGEN: LigaKennung[] = ['kreisklasse', 'kreisliga', 'bezirksliga', 'landesliga', 'spass'];

const ganzeZahl = (wert: unknown, von: number, bis: number): number | null =>
  typeof wert === 'number' && Number.isInteger(wert) && wert >= von && wert <= bis ? wert : null;

function auswahl<T>(wert: unknown, erlaubt: T[], standard: T): T {
  return erlaubt.includes(wert as T) ? (wert as T) : standard;
}

export const TURNIERART_LAENGE = 40;
const TURNIERARTEN_HOECHSTENS = 30;

// Liste der Turnierarten: nur Text, getrimmt, ohne Leere und Doppelte
function artenLesen(roh: unknown): string[] {
  if (!Array.isArray(roh)) return [];
  const liste: string[] = [];
  for (const eintrag of roh) {
    if (typeof eintrag !== 'string') continue;
    const name = eintrag.trim().slice(0, TURNIERART_LAENGE);
    if (name && !liste.some((x) => x.toLowerCase() === name.toLowerCase())) liste.push(name);
  }
  return liste.slice(0, TURNIERARTEN_HOECHSTENS);
}

export const ART_ERKLAERUNG_LAENGE = 160;

// Vorgeschlagene Erklaerungen; der Name zaehlt ohne Leerzeichen, Bindestriche
// und Gross-/Kleinschreibung ("Spaß Turnier" = "Spaßturnier")
const ART_VORSCHLAEGE: Record<string, string> = {
  vereinsmeisterschaft: 'Internes Vereinsturnier, auf Wunsch mit Gästen.',
  freiesturnier: 'Öffentlich ausgeschrieben. Jeder kann mitmachen, bis die festgelegte Teilnehmerzahl erreicht ist.',
  spaßturnier: 'Angelehnt an den Liga-Spieltag, mit Doppel. Dafür den Modus Liga-Spieltag mit der Spaß-Liga wählen.'
};

export function artVorschlag(name: string): string {
  const text: unknown = ART_VORSCHLAEGE[name.toLowerCase().replace(/[\s-]/g, '')];
  return typeof text === 'string' ? text : '';
}

// Erklaerung je Turnierart: gespeicherter Text (auch ein geleerter), sonst der Vorschlag
function erklaerungenLesen(roh: unknown, arten: string[]): Record<string, string> {
  const gespeichert = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  return Object.fromEntries(
    arten.map((a) => {
      const text = gespeichert[a];
      return [a, typeof text === 'string' ? text.trim().slice(0, ART_ERKLAERUNG_LAENGE) : artVorschlag(a)];
    })
  );
}

// Tooltip am Feld Turnierart: alle Arten mit Erklaerung, je eine Zeile
export function artenTooltip(e: VereinsEinstellungen): string | undefined {
  const zeilen = e.turnierarten.filter((a) => e.artErklaerungen[a]).map((a) => `${a}: ${e.artErklaerungen[a]}`);
  return zeilen.length > 0 ? zeilen.join('\n') : undefined;
}

// Neue Turnierart pruefen: Fehlertext oder null
export function turnierartFehler(liste: string[], name: string): string | null {
  const n = name.trim();
  if (!n) return 'Bitte einen Namen für die Turnierart eingeben.';
  if (n.length > TURNIERART_LAENGE) return `Höchstens ${TURNIERART_LAENGE} Zeichen.`;
  if (liste.some((x) => x.toLowerCase() === n.toLowerCase())) return `„${n}“ gibt es schon.`;
  if (liste.length >= TURNIERARTEN_HOECHSTENS) return `Höchstens ${TURNIERARTEN_HOECHSTENS} Turnierarten.`;
  return null;
}

// Liest die gespeicherten Einstellungen; alles Fehlende kommt vom Standard
export function vereinsEinstellungen(roh: unknown): VereinsEinstellungen {
  const e = (roh && typeof roh === 'object' ? roh : {}) as Record<string, Record<string, unknown> | unknown>;
  const t = (e.turnier && typeof e.turnier === 'object' ? e.turnier : {}) as Record<string, unknown>;
  const l = (e.liga && typeof e.liga === 'object' ? e.liga : {}) as Record<string, unknown>;
  const s = STANDARD_EINSTELLUNGEN;
  const turnierarten = artenLesen(e.turnierarten);
  // Grenzen fuer den Modus-Vorschlag: Einzelgruppe 3-12, Zwei Gruppen 4-16 (und
  // groesser als die Einzelgruppen-Grenze)
  const einzelBis = ganzeZahl(t.einzelBis, 3, 12) ?? s.turnier.einzelBis;
  const zweiRoh = ganzeZahl(t.zweiBis, 4, 16) ?? s.turnier.zweiBis;
  const zweiBis = zweiRoh > einzelBis ? zweiRoh : Math.max(einzelBis + 1, s.turnier.zweiBis);
  return {
    turnier: {
      raceTo: ganzeZahl(t.raceTo, 1, 25) ?? s.turnier.raceTo,
      disziplin: auswahl(t.disziplin, DISZIPLINEN, s.turnier.disziplin),
      modus: auswahl(t.modus, MODI, s.turnier.modus),
      vorgabe: typeof t.vorgabe === 'boolean' ? t.vorgabe : s.turnier.vorgabe,
      staerke: ganzeZahl(t.staerke, 0, 100),
      obergrenze: ganzeZahl(t.obergrenze, 0, 24) ?? s.turnier.obergrenze,
      ratingWerten: typeof t.ratingWerten === 'boolean' ? t.ratingWerten : s.turnier.ratingWerten,
      art: typeof t.art === 'string' && turnierarten.includes(t.art) ? t.art : null,
      einzelBis,
      zweiBis,
      minutenJePartie: ganzeZahl(t.minutenJePartie, MINUTEN_JE_PARTIE_MIN, MINUTEN_JE_PARTIE_MAX) ?? s.turnier.minutenJePartie
    },
    turnierarten,
    artErklaerungen: erklaerungenLesen(e.artErklaerungen, turnierarten),
    liga: {
      liga: auswahl(l.liga, LIGEN, s.liga.liga),
      mannschaftRang: ganzeZahl(l.mannschaftRang, 1, 20)
    },
    saisonbeginn: ganzeZahl(e.saisonbeginn, 1, 12) ?? s.saisonbeginn,
    chat: e.chat === true,
    training: e.training === true,
    rating: e.rating !== false
  };
}

// Ist das Vereins-Rating sichtbar? Ohne Verein oder Einstellung: ja
export function ratingAn(verein: { einstellungen?: unknown } | null | undefined): boolean {
  return vereinsEinstellungen(verein?.einstellungen).rating;
}

// Vorbelegung des Rating-Hakens im Formular "Neues Turnier". Ist das
// Vereins-Rating ausgeblendet, fehlt der Haken; dann wird im Hintergrund weiter
// gewertet, damit das Rating beim Einschalten vollstaendig da ist.
export function ratingWertenVorbelegung(e: VereinsEinstellungen): boolean {
  return !e.rating || e.turnier.ratingWerten;
}

// Sind die Trainingsspiele freigeschaltet? Ohne Verein oder Einstellung: nein
export function trainingAn(verein: { einstellungen?: unknown } | null | undefined): boolean {
  return vereinsEinstellungen(verein?.einstellungen).training;
}

// Kuerzel fuer das Kaestchen oben links, wenn es kein Logo gibt
export function vereinsKuerzel(kurzname: string | null | undefined, name: string | null | undefined): string {
  const quelle = (kurzname ?? '').trim() || (name ?? '').trim() || 'CueDesk';
  return quelle.slice(0, 2).toUpperCase();
}
