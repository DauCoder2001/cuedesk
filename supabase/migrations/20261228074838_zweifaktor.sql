-- =============================================================
--  Zwei-Faktor-Anmeldung fuer Super-Admins (0.30.0)
--
--  ist_systemadmin() verlangt zusaetzlich eine Sitzung der Stufe "aal2"
--  (Code aus der Authenticator-App bestaetigt). Alle Rechte der Super-Admins
--  haengen an dieser Funktion: Konsole, Richtlinien, Support-Zugang,
--  Einladungen und die Probemail. Ob jemand Super-Admin ist, steht weiter in
--  benutzer.systemadmin; die eigene Zeile darf jeder lesen.
--
--  zweifaktor_stand() zaehlt fuer die Konsole die eingerichteten Geraete je
--  Super-Admin.
-- =============================================================

create or replace function public.ist_systemadmin() returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
     and coalesce((select b.systemadmin and b.aktiv from public.benutzer b where b.id = auth.uid()), false);
$$;

create function public.zweifaktor_stand()
returns table (benutzer_id uuid, geraete integer)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.ist_systemadmin() then
    raise exception 'Das darf nur ein Super-Admin.';
  end if;
  return query
    select b.id, count(f.id)::integer
      from public.benutzer b
      left join auth.mfa_factors f on f.user_id = b.id and f.status = 'verified'
     where b.systemadmin
     group by b.id;
end;
$$;

revoke execute on function public.zweifaktor_stand() from public, anon;
grant execute on function public.zweifaktor_stand() to authenticated;
