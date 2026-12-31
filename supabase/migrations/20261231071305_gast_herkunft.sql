-- Herkunft von Gaesten (0.40.0): Verein als freier Text und der Weg, auf dem der
-- Eintrag entstand. Beides steht in personen, nicht in personen_intern, weil
-- Turnierleiter und Tablets Gaeste anlegen, dort aber nicht schreiben duerfen.
-- Rechte unveraendert (Policies von personen).

alter table public.personen
  add column gast_verein text check (char_length(gast_verein) between 1 and 80),
  add column gast_weg text check (gast_weg in (
    'mannschaftspass', 'spielbericht', 'ligaspieltag', 'turnier', 'teamvergleich',
    'turnier_datei', 'excel', 'tablet', 'von_hand'));

-- Beim Anonymisieren faellt die Herkunft weg
create function public.gast_herkunft_anonymisiert() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.gast_verein := null;
  new.gast_weg := null;
  return new;
end;
$$;
create trigger gast_herkunft_anonymisiert
  before update of anonymisiert_am on public.personen
  for each row when (old.anonymisiert_am is null and new.anonymisiert_am is not null)
  execute function public.gast_herkunft_anonymisiert();
revoke execute on function public.gast_herkunft_anonymisiert() from public, anon, authenticated;

-- Unveraendert bis auf die Herkunft (vorher 20261225122256)
create or replace function public.personen_zusammenfuehren(p_behalten uuid, p_weg uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_verein   uuid;
  v_b        public.personen;
  v_w        public.personen;
  v_konflikt text;
  v_turniere int;
  v_partien  int;
  v_letzte   text;
begin
  select * into v_b from public.personen where id = p_behalten;
  select * into v_w from public.personen where id = p_weg;
  if v_b.id is null or v_w.id is null then
    raise exception 'Spieler nicht gefunden.';
  end if;
  if v_b.id = v_w.id then
    raise exception 'Das ist derselbe Spieler.';
  end if;
  if v_b.verein_id <> v_w.verein_id then
    raise exception 'Die Spieler gehören zu verschiedenen Vereinen.';
  end if;
  v_verein := v_b.verein_id;
  if not public.hat_rolle(v_verein, '{vereinsadmin}') then
    raise exception 'Zusammenführen darf nur der Vereins-Administrator.';
  end if;
  if v_b.anonymisiert_am is not null or v_w.anonymisiert_am is not null then
    raise exception 'Anonymisierte Spieler lassen sich nicht zusammenführen.';
  end if;

  -- Gemeinsames Turnier?
  select string_agg(t.name || ' (' || to_char(t.datum, 'DD.MM.YYYY') || ')', ', ' order by t.datum)
    into v_konflikt
    from public.turniere t
   where exists (select 1 from public.turnier_teilnehmer x where x.turnier_id = t.id and x.person_id = p_behalten)
     and exists (select 1 from public.turnier_teilnehmer x where x.turnier_id = t.id and x.person_id = p_weg);
  if v_konflikt is not null then
    raise exception 'Beide stehen im selben Turnier: %. Dort zuerst einen von beiden ersetzen.', v_konflikt;
  end if;
  -- Gemeinsame Partie (auch Liga, Doppel, Einzelspiel)?
  if exists (
    select 1 from public.partien p
     where p.verein_id = v_verein
       and p_behalten in (p.spieler_a, p.spieler_b, p.partner_a, p.partner_b)
       and p_weg in (p.spieler_a, p.spieler_b, p.partner_a, p.partner_b)
  ) then
    raise exception 'Beide stehen in derselben Partie. Zusammenführen ist dann nicht möglich.';
  end if;
  -- Zwei verschiedene Konten?
  if exists (select 1 from public.benutzer_personen where person_id = p_behalten)
     and exists (select 1 from public.benutzer_personen where person_id = p_weg) then
    raise exception 'Beide Spieler sind mit einem Konto verknüpft. Zuerst eine Verknüpfung unter Konten und Rollen lösen.';
  end if;

  select count(*) into v_turniere from public.turnier_teilnehmer where person_id = p_weg;
  select count(*) into v_partien from public.partien
   where p_weg in (spieler_a, spieler_b, partner_a, partner_b);

  -- Turniere und Partien
  update public.turnier_teilnehmer set person_id = p_behalten where person_id = p_weg;
  update public.partien set spieler_a = p_behalten where spieler_a = p_weg;
  update public.partien set spieler_b = p_behalten where spieler_b = p_weg;
  update public.partien set partner_a = p_behalten where partner_a = p_weg;
  update public.partien set partner_b = p_behalten where partner_b = p_weg;
  update public.aufnahmen_141 set spieler = p_behalten where spieler = p_weg;

  -- Trainingsspiele ziehen um; die PIN bleibt die des bleibenden Eintrags
  update public.trainingsspiele set person_id = p_behalten where person_id = p_weg;
  update public.trainingsspiele set gegner_id = p_behalten where gegner_id = p_weg;
  insert into public.trainings_pin (person_id, verein_id, pin_hash, geaendert_am)
    select p_behalten, verein_id, pin_hash, geaendert_am from public.trainings_pin where person_id = p_weg
  on conflict (person_id) do nothing;
  delete from public.trainings_pin where person_id = p_weg;
  delete from public.trainings_sitzung where person_id = p_weg;

  -- Verweise in den Turnier-Einstellungen: Setzlisten, Reihungen, Gegner-Kader, Kapitaene
  update public.turniere t
     set einstellungen = replace(t.einstellungen::text, p_weg::text, p_behalten::text)::jsonb
   where t.verein_id = v_verein
     and t.einstellungen::text like '%' || p_weg::text || '%';

  -- Gegner-Kader: stand der bleibende Spieler schon drin, steht er jetzt doppelt
  update public.turniere t
     set einstellungen = jsonb_set(t.einstellungen, '{liga,gegnerKader}', (
           select jsonb_agg(x.wert order by x.nr)
             from (select wert, min(nr) as nr
                     from jsonb_array_elements(t.einstellungen -> 'liga' -> 'gegnerKader') with ordinality as k(wert, nr)
                    group by wert) x))
   where t.verein_id = v_verein
     and jsonb_typeof(t.einstellungen -> 'liga' -> 'gegnerKader') = 'array'
     and t.einstellungen -> 'liga' -> 'gegnerKader' ? p_behalten::text;

  -- Anmeldungen und Kader: doppelte Zeilen fallen weg
  delete from public.turnier_anmeldungen a
   where a.person_id = p_weg
     and exists (select 1 from public.turnier_anmeldungen b where b.turnier_id = a.turnier_id and b.person_id = p_behalten);
  update public.turnier_anmeldungen set person_id = p_behalten where person_id = p_weg;
  delete from public.mannschaft_spieler a
   where a.person_id = p_weg
     and exists (select 1 from public.mannschaft_spieler b where b.mannschaft_id = a.mannschaft_id and b.person_id = p_behalten);
  update public.mannschaft_spieler set person_id = p_behalten where person_id = p_weg;

  -- Konto-Verknuepfung und Einladungen
  update public.benutzer_personen set person_id = p_behalten where person_id = p_weg;
  update public.einladungen set person_id = p_behalten where person_id = p_weg;

  -- Vertrauliche Angaben: bleibender Eintrag gewinnt, Luecken aus dem doppelten
  if exists (select 1 from public.personen_intern where person_id = p_behalten) then
    update public.personen_intern b
       set eintritt         = coalesce(b.eintritt, w.eintritt),
           austritt         = coalesce(b.austritt, w.austritt),
           minderjaehrig    = b.minderjaehrig or w.minderjaehrig,
           rating_startwert = coalesce(b.rating_startwert, w.rating_startwert),
           notiz            = coalesce(nullif(b.notiz, ''), w.notiz),
           passnummer       = coalesce(nullif(b.passnummer, ''), w.passnummer),
           dbu_nummer       = coalesce(nullif(b.dbu_nummer, ''), w.dbu_nummer)
      from public.personen_intern w
     where b.person_id = p_behalten and w.person_id = p_weg;
    delete from public.personen_intern where person_id = p_weg;
  else
    update public.personen_intern set person_id = p_behalten where person_id = p_weg;
  end if;

  -- Einwilligungen ziehen um; Namensanzeige folgt dem juengsten Eintrag
  update public.einwilligungen set person_id = p_behalten where person_id = p_weg;
  select e.vorgang into v_letzte
    from public.einwilligungen e
   where e.person_id = p_behalten and e.art = 'name_oeffentlich'
   order by e.am desc limit 1;
  if v_letzte is not null then
    perform set_config('cuedesk.einwilligung', 'an', true);
    update public.personen set name_oeffentlich = (v_letzte = 'erteilt') where id = p_behalten;
    perform set_config('cuedesk.einwilligung', '', true);
  end if;

  -- Herkunft: nur bei Gaesten, der bleibende Eintrag gewinnt
  if v_b.status = 'gast' then
    update public.personen
       set gast_verein = coalesce(gast_verein, v_w.gast_verein),
           gast_weg    = coalesce(gast_weg, v_w.gast_weg)
     where id = p_behalten
       and ((gast_verein is null and v_w.gast_verein is not null) or (gast_weg is null and v_w.gast_weg is not null));
  end if;

  -- Rating-Stand des doppelten Eintrags faellt mit ihm weg (Kaskade)
  delete from public.personen where id = p_weg;

  perform public.protokollieren('spieler_zusammengefuehrt', v_verein, jsonb_build_object(
    'behalten', trim(v_b.vorname || ' ' || v_b.nachname),
    'aufgeloest', trim(v_w.vorname || ' ' || v_w.nachname),
    'turniere', v_turniere, 'partien', v_partien));

  return jsonb_build_object('turniere', v_turniere, 'partien', v_partien);
end;
$$;

-- Einmalig nachtragen: Gaeste im Gegner-Kader genau eines gegnerischen Vereins.
-- Die Nummer der Mannschaft faellt weg (wie vereinAusGegner in src/gast.ts).
-- Der Weg ist nur mit Verbandsnummer sicher, die kommt aus dem Mannschaftspass.
with herkunft as (
  select p.id, min(g.verein) as verein
    from public.personen p
    join public.turniere t
      on t.verein_id = p.verein_id
     and jsonb_typeof(t.einstellungen -> 'liga' -> 'gegnerKader') = 'array'
     and t.einstellungen -> 'liga' -> 'gegnerKader' ? p.id::text
    cross join lateral (
      select nullif(trim(left(trim(regexp_replace(regexp_replace(trim(t.einstellungen -> 'liga' ->> 'gegner'),
               '\s+([1-9]|I{1,3}|IV)$', ''), '\s+', ' ', 'g')), 80)), '') as verein) g
   where p.status = 'gast' and p.anonymisiert_am is null and g.verein is not null
   group by p.id
  having count(distinct g.verein) = 1
)
update public.personen p
   set gast_verein = h.verein,
       gast_weg = case when exists (
         select 1 from public.personen_intern i
          where i.person_id = p.id and (nullif(i.dbu_nummer, '') is not null or nullif(i.passnummer, '') is not null))
         then 'mannschaftspass' end
  from herkunft h
 where p.id = h.id;
