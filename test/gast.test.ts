import { describe, expect, test } from 'vitest';
import { gastAngelegtText, gastVereine, gastVereinSauber, gastWegLesen, spielerPasst, vereinAusGegner } from '../src/gast';

describe('Herkunft von Gaesten', () => {
  test('Mannschaftsnummer faellt weg, Zahlen im Vereinsnamen bleiben', () => {
    expect(vereinAusGegner('BC Musterstadt 2')).toBe('BC Musterstadt');
    expect(vereinAusGegner('BC Musterstadt II')).toBe('BC Musterstadt');
    expect(vereinAusGegner('SC Beispiel 98')).toBe('SC Beispiel 98');
    expect(vereinAusGegner('1. PBC Beispiel')).toBe('1. PBC Beispiel');
    expect(vereinAusGegner('  ')).toBeNull();
    expect(vereinAusGegner(undefined)).toBeNull();
  });

  test('Eingabe: Leerraum und Laenge', () => {
    expect(gastVereinSauber('  BC   Musterstadt ')).toBe('BC Musterstadt');
    expect(gastVereinSauber('')).toBeNull();
    expect(gastVereinSauber('x'.repeat(200))).toHaveLength(80);
  });

  test('unbekannter Weg wird nicht uebernommen', () => {
    expect(gastWegLesen('tablet')).toBe('tablet');
    expect(gastWegLesen('toString')).toBeNull();
    expect(gastWegLesen(null)).toBeNull();
  });

  test('Vorschlaege ohne Dopplung, sortiert', () => {
    expect(gastVereine([{ gast_verein: 'SC B' }, { gast_verein: null }, { gast_verein: 'BC A' }, { gast_verein: 'SC B' }])).toEqual(['BC A', 'SC B']);
  });

  test('Suche findet den Verein nur bei Gaesten', () => {
    const p = { vorname: 'Anna', nachname: 'Beispiel', kuerzel: null, status: 'gast' as const, gast_verein: 'BC Musterstadt' };
    expect(spielerPasst(p, 'muster')).toBe(true);
    expect(spielerPasst(p, 'beispiel')).toBe(true);
    expect(spielerPasst({ ...p, status: 'mitglied' }, 'muster')).toBe(false);
    expect(spielerPasst(p, '')).toBe(true);
  });

  test('Zeile zum Anlegen, bei alten Gaesten ohne Weg', () => {
    expect(gastAngelegtText({ erstellt_am: '2026-11-12T12:00:00Z', gast_weg: 'mannschaftspass' })).toBe('Angelegt am 12.11.2026 · aus Mannschaftspass');
    expect(gastAngelegtText({ erstellt_am: '2026-11-12T12:00:00Z', gast_weg: null })).toBe('Angelegt am 12.11.2026');
  });
});
