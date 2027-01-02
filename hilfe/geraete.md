---
titel: Tablets und Fernseher
rollen: vereinsadmin, turnierleiter
seiten: tische, live
reihenfolge: 40
---
An jedem Tisch liegt ein Tablet mit dem Scoreboard, im Vereinsheim zeigt ein Fernseher alle Tische. Beides wird einmal gekoppelt und meldet sich danach selbst an.

## 1. Tische anlegen

Unter **Tische und Geräte** bei **Tische** Nummer und optional eine **Bezeichnung** eintragen und **Tisch anlegen** klicken. Einen Tisch, der gerade nicht gebraucht wird, schaltest du auf nicht **Aktiv**, statt ihn zu löschen.

## 2. Tablet koppeln

1. Auf dem Tablet CueDesk öffnen und auf der Anmeldeseite unten auf **Tablet oder Fernseher koppeln** tippen. Es zeigt einen sechsstelligen Code, der 15 Minuten gilt. Die CueDesk-Adresse mit dem Zusatz `?geraet` führt direkt dorthin.
2. Am PC unter **Gerät koppeln** den Code und einen Namen für das Gerät eintragen (z. B. „Tablet Tisch 1“) und den Tisch wählen.
3. **Koppeln** klicken. Das Tablet zeigt kurz darauf den Tisch und die Knöpfe **8/9/10-Ball** und **14.1 endlos**, dazu **Training**, wenn der Verein die Trainingsspiele freigeschaltet hat.

Wer den Link aus Versehen antippt, kommt mit **Zurück zur Anmeldung** wieder zur normalen Anmeldung. Ist das Gerät gekoppelt, gibt es diesen Knopf nicht mehr.

### Tablet mit CueDesk-Icon auf dem Home-Bildschirm (iPad)

So startet das Tablet über ein eigenes Icon im Vollbild, ohne Adressleiste. Die Home-Bildschirm-App hat einen eigenen Speicher, deshalb erst das Icon anlegen und dann koppeln.

1. Ein altes CueDesk-Icon vom Home-Bildschirm löschen, falls vorhanden.
2. In Safari die CueDesk-Adresse mit `?geraet` öffnen. In Safari darf dabei kein Konto angemeldet sein. Den angezeigten Code nicht verwenden.
3. **Teilen** antippen, dann **Zum Home-Bildschirm** und **Hinzufügen**.
4. Safari schließen und CueDesk über das neue Icon öffnen. Dort erscheint ein neuer Code.
5. Am PC unter **Tische und Geräte** Code, Name und Tisch eintragen und **Koppeln** klicken.
6. Am iPad erscheinen der Tisch und die Knöpfe **8/9/10-Ball** und **14.1 endlos**, dazu **Training**, wenn der Verein die Trainingsspiele freigeschaltet hat.

War das Tablet vorher schon in Safari gekoppelt, steht es unter **Geräte** zweimal; den alten Eintrag mit **Trennen** entfernen.

## 3. Fernseher koppeln

Genauso wie ein Tablet, nur statt eines Tisches **Fernseher (TV-Ansicht)** wählen. Der Fernseher zeigt dann „Fernseher“ und öffnet nach 5 Sekunden von selbst die TV-Ansicht mit allen Tischen. Mit **Hier bleiben** lässt sich das anhalten.

Auf allen TV-Seiten verschwindet der Mauszeiger, wenn sich die Maus 3 Sekunden lang nicht bewegt. So steht auf einem Fernseher ohne Maus kein Zeiger mitten im Bild. Sobald die Maus bewegt wird, ist er wieder da.

Was der Fernseher während eines Turniers zeigt (**Auslosung**, **Live-Tische**, bei 3 bis 6 Tischen **Live + Nächste**, **Nächste Spiele**, bei Gruppenturnieren **Gruppenstand** und **Endplätze**, **Ergebnis**), stellst du in der Turnieransicht unter **TV zeigt:** um.

### TV-Gerät herunterfahren

Hat der Fernseher ein Gerät wie einen Raspberry Pi, lässt es sich aus CueDesk sauber herunterfahren. Dafür läuft dort ein kleiner Dienst, der **Agent**.

