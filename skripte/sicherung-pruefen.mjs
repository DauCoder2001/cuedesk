// Spielt einen entschluesselten Auszug in eine leere Wegwerf-Datenbank ein und
// vergleicht das Ergebnis mit dem Auszug (Workflow sicherung-pruefen.yml).
//
//   node skripte/sicherung-pruefen.mjs <Ordner mit schema.sql, daten.sql>
//
// Fuer den Ernstfall legt dieser Aufruf nur daten-ohne-cron.sql in den Ordner:
//
//   node skripte/sicherung-pruefen.mjs --nur-vorbereiten <Ordner>
//
// Laeuft nur gegen eine Datenbank auf demselben Rechner (LOKALE_DB unten).
//
// Das Protokoll ist oeffentlich: nie Inhalte, Namen oder Zeilenzahlen
// ausgeben. Von Datenbankfehlern erscheinen nur Fehlernummer und Tabelle.

import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LOKALE_DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const wurzel = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Zeilen je Tabelle in daten.sql ("schema.tabelle" -> Anzahl), auch leere Tabellen. */
export function zeilenImAuszug(sql) {
  const tabellen = new Map();
  // Texte und Namen werden als Ganzes gelesen, damit Klammern darin nicht zaehlen
  const teile = /'[^']*'|INSERT INTO "([^"]+)"\."([^"]+)"|"[^"]*"|--[^\n]*|\bVALUES\b|[();]/g;
  let tabelle = null;
  let werte = false;
  let tiefe = 0;
  for (let t; (t = teile.exec(sql)); ) {
    const s = t[0];
    if (s.startsWith('--')) {
      const kopf = /^-- Data for Name: (.+?); Type: TABLE DATA; Schema: (.+?);/.exec(s);
      if (kopf && !tabellen.has(`${kopf[2]}.${kopf[1]}`)) tabellen.set(`${kopf[2]}.${kopf[1]}`, 0);
    } else if (t[1]) {
      tabelle = `${t[1]}.${t[2]}`;
      werte = false;
      tiefe = 0;
      if (!tabellen.has(tabelle)) tabellen.set(tabelle, 0);
    } else if (s === 'VALUES') {
      if (tabelle && tiefe === 0) werte = true;
    } else if (s === '(') {
      if (werte && tiefe === 0) tabellen.set(tabelle, tabellen.get(tabelle) + 1);
      tiefe++;
    } else if (s === ')') {
      tiefe--;
    } else if (s === ';') {
      tabelle = null;
      werte = false;
      tiefe = 0;
    }
  }
  return tabellen;
}

/**
 * daten.sql ohne das Schema cron. Der Auszug enthaelt die Zeitplaene, der
 * Benutzer postgres darf bei Supabase aber nicht in cron.job schreiben; das
 * Einspielen braeche dort ab. Die Zeitplaene legt zurueckspielen-nachher.sql an.
 */
export function ohneCron(sql) {
  const teile = /'[^']*'|INSERT INTO "cron"\.|"[^"]*"|--[^\n]*|;/g;
  let ergebnis = '';
  let anfang = 0;
  let cron = false;
  for (let t; (t = teile.exec(sql)); ) {
    if (t[0] === ';') {
      if (!cron) ergebnis += sql.slice(anfang, teile.lastIndex);
      anfang = teile.lastIndex;
      cron = false;
    } else if (t[0].startsWith('INSERT INTO') ||
        (t[0].startsWith(`'"cron".`) && sql.slice(0, t.index).endsWith('SELECT pg_catalog.setval('))) {
      cron = true;
    }
  }
  return ergebnis + sql.slice(anfang);
}

const ALLE_TABELLENRECHTE = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'];

/** Rechte von anon und authenticated laut schema.sql: "rolle art name recht". */
export function rechteImAuszug(sql) {
  const rechte = new Set();
  const zeile = /^GRANT ([A-Z, ]+) ON (TABLE|FUNCTION) "public"\."([^"]+)".* TO "(anon|authenticated)"/gm;
  for (const [, liste, art, name, rolle] of sql.matchAll(zeile)) {
    const einzeln = liste !== 'ALL' ? liste.split(',').map((r) => r.trim())
      : art === 'TABLE' ? ALLE_TABELLENRECHTE : ['EXECUTE'];
    for (const recht of einzeln) rechte.add(`${rolle} ${art} ${name} ${recht}`);
  }
  return rechte;
}

