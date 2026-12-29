// Zuschauerseite fuer Mitglieder (src/seiten/Zuschauen.tsx): welches Turnier
// gezeigt wird, Tabellen, Liga-Stand und Spielliste. Reine Rechnung ohne
// Datenbank, abgesichert durch test/zuschauen.test.ts. Tabellen rechnen mit
// denselben Funktionen wie die Turnieransicht (src/turnier.ts, src/gruppen.ts).

import { mitGewonnenenSaetzen, rangliste } from './turnier';
import { gruppenRangliste } from './gruppen';
import { KO_GRUPPEN, standardGruppenzahl } from './ko';
import { doppelVon, drittWertung, istDoppelBegegnung, partnerVon, wertung } from './liga';
import type { Ausspielziele, Dritt } from './liga';
import type { RanglistenPartie } from './turnier';
import type { ChatBeitrag, Partie, Turnier, TurnierTeilnehmer } from './datenbank.types';
import { mitSpielern } from './partie-spieler';
import { begegnungenSpielplan, naechsteSpiele, offeneStichkaempfe } from '../scoreboards/js/turnier-plan';
import type { NaechstesSpiel, TvStichkampf } from '../scoreboards/js/turnier-plan';
import type { StichkampfPartie } from './stichkampf';

type Einstellungen = {
  gruppenzahl?: number;
  handReihenfolge?: Record<string, number[]>;
  chat?: boolean;
  live?: boolean; // fehlt = an (Stufe 25)
  liga?: {
    begegnung?: 1 | 2;
    partner?: string;
    heim?: boolean;
    eigene?: string;
    gegner?: string;
    art?: 'doppel';
    haupt?: string;
    dritt?: Dritt;
    ziele?: Ausspielziele;
  };
};
const einstellungenVon = (t: Turnier) => (t.einstellungen ?? {}) as Einstellungen;

// ---------- Welches Turnier ----------

export type Anzeige = {
  turnier: Turnier; // das laufende Turnier bzw. die laufende Begegnung
  begegnungen: Turnier[]; // Liga: beide Begegnungen (1. zuerst), sonst nur das Turnier
  chatTurnier: Turnier; // Turnier, an dem der Chat haengt (Liga: 1. Begegnung)
};

export const NACHLAUF_MS = 24 * 60 * 60 * 1000; // so lange bleibt ein Chat nach dem Ende lesbar

// Das juengste laufende Turnier, sonst eines, das vor weniger als einem Tag
// zu Ende ging (sein Chat ist dann noch lesbar); beim Liga-Spieltag beide
// Begegnungen.
export function anzeigeWaehlen(turniere: Turnier[], jetzt = Date.now()): Anzeige | null {
  const neueste = (a: Turnier, b: Turnier) => b.datum.localeCompare(a.datum) || b.erstellt_am.localeCompare(a.erstellt_am);
  const laufend = turniere.filter((t) => t.status === 'laeuft').sort(neueste);
  const kuerzlich = turniere
    .filter((t) => t.status !== 'laeuft' && t.beendet_am && jetzt - Date.parse(t.beendet_am) < NACHLAUF_MS)
    .sort((a, b) => (b.beendet_am ?? '').localeCompare(a.beendet_am ?? ''));
  const turnier = laufend[0] ?? kuerzlich[0];
  if (!turnier) return null;
  if (turnier.modus !== 'liga') return { turnier, begegnungen: [turnier], chatTurnier: turnier };
  // Laeuft die Doppel-Begegnung, gehoert sie zum Spieltag ihrer 1. Begegnung
  const haupt = einstellungenVon(turnier).liga?.art === 'doppel'
    ? turniere.find((t) => t.id === einstellungenVon(turnier).liga?.haupt) ?? null
    : null;
  const basis = haupt ?? turnier;
  const partner = partnerVon(basis, turniere);
  const doppel = doppelVon(basis, turniere);
  const alle = [basis, ...(partner ? [partner] : []), ...(doppel ? [doppel] : [])];
  // Reihenfolge wie gespielt: 1., Doppel, 2. (gespeichert)
  const rang = (t: Turnier) => (einstellungenVon(t).liga?.art === 'doppel' ? 1.5 : einstellungenVon(t).liga?.begegnung ?? 1);
  alle.sort((a, b) => rang(a) - rang(b));
  return { turnier, begegnungen: alle, chatTurnier: alle[0] };
}