1. Unter **Tische und Geräte** beim Fernseher **Agent-Schlüssel** klicken (nur Vereins-Administratoren). Der Schlüssel wird nur einmal angezeigt und auf dem Gerät beim Agenten eingetragen. Ein neuer Schlüssel ersetzt den alten, nach einem **Trennen** und neuem Koppeln ist ein neuer nötig.
2. In der Geräteliste steht danach **Agent verbunden**. Meldet sich der Agent zwei Minuten lang nicht, steht dort **Agent nicht erreichbar**.
3. **TV-Gerät herunterfahren** steht in der Geräteliste und bei Turnier, Teamvergleich und Liga-Spieltag in der Zeile **TV zeigt:**, auch während noch gespielt wird. Dann warnt die Rückfrage zusätzlich, dass das Turnier noch läuft. Beim Liga-Spieltag mit nur einer Begegnung erscheint er erst nach dem Abschluss. Den Knopf sehen Vereins-Administratoren und Turnierleiter.

Nach der Rückfrage fährt das Gerät innerhalb von 30 Sekunden herunter. Der Befehl gilt für alle Fernseher des Vereins mit Agent. Wieder an geht das Gerät erst, wenn der Strom kurz getrennt wird. Ist im Verein kein TV-Gerät mit Agent eingerichtet, ist der Knopf ausgegraut; der Tooltip (Maus darüber halten) sagt, wie man einen einrichtet. Ausgegraut ist er auch, wenn sich kein Agent in den letzten 2 Minuten gemeldet hat, etwa weil der Fernseher aus ist; der Tooltip nennt dann, wann sich der Agent zuletzt gemeldet hat. CueDesk sieht jede Minute neu nach, der Knopf wird also von selbst wieder klickbar.

## 4. Im Betrieb

- Die Seite **Live** zeigt alle Tische mit Spielstand und ob das Tablet an ist.
- Ein Spielstand, an dem drei Stunden lang nichts passiert ist, gilt als liegengeblieben; der Tisch zeigt dann „Kein Spiel“. Wurde das Ergebnis vorher nicht gespeichert, sieht die Turnierleitung stattdessen den alten Stand mit **nicht gespeichert** (und der Nacht, in der er automatisch entfernt wird: Ein Stand, der 48 Stunden unverändert ist, wird nachts gelöscht) und kann den Tisch ohne Tablet freigeben:
  - **Ergebnis speichern**: Disziplin wählen, das Spiel wird als Einzelspiel gespeichert (ohne Rating; ist das Race nicht erreicht, als abgebrochen). Das geht nur bei Pool und wenn beide Spieler aus der Liste gewählt waren. Ein 14.1-Spiel wird nur am Tablet mit vollem Protokoll gespeichert.
  - **Verwerfen**: Der Stand wird gelöscht, ohne zu speichern.
