import { randomInt } from 'node:crypto';

/** No 0/O, 1/l/I: the password is read from a screen or paper and typed by hand. */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
const DIGITS = '23456789';
const SYMBOLS = '-_.@#';
const ALL = LETTERS + DIGITS;

export const GENERATED_PASSWORD_LENGTH = 14;

const pick = (set: string): string => set[randomInt(set.length)]!;

/** Fisher–Yates with a crypto source. */
function shuffle(chars: string[]): string[] {
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars;
}

/**
 * A random password: at least two letters, two digits and one symbol, rest from letters and
 * digits. Uses `crypto.randomInt`, never `Math.random`.
 */
export function generatePassword(length: number = GENERATED_PASSWORD_LENGTH): string {
  const size = Math.max(12, length);
  const chars = [pick(LETTERS), pick(LETTERS), pick(DIGITS), pick(DIGITS), pick(SYMBOLS)];
  while (chars.length < size) chars.push(pick(ALL));
  return shuffle(chars).join('');
}