// Chat nur mit Live-Uebertragung (Stufe 29); "chat" bleibt gespeichert und gilt
// wieder, sobald Live an ist
export const chatAn = (t: Turnier) => einstellungenVon(t).chat === true && einstellungenVon(t).live !== false;

// ---------- Neue Nachrichten im Chat ----------

const zeitpunkt = (b: ChatBeitrag) => new Date(b.erstellt_am).getTime();

// Beitraege anderer nach dem Lesestand (Millisekunden, 0 = noch nie gelesen)
export const neueBeitraege = (beitraege: ChatBeitrag[], gelesenBis: number, benutzer: string | undefined): ChatBeitrag[] =>
  beitraege.filter((b) => b.benutzer_id !== benutzer && zeitpunkt(b) > gelesenBis);

// Lesestand nach dem Ansehen: der juengste Beitrag dieses Chats, nie rueckwaerts
export const gelesenNach = (beitraege: ChatBeitrag[], chatId: string, bisher: number): number =>
  beitraege.reduce((max, b) => (b.turnier_id === chatId ? Math.max(max, zeitpunkt(b)) : max), bisher);

// Der Lesestand liegt nur im Browser, ein Eintrag je Konto und Chat. Eintraege,
// deren letzter gelesener Beitrag aelter ist, fallen beim naechsten Merken weg.
export const LESESTAND_MS = 60 * 24 * 60 * 60 * 1000;

function lesestaende(roh: string | null): Record<string, number> {
  try {
    const wert: unknown = JSON.parse(roh ?? '{}');
    if (!wert || typeof wert !== 'object' || Array.isArray(wert)) return {};
    return Object.fromEntries(Object.entries(wert).filter(([, bis]) => typeof bis === 'number')) as Record<string, number>;
  } catch {
    return {};
  }
}

export const lesestandAus = (roh: string | null, schluessel: string): number => lesestaende(roh)[schluessel] ?? 0;

export function lesestandMerken(roh: string | null, schluessel: string, bis: number, jetzt: number): string {
  const alte = Object.entries(lesestaende(roh)).filter(([, wann]) => wann > jetzt - LESESTAND_MS);
  return JSON.stringify({ ...Object.fromEntries(alte), [schluessel]: bis });
}

// ---------- Tabellen ----------

export type Tabellenzeile = { personId: string; spiele: number; siege: number; diff: number };
export type Tabelle = { gruppe: string | null; zeilen: Tabellenzeile[] };

const istGruppenspiel = (p: Partie) => !p.phase || p.phase === 'gruppe';

// Gruppentabellen wie in der Turnieransicht: Einzelgruppe eine Tabelle,
// sonst je Gruppe. Liga-Spieltage haben keine Tabelle.
export function tabellen(turnier: Turnier, teilnehmer: TurnierTeilnehmer[], partien: Partie[]): Tabelle[] {
  // Liga-Spieltage und Doppel-KO haben keine Gruppentabelle
  if (turnier.modus === 'liga' || turnier.modus === 'doppel-ko') return [];
  const e = einstellungenVon(turnier);
  const aufstellung = teilnehmer
    .filter((t) => t.startnummer !== null)
    .sort((a, b) => (a.startnummer ?? 0) - (b.startnummer ?? 0));
  const posVon = new Map(aufstellung.map((t, i) => [t.person_id, i]));
  const eingabe: RanglistenPartie[] = partien
    .filter(mitSpielern)
    .filter((p) => istGruppenspiel(p) && posVon.has(p.spieler_a) && posVon.has(p.spieler_b))
    .map((p) => ({
      a: posVon.get(p.spieler_a) as number,
      b: posVon.get(p.spieler_b) as number,
      standA: p.ergebnis_a,
      standB: p.ergebnis_b,
      vorgabeA: p.vorgabe_a,
      vorgabeB: p.vorgabe_b
    }));
  const hand = e.handReihenfolge ?? {};
  const saetze = mitGewonnenenSaetzen(turnier.datum);
  const zeile = (z: { pos: number; spiele: number; punkte: number; diff: number }): Tabellenzeile => ({
    personId: aufstellung[z.pos]?.person_id ?? '',
    spiele: z.spiele,
    siege: z.punkte,
    diff: z.diff
  });
  if (turnier.modus === 'einzelgruppe') {
    return [{ gruppe: null, zeilen: rangliste(aufstellung.length, eingabe, hand, saetze).zeilen.map(zeile) }];
  }
  const namen =
    turnier.modus === 'zwei-gruppen'
      ? ['A', 'B']
      : KO_GRUPPEN.slice(0, e.gruppenzahl ?? standardGruppenzahl(teilnehmer.length));
  return namen.map((g) => {
    const mitglieder = aufstellung.map((t, i) => (t.gruppe === g ? i : -1)).filter((i) => i >= 0);
    return { gruppe: g, zeilen: gruppenRangliste(mitglieder, eingabe, hand, saetze).zeilen.map(zeile) };
  });
}

