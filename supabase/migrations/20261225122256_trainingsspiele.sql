-- Trainingsspiele am Tablet (Stufe 0.21.0, Entscheidung 25.12.2026)
--
-- Vereinsspieler melden sich am Tablet mit einer eigenen 4-stelligen
-- Trainings-PIN an; das Tablet bleibt dabei als Geraet angemeldet. Nach
-- richtiger PIN gibt es eine Sitzung (hoechstens 4 Stunden, nur fuer dieses
-- Tablet), mit der das Board Ergebnisse speichert. Gaeste spielen ohne
-- Anmeldung, von ihnen wird nichts gespeichert.
--
--   trainings_pin       PIN je Spieler, nur als Hash (pgcrypto, bcrypt).
--                       Ohne Policy: niemand liest sie direkt.
--   trainings_sitzung   Anmeldungen am Tablet, Schluessel nur als Hash.
--                       Ohne Policy.
--   trainingsspiele     ein Datensatz je Durchgang. Lesen: der Spieler
--                       selbst, Vereins-Administrator und Sportwart.
--                       Schreiben nur ueber training_speichern().
--
-- Trainingsspiele zaehlen nicht fuer Rating, Pool- oder 14.1-Statistik.
-- Export, Auskunft und Zusammenfuehren nehmen die Trainingsspiele mit (siehe
-- unten); beim Anonymisieren faellt die PIN weg, die Ergebnisse bleiben wie
-- die Partien am namenlosen Eintrag.

-- ---------- Tabellen ----------

create table public.trainings_pin (
  person_id     uuid primary key references public.personen (id) on delete cascade,
  verein_id     uuid not null references public.vereine (id) on delete cascade,
  pin_hash      text not null,
  fehlversuche  int not null default 0,
  gesperrt_bis  timestamptz,
  geaendert_am  timestamptz not null default now()
);
alter table public.trainings_pin enable row level security;

create table public.trainings_sitzung (
  id          uuid primary key default gen_random_uuid(),
  schluessel  text not null unique, -- sha256 des Sitzungsschluessels
  person_id   uuid not null references public.personen (id) on delete cascade,
  verein_id   uuid not null references public.vereine (id) on delete cascade,
  geraet_id   uuid not null references public.geraete (id) on delete cascade,
  ablauf      timestamptz not null,
  erstellt_am timestamptz not null default now()
);
alter table public.trainings_sitzung enable row level security;
revoke all on public.trainings_pin, public.trainings_sitzung from anon, authenticated;

create table public.trainingsspiele (
  id            uuid primary key default gen_random_uuid(),
  kennung       uuid not null unique, -- vom Board vergeben: doppeltes Nachsenden zaehlt einmal
  verein_id     uuid not null references public.vereine (id) on delete cascade,
  person_id     uuid not null references public.personen (id) on delete cascade,
  spiel         text not null check (spiel in ('bowlliard', 'equal_offense', 'x_ball', 'one_pocket', 'rotation')),
  art           text not null default 'allein' check (art in ('allein', 'zu_zweit')),
  gegner_id     uuid references public.personen (id) on delete set null,
  gegner_gast   boolean not null default false,
  gewonnen      boolean,
  wert          numeric not null,  -- Hauptwert fuer Liste und Verlauf (Bowlliard: Punkte)
  daten         jsonb not null default '{}'::jsonb, -- Einzelwerte (Bowlliard: Frames)
  tisch_id      uuid references public.tische (id) on delete set null,
  gespielt_am   timestamptz not null default now(),
  erstellt_am   timestamptz not null default now()
);
create index trainingsspiele_person on public.trainingsspiele (person_id, spiel, gespielt_am desc);
create index trainingsspiele_verein on public.trainingsspiele (verein_id);
create index trainingsspiele_gegner on public.trainingsspiele (gegner_id) where gegner_id is not null;
alter table public.trainingsspiele enable row level security;

