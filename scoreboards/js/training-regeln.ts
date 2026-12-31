// Rechenregeln der Trainingsspiele (scoreboards/Training.html). Reine
// Rechnung ohne Datenbank und ohne Anzeige, abgesichert durch
// test/training-regeln.test.ts. Die Seite "Trainingsspiele" in CueDesk nutzt
// dieselben Funktionen fuer die Anzeige.
//
// Bowlliard (Standard-Version): 10 Kugeln, freier Anstoss, danach Ball in Hand
// im Kopffeld, ohne Ansage. Je Frame hoechstens zwei Aufnahmen, gezaehlt wird
// wie beim Bowling: Strike = 10 + die naechsten beiden Aufnahmen, Spare = 10 +
// die naechste. Im 10. Frame bringt ein Strike zwei Zusatz-Aufnahmen, ein
// Spare eine. Hoechstwert 300. Auf Wunsch kostet jedes Foul am Ende einen Punkt,
// Frames und Bonus bleiben davon unberuehrt.

export type Frames = number[][]; // je Frame die versenkten Kugeln je Aufnahme

export const FRAMES = 10;
export const KUGELN = 10;

const summe = (z: number[]) => z.reduce((a, b) => a + b, 0);

export function frameFertig(frame: number[], nr: number): boolean {
  if (nr < FRAMES - 1) return frame.length === 2 || frame[0] === KUGELN;
  if (frame.length < 2) return false;
  // 10. Frame: dritte Aufnahme nur nach Strike oder Spare
  return frame.length === 3 || summe(frame) < KUGELN;
}

export type Lage = {
  fertig: boolean;
  frame: number; // 0 bis 9
  aufnahme: number; // 0 bis 2
  rest: number; // Kugeln auf dem Tisch
};

// Wer ist wo dran: naechste offene Aufnahme
export function lage(frames: Frames): Lage {
  const letzter = frames.length - 1;
  if (letzter >= 0 && !frameFertig(frames[letzter], letzter)) {
    const f = frames[letzter];
    // Im 10. Frame wird nach Strike und nach Spare neu aufgebaut
    let rest = KUGELN;
    f.forEach((n) => {
      rest -= n;
      if (rest === 0) rest = KUGELN;
    });
    return { fertig: false, frame: letzter, aufnahme: f.length, rest };
  }
  if (frames.length >= FRAMES) return { fertig: true, frame: FRAMES - 1, aufnahme: 0, rest: 0 };
  return { fertig: false, frame: frames.length, aufnahme: 0, rest: KUGELN };
}

// Aufnahme mit n Kugeln eintragen; Unmoegliches laesst den Stand unveraendert.
export function eintragen(frames: Frames, n: number): Frames {
  const l = lage(frames);
  if (l.fertig || !Number.isInteger(n) || n < 0 || n > l.rest) return frames;
  if (l.aufnahme === 0) return [...frames, [n]];
  return [...frames.slice(0, -1), [...frames[frames.length - 1], n]];
}

export function zurueck(frames: Frames): Frames {
  if (frames.length === 0) return frames;
  const letzter = frames[frames.length - 1].slice(0, -1);
  return letzter.length ? [...frames.slice(0, -1), letzter] : frames.slice(0, -1);
}

// Laufende Summe je Frame; null, solange der Bonus noch offen ist.
export function zwischenstaende(frames: Frames): (number | null)[] {
  const ergebnis: (number | null)[] = [];
  let bisher = 0;
  let offen = false;
  for (let i = 0; i < FRAMES; i += 1) {
    const f = frames[i];
    if (offen || !f || !frameFertig(f, i)) {
      offen = true;
      ergebnis.push(null);
      continue;
    }
    let wert = summe(f);
    if (i < FRAMES - 1 && wert === KUGELN) {
      const danach = frames.slice(i + 1).flat();
      const bonus = f.length === 1 ? 2 : 1;
      if (danach.length < bonus) {
        offen = true;
        ergebnis.push(null);
        continue;
      }
      wert += summe(danach.slice(0, bonus));
    }
    bisher += wert;
    ergebnis.push(bisher);
  }
  return ergebnis;
}

