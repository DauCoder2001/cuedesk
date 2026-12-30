// Zeigt die Offline-Fassung die Trainingsspiele an? Das entscheidet, wer das
// Tablet benutzt: Knopf in der Hilfe von 8/9/10-Ball und 14.1. Gemerkt wird es
// nur im Browser dieses Geraets, am Anfang ist es aus.

export const NUR_OFFLINE = import.meta.env.VITE_NUR_OFFLINE === '1';

// Eigener Name: Unter "cuedesk-offline-training" kann noch der Stand des
// frueheren Schalters aus der Konsole liegen, der zaehlt nicht mehr.
export const TRAINING_MERKER = 'cuedesk-training-einblenden';

export function trainingEingeblendet(): boolean {
  try {
    return localStorage.getItem(TRAINING_MERKER) === '1';
  } catch {
    return false;
  }
}

export function trainingEinblenden(an: boolean): void {
  try {
    localStorage.setItem(TRAINING_MERKER, an ? '1' : '0');
  } catch {
    // Speicher gesperrt: bleibt aus
  }
}

// Knopf und Hilfetext in der Hilfe eines Boards. Beides ist im HTML verborgen
// und erscheint nur in der Offline-Fassung; angebunden entscheidet der Verein.
export function trainingKnopfEinrichten(): void {
  if (!NUR_OFFLINE) return;
  const knopf = document.getElementById('trainingKnopf');
  if (!knopf) return;
  const beschriften = () => {
    knopf.textContent = trainingEingeblendet() ? 'Training ausblenden' : 'Training einblenden';
  };
  knopf.addEventListener('click', () => {
    trainingEinblenden(!trainingEingeblendet());
    beschriften();
  });
  beschriften();
  knopf.hidden = false;
  document.querySelectorAll<HTMLElement>('[data-nur-offline]').forEach((e) => { e.hidden = false; });
}
