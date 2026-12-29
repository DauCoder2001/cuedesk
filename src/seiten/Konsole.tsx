import { Fragment, useCallback, useEffect, useState } from 'react';
import { supabase } from '../supabase';
import { useSitzung } from '../sitzung';
import { useRueckfrage } from '../rueckfrage';
import { ANWENDUNGSADRESSE } from '../adresse';
import { funktionsFehlerText } from '../funktionsfehler';
import { VERSION, VERSION_TIPP } from '../version';
import {
  DATENBANK_GRENZE_BYTES,
  adresseAusName,
  aenderungText,
  einladungText,
  fehlerText,
  homepageLink,
  istVerbindungsfehler,
  groesseText,
  ratingWarnung,
  sicherungsWarnung,
  ueberwachungsWarnung,
  SICHERUNG_HOECHSTENS_TAGE_TEST
} from '../mandanten';
import type { EinladungsErgebnis, HinweisMail } from '../mandanten';
import { AUFRAEUMEN_ARTEN, datumText, loeschStand } from '../datenpflege';
import type { AufraeumenArt, AufraeumenZahlen } from '../datenpflege';
import { exportHerunterladen } from '../vereinExport';
import { VERTRAG_FASSUNG, VERTRAG_KURZ, fassungText } from '../vertraege';
import { Pflichthinweis, usePflicht } from '../pflicht';
import { useUngespeichert, weichtAb } from '../ungespeichert';
import { CodeAbfrage, GeraetEinrichten, useZweifaktor } from './Zweifaktor';
import { AngabenFelder, WEB_PRAEFIX, WebAdresseFeld, angabenAus } from '../vereinsangaben';
import type { Vereinsangaben } from '../vereinsangaben';
import type {
  Benutzer,
  BenutzerRolle,
  Einladung,
  KonsoleDatenbank,
  KonsoleVerein,
  SystemEreignis,
  SystemProtokoll,
  Verein,
  Vertragszustimmung
} from '../datenbank.types';

// Konsole des Super-Admins (docs/Mandanten.md, Phasen 1 bis 3): Vereine anlegen,
// sperren und entsperren, ersten Vereins-Administrator einladen, Super-Admins
// verwalten, Kennzahlen, Export und Loeschen, Aufraeumen, Protokoll. Vereinsdaten (Spieler, Partien) sieht der Super-Admin
// hier nicht - nur mit Support-Freigabe des Vereins.

const AKTION_TEXT: Record<string, string> = {
  verein_angelegt: 'Verein angelegt',
  verein_gesperrt: 'Verein gesperrt',
  verein_entsperrt: 'Verein entsperrt',
  systemadmin_ernannt: 'Super-Admin ernannt',
  systemadmin_entzogen: 'Super-Admin entzogen',
  support_freigegeben: 'Support-Zugang freigegeben',
  support_beendet: 'Support-Zugang beendet',
  verein_exportiert: 'Daten exportiert',
  spieler_zusammengefuehrt: 'Spieler zusammengeführt',
  gaeste_bereinigt: 'Gäste bereinigt',
  loeschung_vorgemerkt: 'Löschung vorgemerkt',
  loeschung_abgebrochen: 'Löschung abgebrochen',
  verein_geloescht: 'Verein gelöscht',
  verein_geaendert: 'Verein geändert',
  vereinsadmin_entfernt: 'Vereins-Administrator entfernt',
  demo_zurueckgesetzt: 'Demo zurückgesetzt',
  aufgeraeumt: 'Aufgeräumt',
  offline_training_an: 'Training in den Offline-Scoreboards eingeschaltet',
  offline_training_aus: 'Training in den Offline-Scoreboards ausgeschaltet'
};

// Formularstand "Bearbeiten" aus einem Verein - beim Oeffnen und als
// Vergleich fuer ungespeicherte Aenderungen
const bearbeitenAus = (v: Verein) => ({
  id: v.id,
  name: v.name,
  kurzname: v.kurzname,
  slug: v.slug,
  test: v.ist_test,
  angaben: angabenAus(v)
});

const zeit = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// Vor der Konsole steht die Zwei-Faktor-Anmeldung: einmal einrichten, danach
// einmal je Anmeldung den Code eingeben. Die Datenbank verlangt ihn ebenfalls.
export default function Konsole() {
  const { istSuperAdmin } = useSitzung();
  const { stand, fehler, laden } = useZweifaktor();
  // Gleich nach dem ersten Geraet ein zweites anbieten
  const [zweites, setZweites] = useState(false);

  if (!istSuperAdmin) return <p className="hinweis">Diese Seite ist den Super-Admins vorbehalten.</p>;
  if (!stand) {
    return fehler ? (
      <section className="block">
        <h2>Konsole</h2>
        <p className="fehler">{fehlerText(fehler)}</p>
        <div className="knopfpaar">
          <button type="button" title="Noch einmal versuchen" onClick={() => void laden()}>
            Noch einmal
          </button>
        </div>
      </section>
    ) : (
      <p className="hinweis">Lädt.</p>
    );
  }
  if (stand.geraete.length === 0) {
    return (
      <section className="block">
        <h2>Konsole absichern</h2>
        <p className="hinweis">
          Die Konsole öffnet sich nur mit einem zweiten Faktor: einem Code aus einer Authenticator-App, zum Beispiel auf dem
          Handy. Das richtest du einmal ein. Andere Geräte, auf denen du angemeldet bist, meldet CueDesk dabei ab.
        </p>
        <GeraetEinrichten
          key="erstes"
          geraete={[]}
          vorschlag="Handy"
          fertig={async () => {
            setZweites(true);
            await laden();
          }}
        />
      </section>
    );
  }
  if (!stand.bestaetigt) {
    return (
      <section className="block">
        <h2>Code für die Konsole</h2>
        <CodeAbfrage geraete={stand.geraete} fertig={laden} />
      </section>
    );
  }
  if (zweites) {
    return (
      <section className="block">
        <h2>Zweites Gerät einrichten</h2>
        <p className="hinweis">
          „{stand.geraete[0].name}“ ist eingerichtet. Mit einem zweiten Gerät kommst du auch dann in die Konsole, wenn das erste
          verloren geht. Später geht das unter „Mein Konto“.
        </p>
        <GeraetEinrichten
          key="zweites"
          geraete={stand.geraete}
          vorschlag=""
          fertig={async () => setZweites(false)}
          abbrechen={() => setZweites(false)}
          abbrechenText="Später"
        />
      </section>
    );
  }
  return <KonsoleInhalt />;
}