// Abzug fuer Fouls, nie unter 0
export const nachFouls = (punkte: number, fouls: number) => Math.max(0, punkte - fouls);

// Endergebnis oder null, solange nicht alle Frames gespielt sind
export function endergebnis(frames: Frames, fouls = 0): number | null {
  const punkte = lage(frames).fertig ? zwischenstaende(frames)[FRAMES - 1] : null;
  return punkte === null ? null : nachFouls(punkte, fouls);
}

export const foulText = (n: number) => `${n} ${n === 1 ? 'Foul' : 'Fouls'}`;

// Zeichen je Frame; fouls nennt die Aufnahmen mit Foul, durchgezaehlt ab 0
export function bogen(frames: Frames, fouls: number[] = []): string[][] {
  let nr = 0;
  return frames.map((f) => zeichen(f).map((z) => (fouls.includes(nr++) ? `${z}F` : z)));
}

// Zeichen je Aufnahme: X = Strike, / = Spare, - = keine Kugel
export function zeichen(frame: number[]): string[] {
  let rest = KUGELN;
  let neu = true; // volles Rack auf dem Tisch
  return frame.map((n) => {
    const voll = n === rest;
    const z = voll ? (neu ? 'X' : '/') : n === 0 ? '-' : String(n);
    rest = voll ? KUGELN : rest - n;
    neu = voll;
    return z;
  });
}

// ---------- Run-Out 15+ (Kennung equal_offense) ----------
//
// Angelehnt an "Equal Offense" von Jerry Briesath; Stufen und Mindestwerte sind eigene.
// 10 Versuche je Durchgang. Stufe 1 bis 3: 15 Kugeln mit 3, 2 bzw. 1 Aufnahme;
// Stufe 4: 14.1-Serie bis 20 ohne Fehler. Jede Kugel ein Punkt.
// Aufstieg, wenn das Ziel der Stufe zweimal erreicht ist. Abstieg nur, wenn der
// erste Durchgang nach dem Aufstieg unter dem Mindestwert (halbes Ziel) bleibt.
// Eine Stufe 5 gab es bis 0.43.0; alte Ergebnisse daraus zaehlen nicht mehr mit.

export const VERSUCHE = 10;

export type Stufe = { kugeln: number; aufnahmen: number; mindest: number; ziel: number };
export const STUFEN: Stufe[] = [
  { kugeln: 15, aufnahmen: 3, mindest: 0, ziel: 120 },
  { kugeln: 15, aufnahmen: 2, mindest: 60, ziel: 120 },
  { kugeln: 15, aufnahmen: 1, mindest: 60, ziel: 120 },
  { kugeln: 20, aufnahmen: 1, mindest: 85, ziel: 170 }
];

// Stufe 4 baut mitten im Versuch neu auf: dort zaehlen die versenkten
// Kugeln, nicht die auf dem Tisch
export const istSerie = (stufe: number) => STUFEN[stufe - 1].kugeln > 15;

// Durchgaenge als [Stufe, Summe], der aelteste zuerst. Eine von Hand gewaehlte
// andere Stufe gilt ab da, das Zaehlen beginnt dort neu.
export type StufenStand = { stufe: number; ziele: number; probe: boolean };
export function stufenStand(durchgaenge: [number, number][]): StufenStand {
  let s: StufenStand = { stufe: 1, ziele: 0, probe: false };
  for (const [stufe, summeWert] of durchgaenge) {
    if (!STUFEN[stufe - 1]) continue;
    if (stufe !== s.stufe) s = { stufe, ziele: 0, probe: false };
    const { mindest, ziel } = STUFEN[stufe - 1];
    if (s.probe && summeWert < mindest) {
      s = { stufe: stufe - 1, ziele: 0, probe: false };
      continue;
    }
    const ziele = s.ziele + (summeWert >= ziel ? 1 : 0);
    s = ziele >= 2 && stufe < STUFEN.length ? { stufe: stufe + 1, ziele: 0, probe: true } : { stufe, ziele, probe: false };
  }
  return s;
}