export const SQL_RECHTE = `
  select r.rolname || ' TABLE ' || c.relname || ' ' || a.privilege_type
    from pg_class c, aclexplode(c.relacl) a, pg_roles r
   where c.relnamespace = 'public'::regnamespace and c.relkind in ('r','p','v','m','f')
     and r.oid = a.grantee and r.rolname in ('anon','authenticated')
  union
  select r.rolname || ' FUNCTION ' || p.proname || ' ' || a.privilege_type
    from pg_proc p, aclexplode(p.proacl) a, pg_roles r
   where p.pronamespace = 'public'::regnamespace
     and r.oid = a.grantee and r.rolname in ('anon','authenticated')`;

/** Was laut Migrationen ausserhalb der Tabellen da sein muss. */
export function sollAusMigrationen(sql) {
  const namen = (muster) => [...new Set([...sql.matchAll(muster)].map((t) => t[1].toLowerCase()))].sort();
  const echtzeit = [...sql.matchAll(/^alter publication supabase_realtime add table ([^;]+);/gim)]
    .flatMap((t) => t[1].split(',').map((n) => n.trim().replace(/^public\./, '')));
  return {
    ausloeser: namen(/^create (?:or replace )?trigger (\w+)[^;]*? on auth\.users/gim),
    zeitplaene: namen(/^\s*(?:select|perform) cron\.schedule\('([^']+)'/gim),
    echtzeit: [...new Set(echtzeit)].sort()
  };
}

/** Fehlernummer und Zeile aus der psql-Ausgabe, ohne den Meldungstext. */
export function fehlerstelle(ausgabe, sql) {
  const t = /:(\d+): (?:ERROR|FATAL):\s+([0-9A-Z]{5})/.exec(ausgabe);
  if (!t) return 'Verbindung oder Aufruf gescheitert';
  const davor = sql.split('\n').slice(0, Number(t[1])).reverse();
  // Nur der Objektname, nie die Werte
  const anweisung = /^(?:INSERT INTO|CREATE (?:OR REPLACE )?[A-Z ]+?|ALTER [A-Z ]+?|GRANT [A-Z, ]+ ON [A-Z ]+?|REVOKE [A-Z, ]+ ON [A-Z ]+?)(?: IF NOT EXISTS| ONLY)? "[a-z0-9_-]+"(?:\."[a-z0-9_]+")?/;
  for (const zeile of davor) {
    const a = anweisung.exec(zeile);
    if (a) return `Fehler ${t[2]} in Zeile ${t[1]} bei ${a[0]}`;
  }
  return `Fehler ${t[2]} in Zeile ${t[1]}`;
}

