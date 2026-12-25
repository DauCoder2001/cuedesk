import { describe, expect, test } from 'vitest';
import { framesText, uebersicht } from '../src/training';
import type { Trainingsspiel } from '../src/datenbank.types';

const spiel = (wert: number, am: string, art: Trainingsspiel['spiel'] = 'bowlliard') =>
  ({ id: am, spiel: art, wert, gespielt_am: am, daten: {} }) as Trainingsspiel;

describe('Trainingsspiele', () => {
  test('bestes, Schnitt und letztes je Spiel, unabhaengig von der Reihenfolge', () => {
    const u = uebersicht([spiel(120, '2026-12-27'), spiel(228, '2026-12-25'), spiel(150, '2026-12-26'), spiel(40, '2026-12-25', 'rotation')]);
    expect(u).toEqual([
      { spiel: 'bowlliard', anzahl: 3, bestes: 228, schnitt: 166, letztes: 120 },
      { spiel: 'rotation', anzahl: 1, bestes: 40, schnitt: 40, letztes: 40 }
    ]);
    expect(uebersicht([])).toEqual([]);
  });
  test('Frames als Text', () => {
    expect(framesText({ frames: [[10], [4, 6], [8, 0], [10, 10, 10]] })).toBe('X · 4/ · 8- · XXX');
    expect(framesText(null)).toBe('');
    expect(framesText({ frames: 'x' })).toBe('');
  });
});
