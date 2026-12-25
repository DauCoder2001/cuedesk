import { describe, expect, test } from 'vitest';
import { eintragen, endergebnis, lage, nachSenden, offeneLesen, SITZUNG_MS, zeichen, zurueck, zwischenstaende } from '../scoreboards/js/training-regeln';
import type { Frames } from '../scoreboards/js/training-regeln';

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
