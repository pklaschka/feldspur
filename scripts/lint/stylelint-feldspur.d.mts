/** Types for `scripts/lint/stylelint-feldspur.mjs`, as far as its test and `stylelint.config.mjs` need them. */
import type { Plugin } from "stylelint";
export function mainClassOf(file: string): string;
export function layerOf(file: string): string;
declare const plugins: Plugin[];
export default plugins;
