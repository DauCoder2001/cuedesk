# Änderungen an CueDesk

## 0.48.0 – 02.01.2027

- **Anmeldeseite**: Unten führt der neue Link **Tablet oder Fernseher koppeln** direkt zum Kopplungscode. Der Zusatz `?geraet` in der Adresse muss nicht mehr eingetippt werden, funktioniert aber weiterhin.
- **Kopplungscode**: Mit **Zurück zur Anmeldung** geht es von dort wieder zur normalen Anmeldung, falls jemand den Link aus Versehen angetippt hat. Bisher blieb der Browser auf der Geräteseite. Dazu steht jetzt dort, wer den Code wo einträgt.

## 0.47.0 – 31.12.2026

- **Turnier**: Vor der Auslosung ist jetzt immer der nächste Schritt grün: **Anwesende ankreuzen**, bis genug Teilnehmer da sind, dann die Auswahl der **Disziplin** (falls noch offen) und **Disziplin festlegen**, **Modus festlegen** und **Auslosen und starten**.
- **Gast hinzufügen** wird grün, sobald ein Name im Feld steht, auch im Fenster „Anwesende ankreuzen“ und beim Teamvergleich.

## 0.46.0 – 31.12.2026

- **Neues Turnier**: Auch die **Disziplin** lässt sich jetzt ohne Serie „Am Turniertag festlegen“, wie der Modus. Bisher ging das nur bei Serien ohne feste Disziplin und hieß dort „noch offen“. Gewählt wird sie vor der Auslosung im Turnier.

## 0.45.1 – 31.12.2026

- **Neues Turnier**: Bei **Disziplin** „noch offen“ steht „wird am Spieltag festgelegt“ jetzt unter dem Feld, wie die Erklärung beim Modus. Im Feld war der Text abgeschnitten.

## 0.45.0 – 31.12.2026

- **Trainingsspiele**: **Progressive X-Ball** heißt jetzt **Run-Out X-Ball**, am Tablet, im Reiter **Trainingsspiele** und in der Hilfe. Regeln und Hilfe nennen die Herkunft: angelehnt an „Progressive X-Ball“. Gespielt und gezählt wird wie bisher; Ergebnisse und unterbrochene Sätze bleiben erhalten.

## 0.44.0 – 31.12.2026

- **Trainingsspiele**: **Equal Offense** heißt jetzt **Run-Out 15+**, am Tablet, im Reiter **Trainingsspiele** und in der Hilfe. Regeln und Hilfe nennen die Herkunft: angelehnt an „Equal Offense“ von Jerry Briesath. Bisherige Ergebnisse bleiben erhalten.
- **Run-Out 15+**: Stufe 5 entfällt, Stufe 4 ist die höchste. Zurück geht es nur noch, wenn der erste Durchgang nach dem Aufstieg nicht einmal das halbe Ziel schafft (Stufe 2 und 3: 60 statt 80 und 70, Stufe 4: 85 statt 130).

## 0.43.0 – 31.12.2026

- **Neues Turnier**: Das Feld **Serie** steht jetzt oben neben Name und Datum. Statt „keine“ heißt es „ohne Serie“ oder, wenn es keine aktive Serie gibt, „keine Serie angelegt“.
- **Serien**: Neuer Knopf **Neues Turnier** unter „Turniere der Serie“. Er öffnet das Turnierformular mit der schon ausgewählten Serie.
- Nach **Abbrechen** bleibt die Serie nicht mehr für das nächste neue Turnier ausgewählt.

## 0.42.0 – 31.12.2026

- **Chat**: Neuer Knopf **🎱** neben dem Textfeld. Er öffnet eine Auswahl von 16 Emojis, die ein Tipp in die Nachricht einsetzt.

## 0.41.1 – 31.12.2026

- **Suchmaschinen**: Die Testfassung und die alte Adresse der Offline-Scoreboards (daucoder2001.github.io/scoreboards) bitten Google und andere, sie nicht in die Suche aufzunehmen. app.cuedesk.de und scoreboards.cuedesk.de bleiben auffindbar.

## 0.41.0 – 31.12.2026

- **Auswertung und Archiv**: Unter **gegen** stehen für den direkten Vergleich nur noch Spieler, gegen die der erste Spieler wirklich gespielt hat, mit der Zahl der Begegnungen. Saison, Disziplin und Turnierart zählen dabei mit, Doppel nicht.

## 0.40.1 – 31.12.2026

- **Vertrag zur Auftragsverarbeitung**: Die Liste der Daten nennt jetzt auch Herkunftsverein und Weg der Anlage bei Gästen. Es bleibt bei Fassung 1.

## 0.40.0 – 31.12.2026

- **Spieler**: Bei Gästen steht jetzt, woher sie kommen: neues Feld **Verein (Herkunft)**, dazu Datum und Weg der Anlage, zum Beispiel „aus Mannschaftspass“. Der Verein steht auch in der Liste, und die Suche findet ihn.
- Aus Mannschaftspass, Spielbericht und Ligaspieltag trägt CueDesk den Verein selbst ein. Bei vorhandenen Gästen ist er nachgetragen, soweit ihr Spieltag den Gegner nennt.
- Hilfe, Datenschutzerklärung und Auskunft sind ergänzt.

## 0.39.2 – 30.12.2026

- **Trainingsspiele**: Bei One Pocket und Rotation heißt **Anderer Gegner** jetzt **Gegner wechseln** und erscheint nur noch, wenn der letzte Gegner angemeldet ist oder einen Namen hat. Bei einem Gast ohne Namen steht dort einfach **Zu zweit**.
- In den Offline-Scoreboards führt **Zu zweit** direkt zur Frage, wer anstößt.

## 0.39.1 – 30.12.2026

- **Trainingsspiele**: Die Knopfleiste mit **Undo** und **Spielauswahl** steht jetzt weiter unten, mit mehr Abstand zu den Kugeln. Bei Equal Offense bleibt sie, wo sie war.

## 0.39.0 – 30.12.2026

