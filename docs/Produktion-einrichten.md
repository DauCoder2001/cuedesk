# Produktion einrichten

Stand: 09.10.2026 · Anleitung, noch nicht durchgeführt · Matthias und Claude

Entscheidungen vom 09.10.2026: eigenes Produktions-Projekt bei Supabase im
**kostenlosen Tarif**, früh angelegt, sobald echte Turniere anstehen. Die
Anwendung der Produktion läuft unter **`app.cuedesk.de`**, die Testfassung
bleibt unter `daucoder2001.github.io/cuedesk/` mit der Test-DB. Vereine
starten in der Produktion leer (siehe Vor-dem-Livegang.md, Abschnitt Betrieb).

**Wer macht was:** Alles mit Konten, Kosten, Passwörtern und Schlüsseln macht
Matthias. Claude bereitet Dateien vor, zeigt jeden Schritt vorher und spielt
in die Produktion erst nach „einspielen“ ein. Geheime Werte gibt Claude nie
ein und bekommt sie nicht zu sehen.

---

## Entschieden am 09.10.2026

| Nr. | Frage | Entscheidung |
|---|---|---|
| E1 | Wann wird die Produktion neu veröffentlicht? | **Auf Knopfdruck** (Workflow „Produktion veröffentlichen“, seit 13.10.2026 „Produktion“ mit Datenbank und App), nicht bei jedem Push. So läuft eine Änderung zuerst in der Testfassung, und Migrationen kommen vor dem neuen Programmstand in die Produktion. |
| E2 | Wohin geht die Sicherung der Produktion? | **Eigenes privates Repo `cuedesk-sicherung-produktion`.** Der Sicherungslauf legt bei jedem Lauf eine neue Historie an; zwei Datenbanken in einem Repo würden sich gegenseitig löschen. |
| E3 | Testfassung kennzeichnen? | **Ja:** schmaler Streifen „Testumgebung – keine echten Turniere“ oben in der Testfassung, damit niemand versehentlich ein echtes Turnier in die Test-DB einträgt. Eingeschaltet über eine Variable beim Bauen der Testfassung, sobald die Produktion läuft; Aussehen zeigt Claude vorher. |

---

## Schritt 1 · Projekt anlegen (Matthias)

1. supabase.com → **New project**, in derselben Organisation wie das Test-Projekt.
2. Name `cuedesk-produktion`, Region **Frankfurt (eu-central-1)**, Tarif **Free**.
3. Ein starkes Datenbank-Passwort vergeben und sicher aufbewahren (wird für die Sicherung gebraucht).
4. Claude die **Projekt-Kennung** nennen (die Zeichenfolge in der Adresse, wie `ejcskkawxbbvltvoxdnw` beim Test-Projekt). Sie ist nicht geheim.

Gut zu wissen zum kostenlosen Tarif: Ein Projekt pausiert nach sieben Tagen
ohne Zugriff (dagegen hilft Schritt 7), es gibt keine tägliche Sicherung
(dafür Schritt 8), die Datenbank darf 500 MB groß werden (die Konsole zeigt
den Stand).

## Schritt 2 · Datenbank aufbauen (Claude, nach „einspielen“)

**Erledigt 12.10.2026:** Projekt `cuedesk-produktion` (Kennung
`dfagdegjsedeahktklul`). Eingespielt mit dem Supabase-CLI von Matthias
(`supabase link`, `supabase db push --dry-run`, `supabase db push`), damit
die Dateien unverändert und mit ihren Zeitstempeln ankommen. Der Abgleich
fand einen echten Unterschied: Neue Supabase-Projekte geben `anon` und
`authenticated` automatisch alle Tabellenrechte, das Test-Projekt nicht.
Behoben mit `20261012100000_tabellenrechte_festschreiben.sql` (Probelauf mit
angemeldetem Benutzer, Test und Produktion eingespielt). Danach stimmen alle
16 geprüften Bereiche überein; die übrigen Abweichungen waren nur Kommentare
in Funktionen. Sicherheitsprüfung: nur die bekannten, gewollten Hinweise.

**Weitere Migrationen in die Produktion** künftig ebenso: erst Test-DB, dann
im CLI-Fenster `supabase db push` (Token mit
`$env:SUPABASE_ACCESS_TOKEN = "…"` setzen, wenn das Fenster neu ist).

