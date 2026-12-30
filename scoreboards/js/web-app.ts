// Web-App auf scoreboards.cuedesk.de: Boards auf dem Geraet ablegen (sw.js),
// damit sie auch ohne Internet starten, und die Installation anbieten.
// Die alte Adresse und das ZIP bekommen das bewusst nicht.

import { NUR_OFFLINE } from './offline-schalter';
import { alsApp, NEUER_RECHNER } from './umzug';

const hier = () => NUR_OFFLINE && window.location.hostname === NEUER_RECHNER;

export function boardsAblegen(): void {
  if (!hier() || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .catch((e) => console.warn('Boards nicht abgelegt:', e));
}

type Angebot = Event & { prompt: () => Promise<{ outcome: string }> };

// Chrome meldet, wenn die Seite installierbar ist. Andere Browser (Safari)
// melden nichts, dort bleibt der Knopf verborgen.
export function installierenAnbieten(knopf: HTMLElement): void {
  if (!hier() || alsApp()) return;
  let angebot: Angebot | null = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    angebot = e as Angebot;
    knopf.hidden = false;
  });
  window.addEventListener('appinstalled', () => { knopf.hidden = true; });
  knopf.addEventListener('click', () => {
    // Ein Angebot gilt nur einmal; Chrome meldet sich sonst von selbst neu
    knopf.hidden = true;
    void angebot?.prompt().catch(() => {});
    angebot = null;
  });
}
