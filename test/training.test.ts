import { describe, expect, test } from 'vitest';
import { bilanz, ergebnisText, framesText, gruppe, stufeJetzt, uebersicht, verlaufText, xBallJetzt } from '../src/training';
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
  test('Equal Offense und X-Ball als Text; Unlesbares bleibt leer', () => {
    expect(verlaufText('equal_offense', { stufe: 2, versuche: [11, 8] })).toBe('Stufe 2: 11 · 8');
    expect(verlaufText('equal_offense', {})).toBe('');
    const x = { klasse: 5, start: -2, racks: [0, 3] };
    expect(verlaufText('x_ball', x)).toBe('5-Ball bis ±5, ab −2: 0 · 3');
    expect(ergebnisText('x_ball', 5, x)).toBe('−2 unterbrochen');
    expect(ergebnisText('x_ball', 5, { ...x, start: 4, racks: [0] })).toBe('+5 gewonnen');
    expect(ergebnisText('bowlliard', 228, {})).toBe('228');
    expect(verlaufText('x_ball', { ...x, ziel: 10 })).toBe('5-Ball bis ±10, ab −2: 0 · 3');
    expect(ergebnisText('x_ball', 5, { ...x, start: 4, racks: [0], ziel: 10 })).toBe('+5 unterbrochen');
  });
  test('Bowlliard mit Strafpunkten: F im Verlauf, Abzug beim Ergebnis', () => {
    const frames = [[6, 3], ...Array.from({ length: 9 }, () => [5, 4])];
    expect(verlaufText('bowlliard', { frames, fouls: [0, 3] })).toMatch(/^6F3 · 54F · 54 · /);
    expect(ergebnisText('bowlliard', 88, { frames, fouls: [0, 3] })).toBe('88 (90 − 2 Fouls)');
    expect(ergebnisText('bowlliard', 90, { frames, fouls: [] })).toBe('90');
  });
  test('One Pocket und Rotation: Racks, Gegner und Bilanz', () => {
    expect(verlaufText('one_pocket', { racks: [6, 9, 0, 15, 5] })).toBe('6 · 9 · 0 · 15 · 5');
    expect(verlaufText('rotation', { racks: [[1, 2, 9], [], [15]] })).toBe('12 · 0 · 15');
    const p = { eigene: -1, gegner: 8, ende: 'punkte', anstoss: true };
    expect(verlaufText('one_pocket', p, { name: 'Tim', gast: false })).toBe('gegen Tim');
    expect(verlaufText('one_pocket', p, { name: null, gast: true })).toBe('gegen Gast');
    expect(ergebnisText('one_pocket', -1, p, false)).toBe('−1 : 8 verloren');
    expect(ergebnisText('rotation', 20, { eigene: 20, gegner: 30, ende: 'fouls' }, true)).toBe('20 : 30 gewonnen (3 Fouls)');
    const zweit = (gewonnen: boolean) => ({ ...spiel(8, '2026-12-25', 'one_pocket'), art: 'zu_zweit', gewonnen }) as Trainingsspiel;
    expect(bilanz([zweit(true), zweit(false), spiel(35, '2026-12-25', 'one_pocket')], 'one_pocket')).toEqual({ partien: 2, siege: 1 });
    expect(uebersicht([zweit(true)])).toEqual([{ spiel: 'one_pocket', anzahl: 0, bestes: 0, schnitt: 0, letztes: 0 }]);
    expect([gruppe(zweit(true)), gruppe(spiel(1, '', 'rotation')), gruppe(spiel(1, ''))]).toEqual(['Zu zweit', 'Allein', '']);
  });
  test('aktuelle Stufe und Kugelzahl aus der Reihenfolge der Ergebnisse', () => {
    const am = (tag: number) => ({ gespielt_am: `2026-12-${tag}`, erstellt_am: `2026-12-${tag}` });
    const eo = (tag: number, stufe: number, wert: number) =>
      ({ ...spiel(wert, '', 'equal_offense'), ...am(tag), daten: { stufe, versuche: [] } }) as Trainingsspiel;
    expect(stufeJetzt([eo(27, 2, 100), eo(26, 1, 130), eo(25, 1, 120)])).toBe(2);
    const xb = (tag: number, klasse: number, start: number, racks: number[], gewonnen: boolean | null) =>
      ({ ...spiel(klasse, '', 'x_ball'), ...am(tag), gewonnen, daten: { klasse, start, racks } }) as Trainingsspiel;
    expect(xBallJetzt([xb(27, 6, 0, [2], null), xb(26, 5, 4, [0], true), xb(25, 5, 0, [0, 0, 0, 0], null)])).toEqual({
      klasse: 6, start: -1, ziel: 5, saetze: 1, gewonnen: 1, hoechste: 5
    });
    expect(xBallJetzt([])).toEqual({ klasse: 3, start: 0, ziel: 5, saetze: 0, gewonnen: 0, hoechste: null });
  });
});
