import { describe, expect, test } from 'vitest';
import {
  bogen, satzFertig, foulText, eintragen, endenDanach, endergebnis, partieAus, partieStand, rotationRacks, sitzungen, istSerie, kugelnVonBis, lage, LEER, nachSenden, offeneLesen, satzStand, SITZUNG_MS, standNach, standText, STUFEN, stufenStand,
  weiter, zeichen, zurueck, zwischenstaende
} from '../scoreboards/js/training-regeln';
import type { Frames, Offen, Zug, XBall } from '../scoreboards/js/training-regeln';

const spiel = (...aufnahmen: number[]) => aufnahmen.reduce<Frames>((f, n) => eintragen(f, n), []);

describe('Bowlliard', () => {
  test('Rechenbeispiel der Spielanleitung: 228', () => {
    const f = spiel(10, 10, 10, 4, 6, 10, 10, 8, 0, 3, 7, 10, 10, 10, 10);
    expect(zwischenstaende(f)).toEqual([30, 54, 74, 94, 122, 140, 148, 168, 198, 228]);
    expect(endergebnis(f)).toBe(228);
    expect(f.map(zeichen).map((z) => z.join(''))).toEqual(['X', 'X', 'X', '4/', 'X', 'X', '8-', '3/', 'X', 'XXX']);
  });
  test('perfektes Spiel 300, nur Nullen 0, nur Spares mit 5 ergibt 150', () => {
    expect(endergebnis(spiel(...Array(12).fill(10)))).toBe(300);
    expect(endergebnis(spiel(...Array(20).fill(0)))).toBe(0);
    expect(endergebnis(spiel(...Array(21).fill(5)))).toBe(150);
  });
  test('10. Frame: offen endet nach zwei Aufnahmen, Spare bringt eine, Strike zwei', () => {
    const neun = Array(18).fill(0);
    expect(lage(spiel(...neun, 3, 4)).fertig).toBe(true);
    expect(lage(spiel(...neun, 3, 7))).toEqual({ fertig: false, frame: 9, aufnahme: 2, rest: 10 });
    expect(endergebnis(spiel(...neun, 3, 7, 6))).toBe(16);
    expect(lage(spiel(...neun, 10))).toEqual({ fertig: false, frame: 9, aufnahme: 1, rest: 10 });
    expect(lage(spiel(...neun, 10, 4))).toEqual({ fertig: false, frame: 9, aufnahme: 2, rest: 6 });
    expect(zeichen([10, 4, 6])).toEqual(['X', '4', '/']);
    expect(zeichen([3, 7, 10])).toEqual(['3', '/', 'X']);
    expect(zeichen([0, 10])).toEqual(['-', '/']);
  });
  test('Bonus offen: Zwischenstand erst, wenn er feststeht', () => {
    expect(zwischenstaende(spiel(10)).slice(0, 2)).toEqual([null, null]);
    expect(zwischenstaende(spiel(10, 3)).slice(0, 2)).toEqual([null, null]);
    expect(zwischenstaende(spiel(10, 3, 4)).slice(0, 3)).toEqual([17, 24, null]);
    expect(endergebnis(spiel(10, 3, 4))).toBeNull();
  });
  test('mehr Kugeln als auf dem Tisch und Eintraege nach dem Ende aendern nichts', () => {
    const f = spiel(7);
    expect(eintragen(f, 4)).toBe(f);
    expect(eintragen(f, -1)).toBe(f);
    const ende = spiel(...Array(12).fill(10));
    expect(eintragen(ende, 1)).toBe(ende);
  });
  test('Rueckgaengig nimmt genau eine Aufnahme zurueck, auch ueber die Frame-Grenze', () => {
    expect(zurueck(spiel(10, 3, 4))).toEqual([[10], [3]]);
    expect(zurueck(spiel(10, 3))).toEqual([[10]]);
    expect(zurueck([])).toEqual([]);
  });
});

describe('Nachsenden', () => {
  const am = '2026-12-25T12:00:00Z';
  const t = Date.parse(am);
  test('Stoerung: spaeter erneut, bis die Anmeldung abgelaufen ist', () => {
    expect(nachSenden('', am, t + 1000)).toBe('spaeter');
    expect(nachSenden(undefined, am, t + SITZUNG_MS + 1)).toBe('aufgeben');
  });
  test('Ablehnung durch CueDesk: aufgeben', () => expect(nachSenden('P0001', am, t)).toBe('aufgeben'));
  test('unlesbarer Speicher ergibt leere Liste', () => {
    expect(offeneLesen('kaputt')).toEqual([]);
    expect(offeneLesen(null)).toEqual([]);
    expect(offeneLesen('[{"kennung":"a","sitzung":"b"},{"x":1}]')).toHaveLength(1);
  });
});

