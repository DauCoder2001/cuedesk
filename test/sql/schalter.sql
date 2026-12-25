-- Schalter der Konsole "Trainingsspiele auch in den Offline-Scoreboards"
\set ON_ERROR_STOP 1
begin;
\ir _vorbereitung.sql

do $$
declare
  v_an boolean;
  n int;
begin
  -- Ohne Anmeldung lesbar, aber nicht aenderbar
  perform pg_temp.als(null);
  set local role anon;
  select an into v_an from public.oeffentliche_schalter where name = 'offline_training';
  reset role;
  perform pg_temp.erwarte(v_an is not null, 'Schalter ohne Anmeldung lesbar');
  perform pg_temp.erwarte(
    not has_table_privilege('anon', 'public.oeffentliche_schalter', 'insert, update, delete, truncate')
    and not has_table_privilege('authenticated', 'public.oeffentliche_schalter', 'insert, update, delete, truncate'), 'Tabelle nur lesbar');
  perform pg_temp.erwarte(not has_function_privilege('anon', 'public.offline_training_setzen(boolean)', 'execute'), 'Schalten nur angemeldet');

  -- Vereins-Administrator darf nicht, Super-Admin schon
  perform pg_temp.als('admin');
  perform pg_temp.erwarte_fehler('select public.offline_training_setzen(true)', 'nur ein Super-Admin', 'Vereins-Administrator schaltet');
  update public.benutzer set systemadmin = true where id = pg_temp.id('konto_admin');
  perform public.offline_training_setzen(not v_an);
  perform public.offline_training_setzen(not v_an); -- unveraendert: kein zweiter Eintrag
  perform pg_temp.erwarte((select an <> v_an from public.oeffentliche_schalter where name = 'offline_training'), 'umgeschaltet');
  select count(*) into n from public.system_protokoll where benutzer_id = pg_temp.id('konto_admin') and aktion like 'offline_training_%';
  perform pg_temp.erwarte(n = 1, 'ein Eintrag im Protokoll, gefunden: ' || n);
  perform pg_temp.erwarte_fehler('select public.offline_training_setzen(null)', 'An oder aus fehlt', 'leerer Wert');
end $$;

rollback;
\echo 'schalter: ok'
