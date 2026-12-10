-- Oeffentlicher Link: Partien einer verdeckten Liga-Aufstellung werden nicht
-- ausgeliefert (auch nicht die Namen ihrer Spieler); Reihenfolge der
-- Gruppenrunden und gestartete Liga-Runden kommen mit, damit "Als Naechstes"
-- dieselbe Liste zeigt wie der Fernseher.
\set ON_ERROR_STOP 1
begin;
\ir _vorbereitung.sql

do $$
declare
  v_verein uuid := pg_temp.id('verein');
  v_schl   text := md5(random()::text) || md5(clock_timestamp()::text);
  v_t      uuid;
  v_a      uuid;
  v_b      uuid;
  v_c      uuid;
  r        jsonb;
begin
  insert into public.personen (verein_id, vorname, nachname, status) values (v_verein, 'Heim', 'Eins', 'mitglied') returning id into v_a;
  insert into public.personen (verein_id, vorname, nachname, status) values (v_verein, 'Gast', 'Verdeckt', 'mitglied') returning id into v_b;
  insert into public.personen (verein_id, vorname, nachname, status) values (v_verein, 'Gast', 'Offen', 'mitglied') returning id into v_c;
  insert into public.turniere (verein_id, name, datum, status, modus, einstellungen)
  values (v_verein, 'Probe Spieltag', current_date, 'laeuft', 'liga',
          '{"reihenfolge": "verteilt", "liga": {"verdeckt": {"hin": {"gast": true}}, "gestartet": {"hin": true, "rueck": false}}}')
  returning id into v_t;
  -- Runde 1 (hin) verdeckt, Runde 2 (rueck) offen
  insert into public.partien (verein_id, turnier_id, datum, spieler_a, spieler_b, runde, paarung, status)
  values (v_verein, v_t, current_date, v_a, v_b, 1, 1, 'geplant'),
         (v_verein, v_t, current_date, v_a, v_c, 2, 1, 'geplant');
  insert into public.oeffentliche_links (turnier_id, verein_id, schluessel, gueltig_bis) values (v_t, v_verein, v_schl, now() + interval '1 day');

  perform pg_temp.als(null);
  r := public.oeffentliche_ansicht(v_schl);
  perform pg_temp.erwarte(jsonb_array_length(r -> 'partien') = 1, 'nur die Partie der offenen Runde');
  perform pg_temp.erwarte((r -> 'partien' -> 0 ->> 'runde')::int = 2, 'die offene Partie ist die der Runde 2');
  perform pg_temp.erwarte(not ((r -> 'namen') ? md5(v_schl || v_b::text)), 'Name aus der verdeckten Aufstellung fehlt');
  perform pg_temp.erwarte((r -> 'namen') ? md5(v_schl || v_c::text), 'Name aus der offenen Runde ist da');
  perform pg_temp.erwarte(r -> 'turniere' -> 0 -> 'einstellungen' ->> 'reihenfolge' = 'verteilt', 'Reihenfolge kommt mit');
  perform pg_temp.erwarte(r -> 'turniere' -> 0 -> 'einstellungen' -> 'liga' -> 'gestartet' ->> 'rueck' = 'false', 'gestartete Runden kommen mit');
  perform pg_temp.erwarte(not ((r -> 'turniere' -> 0 -> 'einstellungen' -> 'liga') ? 'verdeckt'), 'verdeckt selbst bleibt intern');

  -- Aufgedeckt: beide Partien sind da
  update public.turniere set einstellungen = einstellungen #- '{liga,verdeckt}' where id = v_t;
  r := public.oeffentliche_ansicht(v_schl);
  perform pg_temp.erwarte(jsonb_array_length(r -> 'partien') = 2, 'nach dem Aufdecken beide Partien');
  perform pg_temp.erwarte((r -> 'namen') ? md5(v_schl || v_b::text), 'nach dem Aufdecken auch der Name');
end $$;

\echo 'oeffentlich_naechste: ok'
rollback;
