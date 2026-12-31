import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { useSitzung } from '../sitzung';
import LigaAnsicht, { andereBegegnungAnlegen, doppelBegegnungAnlegen } from './LigaAnsicht';
import DoppelPlanFelder, { DOPPEL_ZEILEN_STANDARD } from './DoppelPlanFelder';
import type { DoppelZeile } from './DoppelPlanFelder';
import TurnierAnsicht from './TurnierAnsicht';
import TeamvergleichAnsicht from './TeamvergleichAnsicht';
import TurnierDateiEinlesen from './TurnierDateiEinlesen';
import { GegnerPassAuswahl, GegnerPassKnopf, gegnerGaesteAnlegen } from './GegnerPass';
import type { GegnerAuswahl } from './GegnerPass';
import type { Mannschaftspass } from '../mannschaftspass';
import Ausschreibungen from './Ausschreibungen';
import { LIGEN, doppelBegegnungIds, doppelPlanAusEingabe, doppelVon, partnerVon, spieltagStand, zweiteBegegnungIds } from '../liga';
import type { Ausspielziele, DoppelPartie, Dritt, LigaKennung } from '../liga';
import type { Ausschreibung } from '../ausschreibung';
import { saisonAus } from '../mannschaften';
import { importMarke } from '../importquelle';
import { artenTooltip, ratingAn, ratingWertenVorbelegung, vereinsEinstellungen } from '../vereinseinstellungen';
import { MODUS_ERKLAERUNG, MODUS_OFFEN_TEXT, MODUS_TEXT, modusName, modusTooltip } from '../modus-text';
import type { ModusWahl } from '../modus-text';
import { kurzesRaceHinweis } from '../vorgabe';
import { Pflichthinweis, usePflicht } from '../pflicht';
import { useUngespeichert, weichtAb } from '../ungespeichert';
import { useRueckfrage } from '../rueckfrage';
import { TEAM_VORGABE, ZIEL_GRENZEN } from '../teamvergleich';
import type { Reihenfolge } from '../reihenfolge';
import { fuerTabletsZuAlt } from '../laufend';
import { KEIN_FILTER, LIGA_ART, artInListe, artenFuerListe, auswahl, filterAktiv, fruehereGegner, passt } from '../turnierliste';
import type { ListenFilter } from '../turnierliste';
import type { TeamvergleichEinstellungen } from '../teamvergleich';
import type { Disziplin, Mannschaft, Serie, Turnier, TurnierModus, TurnierStatus } from '../datenbank.types';

// Turnierliste. Turnierleiter, Sportwart und Vereins-Admin legen Turniere an
// und fuehren sie; Mitglieder sehen alles nur zum Lesen.

export const DISZIPLIN_TEXT: Record<Disziplin, string> = {
  '8-ball': '8-Ball',
  '9-ball': '9-Ball',
  '10-ball': '10-Ball',
  'multi-ball': 'Multi-Ball',
  '14-1': '14.1'
};

// Serie ohne feste Disziplin bzw. Turnier, dessen Disziplin noch offen ist
export const DISZIPLIN_OFFEN_TEXT = 'am Spieltag festgelegt';

// Disziplin eines Turniers fuer die Anzeige: offen, bis sie festgelegt ist
export function turnierDisziplinText(t: Pick<Turnier, 'disziplin' | 'einstellungen'>): string {
  return (t.einstellungen as TurnierEinstellungen | null)?.disziplinOffen ? 'Disziplin offen' : DISZIPLIN_TEXT[t.disziplin];
}

export const STATUS_TEXT: Record<TurnierStatus, string> = {
  geplant: 'in Vorbereitung',
  laeuft: 'läuft',
  beendet: 'beendet',
  abgebrochen: 'abgebrochen'
};

// Was ein Turnier in turniere.einstellungen mitbringt
export type TurnierEinstellungen = {
  raceTo?: number; // Einzelgruppe und Gruppenphase
  racePhase2?: number; // Zwei Gruppen: Platzierungsduelle
  phase2?: { A: string[]; B: string[] }; // Zwei Gruppen: beim Start von Phase 2 fixierte Gruppenreihenfolge
  tausch?: { raus: string; rein: string; von: string; nach: string; zeit: string }[]; // Gruppentausch von Hand
  // Gruppen mit KO
  gruppenzahl?: number; // 2 oder 4, fest ab der Auslosung
  weiter?: number; // Spieler je Gruppe in der KO-Runde
  paarung?: number; // 1 Standard, 2 ueber Kreuz (nur zwei Gruppen, KO-Feld 8)
  raceKo?: { R16?: number; QF?: number; SF?: number; FIN?: number }; // Halbfinale gilt auch fuer Platz 3
  racePhase3?: number;
  ko?: { seeds: string[]; option: number; gruppenzahl: number; weiter: number; reihung: Record<string, string[]> };
  phase3?: { reihung: string[]; abPlatz: number };
  nachgetragen?: { person: string; gruppe: string | null; zeit: string }[]; // Nachzuegler fuer den Bericht
  // Aufgabe: Wer hier steht, verliert alle offenen und kuenftigen Spiele
  // kampflos (Race to : 0, nicht fuers Rating); Reihenfolge = Zeitpunkt
  aufgaben?: { person: string; zeit: string; grund?: string }[];
  // Doppel-KO (src/doppelko.ts): Race je Abschnitt, Gesetzte vor der Auslosung
  // (Rang 1, 2 ...) und die beim Auslosen festgelegte Setzliste
  raceDko?: { G?: number; V?: number; VF?: number; HF?: number; FIN?: number };
  dkoGesetzt?: string[];
  dko?: { setzliste: string[] };
  // Liga-Spieltag (Begegnung)
  liga?: {
    liga: LigaKennung;
    spieltag: number;
    heim: boolean; // Heimrecht der eigenen Mannschaft im ersten Spiel
    gegner: string; // Name der gegnerischen Mannschaft
    eigene: string; // Name der eigenen Mannschaft
    mannschaft_id?: string | null; // gemeldete Mannschaft, fuer Kader und Saisonuebersicht
    ziele: Ausspielziele;
    // Alter Stand (bis 01.11.2026): Rueckrunde 14.1, 10-, 9-, 8-Ball statt wie die Hinrunde
    rueckGedreht?: boolean;
    // Ein Spieltag besteht aus zwei Begegnungen am selben Tag; in der zweiten
    // wechselt das Heimrecht (BLVN, 2er-Spieltage).
    begegnung: 1 | 2;
    // Verdeckte Aufstellung: je Runde und Mannschaft, bis der Kapitaen sie freigibt
    verdeckt?: { hin?: { heim?: boolean; gast?: boolean }; rueck?: { heim?: boolean; gast?: boolean } };
    // Mannschaft tritt in der Runde nur zu dritt an: die Partie mit * (Nr. 4
    // bzw. 5) bleibt auf ihrer Seite leer und zaehlt kampflos (src/liga.ts)
    dritt?: Dritt;
    bemerkung?: string; // Bemerkungen zur Begegnung, wie im Spielbericht P-01
    // Hin- und Rueckrunde einzeln fuer die Tablets freigegeben; fehlt der
    // Eintrag bei einem laufenden Spieltag (alter Stand), gelten beide als gestartet
    gestartet?: { hin?: boolean; rueck?: boolean };
    partner?: string; // die jeweils andere Begegnung des Spieltags
    // Gaeste der gegnerischen Mannschaft (aus ihrem Mannschaftspass oder hier
    // angelegt); die Aufstellung bietet auf der Gegnerseite nur sie an
    gegnerKader?: string[];
    // Halbe Aufstellung: Spiele, in denen erst eine Seite feststeht (Schluessel
    // ist die Spielnummer). Mit beiden Spielern wird daraus eine Partie.
    // Im Doppel zusaetzlich der zweite Spieler je Seite (heim2, gast2)
    aufstellung?: Record<string, { heim?: string | null; gast?: string | null; heim2?: string | null; gast2?: string | null }>;
    quelle?: string; // URL des eingelesenen Spielberichts
    // Doppel-Begegnung (nur Spass-Liga, src/liga.ts): Sie selbst traegt
    // art 'doppel', ihren Plan und den Verweis auf die 1. Begegnung; die
    // 1. Begegnung verweist ueber doppel auf sie.
    art?: 'doppel';
    haupt?: string;
    doppel?: string;
    doppelPlan?: DoppelPartie[];
  };
  vorgabe?: { aktiv: boolean; staerke: number; obergrenze: number };
  handReihenfolge?: Record<string, number[]>;
  pausiert?: boolean; // Tablets starten keine neuen Spiele
  art?: string; // Turnierart (Bezeichnung aus der Liste des Vereins, beim Anlegen festgehalten)
  // Disziplin wird erst am Turniertag festgelegt (nicht bei Serien mit fester Disziplin).
  // turniere.disziplin traegt bis dahin einen Platzhalter; Auslosen geht erst danach.
  disziplinOffen?: boolean;
  // Modus wird am Turniertag nach der Teilnehmerzahl festgelegt (Vorschlag nach
  // den Grenzen auf der Seite System). turniere.modus traegt bis dahin einen Platzhalter.
  modusOffen?: boolean;
  chat?: boolean; // Chat fuer Zuschauer (nur wenn der Verein ihn eingeschaltet hat)
  live?: boolean; // Live-Uebertragung, solange das Turnier laeuft (fehlt: an; Stufe 25)
  reihenfolge?: Reihenfolge; // Gruppenrunden in Spielplan, Tablets und TV (src/reihenfolge.ts); fehlt: abwechselnd
  tvAnsicht?: 'auslosung' | 'live' | 'livenaechste' | 'naechste' | 'results' | 'spieltag' | 'teamstand' | 'gruppenstand' | 'endplaetze' | 'turnierbaum'; // was die Fernseher zeigen (spieltag: Liga, alle Begegnungen; livenaechste: Live-Tische mit naechsten Spielen bei 3 bis 6 Tischen)
  tvLiveGewechselt?: boolean; // TV einmal selbsttaetig von der Auslosung auf Live-Tische gestellt
  beginn?: string; // erstes Ergebnis (Zeitprognose)
  ausschreibung?: Ausschreibung; // Einladung zum Turnier (src/ausschreibung.ts)
  teamvergleich?: TeamvergleichEinstellungen; // Teamvergleich (src/teamvergleich.ts)
};