1. Die 52 Dateien aus `supabase/migrations/` **der Reihe nach** einspielen.
   Sie legen auch die drei nächtlichen Zeitpläne (`rating-nachts`,
   `vereine-loeschen`, `fristen-loeschen`) und die Echtzeit-Tabellen
   (`live_stand`, `partien`, `turniere`, `chat_beitraege`) an.
2. **Abgleich mit der Test-DB**, solange die Produktion noch leer ist: Die
   Test-DB hat 61 Einträge in ihrer Migrationsliste, das Repo 52 Dateien,
   weil frühe Einzelschritte in den Dateien zusammengefasst sind. Claude
   vergleicht deshalb Tabellen, Spalten, Funktionen, Regeln (RLS),
   Tabellenrechte, Zeitpläne und Echtzeit-Tabellen beider Datenbanken.
   Abweichungen werden als eigene Migration behoben, ebenfalls erst nach
   „einspielen“.
3. Sicherheitsprüfung von Supabase (`get_advisors`) ohne offene Warnungen.

## Schritt 3 · Serverfunktionen (Claude, nach „einspielen“)

**Erledigt 12.10.2026:** Bereitgestellt von Matthias im CLI-Fenster mit
`supabase functions deploy --project-ref dfagdegjsedeahktklul --use-api`;
die JWT-Einstellung steht in `supabase/config.toml` und wird dabei
übernommen. Geänderte Funktionen künftig genauso bereitstellen (für die
Test-DB mit deren Kennung).

Die fünf Funktionen aus `supabase/functions/` bereitstellen, mit derselben
Einstellung wie im Test-Projekt:

| Funktion | JWT prüfen | Wofür |
|---|---|---|
| `einladung` | aus | Konten einladen (prüft selbst die Rolle) |
| `rating` | aus | Rating rechnen; auch nachts vom Zeitplan |
| `kontakt` | aus | Kontaktformular ohne Anmeldung |
| `waechter` | aus | Überwachung per E-Mail; ruft der Zeitplan, Probemail nur für Super-Admins |
| `spielbericht` | an | Spielbericht des Verbands einlesen |

## Schritt 4 · Geheime Werte (Matthias)

**Erledigt 12.10.2026:** Vault mit `dienstschluessel` (Secret Key
`sb_secret_…`) und `funktionsadresse`, Edge-Function-Secrets eingetragen.
Probelauf `rating_nachts()`: Antwort 200 „fertig“. Vorsicht beim Eintragen:
In `vault.create_secret(wert, name, beschreibung)` kommt der Schlüssel an die
**erste** Stelle; Namen sind nicht verschlüsselt. Ein dabei offengelegter
Schlüssel wurde ersetzt.

1. **Vault** für den nächtlichen Rating-Lauf und die Überwachung, im SQL-Editor der Produktion
   (Werte selbst einsetzen; der Dienstschlüssel steht unter Project Settings
   → API Keys):
   ```sql
   select vault.create_secret('<DIENSTSCHLUESSEL>', 'dienstschluessel', 'Service-Role-Key fuer interne Aufrufe');
   select vault.create_secret('https://<projekt>.supabase.co/functions/v1', 'funktionsadresse', 'Basisadresse der Serverfunktionen');
   ```
2. **Secrets der Serverfunktionen** (Edge Functions → Secrets), wie im
   Test-Projekt: `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `KONTAKT_AN`.

Danach prüft Claude ohne die Werte zu lesen: Die Vault-Einträge sind da (nur
die Namen), und `rating_nachts()` läuft ohne Fehlermeldung.

## Schritt 5 · Anmeldung einstellen (Matthias)

**Erledigt 12.10.2026.** Von außen geprüft (öffentliche Auth-Einstellungen):
E-Mail-Anmeldung, neue Konten erlaubt, Bestätigung nötig und anonyme
Anmeldung wie im Test-Projekt. Adressen, Passwortlänge, SMTP und Vorlagen
zeigt erst die erste echte Einladung in Schritt 9. Das Test-Projekt
kennzeichnet seine Mails zusätzlich als Test (siehe `docs/Mailvorlagen.md`).

Unter **Authentication**:

1. **URL Configuration:** Site URL `https://app.cuedesk.de/`, Redirect URLs
   `https://app.cuedesk.de/**`.
2. **Providers → Email:** Passwort-Mindestlänge **10**; „Allow new users to
   sign up“ bleibt **an** (Tablets melden sich selbst an).
