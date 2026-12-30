# Billard-Scoreboards (Standalone)

Offline-Scoreboards für Pool (8/9/10-Ball) und 14.1 endlos — je Board eine
einzige HTML-Datei, kein eigener Server, keine Installation. Der Spielstand wird lokal
im Browser (localStorage) gespeichert, beim 8/9/10-Ball-Scoreboard dazu das
Protokoll der letzten 10 beendeten Spiele je Tisch.

## Nutzung
`index.html` öffnen (oder https://scoreboards.cuedesk.de aufrufen, dort auch als installierbare
Web-App, die ohne Internet startet) und ein Scoreboard wählen:

- **8/9/10-Ball** → `index_pool.html`
- **14.1 endlos** → `index141.html`
- **Training** → `index_training.html` (Bowlliard, Equal Offense, Progressive X-Ball, One Pocket, Rotation; ohne CueDesk nur als Gast, gespeichert wird nichts). Der Knopf ist zunächst ausgeblendet; ein- und ausblenden lässt er sich in der Hilfe von 8/9/10-Ball und 14.1.

Über das Haus-Symbol oben links geht es zurück zur Startseite.

## Dateien
| Datei | Zweck |
|---|---|
| `index.html`      | Startseite (Spielart-Auswahl) |
| `index_pool.html` | 8/9/10-Ball-Scoreboard |
| `index141.html`   | 14.1-endlos-Scoreboard |
| `14.1_Log.html`   | Aufnahme-Protokoll zum 14.1-Scoreboard |
| `index_training.html` | Trainingsspiele (Bowlliard, Equal Offense, Progressive X-Ball, One Pocket, Rotation) |
| `manifest.json`   | Web-App-Manifest (Vollbild ohne Adressleiste auf dem Tablet) |
| `uebergabe.html` | übergibt Spielstände der GitHub-Pages-Adresse einmalig an scoreboards.cuedesk.de; anderswo ohne Wirkung |
| `LICENSE`         | MIT-Lizenz |

## Lizenz
MIT — siehe [`LICENSE`](LICENSE). © 2026 Matthias Haas.