// ---------- Run-Out X-Ball (Kennung x_ball) ----------
//
// Angelehnt an "Progressive X-Ball".
// Gespielt wird mit 2 bis 15 Kugeln der Reihe nach in einer Aufnahme. Rack
// geschafft (0 Restkugeln) +1, sonst -1. Bei +5 kommt eine Kugel dazu, bei -5
// faellt eine weg; auf Wunsch geht der Satz bis +10 oder -10. Ein unterbrochener Satz geht mit seinem Stand weiter.

export type SatzZiel = 5 | 10;
export const KLASSE_MIN = 2;
export const KLASSE_MAX = 15;
const KLASSE_START = 3;

// ziel fehlt bei Ergebnissen bis 0.27.0: Satz bis 5
export type XBall = { klasse: number; start: number; racks: number[]; ziel?: SatzZiel };
export const satzZiel = (x: Pick<XBall, 'ziel'>): SatzZiel => x.ziel ?? 5;
export const satzStand = (x: XBall) => x.racks.reduce((s, rest) => s + (rest === 0 ? 1 : -1), x.start);
export const satzFertig = (x: XBall) => Math.abs(satzStand(x)) >= satzZiel(x);

// Womit es nach diesem (Teil-)Satz weitergeht
export function weiter(x: XBall | null): { klasse: number; start: number; ziel: SatzZiel } {
  if (!x) return { klasse: KLASSE_START, start: 0, ziel: 5 };
  const stand = satzStand(x);
  const ziel = satzZiel(x);
  if (stand >= ziel) return { klasse: Math.min(KLASSE_MAX, x.klasse + 1), start: 0, ziel };
  if (stand <= -ziel) return { klasse: Math.max(KLASSE_MIN, x.klasse - 1), start: 0, ziel };
  return { klasse: x.klasse, start: stand, ziel };
}

// Bis 9 Kugeln zaehlt man von der 9 rueckwaerts (3-Ball: 7, 8, 9)
export const kugelnVonBis = (klasse: number): [number, number] => (klasse <= 9 ? [10 - klasse, 9] : [1, klasse]);

export const mitVorzeichen = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + String(Math.abs(n));

// ---------- One Pocket und Rotation, allein ----------
//
// Je 5 Racks mit einer Aufnahme. One Pocket: Kugeln in der Zieltasche, alle
// anderen kommen zurueck. Rotation: die Nummern der versenkten Kugeln.

export const RACKS = 5;
export const RACK_KUGELN = 15;

// Eingaben am Board: Nummer einer versenkten Kugel (Rotation), Kugel in der
// Tasche des Spielers 0 bzw. 1 (One Pocket zu zweit) oder Ende der Aufnahme
export type Zug = number | 'tasche0' | 'tasche1' | 'verschossen' | 'sicherheit' | 'foul';

export function rotationRacks(zuege: Zug[]): { racks: number[][]; offen: number[] } {
  const racks: number[][] = [];
  let offen: number[] = [];
  for (const z of zuege) {
    if (typeof z === 'number') offen.push(z);
    if (typeof z !== 'number' || offen.length === RACK_KUGELN) {
      racks.push(offen);
      offen = [];
    }
  }
  return { racks, offen };
}

// ---------- One Pocket und Rotation, zu zweit ----------
//
// One Pocket bis 8 Kugeln in der eigenen Tasche, ein Foul kostet einen Punkt
// (auch unter 0). Rotation bis 61 Punkte, ein Foul kostet nur die Aufnahme.
// In beiden verliert, wer drei Fouls in Folge begeht; eine Aufnahme ohne Foul
// oder ein eigener Punkt beendet die Folge. Rotation 60:60 bei leerem Tisch:
// Es gewinnt, wer die letzte Kugel versenkt hat.

export type Zweierspiel = 'one_pocket' | 'rotation';
export const ZIEL: Record<Zweierspiel, number> = { one_pocket: 8, rotation: 61 };
const FOULS_VERLOREN = 3;

