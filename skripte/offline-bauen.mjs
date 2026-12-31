// Offline-Fassung der Scoreboards bauen (npm run offline).
//
// Je Board entsteht eine einzige HTML-Datei mit allem eingebettet, wie
// frueher bei Pool-TS (Git_Standalone). So laufen die Boards auf GitHub Pages
// und auch direkt als Datei vom Tablet, ohne Server. Gebaut wird mit
// VITE_NUR_OFFLINE=1: anbindung.ts bleibt immer offline, der Zugang zur
// Datenbank ist nicht enthalten. Die Namen bleiben die alten (index_pool.html,
// index141.html), damit Lesezeichen auf den Tablets weiter stimmen.
//
// Zwei Ergebnisse, die der Workflow scoreboards-offline.yml verteilt:
//   offline/         daucoder2001.github.io/scoreboards (Repository aus der
//                    Variable SCOREBOARDS_ZIEL), daraus auch das ZIP der Homepage
//   offline-domain/  scoreboards.cuedesk.de: dieselben Boards als Web-App, dazu
//                    die Dateien aus scoreboards/domain/ (Symbole, sw.js, ...)
// Neue Seiten, die offline gebraucht werden, hier in SEITEN eintragen, Boards
// dazu in SEITEN von scoreboards/js/umzug.ts.

import { build } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const quelle = join(wurzel, 'scoreboards');
const ziel = join(wurzel, 'offline');
const zielDomain = join(wurzel, 'offline-domain');
const zwischen = join(wurzel, 'offline-bau');

// Quelle in scoreboards/ -> Name in der Offline-Fassung
const SEITEN = [
  ['index.html', 'index.html'],
  ['Pool_Scoreboard.html', 'index_pool.html'],
  ['14.1_Scoreboard.html', 'index141.html'],
  ['14.1_Log.html', '14.1_Log.html'],
  ['Training.html', 'index_training.html'],
  ['uebergabe.html', 'uebergabe.html']
];
// Holt Spielstaende von der alten Adresse, auf der neuen hat sie nichts zu tun
const NUR_ALTE_ADRESSE = ['uebergabe.html'];

// Weitere Dateien: [Quelle relativ zur Wurzel, Name im Ziel]
const BEIGABEN = [
  ['scoreboards/manifest.json', 'manifest.json'],
  ['scoreboards/offline-repo/README.md', 'README.md'],
  ['scoreboards/offline-repo/LICENSE', 'LICENSE'],
  ['scoreboards/offline-repo/.nojekyll', '.nojekyll']
];

await rm(ziel, { recursive: true, force: true });
await rm(zielDomain, { recursive: true, force: true });
await rm(zwischen, { recursive: true, force: true });
await mkdir(ziel, { recursive: true });

for (const [datei] of SEITEN) {
  await build({
    configFile: false, // nicht vite.config.ts: kein React, keine .env mit Datenbankadresse
    root: quelle,
    envDir: zwischen, // leer - es wird keine .env gelesen
    base: './',
    logLevel: 'warn',
    define: {
      'import.meta.env.VITE_NUR_OFFLINE': JSON.stringify('1')
    },
    plugins: [viteSingleFile()],
    build: {
      outDir: join(zwischen, datei),
      emptyOutDir: true,
      assetsInlineLimit: 1_000_000,
      rollupOptions: { input: join(quelle, datei) }
    }
  });
}

// Umbenennen und Verweise zwischen den Seiten auf die neuen Namen ziehen
const umbenennen = (text) =>
  SEITEN.reduce((t, [alt, neu]) => (alt === neu ? t : t.split(alt).join(neu)), text);
// Was das Plugin nicht einbettet (etwa das Favicon im <link>), wird hier als
// data:-Adresse eingesetzt
const TYPEN = { '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webp': 'image/webp' };
for (const [datei, neu] of SEITEN) {
  const ordner = join(zwischen, datei);
  let text = await readFile(join(ordner, datei), 'utf8');
  for (const name of await readdir(ordner)) {
    // Das Manifest liegt unter seinem festen Namen daneben (BEIGABEN)
    if (/^manifest-.*\.json$/.test(name)) text = text.split(`./${name}`).join('manifest.json');
    const typ = TYPEN[name.slice(name.lastIndexOf('.'))];
    if (!typ || !text.includes(`./${name}`)) continue;
    const inhalt = await readFile(join(ordner, name));
    text = text.split(`./${name}`).join(`data:${typ};base64,${inhalt.toString('base64')}`);
  }
  // Wie bei Pool-TS: jede Seite nennt das Manifest, damit ein Board als
  // Startbildschirm-App im Vollbild laeuft
  if (!text.includes('rel="manifest"')) text = text.replace(/<head>/i, '<head>\n<link rel="manifest" href="manifest.json">');
  await writeFile(join(ziel, neu), umbenennen(text));
}
for (const [von, nach] of BEIGABEN) await copyFile(join(wurzel, von), join(ziel, nach));
await rm(zwischen, { recursive: true, force: true });

