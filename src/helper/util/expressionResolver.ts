import { randomString, randomInt, randomIntBetween, randomFloat } from './random';

type ExpressionFn = (...args: string[]) => string;

/**
 * Registry of supported expressions.
 *
 * Usage examples (in test data CSV/JSON or .feature step text):
 *   "Automation #RandStr(5)"            → "Automation xKqPm"
 *   "User #RandStr(8,@# )"             → "User aB@c #De"
 *   "INV-#RandInt(4)"                   → "INV-3847"
 *   "Select option #RandIntBtw(1,5)"        → "Select option 3"
 *   "Enter price #RandFloat(3,2)"       → "Enter price 123.45"
 */
const expressionRegistry: Map<string, ExpressionFn> = new Map([
  ['RandStr', (len, specialChars) => randomString(Number(len), specialChars ?? '')],
  ['RandInt', (digits) => String(randomInt(Number(digits)))],
  ['RandIntBtw', (min, max) => String(randomIntBetween(Number(min || 0), Number(max || 999999)))],
  ['RandFloat', (intDigits, decDigits) => String(randomFloat(Number(intDigits), Number(decDigits)))],
]);

const EXPRESSION_PATTERN = /#(\w+)\(([^)]*)\)/g;

/**
 * Resolves all `#FuncName(arg1, arg2, ...)` expressions in a string.
 * Unknown functions are left as-is.
 */
export function resolveExpressions(input: string): string {
  return input.replace(EXPRESSION_PATTERN, (match, funcName: string, argsStr: string) => {
    const fn = expressionRegistry.get(funcName);
    if (!fn) return match;

    const args = argsStr
      .split(',')
      .map((a) => a.trimStart())
      .filter((a) => a.length > 0);
    return fn(...args);
  });
}

/**
 * Resolves expressions in all string values of a test-data record (shallow).
 * Non-string values are left untouched.
 */
export function resolveExpressionsInData(data: Record<string, any>): Record<string, any> {
  for (const key of Object.keys(data)) {
    if (typeof data[key] === 'string') {
      data[key] = resolveExpressions(data[key]);
    }
  }
  return data;
}
