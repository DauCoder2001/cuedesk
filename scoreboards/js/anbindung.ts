// Anbindung der Scoreboards an CueDesk.
//
// Die Scoreboards stammen aus Pool-TS und sprachen dort Firebase an. Diese
// Datei bietet ihnen dieselben Funktionen (ref, set, onValue, push,
// serverTimestamp, signInAnonymously) an, damit der bewaehrte Code fast
// unveraendert bleiben kann. Dahinter steckt eine von zwei Betriebsarten:
//
//   angebunden  - gekoppeltes Tablet (oder angemeldete Turnierleitung):
//                 Live-Stand in Supabase, Spieler aus der Mitgliederliste,
//                 Ergebnisse mit komplettem Protokoll in CueDesk.
//   offline     - ueberall sonst: Stand nur im Browser, Namen als Freitext,
//                 nichts geht an CueDesk. Nur das Pool-Protokoll (letzte
//                 beendete Spiele) liegt im Browser dieses Geraets.
//   zuschauer   - angemeldetes Mitglied ohne Leitungsrolle: sieht die Live-
//                 Staende (Protokoll live), schreibt aber nichts.
//   archiv      - Protokollansicht einer gespeicherten 14.1-Partie
//                 (14.1_Log.html?partie=<id>, aus der 14.1-Statistik). Nur lesen.
//
// Die Betriebsart ergibt sich von selbst. Mit VITE_NUR_OFFLINE=1 gebaut
// (Veroeffentlichung im Repository "scoreboards") ist sie immer offline.

import type { SupabaseClient } from '@supabase/supabase-js';
import { leisteZeigen } from './hinweisleiste';
import { NUR_OFFLINE, trainingEingeblendet } from './offline-schalter';
import { PROTOKOLL_ANZAHL, protokollErgaenzen, protokollLesen, protokollSchluessel } from './protokoll-offline';
import type { Offen, Stand } from './training-regeln';
import { umzugPruefen } from './umzug';
import { boardsAblegen } from './web-app';
import { VERALTET_NACH_MS } from '../../src/live';
import { trainingAn } from '../../src/vereinseinstellungen';
import { spieltagGesamt } from '../../src/zuschauen';
import type { SpieltagGesamt } from '../../src/zuschauen';
import type { Partie, Turnier } from '../../src/datenbank.types';

type Beobachter = (schnappschuss: { val: () => unknown }) => void;
type Verweis = { pfad: string };

export type Betriebsart = 'angebunden' | 'zuschauer' | 'offline' | 'archiv';

type Verbindung = {
  supabase: SupabaseClient;
  vereinId: string;
  tischId: string | null;
  tischNummer: string;
};

let verbindung: Verbindung | null = null;
let betriebsart: Betriebsart = 'offline';
let tischNummer = '1';
let archiv: { supabase: SupabaseClient; partieId: string; datum: string } | null = null;

// ---------- Start: Betriebsart und Tisch bestimmen ----------

function sitzungImBrowser(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const schluessel = localStorage.key(i) ?? '';
      if (schluessel.startsWith('sb-') && schluessel.endsWith('-auth-token')) return true;
    }
  } catch {
    // Speicher gesperrt - dann offline
  }
  return false;
}

// Muss vor allem anderen einmal aufgerufen werden (Top-Level-await im Scoreboard).
export async function starten(): Promise<{ betriebsart: Betriebsart; tisch: string }> {
  if (NUR_OFFLINE) {
    await umzugPruefen(); // vor dem ersten Lesen des Browser-Speichers
    boardsAblegen();
  }
  const parameter = new URLSearchParams(window.location.search);
  const roh = parameter.get('table');
  const ausAdresse = roh && /^[1-9]\d*$/.test(roh) ? roh : null;

  // Gespeicherte Partie ansehen: jede angemeldete Person, die sie lesen darf
  const partieId = parameter.get('partie');
  if (partieId && import.meta.env.VITE_NUR_OFFLINE !== '1' && sitzungImBrowser()) {
    try {
      const { supabase } = await import('../../src/supabase');
      const { data: partie } = await supabase
        .from('partien')
        .select('id, datum, tisch_id')
        .eq('id', partieId)
        .maybeSingle();
      if (partie) {
        const { data: tisch } = partie.tisch_id
          ? await supabase.from('tische').select('nummer').eq('id', partie.tisch_id).maybeSingle()
          : { data: null };
        tischNummer = tisch ? String(tisch.nummer) : '–';
        archiv = { supabase, partieId: partie.id, datum: partie.datum };
        betriebsart = 'archiv';
        return { betriebsart, tisch: tischNummer };
      }
    } catch (e) {
      console.warn('Partie nicht lesbar:', e);
    }
  }

  if (import.meta.env.VITE_NUR_OFFLINE !== '1' && sitzungImBrowser()) {
    try {
      const { supabase } = await import('../../src/supabase');
      const { data } = await supabase.auth.getSession();
      const nutzer = data.session?.user;
      if (nutzer) {
        // Gekoppeltes Geraet?
        const { data: geraet } = await supabase
          .from('geraete')
          .select('verein_id, tisch_id')
          .eq('auth_id', nutzer.id)
          .maybeSingle();

        let vereinId: string | null = geraet?.verein_id ?? null;
        let nurLesen = false;
        if (!vereinId) {
          // Angemeldete Turnierleitung im Browser, sonst Mitglied als Zuschauer
          const { data: rollen } = await supabase
            .from('benutzer_rollen')
            .select('verein_id, rolle')
            .eq('benutzer_id', nutzer.id);
          const leitung = (rollen ?? []).find((r) =>
            ['vereinsadmin', 'sportwart', 'turnierleiter'].includes(r.rolle)
          );
          vereinId = leitung?.verein_id ?? rollen?.[0]?.verein_id ?? null;
          nurLesen = !leitung;
        }

        if (vereinId) {
          let tisch: { id: string; nummer: number } | null = null;
          if (ausAdresse) {
            const { data: t } = await supabase
              .from('tische')
              .select('id, nummer')
              .eq('verein_id', vereinId)
              .eq('nummer', Number(ausAdresse))
              .maybeSingle();
            tisch = t;
          } else if (geraet?.tisch_id) {
            const { data: t } = await supabase
              .from('tische')
              .select('id, nummer')
              .eq('id', geraet.tisch_id)
              .maybeSingle();
            tisch = t;
          }
          tischNummer = tisch ? String(tisch.nummer) : ausAdresse ?? '1';
          verbindung = {
            supabase,
            vereinId,
            tischId: tisch?.id ?? null,
            tischNummer
          };
          betriebsart = nurLesen ? 'zuschauer' : 'angebunden';
          if (geraet) {
            geraetKonto = { supabase, authId: nutzer.id };
            kopplungBeobachten();
          }
          return { betriebsart, tisch: tischNummer };
        }

        // Tablet, das beim Oeffnen schon entkoppelt war: laeuft offline weiter,
        // zeigt aber die Leiste und kann neu gekoppelt werden.
        if (nutzer.is_anonymous) {
          geraetKonto = { supabase, authId: nutzer.id };
          kopplung = 'entkoppelt';
          leisteZeigen({ art: 'entkoppelt', code: null, neuKoppeln: () => void neuKoppeln() });
          kopplungBeobachten();
        }
      }
    } catch (e) {
      console.warn('CueDesk nicht erreichbar, Scoreboard laeuft offline:', e);
    }
  }

  betriebsart = 'offline';
  tischNummer = ausAdresse ?? '1';
  return { betriebsart, tisch: tischNummer };
}

export function istAngebunden(): boolean {
  return betriebsart === 'angebunden';
}

// Datum der gespeicherten Partie in der Protokollansicht, sonst null
export function archivDatum(): string | null {
  return archiv ? new Date(`${archiv.datum}T12:00:00`).toLocaleDateString('de-DE') : null;
}

// Knoepfe der Live-Protokollseite: "Zum Board" nur am gekoppelten Tablet
// (sonst nimmt die Leitung am PC dem Tablet den Tisch weg) und offline;
// Drucken und Senden nicht fuer Mitglieder.
export function protokollKnoepfe(): { zumBoard: boolean; ausgeben: boolean } {
  if (betriebsart === 'offline') return { zumBoard: true, ausgeben: true };
  if (betriebsart === 'zuschauer') return { zumBoard: false, ausgeben: false };
  if (betriebsart === 'archiv') return { zumBoard: false, ausgeben: true };
  return { zumBoard: geraetKonto !== null, ausgeben: true };
}

// ---------- Kopplung waehrend des Spiels beobachten ----------
//
// Wird das Tablet entkoppelt oder einem anderen Tisch zugeordnet, waehrend
// ein Scoreboard offen ist, erscheint oben eine Hinweisleiste. Das Spiel
// laeuft in jedem Fall weiter. Geprueft wird alle 30 Sekunden (bei
// angezeigtem Kopplungscode alle 10), beim Zurueckholen in den Vordergrund
// und sofort, wenn das Schreiben des Live-Stands scheitert.