// scoreboards.cuedesk.de: dieselben Dateien als Web-App
await mkdir(zielDomain);
for (const name of await readdir(ziel)) {
  if (NUR_ALTE_ADRESSE.includes(name)) continue;
  if (!name.endsWith('.html')) { await copyFile(join(ziel, name), join(zielDomain, name)); continue; }
  const text = await readFile(join(ziel, name), 'utf8');
  // Symbol fuer den Home-Bildschirm des iPads; Android nimmt das Manifest
  await writeFile(join(zielDomain, name), text.replace(/<head>/i, '<head>\n<link rel="apple-touch-icon" href="icon-180.png">'));
}
for (const name of await readdir(join(quelle, 'domain'))) await copyFile(join(quelle, 'domain', name), join(zielDomain, name));
// Was das Geraet fuer den Start ohne Internet ablegt. STAND haengt am Inhalt:
// Nur bei einer Aenderung entsteht ein neues sw.js.
const abzulegen = (await readdir(zielDomain)).filter((n) => /\.(html|json|png)$/.test(n) && n !== '404.html').sort();
const summe = createHash('sha256');
for (const name of abzulegen) summe.update(name).update(await readFile(join(zielDomain, name)));
const sw = await readFile(join(zielDomain, 'sw.js'), 'utf8');
await writeFile(join(zielDomain, 'sw.js'), sw
  .replace("'__STAND__'", `'scoreboards-${summe.digest('hex').slice(0, 12)}'`)
  .replace("'__DATEIEN__'", JSON.stringify(abzulegen)));

// Die alte Adresse soll nicht mehr ueber Suchmaschinen gefunden werden, nur
// scoreboards.cuedesk.de. Erst hier, damit es dort nicht mit ankommt.
for (const name of await readdir(ziel)) {
  if (!name.endsWith('.html')) continue;
  const text = await readFile(join(ziel, name), 'utf8');
  if (text.includes('name="robots"')) continue;
  await writeFile(join(ziel, name), text.replace(/<head>/i, '<head>\n<meta name="robots" content="noindex, nofollow">'));
}

// Pruefung: keine Datenbank, keine nachgeladenen Dateien
const fehler = [];
for (const ordner of [ziel, zielDomain]) {
  const da = await readdir(ordner);
  for (const name of da) {
    if (!/\.(html|js)$/.test(name)) continue;
    const text = await readFile(join(ordner, name), 'utf8');
    const wo = `${ordner === ziel ? 'offline' : 'offline-domain'}/${name}`;
    if (name.endsWith('.html') && ordner === ziel && !text.includes('content="noindex')) fehler.push(`${wo}: noindex fehlt`);
    if (ordner === zielDomain && name !== '404.html' && text.includes('content="noindex')) fehler.push(`${wo}: noindex gehört nur an die alte Adresse`);
    if (text.includes('supabase.co')) fehler.push(`${wo}: enthält eine Datenbankadresse`);
    if (/__STAND__|__DATEIEN__/.test(text)) fehler.push(`${wo}: Platzhalter nicht ersetzt`);
    if (/(src|href)="[^"]*assets\//.test(text)) fehler.push(`${wo}: lädt Dateien aus assets/ nach`);
    if (/<script[^>]+src="(?!https?:)/.test(text)) fehler.push(`${wo}: bindet ein Skript als Datei ein`);
    // Nur Verweise auf Dateien, die auch mitkommen
    for (const [, pfad] of text.matchAll(/(?:src|href)="\.?\/?([^"#?:]+\.[a-z0-9]+)"/g)) {
      if (!da.includes(pfad)) fehler.push(`${wo}: verweist auf die fehlende Datei ${pfad}`);
    }
  }
}
if (fehler.length) {
  console.error(`Offline-Fassung fehlerhaft:\n${fehler.join('\n')}`);
  process.exit(1);
}
console.log(`offline/: ${(await readdir(ziel)).join(', ')}`);
console.log(`offline-domain/: ${(await readdir(zielDomain)).join(', ')}`);