3. **Anonyme Anmeldung einschalten** („Allow anonymous sign-ins“, unter
   Sign In / Providers): Tablets und Fernseher melden sich anonym an, bevor
   sie gekoppelt werden. Ohne diesen Schalter lässt sich kein Tablet koppeln.
4. **SMTP:** IONOS-Postfach wie im Test-Projekt (Absender, Host, Port,
   Benutzer, Passwort).
5. **Emails → Templates:** die fünf Vorlagen aus `docs/Mailvorlagen.md`.

## Schritt 6 · Anwendung unter app.cuedesk.de

**Erledigt 13.10.2026.** Der TXT-Eintrag
`_github-pages-challenge-DauCoder2001` und der CNAME `app` →
`daucoder2001.github.io` sind öffentlich sichtbar (Google, Cloudflare, IONOS),
MX und SPF von `cuedesk.de` unverändert. Pages in `cuedesk-app`: Quelle
`main` `/`, Zertifikat ausgestellt, Enforce HTTPS an. `https://app.cuedesk.de/`
zeigt die Anmeldeseite ohne Teststreifen und ohne Fehler in der Konsole; das
geladene Programm enthält nur die Kennung der Produktion. Impressum, Live-Link
und `scoreboards/` antworten mit 200. Die Testfassung zeigt den Streifen.

**Matthias:**

1. Zuerst die Domain bei GitHub **verifizieren**: Profil-Settings → Pages →
   „Add a domain“ → `cuedesk.de`; GitHub nennt einen TXT-Eintrag, den bei
   IONOS (Domains & SSL → cuedesk.de → DNS) eintragen und dann bestätigen. Das
   verhindert, dass ein fremdes GitHub-Konto `app.cuedesk.de` für sich
   beansprucht, solange der CNAME schon steht. Den TXT-Eintrag stehen lassen,
   GitHub prüft ihn später erneut.
2. Neues **öffentliches** Repo `DauCoder2001/cuedesk-app`. Es darf leer
   bleiben; der erste Lauf des Workflows legt den Branch `main` an.
3. Bei IONOS für `app.cuedesk.de` einen **CNAME** auf `daucoder2001.github.io`.
   Dafür ist **kein Webpaket** nötig (Entscheidung „Hosting und Sicherung“ vom
   07.10.2026): IONOS liefert nur den DNS-Eintrag der Domain; die Seite selbst
   und das HTTPS-Zertifikat kommen kostenlos von GitHub Pages. Postfach und
   Mailversand von `cuedesk.de` bleiben davon unberührt. IONOS schaltet dabei
   die Standardeinträge der Subdomain `app` ab (Parkseite, Mail für
   `…@app.cuedesk.de`); das ist gewollt.
4. Im Repo `cuedesk` (Settings → Secrets and variables → Actions):
   - Variablen `PROD_SUPABASE_URL` und `PROD_SUPABASE_KEY` (Adresse und
     öffentlicher Schlüssel der Produktion; nicht geheim),
   - Secret `APP_TOKEN`: Fine-grained Token, nur „Contents: Read and write“
     auf `cuedesk-app`.
5. Im Repo `cuedesk` unter Actions den Workflow **Produktion veröffentlichen**
   mit „Run workflow“ (Branch `main`) starten.
6. Danach in `cuedesk-app` Settings → Pages: Quelle „Deploy from a branch“,
   `main`, Ordner `/`; Custom domain `app.cuedesk.de` (steht durch die Datei
   `CNAME` meist schon drin); nach dem Zertifikat **Enforce HTTPS**.

**Claude:**

1. Workflow `produktion-veroeffentlichen.yml` (erledigt): baut CueDesk mit den
   Werten der Produktion und `VITE_BASIS=/`, legt das Ergebnis samt `CNAME`
   und `.nojekyll` in `cuedesk-app`. Start nur auf Knopfdruck und nur von
   `main` (E1). Bricht ab, wenn eine Variable oder das Token fehlt oder
   `PROD_SUPABASE_URL` auf die Test-Datenbank zeigt.
2. Nach dem ersten Lauf prüfen: Lauf grün, Inhalt von `cuedesk-app`, HTTPS
   und Anmeldeseite unter `app.cuedesk.de`. **Erster Lauf 13.10.2026 grün:**
   Branch `main` angelegt, `CNAME` = `app.cuedesk.de`, das Programm enthält
   nur die Kennung der Produktion, keine Pfade mit `/cuedesk/`.
