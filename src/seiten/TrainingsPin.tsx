import { useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { Pflichthinweis, usePflicht } from '../pflicht';
import { useRueckfrage } from '../rueckfrage';
import { useUngespeichert } from '../ungespeichert';

// Trainings-PIN unter "Mein Konto": damit meldet sich der Spieler am Tablet zu
// den Trainingsspielen an. Gespeichert wird nur ein Hash; die Regeln (4 Ziffern,
// nichts leicht zu Erratendes) prueft die Datenbank (trainings_pin_setzen).
export default function TrainingsPin({ personId, verein }: { personId: string; verein: string }) {
  const [gesetztAm, setGesetztAm] = useState<string | null | undefined>(undefined); // undefined = laedt
  const [pin, setPin] = useState('');
  const [wiederholt, setWiederholt] = useState('');
  const [arbeitet, setArbeitet] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [rueckfrage, fragen] = useRueckfrage();
  const pflicht = usePflicht<HTMLDivElement>();
  useUngespeichert(`trainings-pin-${personId}`, `${pin}${wiederholt}` !== '', 'Die neue Trainings-PIN', () => speichern());

  async function laden() {
    const { data } = await supabase.rpc('trainings_pin_gesetzt', { p_person: personId });
    setGesetztAm(data?.geaendert_am ?? null);
  }
  useEffect(() => {
    void laden();
  }, [personId]);

  async function speichern() {
    if (!pflicht.pruefen()) return;
    if (!/^\d{4}$/.test(pin)) return pflicht.melden('Die Trainings-PIN hat genau 4 Ziffern.');
    if (pin !== wiederholt) return pflicht.melden('Die beiden Eingaben stimmen nicht überein.');
    setArbeitet(true);
    const { error } = await supabase.rpc('trainings_pin_setzen', { p_person: personId, p_pin: pin });
    setArbeitet(false);
    if (error) return pflicht.melden(error.message);
    setPin('');
    setWiederholt('');
    pflicht.zuruecksetzen();
    setMeldung('Trainings-PIN gespeichert. Am Tablet unter „Training“ kannst du dich damit anmelden.');
    await laden();
    return true;
  }

  async function loeschen() {
    if (!(await fragen('Trainings-PIN löschen? Am Tablet kannst du dann nur noch als Gast trainieren, bis du eine neue festlegst. Deine Ergebnisse bleiben erhalten.', 'PIN löschen'))) return;
    setMeldung(null);
    const { error } = await supabase.rpc('trainings_pin_loeschen', { p_person: personId });
    if (error) return pflicht.melden(error.message);
    setMeldung('Trainings-PIN gelöscht.');
    await laden();
  }

  const nurZiffern = (text: string) => text.replace(/\D/g, '').slice(0, 4);

  return (
    <div ref={pflicht.bereich}>
      <p className="hinweis">
        {verein}:{' '}
        {gesetztAm === undefined
          ? 'Lädt.'
          : gesetztAm
            ? `PIN festgelegt am ${new Date(gesetztAm).toLocaleDateString('de-DE')}.`
            : 'Noch keine PIN festgelegt.'}
      </p>
      <div className="felder">
        <label className="feld">
          <span>{gesetztAm ? 'Neue PIN' : 'PIN'}</span>
          <input
            required
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            placeholder="4 Ziffern"
            title="Genau 4 Ziffern; vier gleiche Ziffern, 1234 und 4321 gehen nicht"
            onChange={(e) => {
              setMeldung(null);
              setPin(nurZiffern(e.target.value));
            }}
          />
        </label>
        <label className="feld">
          <span>Noch einmal</span>
          <input
            required
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={wiederholt}
            onChange={(e) => setWiederholt(nurZiffern(e.target.value))}
          />
        </label>
      </div>
      <div className="knopfpaar">
        <button
          type="button"
          className={pin.length === 4 && wiederholt.length === 4 ? 'faellig' : undefined}
          title="Die Trainings-PIN speichern; eine Anmeldung mit der alten PIN endet damit"
          onClick={() => void speichern()}
          disabled={arbeitet}
        >
          {arbeitet ? 'Wird gespeichert …' : 'PIN speichern'}
        </button>
        {gesetztAm && (
          <button type="button" className="gefahrknopf" title="Die Trainings-PIN löschen; die Ergebnisse bleiben erhalten" onClick={() => void loeschen()}>
            PIN löschen
          </button>
        )}
        <Pflichthinweis hinweis={pflicht.hinweis} />
      </div>
      {meldung && <p className="meldung">{meldung}</p>}
      {rueckfrage}
    </div>
  );
}
