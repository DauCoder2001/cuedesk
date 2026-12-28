// Serverfunktion "rating"
//
// Rechnet das Vereins-Rating und schreibt eine Momentaufnahme in rating_stand.
// Aufgerufen wird sie von der Oberflaeche ("Jetzt neu berechnen"), nach dem
// Abschluss eines Turniers und einmal nachts ueber einen Zeitplan.
//
// Die Rechenlogik liegt in rating.ts und ist eine Kopie von src/rating.ts.
// Ein Test (test/rating-serverkopie.test.ts) wacht darueber, dass beide
// Dateien gleich bleiben.
//
// Rechte: Vereins-Administrator, Sportwart oder Turnierleiter des Vereins.
// Zeitplaene melden sich stattdessen mit dem Dienstschluessel.
//
// Das Ergebnis des naechtlichen Laufs steht danach in system_ereignisse
// (art "rating"): Der Zeitplan selbst weiss nur, dass er die Rechnung
// angestossen hat. Konsole und Ueberwachung ("waechter") lesen es dort.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import { berechnen, GESAMT } from './rating.ts';
import type { RatingPartie } from './rating.ts';

const KOPFZEILEN = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

// 14.1 wird nicht ueber Racks gerechnet und bleibt deshalb aussen vor.
const DISZIPLINEN = ['8-ball', '9-ball', '10-ball', 'multi-ball'];

function antwort(inhalt: unknown, status = 200) {
  return new Response(JSON.stringify(inhalt), { status, headers: KOPFZEILEN });
}

function heute() {
  return new Date().toISOString().slice(0, 10);
}

