/**
 * Setup for every test file (`vite.config.ts`, `test.setupFiles`): a test fails if something writes to
 * `console.error` or `console.warn` that the test did not expect. React reports a crash caught by an error boundary,
 * an update outside `act` or an unknown tag only there, so without this a broken room behind a working dialog stays
 * green (#378).
 *
 * A test that expects such a line takes it with `vi.spyOn(console, "error").mockImplementation(…)` and checks it;
 * the spy sits on top of the guard, so the line never reaches it.
 */
import { afterEach, beforeEach } from "vite-plus/test";

const original = { error: console.error, warn: console.warn };
let unexpected: string[] = [];

beforeEach(() => {
  unexpected = [];
  console.error = guard("error");
  console.warn = guard("warn");
});

afterEach(() => {
  console.error = original.error;
  console.warn = original.warn;
  if (!unexpected.length) return;
  const lines = unexpected.map((line) => line.split("\n")[0]).join("\n  ");
  throw new Error(`Unexpected output on the console (see AGENTS.md, “vp run test bleibt still”):\n  ${lines}`);
});

/** Passes the line on as before and remembers it for the check after the test. */
function guard(level: keyof typeof original) {
  return (...args: unknown[]) => {
    unexpected.push(`console.${level}: ${args.map(String).join(" ")}`);
    original[level](...args);
  };
}
