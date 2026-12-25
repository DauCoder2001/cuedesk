// Rechenregeln der Trainingsspiele (scoreboards/Training.html). Reine
// Rechnung ohne Datenbank und ohne Anzeige, abgesichert durch
// test/training-regeln.test.ts. Die Seite "Trainingsspiele" in CueDesk nutzt
// dieselben Funktionen fuer die Anzeige.
//
// Bowlliard (Standard-Version): 10 Kugeln, freier Anstoss, danach Ball in Hand
// im Kopffeld, ohne Ansage. Je Frame hoechstens zwei Aufnahmen, gezaehlt wird
// wie beim Bowling: Strike = 10 + die naechsten beiden Aufnahmen, Spare = 10 +
// die naechste. Im 10. Frame bringt ein Strike zwei Zusatz-Aufnahmen, ein
// Spare eine. Hoechstwert 300.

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

// Endergebnis oder null, solange nicht alle Frames gespielt sind
export function endergebnis(frames: Frames): number | null {
  return lage(frames).fertig ? zwischenstaende(frames)[FRAMES - 1] : null;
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

// ---------- Nachsenden ----------
//
// Ist die Verbindung beim Speichern weg, bleibt das Ergebnis auf dem Tablet
// und wird nachgeschickt. Die Anmeldung gilt 4 Stunden, danach nimmt CueDesk
// nichts mehr an.

export const SITZUNG_MS = 4 * 60 * 60 * 1000;

export type Offen = {
  sitzung: string;
  kennung: string; // CueDesk zaehlt dieselbe Kennung nur einmal
  spiel: 'bowlliard';
  wert: number;
  daten: { frames: Frames };
  gespieltAm: string;
  name: string;
  abgemeldet?: boolean; // Spieler ist schon weg: nach dem Senden abmelden
};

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