type Kopplung = 'gekoppelt' | 'entkoppelt' | 'andererTisch';
let kopplung: Kopplung = 'gekoppelt';
let geraetKonto: { supabase: SupabaseClient; authId: string } | null = null;
let kopplungsCode: string | null = null;
let pruefungLaeuft = false;

function kopplungBeobachten() {
  const takt = () => {
    if (document.visibilityState === 'visible') void kopplungPruefen();
    window.setTimeout(takt, kopplungsCode ? 10000 : 30000);
  };
  window.setTimeout(takt, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void kopplungPruefen();
  });
}

// Laeuft am Tisch gerade ein Spiel? Dann gibt es keinen Knopf zum Tischwechsel.
function spielLaeuft(): boolean {
  const z = letzterWert.get(`tables/${tischNummer}`) as Record<string, unknown> | null | undefined;
  if (!z || z.locked) return false;
  const zahl = (w: unknown) => (typeof w === 'number' ? w : 0);
  const log = Array.isArray(z.log) ? z.log.length : 0;
  return zahl(z.s1) !== 0 || zahl(z.s2) !== 0 || zahl(z.score1) !== 0 || zahl(z.score2) !== 0 || log > 0;
}

// Wann dieses Board gestartet ist - aeltere Bitten um Neuladen sind erledigt.
const gestartet = Date.now();

async function kopplungPruefen(): Promise<void> {
  const konto = geraetKonto;
  if (!konto || pruefungLaeuft) return;
  pruefungLaeuft = true;
  try {
    const { data: g, error } = await konto.supabase
      .from('geraete')
      .select('tisch_id, aktiv, neu_laden_am')
      .eq('auth_id', konto.authId)
      .maybeSingle();
    if (error) return; // Netz weg: nichts behaupten

    // Die Turnierleitung kann das Tablet aus der Live-Uebersicht neu laden
    // lassen. Der Spielstand liegt in der Cloud und kommt danach zurueck.
    if (g?.neu_laden_am) {
      if (Date.parse(g.neu_laden_am) > gestartet) {
        window.location.reload();
        return;
      }
      // Schon erledigt: quittieren, damit die Live-Uebersicht nicht ewig
      // "lädt neu" zeigt. Die eigene Zeile darf das Tablet nicht aendern,
      // deshalb die Serverfunktion.
      await konto.supabase.rpc('geraet_neu_geladen');
    }

    if (!g || !g.aktiv) {
      kopplung = 'entkoppelt';
      leisteZeigen({ art: 'entkoppelt', code: kopplungsCode, neuKoppeln: () => void neuKoppeln() });
      return;
    }

    kopplungsCode = null;
    // Lebenszeichen fuer die Live-Uebersicht ("Tablet an"). Bisher meldete
    // sich nur die Geraete-Startseite, das Scoreboard selbst nie.
    // Wichtig: Supabase schickt eine Anfrage erst ab, wenn jemand auf das
    // Ergebnis wartet - ohne then() wuerde sie nie gesendet.
    konto.supabase.rpc('geraet_meldet_sich').then(() => undefined);
    const v = verbindung;
    if (!v) {
      // Offline gestartet und inzwischen gekoppelt: neu laden verbindet das
      // Scoreboard. Ein laufendes Spiel wird dabei nicht abgebrochen.
      if (!spielLaeuft()) {
        window.location.reload();
        return;
      }
      kopplung = 'gekoppelt';
      leisteZeigen({ art: 'wiederGekoppelt', neuLaden: () => window.location.reload() });
      return;
    }
    if ((g.tisch_id ?? null) === v.tischId) {
      kopplung = 'gekoppelt';
      leisteZeigen({ art: 'keine' });
      return;
    }

    kopplung = 'andererTisch';
    const { data: t } = g.tisch_id
      ? await v.supabase.from('tische').select('nummer').eq('id', g.tisch_id).maybeSingle()
      : { data: null };
    const neu = t ? String(t.nummer) : null;
    leisteZeigen({
      art: 'andererTisch',
      neu,
      alt: v.tischNummer,
      wechseln:
        neu && !spielLaeuft()
          ? () => window.location.replace(`${window.location.pathname}?table=${neu}`)
          : null
    });
  } finally {
    pruefungLaeuft = false;
  }
}

async function neuKoppeln() {
  const konto = geraetKonto;
  if (!konto) return;
  const { data, error } = await konto.supabase.rpc('kopplung_anfordern');
  if (error || !data) {
    window.alert('Kein Kopplungscode erhalten: ' + (error?.message ?? 'unbekannt'));
    return;
  }
  kopplungsCode = data as string;
  leisteZeigen({ art: 'entkoppelt', code: kopplungsCode, neuKoppeln: () => void neuKoppeln() });
}

// Vor dem Speichern: ist das Tablet noch gekoppelt?
async function nichtGekoppelt(ergebnis: string): Promise<string | null> {
  if (!geraetKonto) return null;
  await kopplungPruefen();
  if (kopplung !== 'entkoppelt') return null;
  return (
    'Das Tablet ist nicht mehr mit CueDesk verbunden. Bitte das Ergebnis notieren (' +
    ergebnis +
    ') oder das Tablet neu koppeln und danach noch einmal auf „Neues Spiel“ tippen.'
  );
}

// ---------- Trainingsspiele (Training.html) ----------
//
// Vereinsspieler melden sich mit ihrer Trainings-PIN an; das geht nur am
// gekoppelten Tablet. Das Tablet bleibt dabei als Geraet angemeldet, die PIN
// pruefen und die Ergebnisse speichern Datenbankfunktionen.

export function trainingMitAnmeldung(): boolean {
  return betriebsart === 'angebunden' && geraetKonto !== null;
}

// Offline-Fassung: ein- und ausgeblendet in der Hilfe von 8/9/10-Ball und 14.1
export const TRAINING_OFFLINE = NUR_OFFLINE;
export function trainingAnfangsGesperrt(): boolean {
  return NUR_OFFLINE && !trainingEingeblendet();
}

// Hat der Verein die Trainingsspiele gesperrt (Seite "System")? In der
// Offline-Fassung entscheidet der Knopf in der Hilfe; ein Tablet ohne
// Kopplung hat keinen Verein, dort ist Training immer moeglich.
// null: nicht feststellbar.
export async function trainingGesperrt(): Promise<boolean | null> {
  if (NUR_OFFLINE) return !trainingEingeblendet();
  if (!verbindung) return false;
  const { data, error } = await verbindung.supabase
    .from('vereine')
    .select('einstellungen')
    .eq('id', verbindung.vereinId)
    .maybeSingle();
  return error || !data ? null : !trainingAn(data);
}

// Laeuft gerade ein Turnier oder Liga-Spieltag? Wie bei der Spielauswahl der
// anderen Boards zaehlt nur, was heute oder gestern angesetzt ist.
export async function trainingEreignis(): Promise<'turnier' | 'liga' | null> {
  if (!verbindung) return null;
  const gestern = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const { data, error } = await verbindung.supabase
    .from('turniere')
    .select('modus')
    .eq('verein_id', verbindung.vereinId)
    .eq('status', 'laeuft')
    .gte('datum', gestern);
  if (error) throw new Error(error.message);
  if (!data.length) return null;
  return data.every((t) => t.modus === 'liga') ? 'liga' : 'turnier';
}

// Fuer die Seite "Live": seit wie vielen Minuten der Durchgang laeuft, null = zu Ende
export async function trainingMelden(minuten: number | null): Promise<void> {
  if (geraetKonto) await geraetKonto.supabase.rpc('geraet_training', { p_minuten: minuten });
}

export type TrainingsSpieler = { id: string; name: string; hat_pin: boolean };

export async function trainingSpieler(): Promise<TrainingsSpieler[]> {
  if (!geraetKonto) return [];
  const { data, error } = await geraetKonto.supabase.rpc('training_spieler');
  if (error) throw new Error(error.message);
  return (data ?? []) as TrainingsSpieler[];
}

export async function trainingAnmelden(
  person: string,
  pin: string
): Promise<{ sitzung: string; name: string } | { fehler: string }> {
  const nichtDa = { fehler: 'CueDesk ist nicht erreichbar. Bitte noch einmal versuchen oder als Gast spielen.' };
  if (!geraetKonto) return nichtDa;
  const { data, error } = await geraetKonto.supabase.rpc('training_anmelden', { p_person: person, p_pin: pin });
  if (error || !data) return nichtDa;
  return data as { sitzung: string; name: string } | { fehler: string };
}

// Eigener Stand fuer die Spielauswahl; null = nicht erreichbar
export async function trainingStand(sitzung: string): Promise<Stand | null> {
  if (!geraetKonto) return null;
  const { data, error } = await geraetKonto.supabase.rpc('training_stand', { p_sitzung: sitzung });
  return error || !data ? null : (data as Stand);
}