// ---------- Liga ----------

export type LigaStand = {
  heim: string;
  gast: string;
  partiepunkte: [number, number]; // Heim zuerst
  matchpunkte: [number, number] | null; // erst wenn alle Partien entschieden sind
};

// Stand einer Begegnung; gezaehlt werden nur beendete Partien (Heim = Seite A).
// Tritt eine Mannschaft zu dritt an, zaehlt die Partie mit * kampflos, tritt
// sie gar nicht an, die ganze Begegnung (drittWertung in src/liga.ts).
export function ligaStand(begegnung: Turnier, partien: Partie[], vereinName: string): LigaStand {
  const liga = einstellungenVon(begegnung).liga ?? {};
  const eigene = liga.eigene || vereinName;
  const gegner = liga.gegner || 'Gegner';
  const w = wertung(
    drittWertung(
      partien
        .filter((p) => p.turnier_id === begegnung.id)
        .map((p) => ({
          nr: ((p.runde ?? 1) - 1) * 4 + (p.paarung ?? 1),
          heim: p.status === 'beendet' ? p.ergebnis_a : null,
          gast: p.status === 'beendet' ? p.ergebnis_b : null
        })),
      liga.art === 'doppel' ? undefined : liga.dritt,
      liga.ziele
    )
  );
  const wirHeim = liga.heim ?? true;
  return {
    heim: wirHeim ? eigene : gegner,
    gast: wirHeim ? gegner : eigene,
    partiepunkte: w.partiepunkte,
    matchpunkte:
      w.entschieden && (partien.some((p) => p.turnier_id === begegnung.id) || (liga.art !== 'doppel' && liga.dritt?.nicht))
        ? w.matchpunkte
        : null
  };
}

// Ergebnis des ganzen Spieltags (ab zwei Begegnungen): Partiepunkte und
// Matchpunkte aller Begegnungen zusammengezaehlt, immer aus Sicht der
// Heimmannschaft der 1. Begegnung (Rueckbegegnung umgedreht). Matchpunkte
// zaehlen erst, wenn eine Begegnung entschieden ist; vorher Zwischenstand.
export type SpieltagTeilStand = {
  id: string;
  titel: string; // "1. Begegnung", "2. Begegnung · Doppel"
  status: Turnier['status'];
  partiepunkte: [number, number];
  matchpunkte: [number, number] | null;
};
export type SpieltagGesamt = {
  links: string;
  rechts: string;
  partiepunkte: [number, number];
  matchpunkte: [number, number];
  teile: SpieltagTeilStand[];
  fertig: boolean; // alle Begegnungen entschieden
};

export function spieltagGesamt(begegnungen: Turnier[], partien: Partie[], vereinName: string): SpieltagGesamt | null {
  if (begegnungen.length < 2) return null;
  const wirHeim = (t: Turnier) => einstellungenVon(t).liga?.heim ?? true;
  const bezug = ligaStand(begegnungen[0], partien, vereinName);
  const umdrehen = (x: [number, number]): [number, number] => [x[1], x[0]];
  const teile = begegnungen.map((b, i): SpieltagTeilStand => {
    const s = ligaStand(b, partien, vereinName);
    const gleich = wirHeim(b) === wirHeim(begegnungen[0]);
    return {
      id: b.id,
      titel: `${i + 1}. Begegnung${istDoppelBegegnung(b) ? ' · Doppel' : ''}`,
      status: b.status,
      partiepunkte: gleich ? s.partiepunkte : umdrehen(s.partiepunkte),
      matchpunkte: s.matchpunkte ? (gleich ? s.matchpunkte : umdrehen(s.matchpunkte)) : null
    };
  });
  const summe = (f: (t: SpieltagTeilStand) => [number, number] | null): [number, number] =>
    teile.reduce<[number, number]>((acc, t) => {
      const w = f(t);
      return w ? [acc[0] + w[0], acc[1] + w[1]] : acc;
    }, [0, 0]);
  return {
    links: bezug.heim,
    rechts: bezug.gast,
    partiepunkte: summe((t) => t.partiepunkte),
    matchpunkte: summe((t) => t.matchpunkte),
    teile,
    fertig: teile.every((t) => t.matchpunkte !== null)
  };
}

