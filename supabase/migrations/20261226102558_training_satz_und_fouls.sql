-- Trainingsspiele, zwei Schalter am Tablet (0.28.0):
--   x_ball     daten.ziel 5 oder 10 (fehlt: 5), Satz bis zu diesem Unterschied
--   bowlliard  daten.fouls: Aufnahmen mit Foul; je Foul ein Strafpunkt, der im
--              wert schon abgezogen ist. Fehlt: ohne Strafpunkte gespielt.
-- Vorhandene Ergebnisse bleiben, wie sie sind.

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
  v_ziel integer;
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
    -- Mit Strafpunkten: fouls nennt die Aufnahmen mit Foul, durchgezaehlt ab 0
    if p_daten ? 'fouls' then
      v_zahlen := public.training_zahlen(p_daten -> 'fouls');
      if v_zahlen is null or cardinality(v_zahlen) <> (select count(distinct n) from unnest(v_zahlen) as x(n))
         or exists (select 1 from unnest(v_zahlen) as x(n)
                     where n >= (select sum(jsonb_array_length(f.frame)) from jsonb_array_elements(v_frames) as f(frame))) then
        raise exception 'Bowlliard: Die Fouls passen nicht zu den Aufnahmen.';
      end if;
      if p_wert > 300 - cardinality(v_zahlen) then
        raise exception 'Bowlliard: Das Ergebnis passt nicht zu den Fouls.';
      end if;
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
    -- Satz bis 5 oder 10 Racks Unterschied; bis 0.27.0 gab es nur 5
    if coalesce(p_daten ->> 'ziel', '5') not in ('5', '10') then
      raise exception 'Progressive X-Ball: Ein Satz geht bis 5 oder 10.';
    end if;
    v_ziel := coalesce(p_daten ->> 'ziel', '5')::integer;
    if coalesce(p_daten ->> 'start', '') !~ '^(0|-?[1-9])$' then
      raise exception 'Progressive X-Ball: Der Stand zu Beginn ist ungültig.';
    end if;
    v_stand := (p_daten ->> 'start')::integer;
    if abs(v_stand) >= v_ziel then
      raise exception 'Progressive X-Ball: Der Stand zu Beginn ist ungültig.';
    end if;
    v_zahlen := public.training_zahlen(p_daten -> 'racks');
    if coalesce(cardinality(v_zahlen), 0) not between 1 and 1000 then
      raise exception 'Progressive X-Ball: Es fehlen die Racks.';
    end if;
    for i in 1 .. cardinality(v_zahlen) loop
      if v_zahlen[i] > v_grenze or abs(v_stand) = v_ziel then
        raise exception 'Progressive X-Ball: Rack % passt nicht zum Satz.', i;
      end if;
      v_stand := v_stand + case when v_zahlen[i] = 0 then 1 else -1 end;
    end loop;
    if p_wert is distinct from v_grenze then
      raise exception 'Progressive X-Ball: Das Ergebnis passt nicht zur Kugelzahl.';
    end if;
    v_gewonnen := case v_stand when v_ziel then true when -v_ziel then false end;

  elsif p_spiel = 'one_pocket' then
    v_zahlen := public.training_zahlen(p_daten -> 'racks');
    if coalesce(cardinality(v_zahlen), 0) <> 5 or exists (select 1 from unnest(v_zahlen) as x(n) where n > 15) then
      raise exception 'One Pocket: Es werden genau 5 Racks mit 0 bis 15 Kugeln erwartet.';
    end if;
    if p_wert is distinct from (select sum(n) from unnest(v_zahlen) as x(n)) then
      raise exception 'One Pocket: Die Summe passt nicht zu den Racks.';
    end if;

  elsif p_spiel = 'rotation' then
    if (case when jsonb_typeof(p_daten -> 'racks') = 'array' then jsonb_array_length(p_daten -> 'racks') else 0 end) <> 5 then
      raise exception 'Rotation: Es werden genau 5 Racks erwartet.';
    end if;
    -- Je Rack die Nummern der versenkten Kugeln, jede hoechstens einmal
    v_stand := 0;
    for i in 0 .. 4 loop
      v_zahlen := public.training_zahlen(p_daten -> 'racks' -> i);
      if v_zahlen is null or exists (select 1 from unnest(v_zahlen) as x(n) where n not between 1 and 15)
         or cardinality(v_zahlen) <> (select count(distinct n) from unnest(v_zahlen) as x(n)) then
        raise exception 'Rotation: Rack % enthält ungültige Kugeln.', i + 1;
      end if;
      v_stand := v_stand + coalesce((select sum(n) from unnest(v_zahlen) as x(n)), 0);
    end loop;
    if p_wert is distinct from v_stand then
      raise exception 'Rotation: Die Summe passt nicht zu den Racks.';
    end if;

  else
    raise exception 'Dieses Trainingsspiel gibt es nicht.';
  end if;

  g := public.training_geraet();
  insert into public.trainingsspiele (kennung, verein_id, person_id, spiel, art, gewonnen, wert, daten, tisch_id, gespielt_am)
  values (p_kennung, s.verein_id, s.person_id, p_spiel, 'allein', v_gewonnen, p_wert, coalesce(p_daten, '{}'::jsonb), g.tisch_id,
          least(coalesce(p_gespielt_am, now()), now()));
  return jsonb_build_object('stand', 'gespeichert');
end;
$$;