// null = gespeichert; sonst Code und Text (Code leer: keine Verbindung)
export async function trainingSpeichern(e: Offen): Promise<{ code: string; text: string } | null> {
  if (!geraetKonto) return { code: '', text: 'Keine Verbindung zu CueDesk.' };
  if ('art' in e) {
    const { error } = await geraetKonto.supabase.rpc('training_partie_speichern', {
      p_sitzung: e.sitzung,
      p_gegner_sitzung: e.gegnerSitzung ?? null,
      p_kennung: e.kennung,
      p_gegner_kennung: e.gegnerKennung ?? null,
      p_spiel: e.spiel,
      p_daten: e.daten,
      p_gespielt_am: e.gespieltAm
    });
    return error ? { code: error.code ?? '', text: error.message } : null;
  }
  const { error } = await geraetKonto.supabase.rpc('training_speichern', {
    p_sitzung: e.sitzung,
    p_kennung: e.kennung,
    p_spiel: e.spiel,
    p_wert: e.wert,
    p_daten: e.daten,
    p_gespielt_am: e.gespieltAm
  });
  return error ? { code: error.code ?? '', text: error.message } : null;
}

export async function trainingAbmelden(sitzung: string): Promise<void> {
  if (geraetKonto) await geraetKonto.supabase.rpc('training_abmelden', { p_sitzung: sitzung });
}

// Wohin "Startseite" fuehrt
export function startseite(): string {
  if (istAngebunden()) return new URL('../?geraet', window.location.href).toString();
  return new URL('./index.html', window.location.href).toString();
}

// ---------- Firebase-kompatible Funktionen ----------

export const db = {};
export const auth = {};

export function ref(_db: unknown, pfad: string): Verweis {
  return { pfad };
}

export function serverTimestamp(): number {
  return Date.now();
}

export async function signInAnonymously(): Promise<void> {
  // Die Anmeldung erledigt CueDesk beim Koppeln des Tablets.
}

const beobachter = new Map<string, Set<Beobachter>>();
const letzterWert = new Map<string, unknown>();
let eigenerBesitzer: string | null = null;

function melden(pfad: string, wert: unknown) {
  letzterWert.set(pfad, wert);
  const kopie = wert === null || wert === undefined ? null : structuredClone(wert);
  (beobachter.get(pfad) ?? new Set()).forEach((cb) => cb({ val: () => kopie }));
}

function tischAusPfad(pfad: string): string | null {
  const treffer = /^tables\/(\d+)$/.exec(pfad);
  return treffer ? treffer[1] : null;
}

const speicherSchluessel = (tisch: string) => `cuedesk-scoreboard-tisch-${tisch}`;

// Schreiben wird gebuendelt: Bei schnellen Eingaben geht nur der letzte Stand raus.
let schreibZeitgeber: number | null = null;
let offenerWert: unknown = undefined;

export async function set(verweis: Verweis, wert: unknown): Promise<void> {
  const tisch = tischAusPfad(verweis.pfad);
  if (!tisch) return;

  // Wie bei Firebase: die eigene Aenderung sofort an die eigenen Beobachter.
  melden(verweis.pfad, wert);

  if (betriebsart === 'zuschauer') return; // Zuschauer schreiben nichts

  if (!istAngebunden()) {
    try {
      if (wert === null) localStorage.removeItem(speicherSchluessel(tisch));
      else localStorage.setItem(speicherSchluessel(tisch), JSON.stringify(wert));
    } catch {
      // Speicher voll oder gesperrt - Spiel laeuft trotzdem weiter
    }
    return;
  }

  const besitzer = (wert as { owner?: string } | null)?.owner ?? null;
  if (besitzer) eigenerBesitzer = besitzer;
  offenerWert = wert;
  if (schreibZeitgeber !== null) window.clearTimeout(schreibZeitgeber);
  schreibZeitgeber = window.setTimeout(() => void wegschreiben(), 150);
}

async function wegschreiben() {
  schreibZeitgeber = null;
  const v = verbindung;
  if (!v || !v.tischId) return;
  const wert = offenerWert;
  if (wert === null) {
    await v.supabase.from('live_stand').delete().eq('tisch_id', v.tischId);
    return;
  }
  const { error } = await v.supabase.from('live_stand').upsert({
    tisch_id: v.tischId,
    verein_id: v.vereinId,
    zustand: wert,
    besitzer: (wert as { owner?: string }).owner ?? null,
    aktualisiert: new Date().toISOString()
  });
  if (error) {
    console.error('Live-Stand nicht gespeichert:', error.message);
    void kopplungPruefen();
  }
}

export function onValue(verweis: Verweis, cb: Beobachter): () => void {
  const liste = beobachter.get(verweis.pfad) ?? new Set<Beobachter>();
  liste.add(cb);
  beobachter.set(verweis.pfad, liste);

  // Laufendes Turnier (Turniermodus am Tablet, "Freies Spiel" am TV),
  // TV-Umschaltung und Turnier-Ergebnis fuer die Fernseher
  if (
    verweis.pfad === 'tournament/active' ||
    verweis.pfad === 'tournament/active/status' ||
    verweis.pfad === 'tournament/tvView' ||
    verweis.pfad === 'tournament/spieltag' ||
    verweis.pfad === 'tournament/teamstand' ||
    verweis.pfad === 'tournament/endplaetze' ||
    verweis.pfad === 'tournament/turnierbaum' ||
    verweis.pfad === 'tournament_archive'
  ) {
    if (verbindung) void turnierBeobachten(verweis.pfad);
    else queueMicrotask(() => cb({ val: () => null }));
    return () => liste.delete(cb);
  }

  // TV-Einstellungen gibt es nicht (Rand 3 %).
  if (verweis.pfad.startsWith('tournament/') || verweis.pfad === 'system/tvSettings') {
    queueMicrotask(() => cb({ val: () => null }));
    return () => liste.delete(cb);
  }

  // Alle Tische auf einmal (TV-Ansicht)
  if (verweis.pfad === 'tables') {
    if (verbindung) void alleTischeBeobachten();
    else queueMicrotask(() => cb({ val: () => null }));
    return () => liste.delete(cb);
  }

  const tisch = tischAusPfad(verweis.pfad);
  if (!tisch) return () => liste.delete(cb);

  if (archiv) {
    void archivZustand(archiv).then((wert) => melden(verweis.pfad, wert));
    return () => liste.delete(cb);
  }

  if (!istAngebunden() && betriebsart !== 'zuschauer') {
    let gespeichert: unknown = null;
    try {
      const roh = localStorage.getItem(speicherSchluessel(tisch));
      gespeichert = roh ? JSON.parse(roh) : null;
    } catch {
      gespeichert = null;
    }
    queueMicrotask(() => melden(verweis.pfad, gespeichert));
    return () => liste.delete(cb);
  }

  void liveBeobachten(verweis.pfad);
  return () => liste.delete(cb);
}

// Aktive Tische des Vereins, aufsteigend (die TV-Ansicht baut daraus ihr Raster)
export async function tischNummern(): Promise<number[]> {
  const v = verbindung;
  if (!v) return [1, 2, 3, 4];
  const { data } = await v.supabase
    .from('tische')
    .select('nummer')
    .eq('verein_id', v.vereinId)
    .eq('aktiv', true)
    .order('nummer');
  return (data ?? []).map((t) => t.nummer as number);
}

async function alleTischeBeobachten() {
  const v = verbindung;
  if (!v) return;
  const { data: tische } = await v.supabase.from('tische').select('id, nummer').eq('verein_id', v.vereinId);
  const nummerVon = new Map((tische ?? []).map((t) => [t.id as string, String(t.nummer)]));
  const staende = new Map<string, { zustand: unknown; aktualisiert: string }>();

  const weitergeben = () => {
    const grenze = Date.now() - VERALTET_NACH_MS;
    const alle: Record<string, unknown> = {};
    staende.forEach((stand, nummer) => {
      if (Date.parse(stand.aktualisiert) >= grenze) alle[nummer] = stand.zustand;
    });
    melden('tables', alle);
  };

  // Komplett neu lesen. Auch wenn ein Turnier startet, endet oder die
  // Live-Uebertragung umschaltet (Stufe 25): dann liefert die Datenbank dem
  // Fernseher alle oder keine Staende.
  const neuLesen = async () => {
    const { data } = await v.supabase
      .from('live_stand')
      .select('tisch_id, zustand, aktualisiert')
      .eq('verein_id', v.vereinId);
    staende.clear();
    (data ?? []).forEach((z) => {
      const nummer = nummerVon.get(z.tisch_id as string);
      if (nummer) staende.set(nummer, { zustand: z.zustand, aktualisiert: z.aktualisiert as string });
    });
    weitergeben();
  };
  await neuLesen();
  // Liegengebliebene Staende auch ohne neue Ereignisse ausblenden
  window.setInterval(weitergeben, 60000);

  v.supabase
    .channel(`live-alle-${v.vereinId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'live_stand', filter: `verein_id=eq.${v.vereinId}` },
      (ereignis) => {
        const zeile = (ereignis.eventType === 'DELETE' ? ereignis.old : ereignis.new) as {
          tisch_id: string;
          zustand?: unknown;
          aktualisiert?: string;
        };
        const nummer = nummerVon.get(zeile.tisch_id);
        if (!nummer) return;
        if (ereignis.eventType === 'DELETE') staende.delete(nummer);
        else staende.set(nummer, { zustand: zeile.zustand, aktualisiert: zeile.aktualisiert ?? new Date().toISOString() });
        weitergeben();
      }
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'turniere', filter: `verein_id=eq.${v.vereinId}` },
      () => void neuLesen()
    )
    .subscribe();
}

async function liveBeobachten(pfad: string) {
  const v = verbindung;
  if (!v) return;
  if (!v.tischId) {
    melden(pfad, null);
    return;
  }

  const { data } = await v.supabase
    .from('live_stand')
    .select('zustand')
    .eq('tisch_id', v.tischId)
    .maybeSingle();
  melden(pfad, data?.zustand ?? null);

  v.supabase
    .channel(`live-${v.tischId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'live_stand', filter: `tisch_id=eq.${v.tischId}` },
      (ereignis) => {
        if (ereignis.eventType === 'DELETE') {
          melden(pfad, null);
          return;
        }
        const neu = ereignis.new as { zustand: unknown; besitzer: string | null };
        // Das eigene Echo nicht noch einmal anwenden - sonst koennte ein
        // verspaetetes Echo einen neueren Stand ueberschreiben.
        if (neu.besitzer && neu.besitzer === eigenerBesitzer) return;
        melden(pfad, neu.zustand);
      }
    )
    .subscribe();
}

