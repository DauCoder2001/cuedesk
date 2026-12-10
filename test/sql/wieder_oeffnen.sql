-- Abgeschlossene Turniere: nur der Vereins-Administrator darf sie wieder oeffnen.
-- Abschliessen und alles andere bleibt fuer die Turnierleitung erlaubt.
\set ON_ERROR_STOP 1
begin;
\ir _vorbereitung.sql

do $$
declare
  v_verein uuid := pg_temp.id('verein');
  v_t      uuid;
begin
  insert into public.turniere (verein_id, name, datum, status) values (v_verein, 'Probe abgeschlossen', current_date, 'laeuft')
  returning id into v_t;

  -- Turnierleiter darf abschliessen und am abgeschlossenen Turnier anderes aendern
  perform pg_temp.als('leiter');
  update public.turniere set status = 'beendet' where id = v_t;
  perform pg_temp.erwarte((select status from public.turniere where id = v_t) = 'beendet', 'Turnierleiter schliesst ab');
  update public.turniere set name = 'Probe umbenannt' where id = v_t;
  perform pg_temp.erwarte((select name from public.turniere where id = v_t) = 'Probe umbenannt', 'andere Aenderung bleibt erlaubt');

  -- Turnierleiter darf nicht wieder oeffnen
  perform pg_temp.erwarte_fehler(format('update public.turniere set status = %L where id = %L', 'laeuft', v_t),
    'nur der Vereins-Administrator wieder öffnen', 'Turnierleiter oeffnet wieder');
  perform pg_temp.erwarte_fehler(format('update public.turniere set status = %L where id = %L', 'geplant', v_t),
    'nur der Vereins-Administrator wieder öffnen', 'Turnierleiter setzt auf geplant');
  perform pg_temp.erwarte((select status from public.turniere where id = v_t) = 'beendet', 'bleibt abgeschlossen');

  -- Vereins-Admin darf
  perform pg_temp.als('admin');
  update public.turniere set status = 'laeuft' where id = v_t;
  perform pg_temp.erwarte((select status from public.turniere where id = v_t) = 'laeuft', 'Vereins-Admin oeffnet wieder');
  perform pg_temp.erwarte((select beendet_am from public.turniere where id = v_t) is null, 'Ende-Zeitpunkt wieder leer');

  -- Ohne Anmeldung (naechtliche Laeufe, Dienstschluessel) greift die Sperre nicht
  perform pg_temp.als(null);
  update public.turniere set status = 'beendet' where id = v_t;
  update public.turniere set status = 'laeuft' where id = v_t;
  perform pg_temp.erwarte((select status from public.turniere where id = v_t) = 'laeuft', 'ohne Anmeldung unberuehrt');
end $$;

\echo 'wieder_oeffnen: ok'
rollback;
