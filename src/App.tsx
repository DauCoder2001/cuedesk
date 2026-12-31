import { Fragment, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';
import { useSitzung } from './sitzung';
import Anmeldung from './seiten/Anmeldung';
import Bestaetigung from './seiten/Bestaetigung';
import { bestaetigungAusSuche, sucheOhneBestaetigung } from './bestaetigung';
import Personen from './seiten/Personen';
import BenutzerRollen from './seiten/BenutzerRollen';
import TischeGeraete from './seiten/TischeGeraete';
import Geraet from './seiten/Geraet';
import Rating from './seiten/Rating';
import Serien from './seiten/Serien';
import Ranglisten from './seiten/Ranglisten';
import Archiv from './seiten/Archiv';
import StatistikPool from './seiten/StatistikPool';
import Statistik141 from './seiten/Statistik141';
import Trainingsspiele from './seiten/Trainingsspiele';
import Live from './seiten/Live';
import Turniere from './seiten/Turniere';
import Mannschaften from './seiten/Mannschaften';
import System from './seiten/System';
import Konsole from './seiten/Konsole';
import Konto from './seiten/Konto';
import { ratingAn, trainingAn, vereinsKuerzel } from './vereinseinstellungen';
import { useWechsel } from './ungespeichert';
import { VERTRAG_FASSUNG } from './vertraege';
import Vertragszustimmung from './seiten/Vertragszustimmung';
import Zuschauen from './seiten/Zuschauen';
import Hilfe from './seiten/Hilfe';
import { themaZurSeite, themenFuer, themenMitRating } from './hilfe';
import { THEMEN } from './hilfe-texte';
import { hoechsteRolle } from './rollen';

type Bereich =
  | 'live'
  | 'turniere'
  | 'mannschaften'
  | 'personen'
  | 'rating'
  | 'serien'
  | 'ranglisten'
  | 'archiv'
  | 'statistikPool'
  | 'statistik141'
  | 'training'
  | 'benutzer'
  | 'tische'
  | 'system'
  | 'konsole'
  | 'konto' // "Mein Konto", ueber den eigenen Namen in der Kopfzeile
  | 'zuschauen' // Handy-Seite fuer Mitglieder, ohne Kopfzeile
  | 'hilfe'; // ueber den Knopf "?" in der Kopfzeile

// Tablets und TV rufen die Adresse mit ?geraet auf und bekommen die
// Geraeteansicht statt der Anmeldung.
const istGeraet = new URLSearchParams(window.location.search).has('geraet');
// Link aus einer Ausschreibung (?anmeldung=<Turnier>): startet auf der Seite
// Turniere und hebt dieses Turnier hervor
const startAnmeldung = new URLSearchParams(window.location.search).get('anmeldung');
// Link aus einer Mail (?bestaetigen=…): Der Einmalcode verschwindet sofort aus
// der Adresszeile und aus dem Verlauf
const startBestaetigung = bestaetigungAusSuche(window.location.search);
if (startBestaetigung) {
  window.history.replaceState(null, '', window.location.pathname + sucheOhneBestaetigung(window.location.search));
}

export default function App() {
  const { laedt, sitzung, benutzer, verein, rollen, abmelden, darf, vereine, gesperrt, istSuperAdmin, vereinWaehlen } =
    useSitzung();
  const [bereich, setBereich] = useState<Bereich>(startAnmeldung ? 'turniere' : 'live');
  const [bestaetigung, setBestaetigung] = useState(startBestaetigung);
  const wechselErlaubt = useWechsel();
  // Ohne nutzbaren Verein gibt es nur die Konsole (Super-Admin). Ist der
  // gewaehlte Verein gesperrt, steht zuerst der Hinweis da.
  const nurKonsole = !verein;
  const angezeigt: Bereich =
    bereich === 'konto' ? 'konto' : nurKonsole && istSuperAdmin && !gesperrt ? 'konsole' : bereich;
  // Laeuft gerade ein Turnier, faellt der Live-Reiter gruen auf.
  const [turnierLaeuft, setTurnierLaeuft] = useState(false);

  useEffect(() => {
    if (!verein) return;
    let vorbei = false;
    const nachsehen = async () => {
      const { count } = await supabase
        .from('turniere')
        .select('id', { count: 'exact', head: true })
        .eq('verein_id', verein.id)
        .eq('status', 'laeuft');
      if (!vorbei) setTurnierLaeuft((count ?? 0) > 0);
    };
    void nachsehen();
    const kanal = supabase
      .channel(`turnierstand-${verein.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'turniere', filter: `verein_id=eq.${verein.id}` },
        () => void nachsehen()
      )
      .subscribe();
    return () => {
      vorbei = true;
      void supabase.removeChannel(kanal);
    };
  }, [verein]);

  // Hat der Verein der aktuellen Fassung von Nutzungsbedingungen und AVV
  // zugestimmt? null = wird noch geladen (dann nicht sperren)
  const [zugestimmt, setZugestimmt] = useState<boolean | null>(null);
  const vereinId = verein?.id;
  useEffect(() => {
    setZugestimmt(null);
    if (!vereinId) return;
    let vorbei = false;
    void (async () => {
      const { data, error } = await supabase
        .from('vertragszustimmungen')
        .select('id')
        .eq('verein_id', vereinId)
        .eq('fassung', VERTRAG_FASSUNG)
        .maybeSingle();
      if (!vorbei && !error) setZugestimmt(Boolean(data));
    })();
    return () => {
      vorbei = true;
    };
  }, [vereinId]);

  // Sprung von der Spielerseite zum verknuepften Konto
  const [kontoStart, setKontoStart] = useState<string | null>(null);
  // Klick auf den aktiven Reiter baut die Seite neu auf: zurueck zur Uebersicht
  const [neuAufbau, setNeuAufbau] = useState(0);
  const kontoOeffnen = (id: string) => {
    void (async () => {
      if (!(await wechselErlaubt())) return;
      setKontoStart(id);
      setBereich('benutzer');
    })();
  };

  // Sprung von der Seite "Serien" ins Formular fuer ein neues Turnier dieser Serie
  const [serieStart, setSerieStart] = useState<string | null>(null);
  const turnierFuerSerie = (id: string) => {
    void (async () => {
      if (!(await wechselErlaubt())) return;
      setSerieStart(id);
      setBereich('turniere');
    })();
  };

  // Hilfe: Thema zur Seite, von der aus "?" gedrueckt wurde (Kontexthilfe)
  const [hilfeThema, setHilfeThema] = useState<string | null>(null);
  const hilfeOeffnen = (von: Bereich) => {
    if (von === 'hilfe') return;
    void (async () => {
      if (!(await wechselErlaubt())) return;
      const themen = themenMitRating(THEMEN, ratingAn(verein));
      const eigene = themenFuer(themen, rollen, istSuperAdmin).eigene;
      setHilfeThema(themaZurSeite(themen, von, eigene)?.id ?? null);
      setBereich('hilfe');
    })();
  };

  // Wer im Verein nur Mitglied ist, startet am Handy auf der Zuschauerseite,
  // die dafuer gebaut ist; am PC und Tablet auf Live. Einmal je Sitzung,
  // danach bleibt die Wahl frei.
  const nurMitglied = rollen.length > 0 && rollen.every((r) => r === 'mitglied');
  const startGesetzt = useRef(false);
  useEffect(() => {
    if (startGesetzt.current || rollen.length === 0) return;
    startGesetzt.current = true;
    const handy = window.matchMedia('(max-width: 700px)').matches;
    if (nurMitglied && handy && !startAnmeldung) setBereich('zuschauen');
  }, [rollen, nurMitglied]);

  // Anonyme Anmeldungen gehoeren immer zu einem Geraet, auch ohne ?geraet in
  // der Adresse. Sonst landet ein Tablet in der Mitgliederansicht.
  const istAnonymesGeraet = Boolean(sitzung?.user?.is_anonymous);

  if (istGeraet || istAnonymesGeraet) return <Geraet />;
  if (laedt) return <p className="hinweis">Lädt.</p>;
  if (bestaetigung) return <Bestaetigung angaben={bestaetigung} fertig={() => setBestaetigung(null)} />;
  if (!sitzung) return <Anmeldung />;

  // Ohne Zustimmung zur aktuellen Fassung der Vertraege bleibt die
  // Verwaltung zu; Mein Konto und (fuer Super-Admins) die Konsole gehen.
  const ohneZustimmung = Boolean(verein) && !gesperrt && zugestimmt === false;

  // Zuschauerseite: eigene Handy-Ansicht ohne Kopfzeile und Reiter
  if (angezeigt === 'zuschauen' && verein && !gesperrt && !ohneZustimmung) {
    return (
      <Zuschauen
        verlassen={() => setBereich('live')}
        verlassenText={nurMitglied ? 'Weitere Seiten' : 'Verwaltung'}
        hilfe={() => hilfeOeffnen('zuschauen')}
      />
    );
  }

  const bereiche: { wert: Bereich; name: string; sichtbar: boolean; tipp?: string }[] = [
    {
      wert: 'live',
      name: 'Live',
      sichtbar: true,
      tipp: 'Alle Tische auf einen Blick: laufende Spiele mit Spielstand, freie Tische und ob das Tablet an ist.'
    },
    {
      wert: 'zuschauen',
      name: 'Zuschauen',
      sichtbar: true,
      tipp: 'Fürs Handy: Tische live, das laufende Turnier und der Chat dazu.'
    },
    {
      wert: 'turniere',
      name: 'Turniere',
      sichtbar: true,
      tipp: 'Turniere und Liga-Spieltage anlegen, Spielplan führen, Ergebnisse eintragen und abschließen.'
    },
    {
      wert: 'serien',
      name: 'Serien',
      sichtbar: true,
      tipp: 'Serienwertung: Punkte aus den Platzierungen mehrerer Turniere, mit Streichergebnissen.'
    },
    {
      wert: 'mannschaften',
      name: 'Mannschaften',
      sichtbar: true,
      tipp: 'Mannschaften einer Saison mit Kader, Stammspielern und Einsätzen, dazu die Saisonübersicht.'
    },
    {
      wert: 'personen',
      name: 'Spieler',
      sichtbar: true,
      tipp: 'Alle Spieler des Vereins: Mitglieder, Gäste anderer Vereine und Ausgetretene. Hier werden Namen, Status und Stammdaten gepflegt.'
    },
    {
      wert: 'rating',
      name: 'Rating',
      // Der Verein kann das Vereins-Rating auf der Seite System ausschalten
      sichtbar: ratingAn(verein),
      tipp: 'Vereins-Rating je Disziplin. Die Lupe zeigt, welche Partien in den Wert eines Spielers eingegangen sind.'
    },
    {
      wert: 'ranglisten',
      name: 'Ranglisten',
      sichtbar: true,
      tipp: 'Siegquote, Bestenliste 14.1, Titel aus Turniersiegen und Platzierungen in den Serien.'
    },
    {
      wert: 'archiv',
      name: 'Auswertung und Archiv',
      sichtbar: true,
      tipp: 'Saison-Überblick mit Spielen, Spielzeit und den besten Spielern, dazu alle beendeten Turniere und Partien nach Saison, Disziplin, Turnierart und Spieler und der direkte Vergleich zweier Spieler.'
    },
    {
      wert: 'statistikPool',
      name: 'Pool-Statistik',
      sichtbar: true,
      tipp: ratingAn(verein)
        ? 'Bilanz, Rating-Verlauf, Form und Gegner eines Spielers in 8-, 9- und 10-Ball. Mitglieder sehen nur sich selbst.'
        : 'Bilanz, Form und Gegner eines Spielers in 8-, 9- und 10-Ball. Mitglieder sehen nur sich selbst.'
    },
    {
      wert: 'statistik141',
      name: '14.1-Statistik',
      sichtbar: true,
      tipp: 'Serien, Quoten und Entwicklung aus dem Aufnahme-Protokoll der 14.1-Partien. Mitglieder sehen nur sich selbst.'
    },
    {
      wert: 'training',
      name: 'Trainingsspiele',
      sichtbar: trainingAn(verein),
      tipp: 'Ergebnisse der Trainingsspiele am Tablet, zum Beispiel Bowlliard: Bestwerte, Entwicklung und alle Durchgänge. Jeder sieht nur sich selbst, Vereins-Administrator und Sportwart sehen alle Spieler.'
    },
    {
      wert: 'benutzer',
      name: 'Konten und Rollen',
      sichtbar: darf('vereinsadmin', 'sportwart'),
      tipp: 'Wer sich anmelden darf: Konten einladen, Rollen vergeben (Lesezugang bis Vereins-Administrator) und Konten mit Spielern verknüpfen.'
    },
    {
      wert: 'tische',
      name: 'Tische und Geräte',
      sichtbar: darf('vereinsadmin', 'turnierleiter'),
      tipp: 'Tische anlegen und die Tablets an den Tischen koppeln.'
    },
    {
      wert: 'system',
      name: 'System',
      sichtbar: darf('vereinsadmin'),
      tipp: 'Einstellungen des Vereins: Name und Logo, Vorgaben für neue Turniere und Liga-Spieltage, Saisonbeginn, Schutzwort, Vereins-Rating an oder aus und neu beginnen, Daten herunterladen und einlesen.'
    },
    // Ganz hinten: gilt fuer ganz CueDesk, nicht fuer den Verein
    {
      wert: 'konsole',
      name: 'Konsole',
      sichtbar: istSuperAdmin,
      tipp: 'Nur für Super-Admins: Vereine anlegen, sperren und freigeben, Vereins-Administratoren einladen, Super-Admins verwalten.'
    }
  ];

  return (
    <div className="rahmen">
      <header className="kopfzeile">
        <div className="vereinsmarke">
          <span className="zeichen">
            {(verein ?? gesperrt)?.logo_url ? (
              <img src={(verein ?? gesperrt)?.logo_url ?? ''} alt="" />
            ) : (
              vereinsKuerzel((verein ?? gesperrt)?.kurzname, (verein ?? gesperrt)?.name)
            )}
          </span>
          {vereine.length > 1 ? (
            <select
              className="vereinswahl"
              title={`Zwischen deinen ${vereine.length} Vereinen wechseln`}
              value={verein?.id ?? gesperrt?.id ?? ''}
              onChange={(e) => {
                const ziel = e.target.value;
                void (async () => {
                  if (!(await wechselErlaubt())) return;
                  vereinWaehlen(ziel);
                  setBereich('live');
                })();
              }}
            >
              {vereine.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                  {v.aktiv ? '' : ' (gesperrt)'}
                </option>
              ))}
            </select>
          ) : (
            <strong>{verein?.name ?? gesperrt?.name ?? 'CueDesk'}</strong>
          )}
        </div>
        <nav className="reiter">
          {bereiche
            .filter(
              (eintrag) => eintrag.sichtbar && ((!nurKonsole && !ohneZustimmung) || eintrag.wert === 'konsole')
            )
            .map((eintrag) => (
              <button
                key={eintrag.wert}
                type="button"
                className={[
                  'reiter-knopf',
                  angezeigt === eintrag.wert ? 'aktiv' : '',
                  eintrag.wert === 'live' && turnierLaeuft ? 'laeuft' : ''
                ]
                  .filter(Boolean)
                  .join(' ')}
                title={eintrag.wert === 'live' && turnierLaeuft ? `Ein Turnier läuft gerade. ${eintrag.tipp}` : eintrag.tipp}
                onClick={() => {
                  void (async () => {
                    if (!(await wechselErlaubt())) return;
                    setKontoStart(null);
                    if (eintrag.wert === angezeigt) setNeuAufbau((n) => n + 1);
                    else setBereich(eintrag.wert);
                  })();
                }}
              >
                {eintrag.name}
              </button>
            ))}
        </nav>
        <div className="konto">
          {istSuperAdmin && (
            <span
              className="rolle"
              title="Gilt für ganz CueDesk: Vereine anlegen und sperren, Konsole. Keine Rolle im Verein."
            >
              Super-Admin
            </span>
          )}
          {rollen.length > 0 && (
            <span className="rolle" title="Deine höchste Rolle in diesem Verein. Sie bestimmt, was du sehen und ändern darfst.">
              {hoechsteRolle(rollen)}
            </span>
          )}
          <button
            type="button"
            className={angezeigt === 'konto' ? 'name knopfname aktiv' : 'name knopfname'}
            title={`Mein Konto: ${benutzer?.email ?? ''} – Angaben und wahlweise ein Passwort`}
            onClick={() => {
              if (angezeigt === 'konto') return;
              void (async () => {
                if (await wechselErlaubt()) setBereich('konto');
              })();
            }}
          >
            {benutzer?.anzeigename ?? benutzer?.email}
          </button>
          <button
            type="button"
            className={angezeigt === 'hilfe' ? 'hilfeknopf aktiv' : 'hilfeknopf'}
            title="Hilfe zu dieser Seite, Handbuch und Fragen"
            aria-label="Hilfe"
            onClick={() => hilfeOeffnen(angezeigt)}
          >
            ?
          </button>
          <button
            type="button"
            title="Von CueDesk abmelden"
            onClick={() => {
              void (async () => {
                if (await wechselErlaubt()) await abmelden();
              })();
            }}
          >
            Abmelden
          </button>
        </div>
      </header>
      <main>
        {gesperrt && angezeigt !== 'konsole' ? (
          <div className="einspaltig">
            <section className="block">
              <h2>{gesperrt.name} ist gesperrt</h2>
              <p>
                Der Zugang zu diesem Verein ist zurzeit gesperrt. Wende dich an den Vereins-Administrator oder an den
                Betreiber von CueDesk.
              </p>
              {gesperrt.sperrgrund && <p className="hinweis">Grund: {gesperrt.sperrgrund}</p>}
            </section>
          </div>
        ) : ohneZustimmung && verein && angezeigt !== 'konsole' && angezeigt !== 'konto' && angezeigt !== 'hilfe' ? (
          <Vertragszustimmung
            vereinId={verein.id}
            vereinName={verein.name}
            darfZustimmen={darf('vereinsadmin')}
            abmelden={() => void abmelden()}
            zugestimmt={() => setZugestimmt(true)}
          />
        ) : (
          <Fragment key={neuAufbau}>
        {angezeigt === 'konsole' && <Konsole />}
        {angezeigt === 'konto' && <Konto />}
        {angezeigt === 'hilfe' && <Hilfe key={hilfeThema ?? 'start'} startThema={hilfeThema} />}
        {angezeigt === 'live' && <Live />}
        {angezeigt === 'turniere' && (
          <Turniere hervorheben={startAnmeldung} startSerie={serieStart} startSerieErledigt={() => setSerieStart(null)} />
        )}
        {angezeigt === 'mannschaften' && <Mannschaften />}
        {angezeigt === 'personen' && <Personen kontoOeffnen={kontoOeffnen} />}
        {angezeigt === 'rating' && ratingAn(verein) && <Rating />}
        {angezeigt === 'serien' && <Serien neuesTurnier={turnierFuerSerie} />}
        {angezeigt === 'ranglisten' && <Ranglisten />}
        {angezeigt === 'archiv' && <Archiv />}
        {angezeigt === 'statistikPool' && <StatistikPool />}
        {angezeigt === 'statistik141' && <Statistik141 />}
        {angezeigt === 'training' && trainingAn(verein) && <Trainingsspiele />}
        {angezeigt === 'benutzer' && <BenutzerRollen key={kontoStart ?? ''} start={kontoStart} />}
        {angezeigt === 'tische' && <TischeGeraete />}
        {angezeigt === 'system' && <System />}
          </Fragment>
        )}
      </main>
    </div>
  );
}
