// Auswertung der Trainingsspiele fuer die Seite "Trainingsspiele". Reine
// Rechnung, abgesichert durch test/training.test.ts. Die Spielregeln stehen in
// scoreboards/js/training-regeln.ts.
import type { Trainingsspiel, TrainingsspielArt } from './datenbank.types';
import { mitVorzeichen, satzFertig, satzStand, stufenStand, weiter, zeichen } from '../scoreboards/js/training-regeln';
import type { EqualOffense, XBall } from '../scoreboards/js/training-regeln';

export const SPIEL_NAME: Record<TrainingsspielArt, string> = {
  bowlliard: 'Bowlliard',
  equal_offense: 'Equal Offense',
  x_ball: 'Progressive X-Ball',
  one_pocket: 'One Pocket',
  rotation: 'Rotation'
};

export type Uebersicht = { spiel: TrainingsspielArt; anzahl: number; bestes: number; schnitt: number; letztes: number };

// Je gespieltem Spiel eine Zeile, in der Reihenfolge von SPIEL_NAME
export function uebersicht(spiele: Trainingsspiel[]): Uebersicht[] {
  return (Object.keys(SPIEL_NAME) as TrainingsspielArt[]).flatMap((spiel) => {
    const eigene = spiele.filter((s) => s.spiel === spiel).sort((a, b) => a.gespielt_am.localeCompare(b.gespielt_am));
    if (eigene.length === 0) return [];
    const werte = eigene.map((s) => Number(s.wert));
    return [
      {
        spiel,
        anzahl: werte.length,
        bestes: Math.max(...werte),
        schnitt: werte.reduce((a, b) => a + b, 0) / werte.length,
        letztes: werte[werte.length - 1]
      }
    ];
  });
}

// Bowlliard als Zeichenfolge "X · 4/ · 8-"; Unlesbares ergibt einen leeren Text
export function framesText(daten: unknown): string {
  const frames = (daten as { frames?: unknown } | null)?.frames;
  if (!Array.isArray(frames)) return '';
  return frames.map((f) => (Array.isArray(f) ? zeichen(f.map(Number)).join('') : '?')).join(' · ');
}

const zahlen = (w: unknown): w is number[] => Array.isArray(w) && w.every((n) => typeof n === 'number');
export function equalOffense(daten: unknown): EqualOffense | null {
  const d = daten as Partial<EqualOffense> | null;
  return d && typeof d.stufe === 'number' && zahlen(d.versuche) ? { stufe: d.stufe, versuche: d.versuche } : null;
}
export function xBall(daten: unknown): XBall | null {
  const d = daten as Partial<XBall> | null;
  return d && typeof d.klasse === 'number' && typeof d.start === 'number' && zahlen(d.racks)
    ? { klasse: d.klasse, start: d.start, racks: d.racks }
    : null;
}

// Einzelwerte eines Durchgangs fuer Liste und Auskunft
export function verlaufText(spiel: TrainingsspielArt, daten: unknown): string {
  if (spiel === 'bowlliard') return framesText(daten);
  const e = spiel === 'equal_offense' ? equalOffense(daten) : null;
  if (e) return `Stufe ${e.stufe}: ${e.versuche.join(' · ')}`;
  const x = spiel === 'x_ball' ? xBall(daten) : null;
  if (x) return `${x.klasse}-Ball ab ${mitVorzeichen(x.start)}: ${x.racks.join(' · ')}`;
  return '';
}

export function ergebnisText(spiel: TrainingsspielArt, wert: number, daten: unknown): string {
  const x = spiel === 'x_ball' ? xBall(daten) : null;
  if (!x) return wert.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  const stand = satzStand(x);
  return `${mitVorzeichen(stand)} ${!satzFertig(x) ? 'unterbrochen' : stand > 0 ? 'gewonnen' : 'verloren'}`;
}

// Aktuelle Stufe bzw. Kugelzahl, wie sie das Tablet vorwaehlt
const zeitlich = (spiele: Trainingsspiel[], spiel: TrainingsspielArt) =>
  spiele
    .filter((s) => s.spiel === spiel)
    .sort((a, b) => a.gespielt_am.localeCompare(b.gespielt_am) || a.erstellt_am.localeCompare(b.erstellt_am));

export function stufeJetzt(spiele: Trainingsspiel[]): number {
  return stufenStand(
    zeitlich(spiele, 'equal_offense').flatMap((s): [number, number][] => {
      const e = equalOffense(s.daten);
      return e ? [[e.stufe, Number(s.wert)]] : [];
    })
  ).stufe;
}

export function xBallJetzt(spiele: Trainingsspiel[]) {
  const eigene = zeitlich(spiele, 'x_ball');
  const saetze = eigene.filter((s) => s.gewonnen !== null);
  const gewonnen = saetze.filter((s) => s.gewonnen);
  return {
    ...weiter(xBall(eigene.at(-1)?.daten)),
    saetze: saetze.length,
    gewonnen: gewonnen.length,
    hoechste: gewonnen.length ? Math.max(...gewonnen.map((s) => Number(s.wert))) : null
  };
}
