// Einmalige Uebergabe der Spielstaende an scoreboards.cuedesk.de.
//
// Der Browser speichert je Adresse getrennt. Beim ersten Oeffnen der neuen
// Adresse geht es deshalb kurz zu uebergabe.html auf der alten, und die kommt
// mit laufenden Spielen, Protokollen und der Einstellung zum Training zurueck.
// Die Daten stehen hinter dem # der Adresse; diesen Teil schickt der Browser
// an keinen Server. Vorhandenes wird nie ueberschrieben, die alte Kopie bleibt.
//
// Nur im Browser, nicht in der installierten App (die verliesse dabei ihren
// Bereich). Beide Adressen laufen parallel weiter.
//
// Abgesichert durch test/umzug.test.ts.

import { NUR_OFFLINE, TRAINING_MERKER } from './offline-schalter';
import { protokollLesen } from './protokoll-offline';
import { trainingsProtokollLesen } from './training-protokoll';

export const NEUER_RECHNER = 'scoreboards.cuedesk.de';
export const ALTER_RECHNER = 'daucoder2001.github.io';
const ALTE_ADRESSE = `https://${ALTER_RECHNER}/scoreboards/`;

const ERLEDIGT = 'cuedesk-umzug-erledigt';
const LAUF = 'cuedesk-umzug-lauf';
const GERAET = 'boardId';
const ANKER = '#uebergabe=';
const SPIEL = /^cuedesk-scoreboard-tisch-[1-9]\d*$/;
const PROTOKOLL = /^cuedesk-scoreboard-protokoll-tisch-[1-9]\d*$/;
const TRAININGSPROTOKOLL = /^cuedesk-training-protokoll-tisch-[1-9]\d*$/;
// Laengere Adressen nimmt nicht jeder Browser an
const HOECHSTENS_ZEICHEN = 1_000_000;

export const SEITEN = ['index.html', 'index_pool.html', 'index141.html', '14.1_Log.html', 'index_training.html'];

type Speicher = Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'>;
type Paket = { lauf: string; werte: Record<string, string> };

// ---------- Rechnung ----------

// Reihenfolge = Wichtigkeit, falls nicht alles in die Adresse passt
export function einpacken(speicher: Speicher, lauf: string, hoechstens = HOECHSTENS_ZEICHEN): string {
  const namen: string[] = [];
  for (let i = 0; i < speicher.length; i += 1) namen.push(speicher.key(i) ?? '');
  const werte: Record<string, string> = {};
  let text = encodeURIComponent(JSON.stringify({ lauf, werte }));
  for (const name of [GERAET, TRAINING_MERKER, ...namen.filter((n) => SPIEL.test(n)), ...namen.filter((n) => PROTOKOLL.test(n) || TRAININGSPROTOKOLL.test(n))]) {
    const wert = speicher.getItem(name);
    if (wert === null) continue;
    const neu = encodeURIComponent(JSON.stringify({ lauf, werte: { ...werte, [name]: wert } }));
    if (neu.length > hoechstens) continue;
    werte[name] = wert;
    text = neu;
  }
  return text;
}

// Nur Pakete, die dieser Tab selbst angefordert hat (lauf)
export function auspacken(anker: string, lauf: string | null): Record<string, string> | null {
  if (!lauf || !anker.startsWith(ANKER)) return null;
  try {
    const paket = JSON.parse(decodeURIComponent(anker.slice(ANKER.length))) as Paket;
    if (paket?.lauf !== lauf || !paket.werte || typeof paket.werte !== 'object') return null;
    return paket.werte;
  } catch {
    return null;
  }
}

