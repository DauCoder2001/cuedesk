-- Trainingsspiele Equal Offense und Progressive X-Ball (0.24.0).
--
-- Keine neue Tabelle: Beide Spiele stehen in public.trainingsspiele.
--   equal_offense  daten {stufe 1-5, versuche: 10 Zahlen}, wert = Summe
--   x_ball         daten {klasse 2-15, start -4 bis 4, racks: Restkugeln je
--                  Rack}, wert = klasse. 0 Restkugeln = geschafft (+1), sonst
--                  -1. Endet der Stand bei +5 oder -5, ist der Satz gewonnen
--                  bzw. verloren; sonst ist er unterbrochen (gewonnen = null)
--                  und geht beim naechsten Mal mit diesem Stand weiter.
--
-- training_stand liefert dem Tablet nach der PIN-Anmeldung den eigenen Stand.

-- Liste ganzer Zahlen aus jsonb; alles andere ergibt null
create function public.training_zahlen(p jsonb) returns integer[]
language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(p) = 'array' then
    (select case when count(*) filter (where e is null or e !~ '^[0-9]{1,2}$') = 0
                 then coalesce(array_agg(case when e ~ '^[0-9]{1,2}$' then e::integer end order by nr), '{}') end
       from jsonb_array_elements_text(p) with ordinality as x(e, nr))
  end;
$$;

