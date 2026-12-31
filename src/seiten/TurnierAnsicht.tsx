import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { useSitzung } from '../sitzung';
import { personName } from '../namen';
import { kurzesRaceHinweis, vorgabe } from '../vorgabe';
import { useRueckfrage } from '../rueckfrage';
import { kommendePartien, prognose, prognoseText, prognoseZusatz, wirksameTische } from '../zeitprognose';
import type { Vereinstempo } from '../zeitprognose';
import { berichtDateiname, berichtPdf, gruppenBerichtPdf } from '../turnierbericht';
import type { BerichtBlock, BerichtKreuz, BerichtSpiel } from '../turnierbericht';
import { spieldauer } from '../saison-ueberblick';
import { herunterladen } from '../pdf';
import { DATEI_MODI, dateiBauen, dateiHerunterladen, disziplinText, kennungVon, phaseText } from '../turnier-datei';
import { VERSION } from '../version';
import { offeneStichkaempfe as stichkaempfeDerTabellen, plaetzeText } from '../stichkampf';
import AusschreibungBlock from './AusschreibungBlock';
import AuslosungTeilen from './AuslosungTeilen';
import LiveSchalter from './LiveSchalter';
import SpielerErsetzen from './SpielerErsetzen';
import ChatSchalter from './ChatSchalter';
import OeffentlicherLink from './OeffentlicherLink';
import TvZeile, { mitLiveNaechste } from './TvZeile';
import { andererLaufender, laeuftSchonText } from '../laufend';
import Platz from './Platz';
import { diffText, LEERE_BILANZ, turnierBilanz } from '../turnier-bilanz';
import ZuruecksetzenDialog from './ZuruecksetzenDialog';
import { unberuehrt, zuruecksetzbar } from '../partie-zuruecksetzen';
import { gemeinsamePartie, istMarkiert, markierungUmschalten } from '../markierung';
import { mitSpielern } from '../partie-spieler';
import type { SpielerPartie } from '../partie-spieler';
import { useLaufendeStaende } from '../laufende-staende';
import { modusOptionen, modusVorschlag } from '../modus-wahl';
import type { WaehlbarerModus } from '../modus-wahl';
import { laufenderStand, laufenderStandText } from '../live';
import { useEtwasUngespeichert, useWechsel } from '../ungespeichert';
import { angefangen, auslosen, bergerRunden, hoechstwert, mitGewonnenenSaetzen, mitKommenden, rangliste, spielBeendet, spielZaehler, spielZaehlerText, standAnheben, standEingabe, standHinweis } from '../turnier';
import type { Gleichstand, RanglistenPartie, Zeile } from '../turnier';
import {
  endtabelleZweiGruppen,
  gruppenRangliste,
  nachtragenPlan,
  phase2Paare,
  raceAusnahmen,
  verteilen,
  zielGroessen,
  zuVieleGesetzt
} from '../gruppen';
import {
  KO_GRUPPEN,
  KO_MAX,
  KO_MIN,
  KO_RUNDEN_NAME,
  endtabelleKo,
  folgespiele,
  koAufloesen,
  koSpiele,
  nachGruppenleistung,
  nichtQualifiziert,
  phase3Paare,
  setzliste,
  standardGruppenzahl,
  startplatzNamen,
  weiterOptionen,
  weiterPassend
} from '../ko';
import type { KoRunde, Leistung } from '../ko';
import KoBaum from './KoBaum';
import {
  DKO_ART_NAME,
  DKO_MAX,
  DKO_MIN,
  dkoAbschnitt,
  dkoAufloesen,
  dkoAuslosen,
  dkoEndrunde,
  dkoEndtabelle,
  dkoGroesse,
  dkoSpielArten,
  dkoSpiele,
  dkoStartplaetze,
  quotient
} from '../doppelko';
import type { DkoArt } from '../doppelko';
import DkoBaum from './DkoBaum';
import { artenTooltip, ratingAn, vereinsEinstellungen } from '../vereinseinstellungen';
import { MODUS_TEXT } from '../modus-text';
import { DISZIPLIN_TEXT, STATUS_TEXT } from './Turniere';
import type { TurnierEinstellungen } from './Turniere';
import type { Partie, Person, RatingQuelle, Turnier, TurnierAnmeldung, TurnierTeilnehmer } from '../datenbank.types';
import { anmeldeLink, anmeldestand } from '../ausschreibung';
import { Modal } from '../modal';
import { turnierbaum } from '../turnierbaum';
import type { BaumSpiel } from '../turnierbaum';
import type { EndplatzPartie } from '../endplaetze';
import { TurnierbaumFenster } from './TurnierbaumFenster';
import { Pflichthinweis, usePflicht } from '../pflicht';
import { AbschnittHilfe } from '../abschnitthilfe';
import { REIHENFOLGE_TEXT, spielFolge } from '../reihenfolge';
import type { Reihenfolge } from '../reihenfolge';

// Partien dieser Ansicht haben immer Spieler (Team-Matches gibt es nur im Teamvergleich)
type TPartie = SpielerPartie<Partie>;

// Ein Turnier im Modus Einzelgruppe, Zwei Gruppen oder Gruppen mit KO:
// Teilnehmer, Auslosung, Spielplan, Tabellen, bei zwei Gruppen die
// Platzierungsduelle (Phase 2), bei Gruppen mit KO die KO-Runde und die
// Platzierungsspiele (Phase 3), dazu der Abschluss. Uebernommene Altturniere
// werden nur angezeigt.

// Grenzen wie im Turnierplan Gruppen v64
const ZWEI_GRUPPEN_MIN = 4;
const ZWEI_GRUPPEN_MAX = 16;
// KO-Runde: Rundennummer im Spielplan
const KO_RUNDE_NR: Record<KoRunde, number> = { R16: 1, QF: 2, SF: 3, FIN: 4, BRO: 4 };
// Doppel-KO: Abschnitt im Spielplan als [Schluessel, Zeile der Rundenknoepfe,
// Titel, Ordnung]; die Zeilen trennen Gewinner-, Verliererrunde und Endrunde
const DKO_ZEILEN = ['Gewinnerrunde', 'Verliererrunde', 'Endrunde'];
function dkoZeile(id: string): [string, string, string, string] {
  const a = dkoAbschnitt(id);
  const zeile = id.startsWith('g') ? 'Gewinnerrunde' : /^v\d/.test(id) ? 'Verliererrunde' : 'Endrunde';
  const schluessel = `D${String(a.stufe).padStart(3, '0')}`;
  return [schluessel, zeile, a.titel, `Y${schluessel}`];
}
// Race-Abschnitt einer Doppel-KO-Partie; das Spiel um Platz 3 laeuft mit dem Halbfinale
// Quotient gewonnene / verlorene Saetze fuer die Anzeige, z. B. "1,47"
function quotientText(b: { gewonnen: number; verloren: number }): string {
  const q = quotient(b);
  return Number.isFinite(q) ? q.toFixed(2).replace('.', ',') : '–';
}
function dkoArtVon(p: { gruppe: string | null }): DkoArt {
  const id = p.gruppe ?? '';
  if (id.startsWith('g')) return 'G';
  if (id.startsWith('vf')) return 'VF';
  if (id.startsWith('v')) return 'V';
  return id === 'fin' ? 'FIN' : 'HF';
}
const KO_ABSCHNITT: Record<string, string> = { af: 'Achtelfinale', qf: 'Viertelfinale', sf: 'Halbfinale', fin: 'Finale und Platz 3', bro: 'Finale und Platz 3' };
const istGruppenspiel = (p: TPartie) => !p.phase || p.phase === 'gruppe';
// Kreuztabelle im Bericht nur bis zu dieser Gruppengroesse, sonst zu eng
const KREUZ_HOECHSTENS = 8;
const istGruppenzeile = (zeile: string) => /^[A-D]$/.test(zeile);

type Aenderungszeile = { zeitpunkt: string; nachher: Partial<TPartie> | null; aktion: string };
type Rueckgaengig = { partieId: string; vorher: Pick<TPartie, 'ergebnis_a' | 'ergebnis_b' | 'status' | 'beendet'> };

const QUELLE_KURZ: Partial<Record<RatingQuelle, string>> = {
  vorlaeufig: 'vorläufig',
  'andere-disziplin': 'aus anderer Disziplin',
  vereinsschnitt: 'Vereinsschnitt',
  'von-hand': 'von Hand',
  gast: 'Gast',
  startwert: 'Startwert'
};

// Merkzeichen im Browser: Rating-Spalte der Teilnehmer ausgeblendet
const RATING_AUS = 'cuedesk.turnier.ratingAus';

const zeitText = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });

