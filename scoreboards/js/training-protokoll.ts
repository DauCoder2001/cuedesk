// Protokoll der Trainingsspiele: die letzten beendeten Partien je Spiel und
// Tisch, nur im Browser dieses Geraets (localStorage), auch angebunden.
//
// Am Vereinstablet gilt: Partien angemeldeter Spieler sieht nur, wer beteiligt
// und gerade angemeldet ist. Gastnamen kommen dort gar nicht erst hinein.
//
// Reine Rechnung, abgesichert durch test/training-protokoll.test.ts.

import { PROTOKOLL_ANZAHL } from './protokoll-offline';
import { foulText, mitVorzeichen, satzStand, zeichen } from './training-regeln';
import type { Ergebnis } from './training-regeln';

export type TrainingsEintrag = {
  spiel: Ergebnis['spiel'];
  kennung: string;
  zeit: number;
  namen: string[];
  ids: string[]; // angemeldete Spieler, leer bei Gaesten
  ergebnis: string;
  einzelheiten: string;
};
export type Beteiligter = { id?: string; name: string; sitzung: string | null };

export const trainingsProtokollSchluessel = (tisch: string) => `cuedesk-training-protokoll-tisch-${tisch}`;

const istText = (x: unknown): x is string => typeof x === 'string';
const istEintrag = (e: unknown): e is TrainingsEintrag => {
  const x = e as TrainingsEintrag | null;
  return !!x && typeof x === 'object' && istText(x.spiel) && istText(x.kennung) && Number.isFinite(x.zeit)
    && istText(x.ergebnis) && istText(x.einzelheiten)
    && Array.isArray(x.namen) && x.namen.length > 0 && x.namen.every(istText) && Array.isArray(x.ids) && x.ids.every(istText);
};

// Gespeicherten Text lesen; Unbrauchbares faellt weg.
export function trainingsProtokollLesen(roh: string | null): TrainingsEintrag[] {
  try {
    const liste: unknown = JSON.parse(roh ?? '[]');
    return Array.isArray(liste) ? liste.filter(istEintrag) : [];
  } catch {
    return [];
  }
}

const anzahl = (n: number, einzahl: string, mehrzahl: string) => `${n} ${n === 1 ? einzahl : mehrzahl}`;
const mitMinus = (n: number) => String(n).replace('-', '−');

// Ergebnis und Einzelheiten als Text; zu zweit aus Sicht des ersten Spielers
export function ergebnisZeile(e: Ergebnis): { ergebnis: string; einzelheiten: string } {
  if ('art' in e) {
    return {
      ergebnis: `${mitMinus(e.daten.eigene)} : ${mitMinus(e.daten.gegner)}`,
      einzelheiten: e.daten.ende === 'fouls' ? '3 Fouls in Folge' : 'zu zweit'
    };
  }
  if (e.spiel === 'bowlliard') {
    const alle = e.daten.frames.flatMap(zeichen);
    const zahl = (z: string) => alle.filter((x) => x === z).length;
    const fouls = e.daten.fouls?.length ?? 0;
    return {
      ergebnis: String(e.wert),
      einzelheiten: [anzahl(zahl('X'), 'Strike', 'Strikes'), anzahl(zahl('/'), 'Spare', 'Spares'), ...(fouls ? [foulText(fouls)] : [])].join(' · ')
    };
  }
  if (e.spiel === 'equal_offense') return { ergebnis: String(e.wert), einzelheiten: `Stufe ${e.daten.stufe}: ${e.daten.versuche.join(' · ')}` };
  if (e.spiel === 'x_ball') {
    const stand = satzStand(e.daten);
    return {
      ergebnis: stand > 0 ? 'gewonnen' : 'verloren',
      einzelheiten: `${e.daten.klasse}-Ball · Stand ${mitVorzeichen(stand)} · ${anzahl(e.daten.racks.length, 'Rack', 'Racks')}`
    };
  }
  const racks = e.spiel === 'rotation' ? e.daten.racks.map((r) => r.reduce((a, b) => a + b, 0)) : e.daten.racks;
  return { ergebnis: String(e.wert), einzelheiten: racks.join(' · ') };
}

// Namen fuers Protokoll: Gastnamen nur in der Offline-Fassung
export function protokollNamen(spieler: Beteiligter[], gastnamen: boolean): string[] {
  const zweiGaeste = spieler.length > 1 && spieler.every((p) => !p.sitzung);
  return spieler.map((p, i) => (p.sitzung || (gastnamen && p.name !== 'Gast') ? p.name
    : zweiGaeste && (!gastnamen || spieler.every((x) => x.name === 'Gast')) ? `Gast ${i + 1}` : 'Gast'));
}

// Neue Partie vorn; dieselbe Kennung wird ersetzt und behaelt Zeit und Platz.
export function trainingsProtokollErgaenzen(
  liste: TrainingsEintrag[],
  partie: { kennung: string; e: Ergebnis; spieler: Beteiligter[]; gastnamen: boolean },
  jetzt = Date.now()
): TrainingsEintrag[] {
  const alt = liste.find((x) => x.kennung === partie.kennung);
  const neu: TrainingsEintrag = {
    spiel: partie.e.spiel,
    kennung: partie.kennung,
    zeit: alt?.zeit ?? jetzt,
    namen: protokollNamen(partie.spieler, partie.gastnamen),
    ids: partie.spieler.flatMap((p) => (p.sitzung && p.id ? [p.id] : [])),
    ...ergebnisZeile(partie.e)
  };
  if (alt) return liste.map((x) => (x === alt ? neu : x));
  let gleiche = 0;
  return [neu, ...liste].filter((x) => x.spiel !== neu.spiel || (gleiche += 1) <= PROTOKOLL_ANZAHL);
}

// Mit Undo zurueckgenommen: die Partie ist doch nicht zu Ende
export const trainingsProtokollOhne = (liste: TrainingsEintrag[], kennung: string) => liste.filter((x) => x.kennung !== kennung);

// Was darf hier und jetzt gezeigt werden?
export const trainingsProtokollFuer = (liste: TrainingsEintrag[], spiel: Ergebnis['spiel'], angemeldet: string[]) =>
  liste.filter((x) => x.spiel === spiel && (x.ids.length === 0 || x.ids.some((id) => angemeldet.includes(id))));
