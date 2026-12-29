---
titel: Konsole für Super-Admins
rollen: superadmin
seiten: konsole
reihenfolge: 90
---
Die **Konsole** ist nur für Super-Admins, also den Betreiber von CueDesk. Sie gilt für alle Vereine. Einblick in die Daten eines Vereins gibt es hier nicht; dafür braucht es dessen befristeten **Support-Zugang**.

## Zwei-Faktor-Anmeldung

Die Konsole öffnet sich nur mit einem sechsstelligen Code aus einer Authenticator-App. Turniere und alles andere im Verein gehen ohne Code.

1. Beim ersten Öffnen dem Gerät einen Namen geben und **QR-Code anzeigen** klicken.
2. Den QR-Code mit der App scannen. Ist die App auf demselben Gerät, stattdessen den Schlüssel kopieren und in der App einfügen.
3. Den Code aus der App eingeben und **Einrichten** klicken. Danach am besten gleich ein **zweites Gerät** einrichten; mit **Später** geht es ohne weiter.

- Der Code wird je Gerät **einmal pro Anmeldung** verlangt. Es ist egal, von welchem deiner eingerichteten Geräte er kommt.
- **Wichtig bei mehreren Geräten:** Jede Eingabe eines Codes meldet deine Geräte ab, auf denen du **ohne** Code angemeldet bist, spätestens nach etwa einer Stunde. Leitest du ein Turnier an einem anderen Gerät, gib dort vorher unter **Mein Konto** ebenfalls einen Code ein; dann bleibt es angemeldet.
- In der App heißt der Eintrag wie das Gerät, zum Beispiel „CueDesk Handy“. Gleicht die App ihre Einträge über ein Konto ab (etwa Google Authenticator mit Google-Konto), stehen alle Einträge auf jedem Gerät. Geht dann ein Gerät verloren, **alle** Einträge ersetzen: neue einrichten, danach die alten entfernen.
- Unter **Mein Konto** lassen sich Geräte hinzufügen und entfernen. Das letzte bleibt, solange du Super-Admin bist.
- Sind alle Geräte verloren, lässt sich der zweite Faktor nur im Supabase-Dashboard zurücksetzen (Anleitung `docs/Zwei-Faktor-Notfall.md` im Projekt).

## Verein anlegen

1. Unter **Neuer Verein** Name, Kurzname und Web-Adresse eintragen; **Test-Verein** markiert einen Test-Verein.
2. Steht die **E-Mail des Vereins-Administrators** schon fest, gleich eintragen: Der Knopf heißt dann **Verein anlegen und einladen**, und der Vereins-Administrator bekommt sofort einen Anmeldelink. Sonst später unter **Vereine** bei der neuen Zeile **Admin einladen** klicken. Gibt es zu der Adresse schon ein CueDesk-Konto, bekommt es die Rolle und statt der Einladung eine kurze **Hinweis-Mail**. Hatte es in diesem Verein schon Zugang, geht keine Mail hinaus; die Meldung sagt das dazu.
3. Beim ersten Aufruf stimmt der Vereins-Administrator den Nutzungsbedingungen und dem Vertrag zur Auftragsverarbeitung zu. Die Spalte **Verträge** zeigt „✓ Fassung 1“ oder „offen“.

## Vereine verwalten

- **Bearbeiten**: Name, Kurzname, Web-Adresse, Anschrift ändern. Die **Web-Adresse** (www.cuedesk.de/…) zeigt den Namen des Vereins mit dem Hinweis, dass er CueDesk nutzt, und einen Knopf zu seiner Homepage, wenn sie eingetragen ist. Bei gesperrten Vereinen und Test-Vereinen erscheint die Fehlerseite.
- **Sperren** mit Grund: Der Verein kommt nicht mehr in die Verwaltung, Tablets laufen nur noch offline. **Freigeben** hebt das auf.
- **Löschen**: erst sperren, dann mit **Daten herunterladen** sichern, dann **Löschen vormerken**. Nach 30 Tagen löscht ein nächtlicher Lauf den Verein; bis dahin lässt sich das mit **Löschung abbrechen** zurücknehmen. Test-Vereine lassen sich **Sofort löschen**: Dazu den Namen des Vereins im Pflichtfeld **Name zur Bestätigung** genau so eintippen, wie er in der Liste steht, dann **Endgültig löschen**.
- Hat ein Verein mehrere Administratoren, lässt sich einer mit ✕ entfernen; einer muss bleiben.

