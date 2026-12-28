import { describe, expect, test } from 'vitest';
import { artenTooltip, artVorschlag, STANDARD_EINSTELLUNGEN, trainingAn, ratingAn, ratingWertenVorbelegung, turnierartFehler, vereinsEinstellungen, vereinsKuerzel } from '../src/vereinseinstellungen';
import { saisonAus, saisonListe } from '../src/mannschaften';

describe('Vereinseinstellungen', () => {
  test('ohne Einstellungen gilt der Standard', () => {
    expect(vereinsEinstellungen({})).toEqual(STANDARD_EINSTELLUNGEN);
    expect(vereinsEinstellungen(null)).toEqual(STANDARD_EINSTELLUNGEN);
  });

  test('Handicap und Rating sind bei neuen Turnieren aus, bis der Verein sie einschaltet', () => {
    expect(vereinsEinstellungen({}).turnier).toMatchObject({ vorgabe: false, ratingWerten: false });
    const an = vereinsEinstellungen({ turnier: { vorgabe: true, ratingWerten: true } });
    expect(an.turnier).toMatchObject({ vorgabe: true, ratingWerten: true });
    expect(ratingWertenVorbelegung(vereinsEinstellungen({}))).toBe(false);
    expect(ratingWertenVorbelegung(an)).toBe(true);
    // Rating ausgeblendet: Im Hintergrund wird weiter gewertet
    expect(ratingWertenVorbelegung(vereinsEinstellungen({ rating: false }))).toBe(true);
  });

  test('gespeicherte Werte werden uebernommen', () => {
    const e = vereinsEinstellungen({
      turnier: { raceTo: 7, disziplin: '8-ball', modus: 'gruppen-ko', vorgabe: false, staerke: 60, obergrenze: 3, ratingWerten: false },
      liga: { liga: 'bezirksliga', mannschaftRang: 2 },
      saisonbeginn: 8
    });
    expect(e.turnier).toEqual({
      raceTo: 7,
      disziplin: '8-ball',
      modus: 'gruppen-ko',
      vorgabe: false,
      staerke: 60,
      obergrenze: 3,
      ratingWerten: false,
      art: null,
      einzelBis: 7,
      zweiBis: 15,
      minutenJePartie: 35
    });
    expect(e.liga).toEqual({ liga: 'bezirksliga', mannschaftRang: 2 });
    expect(e.saisonbeginn).toBe(8);
  });

  test('Grenzen fuer den Modus-Vorschlag', () => {
    expect(vereinsEinstellungen({ turnier: { einzelBis: 6, zweiBis: 12 } }).turnier).toMatchObject({ einzelBis: 6, zweiBis: 12 });
    // ausserhalb der Modus-Grenzen oder nicht aufsteigend: zurueck auf brauchbare Werte
    expect(vereinsEinstellungen({ turnier: { einzelBis: 20, zweiBis: 40 } }).turnier).toMatchObject({ einzelBis: 7, zweiBis: 15 });
    expect(vereinsEinstellungen({ turnier: { einzelBis: 10, zweiBis: 9 } }).turnier).toMatchObject({ einzelBis: 10, zweiBis: 15 });
  });

  test('Chat nur, wenn ausdruecklich eingeschaltet', () => {
    expect(STANDARD_EINSTELLUNGEN.chat).toBe(false);
    expect(vereinsEinstellungen({ chat: true }).chat).toBe(true);
    expect(vereinsEinstellungen({ chat: 'ja' }).chat).toBe(false);
  });

  test('Training nur, wenn ausdruecklich freigeschaltet', () => {
    expect(STANDARD_EINSTELLUNGEN.training).toBe(false);
    expect(vereinsEinstellungen({ training: true }).training).toBe(true);
    expect(vereinsEinstellungen({ training: 'ja' }).training).toBe(false);
    expect(trainingAn(null)).toBe(false);
    expect(trainingAn({ einstellungen: { training: true } })).toBe(true);
  });

  test('Vereins-Rating ist an, solange es nicht ausdruecklich aus ist', () => {
    expect(STANDARD_EINSTELLUNGEN.rating).toBe(true);
    expect(vereinsEinstellungen({ rating: false }).rating).toBe(false);
    expect(vereinsEinstellungen({ rating: 'nein' }).rating).toBe(true);
    expect(ratingAn(null)).toBe(true);
    expect(ratingAn({ einstellungen: { rating: false } })).toBe(false);
  });

  test('unbrauchbare Werte fallen auf den Standard zurueck', () => {
    const e = vereinsEinstellungen({
      turnier: { raceTo: 0, disziplin: 'snooker', modus: 'einzelspiel', staerke: 150, obergrenze: -1 },
      liga: { liga: 'weltliga', mannschaftRang: 1.5 },
      saisonbeginn: 13
    });
    expect(e).toEqual(STANDARD_EINSTELLUNGEN);
  });

  test('Turnierarten: bereinigt, Vorgabe nur aus der Liste', () => {
    const e = vereinsEinstellungen({
      turnierarten: [' Liga-Spiel ', '', 'liga-spiel', 'Vereinsmeisterschaft', 7],
      turnier: { art: 'Vereinsmeisterschaft' }
    });
    expect(e.turnierarten).toEqual(['Liga-Spiel', 'Vereinsmeisterschaft']);
    expect(e.turnier.art).toBe('Vereinsmeisterschaft');
    expect(vereinsEinstellungen({ turnierarten: ['Pokal'], turnier: { art: 'Gibt es nicht' } }).turnier.art).toBeNull();
  });

  test('Erklaerung je Turnierart: gespeichert, sonst Vorschlag', () => {
    const e = vereinsEinstellungen({
      turnierarten: ['Vereinsmeisterschaft', 'Freies Turnier', 'Pokal', 'Nachtturnier'],
      artErklaerungen: { 'Freies Turnier': '', Pokal: ' KO bis zum Finale ', Nachtturnier: 7, Fremd: 'x' }
    });
    expect(e.artErklaerungen).toEqual({
      Vereinsmeisterschaft: 'Internes Vereinsturnier, auf Wunsch mit Gästen.',
      'Freies Turnier': '', // vom Verein geleert: kein Vorschlag mehr
      Pokal: 'KO bis zum Finale',
      Nachtturnier: ''
    });
    expect(artenTooltip(e)).toBe('Vereinsmeisterschaft: Internes Vereinsturnier, auf Wunsch mit Gästen.\nPokal: KO bis zum Finale');
    expect(artenTooltip(vereinsEinstellungen({}))).toBeUndefined();
    expect(artVorschlag('Spaß Turnier')).toContain('Spaß-Liga');
    expect(artVorschlag('spaß-turnier')).toBe(artVorschlag('Spaß Turnier'));
    expect(artVorschlag('constructor')).toBe('');
  });

  test('neue Turnierart pruefen', () => {
    expect(turnierartFehler(['Liga-Spiel'], ' Pokal ')).toBeNull();
    expect(turnierartFehler(['Liga-Spiel'], 'LIGA-SPIEL')).toBe('„LIGA-SPIEL“ gibt es schon.');
    expect(turnierartFehler([], '  ')).toBe('Bitte einen Namen für die Turnierart eingeben.');
  });

  test('Kuerzel aus Kurzname, sonst aus dem Namen', () => {
    expect(vereinsKuerzel('bw', 'B&W Verden')).toBe('BW');
    expect(vereinsKuerzel('', 'Verden')).toBe('VE');
    expect(vereinsKuerzel(null, null)).toBe('CU');
  });
});

describe('Saisonbeginn', () => {
  test('Standard Juli', () => {
    expect(saisonAus('2026-06-30')).toBe('2025/26');
    expect(saisonAus('2026-07-01')).toBe('2026/27');
  });

  test('anderer Beginn, zum Beispiel August', () => {
    expect(saisonAus('2026-07-15', 8)).toBe('2025/26');
    expect(saisonAus('2026-08-01', 8)).toBe('2026/27');
    expect(saisonListe('2026-07-15', 8)).toEqual(['2023/24', '2024/25', '2025/26', '2026/27']);
  });

  test('Saison im Kalenderjahr (Beginn Januar)', () => {
    expect(saisonAus('2026-01-01', 1)).toBe('2026/27');
    expect(saisonAus('2026-12-31', 1)).toBe('2026/27');
  });
});
