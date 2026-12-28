import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { useSitzung } from '../sitzung';
import { useRueckfrage } from '../rueckfrage';
import { Pflichthinweis, usePflicht } from '../pflicht';
import {
  GERAETENAME_HOECHSTENS,
  codePruefen,
  eintragName,
  geraetenameFehler,
  nurCodeZiffern,
  schluesselLesbar,
  zweifaktorFehler
} from '../zweifaktor';
import type { ZweifaktorGeraet } from '../zweifaktor';

// Zwei-Faktor-Anmeldung der Super-Admins: Einrichten und Code-Abfrage vor der
// Konsole, Geraeteliste unter "Mein Konto". Vorhandene Geraete aendern und
// weitere hinzufuegen verlangt Supabase selbst eine bestaetigte Sitzung.

export type ZweifaktorStand = { geraete: ZweifaktorGeraet[]; bestaetigt: boolean };

export function useZweifaktor() {
  const [stand, setStand] = useState<ZweifaktorStand | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = useCallback(async () => {
    const [liste, stufe] = await Promise.all([
      supabase.auth.mfa.listFactors(),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    ]);
    const problem = liste.error ?? stufe.error;
    if (problem || !liste.data) return setFehler(problem?.message ?? 'Unbekannter Fehler');
    setFehler(null);
    setStand({
      geraete: liste.data.totp.map((f) => ({ id: f.id, name: f.friendly_name || 'Ohne Namen', seit: f.created_at })),
      bestaetigt: stufe.data?.currentLevel === 'aal2'
    });
  }, []);
  useEffect(() => {
    void laden();
  }, [laden]);
  return { stand, fehler, laden };
}