export type PartieStand = {
  punkte: [number, number];
  fouls: [number, number]; // in Folge
  dran: 0 | 1;
  weg: number[]; // Rotation: Kugeln, die nicht mehr auf dem Tisch liegen
  sieger: 0 | 1 | null;
  ende: 'punkte' | 'fouls' | null;
};

export function partieStand(spiel: Zweierspiel, anstoss: 0 | 1, zuege: Zug[]): PartieStand {
  const s: PartieStand = { punkte: [0, 0], fouls: [0, 0], dran: anstoss, weg: [], sieger: null, ende: null };
  const gewinnt = (wer: 0 | 1, ende: 'punkte' | 'fouls') => {
    s.sieger = wer;
    s.ende = ende;
  };
  for (const z of zuege) {
    if (s.sieger !== null) break;
    const ich = s.dran;
    const er = ich === 0 ? 1 : 0;
    if (typeof z === 'number') {
      if (s.weg.includes(z)) continue;
      s.weg.push(z);
      s.punkte[ich] += z;
      s.fouls[ich] = 0;
      if (s.punkte[ich] >= ZIEL[spiel] || s.weg.length === RACK_KUGELN) gewinnt(ich, 'punkte');
    } else if (z === 'tasche0' || z === 'tasche1') {
      const wer = z === 'tasche0' ? 0 : 1;
      s.punkte[wer] += 1;
      if (wer === ich) s.fouls[ich] = 0;
      if (s.punkte[wer] >= ZIEL[spiel]) gewinnt(wer, 'punkte');
    } else {
      if (z === 'foul') {
        if (spiel === 'one_pocket') s.punkte[ich] -= 1;
        s.fouls[ich] += 1;
        if (s.fouls[ich] === FOULS_VERLOREN) {
          gewinnt(er, 'fouls');
          break;
        }
      } else {
        s.fouls[ich] = 0;
      }
      s.dran = er;
    }
  }
  return s;
}

// Ergebnis aus Sicht eines Spielers
export type Partie = { eigene: number; gegner: number; gewonnen: boolean; ende: 'punkte' | 'fouls'; anstoss: boolean };
export function partieAus(s: PartieStand, ich: 0 | 1, anstoss: 0 | 1): Partie | null {
  if (s.sieger === null || s.ende === null) return null;
  return { eigene: s.punkte[ich], gegner: s.punkte[ich === 0 ? 1 : 0], gewonnen: s.sieger === ich, ende: s.ende, anstoss: anstoss === ich };
}

// ---------- Eigener Stand (Spielauswahl) ----------

export type EqualOffense = { stufe: number; versuche: number[] };
export type Ergebnis =
  | { spiel: 'bowlliard'; wert: number; daten: { frames: Frames; fouls?: number[] } }
  | { spiel: 'equal_offense'; wert: number; daten: EqualOffense }
  | { spiel: 'x_ball'; wert: number; daten: XBall }
  | { spiel: 'one_pocket'; wert: number; daten: { racks: number[] } }
  | { spiel: 'rotation'; wert: number; daten: { racks: number[][] } }
  | { spiel: Zweierspiel; art: 'zu_zweit'; wert: number; daten: Partie };

export type Bilanz = { bestes: number | null; partien: number; siege: number };
export type Stand = { bowlliard: number | null; equal_offense: [number, number][]; x_ball: XBall | null } & Record<Zweierspiel, Bilanz>;
const OHNE: Bilanz = { bestes: null, partien: 0, siege: 0 };
export const LEER: Stand = { bowlliard: null, equal_offense: [], x_ball: null, one_pocket: OHNE, rotation: OHNE };

