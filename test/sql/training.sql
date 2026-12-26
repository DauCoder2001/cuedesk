-- Trainingsspiele: Trainings-PIN, Anmeldung am Tablet, Speichern, wer was
-- lesen darf, Anonymisieren und Zusammenfuehren.
\set ON_ERROR_STOP 1
begin;
\ir _vorbereitung.sql

do $$
declare
  v_verein  uuid := pg_temp.id('verein');
  v_mitgl   uuid := pg_temp.id('konto_mitglied');
  v_leiter  uuid := pg_temp.id('konto_leiter');
  v_admin   uuid := pg_temp.id('konto_admin');
  v_geraet_konto uuid := gen_random_uuid();
  v_geraet  uuid;
  v_p       uuid;
  v_q       uuid;
  v_gast    uuid;
  r         jsonb;
  v_sitzung text;
  v_sitzung_q text;
  v_foul uuid := gen_random_uuid();
  v_kennung uuid := gen_random_uuid();
  v_frames  jsonb := '[[10],[10],[10],[4,6],[10],[10],[8,0],[3,7],[10],[10,10,10]]';
  v_anzahl  int;
  i         int;
begin
  -- Spieler P gehoert dem Probekonto "mitglied"; Q ist ein Doppel von P; dazu ein Gast
  insert into public.personen (verein_id, vorname, nachname, status) values (v_verein, 'Paula', 'Probe', 'mitglied') returning id into v_p;
  insert into public.personen (verein_id, vorname, nachname, status) values (v_verein, 'Paula', 'Doppelt', 'mitglied') returning id into v_q;
  insert into public.personen (verein_id, vorname, nachname, status) values (v_verein, 'Gerd', 'Gast', 'gast') returning id into v_gast;
  insert into public.benutzer_personen (benutzer_id, person_id, verein_id) values (v_mitgl, v_p, v_verein);

  -- Ein Tablet des Probevereins
  insert into auth.users (id, email, aud, role)
  values (v_geraet_konto, 'probe-geraet-' || substr(md5(random()::text), 1, 8) || '@example.invalid', 'authenticated', 'authenticated');
  insert into public.geraete (verein_id, auth_id, name) values (v_verein, v_geraet_konto, 'Probe-Tablet') returning id into v_geraet;

  -- PIN festlegen: nur der Spieler selbst, nur 4 Ziffern, keine leichte
  perform pg_temp.als('leiter');
  perform pg_temp.erwarte_fehler(format('select public.trainings_pin_setzen(%L, %L)', v_p, '2580'),
    'nur der Spieler selbst', 'Turnierleiter setzt fremde PIN');
  perform pg_temp.als('mitglied');
  perform pg_temp.erwarte_fehler(format('select public.trainings_pin_setzen(%L, %L)', v_p, '258'), 'genau 4 Ziffern', 'drei Ziffern');
  perform pg_temp.erwarte_fehler(format('select public.trainings_pin_setzen(%L, %L)', v_p, '25a0'), 'genau 4 Ziffern', 'Buchstabe');
  perform pg_temp.erwarte_fehler(format('select public.trainings_pin_setzen(%L, %L)', v_p, '7777'), 'zu leicht', 'gleiche Ziffern');
  perform pg_temp.erwarte_fehler(format('select public.trainings_pin_setzen(%L, %L)', v_p, '1234'), 'zu leicht', '1234');
  perform public.trainings_pin_setzen(v_p, '2580');
  perform pg_temp.erwarte((public.trainings_pin_gesetzt(v_p) ->> 'gesetzt')::boolean, 'PIN gesetzt');
  perform pg_temp.erwarte((select pin_hash from public.trainings_pin where person_id = v_p) <> '2580', 'PIN nur als Hash');

  -- Mitglied am eigenen Konto ist kein Tablet
  r := public.training_anmelden(v_p, '2580');
  perform pg_temp.erwarte(r ->> 'fehler' like 'Nur an einem Tablet%', 'Anmelden nur am Tablet');

  -- Ohne Freischaltung (Standard) weder Spielerliste noch Anmeldung
  perform set_config('request.jwt.claims', json_build_object('sub', v_geraet_konto, 'role', 'authenticated')::text, true);
  perform pg_temp.erwarte_fehler('select * from public.training_spieler()', 'nicht freigeschaltet', 'Liste ohne Freischaltung');
  r := public.training_anmelden(v_p, '2580');
  perform pg_temp.erwarte(r ->> 'fehler' like '%nicht freigeschaltet%', 'Anmelden ohne Freischaltung: ' || r::text);
  update public.vereine set einstellungen = einstellungen || '{"training": "ja"}' where id = v_verein;
  r := public.training_anmelden(v_p, '2580');
  perform pg_temp.erwarte(r ->> 'fehler' like '%nicht freigeschaltet%', 'nur true schaltet frei: ' || r::text);
  -- Der Vereins-Administrator schaltet frei, ein Turnierleiter kann es nicht
  perform pg_temp.als('leiter');
  execute 'set local role authenticated';
  update public.vereine set einstellungen = einstellungen || '{"training": true}' where id = v_verein;
  execute 'reset role';
  perform pg_temp.erwarte(not public.training_freigeschaltet(v_verein), 'Turnierleiter kann nicht freischalten');
  perform pg_temp.als('admin');
  execute 'set local role authenticated';
  update public.vereine set einstellungen = einstellungen || '{"training": true}' where id = v_verein;
  execute 'reset role';
  perform pg_temp.erwarte(public.training_freigeschaltet(v_verein), 'Vereins-Admin schaltet frei');

  -- Am Tablet: Auswahl nur mit Mitgliedern, Hinweis auf PIN
  perform set_config('request.jwt.claims', json_build_object('sub', v_geraet_konto, 'role', 'authenticated')::text, true);
  perform pg_temp.erwarte((select hat_pin from public.training_spieler() where id = v_p), 'P mit PIN in der Auswahl');
  perform pg_temp.erwarte(not (select hat_pin from public.training_spieler() where id = v_q), 'Q ohne PIN in der Auswahl');
  perform pg_temp.erwarte(not exists (select 1 from public.training_spieler() where id = v_gast), 'Gast nicht in der Auswahl');

  -- Falsche PIN: Zaehler, nach 5 Fehlversuchen gesperrt, auch mit richtiger PIN
  r := public.training_anmelden(v_p, '0000');
  perform pg_temp.erwarte(r ->> 'fehler' like '%Noch 4 Versuche%', 'erster Fehlversuch: ' || r::text);
  for i in 2..4 loop
    r := public.training_anmelden(v_p, '0000');
  end loop;
  r := public.training_anmelden(v_p, '0000');
  perform pg_temp.erwarte(r ->> 'fehler' like '%15 Minuten gesperrt%', 'fuenfter Fehlversuch sperrt: ' || r::text);
  r := public.training_anmelden(v_p, '2580');
  perform pg_temp.erwarte(r ->> 'fehler' like '%gesperrt bis%', 'gesperrt trotz richtiger PIN: ' || r::text);
  update public.trainings_pin set gesperrt_bis = now() - interval '1 second' where person_id = v_p;

  r := public.training_anmelden(v_q, '2580');
  perform pg_temp.erwarte(r ->> 'fehler' like '%noch keine Trainings-PIN%', 'Q ohne PIN');

  r := public.training_anmelden(v_p, '2580');
  v_sitzung := r ->> 'sitzung';
  perform pg_temp.erwarte(v_sitzung is not null and r ->> 'name' = 'Paula Probe', 'Anmeldung: ' || r::text);
  perform pg_temp.erwarte((select schluessel from public.trainings_sitzung where person_id = v_p) <> v_sitzung, 'Sitzung nur als Hash');

  -- Seite "Live": Das Tablet meldet den Durchgang, die Leitung sieht ihn
  perform public.geraet_training(10);
  perform public.geraet_training(11);
  perform pg_temp.erwarte((select seit = now() - interval '10 minutes' from public.geraete_training where geraet_id = v_geraet), 'Beginn bleibt bei Folgemeldung');
  perform pg_temp.als('leiter');
  execute 'set local role authenticated';
  select count(*) into v_anzahl from public.geraete_training where geraet_id = v_geraet;
  execute 'reset role';
  perform pg_temp.erwarte(v_anzahl = 1, 'Turnierleiter sieht laufendes Training');
  perform pg_temp.als('mitglied');
  perform public.geraet_training(null);
  execute 'set local role authenticated';
  select count(*) into v_anzahl from public.geraete_training where geraet_id = v_geraet;
  execute 'reset role';
  perform pg_temp.erwarte(v_anzahl = 0, 'Mitglied sieht es nicht');
  perform pg_temp.erwarte(exists (select 1 from public.geraete_training where geraet_id = v_geraet), 'Mitglied beendet es nicht');
  perform pg_temp.erwarte(not has_table_privilege('authenticated', 'public.geraete_training', 'insert,update,delete')
                      and not has_table_privilege('anon', 'public.geraete_training', 'select'), 'Meldung nur ueber die Funktion');
  perform set_config('request.jwt.claims', json_build_object('sub', v_geraet_konto, 'role', 'authenticated')::text, true);
  perform public.geraet_training(null);
  perform pg_temp.erwarte(not exists (select 1 from public.geraete_training where geraet_id = v_geraet), 'Meldung beendet');

  -- Nach dem Sperren laesst sich ein laufender Durchgang noch speichern
  update public.vereine set einstellungen = einstellungen || '{"training": false}' where id = v_verein;
  -- Speichern
  r := public.training_speichern(v_sitzung, v_kennung, 'bowlliard', 228, jsonb_build_object('frames', v_frames));
  perform pg_temp.erwarte(r ->> 'stand' = 'gespeichert', 'Bowlliard gespeichert');
  r := public.training_speichern(v_sitzung, v_kennung, 'bowlliard', 228, jsonb_build_object('frames', v_frames));
  perform pg_temp.erwarte(r ->> 'stand' = 'schon_gespeichert', 'doppelt gesendet zaehlt einmal');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 301, %L)', v_sitzung, gen_random_uuid(), 'bowlliard', jsonb_build_object('frames', v_frames)),
    'zwischen 0 und 300', 'Bowlliard ueber 300');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 100, %L)', v_sitzung, gen_random_uuid(), 'bowlliard', '{"frames":[]}'),
    'genau 10 Frames', 'Bowlliard ohne Frames');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 100, %L)', v_sitzung, gen_random_uuid(), 'bowlliard', '{}'),
    'genau 10 Frames', 'Bowlliard, Frames fehlen ganz');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 100, %L)', v_sitzung, gen_random_uuid(), 'bowlliard',
    jsonb_build_object('frames', jsonb_set(v_frames, '{0}', '[11]'))), 'ungültige Werte', 'Bowlliard, 11 Kugeln');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 40, %L)', v_sitzung, gen_random_uuid(), 'rotation', '{}'),
    'genau 5 Racks', 'Rotation ohne Racks');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 200, %L)', 'falsch', gen_random_uuid(), 'bowlliard', jsonb_build_object('frames', v_frames)),
    'abgelaufen', 'falsche Sitzung');

  -- Equal Offense: Stufe, 10 Versuche, Grenze je Stufe, Summe
  r := public.training_speichern(v_sitzung, gen_random_uuid(), 'equal_offense', 96, '{"stufe": 2, "versuche": [11,8,15,6,9,10,7,12,8,10]}');
  perform pg_temp.erwarte(r ->> 'stand' = 'gespeichert', 'Equal Offense gespeichert');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 10, %L)', v_sitzung, gen_random_uuid(), 'equal_offense', '{"stufe": 6, "versuche": [1,1,1,1,1,1,1,1,1,1]}'), 'zwischen 1 und 5', 'Stufe 6');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 9, %L)', v_sitzung, gen_random_uuid(), 'equal_offense', '{"stufe": 1, "versuche": [1,1,1,1,1,1,1,1,1]}'), 'genau 10 Versuche', 'neun Versuche');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 10, %L)', v_sitzung, gen_random_uuid(), 'equal_offense', '{"stufe": 1, "versuche": [1,1,1,1,1,1,1,1,1,"x"]}'), 'genau 10 Versuche', 'Text statt Zahl');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 25, %L)', v_sitzung, gen_random_uuid(), 'equal_offense', '{"stufe": 3, "versuche": [16,1,1,1,1,1,1,1,1,1]}'), 'höchstens 15', '16 Kugeln in Stufe 3');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 99, %L)', v_sitzung, gen_random_uuid(), 'equal_offense', '{"stufe": 1, "versuche": [1,1,1,1,1,1,1,1,1,1]}'), 'Summe passt nicht', 'falsche Summe');

  -- Progressive X-Ball: unterbrochen, dann gewonnen; das Tablet bekommt den Stand
  perform public.training_speichern(v_sitzung, gen_random_uuid(), 'x_ball', 5, '{"klasse": 5, "start": 0, "racks": [0,3,0,0]}', now() - interval '10 minutes');
  r := public.training_stand(v_sitzung);
  perform pg_temp.erwarte((r ->> 'bowlliard')::numeric = 228 and r -> 'equal_offense' = '[[2, 96]]' and r #>> '{x_ball,racks,1}' = '3', 'eigener Stand: ' || r::text);
  perform pg_temp.erwarte((select gewonnen is null from public.trainingsspiele where person_id = v_p and spiel = 'x_ball'), 'unterbrochener Satz');
  perform public.training_speichern(v_sitzung, gen_random_uuid(), 'x_ball', 5, '{"klasse": 5, "start": 2, "racks": [0,0,0]}');
  perform pg_temp.erwarte((select count(*) = 1 from public.trainingsspiele where person_id = v_p and spiel = 'x_ball' and gewonnen), 'gewonnener Satz');
  perform pg_temp.erwarte(public.training_stand(v_sitzung) #>> '{x_ball,start}' = '2', 'Stand vom letzten Eintrag');
  perform public.training_speichern(v_sitzung, gen_random_uuid(), 'x_ball', 2, '{"klasse": 2, "start": -4, "racks": [2]}');
  perform pg_temp.erwarte((select count(*) = 1 from public.trainingsspiele where person_id = v_p and spiel = 'x_ball' and not gewonnen), 'verlorener Satz');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 16, %L)', v_sitzung, gen_random_uuid(), 'x_ball', '{"klasse": 16, "start": 0, "racks": [0]}'), 'zwischen 2 und 15', '16 Kugeln');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 5, %L)', v_sitzung, gen_random_uuid(), 'x_ball', '{"klasse": 5, "start": 5, "racks": [0]}'), 'Stand zu Beginn', 'Start bei 5');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 5, %L)', v_sitzung, gen_random_uuid(), 'x_ball', '{"klasse": 5, "start": 0, "racks": []}'), 'fehlen die Racks', 'ohne Racks');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 5, %L)', v_sitzung, gen_random_uuid(), 'x_ball', '{"klasse": 5, "start": 4, "racks": [0,0]}'), 'Rack 2 passt nicht', 'nach dem Satzende weitergespielt');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 5, %L)', v_sitzung, gen_random_uuid(), 'x_ball', '{"klasse": 5, "start": 0, "racks": [6]}'), 'Rack 1 passt nicht', 'mehr Restkugeln als im Spiel');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 9, %L)', v_sitzung, gen_random_uuid(), 'x_ball', '{"klasse": 5, "start": 0, "racks": [0]}'), 'passt nicht zur Kugelzahl', 'falscher Wert');
  perform pg_temp.erwarte_fehler(format('select public.training_stand(%L)', 'falsch'), 'abgelaufen', 'Stand ohne Anmeldung');
  perform pg_temp.erwarte(not has_function_privilege('anon', 'public.training_stand(text)', 'execute')
                      and not has_function_privilege('authenticated', 'public.training_zahlen(jsonb)', 'execute'), 'Rechte der neuen Funktionen');

  -- Satz bis 10: bei 5 noch offen, erst bei 10 gewonnen
  delete from public.trainingsspiele where person_id = v_p and spiel = 'x_ball';
  perform public.training_speichern(v_sitzung, gen_random_uuid(), 'x_ball', 5, '{"klasse": 5, "start": 4, "racks": [0], "ziel": 10}', now() - interval '1 minute');
  perform pg_temp.erwarte((select gewonnen is null from public.trainingsspiele where person_id = v_p and spiel = 'x_ball'), '+5 von 10 noch offen');
  perform public.training_speichern(v_sitzung, gen_random_uuid(), 'x_ball', 5, '{"klasse": 5, "start": -9, "racks": [2], "ziel": 10}');
  perform pg_temp.erwarte((select count(*) = 1 from public.trainingsspiele where person_id = v_p and spiel = 'x_ball' and not gewonnen), '-10 verloren');
  perform pg_temp.erwarte(public.training_stand(v_sitzung) #>> '{x_ball,ziel}' = '10', 'Satzlaenge im Stand');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 5, %L)', v_sitzung, gen_random_uuid(), 'x_ball', '{"klasse": 5, "start": 0, "racks": [0], "ziel": 7}'), 'bis 5 oder 10', 'Satz bis 7');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 5, %L)', v_sitzung, gen_random_uuid(), 'x_ball', '{"klasse": 5, "start": 6, "racks": [0], "ziel": 5}'), 'Stand zu Beginn', 'Start 6 bei Satz bis 5');

  -- Bowlliard mit Strafpunkten
  perform public.training_speichern(v_sitzung, v_foul, 'bowlliard', 226, jsonb_build_object('frames', v_frames, 'fouls', '[1, 4]'::jsonb));
  delete from public.trainingsspiele where kennung = v_foul;
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 100, %L)', v_sitzung, gen_random_uuid(), 'bowlliard', jsonb_build_object('frames', v_frames, 'fouls', '[1, 1]'::jsonb)), 'Fouls passen nicht', 'Foul doppelt');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 100, %L)', v_sitzung, gen_random_uuid(), 'bowlliard', jsonb_build_object('frames', v_frames, 'fouls', '[21]'::jsonb)), 'Fouls passen nicht', 'Foul ohne Aufnahme');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 100, %L)', v_sitzung, gen_random_uuid(), 'bowlliard', jsonb_build_object('frames', v_frames, 'fouls', 'x')), 'Fouls passen nicht', 'Fouls unlesbar');

  -- One Pocket und Rotation allein
  perform public.training_speichern(v_sitzung, gen_random_uuid(), 'one_pocket', 35, '{"racks": [6,9,0,15,5]}');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 16, %L)', v_sitzung, gen_random_uuid(), 'one_pocket', '{"racks": [16,0,0,0,0]}'), 'genau 5 Racks', '16 Kugeln im Rack');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 9, %L)', v_sitzung, gen_random_uuid(), 'one_pocket', '{"racks": [1,1,1,1,1]}'), 'Summe passt nicht', 'One Pocket, falsche Summe');
  perform public.training_speichern(v_sitzung, gen_random_uuid(), 'rotation', 27, '{"racks": [[1,2,9],[],[15],[],[]]}');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 2, %L)', v_sitzung, gen_random_uuid(), 'rotation', '{"racks": [[1,1],[],[],[],[]]}'), 'Rack 1 enthält', 'Kugel doppelt');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 0, %L)', v_sitzung, gen_random_uuid(), 'rotation', '{"racks": [[],[],[0],[],[]]}'), 'Rack 3 enthält', 'Kugel 0');
  perform pg_temp.erwarte_fehler(format('select public.training_speichern(%L, %L, %L, 5, %L)', v_sitzung, gen_random_uuid(), 'rotation', '{"racks": [[1],[],[],[],[]]}'), 'Summe passt nicht', 'Rotation, falsche Summe');

  -- Zu zweit: P gegen Q (eigene Anmeldung), beide bekommen ihre Zeile
  v_sitzung_q := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.trainings_sitzung (schluessel, person_id, verein_id, geraet_id, ablauf)
  values (encode(extensions.digest(v_sitzung_q, 'sha256'), 'hex'), v_q, v_verein, v_geraet, now() + interval '1 hour');
  r := public.training_partie_speichern(v_sitzung, v_sitzung_q, gen_random_uuid(), gen_random_uuid(), 'one_pocket', '{"eigene": -1, "gegner": 8, "gewonnen": false, "ende": "punkte", "anstoss": true}');
  perform pg_temp.erwarte(r ->> 'stand' = 'gespeichert', 'Partie gespeichert');
  perform pg_temp.erwarte((select wert = -1 and not gewonnen and gegner_id = v_q and not gegner_gast from public.trainingsspiele where person_id = v_p and art = 'zu_zweit'), 'Zeile fuer P');
  perform pg_temp.erwarte((select wert = 8 and gewonnen and gegner_id = v_p and daten = '{"eigene": 8, "gegner": -1, "ende": "punkte", "anstoss": false}' from public.trainingsspiele where person_id = v_q and art = 'zu_zweit'), 'Zeile fuer Q gespiegelt');
  -- Gegen einen Gast: eine Zeile ohne Namen
  perform public.training_partie_speichern(v_sitzung, null, gen_random_uuid(), null, 'rotation', '{"eigene": 61, "gegner": 12, "gewonnen": true, "ende": "punkte", "anstoss": false}');
  perform pg_temp.erwarte((select gegner_gast and gegner_id is null and gewonnen from public.trainingsspiele where person_id = v_p and spiel = 'rotation' and art = 'zu_zweit'), 'Gast ohne Namen');
  r := public.training_stand(v_sitzung);
  perform pg_temp.erwarte(r -> 'one_pocket' = '{"bestes": 35, "partien": 1, "siege": 0}' and r -> 'rotation' = '{"bestes": 27, "partien": 1, "siege": 1}', 'Bilanz: ' || r::text);
  perform pg_temp.erwarte_fehler(format('select public.training_partie_speichern(%L, %L, %L, %L, %L, %L)', v_sitzung, v_sitzung, gen_random_uuid(), gen_random_uuid(), 'rotation', '{"eigene": 61, "gegner": 0, "gewonnen": true, "ende": "punkte", "anstoss": true}'), 'dieselbe Person', 'gegen sich selbst');
  perform pg_temp.erwarte_fehler(format('select public.training_partie_speichern(%L, %L, %L, %L, %L, %L)', v_sitzung, 'falsch', gen_random_uuid(), gen_random_uuid(), 'rotation', '{"eigene": 61, "gegner": 0, "gewonnen": true, "ende": "punkte", "anstoss": true}'), 'Gegners ist abgelaufen', 'Gegner nicht angemeldet');
  perform pg_temp.erwarte_fehler(format('select public.training_partie_speichern(%L, null, %L, null, %L, %L)', v_sitzung, gen_random_uuid(), 'rotation', '{"eigene": 40, "gegner": 20, "gewonnen": true, "ende": "punkte", "anstoss": true}'), 'Rotation: Der Spielstand', 'Sieg ohne 61');
  perform pg_temp.erwarte_fehler(format('select public.training_partie_speichern(%L, null, %L, null, %L, %L)', v_sitzung, gen_random_uuid(), 'one_pocket', '{"eigene": 8, "gegner": 3, "gewonnen": false, "ende": "punkte", "anstoss": true}'), 'One Pocket: Der Spielstand', 'Sieger vertauscht');
  perform pg_temp.erwarte_fehler(format('select public.training_partie_speichern(%L, null, %L, null, %L, %L)', v_sitzung, gen_random_uuid(), 'one_pocket', '{"eigene": 8}'), 'unvollständig', 'unvollstaendige Partie');
  perform pg_temp.erwarte_fehler(format('select public.training_partie_speichern(%L, null, %L, null, %L, %L)', v_sitzung, gen_random_uuid(), 'bowlliard', '{}'), 'nicht zu zweit', 'Bowlliard zu zweit');
  perform pg_temp.erwarte(not has_function_privilege('anon', 'public.training_partie_speichern(text, text, uuid, uuid, text, jsonb, timestamptz)', 'execute'), 'Partie nur angemeldet');
  delete from public.trainingsspiele where person_id = v_q;

  -- Fuer die Zaehlungen unten bleibt nur das Bowlliard-Ergebnis
  delete from public.trainingsspiele where person_id = v_p and spiel <> 'bowlliard';

  -- Andere Sitzung nach PIN-Wechsel ungueltig
  perform pg_temp.als('mitglied');
  perform public.trainings_pin_setzen(v_p, '3691');
  perform pg_temp.erwarte(not exists (select 1 from public.trainings_sitzung where person_id = v_p), 'PIN-Wechsel beendet Sitzungen');

  -- Lesen: der Spieler selbst und Vereins-Admin ja, Turnierleiter nein, PIN niemand
  perform pg_temp.als('mitglied');
  execute 'set local role authenticated';
  select count(*) into v_anzahl from public.trainingsspiele where person_id = v_p;
  execute 'reset role';
  perform pg_temp.erwarte(v_anzahl = 1, 'Spieler sieht eigenes Ergebnis');
  perform pg_temp.als('leiter');
  execute 'set local role authenticated';
  select count(*) into v_anzahl from public.trainingsspiele where person_id = v_p;
  execute 'reset role';
  perform pg_temp.erwarte(v_anzahl = 0, 'Turnierleiter sieht es nicht');
  perform pg_temp.als('admin');
  execute 'set local role authenticated';
  select count(*) into v_anzahl from public.trainingsspiele where person_id = v_p;
  execute 'reset role';
  perform pg_temp.erwarte(v_anzahl = 1, 'Vereins-Admin sieht es');
  perform pg_temp.erwarte(not has_table_privilege('authenticated', 'public.trainings_pin', 'select')
                      and not has_table_privilege('authenticated', 'public.trainings_sitzung', 'select')
                      and not has_table_privilege('anon', 'public.trainings_pin', 'select'), 'PIN und Sitzungen nicht lesbar');

  -- Auskunft und Export enthalten die Trainingsspiele
  perform pg_temp.erwarte(jsonb_array_length(public.person_auskunft(v_p) -> 'trainingsspiele') = 1, 'Auskunft');
  perform pg_temp.erwarte(jsonb_array_length(public.verein_export(v_verein) -> 'daten' -> 'trainingsspiele') = 1, 'Export');

  -- Zusammenfuehren: Ergebnisse von Q gehen auf P ueber
  insert into public.trainingsspiele (kennung, verein_id, person_id, spiel, wert, daten)
  values (gen_random_uuid(), v_verein, v_q, 'bowlliard', 150, jsonb_build_object('frames', v_frames));
  perform public.personen_zusammenfuehren(v_p, v_q);
  perform pg_temp.erwarte((select count(*) from public.trainingsspiele where person_id = v_p) = 2, 'Zusammenfuehren haengt um');

  -- Anonymisieren: PIN weg, Ergebnisse bleiben
  perform public.person_anonymisieren(v_p);
  perform pg_temp.erwarte(not exists (select 1 from public.trainings_pin where person_id = v_p), 'PIN nach Anonymisieren weg');
  perform pg_temp.erwarte((select count(*) from public.trainingsspiele where person_id = v_p) = 2, 'Ergebnisse bleiben');
end $$;

\echo 'training: ok'
rollback;
