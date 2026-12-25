# Billard-Scoreboards (Standalone)

Offline-Scoreboards für Pool (8/9/10-Ball) und 14.1 endlos — je Board eine
einzige HTML-Datei, kein eigener Server, keine Installation. Der Spielstand wird lokal
im Browser (localStorage) gespeichert, beim 8/9/10-Ball-Scoreboard dazu das
Protokoll der letzten 10 beendeten Spiele je Tisch.

## Nutzung
`index.html` öffnen (bzw. die GitHub-Pages-Adresse aufrufen; scoreboards.cuedesk.de leitet
dorthin weiter) und ein Scoreboard wählen:

- **8/9/10-Ball** → `index_pool.html`
- **14.1 endlos** → `index141.html`
- **Training** → `index_training.html` (Bowlliard, Equal Offense, Progressive X-Ball, One Pocket, Rotation; ohne CueDesk nur als Gast, gespeichert wird nichts). Der Knopf erscheint nur, wenn der Betreiber das Training eingeschaltet hat; das fragen Startseite und Training beim Öffnen ab, ohne Internet gilt der letzte bekannte Stand.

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
| `LICENSE`         | MIT-Lizenz |

## Lizenz
MIT — siehe [`LICENSE`](LICENSE). © 2026 Matthias Haas.
