/** Types for `scripts/lint/feldspur.mjs`, as far as the test (`feldspur.test.ts`) needs them. */
export function moduleOf(path: string): { kind: string; name: string } | null;
export function classesOf(css: string): Set<string>;
export function boundaryProblem(file: string, source: string): string | null;
declare const plugin: { meta: { name: string }; rules: Record<string, unknown> };
export default plugin;