// ---------- Spiele ----------

// Paarung fuer die Spiellisten, wie am Tablet: ohne Vereinszusatz
// ("Marcel B. (Bassum)" -> "Marcel B."), im Doppel "A / B". Waeren beide
// Seiten danach gleich, bleibt der Zusatz stehen.
const ohneZusatz = (text: string) => text.replace(/\s*\([^()]*\)\s*$/, '').trim() || text;
export function paarungText(
  p: Pick<Partie, 'spieler_a' | 'spieler_b' | 'partner_a' | 'partner_b'>,
  name: (id: string) => string,
  teams?: { A: string; B: string }
): string {
  const seite = (erster: string, zweiter: string | null, kurz: boolean) => {
    const n = (id: string) => (kurz ? ohneZusatz(name(id)) : name(id));
    return zweiter ? `${n(erster)} / ${n(zweiter)}` : n(erster);
  };
  // Team-Match (Teamvergleich): Team gegen Team, ohne einzelne Spieler
  if (!mitSpielern(p)) return teams ? `${teams.A} – ${teams.B}` : 'Team-Match';
  const kurz = seite(p.spieler_a, p.partner_a, true) !== seite(p.spieler_b, p.partner_b, true);
  return `${seite(p.spieler_a, p.partner_a, kurz)} – ${seite(p.spieler_b, p.partner_b, kurz)}`;
}

export type Spiellage = {
  laufend: Partie[];
  heute: Partie[]; // heute beendet, neueste zuerst
};

// Kalendertag eines Zeitpunkts in der Ortszeit des Geraets ("2026-09-30")
export function ortsTag(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function spiellage(partien: Partie[], heute: string): Spiellage {
  const nachPlan = (a: Partie, b: Partie) =>
    (a.runde ?? 0) - (b.runde ?? 0) || (a.paarung ?? 0) - (b.paarung ?? 0) || a.erstellt_am.localeCompare(b.erstellt_am);
  return {
    laufend: partien.filter((p) => p.status === 'laeuft').sort(nachPlan),
    heute: partien
      .filter((p) => p.status === 'beendet' && p.beendet !== null && ortsTag(p.beendet) === heute)
      .sort((a, b) => (b.beendet ?? '').localeCompare(a.beendet ?? ''))
  };
}

// "Als Naechstes": dieselbe Rechnung wie "Naechste Spiele" am Fernseher
// (scoreboards/tv-Naechste.html). Nur laufende Begegnungen; verdeckte
// Aufstellungen, nicht gestartete Runden und nicht freigegebene Bloecke
// bleiben draussen, offene Stichkaempfe stehen vorn und zaehlen mit.
export type NaechsteLage = { stichkaempfe: TvStichkampf[]; spiele: NaechstesSpiel[] };

export function naechsteLage(
  anzeige: Anzeige,
  partien: Partie[],
  teilnehmer: TurnierTeilnehmer[],
  name: (id: string) => string,
  tischNummer: (tischId: string) => string | null,
  anzahl = 3
): NaechsteLage {
  const laufende = anzeige.begegnungen.filter((b) => b.status === 'laeuft');
  const erste = laufende[0];
  if (!erste) return { stichkaempfe: [], spiele: [] };
  const plan = begegnungenSpielplan(laufende, partien, teilnehmer, name, tischNummer);
  const stichkaempfe = offeneStichkaempfe(
    erste,
    teilnehmer.filter((t) => t.turnier_id === erste.id),
    partien.filter((p) => p.turnier_id === erste.id) as unknown as StichkampfPartie[],
    name
  );
  return { stichkaempfe, spiele: naechsteSpiele(plan, Math.max(0, anzahl - stichkaempfe.length)) };
}