- **Trainingsspiele**: Neuer Knopf **📋 Protokoll** in allen fünf Spielen. Er zeigt die letzten 10 beendeten Partien des Spiels an diesem Tisch mit Ergebnis und Einzelheiten. Die Liste liegt nur auf dem Tablet und geht auch ohne Internet.
- Am Vereinstablet erscheinen Partien angemeldeter Spieler nur, solange ein beteiligter Spieler angemeldet ist. Gäste stehen dort nur als „Gast“, in den Offline-Scoreboards mit dem eingetragenen Namen.
- Hilfe und Datenschutzerklärung sind ergänzt.

## 0.38.3 – 30.12.2026

- **Trainingsspiele**: Für Gäste entfällt der Knopf **Beenden**, zurück geht es über **🏠**. Angemeldete Spieler haben weiter **Abmelden**.

## 0.38.2 – 30.12.2026

- **Trainingsspiele**: Der Knopf **Spielauswahl** trägt jetzt dasselbe Pfeil-Symbol wie **Undo**.

## 0.38.1 – 30.12.2026

- **Offline-Scoreboards**: Der Knopf **Als App installieren** lässt sich mit **✕** auf dem Gerät ausblenden. Installieren geht danach weiter über das Menü des Browsers. Den Knopf gibt es auch in Chrome und Edge am PC, das steht jetzt in der Hilfe.

## 0.38.0 – 30.12.2026

- **Offline-Scoreboards** laufen jetzt direkt unter **scoreboards.cuedesk.de** statt nur weiterzuleiten. Die bisherige Adresse funktioniert unverändert weiter. Beim ersten Öffnen der neuen Adresse kommen laufende Spiele, Protokolle und die Einstellung zum Training von der alten mit.
- **Web-App** unter scoreboards.cuedesk.de: eigenes Symbol, Vollbild im Querformat, Start auch ohne Internet. In Chrome auf Android gibt es dafür den Knopf **Als App installieren**.
- **Training** in den Offline-Scoreboards blendet jetzt jedes Tablet selbst ein oder aus, oben in der Hilfe von 8/9/10-Ball und 14.1. Am Anfang ist es aus. Der Schalter in der Konsole entfällt, die Offline-Scoreboards fragen keine Datenbank mehr.
- Hilfe **Tablets und Fernseher**: Anleitungen zum Umstellen von Android-Tablets und iPads.

## 0.37.0 – 29.12.2026

- **Einladen, Konto schon vorhanden**: Wer schon ein CueDesk-Konto hat und neu in einen Verein kommt, bekommt jetzt eine kurze Hinweis-Mail mit dem Vereinsnamen und einem Link zu CueDesk. Bisher erfuhr die Person nichts davon.
- Hatte das Konto im Verein schon Zugang, geht keine Mail hinaus. Die Meldung nach dem Einladen sagt, ob eine Mail unterwegs ist, auch in der Konsole.
- Datenschutzerklärung: Die Hinweis-Mail ist ergänzt.

## 0.36.0 – 29.12.2026

- **Links aus Mails**: Einladung und Anmeldelink können jetzt auf CueDesk selbst zeigen statt auf eine Adresse von Supabase, die mancher Mailfilter erst einmal zurückhält. Dort bestätigt man mit **Einladung annehmen** oder **Anmelden**. Ein Mailfilter, der Links vorab öffnet, verbraucht den Link so nicht mehr.
- Ein verbrauchter oder abgelaufener Link sagt, wie es weitergeht. Wer schon angemeldet ist, sieht, mit welchem Konto.
- Wirksam wird das mit den neuen Mailvorlagen in Supabase (`docs/Mailvorlagen.md`). Bisherige Links funktionieren weiter.

## 0.35.0 – 29.12.2026

- **Konten und Rollen**: Bei Konten, die sich noch nie angemeldet haben, steht jetzt „eingeladen am“ mit Datum. Nach drei Tagen ohne Anmeldung ist die Marke orange hinterlegt, der Tooltip sagt, was zu prüfen ist.
- Nach dem Einladen nennt die Meldung die Adresse und erinnert an die Schreibweise, auch in der Konsole. CueDesk erfährt nicht, ob eine Mail wirklich ankommt.

## 0.34.3 – 29.12.2026

- **Anmeldung**: Erreicht der Browser den Server nicht, steht dort jetzt eine verständliche Meldung auf Deutsch statt „NetworkError when attempting to fetch resource.“, mit Hinweis auf Erweiterungen und den Schutz vor Aktivitätenverfolgung.
- Behoben: Fehlte die Verbindung beim Prüfen des Zahlencodes, hieß es fälschlich „Der Code stimmt nicht oder ist abgelaufen.“

## 0.34.2 – 29.12.2026

- **Konten und Rollen, Konsole**: Behoben: Wer im Verein schon einmal eingeladen war, bekam bei einer erneuten Einladung die gewählten Rollen nicht. Jetzt werden sie vergeben, auch wenn der Zugang zwischendurch entzogen war.
- Gibt es zu der Adresse schon ein Konto, steht unter „Konten und Rollen“ jetzt dabei, dass keine Mail verschickt wurde.

## 0.34.1 – 29.12.2026

- **Konsole, Admin einladen**: Behoben: Gab es zu der Adresse schon ein Konto, meldete die Konsole „Einladung verschickt“, obwohl keine Mail hinausging. Jetzt steht dort, dass es das Konto schon gibt und ob es Vereins-Administrator geworden ist.
- Scheitert eine Einladung, nennt die Konsole den Grund des Servers.

## 0.34.0 – 29.12.2026

