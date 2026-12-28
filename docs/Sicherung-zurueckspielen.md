# Sicherung zurückspielen

Für den Ernstfall: Die Datenbank von app.cuedesk.de ist verloren oder
unbrauchbar und soll aus der letzten Sicherung neu entstehen.

**Stand 28.12.2026:** Die Schritte 3 und 4 probt der Workflow „Sicherung
prüfen“ in einer Wegwerf-Datenbank; der erste Lauf mit der Sicherung vom
27.12.2026 war fehlerfrei. Die übrigen Schritte sind noch nicht geprobt.

## Vorher wissen

- **Immer in ein neues, leeres Supabase-Projekt einspielen**, nie in die
  laufende Datenbank: Vorhandene Zeilen und Sicherung würden sich überschneiden.
- Verloren geht, was seit der letzten Sicherung eingetragen wurde, höchstens
  etwa ein Tag.
- Das alte Projekt nicht löschen, bevor das neue läuft. Der kostenlose Tarif
  erlaubt zwei aktive Projekte; notfalls das Test-Projekt pausieren.
- Gebraucht werden: `git`, `gpg`, Node.js, das Supabase-CLI, `psql` (PostgreSQL 17,
  im Installer „Command Line Tools“) und das Kennwort der Sicherung.

## Was in der Sicherung steckt

| Teil | Enthalten? |
|---|---|
| Tabellen, Funktionen, Zugriffsregeln, Rechte, Echtzeit-Tabellen | ja, `schema.sql` |
| Alle Vereinsdaten und die Konten mit Passwörtern (verschlüsselt) | ja, `daten.sql` |
| Konten noch einmal einzeln | `konten.sql`; **nicht zusätzlich einspielen**, `daten.sql` enthält sie schon |
| Auslöser an den Konten (3) | nein, Schritt 4 |
| Nächtliche Aufgaben (5) | in `daten.sql`, aber Supabase lässt sie so nicht einspielen; Schritt 4 |
| Migrationsverlauf | nein, Schritt 5 |
| Tresor (`dienstschluessel`, `funktionsadresse`) | nein, Schritt 6 |
| Serverfunktionen und ihre Secrets, Anmelde-Einstellungen, Mailvorlagen | nein, Schritt 6 |

## Ablauf

### 1. Neues Projekt anlegen

Wie `docs/Produktion-einrichten.md`, Schritt 1. Danach unter Connect →
Session pooler die Verbindungszeichenfolge kopieren. Sie enthält das
Datenbank-Passwort: nicht in den Chat, nicht ins Repository.

### 2. Sicherung öffnen

Im Repository `cuedesk-sicherung-produktion` die neueste Datei
`sicherung-JJJJ-MM-TT.tar.gz.gpg` herunterladen, dann:

```
gpg --output sicherung.tar.gz --decrypt sicherung-JJJJ-MM-TT.tar.gz.gpg
tar xzf sicherung.tar.gz
```

Es entsteht ein Ordner `JJJJ-MM-TT` mit drei Dateien. Sie enthalten
Mitgliederdaten im Klartext und werden am Ende gelöscht.

### 3. Einspielen

Im Ordner des Repositorys `cuedesk`. `<ORDNER>` ist der Ordner aus Schritt 2,
`<DB>` die Verbindungszeichenfolge:

```
node skripte/sicherung-pruefen.mjs --nur-vorbereiten "<ORDNER>"
psql "<DB>" -X -v ON_ERROR_STOP=1 --single-transaction -f skripte/zurueckspielen-vorher.sql
psql "<DB>" -X -v ON_ERROR_STOP=1 --single-transaction -f "<ORDNER>/schema.sql"
psql "<DB>" -X -v ON_ERROR_STOP=1 --single-transaction -f "<ORDNER>/daten-ohne-cron.sql"
```

Die Reihenfolge ist wichtig. `zurueckspielen-vorher.sql` verhindert, dass das
neue Projekt automatisch zu weite Rechte vergibt. Bricht eine Datei ab, wird
sie ganz zurückgenommen: Ursache beheben und dieselbe Datei wiederholen.

### 4. Auslöser und nächtliche Aufgaben

```
psql "<DB>" -X -v ON_ERROR_STOP=1 --single-transaction -f skripte/zurueckspielen-nachher.sql
```

### 5. Migrationsverlauf nachtragen

Ohne ihn hält der Workflow „Produktion“ alle Migrationen für neu und scheitert
an der ersten. Eingetragen werden nur Migrationen, die am Tag der Sicherung
schon auf app.cuedesk.de waren, mit ihrer Nummer (Anfang des Dateinamens):

```
supabase migration repair --db-url "<DB>" --status applied <NUMMER> <NUMMER> …
supabase db push --db-url "<DB>" --dry-run
```

Der zweite Befehl ändert nichts. Er darf nur Migrationen nennen, die nach der
Sicherung dazugekommen sind.

### 6. Rest einrichten

Nach `docs/Produktion-einrichten.md`:

1. Serverfunktionen bereitstellen (Schritt 3).
2. Tresor und Secrets der Serverfunktionen mit den Werten des **neuen**
   Projekts (Schritt 4).
3. Anmeldung, anonyme Anmeldung, SMTP und Mailvorlagen (Schritt 5).

### 7. App umstellen

Im Repository `cuedesk` unter Settings → Secrets and variables → Actions:

- Variablen `PROD_SUPABASE_URL` und `PROD_SUPABASE_KEY`
- Secret `SUPABASE_DB_URL_PRODUKTION`

Danach den Workflow „Produktion“ laufen lassen, zuerst `probelauf`, dann
`veroeffentlichen`. Die alte Projekt-Kennung steht zusätzlich als Schutz in
`datenbank-tests.yml` und muss dort durch die neue ersetzt werden.

### 8. Prüfen und aufräumen

- Alle Benutzer müssen sich neu anmelden, die Passwörter bleiben gültig.
  Ob gekoppelte Tablets neu gekoppelt werden müssen, ist offen.
- Zwei-Faktor-Anmeldung der Super-Admins: Ob die Codes im neuen Projekt gelten,
  ist offen. Wenn nicht, nach `docs/Zwei-Faktor-Notfall.md` zurücksetzen.
- Anmelden, einen Verein öffnen, ein Tablet und den Fernseher ansehen.
- Workflow „Sicherung“ einmal von Hand starten.
- Die entschlüsselten Dateien aus Schritt 2 löschen.
- War der Verlust eine Datenschutzverletzung (Art. 33 DSGVO), die Vereine
  unverzüglich informieren.
