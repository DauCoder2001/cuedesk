import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';
import { OHNE_TISCH_TEXT } from '../live';
import { trainingAn } from '../vereinseinstellungen';
import type { Geraet as GeraetZeile, Tisch, Verein } from '../datenbank.types';

const TV_VORLAUF = 5; // Sekunden bis zur TV-Ansicht

// Ansicht auf dem Tablet. Das Geraet meldet sich anonym an, zeigt einen
// Kopplungscode und wechselt von selbst auf die Tischansicht, sobald es
// der Vereins-Administrator gekoppelt hat.

export default function Geraet() {
  const [bereit, setBereit] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  const [geraet, setGeraet] = useState<GeraetZeile | null>(null);
  const [verein, setVerein] = useState<Verein | null>(null);
  const [tische, setTische] = useState<Tisch[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const laeuft = useRef(false);
  // E-Mail, wenn im Browser ein Benutzerkonto angemeldet ist (dann keine Kopplung)
  const [mitKonto, setMitKonto] = useState<string | null>(null);

  const standPruefen = useCallback(async () => {
    const { data: konto } = await supabase.auth.getUser();
    if (!konto?.user) return;

    const { data: zeile } = await supabase
      .from('geraete')
      .select('*')
      .eq('auth_id', konto.user.id)
      .maybeSingle();

    setGeraet(zeile ?? null);

    if (zeile) {
      const [vereinAntwort, tischAntwort] = await Promise.all([
        supabase.from('vereine').select('*').eq('id', zeile.verein_id).maybeSingle(),
        supabase.from('tische').select('*').eq('verein_id', zeile.verein_id).eq('aktiv', true).order('nummer')
      ]);
      setVerein(vereinAntwort.data ?? null);
      setTische(tischAntwort.data ?? []);
      await supabase.rpc('geraet_meldet_sich');
      setCode(null);
    } else if (!code) {
      const { data: neuerCode, error } = await supabase.rpc('kopplung_anfordern');
      if (error) setFehler(error.message);
      else setCode(neuerCode as string);
    }
  }, [code]);

  useEffect(() => {
    if (laeuft.current) return;
    laeuft.current = true;

    (async () => {
      const { data } = await supabase.auth.getSession();
      // Mit einem Benutzerkonto angemeldet: nicht koppeln, sonst wuerde das
      // eigene Konto zum Geraet (und saehe als Leitung mehr als ein Tablet).
      if (data.session && !data.session.user.is_anonymous) {
        setMitKonto(data.session.user.email ?? 'ein Benutzerkonto');
        setBereit(true);
        return;
      }
      if (!data.session) {
        const { error } = await supabase.auth.signInAnonymously();
        if (error) {
          setFehler(
            'Anmeldung des Geräts nicht möglich. Anonyme Anmeldungen müssen eingeschaltet sein.'
          );
          setBereit(true);
          return;
        }
      }
      await standPruefen();
      setBereit(true);
    })();
  }, [standPruefen]);

  // Gekoppelt meldet sich das Geraet jede Minute, ungekoppelt schaut es alle
  // zehn Sekunden nach der Kopplung. Im Hintergrund ruht die Abfrage, damit
  // ein vergessener Reiter nicht dauernd Anfragen stellt.
  useEffect(() => {
    if (mitKonto) return;
    const uhr = window.setInterval(
      () => {
        if (document.visibilityState === 'visible') void standPruefen();
      },
      geraet ? 60000 : 10000
    );
    return () => window.clearInterval(uhr);
  }, [standPruefen, geraet, mitKonto]);

  async function neuerCode() {
    setCode(null);
    const { data, error } = await supabase.rpc('kopplung_anfordern');
    if (error) setFehler(error.message);
    else setCode(data as string);
  }

  // Aus Versehen auf der Geraeteseite gelandet: Die anonyme Anmeldung muss weg,
  // sonst zeigt App.tsx hier auch ohne ?geraet immer wieder die Geraeteseite.
  async function zurAnmeldung() {
    setFehler(null);
    const { error } = await supabase.auth.signOut();
    if (error) {
      setFehler('Zurück zur Anmeldung hat nicht geklappt. Bitte die Internetverbindung prüfen und noch einmal versuchen.');
      return;
    }
    window.location.replace(import.meta.env.BASE_URL);
  }

  // Ohne Tisch ist das Geraet ein Fernseher: nach kurzem Vorlauf von selbst
  // in die TV-Ansicht, damit nach Neustart oder Stromausfall niemand klicken
  // muss. "Hier bleiben" haelt an, etwa um einen Tisch zu waehlen.
  const fernseher = Boolean(geraet) && !tische.some((t) => t.id === geraet?.tisch_id);
  const [sekunden, setSekunden] = useState<number | null>(null);
  useEffect(() => {
    if (!bereit || !fernseher) {
      setSekunden(null);
      return;
    }
    setSekunden(TV_VORLAUF);
    const uhr = window.setInterval(() => setSekunden((s) => (s === null ? null : s - 1)), 1000);
    return () => window.clearInterval(uhr);
  }, [bereit, fernseher]);
  useEffect(() => {
    if (sekunden === 0) window.location.replace(`${import.meta.env.BASE_URL}scoreboards/tv.html`);
  }, [sekunden]);

  async function tischWechseln(tischId: string) {
    const { error } = await supabase.rpc('geraet_tisch_setzen', { p_tisch: tischId || null });
    if (error) {
      setFehler(error.message);
      return;
    }
    await standPruefen();
  }

  if (!bereit) return <div className="geraet"><p className="hinweis">Lädt.</p></div>;

  if (mitKonto) {
    return (
      <div className="geraet">
        <div className="geraetkarte">
          <div className="gross">Nicht als Gerät koppeln</div>
          <p className="hinweis">
            In diesem Browser ist {mitKonto} angemeldet. Ein Tablet oder Fernseher braucht eine eigene, anonyme
            Anmeldung, sonst würde dein Konto zum Gerät.
          </p>
          <p className="hinweis">
            Öffne CueDesk direkt auf dem Tablet bzw. Fernsehgerät oder in einem privaten Browser-Fenster und tippe auf der
            Anmeldeseite unten auf „Tablet oder Fernseher koppeln“.
          </p>
          <div className="spielwahl">
            <a className="spielknopf" href={import.meta.env.BASE_URL}>
              Zurück zu CueDesk
            </a>
            <button
              type="button"
              title="Meldet dein Konto in diesem Browser ab; danach zeigt die Seite einen Kopplungscode für dieses Gerät."
              onClick={() => {
                void (async () => {
                  await supabase.auth.signOut();
                  window.location.reload();
                })();
              }}
            >
              Abmelden und dieses Gerät koppeln
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tisch = tische.find((eintrag) => eintrag.id === geraet?.tisch_id) ?? null;

  return (
    <div className="geraet">
      <div className="geraetkarte">
        {geraet ? (
          <>
            <div className="klein">{verein?.name ?? 'CueDesk'}</div>
            <div className="gross">{tisch ? `Tisch ${tisch.nummer}` : 'Fernseher'}</div>
            <div className="klein">
              {tisch?.bezeichnung ? `${tisch.bezeichnung} · ` : ''}
              {geraet.name}
            </div>
            <label className="feld mittig">
              <span>Tisch wechseln</span>
              <select value={geraet.tisch_id ?? ''} onChange={(e) => void tischWechseln(e.target.value)}>
                <option value="">{OHNE_TISCH_TEXT}</option>
                {tische.map((eintrag) => (
                  <option key={eintrag.id} value={eintrag.id}>
                    Tisch {eintrag.nummer}
                    {eintrag.bezeichnung ? ` — ${eintrag.bezeichnung}` : ''}
                  </option>
                ))}
              </select>
            </label>
            {tisch ? (
              <div className="spielwahl">
                <a
                  className="spielknopf pool"
                  href={`${import.meta.env.BASE_URL}scoreboards/Pool_Scoreboard.html?table=${tisch.nummer}`}
                >
                  8/9/10-Ball
                </a>
                <a
                  className="spielknopf vierzehn"
                  href={`${import.meta.env.BASE_URL}scoreboards/14.1_Scoreboard.html?table=${tisch.nummer}`}
                >
                  14.1 endlos
                </a>
                {trainingAn(verein) && (
                  <a
                    className="spielknopf training"
                    title="Trainingsspiele, zum Beispiel Bowlliard. Vereinsspieler melden sich mit ihrer Trainings-PIN an, Gäste spielen ohne Speichern."
                    href={`${import.meta.env.BASE_URL}scoreboards/Training.html?table=${tisch.nummer}`}
                  >
                    Training
                  </a>
                )}
              </div>
            ) : (
              <>
                <p className="hinweis">
                  Dieses Gerät zeigt die TV-Ansicht
                  {sekunden !== null && sekunden > 0 ? ` – sie startet in ${sekunden} s` : ''}. Zum Spielen oben einen Tisch
                  wählen.
                </p>
                <div className="spielwahl">
                  <a className="spielknopf tv" href={`${import.meta.env.BASE_URL}scoreboards/tv.html`}>
                    TV-Ansicht
                  </a>
                  {sekunden !== null && sekunden > 0 && (
                    <button type="button" title="Die TV-Ansicht nicht von selbst öffnen" onClick={() => setSekunden(null)}>
                      Hier bleiben
                    </button>
                  )}
                </div>
              </>
            )}
          </>
        ) : (
          <>
            <div className="klein">Dieses Gerät ist noch keinem Tisch zugeordnet.</div>
            <div className="klein abstand">Code für die Kopplung</div>
            <div className="code">{code ?? '······'}</div>
            <div className="klein">gültig 15 Minuten</div>
            <p className="hinweis">
              Den Code trägt ein Turnierleiter oder der Vereins-Administrator unter „Tische und Geräte“ ein.
            </p>
            <button type="button" title="Einen neuen Kopplungscode holen, falls der alte abgelaufen ist" onClick={() => void neuerCode()}>
              Neuen Code anzeigen
            </button>
            <button
              type="button"
              title="Dieses Gerät doch nicht koppeln, sondern mit dem eigenen Konto anmelden"
              onClick={() => void zurAnmeldung()}
            >
              Zurück zur Anmeldung
            </button>
          </>
        )}
        {fehler && <p className="fehler">{fehler}</p>}
      </div>
    </div>
  );
}
