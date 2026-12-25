-- Trainingsspiele je Verein freischalten (0.22.0)
--
-- Der Vereins-Administrator schaltet sie auf der Seite "System" frei
-- (vereine.einstellungen -> training = true). Ohne Eintrag sind sie gesperrt.
-- Gesperrt heisst: keine Spielerliste und keine Anmeldung am Tablet. Wer schon
-- angemeldet ist, darf seinen Durchgang noch speichern (training_speichern
-- bleibt unveraendert). PINs und Ergebnisse bleiben erhalten.

create function public.training_freigeschaltet(p_verein uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select v.einstellungen -> 'training' = 'true'::jsonb
                     from public.vereine v where v.id = p_verein), false);
$$;
revoke execute on function public.training_freigeschaltet(uuid) from public, anon, authenticated;

-- Unveraendert bis auf die Pruefung der Freischaltung
create or replace function public.training_spieler()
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
  if not public.training_freigeschaltet(g.verein_id) then
    raise exception 'Training ist in diesem Verein nicht freigeschaltet.';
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

create or replace function public.training_anmelden(p_person uuid, p_pin text) returns jsonb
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
  if not public.training_freigeschaltet(g.verein_id) then
    return jsonb_build_object('fehler', 'Training ist in diesem Verein nicht freigeschaltet.');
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