- Mitglieder und der Fernseher sehen Spielstände nur, solange ein Turnier oder Liga-Spieltag mit **Live an** läuft – dann an allen Tischen, auch freie Spiele. Sonst sieht sie nur die Turnierleitung; der Fernseher zeigt „Tisch nicht besetzt“.
- **Protokoll live** (bei 14.1) zeigt die Aufnahmen der laufenden Partie. **Zum Board** gibt es dort nur am Tablet des Tisches, damit niemand am PC dem Tablet den Tisch wegnimmt. **Drucken** und **Senden** sieht nur die Turnierleitung.
- Hängt ein Tablet, schickt **Neu laden** auf der Seite Live ihm den Befehl zum Neuladen. Dafür braucht es das Schutzwort.
- Ein Tablet an einen anderen Tisch umziehen: in der Geräteliste den Tisch ändern, oder direkt am Tablet unter **Tisch wechseln**.
- Läuft an einem Tisch eine 14.1-Turnierpartie, lässt sich der Tisch nicht im 8/9/10-Ball-Board öffnen; es bietet **Zum 14.1-Board** an. Ist der Spielstand einer Partie am Tisch verloren gegangen, steht sie in der Spielauswahl oben unter „Läuft an diesem Tisch, der Spielstand fehlt“ und kann mit **neu beginnen** wieder bei 0:0 starten.
- Nach **Ergebnis bestätigen** zeigen beide Boards wieder die Spielauswahl, auch wenn an diesem Board keine Partie mehr offen ist; darunter stehen die Spiele, die am anderen Board warten, und **Frei spielen**.
- **Training** öffnet die Trainingsspiele. Die Kachel gibt es nur, wenn der Vereins-Administrator sie auf der Seite **System** freigeschaltet hat; nach dem Umschalten dauert es am Tablet bis zu einer Minute. Auf der Seite **Live** steht am Tisch **Training**, solange ein Durchgang läuft (ohne Namen, nur für Vereins-Administrator und Turnierleiter); am Fernseher erscheint nichts. Läuft ein Turnier oder Liga-Spieltag, zeigt das Tablet im Training eine rote Leiste: Der Tisch wird vielleicht gebraucht. Mehr dazu im Thema **Trainingsspiele am Tablet**.
- **Trennen** löst die Kopplung; das Gerät zeigt danach wieder einen Code.

## Ohne Internet

Fällt das Internet aus, zählen die Scoreboards trotzdem weiter. Ergebnisse aus dieser Zeit trägst du danach in CueDesk nach.

## Offline-Scoreboards ohne CueDesk

Unabhängig von CueDesk gibt es die Scoreboards als Offline-Fassung unter **scoreboards.cuedesk.de**. Dort merkt sich jedes Tablet im Pool-Scoreboard die letzten 10 beendeten Spiele seines Tisches (**📋 Protokoll**) und im Training die letzten 10 beendeten Partien je Spiel; die Listen gibt es nur auf diesem Gerät und in diesem Browser.

Die bisherige Adresse daucoder2001.github.io/scoreboards funktioniert weiter und bekommt dieselben Boards. Die Web-App und den Start ohne Internet gibt es nur unter scoreboards.cuedesk.de.

### Android-Tablet umstellen (Chrome)

1. In Chrome **scoreboards.cuedesk.de** öffnen. Laufende Spiele und Protokolle der bisherigen Adresse kommen beim ersten Öffnen von selbst mit.
2. Auf der Startseite **Als App installieren** antippen. Fehlt der Knopf, die Seite etwa eine halbe Minute offen lassen und einmal antippen, oder im Menü von Chrome (⋮) die Installation wählen. Den Knopf gibt es auch in Chrome und Edge am PC. Installieren ist freiwillig: Im Browser funktionieren die Boards genauso, und **✕** neben dem Knopf blendet ihn auf diesem Gerät aus.
3. Die App über das neue Symbol mit der schwarzen 8 öffnen und prüfen, ob die Spielstände da sind.
4. Das alte Symbol löschen.

### iPad umstellen (Safari)

Auf dem iPad hat jedes Symbol einen eigenen Speicher. Spielstände und Protokolle aus dem alten Symbol kommen deshalb nicht mit.

1. Im alten Symbol laufende Spiele zu Ende spielen und Protokolle ansehen, die noch gebraucht werden.
2. In Safari **scoreboards.cuedesk.de** öffnen.
3. **Teilen** antippen, dann **Zum Home-Bildschirm** und **Hinzufügen**.
4. Das neue Symbol einmal **mit WLAN** öffnen. Dabei legt das iPad die Boards ab und startet sie danach auch ohne Internet.
5. Das alte Symbol löschen. Seine Protokolle sind damit weg.

### Training ein- und ausblenden

Der Knopf **Training** fehlt auf der Startseite zunächst. Einblenden lässt er sich an jedem Tablet selbst: im Board **8/9/10-Ball** oder **14.1 endlos** die **Hilfe** öffnen und oben **Training einblenden** antippen. **Training ausblenden** nimmt ihn wieder weg. Mit CueDesk verbundene Tablets haben diesen Knopf nicht, dort entscheidet der Verein auf der Seite **System**.