// Stand einer gespeicherten 14.1-Partie in der Form, die das Scoreboard
// schreibt - so zeigt 14.1_Log.html sie unveraendert an.
async function archivZustand(a: NonNullable<typeof archiv>): Promise<unknown> {
  const [partieAntwort, zusatzAntwort, aufnahmenAntwort] = await Promise.all([
    a.supabase
      .from('partien')
      .select('spieler_a, spieler_b, ergebnis_a, ergebnis_b, begonnen, beendet')
      .eq('id', a.partieId)
      .single(),
    a.supabase.from('partien_141').select('*').eq('partie_id', a.partieId).maybeSingle(),
    a.supabase
      .from('aufnahmen_141')
      .select('lfd_nr, spieler, baelle, punkte, gesamt, art, markierung, rack_segmente, rack_nr, zeitpunkt')
      .eq('partie_id', a.partieId)
      .order('lfd_nr')
  ]);
  const p = partieAntwort.data;
  if (!p) return null;
  const zusatz = zusatzAntwort.data;

  const { data: personen } = await a.supabase
    .from('personen')
    .select('id, vorname, nachname, anzeigename')
    .in('id', [p.spieler_a, p.spieler_b]);
  const name = (id: string) => {
    const x = (personen ?? []).find((q) => q.id === id);
    return x ? x.anzeigename || `${x.vorname} ${x.nachname}`.trim() : '?';
  };

  return {
    gameType: '14.1',
    player1: name(p.spieler_a),
    player2: name(p.spieler_b),
    s1: p.ergebnis_a ?? 0,
    s2: p.ergebnis_b ?? 0,
    high1: zusatz?.hoechstserie_a ?? 0,
    high2: zusatz?.hoechstserie_b ?? 0,
    inn1: zusatz?.aufnahmen_a ?? 0,
    inn2: zusatz?.aufnahmen_b ?? 0,
    target: zusatz?.ziel_punkte ?? 0,
    targetInn: zusatz?.ziel_aufnahmen ?? 0,
    locked: true,
    startedAt: p.begonnen ? Date.parse(p.begonnen) : null,
    endedAt: p.beendet ? Date.parse(p.beendet) : null,
    log: protokollAusAufnahmen((aufnahmenAntwort.data ?? []) as AufnahmeZeile[], p.spieler_a)
  };
}

// ---------- Turniermodus ----------
//
// Das Pool-Scoreboard kennt aus Pool-TS einen Turniermodus: Es liest
// tournament/active mit dem Spielplan, beansprucht ein Spiel per Transaktion,
// schreibt das Ergebnis nach results/<key> und gibt den Tisch frei. Hier wird
// das auf die CueDesk-Tabellen umgelegt: Spielplan = partien des laufenden
// Turniers, "running" = Partie hat einen Tisch.

let aktuellesTurnier: TabletTurnier | null = null;
let tvAnsicht: string | null = null; // tournament/tvView
let tvArchiv: Record<string, TvErgebnis> | null = null; // tournament_archive
let tvSpieltag: TvSpieltag | null = null; // tournament/spieltag (Liga, TV "Spieltag-Ergebnis")
let tvTeamstand: TeamstandAnzeige | null = null; // tournament/teamstand (Teamvergleich, TV "Teamstand")
// tournament/endplaetze (Zwei Gruppen, Gruppen mit KO, Doppel-KO; TV "Endplaetze")
export type TvEndplaetze = {
  name: string;
  datum: string;
  vorlaeufig: boolean;
  art: VorlaeufigeEndplaetze['art'];
  beendet: number;
  gesamt: number;
  zeilen: (Omit<EndplatzZeile, 'personen'> & { namen: string[] })[];
};
let tvEndplaetze: TvEndplaetze | null = null;
// tournament/turnierbaum (Doppel-KO, Gruppen mit KO; TV "Turnierbaum"), Personen als Namen
export type TvTurnierbaum = Omit<Turnierbaum, 'spiele'> & {
  name: string;
  vorlaeufig: boolean;
  spiele: (Omit<BaumSpiel, 'a' | 'b'> & { a: BaumSeite & { name: string | null }; b: BaumSeite & { name: string | null } })[];
};
let tvTurnierbaum: TvTurnierbaum | null = null;
let turnierLaeuftSchon = false;
let turnierZeitgeber: number | null = null;

