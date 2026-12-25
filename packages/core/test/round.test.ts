/** Rounding to decimal places and to multiples (`packages/core/src/round.ts`). */
import { describe, expect, it } from "vite-plus/test";
import { roundToDecimals, roundToMultiple } from "../src/round.ts";

describe("roundToDecimals", () => {
  it.each`
    value      | decimalCount | rounded
    ${3.14}    | ${1}         | ${3.1}
    ${3.15001} | ${1}         | ${3.2}
    ${-7.26}   | ${1}         | ${-7.3}
    ${0.98765} | ${3}         | ${0.988}
    ${12.6}    | ${0}         | ${13}
  `("rounds $value to $decimalCount decimals: $rounded", ({ value, decimalCount, rounded }) => {
    expect(roundToDecimals(value, decimalCount)).toBe(rounded);
  });
});

describe("roundToMultiple", () => {
  it.each`
    value    | step    | rounded
    ${1234}  | ${100}  | ${1200}
    ${1250}  | ${100}  | ${1300}
    ${719}   | ${2}    | ${720}
    ${-1600} | ${1000} | ${-2000}
  `("rounds $value to a multiple of $step: $rounded", ({ value, step, rounded }) => {
    expect(roundToMultiple(value, step)).toBe(rounded);
  });
});