- **Zuschauen, Chat**: Eine rote Zahl am Reiter zählt nur noch die ungelesenen Nachrichten der anderen, nicht mehr alle Beiträge.
- Unter „Tische“ und „Turnier“ steht die neueste ungelesene Nachricht in einer eigenen Zeile; ein Klick öffnet den Chat.
- Im Chat trennt eine Linie die neuen Nachrichten von den gelesenen, neue sind blau umrandet. Eigene Beiträge stehen eingerückt unter „Du“.
- Behoben: Bei mehr als 300 Beiträgen fehlten nach dem Laden die neuesten. Jetzt erscheinen immer die letzten 300.
- Kommt das Handy aus dem Hintergrund zurück, lädt der Chat verpasste Nachrichten nach.
- Datenschutzerklärung: Der Lesestand des Chats, der nur im Browser liegt, ist ergänzt.

## 0.33.0 – 28.12.2026

- **Neuer Liga-Spieltag, Gegner**: Steht nach „Aus Pass…“ ein anderer oder kein Name im Feld, trägt ein Knopf darunter den Gegner aus dem Pass wieder ein.
- Das Feld „Gegner“ schlägt die Gegner der bisherigen Liga-Spieltage vor.
- Behoben: Beim nächsten neuen Spieltag stand noch der Gegner des vorigen im Feld.

## 0.32.0 – 28.12.2026

- **Neues Turnier und System, Modus**: Die Modi haben kurze Namen ohne Klammern. Was der gewählte Modus bedeutet, steht unter dem Feld, der Tooltip zeigt alle.
- „Einzelgruppe“ heißt jetzt überall „Eine Gruppe“, „Gruppen mit KO“ überall „Gruppen mit KO-Runde“. An den Turnieren selbst ändert sich nichts.

## 0.31.1 – 28.12.2026

- **Gruppen mit KO-Runde**: Die Auswahl „Viertelfinale“ heißt jetzt „Halbfinale“, denn nur dort unterscheiden sich die beiden Möglichkeiten. Aus „Über Kreuz“ wurde „Gruppenweise“, und darunter steht, was die Wahl bedeutet. An den Paarungen ändert sich nichts.

## 0.31.0 – 28.12.2026

- **System, Turnierarten**: Zu jeder Turnierart lässt sich eine kurze Erklärung eintragen. Für „Vereinsmeisterschaft“, „Freies Turnier“ und „Spaß Turnier“ schlägt CueDesk einen Text vor.
- **Neues Turnier**: Unter dem Feld „Turnierart“ steht die Erklärung der gewählten Art, der Tooltip zeigt alle. Den Tooltip gibt es auch in der Turnieransicht.

## 0.30.4 – 28.12.2026

- **Neues Turnier**: „Mit Vorgabe (Handicap)“ und „Zählt für das Vereins-Rating“ sind zunächst aus. Hat ein Verein auf der Seite System eigene Vorgaben gespeichert, gelten diese weiter.
- Ist das Vereins-Rating ausgeblendet, wird im Hintergrund weiter gewertet, unabhängig von der gespeicherten Vorgabe.
- **Liga-Spieltag**: Der Haken heißt jetzt „Zählt für das Rating der eigenen Spieler“, und der Text darunter erklärt, was mit den Gegnern ist. Die Hilfe ist ergänzt.

## 0.30.3 – 28.12.2026

- **Neues Turnier**: Beim Modus „Liga-Spieltag“ gibt es kein Feld „Turnierart“ mehr, und eine vorgewählte Turnierart wird dort nicht mehr gespeichert. Das Feld steht jetzt hinter dem Modus.
- **Turnierliste**: Liga-Spieltage stehen in der Spalte „Art“ als „Liga“, dazu gibt es einen Chip „Liga“. Beides erscheint, wenn der Verein eigene Turnierarten hat.

## 0.30.2 – 28.12.2026

- **System, Web-Adresse**: Darunter steht jetzt, was die Adresse zeigt: einen kurzen Hinweis auf den Verein, mit Link zu dessen Homepage, wenn sie eingetragen ist (Website 1.9.0).
- Die Datenschutzerklärung nennt die Abfrage der Website bei der Web-Adresse eines Vereins.

## 0.30.1 – 28.12.2026

- **Zwei-Faktor-Anmeldung**: In der Authenticator-App steht jetzt der Name des Geräts, zum Beispiel „CueDesk Handy“ und „CueDesk iPad“. Schon eingerichtete Einträge behalten ihren Namen.
- Hilfe und Notfall-Anleitung erklären, was gilt, wenn die App ihre Einträge zwischen Geräten abgleicht.

## 0.30.0 – 28.12.2026

- **Zwei-Faktor-Anmeldung für Super-Admins**: Die Konsole öffnet sich nur noch mit einem Code aus einer Authenticator-App, einmal je Anmeldung und Gerät. Eingerichtet wird sie beim ersten Öffnen der Konsole, auf Wunsch gleich mit einem zweiten Gerät.
- **Mein Konto**: Super-Admins sehen ihre Geräte und können weitere hinzufügen oder entfernen. Passwort und E-Mail-Adresse ändern sie erst nach Eingabe des Codes.
- **Konsole, Super-Admins**: Neben jedem Namen steht, ob der zweite Faktor eingerichtet ist.
- Die Datenbank verlangt den Code für alle Rechte der Super-Admins, auch beim Support-Zugang. Für alle anderen Konten, Tablets und Fernseher ändert sich nichts.
- Braucht eine Datenbank-Migration.

## 0.29.0 – 28.12.2026

- **Warnung per E-Mail**: CueDesk prüft jeden Morgen Sicherung, nächtliches Rating, die übrigen nächtlichen Aufgaben und die Größe der Datenbank. Bei einem Problem kommt sofort eine Mail, danach wöchentlich eine Erinnerung, nach der Behebung eine Entwarnung und einmal im Monat ein Lebenszeichen.
- **Konsole**: neue Kachel **Überwachung** mit dem Knopf **Probemail senden**.
- **Konsole, Nächtliches Rating**: Die Kachel zeigt jetzt, ob die Berechnung wirklich durchlief, und nicht nur, ob sie gestartet wurde. Scheitert sie, steht der Grund darunter.
- Die Sicherung gilt nach 36 statt 48 Stunden als überfällig.
- Braucht eine Datenbank-Migration und die Serverfunktionen `waechter` (neu) und `rating` (geändert).