// Laufendes Turnier fuer die Tablets. Fuer die Fernseher zaehlt ausserdem ein
// heute beendetes Turnier (Ergebnis-Anzeige nach dem Abschluss). Laufen bei
// einem Liga-Spieltag mehrere Begegnungen zugleich (etwa die 2. schon, waehrend
// die 1. noch zu Ende gespielt wird), stehen ihre Partien gemeinsam im Plan.
async function turnierLaden(): Promise<void> {
  const v = verbindung;
  if (!v) return;
  const gestern = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const { data: kandidaten } = await v.supabase
    .from('turniere')
    .select('id, name, datum, disziplin, modus, status, einstellungen')
    .eq('verein_id', v.vereinId)
    .in('status', ['laeuft', 'beendet'])
    .gte('datum', gestern)
    .order('datum', { ascending: false })
    // Gleiches Datum: das zuletzt angelegte (CueDesk laesst nur eins zugleich starten)
    .order('erstellt_am', { ascending: false });
  const liste = kandidaten ?? [];
  const gefunden = liste.find((x) => x.status === 'laeuft') ?? liste.find((x) => x.status === 'beendet') ?? null;
  // Die Begegnungen in der Reihenfolge 1., Doppel, 2.; die erste traegt Name,
  // Auslosung und Ergebnis fuer den Fernseher
  const begegnungen = gefunden ? laufendeBegegnungen(liste, gefunden) : [];
  const t = begegnungen[0] ?? null;
  if (!t) {
    aktuellesTurnier = null;
    tvAnsicht = null;
    tvArchiv = null;
    tvSpieltag = null;
    tvTeamstand = null;
    tvEndplaetze = null;
    tvTurnierbaum = null;
    return;
  }

  const [partienAntwort, personenAntwort, tischAntwort, teilnehmerAntwort] = await Promise.all([
    v.supabase
      .from('partien')
      .select(
        'id, turnier_id, spieler_a, spieler_b, partner_a, partner_b, race_to, vorgabe_a, vorgabe_b, ergebnis_a, ergebnis_b, status, tisch_id, runde, paarung, gruppe, phase, disziplin, begonnen, beendet'
      )
      .in('turnier_id', begegnungen.map((b) => b.id))
      .order('runde')
      .order('paarung'),
    v.supabase.from('personen').select('id, vorname, nachname, anzeigename').eq('verein_id', v.vereinId),
    v.supabase.from('tische').select('id, nummer').eq('verein_id', v.vereinId),
    v.supabase.from('turnier_teilnehmer').select('turnier_id, person_id, startnummer, gruppe, endplatz').eq('turnier_id', t.id)
  ]);
  const namen = new Map(
    (personenAntwort.data ?? []).map((x) => [x.id, x.anzeigename || `${x.vorname} ${x.nachname}`.trim()])
  );
  const name = (id: string) => namen.get(id) ?? '?';
  const nummern = new Map((tischAntwort.data ?? []).map((x) => [x.id, String(x.nummer)]));
  type Einstellungen = {
    raceTo?: number;
    pausiert?: boolean;
    tvAnsicht?: string;
    reihenfolge?: Reihenfolge;
    handReihenfolge?: Record<string, number[]>;
    liga?: { verdeckt?: Verdeckt; gestartet?: Gestartet; ziele?: { aufnahmen141?: number } };
    teamvergleich?: TeamvergleichEinstellungen;
  };
  const einstellungenVon = (b: { einstellungen: unknown }) => (b.einstellungen ?? {}) as Einstellungen;
  const einstellungen = einstellungenVon(t);
  type Zeile = PlanPartie & { turnier_id: string; ergebnis_a: number | null; ergebnis_b: number | null; paarung: number | null; beendet: string | null };
  const allePartien = (partienAntwort.data ?? []) as Zeile[];
  const partien = allePartien.filter((p) => p.turnier_id === t.id);
  // Spielplan fuer die Tablets: je Begegnung mit ihren eigenen Regeln (verdeckt,
  // gestartete Runden, 14.1-Aufnahmen). Die Partie-Kennungen sind eindeutig,
  // Ergebnis und Tisch laufen deshalb ohne Umweg ueber die Begegnung.
  const schedule = begegnungenSpielplan(
    begegnungen,
    allePartien,
    (teilnehmerAntwort.data ?? []) as { turnier_id: string; person_id: string; gruppe: string | null }[],
    name,
    (id) => nummern.get(id) ?? null
  );
  const aufstellung = (teilnehmerAntwort.data ?? [])
    .filter((x) => x.startnummer !== null)
    .sort((a, b) => (a.startnummer ?? 0) - (b.startnummer ?? 0))
    .map((x) => ({ id: x.person_id as string, gruppe: x.gruppe as string | null, endplatz: x.endplatz as number | null }));
  // TV-Auslosung: Gruppen als Nummern 1 bis 4 (Pool-TS: mode two/four)
  const gruppenzahl = new Set(aufstellung.map((x) => x.gruppe).filter(Boolean)).size;
  // Teamvergleich: zwei Teams statt Gruppen (die Teilnehmer haben keine Startnummer)
  const tvTeam = t.modus === 'teamvergleich' ? einstellungen.teamvergleich ?? null : null;
  const teamTV = tvTeam
    ? {
        spieler: (teilnehmerAntwort.data ?? [])
          .filter((x) => x.gruppe === 'A' || x.gruppe === 'B')
          .map((x) => ({ id: x.person_id as string, gruppe: x.gruppe as string, endplatz: null }))
          .sort((a, b) => name(a.id).localeCompare(name(b.id), 'de')),
        namen: { 1: tvTeam.teams.A.name, 2: tvTeam.teams.B.name },
        kapitaene: Object.fromEntries(
          (['A', 'B'] as const).map((k, i) => {
            const kap = tvTeam.teams[k];
            return [i + 1, kap.kapitaenId ? name(kap.kapitaenId) : kap.kapitaen ?? null];
          })
        )
      }
    : null;
  const modus = teamTV ? 'two' : gruppenzahl >= 3 ? 'four' : gruppenzahl === 2 ? 'two' : 'single';
  const disziplin = ({ '8-ball': '8-Ball', '9-ball': '9-Ball', '10-ball': '10-Ball' } as Record<string, string>)[t.disziplin] ?? t.disziplin;

  aktuellesTurnier =
    t.status === 'laeuft'
      ? {
          id: t.id,
          name: t.name,
          status: 'running',
          paused: begegnungen.every((b) => Boolean(einstellungenVon(b).pausiert)),
          raceTo: einstellungen.raceTo ?? 0,
          schedule,
          // fuer die TV-Auslosung
          mode: modus,
          type: t.name,
          discipline: disziplin,
          eventDate: new Date(`${t.datum}T12:00:00`).toLocaleDateString('de-DE'),
          // Offene Stichkaempfe fuer "Naechste Spiele" (wie der Hinweis in der Turnieransicht)
          stichkaempfe: offeneStichkaempfe(
            t,
            (teilnehmerAntwort.data ?? []) as { person_id: string; startnummer: number | null; gruppe: string | null }[],
            partien as unknown as StichkampfPartie[],
            name
          ),
          players: Object.fromEntries(
            (teamTV ? teamTV.spieler : aufstellung).map((x) => [x.id, { name: name(x.id), group: x.gruppe ? 'ABCD'.indexOf(x.gruppe) + 1 : 1 }])
          ),
          ...(teamTV ? { groupNames: teamTV.namen, captains: teamTV.kapitaene } : {})
        }
      : null;
  tvAnsicht = einstellungen.tvAnsicht ?? 'live';
  tvArchiv = {
    [t.id]: tvErgebnis(
      {
        name: t.name,
        disziplin,
        raceTo: einstellungen.raceTo ?? 0,
        datum: t.datum,
        beendet: t.status === 'beendet',
        mitEndplaetzen: t.modus === 'doppel-ko'
      },
      aufstellung,
      partien,
      einstellungen.handReihenfolge ?? {},
      name
    )
  };
  tvSpieltag = t.modus === 'liga' ? await spieltagLaden(v, t) : null;
  tvTeamstand = tvTeam
    ? teamstandAnzeige(
        partien.map((p) => ({ ...p, phase: p.phase ?? null, partner_a: p.partner_a ?? null, partner_b: p.partner_b ?? null })),
        tvTeam,
        name,
        (id) => nummern.get(id) ?? null
      )
    : null;
  // Gruppenstand: Fortschritt der Gruppenspiele; Endplaetze: vorlaeufig aus
  // Duellen bzw. KO-Runde, gerechnet wie in der Turnieransicht
  const gruppenspiele = partien.filter((p) => !p.phase || p.phase === 'gruppe');
  tvArchiv[t.id].groupProgress = {
    done: gruppenspiele.filter((p) => spielBeendet(p.ergebnis_a, p.ergebnis_b, p.race_to ?? einstellungen.raceTo ?? 0)).length,
    total: gruppenspiele.length
  };
  const vorl = vorlaeufigeEndplaetze(
    t.modus,
    t.einstellungen as TurnierEinstellungen,
    (teilnehmerAntwort.data ?? []).map((x) => ({ person_id: x.person_id as string, startnummer: x.startnummer, gruppe: x.gruppe })),
    partien as unknown as EndplatzPartie[],
    (id) => nummern.get(id) ?? null
  );
  tvEndplaetze = vorl
    ? {
        name: t.name,
        datum: new Date(`${t.datum}T12:00:00`).toLocaleDateString('de-DE'),
        vorlaeufig: t.status !== 'beendet',
        art: vorl.art,
        beendet: vorl.beendet,
        gesamt: vorl.gesamt,
        zeilen: vorl.zeilen.map(({ personen, ...z }) => ({ ...z, namen: personen.map(name) }))
      }
    : null;
  const baum = turnierbaum(t.modus, t.einstellungen as TurnierEinstellungen, partien as unknown as EndplatzPartie[], (id) => nummern.get(id) ?? null);
  const mitName = (s: BaumSeite) => ({ ...s, name: s.person ? name(s.person) : null });
  tvTurnierbaum = baum
    ? { ...baum, name: t.name, vorlaeufig: t.status !== 'beendet', spiele: baum.spiele.map((s) => ({ ...s, a: mitName(s.a), b: mitName(s.b) })) }
    : null;
}

// Liga-Spieltag fuer die TV-Anzeige "Spieltag-Ergebnis": alle Begegnungen
// (1., Doppel, 2.) mit Gesamtstand, gerechnet wie auf Zuschauen
// (src/zuschauen.ts). Ab zwei Begegnungen, sonst null.
export type TvSpieltag = { titel: string; datum: string; gesamt: SpieltagGesamt };

async function spieltagLaden(v: Verbindung, t: { id: string; einstellungen: unknown }): Promise<TvSpieltag | null> {
  type Liga = { art?: string; haupt?: string; begegnung?: number; partner?: string; doppel?: string };
  const ligaVon = (e: unknown) => ((e ?? {}) as { liga?: Liga }).liga ?? {};
  const liga = ligaVon(t.einstellungen);
  const ersteId = liga.art === 'doppel' ? liga.haupt : (liga.begegnung ?? 1) === 1 ? t.id : liga.partner;
  if (!ersteId) return null;
  const { data: erste } = await v.supabase.from('turniere').select('*').eq('id', ersteId).maybeSingle();
  if (!erste) return null;
  const el = ligaVon(erste.einstellungen);
  const ids = [el.doppel, el.partner].filter((x): x is string => Boolean(x));
  const andere: Turnier[] = ids.length ? ((await v.supabase.from('turniere').select('*').in('id', ids)).data ?? []) : [];
  // Nur Verweise, die zurueckzeigen (wie spieltagTeileLaden in LigaAnsicht.tsx)
  const doppel = andere.find((x) => x.id === el.doppel && ligaVon(x.einstellungen).haupt === erste.id);
  const zweite = andere.find((x) => x.id === el.partner && ligaVon(x.einstellungen).partner === erste.id);
  const begegnungen = [erste as Turnier, ...(doppel ? [doppel] : []), ...(zweite ? [zweite] : [])];
  if (begegnungen.length < 2) return null;
  const { data: partien } = await v.supabase
    .from('partien')
    .select('*')
    .in('turnier_id', begegnungen.map((b) => b.id));
  const gesamt = spieltagGesamt(begegnungen, (partien ?? []) as Partie[], '');
  return gesamt ? { titel: (erste as Turnier).name, datum: (erste as Turnier).datum, gesamt } : null;
}

async function turnierAuffrischen() {
  await turnierLaden();
  melden('tournament/active', aktuellesTurnier);
  melden('tournament/active/status', aktuellesTurnier ? 'running' : null);
  melden('tournament/tvView', tvAnsicht);
  melden('tournament_archive', tvArchiv);
  melden('tournament/spieltag', tvSpieltag);
  melden('tournament/teamstand', tvTeamstand);
  melden('tournament/endplaetze', tvEndplaetze);
  melden('tournament/turnierbaum', tvTurnierbaum);
}