const spielLesen = (wert: string): Record<string, unknown> | null => {
  try {
    const spiel: unknown = JSON.parse(wert);
    return spiel && typeof spiel === 'object' && !Array.isArray(spiel) ? (spiel as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

export function uebernehmen(speicher: Speicher, werte: Record<string, string>): void {
  const text = (name: string) => (typeof werte[name] === 'string' ? werte[name] : null);
  const altesGeraet = text(GERAET);
  if (altesGeraet && speicher.getItem(GERAET) === null) speicher.setItem(GERAET, altesGeraet);
  const geraet = speicher.getItem(GERAET);

  for (const name of Object.keys(werte)) {
    const wert = text(name);
    if (wert === null || speicher.getItem(name) !== null) continue;
    if (name === TRAINING_MERKER && (wert === '1' || wert === '0')) speicher.setItem(name, wert);
    else if (PROTOKOLL.test(name) && protokollLesen(wert).length) speicher.setItem(name, wert);
    else if (TRAININGSPROTOKOLL.test(name) && trainingsProtokollLesen(wert).length) speicher.setItem(name, wert);
    else if (SPIEL.test(name)) {
      const spiel = spielLesen(wert);
      if (!spiel) continue;
      // Sonst meldete das Board, ein anderes Geraet fuehre diesen Tisch
      if (altesGeraet && spiel.owner === altesGeraet) spiel.owner = geraet;
      speicher.setItem(name, JSON.stringify(spiel));
    }
  }
}

// Seite und Tisch, zu denen es nach der Uebergabe zurueckgeht
export function hinweg(pfad: string, suche: string, lauf: string): string {
  const seite = pfad.slice(pfad.lastIndexOf('/') + 1);
  const angaben = new URLSearchParams({ lauf, seite: SEITEN.includes(seite) ? seite : 'index.html' });
  const tisch = new URLSearchParams(suche).get('table');
  if (tisch && /^[1-9]\d*$/.test(tisch)) angaben.set('table', tisch);
  return `${ALTE_ADRESSE}uebergabe.html?${angaben}`;
}

export function rueckweg(suche: string, speicher: Speicher): string {
  const angaben = new URLSearchParams(suche);
  const seite = angaben.get('seite') ?? '';
  const tisch = angaben.get('table') ?? '';
  return `https://${NEUER_RECHNER}/${SEITEN.includes(seite) ? seite : 'index.html'}`
    + (/^[1-9]\d*$/.test(tisch) ? `?table=${tisch}` : '')
    + ANKER + einpacken(speicher, (angaben.get('lauf') ?? '').slice(0, 60));
}

// ---------- Ablauf auf der neuen Adresse ----------

export function alsApp(): boolean {
  return (navigator as { standalone?: boolean }).standalone === true
    || window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: fullscreen)').matches;
}

async function alteAdresseDa(): Promise<boolean> {
  try {
    const antwort = await fetch(`${ALTE_ADRESSE}uebergabe.html`, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
    return antwort.ok;
  } catch {
    return false;
  }
}

// Vor allem anderen aufrufen. Verlaesst die Seite, wenn etwas zu holen ist, und
// kehrt dann nicht zurueck; sonst geht es normal weiter.
export async function umzugPruefen(): Promise<void> {
  if (!NUR_OFFLINE || window.location.hostname !== NEUER_RECHNER) return;
  try {
    if (window.location.hash.startsWith(ANKER)) {
      const werte = auspacken(window.location.hash, sessionStorage.getItem(LAUF));
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      if (werte && localStorage.getItem(ERLEDIGT) === null) uebernehmen(localStorage, werte);
      if (werte) localStorage.setItem(ERLEDIGT, new Date().toISOString());
      sessionStorage.removeItem(LAUF);
      return; // auch bei einem fremden Paket nicht gleich wieder los
    }
    if (localStorage.getItem(ERLEDIGT) !== null || alsApp()) return;
    // Alte Adresse nicht erreichbar: beim naechsten Oeffnen wieder versuchen
    if (!(await alteAdresseDa())) return;
    const lauf = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(LAUF, lauf);
  } catch {
    return; // Speicher gesperrt oder voll: ohne Uebergabe
  }
  window.location.replace(hinweg(window.location.pathname, window.location.search, sessionStorage.getItem(LAUF) ?? ''));
  await new Promise(() => {}); // die Seite wird gerade verlassen
}