## 0.28.1 – 26.12.2026

- **Vertrag zur Auftragsverarbeitung**: Trainingsspiele sind aufgenommen. Zu den Tablets steht jetzt richtig, dass sie Spielernamen anzeigen.
- **Vertrag, Nutzungsbedingungen und Datenschutzerklärung** nennen die tägliche statt der wöchentlichen Sicherung.
- Es bleibt bei Fassung 1, kein Verein muss neu zustimmen.

## 0.28.0 – 26.12.2026

- **Training, Progressive X-Ball**: Vor dem ersten Rack lässt sich **Satz bis ±10** wählen, sonst gilt wie bisher ±5. Das Tablet schlägt beim nächsten Satz die letzte Wahl vor.
- **Training, Bowlliard**: Mit **Foul-Strafpunkte: An** kostet jedes Foul am Ende einen Punkt. Der Knopf **Foul −1** steht dann in der unteren Leiste, im Bogen erscheint ein **F**.
- Reiter **Trainingsspiele** und Auskunft zeigen Satzlänge und Abzug. Bereits gespeicherte Ergebnisse gelten unverändert als ±5 und ohne Strafpunkte.
- Braucht eine Datenbank-Migration (Prüfung in `training_speichern`).

## 0.27.0 – 25.12.2026

- **Konsole, Trainingsspiele**: Der Super-Admin schaltet mit **Auch in den Offline-Scoreboards anzeigen** das Training in den Offline-Scoreboards an und aus. Am Anfang ist es **aus**. Jedes Umschalten steht im Protokoll.
- Tablets übernehmen die Einstellung beim nächsten Öffnen. Ohne Internet gilt der letzte bekannte Stand. Es zählt nur der Schalter auf app.cuedesk.de.
- Die Datenschutzerklärung nennt die Abfrage der Offline-Scoreboards.
- Braucht eine Datenbank-Migration (Tabelle `oeffentliche_schalter`, Funktion `offline_training_setzen`).

## 0.26.0 – 25.12.2026

- **Training, Gastname**: Mit **✏️** neben dem Namen lässt sich für einen Gast ein Name mit höchstens 16 Zeichen eintragen. Er steht im Spielfeld, bei „Wer stößt an?“ und in der Kopfzeile, bis zum Abmelden oder zu einem anderen Gegner.
- Der Name bleibt nur auf dem Tablet. Gespeichert wird wie bisher „Gast“.

## 0.25.0 – 25.12.2026

- **Training, One Pocket**: allein 5 Racks auf eine feste Tasche, zu zweit bis 8 Kugeln in der eigenen Tasche. Ein Foul kostet einen Punkt, auch unter 0.
- **Training, Rotation**: Jede Kugel zählt ihre Nummer, angetippt wird die gefallene Kugel. Allein 5 Racks, zu zweit bis 61 Punkte.
- **Zu zweit** geht es gegen einen Gast oder gegen einen Vereinsspieler, der sich mit seiner eigenen Trainings-PIN anmeldet. Jeder angemeldete Spieler bekommt sein eigenes Ergebnis mit Sieg oder Niederlage. Drei Fouls in Folge verlieren die Partie.
- **Alle Trainingsspiele im Design des 14.1-Boards**: große Namen und Punkte, Grün für den, der dran ist, und die farbigen Kugeln statt der Zahlentasten. Nur Equal Offense, Stufe 4 und 5, behält Zahlen, weil es nur 15 Kugeln gibt. **Rückgängig** heißt jetzt wie dort **Undo**.
- **Reiter Trainingsspiele** und Auskunft zeigen beide Spiele, bei Partien zu zweit mit Gegner und Bilanz. Die Datenschutzerklärung nennt, dass der Gegner eine gemeinsame Partie sieht.
- Braucht eine Datenbank-Migration (Funktion `training_partie_speichern`, Prüfung der neuen Ergebnisse).

## 0.24.0 – 25.12.2026

- **Training, Equal Offense**: 10 Versuche je Durchgang in fünf Stufen. Angetippt wird, wie viele Kugeln noch auf dem Tisch liegen; in Stufe 4 und 5 (14.1-Serie bis 20 bzw. 30), wie viele versenkt sind. Wer das Ziel zweimal erreicht, steigt auf. Bleibt der erste Durchgang danach unter dem Mindestwert, geht es eine Stufe zurück.
- **Training, Progressive X-Ball**: 2 bis 15 Kugeln, geschafft +1, sonst −1. Bei +5 kommt eine Kugel dazu, bei −5 fällt eine weg. **Unterbrechen** speichert den Stand, beim nächsten Mal geht es damit weiter, auch an einem anderen Tablet.
- **Spielauswahl am Tablet**: Neben jedem Spiel steht der eigene Stand (Bestwert, Stufe, Kugelzahl). Stufe und Kugelzahl lassen sich vor der ersten Eingabe ändern.
- **Reiter Trainingsspiele** und Auskunft zeigen beide Spiele mit ihren Einzelwerten.
- Braucht eine Datenbank-Migration (Funktion `training_stand`, Prüfung der neuen Ergebnisse).

## 0.23.0 – 25.12.2026

- **Training bei laufendem Turnier**: Läuft ein Turnier oder Liga-Spieltag, zeigt das Tablet im Training eine rote Leiste, dass der Tisch vielleicht gebraucht wird. **Training beenden** meldet ab und führt zurück zu den Kacheln. Trainieren bleibt möglich.
- **Live**: Am Tisch steht **Training** mit der Uhrzeit des Beginns, solange ein Durchgang läuft. Das sehen Vereins-Administrator und Turnierleiter, ein Name steht nicht dabei.
- Braucht eine Datenbank-Migration (Tabelle `geraete_training`).

## 0.22.0 – 25.12.2026

