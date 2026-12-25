// Auswertung der Trainingsspiele fuer die Seite "Trainingsspiele". Reine
// Rechnung, abgesichert durch test/training.test.ts. Die Spielregeln stehen in
// scoreboards/js/training-regeln.ts.
import type { Trainingsspiel, TrainingsspielArt } from './datenbank.types';
import { zeichen } from '../scoreboards/js/training-regeln';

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
