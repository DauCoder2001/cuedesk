import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { useSitzung } from '../sitzung';
import { LIGEN } from '../liga';
import type { LigaKennung } from '../liga';
import { saisonAus } from '../mannschaften';
import { MODUS_ERKLAERUNG, modusName, modusTooltip } from '../modus-text';
import type { ModusWahl } from '../modus-text';
import { ART_ERKLAERUNG_LAENGE, artVorschlag, MINUTEN_JE_PARTIE_MAX, MINUTEN_JE_PARTIE_MIN, turnierartFehler, vereinsEinstellungen, vereinsKuerzel } from '../vereinseinstellungen';
import { gemesseneMinutenJePartie, PROGNOSE_RACE_BASIS } from '../zeitprognose';
import type { VereinsEinstellungen } from '../vereinseinstellungen';
import type { Disziplin, Mannschaft, SupportFreigabe, TurnierModus, Vertragszustimmung } from '../datenbank.types';
import { VERTRAEGE, VERTRAG_FASSUNG, fassungText } from '../vertraege';
import { exportHerunterladen } from '../vereinExport';
import { Pflichthinweis, usePflicht } from '../pflicht';
import { AngabenFelder, WebAdresseFeld, angabenAus } from '../vereinsangaben';
import type { Vereinsangaben } from '../vereinsangaben';
import { homepageLink } from '../mandanten';
import { useUngespeichert, weichtAb } from '../ungespeichert';
import { STANDARD_EINSTELLUNGEN } from '../rating';
import { Modal } from '../modal';
import Altdaten from './Altdaten';
import ExcelSerie from './ExcelSerie';
import GaesteBereinigen from './GaesteBereinigen';

// Seite "System": Einstellungen des Vereins, nur fuer den Vereins-Administrator.
// Verein (Name, Kuerzel, Logo), Vorgaben fuer neue Turniere und Liga-Spieltage,
// Saisonbeginn, Schutzwort. Die Rating-Rechenwerte stehen nur zur Ansicht da,
// weil eine Aenderung alle Ratings verschieben wuerde.

const MONATE = [
  'Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'
];

type RatingWerte = {
  vereinsschnitt: number;
  zeitraum_monate: number;
  mindest_racks: number;
  rueckgriff_monate: number;
  gewicht: number;
  staerke_prozent: number;
};

// Ohne gespeicherte Rating-Einstellungen gelten diese Werte (src/rating.ts,
// Vorgabe-Ausgleich aus src/vorgabe.ts)
const RATING_STANDARD: RatingWerte = {
  vereinsschnitt: STANDARD_EINSTELLUNGEN.vereinsschnitt,
  zeitraum_monate: STANDARD_EINSTELLUNGEN.zeitraum,
  mindest_racks: STANDARD_EINSTELLUNGEN.mindestRacks,
  rueckgriff_monate: STANDARD_EINSTELLUNGEN.rueckgriff,
  gewicht: STANDARD_EINSTELLUNGEN.gewicht,
  staerke_prozent: 75
};

// "2026-10-31" wird zu "31.10.2026"
function tagText(iso: string): string {
  return iso.split('-').reverse().join('.');
}

// Die Rechenwerte mit einer Zeile Erklaerung, wie im Abschnitt "Rating-Rechenwerte"
function ratingZeilen(r: RatingWerte): [string, string, string][] {
  return [
    ['Vereinsschnitt', String(r.vereinsschnitt), 'Startwert für Spieler, die noch keine Partien haben.'],
    ['Zeitraum', `${r.zeitraum_monate} Monate`, 'Gerechnet wird mit den Partien dieses Zeitraums.'],
    ['Mindest-Racks', String(r.mindest_racks), 'Ab so vielen Racks gilt ein Rating als „eigene Daten“, darunter als „vorläufig“.'],
    [
      'Rückgriff höchstens',
      `${r.rueckgriff_monate} Monate`,
      'Reichen die Racks im Zeitraum nicht, kommen ältere Partien dazu, aber nicht älter als das.'
    ],
    ['Gewicht', String(r.gewicht), 'Gedachte Racks auf Höhe des Startwerts. Sie bremsen große Sprünge bei wenigen Partien.'],
    ['Ausgleich der Vorgabe', `${r.staerke_prozent} %`, 'So viel vom Rating-Unterschied gleicht die Vorgabe aus; der Stärkere bleibt Favorit.']
  ];
}

// Formularstand: Zahlen als Text, damit man sie frei tippen kann
// Modi, die sich fuer neue Turniere vorwaehlen lassen
const VORWAHL_MODI: ModusWahl[] = ['einzelgruppe', 'zwei-gruppen', 'gruppen-ko', 'doppel-ko', 'liga'];

type Formular = {
  name: string;
  kurzname: string;
  logo: string | null;
  angaben: Vereinsangaben;
  raceTo: string;
  disziplin: Disziplin;
  modus: TurnierModus;
  vorgabe: boolean;
  staerke: string; // leer: Wert aus den Rating-Einstellungen
  obergrenze: string;
  ratingWerten: boolean;
  art: string; // vorgewaehlte Turnierart, leer: keine
  einzelBis: string; // Modus-Vorschlag am Turniertag
  zweiBis: string;
  minutenJePartie: string; // Zeitschaetzung, bei Race to 3
  turnierarten: string[];
  artErklaerungen: Record<string, string>; // je Turnierart, leer: keine
  liga: LigaKennung;
  mannschaftRang: string; // leer: erste der Saison
  saisonbeginn: number;
  chat: boolean;
  training: boolean;
  rating: boolean;
};

