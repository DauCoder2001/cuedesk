---
titel: Konsole für Super-Admins
rollen: superadmin
seiten: konsole
reihenfolge: 90
---
Die **Konsole** ist nur für Super-Admins, also den Betreiber von CueDesk. Sie gilt für alle Vereine. Einblick in die Daten eines Vereins gibt es hier nicht; dafür braucht es dessen befristeten **Support-Zugang**.

## Verein anlegen

1. Unter **Neuer Verein** Name, Kurzname und Web-Adresse eintragen; **Test-Verein** markiert einen Test-Verein.
2. Steht die **E-Mail des Vereins-Administrators** schon fest, gleich eintragen: Der Knopf heißt dann **Verein anlegen und einladen**, und der Vereins-Administrator bekommt sofort einen Anmeldelink. Sonst später unter **Vereine** bei der neuen Zeile **Admin einladen** klicken.
3. Beim ersten Aufruf stimmt der Vereins-Administrator den Nutzungsbedingungen und dem Vertrag zur Auftragsverarbeitung zu. Die Spalte **Verträge** zeigt „✓ Fassung 1“ oder „offen“.

## Vereine verwalten

- **Bearbeiten**: Name, Kurzname, Web-Adresse, Anschrift ändern.
- **Sperren** mit Grund: Der Verein kommt nicht mehr in die Verwaltung, Tablets laufen nur noch offline. **Freigeben** hebt das auf.
- **Löschen**: erst sperren, dann mit **Daten herunterladen** sichern, dann **Löschen vormerken**. Nach 30 Tagen löscht ein nächtlicher Lauf den Verein; bis dahin lässt sich das mit **Löschung abbrechen** zurücknehmen. Test-Vereine lassen sich **Sofort löschen**: Dazu den Namen des Vereins im Pflichtfeld **Name zur Bestätigung** genau so eintippen, wie er in der Liste steht, dann **Endgültig löschen**.
- Hat ein Verein mehrere Administratoren, lässt sich einer mit ✕ entfernen; einer muss bleiben.

## Überblick

- **Nutzung**: je Verein Konten, letzte Anmeldung, Mitglieder und Gäste, Turniere und Partien der letzten 30 Tage, Tablets.
- **Sicherung und Rating**: wann die **Tägliche Sicherung** und das **Nächtliche Rating** zuletzt liefen. Die Sicherung läuft jede Nacht; ist die letzte Meldung älter als 2 Tage oder fehlgeschlagen, ist die Kachel gelb. Jeder Auszug bleibt 14 Tage, danach bleiben nur die Auszüge vom Montag, nichts ist älter als 12 Wochen. (In der Testfassung heißt die Kachel **Wöchentliche Sicherung**: Die Test-Datenbank wird nur montags gesichert.)
- **Datenbank**: Größe, Verbindungen, größte Tabellen.
- **Aufräumen**: verwaiste Daten finden und entfernen. Tischstände, die 48 Stunden unverändert sind, löscht CueDesk ohnehin jede Nacht.
- **Protokoll**: alle Aktionen der Super-Admins.
- **Super-Admins**: weitere Super-Admins ernennen oder entfernen.
- **Trainingsspiele**: legt fest, ob die Offline-Scoreboards den Knopf **Training** zeigen (siehe unten).

Reißt beim Öffnen die Verbindung kurz ab, fragt die Konsole einmal selbst nach. Steht danach „Keine Verbindung zum Server“ da, die Seite neu laden.

## Scoreboards offline

Die Offline-Fassung der Scoreboards (daucoder2001.github.io/scoreboards; scoreboards.cuedesk.de leitet über das Repo scoreboards-weiterleitung dorthin weiter) entsteht automatisch: Nach jedem Push, der die Scoreboards ändert, baut der Workflow **Scoreboards offline** auf GitHub sie neu und legt sie ab.

Ob dort **Training** angeboten wird, stellst du unter **Trainingsspiele** mit **Auch in den Offline-Scoreboards anzeigen** ein. Der Haken wirkt sofort und gilt für alle Tablets mit den Offline-Scoreboards, unabhängig von den Vereinen; am Anfang ist er aus.

- Ein Tablet übernimmt die Einstellung beim nächsten Öffnen oder Neuladen. Ohne Internet gilt der letzte bekannte Stand; hat ein Tablet noch nie nachgefragt, fehlt der Knopf.
- Ist das Training aus, lässt sich ein laufender Durchgang noch zu Ende spielen.
- Es zählt nur der Haken auf **app.cuedesk.de**, nicht der in der Testfassung.
- Mit CueDesk verbundene Tablets richten sich nach der Einstellung ihres Vereins auf der Seite **System**.
