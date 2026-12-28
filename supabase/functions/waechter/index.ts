// Serverfunktion "waechter"
//
// Prueft jeden Morgen Sicherung, naechtliches Rating, die uebrigen naechtlichen
// Aufgaben und die Groesse der Datenbank und schickt bei Problemen eine Mail
// an KONTAKT_AN. Regeln und Mailtexte stehen in pruefung.ts.
//
// Aufgerufen vom Zeitplan (waechter_nachts(), mit dem Dienstschluessel) und aus
// der Konsole ("Probemail senden", nur Super-Admins).
//
// Jede Pruefung steht in system_ereignisse (art "waechter"), jede Mail auch
// (art "waechter_mail"; text: Merkmal des gemeldeten Standes, "probe" oder bei
// Misserfolg der Grund).
//
// Secrets wie bei "kontakt": SMTP_HOST, SMTP_USER, SMTP_PASS, KONTAKT_AN; im
// Test-Projekt zusaetzlich MAIL_KENNUNG.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import nodemailer from 'npm:nodemailer@6.9.16';
import { faelligeMail, mailText, merkmal, pruefen } from './pruefung.ts';
import type { Lage } from './pruefung.ts';

const KOPFZEILEN = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

function antwort(inhalt: unknown, status = 200) {
  return new Response(JSON.stringify(inhalt), { status, headers: KOPFZEILEN });
}

Deno.serve(async (anfrage) => {
  try {
    return await bearbeiten(anfrage);
  } catch (e) {
    console.error(e);
    return antwort({ fehler: 'Die Überwachung ist mit einem Fehler abgebrochen.' }, 500);
  }
});

// Zeitplan: Der Schluessel muss die Lage lesen koennen; das darf nur die
// Dienstrolle. Ein Textvergleich reicht nicht (zwei Schreibweisen, siehe rating).
async function istDienst(url: string, zeichen: string): Promise<boolean> {
  if (!zeichen) return false;
  if (zeichen === Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) return true;
  const { error } = await createClient(url, zeichen, { auth: { persistSession: false } }).rpc('waechter_lage');
  return !error;
}

async function istSuperAdmin(url: string, anmeldung: string): Promise<boolean> {
  const { data } = await createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: anmeldung } }
  }).rpc('ist_systemadmin');
  return data === true;
}

async function senden(betreff: string, text: string, kennung: string): Promise<string | null> {
  const host = Deno.env.get('SMTP_HOST');
  const benutzer = Deno.env.get('SMTP_USER');
  const passwort = Deno.env.get('SMTP_PASS');
  const an = Deno.env.get('KONTAKT_AN');
  if (!host || !benutzer || !passwort || !an) {
    return 'Secrets für den Mailversand fehlen (SMTP_HOST, SMTP_USER, SMTP_PASS, KONTAKT_AN).';
  }
  try {
    const versand = nodemailer.createTransport({ host, port: 465, secure: true, auth: { user: benutzer, pass: passwort } });
    await versand.sendMail({
      from: { name: kennung ? `CueDesk-${kennung.charAt(0).toUpperCase()}${kennung.slice(1).toLowerCase()}` : 'CueDesk', address: benutzer },
      to: an,
      subject: `${kennung ? `[${kennung}] ` : ''}${betreff}`,
      text
    });
    return null;
  } catch (e) {
    return `Versand fehlgeschlagen: ${(e as Error).message}`.slice(0, 500);
  }
}

async function bearbeiten(anfrage: Request): Promise<Response> {
  if (anfrage.method === 'OPTIONS') return new Response('ok', { headers: KOPFZEILEN });
  if (anfrage.method !== 'POST') return antwort({ fehler: 'Nur POST' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anmeldung = anfrage.headers.get('Authorization') ?? '';
  const vomZeitplan = await istDienst(url, anmeldung.replace('Bearer ', '').trim());
  if (!vomZeitplan && !(await istSuperAdmin(url, anmeldung))) return antwort({ fehler: 'Das darf nur ein Super-Admin.' }, 403);

  const dienst = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data, error } = await dienst.rpc('waechter_lage');
  if (error || !data) return antwort({ fehler: `Der Stand ließ sich nicht lesen: ${error?.message ?? 'keine Daten'}` }, 500);

  const lage = data as Lage;
  const jetzt = new Date();
  const kennung = (Deno.env.get('MAIL_KENNUNG') ?? '').trim();
  const punkte = pruefen(lage, jetzt, kennung !== '');
  const stand = merkmal(punkte);
  const art = vomZeitplan ? faelligeMail(stand, lage.letzte_mail, jetzt) : 'probe';

  const { error: schreibFehler } = await dienst
    .from('system_ereignisse')
    .insert({ art: 'waechter', erfolg: stand === 'ok', text: stand });
  if (schreibFehler) console.error(schreibFehler);
  if (!art) return antwort({ stand, mail: null });

  const { betreff, text } = mailText(art, punkte);
  const fehler = await senden(betreff, text, kennung);
  const { error: mailFehler } = await dienst
    .from('system_ereignisse')
    .insert({ art: 'waechter_mail', erfolg: !fehler, text: fehler ?? (art === 'probe' ? 'probe' : stand) });
  if (mailFehler) console.error(mailFehler);
  if (fehler) return antwort({ fehler }, 502);
  return antwort({ stand, mail: art });
}