// Rolle aus einem JWT lesen, ohne ihn zu pruefen (das macht danach der Server).
function rolleImJwt(zeichen: string): string | null {
  const teile = zeichen.split('.');
  if (teile.length !== 3) return null;
  try {
    const nutzlast = JSON.parse(atob(teile[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof nutzlast.role === 'string' ? nutzlast.role : null;
  } catch {
    return null;
  }
}

// Ist das mitgeschickte Zeichen ein Dienstschluessel? Ein Textvergleich mit
// der Umgebung der Funktion reicht nicht: Supabase kennt zwei Schreibweisen
// (JWT und sb_secret_...), und die Umgebung enthaelt nicht zwingend dieselbe
// wie das Dashboard. Deshalb wird die Wirkung geprueft: Der Schluessel muss
// eine Aktion ausfuehren koennen, die nur mit Dienstrechten gelingt.
async function istDienstschluessel(url: string, zeichen: string): Promise<boolean> {
  const moeglich = zeichen.startsWith('sb_secret_') || rolleImJwt(zeichen) === 'service_role';
  if (!moeglich) return false;
  try {
    const probe = createClient(url, zeichen, { auth: { persistSession: false } });
    const { error } = await probe.auth.admin.listUsers({ page: 1, perPage: 1 });
    return !error;
  } catch {
    return false;
  }
}

Deno.serve(async (anfrage) => {
  const lauf = { nachts: false };
  let ergebnis: Response;
  try {
    ergebnis = await bearbeiten(anfrage, lauf);
  } catch (e) {
    console.error(e);
    ergebnis = antwort({ fehler: `Abgebrochen: ${(e as Error).message}` }, 500);
  }
  if (lauf.nachts) {
    const inhalt = await ergebnis.clone().json();
    const { error } = await createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
      .from('system_ereignisse')
      .insert({
        art: 'rating',
        erfolg: ergebnis.ok,
        text: ergebnis.ok ? `Vereine: ${inhalt.vereine.length}` : String(inhalt.fehler).slice(0, 300)
      });
    if (error) console.error(error);
  }
  return ergebnis;
});

async function bearbeiten(anfrage: Request, lauf: { nachts: boolean }): Promise<Response> {
  if (anfrage.method === 'OPTIONS') return new Response('ok', { headers: KOPFZEILEN });
  if (anfrage.method !== 'POST') return antwort({ fehler: 'Nur POST' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonSchluessel = Deno.env.get('SUPABASE_ANON_KEY')!;
  const dienstSchluessel = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

  const anmeldung = anfrage.headers.get('Authorization') ?? '';
  const zeichen = anmeldung.replace('Bearer ', '').trim();
  const vomZeitplan = zeichen === dienstSchluessel || (await istDienstschluessel(url, zeichen));

  let daten: { verein_id?: string; stichtag?: string } = {};
  try {
    daten = await anfrage.json();
  } catch {
    daten = {};
  }

  const alsDienst = createClient(url, dienstSchluessel);

  // Welche Vereine? Ein Zeitplan ohne Angabe rechnet alle.
  let vereine: string[] = [];
  if (daten.verein_id) {
    vereine = [daten.verein_id];
  } else if (vomZeitplan) {
    lauf.nachts = true;
    const { data, error } = await alsDienst.from('vereine').select('id').eq('aktiv', true);
    if (error) return antwort({ fehler: error.message }, 400);
    vereine = (data ?? []).map((zeile: { id: string }) => zeile.id);
  } else {
    return antwort({ fehler: 'Verein fehlt' }, 400);
  }

  // Rechte pruefen, wenn der Aufruf aus der Oberflaeche kommt
  if (!vomZeitplan) {
    if (!anmeldung) return antwort({ fehler: 'Nicht angemeldet' }, 401);
    const alsBenutzer = createClient(url, anonSchluessel, {
      global: { headers: { Authorization: anmeldung } }
    });
    const { data: konto } = await alsBenutzer.auth.getUser();
    if (!konto?.user) return antwort({ fehler: 'Nicht angemeldet' }, 401);
    const { data: darf } = await alsBenutzer.rpc('hat_rolle', {
      p_verein: vereine[0],
      p_rollen: ['vereinsadmin', 'sportwart', 'turnierleiter']
    });
    if (!darf) return antwort({ fehler: 'Keine Berechtigung' }, 403);
  }

  const stichtag = daten.stichtag ?? heute();
  const bericht: Record<string, unknown>[] = [];

  for (const vereinId of vereine) {
    // Einstellungen
    const { data: einst, error: fehlerEinst } = await alsDienst
      .from('rating_einstellungen')
      .select('*')
      .eq('verein_id', vereinId)
      .maybeSingle();
    if (fehlerEinst) return antwort({ fehler: fehlerEinst.message }, 400);

    // Gewertete Partien (die Ansicht filtert Einzelspiele und Gaeste heraus)
    const { data: partienRoh, error: fehlerPartien } = await alsDienst
      .from('rating_partien')
      .select('datum, disziplin, spieler_a, spieler_b, racks_a, racks_b')
      .eq('verein_id', vereinId);
    if (fehlerPartien) return antwort({ fehler: fehlerPartien.message }, 400);

    const partien: RatingPartie[] = (partienRoh ?? [])
      .map((p: {
        datum: string;
        disziplin: string;
        spieler_a: string;
        spieler_b: string;
        racks_a: number;
        racks_b: number;
      }) => ({
        datum: p.datum,
        disziplin: p.disziplin,
        a: p.spieler_a,
        b: p.spieler_b,
        wa: p.racks_a,
        wb: p.racks_b
      }))
      .filter((p) => p.wa + p.wb > 0 && p.a !== p.b);

    // Startwerte und ausgeblendete Spieler
    const { data: intern, error: fehlerIntern } = await alsDienst
      .from('personen_intern')
      .select('person_id, rating_startwert')
      .eq('verein_id', vereinId)
      .not('rating_startwert', 'is', null);
    if (fehlerIntern) return antwort({ fehler: fehlerIntern.message }, 400);

    const startwerte: Record<string, number> = {};
    (intern ?? []).forEach((zeile: { person_id: string; rating_startwert: number }) => {
      startwerte[zeile.person_id] = zeile.rating_startwert;
    });

    const { data: personen, error: fehlerPersonen } = await alsDienst
      .from('personen')
      .select('id, status, rating_ausgeblendet')
      .eq('verein_id', vereinId);
    if (fehlerPersonen) return antwort({ fehler: fehlerPersonen.message }, 400);

    const ausgeblendet = (personen ?? [])
      .filter((p: { rating_ausgeblendet: boolean; status: string }) =>
        p.rating_ausgeblendet || p.status === 'gast'
      )
      .map((p: { id: string }) => p.id);

    const ergebnis = berechnen({
      partien,
      startwerte,
      stichtag,
      disziplinen: DISZIPLINEN,
      ausgeblendet,
      einstellungen: einst
        ? {
            zeitraum: einst.zeitraum_monate,
            mindestRacks: einst.mindest_racks,
            rueckgriff: einst.rueckgriff_monate,
            gewicht: einst.gewicht,
            vereinsschnitt: einst.vereinsschnitt
          }
        : undefined
    });

    // Momentaufnahme schreiben
    const zeilen: Record<string, unknown>[] = [];
    for (const [ansicht, inhalt] of Object.entries(ergebnis.ansichten)) {
      for (const [personId, wert] of Object.entries(inhalt.werte)) {
        zeilen.push({
          verein_id: vereinId,
          stichtag,
          disziplin: ansicht === GESAMT ? 'gesamt' : ansicht,
          person_id: personId,
          wert: wert.rating,
          racks: wert.racks,
          quelle: wert.status
        });
      }
    }

    if (zeilen.length > 0) {
      const { error } = await alsDienst
        .from('rating_stand')
        .upsert(zeilen, { onConflict: 'verein_id,stichtag,disziplin,person_id' });
      if (error) return antwort({ fehler: error.message }, 400);
    }

    bericht.push({
      verein_id: vereinId,
      stichtag,
      partien: partien.length,
      spieler: Object.keys(ergebnis.ansichten[GESAMT].werte).length,
      zeilen: zeilen.length
    });
  }

  return antwort({ stand: 'fertig', stichtag, vereine: bericht });
}
