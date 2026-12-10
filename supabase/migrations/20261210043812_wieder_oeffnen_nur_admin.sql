-- Abgeschlossene Turniere wieder oeffnen: nur der Vereins-Administrator
-- (Entscheidung 10.12.2026)
--
-- Die App zeigt "Wieder öffnen" nur dem Vereins-Administrator
-- (TurnierAnsicht, LigaAnsicht). Die Zeilenrichtlinie turniere_schreiben
-- erlaubt aber Vereins-Admin, Sportwart und Turnierleiter jede Aenderung -
-- an der App vorbei haette also auch ein Turnierleiter den Stand eines
-- abgeschlossenen Turniers zuruecksetzen koennen. Dieser Trigger sperrt das
-- in der Datenbank.
--
-- Gilt nur fuer angemeldete Nutzer (auth.uid() gesetzt). Naechtliche Laeufe,
-- Edge Functions mit Dienstschluessel und Migrationen bleiben unberuehrt.

create function public.wieder_oeffnen_pruefen() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.status in ('beendet', 'abgebrochen')
     and new.status not in ('beendet', 'abgebrochen')
     and auth.uid() is not null
     and not public.hat_rolle(old.verein_id, '{vereinsadmin}') then
    raise exception 'Ein abgeschlossenes Turnier darf nur der Vereins-Administrator wieder öffnen.';
  end if;
  return new;
end;
$$;

revoke execute on function public.wieder_oeffnen_pruefen() from public, anon, authenticated;

create trigger wieder_oeffnen_pruefen before update of status on public.turniere
  for each row execute function public.wieder_oeffnen_pruefen();