// Bild auf 128 x 128 Pixel verkleinern (Seitenverhaeltnis bleibt, Rand durchsichtig)
function logoVerkleinern(datei: File): Promise<string> {
  return new Promise((fertig, fehler) => {
    const leser = new FileReader();
    leser.onerror = () => fehler(new Error('Die Datei ließ sich nicht lesen.'));
    leser.onload = () => {
      const bild = new Image();
      bild.onerror = () => fehler(new Error('Das ist kein Bild, das der Browser anzeigen kann.'));
      bild.onload = () => {
        const seite = 128;
        const leinwand = document.createElement('canvas');
        leinwand.width = seite;
        leinwand.height = seite;
        const stift = leinwand.getContext('2d');
        if (!stift) return fehler(new Error('Das Bild ließ sich nicht verkleinern.'));
        const faktor = Math.min(seite / bild.width, seite / bild.height);
        const b = bild.width * faktor;
        const h = bild.height * faktor;
        stift.drawImage(bild, (seite - b) / 2, (seite - h) / 2, b, h);
        fertig(leinwand.toDataURL('image/png'));
      };
      bild.src = String(leser.result);
    };
    leser.readAsDataURL(datei);
  });
}

function ausEinstellungen(
  name: string,
  kurzname: string,
  logo: string | null,
  angaben: Vereinsangaben,
  e: VereinsEinstellungen
): Formular {
  return {
    name,
    kurzname,
    logo,
    angaben,
    raceTo: String(e.turnier.raceTo),
    disziplin: e.turnier.disziplin,
    modus: e.turnier.modus,
    vorgabe: e.turnier.vorgabe,
    staerke: e.turnier.staerke === null ? '' : String(e.turnier.staerke),
    obergrenze: String(e.turnier.obergrenze),
    ratingWerten: e.turnier.ratingWerten,
    art: e.turnier.art ?? '',
    einzelBis: String(e.turnier.einzelBis),
    zweiBis: String(e.turnier.zweiBis),
    minutenJePartie: String(e.turnier.minutenJePartie),
    turnierarten: e.turnierarten,
    artErklaerungen: e.artErklaerungen,
    liga: e.liga.liga,
    mannschaftRang: e.liga.mannschaftRang === null ? '' : String(e.liga.mannschaftRang),
    saisonbeginn: e.saisonbeginn,
    chat: e.chat,
    training: e.training,
    rating: e.rating
  };
}

