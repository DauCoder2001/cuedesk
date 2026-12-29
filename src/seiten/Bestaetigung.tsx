import { useState } from 'react';
import type { FormEvent } from 'react';
import { supabase } from '../supabase';
import { useSitzung } from '../sitzung';
import { BESTAETIGUNG_TEXTE, bestaetigungsFehlerText, linkVerbraucht, verbrauchtText } from '../bestaetigung';
import type { Bestaetigung as Angaben } from '../bestaetigung';

// Seite hinter den Links aus den Mails: Erst der Knopf loest den Einmalcode ein.
export default function Bestaetigung({ angaben, fertig }: { angaben: Angaben; fertig: () => void }) {
  const { sitzung } = useSitzung();
  const [zustand, setZustand] = useState<'ruhe' | 'prueft' | 'verbraucht' | 'bestaetigt'>('ruhe');
  const [fehler, setFehler] = useState<string | null>(null);
  const texte = BESTAETIGUNG_TEXTE[angaben.art];
  const angemeldetAls = sitzung?.user.email ?? null;

  async function einloesen(ereignis: FormEvent) {
    ereignis.preventDefault();
    if (zustand === 'prueft') return;
    setFehler(null);
    setZustand('prueft');
    const { error } = await supabase.auth.verifyOtp({ token_hash: angaben.code, type: angaben.art });
    if (error) {
      if (linkVerbraucht(error)) return setZustand('verbraucht');
      setZustand('ruhe');
      return setFehler(bestaetigungsFehlerText(error.message));
    }
    // Beim Adresswechsel ist nach der ersten der beiden Mails noch niemand angemeldet
    if (angaben.art === 'email_change') return setZustand('bestaetigt');
    fertig();
  }

  const weiter = (
    <button type="button" className="faellig" title={sitzung ? 'CueDesk öffnen' : 'Zur Anmeldeseite'} onClick={fertig}>
      {sitzung ? 'Weiter zu CueDesk' : 'Zur Anmeldung'}
    </button>
  );

  return (
    <div className="mitte">
      <div className="anmeldespalte">
        <div className="karte">
          {zustand === 'verbraucht' ? (
            <>
              <h1>Link gilt nicht mehr</h1>
              <p>{verbrauchtText(angaben.art, angemeldetAls)}</p>
              {weiter}
            </>
          ) : zustand === 'bestaetigt' ? (
            <>
              <h1>Bestätigt</h1>
              <p>Die neue Adresse gilt, sobald du den Wechsel aus beiden Mails bestätigt hast.</p>
              {weiter}
            </>
          ) : (
            <form onSubmit={einloesen}>
              <h1>{texte.titel}</h1>
              <p>{texte.text}</p>
              {angemeldetAls && angaben.art !== 'email_change' && (
                <p className="hinweis">
                  Du bist gerade als {angemeldetAls} angemeldet. Gehört der Link zu einem anderen Konto, wechselst du mit dem
                  Klick dorthin.
                </p>
              )}
              {fehler && <p className="fehler">{fehler}</p>}
              <button type="submit" className="faellig" title={texte.tipp} disabled={zustand === 'prueft'}>
                {zustand === 'prueft' ? 'Wird geprüft' : texte.knopf}
              </button>
              <p className="hinweis">{texte.fremd}</p>
            </form>
          )}
        </div>
        <p className="rechtslinks">
          <a href={`${import.meta.env.BASE_URL}impressum.html`}>Impressum</a> ·{' '}
          <a href={`${import.meta.env.BASE_URL}datenschutz.html`}>Datenschutz</a>
        </p>
      </div>
    </div>
  );
}
