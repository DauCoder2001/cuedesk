// Emoji-Auswahl im Chat (Seite "Zuschauen"): [Zeichen, Name]. Gespeichert wird
// das Zeichen im Text, wie bei der Eingabe ueber die eigene Tastatur.
export const CHAT_EMOJIS: [string, string][] = [
  ['🎱', 'Billardkugel'],
  ['🏆', 'Pokal'],
  ['🥇', 'Gold'],
  ['🥈', 'Silber'],
  ['🥉', 'Bronze'],
  ['🎯', 'Volltreffer'],
  ['🔥', 'Läuft heiß'],
  ['💪', 'Stark'],
  ['👏', 'Applaus'],
  ['👍', 'Daumen hoch'],
  ['👎', 'Daumen runter'],
  ['🍀', 'Viel Glück'],
  ['🤞', 'Daumen drücken'],
  ['😂', 'Lachen'],
  ['😱', 'Schreck'],
  ['🍻', 'Prost']
];

// Setzt das Zeichen anstelle der Markierung ein; marke ist die Stelle dahinter.
// null, wenn es nicht mehr passt. Gezaehlt wie maxLength am Textfeld.
export function emojiEinsetzen(
  text: string,
  [von, bis]: [number, number],
  zeichen: string,
  hoechstens: number
): { text: string; marke: number } | null {
  const neu = text.slice(0, von) + zeichen + text.slice(bis);
  return neu.length > hoechstens ? null : { text: neu, marke: Math.min(von, text.length) + zeichen.length };
}