function KonsoleInhalt() {
  const { istSuperAdmin, benutzer } = useSitzung();
  const [vereine, setVereine] = useState<Verein[]>([]);
  const [rollen, setRollen] = useState<BenutzerRolle[]>([]);
  const [konten, setKonten] = useState<Benutzer[]>([]);
  const [einladungen, setEinladungen] = useState<Einladung[]>([]);
  const [protokoll, setProtokoll] = useState<SystemProtokoll[]>([]);
  const [zustimmungen, setZustimmungen] = useState<Vertragszustimmung[]>([]);
  const [zahlen, setZahlen] = useState<KonsoleVerein[]>([]);
  const [datenbank, setDatenbank] = useState<KonsoleDatenbank | null>(null);
  const [sicherung, setSicherung] = useState<SystemEreignis | null>(null);
  const [aufraeumen, setAufraeumen] = useState<AufraeumenZahlen | null>(null);
  // Rueckmeldung direkt neben "Neu zaehlen": wird gezaehlt / Ergebnis mit Uhrzeit
  const [zaehlStand, setZaehlStand] = useState<'ruhe' | 'zaehlt' | Date>('ruhe');
  // Trainingsspiele in den Offline-Scoreboards; null: noch nicht geladen
  // Juengste Meldungen: Ergebnis des Ratings, Ueberwachung, deren letzte Mail
  const [ratingErgebnis, setRatingErgebnis] = useState<SystemEreignis | null>(null);
  const [pruefung, setPruefung] = useState<SystemEreignis | null>(null);
  const [warnmail, setWarnmail] = useState<SystemEreignis | null>(null);
  // Eingerichtete Geraete der Zwei-Faktor-Anmeldung je Super-Admin
  const [zweifaktor, setZweifaktor] = useState<Record<string, number>>({});
  const [offlineTraining, setOfflineTraining] = useState<boolean | null>(null);
  const [auswahl, setAuswahl] = useState<Set<AufraeumenArt>>(
    () => new Set(AUFRAEUMEN_ARTEN.filter((a) => a.vorgewaehlt).map((a) => a.art))
  );
  const [fehler, setFehler] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [arbeitet, setArbeitet] = useState(false);
  const [rueckfrage, fragen] = useRueckfrage();

  // Neuer Verein
  const [name, setName] = useState('');
  const [kurzname, setKurzname] = useState('');
  const [adresse, setAdresse] = useState('');
  const [adresseVonHand, setAdresseVonHand] = useState(false);
  const [istTest, setIstTest] = useState(false);
  const [adminMail, setAdminMail] = useState('');

  // Zeilenaktionen
  const [sperren, setSperren] = useState<{ id: string; grund: string } | null>(null);
  const [einladen, setEinladen] = useState<{ id: string; email: string } | null>(null);
  const [neuerAdmin, setNeuerAdmin] = useState('');
  const [sofortLoeschen, setSofortLoeschen] = useState<{ id: string; name: string } | null>(null);
  const neuPflicht = usePflicht<HTMLElement>();
  const adminPflicht = usePflicht<HTMLDivElement>();
  const [bearbeiten, setBearbeiten] = useState<{
    id: string;
    name: string;
    kurzname: string;
    slug: string;
    test: boolean;
    angaben: Vereinsangaben;
  } | null>(null);
  const bearbeitenPflicht = usePflicht<HTMLTableRowElement>();
  // "Sofort löschen": Name des Vereins als Pflichtfeld zur Bestaetigung
  const sofortPflicht = usePflicht<HTMLDivElement>();

  // Ungespeicherte Eingaben: neuer Verein und offenes "Bearbeiten"
  useUngespeichert(
    'konsole-neu',
    `${name}${kurzname}${adminMail}`.trim() !== '' || istTest,
    name.trim() ? `Der neue Verein „${name.trim()}“` : 'Der neue Verein',
    () => vereinAnlegen()
  );
  const bearbeiteterVerein = vereine.find((x) => x.id === bearbeiten?.id);
  const wechselErlaubt = useUngespeichert(
    'konsole-bearbeiten',
    weichtAb(bearbeiten, bearbeiteterVerein ? bearbeitenAus(bearbeiteterVerein) : null),
    bearbeiteterVerein ? `Die Änderungen an „${bearbeiteterVerein.name}“` : 'Die Änderungen am Verein',
    () => vereinSpeichern()
  );

  const laden = useCallback(async () => {
    // Funktionsaufrufe (POST) wiederholt der Browser nach einer abgebrochenen
    // Verbindung nicht selbst; die drei lesen nur, ein zweiter Versuch ist harmlos
    const nochmal = async (name: 'konsole_vereine' | 'konsole_datenbank' | 'aufraeumen_vorschau') => {
      const antwort = await supabase.rpc(name);
      return antwort.error && istVerbindungsfehler(antwort.error.message) ? supabase.rpc(name) : antwort;
    };
    const letztes = (art: string) =>
      supabase.from('system_ereignisse').select('*').eq('art', art).order('zeit', { ascending: false }).limit(1);
    const [v, r, k, e, p, z, d, s, a, o, re, wp, wm, zf] = await Promise.all([
      supabase.from('vereine').select('*').order('name'),
      supabase.from('benutzer_rollen').select('*').eq('rolle', 'vereinsadmin'),
      supabase.from('benutzer').select('*'),
      supabase.from('einladungen').select('*').is('angenommen_am', null),
      supabase.from('system_protokoll').select('*').order('zeit', { ascending: false }).limit(40),
      nochmal('konsole_vereine'),
      nochmal('konsole_datenbank'),
      letztes('sicherung'),
      nochmal('aufraeumen_vorschau'),
      supabase.from('oeffentliche_schalter').select('an').eq('name', 'offline_training').maybeSingle(),
      letztes('rating'),
      letztes('waechter'),
      letztes('waechter_mail'),
      supabase.rpc('zweifaktor_stand')
    ]);
    const erster = [v, r, k, e, p, z, d, s, a, o, re, wp, wm, zf].find((x) => x.error)?.error;
    setAufraeumen((a.data ?? null) as AufraeumenZahlen | null);
    setZahlen((z.data ?? []) as KonsoleVerein[]);
    setDatenbank((d.data ?? null) as KonsoleDatenbank | null);
    setSicherung(s.data?.[0] ?? null);
    setRatingErgebnis(re.data?.[0] ?? null);
    setPruefung(wp.data?.[0] ?? null);
    setWarnmail(wm.data?.[0] ?? null);
    setZweifaktor(Object.fromEntries((zf.data ?? []).map((g) => [g.benutzer_id, g.geraete])));
    setOfflineTraining(o.data?.an ?? null);
    if (erster) setFehler(fehlerText(erster.message));
    setVereine(v.data ?? []);
    setRollen(r.data ?? []);
    setKonten(k.data ?? []);
    setEinladungen(e.data ?? []);
    setProtokoll(p.data ?? []);
    const vz = await supabase.from('vertragszustimmungen').select('*');
    setZustimmungen(vz.data ?? []);
  }, []);

  useEffect(() => {
    if (istSuperAdmin) void laden();
  }, [istSuperAdmin, laden]);

  if (!istSuperAdmin) return <p className="hinweis">Diese Seite ist den Super-Admins vorbehalten.</p>;

  const email = (id: string | null) => konten.find((k) => k.id === id)?.email ?? '–';
  const vereinName = (id: string | null) => vereine.find((v) => v.id === id)?.name ?? '';
  const erfolg = (text: string) => {
    setFehler(null);
    setMeldung(text);
  };
  const zeigeFehler = (text: string) => {
    setMeldung(null);
    setFehler(fehlerText(text));
  };

  // Einladung des Vereins-Administrators ueber die Serverfunktion
  async function adminEinladen(vereinId: string, adresseMail: string): Promise<{ problem: string } | { ergebnis: EinladungsErgebnis; hinweis?: HinweisMail }> {
    const { data, error } = await supabase.functions.invoke('einladung', {
      body: { verein_id: vereinId, email: adresseMail.trim(), rollen: ['vereinsadmin'], weiterleitung: ANWENDUNGSADRESSE }
    });
    if (error) return { problem: await funktionsFehlerText(error) };
    if (data?.fehler) return { problem: String(data.fehler) };
    if (data?.stand !== 'konto_vorhanden') return { ergebnis: 'verschickt' };
    // Konto gab es schon: nachsehen, ob die Rolle wirklich da ist
    const konto = await supabase.from('benutzer').select('id').eq('email', adresseMail.trim().toLowerCase()).maybeSingle();
    if (konto.error) return { problem: konto.error.message };
    if (!konto.data) return { ergebnis: 'konto_ohne_rolle' };
    const rolle = await supabase
      .from('benutzer_rollen')
      .select('rolle')
      .eq('verein_id', vereinId)
      .eq('benutzer_id', konto.data.id)
      .eq('rolle', 'vereinsadmin');
    if (rolle.error) return { problem: rolle.error.message };
    return { ergebnis: rolle.data.length > 0 ? 'konto_mit_rolle' : 'konto_ohne_rolle', hinweis: data.hinweis };
  }

  async function vereinSpeichern() {
    if (!bearbeiten) return;
    if (!bearbeitenPflicht.pruefen()) return;
    const b = bearbeiten;
    if (b.name.trim().length < 2) return bearbeitenPflicht.melden('Der Name braucht mindestens zwei Zeichen.');
    if (!/^[a-z0-9-]{2,30}$/.test(b.slug)) {
      return bearbeitenPflicht.melden('Die Web-Adresse besteht aus 2 bis 30 Kleinbuchstaben, Ziffern und Bindestrichen.');
    }
    if (b.angaben.kontakt_email.trim() && !b.angaben.kontakt_email.includes('@')) {
      return bearbeitenPflicht.melden('Die Kontakt-E-Mail stimmt nicht.');
    }
    setArbeitet(true);
    const { error } = await supabase.rpc('verein_aendern', {
      p_verein: b.id,
      p_name: b.name.trim(),
      p_kurzname: b.kurzname.trim(),
      p_slug: b.slug,
      p_test: b.test,
      p_strasse: b.angaben.strasse,
      p_plz: b.angaben.plz,
      p_ort: b.angaben.ort,
      p_homepage: homepageLink(b.angaben.homepage),
      p_kontakt_email: b.angaben.kontakt_email
    });
    setArbeitet(false);
    if (error) {
      return bearbeitenPflicht.melden(error.message.includes('vereine_slug_key') ? 'Diese Web-Adresse ist schon vergeben.' : error.message);
    }
    bearbeitenPflicht.zuruecksetzen();
    setBearbeiten(null);
    erfolg(`Verein „${b.name.trim()}“ geändert.`);
    await laden();
    return true;
  }

  async function vereinAnlegen() {
    if (!neuPflicht.pruefen()) return;
    if (name.trim().length < 2) return neuPflicht.melden('Der Name braucht mindestens zwei Zeichen.');
    if (!/^[a-z0-9-]{2,30}$/.test(adresse)) return neuPflicht.melden('Die Web-Adresse besteht aus 2 bis 30 Kleinbuchstaben, Ziffern und Bindestrichen.');
    if (adminMail.trim() && !adminMail.includes('@')) return neuPflicht.melden('Die E-Mail-Adresse des Vereins-Administrators stimmt nicht.');
    setArbeitet(true);
    const { data: id, error } = await supabase.rpc('verein_anlegen', {
      p_name: name.trim(),
      p_kurzname: kurzname.trim(),
      p_slug: adresse,
      p_test: istTest
    });
    if (error || !id) {
      setArbeitet(false);
      return neuPflicht.melden(error?.message.includes('vereine_slug_key') ? 'Diese Web-Adresse ist schon vergeben.' : error?.message ?? 'Nicht angelegt.');
    }
    let text = `Verein „${name.trim()}“ angelegt.`;
    if (adminMail.trim()) {
      const antwort = await adminEinladen(id, adminMail);
      text += 'problem' in antwort
        ? ` Die Einladung ist gescheitert: ${antwort.problem}`
        : ` ${einladungText(antwort.ergebnis, adminMail.trim(), antwort.hinweis)}`;
    }
    setArbeitet(false);
    setName('');
    setKurzname('');
    setAdresse('');
    setAdresseVonHand(false);
    setIstTest(false);
    setAdminMail('');
    neuPflicht.zuruecksetzen();
    erfolg(text);
    await laden();
    return true;
  }

  async function sperrenBestaetigen() {
    if (!sperren) return;
    const v = vereine.find((x) => x.id === sperren.id);
    if (!(await fragen(`Verein „${v?.name}“ sperren?\nSeine Mitglieder kommen danach nicht mehr hinein, seine Tablets laufen nur noch offline.`, 'Sperren'))) return;
    const { error } = await supabase.rpc('verein_sperren', { p_verein: sperren.id, p_grund: sperren.grund });
    if (error) return zeigeFehler(error.message);
    setSperren(null);
    erfolg(`„${v?.name}“ ist gesperrt.`);
    await laden();
  }

  async function entsperren(v: Verein) {
    if (!(await fragen(`Verein „${v.name}“ wieder freigeben?`, 'Freigeben'))) return;
    const { error } = await supabase.rpc('verein_entsperren', { p_verein: v.id });
    if (error) return zeigeFehler(error.message);
    erfolg(`„${v.name}“ ist wieder freigegeben.`);
    await laden();
  }

  async function exportieren(v: Verein) {
    setArbeitet(true);
    const problem = await exportHerunterladen(v.id, v.slug);
    setArbeitet(false);
    if (problem) return zeigeFehler(problem);
    erfolg(`Export von „${v.name}“ heruntergeladen.`);
    await laden();
  }

  async function loeschenVormerken(v: Verein) {
    if (!(await fragen(`„${v.name}“ zum Löschen vormerken?\nNach 30 Tagen löscht ein nächtlicher Lauf den Verein mit allen Daten und den Konten, die nur dort eine Rolle haben. Bis dahin lässt sich das abbrechen.`, 'Vormerken'))) return;
    const { data: ab, error } = await supabase.rpc('verein_loeschen_vormerken', { p_verein: v.id });
    if (error) return zeigeFehler(error.message);
    erfolg(`„${v.name}“ wird ab dem ${datumText(ab ?? '')} gelöscht.`);
    await laden();
  }

  async function loeschenAbbrechen(v: Verein) {
    const { error } = await supabase.rpc('verein_loeschen_abbrechen', { p_verein: v.id });
    if (error) return zeigeFehler(error.message);
    erfolg(`Die Löschung von „${v.name}“ ist abgebrochen. Der Verein bleibt gesperrt.`);
    await laden();
  }

  async function sofortLoeschenBestaetigen(v: Verein) {
    if (!sofortLoeschen) return;
    if (!sofortPflicht.pruefen()) return;
    if (sofortLoeschen.name.trim() !== v.name) return sofortPflicht.melden(`Der Name stimmt nicht. Bitte genau „${v.name}“ eintippen.`);
    setArbeitet(true);
    const { error } = await supabase.rpc('verein_sofort_loeschen', { p_verein: v.id, p_name: sofortLoeschen.name.trim() });
    setArbeitet(false);
    if (error) return zeigeFehler(error.message);
    setSofortLoeschen(null);
    erfolg(`„${v.name}“ ist gelöscht.`);
    await laden();
  }

  async function demoZuruecksetzen(v: Verein) {
    if (!(await fragen(`Demo „${v.name}“ zurücksetzen?\nTurniere, Partien, Rating, Mannschaften und die Spieler ohne Konto werden gelöscht und durch Beispieldaten ersetzt. Konten, Tablets, Tische und Einstellungen bleiben.`, 'Zurücksetzen'))) return;
    setArbeitet(true);
    const { error } = await supabase.rpc('demo_zuruecksetzen', { p_verein: v.id });
    setArbeitet(false);
    if (error) return zeigeFehler(error.message);
    erfolg(`„${v.name}“ hat wieder die Beispieldaten.`);
    await laden();
  }

  async function neuZaehlen() {
    setZaehlStand('zaehlt');
    await laden();
    setZaehlStand(new Date());
  }

  async function aufraeumenAusfuehren() {
    const arten = AUFRAEUMEN_ARTEN.filter((a) => auswahl.has(a.art) && (aufraeumen?.[a.art] ?? 0) > 0);
    if (arten.length === 0) return zeigeFehler('Bei den angehakten Punkten ist nichts aufzuräumen.');
    const liste = arten.map((a) => `${aufraeumen?.[a.art]} × ${a.text}`).join('\n');
    if (!(await fragen(`Endgültig löschen?\n${liste}`, 'Aufräumen'))) return;
    setArbeitet(true);
    const { error } = await supabase.rpc('aufraeumen', { p_arten: arten.map((a) => a.art) });
    setArbeitet(false);
    if (error) return zeigeFehler(error.message);
    erfolg('Aufgeräumt.');
    await neuZaehlen();
  }

  async function adminEntfernen(v: Verein, benutzerId: string) {
    const adresse = email(benutzerId);
    if (
      !(await fragen(
        `${adresse} die Rolle Vereins-Administrator in „${v.name}“ entziehen?\nAndere Rollen im Verein bleiben.`,
        'Entziehen'
      ))
    ) {
      return;
    }
    const { error } = await supabase.rpc('vereinsadmin_entziehen', { p_verein: v.id, p_benutzer: benutzerId });
    if (error) return zeigeFehler(error.message);
    erfolg(`${adresse} ist in „${v.name}“ kein Vereins-Administrator mehr.`);
    await laden();
  }

  async function einladenAbschicken() {
    if (!einladen) return;
    if (!einladen.email.includes('@')) return zeigeFehler('Bitte eine E-Mail-Adresse eintragen.');
    setArbeitet(true);
    const antwort = await adminEinladen(einladen.id, einladen.email);
    setArbeitet(false);
    if ('problem' in antwort) return zeigeFehler(antwort.problem);
    const text = einladungText(antwort.ergebnis, einladen.email.trim(), antwort.hinweis);
    if (antwort.ergebnis === 'konto_ohne_rolle') return zeigeFehler(text);
    setEinladen(null);
    erfolg(text);
    await laden();
  }

  async function superAdminSetzen(adresseMail: string, ja: boolean) {
    if (!ja && !(await fragen(`${adresseMail} die Rechte als Super-Admin entziehen?`, 'Entziehen'))) return;
    const { error } = await supabase.rpc('systemadmin_setzen', { p_email: adresseMail, p_ja: ja });
    if (error) return zeigeFehler(error.message);
    setNeuerAdmin('');
    erfolg(ja ? `${adresseMail} ist jetzt Super-Admin.` : `${adresseMail} ist kein Super-Admin mehr.`);
    await laden();
  }

  async function offlineTrainingSchalten(an: boolean) {
    setArbeitet(true);
    const { error } = await supabase.rpc('offline_training_setzen', { p_an: an });
    setArbeitet(false);
    if (error) return zeigeFehler(error.message);
    setOfflineTraining(an);
    erfolg(`Training ist in den Offline-Scoreboards ${an ? 'eingeschaltet' : 'ausgeschaltet'}. Die Tablets übernehmen es beim nächsten Öffnen.`);
    await laden();
  }

  async function probemailSenden() {
    setArbeitet(true);
    const { error } = await supabase.functions.invoke('waechter', { body: {} });
    const problem = error ? await funktionsFehlerText(error) : null;
    setArbeitet(false);
    await laden();
    if (problem) return zeigeFehler(`Probemail nicht gesendet: ${problem}`);
    erfolg('Probemail verschickt. Sie geht an dieselbe Adresse wie das Kontaktformular.');
  }

  const superAdmins = konten.filter((k) => k.systemadmin);
  const jetzt = new Date();
  // Testfassung: die Test-Datenbank wird nur montags gesichert
  const testfassung = import.meta.env.VITE_TESTFASSUNG === '1';
  const warnungSicherung = sicherungsWarnung(sicherung, jetzt, testfassung ? SICHERUNG_HOECHSTENS_TAGE_TEST : undefined);
  const laeufe = datenbank?.rating_laeufe ?? [];
  const warnungRating = ratingWarnung(laeufe, jetzt, ratingErgebnis);
  const warnungUeberwachung = ueberwachungsWarnung(pruefung, warnmail, jetzt);
  const anteil = datenbank ? datenbank.groesse_bytes / DATENBANK_GRENZE_BYTES : 0;

  return (
    <div className="einspaltig">
      <section className="block">
        <div className="konsolenkopf">
          <h2>Konsole</h2>
          <span className="versionsmarke" title={VERSION_TIPP}>
            CueDesk Version: {VERSION}
          </span>
        </div>
        <p className="hinweis">
          Verwaltung aller Vereine. Namen, Spieler und Ergebnisse eines Vereins sind hier bewusst nicht zu sehen; dafür
          gibt der Vereins-Administrator einen befristeten Support-Zugang frei.
        </p>
        {fehler && <p className="fehler">{fehler}</p>}
        {meldung && <p className="meldung">{meldung}</p>}
      </section>

      <section className="block">
        <h2>Vereine</h2>
        <table className="tabelle">
          <thead>
            <tr>
              <th>Verein</th>
              <th>Web-Adresse</th>
              <th>Vereins-Administrator</th>
              <th title="Zustimmung zu Nutzungsbedingungen und Vertrag zur Auftragsverarbeitung">Verträge</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {vereine.map((v) => {
              const admins = rollen.filter((r) => r.verein_id === v.id).map((r) => r.benutzer_id);
              const offen = einladungen.filter((e) => e.verein_id === v.id && e.rollen.includes('vereinsadmin')).map((e) => e.email);
              return (
                <Fragment key={v.id}>
                <tr>
                  <td>
                    {v.name}
                    {v.ist_test && <span className="marke">Test</span>}
                  </td>
                  <td>
                    <small className="hinweis">{WEB_PRAEFIX}</small>
                    {v.slug}
                  </td>
                  <td>
                    {admins.length === 0 && '–'}
                    {admins.map((id, i) => (
                      <span key={id} className="adminname">
                        {i > 0 && ', '}
                        {email(id)}
                        {admins.length > 1 && (
                          <button
                            type="button"
                            className="klein gefahrknopf"
                            title="Die Rolle Vereins-Administrator entziehen. Einer muss bleiben."
                            aria-label={`${email(id)} als Vereins-Administrator entfernen`}
                            onClick={() => void adminEntfernen(v, id)}
                          >
                            ✕
                          </button>
                        )}
                      </span>
                    ))}
                    {offen.length > 0 && <small className="hinweis"> · eingeladen: {offen.join(', ')}</small>}
                    {einladen?.id === v.id && (
                      <div className="zeile">
                        <input
                          type="email"
                          placeholder="name@verein.de"
                          value={einladen.email}
                          autoFocus
                          onChange={(e) => setEinladen({ id: v.id, email: e.target.value })}
                        />
                        <button type="button" title="Einladung als Vereins-Administrator verschicken. Gibt es zu der Adresse schon ein Konto, bekommt es die Rolle und eine Hinweis-Mail." onClick={() => void einladenAbschicken()} disabled={arbeitet}>
                          Einladen
                        </button>
                        <button type="button" title="Nicht einladen" onClick={() => setEinladen(null)}>
                          Abbrechen
                        </button>
                      </div>
                    )}
                  </td>
                  <td>
                    {(() => {
                      const z = zustimmungen.find((x) => x.verein_id === v.id && x.fassung === VERTRAG_FASSUNG);
                      return z ? (
                        <span className="marke ausgang-sieg" title={`${fassungText(z.fassung)}, zugestimmt am ${zeit(z.zugestimmt_am)}`}>
                          ✓ {VERTRAG_KURZ}
                        </span>
                      ) : (
                        <span className="marke warnmarke" title="Der Verein hat der aktuellen Fassung noch nicht zugestimmt; die Verwaltung ist bis dahin gesperrt.">
                          offen
                        </span>
                      );
                    })()}
                  </td>
                  <td>
                    {v.aktiv ? (
                      <span className="marke ausgang-sieg">aktiv</span>
                    ) : (
                      <span className="marke ausgang-niederlage" title={v.sperrgrund ?? undefined}>
                        gesperrt{v.gesperrt_am ? ` seit ${zeit(v.gesperrt_am)}` : ''}
                      </span>
                    )}
                    {v.loeschen_ab && (
                      <span className="marke warnmarke" title="Ein nächtlicher Lauf löscht den Verein ab diesem Tag">
                        Löschung ab {datumText(v.loeschen_ab)}
                      </span>
                    )}
                    {!v.aktiv && (
                      <>
                        <small className="hinweis">
                          {' '}
                          · {v.export_am ? `Export vom ${zeit(v.export_am)}` : 'noch kein Export'}
                        </small>
                        <div className="knopfpaar">
                          <button type="button" className="klein" title="Alle Daten des Vereins als Datei herunterladen" onClick={() => void exportieren(v)} disabled={arbeitet}>
                            Daten herunterladen
                          </button>
                          {loeschStand(v) === 'bereit' && (
                            <button type="button" className="klein gefahrknopf" title="In 30 Tagen endgültig löschen" onClick={() => void loeschenVormerken(v)}>
                              Löschen vormerken
                            </button>
                          )}
                          {loeschStand(v) === 'export_fehlt' && (
                            <button type="button" className="klein gefahrknopf" title="Erst die Daten herunterladen, dann lässt sich die Löschung vormerken" onClick={() => zeigeFehler(`Vor dem Löschen die Daten von „${v.name}“ herunterladen.`)}>
                              Löschen vormerken
                            </button>
                          )}
                          {loeschStand(v) === 'vorgemerkt' && (
                            <button type="button" className="klein" title="Die vorgemerkte Löschung aufheben; der Verein bleibt gesperrt" onClick={() => void loeschenAbbrechen(v)}>
                              Löschung abbrechen
                            </button>
                          )}
                          {v.ist_test && (
                            <button type="button" className="klein gefahrknopf" title="Test-Verein ohne Frist löschen; der Name muss zur Bestätigung eingetippt werden" onClick={() => {
                              sofortPflicht.zuruecksetzen();
                              setSofortLoeschen({ id: v.id, name: '' });
                            }}>
                              Sofort löschen…
                            </button>
                          )}
                        </div>
                      </>
                    )}
                    {sofortLoeschen?.id === v.id && (
                      <div className="zeile" ref={sofortPflicht.bereich}>
                        <label className="feld" title="Zur Sicherheit den Namen des Vereins genau so eintippen, wie er links steht">
                          <span>Name zur Bestätigung</span>
                          <input
                            required
                            placeholder={v.name}
                            value={sofortLoeschen.name}
                            autoFocus
                            onChange={(e) => setSofortLoeschen({ id: v.id, name: e.target.value })}
                          />
                        </label>
                        <button type="button" className="gefahrknopf" title="Den Test-Verein jetzt mit allen Daten löschen" onClick={() => void sofortLoeschenBestaetigen(v)} disabled={arbeitet}>
                          Endgültig löschen
                        </button>
                        <button
                          type="button"
                          title="Nicht löschen"
                          onClick={() => {
                            sofortPflicht.zuruecksetzen();
                            setSofortLoeschen(null);
                          }}
                        >
                          Abbrechen
                        </button>
                        <Pflichthinweis hinweis={sofortPflicht.hinweis} />
                      </div>
                    )}
                    {sperren?.id === v.id && (
                      <div className="zeile">
                        <input
                          placeholder="Grund (sehen die Mitglieder)"
                          value={sperren.grund}
                          autoFocus
                          onChange={(e) => setSperren({ id: v.id, grund: e.target.value })}
                        />
                        <button type="button" className="gefahrknopf" title="Den Verein jetzt sperren" onClick={() => void sperrenBestaetigen()}>
                          Sperren
                        </button>
                        <button type="button" title="Nicht sperren" onClick={() => setSperren(null)}>
                          Abbrechen
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="rechts">
                    <div className="knopfpaar rechts">
                      <button
                        type="button"
                        title="Name, Kurzname, Web-Adresse, Test-Kennzeichen, Spiellokal und Kontakt ändern"
                        onClick={() => {
                          if (bearbeiten?.id === v.id) return;
                          void (async () => {
                            if (!(await wechselErlaubt())) return;
                            bearbeitenPflicht.zuruecksetzen();
                            setBearbeiten(bearbeitenAus(v));
                          })();
                        }}
                      >
                        Bearbeiten
                      </button>
                      <button type="button" title="Einen Vereins-Administrator per E-Mail einladen" onClick={() => setEinladen({ id: v.id, email: '' })}>
                        Admin einladen…
                      </button>
                      {v.aktiv ? (
                        <button type="button" className="gefahrknopf" title="Den Verein sperren; es folgt die Frage nach dem Grund" onClick={() => setSperren({ id: v.id, grund: '' })}>
                          Sperren…
                        </button>
                      ) : (
                        <button type="button" title="Die Sperre aufheben; eine vorgemerkte Löschung entfällt damit" onClick={() => void entsperren(v)}>
                          Freigeben
                        </button>
                      )}
                      {v.ist_test && (
                        <button type="button" title="Inhalte löschen und Beispieldaten neu anlegen" onClick={() => void demoZuruecksetzen(v)} disabled={arbeitet}>
                          Demo zurücksetzen
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
                {bearbeiten?.id === v.id && (
                  <tr ref={bearbeitenPflicht.bereich}>
                    <td colSpan={6}>
                      <div className="kasten">
                        <div className="felder">
                          <label className="feld l">
                            <span>Name</span>
                            <input
                              required
                              autoFocus
                              value={bearbeiten.name}
                              onChange={(e) => setBearbeiten({ ...bearbeiten, name: e.target.value })}
                            />
                          </label>
                          <label className="feld">
                            <span>Kurzname</span>
                            <input
                              value={bearbeiten.kurzname}
                              placeholder="leer = wie der Name"
                              onChange={(e) => setBearbeiten({ ...bearbeiten, kurzname: e.target.value })}
                            />
                          </label>
                          <WebAdresseFeld
                            wert={bearbeiten.slug}
                            aendern={(slug) => setBearbeiten({ ...bearbeiten, slug })}
                            hinweis={
                              bearbeiten.slug !== v.slug
                                ? 'Ändern macht alte Links ungültig.'
                                : 'Nur Kleinbuchstaben, Ziffern und Bindestrich.'
                            }
                          />
                        </div>
                        <AngabenFelder
                          werte={bearbeiten.angaben}
                          aendern={(angaben) => setBearbeiten({ ...bearbeiten, angaben })}
                        />
                        <label className="ankreuz">
                          <input
                            type="checkbox"
                            checked={bearbeiten.test}
                            onChange={(e) => setBearbeiten({ ...bearbeiten, test: e.target.checked })}
                          />
                          <span>
                            Test-Verein
                            <small>Taucht später in keiner Statistik auf und lässt sich mit Beispieldaten zurücksetzen.</small>
                          </span>
                        </label>
                        <div className="knopfpaar">
                          <button type="button" className={weichtAb(bearbeiten, bearbeitenAus(v)) && bearbeitenPflicht.vollstaendig ? 'faellig' : undefined} title="Die Änderungen speichern" onClick={() => void vereinSpeichern()} disabled={arbeitet}>
                            {arbeitet ? 'Wird gespeichert …' : 'Speichern'}
                          </button>
                          <button
                            type="button"
                            title="Ohne Speichern schließen"
                            onClick={() => {
                              bearbeitenPflicht.zuruecksetzen();
                              setBearbeiten(null);
                            }}
                          >
                            Abbrechen
                          </button>
                          <Pflichthinweis hinweis={bearbeitenPflicht.hinweis} />
                        </div>
                        <p className="hinweis">Logo und Vorgaben pflegt der Vereins-Administrator auf der Seite System.</p>
                      </div>
                    </td>
                  </tr>
                )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="block">
        <h2>Nutzung</h2>
        <p className="hinweis">Nur Zahlen. Test-Vereine sind markiert und zählen später in keiner Auswertung.</p>
        <table className="tabelle kompakt">
          <thead>
            <tr>
              <th className="namenspalte">Verein</th>
              <th className="rechts" title="Konten mit einer Rolle im Verein">Konten</th>
              <th title="Jüngste Anmeldung eines dieser Konten">zuletzt angemeldet</th>
              <th className="rechts" title="Spieler mit Status Mitglied, dahinter die Gäste">Mitglieder / Gäste</th>
              <th className="rechts" title="Turniere und Spieltage der letzten 30 Tage">Turniere 30 T.</th>
              <th className="rechts" title="Beendete Partien der letzten 30 Tage, dahinter alle">Partien 30 T. / alle</th>
              <th className="rechts" title="Tablets, die sich in den letzten 2 Minuten gemeldet haben, dahinter alle gekoppelten">Tablets an / alle</th>
              <th className="rechts" title="Grobe Größe: Zeilen in den Vereinstabellen">Datensätze</th>
            </tr>
          </thead>
          <tbody>
            {vereine.map((v) => {
              const z = zahlen.find((x) => x.verein_id === v.id);
              return (
                <tr key={v.id}>
                  <td>
                    {v.name}
                    {v.ist_test && <span className="marke">Test</span>}
                    {!v.aktiv && <span className="marke ausgang-niederlage">gesperrt</span>}
                  </td>
                  <td className="rechts">{z?.konten ?? '–'}</td>
                  <td>{z?.letzte_anmeldung ? zeit(z.letzte_anmeldung) : '–'}</td>
                  <td className="rechts">{z ? `${z.mitglieder} / ${z.gaeste}` : '–'}</td>
                  <td className="rechts">{z?.turniere_30 ?? '–'}</td>
                  <td className="rechts">{z ? `${z.partien_30} / ${z.partien_gesamt}` : '–'}</td>
                  <td className="rechts">{z ? `${z.tablets_online} / ${z.tablets}` : '–'}</td>
                  <td className="rechts">{z ? z.datensaetze.toLocaleString('de-DE') : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="block">
        <h2>Sicherung und Rating</h2>
        <div className="kennzahlen">
          <div className={warnungSicherung ? 'warnkachel' : ''}>
            <span title={testfassung ? 'Die Test-Datenbank wird montags gesichert.' : 'Die Datenbank wird jede Nacht gesichert.'}>
              {testfassung ? 'Wöchentliche Sicherung' : 'Tägliche Sicherung'}
            </span>
            <strong>{sicherung ? zeit(sicherung.zeit) : '–'}</strong>
            <small>
              {warnungSicherung ??
                `erfolgreich${sicherung?.groesse_bytes ? `, ${groesseText(sicherung.groesse_bytes)}` : ''}`}
            </small>
          </div>
          <div className={warnungRating ? 'warnkachel' : ''}>
            <span>Nächtliches Rating</span>
            <strong>{laeufe[0] ? zeit(laeufe[0].start) : '–'}</strong>
            <small>{warnungRating ?? (ratingErgebnis ? 'erfolgreich' : 'gestartet, Ergebnis noch nicht gemeldet')}</small>
          </div>
          <div className={warnungUeberwachung ? 'warnkachel' : ''}>
            <span title="CueDesk prüft jeden Morgen Sicherung, Rating, nächtliche Aufgaben und Datenbankgröße und schickt bei Problemen eine E-Mail.">
              Überwachung
            </span>
            <strong>{pruefung ? zeit(pruefung.zeit) : '–'}</strong>
            <small>{warnungUeberwachung ?? 'alles in Ordnung'}</small>
          </div>
        </div>
        {ratingErgebnis && !ratingErgebnis.erfolg && (
          <p className="hinweis">Grund beim Rating ({zeit(ratingErgebnis.zeit)}): {ratingErgebnis.text}</p>
        )}
        {warnmail && !warnmail.erfolg && (
          <p className="hinweis">Grund beim Mailversand ({zeit(warnmail.zeit)}): {warnmail.text}</p>
        )}
        <div className="knopfpaar">
          <button
            type="button"
            disabled={arbeitet}
            title="Prüft sofort und schickt das Ergebnis an die Adresse, an die auch das Kontaktformular geht."
            onClick={() => void probemailSenden()}
          >
            Probemail senden
          </button>
        </div>
        {laeufe.some((l) => l.status !== 'succeeded') && (
          <p className="hinweis">
            In den letzten {laeufe.length} Läufen fehlgeschlagen:{' '}
            {laeufe
              .filter((l) => l.status !== 'succeeded')
              .map((l) => `${zeit(l.start)} (${(l.meldung ?? '').split('\n')[0]})`)
              .join(' · ')}
          </p>
        )}
      </section>

      <section className="block">
        <h2>Datenbank</h2>
        {datenbank ? (
          <>
            <div className="kennzahlen">
              <div className={anteil > 0.8 ? 'warnkachel' : ''}>
                <span>Größe</span>
                <strong>{groesseText(datenbank.groesse_bytes)}</strong>
                <small>
                  {(anteil * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} % von {groesseText(DATENBANK_GRENZE_BYTES)} (Gratis-Tarif)
                </small>
                <meter min={0} max={1} low={0.6} high={0.8} optimum={0} value={anteil} />
              </div>
              <div>
                <span>Verbindungen</span>
                <strong>{datenbank.verbindungen}</strong>
                <small>gerade offen, auch die der Serverfunktionen</small>
              </div>
            </div>
            <table className="tabelle kompakt">
              <thead>
                <tr>
                  <th>Größte Tabellen</th>
                  <th className="rechts">Größe</th>
                  <th className="rechts">Zeilen (geschätzt)</th>
                </tr>
              </thead>
              <tbody>
                {datenbank.tabellen.map((t) => (
                  <tr key={t.name}>
                    <td>{t.name}</td>
                    <td className="rechts">{groesseText(t.bytes)}</td>
                    <td className="rechts">{t.zeilen < 0 ? '–' : t.zeilen.toLocaleString('de-DE')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="hinweis">Lädt.</p>
        )}
      </section>

      <section className="block">
        <h2>Aufräumen</h2>
        <p className="hinweis">Über alle Vereine. Erst zählen, dann die angehakten Punkte löschen.</p>
        <table className="tabelle kompakt">
          <tbody>
            {AUFRAEUMEN_ARTEN.map((a) => (
              <tr key={a.art}>
                <td>
                  <label className="ankreuz">
                    <input
                      type="checkbox"
                      checked={auswahl.has(a.art)}
                      onChange={(e) => {
                        const neu = new Set(auswahl);
                        if (e.target.checked) neu.add(a.art);
                        else neu.delete(a.art);
                        setAuswahl(neu);
                      }}
                    />
                    <span>{a.text}</span>
                  </label>
                </td>
                <td className="rechts">{aufraeumen?.[a.art] ?? '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="knopfpaar">
          <button type="button" title="Die Zahlen neu ermitteln" onClick={() => void neuZaehlen()} disabled={zaehlStand === 'zaehlt'}>
            {zaehlStand === 'zaehlt' ? 'Wird gezählt …' : 'Neu zählen'}
          </button>
          <button type="button" className="gefahrknopf" title="Die angehakten Punkte endgültig löschen; vorher kommt eine Rückfrage" onClick={() => void aufraeumenAusfuehren()} disabled={arbeitet}>
            Ausgewählte aufräumen ({AUFRAEUMEN_ARTEN.filter((a) => auswahl.has(a.art)).reduce((n, a) => n + (aufraeumen?.[a.art] ?? 0), 0)})
          </button>
          {zaehlStand instanceof Date && (
            <span className="hinweis zaehlstand">
              {(() => {
                const gesamt = AUFRAEUMEN_ARTEN.reduce((n, a) => n + (aufraeumen?.[a.art] ?? 0), 0);
                const um = zaehlStand.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                return gesamt === 0
                  ? `Gezählt um ${um}: Zurzeit ist nichts aufzuräumen.`
                  : `Gezählt um ${um}: ${gesamt} ${gesamt === 1 ? 'Eintrag' : 'Einträge'} aufzuräumen.`;
              })()}
            </span>
          )}
        </div>
      </section>

      <section className="block" ref={neuPflicht.bereich}>
        <h2>Neuer Verein</h2>
        <div className="felder">
          <label className="feld l">
            <span>Name</span>
            <input
              required
              value={name}
              placeholder="z. B. Billardverein Musterstadt"
              onChange={(e) => {
                setName(e.target.value);
                if (!adresseVonHand) setAdresse(adresseAusName(e.target.value));
              }}
            />
          </label>
          <label className="feld">
            <span>Kurzname</span>
            <input value={kurzname} placeholder="leer = wie der Name" onChange={(e) => setKurzname(e.target.value)} />
          </label>
          <WebAdresseFeld
            wert={adresse}
            aendern={(neu) => {
              setAdresse(neu);
              setAdresseVonHand(true);
            }}
            hinweis="Wird aus dem Namen erzeugt. Nur Kleinbuchstaben, Ziffern und Bindestrich."
          />
          <label className="feld l">
            <span>E-Mail des Vereins-Administrators</span>
            <input type="email" value={adminMail} placeholder="optional, z. B. name@verein.de" onChange={(e) => setAdminMail(e.target.value)} />
            <small>Bekommt beim Anlegen gleich eine Einladung mit Anmeldelink. Gibt es zu der Adresse schon ein Konto, bekommt es die Rolle und eine Hinweis-Mail.</small>
          </label>
        </div>
        <label className="ankreuz">
          <input type="checkbox" checked={istTest} onChange={(e) => setIstTest(e.target.checked)} />
          <span>
            Test-Verein
            <small>Taucht später in keiner Statistik auf und lässt sich mit Beispieldaten zurücksetzen.</small>
          </span>
        </label>
        <div className="knopfpaar">
          <button
            type="button"
            title={
              adminMail.trim()
                ? `Den Verein anlegen und ${adminMail.trim()} als Vereins-Administrator einladen`
                : 'Den Verein anlegen; den Vereins-Administrator lädst du später in der Vereinsliste ein'
            }
            onClick={() => void vereinAnlegen()}
            disabled={arbeitet}
          >
            {arbeitet ? 'Wird angelegt …' : adminMail.trim() ? 'Verein anlegen und einladen' : 'Verein anlegen'}
          </button>
          <Pflichthinweis hinweis={neuPflicht.hinweis} />
        </div>
      </section>

      <section className="block">
        <h2>Super-Admins</h2>
        <ul className="schlicht">
          {superAdmins.map((k) => (
            <li key={k.id} className="zeile">
              <span>
                {k.email}
                {k.id === benutzer?.id ? ' (du)' : ''}
                {zweifaktor[k.id] !== undefined && (
                  <small className="hinweis">
                    {' '}
                    {zweifaktor[k.id] === 0
                      ? 'Zwei-Faktor noch nicht eingerichtet'
                      : `Zwei-Faktor: ${zweifaktor[k.id]} ${zweifaktor[k.id] === 1 ? 'Gerät' : 'Geräte'}`}
                  </small>
                )}
              </span>
              <button type="button" className="klein gefahrknopf" title="Die Rechte als Super-Admin entziehen" onClick={() => void superAdminSetzen(k.email ?? '', false)}>
                Entziehen
              </button>
            </li>
          ))}
        </ul>
        <div className="zeile" ref={adminPflicht.bereich}>
          <input
            type="email"
            required
            aria-label="E-Mail eines vorhandenen Kontos"
            placeholder="E-Mail eines vorhandenen Kontos"
            value={neuerAdmin}
            onChange={(e) => setNeuerAdmin(e.target.value)}
          />
          <button
            type="button"
            title="Dieses Konto zum Super-Admin machen. Es muss schon ein Konto sein."
            onClick={() => {
              if (adminPflicht.pruefen()) void superAdminSetzen(neuerAdmin.trim(), true);
            }}
          >
            Zum Super-Admin machen
          </button>
          <Pflichthinweis hinweis={adminPflicht.hinweis} ohneLegende />
        </div>
        <p className="hinweis">Nur vorhandene Konten; wer noch keines hat, meldet sich zuerst einmal an oder wird in einen Verein eingeladen. Neue Super-Admins richten beim ersten Öffnen der Konsole ihre Zwei-Faktor-Anmeldung ein; bis dahin haben sie dort keinen Zugriff.</p>
      </section>

      <section className="block">
        <h2>Trainingsspiele</h2>
        <label className="ankreuz" title="Wirkt sofort, Speichern ist nicht nötig. Tablets übernehmen es beim nächsten Öffnen.">
          <input
            type="checkbox"
            checked={offlineTraining === true}
            disabled={offlineTraining === null || arbeitet}
            onChange={(e) => void offlineTrainingSchalten(e.target.checked)}
          />
          <span>
            Auch in den Offline-Scoreboards anzeigen
            <small>
              Gilt für alle Tablets mit den Offline-Scoreboards, unabhängig von den Vereinen. Ohne Haken fehlt dort der Knopf
              „Training“. Tablets übernehmen es beim nächsten Öffnen mit Internet.
            </small>
          </span>
        </label>
        {testfassung && (
          <p className="hinweis">Testfassung: Dieser Schalter wirkt hier nicht. Für die Offline-Scoreboards zählt nur der auf app.cuedesk.de.</p>
        )}
      </section>

      <section className="block">
        <h2>Protokoll</h2>
        {protokoll.length === 0 ? (
          <p className="hinweis">Noch keine Einträge.</p>
        ) : (
          <table className="tabelle kompakt">
            <tbody>
              {protokoll.map((p) => (
                <tr key={p.id}>
                  <td>{zeit(p.zeit)}</td>
                  <td>
                    {AKTION_TEXT[p.aktion] ?? p.aktion}
                    {p.aktion === 'vereinsadmin_entfernt' && typeof p.details.email === 'string' && (
                      <small className="hinweis"> · {p.details.email}</small>
                    )}
                    {p.aktion === 'verein_geaendert' && <small className="hinweis"> · {aenderungText(p.details) || 'keine Änderung'}</small>}
                  </td>
                  <td>
                    {vereinName(p.verein_id) ||
                      (typeof p.details.name === 'string' ? p.details.name : '') ||
                      (typeof p.details.email === 'string' ? p.details.email : '')}
                  </td>
                  <td className="hinweis">{email(p.benutzer_id)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {rueckfrage}
    </div>
  );
}