function psql(...argumente) {
  return spawnSync('psql', [LOKALE_DB, '-X', '-q', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate', ...argumente],
    { encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 });
}

function abfrage(sql) {
  const e = psql('-A', '-t', '-c', sql);
  if (e.status !== 0) throw new Error(`Pruefabfrage gescheitert (${fehlerstelle(e.stderr, '')})`);
  return e.stdout.split('\n').filter(Boolean);
}

function vorbereiten(ordner) {
  const ziel = join(ordner, 'daten-ohne-cron.sql');
  writeFileSync(ziel, ohneCron(readFileSync(join(ordner, 'daten.sql'), 'utf8')));
  return ziel;
}

function hauptlauf(ordner) {
  const bericht = [];
  let fehler = false;
  const melden = (was, ergebnis) => {
    console.log(`${was.padEnd(58)} ${ergebnis}`);
    bericht.push(`| ${was} | ${ergebnis} |`);
  };
  const pruefen = (was, gut, einzelheiten = []) => {
    melden(was, gut ? 'ok' : 'FEHLER');
    if (gut) return;
    fehler = true;
    for (const e of einzelheiten) console.log(`    ${e}`);
  };
  const abschluss = () => {
    if (process.env.GITHUB_STEP_SUMMARY)
      appendFileSync(process.env.GITHUB_STEP_SUMMARY, `| Prüfung | Ergebnis |\n|---|---|\n${bericht.join('\n')}\n`);
    process.exit(fehler ? 1 : 0);
  };
  const einspielen = (was, datei) => {
    const e = psql('--single-transaction', '-f', datei);
    pruefen(was, e.status === 0, [fehlerstelle(e.stderr ?? '', readFileSync(datei, 'utf8'))]);
    if (e.status !== 0) abschluss();
  };

  const schemaDatei = join(ordner, 'schema.sql');
  const datenDatei = vorbereiten(ordner);
  const schema = readFileSync(schemaDatei, 'utf8');
  const migrationen = join(wurzel, 'supabase', 'migrations');
  const soll = sollAusMigrationen(readdirSync(migrationen).filter((d) => d.endsWith('.sql'))
    .map((d) => readFileSync(join(migrationen, d), 'utf8')).join('\n'));

  // konten.sql wird nicht gebraucht: daten.sql enthaelt das Schema auth schon,
  // beides zusammen gaebe doppelte Schluessel.
  einspielen('Vorbereitung (zurueckspielen-vorher.sql)', join(wurzel, 'skripte', 'zurueckspielen-vorher.sql'));
  einspielen('Aufbau eingespielt (schema.sql)', schemaDatei);
  einspielen('Daten und Konten eingespielt (daten.sql)', datenDatei);

  const tabellen = zeilenImAuszug(readFileSync(datenDatei, 'utf8'));
  const abweichend = [];
  for (const [name, anzahl] of tabellen) {
    const [s, t] = name.split('.');
    if (Number(abfrage(`select count(*) from "${s}"."${t}"`)[0]) !== anzahl) abweichend.push(name);
  }
  pruefen(`Zeilen: ${tabellen.size - abweichend.length} von ${tabellen.size} Tabellen vollstaendig`,
    tabellen.size > 0 && abweichend.length === 0, abweichend);
  pruefen('Konten und Vereine enthalten',
    ['auth.users', 'auth.identities', 'public.benutzer', 'public.vereine'].every((t) => tabellen.get(t) > 0));

  const ohneRls = abfrage(`select relname from pg_class where relnamespace = 'public'::regnamespace
    and relkind in ('r','p') and not relrowsecurity`);
  pruefen('Zugriffsregeln auf allen Tabellen aktiv', ohneRls.length === 0, ohneRls);

  const rechteSoll = rechteImAuszug(schema);
  const rechteIst = new Set(abfrage(SQL_RECHTE));
  pruefen('Rechte ohne und mit Anmeldung wie im Auszug',
    rechteSoll.size > 0 && rechteSoll.size === rechteIst.size && [...rechteSoll].every((r) => rechteIst.has(r)),
    [...[...rechteSoll].filter((r) => !rechteIst.has(r)).map((r) => `fehlt: ${r}`),
      ...[...rechteIst].filter((r) => !rechteSoll.has(r)).map((r) => `zu viel: ${r}`)]);

  const TEILE = [
    ['Echtzeit-Tabellen', soll.echtzeit,
      "select tablename from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public'"],
    ['Ausloeser an den Konten', soll.ausloeser,
      "select tgname from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal"],
    ['Naechtliche Aufgaben', soll.zeitplaene, 'select jobname from cron.job']
  ];
  const fehlend = (namen, sql) => {
    const da = new Set(abfrage(sql));
    return namen.filter((n) => !da.has(n));
  };
  for (const [was, namen, sql] of TEILE) {
    const weg = fehlend(namen, sql);
    melden(`${was}: ${namen.length - weg.length} von ${namen.length}`, weg.length ? 'wird nachgezogen' : 'ok');
  }
  melden('Migrationsverlauf und Tresor (nicht im Auszug)', 'von Hand');

  einspielen('Nacharbeiten (zurueckspielen-nachher.sql)', join(wurzel, 'skripte', 'zurueckspielen-nachher.sql'));
  for (const [was, namen, sql] of TEILE) {
    const weg = fehlend(namen, sql);
    pruefen(`Danach ${was}: ${namen.length - weg.length} von ${namen.length}`,
      namen.length > 0 && weg.length === 0, weg);
  }
  abschluss();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === '--nur-vorbereiten') console.log(vorbereiten(resolve(process.argv[3])));
  else hauptlauf(resolve(process.argv[2]));
}
