// Serverfunktion "einladung"
//
// Legt eine Einladung an und verschickt die Einladungsmail. Der Mailversand
// braucht den Dienstschluessel, deshalb laeuft er hier und nicht im Browser.
//
// Die Plattformpruefung (verify_jwt) ist ausgeschaltet, weil der Browser die
// Vorabfrage (OPTIONS) ohne Anmeldezeichen schickt und sie sonst abgewiesen
// wird. Die Funktion prueft das Anmeldezeichen selbst: ohne gueltiges Konto
// und ohne Einladungsrecht passiert nichts.
//
// Wer nicht Vereins-Administrator ist, darf nur die Rolle "mitglied" vergeben.
// Ausnahme: Ein Super-Admin ohne Rolle im Verein setzt dessen
// Vereins-Administrator ein - und nur diesen (docs/Mandanten.md, Phase 1).
//
// Hat die Adresse schon ein Konto, verschickt Supabase keine Einladung. Wer
// dadurch neu in den Verein kommt, bekommt von hier eine Hinweis-Mail
// (hinweis.ts). Secrets wie bei "kontakt": SMTP_HOST, SMTP_USER, SMTP_PASS; im
// Test-Projekt zusaetzlich MAIL_KENNUNG.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import nodemailer from 'npm:nodemailer@6.9.16';
import { erneuteEinladung } from './erneut.ts';
import { hinweisMail, hinweisNoetig, kontoVorhandenText, sichereAdresse } from './hinweis.ts';
import type { HinweisMail } from './hinweis.ts';

const KOPFZEILEN = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

type Anfrage = {
  verein_id: string;
  email: string;
  rollen?: string[];
  person_id?: string | null;
  neue_person?: { vorname: string; nachname: string; kuerzel?: string | null } | null;
  weiterleitung?: string;
};

function antwort(inhalt: unknown, status = 200) {
  return new Response(JSON.stringify(inhalt), { status, headers: KOPFZEILEN });
}

// Rollen, die das Konto zu dieser Adresse im Verein hat (0 auch ohne Konto)
async function rollenZahl(dienst: SupabaseClient, vereinId: string, email: string): Promise<number> {
  const { data: konto, error } = await dienst.from('benutzer').select('id').eq('email', email).maybeSingle();
  if (error) throw new Error(error.message);
  if (!konto) return 0;
  const { count, error: zaehlFehler } = await dienst
    .from('benutzer_rollen')
    .select('rolle', { count: 'exact', head: true })
    .eq('verein_id', vereinId)
    .eq('benutzer_id', konto.id);
  if (zaehlFehler) throw new Error(zaehlFehler.message);
  return count ?? 0;
}

// Der Zugang ist zu diesem Zeitpunkt schon vergeben: Ein Fehler hier darf die
// Einladung nicht scheitern lassen, er steht nur im Protokoll der Funktion.
async function hinweisSchicken(
  dienst: SupabaseClient,
  vereinId: string,
  email: string,
  rollenVorher: number,
  weiterleitung: string | undefined
): Promise<HinweisMail> {
  try {
    if (!hinweisNoetig(rollenVorher, await rollenZahl(dienst, vereinId, email))) return 'nicht_noetig';
    const host = Deno.env.get('SMTP_HOST');
    const benutzer = Deno.env.get('SMTP_USER');
    const passwort = Deno.env.get('SMTP_PASS');
    if (!host || !benutzer || !passwort) throw new Error('Secrets fuer den Mailversand fehlen');
    const { data: verein, error } = await dienst.from('vereine').select('name').eq('id', vereinId).single();
    if (error) throw new Error(error.message);
    const mail = hinweisMail(verein.name, sichereAdresse(weiterleitung), (Deno.env.get('MAIL_KENNUNG') ?? '').trim());
    const versand = nodemailer.createTransport({
      host,
      port: 465,
      secure: true,
      auth: { user: benutzer, pass: passwort },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000
    });
    await versand.sendMail({
      from: { name: mail.absender, address: benutzer },
      to: email,
      subject: mail.betreff,
      text: mail.text,
      html: mail.html
    });
    return 'verschickt';
  } catch (e) {
    console.error('Hinweis-Mail:', (e as Error).message);
    return 'fehler';
  }
}