- **System, Trainingsspiele freischalten**: Der Vereins-Administrator schaltet die Trainingsspiele frei oder sperrt sie. **Zu Beginn sind sie gesperrt**, auch in Vereinen, die sie schon gesehen haben.
- Gesperrt gibt es keine Kachel **Training** am Tablet (auch nicht für Gäste), keinen Reiter **Trainingsspiele** und keine **Trainings-PIN** unter Mein Konto. PINs und Ergebnisse bleiben erhalten, ein laufender Durchgang lässt sich noch speichern.
- Die Offline-Fassung der Scoreboards bleibt, wie sie ist.
- Braucht eine Datenbank-Migration: Auch die Datenbank lehnt Spielerliste und Anmeldung ab, solange gesperrt ist.

## 0.21.2 – 25.12.2026

- **Bowlliard**: Die Legende steht jetzt am unteren Rand, mit mehr Abstand zu den Knöpfen.

## 0.21.1 – 25.12.2026

- **Bowlliard, Eingabe wie bei 14.1 endlos**: Angetippt wird jetzt, wie viele Kugeln **noch auf dem Tisch liegen**, nicht mehr, wie viele gefallen sind. Die violette **0** ist Strike oder Spare, die Taste mit **Fehler** heißt keine Kugel. Schon gespeicherte Ergebnisse bleiben unverändert.
- **Bowlliard, Wertungsbogen**: Jede Aufnahme hat ihr eigenes Feld, der 10. Frame hat drei und ist breiter. Darunter steht eine kleine Legende.

## 0.21.0 – 25.12.2026

- Neu am Tablet: **Training**, eine dritte Kachel neben **8/9/10-Ball** und **14.1 endlos**. Den Anfang macht **Bowlliard** (10 Frames, gezählt wie beim Bowling, höchstens 300 Punkte). Equal Offense, Progressive X-Ball, One Pocket und Rotation folgen.
- Vereinsspieler melden sich am Tablet mit ihrer **Trainings-PIN** an, dann wird das Ergebnis gespeichert. Gäste spielen genauso, gespeichert wird nichts. Fällt die Verbindung aus, schickt das Tablet das Ergebnis nach (bis zu 4 Stunden).
- **Mein Konto**: neuer Abschnitt **Trainings-PIN** (4 Ziffern). Vergessene PINs setzt der Vereins-Administrator auf der Seite **Spieler** zurück.
- Neuer Reiter **Trainingsspiele** mit Bestwert, Schnitt, Entwicklung und allen Durchgängen. Jeder sieht nur sich selbst, Vereins-Administrator und Sportwart sehen alle. Für Rating, Ranglisten und die anderen Statistiken zählen Trainingsspiele nicht.
- Auskunft, Vereins-Export und das Zusammenführen doppelter Spieler berücksichtigen die Trainingsspiele; die Datenschutzerklärung ist ergänzt.
- Die Offline-Fassung der Scoreboards enthält das Training ebenfalls, dort nur als Gast.
- Braucht eine Datenbank-Migration (Tabellen `trainings_pin`, `trainings_sitzung`, `trainingsspiele`).

## 0.20.0 – 10.12.2026

- Zuschauen und öffentlicher Link: **Als Nächstes** rechnet jetzt genauso wie **Nächste Spiele** am Fernseher. Gleiche Reihenfolge (bei Gruppen Runde für Runde, Einstellung **Reihenfolge** beachtet, KO-Runde danach, Liga nach Begegnung), dazu Gruppe bzw. Begegnung, „bereit“ oder „… spielt an Tisch 2“ und offene Stichkämpfe ganz oben. Weiterhin drei Spiele.
- Spiele einer verborgenen Liga-Aufstellung, einer noch nicht gestarteten Liga-Runde und noch nicht freigegebener Teamvergleich-Blöcke stehen dort nicht mehr. Der öffentliche Link liefert Partien einer verborgenen Aufstellung samt Namen gar nicht mehr aus (Datenbank-Änderung).

## 0.19.1 – 10.12.2026

- Konsole, **Sofort löschen**: Das Feld für den Vereinsnamen ist jetzt als Pflichtfeld gekennzeichnet („Name zur Bestätigung *“, daneben „* Pflichtfeld“). Bleibt es leer oder stimmt der Name nicht, steht der Hinweis direkt am Knopf.

## 0.19.0 – 10.12.2026

- Auswertung und Archiv: Die Listen **Turniere** und **Partien** haben eigene Filter. Bei Turnieren: Name, Modus und Stand. Bei Partien: Suche nach Spieler oder Turnier, Art (Turnierpartien, Liga, Einzelspiele) und Runde (Gruppe/Vorrunde, Platzierungsspiele, KO-Runde, Finale). Neben der Überschrift steht dann „x von y“, **Filter zurücksetzen** stellt alles wieder auf „alle“. Die Filter oben gelten weiter für die ganze Seite.

## 0.18.1 – 10.12.2026

- Ein abgeschlossenes Turnier oder eine abgeschlossene Liga-Begegnung kann jetzt auch in der Datenbank nur der Vereins-Administrator wieder öffnen. In der App war der Knopf schon nur für ihn da; an der App vorbei hätten es bisher auch Turnierleiter und Sportwart gekonnt.
- Hilfe (Turnier, Liga): **Wieder öffnen** ist dem Vereins-Administrator vorbehalten.
- Braucht eine Datenbank-Migration (Trigger `wieder_oeffnen_pruefen`).

## 0.18.0 – 03.12.2026

- 14.1-Board: Beim Spieler am Tisch steht hinter den beendeten Aufnahmen jetzt die laufende, z. B. „Aufn.: 16 (▶ 17)“. Die 16 bleibt die Grundlage für den Schnitt. Im Kopf des Protokolls und auf der 14.1-Protokollseite heißt es entsprechend „● am Tisch: 17. Aufn.“.

## 0.17.2 – 22.11.2026

- 14.1-Board: Die Warnung nach dem zweiten Foul heißt jetzt „⚠ 2 Fouls – nächstes zusätzlich −15“, damit klar ist, dass das normale −1 noch dazukommt. In der Zeichenerklärung von Protokoll und 14.1-Protokollseite steht bei „3F“ jetzt „drittes Foul (−1 und zusätzlich −15)“.