export function standNach(stand: Stand, e: Ergebnis): Stand {
  if ('art' in e) {
    const b = stand[e.spiel];
    return { ...stand, [e.spiel]: { ...b, partien: b.partien + 1, siege: b.siege + (e.daten.gewonnen ? 1 : 0) } };
  }
  if (e.spiel === 'one_pocket' || e.spiel === 'rotation') {
    const b = stand[e.spiel];
    return { ...stand, [e.spiel]: { ...b, bestes: Math.max(b.bestes ?? 0, e.wert) } };
  }
  if (e.spiel === 'bowlliard') return { ...stand, bowlliard: Math.max(stand.bowlliard ?? 0, e.wert) };
  if (e.spiel === 'equal_offense') return { ...stand, equal_offense: [...stand.equal_offense, [e.daten.stufe, e.wert]] };
  return { ...stand, x_ball: e.daten };
}

export function standText(stand: Stand, spiel: Ergebnis['spiel']): string {
  if (spiel === 'bowlliard') return stand.bowlliard === null ? '10 Frames, höchstens 300 Punkte' : `bestes ${stand.bowlliard}`;
  if (spiel === 'equal_offense') {
    if (!stand.equal_offense.length) return `${STUFEN.length} Stufen, je ${VERSUCHE} Versuche`;
    const { stufe } = stufenStand(stand.equal_offense);
    const werte = stand.equal_offense.filter(([s]) => s === stufe).map(([, w]) => w);
    return `Stufe ${stufe}` + (werte.length ? ` · bestes ${Math.max(...werte)}` : ' · neu erreicht');
  }
  if (spiel === 'one_pocket' || spiel === 'rotation') {
    const b = stand[spiel];
    const teile = [b.bestes === null ? '' : `bestes ${b.bestes}`, b.partien ? `zu zweit ${b.siege} von ${b.partien} gewonnen` : ''].filter(Boolean);
    return teile.join(' · ') || `allein oder zu zweit bis ${ZIEL[spiel]}`;
  }
  if (!stand.x_ball) return '2 bis 15 Kugeln, Satz bis ±5 oder ±10';
  const { klasse, start, ziel } = weiter(stand.x_ball);
  const satz = `${klasse}-Ball${ziel === 10 ? ' bis ±10' : ''}`;
  return satzFertig(stand.x_ball) ? satz : `${satz} · Stand ${mitVorzeichen(start)}, weiterspielen`;
}

// ---------- Nachsenden ----------
//
// Ist die Verbindung beim Speichern weg, bleibt das Ergebnis auf dem Tablet
// und wird nachgeschickt. Die Anmeldung gilt 4 Stunden, danach nimmt CueDesk
// nichts mehr an.

export const SITZUNG_MS = 4 * 60 * 60 * 1000;

export type Offen = Ergebnis & {
  sitzung: string;
  kennung: string; // CueDesk zaehlt dieselbe Kennung nur einmal
  gespieltAm: string;
  name: string;
  // Zu zweit: der angemeldete Gegner; fehlt er, war es ein Gast
  gegnerSitzung?: string;
  gegnerKennung?: string;
  gegnerName?: string;
  // Anmeldungen, die nach dem Senden enden; true (bis 0.24.0): die eigene
  abgemeldet?: boolean | string[];
};

export const sitzungen = (e: Offen): string[] => [e.sitzung, ...(e.gegnerSitzung ? [e.gegnerSitzung] : [])];
export const endenDanach = (e: Offen): string[] => (e.abgemeldet === true ? [e.sitzung] : e.abgemeldet || []);

// Antwort der Datenbank deuten: P0001 ist eine bewusste Ablehnung (Anmeldung
// abgelaufen, Werte ungueltig), alles andere gilt als Stoerung.
export function nachSenden(fehlercode: string | null | undefined, gespieltAm: string, jetzt: number): 'spaeter' | 'aufgeben' {
  if (fehlercode === 'P0001') return 'aufgeben';
  return jetzt - Date.parse(gespieltAm) > SITZUNG_MS ? 'aufgeben' : 'spaeter';
}

// Gespeicherten Text lesen; Unbrauchbares ergibt eine leere Liste.
export function offeneLesen(roh: string | null): Offen[] {
  try {
    const liste = JSON.parse(roh ?? '[]');
    return Array.isArray(liste) ? liste.filter((e) => e && typeof e.kennung === 'string' && typeof e.sitzung === 'string') : [];
  } catch {
    return [];
  }
}
