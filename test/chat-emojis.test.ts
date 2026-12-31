import { describe, expect, test } from 'vitest';
import { CHAT_EMOJIS, emojiEinsetzen } from '../src/chat-emojis';

describe('Emojis im Chat', () => {
  test('jedes Zeichen einmal und mit Namen', () => {
    expect(new Set(CHAT_EMOJIS.map(([z]) => z)).size).toBe(CHAT_EMOJIS.length);
    expect(CHAT_EMOJIS.every(([z, name]) => z && name)).toBe(true);
  });
  test('an der Schreibmarke, anstelle der Markierung und am Ende', () => {
    expect(emojiEinsetzen('ab', [1, 1], '🎱', 300)).toEqual({ text: 'a🎱b', marke: 3 });
    expect(emojiEinsetzen('abc', [0, 2], '🎱', 300)).toEqual({ text: '🎱c', marke: 2 });
    expect(emojiEinsetzen('', [0, 0], '🎱', 300)).toEqual({ text: '🎱', marke: 2 });
  });
  test('mehrere hintereinander', () => {
    const eins = emojiEinsetzen('Top', [3, 3], '🎱', 300)!;
    expect(emojiEinsetzen(eins.text, [eins.marke, eins.marke], '👏', 300)!.text).toBe('Top🎱👏');
  });
  test('zu lang: nichts einsetzen', () => {
    expect(emojiEinsetzen('x'.repeat(299), [299, 299], '🎱', 300)).toBeNull();
    expect(emojiEinsetzen('x'.repeat(298), [298, 298], '🎱', 300)!.text).toHaveLength(300);
  });
});
