import { describe, expect, test } from 'vitest';
import { ergebnisZeile, protokollNamen, trainingsProtokollErgaenzen, trainingsProtokollFuer, trainingsProtokollLesen, trainingsProtokollOhne } from '../scoreboards/js/training-protokoll';
import type { TrainingsEintrag } from '../scoreboards/js/training-protokoll';
import type { Ergebnis } from '../scoreboards/js/training-regeln';

const gast = (name = 'Gast') => ({ name, sitzung: null });
const mitglied = (id: string) => ({ id, name: `Spieler ${id}`, sitzung: 's' });
const rotation: Ergebnis = { spiel: 'rotation', wert: 21, daten: { racks: [[1, 2], [3], [], [15], []] } };
const pocket: Ergebnis = { spiel: 'one_pocket', wert: 20, daten: { racks: [4, 4, 4, 4, 4] } };

describe('Protokoll der Trainingsspiele', () => {
  test('Ergebnis und Einzelheiten je Spiel', () => {
    expect(ergebnisZeile(rotation)).toEqual({ ergebnis: '21', einzelheiten: '3 · 3 · 0 · 15 · 0' });
    expect(ergebnisZeile(pocket)).toEqual({ ergebnis: '20', einzelheiten: '4 · 4 · 4 · 4 · 4' });
    const frames = [[10], [4, 6], ...Array.from({ length: 8 }, () => [3, 0])];
    expect(ergebnisZeile({ spiel: 'bowlliard', wert: 56, daten: { frames, fouls: [3] } })).toEqual({ ergebnis: '56', einzelheiten: '1 Strike · 1 Spare · 1 Foul' });
    expect(ergebnisZeile({ spiel: 'equal_offense', wert: 12, daten: { stufe: 2, versuche: [5, 7] } }).einzelheiten).toBe('Stufe 2: 5 · 7');
    expect(ergebnisZeile({ spiel: 'x_ball', wert: 3, daten: { klasse: 3, start: 0, racks: [1, 1, 2, 3, 1] } })).toEqual({ ergebnis: 'verloren', einzelheiten: '3-Ball · Stand −5 · 5 Racks' });
    const partie = { eigene: -3, gegner: 2, gewonnen: false, ende: 'fouls' as const, anstoss: true };
    expect(ergebnisZeile({ spiel: 'one_pocket', art: 'zu_zweit', wert: -3, daten: partie })).toEqual({ ergebnis: '−3 : 2', einzelheiten: '3 Fouls in Folge' });
  });

  test('je Spiel hoechstens 10, neueste vorn, andere Spiele bleiben', () => {
    let liste = trainingsProtokollErgaenzen([], { kennung: 'p', e: pocket, spieler: [gast()], gastnamen: true }, 1);
    for (let n = 1; n <= 12; n += 1) liste = trainingsProtokollErgaenzen(liste, { kennung: `r${n}`, e: rotation, spieler: [gast()], gastnamen: true }, n);
    const nur = trainingsProtokollFuer(liste, 'rotation', []);
    expect(nur.map((x) => x.kennung)).toEqual(['r12', 'r11', 'r10', 'r9', 'r8', 'r7', 'r6', 'r5', 'r4', 'r3']);
    expect(trainingsProtokollFuer(liste, 'one_pocket', [])).toHaveLength(1);
  });

  test('dieselbe Partie steht nur einmal, Undo nimmt sie heraus', () => {
    const p = { kennung: 'a', e: rotation, spieler: [gast()], gastnamen: true };
    const eins = trainingsProtokollErgaenzen([], p, 1);
    const zwei = trainingsProtokollErgaenzen(eins, { ...p, spieler: [gast('Uwe')] }, 99);
    expect(zwei).toHaveLength(1);
    expect(zwei[0]).toMatchObject({ zeit: 1, namen: ['Uwe'] });
    expect(trainingsProtokollOhne(zwei, 'a')).toEqual([]);
  });

  test('Partien Angemeldeter sieht nur, wer beteiligt und angemeldet ist', () => {
    let liste: TrainingsEintrag[] = [];
    liste = trainingsProtokollErgaenzen(liste, { kennung: 'g', e: rotation, spieler: [gast()], gastnamen: false }, 1);
    liste = trainingsProtokollErgaenzen(liste, { kennung: 'm', e: rotation, spieler: [gast('Uwe'), mitglied('1')], gastnamen: false }, 2);
    const sicht = (...ids: string[]) => trainingsProtokollFuer(liste, 'rotation', ids).map((x) => x.kennung);
    expect(sicht()).toEqual(['g']);
    expect(sicht('2')).toEqual(['g']);
    expect(sicht('2', '1')).toEqual(['m', 'g']);
    expect(JSON.stringify(liste)).not.toContain('Uwe');
  });

  test('Gastnamen nur in der Offline-Fassung', () => {
    expect(protokollNamen([gast('Uwe'), gast()], true)).toEqual(['Uwe', 'Gast']);
    expect(protokollNamen([gast('Uwe'), gast()], false)).toEqual(['Gast 1', 'Gast 2']);
    expect(protokollNamen([gast(), gast()], true)).toEqual(['Gast 1', 'Gast 2']);
    expect(protokollNamen([gast('Uwe'), mitglied('1')], false)).toEqual(['Gast', 'Spieler 1']);
  });

  test('kaputter Speicher ergibt eine leere Liste', () => {
    expect(trainingsProtokollLesen(null)).toEqual([]);
    expect(trainingsProtokollLesen('{kaputt')).toEqual([]);
    expect(trainingsProtokollLesen('[{"spiel":"rotation"},null,3]')).toEqual([]);
  });
});
