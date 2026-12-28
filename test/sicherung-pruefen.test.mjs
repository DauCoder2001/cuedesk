import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { fehlerstelle, ohneCron, rechteImAuszug, sollAusMigrationen, zeilenImAuszug } from '../skripte/sicherung-pruefen.mjs';

describe('Sicherung pruefen', () => {
  it('zaehlt Zeilen, auch mit Klammern, Anfuehrungszeichen und Umbruechen im Text', () => {
    const sql = `SET session_replication_role = replica;

--
-- Data for Name: vereine; Type: TABLE DATA; Schema: public; Owner: postgres
--

INSERT INTO "public"."vereine" ("id", "name") VALUES
\t(1, 'BC ''Muster'' (e.V.); VALUES ('),
\t(2, 'zwei
\t(Zeilen), -- kein Kommentar
INSERT INTO "public"."falsch" VALUES (9);'),
\t(3, '{"a": "(b)"}');


--
-- Data for Name: leer; Type: TABLE DATA; Schema: public; Owner: postgres
--

INSERT INTO "auth"."users" ("id") OVERRIDING SYSTEM VALUE VALUES
\t('x');
SELECT pg_catalog.setval('"public"."a_id_seq"', 5, true);
`;
    expect([...zeilenImAuszug(sql)]).toEqual([['public.vereine', 3], ['public.leer', 0], ['auth.users', 1]]);
  });

  it('laesst nur das Schema cron weg', () => {
    const vorn = `INSERT INTO "public"."t" ("a") VALUES\n\t('INSERT INTO "cron"."job"; x');`;
    const cron = `\nINSERT INTO "cron"."job" ("jobid", "command") VALUES\n\t(1, 'select f(); --'),\n\t(2, 'b');`;
    const folge = `\nSELECT pg_catalog.setval('"cron"."jobid_seq"', 4, true);`;
    const hinten = `\nSELECT pg_catalog.setval('"public"."t_id_seq"', 7, true);\nRESET ALL;\n`;
    expect(ohneCron(vorn + cron + folge + hinten)).toBe(vorn + hinten);
  });

  it('liest die Rechte von anon und authenticated', () => {
    const sql = `GRANT ALL ON FUNCTION "public"."f"("p" "uuid") TO "anon";
GRANT SELECT,INSERT ON TABLE "public"."t" TO "authenticated";
GRANT ALL ON TABLE "public"."t" TO "service_role";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
`;
    expect([...rechteImAuszug(sql)]).toEqual([
      'anon FUNCTION f EXECUTE', 'authenticated TABLE t SELECT', 'authenticated TABLE t INSERT'
    ]);
  });

  it('nennt bei Fehlern Nummer und Tabelle, aber keinen Inhalt', () => {
    const sql = `INSERT INTO "public"."personen" ("id", "name") VALUES\n\t(1, 'Geheim'),\n\t(1, 'Geheim');\n`;
    const text = fehlerstelle('psql:daten.sql:3: ERROR:  23505', sql);
    expect(text).toBe('Fehler 23505 in Zeile 3 bei INSERT INTO "public"."personen"');
    expect(fehlerstelle('psql: error: Name Geheim', sql)).not.toContain('Geheim');
  });

  it('zurueckspielen-nachher.sql deckt alle Ausloeser und Zeitplaene der Migrationen ab', () => {
    const alle = readdirSync('supabase/migrations').filter((d) => d.endsWith('.sql'))
      .map((d) => readFileSync(`supabase/migrations/${d}`, 'utf8')).join('\n');
    const soll = sollAusMigrationen(alle);
    const nachher = sollAusMigrationen(readFileSync('skripte/zurueckspielen-nachher.sql', 'utf8'));
    expect(soll.ausloeser).toEqual(['anmeldung_mitschreiben', 'email_mitschreiben', 'neues_konto']);
    expect(soll.echtzeit).toEqual(['chat_beitraege', 'live_stand', 'partien', 'turniere']);
    expect(nachher.ausloeser).toEqual(soll.ausloeser);
    expect(nachher.zeitplaene).toEqual(soll.zeitplaene);
    expect(soll.zeitplaene).toHaveLength(5);
  });
});