describe('Run-Out 15+', () => {
  const stufe = (...d: [number, number][]) => stufenStand(d).stufe;
  test('Aufstieg erst nach zweimal Ziel, nicht unbedingt hintereinander', () => {
    expect(stufe()).toBe(1);
    expect(stufe([1, 120])).toBe(1);
    expect(stufe([1, 119], [1, 119], [1, 119])).toBe(1);
    expect(stufe([1, 120], [1, 60], [1, 135])).toBe(2);
  });
  test('Abstieg nur im ersten Durchgang nach dem Aufstieg', () => {
    const auf: [number, number][] = [[1, 120], [1, 120]];
    expect(stufe(...auf, [2, 59])).toBe(1);
    expect(stufe(...auf, [2, 60], [2, 10])).toBe(2);
    expect(stufe(...auf, [2, 59], [1, 120])).toBe(1); // Zaehlen beginnt neu
  });
  test('von Hand gewaehlte Stufe gilt, ohne Probe-Durchgang; Stufe 4 ist das Ende', () => {
    expect(stufe([3, 5])).toBe(3);
    expect(stufe([4, 170], [4, 200], [4, 200])).toBe(4);
    expect(STUFEN.map((s, i) => istSerie(i + 1))).toEqual([false, false, false, true]);
  });
  test('Mindestwert ist ab Stufe 2 das halbe Ziel', () => {
    expect(STUFEN.map((s) => s.mindest)).toEqual([0, 60, 60, 85]);
    expect(STUFEN.slice(1).every((s) => s.mindest === s.ziel / 2)).toBe(true);
  });
  test('alte Ergebnisse aus Stufe 5 aendern die Stufe nicht', () => {
    expect(stufe([4, 170], [4, 200], [5, 280], [5, 100])).toBe(4);
    expect(stufe([5, 280])).toBe(1);
  });
});

describe('Progressive X-Ball', () => {
  const satz = (klasse: number, start: number, ...racks: number[]) => ({ klasse, start, racks });
  test('0 Restkugeln +1, sonst -1; Klassenwechsel bei 5, Grenzen 2 und 15', () => {
    expect(weiter(null)).toEqual({ klasse: 3, start: 0, ziel: 5 });
    expect(satzStand(satz(5, 2, 0, 3, 0))).toBe(3);
    expect(weiter(satz(5, 2, 0, 3, 0))).toEqual({ klasse: 5, start: 3, ziel: 5 });
    expect(weiter(satz(5, 3, 0, 0))).toEqual({ klasse: 6, start: 0, ziel: 5 });
    expect(weiter(satz(5, -4, 5))).toEqual({ klasse: 4, start: 0, ziel: 5 });
    expect(weiter(satz(2, -4, 1))).toEqual({ klasse: 2, start: 0, ziel: 5 });
    expect(weiter(satz(15, 4, 0))).toEqual({ klasse: 15, start: 0, ziel: 5 });
  });
  test('Kugeln bis 9 rueckwaerts gezaehlt', () => {
    expect([2, 3, 9, 10, 15].map(kugelnVonBis)).toEqual([[8, 9], [7, 9], [1, 9], [1, 10], [1, 15]]);
  });
});

describe('Eigener Stand', () => {
  test('Text je Spiel, auch nach neuen Ergebnissen', () => {
    expect(standText(LEER, 'bowlliard')).toMatch(/300/);
    let s = standNach({ ...LEER, bowlliard: 122 }, { spiel: 'bowlliard', wert: 90, daten: { frames: [] } });
    expect(standText(s, 'bowlliard')).toBe('bestes 122');
    s = standNach(s, { spiel: 'equal_offense', wert: 120, daten: { stufe: 1, versuche: [] } });
    expect(standText(s, 'equal_offense')).toBe('Stufe 1 · bestes 120');
    s = standNach(s, { spiel: 'equal_offense', wert: 125, daten: { stufe: 1, versuche: [] } });
    expect(standText(s, 'equal_offense')).toBe('Stufe 2 · neu erreicht');
    s = standNach(s, { spiel: 'x_ball', wert: 5, daten: { klasse: 5, start: 0, racks: [1, 1] } });
    expect(standText(s, 'x_ball')).toBe('5-Ball · Stand −2, weiterspielen');
  });
});

describe('Rotation allein', () => {
  test('Fehler und Foul beenden das Rack, das volle Rack endet von selbst', () => {
    const alle: Zug[] = Array.from({ length: 15 }, (_, i) => i + 1);
    expect(rotationRacks([1, 2, 9, 'verschossen', 'foul', 1])).toEqual({ racks: [[1, 2, 9], []], offen: [1] });
    expect(rotationRacks(alle).racks).toHaveLength(1);
    expect(rotationRacks(alle).offen).toEqual([]);
  });
});

