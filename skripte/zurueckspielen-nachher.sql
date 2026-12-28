-- Nach dem Zurueckspielen einer Sicherung (docs/Sicherung-zurueckspielen.md;
-- Workflow "Sicherung pruefen"). Mehrfach ausfuehrbar.
--
-- "supabase db dump" laesst das Schema auth beim Aufbau aus. Die Ausloeser an
-- auth.users fehlen deshalb im Auszug, ihre Funktionen (public) sind drin.
-- Kommt in einer Migration ein Ausloeser oder Zeitplan dazu, hier ergaenzen;
-- der Workflow vergleicht mit den Migrationen und wird sonst rot.
create or replace trigger neues_konto after insert on auth.users
  for each row execute function public.neues_konto();
create or replace trigger anmeldung_mitschreiben after update on auth.users
  for each row execute function public.anmeldung_mitschreiben();
create or replace trigger email_mitschreiben after update of email on auth.users
  for each row execute function public.email_mitschreiben();

-- Naechtliche Aufgaben: gleicher Name ersetzt einen vorhandenen Eintrag.
select cron.schedule('rating-nachts', '30 2 * * *', 'select public.rating_nachts()');
select cron.schedule('vereine-loeschen', '0 3 * * *', 'select public.vereine_loeschen_faellig()');
select cron.schedule('fristen-loeschen', '45 3 * * *', 'select public.fristen_loeschen()');
select cron.schedule('tischstaende-loeschen', '45 3 * * *', 'select public.tischstaende_loeschen()');
select cron.schedule('waechter-nachts', '0 5 * * *', 'select public.waechter_nachts()');