Deno.serve(async (anfrage) => {
  if (anfrage.method === 'OPTIONS') return new Response('ok', { headers: KOPFZEILEN });
  if (anfrage.method !== 'POST') return antwort({ fehler: 'Nur POST' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonSchluessel = Deno.env.get('SUPABASE_ANON_KEY')!;
  const dienstSchluessel = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const anmeldung = anfrage.headers.get('Authorization');
  if (!anmeldung) return antwort({ fehler: 'Nicht angemeldet' }, 401);

  let daten: Anfrage;
  try {
    daten = await anfrage.json();
  } catch {
    return antwort({ fehler: 'Ungueltige Anfrage' }, 400);
  }

  const email = (daten.email ?? '').trim().toLowerCase();
  if (!email.includes('@') || !daten.verein_id) {
    return antwort({ fehler: 'E-Mail-Adresse und Verein sind noetig' }, 400);
  }

  const alsBenutzer = createClient(url, anonSchluessel, {
    global: { headers: { Authorization: anmeldung } }
  });

  const { data: konto } = await alsBenutzer.auth.getUser();
  if (!konto?.user) return antwort({ fehler: 'Nicht angemeldet' }, 401);

  const { data: darf } = await alsBenutzer.rpc('darf_einladen', { p_verein: daten.verein_id });
  const { data: istSuperAdmin } = await alsBenutzer.rpc('ist_systemadmin');
  if (!darf && !istSuperAdmin) return antwort({ fehler: 'Keine Berechtigung zum Einladen' }, 403);
  const alsSuperAdmin = !darf && istSuperAdmin === true;
  if (alsSuperAdmin && (daten.neue_person || daten.person_id)) {
    return antwort({ fehler: 'Spieler ordnet der Verein selbst zu, nicht der Super-Admin.' }, 400);
  }

  const { data: istAdmin } = await alsBenutzer.rpc('hat_rolle', {
    p_verein: daten.verein_id,
    p_rollen: ['vereinsadmin']
  });

  const gewuenschte = daten.rollen?.length ? daten.rollen : ['mitglied'];
  const rollen = istAdmin ? gewuenschte : alsSuperAdmin ? ['vereinsadmin'] : ['mitglied'];

  let personId = daten.person_id ?? null;
  if (!personId && daten.neue_person) {
    const { data: person, error: personFehler } = await alsBenutzer
      .from('personen')
      .insert({
        verein_id: daten.verein_id,
        vorname: daten.neue_person.vorname,
        nachname: daten.neue_person.nachname,
        kuerzel: daten.neue_person.kuerzel ?? null
      })
      .select('id')
      .single();
    if (personFehler) return antwort({ fehler: personFehler.message }, 400);
    personId = person.id;
  }

  // Vor dem Anlegen zaehlen: Der Trigger vergibt die Rollen sofort
  const alsDienst = createClient(url, dienstSchluessel);
  let rollenVorher: number;
  try {
    rollenVorher = await rollenZahl(alsDienst, daten.verein_id, email);
  } catch (e) {
    return antwort({ fehler: (e as Error).message }, 400);
  }

  const { error: einladungsFehler } = await alsBenutzer
    .from('einladungen')
    .insert({ verein_id: daten.verein_id, email, rollen, person_id: personId });

  if (einladungsFehler) {
    if (!einladungsFehler.message.includes('duplicate key')) {
      return antwort({ fehler: einladungsFehler.message }, 400);
    }
    // Schon einmal eingeladen: die alte Einladung in einem Schritt aendern. Das
    // Recht dazu und die Rollen sind oben geprueft; der Dienstschluessel ist
    // noetig, weil Sportwarte Einladungen anlegen, aber nicht aendern duerfen.
    const { data: alt, error: altFehler } = await alsDienst
      .from('einladungen')
      .select('id, rollen, person_id, angenommen_am')
      .eq('verein_id', daten.verein_id)
      .eq('email', email)
      .single();
    if (altFehler) return antwort({ fehler: altFehler.message }, 400);
    const { error: aendernFehler } = await alsDienst
      .from('einladungen')
      .update({ ...erneuteEinladung(alt, rollen, personId), angenommen_am: null, erstellt_am: new Date().toISOString() })
      .eq('id', alt.id);
    if (aendernFehler) return antwort({ fehler: aendernFehler.message }, 400);

    // Beim Anlegen vergibt ein Trigger die Rollen, beim Aendern nicht
    const { data: vorhanden, error: kontoFehler } = await alsDienst
      .from('benutzer')
      .select('id')
      .eq('email', email)
      .maybeSingle();
    if (kontoFehler) return antwort({ fehler: kontoFehler.message }, 400);
    if (vorhanden) {
      const { error: rollenFehler } = await alsDienst.rpc('einladungen_uebernehmen', {
        p_benutzer: vorhanden.id,
        p_email: email
      });
      if (rollenFehler) return antwort({ fehler: rollenFehler.message }, 400);
    }
  }

  const { error: mailFehler } = await alsDienst.auth.admin.inviteUserByEmail(email, {
    redirectTo: daten.weiterleitung
  });

  if (mailFehler) {
    const text = mailFehler.message.toLowerCase();
    if (text.includes('already') || text.includes('registered')) {
      const hinweis = await hinweisSchicken(alsDienst, daten.verein_id, email, rollenVorher, daten.weiterleitung);
      return antwort({ stand: 'konto_vorhanden', hinweis, meldung: kontoVorhandenText(hinweis) });
    }
    return antwort({ fehler: mailFehler.message }, 400);
  }

  return antwort({ stand: 'verschickt', meldung: 'Einladung verschickt.' });
});