## 0.17.1 – 21.11.2026

- 14.1-Board: Nach dem dritten Foul in Folge stößt derselbe Spieler neu an – das zählte bisher als neue Aufnahme, er bekam also eine Aufnahme mehr als der Gegner (am Ende z. B. 31 zu 30). Jetzt gehört der Neuanstoß nach DBU-Spielregeln 2.12 und 7.11 noch zu seiner Aufnahme; die −16 stehen in der Zeile, mit der sie endet. Dasselbe gilt, wenn nach einem Eröffnungsfoul derselbe Spieler wiederholen muss.
- 14.1-Board: Am Aufnahmen-Limit beginnt niemand mehr eine Aufnahme über das Limit hinaus; wer zurückliegt, spielt nach. Bereits gespeicherte Partien bleiben unverändert.

## 0.17.0 – 21.11.2026

- Liegengebliebene Spielstände (Tablet aus, Ergebnis nie gespeichert) bleiben nicht mehr unbegrenzt in der Live-Übersicht stehen: Ein Stand, der 48 Stunden unverändert ist, wird nachts automatisch gelöscht. Laufende Spiele sind nie betroffen.
- Die Live-Übersicht nennt bei jedem nicht gespeicherten Stand die Nacht, in der er entfernt wird. Bis dahin lässt sich ein freies Pool-Ergebnis noch mit **Ergebnis speichern** übernehmen.
- Konsole → Aufräumen: Tischstände gelten nach 48 Stunden statt 14 Tagen als verwaist.
- Braucht eine Datenbank-Migration (Funktion `tischstaende_loeschen` mit nächtlichem Lauf).

## 0.16.8 – 19.11.2026

- Neu: Workflow **Datenbank-Tests**. Er prüft gegen die Test-Datenbank, dass alle Tabellen geschützt sind, dass ohne Anmeldung und ohne passende Rolle keine heiklen Funktionen aufrufbar sind und dass Gäste bereinigen, Spieler zusammenführen und Anonymisieren richtig arbeiten. Jeder Test legt einen eigenen Probeverein an und nimmt am Ende alles zurück. Er läuft von Hand und bei jeder Änderung an den Migrationen oder Tests; gegen app.cuedesk.de läuft er nie.

## 0.16.7 – 19.11.2026

- Intern: Die Zeile **TV zeigt** mit **TV-Gerät herunterfahren** ist jetzt ein gemeinsamer Baustein für Turnier, Teamvergleich und Liga-Spieltag statt dreimal einzeln gebaut. Aussehen und Bedienung bleiben gleich; künftige Änderungen gelten automatisch für alle drei, auch für neue Turniermodi.

## 0.16.6 – 19.11.2026

- Testwerkzeug vitest von 3 auf 5 aktualisiert. Damit meldet `npm audit` keine Sicherheitslücken mehr. Die ausgelieferte App ist davon nicht betroffen.

## 0.16.5 – 19.11.2026

- Entwicklungswerkzeuge: Unterpakete source-map-js (1.2.3) und undici (8.12.4) aktualisiert, behebt zwei gemeldete Sicherheitslücken beim Bauen und Testen. Die ausgelieferte App ist davon nicht betroffen.

## 0.16.4 – 19.11.2026

- Liga-Spieltag: Kann die Begegnung beim Speichern der Bemerkung nicht gelesen werden, erscheint jetzt eine Fehlermeldung, statt dass die Bemerkung still verloren geht.
- Entwicklungswerkzeug vite auf 7.3.8 aktualisiert (behebt gemeldete Sicherheitslücken des lokalen Entwicklungsservers; die ausgelieferte App ist davon nicht betroffen).

## 0.16.3 – 19.11.2026

- Sicherheit: Die Tablets setzen Spielernamen und Gegner in der Spielauswahl jetzt geschützt ein. Vorher hätte ein präparierter Name (etwa aus einem fremden Mannschaftspass) auf dem Tablet als Programmcode laufen können.
- **TV-Gerät herunterfahren**: Bei einer kurzen Netzstörung steht nicht mehr fälschlich „Kein TV-Gerät mit Agent eingerichtet“ im Tooltip.
- Liga-Spieltag: Kann die Begegnung beim Ändern von Aufstellung, „zu dritt“, „nicht angetreten“ oder den Doppel-Partien nicht gelesen werden, erscheint jetzt eine Fehlermeldung, statt dass der Klick still nichts bewirkt. Beim Ändern der Doppel-Partien wird dabei kein älterer Stand mehr gespeichert.

## 0.16.2 – 15.11.2026

- **TV-Gerät herunterfahren** ist jetzt auch ausgegraut, wenn sich kein Agent in den letzten 2 Minuten gemeldet hat (Fernseher aus). Der Tooltip nennt, wann sich der Agent zuletzt gemeldet hat; CueDesk sieht jede Minute neu nach.
- Der Knopf ist so groß wie die Umschalter daneben in der Zeile **TV zeigt**.

## 0.16.1 – 15.11.2026

- **TV-Gerät herunterfahren** verschwindet nicht mehr, wenn kein TV-Gerät mit Agent eingerichtet ist, sondern ist ausgegraut. Der Tooltip erklärt, wie man den Agenten einrichtet.

## 0.16.0 – 15.11.2026

- **TV-Gerät herunterfahren** steht jetzt immer in der Zeile **TV zeigt:** von Turnier, Teamvergleich und Liga-Spieltag, nicht erst nach dem Abschluss. Solange noch gespielt wird, warnt die Rückfrage zusätzlich („Achtung: Das Turnier läuft noch.“).

## 0.15.0 – 12.11.2026

