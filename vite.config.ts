import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Die Testfassung soll nicht ueber Suchmaschinen gefunden werden. Kein Schutz:
// Wer die Adresse kennt, kommt hinein. app.cuedesk.de bleibt ohne den Hinweis.
// live.html traegt ihn ueberall selbst.
const testfassungNichtFinden: Plugin = {
  name: 'testfassung-noindex',
  transformIndexHtml: (html) =>
    process.env.VITE_TESTFASSUNG !== '1' || html.includes('name="robots"')
      ? []
      : [{ tag: 'meta', attrs: { name: 'robots', content: 'noindex, nofollow' }, injectTo: 'head' }]
};

// Der Basispfad haengt davon ab, wo die Anwendung liegt:
// GitHub Pages unter /cuedesk/, eine eigene Domain unter /.
// Er wird beim Bauen ueber VITE_BASIS gesetzt, Vorgabe ist "/".
//
// Neben der Anwendung (index.html) werden die Scoreboards als eigene Seiten
// gebaut. Sie stammen aus Pool-TS und bleiben weitgehend unveraendert.
// Das Impressum ist ebenfalls eine eigene Seite: ohne Anmeldung und ohne
// Datenbank erreichbar. live.html ist der oeffentliche Live-Link eines
// Turniers (ohne Anmeldung, Daten nur ueber oeffentliche_ansicht).
export default defineConfig(() => ({
  base: process.env.VITE_BASIS ?? '/',
  plugins: [react(), testfassungNichtFinden],
  server: { port: 5173 },
  build: {
    // Die Scoreboards warten beim Start auf CueDesk (await auf oberster Ebene).
    target: 'es2022',
    rollupOptions: {
      input: {
        anwendung: resolve(__dirname, 'index.html'),
        impressum: resolve(__dirname, 'impressum.html'),
        kontakt: resolve(__dirname, 'kontakt.html'),
        datenschutz: resolve(__dirname, 'datenschutz.html'),
        nutzungsbedingungen: resolve(__dirname, 'nutzungsbedingungen.html'),
        auftragsverarbeitung: resolve(__dirname, 'auftragsverarbeitung.html'),
        live: resolve(__dirname, 'live.html'),
        scoreboards: resolve(__dirname, 'scoreboards/index.html'),
        vierzehnEins: resolve(__dirname, 'scoreboards/14.1_Scoreboard.html'),
        vierzehnEinsProtokoll: resolve(__dirname, 'scoreboards/14.1_Log.html'),
        pool: resolve(__dirname, 'scoreboards/Pool_Scoreboard.html'),
        training: resolve(__dirname, 'scoreboards/Training.html'),
        tv: resolve(__dirname, 'scoreboards/tv.html'),
        tvAuslosung: resolve(__dirname, 'scoreboards/tv-Auslosung.html'),
        tvErgebnis: resolve(__dirname, 'scoreboards/tv-Turnier-Ergebnis.html'),
        tvSpieltag: resolve(__dirname, 'scoreboards/tv-Spieltag.html'),
        tvNaechste: resolve(__dirname, 'scoreboards/tv-Naechste.html'),
        tvTeamstand: resolve(__dirname, 'scoreboards/tv-Teamstand.html'),
        tvGruppenstand: resolve(__dirname, 'scoreboards/tv-Gruppenstand.html'),
        tvEndplaetze: resolve(__dirname, 'scoreboards/tv-Endplaetze.html'),
        tvTurnierbaum: resolve(__dirname, 'scoreboards/tv-Turnierbaum.html')
      }
    }
  }
}));
