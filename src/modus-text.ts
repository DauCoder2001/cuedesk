// Namen und Erklaerungen der Turniermodi. Sie stehen nur hier; Formular,
// Turnierliste, Seite System und Archiv nehmen sie von dieser Stelle.

import type { TurnierModus } from './datenbank.types';
import { DKO_MAX, DKO_MIN } from './doppelko';
import { KO_MAX, KO_MIN } from './ko';
import { EINZEL_MAX, EINZEL_MIN, ZWEI_MAX, ZWEI_MIN } from './modus-wahl';

export type ModusWahl = TurnierModus | 'offen';

export const MODUS_TEXT: Record<TurnierModus, string> = {
  einzelgruppe: 'Eine Gruppe',
  'zwei-gruppen': 'Zwei Gruppen',
  'gruppen-ko': 'Gruppen mit KO-Runde',
  'doppel-ko': 'Doppel-KO',
  einzelspiel: 'Einzelspiel',
  liga: 'Liga-Spieltag',
  sonstiges: 'Sonstiges',
  teamvergleich: 'Teamvergleich'
};

// Modus, der erst am Turniertag nach der Teilnehmerzahl festgelegt wird
export const MODUS_OFFEN_TEXT = 'Am Turniertag festlegen';

export const modusName = (m: ModusWahl): string => (m === 'offen' ? MODUS_OFFEN_TEXT : MODUS_TEXT[m]);

export const MODUS_ERKLAERUNG: Partial<Record<ModusWahl, string>> = {
  einzelgruppe: `Jeder gegen jeden. ${EINZEL_MIN} bis ${EINZEL_MAX} Teilnehmer.`,
  'zwei-gruppen': `Jeder gegen jeden in der Gruppe, danach Platzierungsduelle: A1 gegen B1, A2 gegen B2 und so weiter. ${ZWEI_MIN} bis ${ZWEI_MAX} Teilnehmer.`,
  'gruppen-ko': `2 oder 4 Gruppen, danach KO. Bei 2 Gruppen kommen je 2, 4 oder 8 weiter, bei 4 Gruppen je 1, 2 oder 4. ${KO_MIN} bis ${KO_MAX} Teilnehmer.`,
  'doppel-ko': `Ausgeschieden ist man erst nach zwei Niederlagen. Die letzten 4 (ab 24 Teilnehmern die letzten 8) spielen im einfachen KO. ${DKO_MIN} bis ${DKO_MAX} Teilnehmer.`,
  offen: 'CueDesk schlägt vor der Auslosung nach der Teilnehmerzahl einen Modus vor.',
  liga: 'Zwei Begegnungen gegen dieselbe Mannschaft, die zweite mit getauschtem Heimrecht.',
  teamvergleich: 'Team gegen Team im Mosconi-Format.'
};

// Tooltip am Feld Modus: die angebotenen Modi mit Erklaerung, je eine Zeile
export function modusTooltip(modi: ModusWahl[]): string {
  return modi
    .filter((m) => MODUS_ERKLAERUNG[m])
    .map((m) => `${modusName(m)}: ${MODUS_ERKLAERUNG[m]}`)
    .join('\n');
}