create or replace function public.training_speichern(
  p_sitzung text,
  p_kennung uuid,
  p_spiel text,
  p_wert numeric,
  p_daten jsonb,
  p_gespielt_am timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  s public.trainings_sitzung;
  g public.geraete;
  v_frames jsonb;
  v_zahlen integer[];
  v_grenze integer;
  v_stand integer;
  v_gewonnen boolean;
  i integer;
begin
  s := public.training_sitzung_pruefen(p_sitzung);
  if s.id is null then
    raise exception 'Die Anmeldung ist abgelaufen. Bitte erneut mit PIN anmelden.';
  end if;
  if p_kennung is null then
    raise exception 'Kennung fehlt.';
  end if;
  if exists (select 1 from public.trainingsspiele where kennung = p_kennung) then
    return jsonb_build_object('stand', 'schon_gespeichert');
  end if;

  if p_spiel = 'bowlliard' then
    v_frames := p_daten -> 'frames';
    if (case when jsonb_typeof(v_frames) = 'array' then jsonb_array_length(v_frames) else 0 end) <> 10 then
      raise exception 'Bowlliard: Es werden genau 10 Frames erwartet.';
    end if;
    -- Je Frame 1 bis 3 Aufnahmen mit 0 bis 10 Kugeln
    if exists (
      select 1 from jsonb_array_elements(v_frames) as f(frame)
       where case when jsonb_typeof(f.frame) <> 'array' then true
                  else jsonb_array_length(f.frame) not between 1 and 3
                       or exists (select 1 from jsonb_array_elements_text(f.frame) as a(baelle)
                                   where a.baelle is null or a.baelle !~ '^(10|[0-9])$') end
    ) then
      raise exception 'Bowlliard: Ein Frame enthält ungültige Werte.';
    end if;
    if p_wert is null or p_wert < 0 or p_wert > 300 or p_wert <> trunc(p_wert) then
      raise exception 'Bowlliard: Ergebnis muss zwischen 0 und 300 liegen.';
    end if;

  elsif p_spiel = 'equal_offense' then
    if coalesce(p_daten ->> 'stufe', '') !~ '^[1-5]$' then
      raise exception 'Equal Offense: Die Stufe muss zwischen 1 und 5 liegen.';
    end if;
    v_grenze := case p_daten ->> 'stufe' when '4' then 20 when '5' then 30 else 15 end;
    v_zahlen := public.training_zahlen(p_daten -> 'versuche');
    if coalesce(cardinality(v_zahlen), 0) <> 10 then
      raise exception 'Equal Offense: Es werden genau 10 Versuche erwartet.';
    end if;
    if exists (select 1 from unnest(v_zahlen) as x(n) where n > v_grenze) then
      raise exception 'Equal Offense: Je Versuch sind höchstens % Kugeln möglich.', v_grenze;
    end if;
    if p_wert is distinct from (select sum(n) from unnest(v_zahlen) as x(n)) then
      raise exception 'Equal Offense: Die Summe passt nicht zu den Versuchen.';
    end if;

  elsif p_spiel = 'x_ball' then
    if coalesce(p_daten ->> 'klasse', '') !~ '^([2-9]|1[0-5])$' then
      raise exception 'Progressive X-Ball: Die Kugelzahl muss zwischen 2 und 15 liegen.';
    end if;
    v_grenze := (p_daten ->> 'klasse')::integer;
    if coalesce(p_daten ->> 'start', '') !~ '^(0|-?[1-4])$' then
      raise exception 'Progressive X-Ball: Der Stand zu Beginn ist ungültig.';
    end if;
    v_stand := (p_daten ->> 'start')::integer;
    v_zahlen := public.training_zahlen(p_daten -> 'racks');
    if coalesce(cardinality(v_zahlen), 0) not between 1 and 1000 then
      raise exception 'Progressive X-Ball: Es fehlen die Racks.';
    end if;
    for i in 1 .. cardinality(v_zahlen) loop
      if v_zahlen[i] > v_grenze or abs(v_stand) = 5 then
        raise exception 'Progressive X-Ball: Rack % passt nicht zum Satz.', i;
      end if;
      v_stand := v_stand + case when v_zahlen[i] = 0 then 1 else -1 end;
    end loop;
    if p_wert is distinct from v_grenze then
      raise exception 'Progressive X-Ball: Das Ergebnis passt nicht zur Kugelzahl.';
    end if;
    v_gewonnen := case v_stand when 5 then true when -5 then false end;

  else
    raise exception 'Dieses Trainingsspiel gibt es noch nicht.';
  end if;

  g := public.training_geraet();
  insert into public.trainingsspiele (kennung, verein_id, person_id, spiel, art, gewonnen, wert, daten, tisch_id, gespielt_am)
  values (p_kennung, s.verein_id, s.person_id, p_spiel, 'allein', v_gewonnen, p_wert, coalesce(p_daten, '{}'::jsonb), g.tisch_id,
          least(coalesce(p_gespielt_am, now()), now()));
  return jsonb_build_object('stand', 'gespeichert');
end;
$$;

-- Eigener Stand fuer die Spielauswahl am Tablet, nur mit gueltiger Anmeldung.
-- equal_offense: alle Durchgaenge als [Stufe, Summe], der aelteste zuerst; die
-- Stufe rechnet scoreboards/js/training-regeln.ts aus.
create function public.training_stand(p_sitzung text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s public.trainings_sitzung;
begin
  s := public.training_sitzung_pruefen(p_sitzung);
  if s.id is null then
    raise exception 'Die Anmeldung ist abgelaufen. Bitte erneut mit PIN anmelden.';
  end if;
  return jsonb_build_object(
    'bowlliard', (select max(t.wert) from public.trainingsspiele t
                   where t.person_id = s.person_id and t.spiel = 'bowlliard'),
    'equal_offense', (select coalesce(jsonb_agg(jsonb_build_array(t.daten -> 'stufe', t.wert)
                                                order by t.gespielt_am, t.erstellt_am), '[]'::jsonb)
                        from public.trainingsspiele t
                       where t.person_id = s.person_id and t.spiel = 'equal_offense'),
    'x_ball', (select t.daten from public.trainingsspiele t
                where t.person_id = s.person_id and t.spiel = 'x_ball'
                order by t.gespielt_am desc, t.erstellt_am desc limit 1)
  );
end;
$$;

revoke execute on function public.training_zahlen(jsonb) from public, anon, authenticated;
revoke execute on function public.training_stand(text) from public, anon;
grant execute on function public.training_stand(text) to authenticated;