- Die Datenbank von app.cuedesk.de wird jetzt **jede Nacht** gesichert statt nur montags. Im Ernstfall geht damit höchstens ein Tag verloren statt einer Woche. Die Test-Datenbank wird weiter montags gesichert.
- Aufbewahrung gestaffelt: Jeder Auszug bleibt 14 Tage, danach bleiben nur die Auszüge vom Montag. Älter als 12 Wochen wird weiterhin nichts.
- Konsole: Die Kachel heißt **Tägliche Sicherung** und warnt schon nach 2 Tagen ohne Meldung (Testfassung: weiter „Wöchentliche Sicherung“, 8 Tage).

## 0.14.1 – 12.11.2026

- Behoben: **Doppelten Eintrag übernehmen** (Spieler zusammenführen) stellt jetzt auch die Verweise in den Turnier-Einstellungen um: Setzliste beim Doppel-KO, Reihungen und Setzliste bei Gruppen mit KO-Runde, Reihung der Platzierungsduelle, Gegner-Kader beim Liga-Spieltag und Kapitäne beim Teamvergleich. Vorher zeigten sie danach auf den gelöschten Eintrag.
- Hilfe: Das Thema „Spieler, Einwilligungen und Datenschutz“ beschreibt jetzt **Doppelten Eintrag übernehmen**.
- Braucht eine Datenbank-Migration (Funktion `personen_zusammenfuehren` ersetzt).

## 0.14.0 – 12.11.2026

- Neu unter **System**: **Gäste bereinigen**. Der Vereins-Administrator sucht Gäste ohne Spiel aus einem Zeitraum (Anlegedatum), hakt ab, wer bleiben soll, und entfernt den Rest mit dem Schutzwort. So wächst die Gästeliste durch eingelesene Mannschaftspässe nicht immer weiter.
- Gäste mit Partien oder Turnierteilnahme, Gäste eines noch nicht abgeschlossenen Spieltags sowie angemeldete, im Kader stehende oder mit einem Konto verknüpfte Gäste bleiben immer.
- Braucht eine Datenbank-Migration (neue Funktionen `gaeste_ohne_spiel` und `gaeste_bereinigen`).

## 0.13.1 – 12.11.2026

- Behoben: Ein Doppelklick auf **Anlegen** im Formular „Neues Turnier“ konnte das Turnier und die Gäste aus dem Mannschaftspass des Gegners doppelt anlegen. Der Knopf ist jetzt während des Speicherns gesperrt und zeigt „Wird angelegt …“.
- Zusätzliche Sicherung: Direkt vor dem Anlegen eines Gastes aus dem Pass sucht CueDesk noch einmal nach seiner DBU- bzw. Pass-Nummer und nimmt einen inzwischen vorhandenen Gast, statt einen zweiten anzulegen.

## 0.13.0 – 12.11.2026

- Neuer Knopf **Turnierbaum** im Turnierkopf, beim Doppel-KO ab der Auslosung und bei Gruppen mit KO-Runde ab dem Start der KO-Runde: Er öffnet den Turnierbaum als Fenster, so wie ihn der Fernseher zeigt, nur hell. Sieger fett, Ausgeschiedene grau, laufende Spiele gelb mit Tisch und Stand. Nur zum Ansehen; die TV-Anzeige bleibt, wie sie ist.

## 0.12.0 – 12.11.2026

- Teamvergleich und Liga-Spieltag haben jetzt denselben festen Kopf wie das Turnier: Name, Stand und Knöpfe, Infozeile und **TV zeigt** bleiben beim Scrollen oben stehen, **Live an/aus**, Chat-Schalter und **Öffentlicher Link…** stehen rechts daneben.
- Liga-Spieltag: Die Knöpfe stehen als Reihe neben dem Titel, die Lösch-Knöpfe abgesetzt am Ende. Die TV-Auswahl heißt **TV zeigt:** mit **Live-Tische** und **Spieltag-Ergebnis**. Auch der Umschalter der Begegnungen bleibt oben stehen.
- Stand im Kopf: „läuft“ ist im Teamvergleich grün wie im Turnier; nach dem Abschließen steht grün „Teamvergleich abgeschlossen.“ bzw. „Begegnung abgeschlossen.“ statt „beendet“.

## 0.11.3 – 12.11.2026

- Turnierkopf: mehr Abstand zwischen der Zeile „1 von 36 Partien …“ und **TV zeigt**.

## 0.11.2 – 12.11.2026

- Turnierkopf: **Live an/aus**, der Chat-Schalter und **Öffentlicher Link…** stehen jetzt rechts im festen Kopf. Der Block darunter entfällt, wenn er sonst nichts enthält, Teilnehmer und Spielplan rücken nach oben.

## 0.11.1 – 12.11.2026

- Turnierkopf: Worauf die Zeitschätzung beruht („36 Partien, 3 Tische, 35 Min. je Partie bei Race to 3“), steht jetzt als Tooltip auf der Schätzung statt als eigene Zeile im Block darunter.

## 0.11.0 – 12.11.2026

- Ein pausiertes Turnier zeigt hinter dem Stand „läuft“ den Zusatz „(pausiert)“, im Turnierkopf und in der Turnierliste.

## 0.10.1 – 12.11.2026

- Turnierkopf: Der Fortschrittsbalken ist nur noch so breit wie die Zeile „10 von 12 Partien …“ darunter, und beide stehen dichter zusammen.

## 0.10.0 – 12.11.2026

- Turnierkopf: Die Zeile mit Datum, Spielweise und Zeitangabe, der Fortschritt und **TV zeigt** gehören jetzt zum festen Kopf und bleiben beim Scrollen oben. Spielweise und Zeitangabe stehen nebeneinander in einer Zeile.
- Nach dem Abschließen steht neben dem Namen grün „Turnier abgeschlossen.“ statt der Marke „beendet“ und einer zweiten Meldung.
- **Auslosung teilen** ist nur noch zu sehen, solange nach der Auslosung kein Spiel begonnen hat.

## 0.9.0 – 11.11.2026