export default function System() {
  const { verein, darf, vereinNeuLaden } = useSitzung();
  const istAdmin = darf('vereinsadmin');

  const [formular, setFormular] = useState<Formular | null>(null);
  const [rating, setRating] = useState<RatingWerte | null>(null);
  const [mannschaften, setMannschaften] = useState<Mannschaft[]>([]);
  const [wort, setWort] = useState('');
  const [wortWieder, setWortWieder] = useState('');
  const [arbeitet, setArbeitet] = useState(false);
  // Aufgeklappt: "Daten einlesen" (Altdaten.tsx) oder "Excel-Serie einlesen" (ExcelSerie.tsx)
  const [einlesen, setEinlesen] = useState<'daten' | 'excel' | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const dateiFeld = useRef<HTMLInputElement>(null);
  // Laufende Support-Freigabe (null: keine)
  const [freigabe, setFreigabe] = useState<SupportFreigabe | null>(null);
  const [zustimmungen, setZustimmungen] = useState<(Vertragszustimmung & { email: string | null })[]>([]);
  const [tage, setTage] = useState(3);
  const [neueArt, setNeueArt] = useState('');
  // Am Tablet gemessene Minuten je Partie (null: zu wenige Partien)
  const [gemessen, setGemessen] = useState<number | null>(null);
  const [artFehler, setArtFehler] = useState<string | null>(null);
  const vereinPflicht = usePflicht();
  const schutzPflicht = usePflicht<HTMLElement>();
  // Rating neu beginnen: gespeicherter Neustart-Tag (null: keiner) und der Dialog dazu
  const [neustart, setNeustart] = useState<string | null>(null);
  const [neustartDialog, setNeustartDialog] = useState<'setzen' | 'aufheben' | null>(null);
  const [neustartTag, setNeustartTag] = useState('');
  const [startwerteLeeren, setStartwerteLeeren] = useState(false);
  const [neustartWort, setNeustartWort] = useState('');
  const neustartPflicht = usePflicht();

  // Gespeicherter Stand, wie ihn die Datenbank liefert - zugleich Ausgangspunkt
  // des Formulars und Vergleich fuer "noch nicht gespeichert"
  const gespeichert = useMemo(
    () =>
      verein
        ? ausEinstellungen(verein.name, verein.kurzname, verein.logo_url, angabenAus(verein), vereinsEinstellungen(verein.einstellungen))
        : null,
    [verein]
  );
  const geaendert = weichtAb(formular, gespeichert);
  useUngespeichert('system-verein', geaendert, 'Die Seite System', () => speichern());
  useUngespeichert('system-schutzwort', `${wort}${wortWieder}` !== '', 'Das neue Schutzwort', () => schutzwortAendern());

  const zuruecksetzen = useCallback(() => {
    if (gespeichert) setFormular(gespeichert);
  }, [gespeichert]);

  useEffect(() => {
    zuruecksetzen();
  }, [zuruecksetzen]);

  useEffect(() => {
    if (!verein) return;
    void (async () => {
      const [r, m, f, g] = await Promise.all([
        supabase.from('rating_einstellungen').select('*').eq('verein_id', verein.id).maybeSingle(),
        supabase.from('mannschaften').select('*').eq('verein_id', verein.id).order('rang'),
        supabase
          .from('support_freigaben')
          .select('*')
          .eq('verein_id', verein.id)
          .is('beendet_am', null)
          .gt('bis', new Date().toISOString())
          .order('bis', { ascending: false })
          .limit(1),
        // Nur Spiele auf Saetze, 14.1 zaehlt Baelle; Team-Matches haben keine Spieler
        supabase
          .from('partien')
          .select('begonnen, beendet, ergebnis_a, ergebnis_b, vorgabe_a, vorgabe_b')
          .eq('verein_id', verein.id)
          .eq('status', 'beendet')
          .in('disziplin', ['8-ball', '9-ball', '10-ball'])
          .not('spieler_a', 'is', null)
          .not('begonnen', 'is', null)
          .not('beendet', 'is', null)
          .order('beendet', { ascending: false })
          .limit(300)
      ]);
      setGemessen(gemesseneMinutenJePartie(g.data ?? []));
      setRating((r.data as RatingWerte | null) ?? null);
      setNeustart(r.data?.neustart ?? null);
      setMannschaften(m.data ?? []);
      setFreigabe(f.data?.[0] ?? null);
      // Zustimmungen zu Nutzungsbedingungen und AVV, neueste zuerst
      const z = await supabase
        .from('vertragszustimmungen')
        .select('*')
        .eq('verein_id', verein.id)
        .order('zugestimmt_am', { ascending: false });
      const ids = [...new Set((z.data ?? []).map((x) => x.benutzer_id).filter((x): x is string => !!x))];
      const b = ids.length ? await supabase.from('benutzer').select('id, email').in('id', ids) : { data: [] };
      const mails = new Map((b.data ?? []).map((x) => [x.id, x.email]));
      setZustimmungen((z.data ?? []).map((x) => ({ ...x, email: (x.benutzer_id && mails.get(x.benutzer_id)) || null })));
    })();
  }, [verein]);

  if (!verein) return <p className="hinweis">Kein Verein zugeordnet.</p>;
  if (!istAdmin) return <p className="hinweis">Diese Seite ist dem Vereins-Administrator vorbehalten.</p>;
  if (!formular) return <p className="hinweis">Lädt.</p>;

  const f = formular;
  const setze = (teil: Partial<Formular>) => {
    setFormular({ ...f, ...teil });
    setMeldung(null);
  };

  // Mannschaften der laufenden Saison fuer die Auswahl "Standard-Mannschaft"
  const saison = saisonAus(new Date().toISOString().slice(0, 10), f.saisonbeginn);
  const mannschaftenJetzt = mannschaften.filter((m) => m.saison === saison);

  async function logoWaehlen(datei: File | undefined) {
    if (!datei) return;
    try {
      setze({ logo: await logoVerkleinern(datei) });
      setFehler(null);
    } catch (e) {
      setFehler((e as Error).message);
    }
  }

  async function speichern() {
    if (!verein) return;
    const zahl = (text: string) => (text.trim() === '' ? null : Number(text));
    const race = zahl(f.raceTo);
    const staerke = zahl(f.staerke);
    const grenze = zahl(f.obergrenze) ?? 0;
    if (!vereinPflicht.pruefen()) return;
    if (race === null || !Number.isInteger(race) || race < 1 || race > 25) return vereinPflicht.melden('Race to zwischen 1 und 25.');
    if (f.angaben.kontakt_email.trim() && !f.angaben.kontakt_email.includes('@')) {
      return vereinPflicht.melden('Die Kontakt-E-Mail stimmt nicht.');
    }
    if (staerke !== null && (!Number.isInteger(staerke) || staerke < 0 || staerke > 100)) {
      return vereinPflicht.melden('Ausgleich in Prozent zwischen 0 und 100, oder leer lassen.');
    }
    if (!Number.isInteger(grenze) || grenze < 0 || grenze > 24) return vereinPflicht.melden('Höchstens Sätze Vorgabe zwischen 0 und 24.');
    const einzelBis = zahl(f.einzelBis);
    const zweiBis = zahl(f.zweiBis);
    if (einzelBis === null || !Number.isInteger(einzelBis) || einzelBis < 3 || einzelBis > 12) {
      return vereinPflicht.melden('Eine Gruppe bis: zwischen 3 und 12 Teilnehmern.');
    }
    if (zweiBis === null || !Number.isInteger(zweiBis) || zweiBis <= einzelBis || zweiBis > 16) {
      return vereinPflicht.melden(`Zwei Gruppen bis: mehr als ${einzelBis} und höchstens 16 Teilnehmer.`);
    }

    const minutenJePartie = zahl(f.minutenJePartie);
    if (minutenJePartie === null || !Number.isInteger(minutenJePartie) || minutenJePartie < MINUTEN_JE_PARTIE_MIN || minutenJePartie > MINUTEN_JE_PARTIE_MAX) {
      return vereinPflicht.melden(`Minuten je Partie: ${MINUTEN_JE_PARTIE_MIN} bis ${MINUTEN_JE_PARTIE_MAX}.`);
    }

    const einstellungen: VereinsEinstellungen = {
      turnier: {
        raceTo: race,
        disziplin: f.disziplin,
        modus: f.modus,
        vorgabe: f.vorgabe,
        staerke,
        obergrenze: grenze,
        ratingWerten: f.ratingWerten,
        art: f.art || null,
        einzelBis,
        zweiBis,
        minutenJePartie
      },
      turnierarten: f.turnierarten,
      artErklaerungen: Object.fromEntries(f.turnierarten.map((a) => [a, (f.artErklaerungen[a] ?? '').trim()])),
      liga: { liga: f.liga, mannschaftRang: zahl(f.mannschaftRang) },
      saisonbeginn: f.saisonbeginn,
      chat: f.chat,
      training: f.training,
      rating: f.rating
    };
    setArbeitet(true);
    const { error } = await supabase
      .from('vereine')
      .update({
        name: f.name.trim(),
        kurzname: f.kurzname.trim() || vereinsKuerzel('', f.name),
        logo_url: f.logo,
        strasse: f.angaben.strasse.trim() || null,
        plz: f.angaben.plz.trim() || null,
        ort: f.angaben.ort.trim() || null,
        homepage: homepageLink(f.angaben.homepage) || null,
        kontakt_email: f.angaben.kontakt_email.trim().toLowerCase() || null,
        einstellungen
      })
      .eq('id', verein.id);
    setArbeitet(false);
    if (error) return setFehler(error.message);
    setFehler(null);
    setMeldung('Gespeichert.');
    await vereinNeuLaden();
    return true;
  }

  async function supportFreigeben() {
    if (!verein) return;
    const { data: bis, error } = await supabase.rpc('support_freigeben', { p_verein: verein.id, p_tage: tage });
    if (error || !bis) return setFehler(error?.message ?? 'Nicht freigegeben.');
    setFreigabe({ id: 0, verein_id: verein.id, bis, erteilt_von: null, erteilt_am: new Date().toISOString(), beendet_am: null });
    setFehler(null);
    setMeldung(`Support-Zugang freigegeben bis ${new Date(bis).toLocaleString('de-DE')}.`);
  }

  async function supportBeenden() {
    if (!verein) return;
    const { error } = await supabase.rpc('support_beenden', { p_verein: verein.id });
    if (error) return setFehler(error.message);
    setFreigabe(null);
    setFehler(null);
    setMeldung('Support-Zugang beendet.');
  }

  async function exportieren() {
    if (!verein) return;
    setArbeitet(true);
    const problem = await exportHerunterladen(verein.id, verein.slug);
    setArbeitet(false);
    if (problem) return setFehler(problem);
    setFehler(null);
    setMeldung('Export heruntergeladen.');
    await vereinNeuLaden();
  }

  async function schutzwortAendern() {
    if (!verein) return;
    if (!schutzPflicht.pruefen()) return;
    if (wort.trim().length < 3) return schutzPflicht.melden('Das Schutzwort braucht mindestens drei Zeichen.');
    if (wort.trim() !== wortWieder.trim()) return schutzPflicht.melden('Die beiden Eingaben stimmen nicht überein.');
    const { error } = await supabase.rpc('schutzwort_setzen', { p_verein: verein.id, p_wort: wort.trim() });
    if (error) return setFehler(error.message);
    setWort('');
    setWortWieder('');
    setFehler(null);
    setMeldung('Schutzwort geändert. Es gilt ab sofort für „Tablet neu laden“, „Aufstellung zeigen“, „Zurücksetzen“ einer Partie und das Löschen von Turnieren und Spieltagen.');
    return true;
  }

  function neustartOeffnen(art: 'setzen' | 'aufheben') {
    setNeustartTag(new Date().toLocaleDateString('sv-SE')); // heute als JJJJ-MM-TT
    setStartwerteLeeren(false);
    setNeustartWort('');
    neustartPflicht.zuruecksetzen();
    setNeustartDialog(art);
  }

  // Neustart setzen oder aufheben (Schutzwort prueft der Server), danach sofort
  // neu rechnen, damit Rating, Turniere und Statistik den neuen Stand zeigen
  async function ratingNeustart() {
    if (!verein || !neustartDialog) return;
    if (!neustartPflicht.pruefen()) return;
    const aufheben = neustartDialog === 'aufheben';
    if (!aufheben && neustartTag > new Date().toLocaleDateString('sv-SE')) {
      return neustartPflicht.melden('Der Neustart darf nicht in der Zukunft liegen.');
    }
    setArbeitet(true);
    const { error } = await supabase.rpc('rating_neustart', {
      p_verein: verein.id,
      p_datum: aufheben ? null : neustartTag,
      p_startwerte_leeren: !aufheben && startwerteLeeren,
      p_wort: neustartWort
    });
    if (error) {
      setArbeitet(false);
      return neustartPflicht.melden(error.message);
    }
    const rechnung = await supabase.functions.invoke('rating', { body: { verein_id: verein.id } });
    setArbeitet(false);
    setNeustart(aufheben ? null : neustartTag);
    setNeustartDialog(null);
    setFehler(null);
    setMeldung(
      (aufheben
        ? 'Neustart aufgehoben. Das Rating zählt wieder alle gewerteten Partien.'
        : `Rating zurückgesetzt. Es zählen nur noch Partien ab dem ${tagText(neustartTag)}.`) +
        (rechnung.error || rechnung.data?.fehler
          ? ' Das Neuberechnen hat nicht geklappt; es geschieht heute Nacht oder mit „Jetzt neu berechnen“ auf der Seite Rating.'
          : ' Das Rating ist neu berechnet.')
    );
  }


  // Speichern und Verwerfen in der Kopfleiste, die beim Scrollen oben stehen bleibt
  const speicherLeiste = (
        <div className="knopfpaar rechts">
          <Pflichthinweis hinweis={vereinPflicht.hinweis} />
          <button type="button" className="gefahrknopf" title="Die Eingaben dieser Seite verwerfen." onClick={() => { zuruecksetzen(); vereinPflicht.zuruecksetzen(); setFehler(null); setMeldung(null); }}>
            Verwerfen
          </button>
          <button type="button" className={geaendert && vereinPflicht.vollstaendig ? 'faellig' : undefined} title="Verein, Vorgaben und Saisonbeginn speichern." onClick={() => void speichern()} disabled={arbeitet}>
            {arbeitet ? 'Wird gespeichert …' : 'Speichern'}
          </button>
        </div>
  );

  return (
    <div className="einspaltig">
      {/* Kopf mit Speichern, Verwerfen und den Meldungen bleibt beim Scrollen sichtbar */}
      <section className="block festerkopf">
        <div className="bearbeitenkopf">
          <h2>System</h2>
          {speicherLeiste}
        </div>
        <p className="hinweis">Einstellungen für den ganzen Verein. Ändern darf sie nur der Vereins-Administrator.</p>
        {fehler && <p className="fehler">{fehler}</p>}
        {meldung && <p className="meldung">{meldung}</p>}
      </section>

      <div ref={vereinPflicht.bereich} style={{ display: 'contents' }}>
      <section className="block">
        <h2>Verein</h2>
        <div className="felder">
          <label className="feld l">
            <span>Name</span>
            <input required value={f.name} onChange={(e) => setze({ name: e.target.value })} />
          </label>
          <label className="feld">
            <span>Kurzname (die ersten zwei Buchstaben stehen im Kästchen, wenn es kein Logo gibt)</span>
            <input value={f.kurzname} placeholder="leer = aus dem Namen" onChange={(e) => setze({ kurzname: e.target.value })} />
          </label>
          <WebAdresseFeld wert={verein.slug} nurLesen hinweis="Zeigt bisher nur einen kurzen Hinweis auf euren Verein, mit Link zu eurer Homepage, wenn sie unten eingetragen ist. Ändern kann die Adresse nur der Betreiber von CueDesk." />
        </div>
        <AngabenFelder werte={f.angaben} aendern={(angaben) => setze({ angaben })} />
        <div className="logozeile">
          <span className="zeichen gross">
            {f.logo ? <img src={f.logo} alt="Vereinslogo" /> : vereinsKuerzel(f.kurzname, f.name)}
          </span>
          <button type="button" title="Ein Bild wählen. Es wird auf 128 × 128 Pixel verkleinert." onClick={() => dateiFeld.current?.click()}>
            Bild wählen
          </button>
          <input
            ref={dateiFeld}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              void logoWaehlen(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {f.logo && (
            <button type="button" className="entfernknopf" title="Das Logo entfernen; dann steht wieder das Kürzel im Kästchen." onClick={() => setze({ logo: null })}>
              Entfernen
            </button>
          )}
        </div>
      </section>

      <section className="block">
        <h2>Vorgaben für „Neues Turnier“</h2>
        <p className="hinweis">Mit diesen Werten öffnet sich das Formular. Im Formular lassen sie sich für jedes Turnier ändern.</p>
        <div className="felder">
          <label className="feld s">
            <span>Race to</span>
            <input inputMode="numeric" required value={f.raceTo} onChange={(e) => setze({ raceTo: e.target.value })} />
          </label>
          {/* Modus vor Disziplin, wie im Formular "Neues Turnier" */}
          <label className="feld l" title={modusTooltip(VORWAHL_MODI)}>
            <span>Modus</span>
            <select value={f.modus} onChange={(e) => setze({ modus: e.target.value as TurnierModus })}>
              {VORWAHL_MODI.map((m) => (
                <option key={m} value={m}>
                  {modusName(m)}
                </option>
              ))}
            </select>
            {MODUS_ERKLAERUNG[f.modus] && <small>{MODUS_ERKLAERUNG[f.modus]}</small>}
          </label>
          <label className="feld">
            <span>Disziplin</span>
            <select value={f.disziplin} onChange={(e) => setze({ disziplin: e.target.value as Disziplin })}>
              <option value="8-ball">8-Ball</option>
              <option value="9-ball">9-Ball</option>
              <option value="10-ball">10-Ball</option>
            </select>
          </label>
          {/* Handicap und Rating nur mit Vereins-Rating */}
          {f.rating && (
            <label className="feld">
              <span>Ausgleich in Prozent (leer: {rating?.staerke_prozent ?? 75} aus dem Rating)</span>
              <input inputMode="numeric" value={f.staerke} onChange={(e) => setze({ staerke: e.target.value })} />
            </label>
          )}
          {f.rating && (
            <label className="feld">
              <span>Höchstens Sätze Vorgabe (0 = ohne Grenze)</span>
              <input inputMode="numeric" value={f.obergrenze} onChange={(e) => setze({ obergrenze: e.target.value })} />
            </label>
          )}
          <label className="feld">
            <span>Turnierart</span>
            <select value={f.art} onChange={(e) => setze({ art: e.target.value })}>
              <option value="">keine</option>
              {f.turnierarten.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label
            className="feld"
            title="Damit schätzt CueDesk die Turnierdauer, bis genug echte Ergebnisse vorliegen. Bei anderem Race wird der Wert umgerechnet, Race to 5 dauert also länger."
          >
            <span>Minuten je Partie bei Race to {PROGNOSE_RACE_BASIS}</span>
            <input inputMode="numeric" required value={f.minutenJePartie} onChange={(e) => setze({ minutenJePartie: e.target.value })} />
          </label>
        </div>
        {gemessen !== null && (
          <p
            className="hinweis"
            title="Am Tablet gemessene reine Spielzeit der letzten Partien, umgerechnet auf Race to 3. Wechsel zwischen den Partien sind nicht enthalten."
          >
            Gemessen in deinem Verein: {gemessen} Min.
            {String(gemessen) !== f.minutenJePartie && (
              <button
                type="button"
                className="klein"
                title="Trägt den gemessenen Wert ins Feld ein. Gespeichert wird mit „Speichern“."
                onClick={() => setze({ minutenJePartie: String(gemessen) })}
              >
                Übernehmen
              </button>
            )}
          </p>
        )}
        {f.rating && (
          <label className="ankreuz">
            <input type="checkbox" checked={f.vorgabe} onChange={(e) => setze({ vorgabe: e.target.checked })} />
            <span>Mit Vorgabe (Handicap)</span>
          </label>
        )}
        {f.rating && (
          <label className="ankreuz">
            <input type="checkbox" checked={f.ratingWerten} onChange={(e) => setze({ ratingWerten: e.target.checked })} />
            <span>Zählt für das Vereins-Rating</span>
          </label>
        )}

        <div className="feldkopf">Modus am Turniertag</div>
        <p className="hinweis">
          Wird ein Turnier mit Modus „Am Turniertag festlegen“ angelegt, schlägt CueDesk vor der Auslosung nach der
          Teilnehmerzahl einen Modus vor: bis {f.einzelBis || '…'} „Eine Gruppe“, bis {f.zweiBis || '…'} „Zwei Gruppen“,
          darüber „Gruppen mit KO-Runde“.
        </p>
        <div className="felder">
          <label className="feld s">
            <span>Eine Gruppe bis (Teilnehmer)</span>
            <input inputMode="numeric" required value={f.einzelBis} onChange={(e) => setze({ einzelBis: e.target.value })} />
          </label>
          <label className="feld s">
            <span>Zwei Gruppen bis (Teilnehmer)</span>
            <input inputMode="numeric" required value={f.zweiBis} onChange={(e) => setze({ zweiBis: e.target.value })} />
          </label>
        </div>

        <div className="feldkopf">Turnierarten</div>
        <p className="hinweis">
          Eine Bezeichnung für die Art der Veranstaltung, z. B. „Pokal“ oder „Vereinsmeisterschaft“. Sie steht am
          Turnier und in der Turnierliste; gespielt und gewertet wird wie bisher. Liga-Spieltage brauchen keine, sie heißen
          dort immer „Liga“. Die Erklärung ist freiwillig und steht beim Anlegen eines Turniers unter dem Feld „Turnierart“.
          Übernommen wird mit „Speichern“.
        </p>
        <div>
          {f.turnierarten.map((a) => (
            <div key={a} className="artzeile">
              <span>{a}</span>
              <input
                aria-label={`Erklärung zu „${a}“`}
                placeholder="Erklärung (freiwillig)"
                title="Steht beim Anlegen eines Turniers unter dem Feld „Turnierart“ und im Tooltip. Am Turnier selbst stellt sie nichts um."
                maxLength={ART_ERKLAERUNG_LAENGE}
                value={f.artErklaerungen[a] ?? ''}
                onChange={(e) => setze({ artErklaerungen: { ...f.artErklaerungen, [a]: e.target.value } })}
              />
              <button
                type="button"
                className="klein entfernknopf"
                title={`„${a}“ aus der Liste nehmen. Turniere mit dieser Art behalten ihre Bezeichnung.`}
                aria-label={`„${a}“ entfernen`}
                onClick={() => setze({ turnierarten: f.turnierarten.filter((x) => x !== a), art: f.art === a ? '' : f.art })}
              >
                ✕
              </button>
            </div>
          ))}
          {f.turnierarten.length === 0 && <span className="hinweis">Noch keine Turnierart angelegt.</span>}
        </div>
        <div className="zeile raster">
          <input
            aria-label="Neue Turnierart"
            placeholder="Neue Turnierart, z. B. Pokal"
            value={neueArt}
            onChange={(e) => {
              setNeueArt(e.target.value);
              setArtFehler(null);
            }}
          />
          <button
            type="button"
            title="Die Turnierart in die Liste aufnehmen"
            onClick={() => {
              const fehlerText = turnierartFehler(f.turnierarten, neueArt);
              if (fehlerText) return setArtFehler(fehlerText);
              const a = neueArt.trim();
              setze({ turnierarten: [...f.turnierarten, a], artErklaerungen: { ...f.artErklaerungen, [a]: artVorschlag(a) } });
              setNeueArt('');
            }}
          >
            Turnierart anlegen
          </button>
          {artFehler && <small className="pflichthinweis fehlt">{artFehler}</small>}
        </div>
      </section>

      <section className="block">
        <h2>Vorgaben für Liga-Spieltage</h2>
        <div className="felder">
          <label className="feld">
            <span>Liga</span>
            <select value={f.liga} onChange={(e) => setze({ liga: e.target.value as LigaKennung })}>
              {(Object.keys(LIGEN) as LigaKennung[]).map((k) => (
                <option key={k} value={k}>
                  {LIGEN[k].name}
                </option>
              ))}
            </select>
          </label>
          <label className="feld l">
            <span>Eigene Mannschaft</span>
            <select value={f.mannschaftRang} onChange={(e) => setze({ mannschaftRang: e.target.value })}>
              <option value="">die erste der Saison</option>
              {[1, 2, 3, 4, 5].map((rang) => {
                const m = mannschaftenJetzt.find((x) => x.rang === rang);
                return (
                  <option key={rang} value={String(rang)}>
                    Nummer {rang} im Mannschaftspass{m ? ` (jetzt: ${m.name})` : ''}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="feld">
            <span>Saisonbeginn</span>
            <select value={f.saisonbeginn} onChange={(e) => setze({ saisonbeginn: Number(e.target.value) })}>
              {MONATE.map((name, i) => (
                <option key={name} value={i + 1}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="hinweis">
          Die Mannschaft wird über ihre Nummer im Mannschaftspass gewählt, damit die Vorgabe auch in der nächsten Saison
          stimmt. Hat die Mannschaft eine Liga eingetragen, gilt deren Liga.
        </p>
      </section>

      <section className="block">
        <h2>Chat</h2>
        <label className="ankreuz">
          <input type="checkbox" checked={f.chat} onChange={(e) => setze({ chat: e.target.checked })} />
          <span>
            Chat für Zuschauer einschalten
            <small>
              Mitglieder können während eines Turniers auf der Seite „Zuschauen“ schreiben. Beiträge werden 1 Tag nach
              Turnierende gelöscht. Beim Anlegen eines Turniers lässt sich der Chat abwählen.
            </small>
          </span>
        </label>
      </section>

      <section className="block">
        <h2>Trainingsspiele</h2>
        <label className="ankreuz">
          <input type="checkbox" checked={f.training} onChange={(e) => setze({ training: e.target.checked })} />
          <span>
            Trainingsspiele freischalten
            <small>
              Am Tablet erscheint die Kachel „Training“. Vereinsspieler melden sich dort mit ihrer Trainings-PIN an, ihre
              Ergebnisse werden gespeichert. Gäste spielen ohne Speichern. Beim Sperren bleiben PINs und Ergebnisse
              erhalten.
            </small>
          </span>
        </label>
      </section>
      </div>

      <section className="block" ref={schutzPflicht.bereich}>
        <h2>Schutzwort</h2>
        <p className="hinweis">
          Gilt für „Tablet neu laden“ in der Live-Übersicht, „Aufstellung zeigen“ beim Liga-Spieltag, „Zurücksetzen“ einer
          Partie im Spielplan und das Löschen von Turnieren und Spieltagen. Das aktuelle Wort
          wird nirgends angezeigt; ohne eigenes Wort gilt „8-Ball“.
        </p>
        <div className="felder">
          <label className="feld">
            <span>Neues Schutzwort</span>
            <input type="password" required autoComplete="new-password" value={wort} onChange={(e) => setWort(e.target.value)} />
          </label>
          <label className="feld">
            <span>Noch einmal</span>
            <input type="password" required autoComplete="new-password" value={wortWieder} onChange={(e) => setWortWieder(e.target.value)} />
          </label>
        </div>
        <div className="knopfpaar">
          <button type="button" title="Das neue Schutzwort speichern. Es gilt sofort." onClick={() => void schutzwortAendern()}>
            Schutzwort ändern
          </button>
          <Pflichthinweis hinweis={schutzPflicht.hinweis} />
        </div>
      </section>

      <section className="block">
        <h2>Support-Zugang</h2>
        <p className="hinweis">
          Der Betreiber von CueDesk sieht von eurem Verein sonst nur Zahlen, keine Namen und keine Ergebnisse. Braucht ihr
          Hilfe, gebt ihr ihm hier für einige Tage Lesezugriff. Ändern kann er auch dann nichts.
        </p>
        {freigabe ? (
          <div className="knopfpaar">
            <span className="marke">freigegeben bis {new Date(freigabe.bis).toLocaleString('de-DE')}</span>
            <button type="button" title="Den Support-Zugang sofort beenden" onClick={() => void supportBeenden()}>
              Zugang beenden
            </button>
          </div>
        ) : (
          <div className="knopfpaar">
            <select value={tage} onChange={(e) => setTage(Number(e.target.value))} title="Wie lange der Zugang gilt">
              <option value={1}>1 Tag</option>
              <option value={3}>3 Tage</option>
              <option value={7}>7 Tage</option>
            </select>
            <button type="button" title="Dem Betreiber für die gewählte Zeit Lesezugriff geben" onClick={() => void supportFreigeben()}>
              Zugang freigeben
            </button>
          </div>
        )}
      </section>

      <section className="block">
        <h2>Daten herunterladen / einlesen</h2>
        <p className="hinweis">
          Alle Daten des Vereins als Datei: Spieler, Einwilligungen mit Verlauf, Turniere mit Anmeldungen, Partien,
          14.1-Aufnahmen, Rating, Mannschaften, Tische, Tablets, Konten mit ihren Rollen und die Zustimmung zu
          Nutzungsbedingungen und Auftragsverarbeitung. Ohne das Änderungsprotokoll. Die Datei enthält Mitgliederdaten – sicher aufbewahren.
        </p>
        <div className="knopfpaar">
          <button type="button" title="Alle Vereinsdaten als JSON-Datei herunterladen" onClick={() => void exportieren()} disabled={arbeitet}>
            Daten herunterladen
          </button>
          {verein.export_am && (
            <small className="hinweis">zuletzt am {new Date(verein.export_am).toLocaleString('de-DE')}</small>
          )}
        </div>
        <p className="hinweis">
          Einlesen: Datenbestand aus TurnierPilot oder Stammdaten (Spieler, Mannschaften, Tische) aus einem
          CueDesk-Export; dazu die Spieltag-Dateien alter Excel-Serien in eine angelegte Serie.
        </p>
        <div className="knopfpaar">
          <button
            type="button"
            title="Eine Datei aus TurnierPilot oder einen CueDesk-Export einlesen; geschrieben wird erst nach der Vorschau"
            onClick={() => setEinlesen('daten')}
            disabled={einlesen !== null}
          >
            Daten einlesen…
          </button>
          <button
            type="button"
            title="Spieltag-Dateien einer alten Excel-Serie als Turniere einer Serie einlesen; geschrieben wird erst nach der Vorschau"
            onClick={() => setEinlesen('excel')}
            disabled={einlesen !== null}
          >
            Excel-Serie einlesen…
          </button>
        </div>
      </section>

      {einlesen === 'daten' && <Altdaten schliessen={() => setEinlesen(null)} />}
      {einlesen === 'excel' && <ExcelSerie vereinId={verein.id} schliessen={() => setEinlesen(null)} />}

      <GaesteBereinigen vereinId={verein.id} />

      <section className="block">
        <h2>Verträge</h2>
        {zustimmungen.length === 0 ? (
          <p className="hinweis">Noch keine Zustimmung gespeichert.</p>
        ) : (
          <ul className="rechtsliste">
            {zustimmungen.map((z) => (
              <li key={z.id}>
                {fassungText(z.fassung)}: zugestimmt am {new Date(z.zugestimmt_am).toLocaleString('de-DE')}
                {z.email ? ` von ${z.email}` : ''}
                {z.fassung === VERTRAG_FASSUNG ? '' : ' (ältere Fassung)'}
              </li>
            ))}
          </ul>
        )}
        <p className="hinweis">
          Texte ansehen:{' '}
          {VERTRAEGE.map((v, i) => (
            <span key={v.datei}>
              {i > 0 && ' · '}
              <a href={`${import.meta.env.BASE_URL}${v.datei}`} target="_blank" rel="noreferrer">
                {v.name}
              </a>
            </span>
          ))}
        </p>
      </section>

      <section className="block">
        <h2>Vereins-Rating</h2>
        <label className="ankreuz" title="Aus: Seite Rating, Rating-Spalten, Handicap und die Haken „fürs Rating“ sind ausgeblendet. Das Rating rechnet im Hintergrund weiter.">
          <input type="checkbox" checked={f.rating} onChange={(e) => setze({ rating: e.target.checked })} />
          <span>
            Vereins-Rating verwenden
            <small>
              Ohne Haken ist alles zum Rating ausgeblendet: Seite Rating, Rating-Spalten, Handicap (Vorgabe) und die
              Haken „fürs Rating“. Im Hintergrund wird weiter gewertet und gerechnet; wieder eingeschaltet, ist das
              Rating sofort vollständig da.
            </small>
          </span>
        </label>
      </section>

      {f.rating && (
      <section className="block">
        <h2>Rating-Rechenwerte</h2>
        <p className="hinweis">
          Mit diesen Werten rechnet CueDesk das Vereins-Rating. Sie lassen sich hier nicht ändern: Jede Änderung würde alle
          Ratings verschieben, und das PDF „Ausführlich erklärt“ auf der Seite Rating stimmte nicht mehr.
        </p>
        <table className="tabelle kompakt ratingwerte">
          <tbody>
            {ratingZeilen(rating ?? RATING_STANDARD).map(([name, wert, bedeutung]) => (
              <tr key={name}>
                <td>{name}</td>
                <td className="rechts wert">{wert}</td>
                <td className="hinweis">{bedeutung}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hinweis">
          {rating && (Object.keys(RATING_STANDARD) as (keyof RatingWerte)[]).some((k) => rating[k] !== RATING_STANDARD[k])
            ? 'Für deinen Verein gelten eigene Werte, die von den Standardwerten abweichen.'
            : 'Für deinen Verein gelten die Standardwerte.'}
        </p>
      </section>
      )}

      {f.rating && (
      <section className="block">
        <h2>Rating neu beginnen</h2>
        <p className="hinweis">
          {neustart
            ? `Neustart seit ${tagText(neustart)}: Partien davor zählen nicht fürs Rating.`
            : 'Das Rating zählt alle gewerteten Partien.'}{' '}
          Nach einem Neustart fangen alle wieder beim Rating-Startwert (Seite Spieler) oder beim Vereinsschnitt an.
          Turniere, Ergebnisse und Statistik bleiben erhalten.
        </p>
        <div className="zeile">
          <span className="loeschgruppe">
            <button
              type="button"
              className="gefahrknopf"
              title="Das Rating ab einem Tag neu beginnen: Ältere Partien zählen nicht mehr, alle starten beim Rating-Startwert oder beim Vereinsschnitt. Fragt nach dem Schutzwort; lässt sich wieder aufheben."
              onClick={() => neustartOeffnen('setzen')}
            >
              Rating zurücksetzen…
            </button>
            {neustart && (
              <button
                type="button"
                title="Den Neustart zurücknehmen: Das Rating zählt wieder alle gewerteten Partien. Gelöschte Startwerte kommen nicht zurück. Fragt nach dem Schutzwort."
                onClick={() => neustartOeffnen('aufheben')}
              >
                Neustart aufheben…
              </button>
            )}
          </span>
        </div>
      </section>
      )}

      {neustartDialog && (
        <Modal abbrechen={() => !arbeitet && setNeustartDialog(null)} bereich={neustartPflicht.bereich}>
          <h2>{neustartDialog === 'aufheben' ? 'Neustart aufheben' : 'Rating zurücksetzen'}</h2>
          <p>
            {neustartDialog === 'aufheben'
              ? `Seit ${tagText(neustart ?? '')} zählen nur neuere Partien. Danach zählt das Rating wieder alle gewerteten Partien und wird sofort neu berechnet.`
              : 'Partien vor dem gewählten Tag zählen nicht mehr fürs Rating. Alle fangen wieder beim Rating-Startwert oder beim Vereinsschnitt an; bis 100 Racks gilt das Rating als vorläufig. Die Partien selbst bleiben unverändert.'}
          </p>
          {neustartDialog === 'setzen' && (
            <>
              <label className="feld" title="Ab diesem Tag zählen Partien wieder fürs Rating. Heute oder ein früherer Tag, etwa der Saisonbeginn.">
                <span>Neustart ab</span>
                <input
                  type="date"
                  required
                  max={new Date().toLocaleDateString('sv-SE')}
                  value={neustartTag}
                  onChange={(e) => setNeustartTag(e.target.value)}
                />
              </label>
              <label className="ankreuz" title="Löscht die unter Spieler eingetragenen Rating-Startwerte. Ohne Haken bleiben sie und gelten als Ausgangswert nach dem Neustart.">
                <input type="checkbox" checked={startwerteLeeren} onChange={(e) => setStartwerteLeeren(e.target.checked)} />
                <span>
                  Rating-Startwerte der Spieler ebenfalls leeren
                  <small>Dann fangen alle beim Vereinsschnitt an. Einzelne Startwerte lassen sich danach unter Spieler neu eintragen.</small>
                </span>
              </label>
            </>
          )}
          <label className="feld" title="Das Schutzwort des Vereins (Seite System, Abschnitt Schutzwort).">
            <span>Schutzwort</span>
            <input
              type="password"
              required
              value={neustartWort}
              onChange={(e) => {
                setNeustartWort(e.target.value);
                neustartPflicht.melden(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && void ratingNeustart()}
            />
          </label>
          <div className="knopfpaar rechts">
            <Pflichthinweis hinweis={neustartPflicht.hinweis} />
            <button type="button" title="Nichts ändern und den Dialog schließen." onClick={() => setNeustartDialog(null)} disabled={arbeitet}>
              Abbrechen
            </button>
            <button
              type="button"
              className="gefahrknopf"
              title={
                neustartDialog === 'aufheben'
                  ? 'Neustart aufheben und das Rating sofort neu berechnen.'
                  : 'Rating ab dem gewählten Tag neu beginnen und sofort neu berechnen.'
              }
              onClick={() => void ratingNeustart()}
              disabled={arbeitet}
            >
              {arbeitet ? 'Rechnet …' : neustartDialog === 'aufheben' ? 'Neustart aufheben' : 'Zurücksetzen'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
