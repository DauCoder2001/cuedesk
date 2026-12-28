-- =============================================================
--  Ueberwachung per E-Mail (0.29.0)
--
--  waechter_lage()    sammelt, was die Serverfunktion "waechter" prueft:
--                     letzte Sicherung, naechtliches Rating (Start und
--                     Ergebnis), uebrige Zeitplaene, Groesse der Datenbank und
--                     die letzte versendete Mail. Nur fuer die Dienstrolle.
--  waechter_nachts()  ruft die Serverfunktion, wie rating_nachts().
--
--  Neue Arten in system_ereignisse: "rating" (Ergebnis der naechtlichen
--  Rechnung, schreibt die Serverfunktion "rating"), "waechter", "waechter_mail".
-- =============================================================

create function public.waechter_lage() returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'sicherung', (
      select jsonb_build_object('zeit', e.zeit, 'erfolg', e.erfolg)
      from public.system_ereignisse e where e.art = 'sicherung' order by e.zeit desc limit 1),
    'rating_lauf', (
      select jsonb_build_object('status', d.status, 'start', d.start_time)
      from cron.job_run_details d join cron.job j on j.jobid = d.jobid
      where j.jobname = 'rating-nachts' order by d.runid desc limit 1),
    'rating_ergebnis', (
      select jsonb_build_object('zeit', e.zeit, 'erfolg', e.erfolg)
      from public.system_ereignisse e where e.art = 'rating' order by e.zeit desc limit 1),
    'aufgaben', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'name', j.jobname, 'status', coalesce(l.status, 'nie'), 'start', l.start_time) order by j.jobname), '[]'::jsonb)
      from cron.job j
      left join lateral (
        select d.status, d.start_time from cron.job_run_details d
        where d.jobid = j.jobid order by d.runid desc limit 1) l on true
      where j.jobname not in ('rating-nachts', 'waechter-nachts')),
    'groesse_bytes', pg_database_size(current_database()),
    'letzte_mail', (
      select jsonb_build_object('zeit', e.zeit, 'text', e.text)
      from public.system_ereignisse e
      where e.art = 'waechter_mail' and e.erfolg and e.text <> 'probe' order by e.zeit desc limit 1)
  );
$$;

revoke execute on function public.waechter_lage() from public, anon, authenticated;
grant execute on function public.waechter_lage() to service_role;

create function public.waechter_nachts() returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schluessel text;
  v_adresse    text;
begin
  select decrypted_secret into v_schluessel
    from vault.decrypted_secrets where name = 'dienstschluessel';
  select decrypted_secret into v_adresse
    from vault.decrypted_secrets where name = 'funktionsadresse';

  if v_schluessel is null or v_adresse is null then
    raise exception 'Im Vault fehlen die Eintraege dienstschluessel und funktionsadresse.';
  end if;

  -- Laenger als die ueblichen 5 Sekunden: Der Mailversand kann dauern
  perform net.http_post(
    url     := v_adresse || '/waechter',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Bearer ' || v_schluessel
               ),
    body    := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end;
$$;

revoke execute on function public.waechter_nachts() from public, anon, authenticated;

-- 05:00 UTC, nach allen anderen naechtlichen Aufgaben
select cron.schedule('waechter-nachts', '0 5 * * *', 'select public.waechter_nachts()');