- Liga-Aufstellung: Die Auswahl der eigenen Seite trennt den Kader in **Stammspieler** und **Ersatz**, darunter wie bisher die weiteren Mitglieder.
- Über jeder Runde steht, solange sie noch nicht voll aufgestellt ist, wie viele Stammspieler schon spielen („Hinrunde: 1 von mindestens 2 Stammspielern …“). Reichen die freien Plätze nicht mehr, heißt es „bitte umstellen“. Pflicht sind 2 je Runde (BLVN-STO Pool 2.5.4).

## 0.8.1 – 11.11.2026

- Spieltag anlegen mit **Aus Pass…**: Der Knopf im Pass-Kasten heißt jetzt **Gegner eintragen** und ist grün, denn er ist der nächste Schritt. Solange der Kasten offen ist, ist **Anlegen** nicht grün. Der Hinweis sagt deutlicher, dass die Spieler erst mit **Anlegen** oben im Formular zu Gästen werden.

## 0.8.0 – 11.11.2026

- Liga-Spieltag anlegen: **Aus Pass…** neben dem Feld Gegner liest den PDF-Mannschaftspass des gegnerischen Vereins. Vorgeschlagen wird die Mannschaft aus derselben Liga und Staffel wie die eigene; Übernehmen trägt den Gegner ein (Verein und Nummer im Pass), beim Anlegen werden die angehakten Spieler Gäste. Vorhandene Gäste werden an DBU- bzw. Pass-Nummer oder Namen erkannt und nicht doppelt angelegt.
- Dasselbe im Spieltag unter **Gegnerische Spieler**, für schon angelegte Spieltage.
- Die Gegnerseite der Aufstellung bietet nur noch die Gäste dieses Gegners an (und wer dort schon steht); **Alle Gäste des Vereins anbieten** zeigt wieder alle. Ältere Spieltage bleiben wie bisher.
- Neue Gäste erscheinen auf TV, Live und an den Tablets als „Vorname N.“ statt „Name (Gegner)“.

## 0.7.0 – 11.11.2026

- Serienwertung (PDF): Passen die Turniere nicht mehr hochkant auf die Seite, kommt die Rangliste im Querformat. Reicht auch das nicht (etwa eine wöchentliche Serie über ein Jahr), werden die Turniere auf mehrere gleich große Tabellen verteilt („Turniere 1 bis 20“, „Turniere 21 bis 40“), jeweils mit Platz, Spieler und Punkten vorn.

## 0.6.0 – 11.11.2026

- Turnierbericht (PDF): Die Kopfzeile wird umbrochen statt abgeschnitten, Datum und Uhrzeit fehlen nicht mehr. Ist das Race in allen Runden gleich, steht es kurz da.
- Neu unter dem Kopf: Sieger, Zahl der Partien und Sätze (beim Doppel-KO auch die Freilose).
- Einheitliche Begriffe in Endtabelle und Turnieransicht: „Finale gewonnen/verloren“, „Spiel um Platz 3 gewonnen/verloren“, „Platzierungsspiel gewonnen/verloren“, „Viertelfinale verloren“, „Verliererrunde 4 verloren“. Die Erklärung der Reihenfolge steht als Fußnote unter der Endtabelle.
- Gruppentabellen im Bericht mit Spielen, Siegen und Niederlagen, bei Gruppen mit KO mit dem KO-Startplatz; bis 8 Spieler je Gruppe zusätzlich eine Kreuztabelle.
- Ergebnislisten: Sieger fett, dazu Tisch und Spielzeit, wenn am Tablet gespielt wurde.
- Doppel-KO-Bericht: kein Seitenwechsel vor den Spielen, „Freilos“ nur noch einmal, Spalte „Gesetzt“ nur bei Gesetzten, Gesetzte unter den Hinweisen zur Auslosung. Auch die anderen Turnierberichte laufen ohne erzwungenen Seitenwechsel durch.
- Alle PDFs (auch Spielbericht, Serienwertung, Auskunft): lange Absätze werden umbrochen. Zu breite Tabellen, etwa eine Serie mit vielen Turnieren, bekommen eine kleinere Schrift, statt Werte abzuschneiden.

## 0.5.0 – 09.11.2026

- Standfelder im Turnier-Spielplan und im Teamvergleich begrenzen schon beim Tippen: höchstens das Race to, und hat die Gegenseite es erreicht, höchstens eins weniger.
- Im Turnier-Spielplan springt ein Stand unter der Vorgabe beim Verlassen des Feldes auf die Vorgabe.

## 0.4.0 – 09.11.2026

- Zeitschätzung schon vor dem Start: Unter **Auslosen und starten** steht die geschätzte Dauer aus Partien, aktiven Tischen und dem Vereinswert.
- Neuer Vereinswert **Minuten je Partie bei Race to 3** auf der Seite **System** (Standard 35), bei anderem Race wird umgerechnet. Sind genug Partien am Tablet gemessen, wird der gemessene Wert zum Übernehmen angeboten.
- Im Turnier löst das gemessene Tempo den Vereinswert gleitend ab, ganz erst ab 24 Sätzen und 60 Minuten.
- Fortschrittsbalken im Turnierkopf mit Zahl und Prozent; noch nicht angesetzte Duelle und KO-Spiele zählen mit.

## 0.3.0 – 08.11.2026

- CueDesk-Agent 1.0.0 für das TV-Gerät (Ordner `pi-agent`): Er fährt das Gerät herunter, wenn in CueDesk **TV-Gerät herunterfahren** geklickt wird.

## 0.2.0 – 08.11.2026

- TV-Gerät herunterfahren: Nach dem Abschließen eines Turniers, Teamvergleichs oder ganzen Liga-Spieltags gibt es den Knopf **TV-Gerät herunterfahren**, außerdem in der Geräteliste unter **Tische und Geräte**.
- Der Vereins-Administrator erzeugt dafür unter **Tische und Geräte** einen **Agent-Schlüssel** für den Fernseher.
- TV-Seiten blenden den Mauszeiger aus, wenn sich die Maus drei Sekunden lang nicht bewegt.

## 0.1.0

- Stand vor Einführung dieser Liste.