describe('Partien zu zweit', () => {
  test('One Pocket: Punkte in beide Taschen, Foul auch unter 0, Sieg bei 8', () => {
    const s = partieStand('one_pocket', 0, ['foul', 'tasche1', 'tasche0', 'verschossen']);
    expect(s).toMatchObject({ punkte: [0, 1], fouls: [1, 0], dran: 0, sieger: null });
    const acht = Array<Zug>(8).fill('tasche1');
    expect(partieStand('one_pocket', 0, [...acht, 'tasche0'])).toMatchObject({ punkte: [0, 8], sieger: 1, ende: 'punkte' });
  });
  test('drei Fouls in Folge verlieren; ein eigener Punkt oder eine Aufnahme ohne Foul beendet die Folge', () => {
    expect(partieStand('rotation', 0, ['foul', 'verschossen', 'foul', 'verschossen', 'foul'])).toMatchObject({ sieger: 1, ende: 'fouls', punkte: [0, 0] });
    expect(partieStand('rotation', 0, ['foul', 'verschossen', 'foul', 'verschossen', 1, 'foul'])).toMatchObject({ sieger: null, fouls: [1, 0] });
    expect(partieStand('rotation', 0, ['foul', 'verschossen', 'foul', 'verschossen', 'sicherheit', 'verschossen', 'foul']).sieger).toBeNull();
  });
  test('Rotation: 61 gewinnt, doppelte Kugel zaehlt nicht, bei 60:60 die letzte Kugel', () => {
    expect(partieStand('rotation', 1, [15, 15, 14, 13, 12, 7])).toMatchObject({ punkte: [0, 61], sieger: 1 });
    const gleich = partieStand('rotation', 0, [15, 14, 13, 12, 6, 'verschossen', 1, 2, 3, 4, 5, 7, 8, 9, 10, 11]);
    expect(gleich).toMatchObject({ punkte: [60, 60], sieger: 1, ende: 'punkte' });
  });
  test('Ergebnis aus Sicht beider Spieler, nichts vor dem Ende', () => {
    const s = partieStand('rotation', 0, [15, 14, 13, 12, 7]);
    expect(partieAus(s, 0, 0)).toEqual({ eigene: 61, gegner: 0, gewonnen: true, ende: 'punkte', anstoss: true });
    expect(partieAus(s, 1, 0)).toEqual({ eigene: 0, gegner: 61, gewonnen: false, ende: 'punkte', anstoss: false });
    expect(partieAus(partieStand('rotation', 0, [15]), 0, 0)).toBeNull();
  });
  test('Bilanz in der Spielauswahl; wartende Anmeldungen auch aus aelterem Speicher', () => {
    expect(standText(LEER, 'one_pocket')).toBe('allein oder zu zweit bis 8');
    let s = standNach(LEER, { spiel: 'one_pocket', wert: 35, daten: { racks: [6, 9, 0, 15, 5] } });
    s = standNach(s, { spiel: 'one_pocket', art: 'zu_zweit', wert: 8, daten: { eigene: 8, gegner: 5, gewonnen: true, ende: 'punkte', anstoss: true } });
    expect(standText(s, 'one_pocket')).toBe('bestes 35 · zu zweit 1 von 1 gewonnen');
    const e = { sitzung: 'a', gegnerSitzung: 'b' } as Offen;
    expect(sitzungen(e)).toEqual(['a', 'b']);
    expect(endenDanach(e)).toEqual([]);
    expect(endenDanach({ ...e, abgemeldet: true })).toEqual(['a']);
    expect(endenDanach({ ...e, abgemeldet: ['b'] })).toEqual(['b']);
  });
});

describe('Schalter am Tablet', () => {
  test('X-Ball bis 10: bei 5 geht es weiter, die Satzlaenge bleibt', () => {
    const x: XBall = { klasse: 5, start: 4, racks: [0], ziel: 10 };
    expect(satzFertig(x)).toBe(false);
    expect(weiter(x)).toEqual({ klasse: 5, start: 5, ziel: 10 });
    expect(weiter({ ...x, start: 9 })).toEqual({ klasse: 6, start: 0, ziel: 10 });
    expect(weiter({ ...x, start: -9, racks: [1] })).toEqual({ klasse: 4, start: 0, ziel: 10 });
    expect(standText({ ...LEER, x_ball: x }, 'x_ball')).toBe('5-Ball bis ±10 · Stand +5, weiterspielen');
  });
  test('Bowlliard: Abzug je Foul, nie unter 0, Zeichen mit F', () => {
    const nullen = Array.from({ length: 10 }, () => [0, 0]);
    expect(endergebnis(nullen, 3)).toBe(0);
    const f = [[6, 3], ...Array.from({ length: 9 }, () => [5, 4])];
    expect(endergebnis(f)).toBe(90);
    expect(endergebnis(f, 2)).toBe(88);
    expect(bogen([[10], [7, 3], [0, 4]], [1, 3])).toEqual([['X'], ['7F', '/'], ['-F', '4']]);
    expect(foulText(1) + ', ' + foulText(2)).toBe('1 Foul, 2 Fouls');
  });
});
