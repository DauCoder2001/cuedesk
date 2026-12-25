-- Seite "Live": zeigen, an welchem Tisch gerade trainiert wird (0.23.0)
--
-- Das Tablet meldet einen laufenden Durchgang jede Minute und am Ende ab.
-- Bleibt die Meldung aus (Tablet aus, Seite geschlossen), gilt sie nach
-- kurzer Zeit nicht mehr (src/live.ts). Eigene Tabelle statt Spalten in
-- geraete: Dort schriebe das Aenderungsprotokoll jede Meldung mit. Es steht
-- nur da, dass trainiert wird, nicht wer.

create table public.geraete_training (
  geraet_id    uuid primary key references public.geraete (id) on delete cascade,
  verein_id    uuid not null references public.vereine (id) on delete cascade,
  seit         timestamptz not null,
  gemeldet_am  timestamptz not null default now()
);
create index geraete_training_verein on public.geraete_training (verein_id);
alter table public.geraete_training enable row level security;
revoke all on public.geraete_training from anon, authenticated;
grant select on public.geraete_training to authenticated;

-- Lesen darf, wer auch die Geraeteliste sieht
create policy geraete_training_lesen on public.geraete_training for select to authenticated
  using (public.hat_rolle(verein_id, '{vereinsadmin,turnierleiter}') or public.support_freigegeben(verein_id));

-- p_minuten: so lange laeuft der Durchgang schon; null = zu Ende. Minuten statt
-- Uhrzeit, damit eine falsch gehende Uhr am Tablet nichts verfaelscht.
create function public.geraet_training(p_minuten integer) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  g public.geraete;
begin
  g := public.training_geraet();
  if g.id is null then
    return;
  end if;
  if p_minuten is null then
    delete from public.geraete_training where geraet_id = g.id;
    return;
  end if;
  insert into public.geraete_training as t (geraet_id, verein_id, seit)
  values (g.id, g.verein_id, now() - make_interval(mins => least(greatest(p_minuten, 0), 720)))
  on conflict (geraet_id) do update
    set verein_id = excluded.verein_id,
        -- Rundung auf Minuten: den Beginn nicht bei jeder Meldung verschieben
        seit = case when abs(extract(epoch from t.seit - excluded.seit)) < 120 then t.seit else excluded.seit end,
        gemeldet_am = now();
end;
$$;
revoke execute on function public.geraet_training(integer) from public, anon;
grant execute on function public.geraet_training(integer) to authenticated;
