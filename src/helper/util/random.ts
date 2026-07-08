/**
 * Generates a random string of the given length, optionally including special characters.
 * E.g., randomString(10, '@# ') → "aB @cD#efG"
 */
export function randomString(length: number, includeSpecialChars: string = ''): string {
  let chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  if (includeSpecialChars.length > 0) chars += includeSpecialChars;

  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result.trim();
}

/**
 * Generates a random integer with exactly the given number of digits.
 * E.g., randomInt(4) → a number between 1000 and 9999.
 */
export function randomInt(digits: number): number {
  if (digits <= 0) throw new Error('digits must be greater than 0');
  const min = Math.pow(10, digits - 1);
  const max = Math.pow(10, digits) - 1;
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Generates a random integer between min and max (inclusive).
 * E.g., randomIntBetween(100, 500) → 342
 */
export function randomIntBetween(min: number = 0, max: number = 999999): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Generates a random float with the specified number of digits before and after the decimal.
 * E.g., randomFloat(3, 2) → a number like 123.45
 */
export function randomFloat(integerDigits: number, decimalDigits: number): number {
  if (integerDigits <= 0 || decimalDigits <= 0) throw new Error('Both digit lengths must be greater than 0');
  const intPart = randomInt(integerDigits);
  const decPart = randomInt(decimalDigits);
  return parseFloat(`${intPart}.${decPart}`);
}