function CodeFeld({ code, setCode, absenden }: { code: string; setCode: (wert: string) => void; absenden: () => void }) {
  const feld = useRef<HTMLInputElement>(null);
  useEffect(() => feld.current?.focus(), []);
  return (
    <label className="feld">
      <span>Code aus der App</span>
      <input
        ref={feld}
        required
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        placeholder="6 Ziffern"
        title="Der sechsstellige Code, den deine Authenticator-App gerade für CueDesk zeigt"
        onChange={(e) => setCode(nurCodeZiffern(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') absenden();
        }}
      />
    </label>
  );
}

// Code einmal je Anmeldung bestaetigen
export function CodeAbfrage({ geraete, fertig }: { geraete: ZweifaktorGeraet[]; fertig: () => Promise<void> }) {
  const [code, setCode] = useState('');
  const [arbeitet, setArbeitet] = useState(false);
  const pflicht = usePflicht<HTMLDivElement>();

  async function bestaetigen() {
    if (arbeitet || !pflicht.pruefen()) return;
    if (code.length !== 6) return pflicht.melden('Der Code hat 6 Ziffern.');
    setArbeitet(true);
    const problem = await codePruefen(geraete, async (factorId) => (await supabase.auth.mfa.challengeAndVerify({ factorId, code })).error);
    if (!problem) await fertig();
    setArbeitet(false);
    if (problem) {
      setCode('');
      pflicht.melden(problem);
    }
  }

  return (
    <div ref={pflicht.bereich}>
      <div className="felder">
        <CodeFeld code={code} setCode={setCode} absenden={() => void bestaetigen()} />
      </div>
      <div className="knopfpaar">
        <button type="button" className={code.length === 6 ? 'faellig' : undefined} title="Den Code prüfen" onClick={() => void bestaetigen()} disabled={arbeitet}>
          {arbeitet ? 'Wird geprüft …' : 'Bestätigen'}
        </button>
        <Pflichthinweis hinweis={pflicht.hinweis} />
      </div>
      <p className="hinweis">
        Eingerichtet: {geraete.map((g) => g.name).join(', ')}. Der Code gilt auf diesem Gerät, bis du dich abmeldest. Andere
        Geräte, auf denen du ohne Code angemeldet bist, meldet CueDesk dabei ab.
      </p>
    </div>
  );
}

// Ein Geraet einrichten: Name, dann QR-Code scannen und den ersten Code eingeben
export function GeraetEinrichten({
  geraete,
  vorschlag,
  fertig,
  abbrechen,
  abbrechenText = 'Abbrechen'
}: {
  geraete: ZweifaktorGeraet[];
  vorschlag: string;
  fertig: () => Promise<void>;
  abbrechen?: () => void;
  abbrechenText?: string;
}) {
  const [name, setName] = useState(vorschlag);
  const [neu, setNeu] = useState<{ id: string; qr: string; schluessel: string } | null>(null);
  const [code, setCode] = useState('');
  const [kopiert, setKopiert] = useState(false);
  const [arbeitet, setArbeitet] = useState(false);
  const pflicht = usePflicht<HTMLDivElement>();
  const eintrag = eintragName(name, import.meta.env.VITE_TESTFASSUNG === '1');

  async function beginnen() {
    if (arbeitet || !pflicht.pruefen()) return;
    const problem = geraetenameFehler(name, geraete);
    if (problem) return pflicht.melden(problem);
    setArbeitet(true);
    // Reste eines abgebrochenen Versuchs wuerden den Namen belegen
    const { data: liste } = await supabase.auth.mfa.listFactors();
    for (const rest of (liste?.all ?? []).filter((f) => f.status !== 'verified')) {
      await supabase.auth.mfa.unenroll({ factorId: rest.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: name.trim(),
      issuer: eintrag
    });
    setArbeitet(false);
    if (error) return pflicht.melden(zweifaktorFehler(error));
    pflicht.zuruecksetzen();
    setCode('');
    setKopiert(false);
    setNeu({ id: data.id, qr: data.totp.qr_code, schluessel: data.totp.secret });
  }

  async function einrichten() {
    if (!neu || arbeitet || !pflicht.pruefen()) return;
    if (code.length !== 6) return pflicht.melden('Der Code hat 6 Ziffern.');
    setArbeitet(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: neu.id, code });
    if (!error) await fertig();
    setArbeitet(false);
    if (error) {
      setCode('');
      pflicht.melden(zweifaktorFehler(error));
    }
  }

  async function zurueck() {
    if (neu) {
      await supabase.auth.mfa.unenroll({ factorId: neu.id });
      setNeu(null);
      pflicht.zuruecksetzen();
    }
    abbrechen?.();
  }

  async function kopieren() {
    if (!neu) return;
    try {
      await navigator.clipboard.writeText(neu.schluessel);
      setKopiert(true);
    } catch {
      pflicht.melden('Kopieren ging nicht. Bitte den Schlüssel abtippen.');
    }
  }

  return (
    <div ref={pflicht.bereich}>
      {!neu ? (
        <div className="felder">
          <label className="feld">
            <span>Name des Geräts</span>
            <input
              required
              value={name}
              maxLength={GERAETENAME_HOECHSTENS}
              placeholder="z. B. Handy oder iPad"
              title="Damit du später weißt, welches Gerät gemeint ist"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void beginnen();
              }}
            />
          </label>
        </div>
      ) : (
        <>
          <p className="hinweis">
            Scanne den Code mit der Authenticator-App auf „{name.trim()}“. Bist du gerade auf diesem Gerät, kopiere
            stattdessen den Schlüssel und füge ihn in der App ein. Er erscheint nur jetzt; zeig ihn niemandem. In
            der App heißt der Eintrag „{eintrag}“.
          </p>
          <img className="zweifaktor-qr" src={neu.qr} alt="QR-Code für die Authenticator-App" />
          <p className="hinweis">
            Schlüssel: <code>{schluesselLesbar(neu.schluessel)}</code>{' '}
            <button type="button" className="klein" title="Den Schlüssel in die Zwischenablage kopieren" onClick={() => void kopieren()}>
              {kopiert ? 'Kopiert' : 'Kopieren'}
            </button>
          </p>
          <div className="felder">
            <CodeFeld code={code} setCode={setCode} absenden={() => void einrichten()} />
          </div>
        </>
      )}
      <div className="knopfpaar">
        {!neu ? (
          <button type="button" className={name.trim() ? 'faellig' : undefined} title="Zeigt den QR-Code für die Authenticator-App" onClick={() => void beginnen()} disabled={arbeitet}>
            {arbeitet ? 'Lädt …' : 'QR-Code anzeigen'}
          </button>
        ) : (
          <button type="button" className={code.length === 6 ? 'faellig' : undefined} title="Den Code prüfen und das Gerät einrichten" onClick={() => void einrichten()} disabled={arbeitet}>
            {arbeitet ? 'Wird geprüft …' : 'Einrichten'}
          </button>
        )}
        {(neu || abbrechen) && (
          <button type="button" title="Ohne Einrichten schließen" onClick={() => void zurueck()} disabled={arbeitet}>
            {abbrechen ? abbrechenText : 'Abbrechen'}
          </button>
        )}
        <Pflichthinweis hinweis={pflicht.hinweis} />
      </div>
    </div>
  );
}