create policy trainingsspiele_lesen on public.trainingsspiele for select to authenticated
  using (public.ist_eigene_person(person_id) or public.hat_rolle(verein_id, '{vereinsadmin,sportwart}'));
grant select on public.trainingsspiele to authenticated;

-- ---------- PIN festlegen und zuruecksetzen (CueDesk) ----------

-- Der Spieler selbst legt seine PIN fest: genau 4 Ziffern, keine leicht zu
-- ratende (gleiche Ziffern, 1234, 4321).
create function public.trainings_pin_setzen(p_person uuid, p_pin text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_verein uuid;
begin
  select verein_id into v_verein from public.personen
   where id = p_person and anonymisiert_am is null;
  if v_verein is null then
    raise exception 'Spieler nicht gefunden.';
  end if;
  if not coalesce(public.ist_eigene_person(p_person), false) then
    raise exception 'Die Trainings-PIN legt nur der Spieler selbst fest.';
  end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' then
    raise exception 'Die Trainings-PIN hat genau 4 Ziffern.';
  end if;
  if p_pin ~ '^(.)\1{3}$' or p_pin in ('1234', '4321') then
    raise exception 'Diese PIN ist zu leicht zu erraten. Bitte eine andere wählen.';
  end if;
  insert into public.trainings_pin (person_id, verein_id, pin_hash)
  values (p_person, v_verein, extensions.crypt(p_pin, extensions.gen_salt('bf')))
  on conflict (person_id) do update
    set pin_hash = excluded.pin_hash, fehlversuche = 0, gesperrt_bis = null, geaendert_am = now();
  -- Bestehende Anmeldungen mit der alten PIN enden
  delete from public.trainings_sitzung where person_id = p_person;
end;
$$;

-- Zuruecksetzen: der Spieler selbst oder der Vereins-Administrator. Danach
-- kann der Spieler nur als Gast trainieren, bis er eine neue PIN festlegt.
create function public.trainings_pin_loeschen(p_person uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_verein uuid;
begin
  select verein_id into v_verein from public.personen where id = p_person;
  if v_verein is null then
    raise exception 'Spieler nicht gefunden.';
  end if;
  if not (coalesce(public.ist_eigene_person(p_person), false)
          or coalesce(public.hat_rolle(v_verein, '{vereinsadmin}'), false)) then
    raise exception 'Die Trainings-PIN setzt der Spieler selbst oder der Vereins-Administrator zurück.';
  end if;
  delete from public.trainings_pin where person_id = p_person;
  delete from public.trainings_sitzung where person_id = p_person;
end;
$$;

-- Ist eine PIN festgelegt? Fuer Konto und Spielerverwaltung; die PIN selbst
-- bleibt verborgen.
create function public.trainings_pin_gesetzt(p_person uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_verein uuid;
  v_am timestamptz;
begin
  select verein_id into v_verein from public.personen where id = p_person;
  if v_verein is null
     or not (coalesce(public.ist_eigene_person(p_person), false)
             or coalesce(public.hat_rolle(v_verein, '{vereinsadmin,sportwart}'), false)) then
    return null;
  end if;
  select geaendert_am into v_am from public.trainings_pin where person_id = p_person;
  return jsonb_build_object('gesetzt', v_am is not null, 'geaendert_am', v_am);
end;
$$;

-- ---------- Am Tablet ----------

-- Das angemeldete Tablet (Geraetekonto) des eigenen, aktiven Vereins
create function public.training_geraet() returns public.geraete
language sql stable security definer set search_path = ''
as $$
  select g.* from public.geraete g join public.vereine v on v.id = g.verein_id
   where g.auth_id = auth.uid() and g.aktiv and v.aktiv;
$$;

-- Vereinsspieler fuer die Auswahl am Tablet, mit Hinweis, ob eine PIN da ist
create function public.training_spieler()
returns table (id uuid, name text, hat_pin boolean)
language plpgsql stable security definer set search_path = ''
as $$
declare
  g public.geraete;
begin
  g := public.training_geraet();
  if g.id is null then
    raise exception 'Nur an einem Tablet des Vereins.';
  end if;
  return query
    select p.id,
           coalesce(nullif(btrim(p.anzeigename), ''), btrim(p.vorname || ' ' || p.nachname)),
           exists (select 1 from public.trainings_pin t where t.person_id = p.id)
      from public.personen p
     where p.verein_id = g.verein_id and p.status = 'mitglied' and p.anonymisiert_am is null
     order by 2;
end;
$$;

-- PIN pruefen. Antwortet immer mit jsonb statt mit einem Fehler, damit der
-- Zaehler der Fehlversuche nicht zurueckgerollt wird. 5 Fehlversuche sperren
-- die PIN fuer 15 Minuten.
create function public.training_anmelden(p_person uuid, p_pin text) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  g public.geraete;
  v_pin public.trainings_pin;
  v_name text;
  v_schluessel text;
begin
  g := public.training_geraet();
  if g.id is null then
    return jsonb_build_object('fehler', 'Nur an einem Tablet des Vereins.');
  end if;
  -- Abgelaufene Anmeldungen dieses Vereins wegraeumen
  delete from public.trainings_sitzung where verein_id = g.verein_id and ablauf < now();

  select coalesce(nullif(btrim(p.anzeigename), ''), btrim(p.vorname || ' ' || p.nachname)) into v_name
    from public.personen p
   where p.id = p_person and p.verein_id = g.verein_id and p.status = 'mitglied' and p.anonymisiert_am is null;
  if v_name is null then
    return jsonb_build_object('fehler', 'Spieler nicht gefunden.');
  end if;
  select * into v_pin from public.trainings_pin where person_id = p_person for update;
  if v_pin.person_id is null then
    return jsonb_build_object('fehler', 'Für diesen Spieler ist noch keine Trainings-PIN festgelegt. Sie wird in CueDesk unter Konto festgelegt.');
  end if;
  if v_pin.gesperrt_bis is not null and v_pin.gesperrt_bis > now() then
    return jsonb_build_object('fehler', 'Zu viele falsche Versuche. Die PIN ist gesperrt bis '
      || to_char(v_pin.gesperrt_bis at time zone 'Europe/Berlin', 'HH24:MI') || ' Uhr.');
  end if;
  if p_pin is null or extensions.crypt(p_pin, v_pin.pin_hash) <> v_pin.pin_hash then
    if v_pin.fehlversuche + 1 >= 5 then
      update public.trainings_pin set fehlversuche = 0, gesperrt_bis = now() + interval '15 minutes'
       where person_id = p_person;
      return jsonb_build_object('fehler', 'PIN falsch. Nach 5 Fehlversuchen ist sie jetzt 15 Minuten gesperrt.');
    end if;
    update public.trainings_pin set fehlversuche = v_pin.fehlversuche + 1, gesperrt_bis = null
     where person_id = p_person;
    return jsonb_build_object('fehler', 'PIN falsch. Noch ' || (4 - v_pin.fehlversuche)
      || case when v_pin.fehlversuche = 3 then ' Versuch.' else ' Versuche.' end);
  end if;

  update public.trainings_pin set fehlversuche = 0, gesperrt_bis = null where person_id = p_person;
  v_schluessel := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.trainings_sitzung (schluessel, person_id, verein_id, geraet_id, ablauf)
  values (encode(extensions.digest(v_schluessel, 'sha256'), 'hex'), p_person, g.verein_id, g.id, now() + interval '4 hours');
  return jsonb_build_object('sitzung', v_schluessel, 'person', p_person, 'name', v_name);
end;
$$;

-- Gueltige Sitzung dieses Tablets oder null
create function public.training_sitzung_pruefen(p_sitzung text) returns public.trainings_sitzung
language sql stable security definer set search_path = ''
as $$
  select s.* from public.trainings_sitzung s
   where s.schluessel = encode(extensions.digest(coalesce(p_sitzung, ''), 'sha256'), 'hex')
     and s.ablauf > now()
     and s.geraet_id = (public.training_geraet()).id;
$$;

-- Ergebnis eines Durchgangs speichern. Doppeltes Nachsenden mit derselben
-- Kennung wird ignoriert. In Stufe 0.21.0 nur Bowlliard.
create function public.training_speichern(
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
  else
    raise exception 'Dieses Trainingsspiel gibt es noch nicht.';
  end if;

  g := public.training_geraet();
  insert into public.trainingsspiele (kennung, verein_id, person_id, spiel, art, wert, daten, tisch_id, gespielt_am)
  values (p_kennung, s.verein_id, s.person_id, p_spiel, 'allein', p_wert, coalesce(p_daten, '{}'::jsonb), g.tisch_id,
          least(coalesce(p_gespielt_am, now()), now()));
  return jsonb_build_object('stand', 'gespeichert');
end;
$$;

create function public.training_abmelden(p_sitzung text) returns void
language sql security definer set search_path = ''
as $$
  delete from public.trainings_sitzung
   where schluessel = encode(extensions.digest(coalesce(p_sitzung, ''), 'sha256'), 'hex')
     and geraet_id = (public.training_geraet()).id;
$$;

-- Beim Anonymisieren faellt die PIN weg; die Ergebnisse bleiben am
-- namenlosen Eintrag (wie die Partien)
create function public.trainings_pin_anonymisiert() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.trainings_pin where person_id = new.id;
  delete from public.trainings_sitzung where person_id = new.id;
  return new;
end;
$$;
create trigger trainings_pin_anonymisiert
  after update of anonymisiert_am on public.personen
  for each row when (old.anonymisiert_am is null and new.anonymisiert_am is not null)
  execute function public.trainings_pin_anonymisiert();

revoke execute on function public.trainings_pin_setzen(uuid, text) from public, anon;
revoke execute on function public.trainings_pin_loeschen(uuid) from public, anon;
revoke execute on function public.trainings_pin_gesetzt(uuid) from public, anon;
revoke execute on function public.training_geraet() from public, anon, authenticated;
revoke execute on function public.training_spieler() from public, anon;
revoke execute on function public.training_anmelden(uuid, text) from public, anon;
revoke execute on function public.training_sitzung_pruefen(text) from public, anon, authenticated;
revoke execute on function public.training_speichern(text, uuid, text, numeric, jsonb, timestamptz) from public, anon;
revoke execute on function public.training_abmelden(text) from public, anon;
revoke execute on function public.trainings_pin_anonymisiert() from public, anon, authenticated;
grant execute on function public.trainings_pin_setzen(uuid, text) to authenticated;
grant execute on function public.trainings_pin_loeschen(uuid) to authenticated;
grant execute on function public.trainings_pin_gesetzt(uuid) to authenticated;
grant execute on function public.training_spieler() to authenticated;
grant execute on function public.training_anmelden(uuid, text) to authenticated;
grant execute on function public.training_speichern(text, uuid, text, numeric, jsonb, timestamptz) to authenticated;
grant execute on function public.training_abmelden(text) to authenticated;

-- ---------- Datenpflege ----------
-- Die drei Funktionen sind unveraendert bis auf die Trainingsspiele:
-- verein_export (20261013112954) nimmt die Tabelle trainingsspiele mit (PIN
-- und Sitzungen nicht: nur Hashes, ausserhalb der Datenbank wertlos),
-- person_auskunft (20261007100000) zeigt Trainingsspiele und das Datum der PIN,
-- personen_zusammenfuehren (20261112144525) haengt Trainingsspiele um.

create or replace function public.verein_export(p_verein uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_verein public.vereine;
  v_daten  jsonb := '{}'::jsonb;
  v_teil   jsonb;
  t        text;
begin
  select * into v_verein from public.vereine where id = p_verein;
  if v_verein.id is null then
    raise exception 'Verein nicht gefunden.';
  end if;
  if not (public.hat_rolle(p_verein, '{vereinsadmin}')
          or (public.ist_systemadmin() and not v_verein.aktiv)) then
    raise exception 'Exportieren darf der Vereins-Administrator, der Super-Admin nur bei einem gesperrten Verein.';
  end if;

  -- Alles, was an verein_id haengt - ohne Aenderungsprotokoll und Tischstaende.
  foreach t in array array[
    'personen', 'personen_intern', 'tische', 'serien', 'turniere', 'turnier_teilnehmer',
    'partien', 'partien_141', 'aufnahmen_141', 'rating_einstellungen', 'rating_stand',
    'mannschaften', 'mannschaft_spieler', 'benutzer_rechte', 'benutzer_personen', 'einladungen',
    'einwilligungen', 'vertragszustimmungen', 'turnier_anmeldungen', 'trainingsspiele'
  ] loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x where x.verein_id = $1', t)
      into v_teil using p_verein;
    v_daten := v_daten || jsonb_build_object(t, v_teil);
  end loop;

  -- Konten nur mit E-Mail, Name und Rollen im Verein
  v_daten := v_daten || jsonb_build_object('konten', (
    select coalesce(jsonb_agg(jsonb_build_object(
             'email', b.email, 'anzeigename', b.anzeigename,
             'rollen', (select jsonb_agg(r.rolle order by r.rolle) from public.benutzer_rollen r
                         where r.benutzer_id = b.id and r.verein_id = p_verein))), '[]'::jsonb)
      from public.benutzer b
     where exists (select 1 from public.benutzer_rollen r where r.benutzer_id = b.id and r.verein_id = p_verein)));

  -- Tablets ohne ihre Anmeldekennung
  v_daten := v_daten || jsonb_build_object('geraete', (
    select coalesce(jsonb_agg(to_jsonb(g) - 'auth_id'), '[]'::jsonb)
      from public.geraete g where g.verein_id = p_verein));

  update public.vereine set export_am = now() where id = p_verein;
  perform public.protokollieren('verein_exportiert', p_verein, '{}'::jsonb);

  return jsonb_build_object(
    'format', 'cuedesk-export',
    'version', 1,
    'erstellt', now(),
    'verein', to_jsonb(v_verein) - 'export_am' - 'loeschen_ab',
    'daten', v_daten
  );
end;
$$;

create or replace function public.person_auskunft(p_person uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_person public.personen;
  v_verein public.vereine;
  v_selbst boolean;
  v_konten uuid[];
  v_daten jsonb;
begin
  select * into v_person from public.personen where id = p_person;
  if v_person.id is null then
    raise exception 'Spieler nicht gefunden.';
  end if;
  select * into v_verein from public.vereine where id = v_person.verein_id;
  v_selbst := coalesce(public.ist_eigene_person(p_person), false);
  if not (v_selbst or coalesce(public.hat_rolle(v_person.verein_id, '{vereinsadmin,sportwart}'), false)) then
    raise exception 'Auskunft erhalten der Spieler selbst, der Sportwart und der Vereins-Administrator.';
  end if;

  select coalesce(array_agg(benutzer_id), '{}') into v_konten
    from public.benutzer_personen where person_id = p_person;

  v_daten := jsonb_build_object(
    'erstellt_am', now(),
    'verein', v_verein.name,
    'person', to_jsonb(v_person),
    'vertraulich', (select to_jsonb(i) - 'person_id' - 'verein_id'
                      from public.personen_intern i where i.person_id = p_person),

    'konten', (select coalesce(jsonb_agg(jsonb_build_object(
                 'email', b.email,
                 'anzeigename', b.anzeigename,
                 'erstellt_am', b.erstellt_am,
                 'angemeldet_am', b.angemeldet_am,
                 'passwort_festgelegt', coalesce(u.encrypted_password, '') <> '',
                 'rollen', (select coalesce(jsonb_agg(r.rolle order by r.rolle), '[]'::jsonb)
                              from public.benutzer_rollen r
                             where r.benutzer_id = b.id and r.verein_id = v_person.verein_id))), '[]'::jsonb)
                 from public.benutzer b left join auth.users u on u.id = b.id
                where b.id = any(v_konten)),

    'turniere', (select coalesce(jsonb_agg(jsonb_build_object(
                   'name', t.name, 'datum', t.datum, 'disziplin', t.disziplin, 'modus', t.modus,
                   'status', t.status, 'startnummer', tt.startnummer, 'gruppe', tt.gruppe,
                   'endplatz', tt.endplatz, 'rating_eingefroren', tt.rating_eingefroren,
                   'rating_quelle', tt.rating_quelle) order by t.datum desc), '[]'::jsonb)
                   from public.turnier_teilnehmer tt join public.turniere t on t.id = tt.turnier_id
                  where tt.person_id = p_person),

    'anmeldungen', (select coalesce(jsonb_agg(jsonb_build_object(
                      'turnier', t.name, 'datum', t.datum,
                      'angemeldet_am', a.angemeldet_am, 'abgemeldet_am', a.abgemeldet_am)
                      order by a.angemeldet_am desc), '[]'::jsonb)
                      from public.turnier_anmeldungen a join public.turniere t on t.id = a.turnier_id
                     where a.person_id = p_person),

    'mannschaften', (select coalesce(jsonb_agg(jsonb_build_object(
                       'name', m.name, 'saison', m.saison, 'liga', m.liga, 'staffel', m.staffel,
                       'stammspieler', ms.stammspieler, 'kapitaen', ms.kapitaen,
                       'berechtigt_ab', ms.berechtigt_ab, 'position', ms.position)
                       order by m.saison desc, m.rang), '[]'::jsonb)
                       from public.mannschaft_spieler ms join public.mannschaften m on m.id = ms.mannschaft_id
                      where ms.person_id = p_person),

    -- Eigene Seite ist A, wenn die Person dort Spieler oder Partner ist
    'partien', (select coalesce(jsonb_agg(jsonb_build_object(
                  'datum', p.datum,
                  'turnier', t.name,
                  'disziplin', p.disziplin,
                  'phase', p.phase,
                  'gruppe', p.gruppe,
                  'runde', p.runde,
                  'doppel', p.doppel,
                  -- leerer Platz im Doppel: Geist
                  'partner', case when not p.doppel then null
                                  else coalesce(pa.anzeigename, trim(pa.vorname || ' ' || pa.nachname), 'Geist') end,
                  'gegner', coalesce(g.anzeigename, trim(g.vorname || ' ' || g.nachname))
                            || coalesce(' / ' || coalesce(g2.anzeigename, trim(g2.vorname || ' ' || g2.nachname)), ''),
                  'eigene', case when x.seite_a then p.ergebnis_a else p.ergebnis_b end,
                  'gegner_ergebnis', case when x.seite_a then p.ergebnis_b else p.ergebnis_a end,
                  'vorgabe_eigen', case when x.seite_a then p.vorgabe_a else p.vorgabe_b end,
                  'vorgabe_gegner', case when x.seite_a then p.vorgabe_b else p.vorgabe_a end,
                  'status', p.status,
                  'rating_werten', p.rating_werten,
                  'aufnahmen_141', case when x.seite_a then k.aufnahmen_a else k.aufnahmen_b end,
                  'hoechstserie_141', case when x.seite_a then k.hoechstserie_a else k.hoechstserie_b end,
                  'begonnen', p.begonnen,
                  'beendet', p.beendet) order by p.datum desc, p.beendet desc nulls last), '[]'::jsonb)
                  from public.partien p
                  cross join lateral (select coalesce(p_person in (p.spieler_a, p.partner_a), false) as seite_a) x
                  left join public.turniere t on t.id = p.turnier_id
                  -- Partner: der andere Spieler der eigenen Seite
                  left join public.personen pa on pa.id = case
                    when p.spieler_a = p_person then p.partner_a
                    when p.partner_a = p_person then p.spieler_a
                    when p.spieler_b = p_person then p.partner_b
                    else p.spieler_b end
                  left join public.personen g on g.id = case when x.seite_a then p.spieler_b else p.spieler_a end
                  left join public.personen g2 on g2.id = case when x.seite_a then p.partner_b else p.partner_a end
                  left join public.partien_141 k on k.partie_id = p.id
                 where p_person in (p.spieler_a, p.spieler_b, p.partner_a, p.partner_b)),

    'aufnahmen_141', (select coalesce(jsonb_agg(jsonb_build_object(
                        'datum', p.datum, 'lfd_nr', a.lfd_nr, 'baelle', a.baelle, 'punkte', a.punkte,
                        'gesamt', a.gesamt, 'art', a.art, 'markierung', a.markierung, 'zeitpunkt', a.zeitpunkt)
                        order by p.datum, a.partie_id, a.lfd_nr), '[]'::jsonb)
                        from public.aufnahmen_141 a join public.partien p on p.id = a.partie_id
                       where a.spieler = p_person),

    'rating', (select coalesce(jsonb_agg(jsonb_build_object(
                 'stichtag', s.stichtag, 'disziplin', s.disziplin, 'wert', s.wert,
                 'racks', s.racks, 'quelle', s.quelle) order by s.stichtag desc, s.disziplin), '[]'::jsonb)
                 from public.rating_stand s where s.person_id = p_person),

    'trainings_pin_festgelegt', (select t.geaendert_am from public.trainings_pin t where t.person_id = p_person),

    'trainingsspiele', (select coalesce(jsonb_agg(jsonb_build_object(
                          'spiel', x.spiel, 'art', x.art, 'gespielt_am', x.gespielt_am, 'wert', x.wert,
                          'gewonnen', x.gewonnen, 'gegner_gast', x.gegner_gast,
                          'gegner', coalesce(g.anzeigename, trim(g.vorname || ' ' || g.nachname)),
                          'daten', x.daten) order by x.gespielt_am desc), '[]'::jsonb)
                          from public.trainingsspiele x left join public.personen g on g.id = x.gegner_id
                         where x.person_id = p_person),

    'aenderungen', (select coalesce(jsonb_agg(jsonb_build_object(
                      'zeitpunkt', a.zeitpunkt, 'tabelle', a.tabelle, 'aktion', a.aktion,
                      'vorher', a.vorher, 'nachher', a.nachher) order by a.zeitpunkt desc), '[]'::jsonb)
                      from public.aenderungen a
                     where a.verein_id = v_person.verein_id
                       and a.tabelle in ('personen', 'personen_intern', 'benutzer_personen', 'einladungen',
                                         'turnier_anmeldungen', 'mannschaft_spieler')
                       and (a.datensatz_id = p_person::text
                            or a.vorher ->> 'person_id' = p_person::text
                            or a.nachher ->> 'person_id' = p_person::text)),

    'aenderungen_durch_konto', (select coalesce(jsonb_object_agg(x.tabelle, x.anzahl), '{}'::jsonb)
                                  from (select a.tabelle, count(*) as anzahl
                                          from public.aenderungen a
                                         where a.verein_id = v_person.verein_id and a.benutzer_id = any(v_konten)
                                         group by a.tabelle) x)
  );

  perform public.protokollieren('auskunft_erstellt', v_person.verein_id,
    jsonb_build_object('person', p_person, 'selbst', v_selbst));
  return v_daten;
end;
$$;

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

  -- Rating-Stand des doppelten Eintrags faellt mit ihm weg (Kaskade)
  delete from public.personen where id = p_weg;

  perform public.protokollieren('spieler_zusammengefuehrt', v_verein, jsonb_build_object(
    'behalten', trim(v_b.vorname || ' ' || v_b.nachname),
    'aufgeloest', trim(v_w.vorname || ' ' || v_w.nachname),
    'turniere', v_turniere, 'partien', v_partien));

  return jsonb_build_object('turniere', v_turniere, 'partien', v_partien);
end;
$$;
