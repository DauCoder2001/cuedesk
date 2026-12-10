import { KEIN_LIVE_TEXT, kachel, liveAktiv } from '../live';
import { rundeText } from '../archiv';
import { ligaStand, naechsteLage, ortsTag, paarungText, spieltagGesamt, spiellage, tabellen } from '../zuschauen';
import { istDoppelBegegnung } from '../liga';
import { Tischkachel } from './Live';
import type { Anzeige, SpieltagGesamt } from '../zuschauen';
import { ART_NAME, teamstandAnzeige } from '../teamvergleich';
import type { TeamstandAnzeige, TeamvergleichEinstellungen } from '../teamvergleich';
import type { Partie, Tisch, Turnier, TurnierTeilnehmer } from '../datenbank.types';
import { vorlaeufigeEndplaetze } from '../endplaetze';
import { mitGewonnenenSaetzen } from '../turnier';
import type { EndplatzPartie, VorlaeufigeEndplaetze } from '../endplaetze';
import type { TurnierEinstellungen } from './Turniere';

// Ergebnis des ganzen Liga-Spieltags: Gesamtstand und je Begegnung eine Zeile,
// alles aus Sicht der Heimmannschaft der 1. Begegnung
function SpieltagBlock({ gesamt }: { gesamt: SpieltagGesamt }) {
  const zustand = (s: string) => (s === 'beendet' ? ' ✓' : s === 'laeuft' ? ' · läuft' : '');
  return (
    <div className="zuschauenblock">
      <h3>{gesamt.fertig ? 'Ergebnis des Spieltags' : 'Spieltag · Zwischenstand'}</h3>
      <div className="zuschauenliga">
        <span>{gesamt.links}</span>
        <strong>
          {gesamt.partiepunkte[0]} : {gesamt.partiepunkte[1]}
        </strong>
        <span>{gesamt.rechts}</span>
      </div>
      <p className="hinweis zuschauenmitte">
        Partiepunkte · Matchpunkte {gesamt.matchpunkte[0]} : {gesamt.matchpunkte[1]}
      </p>
      <table className="spieltagteile">
        <tbody>
          {gesamt.teile.map((t) => (
            <tr key={t.id}>
              <td>
                {t.titel}
                {zustand(t.status)}
              </td>
              <td className="teilstand">
                {t.partiepunkte[0]} : {t.partiepunkte[1]}
              </td>
              <td className="teilmp hinweis">{t.matchpunkte ? `${t.matchpunkte[0]} : ${t.matchpunkte[1]}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Teamvergleich: Teamstand und die freigegebenen Bloecke mit Ergebnissen
function TeamBlock({ s }: { s: TeamstandAnzeige }) {
  return (
    <div className="zuschauenblock">
      <div className="zuschauenliga">
        <span className="teammarke team-A">{s.teams.A}</span>
        <strong>
          {s.a} : {s.b}
        </strong>
        <span className="teammarke team-B">{s.teams.B}</span>
      </div>
      <p className="hinweis zuschauenmitte">
        {s.sieger
          ? `${s.teams[s.sieger]} gewinnt ${Math.max(s.a, s.b)} : ${Math.min(s.a, s.b)}`
          : `Sieg bei ${s.ziel} Punkten`}
      </p>
      <table className="tabelle">
        <tbody>
          {s.bloecke.flatMap((b) =>
            b.matches.map((m, j) => (
              <tr key={m.id} className={j === 0 ? 'blockanfang' : ''}>
                <td>{j === 0 ? `Block ${b.nr} · ${ART_NAME[b.art]}` : ''}</td>
                <td>
                  {m.links} – {m.rechts}
                </td>
                <td className="rechts">
                  {m.status === 'abgebrochen'
                    ? 'entfallen'
                    : m.status === 'beendet' && m.stand
                      ? m.stand
                      : m.tisch
                        ? `● Tisch ${m.tisch}`
                        : m.status === 'laeuft'
                          ? '● läuft'
                          : ''}
                  {m.sieger && <span className={`teammarke team-${m.sieger}`}> ✓</span>}
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

// Die beiden Reiter "Tische" und "Turnier" der Zuschauerseite. Genutzt von
// der Mitgliederseite (Zuschauen.tsx) und vom oeffentlichen Live-Link
// (LiveOeffentlich.tsx); die Daten laedt jede Seite selbst.

export type Stand = { zustand: unknown; aktualisiert: string };

// Endtabelle aus Platzierungsduellen (Zwei Gruppen) bzw. KO-Runde und
// Platzierungsspielen, gerechnet wie die TV-Anzeige "Endplaetze"
function EndtabelleBlock({
  e,
  beendet,
  laufend,
  name
}: {
  e: VorlaeufigeEndplaetze;
  beendet: boolean;
  laufend: Set<string>; // Partien, die gerade am Tisch gespielt werden
  name: (id: string) => string;
}) {
  return (
    <div className="zuschauenblock">
      <h3>{beendet ? 'Endtabelle' : 'Endtabelle (vorläufig)'}</h3>
      {!beendet && (
        <p className="hinweis">
          {e.art === 'duelle' ? 'Platzierungsduelle' : 'KO-Runde'}: {e.beendet} von {e.gesamt} beendet
        </p>
      )}
      <table className="tabelle">
        <thead>
          <tr>
            <th title="Platz in der Endtabelle; offene Spiele entscheiden zwei oder mehr Plätze">Platz</th>
            <th>Name</th>
            <th className="rechts" title={e.art === 'duelle' ? 'Ergebnis des Platzierungsduells' : 'Wie der Platz zustande kam'}>
              {e.art === 'duelle' ? 'Duell' : 'Wie'}
            </th>
          </tr>
        </thead>
        <tbody>
          {e.zeilen.map((z) => (
            <tr key={`${z.von}-${z.bis}`}>
              <td>{z.von === z.bis ? `${z.von}.` : `${z.von}.–${z.bis}.`}</td>
              <td>{z.personen.length ? z.personen.map(name).join(' – ') : <span className="hinweis">noch offen</span>}</td>
              <td className={z.offen ? 'rechts hinweis' : 'rechts'}>
                {z.offen
                  ? z.partieId && laufend.has(z.partieId)
                    ? `läuft${z.tisch ? ` · Tisch ${z.tisch}` : ''}`
                    : z.info || 'offen'
                  : z.info}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const uhrzeit = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const DISZIPLIN_TEXT: Record<string, string> = { '8-ball': '8-Ball', '9-ball': '9-Ball', '10-ball': '10-Ball' };

export function TischeTeil({
  tische,
  staende,
  turniere,
  protokollLink = true
}: {
  tische: Tisch[];
  staende: Record<string, Stand>;
  turniere: Turnier[];
  protokollLink?: boolean; // "Protokoll live" bei 14.1 (braucht eine Anmeldung)
}) {
  const aktiv = liveAktiv(turniere);
  // Disziplin eines laufenden Turniers; Liga-Partien bringen ihre eigene mit
  const t = turniere.find((x) => x.status === 'laeuft' && x.modus !== 'liga');
  const turnierDisziplin = t ? DISZIPLIN_TEXT[t.disziplin] ?? null : null;
  return (
    <section>
      {tische.length === 0 && <p className="hinweis">Es ist noch kein Tisch angelegt.</p>}
      {!aktiv && <p className="hinweis">{KEIN_LIVE_TEXT}</p>}
      <div className="zuschauentische">
        {aktiv &&
          tische.map((tisch) => (
            <Tischkachel
              key={tisch.id}
              tisch={tisch}
              k={kachel(staende[tisch.id]?.zustand ?? null, staende[tisch.id]?.aktualisiert ?? null)}
              neuLaden={null}
              laedtNeu={false}
              tabletAus={false}
              tischform
              protokollLink={protokollLink}
              turnierLaeuft={turniere.some((x) => x.status === 'laeuft')}
              turnierDisziplin={turnierDisziplin}
            />
          ))}
      </div>
    </section>
  );
}

export function TurnierTeil({
  anzeige,
  partien,
  teilnehmer,
  tische,
  heutige,
  vereinName,
  name
}: {
  anzeige: Anzeige | null;
  partien: Partie[]; // der gezeigten Begegnungen bzw. des Turniers
  teilnehmer: TurnierTeilnehmer[];
  tische: Tisch[];
  heutige: Partie[]; // Quelle fuer "Heute beendet" (nur Paarung und Ergebnis)
  vereinName: string;
  name: (id: string) => string;
}) {
  const heute = ortsTag(new Date().toISOString());
  const lage = spiellage(partien, heute);
  const heuteLage = spiellage(heutige, heute);
  const ergebnis = (p: Partie) => `${p.ergebnis_a ?? 0}:${p.ergebnis_b ?? 0}`;
  const tischNummer = (id: string | null) => tische.find((t) => t.id === id)?.nummer;
  // Wie "Nächste Spiele" am Fernseher: gleiche Auswahl und Reihenfolge
  const naechste = anzeige
    ? naechsteLage(anzeige, partien, teilnehmer, name, (id) => (tischNummer(id) !== undefined ? String(tischNummer(id)) : null))
    : null;
  // Teamvergleich: Teamstand statt Gruppentabellen, Team-Match mit Teamnamen
  const tvTeam =
    anzeige?.turnier.modus === 'teamvergleich'
      ? ((anzeige.turnier.einstellungen ?? {}) as { teamvergleich?: TeamvergleichEinstellungen }).teamvergleich ?? null
      : null;
  const teamstand = tvTeam
    ? teamstandAnzeige(
        partien.map((p) => ({ ...p, partner_a: p.partner_a ?? null, partner_b: p.partner_b ?? null })),
        tvTeam,
        name,
        (id) => (tischNummer(id) !== undefined ? String(tischNummer(id)) : null)
      )
    : null;
  // "A – B", im Doppel "A / B – C / D", ohne Vereinszusatz wie am Tablet
  const paarung = (p: Partie) => paarungText(p, name, teamstand?.teams);
  const gesamt = anzeige?.turnier.modus === 'liga' ? spieltagGesamt(anzeige.begegnungen, partien, vereinName) : null;
  // Zwei Gruppen / Gruppen mit KO: erst wenn die Duelle bzw. die KO-Runde angesetzt sind
  const endplaetze = anzeige
    ? vorlaeufigeEndplaetze(
        anzeige.turnier.modus,
        (anzeige.turnier.einstellungen ?? {}) as TurnierEinstellungen,
        teilnehmer.filter((t) => t.turnier_id === anzeige.turnier.id),
        partien.filter((p) => p.turnier_id === anzeige.turnier.id) as unknown as EndplatzPartie[],
        (id) => (tischNummer(id) !== undefined ? String(tischNummer(id)) : null),
        mitGewonnenenSaetzen(anzeige.turnier.datum)
      )
    : null;

  return (
    <section>
      {!anzeige ? (
        <p className="hinweis">Gerade läuft kein Turnier.</p>
      ) : (
        <>
          <h2>{anzeige.begegnungen[0].name}</h2>
          {endplaetze && <EndtabelleBlock e={endplaetze} beendet={anzeige.turnier.status === 'beendet'} laufend={new Set(lage.laufend.map((p) => p.id))} name={name} />}
          {teamstand ? (
            <TeamBlock s={teamstand} />
          ) : anzeige.turnier.modus === 'liga' && gesamt ? (
            <SpieltagBlock gesamt={gesamt} />
          ) : anzeige.turnier.modus === 'liga'
            ? anzeige.begegnungen.map((b, i) => {
                const s = ligaStand(b, partien, vereinName);
                return (
                  <div key={b.id} className="zuschauenblock">
                    <h3>{i + 1}. Begegnung{istDoppelBegegnung(b) ? ' · Doppel' : ''}{b.status === 'beendet' ? ' ✓' : b.status === 'laeuft' ? ' · läuft' : ''}</h3>
                    <div className="zuschauenliga">
                      <span>{s.heim}</span>
                      <strong>
                        {s.partiepunkte[0]} : {s.partiepunkte[1]}
                      </strong>
                      <span>{s.gast}</span>
                    </div>
                    <p className="hinweis">
                      Partiepunkte
                      {s.matchpunkte ? ` · Matchpunkte ${s.matchpunkte[0]} : ${s.matchpunkte[1]}` : ''}
                    </p>
                  </div>
                );
              })
            : tabellen(anzeige.turnier, teilnehmer, partien).map((tab) => (
                <div key={tab.gruppe ?? 'alle'} className="zuschauenblock">
                  {tab.gruppe && <h3>Gruppe {tab.gruppe}</h3>}
                  <table className="tabelle">
                    <thead>
                      <tr>
                        <th></th>
                        <th>Name</th>
                        <th className="rechts" title="Spiele">Sp</th>
                        <th className="rechts" title="Siege">S</th>
                        <th className="rechts" title="Satzdifferenz">Diff</th>
                      </tr>
                    </thead>
                    <tbody>
                      {tab.zeilen.map((z, i) => (
                        <tr key={z.personId}>
                          <td>{i + 1}</td>
                          <td>{name(z.personId)}</td>
                          <td className="rechts">{z.spiele}</td>
                          <td className="rechts">{z.siege}</td>
                          <td className="rechts">{z.diff > 0 ? `+${z.diff}` : z.diff}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ))}
          {partien.some((p) => p.phase === 'ko' || p.phase === 'dko') && (
            <div className="zuschauenblock">
              <h3>{partien.some((p) => p.phase === 'dko') ? 'Doppel-KO' : 'KO-Runde'}</h3>
              {partien
                .filter((p) => p.phase === 'ko' || p.phase === 'dko')
                .sort((a, b) => (a.runde ?? 0) - (b.runde ?? 0) || (a.paarung ?? 0) - (b.paarung ?? 0))
                .map((p) => (
                  <div key={p.id} className="zuschauenspiel">
                    <span className="hinweis">{rundeText(p)}</span>
                    <span>{paarung(p)}</span>
                    <span>{p.status === 'beendet' ? `${ergebnis(p)} ✓` : p.status === 'laeuft' ? 'läuft' : ''}</span>
                  </div>
                ))}
            </div>
          )}
          {lage.laufend.length > 0 && (
            <div className="zuschauenblock">
              <h3>Läuft gerade</h3>
              {lage.laufend.map((p) => (
                <div key={p.id} className="zuschauenspiel">
                  <span>{paarung(p)}</span>
                  <span>{tischNummer(p.tisch_id) !== undefined ? `Tisch ${tischNummer(p.tisch_id)}` : ''}</span>
                </div>
              ))}
            </div>
          )}
          {naechste && (naechste.stichkaempfe.length > 0 || naechste.spiele.length > 0) && (
            <div className="zuschauenblock">
              <h3>Als Nächstes</h3>
              {naechste.stichkaempfe.map((s, i) => (
                <div key={`stich${i}`} className="zuschauenspiel">
                  <span>
                    <span className="hinweis">Stichkampf · {s.group ? `${s.group} · ` : ''}{s.plaetze}</span>
                    <br />
                    {s.names.join(s.names.length === 2 ? ' – ' : ' · ')}
                  </span>
                </div>
              ))}
              {naechste.spiele.map(({ id, eintrag: e, belegt }) => {
                const marke = [e.begegnung, e.group].filter(Boolean).join(' · ');
                return (
                  <div key={id} className="zuschauenspiel">
                    <span>
                      {marke && (
                        <>
                          <span className="hinweis">{marke}</span>
                          <br />
                        </>
                      )}
                      {e.player1} – {e.player2}
                    </span>
                    <span className="hinweis rechts">
                      {belegt.length === 0
                        ? 'bereit'
                        : belegt.map((b) => `${b.name} spielt ${b.tisch ? `an Tisch ${b.tisch}` : 'an einem anderen Tisch'}`).join(', ')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
      <div className="zuschauenblock">
        <h3>Heute beendet</h3>
        {heuteLage.heute.length === 0 && <p className="hinweis">Heute ist noch keine Partie zu Ende gegangen.</p>}
        {heuteLage.heute.map((p) => (
          <div key={p.id} className="zuschauenspiel">
            <span className="hinweis">{p.beendet ? uhrzeit(p.beendet) : ''}</span>
            <span>{paarung(p)}</span>
            <strong>{ergebnis(p)}</strong>
          </div>
        ))}
      </div>
    </section>
  );
}