// Welcher Wert gehoert zu welchem Turnier-Pfad
function turnierWert(pfad: string): unknown {
  if (pfad === 'tournament/active') return aktuellesTurnier;
  if (pfad === 'tournament/active/status') return aktuellesTurnier ? 'running' : null;
  if (pfad === 'tournament/tvView') return tvAnsicht;
  if (pfad === 'tournament/spieltag') return tvSpieltag;
  if (pfad === 'tournament/teamstand') return tvTeamstand;
  if (pfad === 'tournament/endplaetze') return tvEndplaetze;
  if (pfad === 'tournament/turnierbaum') return tvTurnierbaum;
  return tvArchiv;
}

async function turnierBeobachten(pfad: string) {
  const v = verbindung;
  if (!v) return;
  if (turnierLaeuftSchon) {
    // Weiterer Beobachter: bekannten Stand sofort melden
    queueMicrotask(() => melden(pfad, turnierWert(pfad)));
    return;
  }
  turnierLaeuftSchon = true;
  await turnierAuffrischen();

  // Jede Aenderung an Partien oder Turnieren des Vereins: Plan neu laden,
  // gebuendelt, damit ein Schwall von Aenderungen nur einen Abruf ausloest.
  const spaeter = () => {
    if (turnierZeitgeber !== null) window.clearTimeout(turnierZeitgeber);
    turnierZeitgeber = window.setTimeout(() => void turnierAuffrischen(), 300);
  };
  v.supabase
    .channel(`turnier-${v.vereinId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'partien', filter: `verein_id=eq.${v.vereinId}` }, spaeter)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'turniere', filter: `verein_id=eq.${v.vereinId}` }, spaeter)
    .subscribe();
}

// Firebase lieferte bei push sofort einen Schluessel (.key). Der Turniermodus
// nutzt ihn nur als Kennung des Ergebnisses; gespeichert wird ueber update().
export function push(_verweis: Verweis): { key: string; then: (weiter: () => void) => Promise<void> } {
  return { key: neueKennung(), then: (weiter) => Promise.resolve().then(weiter) };
}

type Transaktion = { committed: boolean; snapshot: { val: () => unknown } };

// Transaktion auf tournament/active/schedule/<partie>. Das Scoreboard
// entscheidet in "aendern", was geschehen soll; die Datenbank setzt es nur um,
// wenn der Stand noch passt (sonst hat ein anderer Tisch schneller gegriffen).
export async function runTransaction(
  verweis: Verweis,
  aendern: (wert: PlanEintrag | null) => PlanEintrag | undefined
): Promise<Transaktion> {
  const v = verbindung;
  const treffer = /^tournament\/active\/schedule\/(.+)$/.exec(verweis.pfad);
  const abgelehnt = (wert: unknown): Transaktion => ({ committed: false, snapshot: { val: () => wert } });
  if (!v || !treffer || betriebsart !== 'angebunden') return abgelehnt(null);
  const partieId = treffer[1];

  await turnierAuffrischen();
  const alt = aktuellesTurnier?.schedule[partieId] ?? null;
  const neu = aendern(alt ? structuredClone(alt) : null);
  if (!neu || !alt) return abgelehnt(alt);

  let geklappt = false;
  let geschrieben = true; // nur dann lohnt es, den Plan gleich neu zu laden
  if (neu.status === 'running' && alt.status === 'pending') {
    // Spiel beanspruchen: nur wenn es noch keinen Tisch hat
    const { data } = await v.supabase
      .from('partien')
      .update({ tisch_id: v.tischId, status: 'laeuft', begonnen: new Date().toISOString() })
      .eq('id', partieId)
      .is('tisch_id', null)
      .neq('status', 'beendet')
      .select('id');
    geklappt = (data ?? []).length === 1;
    // Geklappt: Das Board stellt das Spiel gleich an den Tisch und braucht den
    // neuen Plan dafuer nicht - im Hintergrund nachladen spart beim Start Zeit
    if (geklappt) {
      void turnierAuffrischen().catch(() => {});
      geschrieben = false;
    }
  } else if (neu.status === 'completed' && alt.status === 'running') {
    // Abschluss: das Ergebnis selbst kommt gleich mit update(); hier nur pruefen,
    // dass das Spiel noch diesem Tisch gehoert. Geschrieben wird hier nichts.
    geklappt = alt.table === tischNummer;
    geschrieben = false;
  } else if (neu.status === 'completed' && alt.status === 'pending') {
    // Die Partie hat ihren Tisch zwischendurch verloren (zum Beispiel, weil sie
    // in CueDesk zurueckgelegt wurde). Solange sie offen ist und an keinem
    // anderen Tisch laeuft, darf der Tisch sie trotzdem abschliessen - sonst
    // waere das am Tisch gespielte Ergebnis verloren.
    const { data } = await v.supabase
      .from('partien')
      .update({ tisch_id: v.tischId })
      .eq('id', partieId)
      .is('tisch_id', null)
      .neq('status', 'beendet')
      .select('id');
    geklappt = (data ?? []).length === 1;
  } else if (neu.status === 'pending' && alt.status === 'running') {
    // Abbrechen: zurueck in den Spielplan
    const { data } = await v.supabase
      .from('partien')
      .update({ tisch_id: null, status: 'geplant', begonnen: null })
      .eq('id', partieId)
      .eq('tisch_id', v.tischId as string)
      .neq('status', 'beendet')
      .select('id');
    geklappt = (data ?? []).length === 1;
  } else {
    geschrieben = false;
  }

  if (geschrieben) await turnierAuffrischen();
  return geklappt ? { committed: true, snapshot: { val: () => neu } } : abgelehnt(alt);
}

// Mehrere Pfade auf einmal schreiben. Der Turniermodus nutzt es fuer
// results/<key> (Ergebnis) und tables/<n> = null (Tisch freigeben).
export async function update(_verweis: Verweis, werte: Record<string, unknown>): Promise<void> {
  const v = verbindung;
  if (!v || betriebsart !== 'angebunden') return;
  for (const [pfad, wert] of Object.entries(werte)) {
    if (pfad.startsWith('results/') && wert && typeof wert === 'object') {
      const r = wert as { matchId?: string; player1: string; player2: string; score1: number; score2: number };
      const eintrag = r.matchId ? aktuellesTurnier?.schedule[r.matchId] : undefined;
      if (!r.matchId || !eintrag) continue;
      const { data: geschrieben, error } = await v.supabase
        .from('partien')
        .update({ ...ergebnisVomTablet(eintrag, r), status: 'beendet', beendet: new Date().toISOString() })
        .eq('id', r.matchId)
        .eq('tisch_id', v.tischId as string)
        .neq('status', 'beendet')
        .select('id');
      if (error) throw new Error(error.message);
      // Frueher ging ein Ergebnis hier still verloren, wenn die Partie nicht
      // mehr zu diesem Tisch gehoerte
      if ((geschrieben ?? []).length === 0) throw new Error('Die Partie hat das Ergebnis nicht angenommen.');
    } else if (tischAusPfad(pfad) && wert === null) {
      await set({ pfad }, null);
    }
    // Weitere Pfade (KO-Fortschreibung) gibt es in der Einzelgruppe nicht.
  }
  // Im Hintergrund: Ergebnis und Tisch stehen schon, das Board soll nicht auf
  // den neu geladenen Plan warten ("Ergebnis bestaetigen" wirkte traege)
  void turnierAuffrischen().catch(() => {});
}

// Offline: beendetes Pool-Spiel ins Protokoll dieses Geraets (protokoll-offline.ts).
export function offlineProtokollMerken(spiel: { player1: string; player2: string; score1: number; score2: number }): void {
  if (betriebsart !== 'offline') return;
  try {
    const schluessel = protokollSchluessel(tischNummer);
    const liste = protokollErgaenzen(protokollLesen(localStorage.getItem(schluessel)), { tisch: tischNummer, ...spiel });
    localStorage.setItem(schluessel, JSON.stringify(liste));
  } catch {
    // Speicher voll oder gesperrt - dann eben ohne Protokoll
  }
}

// Lesen auf Abruf. Genutzt wird es fuer die Ergebnisliste am Tisch ("results").
export async function get(verweis: Verweis): Promise<{ val: () => unknown }> {
  if (verweis.pfad === 'results' && betriebsart === 'offline') {
    let liste: ReturnType<typeof protokollLesen> = [];
    try {
      liste = protokollLesen(localStorage.getItem(protokollSchluessel(tischNummer)));
    } catch {
      // Speicher gesperrt
    }
    return { val: () => Object.fromEntries(liste.map((e, i) => [String(i), e])) };
  }
  if (verweis.pfad !== 'results' || !verbindung?.tischId) return { val: () => null };
  const v = verbindung;

  const { data } = await v.supabase
    .from('partien')
    .select('id, disziplin, ergebnis_a, ergebnis_b, beendet, spieler_a, spieler_b, partner_a, partner_b')
    .eq('tisch_id', v.tischId)
    .in('status', ['beendet', 'abgebrochen'])
    .order('beendet', { ascending: false })
    .limit(PROTOKOLL_ANZAHL);

  const ids = [
    ...new Set((data ?? []).flatMap((p) => [p.spieler_a, p.spieler_b, p.partner_a, p.partner_b]).filter((x): x is string => Boolean(x)))
  ];
  const { data: personen } = ids.length
    ? await v.supabase.from('personen').select('id, vorname, nachname, anzeigename').in('id', ids)
    : { data: [] };
  const name = (id: string) => {
    const p = (personen ?? []).find((x) => x.id === id);
    return p ? p.anzeigename || `${p.vorname} ${p.nachname}`.trim() : '?';
  };

  // Form wie frueher im Firebase-Archiv, damit das Scoreboard unveraendert anzeigt
  const ergebnis: Record<string, unknown> = {};
  (data ?? []).forEach((p) => {
    const zeit = p.beendet ? new Date(p.beendet) : new Date();
    ergebnis[p.id] = {
      table: tischNummer,
      gameType: p.disziplin === '14-1' ? '14.1' : 'pool',
      // Doppel: "A / B" je Seite
      player1: p.partner_a ? `${name(p.spieler_a)} / ${name(p.partner_a)}` : name(p.spieler_a),
      player2: p.partner_b ? `${name(p.spieler_b)} / ${name(p.partner_b)}` : name(p.spieler_b),
      score1: p.ergebnis_a,
      score2: p.ergebnis_b,
      date: zeit.toLocaleDateString('de-DE'),
      timestamp: zeit.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }),
      serverTimestamp: zeit.getTime()
    };
  });
  return { val: () => ergebnis };
}

// ---------- Spieler waehlen ----------

export type Spieler = { id: string; name: string };

// Am Tisch zaehlt der Name, nicht der Verein: "Matthias H. (Bassum)" wird zu
// "Matthias H.". Nur wenn beide Seiten sonst gleich hiessen, bleibt er stehen.
function amTisch(name: string, gegner?: string | null): string {
  const kurz = ohneZusatz(name);
  if (gegner && ohneZusatz(gegner) === kurz && gegner !== name) return name;
  return kurz;
}

// Liefert eine Person aus der Mitgliederliste oder einen neu angelegten Gast.
// Offline gibt es keine Liste; dann entscheidet das Scoreboard selbst (Freitext).
//
// "gegner" ist die andere Seite des Tisches: Diese Person steht nicht zur
// Auswahl (niemand spielt gegen sich selbst), und ihr Name entscheidet, ob der
// Vereinszusatz noetig ist.
export async function spielerWaehlen(
  titel: string,
  vorgabe = '',
  gegner: { id?: string | null; name?: string | null } = {}
): Promise<Spieler | null> {
  const v = verbindung;
  if (!v) return null;
  if (geraetKonto) {
    await kopplungPruefen();
    if (kopplung === 'entkoppelt') {
      window.alert('Das Tablet ist nicht mehr mit CueDesk verbunden. Die Mitgliederliste ist erst nach einer neuen Kopplung wieder erreichbar.');
      return null;
    }
  }

  const { data } = await v.supabase
    .from('personen')
    .select('id, vorname, nachname, anzeigename, status')
    .eq('verein_id', v.vereinId)
    .neq('status', 'ausgetreten')
    .order('nachname');

  const personen = (data ?? [])
    .filter((p) => !gegner.id || p.id !== gegner.id)
    .map((p) => ({
      id: p.id as string,
      name: (p.anzeigename as string | null) || `${p.vorname} ${p.nachname}`.trim(),
      gast: p.status === 'gast'
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }));

  const { spielerDialog } = await import('./spieler-dialog');
  const wahl = await spielerDialog(titel, personen, vorgabe);
  if (!wahl) return null;
  if (wahl.id) return { id: wahl.id, name: amTisch(wahl.name, gegner.name) };

  // Neuer Gast
  const teile = wahl.name.trim().split(/\s+/);
  const nachname = teile.length > 1 ? teile.pop()! : '';
  const { data: neu, error } = await v.supabase
    .from('personen')
    .insert({
      verein_id: v.vereinId,
      vorname: teile.join(' '),
      nachname,
      anzeigename: wahl.name.trim(),
      status: 'gast',
      gast_weg: 'tablet'
    })
    .select('id')
    .single();
  if (error || !neu) {
    window.alert('Gast konnte nicht angelegt werden: ' + (error?.message ?? 'unbekannt'));
    return null;
  }
  return { id: neu.id as string, name: wahl.name.trim() };
}

// ---------- Ergebnis Pool speichern ----------

export type PoolDisziplin = '8-ball' | '9-ball' | '10-ball';

// Das Pool-Scoreboard kennt nur "8/9/10-Ball". Fuer die Statistik muss CueDesk
// wissen, was gespielt wurde; gefragt wird einmal, die Wahl bleibt im Stand.
export async function disziplinWaehlen(vorgabe?: string | null): Promise<PoolDisziplin | null> {
  const { disziplinDialog } = await import('./spieler-dialog');
  return disziplinDialog(vorgabe as PoolDisziplin | null | undefined);
}

type ZustandPool = {
  player1: string;
  player2: string;
  player1Id?: string | null;
  player2Id?: string | null;
  score1: number;
  score2: number;
  raceTo?: number;
  startedAt?: number | null;
};

export async function ergebnisSpeichernPool(
  zustand: ZustandPool,
  optionen: { abgebrochen: boolean; disziplin: PoolDisziplin }
): Promise<{ ok: true } | { ok: false; fehler: string }> {
  const v = verbindung;
  if (!v) return { ok: false, fehler: 'Nicht mit CueDesk verbunden.' };
  if (!zustand.player1Id || !zustand.player2Id) {
    return { ok: false, fehler: 'Beide Spieler müssen aus der Liste gewählt sein.' };
  }
  if (zustand.player1Id === zustand.player2Id) {
    return { ok: false, fehler: 'Beide Seiten zeigen auf dieselbe Person. Bitte einen Spieler ändern.' };
  }
  const getrennt = await nichtGekoppelt(`${zustand.score1} : ${zustand.score2}`);
  if (getrennt) return { ok: false, fehler: getrennt };
  const jetzt = Date.now();
  const { error } = await v.supabase.from('partien').insert({
    verein_id: v.vereinId,
    turnier_id: null,
    disziplin: optionen.disziplin,
    datum: new Date(jetzt).toISOString().slice(0, 10),
    tisch_id: v.tischId,
    spieler_a: zustand.player1Id,
    spieler_b: zustand.player2Id,
    race_to: zustand.raceTo && zustand.raceTo > 0 ? zustand.raceTo : null,
    ergebnis_a: zustand.score1,
    ergebnis_b: zustand.score2,
    status: optionen.abgebrochen ? 'abgebrochen' : 'beendet',
    rating_werten: false, // Einzelspiele zaehlen nie fuer das Rating
    begonnen: zustand.startedAt ? new Date(zustand.startedAt).toISOString() : null,
    beendet: new Date(jetzt).toISOString()
  });
  if (error) return { ok: false, fehler: error.message };
  return { ok: true };
}

// ---------- Ergebnis 14.1 speichern ----------

export { aufnahmenAusProtokoll } from './protokoll-141';
import {
  begegnungenSpielplan,
  dieselbenSpieler,
  ergebnisVomTablet,
  laufendeBegegnungen,
  offeneStichkaempfe,
  ohneZusatz,
  seitenGetauscht,
  tvErgebnis
} from './turnier-plan';
import { neueKennung } from './kennung';
import { teamstandAnzeige } from '../../src/teamvergleich';
import type { TeamstandAnzeige, TeamvergleichEinstellungen } from '../../src/teamvergleich';
import { vorlaeufigeEndplaetze } from '../../src/endplaetze';
import { spielBeendet } from '../../src/turnier';
import type { StichkampfPartie } from '../../src/stichkampf';
import type { EndplatzPartie, EndplatzZeile, VorlaeufigeEndplaetze } from '../../src/endplaetze';
import type { TurnierEinstellungen } from '../../src/seiten/Turniere';
import type { Gestartet, PlanEintrag, PlanPartie, TabletTurnier, TvErgebnis, Verdeckt } from './turnier-plan';
import { aufnahmenAusProtokoll, protokollAusAufnahmen } from './protokoll-141';
import { turnierbaum } from '../../src/turnierbaum';
import type { BaumSeite, BaumSpiel, Turnierbaum } from '../../src/turnierbaum';
import type { Reihenfolge } from '../../src/reihenfolge';
import type { AufnahmeZeile, Zustand141 } from './protokoll-141';

export async function ergebnisSpeichern141(
  zustand: Zustand141,
  optionen: { abgebrochen: boolean }
): Promise<{ ok: true } | { ok: false; fehler: string }> {
  const v = verbindung;
  if (!v) return { ok: false, fehler: 'Nicht mit CueDesk verbunden.' };
  if (!zustand.player1Id || !zustand.player2Id) {
    return { ok: false, fehler: 'Beide Spieler müssen aus der Liste gewählt sein.' };
  }
  if (zustand.player1Id === zustand.player2Id) {
    return { ok: false, fehler: 'Beide Seiten zeigen auf dieselbe Person. Bitte einen Spieler ändern.' };
  }
  const getrennt = await nichtGekoppelt(`${zustand.s1} : ${zustand.s2}`);
  if (getrennt) return { ok: false, fehler: getrennt };

  const heute = new Date().toISOString().slice(0, 10);
  const dauer = zustand.startedAt
    ? Math.max(0, Math.round(((zustand.endedAt ?? Date.now()) - zustand.startedAt) / 1000))
    : null;

  const { data: partie, error: fehlerPartie } = await v.supabase
    .from('partien')
    .insert({
      verein_id: v.vereinId,
      turnier_id: null,
      disziplin: '14-1',
      datum: heute,
      tisch_id: v.tischId,
      spieler_a: zustand.player1Id,
      spieler_b: zustand.player2Id,
      race_to: zustand.target > 0 ? zustand.target : null,
      ergebnis_a: zustand.s1,
      ergebnis_b: zustand.s2,
      status: optionen.abgebrochen ? 'abgebrochen' : 'beendet',
      rating_werten: false,
      begonnen: zustand.startedAt ? new Date(zustand.startedAt).toISOString() : null,
      beendet: new Date(zustand.endedAt ?? Date.now()).toISOString()
    })
    .select('id')
    .single();
  if (fehlerPartie || !partie) return { ok: false, fehler: fehlerPartie?.message ?? 'Partie nicht gespeichert.' };

  const { error: fehler141 } = await v.supabase.from('partien_141').insert({
    partie_id: partie.id,
    verein_id: v.vereinId,
    ziel_punkte: zustand.target,
    ziel_aufnahmen: zustand.targetInn,
    aufnahmen_a: zustand.inn1,
    aufnahmen_b: zustand.inn2,
    hoechstserie_a: zustand.high1,
    hoechstserie_b: zustand.high2,
    dauer_sek: dauer
  });
  if (fehler141) return { ok: false, fehler: fehler141.message };

  const zeilen = aufnahmenAusProtokoll(zustand.log, zustand.player1Id, zustand.player2Id).map((z) => ({
    ...z,
    partie_id: partie.id,
    verein_id: v.vereinId
  }));
  if (zeilen.length > 0) {
    const { error } = await v.supabase.from('aufnahmen_141').insert(zeilen);
    if (error) return { ok: false, fehler: error.message };
  }
  return { ok: true };
}

// ---------- 14.1 im Turnier (Liga-Spieltag) ----------

// Anders als beim Einzelspiel gibt es die Partie schon: Sie wurde beim
// Aufstellen des Spieltags angelegt. Hier werden nur Ergebnis, Kennzahlen und
// Protokoll nachgetragen. Die Seiten koennen am Board vertauscht sein, deshalb
// wird ueber die Namen des Spielplans zugeordnet.
export async function ergebnis141InPartie(
  matchId: string,
  zustand: Zustand141 & { player1: string; player2: string },
  optionen: { abgebrochen: boolean }
): Promise<
  | { ok: true }
  // abgelehnt: aktueller Stand der Partie fuer die Meldung am Board
  // (board-regeln: abschlussAbgelehnt); null = nicht mehr im Spielplan
  | { ok: false; fehler: string; endgueltig?: boolean; abgelehnt?: { status: string; table?: string | null } | null }
> {
  const v = verbindung;
  if (!v) return { ok: false, fehler: 'Nicht mit CueDesk verbunden.' };
  const eintrag = aktuellesTurnier?.schedule[matchId];
  // endgueltig: Der Grund liegt in CueDesk, ein neuer Versuch am Tisch aendert nichts
  if (!eintrag) return { ok: false, fehler: 'Das Spiel steht nicht mehr im Spielplan.', endgueltig: true, abgelehnt: null };
  // Kopplung pruefen und Partie lesen gleichzeitig: jede Anfrage kostet am
  // Tisch spuerbar Zeit ("Ergebnis bestaetigen" wirkte traege)
  const [getrennt, { data: partie, error: fehlerPartie }] = await Promise.all([
    nichtGekoppelt(`${zustand.s1} : ${zustand.s2}`),
    v.supabase.from('partien').select('id, spieler_a, spieler_b, race_to').eq('id', matchId).maybeSingle()
  ]);
  if (getrennt) return { ok: false, fehler: getrennt };
  if (fehlerPartie || !partie) return { ok: false, fehler: fehlerPartie?.message ?? 'Partie nicht gefunden.' };

  if (!dieselbenSpieler(eintrag, zustand)) {
    return { ok: false, fehler: 'Die Aufstellung dieser Partie wurde in CueDesk geändert.', endgueltig: true };
  }

  const getauscht = seitenGetauscht(eintrag, zustand);
  const { ergebnis_a, ergebnis_b } = ergebnisVomTablet(eintrag, {
    player1: zustand.player1,
    player2: zustand.player2,
    score1: zustand.s1,
    score2: zustand.s2
  });
  // Seite 1 des Boards gehoert zu diesem Spieler
  const idSeite1 = getauscht ? partie.spieler_b : partie.spieler_a;
  const idSeite2 = getauscht ? partie.spieler_a : partie.spieler_b;
  const dauer = zustand.startedAt
    ? Math.max(0, Math.round(((zustand.endedAt ?? Date.now()) - zustand.startedAt) / 1000))
    : null;

  // Die Partie gehoert diesem Tisch - oder sie wurde in CueDesk zurueck in den
  // Plan gelegt, waehrend hier weitergespielt wurde. Dann uebernimmt der Tisch
  // sie wieder; laeuft sie an einem anderen Tisch, bleibt sie unangetastet.
  const { data: geschrieben, error: fehlerUpdate } = await v.supabase
    .from('partien')
    .update({
      ergebnis_a,
      ergebnis_b,
      tisch_id: v.tischId,
      status: optionen.abgebrochen ? 'abgebrochen' : 'beendet',
      begonnen: zustand.startedAt ? new Date(zustand.startedAt).toISOString() : null,
      beendet: new Date(zustand.endedAt ?? Date.now()).toISOString()
    })
    .eq('id', matchId)
    .or(v.tischId ? `tisch_id.eq.${v.tischId},tisch_id.is.null` : 'tisch_id.is.null')
    .neq('status', 'beendet')
    .select('id');
  if (fehlerUpdate) return { ok: false, fehler: fehlerUpdate.message };
  // Ohne diese Pruefung meldete das Board "gespeichert", obwohl die Partie offen blieb
  if ((geschrieben ?? []).length === 0) {
    // Warum nicht? Frisch nachsehen, damit die Meldung stimmt: schon
    // eingetragen oder an einem anderen Tisch
    const { data: jetzt } = await v.supabase.from('partien').select('status, tisch_id').eq('id', matchId).maybeSingle();
    let abgelehnt: { status: string; table?: string | null } | null = null;
    if (jetzt?.status === 'beendet') {
      abgelehnt = { status: 'completed' };
    } else if (jetzt) {
      const { data: tisch } = jetzt.tisch_id
        ? await v.supabase.from('tische').select('nummer').eq('id', jetzt.tisch_id).maybeSingle()
        : { data: null };
      abgelehnt = { status: 'running', table: tisch ? String(tisch.nummer) : null };
    }
    return { ok: false, fehler: 'Die Partie läuft an einem anderen Tisch oder ist schon abgeschlossen.', endgueltig: true, abgelehnt };
  }

  const zeilen = aufnahmenAusProtokoll(zustand.log, idSeite1, idSeite2).map((z) => ({
    ...z,
    partie_id: matchId,
    verein_id: v.vereinId
  }));
  // Kennzahlen und Protokoll haengen nicht voneinander ab: gleichzeitig schreiben
  const [{ error: fehler141 }, fehlerProtokoll] = await Promise.all([
    v.supabase.from('partien_141').upsert({
      partie_id: matchId,
      verein_id: v.vereinId,
      ziel_punkte: zustand.target,
      ziel_aufnahmen: zustand.targetInn,
      aufnahmen_a: getauscht ? zustand.inn2 : zustand.inn1,
      aufnahmen_b: getauscht ? zustand.inn1 : zustand.inn2,
      hoechstserie_a: getauscht ? zustand.high2 : zustand.high1,
      hoechstserie_b: getauscht ? zustand.high1 : zustand.high2,
      dauer_sek: dauer
    }),
    (async () => {
      // Ein zweiter Anlauf soll das Protokoll nicht verdoppeln
      await v.supabase.from('aufnahmen_141').delete().eq('partie_id', matchId);
      if (zeilen.length === 0) return null;
      const { error } = await v.supabase.from('aufnahmen_141').insert(zeilen);
      return error;
    })()
  ]);
  if (fehler141) return { ok: false, fehler: fehler141.message };
  if (fehlerProtokoll) return { ok: false, fehler: fehlerProtokoll.message };
  // Den Spielplan im Hintergrund nachladen: Das Ergebnis steht schon, der Tisch
  // muss darauf nicht warten (die Aenderung an den Partien meldet sich ohnehin)
  void turnierAuffrischen().catch(() => {});
  return { ok: true };
}