3. Testfassung kennzeichnen (E3, erledigt 13.10.2026, Variante „Streifen
   oben“): `src/testfassung.ts`, eingeschaltet mit `VITE_TESTFASSUNG: '1'` in
   `veroeffentlichen.yml`. Gelber Streifen „Testumgebung – keine echten
   Turniere eintragen · zur echten Fassung: app.cuedesk.de“ über jeder Seite
   der Verwaltung und der Anmeldung, „[TEST]“ im Tab-Titel. Lokal, in der
   Produktion, auf Scoreboards und TV kein Streifen.

Die Scoreboards und TV-Seiten sind Teil der Anwendung und liegen danach unter
`app.cuedesk.de/scoreboards/`. Die Offline-Scoreboards bleiben unverändert.

## Schritt 7 · Wachhalten (Claude)

`datenbank-wachhalten.yml` klopft zusätzlich bei der Produktion an (mit
`PROD_SUPABASE_URL` und `PROD_SUPABASE_KEY`), alle drei Tage. Umgesetzt
13.10.2026 als zwei getrennte Läufe „anklopfen (test)“ und „anklopfen
(produktion)“; schlägt einer fehl, läuft der andere trotzdem.

## Schritt 8 · Sicherung

Seit 12.11.2026 (Version 0.15.0) läuft die Sicherung der Produktion täglich, die
der Test-Datenbank weiter montags. Jeder Auszug bleibt 14 Tage, danach bleiben
nur die Montags-Auszüge, nichts ist älter als 12 Wochen. Die Verträge
(Nutzungsbedingungen, Auftragsverarbeitung, Datenschutzerklärung) sagen
„wöchentlich“ zu und bleiben unverändert: täglich ist mehr als zugesagt.


**Matthias:** privates Repo für die Sicherung anlegen (E2); Secret
`SUPABASE_DB_URL_PRODUKTION` (Connect → Session pooler, mit Passwort);
`SICHERUNG_TOKEN` zusätzlich für das neue Repo freigeben;
`SICHERUNG_SCHLUESSEL` gilt für beide Sicherungen und muss außerhalb von
GitHub aufbewahrt sein.

**Claude:** `sicherung.yml` sichert beide Datenbanken in ihre jeweiligen
Repos; die Rückmeldung geht in die Konsole der jeweiligen Datenbank. Danach
einen Lauf von Hand starten und das Ergebnis in der Konsole prüfen.

**Stand 13.10.2026:** Repo `cuedesk-sicherung-produktion` privat angelegt,
Secret `SUPABASE_DB_URL_PRODUKTION` gesetzt. `SICHERUNG_TOKEN` ist ein
klassisches Token mit „repo“ und erreicht damit beide Repos (später durch ein
Fine-grained-Token nur für die beiden Sicherungs-Repos ersetzen). Dabei
aufgefallen: `cuedesk-sicherung` war öffentlich (nur verschlüsselte Auszüge,
ein Commit, keine Forks) und ist jetzt privat. `sicherung.yml` umgebaut auf
zwei getrennte Läufe „sichern (test)“ und „sichern (produktion)“; das Repo
wird mit `git clone` geholt, weil das der Produktion beim ersten Lauf leer ist.

**Erledigt 13.10.2026.** Erster Lauf der Produktion scheiterte an einer
fehlerhaften `SUPABASE_DB_URL_PRODUKTION` („failed to parse connection
string“); nach der Korrektur Lauf 38373997480 grün in beiden Teilen:
`sicherung-2026-10-13.tar.gz.gpg` in `cuedesk-sicherung` (2,0 MB) und
`cuedesk-sicherung-produktion` (27 KB), beide Repos privat. Rückmeldung
`system_ereignisse` (art `sicherung`, erfolg true, Größe passend) in beiden
Datenbanken angekommen.

## Schritt 9 · Erster Super-Admin und erster Verein

1. **Matthias:** Authentication → Users → **Add user** mit der eigenen
   Adresse („Send invitation“ oder „Create new user“).
