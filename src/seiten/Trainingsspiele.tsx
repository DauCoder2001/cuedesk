import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabase';
import { useSitzung } from '../sitzung';
import { personName } from '../namen';
import { gleitend } from '../statistik-141';
import { framesText, SPIEL_NAME, uebersicht } from '../training';
import type { Person, Trainingsspiel, TrainingsspielArt } from '../datenbank.types';

// Trainingsspiele vom Tablet: Bestwerte, Verlauf und Liste. Ein Mitglied sieht
// nur sich selbst, Vereins-Administrator und Sportwart alle (das regelt auch
// die Datenbank). Fuer Rating und die anderen Statistiken zaehlen sie nicht.

const GLEITEND_UEBER = 5;
const LISTE_ZUERST = 20;
const JE_ABRUF = 1000; // mehr Zeilen liefert die Datenbank nicht je Abruf
const anzeigeName = (p: Person) => p.anzeigename || `${p.vorname} ${p.nachname}`.trim();
const zahl = (w: number) => w.toLocaleString('de-DE', { maximumFractionDigits: 1 });
const datumZeit = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function Trainingsspiele() {
  const { sitzung, verein, darf } = useSitzung();
  const alleSehen = darf('vereinsadmin', 'sportwart');
  const [personen, setPersonen] = useState<Person[]>([]);
  const [person, setPerson] = useState('');
  const [spiele, setSpiele] = useState<Trainingsspiel[]>([]);
  const [spielWahl, setSpielWahl] = useState<TrainingsspielArt | null>(null);
  const [alleZeigen, setAlleZeigen] = useState(false);
  const [bereit, setBereit] = useState(false);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  // Mitglieder (Leitung) bzw. der eigene Spieler
  useEffect(() => {
    if (!verein || !sitzung) return;
    let vorbei = false;
    setBereit(false);
    (async () => {
      const [personenAntwort, eigeneAntwort] = await Promise.all([
        supabase.from('personen').select('*').eq('verein_id', verein.id),
        supabase.from('benutzer_personen').select('person_id').eq('benutzer_id', sitzung.user.id).eq('verein_id', verein.id)
      ]);
      if (vorbei) return;
      const ich = eigeneAntwort.data?.[0]?.person_id ?? '';
      const liste = (personenAntwort.data ?? [])
        .filter((p) => p.id === ich || (alleSehen && p.status !== 'gast'))
        .sort((a, b) => personName(a).localeCompare(personName(b), 'de'));
      setFehler(personenAntwort.error?.message ?? null);
      setPersonen(liste);
      setPerson(ich || (alleSehen ? liste[0]?.id ?? '' : ''));
      setBereit(true);
    })();
    return () => {
      vorbei = true;
    };
  }, [verein, sitzung, alleSehen]);

  useEffect(() => {
    setSpiele([]);
    setAlleZeigen(false);
    if (!person) return;
    let vorbei = false;
    setLaedt(true);
    (async () => {
      const zeilen: Trainingsspiel[] = [];
      let problem: string | null = null;
      for (let von = 0; ; von += JE_ABRUF) {
        const { data, error } = await supabase
          .from('trainingsspiele')
          .select('*')
          .eq('person_id', person)
          .order('gespielt_am', { ascending: false })
          .order('id')
          .range(von, von + JE_ABRUF - 1);
        if (error) problem = error.message;
        zeilen.push(...(data ?? []));
        if (vorbei || !data || data.length < JE_ABRUF) break;
      }
      if (vorbei) return;
      setFehler(problem);
      setSpiele(zeilen);
      setLaedt(false);
    })();
    return () => {
      vorbei = true;
    };
  }, [person]);

  const kacheln = useMemo(() => uebersicht(spiele), [spiele]);

  if (!verein) return <p className="hinweis">Kein Verein zugeordnet.</p>;

  const spiel = kacheln.some((k) => k.spiel === spielWahl) ? spielWahl : kacheln[0]?.spiel ?? null;
  const gewaehlt = personen.find((p) => p.id === person);
  const liste = spiele.filter((s) => s.spiel === spiel);
  const sichtbar = alleZeigen ? liste : liste.slice(0, LISTE_ZUERST);

  return (
    <div className="einspaltig">
      <section className="block">
        <div className="statkopf">
          {alleSehen ? (
            <select value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Spieler" title="Spieler, dessen Trainingsspiele gezeigt werden">
              {personen.length === 0 && <option value="">keine Spieler</option>}
              {personen.map((p) => (
                <option key={p.id} value={p.id}>
                  {personName(p)}
                </option>
              ))}
            </select>
          ) : (
            <strong>{gewaehlt ? anzeigeName(gewaehlt) : ''}</strong>
          )}
          {laedt && <span className="hinweis">Lädt.</span>}
        </div>
        {fehler && <p className="fehler">{fehler}</p>}
        {bereit && !person && (
          <p className="hinweis">
            Deinem Konto ist keine Person zugeordnet. Der Vereins-Administrator kann das unter „Konten und Rollen“
            nachholen.
          </p>
        )}
        {person && !laedt && !fehler && spiele.length === 0 && (
          <p className="hinweis">
            Noch keine Trainingsspiele. Am Tablet auf „Training“ tippen und mit der Trainings-PIN anmelden; die PIN legt
            jeder Spieler selbst unter „Mein Konto“ fest.
          </p>
        )}
      </section>

      {spiel && (
        <>
          <section className="block">
            <div className="kennzahlen">
              {kacheln.map((k) => (
                <div key={k.spiel}>
                  <span>{SPIEL_NAME[k.spiel]}</span>
                  <strong title="Bestes Ergebnis">{zahl(k.bestes)}</strong>
                  <small>
                    bestes · Ø {zahl(k.schnitt)} · zuletzt {zahl(k.letztes)} · {k.anzahl}{' '}
                    {k.anzahl === 1 ? 'Durchgang' : 'Durchgänge'}
                  </small>
                </div>
              ))}
            </div>
          </section>

          <section className="block">
            <div className="bearbeitenkopf">
              <h2>Entwicklung</h2>
              {kacheln.length > 1 && (
                <div className="filterzeile">
                  {kacheln.map((k) => (
                    <button
                      key={k.spiel}
                      type="button"
                      className={spiel === k.spiel ? 'chip aktiv' : 'chip'}
                      title={`Entwicklung und Durchgänge von ${SPIEL_NAME[k.spiel]} anzeigen`}
                      onClick={() => {
                        setSpielWahl(k.spiel);
                        setAlleZeigen(false);
                      }}
                    >
                      {SPIEL_NAME[k.spiel]}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Verlauf spiele={[...liste].reverse()} />
            <p className="hinweis">Punkte: je Durchgang. Linie: gleitender Durchschnitt über {GLEITEND_UEBER} Durchgänge.</p>
          </section>

          <section className="block">
            <h2>Durchgänge</h2>
            <table className="tabelle kompakt">
              <thead>
                <tr>
                  <th>Datum</th>
                  <th title="X = Strike, / = Spare, - = Fehler (keine Kugel gefallen)">Frames</th>
                  <th className="rechts">Punkte</th>
                </tr>
              </thead>
              <tbody>
                {sichtbar.map((s) => (
                  <tr key={s.id}>
                    <td>{datumZeit(s.gespielt_am)}</td>
                    <td>{framesText(s.daten)}</td>
                    <td className="rechts">{zahl(Number(s.wert))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {liste.length > sichtbar.length && (
              <button type="button" title="Auch die älteren Durchgänge anzeigen" onClick={() => setAlleZeigen(true)}>
                Alle {liste.length} Durchgänge zeigen
              </button>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Verlauf({ spiele }: { spiele: Trainingsspiel[] }) {
  const breite = 640;
  const hoehe = 170;
  const links = 34;
  const unten = 18;
  const oben = 8;
  const punkte = spiele.map((s) => Number(s.wert));
  const max = Math.max(1, ...punkte);
  const x = (i: number) =>
    punkte.length === 1 ? (links + breite) / 2 : links + 8 + (i * (breite - links - 16)) / (punkte.length - 1);
  const y = (w: number) => oben + (hoehe - oben - unten) * (1 - w / max);
  const pfad = gleitend(punkte, GLEITEND_UEBER)
    .map((w, i) => (w === null ? null : `${x(i).toFixed(1)} ${y(w).toFixed(1)}`))
    .filter(Boolean)
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p}`)
    .join(' ');

  return (
    <svg viewBox={`0 0 ${breite} ${hoehe}`} className="verlauf" role="img" aria-label="Entwicklung je Durchgang">
      {[0, max / 2, max].map((w) => (
        <g key={w}>
          <line x1={links} x2={breite} y1={y(w)} y2={y(w)} className="gitter" />
          <text x={links - 6} y={y(w) + 4} textAnchor="end" className="achse">
            {zahl(w)}
          </text>
        </g>
      ))}
      {spiele.map((s, i) => (
        <circle key={s.id} cx={x(i)} cy={y(punkte[i])} r={3.5} className="punkt">
          <title>
            {datumZeit(s.gespielt_am)}: {zahl(punkte[i])}
          </title>
        </circle>
      ))}
      {pfad && <path d={pfad} className="linie" />}
    </svg>
  );
}
