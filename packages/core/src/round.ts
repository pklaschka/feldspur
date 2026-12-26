/**
 * Rounding to decimal places and to multiples, so that callers say what they round to instead of dividing and
 * multiplying by the same number. Pure functions without Node, for the UI too.
 */

/**
 * @param decimalCount How many places after the decimal point stay, for example 1 for 3.14 → 3.1.
 */
export function roundToDecimals(value: number, decimalCount: number): number {
  const factor = 10 ** decimalCount;
  return Math.round(value * factor) / factor;
}

/** The multiple of `step` nearest to `value`, for example 1,234 → 1,200 with a step of 100. */
export function roundToMultiple(value: number, step: number): number {
  return Math.round(value / step) * step;
}
