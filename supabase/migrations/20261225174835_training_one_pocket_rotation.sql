-- Trainingsspiele One Pocket und Rotation (0.25.0), allein und zu zweit.
--
-- Keine neue Tabelle: Alles steht in public.trainingsspiele.
--   allein     one_pocket daten {racks: 5 Zahlen}, rotation daten {racks: je
--              Rack die Nummern der versenkten Kugeln}, wert = Summe
--   zu zweit   je angemeldetem Spieler eine Zeile aus seiner Sicht: daten
--              {eigene, gegner, ende punkte|fouls, anstoss}, wert = eigene,
--              dazu gewonnen und gegner_id bzw. gegner_gast. Ein Gast bekommt
--              keine Zeile und keinen Namen.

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

-- Partie zu zweit. p_daten aus Sicht von p_sitzung: {eigene, gegner, gewonnen,
-- ende, anstoss}. Mit p_gegner_sitzung (eigene PIN-Anmeldung des Gegners)
-- entstehen beide Zeilen zusammen oder gar keine; ohne ist der Gegner Gast.
create function public.training_partie_speichern(
  p_sitzung text,
  p_gegner_sitzung text,
  p_kennung uuid,
  p_gegner_kennung uuid,
  p_spiel text,
  p_daten jsonb,
  p_gespielt_am timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  s public.trainings_sitzung;
  t public.trainings_sitzung;
  v_tisch uuid;
  v_eigene integer;
  v_gegner integer;
  v_gewonnen boolean;
  v_ende text := p_daten ->> 'ende';
  v_anstoss boolean;
  v_am timestamptz := least(coalesce(p_gespielt_am, now()), now());
begin
  s := public.training_sitzung_pruefen(p_sitzung);
  if s.id is null then
    raise exception 'Die Anmeldung ist abgelaufen. Bitte erneut mit PIN anmelden.';
  end if;
  if p_kennung is null or (p_gegner_sitzung is not null and p_gegner_kennung is null) then
    raise exception 'Kennung fehlt.';
  end if;
  if exists (select 1 from public.trainingsspiele where kennung = p_kennung) then
    return jsonb_build_object('stand', 'schon_gespeichert');
  end if;
  if p_gegner_sitzung is not null then
    t := public.training_sitzung_pruefen(p_gegner_sitzung);
    if t.id is null then
      raise exception 'Die Anmeldung des Gegners ist abgelaufen.';
    end if;
    if t.person_id = s.person_id then
      raise exception 'Spieler und Gegner sind dieselbe Person.';
    end if;
  end if;

  if p_spiel is null or p_spiel not in ('one_pocket', 'rotation') then
    raise exception 'Dieses Trainingsspiel gibt es nicht zu zweit.';
  end if;
  if coalesce(p_daten ->> 'eigene', '') !~ '^-?[0-9]{1,3}$' or coalesce(p_daten ->> 'gegner', '') !~ '^-?[0-9]{1,3}$'
     or coalesce(jsonb_typeof(p_daten -> 'gewonnen'), '') <> 'boolean' or coalesce(jsonb_typeof(p_daten -> 'anstoss'), '') <> 'boolean'
     or coalesce(v_ende, '') not in ('punkte', 'fouls') then
    raise exception 'Das Ergebnis der Partie ist unvollständig.';
  end if;
  v_eigene := (p_daten ->> 'eigene')::integer;
  v_gegner := (p_daten ->> 'gegner')::integer;
  v_gewonnen := (p_daten ->> 'gewonnen')::boolean;
  v_anstoss := (p_daten ->> 'anstoss')::boolean;

  -- Nach Punkten gewinnt nur, wer das Ziel hat; nach drei Fouls hat es keiner.
  -- Rotation 60 : 60 (Tisch leer): Es gewinnt, wer die letzte Kugel versenkt hat.
  if p_spiel = 'one_pocket' then
    if not (greatest(v_eigene, v_gegner) = 8 and least(v_eigene, v_gegner) < 8 and v_ende = 'punkte' and v_gewonnen = (v_eigene = 8)
            or greatest(v_eigene, v_gegner) < 8 and v_ende = 'fouls') then
      raise exception 'One Pocket: Der Spielstand passt nicht zum Ergebnis.';
    end if;
  else
    if least(v_eigene, v_gegner) < 0 or v_eigene + v_gegner > 120
       or not (greatest(v_eigene, v_gegner) >= 61 and v_ende = 'punkte' and v_gewonnen = (v_eigene > v_gegner)
               or v_eigene = 60 and v_gegner = 60 and v_ende = 'punkte'
               or greatest(v_eigene, v_gegner) < 61 and v_eigene + v_gegner < 120 and v_ende = 'fouls') then
      raise exception 'Rotation: Der Spielstand passt nicht zum Ergebnis.';
    end if;
  end if;

  v_tisch := (public.training_geraet()).tisch_id;
  insert into public.trainingsspiele (kennung, verein_id, person_id, spiel, art, gegner_id, gegner_gast, gewonnen, wert, daten, tisch_id, gespielt_am)
  values (p_kennung, s.verein_id, s.person_id, p_spiel, 'zu_zweit', t.person_id, t.id is null, v_gewonnen, v_eigene,
          jsonb_build_object('eigene', v_eigene, 'gegner', v_gegner, 'ende', v_ende, 'anstoss', v_anstoss), v_tisch, v_am);
  if t.id is not null then
    insert into public.trainingsspiele (kennung, verein_id, person_id, spiel, art, gegner_id, gegner_gast, gewonnen, wert, daten, tisch_id, gespielt_am)
    values (p_gegner_kennung, t.verein_id, t.person_id, p_spiel, 'zu_zweit', s.person_id, false, not v_gewonnen, v_gegner,
            jsonb_build_object('eigene', v_gegner, 'gegner', v_eigene, 'ende', v_ende, 'anstoss', not v_anstoss), v_tisch, v_am);
  end if;
  return jsonb_build_object('stand', 'gespeichert');
end;
$$;

-- Eigener Stand fuer die Spielauswahl, jetzt auch One Pocket und Rotation
create or replace function public.training_stand(p_sitzung text) returns jsonb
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
  ) || (
    select jsonb_object_agg(x.spiel, (
             select jsonb_build_object('bestes', max(t.wert) filter (where t.art = 'allein'),
                                       'partien', count(*) filter (where t.art = 'zu_zweit'),
                                       'siege', count(*) filter (where t.art = 'zu_zweit' and t.gewonnen))
               from public.trainingsspiele t
              where t.person_id = s.person_id and t.spiel = x.spiel))
      from (values ('one_pocket'), ('rotation')) as x(spiel)
  );
end;
$$;

revoke execute on function public.training_partie_speichern(text, text, uuid, uuid, text, jsonb, timestamptz) from public, anon;
grant execute on function public.training_partie_speichern(text, text, uuid, uuid, text, jsonb, timestamptz) to authenticated;
