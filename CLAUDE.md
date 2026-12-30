# CLAUDE.md — CueDesk

Diese Datei wird bei jedem Start gelesen. Sie gilt fuer jede Aenderung in
diesem Projekt. Das Konzept steht in `docs/Konzept.md`.

## Sprache

- Antworten auf Deutsch.
- **Sichtbare Texte mit Umlauten** ("Kürzel", "auswählen", "für"). Nur
  Bezeichner, Dateinamen und Code-Kommentare bleiben ohne Umlaute
  (`kuerzel`, `geaendert_am`, `Anmeldung.tsx`).
- Nicht verwenden: Emojis, Fuellsaetze, Hinweise auf `git push`.

## Was dieses Projekt ist

Eine Web-Anwendung fuer den Spielbetrieb eines Billardvereins: Mitglieder,
Turniere, Einzelspiele, Live-Anzeige, Serienwertung, Vereins-Rating und
Statistik. Sie loest die Einzeldateien aus "Turnier light" und das
Firebase-Projekt "Pool-TS" ab. Mandantenfaehig, ein Verein je `verein_id`.

## Techstack — verbindlich

- TypeScript, React, Vite. Kein weiteres UI-Framework, keine CSS-Bibliothek.
- Supabase: PostgreSQL, Auth, Realtime, Edge Functions.
- Veroeffentlichung als statische Seite (zunaechst GitHub Pages).

## Scoreboards (Ordner `scoreboards/`)

- Die Scoreboards stammen aus Pool-TS und sind **erprobter Code in HTML und
  JavaScript**. Sie werden nicht nach React umgebaut. CueDesk ist die
  **einzige Stelle**, an der sie geaendert werden; die Offline-Fassung im
  Repository `DauCoder2001/scoreboards` wird daraus erzeugt.
- Das Regelwerk (Kugeln, Fouls, Drei-Foul-Regel, Spielende) steckt allein im
  Scoreboard. Keine zweite Umsetzung davon anlegen.
- Datenbankzugriffe laufen nur ueber `scoreboards/js/anbindung.ts`. Sie bietet
  dieselben Funktionen wie frueher Firebase (`ref`, `set`, `onValue`, ...) und
  entscheidet selbst: gekoppeltes Tablet = angebunden, sonst offline.
  Mit `VITE_NUR_OFFLINE=1` gebaut ist sie immer offline und fragt keine
  Datenbank. Ob dort Training erscheint, merkt sich das Tablet selbst
  (`scoreboards/js/offline-schalter.ts`).
- Aenderungen am Scoreboard-Code klein halten und begruenden; die Datei muss
  angebunden **und** offline funktionieren.
- Klassische Skripte als `type="module"` einbinden, sonst fehlen sie nach dem
  Bau.
- Die Offline-Fassung entsteht automatisch: `npm run offline`
  (`skripte/offline-bauen.mjs`, je Board eine HTML-Datei mit den alten Namen
  `index_pool.html`, `index141.html`, `index_training.html`) und der Workflow
  `scoreboards-offline.yml`, der sie ins Repository aus der Variable
  `SCOREBOARDS_ZIEL` legt. Neue Seiten, die offline gebraucht werden, dort in
  `SEITEN` eintragen. Nie von Hand ins Ziel-Repository kopieren.
- Die Offline-Fassung liegt parallel an zwei Adressen: `offline/` geht nach
  `daucoder2001.github.io/scoreboards`, `offline-domain/` nach
  `scoreboards.cuedesk.de` (Repository `scoreboards-weiterleitung`), dort als
  Web-App mit den Dateien aus `scoreboards/domain/`. Neue Schluessel im
  Browser-Speicher, die mit umziehen sollen, in `scoreboards/js/umzug.ts`
  eintragen. Im Repository `scoreboards` nie eine Datei CNAME anlegen.

## Hilfe

