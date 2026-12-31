---
titel: Spieler, Einwilligungen und Datenschutz
rollen: vereinsadmin, sportwart
seiten: personen
reihenfolge: 50
---
Auf der Seite **Spieler** führt ihr alle Spieler des Vereins: Mitglieder, Gäste anderer Vereine und Ausgetretene. CueDesk speichert bewusst wenig: keine Anschrift, kein Geburtsdatum, keine Bankdaten.

## Spieler anlegen und pflegen

1. **Spieler anlegen** klicken, **Vorname** und **Nachname** eintragen. **Anzeigename** und **Kürzel** sind optional.
2. **Status** wählen: **Mitglied**, **Gast** oder **Ausgetreten**. Bei Gästen erscheint dazu das Feld **Verein (Herkunft)**.
3. Vertrauliche Angaben sieht nur die Vereinsleitung: **Eintritt**, **Austritt**, **Rating-Startwert**, **Pass-Nr. (BLVN)**, **DBU-Nr.** und die **Notiz**.
4. **Speichern**.

Der **Rating-Startwert** hilft bei neuen Spielern, die schon gut spielen; sonst beginnen sie beim Vereinsschnitt.

## Woher ein Gast kommt

- **Verein (Herkunft)** ist ein freies Feld. Vorgeschlagen werden Vereine, die schon bei anderen Gästen stehen. Der Verein steht auch links in der Liste unter dem Namen, und **Name suchen** findet ihn.
- Aus einem **Mannschaftspass** übernimmt CueDesk den Verein selbst, bei Gästen aus einem **Spielbericht** oder von Hand am **Ligaspieltag** den Gegner des Spieltags. Bei allen anderen Gästen bleibt das Feld leer, bis ihr es ausfüllt.
- Darunter steht, wann und wie der Gast angelegt wurde, zum Beispiel „aus Mannschaftspass“ oder „am Tablet“. Bei Gästen aus der Zeit vor Version 0.40.0 kann der Weg fehlen.
- Den Verein sehen alle angemeldeten Mitglieder eures Vereins. Auf Tablets, Fernsehern und öffentlichen Seiten erscheint er nicht.
- Wird ein Gast **Mitglied**, verschwindet das Feld; der Eintrag bleibt gespeichert. Beim **Anonymisieren** wird er gelöscht.

## Namensanzeige

- Auf öffentlichen Seiten, etwa dem **öffentlichen Live-Link** eines Turniers, steht ein Spieler nur mit Einwilligung mit Namen: mit seinem **Anzeigenamen** ohne Vereinszusatz („Kura (Bassum)“ → „Kura“), ohne Anzeigenamen als „Vorname N.“. Ohne Einwilligung steht dort sein **Kürzel**; ist das Feld leer, bilden es die Anfangsbuchstaben von Vor- und Nachname.
- Den Anzeigenamen deshalb so wählen, wie der Spieler öffentlich heißen soll – ein voller Name im Anzeigenamen erscheint auch öffentlich voll.
- Liegt die Einwilligung schriftlich vor, unter **Einwilligungen** auf **Schriftliche Einwilligung erfassen** klicken – auch bei Gästen anderer Vereine. Den Nachweis bewahrt der Verein auf. Mitglieder mit Konto können unter **Mein Konto** selbst zustimmen.
- Steht dort „übernommen, ohne Nachweis“, stammt der Haken aus der Zeit vor den Einwilligungen. Er gilt auf öffentlichen Seiten erst, wenn ihr die Einwilligung erfasst; sonst den Widerruf erfassen.

## Minderjährige

- Den Haken **Minderjährig** setzen.
- Ein Konto für Minderjährige gibt es nur mit schriftlicher Einwilligung der Erziehungsberechtigten. Liegt sie vor, unter **Einwilligungen** auf **Einwilligung der Erziehungsberechtigten erfassen** klicken. Den Nachweis bewahrt der Verein auf.
- Ein Widerruf wird genauso erfasst.

## Austritt und Vereinswechsel

- Wer austritt, bekommt Status **Ausgetreten** und das Datum bei **Austritt**. Partien, Platzierungen und Rating bleiben erhalten, damit Tabellen und das Rating der Gegner stimmen.
- Kommt jemand zurück, wieder auf **Mitglied** setzen und den neuen **Eintritt** eintragen.
- Wechselt jemand zu einem anderen Verein, legt der neue Verein ihn dort neu an. Daten wandern nicht zwischen Vereinen.

## Spieler mit Konto