## Überblick

- **Nutzung**: je Verein Konten, letzte Anmeldung, Mitglieder und Gäste, Turniere und Partien der letzten 30 Tage, Tablets.
- **Sicherung und Rating**: wann die **Tägliche Sicherung** und das **Nächtliche Rating** zuletzt liefen. Die Sicherung läuft jede Nacht; ist die letzte Meldung älter als 36 Stunden oder fehlgeschlagen, ist die Kachel rot hinterlegt. Beim Rating zählt, ob die Berechnung wirklich durchlief; scheitert sie, steht der Grund unter den Kacheln. Jeder Auszug bleibt 14 Tage, danach bleiben nur die Auszüge vom Montag, nichts ist älter als 12 Wochen. (In der Testfassung heißt die Kachel **Wöchentliche Sicherung**: Die Test-Datenbank wird nur montags gesichert.)
- **Überwachung**: wann CueDesk zuletzt selbst geprüft hat (siehe unten).
- **Datenbank**: Größe, Verbindungen, größte Tabellen.
- **Aufräumen**: verwaiste Daten finden und entfernen. Tischstände, die 48 Stunden unverändert sind, löscht CueDesk ohnehin jede Nacht.
- **Protokoll**: alle Aktionen der Super-Admins.
- **Super-Admins**: weitere Super-Admins ernennen oder entfernen. Daneben steht, ob ihre Zwei-Faktor-Anmeldung eingerichtet ist; vorher haben sie keinen Zugriff auf die Konsole.
- **Trainingsspiele**: legt fest, ob die Offline-Scoreboards den Knopf **Training** zeigen (siehe unten).

Reißt beim Öffnen die Verbindung kurz ab, fragt die Konsole einmal selbst nach. Steht danach „Keine Verbindung zum Server“ da, die Seite neu laden.

## Warnung per E-Mail

Jeden Morgen gegen 6 Uhr (im Sommer 7 Uhr) prüft CueDesk Sicherung, nächtliches Rating, die übrigen nächtlichen Aufgaben und die Größe der Datenbank. Die Mails gehen an die Adresse, an die auch das Kontaktformular geht; Mitgliederdaten stehen nicht darin.

- **Neues Problem** oder geänderter Stand: sofort eine Mail. Besteht es weiter, kommt jede Woche eine Erinnerung.
- **Behoben**: eine Mail „wieder in Ordnung“.
- **Alles in Ordnung**: eine Mail im Monat, in der Regel am 1. Bleibt sie aus, stimmt etwas mit der Überwachung oder dem Mailversand nicht.
- **Probemail senden** prüft sofort und schickt das Ergebnis. Die regelmäßigen Mails ändern sich dadurch nicht.

Steht Supabase ganz still, kommt von dort auch keine Warnung. Mails der Testfassung tragen **[TEST]** im Betreff.

## Scoreboards offline

Die Offline-Fassung der Scoreboards (daucoder2001.github.io/scoreboards; scoreboards.cuedesk.de leitet über das Repo scoreboards-weiterleitung dorthin weiter) entsteht automatisch: Nach jedem Push, der die Scoreboards ändert, baut der Workflow **Scoreboards offline** auf GitHub sie neu und legt sie ab.

Ob dort **Training** angeboten wird, stellst du unter **Trainingsspiele** mit **Auch in den Offline-Scoreboards anzeigen** ein. Der Haken wirkt sofort und gilt für alle Tablets mit den Offline-Scoreboards, unabhängig von den Vereinen; am Anfang ist er aus.

- Ein Tablet übernimmt die Einstellung beim nächsten Öffnen oder Neuladen. Ohne Internet gilt der letzte bekannte Stand; hat ein Tablet noch nie nachgefragt, fehlt der Knopf.
- Ist das Training aus, lässt sich ein laufender Durchgang noch zu Ende spielen.
- Es zählt nur der Haken auf **app.cuedesk.de**, nicht der in der Testfassung.
- Mit CueDesk verbundene Tablets richten sich nach der Einstellung ihres Vereins auf der Seite **System**.