// Abschnitt unter "Mein Konto": Geraete ansehen, hinzufuegen, entfernen
export function ZweifaktorGeraete({ stand, laden }: { stand: ZweifaktorStand; laden: () => Promise<void> }) {
  const { istSuperAdmin } = useSitzung();
  const [neu, setNeu] = useState(false);
  const [arbeitet, setArbeitet] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [rueckfrage, fragen] = useRueckfrage();
  const { geraete, bestaetigt } = stand;

  async function entfernen(geraet: ZweifaktorGeraet) {
    if (!(await fragen(`„${geraet.name}“ entfernen? Codes von diesem Gerät gelten dann nicht mehr.`, 'Entfernen'))) return;
    setArbeitet(true);
    setMeldung(null);
    const { error } = await supabase.auth.mfa.unenroll({ factorId: geraet.id });
    // Wurde die Sitzung mit diesem Geraet bestaetigt, verliert sie die Stufe
    if (!error) await supabase.auth.refreshSession();
    await laden();
    setArbeitet(false);
    setFehler(error ? zweifaktorFehler(error) : null);
    if (!error) setMeldung(`„${geraet.name}“ ist entfernt.`);
  }

  return (
    <section className="block">
      <h2>Zwei-Faktor-Anmeldung</h2>
      <p className="hinweis">
        Die Konsole öffnet sich nur mit einem Code aus deiner Authenticator-App. Richte am besten zwei Geräte ein, dann
        kommst du auch hinein, wenn eines verloren geht.
      </p>
      {geraete.length > 0 && !bestaetigt ? (
        <>
          <p className="hinweis">Bestätige zuerst mit einem Code, dass du es bist. Das gilt auch, bevor du Passwort oder E-Mail-Adresse änderst.</p>
          <CodeAbfrage geraete={geraete} fertig={laden} />
        </>
      ) : (
        <>
          {geraete.length === 0 && !neu && <p className="hinweis">Noch kein Gerät eingerichtet.</p>}
          <ul className="schlicht">
            {geraete.map((g) => (
              <li key={g.id} className="zeile">
                <span>
                  {g.name} (seit {new Date(g.seit).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })})
                </span>
                <button
                  type="button"
                  className="klein entfernknopf"
                  title={
                    istSuperAdmin && geraete.length === 1
                      ? 'Das letzte Gerät bleibt, solange du Super-Admin bist. Richte zuerst ein anderes ein.'
                      : 'Codes von diesem Gerät gelten danach nicht mehr'
                  }
                  onClick={() => void entfernen(g)}
                  disabled={arbeitet || (istSuperAdmin && geraete.length === 1)}
                >
                  Entfernen
                </button>
              </li>
            ))}
          </ul>
          {neu ? (
            <GeraetEinrichten
              geraete={geraete}
              vorschlag=""
              fertig={async () => {
                await laden();
                setNeu(false);
                setMeldung('Das Gerät ist eingerichtet.');
              }}
              abbrechen={() => setNeu(false)}
            />
          ) : (
            <div className="knopfpaar">
              <button
                type="button"
                title="Ein weiteres Gerät mit Authenticator-App einrichten"
                onClick={() => {
                  setMeldung(null);
                  setFehler(null);
                  setNeu(true);
                }}
              >
                Gerät hinzufügen…
              </button>
            </div>
          )}
        </>
      )}
      {fehler && <p className="fehler">{fehler}</p>}
      {meldung && <p className="meldung">{meldung}</p>}
      {rueckfrage}
    </section>
  );
}
