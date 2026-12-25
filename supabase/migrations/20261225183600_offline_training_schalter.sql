-- Schalter der Konsole: Trainingsspiele auch in den Offline-Scoreboards (0.27.0)
--
-- Die Offline-Scoreboards (daucoder2001.github.io/scoreboards) lesen den Wert
-- ohne Anmeldung. Deshalb eine eigene Tabelle, in der nur steht, was jeder
-- wissen darf. Aendern geht nur ueber die Funktion, als Super-Admin.

create table public.oeffentliche_schalter (
  name text primary key,
  an   boolean not null default false
);
comment on table public.oeffentliche_schalter is 'Ohne Anmeldung lesbar. Nur Ja/Nein-Schalter, keine Daten von Vereinen oder Personen.';
insert into public.oeffentliche_schalter (name) values ('offline_training');

alter table public.oeffentliche_schalter enable row level security;
create policy schalter_lesen on public.oeffentliche_schalter for select to anon, authenticated using (true);
revoke all on public.oeffentliche_schalter from public, anon, authenticated;
grant select on public.oeffentliche_schalter to anon, authenticated;

create function public.offline_training_setzen(p_an boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.ist_systemadmin() then
    raise exception 'Das darf nur ein Super-Admin.';
  end if;
  if p_an is null then
    raise exception 'An oder aus fehlt.';
  end if;
  update public.oeffentliche_schalter set an = p_an where name = 'offline_training' and an <> p_an;
  if found then
    perform public.protokollieren(case when p_an then 'offline_training_an' else 'offline_training_aus' end, null, '{}'::jsonb);
  end if;
end;
$$;
revoke execute on function public.offline_training_setzen(boolean) from public, anon;
grant execute on function public.offline_training_setzen(boolean) to authenticated;