- Die Hilfetexte stehen als Markdown in `hilfe/*.md` (Kopf: titel, rollen,
  seiten, reihenfolge), Rechnung in `src/hilfe.ts`, Seite `src/seiten/Hilfe.tsx`.
- Wer eine Funktion oder Beschriftung aendert, zieht das passende Hilfethema
  mit. Knopfnamen in den Texten genau so schreiben wie in der Oberflaeche.

## Datenbank

- **Nur die Testdatenbank anfassen**: Projekt `ejcskkawxbbvltvoxdnw`
  (Organisation DauCoder, Region Frankfurt). Eine Produktionsdatenbank gibt es
  noch nicht; sie wird nur nach ausdruecklicher Freigabe angelegt oder
  geaendert.
- Jede Schemaaenderung zuerst als Entwurf zeigen, dann als Migration unter
  `supabase/migrations/` ablegen **und** einspielen. Datei und Datenbank
  duerfen nicht auseinanderlaufen.
- Nach jeder Schemaaenderung die Sicherheitshinweise von Supabase abrufen
  (`get_advisors`, Typ `security`) und Abweichungen begruenden.
- Zugriffsrechte: Row Level Security auf jeder Tabelle, dazu die
  Tabellenrechte fuer `anon` und `authenticated`. Beides gehoert zusammen,
  ohne Grant laeuft nichts.
- Typen in `src/datenbank.types.ts` von Hand mitziehen.

## Arbeitsablauf — strikt einhalten

1. Vor jeder Aenderung an der Oberflaeche ein Mockup oder ein Vorher/Nachher
   zeigen.
2. Entwurfsentscheidungen als Optionen vorlegen und auf ausdrueckliche Wahl
   warten. Im Zweifel nachfragen statt annehmen.
3. Nach der Aenderung: `npm run pruefen` (TypeScript) und, wo vorhanden,
   `npm test`.
4. Aenderungen an der Oberflaeche im Browser pruefen, nicht nur behaupten.
5. Nach echten Dateiaenderungen die Befehle fuer Commit und Push fertig zum
   Kopieren liefern, ohne Rueckfrage — **einen Befehl je Block**, weil
   Windows PowerShell 5.1 kein `&&` kennt. Commit und `git push` macht
   Matthias selbst.
6. Nur zeigen, was sich geaendert hat.

## Grenzen

- Einzelspiele zaehlen nie fuer das Vereins-Rating, auch nicht mit Schalter.
- Partien mit Gastbeteiligung zaehlen nicht fuer das Rating.
- Vertrauliche Personendaten gehoeren in `personen_intern`, nie in
  `personen`.
- Kein Feld fuer Adresse, Geburtsdatum oder Bankdaten.
- `name_oeffentlich` entscheidet, ob ein Name oeffentlich erscheinen darf.

## Umgebung

- `.env.local` enthaelt Adresse und oeffentlichen Schluessel der
  Testdatenbank und gehoert nicht ins Repository (`.env.beispiel` zeigt den
  Aufbau).
- Entwicklungsserver: `npm run dev` auf Port 5173. Im Claude-Desktop laeuft
  er ueber die Konfiguration `cuedesk` in `Documents/Claude/.claude/launch.json`.

## Regelwerke

Regelfragen (14.1, 8/9/10-Ball, Liga) zuerst in `docs/Regeln/` nachlesen (PDFs, Textfassung in `docs/Regeln/text/`) und mit Abschnitt zitieren: DBU-Spielregeln Pool, Spielregularien, BLVN-Sport- und Turnierordnung, Ausschreibungen 2026-27, WPA Rules/Regulations 2026-10-21. `docs/Regeln/` liegt nur lokal und steht in `.gitignore`: Auch `cuedesk` ist öffentlich, und die Regelwerke sind fremde Werke, die Ausschreibungen enthalten Kontaktdaten. Nie einchecken, auch nicht in cuedesk-app oder scoreboards.