- Ist ein Spieler mit einem Konto verknüpft, steht unten **Konto: … · Rollen**. Ein Klick öffnet das Konto unter **Konten und Rollen**.
- Der Status (Mitglied, Gast, Ausgetreten) ändert nichts an den Rollen des Kontos. Stellst du einen Spieler mit Konto auf **Gast** oder **Ausgetreten**, fragt CueDesk deshalb nach: **Behalten** oder **Zugang entziehen**. Entziehen kann nur der Vereins-Administrator.

## Auskunft und Löschen

- **Auskunft**: Unter **Auskunft über alle gespeicherten Daten** gibt es ein PDF und eine JSON-Datei mit allem, was CueDesk zu diesem Spieler speichert (Art. 15 und 20 DSGVO). Mitglieder mit Konto finden dasselbe selbst unter **Mein Konto → Meine Daten**.
- **Spieler löschen** entfernt einen Spieler ganz. Hat er schon Partien, bleibt er erhalten und wird auf **Ausgetreten** gesetzt. Hat er nur Trainingsspiele, werden sie mit gelöscht; die Rückfrage nennt die Zahl.
- **Trainings-PIN zurücksetzen** (nur Vereins-Administrator) löscht eine vergessene PIN; der Knopf erscheint nur, wenn der Spieler eine festgelegt hat. Die PIN selbst kann niemand sehen.
- **Anonymisieren** (nur Vereins-Administrator) ersetzt den Namen durch „Ehemaliger Spieler …“ und löscht die persönlichen Angaben. Die Ergebnisse bleiben, damit Tabellen und Rating stimmen. Das lässt sich nicht rückgängig machen.

## Doppelten Eintrag übernehmen

Steht derselbe Spieler zweimal in der Liste, zum Beispiel nach einem Import unter anderem Namen oder als doppelt angelegter Gast, führt der Vereins-Administrator beide Einträge zusammen:

1. Unter **Spieler** den Eintrag öffnen, der bleiben soll.
2. Im Kasten **Doppelten Eintrag übernehmen** den doppelten Eintrag wählen. Darunter steht, was übernommen wird: Turniere, Partien, Kader, Einwilligungen und eine Konto-Verknüpfung. Trainingsspiele ziehen ebenfalls um.
3. **Zusammenführen** fragt nach dem Schutzwort. Danach gehört alles zum bleibenden Eintrag, der doppelte ist gelöscht. Das lässt sich nicht rückgängig machen.

Mit umgestellt werden auch die Turniere selbst: Setzlisten, Reihungen, der Gegner-Kader eines Liga-Spieltags und die Kapitäne eines Teamvergleichs zeigen danach auf den bleibenden Eintrag. Vertrauliche Angaben des bleibenden Eintrags gelten weiter, leere Felder werden aus dem doppelten ergänzt. Den Rating-Stand danach unter **Rating** mit **Jetzt neu berechnen** auffrischen.

Abgelehnt wird das Zusammenführen, wenn beide Einträge im selben Turnier oder in derselben Partie stehen (sonst spielte jemand gegen sich selbst) oder beide mit einem Konto verknüpft sind. Dann zuerst im Turnier einen der beiden ersetzen bzw. unter **Konten und Rollen** eine Verknüpfung lösen.

## Gäste bereinigen

Jeder eingelesene Mannschaftspass eines Gegners legt dessen Spieler als Gäste an, auch die, die am Spieltag gar nicht aufgestellt werden. Damit die Gästeliste nicht immer länger wird, räumt der Vereins-Administrator unter **System → Gäste bereinigen** auf:

1. Den Zeitraum wählen (**Angelegt von** … **bis**). Vorgabe ist das letzte Jahr bis heute vor 14 Tagen, damit frisch angelegte Gäste nicht dabei sind.
2. **Gäste suchen** zeigt alle Gäste aus diesem Zeitraum, die nie gespielt haben, mit Anlegedatum und Herkunft (der Spieltag, für den sie eingelesen wurden).
3. Wer bleiben soll, bekommt den Haken weg. **… Gäste entfernen…** fragt nach dem Schutzwort und löscht die angehakten endgültig.

Nie in der Liste stehen Gäste mit einer Partie oder Turnierteilnahme, Gäste im Gegner-Kader eines Spieltags, der noch nicht abgeschlossen ist, und Gäste, die angemeldet sind, in einem Mannschaftskader stehen oder ein Konto haben; wie viele deshalb bleiben, steht über der Liste. Ergebnisse gehen also nie verloren. Kommt derselbe Gegner wieder, legt **Aus Pass…** die entfernten Spieler neu an.

## Gut zu wissen

- Jede Änderung steht im Änderungsprotokoll (wer, wann, was), zwei Jahre lang.
- Andere Vereine sehen eure Spieler nicht. Der Betreiber von CueDesk sieht nur Kennzahlen, außer ihr gebt auf der Seite System einen befristeten **Support-Zugang** frei.