2. **Claude** (nach Freigabe): dieses Konto zum Super-Admin machen
   (`benutzer.systemadmin`). Weitere Super-Admins gehen danach über die Konsole.
   **Erledigt 13.10.2026:** Einladung angenommen, angemeldet; nach Freigabe
   `systemadmin = true` für das einzige Konto gesetzt (aktiv).
   **Verein angelegt 13.10.2026:** „Black & White Billardclub Verden“
   (B&W Verden, kein Testverein), Vereins-Administrator per angenommener
   Einladung, Zustimmung `NB1-AVV1` (aktuelle Fassung), Schutzwort gesetzt,
   Protokoll mit „verein_angelegt“ und „vertrag_zugestimmt“. Noch offen:
   Logo, Adresse und Kontakt, eigene Vorgaben (bis dahin gelten die Standardwerte).
3. **Matthias** auf `app.cuedesk.de`: anmelden → Konsole → Verein **B&W**
   anlegen → sich selbst als Vereins-Administrator einladen → Auftragsverarbeitung
   zustimmen → System einstellen (Logo, Vorgaben, Saisonbeginn, Schutzwort).
4. Spieler: über **System → Daten einlesen** (bis 13.10.2026 eigener
   Menüpunkt „Altdaten übernehmen“, jetzt nur für Vereins-Administratoren) aus
   Turnier light oder von Hand. Seit 13.10.2026 nimmt das Einlesen auch einen **CueDesk-Export**
   (System → Daten exportieren, z. B. aus der Test-DB) und übernimmt daraus nur
   Stammdaten: Spieler mit Eintritt, Austritt, Pass-/DBU-Nummer, Notiz und
   Rating-Startwert, Mannschaften mit Kader, Tische. Turniere, Partien, Rating,
   Konten und Geräte bleiben draußen; Gäste sind zunächst auf „nicht
   übernehmen“ gestellt. Die Freigabe „Name öffentlich“ wird je Spieler neu
   erfasst (Nachweis).
   **Erledigt 13.10.2026** aus einem Export der Testfassung: 28 Mitglieder
   (alle mit vertraulichen Angaben, keine doppelten Namen), 1 Mannschaft mit
   6 Spielern im Kader, Tische 1 bis 4; keine Turniere, Partien oder
   Einwilligungen. Offen: Einwilligungen „Name öffentlich“ mit Nachweis erfassen.
   Mannschaften und Kader, Tische anlegen.
5. **Tablets neu koppeln** unter `app.cuedesk.de/scoreboards/`, TV-Gerät neu
   einrichten.
6. Das eine echte Turnier aus der Testzeit von Hand nachtragen.

## Schritt 10 · Abschluss

- Probelauf: ein kleines Turnier mit zwei Tablets, Ergebnis bestätigen,
  Rating „Jetzt neu berechnen“, öffentlicher Link, PDF.
- Nächtlicher Lauf am nächsten Morgen in der Konsole prüfen (Rating-Stand,
  keine Fehler).
- In `Vor-dem-Livegang.md` die Punkte „Produktions-Projekt“, „Passwort-Mindestlänge“
  und „Eigener E-Mail-Absender“ nachziehen.

## Danach: Ablauf bei jeder Änderung

1. Änderung wie bisher in die Testfassung (Push), dort prüfen.
2. Neue Migrationen: erst Test-DB (Probelauf, „einspielen“). Danach laufen die
   Datenbank-Tests (`test/sql/`, Workflow „Datenbank-Tests“) automatisch mit;
   sie müssen grün sein, bevor „Produktion“ läuft. Neue Funktionen, die Daten
   löschen oder umschreiben, bekommen dort eine eigene Testdatei.
3. Workflow **Produktion** (Actions → Run workflow, seit 13.10.2026; ersetzt
   „Produktion veröffentlichen“):
   - Modus **probelauf** (Vorgabe): zeigt in der Zusammenfassung die
     ausstehenden Migrationen und baut die App zur Probe; schreibt nichts.
   - Modus **veroeffentlichen**: spielt zuerst ausstehende Migrationen ein
     (`supabase db push` mit `SUPABASE_DB_URL_PRODUKTION`), dann wird die App
     nach `cuedesk-app` gelegt. Scheitert eine Migration, bleibt die alte App
     online. So stimmt die Reihenfolge Datenbank → App immer.
   Ein lokales CLI mit Token ist dafür nicht mehr nötig.
4. Geänderte Serverfunktionen in beiden Projekten bereitstellen (weiterhin
   per CLI).

**Vor weiteren Vereinen:** Abschnitt 2 in Vor-dem-Livegang.md (Recht und
Datenschutz) muss erledigt sein. Für B&W als Pilotverein des Betreibers reicht
der jetzige Stand.