const heute = () => new Date().toISOString().slice(0, 10);

// Die Disziplin, die eine Serie vorgibt; null, wenn sie am Spieltag festgelegt wird
const festeDisziplin = (s: Serie | null | undefined): Disziplin | null =>
  s?.disziplin === '8-ball' || s?.disziplin === '9-ball' || s?.disziplin === '10-ball' ? s.disziplin : null;

export default function Turniere({
  hervorheben,
  startSerie,
  startSerieErledigt
}: {
  hervorheben?: string | null;
  startSerie?: string | null; // "Neues Turnier" auf der Seite "Serien"
  startSerieErledigt?: () => void;
}) {
  const { verein, darf } = useSitzung();
  const darfLeiten = darf('vereinsadmin', 'sportwart', 'turnierleiter');
  // Ohne Vereins-Rating: kein Handicap, Rating-Haken ausgeblendet (gewertet wird weiter)
  const mitRating = ratingAn(verein);

  const [turniere, setTurniere] = useState<Turnier[]>([]);
  const [serien, setSerien] = useState<Serie[]>([]);
  const [geladen, setGeladen] = useState(false);
  const [offen, setOffen] = useState<string | null>(null);
  const [formular, setFormular] = useState(false);
  // Turnier-Datei aus TurnierPilot oder einem anderen Verein einlesen
  const [dateiEinlesen, setDateiEinlesen] = useState(false);
  // Turnier, das im Formular geaendert wird (null: neues Turnier)
  const [bearbeitet, setBearbeitet] = useState<Turnier | null>(null);
  const [rueckfrage, fragen] = useRueckfrage();
  const [fehler, setFehler] = useState<string | null>(null);
  const pflicht = usePflicht();

  // Formularfelder
  const [name, setName] = useState('');
  const [datum, setDatum] = useState(heute());
  // 'offen': Disziplin wird am Turniertag festgelegt (nicht bei Serien mit fester Disziplin)
  const [disziplin, setDisziplin] = useState<Disziplin | 'offen'>('9-ball');
  // 'offen': Modus wird am Turniertag nach der Teilnehmerzahl festgelegt
  const [modus, setModus] = useState<TurnierModus | 'offen'>('einzelgruppe');
  const [raceTo, setRaceTo] = useState('5');
  const [racePhase2, setRacePhase2] = useState('5');
  const [raceKo, setRaceKo] = useState({ R16: '5', QF: '5', SF: '5', FIN: '5', P3: '5' });
  // Doppel-KO: die Gewinnerrunde spielt mit Race to (raceTo)
  const [raceDko, setRaceDko] = useState({ V: '5', VF: '5', HF: '5', FIN: '5' });
  const [liga, setLiga] = useState<LigaKennung>('kreisliga');
  const [spieltag, setSpieltag] = useState('1');
  const [heim, setHeim] = useState(true);
  const [gegner, setGegner] = useState('');
  const [eigeneMannschaft, setEigeneMannschaft] = useState('');
  const [mannschaften, setMannschaften] = useState<Mannschaft[]>([]);
  const [mannschaftId, setMannschaftId] = useState('');
  // Gegner aus seinem Mannschaftspass: eingelesene Datei, bis "Uebernehmen",
  // danach die Auswahl, die beim Anlegen zu Gaesten wird
  const [gegnerPass, setGegnerPass] = useState<Mannschaftspass | null>(null);
  const [gegnerAuswahl, setGegnerAuswahl] = useState<GegnerAuswahl | null>(null);
  // Speichern laeuft: ein zweiter Klick auf "Anlegen" darf nichts ein zweites Mal anlegen
  // (sonst entstehen z. B. die Gaeste aus dem Pass doppelt). Der Ref sperrt sofort,
  // der Zustand sperrt den Knopf sichtbar.
  const speichertRef = useRef(false);
  const [speichert, setSpeichert] = useState(false);
  // Spaß-Liga: eigene Ausspielziele
  const [ziele, setZiele] = useState({ punkte141: '50', aufnahmen141: '20', '8-ball': '4', '9-ball': '5', '10-ball': '4' });
  // Spaß-Liga: Doppel-Begegnung zwischen 1. und 2. Begegnung
  const [mitDoppel, setMitDoppel] = useState(false);
  const [doppelZeilen, setDoppelZeilen] = useState<DoppelZeile[]>(DOPPEL_ZEILEN_STANDARD);
  const [serieId, setSerieId] = useState('');
  const [vorgabeAn, setVorgabeAn] = useState(false);
  const [staerke, setStaerke] = useState('75');
  const [obergrenze, setObergrenze] = useState('0');
  const [ratingWerten, setRatingWerten] = useState(false);
  const [art, setArt] = useState('');
  const [chat, setChat] = useState(true);
  // Teamvergleich: Ziel, Race to je Match-Art, Teamnamen
  const [tvZiel, setTvZiel] = useState(String(TEAM_VORGABE.ziel));
  const [tvRace, setTvRace] = useState({ team: '5', doppel: '5', einzel: '5' });
  const [tvTeamA, setTvTeamA] = useState(TEAM_VORGABE.teams.A.name);
  const [tvTeamB, setTvTeamB] = useState(TEAM_VORGABE.teams.B.name);
  const [live, setLive] = useState(true);
  // Filter der Turnierliste nach Turnierart ('' = alle)
  const [artFilter, setArtFilter] = useState('');
  // Filterzeile: Name, Jahr, Disziplin, Modus, Stand; bleibt beim Oeffnen eines Turniers
  const [listenFilter, setListenFilter] = useState<ListenFilter>(KEIN_FILTER);
  // Ausgleich in Prozent aus den Rating-Einstellungen, falls der Verein keinen eigenen vorgibt
  const [ratingStaerke, setRatingStaerke] = useState(75);
  const vorgaben = vereinsEinstellungen(verein?.einstellungen);

  // Stand des Formulars; beim Oeffnen festgehalten, damit ein Wechsel nach
  // Aenderungen nachfragt
  const formularStand = formular
    ? { name, datum, disziplin, modus, raceTo, racePhase2, raceKo, raceDko, liga, spieltag, heim, gegner, gegnerAuswahl, eigeneMannschaft,
        mannschaftId, ziele, mitDoppel, doppelZeilen, serieId, vorgabeAn, staerke, obergrenze, ratingWerten, art, chat, live,
        tvZiel, tvRace, tvTeamA, tvTeamB }
    : null;
  const [ursprung, setUrsprung] = useState<unknown>(null);
  useEffect(() => {
    // Laeuft nach dem Rendern, in dem sich das Formular geoeffnet hat - dann
    // sind alle Vorgaben schon gesetzt.
    setUrsprung(formularStand);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formular]);
  const wechselErlaubt = useUngespeichert(
    'turnier',
    weichtAb(formularStand, ursprung),
    bearbeitet
      ? `Die Änderungen an „${bearbeitet.name}“`
      : name.trim()
        ? `Das neue Turnier „${name.trim()}“`
        : 'Das neue Turnier',
    () => anlegen()
  );

  const laden = useCallback(async () => {
    if (!verein) return;
    const [turnierAntwort, serienAntwort, einstellungAntwort, mannschaftAntwort] = await Promise.all([
      supabase.from('turniere').select('*').eq('verein_id', verein.id).order('datum', { ascending: false }),
      supabase.from('serien').select('*').eq('verein_id', verein.id).eq('aktiv', true).order('name'),
      supabase.from('rating_einstellungen').select('staerke_prozent').eq('verein_id', verein.id).maybeSingle(),
      supabase.from('mannschaften').select('*').eq('verein_id', verein.id).eq('aktiv', true).order('rang')
    ]);
    if (turnierAntwort.error) setFehler(turnierAntwort.error.message);
    setTurniere(turnierAntwort.data ?? []);
    setSerien(serienAntwort.data ?? []);
    setMannschaften(mannschaftAntwort.data ?? []);
    if (einstellungAntwort.data) setRatingStaerke(einstellungAntwort.data.staerke_prozent);
    setGeladen(true);
  }, [verein]);

  useEffect(() => {
    void laden();
  }, [laden]);

  // Gemeldete Mannschaften der Saison, in die das Datum faellt
  const mannschaftenDerSaison = mannschaften.filter((m) => m.saison === saisonAus(datum, vorgaben.saisonbeginn));
  const gewaehlteMannschaft = mannschaftenDerSaison.find((m) => m.id === mannschaftId) ?? null;
  const gewaehlteSerie = serien.find((s) => s.id === serieId) ?? null;

  // Die Mannschaft bringt ihre Liga mit; frei eingetragene Namen nicht.
  function mannschaftWaehlen(id: string) {
    setMannschaftId(id);
    const m = mannschaftenDerSaison.find((x) => x.id === id);
    if (m?.liga && m.liga in LIGEN) setLiga(m.liga as LigaKennung);
  }

  // Kurze Races stufen die Vorgabe grob ab; beim Anlegen darauf hinweisen
  // Bei "am Turniertag festlegen" gelten die Race-Felder aller Modi
  const mitZwei = modus === 'zwei-gruppen' || modus === 'offen';
  const mitKoFeldern = modus === 'gruppen-ko' || modus === 'offen';
  const mitDkoFeldern = modus === 'doppel-ko' || modus === 'offen';
  const istTeam = modus === 'teamvergleich';
  // Eine Serie mit fester Disziplin gibt sie vor; der Teamvergleich kennt kein spaeteres Festlegen
  const disziplinSpaeter = !istTeam && (!gewaehlteSerie || gewaehlteSerie.disziplin === null);
  // Im Formular angebotene Modi. Ein Liga-Spieltag entsteht nur neu; ein
  // Teamvergleich bleibt einer, denn Teams und Spielplan passen zu keinem anderen
  const modi: ModusWahl[] = [
    'einzelgruppe', 'zwei-gruppen', 'gruppen-ko', 'doppel-ko', 'offen',
    ...(!bearbeitet ? (['liga'] as const) : []),
    ...(!bearbeitet || bearbeitet.modus === 'teamvergleich' ? (['teamvergleich'] as const) : [])
  ];
  const hinweisKurzesRace = kurzesRaceHinweis([
    Number(raceTo),
    ...(mitZwei ? [Number(racePhase2)] : []),
    ...(mitKoFeldern ? Object.values(raceKo).map(Number) : []),
    ...(mitDkoFeldern ? Object.values(raceDko).map(Number) : [])
  ]);

  // Formular mit den Vorgaben des Vereins oeffnen; serie kommt vom Knopf auf der Seite "Serien"
  function neuesTurnier(serie: Serie | null) {
    setBearbeitet(null);
    // Vorgaben aus der Seite "System"
    const t = vorgaben.turnier;
    const race = String(t.raceTo);
    setSerieId(serie?.id ?? '');
    setDisziplin(festeDisziplin(serie) ?? t.disziplin);
    setModus(t.modus);
    setRaceTo(race);
    setRacePhase2(race);
    setRaceKo({ R16: race, QF: race, SF: race, FIN: race, P3: race });
    setRaceDko({ V: race, VF: race, HF: race, FIN: race });
    setVorgabeAn(t.vorgabe);
    setStaerke(String(t.staerke ?? ratingStaerke));
    setObergrenze(String(t.obergrenze));
    setRatingWerten(ratingWertenVorbelegung(vorgaben));
    setArt(t.art ?? '');
    setChat(true);
    setLive(true);
    setTvZiel(String(TEAM_VORGABE.ziel));
    setTvRace({ team: '5', doppel: '5', einzel: '5' });
    setTvTeamA(TEAM_VORGABE.teams.A.name);
    setTvTeamB(TEAM_VORGABE.teams.B.name);
    setMitDoppel(false);
    setDoppelZeilen(DOPPEL_ZEILEN_STANDARD.map((z) => ({ ...z })));
    setGegner('');
    setGegnerPass(null);
    setGegnerAuswahl(null);
    setLiga(vorgaben.liga.liga);
    // Standard-Mannschaft nach Nummer im Mannschaftspass, sonst die erste der Saison
    const rang = vorgaben.liga.mannschaftRang;
    const standard = mannschaftenDerSaison.find((m) => m.rang === rang) ?? mannschaftenDerSaison[0];
    setMannschaftId(standard?.id ?? '');
    // Wie beim Waehlen: Die Mannschaft bringt ihre Liga mit
    if (standard?.liga && standard.liga in LIGEN) setLiga(standard.liga as LigaKennung);
    setFormular(true);
  }

  // Von der Seite "Serien" gekommen: Formular gleich mit dieser Serie oeffnen, einmal
  const serieGestartet = useRef(false);
  useEffect(() => {
    if (!startSerie || !geladen || serieGestartet.current) return;
    serieGestartet.current = true;
    const serie = serien.find((s) => s.id === startSerie);
    if (serie && darfLeiten) neuesTurnier(serie);
    startSerieErledigt?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startSerie, geladen]);

  async function anlegen() {
    if (speichertRef.current) return;
    speichertRef.current = true;
    setSpeichert(true);
    try {
      await anlegenLauf();
    } finally {
      speichertRef.current = false;
      setSpeichert(false);
    }
  }

  async function anlegenLauf() {
    if (!verein) return;
    setFehler(null);
    const race = Number(raceTo);
    if (!pflicht.pruefen()) return;
    const race2 = Number(racePhase2);
    if (!Number.isInteger(race) || race < 1 || race > 25) return pflicht.melden('Race to zwischen 1 und 25.');
    if (mitZwei && (!Number.isInteger(race2) || race2 < 1 || race2 > 25)) {
      return pflicht.melden('Race to für die Platzierungsduelle zwischen 1 und 25.');
    }
    const ko = Object.fromEntries(Object.entries(raceKo).map(([k, v]) => [k, Number(v)]));
    if (mitKoFeldern && Object.values(ko).some((x) => !Number.isInteger(x) || x < 1 || x > 25)) {
      return pflicht.melden('Race to je Runde zwischen 1 und 25.');
    }
    const dko = Object.fromEntries(Object.entries(raceDko).map(([k, v]) => [k, Number(v)]));
    if (mitDkoFeldern && Object.values(dko).some((x) => !Number.isInteger(x) || x < 1 || x > 25)) {
      return pflicht.melden('Race to je Abschnitt zwischen 1 und 25.');
    }
    const eigeneZiele: Ausspielziele = {
      punkte141: Number(ziele.punkte141),
      aufnahmen141: Number(ziele.aufnahmen141),
      '8-ball': Number(ziele['8-ball']),
      '9-ball': Number(ziele['9-ball']),
      '10-ball': Number(ziele['10-ball'])
    };
    if (
      modus === 'liga' &&
      liga === 'spass' &&
      Object.values(eigeneZiele).some((x) => !Number.isInteger(x) || x < 1 || x > 200)
    ) {
      return pflicht.melden('Ausspielziele: ganze Zahlen zwischen 1 und 200.');
    }
    const mitDoppelBegegnung = modus === 'liga' && liga === 'spass' && mitDoppel && !bearbeitet;
    const doppelGeprueft = mitDoppelBegegnung ? doppelPlanAusEingabe(doppelZeilen) : null;
    if (doppelGeprueft && doppelGeprueft.fehler !== null) return pflicht.melden(doppelGeprueft.fehler);
    // Teamvergleich: Ziel und Race to je Match-Art; Kapitaene setzt die Turnieransicht, sie bleiben beim Aendern
    let teamvergleich: TeamvergleichEinstellungen | undefined;
    if (istTeam) {
      const tvZ = Number(tvZiel);
      const r = { team: Number(tvRace.team), doppel: Number(tvRace.doppel), einzel: Number(tvRace.einzel) };
      if (!Number.isInteger(tvZ) || tvZ < ZIEL_GRENZEN.min || tvZ > ZIEL_GRENZEN.max) {
        return pflicht.melden(`Sieg bei ${ZIEL_GRENZEN.min} bis ${ZIEL_GRENZEN.max} Punkten.`);
      }
      if (Object.values(r).some((x) => !Number.isInteger(x) || x < 1 || x > 15)) return pflicht.melden('Race to: 1 bis 15.');
      const alt = (bearbeitet?.einstellungen as TurnierEinstellungen | null)?.teamvergleich;
      teamvergleich = {
        ziel: tvZ,
        race: r,
        teams: { A: { ...alt?.teams.A, name: tvTeamA.trim() }, B: { ...alt?.teams.B, name: tvTeamB.trim() } },
        einzelFuersRating: ratingWerten
      };
    }
    // Spieler aus dem Mannschaftspass des Gegners als Gaeste anlegen; ihre IDs
    // stehen im Spieltag, damit die Aufstellung nur sie anbietet
    let gegnerKader: string[] | null = null;
    if (modus === 'liga' && gegnerAuswahl && !bearbeitet) {
      const r = await gegnerGaesteAnlegen(verein.id, gegnerAuswahl);
      if (r.fehler !== null) return setFehler(r.fehler);
      gegnerKader = r.ids;
    }
    const einstellungen: TurnierEinstellungen = {
      raceTo: teamvergleich ? teamvergleich.race.einzel : race,
      ...(teamvergleich ? { teamvergleich } : {}),
      ...(modus === 'liga'
        ? {
            liga: {
              liga,
              spieltag: Math.max(1, Number(spieltag) || 1),
              heim,
              gegner: gegner.trim(),
              eigene: gewaehlteMannschaft?.name ?? (eigeneMannschaft.trim() || verein.name),
              mannschaft_id: mannschaftId || null,
              ziele: liga === 'spass' ? eigeneZiele : LIGEN[liga].ziele,
              begegnung: 1 as const,
              ...(gegnerKader ? { gegnerKader } : {})
            }
          }
        : {}),
      ...(mitZwei ? { racePhase2: race2 } : {}),
      ...(mitKoFeldern
        ? { raceKo: { R16: ko.R16, QF: ko.QF, SF: ko.SF, FIN: ko.FIN }, racePhase3: ko.P3 }
        : {}),
      ...(mitDkoFeldern ? { raceDko: { G: race, V: dko.V, VF: dko.VF, HF: dko.HF, FIN: dko.FIN } } : {}),
      vorgabe: {
        // In der Liga wird ohne Vorgabe gespielt (Ausschreibung, Abschnitt Modus)
        aktiv: modus === 'liga' || istTeam || !mitRating ? false : vorgabeAn,
        staerke: Math.min(100, Math.max(0, Number(staerke) || 0)),
        obergrenze: Math.max(0, Number(obergrenze) || 0)
      },
      chat: vorgaben.chat && chat,
      live,
      ...(modus !== 'liga' && disziplin === 'offen' ? { disziplinOffen: true } : {}),
      ...(modus === 'offen' ? { modusOffen: true } : {})
    };
    // Platzhalter, solange der Modus offen ist; festgelegt wird vor dem Auslosen
    const dbModus: TurnierModus = modus === 'offen' ? 'einzelgruppe' : modus;
    // Platzhalter, solange die Disziplin offen ist; festgelegt wird vor dem Auslosen
    const dbDisziplin: Disziplin =
      modus === 'liga' ? 'multi-ball' : disziplin === 'offen' ? vorgaben.turnier.disziplin : disziplin;
    const dbSerie = istTeam ? null : serieId || null;
    if (bearbeitet) return aenderungSpeichern(bearbeitet, einstellungen, dbDisziplin, dbModus);
    const { data, error } = await supabase
      .from('turniere')
      .insert({
        verein_id: verein.id,
        name: name.trim(),
        datum,
        disziplin: dbDisziplin,
        modus: dbModus,
        serie_id: dbSerie,
        status: 'geplant',
        rating_werten: ratingWerten,
        einstellungen: art && modus !== 'liga' ? { ...einstellungen, art } : einstellungen
      })
      .select('*')
      .single();
    if (error || !data) return setFehler(error?.message ?? 'Turnier nicht angelegt.');
    // Ein Liga-Spieltag hat immer zwei Begegnungen; die zweite gleich mit anlegen.
    // Klappt das nicht, holt der Umschalter in der Liga-Ansicht sie nach.
    if (modus === 'liga') {
      const zweite = await andereBegegnungAnlegen(data);
      if (zweite.fehler !== null) setFehler(`Die 2. Begegnung wurde nicht angelegt: ${zweite.fehler}`);
      // Die Doppel-Begegnung haengt an der 1. Begegnung; frisch lesen, denn
      // andereBegegnungAnlegen hat dort den Verweis auf die 2. ergaenzt
      if (doppelGeprueft?.plan) {
        const { data: erste } = await supabase.from('turniere').select('*').eq('id', data.id).single();
        const doppel = erste ? await doppelBegegnungAnlegen(erste, doppelGeprueft.plan) : null;
        if (doppel && doppel.fehler !== null) setFehler(`Die Doppel-Begegnung wurde nicht angelegt: ${doppel.fehler}`);
      }
    }
    setFormular(false);
    setName('');
    await laden();
    setOffen(data.id);
    return true;
  }

  // Formular mit den Werten eines Turniers fuellen (Aendern bis zur Auslosung)
  function formularAus(t: Turnier) {
    const e = (t.einstellungen ?? {}) as TurnierEinstellungen;
    const race = String(e.raceTo ?? vorgaben.turnier.raceTo);
    setName(t.name);
    setDatum(t.datum);
    setDisziplin(e.disziplinOffen ? 'offen' : t.disziplin);
    setModus(e.modusOffen ? 'offen' : t.modus);
    setRaceTo(race);
    setRacePhase2(String(e.racePhase2 ?? race));
    setRaceKo({
      R16: String(e.raceKo?.R16 ?? race),
      QF: String(e.raceKo?.QF ?? race),
      SF: String(e.raceKo?.SF ?? race),
      FIN: String(e.raceKo?.FIN ?? race),
      P3: String(e.racePhase3 ?? race)
    });
    setRaceDko({
      V: String(e.raceDko?.V ?? race),
      VF: String(e.raceDko?.VF ?? race),
      HF: String(e.raceDko?.HF ?? race),
      FIN: String(e.raceDko?.FIN ?? race)
    });
    setSerieId(t.serie_id ?? '');
    setVorgabeAn(e.vorgabe?.aktiv ?? false);
    setStaerke(String(e.vorgabe?.staerke ?? ratingStaerke));
    setObergrenze(String(e.vorgabe?.obergrenze ?? 0));
    setChat(e.chat ?? false);
    setLive(e.live ?? true);
    setRatingWerten(t.rating_werten);
    setArt(e.art ?? '');
    const tv = e.teamvergleich ?? TEAM_VORGABE;
    setTvZiel(String(tv.ziel));
    setTvRace({ team: String(tv.race.team), doppel: String(tv.race.doppel), einzel: String(tv.race.einzel) });
    setTvTeamA(tv.teams.A.name);
    setTvTeamB(tv.teams.B.name);
    pflicht.zuruecksetzen();
    setBearbeitet(t);
    setFormular(true);
  }

  // Zurueck in die Turnieransicht, Formular leeren
  function aendernBeenden(t: Turnier) {
    setFormular(false);
    setBearbeitet(null);
    setName('');
    setDatum(heute());
    setSerieId('');
    setOffen(t.id);
  }

  async function aenderungSpeichern(t: Turnier, formEinstellungen: TurnierEinstellungen, dbDisziplin: Disziplin, dbModus: TurnierModus) {
    // Frisch lesen: Ausschreibung und Turnierart koennen sich in der Ansicht geaendert haben
    const { data: aktuell, error: lesefehler } = await supabase
      .from('turniere')
      .select('status, einstellungen')
      .eq('id', t.id)
      .single();
    if (lesefehler || !aktuell) return setFehler(lesefehler?.message ?? 'Turnier nicht gefunden.');
    if (aktuell.status !== 'geplant') {
      return setFehler('Das Turnier ist schon ausgelost; ändern lässt es sich nicht mehr.');
    }
    const warOffen = Boolean((t.einstellungen as TurnierEinstellungen | null)?.modusOffen);
    const modusNeu = dbModus !== t.modus || warOffen !== (modus === 'offen');
    if (
      modusNeu &&
      !(await fragen(
        `Modus von „${modusName(warOffen ? 'offen' : t.modus)}“ auf „${modusName(modus)}“ ändern?\nFeste Gruppen-Setzungen der Teilnehmer werden dabei gelöscht.`,
        'Ändern'
      ))
    ) {
      return;
    }
    // Was das Formular festlegt, kommt neu; alles andere (Ausschreibung,
    // TV-Ansicht ...) bleibt. Bei neuem Modus fallen dessen Vorbereitungen weg.
    const behalten = { ...((aktuell.einstellungen ?? {}) as TurnierEinstellungen) };
    const vomFormular: (keyof TurnierEinstellungen)[] = ['raceTo', 'racePhase2', 'raceKo', 'racePhase3', 'raceDko', 'vorgabe', 'art', 'chat', 'live', 'disziplinOffen', 'modusOffen', 'teamvergleich'];
    const modusAbhaengig: (keyof TurnierEinstellungen)[] = [
      'gruppenzahl', 'weiter', 'paarung', 'ko', 'phase2', 'phase3', 'handReihenfolge', 'tausch', 'nachgetragen', 'dko', 'dkoGesetzt'
    ];
    for (const k of [...vomFormular, ...(modusNeu ? modusAbhaengig : [])]) delete behalten[k];
    const { error } = await supabase
      .from('turniere')
      .update({
        name: name.trim(),
        datum,
        disziplin: dbDisziplin,
        modus: dbModus,
        serie_id: istTeam ? null : serieId || null,
        rating_werten: ratingWerten,
        einstellungen: { ...behalten, ...formEinstellungen, ...(art ? { art } : {}) }
      })
      .eq('id', t.id);
    if (error) return setFehler(error.message);
    if (modusNeu) {
      const { error: e2 } = await supabase
        .from('turnier_teilnehmer')
        .update({ gruppe: null, gesetzt: false })
        .eq('turnier_id', t.id);
      if (e2) return setFehler(e2.message);
    }
    await laden();
    aendernBeenden(t);
    return true;
  }

  if (!verein) return <p className="hinweis">Kein Verein zugeordnet.</p>;

  const gegnerVorschlaege = fruehereGegner(
    turniere.map((t) => ({ modus: t.modus, gegner: ((t.einstellungen ?? {}) as TurnierEinstellungen).liga?.gegner }))
  );

  // Turnierarten fuer Spalte und Filter; Liga-Spieltage heissen dort immer "Liga"
  const artVon = (t: Turnier) => artInListe(t.modus, ((t.einstellungen ?? {}) as TurnierEinstellungen).art);
  const artenInListe = artenFuerListe(
    vorgaben.turnierarten,
    turniere.map((t) => ({ modus: t.modus, art: ((t.einstellungen ?? {}) as TurnierEinstellungen).art }))
  );

  // Die 2. Begegnung eines Spieltags bekommt keine eigene Zeile; in turniere
  // bleibt sie, damit der Umschalter der Liga-Ansicht sie findet.
  const zweite = zweiteBegegnungIds(turniere);
  const doppelIds = doppelBegegnungIds(turniere);
  const modusText = (t: Turnier) =>
    (t.einstellungen as TurnierEinstellungen | null)?.modusOffen ? 'Modus offen' : MODUS_TEXT[t.modus];
  const alleZeilen = turniere
    .filter((t) => !zweite.has(t.id) && !doppelIds.has(t.id) && (!artFilter || artVon(t) === artFilter))
    .map((t) => {
      // Liga-Spieltag: eine Zeile fuer beide Begegnungen
      const partner = t.modus === 'liga' ? partnerVon(t, turniere) : null;
      const doppel = t.modus === 'liga' ? doppelVon(t, turniere) : null;
      const stand = spieltagStand(t.status, partner?.status ?? null, doppel?.status ?? null);
      const text = { name: t.name, datum: t.datum, disziplin: turnierDisziplinText(t), modus: modusText(t), stand: STATUS_TEXT[stand.status] };
      return { t, stand, text };
    });
  const zeilen = alleZeilen.filter((z) => passt(z.text, listenFilter));
  const wahl = auswahl(alleZeilen.map((z) => z.text));
  // Ein gewaehlter Wert bleibt in der Auswahl, auch wenn ihn der Art-Filter gerade ausblendet
  const mitGewaehltem = (liste: string[], wert: string) => (wert && !liste.includes(wert) ? [...liste, wert] : liste);
  const filterFeld = (feld: Exclude<keyof ListenFilter, 'suche'>, alle: string, liste: string[], titel: string) => (
    <select
      aria-label={alle}
      title={titel}
      value={listenFilter[feld]}
      onChange={(e) => setListenFilter({ ...listenFilter, [feld]: e.target.value })}
    >
      <option value="">{alle}</option>
      {mitGewaehltem(liste, listenFilter[feld]).map((w) => (
        <option key={w} value={w}>
          {w}
        </option>
      ))}
    </select>
  );

  const offenesTurnier = turniere.find((t) => t.id === offen);
  if (offen && offenesTurnier?.modus === 'liga') {
    return (
      <LigaAnsicht
        turnierId={offen}
        oeffnen={(id) => {
          setOffen(id);
          void laden();
        }}
        zurueck={() => {
          setOffen(null);
          void laden();
        }}
      />
    );
  }

  // Ein Teamvergleich hat seine eigene Ansicht, wie der Liga-Spieltag
  const formularFuer = () => {
    if (!offen) return;
    void (async () => {
      const { data, error } = await supabase.from('turniere').select('*').eq('id', offen).single();
      if (error || !data) return setFehler(error?.message ?? 'Turnier nicht gefunden.');
      formularAus(data);
      setOffen(null);
    })();
  };
  if (offen && offenesTurnier?.modus === 'teamvergleich') {
    return (
      <TeamvergleichAnsicht
        turnierId={offen}
        zurueck={() => {
          setOffen(null);
          void laden();
        }}
        aendern={formularFuer}
      />
    );
  }

  if (offen) {
    return (
      <TurnierAnsicht
        turnierId={offen}
        zurueck={() => {
          setOffen(null);
          void laden();
        }}
        aendern={() => {
          void (async () => {
            const { data, error } = await supabase.from('turniere').select('*').eq('id', offen).single();
            if (error || !data) return setFehler(error?.message ?? 'Turnier nicht gefunden.');
            formularAus(data);
            setOffen(null);
          })();
        }}
      />
    );
  }

  return (
    <div className="einspaltig">
      {!formular && <Ausschreibungen turniere={turniere} hervorheben={hervorheben} />}
      <section className="block">
        <div className="bearbeitenkopf">
          <h2>Turniere</h2>
          {darfLeiten && !formular && (
            <div className="knopfpaar">
              <button
                type="button"
                title="Ein beendetes Turnier aus TurnierPilot oder einem anderen CueDesk-Verein ins Archiv übernehmen. Erst kommt eine Vorschau."
                disabled={dateiEinlesen}
                onClick={() => setDateiEinlesen(true)}
              >
                Turnier-Datei einlesen…
              </button>
              <button
                type="button"
                title="Ein neues Turnier oder einen Liga-Spieltag anlegen"
                onClick={() => neuesTurnier(null)}
              >
                Neues Turnier
              </button>
            </div>
          )}
        </div>

        {dateiEinlesen && verein && !formular && (
          <TurnierDateiEinlesen vereinId={verein.id} schliessen={() => setDateiEinlesen(false)} fertig={laden} />
        )}

        {formular && (
          <div className="kasten" ref={pflicht.bereich}>
            {/* Feste Leiste: Anlegen bzw. Speichern, Abbrechen und Fehler bleiben beim Scrollen oben */}
            <div className="festeleiste">
              <div className="bearbeitenkopf">
                <strong>{bearbeitet ? `Turnier ändern: ${bearbeitet.name}` : 'Neues Turnier'}</strong>
                <div className="knopfpaar">
                  <Pflichthinweis hinweis={pflicht.hinweis} />
                  <button
                    type="button"
                    title={bearbeitet ? 'Ohne Speichern zurück zum Turnier' : 'Ohne Anlegen schließen'}
                    onClick={() => {
                      pflicht.zuruecksetzen();
                      setFehler(null);
                      if (bearbeitet) aendernBeenden(bearbeitet);
                      else setFormular(false);
                    }}
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    className={weichtAb(formularStand, ursprung) && pflicht.vollstaendig && !gegnerPass ? 'faellig' : undefined}
                    title={bearbeitet ? 'Die Änderungen speichern und zurück zum Turnier' : 'Legt das Turnier mit diesen Angaben an.'}
                    onClick={() => void anlegen()}
                    disabled={speichert}
                  >
                    {speichert ? (bearbeitet ? 'Wird gespeichert …' : 'Wird angelegt …') : bearbeitet ? 'Speichern' : 'Anlegen'}
                  </button>
                </div>
              </div>
              {fehler && <p className="fehler">{fehler}</p>}
            </div>
            <div className="felder">
              <label className="feld l">
                <span>Name</span>
                <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. 3. Serienturnier 9-Ball" />
              </label>
              <label className="feld">
                <span>Datum</span>
                <input type="date" required value={datum} onChange={(e) => setDatum(e.target.value)} />
              </label>
              {!istTeam && (
              <label
                className="feld l"
                title="Das Turnier zählt für diese Serienwertung, sobald es beendet ist. Zur Wahl stehen die aktiven Serien; angelegt werden sie auf der Seite „Serien“."
              >
                <span>Serie</span>
                <select
                  value={serieId}
                  disabled={serien.length === 0 && !serieId}
                  onChange={(e) => {
                    setSerieId(e.target.value);
                    // Serie mit fester Disziplin bringt sie mit; "offen" gibt es dann nicht
                    const s = serien.find((x) => x.id === e.target.value);
                    const fest = festeDisziplin(s);
                    if (fest) setDisziplin(fest);
                    else if (disziplin === 'offen' && s && s.disziplin !== null) setDisziplin(vorgaben.turnier.disziplin);
                  }}
                >
                  <option value="">{geladen && serien.length === 0 ? 'keine Serie angelegt' : 'ohne Serie'}</option>
                  {/* Turnier einer inzwischen abgelaufenen Serie: Zuordnung zeigen statt "ohne Serie" */}
                  {geladen && serieId && !gewaehlteSerie && <option value={serieId}>abgelaufene Serie</option>}
                  {serien.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.saison ? ` (${s.saison})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              )}
              {/* Erst der Modus: Er entscheidet, ob es eine Turnierart und eine Disziplin gibt
                  (Liga: die Art steht mit dem Modus fest, die Disziplin je Partie) */}
              <label className="feld l" title={modusTooltip(modi)}>
                <span>Modus</span>
                <select
                  value={modus}
                  disabled={bearbeitet?.modus === 'teamvergleich'}
                  onChange={(e) => {
                    const neu = e.target.value as TurnierModus | 'offen';
                    setModus(neu);
                    if (neu === 'teamvergleich' && disziplin === 'offen') setDisziplin(vorgaben.turnier.disziplin);
                  }}
                >
                  {modi.map((m) => (
                    <option key={m} value={m}>
                      {modusName(m)}
                    </option>
                  ))}
                </select>
                {MODUS_ERKLAERUNG[modus] && <small>{MODUS_ERKLAERUNG[modus]}</small>}
              </label>
              {modus !== 'liga' && vorgaben.turnierarten.length > 0 && (
                <label className="feld" title={artenTooltip(vorgaben)}>
                  <span>Turnierart</span>
                  <select value={art} onChange={(e) => setArt(e.target.value)}>
                    <option value="">keine</option>
                    {vorgaben.turnierarten.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                  {vorgaben.artErklaerungen[art] && <small>{vorgaben.artErklaerungen[art]}</small>}
                </label>
              )}
              {modus !== 'liga' && (
              <label className="feld">
                <span>Disziplin</span>
                <select value={disziplin} onChange={(e) => setDisziplin(e.target.value as Disziplin | 'offen')}>
                  <option value="8-ball">8-Ball</option>
                  <option value="9-ball">9-Ball</option>
                  <option value="10-ball">10-Ball</option>
                  {(disziplin === 'offen' || disziplinSpaeter) && <option value="offen">{MODUS_OFFEN_TEXT}</option>}
                </select>
                {disziplin === 'offen' && <small>Vor der Auslosung im Turnier wählen.</small>}
              </label>
              )}
              {modus === 'liga' && (
                <>
                  <label className="feld">
                    <span>Liga</span>
                    <select value={liga} onChange={(e) => setLiga(e.target.value as LigaKennung)}>
                      {(Object.keys(LIGEN) as LigaKennung[]).map((k) => (
                        <option key={k} value={k}>
                          {LIGEN[k].name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="feld s">
                    <span>Spieltag</span>
                    <input inputMode="numeric" required value={spieltag} onChange={(e) => setSpieltag(e.target.value)} />
                  </label>
                  {liga === 'spass' &&
                    (
                      [
                        ['punkte141', '14.1: Punkte'],
                        ['aufnahmen141', '14.1: höchstens Aufnahmen'],
                        ['8-ball', '8-Ball: Gewinnsätze'],
                        ['9-ball', '9-Ball: Gewinnsätze'],
                        ['10-ball', '10-Ball: Gewinnsätze']
                      ] as const
                    ).map(([k, text]) => (
                      <label key={k} className="feld s">
                        <span>{text}</span>
                        <input inputMode="numeric" required value={ziele[k]} onChange={(e) => setZiele({ ...ziele, [k]: e.target.value })} />
                      </label>
                    ))}
                  <label className="feld">
                    <span>Heimrecht</span>
                    <select value={heim ? 'heim' : 'gast'} onChange={(e) => setHeim(e.target.value === 'heim')}>
                      <option value="heim">Heimspiel</option>
                      <option value="gast">Auswärtsspiel</option>
                    </select>
                  </label>
                  <label className="feld l">
                    <span>Eigene Mannschaft</span>
                    {mannschaftenDerSaison.length > 0 ? (
                      <select value={mannschaftId} onChange={(e) => mannschaftWaehlen(e.target.value)}>
                        {mannschaftenDerSaison.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                            {m.staffel ? ` (${m.staffel})` : ''}
                          </option>
                        ))}
                        <option value="">andere, von Hand eintragen</option>
                      </select>
                    ) : (
                      <input value={eigeneMannschaft} onChange={(e) => setEigeneMannschaft(e.target.value)} placeholder={`leer = ${verein.name}`} />
                    )}
                  </label>
                  {mannschaftenDerSaison.length > 0 && !mannschaftId && (
                    <label className="feld">
                      <span>Name der Mannschaft</span>
                      <input value={eigeneMannschaft} onChange={(e) => setEigeneMannschaft(e.target.value)} placeholder={`leer = ${verein.name}`} />
                    </label>
                  )}
                  <label className="feld l">
                    <span>Gegner</span>
                    <span className="zeile">
                      <input
                        required
                        list="fruehere-gegner"
                        title="Name der gegnerischen Mannschaft. Vorgeschlagen werden die Gegner eurer bisherigen Liga-Spieltage; ihre Spieler kommen dabei nicht mit, dafür gibt es „Aus Pass…“."
                        value={gegner}
                        onChange={(e) => setGegner(e.target.value)}
                        placeholder="z. B. BC Achim 2"
                      />
                      <datalist id="fruehere-gegner">
                        {gegnerVorschlaege.map((g) => (
                          <option key={g} value={g} />
                        ))}
                      </datalist>
                      {!bearbeitet && verein && (
                        <GegnerPassKnopf
                          gelesen={(p) => {
                            setFehler(null);
                            setGegnerPass(p);
                          }}
                          fehler={setFehler}
                        />
                      )}
                    </span>
                  </label>
                  {gegnerPass && verein && (
                    <GegnerPassAuswahl
                      vereinId={verein.id}
                      pass={gegnerPass}
                      liga={liga}
                      staffel={gewaehlteMannschaft?.staffel ?? null}
                      eigene={gewaehlteMannschaft?.name ?? (eigeneMannschaft.trim() || verein.name)}
                      hinweis="Gegner wird „{gegner}“. Die Spieler werden Gäste, sobald du den Spieltag oben mit „Anlegen“ anlegst."
                      knopf="Gegner eintragen"
                      naechsterSchritt
                      uebernehmen={(a) => {
                        setGegner(a.gegner);
                        setGegnerAuswahl(a);
                        setGegnerPass(null);
                      }}
                      verwerfen={() => setGegnerPass(null)}
                    />
                  )}
                  {gegnerAuswahl && !gegnerPass && (
                    <p className="hinweis gegnerpass">
                      Aus dem Mannschaftspass: {gegnerAuswahl.spieler.length} Spieler von {gegnerAuswahl.gegner}. Neue werden Gäste, sobald du
                      den Spieltag oben mit „Anlegen“ anlegst.{' '}
                      {/* Feld geleert oder geaendert: Name aus dem Pass zurueckholen */}
                      {gegner.trim() !== gegnerAuswahl.gegner && (
                        <button
                          type="button"
                          className={gegner.trim() ? 'klein' : 'klein faellig'}
                          title="Den Namen aus dem Mannschaftspass wieder ins Feld „Gegner“ schreiben"
                          onClick={() => setGegner(gegnerAuswahl.gegner)}
                        >
                          „{gegnerAuswahl.gegner}“ eintragen
                        </button>
                      )}{' '}
                      <button type="button" className="klein entfernknopf" title="Die übernommenen Spieler wieder entfernen; das Feld „Gegner“ bleibt, wie es ist" onClick={() => setGegnerAuswahl(null)}>
                        Entfernen
                      </button>
                    </p>
                  )}
                </>
              )}
              {modus !== 'liga' && !istTeam && (
              <label className="feld s">
                <span>
                  {modus === 'einzelgruppe'
                    ? 'Race to'
                    : modus === 'doppel-ko'
                      ? 'Race to Gewinnerrunde'
                      : modus === 'offen'
                        ? 'Race to (Eine Gruppe, Gruppenphase bzw. Gewinnerrunde)'
                        : 'Race to Gruppenphase'}
                </span>
                <input inputMode="numeric" required value={raceTo} onChange={(e) => setRaceTo(e.target.value)} />
              </label>
              )}
              {istTeam && (
                <>
                  <label className="feld s" title="Gewonnen hat das Team, das zuerst so viele Punkte hat. Jedes Match gibt einen Punkt.">
                    <span>Sieg bei Punkten</span>
                    <input inputMode="numeric" required value={tvZiel} onChange={(e) => setTvZiel(e.target.value)} />
                  </label>
                  {(
                    [
                      ['team', 'Race to Team'],
                      ['doppel', 'Race to Doppel'],
                      ['einzel', 'Race to Einzel']
                    ] as const
                  ).map(([k, text]) => (
                    <label key={k} className="feld s">
                      <span>{text}</span>
                      <input inputMode="numeric" required value={tvRace[k]} onChange={(e) => setTvRace({ ...tvRace, [k]: e.target.value })} />
                    </label>
                  ))}
                  <label className="feld">
                    <span>Team A (Rot)</span>
                    <input required value={tvTeamA} onChange={(e) => setTvTeamA(e.target.value)} />
                  </label>
                  <label className="feld">
                    <span>Team B (Blau)</span>
                    <input required value={tvTeamB} onChange={(e) => setTvTeamB(e.target.value)} />
                  </label>
                </>
              )}
              {mitZwei && (
                <label className="feld s">
                  <span>Race to Platzierungsduelle</span>
                  <input inputMode="numeric" required value={racePhase2} onChange={(e) => setRacePhase2(e.target.value)} />
                </label>
              )}
              {mitKoFeldern &&
                (
                  [
                    ['R16', 'Race to Achtelfinale'],
                    ['QF', 'Race to Viertelfinale'],
                    ['SF', 'Race to Halbfinale und Platz 3'],
                    ['FIN', 'Race to Finale'],
                    ['P3', 'Race to Platzierungsspiele']
                  ] as const
                ).map(([k, text]) => (
                  <label key={k} className="feld s">
                    <span>{text}</span>
                    <input inputMode="numeric" required value={raceKo[k]} onChange={(e) => setRaceKo({ ...raceKo, [k]: e.target.value })} />
                  </label>
                ))}
              {mitDkoFeldern &&
                (
                  [
                    ['V', 'Race to Verliererrunde', 'Doppel-KO: alle Spiele derer, die schon einmal verloren haben.'],
                    ['VF', 'Race to Viertelfinale (Doppel-KO)', 'Nur ab 24 Spielern: Dann spielen die letzten 8 im einfachen KO, beginnend mit dem Viertelfinale.'],
                    ['HF', 'Race to Halbfinale und Platz 3 (Doppel-KO)', 'Doppel-KO: Halbfinale und Spiel um Platz 3.'],
                    ['FIN', 'Race to Finale (Doppel-KO)', 'Doppel-KO: das Finale.']
                  ] as const
                ).map(([k, text, tipp]) => (
                  <label key={`dko-${k}`} className="feld s" title={tipp}>
                    <span>{modus === 'offen' ? text : text.replace(' (Doppel-KO)', '')}</span>
                    <input inputMode="numeric" required value={raceDko[k]} onChange={(e) => setRaceDko({ ...raceDko, [k]: e.target.value })} />
                  </label>
                ))}
            </div>
            {modus === 'liga' && liga === 'spass' && !bearbeitet && (
              <>
                <label className="ankreuz">
                  <input type="checkbox" checked={mitDoppel} onChange={(e) => setMitDoppel(e.target.checked)} />
                  <span>
                    Mit Doppel-Begegnung
                    <small>
                      Wird als 2. Begegnung gespielt, die bisherige 2. wird zur 3. Zählt nicht fürs Rating und nicht in die
                      Bilanz der Mannschaft.
                    </small>
                  </span>
                </label>
                {mitDoppel && <DoppelPlanFelder zeilen={doppelZeilen} aendern={setDoppelZeilen} />}
              </>
            )}
            {mitRating && modus !== 'liga' && !istTeam && (
            <label className="ankreuz">
              <input type="checkbox" checked={vorgabeAn} onChange={(e) => setVorgabeAn(e.target.checked)} />
              <span>
                Mit Vorgabe (Handicap)
                <small>Der schwächere Spieler startet mit Sätzen Vorsprung, berechnet aus dem Vereins-Rating.</small>
              </span>
            </label>
            )}
            {mitRating && vorgabeAn && modus !== 'liga' && !istTeam && (
              <div className="felder">
                <label className="feld">
                  <span>Ausgleich in Prozent</span>
                  <input inputMode="numeric" value={staerke} onChange={(e) => setStaerke(e.target.value)} />
                </label>
                <label className="feld">
                  <span>Höchstens Sätze Vorgabe (0 = ohne Grenze)</span>
                  <input inputMode="numeric" value={obergrenze} onChange={(e) => setObergrenze(e.target.value)} />
                </label>
              </div>
            )}
            {mitRating && vorgabeAn && modus !== 'liga' && !istTeam && hinweisKurzesRace && <p className="hinweis">{hinweisKurzesRace}</p>}
            {mitRating && (
            <label className="ankreuz">
              <input type="checkbox" checked={ratingWerten} onChange={(e) => setRatingWerten(e.target.checked)} />
              <span>
                {modus === 'liga'
                  ? 'Zählt für das Rating der eigenen Spieler'
                  : istTeam
                    ? 'Einzel zählen für das Vereins-Rating'
                    : 'Zählt für das Vereins-Rating'}
                <small>
                  {modus === 'liga'
                    ? 'Die Ergebnisse gegen den Gegner fließen in das Vereins-Rating eurer Spieler ein. Die Gegner stehen nicht in der Rating-Liste. 14.1 zählt nie.'
                    : istTeam
                      ? 'Doppel und Team-Match zählen nie, Partien mit Gästen ebenso wenig.'
                      : 'Partien mit Gästen zählen nie.'}
                </small>
              </span>
            </label>
            )}
            <label className="ankreuz">
              <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} />
              <span>
                Live übertragen
                <small>
                  Spielstände erscheinen auf Live, Zuschauen und dem Fernseher, solange das Turnier läuft – an allen
                  Tischen, auch freie Spiele.
                </small>
              </span>
            </label>
            {vorgaben.chat && (
              <label className={live ? 'ankreuz eingerueckt' : 'ankreuz eingerueckt gesperrt'}>
                <input type="checkbox" checked={live && chat} disabled={!live} onChange={(e) => setChat(e.target.checked)} />
                <span>
                  Mit Chat für Zuschauer
                  <small>
                    {live
                      ? 'Mitglieder können auf der Seite „Zuschauen“ schreiben, solange das Turnier läuft.'
                      : 'Nur mit Live-Übertragung möglich.'}
                  </small>
                </span>
              </label>
            )}
          </div>
        )}

        {/* Bei offenem Formular steht der Fehler in dessen fester Leiste */}
        {fehler && !formular && <p className="fehler">{fehler}</p>}
        {rueckfrage}

        {/* Eigene Ueberschrift: Filter und Liste gehoeren sichtbar nicht zum Formular darueber */}
        {turniere.length > 0 && (
          <h3 className="listentitel">
            Angelegte Turniere <span className="anzahl">({alleZeilen.length})</span>
          </h3>
        )}
        {turniere.length > 0 && (
          <div className="filterzeile listenfilter">
            <input
              type="search"
              placeholder="Name suchen"
              aria-label="Name suchen"
              title="Turniere nach einem Teil des Namens suchen"
              value={listenFilter.suche}
              onChange={(e) => setListenFilter({ ...listenFilter, suche: e.target.value })}
            />
            {filterFeld('jahr', 'Alle Jahre', wahl.jahre, 'Nur Turniere aus diesem Jahr zeigen')}
            {filterFeld('disziplin', 'Alle Disziplinen', wahl.disziplinen, 'Nur Turniere dieser Disziplin zeigen')}
            {filterFeld('modus', 'Alle Modi', wahl.modi, 'Nur Turniere in diesem Modus zeigen')}
            {filterFeld('stand', 'Jeder Stand', wahl.staende, 'Nur Turniere mit diesem Stand zeigen')}
            {filterAktiv(listenFilter) && (
              <>
                <span className="hinweis">
                  {zeilen.length} von {alleZeilen.length}
                </span>
                <button type="button" className="linkknopf" title="Alle Filter wieder auf „alle“ stellen" onClick={() => setListenFilter(KEIN_FILTER)}>
                  Filter zurücksetzen
                </button>
              </>
            )}
          </div>
        )}
        {artenInListe.length > 0 && (
          <div className="filterzeile">
            {['', ...artenInListe].map((a) => (
              <button
                key={a || 'alle'}
                type="button"
                className={artFilter === a ? 'chip aktiv' : 'chip'}
                title={a === LIGA_ART ? 'Nur Liga-Spieltage zeigen' : a ? `Nur Turniere der Art „${a}“ zeigen` : 'Alle Turniere zeigen'}
                onClick={() => setArtFilter(a)}
              >
                {a || 'Alle'}
              </button>
            ))}
          </div>
        )}
        <table className="tabelle">
          <thead>
            <tr>
              <th style={{ width: '100px' }}>Datum</th>
              <th>Name</th>
              {artenInListe.length > 0 && <th>Art</th>}
              <th>Disziplin</th>
              <th>Modus</th>
              <th>Stand</th>
            </tr>
          </thead>
          <tbody>
            {zeilen.map(({ t, stand }) => {
              return (
                <tr
                  key={t.id}
                  className="klickbar"
                  onClick={() => {
                    void (async () => {
                      if (await wechselErlaubt()) setOffen(t.id);
                    })();
                  }}
                >
                  <td>{new Date(`${t.datum}T12:00:00`).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}</td>
                  <td>
                    {t.name}
                    {importMarke(t) && <span className="marke">{importMarke(t)}</span>}
                  </td>
                  {artenInListe.length > 0 && <td>{artVon(t) ?? '–'}</td>}
                  <td>{turnierDisziplinText(t)}</td>
                  <td>{modusText(t)}</td>
                  <td className={stand.status === 'laeuft' ? 'livelaeuft' : ''}>
                    {stand.teilBeendet ? `${stand.teilBeendet}. Begegnung beendet` : STATUS_TEXT[stand.status]}
                    {stand.status === 'laeuft' && t.status === 'laeuft' && (t.einstellungen as TurnierEinstellungen | null)?.pausiert && (
                      <span className="pausiertmarke" title="Das Turnier ist pausiert: An den Tablets lässt sich kein neues Spiel starten.">(pausiert)</span>
                    )}
                    {stand.status === 'laeuft' && fuerTabletsZuAlt(t.datum) && (
                      <span className="hinweis" title="Die Tablets zeigen nur Turniere von heute und gestern. Ein vergessenes Turnier bitte abschließen.">
                        {' '}
                        · Tablets sehen es nicht mehr
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
            {alleZeilen.length > 0 && zeilen.length === 0 && (
              <tr>
                <td colSpan={artenInListe.length > 0 ? 6 : 5} className="hinweis">
                  Kein Turnier passt zu den Filtern.
                </td>
              </tr>
            )}
            {turniere.length === 0 && (
              <tr>
                <td colSpan={artenInListe.length > 0 ? 6 : 5} className="hinweis">
                  Noch kein Turnier.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