export default function TurnierAnsicht({
  turnierId,
  zurueck,
  aendern,
  zurueckText = 'Turniere'
}: {
  turnierId: string;
  zurueck: () => void;
  aendern?: () => void; // Formular "Turnier ändern" öffnen (nur in Vorbereitung)
  zurueckText?: string; // Beschriftung des Zurueck-Knopfs (Seite, von der das Turnier geoeffnet wurde)
}) {
  const { verein, darf } = useSitzung();
  const wechsel = useWechsel();
  const darfLeiten = darf('vereinsadmin', 'sportwart', 'turnierleiter');
  const istAdmin = darf('vereinsadmin');
  // Ohne Vereins-Rating: keine Rating-Spalte, kein Handicap, keine Rating-Hinweise
  const mitRating = ratingAn(verein);
  // Ungespeicherte Eingaben gehen vor: dann ist Speichern gruen, kein Ablauf-Schritt
  const ungespeichert = useEtwasUngespeichert();

  const [turnier, setTurnier] = useState<Turnier | null>(null);
  // Geladen, aber nicht (mehr) vorhanden - statt endlos "Laedt."
  const [nichtGefunden, setNichtGefunden] = useState(false);
  const [teilnehmer, setTeilnehmer] = useState<TurnierTeilnehmer[]>([]);
  const [anmeldungen, setAnmeldungen] = useState<TurnierAnmeldung[]>([]);
  const [partien, setPartien] = useState<TPartie[]>([]);
  const [personen, setPersonen] = useState<Person[]>([]);
  const [ratings, setRatings] = useState<Map<string, { wert: number; quelle: RatingQuelle }>>(new Map());
  const [tische, setTische] = useState<Map<string, number>>(new Map());
  // Fenster "Turnierbaum" (Doppel-KO, Gruppen mit KO)
  const [baumOffen, setBaumOffen] = useState(false);
  // Aktive Tische wie auf der TV-Seite; bei 3 oder 5 gibt es "Live + Nächste"
  const [aktiveTische, setAktiveTische] = useState(0);
  const [fehler, setFehler] = useState<string | null>(null);
  // Stellen in der festen Leiste fuer Knoepfe und Meldung der Ausschreibung
  const [ausschreibungZiel, setAusschreibungZiel] = useState<HTMLSpanElement | null>(null);
  const [meldungsZiel, setMeldungsZiel] = useState<HTMLDivElement | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [arbeitet, setArbeitet] = useState(false);
  const [festDisziplin, setFestDisziplin] = useState<'' | '8-ball' | '9-ball' | '10-ball'>('');
  // Wahl im Kasten "Modus festlegen"; null: der Vorschlag gilt
  const [modusWahl, setModusWahl] = useState<WaehlbarerModus | null>(null);
  const [suche, setSuche] = useState('');
  const [gastName, setGastName] = useState('');
  // Dialog "Anwesende ankreuzen": angehakte Personen, Suche, neuer Gast
  const [ankreuzen, setAnkreuzen] = useState<{ ids: Set<string>; suche: string; gast: string } | null>(null);
  // Markierte Teilnehmer (hoechstens zwei): Ihre Partie wird im Spielplan
  // hervorgehoben. Nur Anzeige, nichts wird gespeichert.
  const [markiert, setMarkiert] = useState<string[]>([]);
  // "offene markieren" im Turnierkopf: alle nicht beendeten Spiele hervorheben.
  // Schliesst die Spieler-Markierung aus und umgekehrt.
  const [offeneMarkiert, setOffeneMarkiert] = useState(false);
  const [tausch, setTausch] = useState<{ raus: string; von: string; nach: string } | null>(null);
  // "Race to aendern": Duelle (Zwei Gruppen) bzw. Runden (Gruppen mit KO), Feld je Schluessel
  const [raceDialog, setRaceDialog] = useState<Record<string, string> | null>(null);
  // Knopf an einer einzelnen Runde: Dialog nur mit deren Zeilen (null = alle)
  const [raceNur, setRaceNur] = useState<string[] | null>(null);
  const racePflicht = usePflicht();
  const [nachtrag, setNachtrag] = useState<{ ziel: string; suche: string; gast: string } | null>(null);
  const [verlauf, setVerlauf] = useState<{ partie: TPartie; zeilen: Aenderungszeile[] } | null>(null);
  const [stapel, setStapel] = useState<Rueckgaengig[]>([]);
  const [ruecksetzPartie, setRuecksetzPartie] = useState<TPartie | null>(null); // Partie zuruecksetzen (Dialog)
  const [aufgabeDialog, setAufgabeDialog] = useState<{ person: string; grund: string } | null>(null); // Aufgabe eines Spielers
  const [rueckfrage, fragen] = useRueckfrage();
  // Rating-Spalte der Teilnehmer ausblenden (etwa am Laptop, den die Spieler
  // sehen); je Geraet gemerkt, fuer alle Turniere
  const [ratingAus, setRatingAus] = useState(() => {
    try {
      return localStorage.getItem(RATING_AUS) === '1';
    } catch {
      return false;
    }
  });
  const zeigeRating = mitRating && !ratingAus;
  function ratingUmschalten() {
    const neu = !ratingAus;
    setRatingAus(neu);
    try {
      if (neu) localStorage.setItem(RATING_AUS, '1');
      else localStorage.removeItem(RATING_AUS);
    } catch {
      // ohne Speicher gilt es nur bis zum Neuladen
    }
  }
  const [, setTakt] = useState(0);
  // KO-Abgleich fuer den Echtzeit-Kanal; wird bei jedem Zeichnen neu gesetzt
  const abgleichRef = useRef<(liste: TPartie[]) => Promise<void>>(async () => {});
  // Aufgaben: offene Spiele Aufgegebener kampflos werten (wird beim Zeichnen gesetzt)
  const aufgabeRef = useRef<(liste: TPartie[]) => Promise<void>>(async () => {});
  const aufgabeArbeitet = useRef(false);

  // Zeitprognose haengt an der Uhr, nicht nur an Eingaben
  useEffect(() => {
    const uhr = window.setInterval(() => setTakt((x) => x + 1), 60000);
    return () => window.clearInterval(uhr);
  }, []);

  const laden = useCallback(async () => {
    if (!verein) return;
    const [t, tn, p, pe, ti, an] = await Promise.all([
      supabase.from('turniere').select('*').eq('id', turnierId).maybeSingle(),
      supabase.from('turnier_teilnehmer').select('*').eq('turnier_id', turnierId),
      supabase.from('partien').select('*').eq('turnier_id', turnierId).order('runde').order('paarung'),
      supabase.from('personen').select('*').eq('verein_id', verein.id),
      supabase.from('tische').select('id, nummer, aktiv').eq('verein_id', verein.id),
      supabase.from('turnier_anmeldungen').select('*').eq('turnier_id', turnierId)
    ]);
    if (t.error) setFehler(t.error.message);
    setTurnier(t.data ?? null);
    setNichtGefunden(!t.error && !t.data);
    setTeilnehmer(tn.data ?? []);
    setAnmeldungen(an.data ?? []);
    setPartien((p.data ?? []).filter(mitSpielern));
    setPersonen(pe.data ?? []);
    setTische(new Map((ti.data ?? []).map((x) => [x.id, x.nummer])));
    setAktiveTische((ti.data ?? []).filter((x) => x.aktiv).length);
    setAktiveTische((ti.data ?? []).filter((x) => x.aktiv).length);

    // Aktuelle Ratings fuer die Anzeige vor der Auslosung (Disziplin, sonst gesamt)
    if (t.data) {
      const { data: stand } = await supabase
        .from('rating_stand')
        .select('stichtag, disziplin, person_id, wert, quelle')
        .eq('verein_id', verein.id)
        .in('disziplin', [t.data.disziplin, 'gesamt'])
        .order('stichtag', { ascending: false })
        .limit(2000);
      const neueste = new Map<string, string>();
      (stand ?? []).forEach((z) => {
        if (!neueste.has(z.disziplin)) neueste.set(z.disziplin, z.stichtag);
      });
      const karte = new Map<string, { wert: number; quelle: RatingQuelle }>();
      for (const art of ['gesamt', t.data.disziplin]) {
        (stand ?? [])
          .filter((z) => z.disziplin === art && z.stichtag === neueste.get(art))
          .forEach((z) => karte.set(z.person_id, { wert: z.wert, quelle: z.quelle }));
      }
      setRatings(karte);
    }
  }, [verein, turnierId]);

  useEffect(() => {
    void laden();
  }, [laden]);

  // Ergebnisse und Tischwahl von den Tablets sofort uebernehmen
  useEffect(() => {
    let zeitgeber: number | null = null;
    const partienNeu = async () => {
      const { data } = await supabase.from('partien').select('*').eq('turnier_id', turnierId).order('runde').order('paarung');
      if (data) {
        // Den KO-Abgleich erledigt der Effekt unten, sobald die Partien da sind
        setPartien(data.filter(mitSpielern));
      }
    };
    const kanal = supabase
      .channel(`turnier-leitung-${turnierId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'partien', filter: `turnier_id=eq.${turnierId}` }, () => {
        if (zeitgeber !== null) window.clearTimeout(zeitgeber);
        zeitgeber = window.setTimeout(() => void partienNeu(), 300);
      })
      .subscribe();
    return () => {
      if (zeitgeber !== null) window.clearTimeout(zeitgeber);
      void supabase.removeChannel(kanal);
    };
  }, [turnierId]);

  // KO- und Doppel-KO-Baum mit den Partien abgleichen, sobald sie sich
  // aendern - auch beim Oeffnen der Seite. So kommen Folgespiele nach, deren
  // Ergebnisse eingingen, waehrend kein Geraet der Turnierleitung offen war.
  // Kommen waehrenddessen neue Partien an, laeuft er danach noch einmal.
  const abgleichLaeuft = useRef(false);
  const abgleichNochmal = useRef(false);
  useEffect(() => {
    if (turnier?.status !== 'laeuft') return;
    if (abgleichLaeuft.current) {
      abgleichNochmal.current = true;
      return;
    }
    abgleichLaeuft.current = true;
    void abgleichRef.current(partien).finally(() => {
      abgleichLaeuft.current = false;
      if (abgleichNochmal.current) {
        abgleichNochmal.current = false;
        setPartien((liste) => [...liste]);
      }
    });
  }, [partien, turnier?.status]);

  // Laufender Stand am Tisch neben dem (noch leeren) Ergebnis
  const laufendeStaende = useLaufendeStaende(verein?.id);
  const laufendText = (p: TPartie) => {
    const t = laufendeStaende.get(p.id);
    if (!t || p.status === 'beendet') return null;
    const stand = laufenderStand(t.zustand, t.aktualisiert, anzeige(p.spieler_a), anzeige(p.spieler_b));
    return stand ? laufenderStandText(stand, tische.get(t.tischId) ?? null) : null;
  };

  const person = useCallback((id: string) => personen.find((p) => p.id === id), [personen]);
  const anzeige = useCallback(
    (id: string) => {
      const p = person(id);
      return p ? p.anzeigename || `${p.vorname} ${p.nachname}`.trim() : '?';
    },
    [person]
  );

  const einstellungen = (turnier?.einstellungen ?? {}) as TurnierEinstellungen;
  // Erstes Spiel begonnen (am Tablet oder hier): Fernseher einmal von der
  // Auslosung auf die Live-Tische umschalten. Wer danach wieder die Auslosung
  // waehlt, behaelt sie.
  const tvAufLive =
    darfLeiten &&
    turnier?.status === 'laeuft' &&
    einstellungen.tvAnsicht === 'auslosung' &&
    !einstellungen.tvLiveGewechselt &&
    partien.some((p) => p.status !== 'geplant' || p.tisch_id !== null);
  useEffect(() => {
    if (tvAufLive) void einstellungenSetzen({ tvAnsicht: 'live', tvLiveGewechselt: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur beim Wechsel auf "noetig"
  }, [tvAufLive]);
  // Disziplin wird erst am Spieltag festgelegt (Serie ohne feste Disziplin)
  const disziplinOffen = Boolean(einstellungen.disziplinOffen);
  // Modus wird am Turniertag nach der Teilnehmerzahl festgelegt
  const modusOffen = Boolean(einstellungen.modusOffen);
  const { turnierarten } = vereinsEinstellungen(verein?.einstellungen);
  const artenTipp = artenTooltip(vereinsEinstellungen(verein?.einstellungen));
  const raceTo = einstellungen.raceTo ?? 5;
  // Das Handicap haengt am Rating: ohne Vereins-Rating gibt es keine Vorgabe
  const vaGespeichert = einstellungen.vorgabe ?? { aktiv: false, staerke: 75, obergrenze: 0 };
  const va = mitRating ? vaGespeichert : { ...vaGespeichert, aktiv: false };

  // Startnummern-Reihenfolge (Position 0 = Startnummer 1)
  const aufstellung = useMemo(
    () => [...teilnehmer].filter((t) => t.startnummer !== null).sort((a, b) => (a.startnummer ?? 0) - (b.startnummer ?? 0)),
    [teilnehmer]
  );
  const posVon = useMemo(() => new Map(aufstellung.map((t, i) => [t.person_id, i])), [aufstellung]);

  const zwei = turnier?.modus === 'zwei-gruppen';
  const mitKo = turnier?.modus === 'gruppen-ko';
  const dko = turnier?.modus === 'doppel-ko';
  const mehrgruppig = zwei || mitKo;
  const race2 = einstellungen.racePhase2 ?? raceTo;
  const race3 = einstellungen.racePhase3 ?? raceTo;
  const beendetBei = (p: TPartie) => spielBeendet(p.ergebnis_a, p.ergebnis_b, p.race_to ?? raceTo);

  // Gruppen mit KO: vor der Auslosung nach der Teilnehmerzahl, danach fest
  const gruppenzahl = mitKo ? einstellungen.gruppenzahl ?? standardGruppenzahl(teilnehmer.length) : 2;
  const gruppenNamen = useMemo(
    () => (zwei ? ['A', 'B'] : mitKo ? KO_GRUPPEN.slice(0, gruppenzahl) : []),
    [zwei, mitKo, gruppenzahl]
  );
  const weiter = mitKo ? weiterPassend(teilnehmer.length, gruppenzahl, einstellungen.weiter) : null;
  const paarung = gruppenzahl === 2 && (weiter ?? 0) * gruppenzahl === 8 ? einstellungen.paarung ?? 1 : 1;
  const koFest = einstellungen.ko ?? null;
  const rk = einstellungen.raceKo;
  const raceFuer = useCallback(
    (runde: KoRunde) =>
      (runde === 'R16' ? rk?.R16 : runde === 'QF' ? rk?.QF : runde === 'FIN' ? rk?.FIN : rk?.SF) ?? raceTo,
    [rk?.R16, rk?.QF, rk?.SF, rk?.FIN, raceTo]
  );

  // Gruppenspiele (Einzelgruppe: alle), Platzierungsduelle, KO und Phase 3 getrennt
  const gruppenPartien = useMemo(() => partien.filter(istGruppenspiel), [partien]);
  const nachPaarung = (a: TPartie, b: TPartie) => (a.paarung ?? 0) - (b.paarung ?? 0);
  const duelle = useMemo(() => partien.filter((p) => p.phase === 'phase2').sort(nachPaarung), [partien]);
  const koPartien = useMemo(() => partien.filter((p) => p.phase === 'ko'), [partien]);
  const p3Partien = useMemo(() => partien.filter((p) => p.phase === 'phase3').sort(nachPaarung), [partien]);
  // Race der Duelle mit den im Lauf geaenderten: "Race to 3, Duell 1–2: 5"
  const duelleRace = [`Race to ${race2}`, raceAusnahmen(duelle, race2)].filter(Boolean).join(', ');

  // Gruppenmitglieder als Positionen der Startliste; die Startnummern sind je
  // Gruppe fortlaufend vergeben, die Reihenfolge ist damit die der Auslosung.
  const gruppen = useMemo(() => {
    const karte: Record<string, number[]> = Object.fromEntries(gruppenNamen.map((g) => [g, [] as number[]]));
    aufstellung.forEach((t, i) => {
      if (t.gruppe && karte[t.gruppe]) karte[t.gruppe].push(i);
    });
    return karte;
  }, [aufstellung, gruppenNamen]);

  const eingabe: RanglistenPartie[] = useMemo(
    () =>
      gruppenPartien
        .filter((p) => posVon.has(p.spieler_a) && posVon.has(p.spieler_b))
        .map((p) => ({
          a: posVon.get(p.spieler_a) as number,
          b: posVon.get(p.spieler_b) as number,
          standA: p.ergebnis_a,
          standB: p.ergebnis_b,
          vorgabeA: p.vorgabe_a,
          vorgabeB: p.vorgabe_b
        })),
    [gruppenPartien, posVon]
  );

  // Bilanz ueber das ganze Turnier fuer die Endtabellen (Zwei Gruppen, KO)
  const bilanz = useMemo(() => turnierBilanz(partien), [partien]);
  const bilanzVon = (id: string | null) => (id && bilanz.get(id)) || LEERE_BILANZ;

  // Gewonnene Saetze vor dem direkten Vergleich (BLVN-STO Pool 3.4), ab SAETZE_AB
  const saetzeZaehlen = mitGewonnenenSaetzen(turnier?.datum);
  const tabelle = useMemo(
    () => rangliste(aufstellung.length, eingabe, einstellungen.handReihenfolge ?? {}, saetzeZaehlen),
    [eingabe, aufstellung.length, einstellungen.handReihenfolge, saetzeZaehlen]
  );
  const gruppenTabellen = useMemo(
    () =>
      Object.fromEntries(
        gruppenNamen.map((g) => [g, gruppenRangliste(gruppen[g] ?? [], eingabe, einstellungen.handReihenfolge ?? {}, saetzeZaehlen)])
      ),
    [gruppenNamen, gruppen, eingabe, einstellungen.handReihenfolge, saetzeZaehlen]
  );

  const offeneSpiele = partien.filter((p) => !beendetBei(p)).length;
  const offenInGruppe = (g: string) => gruppenPartien.filter((p) => p.gruppe === g && !beendetBei(p)).length;
  const offeneGruppenspiele = gruppenPartien.filter((p) => !beendetBei(p)).length;
  const begonnen = (p: TPartie) => angefangen(p.ergebnis_a, p.ergebnis_b, p.vorgabe_a, p.vorgabe_b);
  const irgendeinErgebnis = partien.some(begonnen);
  // Steht in der Folgephase ein Ergebnis, sind die Gruppenspiele gesperrt (v64)
  const gruppenGesperrt = partien.some((p) => !istGruppenspiel(p) && begonnen(p));

  // ---------- Gruppen mit KO ----------

  const personVon = useCallback((pos: number) => aufstellung[pos]?.person_id ?? '', [aufstellung]);
  const gruppenListen = useMemo(
    () => gruppenNamen.map((g) => (gruppen[g] ?? []).map(personVon)),
    [gruppenNamen, gruppen, personVon]
  );
  const ordnung = useCallback((id: string) => posVon.get(id) ?? 999, [posVon]);

  // Stand eines KO-Spiels: nur wenn die Partie zu den Spielern im Baum passt
  const koStaende = useCallback(
    (liste: TPartie[]) => (id: string, p1: string, p2: string) => {
      const x = liste.find((p) => p.phase === 'ko' && p.gruppe === id && p.spieler_a === p1 && p.spieler_b === p2);
      return x ? { s1: x.ergebnis_a ?? x.vorgabe_a, s2: x.ergebnis_b ?? x.vorgabe_b, race: x.race_to } : { s1: null, s2: null };
    },
    []
  );
  const baum = useMemo(
    () => (koFest ? koAufloesen(koFest, koStaende(koPartien), raceFuer) : null),
    [koFest, koStaende, koPartien, raceFuer]
  );

  // Gruppenleistung fuer KO-Verlierer und Nichtqualifizierte; der Gruppenplatz
  // stammt aus der beim KO-Start fixierten Reihenfolge (v74 collectGroupPerformance)
  const leistung = useMemo(() => {
    const karte = new Map<string, Leistung>();
    gruppenNamen.forEach((g) => {
      const zeilen = gruppenTabellen[g]?.zeilen ?? [];
      const fest = koFest?.reihung[g] ?? zeilen.map((z) => personVon(z.pos));
      zeilen.forEach((z) => {
        const id = personVon(z.pos);
        const platz = fest.indexOf(id);
        karte.set(id, { gruppe: g, platz: platz >= 0 ? platz + 1 : 99, punkte: z.punkte, diff: z.diff, gewonnen: z.gewonnen });
      });
    });
    return karte;
  }, [gruppenNamen, gruppenTabellen, koFest, personVon]);

  const endtabelleMitKo = useMemo(() => {
    if (!koFest || !baum) return [];
    const p3 = einstellungen.phase3;
    return endtabelleKo(
      koFest,
      baum,
      leistung,
      gruppenListen,
      ordnung,
      p3
        ? {
            reihung: p3.reihung,
            abPlatz: p3.abPlatz,
            race: race3,
            staende: phase3Paare(p3.reihung).paare.map((_, i) => {
              const d = p3Partien.find((x) => x.paarung === i + 1);
              return { s1: d ? d.ergebnis_a ?? d.vorgabe_a : null, s2: d ? d.ergebnis_b ?? d.vorgabe_b : null, race: d?.race_to ?? null };
            })
          }
        : null
    );
  }, [koFest, baum, leistung, gruppenListen, ordnung, einstellungen.phase3, p3Partien, race3]);

  // Ein KO-Ergebnis ist gesperrt, sobald im Folgespiel gespielt wird (v74)
  const koGesperrt = (p: TPartie) =>
    p.phase === 'ko' &&
    koFest !== null &&
    folgespiele(koFest.gruppenzahl * koFest.weiter, p.gruppe ?? '').some((id) => {
      const f = koPartien.find((x) => x.gruppe === id);
      return f !== undefined && (begonnen(f) || f.tisch_id !== null);
    });

  // ---------- Doppel-KO (src/doppelko.ts) ----------

  const dkoFest = dko ? einstellungen.dko ?? null : null;
  const rd = einstellungen.raceDko;
  const raceDkoFuer = useCallback(
    (art: DkoArt) => (art === 'G' ? rd?.G : art === 'V' ? rd?.V : art === 'VF' ? rd?.VF : art === 'FIN' ? rd?.FIN : rd?.HF) ?? raceTo,
    [rd?.G, rd?.V, rd?.VF, rd?.HF, rd?.FIN, raceTo]
  );
  const dkoPartien = useMemo(() => partien.filter((p) => p.phase === 'dko'), [partien]);
  // Stand eines Spiels: nur wenn die Partie zu den Spielern im Baum passt
  const dkoStaende = useCallback(
    (liste: TPartie[]) => (id: string, a: string, b: string) => {
      const x = liste.find((p) => p.phase === 'dko' && p.gruppe === id && p.spieler_a === a && p.spieler_b === b);
      return x ? { s1: x.ergebnis_a ?? x.vorgabe_a, s2: x.ergebnis_b ?? x.vorgabe_b, race: x.race_to } : { s1: null, s2: null };
    },
    []
  );
  const dkoBaum = useMemo(
    () =>
      dkoFest
        ? dkoAufloesen(dkoFest.setzliste.length, dkoStartplaetze(dkoFest.setzliste), dkoStaende(dkoPartien), raceDkoFuer)
        : null,
    [dkoFest, dkoStaende, dkoPartien, raceDkoFuer]
  );
  const dkoTabelle = useMemo(
    () =>
      dkoBaum && dkoFest
        ? dkoEndtabelle(
            dkoBaum,
            (id) => bilanz.get(id) ?? LEERE_BILANZ,
            (id) => dkoFest.setzliste.indexOf(id)
          )
        : [],
    [dkoBaum, dkoFest, bilanz]
  );
  // Ein Ergebnis ist gesperrt, sobald im Folgespiel gespielt wird
  const dkoGesperrt = (p: TPartie) =>
    p.phase === 'dko' &&
    dkoFest !== null &&
    dkoSpiele(dkoFest.setzliste.length)
      .filter((s) => s.quelle.some((q) => 'spiel' in q && q.spiel === p.gruppe))
      .some((s) => {
        const f = dkoPartien.find((x) => x.gruppe === s.id);
        return f !== undefined && (begonnen(f) || f.tisch_id !== null);
      });

  // Aufgaben: Liegt ein offenes Spiel eines Aufgegebenen vor (auch ein gerade
  // angelegtes KO-Spiel), wertet es das Notebook der Turnierleitung kampflos
  const aufgaben = useMemo(() => einstellungen.aufgaben ?? [], [einstellungen.aufgaben]);
  useEffect(() => {
    if (turnier?.status !== 'laeuft' || aufgaben.length === 0 || aufgabeArbeitet.current) return;
    const weg = new Set(aufgaben.map((a) => a.person));
    if (!partien.some((p) => unberuehrt(p) && (weg.has(p.spieler_a) || weg.has(p.spieler_b)))) return;
    aufgabeArbeitet.current = true;
    void aufgabeRef.current(partien).finally(() => {
      aufgabeArbeitet.current = false;
    });
  }, [partien, aufgaben, turnier?.status]);

  // Zwei Gruppen: Endtabelle aus den Duellen; ein unberuehrtes Duell steht
  // auf der Vorgabe (wie in v64 vorbelegt)
  const endtabelle = useMemo(() => {
    const p2 = einstellungen.phase2;
    if (!zwei || !p2) return [];
    return endtabelleZweiGruppen(
      p2.A,
      p2.B,
      p2.A.slice(0, Math.min(p2.A.length, p2.B.length)).map((_, i) => {
        const d = duelle.find((x) => x.paarung === i + 1);
        return { standA: d ? d.ergebnis_a ?? d.vorgabe_a : null, standB: d ? d.ergebnis_b ?? d.vorgabe_b : null, raceTo: d?.race_to ?? null };
      }),
      race2
    );
  }, [zwei, einstellungen.phase2, duelle, race2]);

  // Abschnitte des Spielplans: Runden, bei Gruppen je Gruppe, dazu Phase 2,
  // die KO-Runden und Phase 3
  const abschnitte = useMemo(() => {
    const karte = new Map<string, { schluessel: string; zeile: string; titel: string; ordnung: string; runde: number; partien: TPartie[] }>();
    partien.forEach((p) => {
      const r = p.runde ?? 0;
      const [schluessel, zeile, titel, ordnung] =
        p.phase === 'phase2'
          ? ['P2', 'P2', 'Platzierungsduelle', 'Z']
          : p.phase === 'phase3'
            ? ['P3', 'P3', 'Platzierungsspiele', 'Z3']
            : p.phase === 'ko'
              ? [`K${r}`, 'KO', KO_ABSCHNITT[(p.gruppe ?? '').replace(/\d+$/, '')] ?? 'KO', `Y${r}`]
              : p.phase === 'dko'
                ? dkoZeile(p.gruppe ?? '')
              : p.gruppe
            ? [`${p.gruppe}-${r}`, p.gruppe, `Runde ${r}`, `${p.gruppe}${String(r).padStart(3, '0')}`]
            : [`r${r}`, '', `Runde ${r}`, String(r).padStart(3, '0')];
      const a = karte.get(schluessel) ?? { schluessel, zeile, titel, ordnung, runde: r, partien: [] };
      a.partien.push(p);
      karte.set(schluessel, a);
    });
    return [...karte.values()].sort((a, b) => a.ordnung.localeCompare(b.ordnung));
  }, [partien]);

  // Reihenfolge in der Spielplan-Liste: Gruppenrunden nach der Einstellung
  // reihenfolge (abwechselnd A 1, B 1, A 2 ..., gleich verteilt oder laufend;
  // src/reihenfolge.ts, dieselbe an Tablets und TV), danach Duelle, KO-Runde
  // und Platzierungsspiele
  const reihenfolge: Reihenfolge = einstellungen.reihenfolge ?? 'abwechselnd';
  // Eine Runde steht dort, wo ihr erstes offenes Spiel steht (fertige vorne);
  // bei "laufend" kommt so die Runde mit der festen Spitze nach oben.
  const listenAbschnitte = useMemo(() => {
    const folge = spielFolge(partien, reihenfolge);
    const offen = (p: TPartie) => p.status !== 'beendet' && p.status !== 'abgebrochen' && !p.tisch_id;
    const platz = (a: { partien: TPartie[] }) => {
      const liste = a.partien.some(offen) ? a.partien.filter(offen) : a.partien;
      return Math.min(...liste.map((p) => folge.get(p.id) ?? 0));
    };
    const rang = (a: { zeile: string; ordnung: string; runde: number; partien: TPartie[] }) =>
      istGruppenzeile(a.zeile) || a.zeile === '' ? `0${String(platz(a)).padStart(4, '0')}` : `1${a.ordnung}`;
    return [...abschnitte].sort((a, b) => rang(a).localeCompare(rang(b)));
  }, [abschnitte, partien, reihenfolge]);

  // Spielplan als Liste mit eigenem Scrollbalken; die Rundenknoepfe springen.
  // Beim Oeffnen steht die Liste bei der ersten Runde mit offenen Spielen.
  const listeRef = useRef<HTMLDivElement>(null);
  const abschnittRefs = useRef(new Map<string, HTMLDivElement>());
  const [sichtbar, setSichtbar] = useState<string | null>(null); // Runde oben in der Liste
  const [sprung, setSprung] = useState(0);
  const sprungZiel = useRef<string | null>(null); // gewaehlter, noch nicht ausgefuehrter Sprung
  const ersterSprung = useRef(false);
  const listeScrollt = () => Boolean(listeRef.current && getComputedStyle(listeRef.current).overflowY === 'auto');
  // Liefert true, wenn die Runde gefunden wurde. Die ganze Seite wird nur auf
  // ausdruecklichen Wunsch gescrollt (schmales Fenster ohne eigenen Balken).
  function zumAbschnitt(schluessel: string, seiteErlaubt: boolean): boolean {
    const el = abschnittRefs.current.get(schluessel);
    const box = listeRef.current;
    if (!el || !box) return false;
    if (listeScrollt()) box.scrollTo({ top: el.offsetTop, behavior: ersterSprung.current ? 'smooth' : 'auto' });
    else if (seiteErlaubt) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setSichtbar(schluessel);
    return true;
  }
  function springen(schluessel: string) {
    sprungZiel.current = schluessel;
    setSprung((n) => n + 1);
  }
  // Nach neuer Auslosung oder zurueckgesetzter Phase: wieder zur ersten offenen Runde
  function sprungNeu() {
    sprungZiel.current = null;
    ersterSprung.current = false;
    setSprung((n) => n + 1);
  }
  useEffect(() => {
    const erste = abschnitte.find((a) => a.partien.some((p) => p.status !== 'beendet')) ?? abschnitte[0];
    const ziel = sprungZiel.current ?? (ersterSprung.current ? null : erste?.schluessel ?? null);
    if (!ziel) return;
    if (zumAbschnitt(ziel, sprungZiel.current !== null)) {
      sprungZiel.current = null;
      ersterSprung.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur bei neuem Plan oder Sprung
  }, [abschnitte, sprung]);
  // Welche Runde steht oben? (fuer den hervorgehobenen Rundenknopf)
  function beimScrollen() {
    const box = listeRef.current;
    if (!box || box.scrollTop + box.clientHeight >= box.scrollHeight - 2) return; // am Ende: Wahl behalten
    let oben: string | null = null;
    for (const a of listenAbschnitte) {
      const el = abschnittRefs.current.get(a.schluessel);
      if (el && el.offsetTop <= box.scrollTop + 8) oben = a.schluessel;
    }
    if (oben) setSichtbar(oben);
  }

  if (!verein) return null;
  if (!turnier) {
    return (
      <div className="einspaltig">
        {nichtGefunden ? (
          <section className="block">
            <button type="button" className="zurueck" onClick={zurueck}>
              ← {zurueckText}
            </button>
            <p className="hinweis">Dieses Turnier gibt es nicht mehr.</p>
          </section>
        ) : (
          <p className="hinweis">{fehler ?? 'Lädt.'}</p>
        )}
      </div>
    );
  }

  const bearbeitbar = darfLeiten && turnier.status !== 'beendet' && turnier.quelle !== 'import';
  const ratingVon = (id: string) => {
    if (person(id)?.status === 'gast') return { wert: 500, quelle: 'gast' as RatingQuelle };
    return ratings.get(id) ?? { wert: 500, quelle: 'vereinsschnitt' as RatingQuelle };
  };
  const grenzen: [number, number] = dko ? [DKO_MIN, DKO_MAX] : zwei ? [ZWEI_GRUPPEN_MIN, ZWEI_GRUPPEN_MAX] : [KO_MIN, KO_MAX];
  const offeneStichkaempfe = () =>
    gruppenNamen.flatMap((g) => gruppenTabellen[g].gleichstaende.filter((x) => !x.entschieden)).length;
  // Setzungen vor der Auslosung: Teilnehmer -> Gruppe
  const gesetztKarte = () =>
    Object.fromEntries(teilnehmer.filter((t) => t.gesetzt && t.gruppe).map((t) => [t.person_id, t.gruppe as string]));

  // ---------- Teilnehmer ----------

  async function teilnehmerHinzu(personId: string) {
    if (!turnier) return;
    const { error } = await supabase
      .from('turnier_teilnehmer')
      .insert({ turnier_id: turnier.id, person_id: personId, verein_id: turnier.verein_id });
    if (error) setFehler(error.message);
    setSuche('');
    await laden();
  }

  // Angemeldete Mitglieder als Teilnehmer uebernehmen
  async function anmeldungenUebernehmen(ids: string[]) {
    if (!turnier || ids.length === 0) return;
    setFehler(null);
    const { error } = await supabase
      .from('turnier_teilnehmer')
      .upsert(
        ids.map((id) => ({ turnier_id: turnier.id, person_id: id, verein_id: turnier.verein_id })),
        { onConflict: 'turnier_id,person_id', ignoreDuplicates: true }
      );
    if (error) return setFehler(error.message);
    setMeldung(ids.length === 1 ? `${anzeige(ids[0])} ist jetzt Teilnehmer.` : `${ids.length} Angemeldete sind jetzt Teilnehmer.`);
    await laden();
  }

  async function teilnehmerWeg(personId: string) {
    if (!turnier) return;
    const { error } = await supabase
      .from('turnier_teilnehmer')
      .delete()
      .eq('turnier_id', turnier.id)
      .eq('person_id', personId);
    if (error) setFehler(error.message);
    await laden();
  }

  // Zwei Gruppen: Spieler vor der Auslosung fest in eine Gruppe setzen
  async function setzen(personId: string, gruppe: string) {
    if (!turnier) return;
    const { error } = await supabase
      .from('turnier_teilnehmer')
      .update({ gruppe: gruppe || null, gesetzt: Boolean(gruppe) })
      .eq('turnier_id', turnier.id)
      .eq('person_id', personId);
    if (error) setFehler(error.message);
    await laden();
  }

  async function gastAnlegen() {
    const id = await gastErzeugen(gastName);
    if (!id) return;
    setGastName('');
    await teilnehmerHinzu(id);
  }

  async function gastErzeugen(name: string): Promise<string | null> {
    if (!turnier) return null;
    const text = name.trim().replace(/\s+/g, ' ');
    if (text.length < 2) {
      setFehler('Bitte den Namen des Gastes eingeben.');
      return null;
    }
    const teile = text.split(' ');
    const nachname = teile.length > 1 ? (teile.pop() as string) : '';
    const { data, error } = await supabase
      .from('personen')
      .insert({ verein_id: turnier.verein_id, vorname: teile.join(' '), nachname, anzeigename: text, status: 'gast', gast_weg: 'turnier' })
      .select('id')
      .single();
    if (error || !data) {
      setFehler(
        error?.message.includes('row-level security')
          ? 'Gäste anlegen dürfen nur Vereins-Admin, Sportwart und Turnierleiter.'
          : error?.message ?? 'Gast nicht angelegt.'
      );
      return null;
    }
    return data.id;
  }

  // Anwesende ankreuzen: Angehakte kommen dazu, wer den Haken verloren hat,
  // wird entfernt. Eine Selbstanmeldung bleibt in der Anmeldeliste stehen.
  async function anwesendeUebernehmen(ids: Set<string>) {
    if (!turnier) return;
    const vorher = new Set(teilnehmer.map((t) => t.person_id));
    const neu = [...ids].filter((id) => !vorher.has(id));
    const weg = [...vorher].filter((id) => !ids.has(id));
    setFehler(null);
    setArbeitet(true);
    try {
      if (neu.length > 0) {
        const { error } = await supabase
          .from('turnier_teilnehmer')
          .upsert(
            neu.map((id) => ({ turnier_id: turnier.id, person_id: id, verein_id: turnier.verein_id })),
            { onConflict: 'turnier_id,person_id', ignoreDuplicates: true }
          );
        if (error) return setFehler(error.message);
      }
      if (weg.length > 0) {
        const { error } = await supabase
          .from('turnier_teilnehmer')
          .delete()
          .eq('turnier_id', turnier.id)
          .in('person_id', weg);
        if (error) return setFehler(error.message);
      }
      setAnkreuzen(null);
      setMeldung(
        neu.length === 0 && weg.length === 0
          ? 'Teilnehmerliste unverändert.'
          : `Teilnehmerliste übernommen: ${neu.length} dazu, ${weg.length} entfernt.`
      );
    } finally {
      setArbeitet(false);
      await laden();
    }
  }

  // Neuer Gast im Dialog: anlegen und gleich anhaken
  async function ankreuzGastAnlegen() {
    if (!ankreuzen) return;
    const id = await gastErzeugen(ankreuzen.gast);
    if (!id) return;
    await laden();
    setAnkreuzen((a) => a && { ...a, gast: '', ids: new Set(a.ids).add(id) });
  }

  // ---------- Disziplin am Spieltag festlegen ----------

  // Serie ohne feste Disziplin: das Turnier wurde mit "noch offen" angelegt.
  async function disziplinFestlegen() {
    if (!turnier || !festDisziplin) return;
    const { disziplinOffen: _o, ...rest } = einstellungen;
    const { error } = await supabase
      .from('turniere')
      .update({ disziplin: festDisziplin, einstellungen: rest })
      .eq('id', turnier.id);
    if (error) return setFehler(error.message);
    setMeldung(`Disziplin festgelegt: ${DISZIPLIN_TEXT[festDisziplin]}.`);
    setFestDisziplin('');
    await laden();
  }

  // ---------- Modus am Turniertag festlegen ----------

  async function modusFestlegen(neu: WaehlbarerModus) {
    if (!turnier) return;
    const { modusOffen: _o, ...rest } = einstellungen;
    const { error } = await supabase.from('turniere').update({ modus: neu, einstellungen: rest }).eq('id', turnier.id);
    if (error) return setFehler(error.message);
    setMeldung(`Modus festgelegt: ${MODUS_TEXT[neu]}.`);
    setModusWahl(null);
    await laden();
  }

  // ---------- Auslosung ----------

  async function auslosenUndStarten() {
    if (!turnier) return;
    if (disziplinOffen) return setFehler('Erst die Disziplin festlegen, dann auslosen.');
    if (modusOffen) return setFehler('Erst den Modus festlegen, dann auslosen.');
    const imWeg = await andererLaufender(supabase, turnier);
    if (imWeg) return setFehler(laeuftSchonText(imWeg));
    if (dko) {
      const [min, max] = grenzen;
      if (teilnehmer.length < min || teilnehmer.length > max) return setFehler(`Doppel-KO: ${min} bis ${max} Teilnehmer.`);
      const n = teilnehmer.length;
      const frei = dkoGroesse(n) - n;
      const frage = `${n} Teilnehmer für den Doppel-KO auslosen und das Turnier starten?\nBaum für ${dkoGroesse(n)}${frei > 0 ? `, ${frei} Freilose` : ''}; die letzten ${dkoEndrunde(n)} spielen im einfachen KO.`;
      if (!(await fragen(frage, 'Auslosen'))) return;
      return dkoStarten();
    }
    if (mehrgruppig) {
      const [min, max] = grenzen;
      if (teilnehmer.length < min || teilnehmer.length > max) {
        return setFehler(`${MODUS_TEXT[turnier.modus]}: ${min} bis ${max} Teilnehmer.`);
      }
      if (mitKo && weiter === null) return setFehler('Für diese Teilnehmer- und Gruppenzahl gibt es kein passendes KO-Feld.');
      const zuviel = zuVieleGesetzt(teilnehmer.length, gesetztKarte(), gruppenNamen);
      if (zuviel.length > 0) return setFehler(`In Gruppe ${zuviel.join(', ')} sind zu viele Spieler fest gesetzt.`);
    } else if (teilnehmer.length < 3) {
      return setFehler('Für ein Turnier braucht es mindestens drei Teilnehmer.');
    }
    const frage = mehrgruppig
      ? `${teilnehmer.length} Teilnehmer auf ${gruppenNamen.length} Gruppen auslosen und das Turnier starten?`
      : `${teilnehmer.length} Teilnehmer auslosen und das Turnier starten?`;
    if (!(await fragen(frage, 'Auslosen'))) return;
    setArbeitet(true);
    setFehler(null);

    // Einzelgruppe: eine Gruppe in ausgeloster Reihenfolge. Mehrere Gruppen:
    // Gesetzte in ihre Gruppe, die uebrigen ausgelost (v64, v74). Die
    // Startnummern laufen je Gruppe fortlaufend, A zuerst.
    const verteilung: Record<string, string[]> = mehrgruppig
      ? verteilen(
          [...teilnehmer].sort((a, b) => anzeige(a.person_id).localeCompare(anzeige(b.person_id), 'de')).map((t) => t.person_id),
          gesetztKarte(),
          gruppenNamen
        )
      : { '': auslosen(teilnehmer.map((t) => t.person_id)) };
    const gerechnet = Object.entries(verteilung).flatMap(([gruppe, ids]) =>
      ids.map((id) => ({ id, gruppe: gruppe || null, ...ratingVon(id) }))
    );

    // Teilnehmer: Startnummer, Gruppe und eingefrorenes Rating
    for (const [i, g] of gerechnet.entries()) {
      const { error } = await supabase
        .from('turnier_teilnehmer')
        .update({ startnummer: i + 1, gruppe: g.gruppe, rating_eingefroren: g.wert, rating_quelle: g.quelle })
        .eq('turnier_id', turnier.id)
        .eq('person_id', g.id);
      if (error) {
        setArbeitet(false);
        return setFehler(error.message);
      }
    }

    // Spielplan je Gruppe nach dem Berger-Kreis, Vorgabe im Startstand
    const zeilen = Object.entries(verteilung).flatMap(([gruppe, ids]) =>
      bergerRunden(ids.length).flatMap((paare, r) =>
        paare
          .map(([a, b], g) => ({ a, b, g }))
          .filter(({ b }) => b !== -1)
          .map(({ a, b, g }) => {
            const [vA, vB] = vorgabePaar(ratingVon(ids[a]).wert, ratingVon(ids[b]).wert, raceTo);
            return {
              verein_id: turnier.verein_id,
              turnier_id: turnier.id,
              disziplin: turnier.disziplin,
              datum: turnier.datum,
              phase: 'gruppe',
              gruppe: gruppe || null,
              runde: r + 1,
              paarung: g + 1,
              spieler_a: ids[a],
              spieler_b: ids[b],
              race_to: raceTo,
              vorgabe_a: vA,
              vorgabe_b: vB,
              status: 'geplant' as const
            };
          })
      )
    );
    const { error: fehlerPartien } = await supabase.from('partien').insert(zeilen);
    if (fehlerPartien) {
      setArbeitet(false);
      return setFehler(fehlerPartien.message);
    }

    const { error } = await supabase
      .from('turniere')
      .update({
        status: 'laeuft',
        eingefroren_am: new Date().toISOString(),
        teilnehmerzahl: gerechnet.length,
        einstellungen: {
          ...einstellungen,
          tvAnsicht: 'auslosung',
          tvLiveGewechselt: undefined,
          ...(mitKo ? { gruppenzahl, weiter: weiter ?? undefined, paarung } : {})
        }
      })
      .eq('id', turnier.id);
    if (error) setFehler(error.message);
    setArbeitet(false);
    sprungNeu();
    await laden();
  }

  // Doppel-KO: Gesetzte (Rang 1, 2 ...) vorn, die uebrigen ausgelost; die
  // Startnummer ist der Setzrang. Angelegt werden die Spiele, deren Spieler
  // schon feststehen, also die Gewinnerrunde 1 ohne Freilose.
  async function dkoStarten() {
    if (!turnier) return;
    setArbeitet(true);
    setFehler(null);
    const ids = teilnehmer.map((t) => t.person_id);
    const setzliste = dkoAuslosen(ids, (einstellungen.dkoGesetzt ?? []).filter((id) => ids.includes(id)));
    for (const [i, id] of setzliste.entries()) {
      const r = ratingVon(id);
      const { error } = await supabase
        .from('turnier_teilnehmer')
        .update({ startnummer: i + 1, gruppe: null, rating_eingefroren: r.wert, rating_quelle: r.quelle })
        .eq('turnier_id', turnier.id)
        .eq('person_id', id);
      if (error) {
        setArbeitet(false);
        return setFehler(error.message);
      }
    }
    const fest = { setzliste };
    const { error } = await supabase
      .from('turniere')
      .update({
        status: 'laeuft',
        eingefroren_am: new Date().toISOString(),
        teilnehmerzahl: setzliste.length,
        einstellungen: { ...einstellungen, dko: fest, tvAnsicht: 'auslosung', tvLiveGewechselt: undefined }
      })
      .eq('id', turnier.id);
    if (error) {
      setArbeitet(false);
      return setFehler(error.message);
    }
    await dkoAbgleichen([], fest, new Map(setzliste.map((id) => [id, ratingVon(id).wert])));
    setArbeitet(false);
    sprungNeu();
    await laden();
  }

  // Doppel-KO: vor der Auslosung einen Setzrang vergeben (1 = bester); ein
  // anderer Spieler auf demselben Rang verliert ihn
  async function dkoSetzen(personId: string, rang: number | null) {
    const liste = (einstellungen.dkoGesetzt ?? []).map((x) => (x === personId ? '' : x));
    if (rang !== null) {
      while (liste.length < rang) liste.push('');
      liste[rang - 1] = personId;
    }
    while (liste.length > 0 && liste[liste.length - 1] === '') liste.pop();
    await einstellungenSetzen({ dkoGesetzt: liste });
  }

  function vorgabePaar(ratingA: number, ratingB: number, race: number): [number, number] {
    if (!va.aktiv || ratingA === ratingB) return [0, 0];
    const grenze = va.obergrenze > 0 ? va.obergrenze : Infinity;
    const v = vorgabe(Math.max(ratingA, ratingB), Math.min(ratingA, ratingB), race, va.staerke, grenze);
    return ratingA > ratingB ? [0, v] : [v, 0];
  }

  // Rating eines Teilnehmers von Hand aendern (nur solange kein Ergebnis steht)
  async function ratingAendern(personId: string, text: string) {
    if (!turnier) return;
    const wert = Number(text);
    if (!Number.isInteger(wert) || wert < 100 || wert > 1000) return setFehler('Rating zwischen 100 und 1000.');
    await supabase
      .from('turnier_teilnehmer')
      .update({ rating_eingefroren: wert, rating_quelle: 'von-hand' })
      .eq('turnier_id', turnier.id)
      .eq('person_id', personId);
    const werte = new Map(teilnehmer.map((t) => [t.person_id, t.rating_eingefroren ?? 500]));
    werte.set(personId, wert);
    for (const p of partien.filter((x) => x.spieler_a === personId || x.spieler_b === personId)) {
      const [vA, vB] = vorgabePaar(werte.get(p.spieler_a) ?? 500, werte.get(p.spieler_b) ?? 500, p.race_to ?? raceTo);
      await supabase.from('partien').update({ vorgabe_a: vA, vorgabe_b: vB }).eq('id', p.id);
    }
    await laden();
  }

  // ---------- Ergebnisse ----------

  async function ergebnisSetzen(p: TPartie, a: number | null, b: number | null, merken = true) {
    const race = p.race_to ?? raceTo;
    // Eine Seite leer, die andere eingetragen: leere Seite steht auf der Vorgabe
    if (a !== null && b === null) b = p.vorgabe_b;
    if (b !== null && a === null) a = p.vorgabe_a;
    if (a !== null && b !== null) {
      if (a > hoechstwert(b, race) || b > hoechstwert(a, race)) {
        return setFehler(`Bei Race to ${race} ist dieser Stand nicht möglich.`);
      }
    }
    const leer = a === null || b === null || !angefangen(a, b, p.vorgabe_a, p.vorgabe_b);
    const fertig = spielBeendet(a, b, race);
    const neu = {
      ergebnis_a: leer ? null : a,
      ergebnis_b: leer ? null : b,
      status: (leer ? 'geplant' : fertig ? 'beendet' : 'laeuft') as Partie['status'],
      beendet: fertig ? p.beendet ?? new Date().toISOString() : null
    };
    setFehler(null);
    const { error } = await supabase.from('partien').update(neu).eq('id', p.id);
    if (error) return setFehler(error.message);
    if (merken) {
      setStapel((s) => [
        ...s.slice(-49),
        { partieId: p.id, vorher: { ergebnis_a: p.ergebnis_a, ergebnis_b: p.ergebnis_b, status: p.status, beendet: p.beendet } }
      ]);
    }
    const liste = partien.map((x) => (x.id === p.id ? { ...x, ...neu } : x));
    setPartien(liste);
    if (!leer) await turnierBegonnen();
    await koAbgleichen(liste);
    await dkoAbgleichen(liste);
  }

  // Nach "Zuruecksetzen": KO-Folgespiele abgleichen (der Sieger faellt dort
  // wieder heraus), danach frisch laden.
  async function zurueckgesetzt(p: TPartie) {
    setRuecksetzPartie(null);
    const offen = { ergebnis_a: null, ergebnis_b: null, status: 'geplant' as const, tisch_id: null, begonnen: null, beendet: null };
    const liste = partien.map((x) => (x.id === p.id ? { ...x, ...offen } : x));
    setPartien(liste);
    await koAbgleichen(liste);
    await dkoAbgleichen(liste);
    await laden();
  }

  // Erstes Ergebnis: Beginn fuer die Zeitprognose merken, TV von der
  // Auslosung auf die Live-Tische umschalten.
  async function turnierBegonnen() {
    if (!turnier) return;
    const aenderung: TurnierEinstellungen = {};
    if (!einstellungen.beginn) aenderung.beginn = new Date().toISOString();
    if (einstellungen.tvAnsicht === 'auslosung' && !einstellungen.tvLiveGewechselt) {
      aenderung.tvAnsicht = 'live';
      aenderung.tvLiveGewechselt = true;
    }
    if (Object.keys(aenderung).length > 0) await einstellungenSetzen(aenderung);
  }

  async function einstellungenSetzen(aenderung: TurnierEinstellungen) {
    if (!turnier) return;
    const neu = { ...einstellungen, ...aenderung };
    const { error } = await supabase.from('turniere').update({ einstellungen: neu }).eq('id', turnier.id);
    if (error) return setFehler(error.message);
    setTurnier({ ...turnier, einstellungen: neu });
  }

  const uhr = (ms: number) => new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });

  // Turnier-Datei fuer TurnierPilot oder einen anderen Verein (turnier-datei.ts)
  function turnierDateiErzeugen() {
    if (!turnier) return;
    const gespielt = partien.filter((p) => p.status === 'beendet' && p.ergebnis_a !== null && p.ergebnis_b !== null);
    dateiHerunterladen(
      dateiBauen(`CueDesk ${VERSION}`, [
        {
          kennung: kennungVon(turnier),
          name: turnier.name,
          datum: turnier.datum,
          disziplin: disziplinText(turnier.disziplin),
          modus: turnier.modus,
          teilnehmer: teilnehmer.map((t) => anzeige(t.person_id)),
          ranking: teilnehmer
            .filter((t) => t.endplatz !== null)
            .sort((a, b) => (a.endplatz ?? 0) - (b.endplatz ?? 0))
            .map((t) => ({ platz: t.endplatz ?? 0, name: anzeige(t.person_id) })),
          partien: gespielt.map((p) => ({
            a: anzeige(p.spieler_a),
            b: anzeige(p.spieler_b),
            satzA: p.ergebnis_a ?? 0,
            satzB: p.ergebnis_b ?? 0,
            vorgabeA: p.vorgabe_a,
            vorgabeB: p.vorgabe_b,
            // TurnierPilot braucht Race to; fehlt es, gilt der hoehere Stand
            raceTo: p.race_to ?? Math.max(p.ergebnis_a ?? 0, p.ergebnis_b ?? 0),
            phase: phaseText(p.phase, p.gruppe),
            werten: p.rating_werten,
            grund: p.rating_grund
          }))
        }
      ])
    );
  }

  function berichtErzeugen() {
    if (!turnier) return;
    const mitRating = va.aktiv;
    const ratingVonPerson = (id: string) => teilnehmer.find((t) => t.person_id === id)?.rating_eingefroren ?? null;
    const z = zeitDaten();
    const zeit = z.art === 'beendet' ? ` · Von ${uhr(z.beginn)} bis ${uhr(z.ende)}` : '';
    const datumText = new Date(`${turnier.datum}T12:00:00`).toLocaleDateString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });
    const handicap = va.aktiv ? ` · Handicap ${va.staerke} %${va.obergrenze > 0 ? `, Obergrenze ${va.obergrenze}` : ''}` : '';
    const spiel = (s: TPartie): BerichtSpiel => ({
      nameA: anzeige(s.spieler_a),
      nameB: anzeige(s.spieler_b),
      standA: s.ergebnis_a,
      standB: s.ergebnis_b,
      vorgabeA: s.vorgabe_a,
      vorgabeB: s.vorgabe_b,
      ratingA: mitRating ? ratingVonPerson(s.spieler_a) : null,
      ratingB: mitRating ? ratingVonPerson(s.spieler_b) : null,
      sieger: beendetBei(s) ? ((s.ergebnis_a ?? 0) > (s.ergebnis_b ?? 0) ? 'a' : 'b') : null,
      // Der Tisch bleibt nach dem Spiel an der Partie stehen; von Hand
      // nachgetragene Ergebnisse haben keinen Tisch und keine Spielzeit
      tisch: s.tisch_id ? tische.get(s.tisch_id) ?? null : null,
      dauer: spieldauer(s)
    });
    // KO-Startplatz ("A1") je Person, fuer die Spalte KO der Gruppentabellen
    const koStart = new Map<string, string>(
      koFest ? koFest.seeds.map((id, i) => [id, startplatzNamen(koFest.gruppenzahl, koFest.weiter)[i]]) : []
    );
    const berichtZeile = (zeile: Zeile, platz: number) => ({
      platz,
      name: tabellenname(zeile.pos),
      spiele: zeile.spiele,
      punkte: zeile.punkte,
      gewonnen: zeile.gewonnen,
      verloren: zeile.verloren,
      diff: zeile.diff,
      rating: mitRating ? aufstellung[zeile.pos]?.rating_eingefroren ?? null : null,
      ko: koStart.get(personVon(zeile.pos))
    });

    // Kreuztabelle (Ergebnis aus Sicht der Zeile); bei mehr als acht Spielern
    // wird sie zu eng und entfaellt
    const kreuzVon = (positionen: number[]): BerichtKreuz | null => {
      if (positionen.length < 3 || positionen.length > KREUZ_HOECHSTENS) return null;
      const ids = positionen.map(personVon);
      const felder = ids.map((zeile) =>
        ids.map((spalte) =>
          zeile === spalte
            ? ''
            : partien
                .filter(
                  (p) =>
                    istGruppenspiel(p) &&
                    beendetBei(p) &&
                    ((p.spieler_a === zeile && p.spieler_b === spalte) || (p.spieler_a === spalte && p.spieler_b === zeile))
                )
                .map((p) => (p.spieler_a === zeile ? `${p.ergebnis_a} : ${p.ergebnis_b}` : `${p.ergebnis_b} : ${p.ergebnis_a}`))
                .join(' / ')
        )
      );
      return { namen: positionen.map(tabellenname), felder };
    };

    // Ueberblick unter dem Kopf: Sieger (nach dem Abschliessen), Partien, Saetze
    const gespielt = partien.filter(beendetBei);
    const kampflos = gespielt.filter((p) => p.rating_grund === 'Aufgabe').length;
    const saetze = gespielt
      .filter((p) => p.rating_grund !== 'Aufgabe')
      .reduce((n, p) => n + Math.max(0, (p.ergebnis_a ?? 0) - p.vorgabe_a) + Math.max(0, (p.ergebnis_b ?? 0) - p.vorgabe_b), 0);
    const freilose = dko && dkoBaum ? Object.values(dkoBaum).filter((m) => m.freilos && !m.entfaellt).length : 0;
    const sieger = teilnehmer.filter((t) => t.endplatz === 1).map((t) => anzeige(t.person_id));
    const ueberblick =
      turnier.status === 'beendet' && sieger.length > 0
        ? `Sieger: ${sieger.join(', ')} · ${gespielt.length} Partien${kampflos ? ` (${kampflos} kampflos)` : ''}, ${saetze} Sätze` +
          (freilose ? ` · ${freilose} ${freilose === 1 ? 'Freilos' : 'Freilose'}` : '')
        : `Zwischenstand: ${gespielt.length} von ${partien.length} Partien beendet, ${saetze} Sätze`;

    // Race je Abschnitt; ist es ueberall gleich, reicht eine kurze Angabe
    const raceText = (teile: [number, string][]) =>
      teile.every(([r]) => r === teile[0][0])
        ? `Race to ${teile[0][0]} in allen Runden`
        : `Race to ${teile.map(([r, name]) => `${r} (${name})`).join(' / ')}`;
    const stichkampfVermerke = (gleichstaende: Gleichstand[]) =>
      gleichstaende.map(
        (g) =>
          `Platz ${g.start + 1}-${g.start + g.mitglieder.length}: ${
            g.entschieden ? 'Reihenfolge durch die Turnierleitung festgelegt' : 'Stichkampf offen, vorläufige Reihenfolge'
          }.`
      );

    // Aufgaben mit Uhrzeit und Grund
    const aufgabeHinweise = aufgaben.map(
      (a) => `${uhr(Date.parse(a.zeit))} Uhr: ${anzeige(a.person)} hat aufgegeben${a.grund ? ` (${a.grund})` : ''}; die offenen Spiele zählen kampflos.`
    );

    // Turnierart vorn in der Kopfzeile, z. B. "Pokal · 9-Ball · ..."
    const artVorsatz = einstellungen.art ? `${einstellungen.art} · ` : '';

    // Doppel-KO: Endtabelle, alle Spiele in Spielreihenfolge, Setzliste
    if (dko) {
      const n = dkoFest?.setzliste.length ?? aufstellung.length;
      const races = raceText(
        (['G', 'V', ...(dkoEndrunde(n) === 8 ? ['VF'] : []), 'HF', 'FIN'] as DkoArt[]).map((a) => [raceDkoFuer(a), DKO_ART_NAME[a]])
      );
      const gesetzt = (einstellungen.dkoGesetzt ?? []).filter(Boolean);
      const bloecke: BerichtBlock[] = [];
      if (dkoFest && dkoBaum) {
        bloecke.push({
          art: 'tabelle',
          titel: 'Endtabelle',
          fussnote:
            'Plätze 1 bis 4 aus Finale und Spiel um Platz 3. Wer in derselben Runde ausscheidet, teilt sich den Platzbereich; ' +
            'innerhalb zählt der Quotient gewonnene durch verlorene Sätze, dann die Zahl gewonnener Sätze (BLVN-STO Pool 3.4). ' +
            'Spiele, Siege und Sätze zählen über das ganze Turnier, Freilose nicht.',
          spalten: [
            { text: 'Platz', align: 'mitte' },
            { text: 'Name', align: 'links' },
            { text: 'Ermittelt durch', align: 'links' },
            { text: 'Spiele', align: 'mitte' },
            { text: 'Siege', align: 'mitte' },
            { text: 'Sätze', align: 'mitte' },
            { text: 'Quotient', align: 'mitte' }
          ],
          zeilen: dkoTabelle.map((x) => {
            const b = bilanzVon(x.wer);
            return [
              x.zeigePlatz ? String(x.platz) : '',
              x.wer ? anzeige(x.wer) : '-',
              x.wie,
              x.wer ? String(b.spiele) : '',
              x.wer ? String(b.siege) : '',
              x.wer ? `${b.gewonnen} : ${b.verloren}` : '',
              x.wer ? quotientText(b) : ''
            ];
          })
        });
        const reihe = Object.values(dkoBaum).sort(
          (x, y) => dkoAbschnitt(x.spiel.id).stufe - dkoAbschnitt(y.spiel.id).stufe
        );
        bloecke.push({
          art: 'tabelle',
          titel: 'Spiele',
          spalten: [
            { text: 'Spiel', align: 'links' },
            { text: 'Spieler 1', align: 'rechts' },
            { text: 'Ergebnis', align: 'mitte' },
            { text: 'Spieler 2', align: 'links' },
            { text: 'Sieger', align: 'links' }
          ],
          zeilen: reihe
            .filter((m) => !m.entfaellt)
            .map((m) => [
              m.spiel.name,
              // Beim Freilos steht "Freilos" nur im Ergebnis, die leere Seite bekommt einen Strich
              m.a.wer ? `${anzeige(m.a.wer)} (${m.l1})` : m.freilos ? '–' : m.l1,
              m.freilos ? 'Freilos' : m.bereit && m.s1 !== null && m.s2 !== null ? `${m.s1} : ${m.s2}` : '- : -',
              m.b.wer ? `(${m.l2}) ${anzeige(m.b.wer)}` : m.freilos ? '–' : m.l2,
              m.sieger.wer ? anzeige(m.sieger.wer) : 'offen'
            ])
        });
        // Spalte "Gesetzt" nur, wenn jemand gesetzt ist
        bloecke.push({
          art: 'tabelle',
          titel: 'Setzliste',
          spalten: [
            { text: 'Rang', align: 'mitte' },
            { text: 'Name', align: 'links' },
            ...(gesetzt.length > 0 ? [{ text: 'Gesetzt', align: 'mitte' as const }] : [])
          ],
          zeilen: dkoFest.setzliste.map((id, i) => [String(i + 1), anzeige(id), ...(gesetzt.length > 0 ? [gesetzt.includes(id) ? 'ja' : ''] : [])])
        });
      }
      const kopf =
        `Doppel-KO · ${DISZIPLIN_TEXT[turnier.disziplin]} · ${n} Teilnehmer, Baum für ${dkoGroesse(n)}, die letzten ${dkoEndrunde(n)} im KO\n` +
        `${races} · ${datumText}${zeit}${handicap}`;
      const hinweiseDko = [
        ...(gesetzt.length > 0
          ? [
              `${gesetzt.length === 1 ? 'Ein Spieler wurde' : `${gesetzt.length} Spieler wurden`} vor der Auslosung gesetzt: ` +
                (einstellungen.dkoGesetzt ?? [])
                  .map((id, i) => (id ? `${i + 1}. ${anzeige(id)}` : ''))
                  .filter(Boolean)
                  .join(', ')
            ]
          : []),
        ...aufgabeHinweise
      ];
      const bytes = gruppenBerichtPdf({
        titel: turnier.name,
        kopf: artVorsatz + kopf,
        ueberblick,
        vorlaeufig: turnier.status !== 'beendet',
        bloecke,
        hinweise: hinweiseDko
      });
      herunterladen(bytes, berichtDateiname(turnier.name, turnier.datum));
      return;
    }

    if (!mehrgruppig) {
      const bytes = berichtPdf({
        titel: turnier.name,
        kopf: `${artVorsatz}${DISZIPLIN_TEXT[turnier.disziplin]} · Race to ${raceTo} · ${aufstellung.length} Spieler · ${datumText}${zeit}${handicap}`,
        ueberblick,
        vorlaeufig: turnier.status !== 'beendet',
        zeilen: tabelle.zeilen.map((zeile, i) => berichtZeile(zeile, i + 1)),
        stichkampf: [...(alleFertig ? stichkampfVermerke(tabelle.gleichstaende) : []), ...aufgabeHinweise],
        kreuz: kreuzVon(tabelle.zeilen.map((z) => z.pos)),
        runden: abschnitte.map((x) => ({ name: x.titel, spiele: x.partien.map(spiel) }))
      });
      herunterladen(bytes, berichtDateiname(turnier.name, turnier.datum));
      return;
    }

    // Gruppenturniere: Aufbau wie der Druckbericht in v64 und v74
    const gruppeVon = (id: string) => teilnehmer.find((t) => t.person_id === id)?.gruppe ?? '';
    const gruppenplatzVon = (id: string) => leistung.get(id)?.platz ?? '';
    const bloecke: BerichtBlock[] = [];
    let kopf: string;
    if (zwei) {
      kopf =
        `Zwei-Gruppen-Modus · ${DISZIPLIN_TEXT[turnier.disziplin]} · ${aufstellung.length} Teilnehmer\n` +
        `Race to ${raceTo} (Gruppenphase) / ${race2} (Platzierungsduelle${raceAusnahmen(duelle, race2) ? `; ${raceAusnahmen(duelle, race2)}` : ''}) · ${datumText}${zeit}${handicap}`;
      if (einstellungen.phase2) {
        bloecke.push({
          art: 'tabelle',
          titel: 'Endtabelle',
          spalten: [
            { text: 'Platz', align: 'mitte' },
            { text: 'Name', align: 'links' },
            { text: 'Gruppenplatz', align: 'mitte' },
            { text: 'Duell-Ergebnis', align: 'mitte' },
            { text: 'Spiele', align: 'mitte' },
            { text: 'Siege', align: 'mitte' },
            { text: 'Sätze', align: 'mitte' },
            { text: 'Satz-Diff.', align: 'mitte' }
          ],
          zeilen: endtabelle.map((x) => {
            const b = bilanzVon(x.wer);
            return [
              String(x.platz),
              anzeige(x.wer),
              `${gruppeVon(x.wer)}, Platz ${x.gruppenplatz}`,
              x.ergebnis ? `${x.ergebnis}${x.offen ? ' (offen)' : ''}` : '',
              String(b.spiele),
              String(b.siege),
              `${b.gewonnen} : ${b.verloren}`,
              diffText(b)
            ];
          })
        });
        bloecke.push({
          art: 'tabelle',
          titel: `Platzierungsduelle (${duelleRace})`,
          spalten: [
            { text: 'Spieler 1', align: 'rechts' },
            { text: 'Ergebnis', align: 'mitte' },
            { text: 'Spieler 2', align: 'links' },
            { text: 'Plätze', align: 'mitte' }
          ],
          zeilen: duelle.map((d, i) => [
            `${anzeige(d.spieler_a)} (A${i + 1})`,
            d.ergebnis_a !== null && d.ergebnis_b !== null ? `${d.ergebnis_a} : ${d.ergebnis_b}` : '- : -',
            `(B${i + 1}) ${anzeige(d.spieler_b)}`,
            `Platz ${2 * i + 1} / ${2 * i + 2}`
          ])
        });
      }
    } else {
      const feldJetzt = koFest ? koFest.gruppenzahl * koFest.weiter : (weiter ?? 0) * gruppenzahl;
      const races = raceText([
        [raceTo, 'Gruppe'],
        ...(feldJetzt === 16 ? [[raceFuer('R16'), 'AF'] as [number, string]] : []),
        ...(feldJetzt >= 8 ? [[raceFuer('QF'), 'VF'] as [number, string]] : []),
        [raceFuer('SF'), 'HF, Platz 3'],
        [raceFuer('FIN'), 'Finale']
      ]);
      kopf =
        `${gruppenNamen.length} Gruppen mit KO-Runde · je ${koFest?.weiter ?? weiter} weiter, KO-Feld ${feldJetzt} · ` +
        `${DISZIPLIN_TEXT[turnier.disziplin]} · ${aufstellung.length} Teilnehmer\n` +
        `${races} · ${datumText}${zeit}${handicap}`;
      if (koFest && baum) {
        bloecke.push({
          art: 'tabelle',
          titel: 'Endtabelle',
          fussnote:
            'Plätze 1 bis 4 aus Finale und Spiel um Platz 3, danach die Verlierer jeder Runde nach ihrem Gruppenplatz, ' +
            'bei gleichem Gruppenplatz nach Punkten und Sätzen aus der Gruppe; Gleichgute teilen sich einen Platz. ' +
            'Spiele, Siege und Sätze zählen über das ganze Turnier.',
          spalten: [
            { text: 'Platz', align: 'mitte' },
            { text: 'Name', align: 'links' },
            { text: 'Gruppenplatz', align: 'mitte' },
            { text: 'Ermittelt durch', align: 'links' },
            { text: 'Spiele', align: 'mitte' },
            { text: 'Siege', align: 'mitte' },
            { text: 'Sätze', align: 'mitte' },
            { text: 'Satz-Diff.', align: 'mitte' }
          ],
          zeilen: endtabelleMitKo.map((x) => {
            const b = bilanzVon(x.wer);
            return [
              x.zeigePlatz ? String(x.platz) : '',
              x.wer ? anzeige(x.wer) : '-',
              x.wer ? `${gruppeVon(x.wer)}, Platz ${gruppenplatzVon(x.wer)}` : '',
              x.wie,
              x.wer ? String(b.spiele) : '',
              x.wer ? String(b.siege) : '',
              x.wer ? `${b.gewonnen} : ${b.verloren}` : '',
              x.wer ? diffText(b) : ''
            ];
          })
        });
        bloecke.push({
          art: 'tabelle',
          titel: 'KO-Runde',
          spalten: [
            { text: 'Spiel', align: 'links' },
            { text: 'Spieler 1', align: 'rechts' },
            { text: 'Ergebnis', align: 'mitte' },
            { text: 'Spieler 2', align: 'links' },
            { text: 'Sieger', align: 'links' }
          ],
          zeilen: koSpiele(feldJetzt).map((k) => {
            const m = baum[k.id];
            return [
              k.name,
              m.p1 ? `${anzeige(m.p1)} (${m.l1})` : m.l1,
              m.bereit && m.s1 !== null && m.s2 !== null ? `${m.s1} : ${m.s2}` : '- : -',
              m.p2 ? `(${m.l2}) ${anzeige(m.p2)}` : m.l2,
              m.sieger ? anzeige(m.sieger) : 'offen'
            ];
          })
        });
        const p3 = einstellungen.phase3;
        if (p3) {
          bloecke.push({
            art: 'tabelle',
            titel: 'Platzierungsspiele',
            spalten: [
              { text: 'Spiel', align: 'mitte' },
              { text: 'Spieler 1', align: 'rechts' },
              { text: 'Ergebnis', align: 'mitte' },
              { text: 'Spieler 2', align: 'links' },
              { text: 'Plätze', align: 'mitte' },
              { text: 'Sieger', align: 'links' }
            ],
            zeilen: p3Partien.map((d, i) => {
              const fertig = beendetBei(d);
              const sieger = fertig ? ((d.ergebnis_a ?? 0) > (d.ergebnis_b ?? 0) ? d.spieler_a : d.spieler_b) : null;
              return [
                String(i + 1),
                anzeige(d.spieler_a),
                d.ergebnis_a !== null && d.ergebnis_b !== null ? `${d.ergebnis_a} : ${d.ergebnis_b}` : '- : -',
                anzeige(d.spieler_b),
                `${p3.abPlatz + 2 * i} / ${p3.abPlatz + 2 * i + 1}`,
                sieger ? anzeige(sieger) : 'offen'
              ];
            })
          });
        }
        const namen = startplatzNamen(koFest.gruppenzahl, koFest.weiter);
        bloecke.push({
          art: 'tabelle',
          titel: 'Setzliste der KO-Runde',
          spalten: [
            { text: 'Startplatz', align: 'mitte' },
            { text: 'Bedeutung', align: 'links' },
            { text: 'Name', align: 'links' }
          ],
          zeilen: koFest.seeds.map((id, i) => {
            const g = koFest.gruppenzahl === 2 ? (i < koFest.weiter ? 'A' : 'B') : KO_GRUPPEN[i % 4];
            const platz = koFest.gruppenzahl === 2 ? (i % koFest.weiter) + 1 : Math.floor(i / 4) + 1;
            return [namen[i], `Gruppe ${g}, Platz ${platz}`, anzeige(id)];
          })
        });
      }
    }
    gruppenNamen.forEach((g) => {
      bloecke.push({
        art: 'gruppe',
        titel: `Gruppe ${g}`,
        zeilen: gruppenTabellen[g].zeilen.map((zeile, i) => berichtZeile(zeile, i + 1)),
        vermerke: offenInGruppe(g) === 0 ? stichkampfVermerke(gruppenTabellen[g].gleichstaende) : [],
        kreuz: kreuzVon(gruppenTabellen[g].zeilen.map((z) => z.pos))
      });
    });
    gruppenNamen.forEach((g) => {
      bloecke.push({
        art: 'runden',
        titel: `Gruppe ${g} - Ergebnisse`,
        runden: abschnitte.filter((x) => x.zeile === g).map((x) => ({ name: x.titel, spiele: x.partien.map(spiel) }))
      });
    });

    // Hinweise zur Auslosung (v64 buildDrawNote), dazu die Nachtraege
    const hinweise: string[] = [];
    const gesetzte = teilnehmer.filter((t) => t.gesetzt && t.gruppe);
    if (gesetzte.length > 0) {
      hinweise.push(
        gesetzte.length === 1
          ? 'Ein Spieler wurde vor der Auslosung fest in eine Gruppe gesetzt:'
          : `${gesetzte.length} Spieler wurden vor der Auslosung fest in eine Gruppe gesetzt:`
      );
      gruppenNamen.forEach((g) => {
        const liste = gesetzte.filter((t) => t.gruppe === g).map((t) => anzeige(t.person_id));
        if (liste.length) hinweise.push(`Gruppe ${g}: ${liste.join(', ')}`);
      });
    }
    const tausch = einstellungen.tausch ?? [];
    if (tausch.length > 0) {
      hinweise.push(tausch.length === 1 ? 'Ein Gruppenwechsel von Hand nach der Auslosung:' : `${tausch.length} Gruppenwechsel von Hand nach der Auslosung:`);
      tausch.forEach((x) =>
        hinweise.push(
          `${uhr(Date.parse(x.zeit))} Uhr: ${anzeige(x.raus)} von Gruppe ${x.von} nach Gruppe ${x.nach}, ${anzeige(x.rein)} von Gruppe ${x.nach} nach Gruppe ${x.von}.`
        )
      );
    }
    hinweise.push(...aufgabeHinweise);
    (einstellungen.nachgetragen ?? []).forEach((x) =>
      hinweise.push(`${uhr(Date.parse(x.zeit))} Uhr: ${anzeige(x.person)} nachgetragen${x.gruppe ? ` in Gruppe ${x.gruppe}` : ''}.`)
    );

    const bytes = gruppenBerichtPdf({ titel: turnier.name, kopf: artVorsatz + kopf, ueberblick, vorlaeufig: turnier.status !== 'beendet', bloecke, hinweise });
    herunterladen(bytes, berichtDateiname(turnier.name, turnier.datum));
  }

  // Beginn: erstes Ergebnis oder erster Spielstart; Ende: letztes beendetes Spiel
  function zeitDaten() {
    const zeiten = (liste: (string | null | undefined)[]) =>
      liste.filter((x): x is string => Boolean(x)).map((x) => Date.parse(x));
    const anfang = zeiten([einstellungen.beginn, ...partien.map((x) => x.begonnen), ...partien.map((x) => x.beendet)]);
    const schluss = zeiten(partien.map((x) => x.beendet));
    return prognose(
      [
        ...partien.map((x) => ({
          standA: x.ergebnis_a,
          standB: x.ergebnis_b,
          vorgabeA: x.vorgabe_a,
          vorgabeB: x.vorgabe_b,
          raceTo: x.race_to ?? raceTo
        })),
        ...kommendePartien(kommendeRaces())
      ],
      anfang.length ? Math.min(...anfang) : null,
      schluss.length ? Math.max(...schluss) : null,
      partien.length > 0 ? vereinstempo() : null
    );
  }

  // Zeitschaetzung aus dem Vereinswert; ohne aktive Tische gibt es keine
  function vereinstempo(): Vereinstempo | null {
    const tische = wirksameTische(aktiveTische, teilnehmer.length);
    if (tische === 0) return null;
    return { minutenJePartie: vereinsEinstellungen(verein?.einstellungen).turnier.minutenJePartie, tische };
  }

  // Race der Partien, die ein Turnier mit dieser Teilnehmerzahl haben wird
  function geplanteRaces(): number[] {
    const n = teilnehmer.length;
    const je = (anzahl: number, race: number) => Array.from({ length: anzahl }, () => race);
    if (dko) return dkoSpielArten(n).map(raceDkoFuer);
    if (!mehrgruppig) return je((n * (n - 1)) / 2, raceTo);
    const groessen = gruppenNamen.map((g) => ziel[g] ?? 0);
    const gruppenspiele = groessen.flatMap((g) => je((g * (g - 1)) / 2, raceTo));
    if (zwei) return [...gruppenspiele, ...je(Math.min(...groessen), race2)];
    return [...gruppenspiele, ...koSpiele((weiter ?? 0) * gruppenzahl).map((k) => raceFuer(k.runde))];
  }

  // Noch nicht angesetzte Partien: Duelle, KO-Runde, Doppel-KO
  function kommendeRaces(): number[] {
    // Zwei Gruppen vor Phase 2: die Duelle zaehlen schon mit (v64 phase2Duelle)
    // Gruppen mit KO: alle KO-Spiele, die noch keine Partie haben (Phase 3 ist freiwillig)
    const kommend = zwei && !einstellungen.phase2 ? Math.min(gruppen.A.length, gruppen.B.length) : 0;
    const feldJetzt = koFest ? koFest.gruppenzahl * koFest.weiter : (weiter ?? 0) * gruppenzahl;
    const koKommend = mitKo
      ? koSpiele(feldJetzt).filter((k) => !koPartien.some((x) => x.gruppe === k.id)).map((k) => raceFuer(k.runde))
      : [];
    // Doppel-KO: Spiele ohne Partie, die noch gespielt werden (Freilose nicht)
    if (dkoBaum) {
      Object.values(dkoBaum)
        .filter((m) => !m.freilos && !m.entfaellt && !dkoPartien.some((x) => x.gruppe === m.spiel.id))
        .forEach((m) => koKommend.push(raceDkoFuer(m.spiel.art)));
    }
    return [...Array.from({ length: kommend }, () => race2), ...koKommend];
  }

  async function rueckgaengig() {
    const letzter = stapel[stapel.length - 1];
    if (!letzter) return;
    const { error } = await supabase.from('partien').update(letzter.vorher).eq('id', letzter.partieId);
    if (error) return setFehler(error.message);
    setStapel((s) => s.slice(0, -1));
    setPartien((liste) => liste.map((x) => (x.id === letzter.partieId ? { ...x, ...letzter.vorher } : x)));
    setMeldung('Letzte Eingabe zurückgenommen.');
    const stand = partien.map((x) => (x.id === letzter.partieId ? { ...x, ...letzter.vorher } : x));
    await koAbgleichen(stand);
    await dkoAbgleichen(stand);
  }

  async function verlaufZeigen(p: TPartie) {
    const { data, error } = await supabase
      .from('aenderungen')
      .select('zeitpunkt, nachher, aktion')
      .eq('tabelle', 'partien')
      .eq('datensatz_id', p.id)
      .order('zeitpunkt', { ascending: false })
      .limit(50);
    if (error) return setFehler(error.message);
    setVerlauf({ partie: p, zeilen: (data ?? []) as Aenderungszeile[] });
  }

  async function standWiederherstellen(p: TPartie, z: Aenderungszeile) {
    const alt = z.nachher ?? {};
    await ergebnisSetzen(p, alt.ergebnis_a ?? null, alt.ergebnis_b ?? null);
    setVerlauf(null);
    setMeldung('Stand wiederhergestellt.');
  }

  // ---------- Stichkampf und Abschluss ----------

  async function handReihenfolgeSetzen(schluessel: string, reihenfolge: number[] | null) {
    if (!turnier) return;
    const hand = { ...(einstellungen.handReihenfolge ?? {}) };
    if (reihenfolge) hand[schluessel] = reihenfolge;
    else delete hand[schluessel];
    const neu = { ...einstellungen, handReihenfolge: hand };
    const { error } = await supabase.from('turniere').update({ einstellungen: neu }).eq('id', turnier.id);
    if (error) return setFehler(error.message);
    setTurnier({ ...turnier, einstellungen: neu });
  }

  // ---------- Spieler nachtragen ----------

  // Nachzuegler aufnehmen (v60, v64, v74 addLatePlayer): Er bekommt die
  // naechste Startnummer und kommt zuletzt in seine Gruppe. Der Spielplan der
  // Gruppe (Einzelgruppe: des Turniers) wird neu aufgebaut, alle bisherigen
  // Partien behalten ihr Ergebnis. Stichkampf-Entscheidungen dieser Gruppe
  // entfallen.
  // gast: Name eines eben angelegten Gastes (steht noch nicht in der Personenliste)
  async function nachtragen(personId: string, ziel: string, gast?: string) {
    if (!turnier) return;
    const name = gast ?? anzeige(personId);
    const nummer = aufstellung.length + 1;
    const kreis = ziel ? gruppen[ziel] ?? [] : aufstellung.map((_, i) => i);
    let hinweis: string;
    if (!mehrgruppig) {
      hinweis =
        kreis.length % 2 !== 0
          ? `Die bisherigen Freilose werden zu Partien gegen ${name}. Spielplan und eingetragene Ergebnisse bleiben unverändert.`
          : `Der Spielplan wird für ${nummer} Spieler neu aufgebaut. Alle eingetragenen Ergebnisse bleiben erhalten, die Partien verteilen sich aber auf andere Runden.`;
      hinweis += '\n\nBereits getroffene Stichkampf-Entscheidungen werden dabei zurückgesetzt.';
    } else {
      hinweis =
        `Der Spielplan der Gruppe ${ziel} wird neu aufgebaut. Bereits eingetragene Ergebnisse bleiben erhalten, die Partien können sich aber auf andere Runden verteilen.`;
      if (zwei) {
        hinweis +=
          gruppen.A.length === gruppen.B.length
            ? `\n\nWarnung: Die Gruppen waren gleich groß. ${name} vergrößert Gruppe A, dadurch hat der Letzte der Gruppe A bei den Platzierungsduellen keinen Gegner (spielfrei, letzter Platz). Ein weiterer Nachzügler in Gruppe B würde das wieder ausgleichen.`
            : '\n\nDamit wird das Freilos gefüllt: Der bisher gegnerlose Spieler der Gruppe A bekommt ein Platzierungsduell.';
      } else {
        const nachher = gruppenNamen.map((g) => (gruppen[g]?.length ?? 0) + (g === ziel ? 1 : 0));
        if (Math.max(...nachher) - Math.min(...nachher) > 1) {
          hinweis += `\n\nWarnung: Die Gruppen sind danach unterschiedlich groß (${gruppenNamen.map((g, i) => `${g}: ${nachher[i]}`).join(', ')}).`;
        }
      }
      hinweis += `\n\nStichkampf-Entscheidungen der Gruppe ${ziel} werden zurückgesetzt.`;
    }
    const frage = `${name} als Spieler ${nummer}${ziel ? ` in Gruppe ${ziel}` : ''} nachtragen?\n\n${hinweis}`;
    if (!(await fragen(frage, 'Nachtragen'))) return;
    setArbeitet(true);
    setFehler(null);

    const r = gast ? { wert: 500, quelle: 'gast' as RatingQuelle } : ratingVon(personId);
    const { error } = await supabase.from('turnier_teilnehmer').insert({
      turnier_id: turnier.id,
      person_id: personId,
      verein_id: turnier.verein_id,
      startnummer: Math.max(0, ...teilnehmer.map((t) => t.startnummer ?? 0)) + 1,
      gruppe: ziel || null,
      rating_eingefroren: r.wert,
      rating_quelle: r.quelle
    });
    if (error) {
      setArbeitet(false);
      return setFehler(error.message);
    }

    const mitglieder = [...kreis.map(personVon), personId];
    const { aendern, neu } = nachtragenPlan(
      mitglieder,
      gruppenPartien.filter((x) => (ziel ? x.gruppe === ziel : true))
    );
    for (const x of aendern) {
      await supabase.from('partien').update({ runde: x.runde, paarung: x.paarung }).eq('id', x.id);
    }
    const werte = ratingWerte();
    werte.set(personId, r.wert);
    const { error: fehlerNeu } = await supabase.from('partien').insert(
      neu.map((x) => {
        const [vA, vB] = vorgabePaar(werte.get(x.a) ?? 500, werte.get(x.b) ?? 500, raceTo);
        return {
          verein_id: turnier.verein_id,
          turnier_id: turnier.id,
          disziplin: turnier.disziplin,
          datum: turnier.datum,
          phase: 'gruppe',
          gruppe: ziel || null,
          runde: x.runde,
          paarung: x.paarung,
          spieler_a: x.a,
          spieler_b: x.b,
          race_to: raceTo,
          vorgabe_a: vA,
          vorgabe_b: vB,
          status: 'geplant' as const
        };
      })
    );
    if (fehlerNeu) setFehler(fehlerNeu.message);

    // Stichkampf-Entscheidungen der Gruppe entfallen (v64 clearManualOrderForGroup)
    const imKreis = new Set(kreis);
    const hand = Object.fromEntries(
      Object.entries(einstellungen.handReihenfolge ?? {}).filter(
        ([schluessel]) => !schluessel.split('-').every((x) => imKreis.has(Number(x)))
      )
    );
    await einstellungenSetzen({
      handReihenfolge: hand,
      nachgetragen: [...(einstellungen.nachgetragen ?? []), { person: personId, gruppe: ziel || null, zeit: new Date().toISOString() }]
    });
    setArbeitet(false);
    setMeldung(`${name} wurde als Spieler ${nummer}${ziel ? ` in Gruppe ${ziel}` : ''} nachgetragen.`);
    await laden();
  }

  // ---------- Zwei Gruppen: Tausch und Phase 2 ----------

  // Tausch zweier Spieler zwischen den Gruppen, nur vor dem ersten Ergebnis.
  // Beide uebernehmen Startnummer und Plaetze im Spielplan des anderen; die
  // Vorgaben rechnen sich neu, Setzungen wandern mit (v64 applySwap).
  async function gruppeTauschen(raus: string, rein: string) {
    if (!turnier || !tausch) return;
    const a = teilnehmer.find((t) => t.person_id === raus);
    const b = teilnehmer.find((t) => t.person_id === rein);
    if (!a || !b || a.gruppe === b.gruppe || irgendeinErgebnis) return setTausch(null);
    setArbeitet(true);
    const aendern = (t: TurnierTeilnehmer, neu: TurnierTeilnehmer) =>
      supabase
        .from('turnier_teilnehmer')
        .update({ startnummer: neu.startnummer, gruppe: neu.gruppe })
        .eq('turnier_id', turnier.id)
        .eq('person_id', t.person_id);
    await aendern(b, a);
    await aendern(a, b);
    const werte = new Map(teilnehmer.map((t) => [t.person_id, t.rating_eingefroren ?? 500]));
    const tauschen = (id: string) => (id === raus ? rein : id === rein ? raus : id);
    for (const p of gruppenPartien.filter((x) => [raus, rein].includes(x.spieler_a) || [raus, rein].includes(x.spieler_b))) {
      const sa = tauschen(p.spieler_a);
      const sb = tauschen(p.spieler_b);
      const [vA, vB] = vorgabePaar(werte.get(sa) ?? 500, werte.get(sb) ?? 500, p.race_to ?? raceTo);
      // Die Partie bleibt in ihrer Gruppe, nur die Spieler wechseln
      await supabase.from('partien').update({ spieler_a: sa, spieler_b: sb, vorgabe_a: vA, vorgabe_b: vB }).eq('id', p.id);
    }
    await einstellungenSetzen({
      tausch: [
        ...(einstellungen.tausch ?? []),
        { raus, rein, von: a.gruppe ?? '', nach: b.gruppe ?? '', zeit: new Date().toISOString() }
      ]
    });
    setArbeitet(false);
    setTausch(null);
    setMeldung(`Getauscht: ${anzeige(raus)} in Gruppe ${b.gruppe}, ${anzeige(rein)} in Gruppe ${a.gruppe}.`);
    await laden();
  }

  // Phase 2: die Gruppenreihenfolge wird fixiert, danach spielt A1 gegen B1,
  // A2 gegen B2 und so fort (v64 startPhase2)
  async function phase2Starten() {
    if (!turnier) return;
    if (offeneGruppenspiele > 0) {
      return setFehler(`Die Platzierungsduelle können noch nicht starten: ${offeneGruppenspiele} Gruppenspiele sind nicht beendet.`);
    }
    const offen = offeneStichkaempfe();
    if (
      offen > 0 &&
      !(await fragen(
        `In den Gruppen gibt es ${offen} ungeklärte Platzierung(en) (Stichkampf offen). Die angezeigte Reihenfolge wird fixiert. Trotzdem starten?`,
        'Trotzdem starten'
      ))
    )
      return;
    if (offen === 0 && !(await fragen('Platzierungsduelle starten? Die Gruppenplätze werden fixiert.', 'Duelle starten'))) return;
    setArbeitet(true);
    const reihe = (g: string) => gruppenTabellen[g].zeilen.map((z) => aufstellung[z.pos].person_id);
    const p2 = { A: reihe('A'), B: reihe('B') };
    const werte = new Map(teilnehmer.map((t) => [t.person_id, t.rating_eingefroren ?? 500]));
    const zeilen = phase2Paare(p2.A, p2.B).duelle.map(([x, y], i) => {
      const [vA, vB] = vorgabePaar(werte.get(x) ?? 500, werte.get(y) ?? 500, race2);
      return {
        verein_id: turnier.verein_id,
        turnier_id: turnier.id,
        disziplin: turnier.disziplin,
        datum: turnier.datum,
        phase: 'phase2',
        paarung: i + 1,
        spieler_a: x,
        spieler_b: y,
        race_to: race2,
        vorgabe_a: vA,
        vorgabe_b: vB,
        status: 'geplant' as const
      };
    });
    const { error } = await supabase.from('partien').insert(zeilen);
    if (error) {
      setArbeitet(false);
      return setFehler(error.message);
    }
    await einstellungenSetzen({ phase2: p2 });
    setArbeitet(false);
    springen('P2');
    await laden();
  }

  // ---------- Race to im Lauf aendern ----------

  // Eine Partie laesst sich nur aendern, solange sie nicht am Tisch liegt und
  // kein Ergebnis hat: Das Tablet uebernimmt das Race beim Spielstart.
  const ruhtNoch = (p: TPartie) => !begonnen(p) && p.status === 'geplant' && p.tisch_id === null;
  // KO-Partie -> Runde im Dialog; das Spiel um Platz 3 gehoert zum Halbfinale
  const raceRundeVon = (p: TPartie): KoRunde | 'P3' | null => {
    if (p.phase === 'phase3') return 'P3';
    const r = koSpiele(feld).find((k) => k.id === p.gruppe)?.runde;
    return r === 'BRO' ? 'SF' : r ?? null;
  };
  type RaceZeile = { schluessel: string; text: string; plaetze: string; wert: number; gesperrt: string | null };
  // Zwei Gruppen: vor dem Start ein Wert fuer alle Duelle, danach je Duell.
  // Gruppen mit KO: je Runde; eine Runde ist gesperrt, sobald dort gespielt wird.
  const raceZeilen = (): RaceZeile[] => {
    if (dko) {
      const arten: DkoArt[] = ['G', 'V', ...(dkoEndrunde(dkoFest?.setzliste.length ?? teilnehmer.length) === 8 ? (['VF'] as DkoArt[]) : []), 'HF', 'FIN'];
      return arten.map((art) => ({
        schluessel: art,
        text: DKO_ART_NAME[art],
        plaetze: '',
        wert: raceDkoFuer(art),
        gesperrt: dkoPartien.some((p) => dkoArtVon(p) === art && !ruhtNoch(p)) ? 'hat begonnen' : null
      }));
    }
    if (zwei) {
      if (!einstellungen.phase2) return [{ schluessel: 'alle', text: 'Alle Duelle', plaetze: '', wert: race2, gesperrt: null }];
      return duelle.map((d) => ({
        schluessel: d.id,
        text: `Duell ${d.paarung} · ${anzeige(d.spieler_a)} – ${anzeige(d.spieler_b)}`,
        plaetze: `${2 * (d.paarung ?? 1) - 1}–${2 * (d.paarung ?? 1)}`,
        wert: d.race_to ?? race2,
        gesperrt: ruhtNoch(d) ? null : d.status === 'beendet' ? 'beendet' : 'läuft'
      }));
    }
    const runden: [KoRunde | 'P3', string][] = [
      ...(feld >= 16 ? [['R16', 'Achtelfinale'] as [KoRunde, string]] : []),
      ...(feld >= 8 ? [['QF', 'Viertelfinale'] as [KoRunde, string]] : []),
      ['SF', 'Halbfinale und Spiel um Platz 3'],
      ['FIN', 'Finale'],
      ['P3', 'Platzierungsspiele']
    ];
    return runden.map(([r, text]) => ({
      schluessel: r,
      text,
      plaetze: '',
      wert: r === 'P3' ? race3 : raceFuer(r),
      gesperrt: [...koPartien, ...p3Partien].some((p) => raceRundeVon(p) === r && !ruhtNoch(p)) ? 'hat begonnen' : null
    }));
  };

  // Zeilen des offenen Dialogs: alle oder nur die der gewaehlten Runde
  const raceSichtbar = () => raceZeilen().filter((z) => !raceNur || raceNur.includes(z.schluessel));

  function raceOeffnen(nur: string[] | null = null) {
    racePflicht.zuruecksetzen();
    setRaceNur(nur);
    setRaceDialog(Object.fromEntries(raceZeilen().map((z) => [z.schluessel, String(z.wert)])));
  }

  async function raceSpeichern() {
    if (!turnier || !raceDialog) return;
    if (!racePflicht.pruefen()) return;
    const neu = new Map(raceSichtbar().filter((z) => !z.gesperrt).map((z) => [z.schluessel, Number(raceDialog[z.schluessel])]));
    if ([...neu.values()].some((n) => !Number.isInteger(n) || n < 1 || n > 99)) {
      return racePflicht.melden('Race to muss eine ganze Zahl von 1 bis 99 sein.');
    }
    setArbeitet(true);
    const werte = ratingWerte();
    // Die Bedingungen gelten auch in der Datenbank: Hat ein Tablet die Partie
    // inzwischen gestartet, bleibt sie unveraendert
    const partieSetzen = async (p: TPartie, race: number) => {
      if (p.race_to === race) return null;
      const [vA, vB] = vorgabePaar(werte.get(p.spieler_a) ?? 500, werte.get(p.spieler_b) ?? 500, race);
      const { error } = await supabase
        .from('partien')
        .update({ race_to: race, vorgabe_a: vA, vorgabe_b: vB })
        .eq('id', p.id)
        .eq('status', 'geplant')
        .is('tisch_id', null)
        .is('ergebnis_a', null)
        .is('ergebnis_b', null);
      return error;
    };
    let fehler: { message: string } | null = null;
    if (zwei && !einstellungen.phase2) {
      await einstellungenSetzen({ racePhase2: neu.get('alle') });
    } else if (zwei) {
      for (const d of duelle) {
        const r = neu.get(d.id);
        if (r !== undefined) fehler = (await partieSetzen(d, r)) ?? fehler;
      }
    } else if (dko) {
      const bisher = einstellungen.raceDko ?? {};
      await einstellungenSetzen({
        raceDko: {
          G: neu.get('G') ?? bisher.G,
          V: neu.get('V') ?? bisher.V,
          VF: neu.get('VF') ?? bisher.VF,
          HF: neu.get('HF') ?? bisher.HF,
          FIN: neu.get('FIN') ?? bisher.FIN
        }
      });
      for (const p of dkoPartien) {
        const r = neu.get(dkoArtVon(p));
        if (r !== undefined) fehler = (await partieSetzen(p, r)) ?? fehler;
      }
    } else {
      const bisher = einstellungen.raceKo ?? {};
      await einstellungenSetzen({
        raceKo: { R16: neu.get('R16') ?? bisher.R16, QF: neu.get('QF') ?? bisher.QF, SF: neu.get('SF') ?? bisher.SF, FIN: neu.get('FIN') ?? bisher.FIN },
        racePhase3: neu.get('P3') ?? einstellungen.racePhase3
      });
      for (const p of [...koPartien, ...p3Partien]) {
        const runde = raceRundeVon(p);
        const r = runde ? neu.get(runde) : undefined;
        if (r !== undefined) fehler = (await partieSetzen(p, r)) ?? fehler;
      }
    }
    setArbeitet(false);
    if (fehler) return racePflicht.melden(fehler.message);
    setRaceDialog(null);
    setMeldung('Race to geändert.');
    await laden();
  }

  // Phase zuruecksetzen: Gehen dabei Ergebnisse verloren (Spiel mit Ergebnis,
  // laufend oder am Tisch), braucht es das Schutzwort wie beim einzelnen
  // Spiel; frisch angesetzt reicht die einfache Rueckfrage.
  function phasenSchutz(liste: TPartie[]): { text: string; optionen?: { schutzwort: string } } {
    const n = liste.filter(
      (p) => p.status !== 'geplant' || p.tisch_id !== null || p.ergebnis_a !== null || p.ergebnis_b !== null
    ).length;
    if (n === 0 || !verein) return { text: '' };
    return {
      text: `\n\nDabei gehen ${n === 1 ? '1 Spiel' : `${n} Spiele`} mit Ergebnis oder am Tisch verloren.`,
      optionen: { schutzwort: verein.id }
    };
  }

  async function phase2Zuruecksetzen() {
    if (!turnier) return;
    const schutz = phasenSchutz(duelle);
    const frage = 'Platzierungsduelle zurücksetzen? Die Ergebnisse gehen verloren, die Gruppenphase bleibt erhalten.' + schutz.text;
    if (!(await fragen(frage, 'Zurücksetzen', schutz.optionen))) return;
    const { error } = await supabase.from('partien').delete().eq('turnier_id', turnier.id).eq('phase', 'phase2');
    if (error) return setFehler(error.message);
    const neu = { ...einstellungen };
    delete neu.phase2;
    await supabase.from('turniere').update({ einstellungen: neu }).eq('id', turnier.id);
    sprungNeu();
    setMeldung('Platzierungsduelle zurückgesetzt.');
    await laden();
  }

  // ---------- Gruppen mit KO ----------

  // Einstellungen vor der Auslosung (Gruppenzahl) bzw. vor dem KO-Start
  async function koEinstellen(aenderung: TurnierEinstellungen) {
    await einstellungenSetzen(aenderung);
  }

  const ratingWerte = () => new Map(teilnehmer.map((t) => [t.person_id, t.rating_eingefroren ?? 500]));

  // KO-Baum und Partien abgleichen: ein Spiel bekommt seine Partie, sobald
  // beide Spieler feststehen. Aendert sich ein Ergebnis davor, wechseln die
  // Spieler einer noch nicht begonnenen Folgepartie mit; eine Partie ohne
  // feststehende Spieler entfaellt wieder. Das Notebook der Turnierleitung
  // erledigt das, auch fuer Ergebnisse von den Tablets.
  async function koAbgleichen(liste: TPartie[], fest = koFest) {
    if (!turnier || !fest || turnier.status !== 'laeuft' || !darfLeiten) return;
    const b = koAufloesen(fest, koStaende(liste), raceFuer);
    const werte = ratingWerte();
    const ruhend = (x: TPartie) => !begonnen(x) && x.status !== 'laeuft' && x.tisch_id === null;
    let geaendert = false;
    for (const [i, spiel] of koSpiele(fest.gruppenzahl * fest.weiter).entries()) {
      const m = b[spiel.id];
      const vorhanden = liste.find((x) => x.phase === 'ko' && x.gruppe === spiel.id);
      if (m.bereit && m.p1 && m.p2) {
        const [vA, vB] = vorgabePaar(werte.get(m.p1) ?? 500, werte.get(m.p2) ?? 500, m.race);
        if (!vorhanden) {
          const { error } = await supabase.from('partien').insert({
            verein_id: turnier.verein_id,
            turnier_id: turnier.id,
            disziplin: turnier.disziplin,
            datum: turnier.datum,
            phase: 'ko',
            gruppe: spiel.id,
            runde: KO_RUNDE_NR[spiel.runde],
            paarung: i + 1,
            spieler_a: m.p1,
            spieler_b: m.p2,
            race_to: m.race,
            vorgabe_a: vA,
            vorgabe_b: vB,
            status: 'geplant'
          });
          // 23505: ein zweites Notebook war schneller
          if (error && error.code !== '23505') return setFehler(error.message);
          geaendert = true;
        } else if ((vorhanden.spieler_a !== m.p1 || vorhanden.spieler_b !== m.p2) && ruhend(vorhanden)) {
          await supabase
            .from('partien')
            .update({ spieler_a: m.p1, spieler_b: m.p2, vorgabe_a: vA, vorgabe_b: vB, ergebnis_a: null, ergebnis_b: null, status: 'geplant', beendet: null })
            .eq('id', vorhanden.id);
          geaendert = true;
        }
      } else if (vorhanden && ruhend(vorhanden)) {
        await supabase.from('partien').delete().eq('id', vorhanden.id);
        geaendert = true;
      }
    }
    if (geaendert) {
      const { data } = await supabase.from('partien').select('*').eq('turnier_id', turnier.id).order('runde').order('paarung');
      if (data) setPartien(data.filter(mitSpielern));
    }
  }
  // Doppel-KO wie koAbgleichen: ein Spiel bekommt seine Partie, sobald beide
  // Spieler feststehen; Freilose werden nicht gespielt. Beim Auslosen kommen
  // die gerade eingefrorenen Ratings mit (werte), der Stand ist dann noch alt.
  async function dkoAbgleichen(liste: TPartie[], fest = dkoFest, werte?: Map<string, number>) {
    if (!turnier || !fest || !darfLeiten) return;
    if (!werte && turnier.status !== 'laeuft') return;
    const b = dkoAufloesen(fest.setzliste.length, dkoStartplaetze(fest.setzliste), dkoStaende(liste), raceDkoFuer);
    const ratings = werte ?? ratingWerte();
    const ruhend = (x: TPartie) => !begonnen(x) && x.status !== 'laeuft' && x.tisch_id === null;
    let geaendert = false;
    for (const [i, spiel] of dkoSpiele(fest.setzliste.length).entries()) {
      const m = b[spiel.id];
      const a = m.a.wer;
      const z = m.b.wer;
      const vorhanden = liste.find((x) => x.phase === 'dko' && x.gruppe === spiel.id);
      if (m.bereit && a && z) {
        const [vA, vB] = vorgabePaar(ratings.get(a) ?? 500, ratings.get(z) ?? 500, m.race);
        if (!vorhanden) {
          const { error } = await supabase.from('partien').insert({
            verein_id: turnier.verein_id,
            turnier_id: turnier.id,
            disziplin: turnier.disziplin,
            datum: turnier.datum,
            phase: 'dko',
            gruppe: spiel.id,
            runde: dkoAbschnitt(spiel.id).stufe,
            paarung: i + 1,
            spieler_a: a,
            spieler_b: z,
            race_to: m.race,
            vorgabe_a: vA,
            vorgabe_b: vB,
            status: 'geplant'
          });
          // 23505: ein zweites Notebook war schneller
          if (error && error.code !== '23505') return setFehler(error.message);
          geaendert = true;
        } else if ((vorhanden.spieler_a !== a || vorhanden.spieler_b !== z) && ruhend(vorhanden)) {
          await supabase
            .from('partien')
            .update({ spieler_a: a, spieler_b: z, vorgabe_a: vA, vorgabe_b: vB, ergebnis_a: null, ergebnis_b: null, status: 'geplant', beendet: null })
            .eq('id', vorhanden.id);
          geaendert = true;
        }
      } else if (vorhanden && ruhend(vorhanden)) {
        await supabase.from('partien').delete().eq('id', vorhanden.id);
        geaendert = true;
      }
    }
    if (geaendert && !werte) {
      const { data } = await supabase.from('partien').select('*').eq('turnier_id', turnier.id).order('runde').order('paarung');
      if (data) setPartien(data.filter(mitSpielern));
    }
  }

  abgleichRef.current = async (liste: TPartie[]) => {
    await koAbgleichen(liste);
    await dkoAbgleichen(liste);
  };

  // KO-Runde: Gruppenreihenfolge fixieren, Setzliste bilden, erste Runde
  // anlegen (v74 startKO)
  async function koStarten() {
    if (!turnier || weiter === null) return;
    if (offeneGruppenspiele > 0) {
      return setFehler(`Die KO-Runde kann noch nicht starten: ${offeneGruppenspiele} Gruppenspiele sind nicht beendet.`);
    }
    const reihung: Record<string, string[]> = Object.fromEntries(
      gruppenNamen.map((g) => [g, gruppenTabellen[g].zeilen.map((z) => personVon(z.pos))])
    );
    const zuKlein = gruppenNamen.find((g) => reihung[g].length < weiter);
    if (zuKlein) return setFehler(`Gruppe ${zuKlein} hat nur ${reihung[zuKlein].length} Spieler, es werden aber ${weiter} Qualifikanten benötigt.`);
    const offen = offeneStichkaempfe();
    const frage =
      offen > 0
        ? `In den Gruppen gibt es ${offen} ungeklärte Platzierung(en) (Stichkampf offen). Die angezeigte Reihenfolge wird fixiert. Trotzdem starten?`
        : `KO-Runde mit ${weiter * gruppenNamen.length} Spielern starten? Die Gruppenplätze werden fixiert.`;
    if (!(await fragen(frage, offen > 0 ? 'Trotzdem starten' : 'KO-Runde starten'))) return;
    setArbeitet(true);
    const ko = { seeds: setzliste(reihung, gruppenzahl, weiter), option: paarung, gruppenzahl, weiter, reihung };
    const neu = { ...einstellungen, ko };
    const { error } = await supabase.from('turniere').update({ einstellungen: neu }).eq('id', turnier.id);
    if (error) {
      setArbeitet(false);
      return setFehler(error.message);
    }
    setTurnier({ ...turnier, einstellungen: neu });
    await koAbgleichen(partien, ko);
    setArbeitet(false);
    sprungNeu();
  }

  async function koZuruecksetzen() {
    if (!turnier) return;
    const schutz = phasenSchutz([...koPartien, ...p3Partien]);
    const frage =
      'KO-Runde zurücksetzen? Setzliste und alle KO-Ergebnisse gehen verloren, die Platzierungsspiele ebenso. Die Gruppenphase bleibt erhalten.' +
      schutz.text;
    if (!(await fragen(frage, 'Zurücksetzen', schutz.optionen))) return;
    const { error } = await supabase.from('partien').delete().eq('turnier_id', turnier.id).in('phase', ['ko', 'phase3']);
    if (error) return setFehler(error.message);
    const neu = { ...einstellungen };
    delete neu.ko;
    delete neu.phase3;
    await supabase.from('turniere').update({ einstellungen: neu }).eq('id', turnier.id);
    sprungNeu();
    setMeldung('KO-Runde zurückgesetzt.');
    await laden();
  }

  // Phase 3: Nichtqualifizierte nach Gruppenleistung gereiht, paarweise (v74 startPhase3)
  async function phase3Starten() {
    if (!turnier || !koFest) return;
    const rest = nichtQualifiziert(gruppenListen, koFest.seeds);
    if (rest.length < 2) return setFehler('Für die Platzierungsspiele werden mindestens zwei Spieler benötigt, die die KO-Runde nicht erreicht haben.');
    const abPlatz = koFest.gruppenzahl * koFest.weiter + 1;
    const frage = `Platzierungsspiele starten? Sie spielen die Plätze ${abPlatz} bis ${abPlatz + rest.length - 1} aus (Race to ${race3}).`;
    if (!(await fragen(frage, 'Platzierungsspiele starten'))) return;
    setArbeitet(true);
    const reihung = nachGruppenleistung(rest, leistung, ordnung);
    const werte = ratingWerte();
    const zeilen = phase3Paare(reihung).paare.map(([x, y], i) => {
      const [vA, vB] = vorgabePaar(werte.get(x) ?? 500, werte.get(y) ?? 500, race3);
      return {
        verein_id: turnier.verein_id,
        turnier_id: turnier.id,
        disziplin: turnier.disziplin,
        datum: turnier.datum,
        phase: 'phase3',
        paarung: i + 1,
        spieler_a: x,
        spieler_b: y,
        race_to: race3,
        vorgabe_a: vA,
        vorgabe_b: vB,
        status: 'geplant' as const
      };
    });
    const { error } = await supabase.from('partien').insert(zeilen);
    if (error) {
      setArbeitet(false);
      return setFehler(error.message);
    }
    await einstellungenSetzen({ phase3: { reihung, abPlatz } });
    setArbeitet(false);
    springen('P3');
    await laden();
  }

  async function phase3Zuruecksetzen() {
    if (!turnier) return;
    const schutz = phasenSchutz(p3Partien);
    const frage =
      'Platzierungsspiele zurücksetzen? Die Ergebnisse gehen verloren. Die unteren Plätze werden danach wieder aus der Gruppenwertung berechnet.' +
      schutz.text;
    if (!(await fragen(frage, 'Zurücksetzen', schutz.optionen))) return;
    const { error } = await supabase.from('partien').delete().eq('turnier_id', turnier.id).eq('phase', 'phase3');
    if (error) return setFehler(error.message);
    const neu = { ...einstellungen };
    delete neu.phase3;
    await supabase.from('turniere').update({ einstellungen: neu }).eq('id', turnier.id);
    sprungNeu();
    setMeldung('Platzierungsspiele zurückgesetzt.');
    await laden();
  }

  async function abschliessen() {
    if (!turnier) return;
    if (zwei && !einstellungen.phase2) return setFehler('Zuerst die Platzierungsduelle starten und ausspielen.');
    if (mitKo && !(baum?.fin.fertig && baum.bro.fertig)) return setFehler('Zuerst die KO-Runde bis zum Finale ausspielen.');
    if (dko && !(dkoBaum?.fin.fertig && dkoBaum.p3.fertig)) return setFehler('Zuerst den Doppel-KO bis zum Finale und dem Spiel um Platz 3 ausspielen.');
    if (offeneSpiele > 0) return setFehler(`Es sind noch ${offeneSpiele} Spiele offen.`);
    // Doppel-KO kennt keinen Stichkampf: Gleichstand teilt den Platz
    const offen = mehrgruppig || dko ? [] : tabelle.gleichstaende.filter((g) => !g.entschieden);
    if (offen.length > 0 && !(await fragen('Ein Stichkampf ist noch nicht entschieden. Trotzdem abschließen?'))) return;
    const frage = mitRating
      ? 'Turnier abschließen?\nEndplätze werden gespeichert, das Rating wird neu berechnet.'
      : 'Turnier abschließen?\nEndplätze werden gespeichert.';
    if (!(await fragen(frage, 'Abschließen'))) return;
    setArbeitet(true);
    const plaetze: [string, number][] = zwei
      ? endtabelle.map((z) => [z.wer, z.platz])
      : dko
        ? dkoTabelle.flatMap((z) => (z.wer ? [[z.wer, z.platz] as [string, number]] : []))
      : mitKo
        ? endtabelleMitKo.flatMap((z) => (z.wer ? [[z.wer, z.platz] as [string, number]] : []))
        : tabelle.zeilen.map((z, i) => [aufstellung[z.pos].person_id, i + 1]);
    for (const [personId, platz] of plaetze) {
      await supabase
        .from('turnier_teilnehmer')
        .update({ endplatz: platz })
        .eq('turnier_id', turnier.id)
        .eq('person_id', personId);
    }
    const { error } = await supabase
      .from('turniere')
      .update({
        status: 'beendet',
        teilnehmerzahl: aufstellung.length,
        einstellungen: { ...einstellungen, tvAnsicht: 'results', pausiert: false }
      })
      .eq('id', turnier.id);
    if (error) {
      setArbeitet(false);
      return setFehler(error.message);
    }
    const rating = await supabase.functions.invoke('rating', { body: { verein_id: turnier.verein_id } });
    setArbeitet(false);
    setMeldung(
      // "Turnier abgeschlossen." steht schon neben dem Namen
      !mitRating ? null : rating.error ? 'Das Rating wird heute Nacht neu berechnet.' : 'Rating neu berechnet.'
    );
    await laden();
  }

  // Eingelesene Turniere kommen ohne Rating ins Archiv; hier lassen sie sich
  // nachtraeglich werten. Das Rating rechnet der naechtliche Lauf neu.
  async function ratingWertenUmschalten() {
    if (!turnier) return;
    const { error } = await supabase.from('turniere').update({ rating_werten: !turnier.rating_werten }).eq('id', turnier.id);
    if (error) return setFehler(error.message);
    setMeldung(turnier.rating_werten ? 'Das Turnier zählt nicht mehr fürs Rating.' : 'Das Turnier zählt fürs Rating, ab dem nächtlichen Lauf.');
    await laden();
  }

  async function wiederOeffnen() {
    if (!turnier) return;
    const imWeg = await andererLaufender(supabase, turnier);
    if (imWeg) return setFehler(laeuftSchonText(imWeg));
    if (!(await fragen('Turnier wieder öffnen? Ergebnisse lassen sich dann wieder ändern.', 'Wieder öffnen'))) return;
    const { error } = await supabase.from('turniere').update({ status: 'laeuft' }).eq('id', turnier.id);
    if (error) return setFehler(error.message);
    await laden();
  }

  // ---------- Aufgabe ----------

  // Offene Spiele Aufgegebener kampflos fuer den Gegner werten: Race to : 0,
  // nicht fuers Rating. Geben beide auf, verliert, wer zuerst aufgegeben hat.
  // Danach KO- und Doppel-KO-Baum abgleichen; neue Spiele mit Aufgegebenen
  // kommen ueber den Effekt wieder hierher.
  async function aufgabenAnwenden(liste: TPartie[]) {
    if (!turnier || !darfLeiten || turnier.status !== 'laeuft') return;
    const rang = new Map(aufgaben.map((a, i) => [a.person, i]));
    const offen = liste.filter((p) => unberuehrt(p) && (rang.has(p.spieler_a) || rang.has(p.spieler_b)));
    if (offen.length === 0) return;
    let neu = liste;
    for (const p of offen) {
      const aVerliert = rang.has(p.spieler_a) && (!rang.has(p.spieler_b) || (rang.get(p.spieler_a) ?? 0) < (rang.get(p.spieler_b) ?? 0));
      const race = p.race_to ?? raceTo;
      const werte = {
        ergebnis_a: aVerliert ? 0 : race,
        ergebnis_b: aVerliert ? race : 0,
        status: 'beendet' as const,
        beendet: new Date().toISOString(),
        rating_werten: false,
        rating_grund: 'Aufgabe'
      };
      // Nur, solange kein Tablet die Partie gestartet hat
      const { data, error } = await supabase
        .from('partien')
        .update(werte)
        .eq('id', p.id)
        .eq('status', 'geplant')
        .is('tisch_id', null)
        .select('id');
      if (error) return setFehler(error.message);
      if (data && data.length > 0) neu = neu.map((x) => (x.id === p.id ? { ...x, ...werte } : x));
    }
    // Nichts geaendert (ein Tablet war schneller): frisch laden statt erneut versuchen
    if (neu === liste) return laden();
    setPartien(neu);
    await koAbgleichen(neu);
    await dkoAbgleichen(neu);
  }
  aufgabeRef.current = aufgabenAnwenden;

  const aufgabeVon = (person: string) => aufgaben.find((a) => a.person === person) ?? null;

  async function aufgabeEintragen() {
    if (!turnier || !aufgabeDialog) return;
    const { person, grund } = aufgabeDialog;
    // Ein Spiel am Tisch oder mit Zwischenstand bleibt, wie es ist
    const amTisch = partien.filter((p) => (p.spieler_a === person || p.spieler_b === person) && !unberuehrt(p) && !beendetBei(p));
    setAufgabeDialog(null);
    if (amTisch.length > 0) {
      return setFehler(
        `${anzeige(person)} spielt gerade oder hat ein Spiel mit Zwischenstand. Erst am Tablet beenden oder im Spielplan zurücksetzen, dann die Aufgabe eintragen.`
      );
    }
    setFehler(null);
    await einstellungenSetzen({
      aufgaben: [
        ...aufgaben.filter((a) => a.person !== person),
        { person, zeit: new Date().toISOString(), ...(grund.trim() ? { grund: grund.trim() } : {}) }
      ]
    });
    setMeldung(`Aufgabe von ${anzeige(person)} eingetragen. Die offenen Spiele zählen kampflos für die Gegner.`);
  }

  // Aufgabe zuruecknehmen: Die kampflosen Spiele werden wieder offen, solange
  // ihre Folgespiele (KO, Doppel-KO) noch nicht begonnen haben
  async function aufgabeZuruecknehmen(person: string) {
    if (!turnier) return;
    const kampflos = partien.filter((p) => p.rating_grund === 'Aufgabe' && (p.spieler_a === person || p.spieler_b === person));
    if (kampflos.some((p) => koGesperrt(p) || dkoGesperrt(p))) {
      return setFehler('Ein Folgespiel eines kampflosen Spiels hat schon begonnen. Die Aufgabe lässt sich nicht mehr zurücknehmen.');
    }
    const frage = `Aufgabe von ${anzeige(person)} zurücknehmen?${
      kampflos.length > 0 ? `\n${kampflos.length === 1 ? '1 kampfloses Spiel wird' : `${kampflos.length} kampflose Spiele werden`} wieder offen.` : ''
    }`;
    if (!(await fragen(frage, 'Zurücknehmen'))) return;
    setArbeitet(true);
    await einstellungenSetzen({ aufgaben: aufgaben.filter((a) => a.person !== person) });
    const offen = { ergebnis_a: null, ergebnis_b: null, status: 'geplant' as const, beendet: null, rating_werten: true, rating_grund: null };
    for (const p of kampflos) {
      const { error } = await supabase.from('partien').update(offen).eq('id', p.id).eq('rating_grund', 'Aufgabe');
      if (error) {
        setArbeitet(false);
        return setFehler(error.message);
      }
    }
    const liste = partien.map((x) => (kampflos.some((k) => k.id === x.id) ? { ...x, ...offen } : x));
    setPartien(liste);
    await koAbgleichen(liste);
    await dkoAbgleichen(liste);
    setArbeitet(false);
    setMeldung(`Aufgabe von ${anzeige(person)} zurückgenommen.`);
    await laden();
  }

  // Auslosung zuruecknehmen, solange kein Spiel begonnen hat: Spielplan,
  // Startnummern, ausgeloste Gruppen und eingefrorene Ratings fallen weg, das
  // Turnier steht wieder auf "in Vorbereitung". Teilnehmer, feste Setzungen,
  // Race und Ausschreibung bleiben.
  async function auslosungZuruecknehmen() {
    if (!turnier) return;
    const frage =
      `Auslosung von „${turnier.name}“ zurücknehmen?\nDer Spielplan (${partien.length} Spiele, keins begonnen) und die Startnummern werden gelöscht. ` +
      'Das Turnier steht danach wieder auf „in Vorbereitung“; Teilnehmer, Setzungen und Race bleiben.';
    if (!(await fragen(frage, 'Zurücknehmen'))) return;
    setArbeitet(true);
    setFehler(null);
    // Frisch nachsehen: Hat inzwischen ein Tablet ein Spiel gestartet, bleibt alles
    const { data: aktuell, error: lesefehler } = await supabase.from('partien').select('*').eq('turnier_id', turnier.id);
    if (lesefehler || !aktuell) {
      setArbeitet(false);
      return setFehler(lesefehler?.message ?? 'Spielplan nicht lesbar.');
    }
    if (!aktuell.every(unberuehrt)) {
      setArbeitet(false);
      await laden();
      return setFehler('Inzwischen hat ein Spiel begonnen. Die Auslosung lässt sich nicht mehr zurücknehmen.');
    }
    const schritte = [
      () => supabase.from('partien').delete().eq('turnier_id', turnier.id),
      () =>
        supabase
          .from('turnier_teilnehmer')
          .update({ startnummer: null, rating_eingefroren: null, rating_quelle: null })
          .eq('turnier_id', turnier.id),
      // Ausgeloste Gruppen fallen weg, feste Setzungen bleiben
      () => supabase.from('turnier_teilnehmer').update({ gruppe: null }).eq('turnier_id', turnier.id).eq('gesetzt', false),
      () => {
        const neu = { ...einstellungen };
        for (const k of ['dko', 'ko', 'phase2', 'phase3', 'handReihenfolge', 'tausch', 'nachgetragen', 'aufgaben', 'beginn', 'tvAnsicht', 'tvLiveGewechselt', 'pausiert'] as const) {
          delete neu[k];
        }
        return supabase.from('turniere').update({ status: 'geplant', eingefroren_am: null, teilnehmerzahl: null, einstellungen: neu }).eq('id', turnier.id);
      }
    ];
    for (const schritt of schritte) {
      const { error } = await schritt();
      if (error) {
        setArbeitet(false);
        await laden();
        return setFehler(error.message);
      }
    }
    setArbeitet(false);
    setMeldung('Auslosung zurückgenommen. Das Turnier steht wieder auf „in Vorbereitung“.');
    await laden();
  }

  async function loeschen() {
    if (!turnier || !verein) return;
    const zusatz =
      partien.length > 0
        ? `\n\n${partien.length} Partien gehen mit verloren.${turnier.rating_werten ? ' Danach das Rating neu berechnen.' : ''}`
        : '';
    if (!(await fragen(`„${turnier.name}“ mit allen Teilnehmern und Partien löschen?${zusatz}`, 'Löschen', { schutzwort: verein.id }))) return;
    const { error } = await supabase.from('turniere').delete().eq('id', turnier.id);
    if (error) return setFehler(error.message);
    zurueck();
  }

  // ---------- Anzeige ----------

  const teilnehmerIds = new Set(teilnehmer.map((t) => t.person_id));
  const vorschlaege =
    suche.trim().length > 0
      ? personen
          .filter((p) => p.status !== 'ausgetreten' && !teilnehmerIds.has(p.id))
          .filter((p) => `${p.vorname} ${p.nachname} ${p.anzeigename ?? ''}`.toLowerCase().includes(suche.toLowerCase()))
          .sort((a, b) => personName(a).localeCompare(personName(b), 'de'))
          .slice(0, 8)
      : [];

  const alleFertig = partien.length > 0 && offeneSpiele === 0;
  const zeilenDerAbschnitte = [...new Set(abschnitte.map((a) => a.zeile))];
  // Gruppenplaetze fixiert (Phase 2 oder KO-Runde gestartet)
  const fixiert = Boolean(einstellungen.phase2 || koFest);
  // Offene Stichkaempfe je Gruppe, sobald deren Spiele beendet sind (Hinweis
  // oben im Spielplan, gruen als naechster Schritt; dieselben am Fernseher)
  const stichkaempfe =
    turnier.status !== 'laeuft' || !(turnier.modus === 'einzelgruppe' || mehrgruppig)
      ? []
      : stichkaempfeDerTabellen(
          mehrgruppig
            ? gruppenNamen.map((g) => ({ gruppe: g, gleichstaende: gruppenTabellen[g].gleichstaende, fertig: offenInGruppe(g) === 0 && !fixiert }))
            : [{ gruppe: null, gleichstaende: tabelle.gleichstaende, fertig: alleFertig }]
        );
  const zurTabelle = (gruppe: string | null) =>
    document.getElementById(gruppe ? `tabelle-${gruppe}` : 'tabelle-gesamt')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const feld =koFest ? koFest.gruppenzahl * koFest.weiter : (weiter ?? 0) * gruppenzahl;
  // Alle Races, die in diesem Turnier tatsaechlich gespielt werden
  const hinweisKurzesRace = kurzesRaceHinweis([
    raceTo,
    ...(zwei ? [race2] : []),
    ...(mitKo
      ? [
          ...(feld >= 16 ? [raceFuer('R16')] : []),
          ...(feld >= 8 ? [raceFuer('QF')] : []),
          ...(feld >= 4 ? [raceFuer('SF')] : []),
          raceFuer('FIN'),
          race3
        ]
      : []),
    ...(dko ? (['G', 'V', 'VF', 'HF', 'FIN'] as DkoArt[]).map(raceDkoFuer) : [])
  ]);
  const nichtImKo = koFest ? nichtQualifiziert(gruppenListen, koFest.seeds) : [];
  const offenP3 = p3Partien.filter((x) => !beendetBei(x)).length;

  // Markierte Teilnehmer: gemeinsame Partie, Abschnitte des einzelnen Spielers
  const abschnittVon = (p: TPartie) => abschnitte.find((a) => a.partien.some((x) => x.id === p.id));
  const paar = markiert.length === 2 ? gemeinsamePartie(partien, markiert[0], markiert[1]) : null;
  const abschnitteDesMarkierten =
    markiert.length === 1
      ? abschnitte.flatMap((a) => {
          const p = a.partien.find((x) => x.spieler_a === markiert[0] || x.spieler_b === markiert[0]);
          return p ? [{ a, p }] : [];
        })
      : [];
  // Ankreuzen; bei zwei Markierten springt der Spielplan zu ihrer Partie
  function markieren(id: string) {
    const neu = markierungUmschalten(markiert, id);
    setMarkiert(neu);
    setOffeneMarkiert(false);
    const gefunden = neu.length === 2 ? gemeinsamePartie(partien, neu[0], neu[1]) : null;
    const ziel = gefunden ? abschnittVon(gefunden) : undefined;
    if (ziel) springen(ziel.schluessel);
  }
  const abschnittKurz = (a: { zeile: string; titel: string }) =>
    istGruppenzeile(a.zeile) ? `Gruppe ${a.zeile}, ${a.titel}` : a.titel;

  // Offene Spiele markieren: alle noch nicht beendeten, je Abschnitt; KO-Spiele
  // ohne beide Spieler warten noch und werden so benannt
  const nichtBeendet = partien.filter((p) => !beendetBei(p));
  const offenMarkiert = offeneMarkiert && nichtBeendet.length > 0;
  const wartetAufSpieler = (p: TPartie) => !p.spieler_a || !p.spieler_b;
  const offeneAbschnitte = abschnitte.flatMap((a) => {
    const offen = a.partien.filter((p) => !beendetBei(p));
    return offen.length > 0 ? [{ a, anzahl: offen.length, wartet: offen.every(wartetAufSpieler) }] : [];
  });
  function offeneUmschalten(an: boolean) {
    setOffeneMarkiert(an);
    if (!an) return;
    setMarkiert([]);
    const ziel = offeneAbschnitte.find((x) => !x.wartet) ?? offeneAbschnitte[0];
    if (ziel) springen(ziel.a.schluessel);
  }

  // Wer in einer Runde spielfrei ist
  const spielfreiVon = (aktiv: (typeof abschnitte)[number]) => {
    if (aktiv.zeile === 'P2') {
      const p2 = einstellungen.phase2;
      return p2 ? phase2Paare(p2.A, p2.B).spielfrei.map(anzeige).join(', ') : '';
    }
    if (aktiv.zeile === 'P3') {
      const solo = einstellungen.phase3 ? phase3Paare(einstellungen.phase3.reihung).solo : null;
      return solo ? anzeige(solo) : '';
    }
    if (aktiv.zeile === 'KO' || DKO_ZEILEN.includes(aktiv.zeile)) return '';
    const kreis = aktiv.zeile ? (gruppen[aktiv.zeile] ?? []) : aufstellung.map((_, i) => i);
    if (kreis.length % 2 === 0) return '';
    const spielen = new Set(aktiv.partien.flatMap((p) => [p.spieler_a, p.spieler_b]));
    return kreis
      .map((pos) => aufstellung[pos].person_id)
      .filter((id) => !spielen.has(id))
      .map(anzeige)
      .join(', ');
  };
  // Farbige Marke im Kopf jeder Runde
  const rundenMarke = (a: (typeof abschnitte)[number]) =>
    istGruppenzeile(a.zeile) ? `Gruppe ${a.zeile} · ${a.titel}` : a.titel;

  // Setzungen vor der Auslosung
  const gesetztVorher = gesetztKarte();
  const zuviel = mehrgruppig ? zuVieleGesetzt(teilnehmer.length, gesetztVorher, gruppenNamen) : [];
  const ziel = zielGroessen(teilnehmer.length, gruppenNamen);
  const teilnehmerOk = dko
    ? teilnehmer.length >= DKO_MIN && teilnehmer.length <= DKO_MAX
    : mehrgruppig
    ? teilnehmer.length >= grenzen[0] &&
      teilnehmer.length <= grenzen[1] &&
      zuviel.length === 0 &&
      (!mitKo || weiter !== null)
    : teilnehmer.length >= 3;
  const zuWenige = teilnehmer.length < (dko ? DKO_MIN : mehrgruppig ? grenzen[0] : 3);
  // Zeitschaetzung im Kopf, Schaetzung vor der Auslosung, Zaehler mit kommenden Partien
  const zeitStand = turnier.quelle !== 'import' ? zeitDaten() : null;
  const dauerVorStart =
    teilnehmerOk && !modusOffen && turnier.status === 'geplant'
      ? prognose(kommendePartien(geplanteRaces()), null, null, vereinstempo())
      : null;
  const zaehler = mitKommenden(spielZaehler(partien, beendetBei), turnier.quelle !== 'import' ? kommendeRaces().length : 0);

  // Naechster Schritt gruen hinterlegt (faellig), immer nur einer. Die
  // Platzierungsspiele bei Gruppen mit KO sind freiwillig und bleiben ohne.
  // Vor der Auslosung: Teilnehmer, Disziplin (erst die Auswahl, dann der Knopf),
  // Modus, Auslosen. Im Fenster "Anwesende ankreuzen" gilt dessen eigenes Gruen.
  const naechsterSchritt: 'gast' | 'teilnehmer' | 'disziplinwahl' | 'disziplin' | 'modus' | 'auslosen' | 'stichkampf' | 'duelle' | 'ko' | 'abschliessen' | null =
    !bearbeitbar || ungespeichert || ankreuzen
      ? null
      : stichkaempfe.length > 0
        ? 'stichkampf'
        : turnier.status === 'geplant'
        ? gastName.trim()
          ? 'gast'
          : disziplinOffen && festDisziplin
            ? 'disziplin'
            : zuWenige
              ? 'teilnehmer'
              : disziplinOffen
                ? 'disziplinwahl'
                : modusOffen
                  ? 'modus'
                  : teilnehmerOk
                    ? 'auslosen'
                    : null
        : turnier.status !== 'laeuft'
          ? null
          : zwei && !einstellungen.phase2
            ? offeneGruppenspiele === 0 ? 'duelle' : null
            : mitKo && !koFest
              ? offeneGruppenspiele === 0 && weiter !== null ? 'ko' : null
              : offeneSpiele === 0 && (!mitKo || Boolean(baum?.fin.fertig && baum.bro.fertig)) && (!dko || Boolean(dkoBaum?.fin.fertig && dkoBaum.p3.fertig))
                ? 'abschliessen'
                : null;
  const faellig = (schritt: typeof naechsterSchritt) => (naechsterSchritt === schritt ? 'faellig' : undefined);

  const tabellenname = (pos: number) => anzeige(aufstellung[pos]?.person_id ?? '');

  // Nachtragen: Zwei Gruppen in die kleinere Gruppe (sonst A), Gruppen mit KO
  // in eine Gruppe mit Freilos, Einzelgruppe bis 12 Spieler (v60, v64, v74)
  const nachtragZiele = zwei
    ? [gruppen.A.length > gruppen.B.length ? 'B' : 'A']
    : mitKo
      ? gruppenNamen.filter((g) => (gruppen[g]?.length ?? 0) % 2 === 1)
      : [''];
  const nachtragMoeglich =
    bearbeitbar &&
    turnier.status === 'laeuft' &&
    !dko &&
    aufstellung.length < (zwei ? ZWEI_GRUPPEN_MAX : mitKo ? KO_MAX : 12) &&
    !(zwei && einstellungen.phase2) &&
    !(mitKo && koFest) &&
    nachtragZiele.length > 0;
  const nachtragVorschlaege = nachtrag
    ? personen
        .filter((x) => x.status !== 'ausgetreten' && !teilnehmer.some((t) => t.person_id === x.id))
        .filter((x) =>
          nachtrag.suche.trim()
            ? `${x.vorname} ${x.nachname} ${x.anzeigename ?? ''}`.toLowerCase().includes(nachtrag.suche.toLowerCase())
            : false
        )
        .sort((a, b) => personName(a).localeCompare(personName(b), 'de'))
        .slice(0, 8)
    : [];

  // Block unter dem festen Kopf: Turnierart, seltene Hinweise, Pausenhinweis
  const kopfRest = Boolean(
    (darfLeiten && turnierarten.length > 0) ||
      einstellungen.art ||
      (disziplinOffen && turnier.status === 'geplant') ||
      (mitRating && !turnier.rating_werten) ||
      (va.aktiv && turnier.quelle !== 'import' && hinweisKurzesRace) ||
      (einstellungen.pausiert && turnier.status === 'laeuft')
  );

  return (
    <div className="einspaltig">
      {/* Feste Leiste: Name, Stand und Knoepfe bleiben beim Scrollen oben; dazu
          Verwerfen/Speichern der Ausschreibung (AusschreibungBlock setzt sie per
          Portal in ausschreibungZiel) und die Meldungen */}
      <section className="block festerkopf">
        <button type="button" title={`Zurück zur Seite „${zurueckText}“`} className="zurueck" onClick={zurueck}>
          ← {zurueckText}
        </button>
        <div className="bearbeitenkopf kopf-umbruch">
          <h2>
            {turnier.name}{' '}
            {turnier.status === 'beendet' ? (
              <span className="meldung kopfstatus">Turnier abgeschlossen.</span>
            ) : (
              <>
                <span className={`marke ${turnier.status === 'laeuft' ? 'livelaeuft' : ''}`}>{STATUS_TEXT[turnier.status]}</span>
                {turnier.status === 'laeuft' && einstellungen.pausiert && (
                  <span className="pausiertmarke" title="An den Tablets lässt sich kein neues Spiel starten, bis du auf Fortsetzen klickst.">(pausiert)</span>
                )}
              </>
            )}
          </h2>
          <div className="knopfpaar">
            <span className="knopfpaar" ref={setAusschreibungZiel} />
            {aendern && bearbeitbar && turnier.status === 'geplant' && (
              <button
                type="button"
                title="Name, Datum, Disziplin, Modus, Race to, Vorgabe, Serie und Rating ändern. Geht bis zur Auslosung."
                onClick={() => {
                  void (async () => {
                    if (await wechsel()) aendern();
                  })();
                }}
              >
                Ändern
              </button>
            )}
            {((mitKo && koFest) || (dko && dkoFest)) && (
              <button
                type="button"
                title="Zeigt den Turnierbaum: wer woher kommt, Ergebnisse, Sieger und laufende Spiele. Nur zum Ansehen; was der Fernseher zeigt, ändert sich dadurch nicht."
                onClick={() => setBaumOffen(true)}
              >
                Turnierbaum
              </button>
            )}
            {bearbeitbar && turnier.status === 'laeuft' && (
              <button type="button" title={einstellungen.pausiert ? 'An den Tablets lassen sich wieder neue Spiele starten.' : 'An den Tablets lässt sich kein neues Spiel starten, laufende Spiele gehen weiter.'} onClick={() => void einstellungenSetzen({ pausiert: !einstellungen.pausiert })}>
                {einstellungen.pausiert ? 'Fortsetzen' : 'Pausieren'}
              </button>
            )}
            {turnier.quelle !== 'import' && turnier.status !== 'geplant' && (
              <button type="button" title="Erstellt den Turnierbericht als PDF zum Drucken oder Weitergeben." onClick={berichtErzeugen}>
                Turnierbericht (PDF)
              </button>
            )}
            {turnier.status === 'beendet' && DATEI_MODI.includes(turnier.modus) && (
              <button type="button" title="Das Turnier mit Endplätzen und allen Partien als Datei für TurnierPilot oder einen anderen Verein herunterladen. Spieler stehen darin nur mit ihren Namen." onClick={turnierDateiErzeugen}>
                Turnier-Datei herunterladen
              </button>
            )}
            {mitRating && darfLeiten && turnier.quelle === 'import' && (
              <button type="button" title={turnier.rating_werten ? 'Nimmt die Partien dieses Turniers aus dem Vereins-Rating.' : 'Lässt die Partien dieses Turniers ins Vereins-Rating eingehen, ab dem nächtlichen Lauf.'} onClick={() => void ratingWertenUmschalten()}>
                {turnier.rating_werten ? 'Nicht fürs Rating werten' : 'Fürs Rating werten'}
              </button>
            )}
            {bearbeitbar && turnier.status === 'laeuft' && (
              <button type="button" title="Beendet das Turnier und sperrt die Ergebnisse. Zählt es fürs Rating, wird das Rating neu berechnet." onClick={() => void abschliessen()} disabled={arbeitet} className={faellig('abschliessen')}>
                Abschließen
              </button>
            )}
            {istAdmin && turnier.status === 'beendet' && turnier.quelle !== 'import' && (
              <button type="button" title="Öffnet das Turnier wieder, damit sich Ergebnisse ändern lassen." onClick={() => void wiederOeffnen()}>
                Wieder öffnen
              </button>
            )}
            {bearbeitbar && turnier.status === 'laeuft' && turnier.quelle !== 'import' && partien.every(unberuehrt) && (
              <button
                type="button"
                className="gefahrknopf"
                title="Nimmt die Auslosung zurück, solange noch kein Spiel begonnen hat: Spielplan und Startnummern werden gelöscht, das Turnier steht wieder auf „in Vorbereitung“. Danach lassen sich Spieler nachtragen oder entfernen und neu auslosen."
                onClick={() => void auslosungZuruecknehmen()}
                disabled={arbeitet}
              >
                Auslosung zurücknehmen
              </button>
            )}
            {/* In Vorbereitung darf die Turnierleitung loeschen, danach nur der Vereins-Admin */}
            {(turnier.status === 'geplant' ? bearbeitbar : istAdmin) && (
              <span className="loeschgruppe">
                <button type="button" title="Löscht das Turnier mit allen Partien. Vorher kommt eine Rückfrage mit dem Schutzwort." className="gefahrknopf" onClick={() => void loeschen()}>
                  Turnier löschen
                </button>
              </span>
            )}
          </div>
        </div>
        {/* Fest im Kopf: links Spielweise mit Zeitangabe, Fortschritt und die TV-Auswahl,
            rechts Live, Chat und der oeffentliche Link */}
        <div className="kopfunten">
          <div>
        <p className="hinweis kopfinfo">
          <span>
          {new Date(`${turnier.datum}T12:00:00`).toLocaleDateString('de-DE', {
            weekday: 'short',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric'
          })}{' '}
          · {disziplinOffen ? 'Disziplin offen' : DISZIPLIN_TEXT[turnier.disziplin]} ·{' '}
          {modusOffen ? 'Modus nach Teilnehmerzahl' : MODUS_TEXT[turnier.modus]}
          {turnier.quelle !== 'import' &&
            (modusOffen
              ? ` · Race to ${raceTo}`
              : zwei
              ? ` · Race to ${raceTo}, Duelle Race to ${race2}`
              : mitKo
                ? ` · Race to ${raceTo}, KO ${raceFuer('QF')}/${raceFuer('SF')}/${raceFuer('FIN')}`
                : ` · Race to ${raceTo}`)}
          {va.aktiv && ` · Vorgabe ${va.staerke} %${va.obergrenze > 0 ? `, höchstens ${va.obergrenze}` : ''}`}
          </span>
          {/* Worauf die Schaetzung beruht, steht im Tooltip */}
          {zeitStand && prognoseText(zeitStand) && <span title={prognoseZusatz(zeitStand) || undefined}>{prognoseText(zeitStand)}</span>}
        </p>
        {/* Balken so breit wie die Zaehlerzeile darunter */}
        {turnier.quelle !== 'import' && turnier.status === 'laeuft' && partien.length > 0 && (
          <div className="fortschrittblock">
          <div
            className="spielfortschritt"
            role="progressbar"
            aria-label="Turnierfortschritt"
            aria-valuemin={0}
            aria-valuemax={zaehler.gesamt}
            aria-valuenow={zaehler.beendet}
            title="Dunkel: beendete Partien, hell: laufende. Noch nicht angesetzte Duelle und KO-Spiele zählen mit."
          >
            <span className="fertig" style={{ width: `${(zaehler.beendet / zaehler.gesamt) * 100}%` }} />
            <span className="laeuft" style={{ width: `${(zaehler.laufen / zaehler.gesamt) * 100}%` }} />
          </div>
          <p className="hinweis">
            {spielZaehlerText(zaehler)}
            {nichtBeendet.length > 0 && (
              <label
                className="offenemarkieren"
                title="Hebt alle noch nicht beendeten Spiele im Spielplan hervor (auch laufende) und springt zum ersten. Hebt eine Spieler-Markierung auf; ein Spieler-Häkchen hebt diese Markierung wieder auf."
              >
                <input type="checkbox" checked={offenMarkiert} onChange={(e) => offeneUmschalten(e.target.checked)} /> offene markieren
              </label>
            )}
          </p>
          </div>
        )}
        {darfLeiten && turnier.quelle !== 'import' && turnier.status !== 'geplant' && (
          <TvZeile
            vereinId={turnier.verein_id}
            optionen={[
              ['auslosung', 'Auslosung'],
              ['live', 'Live-Tische'],
              ...(mitLiveNaechste(aktiveTische) ? ([['livenaechste', 'Live + Nächste']] as const) : []),
              ['naechste', 'Nächste Spiele'],
              // Gruppenturniere: Gruppenstand ab dem Start, Endplaetze sobald Duelle bzw. KO-Runde angesetzt sind
              ...(mehrgruppig ? ([['gruppenstand', 'Gruppenstand']] as const) : []),
              ...((zwei && einstellungen.phase2) || (mitKo && koFest) || (dko && dkoFest)
                ? ([['endplaetze', turnier.status === 'beendet' ? 'Endplätze' : 'Endplätze (vorläufig)']] as const)
                : []),
              // Doppel-KO ab der Auslosung, Gruppen mit KO ab dem KO-Start
              ...((mitKo && koFest) || (dko && dkoFest) ? ([['turnierbaum', 'Turnierbaum']] as const) : []),
              ['results', 'Ergebnis']
            ]}
            aktiv={einstellungen.tvAnsicht ?? 'live'}
            setzen={(wert) => void einstellungenSetzen({ tvAnsicht: wert })}
            laeuftNoch={turnier.status === 'beendet' ? undefined : 'Das Turnier läuft noch.'}
          />
        )}
          </div>
          <div className="kopfrechts">
          {bearbeitbar && turnier.quelle !== 'import' && turnier.status !== 'beendet' && (
            <LiveSchalter an={einstellungen.live !== false} schalten={(an) => void einstellungenSetzen({ live: an })} />
          )}
          {bearbeitbar && turnier.quelle !== 'import' && turnier.status !== 'beendet' && vereinsEinstellungen(verein?.einstellungen).chat && (
            <ChatSchalter
              an={einstellungen.chat === true}
              gesperrt={einstellungen.live === false}
              schalten={(an) => void einstellungenSetzen({ chat: an })}
            />
          )}
          {bearbeitbar && turnier.quelle !== 'import' && turnier.status !== 'beendet' && (
            <OeffentlicherLink turnierId={turnier.id} vereinId={turnier.verein_id} turnierDatum={turnier.datum} />
          )}
          </div>
        </div>
        <div ref={setMeldungsZiel} />
        {fehler && <p className="fehler">{fehler}</p>}
        {meldung && <p className="meldung">{meldung}</p>}
      </section>

      {kopfRest && (
      <section className="block">
        <div className="bearbeitenkopf">
          <div>
            {darfLeiten && (turnierarten.length > 0 || einstellungen.art) ? (
              <label className="artwahl" title={`Die Turnierart ändern. Gespielt und gewertet wird wie bisher.${artenTipp ? `\n\n${artenTipp}` : ''}`}>
                <span className="hinweis">Turnierart</span>
                <select
                  value={einstellungen.art ?? ''}
                  onChange={(e) => void einstellungenSetzen({ art: e.target.value || undefined })}
                >
                  <option value="">keine</option>
                  {[...new Set([...turnierarten, ...(einstellungen.art ? [einstellungen.art] : [])])].map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              einstellungen.art && <p className="hinweis">Turnierart: {einstellungen.art}</p>
            )}
            {disziplinOffen && turnier.status === 'geplant' && (
              <div className="zeile">
                <span className="hinweis">Disziplin noch offen – vor der Auslosung festlegen.</span>
                {darfLeiten && (
                  <>
                    <select
                      aria-label="Disziplin"
                      className={faellig('disziplinwahl')}
                      value={festDisziplin}
                      onChange={(e) => setFestDisziplin(e.target.value as typeof festDisziplin)}
                    >
                      <option value="">Disziplin wählen</option>
                      <option value="8-ball">8-Ball</option>
                      <option value="9-ball">9-Ball</option>
                      <option value="10-ball">10-Ball</option>
                    </select>
                    <button
                      type="button"
                      className={faellig('disziplin')}
                      title="Legt die Disziplin dieses Turniers fest. Danach lässt es sich auslosen."
                      disabled={!festDisziplin}
                      onClick={() => void disziplinFestlegen()}
                    >
                      Disziplin festlegen
                    </button>
                  </>
                )}
              </div>
            )}
            {mitRating && !turnier.rating_werten && (
              <p className="hinweis">
                {turnier.quelle === 'import'
                  ? 'Keine Partie dieses Turniers zählt fürs Rating. Mit „Fürs Rating werten“ oben zählen sie ab dem nächtlichen Lauf.'
                  : 'Keine Partie dieses Turniers zählt fürs Rating. So wurde es beim Anlegen des Turniers festgelegt.'}
              </p>
            )}
            {va.aktiv && turnier.quelle !== 'import' && hinweisKurzesRace && (
              <p className="hinweis">{hinweisKurzesRace}</p>
            )}
          </div>
        </div>
        {einstellungen.pausiert && turnier.status === 'laeuft' && (
          <div className="pausehinweis">
            <strong>Turnier pausiert.</strong> An den Tablets kann kein neues Spiel gestartet werden; laufende Spiele gehen
            weiter.
            {bearbeitbar && (
              <button type="button" title="An den Tablets lassen sich wieder neue Spiele starten." className="klein" onClick={() => void einstellungenSetzen({ pausiert: false })}>
                Fortsetzen
              </button>
            )}
          </div>
        )}
      </section>
      )}

      {darfLeiten && turnier.status === 'geplant' && turnier.quelle !== 'import' && (
        <AusschreibungBlock
          knopfZiel={ausschreibungZiel}
          meldungsZiel={meldungsZiel}
          daten={{
            verein: verein?.name ?? '',
            name: turnier.name,
            datum: turnier.datum,
            art: einstellungen.art,
            spielweise: [
              disziplinOffen ? 'Disziplin wird am Spieltag festgelegt' : DISZIPLIN_TEXT[turnier.disziplin],
              modusOffen ? 'Modus nach Teilnehmerzahl' : MODUS_TEXT[turnier.modus],
              modusOffen
                ? `Race to ${raceTo}`
                : zwei
                ? `Race to ${raceTo}, Duelle Race to ${race2}`
                : mitKo
                  ? `Race to ${raceTo}, KO ${raceFuer('QF')}/${raceFuer('SF')}/${raceFuer('FIN')}`
                  : `Race to ${raceTo}`,
              ...(va.aktiv ? ['mit Vorgabe'] : [])
            ].join(' · '),
            eingetragen: teilnehmer.map((t) => anzeige(t.person_id)).sort((a, b) => a.localeCompare(b, 'de'))
          }}
          link={anmeldeLink(window.location.href, turnier.id)}
          gespeichert={einstellungen.ausschreibung ?? {}}
          speichern={async (a) => {
            const { error } = await supabase
              .from('turniere')
              .update({ einstellungen: { ...einstellungen, ausschreibung: a } })
              .eq('id', turnier.id);
            if (error) {
              setFehler(error.message);
              return false;
            }
            setTurnier({ ...turnier, einstellungen: { ...einstellungen, ausschreibung: a } });
            return true;
          }}
        />
      )}

      {/* Nur zwischen Auslosung und dem ersten gestarteten Spiel */}
      {darfLeiten && turnier.status === 'laeuft' && partien.every(unberuehrt) && turnier.quelle !== 'import' && aufstellung.length > 0 && (
        <AuslosungTeilen
          ratingErlaubt={mitRating}
          daten={{
            name: turnier.name,
            datum: turnier.datum,
            uhrzeit: einstellungen.ausschreibung?.uhrzeit,
            spielweise: [
              DISZIPLIN_TEXT[turnier.disziplin],
              MODUS_TEXT[turnier.modus],
              zwei
                ? `Race to ${raceTo}, Duelle Race to ${race2}`
                : mitKo
                  ? `Race to ${raceTo}, KO ${raceFuer('QF')}/${raceFuer('SF')}/${raceFuer('FIN')}`
                  : `Race to ${raceTo}`,
              ...(va.aktiv ? [`Vorgabe ${va.staerke} %`] : [])
            ].join(' · '),
            gruppen: (mehrgruppig ? gruppenNamen : [null]).map((g) => ({
              name: g,
              spieler: aufstellung
                .filter((t) => g === null || t.gruppe === g)
                .map((t) => ({ nr: t.startnummer ?? 0, name: anzeige(t.person_id), rating: t.rating_eingefroren })),
              ersteRunde: gruppenPartien
                .filter((p) => p.runde === 1 && (g === null || p.gruppe === g))
                .sort(nachPaarung)
                .map((p) => ({ a: anzeige(p.spieler_a), b: anzeige(p.spieler_b), vorgabeA: p.vorgabe_a, vorgabeB: p.vorgabe_b }))
            }))
          }}
        />
      )}

      {turnier.quelle === 'import' ? (
        <>
          <Altturnier teilnehmer={teilnehmer} partien={partien} anzeige={anzeige} />
          {darf('vereinsadmin', 'sportwart') && turnier.status === 'beendet' && (
            <SpielerErsetzen
              turnierId={turnier.id}
              teilnehmer={teilnehmer.map((t) => t.person_id)}
              personen={personen}
              anzeige={anzeige}
              fertig={laden}
            />
          )}
        </>
      ) : turnier.status === 'geplant' ? (
        <section className="block">
          <h2>Teilnehmer ({teilnehmer.length})</h2>
          <table className="tabelle kompakt">
            <tbody>
              {[...teilnehmer]
                .sort((a, b) => anzeige(a.person_id).localeCompare(anzeige(b.person_id), 'de'))
                .map((t) => {
                  const r = ratingVon(t.person_id);
                  return (
                    <tr key={t.person_id}>
                      <td>
                        {anzeige(t.person_id)}
                        {person(t.person_id)?.status === 'gast' && <span className="marke">Gast</span>}
                      </td>
                      {mitRating && (
                        <td className="rechts">
                          {QUELLE_KURZ[r.quelle] && <span className={`marke vorne quelle-${r.quelle}`}>{QUELLE_KURZ[r.quelle]}</span>}
                          {r.wert}
                        </td>
                      )}
                      {dko && (() => {
                        const rang = (einstellungen.dkoGesetzt ?? []).indexOf(t.person_id) + 1;
                        return (
                          <td className="rechts">
                            {bearbeitbar ? (
                              <select
                                title="Setzrang, z. B. Platz 1 bis 4 der Vorjahresmeisterschaft (BLVN-STO Pool 3.3). Gesetzte stehen im Baum weit auseinander und bekommen zuerst die Freilose; wer auf „–“ steht, wird zugelost."
                                value={rang > 0 ? String(rang) : ''}
                                onChange={(e) => void dkoSetzen(t.person_id, e.target.value ? Number(e.target.value) : null)}
                              >
                                <option value="">–</option>
                                {Array.from({ length: 8 }, (_, i) => (
                                  <option key={i} value={i + 1}>
                                    gesetzt {i + 1}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              rang > 0 && `gesetzt ${rang}`
                            )}
                          </td>
                        );
                      })()}
                      {mehrgruppig && (
                        <td className="rechts">
                          {bearbeitbar ? (
                            <select
                              title="Fest in eine Gruppe setzen; wer auf „–“ steht, wird ausgelost"
                              value={t.gesetzt ? t.gruppe ?? '' : ''}
                              onChange={(e) => void setzen(t.person_id, e.target.value)}
                            >
                              <option value="">–</option>
                              {gruppenNamen.map((g) => (
                                <option key={g} value={g}>
                                  gesetzt {g}
                                </option>
                              ))}
                            </select>
                          ) : (
                            t.gesetzt && t.gruppe && `gesetzt ${t.gruppe}`
                          )}
                        </td>
                      )}
                      <td className="rechts">
                        {bearbeitbar && (
                          <button type="button" className="entfernknopf" title="Nimmt den Spieler aus der Teilnehmerliste." onClick={() => void teilnehmerWeg(t.person_id)}>
                            Entfernen
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              {teilnehmer.length === 0 && (
                <tr>
                  <td className="hinweis">Noch niemand angemeldet.</td>
                </tr>
              )}
            </tbody>
          </table>

          {darfLeiten && anmeldungen.length > 0 && (() => {
            const stand = anmeldestand(
              anmeldungen,
              teilnehmer.map((t) => t.person_id)
            );
            const istTeilnehmer = (id: string) => teilnehmer.some((t) => t.person_id === id);
            return (
              <div className="anmeldeliste">
                <h3>Anmeldungen ({stand.filter((s) => s.art !== 'abgemeldet').length})</h3>
                <table className="tabelle kompakt">
                  <tbody>
                    {stand.map((s) => (
                      <tr key={s.person_id}>
                        <td>
                          {anzeige(s.person_id)}
                          {s.art === 'nachruecker' && <span className="marke warnmarke">Nachrücker</span>}
                          {s.art === 'abgemeldet' && <span className="marke warnmarke">abgemeldet</span>}
                        </td>
                        <td className="hinweis">
                          {new Date(s.angemeldet_am).toLocaleString('de-DE', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </td>
                        <td className="rechts">
                          {istTeilnehmer(s.person_id) ? (
                            <span className={s.art === 'abgemeldet' ? 'marke warnmarke' : 'marke gutmarke'}>
                              {s.art === 'abgemeldet' ? 'noch Teilnehmer' : 'Teilnehmer'}
                            </span>
                          ) : s.art === 'abgemeldet' ? (
                            '–'
                          ) : (
                            bearbeitbar && (
                              <button type="button" className="klein" title="Den Nachrücker trotz Höchstzahl als Teilnehmer aufnehmen" onClick={() => void anmeldungenUebernehmen([s.person_id])}>
                                Übernehmen
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="hinweis">
                  Wer sich anmeldet, steht bis zur Auslosung direkt in der Teilnehmerliste. Ist die Höchstzahl erreicht,
                  rückt bei einer Abmeldung der nächste Nachrücker nach.
                </p>
              </div>
            );
          })()}

          {bearbeitbar && (
            <>
              <div className="zeile">
                <button
                  type="button"
                  className={faellig('teilnehmer')}
                  title="Öffnet die Liste aller Mitglieder und Gäste zum Anhaken. Übernehmen fügt die Angehakten hinzu und entfernt, wer keinen Haken mehr hat."
                  onClick={() => setAnkreuzen({ ids: new Set(teilnehmer.map((t) => t.person_id)), suche: '', gast: '' })}
                >
                  Anwesende ankreuzen…
                </button>
              </div>
              <div className="zeile raster">
                <input placeholder="Mitglied suchen" value={suche} onChange={(e) => setSuche(e.target.value)} />
              </div>
              {vorschlaege.length > 0 && (
                <div className="filterzeile">
                  {vorschlaege.map((p) => (
                    <button key={p.id} type="button" title="In die Teilnehmerliste aufnehmen" className="chip" onClick={() => void teilnehmerHinzu(p.id)}>
                      + {personName(p)}
                      {p.status === 'gast' ? ' (Gast)' : ''}
                    </button>
                  ))}
                </div>
              )}
              <div className="zeile raster">
                <input placeholder="Neuer Gast: Vor- und Nachname" value={gastName} onChange={(e) => setGastName(e.target.value)} />
                <button type="button" title="Legt den Namen als Gast an und nimmt ihn in die Teilnehmerliste auf." className={faellig('gast')} onClick={() => void gastAnlegen()}>
                  Gast hinzufügen
                </button>
              </div>
              {modusOffen && (() => {
                const anzahl = teilnehmer.length;
                const grenzenVerein = vereinsEinstellungen(verein?.einstellungen).turnier;
                const vorschlag = modusVorschlag(anzahl, grenzenVerein);
                const gewaehlt = modusWahl ?? vorschlag;
                return (
                  <div className="kasten">
                    <div className="feldkopf">Modus festlegen – {anzahl} Teilnehmer</div>
                    {modusOptionen(anzahl).map((o) => (
                      <label key={o.modus} className={o.passt ? 'ankreuz' : 'ankreuz gesperrt'}>
                        <input
                          type="radio"
                          name="modus-wahl"
                          disabled={!o.passt}
                          checked={gewaehlt === o.modus}
                          onChange={() => setModusWahl(o.modus)}
                        />
                        <span>
                          {MODUS_TEXT[o.modus]}
                          {o.passt ? ` · ${o.spiele} Spiele` : ` · passt nicht (${o.grund})`}
                          {o.modus === vorschlag && ' · Vorschlag'}
                        </span>
                      </label>
                    ))}
                    <p className="hinweis">
                      Vorschlag nach den Grenzen auf der Seite System: bis {grenzenVerein.einzelBis} „Eine Gruppe“, bis{' '}
                      {grenzenVerein.zweiBis} „Zwei Gruppen“, darüber „Gruppen mit KO-Runde“. Die Zahl der Spiele rechnet mit
                      jeder Anmeldung mit; bei der KO-Runde ohne freiwillige Platzierungsspiele. Doppel-KO (BLVN-STO
                      Pool 3.3) wird nur vorgeschlagen, wenn sonst nichts passt; wählen lässt er sich ab {DKO_MIN} Teilnehmern.
                    </p>
                    <button
                      type="button"
                      className={gewaehlt ? faellig('modus') : undefined}
                      title="Legt den Modus fest. Danach lassen sich Gruppen einstellen und das Turnier auslosen."
                      disabled={!gewaehlt}
                      onClick={() => gewaehlt && void modusFestlegen(gewaehlt)}
                    >
                      Modus festlegen
                    </button>
                  </div>
                );
              })()}
              <div className="knopfpaar">
                <button type="button" title="Lost Gruppen und Spielplan aus und startet das Turnier. Danach stehen die Spiele an den Tablets zur Auswahl." className={faellig('auslosen')} onClick={() => void auslosenUndStarten()} disabled={arbeitet || !teilnehmerOk || disziplinOffen || modusOffen}>
                  Auslosen und starten
                </button>
              </div>
              {mitKo && (
                <div className="zeile">
                  <label>
                    Gruppen{' '}
                    <select
                      value={gruppenzahl}
                      disabled={!bearbeitbar}
                      onChange={(e) => void koEinstellen({ gruppenzahl: Number(e.target.value) })}
                    >
                      <option value={2}>2</option>
                      <option value={4}>4</option>
                    </select>
                  </label>
                  <KoFeldWahl
                    anzahl={teilnehmer.length}
                    gruppenzahl={gruppenzahl}
                    weiter={weiter}
                    paarung={paarung}
                    bearbeitbar={bearbeitbar}
                    setzen={(x) => void koEinstellen(x)}
                  />
                </div>
              )}
              {dko ? (
                <p className="hinweis">
                  {DKO_MIN} bis {DKO_MAX} Teilnehmer. Beim Auslosen stehen die Gesetzten vorn, alle übrigen werden zugelost.
                  {teilnehmer.length >= DKO_MIN && teilnehmer.length <= DKO_MAX
                    ? ` Bei ${teilnehmer.length} Teilnehmern: Baum für ${dkoGroesse(teilnehmer.length)}${
                        dkoGroesse(teilnehmer.length) > teilnehmer.length ? `, ${dkoGroesse(teilnehmer.length) - teilnehmer.length} Freilose` : ''
                      }, die letzten ${dkoEndrunde(teilnehmer.length)} spielen im einfachen KO.`
                    : ''}
                  {mitRating ? ' Die Ratings werden eingefroren, Gäste starten mit 500.' : ''}
                </p>
              ) : mehrgruppig ? (
                <>
                  {zuviel.length > 0 && (
                    <p className="fehler">
                      Zu viele Setzungen in Gruppe {zuviel.join(', ')}. Möglich sind{' '}
                      {gruppenNamen.map((g) => `${g}: ${ziel[g]}`).join(', ')} Spieler.
                    </p>
                  )}
                  <p className="hinweis">
                    {grenzen[0]} bis {grenzen[1]} Teilnehmer. Beim Auslosen kommen gesetzte Spieler in ihre Gruppe, alle
                    übrigen werden verteilt; geht die Zahl nicht auf, bekommen die vorderen Gruppen einen Spieler mehr. Der
                    Spielplan entsteht je Gruppe{mitRating ? ', die Ratings werden eingefroren. Gäste starten mit 500.' : '.'}
                  </p>
                  {/* Ungerade Gruppe = je Runde ein Spielfrei; dort passt spaeter ein Nachzuegler hinein */}
                  {mitKo && teilnehmerOk && (() => {
                    const ungerade = gruppenNamen.filter((g) => (ziel[g] ?? 0) % 2 === 1);
                    if (ungerade.length === 0) return null;
                    return (
                      <p className="hinweis">
                        {ungerade.length === 1
                          ? `Gruppe ${ungerade[0]} hat ${ziel[ungerade[0]]} Spieler, also je Runde einen Spielfrei.`
                          : `Gruppe ${ungerade.join(', ')} haben je eine ungerade Spielerzahl, also je Runde einen Spielfrei.`}{' '}
                        Ein Nachzügler lässt sich nach dem Start mit <strong>Spieler nachtragen…</strong> dort einsetzen.
                      </p>
                    );
                  })()}
                </>
              ) : (
                <p className="hinweis">
                  Beim Auslosen werden die Startnummern zufällig vergeben und der Spielplan entsteht
                  {mitRating ? '; die Ratings werden eingefroren. Gäste starten mit 500.' : '.'}
                </p>
              )}
              {dauerVorStart?.art === 'vor-start' && (
                <div
                  className="zeitschaetzung"
                  title="Partien mal Minuten je Partie geteilt durch die Tische. Der Vereinswert steht auf der Seite System; im Turnier lösen ihn die echten Zeiten nach und nach ab."
                >
                  <strong>{prognoseText(dauerVorStart)}</strong>
                  <span className="hinweis">{prognoseZusatz(dauerVorStart)}</span>
                </div>
              )}
            </>
          )}
        </section>
      ) : (
        <>
          <div className="turnierzweier">
            <section className="block">
              <div className="bearbeitenkopf">
                <div className="kopflinks">
                  <h2>Teilnehmer</h2>
                  {nachtragMoeglich && (
                    <button
                      type="button"
                      title="Nachzügler aufnehmen: bereits eingetragene Ergebnisse bleiben erhalten"
                      onClick={() => setNachtrag({ ziel: nachtragZiele[0], suche: '', gast: '' })}
                    >
                      Spieler nachtragen…
                    </button>
                  )}
                </div>
                {mitRating && (
                  <button
                    type="button"
                    title={ratingAus ? 'Rating-Spalte wieder anzeigen.' : 'Rating-Spalte auf diesem Gerät ausblenden, die Vorgaben bleiben.'}
                    onClick={ratingUmschalten}
                  >
                    {ratingAus ? 'Rating einblenden' : 'Rating ausblenden'}
                  </button>
                )}
              </div>
              <table className="tabelle kompakt voll">
                <thead>
                  <tr>
                    <th>Nr.</th>
                    <th className="namenspalte">Name</th>
                    <th className="markierspalte" title="Zwei Spieler ankreuzen: ihre Partie wird im Spielplan hervorgehoben.">
                      ✓
                    </th>
                    {mehrgruppig && <th>Gruppe</th>}
                    {zeigeRating && <th className="rechts">Rating</th>}
                    {bearbeitbar && turnier.status === 'laeuft' && <th></th>}
                  </tr>
                </thead>
                <tbody>
                  {aufstellung.map((t) => (
                    <tr key={t.person_id} className={markiert.includes(t.person_id) ? 'markiert' : ''}>
                      <td>{t.startnummer}</td>
                      <td>
                        {anzeige(t.person_id)}
                        {person(t.person_id)?.status === 'gast' && <span className="marke">Gast</span>}
                        {aufgabeVon(t.person_id) && (
                          <span
                            className="marke warnmarke"
                            title={`Hat aufgegeben${aufgabeVon(t.person_id)?.grund ? ` (${aufgabeVon(t.person_id)?.grund})` : ''}. Offene Spiele zählen kampflos für die Gegner.`}
                          >
                            aufgegeben {uhr(Date.parse(aufgabeVon(t.person_id)?.zeit ?? ''))}
                          </span>
                        )}
                      </td>
                      <td className="markierspalte">
                        <input
                          type="checkbox"
                          aria-label={`${anzeige(t.person_id)} markieren`}
                          title="Markieren: Partien dieses Spielers im Spielplan hervorheben"
                          checked={markiert.includes(t.person_id)}
                          onChange={() => markieren(t.person_id)}
                        />
                      </td>
                      {mehrgruppig && (
                        <td>
                          {bearbeitbar && !irgendeinErgebnis && !fixiert ? (
                            <select
                              title="Gruppe wechseln (als Tausch mit einem Spieler der anderen Gruppe)"
                              value={t.gruppe ?? ''}
                              onChange={(e) =>
                                e.target.value !== t.gruppe &&
                                setTausch({ raus: t.person_id, von: t.gruppe ?? '', nach: e.target.value })
                              }
                            >
                              {gruppenNamen.map((g) => (
                                <option key={g} value={g}>
                                  {g}
                                </option>
                              ))}
                            </select>
                          ) : (
                            t.gruppe
                          )}
                          {t.gesetzt && <span className="marke">gesetzt</span>}
                        </td>
                      )}
                      {zeigeRating && (
                        <td className="rechts">
                          {t.rating_quelle && QUELLE_KURZ[t.rating_quelle] && (
                            <span className={`marke vorne quelle-${t.rating_quelle}`}>{QUELLE_KURZ[t.rating_quelle]}</span>
                          )}
                          {bearbeitbar && !irgendeinErgebnis ? (
                            <input
                              className="zahlfeld"
                              defaultValue={t.rating_eingefroren ?? ''}
                              onBlur={(e) => {
                                if (e.target.value !== String(t.rating_eingefroren ?? '')) void ratingAendern(t.person_id, e.target.value);
                              }}
                            />
                          ) : (
                            t.rating_eingefroren
                          )}
                        </td>
                      )}
                      {bearbeitbar && turnier.status === 'laeuft' && (
                        <td className="rechts">
                          {aufgabeVon(t.person_id) ? (
                            <button
                              type="button"
                              className="klein"
                              disabled={arbeitet}
                              title="Nimmt die Aufgabe zurück: Die kampflosen Spiele werden wieder offen, solange ihre Folgespiele noch nicht begonnen haben."
                              onClick={() => void aufgabeZuruecknehmen(t.person_id)}
                            >
                              Aufgabe zurücknehmen
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="klein"
                              disabled={arbeitet}
                              title="Der Spieler scheidet aus: Gespielte Spiele bleiben, alle offenen und späteren Spiele zählen kampflos für den Gegner (Race to : 0, nicht fürs Rating)."
                              onClick={() => setAufgabeDialog({ person: t.person_id, grund: '' })}
                            >
                              Aufgabe…
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {offenMarkiert && (
                <div className="markierzeile">
                  <span>Offene Spiele ({nichtBeendet.length}):</span>
                  {offeneAbschnitte.map(({ a, anzahl, wartet }) => (
                    <button
                      key={a.schluessel}
                      type="button"
                      className={a.schluessel === sichtbar ? 'chip aktiv' : 'chip'}
                      title={`${abschnittKurz(a)} im Spielplan anzeigen`}
                      onClick={() => springen(a.schluessel)}
                    >
                      {abschnittKurz(a)}
                      {anzahl > 1 ? ` (${anzahl})` : ''}
                      {wartet ? ' · wartet auf Spieler' : ''}
                    </button>
                  ))}
                  <button type="button" className="klein" title="Hebt die Markierung der offenen Spiele auf." onClick={() => setOffeneMarkiert(false)}>
                    Markierung aufheben
                  </button>
                </div>
              )}
              {markiert.length > 0 && (
                <div className="markierzeile">
                  <span>
                    {markiert.length === 2
                      ? `Markiert: ${markiert.map(anzeige).join(', ')} · ${
                          paar ? abschnittKurz(abschnittVon(paar) ?? { zeile: '', titel: '' }) : 'Keine gemeinsame Partie'
                        }`
                      : abschnitteDesMarkierten.length > 0
                        ? `Spiele von ${anzeige(markiert[0])}:`
                        : `${anzeige(markiert[0])}: keine Partie im Spielplan`}
                  </span>
                  {abschnitteDesMarkierten.map(({ a, p }) => (
                    <button
                      key={a.schluessel}
                      type="button"
                      className={a.schluessel === sichtbar ? 'chip aktiv' : 'chip'}
                      title={`${abschnittKurz(a)} im Spielplan anzeigen`}
                      onClick={() => springen(a.schluessel)}
                    >
                      {abschnittKurz(a)}
                      {beendetBei(p) ? ' ✓' : p.tisch_id ? ' (läuft)' : ''}
                    </button>
                  ))}
                  <button type="button" className="klein" title="Alle Häkchen entfernen" onClick={() => setMarkiert([])}>
                    Markierung aufheben
                  </button>
                </div>
              )}
              {zeigeRating && (
                <p className="hinweis">
                  {irgendeinErgebnis
                    ? `Ratings eingefroren am ${turnier.eingefroren_am ? zeitText(turnier.eingefroren_am) : '–'}.`
                    : 'Bis zum ersten Ergebnis lassen sich die Ratings noch von Hand ändern; die Vorgaben rechnen sich neu.'}
                </p>
              )}
            </section>

            <section className="block">
              {stichkaempfe.length > 0 && (
                <div className="stichkampfkasten">
                  {stichkaempfe.map((s) => (
                    <p key={`${s.gruppe ?? ''}-${s.von}`}>
                      <strong>Stichkampf offen:</strong> {plaetzeText(s)}
                      {s.gruppe ? ` (Gruppe ${s.gruppe})` : ''} · {s.positionen.map(tabellenname).join(s.positionen.length === 2 ? ' und ' : ', ')}
                    </p>
                  ))}
                  <p className="zeile">
                    <span>Nach dem Shoot-Out die Reihenfolge in der Tabelle mit ↑ ↓ umstellen oder bestätigen.</span>
                    <button
                      type="button"
                      className={faellig('stichkampf')}
                      title="Springt zur Tabelle mit dem offenen Stichkampf. Dort mit ↑ ↓ die Reihenfolge nach dem Shoot-Out umstellen oder mit „Reihenfolge bestätigen“ übernehmen; danach geht es mit dem nächsten Schritt weiter."
                      onClick={() => zurTabelle(stichkaempfe[0].gruppe)}
                    >
                      Zur Tabelle
                    </button>
                  </p>
                </div>
              )}
              <div className="bearbeitenkopf">
                <h2>Spielplan</h2>
                {mehrgruppig && (
                  <span className="kopfreihe">
                    <span className="hinweis">Reihenfolge:</span>
                    <span className="umschalter">
                      {(
                        [
                          ['abwechselnd', 'Abwechselnd: A 1, B 1, A 2, B 2 … Die größere Gruppe spielt ihre letzten Runden allein (wie bisher).'],
                          ['verteilt', 'Gleich verteilt: Die Runden der größeren Gruppe werden über das ganze Turnier verteilt, damit alle Gruppen fast gleichzeitig fertig werden. Bei gleich großen Gruppen wie „Abwechselnd“.'],
                          ['laufend', 'Laufend: Die Gruppe mit den meisten offenen Spielen kommt zuerst. Die Reihenfolge passt sich dem Spieltempo an; die ersten drei offenen Spiele bleiben dabei stehen, bis sie an einem Tisch starten.']
                        ] as const
                      ).map(([wert, hilfe]) => (
                        <button
                          key={wert}
                          type="button"
                          className={reihenfolge === wert ? 'aktiv' : ''}
                          disabled={!bearbeitbar}
                          title={`${hilfe} Gilt für diese Liste, die Tablets und „Nächste Spiele“ am Fernseher; Ergebnisse und Paarungen bleiben.`}
                          onClick={() => reihenfolge !== wert && void einstellungenSetzen({ reihenfolge: wert })}
                        >
                          {REIHENFOLGE_TEXT[wert]}
                        </button>
                      ))}
                    </span>
                  </span>
                )}
                {bearbeitbar && (
                  <button type="button" title="Nimmt die letzte Ergebnisänderung zurück, die hier gemacht wurde." onClick={() => void rueckgaengig()} disabled={stapel.length === 0}>
                    Rückgängig{stapel.length > 0 ? ` (${stapel.length})` : ''}
                  </button>
                )}
              </div>
              {zeilenDerAbschnitte.map((zeile) => (
                <div key={zeile} className="filterzeile">
                  {istGruppenzeile(zeile) && <span className={`gruppenmarke gruppe-${zeile}`}>Gruppe {zeile}</span>}
                  {zeile === 'KO' && <span className="hinweis">KO-Runde:</span>}
                  {DKO_ZEILEN.includes(zeile) && <span className="hinweis">{zeile}:</span>}
                  {abschnitte
                    .filter((a) => a.zeile === zeile)
                    .map((a) => (
                      <button
                        key={a.schluessel}
                        type="button"
                        className={a.schluessel === sichtbar ? 'chip aktiv' : 'chip'}
                        title={`${a.titel} im Spielplan anzeigen`}
                        onClick={() => springen(a.schluessel)}
                      >
                        {istGruppenzeile(zeile) ? a.titel.replace('Runde ', '') : zeile !== 'Endrunde' && DKO_ZEILEN.includes(zeile) ? a.titel.replace(`${zeile} `, '') : a.titel}
                        {a.partien.every(beendetBei) ? ' ✓' : ''}
                      </button>
                    ))}
                </div>
              ))}
              <div className="spielplanliste" ref={listeRef} onScroll={beimScrollen}>
                {listenAbschnitte.map((a) => {
                  const frei = spielfreiVon(a);
                  return (
                    <div
                      key={a.schluessel}
                      className="spielplanrunde"
                      ref={(el) => {
                        if (el) abschnittRefs.current.set(a.schluessel, el);
                        else abschnittRefs.current.delete(a.schluessel);
                      }}
                    >
                      <table className="tabelle">
                        <thead>
                          <tr>
                            <th>
                              Spiel{' '}
                              <span className={`gruppenmarke ${istGruppenzeile(a.zeile) ? `gruppe-${a.zeile}` : 'gruppe-neutral'}`}>
                                {rundenMarke(a)}
                              </span>
                            </th>
                            {mitRating && <th className="rechts">Vorgabe</th>}
                            <th className="rechts">Stand</th>
                            <th>Status</th>
                            <th></th>
                          </tr>
                        </thead>
                        <tbody>
                          {a.partien.map((p) => (
                            <Spielzeile
                              key={p.id}
                              partie={p}
                              markiert={istMarkiert(p, markiert, paar) || (offenMarkiert && !beendetBei(p))}
                              raceTo={p.race_to ?? raceTo}
                              nameA={anzeige(p.spieler_a)}
                              nameB={anzeige(p.spieler_b)}
                              tisch={p.tisch_id ? tische.get(p.tisch_id) ?? null : null}
                              laufend={laufendText(p)}
                              bearbeitbar={bearbeitbar && !(istGruppenspiel(p) && mehrgruppig && gruppenGesperrt) && !koGesperrt(p) && !dkoGesperrt(p)}
                              mitVerlauf={darfLeiten}
                              mitVorgabe={mitRating}
                              speichern={(x, y) => void ergebnisSetzen(p, x, y)}
                              verlauf={() => void verlaufZeigen(p)}
                              zuruecksetzen={darfLeiten ? () => setRuecksetzPartie(p) : undefined}
                            />
                          ))}
                        </tbody>
                      </table>
                      {frei && (
                        <p className="hinweis">
                          {a.zeile === 'P3' ? 'Ohne Gegner' : 'Spielfrei'}: {frei}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
              {ruecksetzPartie && verein && (
                <ZuruecksetzenDialog
                  partie={ruecksetzPartie}
                  vereinId={verein.id}
                  paarung={`${anzeige(ruecksetzPartie.spieler_a)} – ${anzeige(ruecksetzPartie.spieler_b)}`}
                  abbrechen={() => setRuecksetzPartie(null)}
                  fertig={() => void zurueckgesetzt(ruecksetzPartie)}
                />
              )}
            </section>
          </div>

          {dko ? (
            <>
              <section className="block">
                <div className="bearbeitenkopf">
                  <div className="kopflinks">
                    <h2>
                      Doppel-KO ({aufstellung.length} Spieler
                      {dkoFest ? `, Baum für ${dkoGroesse(dkoFest.setzliste.length)}, die letzten ${dkoEndrunde(dkoFest.setzliste.length)} im KO` : ''})
                    </h2>
                    {bearbeitbar && (
                      <button
                        type="button"
                        title="Race to je Abschnitt ändern: Gewinnerrunde, Verliererrunde, Viertelfinale, Halbfinale und Platz 3, Finale. Abschnitte, in denen schon gespielt wird, bleiben, wie sie sind."
                        onClick={() => raceOeffnen()}
                        disabled={arbeitet}
                      >
                        Race to ändern…
                      </button>
                    )}
                  </div>
                </div>
                {dkoBaum ? (
                  <>
                    <DkoBaum
                      baum={dkoBaum}
                      anzeige={anzeige}
                      raceFuer={raceDkoFuer}
                      gesperrt={(id) => {
                        const x = dkoPartien.find((k) => k.gruppe === id);
                        return x !== undefined && dkoGesperrt(x);
                      }}
                    />
                    <p className="hinweis">
                      Die Ergebnisse stehen im Spielplan unter Gewinnerrunde, Verliererrunde und Endrunde. Ein Spiel erscheint
                      dort und an den Tablets, sobald beide Spieler feststehen; Freilose werden nicht gespielt. Dafür muss
                      diese Seite an einem Gerät der Turnierleitung geöffnet sein; war sie zu, holt sie fehlende Spiele beim
                      nächsten Öffnen nach.
                    </p>
                  </>
                ) : (
                  <p className="hinweis">Der Baum entsteht beim Auslosen.</p>
                )}
              </section>
              {dkoBaum && (
                <section className="block">
                  <h2>Endtabelle</h2>
                  <table className="tabelle kompakt">
                    <thead>
                      <tr>
                        <th className="platzspalte">Pl.</th>
                        <th className="namenspalte">Name</th>
                        <th>Wie</th>
                        <th className="rechts">Spiele</th>
                        <th className="rechts">Siege</th>
                        <th className="rechts">Sätze</th>
                        <th className="rechts" title="Gewonnene durch verlorene Sätze über das ganze Turnier, auf zwei Stellen (BLVN-STO Pool 3.4)">
                          Quotient
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {dkoTabelle.map((z, i) => (
                        <tr key={z.wer ?? `offen-${i}`} className={z.offen ? '' : 'gespielt'}>
                          <td className="platzspalte">
                            {z.zeigePlatz && <Platz platz={z.platz} medaille={turnier.status === 'beendet'} />}
                          </td>
                          <td>{z.wer ? anzeige(z.wer) : '–'}</td>
                          <td className="hinweis">{z.wie}</td>
                          <td className="rechts">{z.wer ? bilanzVon(z.wer).spiele : ''}</td>
                          <td className="rechts">{z.wer ? bilanzVon(z.wer).siege : ''}</td>
                          <td className="rechts">{z.wer ? `${bilanzVon(z.wer).gewonnen} : ${bilanzVon(z.wer).verloren}` : ''}</td>
                          <td className="rechts">{z.wer ? quotientText(bilanzVon(z.wer)) : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="hinweis">
                    Plätze 1 bis 4 aus Finale und Spiel um Platz 3. Wer in derselben Runde ausscheidet, teilt sich den
                    Platzbereich; innerhalb zählt der Quotient gewonnene durch verlorene Sätze, dann die Zahl gewonnener Sätze
                    (BLVN-STO Pool 3.4). Sind beide gleich, teilen sich die Spieler den Platz. Spiele, Siege und Sätze zählen
                    über das ganze Turnier, Freilose nicht.
                  </p>
                </section>
              )}
            </>
          ) : mehrgruppig ? (
            <>
              {gruppenGesperrt && (
                <p className="hinweis">
                  Die Gruppenspiele sind gesperrt, weil {zwei ? 'die Platzierungsduelle schon laufen' : 'die KO-Runde schon läuft'}.
                </p>
              )}
              <div className="gruppenraster">
                {gruppenNamen.map((g) => (
                  <section key={g} id={`tabelle-${g}`} className="block">
                    <h2>
                      Gruppe {g}
                      {turnier.status === 'laeuft' && !fixiert ? ' (live)' : ''}
                    </h2>
                    <Tabelle
                      saetze={saetzeZaehlen}
                      zeilen={gruppenTabellen[g].zeilen}
                      gleichstaende={gruppenTabellen[g].gleichstaende}
                      stichkampf={offenInGruppe(g) === 0 && !fixiert}
                      name={tabellenname}
                      bearbeitbar={bearbeitbar}
                      setzen={(k, r) => void handReihenfolgeSetzen(k, r)}
                    />
                    <p className="hinweis">
                      {offenInGruppe(g) > 0
                        ? `Noch ${offenInGruppe(g)} Spiele offen. Ein Stichkampf wird erst angeboten, wenn alle Spiele der Gruppe beendet sind.`
                        : fixiert
                          ? `Gruppenplätze für ${zwei ? 'die Platzierungsduelle' : 'die KO-Runde'} fixiert.`
                          : saetzeZaehlen
                    ? 'Reihenfolge: Punkte, Satzdifferenz, gewonnene Sätze, direkter Vergleich, danach Stichkampf.'
                    : 'Reihenfolge: Punkte, Satzdifferenz, direkter Vergleich, danach Stichkampf.'}
                    </p>
                  </section>
                ))}
              </div>

              {zwei && (
              <section className="block">
                <div className="bearbeitenkopf">
                  <div className="kopflinks">
                    <h2>Platzierungsduelle ({duelleRace})</h2>
                    {bearbeitbar && (
                      <button type="button" title="Race to der Platzierungsduelle ändern. Vor dem Start gilt es für alle Duelle, danach je Duell; laufende und beendete Duelle bleiben, wie sie sind." onClick={() => raceOeffnen()} disabled={arbeitet}>
                        Race to ändern…
                      </button>
                    )}
                  </div>
                  {bearbeitbar && !einstellungen.phase2 && (
                    <button type="button" title="Setzt die Platzierungsduelle an. Geht erst, wenn alle Gruppenspiele beendet sind." className={faellig('duelle')} onClick={() => void phase2Starten()} disabled={arbeitet || offeneGruppenspiele > 0}>
                      Duelle starten
                    </button>
                  )}
                  {bearbeitbar && einstellungen.phase2 && (
                    <button type="button" title="Löscht die Platzierungsduelle, damit sie neu angesetzt werden können. Mit Ergebnissen braucht es das Schutzwort." className="gefahrknopf" onClick={() => void phase2Zuruecksetzen()}>
                      Duelle zurücksetzen
                    </button>
                  )}
                </div>
                {!einstellungen.phase2 ? (
                  <p className="hinweis">
                    {offeneGruppenspiele > 0
                      ? `Noch ${offeneGruppenspiele} Gruppenspiele nicht beendet. Die Duelle können erst danach starten.`
                      : 'Alle Gruppenspiele beendet. Der Start fixiert die Gruppenplätze: A1 gegen B1, A2 gegen B2 und so fort.'}
                  </p>
                ) : (
                  <>
                    <h3>Endtabelle</h3>
                    <table className="tabelle kompakt">
                      <thead>
                        <tr>
                          <th className="platzspalte">Pl.</th>
                          <th className="namenspalte">Name</th>
                          <th>Gruppenplatz</th>
                          <th className="rechts">Duell</th>
                          <th className="rechts">Spiele</th>
                          <th className="rechts">Siege</th>
                          <th className="rechts">Sätze</th>
                          <th className="rechts">Satz-Diff.</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {endtabelle.map((z) => (
                          <tr key={z.wer} className={z.offen ? '' : 'gespielt'}>
                            <td className="platzspalte">
                              <Platz platz={z.platz} medaille={turnier.status === 'beendet'} />
                            </td>
                            <td>{anzeige(z.wer)}</td>
                            <td>
                              {teilnehmer.find((t) => t.person_id === z.wer)?.gruppe}, Platz {z.gruppenplatz}
                            </td>
                            <td className="rechts">{z.ergebnis}</td>
                            <td className="rechts">{bilanzVon(z.wer).spiele}</td>
                            <td className="rechts">{bilanzVon(z.wer).siege}</td>
                            <td className="rechts">
                              {bilanzVon(z.wer).gewonnen} : {bilanzVon(z.wer).verloren}
                            </td>
                            <td className="rechts">{diffText(bilanzVon(z.wer))}</td>
                            <td className="hinweis">{z.offen ? 'offen' : ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="hinweis">
                      Sieger von Duell 1 ist Platz 1, Verlierer Platz 2, Sieger von Duell 2 Platz 3 und so fort. Die
                      Duelle stehen im Spielplan unter „Platzierungsduelle“.
                    </p>
                  </>
                )}
              </section>
              )}

              {mitKo && (
                <>
                  <section className="block">
                    <div className="bearbeitenkopf">
                      <div className="kopflinks">
                        <h2>KO-Runde ({feld} Spieler)</h2>
                        {bearbeitbar && (
                          <button type="button" title="Race to je Runde ändern (Achtelfinale bis Finale, Platzierungsspiele). Runden, in denen schon gespielt wird, bleiben, wie sie sind." onClick={() => raceOeffnen()} disabled={arbeitet}>
                            Race to ändern…
                          </button>
                        )}
                      </div>
                      {bearbeitbar && !koFest && (
                        <button type="button" title="Setzt die KO-Runde aus den Gruppentabellen an. Geht erst, wenn alle Gruppenspiele beendet sind." className={faellig('ko')} onClick={() => void koStarten()} disabled={arbeitet || offeneGruppenspiele > 0 || weiter === null}>
                          KO-Runde starten
                        </button>
                      )}
                      {bearbeitbar && koFest && (
                        <button type="button" title="Löscht die KO-Runde, damit sie neu angesetzt werden kann. Mit Ergebnissen braucht es das Schutzwort." className="gefahrknopf" onClick={() => void koZuruecksetzen()}>
                          KO-Runde zurücksetzen
                        </button>
                      )}
                    </div>
                    {!koFest || !baum ? (
                      <>
                        <div className="zeile">
                          <KoFeldWahl
                            anzahl={aufstellung.length}
                            gruppenzahl={gruppenzahl}
                            weiter={weiter}
                            paarung={paarung}
                            bearbeitbar={bearbeitbar}
                            setzen={(x) => void koEinstellen(x)}
                          />
                        </div>
                        <p className="hinweis">
                          {offeneGruppenspiele > 0
                            ? `Noch ${offeneGruppenspiele} Gruppenspiele nicht beendet. Die KO-Runde kann erst danach starten.`
                            : 'Alle Gruppenspiele beendet. Der Start fixiert die Gruppenplätze und bildet die Setzliste.'}
                        </p>
                      </>
                    ) : (
                      <>
                        <KoBaum
                          baum={baum}
                          feld={feld}
                          anzeige={anzeige}
                          raceFuer={raceFuer}
                          raceKnopf={(runden) => {
                            // Dialog-Zeilen der Runde; das Spiel um Platz 3 laeuft mit dem Halbfinale
                            const nur: string[] = [...new Set(runden.map((r) => (r === 'BRO' ? 'SF' : r)))];
                            const offen = raceZeilen().some((z) => nur.includes(z.schluessel) && !z.gesperrt);
                            return bearbeitbar && offen ? (
                              <button type="button" title={`Race to für ${runden.map((r) => KO_RUNDEN_NAME[r]).join(' und ')} ändern. Gilt für Spiele, die noch nicht begonnen haben.`} onClick={() => raceOeffnen(nur)} disabled={arbeitet}>
                                Race to ändern…
                              </button>
                            ) : null;
                          }}
                          gesperrt={(id) => {
                            const x = koPartien.find((k) => k.gruppe === id);
                            return x !== undefined && koGesperrt(x);
                          }}
                        />
                        <p className="hinweis">
                          Die Ergebnisse stehen im Spielplan unter „KO-Runde“. Ein Spiel erscheint dort und an den Tablets,
                          sobald beide Spieler feststehen. Dafür muss diese Seite an einem Gerät der Turnierleitung geöffnet
                          sein; war sie zu, holt sie fehlende Spiele beim nächsten Öffnen nach.
                        </p>
                      </>
                    )}
                  </section>

                  {koFest && (
                    <section className="block">
                      <div className="bearbeitenkopf">
                        <div className="kopflinks">
                          <h2>Platzierungsspiele (Race to {race3})</h2>
                          <AbschnittHilfe
                            ueberschrift="Platzierungsspiele"
                            tipp={
                              'Optionale Zusatzrunde für alle, die die KO-Runde nicht erreicht haben. Sie werden nach der Gruppenleistung gereiht und spielen ihre Plätze paarweise aus: der Erste gegen den Zweiten, der Dritte gegen den Vierten und so fort. Jeder bestreitet genau ein Spiel; bei ungerader Anzahl bleibt der Letzte ohne Gegner und behält seinen Platz.\nOhne Start bleibt es bei der Berechnung aus der Gruppenwertung.'
                            }
                          />
                          {bearbeitbar && raceZeilen().some((z) => z.schluessel === 'P3' && !z.gesperrt) && (
                            <button type="button" title="Race to der Platzierungsspiele ändern. Gilt für Spiele, die noch nicht begonnen haben." onClick={() => raceOeffnen(['P3'])} disabled={arbeitet}>
                              Race to ändern…
                            </button>
                          )}
                        </div>
                        {bearbeitbar && !einstellungen.phase3 && nichtImKo.length >= 2 && (
                          <button type="button" title="Setzt die Platzierungsspiele für alle an, die nicht in der KO-Runde stehen." onClick={() => void phase3Starten()} disabled={arbeitet}>
                            Platzierungsspiele starten
                          </button>
                        )}
                        {bearbeitbar && einstellungen.phase3 && (
                          <button type="button" title="Löscht die Platzierungsspiele, damit sie neu angesetzt werden können. Mit Ergebnissen braucht es das Schutzwort." className="gefahrknopf" onClick={() => void phase3Zuruecksetzen()}>
                            Platzierungsspiele zurücksetzen
                          </button>
                        )}
                      </div>
                      <p className="hinweis">
                        {einstellungen.phase3
                          ? offenP3 > 0
                            ? `Die Platzierungsspiele laufen, noch ${offenP3} offen. Sie stehen im Spielplan unter „Platzierungsspiele“.`
                            : 'Die Platzierungsspiele sind abgeschlossen. Die unteren Plätze der Endtabelle stammen aus diesen Spielen.'
                          : nichtImKo.length === 0
                            ? 'Alle Teilnehmer stehen im KO-Feld. Die Platzierungsspiele entfallen.'
                            : nichtImKo.length === 1
                              ? 'Nur ein Spieler hat die KO-Runde nicht erreicht. Für Platzierungsspiele werden mindestens zwei benötigt.'
                              : `Optional. ${nichtImKo.length} Spieler haben die KO-Runde nicht erreicht. Die Platzierungsspiele spielen die Plätze ${feld + 1} bis ${feld + nichtImKo.length} aus, je ein Spiel pro Teilnehmer. Ohne Start gilt die Gruppenwertung.`}
                      </p>
                    </section>
                  )}

                  {koFest && (
                    <section className="block">
                      <h2>Endtabelle</h2>
                      <table className="tabelle kompakt">
                        <thead>
                          <tr>
                            <th className="platzspalte">Pl.</th>
                            <th className="namenspalte">Name</th>
                            <th>Gruppenplatz</th>
                            <th>Wie</th>
                            <th className="rechts">Spiele</th>
                            <th className="rechts">Siege</th>
                            <th className="rechts">Sätze</th>
                            <th className="rechts">Satz-Diff.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {endtabelleMitKo.map((z, i) => (
                            <tr key={z.wer ?? `offen-${i}`} className={z.offen ? '' : 'gespielt'}>
                              <td className="platzspalte">
                                {z.zeigePlatz && <Platz platz={z.platz} medaille={turnier.status === 'beendet'} />}
                              </td>
                              <td>{z.wer ? anzeige(z.wer) : '–'}</td>
                              <td>{z.wer && leistung.get(z.wer) ? `${leistung.get(z.wer)?.gruppe}, Platz ${leistung.get(z.wer)?.platz}` : ''}</td>
                              <td className="hinweis">{z.wie}</td>
                              <td className="rechts">{z.wer ? bilanzVon(z.wer).spiele : ''}</td>
                              <td className="rechts">{z.wer ? bilanzVon(z.wer).siege : ''}</td>
                              <td className="rechts">
                                {z.wer ? `${bilanzVon(z.wer).gewonnen} : ${bilanzVon(z.wer).verloren}` : ''}
                              </td>
                              <td className="rechts">{z.wer ? diffText(bilanzVon(z.wer)) : ''}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      <p className="hinweis">
                        Plätze 1 bis 4 aus Finale und Spiel um Platz 3, danach die Verlierer jeder Runde nach ihrem
                        Gruppenplatz, bei gleichem Gruppenplatz nach Punkten und Sätzen aus der Gruppe; Gleichgute teilen
                        sich einen Platz. Spiele, Siege und Sätze zählen über das ganze Turnier.
                      </p>
                    </section>
                  )}
                </>
              )}
            </>
          ) : (
            <section id="tabelle-gesamt" className="block">
              <h2>{turnier.status === 'beendet' ? 'Endtabelle' : turnier.status === 'laeuft' ? 'Tabelle (live)' : 'Tabelle'}</h2>
              <Tabelle
                saetze={saetzeZaehlen}
                zeilen={tabelle.zeilen}
                gleichstaende={tabelle.gleichstaende}
                stichkampf={alleFertig}
                medaillen={turnier.status === 'beendet'}
                name={tabellenname}
                bearbeitbar={bearbeitbar}
                setzen={(k, r) => void handReihenfolgeSetzen(k, r)}
              />
              <p className="hinweis">
                {offeneSpiele > 0
                  ? `Noch ${offeneSpiele} Spiele offen. Ein Stichkampf wird erst angeboten, wenn alle Spiele beendet sind.`
                  : saetzeZaehlen
                    ? 'Reihenfolge: Punkte, Satzdifferenz, gewonnene Sätze, direkter Vergleich, danach Stichkampf.'
                    : 'Reihenfolge: Punkte, Satzdifferenz, direkter Vergleich, danach Stichkampf.'}
              </p>
            </section>
          )}
        </>
      )}

      {rueckfrage}
      {ankreuzen && (() => {
        const filter = ankreuzen.suche.trim().toLowerCase();
        const sichtbar = personen
          .filter((p) => p.status !== 'ausgetreten')
          .filter((p) => !filter || `${p.vorname} ${p.nachname} ${p.anzeigename ?? ''}`.toLowerCase().includes(filter))
          .sort((a, b) => (a.anzeigename || personName(a)).localeCompare(b.anzeigename || personName(b), 'de'));
        const umschalten = (id: string) =>
          setAnkreuzen((a) => {
            if (!a) return a;
            const ids = new Set(a.ids);
            if (ids.has(id)) ids.delete(id);
            else ids.add(id);
            return { ...a, ids };
          });
        const kaestchen = (liste: Person[]) => (
          <div className="ankreuzraster">
            {liste.map((p) => {
              const an = ankreuzen.ids.has(p.id);
              const voll = personName(p);
              return (
                <label key={p.id} className={an ? 'ankreuz an' : 'ankreuz'}>
                  <input type="checkbox" checked={an} onChange={() => umschalten(p.id)} />
                  <span>
                    {p.anzeigename || voll}
                    {p.anzeigename && p.anzeigename !== voll && <small>{voll}</small>}
                  </span>
                </label>
              );
            })}
          </div>
        );
        const mitglieder = sichtbar.filter((p) => p.status !== 'gast');
        const gaeste = sichtbar.filter((p) => p.status === 'gast');
        const anzahl = ankreuzen.ids.size;
        const grenzeText = modusOffen
          ? 'Der Modus wird danach passend zur Zahl vorgeschlagen.'
          : mehrgruppig || dko
            ? `${MODUS_TEXT[turnier.modus]}: ${grenzen[0]} bis ${grenzen[1]} Teilnehmer.`
            : 'Mindestens 3 Teilnehmer.';
        const passt = modusOffen || (mehrgruppig || dko ? anzahl >= grenzen[0] && anzahl <= grenzen[1] : anzahl >= 3);
        return (
          <Modal breit abbrechen={() => !arbeitet && setAnkreuzen(null)}>
            <h2>Anwesende ankreuzen</h2>
            <p className="hinweis">
              Wer angehakt ist, kommt in die Teilnehmerliste. Wer den Haken verliert, wird beim Übernehmen entfernt.
            </p>
            <input
              placeholder="Suchen…"
              value={ankreuzen.suche}
              onChange={(e) => setAnkreuzen({ ...ankreuzen, suche: e.target.value })}
            />
            <div className="feldkopf">Mitglieder</div>
            {mitglieder.length > 0 ? kaestchen(mitglieder) : <p className="hinweis">Kein Mitglied gefunden.</p>}
            <div className="feldkopf">Gäste</div>
            {gaeste.length > 0 && kaestchen(gaeste)}
            <div className="zeile raster">
              <input
                placeholder="Neuer Gast: Vor- und Nachname"
                value={ankreuzen.gast}
                onChange={(e) => setAnkreuzen({ ...ankreuzen, gast: e.target.value })}
              />
              <button
                type="button"
                className={ankreuzen.gast.trim() ? 'faellig' : undefined}
                disabled={arbeitet}
                title="Legt den Namen als Gast an und hakt ihn gleich an."
                onClick={() => void ankreuzGastAnlegen()}
              >
                Gast hinzufügen
              </button>
            </div>
            <div className="ankreuzfuss">
              <div>
                <strong className={passt ? 'gut' : 'fehler'}>{anzahl} ausgewählt</strong>
                <div className="hinweis">{grenzeText}</div>
              </div>
              <div className="knopfpaar">
                <button
                  type="button"
                  className="hauptaktion"
                  disabled={arbeitet}
                  title="Übernimmt die Haken in die Teilnehmerliste."
                  onClick={() => void anwesendeUebernehmen(ankreuzen.ids)}
                >
                  Übernehmen
                </button>
                <button type="button" disabled={arbeitet} onClick={() => setAnkreuzen(null)}>
                  Abbrechen
                </button>
              </div>
            </div>
          </Modal>
        );
      })()}
      {aufgabeDialog && (() => {
        const person = aufgabeDialog.person;
        const offen = partien.filter((p) => (p.spieler_a === person || p.spieler_b === person) && unberuehrt(p)).length;
        return (
          <Modal abbrechen={() => setAufgabeDialog(null)}>
            <h2>{anzeige(person)} gibt auf</h2>
            <p className="hinweis">
              Gespielte Spiele bleiben. Alle offenen Spiele von {anzeige(person)} zählen kampflos für den Gegner (Race to : 0)
              {koFest || dkoFest || einstellungen.phase2 ? ', ebenso jedes Spiel, in das der Spieler später noch käme' : ''}. Kampflose
              Spiele zählen nicht fürs Rating.
            </p>
            <p>{offen === 0 ? 'Gerade ist kein Spiel offen.' : offen === 1 ? 'Betroffen jetzt: 1 offenes Spiel.' : `Betroffen jetzt: ${offen} offene Spiele.`}</p>
            <label className="feld">
              <span>Grund (freiwillig, steht im Turnierbericht)</span>
              <input
                value={aufgabeDialog.grund}
                maxLength={80}
                placeholder="z. B. Verletzung"
                onChange={(e) => setAufgabeDialog({ ...aufgabeDialog, grund: e.target.value })}
              />
            </label>
            <div className="knopfpaar">
              <button type="button" onClick={() => setAufgabeDialog(null)}>
                Abbrechen
              </button>
              <button type="button" className="hauptaktion" disabled={arbeitet} onClick={() => void aufgabeEintragen()}>
                Aufgabe eintragen
              </button>
            </div>
          </Modal>
        );
      })()}
      {nachtrag && (
        <Modal abbrechen={() => setNachtrag(null)}>
          <h2>Spieler nachtragen</h2>
          {mitKo && nachtragZiele.length > 1 && (
            <div className="zeile">
              <label>
                Gruppe mit Freilos{' '}
                <select value={nachtrag.ziel} onChange={(e) => setNachtrag({ ...nachtrag, ziel: e.target.value })}>
                  {nachtragZiele.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {nachtrag.ziel && (zwei || nachtragZiele.length === 1) && (
            <p className="hinweis">Der Nachzügler kommt in Gruppe {nachtrag.ziel}.</p>
          )}
          <div className="zeile">
            <input
              placeholder="Mitglied suchen"
              value={nachtrag.suche}
              onChange={(e) => setNachtrag({ ...nachtrag, suche: e.target.value })}
            />
          </div>
          {nachtragVorschlaege.length > 0 && (
            <div className="filterzeile">
              {nachtragVorschlaege.map((x) => (
                <button
                  key={x.id}
                  type="button"
                  className="chip"
                  disabled={arbeitet}
                  title="Diesen Spieler nachtragen"
                  onClick={() => {
                    const ziel = nachtrag.ziel;
                    setNachtrag(null);
                    void nachtragen(x.id, ziel);
                  }}
                >
                  + {personName(x)}
                  {x.status === 'gast' ? ' (Gast)' : ''}
                </button>
              ))}
            </div>
          )}
          <div className="zeile">
            <input
              placeholder="Neuer Gast: Vor- und Nachname"
              value={nachtrag.gast}
              onChange={(e) => setNachtrag({ ...nachtrag, gast: e.target.value })}
            />
            <button
              type="button"
              disabled={arbeitet}
              title="Legt den Namen als Gast an und trägt ihn nach."
              onClick={async () => {
                const { gast, ziel } = nachtrag;
                const id = await gastErzeugen(gast);
                if (!id) return;
                setNachtrag(null);
                await nachtragen(id, ziel, gast.trim().replace(/\s+/g, ' '));
              }}
            >
              Gast nachtragen
            </button>
          </div>
          <p className="hinweis">Bereits eingetragene Ergebnisse bleiben erhalten. Gäste starten mit 500.</p>
          <button type="button" onClick={() => setNachtrag(null)}>
            Abbrechen
          </button>
        </Modal>
      )}
      {raceDialog && (
        <Modal abbrechen={() => !arbeitet && setRaceDialog(null)} bereich={racePflicht.bereich}>
          <h2>Race to ändern</h2>
          <p className="hinweis">
            {zwei
              ? einstellungen.phase2
                ? 'Je Duell. Laufende und beendete Duelle bleiben, wie sie sind; die Tablets übernehmen das neue Race beim Spielstart.'
                : 'Gilt für alle Duelle, wenn sie gestartet werden. Danach lässt es sich je Duell ändern.'
              : 'Je Runde. Eine Runde, in der schon gespielt wird, bleibt, wie sie ist; die Tablets übernehmen das neue Race beim Spielstart.'}
            {va.aktiv ? ' Die Vorgaben werden dazu neu berechnet.' : ''}
          </p>
          <table className="tabelle kompakt">
            <thead>
              <tr>
                <th>{zwei ? 'Duell' : 'Runde'}</th>
                {zwei && einstellungen.phase2 && <th title="Plätze, die dieses Duell entscheidet">Plätze</th>}
                <th className="rechts">Race to</th>
              </tr>
            </thead>
            <tbody>
              {raceSichtbar().map((z) => (
                <tr key={z.schluessel}>
                  <td>{z.text}</td>
                  {zwei && einstellungen.phase2 && <td>{z.plaetze}</td>}
                  <td className="rechts">
                    {z.gesperrt ? (
                      <span className="hinweis" title="Lässt sich nicht mehr ändern, weil hier schon gespielt wird.">
                        {z.wert} · {z.gesperrt}
                      </span>
                    ) : (
                      <input
                        className="zahlfeld"
                        type="number"
                        min={1}
                        max={99}
                        required
                        aria-label={`Race to ${z.text}`}
                        title="Gewonnene Spiele, die zum Sieg nötig sind"
                        value={raceDialog[z.schluessel] ?? ''}
                        onChange={(e) => {
                          racePflicht.melden(null);
                          setRaceDialog({ ...raceDialog, [z.schluessel]: e.target.value });
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && void raceSpeichern()}
                      />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="knopfpaar rechts">
            <Pflichthinweis hinweis={racePflicht.hinweis} />
            <button type="button" title="Nichts ändern und den Dialog schließen." onClick={() => setRaceDialog(null)} disabled={arbeitet}>
              Abbrechen
            </button>
            <button type="button" className="hauptaktion" title="Das neue Race to speichern." onClick={() => void raceSpeichern()} disabled={arbeitet}>
              Übernehmen
            </button>
          </div>
        </Modal>
      )}
      {tausch && (
        <Modal abbrechen={() => setTausch(null)}>
          <h2>Gruppe tauschen</h2>
          <p>
            <strong>{anzeige(tausch.raus)}</strong> soll in Gruppe {tausch.nach}. Wer wechselt dafür nach Gruppe{' '}
            {tausch.von}?
          </p>
          <div className="knopfpaar">
            {aufstellung
              .filter((t) => t.gruppe === tausch.nach)
              .map((t) => (
                <button key={t.person_id} type="button" title={`${anzeige(t.person_id)} wechselt dafür nach Gruppe ${tausch.von}`} disabled={arbeitet} onClick={() => void gruppeTauschen(tausch.raus, t.person_id)}>
                  {anzeige(t.person_id)}
                </button>
              ))}
          </div>
          <p className="hinweis">Die Gruppenstärken bleiben gleich, beide übernehmen den Platz des anderen im Spielplan.</p>
          <button type="button" onClick={() => setTausch(null)}>
            Abbrechen
          </button>
        </Modal>
      )}
      {baumOffen &&
        (() => {
          // Gerechnet wie fuer den Fernseher; der laufende Stand kommt vom Tablet
          const tischText = (id: string) => {
            const n = tische.get(id);
            return n === undefined ? null : String(n);
          };
          const baum = turnierbaum(turnier.modus, einstellungen, partien as unknown as EndplatzPartie[], tischText);
          if (!baum) return null;
          const live = (s: BaumSpiel) => {
            const t = s.partieId ? laufendeStaende.get(s.partieId) : undefined;
            if (!t || !s.a.person || !s.b.person) return null;
            const stand = laufenderStand(t.zustand, t.aktualisiert, anzeige(s.a.person), anzeige(s.b.person));
            return stand ? { a: stand.a, b: stand.b, tisch: tischText(t.tischId) } : null;
          };
          return <TurnierbaumFenster baum={baum} beendet={turnier.status === 'beendet'} name={anzeige} live={live} schliessen={() => setBaumOffen(false)} />;
        })()}
      {verlauf && (
        <Modal abbrechen={() => setVerlauf(null)}>
          <h2>
            Verlauf: {anzeige(verlauf.partie.spieler_a)} – {anzeige(verlauf.partie.spieler_b)}
          </h2>
          <table className="tabelle">
            <tbody>
              {verlauf.zeilen.map((z, i) => (
                <tr key={i}>
                  <td>{zeitText(z.zeitpunkt)}</td>
                  <td className="rechts">
                    {z.nachher?.ergebnis_a ?? '–'} : {z.nachher?.ergebnis_b ?? '–'}
                  </td>
                  <td className="rechts">
                    {i > 0 && bearbeitbar && (
                      <button type="button" title="Setzt das Ergebnis auf diesen Stand zurück." onClick={() => void standWiederherstellen(verlauf.partie, z)}>
                        Wiederherstellen
                      </button>
                    )}
                    {i === 0 && <span className="hinweis">aktuell</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="button" onClick={() => setVerlauf(null)}>
            Schließen
          </button>
        </Modal>
      )}
    </div>
  );
}

// Auswahl "Weiter je Gruppe" und Paarungsschema (v74 fillQualSelect). Das
// Paarungsschema gibt es nur bei zwei Gruppen und einem KO-Feld mit acht Spielern.
function KoFeldWahl(props: {
  anzahl: number;
  gruppenzahl: number;
  weiter: number | null;
  paarung: number;
  bearbeitbar: boolean;
  setzen: (x: TurnierEinstellungen) => void;
}) {
  const werte = weiterOptionen(props.anzahl, props.gruppenzahl);
  if (werte.length === 0 || props.weiter === null) {
    return <span className="hinweis">Für diese Teilnehmer- und Gruppenzahl gibt es kein passendes KO-Feld.</span>;
  }
  return (
    <>
      <label>
        Weiter je Gruppe{' '}
        <select value={props.weiter} disabled={!props.bearbeitbar} onChange={(e) => props.setzen({ weiter: Number(e.target.value) })}>
          {werte.map((w) => (
            <option key={w} value={w}>
              {w}
            </option>
          ))}
        </select>{' '}
        <span className="hinweis">(KO-Feld: {props.weiter * props.gruppenzahl})</span>
      </label>
      {props.gruppenzahl === 2 && props.weiter * props.gruppenzahl === 8 && (
        <>
        <label title="Die vier Viertelfinals sind in beiden Fällen gleich. Die Auswahl legt fest, welche Sieger im Halbfinale aufeinandertreffen.">
          Halbfinale{' '}
          <select value={props.paarung} disabled={!props.bearbeitbar} onChange={(e) => props.setzen({ paarung: Number(e.target.value) })}>
            <option value={1}>Standard: A1/B4 – B2/A3 und B1/A4 – A2/B3</option>
            <option value={2}>Gruppenweise: A1/B4 – A2/B3 und B1/A4 – B2/A3</option>
          </select>
        </label>
        {/* eigene Zeile unter der Auswahl */}
        <span className="hinweis" style={{ flexBasis: '100%' }}>
          {props.paarung === 2
            ? 'Erster und Zweiter einer Gruppe können schon im Halbfinale wieder aufeinandertreffen.'
            : 'Erster und Zweiter einer Gruppe treffen frühestens im Finale oder im Spiel um Platz 3 wieder aufeinander.'}
        </span>
        </>
      )}
    </>
  );
}

// Tabelle einer Gruppe (Einzelgruppe: des ganzen Turniers) mit Stichkampf.
// Der Stichkampf wird erst angeboten, wenn alle Spiele beendet sind.
function Tabelle(props: {
  zeilen: Zeile[];
  gleichstaende: Gleichstand[];
  stichkampf: boolean;
  medaillen?: boolean; // Endtabelle eines beendeten Turniers: Plaetze 1-3 als Medaille
  saetze: boolean; // gewonnene Saetze vor dem direkten Vergleich (mitGewonnenenSaetzen)
  name: (pos: number) => string;
  bearbeitbar: boolean;
  setzen: (schluessel: string, reihenfolge: number[] | null) => void;
}) {
  return (
    <table className="tabelle">
      <thead>
        <tr>
          <th
            className="platzspalte"
            title={
              props.saetze
                ? 'Reihenfolge: Punkte, Satz-Differenz, gewonnene Sätze, direkter Vergleich der Gleichen untereinander, zuletzt Stichkampf (BLVN-STO Pool 3.4).'
                : 'Reihenfolge: Punkte, Satz-Differenz, direkter Vergleich der Gleichen untereinander, zuletzt Stichkampf. Die gewonnenen Sätze zählen erst bei Turnieren ab 03.11.2026.'
            }
          >
            Pl.
          </th>
          <th>Name</th>
          <th className="rechts">Spiele</th>
          <th className="rechts">Punkte</th>
          <th className="rechts">Sätze</th>
          <th className="rechts">Satz-Diff.</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {props.zeilen.map((z, i) => {
          const gruppe = props.stichkampf
            ? props.gleichstaende.find((g) => i >= g.start && i < g.start + g.mitglieder.length)
            : undefined;
          const inGruppe = gruppe ? i - gruppe.start : -1;
          const schieben = (nach: number) => {
            if (!gruppe) return;
            const r = [...gruppe.mitglieder];
            [r[nach], r[inGruppe]] = [r[inGruppe], r[nach]];
            props.setzen(gruppe.schluessel, r);
          };
          return (
            <tr key={z.pos} className={gruppe && !gruppe.entschieden ? 'stichkampfzeile' : undefined}>
              <td className="platzspalte">
                <Platz platz={i + 1} medaille={props.medaillen === true} />
              </td>
              <td>{props.name(z.pos)}</td>
              <td className="rechts">{z.spiele}</td>
              <td className="rechts">{z.punkte}</td>
              <td className="rechts">
                {z.gewonnen} : {z.verloren}
              </td>
              <td className="rechts">{z.diff > 0 ? `+${z.diff}` : z.diff}</td>
              <td className="rechts">
                {gruppe && (
                  <span className={`marke ${gruppe.entschieden ? '' : 'stichkampf'}`}>
                    {gruppe.entschieden ? 'Stichkampf entschieden' : 'Stichkampf offen'}
                  </span>
                )}
                {gruppe && props.bearbeitbar && (
                  <>
                    <button type="button" className="klein" disabled={inGruppe === 0} title="nach oben" onClick={() => schieben(inGruppe - 1)}>
                      ↑
                    </button>
                    <button
                      type="button"
                      className="klein"
                      disabled={inGruppe === gruppe.mitglieder.length - 1}
                      title="nach unten"
                      onClick={() => schieben(inGruppe + 1)}
                    >
                      ↓
                    </button>
                    {!gruppe.entschieden && inGruppe === 0 && (
                      <button
                        type="button"
                        className="klein faellig"
                        title="Der Stichkampf hat die angezeigte Reihenfolge bestätigt. Sonst erst mit ↑ ↓ umstellen."
                        onClick={() => props.setzen(gruppe.schluessel, [...gruppe.mitglieder])}
                      >
                        Reihenfolge bestätigen
                      </button>
                    )}
                    {gruppe.entschieden && inGruppe === 0 && (
                      <button type="button" title="Hebt die von Hand festgelegte Reihenfolge bei Gleichstand wieder auf." className="klein" onClick={() => props.setzen(gruppe.schluessel, null)}>
                        zurücksetzen
                      </button>
                    )}
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// Eine Spielzeile mit zwei Eingabefeldern. Gespeichert wird beim Verlassen
// des Feldes oder mit Enter.
function Spielzeile(props: {
  partie: TPartie;
  markiert?: boolean; // Partie markierter Teilnehmer, hervorgehoben
  raceTo: number;
  nameA: string;
  nameB: string;
  tisch: number | null;
  laufend: string | null; // laufender Stand am Tisch ("● Tisch 1 · 2 : 1"), nur zum Ansehen
  bearbeitbar: boolean;
  mitVerlauf: boolean; // die Aenderungsliste duerfen nur Leitungsrollen lesen
  mitVorgabe: boolean; // ohne Vereins-Rating keine Spalte Vorgabe
  speichern: (a: number | null, b: number | null) => void;
  verlauf: () => void;
  zuruecksetzen?: () => void; // nur Leitungsrollen
}) {
  const { partie: p } = props;
  const text = (w: number | null) => (w === null ? '' : String(w));
  const [a, setA] = useState(text(p.ergebnis_a));
  const [b, setB] = useState(text(p.ergebnis_b));
  const zeile = useRef<HTMLTableRowElement>(null);

  // Neuer Stand von aussen (Rueckgaengig, Verlauf, spaeter Tablet): uebernehmen,
  // solange hier niemand tippt.
  useEffect(() => {
    if (zeile.current?.contains(document.activeElement)) return;
    setA(text(p.ergebnis_a));
    setB(text(p.ergebnis_b));
  }, [p.ergebnis_a, p.ergebnis_b]);

  const zahl = (t: string) => (t.trim() === '' ? null : Number(t));
  // Gespeichert wird erst, wenn der Cursor die Zeile verlaesst, nicht beim
  // Wechsel zwischen den beiden Feldern desselben Spiels.
  const uebernehmen = (e: React.FocusEvent<HTMLInputElement>) => {
    const textA = standAnheben(a, p.vorgabe_a);
    const textB = standAnheben(b, p.vorgabe_b);
    setA(textA);
    setB(textB);
    if (e.relatedTarget && zeile.current?.contains(e.relatedTarget as Node)) return;
    const na = zahl(textA);
    const nb = zahl(textB);
    if (na === p.ergebnis_a && nb === p.ergebnis_b) return;
    props.speichern(na, nb);
  };
  const fertig = spielBeendet(p.ergebnis_a, p.ergebnis_b, props.raceTo);
  const vorgabeText = p.vorgabe_a || p.vorgabe_b ? `${p.vorgabe_a} : ${p.vorgabe_b}` : '–';
  const status = fertig
    ? p.rating_grund === 'Aufgabe'
      ? 'kampflos (Aufgabe)'
      : 'fertig'
    : props.laufend
      ? props.laufend
      : props.tisch !== null
      ? `● Tisch ${props.tisch}`
      : p.status === 'laeuft'
        ? 'läuft'
        : 'offen';

  const feld = (wert: string, setzen: (t: string) => void, platzhalter: number, gegner: string) =>
    props.bearbeitbar ? (
      <input
        className="zahlfeld"
        inputMode="numeric"
        value={wert}
        placeholder={String(platzhalter)}
        title={`${standHinweis(props.raceTo)}${platzhalter > 0 ? ` Mindestens die Vorgabe (${platzhalter}).` : ''}`}
        onChange={(e) => setzen(standEingabe(e.target.value, zahl(gegner), props.raceTo))}
        onBlur={uebernehmen}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          const felder = zeile.current?.querySelectorAll('input') ?? [];
          // Enter im ersten Feld springt ins zweite, im zweiten wird gespeichert
          if (e.target === felder[0] && felder[1]) (felder[1] as HTMLInputElement).focus();
          else (e.target as HTMLInputElement).blur();
        }}
      />
    ) : (
      <span>{wert === '' ? '–' : wert}</span>
    );

  return (
    <tr ref={zeile} className={[fertig ? 'gespielt' : '', props.markiert ? 'markiert' : ''].filter(Boolean).join(' ')}>
      <td>
        {props.nameA} – {props.nameB}
      </td>
      {props.mitVorgabe && <td className="rechts hinweis">{vorgabeText}</td>}
      <td className="rechts">
        {feld(a, setA, p.vorgabe_a, b)} : {feld(b, setB, p.vorgabe_b, a)}
      </td>
      <td className={fertig ? 'livelaeuft' : 'hinweis'}>{status}</td>
      <td className="rechts">
        {props.mitVerlauf && (
          <button type="button" className="klein" title="Verlauf" onClick={props.verlauf}>
            Verlauf
          </button>
        )}
        {props.bearbeitbar && props.zuruecksetzen && zuruecksetzbar(p) && (
          <>
            {' '}
            <button
              type="button"
              className="klein"
              title="Stellt die Partie zurück auf offen: Tisch frei, Ergebnis gelöscht, am Tablet wieder in der Spielauswahl. Braucht das Schutzwort."
              onClick={props.zuruecksetzen}
            >
              Zurücksetzen
            </button>
          </>
        )}
      </td>
    </tr>
  );
}

// Uebernommenes Altturnier: Endplaetze und Partien, nur lesen
function Altturnier({
  teilnehmer,
  partien,
  anzeige
}: {
  teilnehmer: TurnierTeilnehmer[];
  partien: TPartie[];
  anzeige: (id: string) => string;
}) {
  const plaetze = [...teilnehmer].sort((a, b) => (a.endplatz ?? 999) - (b.endplatz ?? 999));
  return (
    <div className="turnierzweier">
      <section className="block">
        <h2>Endtabelle</h2>
        <table className="tabelle kompakt">
          <tbody>
            {plaetze.map((t) => (
              <tr key={t.person_id}>
                <td className="platzspalte">{t.endplatz ? <Platz platz={t.endplatz} medaille /> : '–'}</td>
                <td>{anzeige(t.person_id)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="block">
        <h2>Partien ({partien.length})</h2>
        <table className="tabelle kompakt">
          <tbody>
            {partien.map((p) => (
              <tr key={p.id}>
                <td className="hinweis">{p.phase ?? ''}</td>
                <td>
                  {anzeige(p.spieler_a)} – {anzeige(p.spieler_b)}
                </td>
                <td className="rechts">
                  {p.ergebnis_a ?? '–'} : {p.ergebnis_b ?? '–'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hinweis">Übernommen aus TurnierPilot, nur zum Nachsehen.</p>
      </section>
    </div>
  );
}
