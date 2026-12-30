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

// Mit dem ✕ ausgeblendet, gilt nur fuer dieses Geraet
const WEG = 'cuedesk-app-knopf-aus';
const ausgeblendet = () => {
  try {
    return localStorage.getItem(WEG) === '1';
  } catch {
    return false;
  }
};

// Chrome und Edge melden, wenn die Seite installierbar ist. Andere Browser
// (Safari, Firefox) melden nichts, dort bleibt die Zeile verborgen.
export function installierenAnbieten(zeile: HTMLElement, knopf: HTMLElement, weg: HTMLElement): void {
  if (!hier() || alsApp()) return;
  let angebot: Angebot | null = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    angebot = e as Angebot;
    zeile.hidden = ausgeblendet();
  });
  window.addEventListener('appinstalled', () => { zeile.hidden = true; });
  weg.addEventListener('click', () => {
    zeile.hidden = true;
    try {
      localStorage.setItem(WEG, '1');
    } catch {
      // Speicher gesperrt: nur bis zum naechsten Oeffnen
    }
  });
  knopf.addEventListener('click', () => {
    // Ein Angebot gilt nur einmal; Chrome meldet sich sonst von selbst neu
    zeile.hidden = true;
    void angebot?.prompt().catch(() => {});
    angebot = null;
  });
}
