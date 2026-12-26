// Auswertung der Trainingsspiele fuer die Seite "Trainingsspiele". Reine
// Rechnung, abgesichert durch test/training.test.ts. Die Spielregeln stehen in
// scoreboards/js/training-regeln.ts.
import type { Trainingsspiel, TrainingsspielArt } from './datenbank.types';
import { bogen, foulText, mitVorzeichen, satzFertig, satzStand, satzZiel, stufenStand, weiter, zwischenstaende } from '../scoreboards/js/training-regeln';
import type { EqualOffense, Partie, XBall } from '../scoreboards/js/training-regeln';

export const SPIEL_NAME: Record<TrainingsspielArt, string> = {
  bowlliard: 'Bowlliard',
  equal_offense: 'Equal Offense',
  x_ball: 'Progressive X-Ball',
  one_pocket: 'One Pocket',
  rotation: 'Rotation'
};

export type Uebersicht = { spiel: TrainingsspielArt; anzahl: number; bestes: number; schnitt: number; letztes: number };

// Je gespieltem Spiel eine Zeile, in der Reihenfolge von SPIEL_NAME. Partien zu
// zweit zaehlen hier nicht (siehe bilanz); gab es nur solche, ist anzahl 0.
export function uebersicht(spiele: Trainingsspiel[]): Uebersicht[] {
  return (Object.keys(SPIEL_NAME) as TrainingsspielArt[]).flatMap((spiel) => {
    const alle = spiele.filter((s) => s.spiel === spiel);
    if (alle.length === 0) return [];
    const eigene = alle.filter((s) => s.art !== 'zu_zweit').sort((a, b) => a.gespielt_am.localeCompare(b.gespielt_am));
    if (eigene.length === 0) return [{ spiel, anzahl: 0, bestes: 0, schnitt: 0, letztes: 0 }];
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

const zahlen = (w: unknown): w is number[] => Array.isArray(w) && w.every((n) => typeof n === 'number');

// fouls leer: keine Fouls oder ohne Strafpunkte gespielt
function bowlliard(daten: unknown): { frames: number[][]; fouls: number[] } | null {
  const d = daten as { frames?: unknown; fouls?: unknown } | null;
  return d && Array.isArray(d.frames) && d.frames.every(zahlen) ? { frames: d.frames, fouls: zahlen(d.fouls) ? d.fouls : [] } : null;
}

// Bowlliard als Zeichenfolge "X · 4/ · 8-"; Unlesbares ergibt einen leeren Text
export function framesText(daten: unknown): string {
  const b = bowlliard(daten);
  return b ? bogen(b.frames, b.fouls).map((f) => f.join('')).join(' · ') : '';
}
export function equalOffense(daten: unknown): EqualOffense | null {
  const d = daten as Partial<EqualOffense> | null;
  return d && typeof d.stufe === 'number' && zahlen(d.versuche) ? { stufe: d.stufe, versuche: d.versuche } : null;
}
export function xBall(daten: unknown): XBall | null {
  const d = daten as Partial<XBall> | null;
  return d && typeof d.klasse === 'number' && typeof d.start === 'number' && zahlen(d.racks)
    ? { klasse: d.klasse, start: d.start, racks: d.racks, ziel: d.ziel === 10 ? 10 : 5 }
    : null;
}

export function partieDaten(daten: unknown): Pick<Partie, 'eigene' | 'gegner' | 'ende'> | null {
  const d = daten as Partial<Partie> | null;
  return d && typeof d.eigene === 'number' && typeof d.gegner === 'number'
    ? { eigene: d.eigene, gegner: d.gegner, ende: d.ende === 'fouls' ? 'fouls' : 'punkte' }
    : null;
}

// Gewonnene und gespielte Partien zu zweit
export function bilanz(spiele: Trainingsspiel[], spiel: TrainingsspielArt) {
  const partien = spiele.filter((s) => s.spiel === spiel && s.art === 'zu_zweit');
  return { partien: partien.length, siege: partien.filter((s) => s.gewonnen).length };
}

// Nur Gleiches laesst sich vergleichen: Equal Offense je Stufe, One Pocket und
// Rotation allein oder zu zweit. Leer: keine Unterteilung.
export function gruppe(s: Pick<Trainingsspiel, 'spiel' | 'art' | 'daten'>): string {
  if (s.spiel === 'equal_offense') return `Stufe ${equalOffense(s.daten)?.stufe ?? '?'}`;
  if (s.spiel === 'one_pocket' || s.spiel === 'rotation') return s.art === 'zu_zweit' ? 'Zu zweit' : 'Allein';
  return '';
}

export type Gegner = { name: string | null; gast: boolean };

// Einzelwerte eines Durchgangs fuer Liste und Auskunft
export function verlaufText(spiel: TrainingsspielArt, daten: unknown, gegner?: Gegner): string {
  if (partieDaten(daten)) return `gegen ${gegner?.gast ? 'Gast' : gegner?.name || 'nicht mehr vorhandenen Spieler'}`;
  if (spiel === 'one_pocket' || spiel === 'rotation') {
    const racks = (daten as { racks?: unknown } | null)?.racks;
    if (!Array.isArray(racks)) return '';
    return racks.map((r) => (zahlen(r) ? r.reduce((a, b) => a + b, 0) : String(r))).join(' · ');
  }
  if (spiel === 'bowlliard') return framesText(daten);
  const e = spiel === 'equal_offense' ? equalOffense(daten) : null;
  if (e) return `Stufe ${e.stufe}: ${e.versuche.join(' · ')}`;
  const x = spiel === 'x_ball' ? xBall(daten) : null;
  if (x) return `${x.klasse}-Ball bis ±${satzZiel(x)}, ab ${mitVorzeichen(x.start)}: ${x.racks.join(' · ')}`;
  return '';
}

export function ergebnisText(spiel: TrainingsspielArt, wert: number, daten: unknown, gewonnen: boolean | null = null): string {
  const p = partieDaten(daten);
  if (p) {
    const punkte = (n: number) => (n < 0 ? `−${-n}` : String(n));
    return `${punkte(p.eigene)} : ${punkte(p.gegner)} ${gewonnen ? 'gewonnen' : 'verloren'}${p.ende === 'fouls' ? ' (3 Fouls)' : ''}`;
  }
  const b = spiel === 'bowlliard' ? bowlliard(daten) : null;
  if (b?.fouls.length) return `${wert} (${zwischenstaende(b.frames).at(-1) ?? '?'} − ${foulText(b.fouls.length)})`;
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
