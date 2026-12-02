/** Typen für `scripts/lint/feldspur.mjs`, soweit der Test (`feldspur.test.ts`) sie braucht. */
export function moduleOf(path: string): { kind: string; name: string } | null;
export function boundaryProblem(file: string, source: string): string | null;
declare const plugin: { meta: { name: string }; rules: Record<string, unknown> };
export default plugin;
