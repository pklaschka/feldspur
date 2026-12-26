/**
 * What `vp lint --fix` makes of a module with `feldspur/module-functions` and `feldspur/module-order`: each example is
 * the text of a file before and after. What the rules report is in `feldspur.test.ts`.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";

interface FixExample {
  /** What the example shows; the name of its test. */
  behavior: string;
  fileName: string;
  before: string;
  after: string;
}

const MODULE_FUNCTION_EXAMPLES: readonly FixExample[] = [
  {
    behavior: "an arrow function becomes a function with its export, types and comments",
    fileName: "arrows.ts",
    before: `/** Doc. */
export const getFirst = <T,>(values: readonly T[]): T | undefined => values[0];
const load = async (path: string) => {
  await import(path);
};
const createPoint = (x: number) => ({ x });
const getName = function (id: string) {
  return id;
};
`,
    after: `/** Doc. */
export function getFirst<T>(values: readonly T[]): T | undefined {
return values[0];
}
async function load(path: string) {
  await import(path);
}
function createPoint(x: number) {
return { x };
}
function getName(id: string) {
  return id;
}
`,
  },
  {
    behavior: "`=> void run()` only runs, and a comment on the value stays above it",
    fileName: "bodies.ts",
    before: `declare const listeners: Set<() => void>;
const listen = (listener: () => void) => void listeners.add(listener);
const count = () =>
  // Only (roughly) right.
  listeners.size;
`,
    after: `declare const listeners: Set<() => void>;
function listen(listener: () => void) {
listeners.add(listener);
}
function count() {
// Only (roughly) right.
return listeners.size;
}
`,
  },
  {
    behavior: "a constant with a type is left for a person, and with it the order of its module",
    fileName: "typed.ts",
    before: `const getSize: () => number = () => SIZE;
const SIZE = 1;
`,
    after: `const getSize: () => number = () => SIZE;
const SIZE = 1;
`,
  },
];

const MODULE_ORDER_EXAMPLES: readonly FixExample[] = [
  {
    behavior: "everything goes to its place, from imports to helpers",
    fileName: "places.tsx",
    before: `function helper() {}
class Store {}
function useHelper() {}
function Part() {
  return null;
}
export function getValue() {}
export class PublicStore {}
export function usePlaces() {}
export function OtherPart() {
  return null;
}
export function Places() {
  return null;
}
start();
let count = 0;
const SIZE = 1;
interface Internal {}
export interface Offered {}
export { helper };
import { start } from "./start.ts";
`,
    after: `export { helper };
import { start } from "./start.ts";

export interface Offered {}

interface Internal {}

const SIZE = 1;

let count = 0;

start();

export function Places() {
  return null;
}

export function OtherPart() {
  return null;
}

export function usePlaces() {}

export class PublicStore {}

function helper() {}
export function getValue() {}

function Part() {
  return null;
}

function useHelper() {}

class Store {}
`,
  },
  {
    behavior: "a type made from a constant stands directly below it, an interface with the types",
    fileName: "types-of-constants.ts",
    before: `export type Side = keyof typeof SIDES;
type SideOfLast = [Side, typeof LAST];
const SIDES = { left: 1, right: 2 };
const LAST = "right";
interface Chosen {
  sides: typeof SIDES;
}
`,
    after: `interface Chosen {
  sides: typeof SIDES;
}

const SIDES = { left: 1, right: 2 };

export type Side = keyof typeof SIDES;

const LAST = "right";

type SideOfLast = [Side, typeof LAST];
`,
  },
  {
    behavior: "the export with the file's name comes first, also when only its verb is missing there",
    fileName: "session-export.ts",
    before: `export function getSettings() {}
export function runSessionExport() {}
`,
    after: `export function runSessionExport() {}

export function getSettings() {}
`,
  },
  {
    behavior: "without a namesake the export that builds on all others comes first",
    fileName: "shapes.ts",
    before: `export function getWidth() {}
export function getArea() {
  return getWidth();
}
`,
    after: `export function getArea() {
  return getWidth();
}

export function getWidth() {}
`,
  },
  {
    behavior: "a helper stands below the first one that uses it; those that use each other keep their order",
    fileName: "helpers.ts",
    before: `function trim() {}
function getLabel() {
  trim();
}
function getTitle() {
  trim();
}
function countDown() {
  countOn();
}
function countOn() {
  countDown();
}
`,
    after: `function getLabel() {
  trim();
}

function trim() {}

function getTitle() {
  trim();
}
function countDown() {
  countOn();
}
function countOn() {
  countDown();
}
`,
  },
  {
    behavior: "comments move with what they stand at, those of the file stay",
    fileName: "comments.ts",
    before: `// @vitest-environment happy-dom
/** About the file. */

// About the function.
/** Doc of the function. */
function getSize() {
  return SIZE;
} // behind the function
// First line about the size.
// Second line.
const SIZE = 1; // behind the size
// at the end of the file
`,
    after: `// @vitest-environment happy-dom
/** About the file. */

// First line about the size.
// Second line.
const SIZE = 1; // behind the size

// About the function.
/** Doc of the function. */
function getSize() {
  return SIZE;
} // behind the function
// at the end of the file
`,
  },
  {
    behavior: "a file comment directly above another doc comment stays at the top",
    fileName: "file-comment.ts",
    before: `/** About the file. */
/** Doc of the function. */
function getSize() {
  return SIZE;
}
const SIZE = 1;
`,
    after: `/** About the file. */
const SIZE = 1;

/** Doc of the function. */
function getSize() {
  return SIZE;
}
`,
  },
  {
    behavior: "signatures stay with their function",
    fileName: "overloads.ts",
    before: `function getText(): string;
/** With a number. */
function getText(count: number): string;
function getText(count = 0) {
  return String(count);
}
export function Main() {
  return getText();
}
`,
    after: `export function Main() {
  return getText();
}

function getText(): string;
/** With a number. */
function getText(count: number): string;
function getText(count = 0) {
  return String(count);
}
`,
  },
  {
    behavior: "what a constant needs while loading stays above it, also through a function",
    fileName: "needs-of-constants.ts",
    before: `class Clock {}
class Unused {}
let nextId = 1;
const CLOCK = new Clock();
const FIRST_ID = createId();
function createId() {
  return nextId++;
}
`,
    after: `class Clock {}

const CLOCK = new Clock();

let nextId = 1;

const FIRST_ID = createId();

class Unused {}

function createId() {
  return nextId++;
}
`,
  },
  {
    behavior: "what the start of an app needs stays above it, also through a component",
    fileName: "main.tsx",
    before: `import { memo } from "react";

const Row = memo(function Row() {
  return null;
});

function App() {
  return <Row />;
}

const Unused = memo(function Unused() {
  return null;
});

render(<App />);
`,
    after: `import { memo } from "react";

const Row = memo(function Row() {
  return null;
});

render(<App />);

function App() {
  return <Row />;
}

const Unused = memo(function Unused() {
  return null;
});
`,
  },
  {
    behavior: "in a script, values that depend on what ran before keep their place, plain ones go up",
    fileName: "script.ts",
    before: `prepare();
const LIMIT = 5;
const FOLDER = getFolder();
const FILE = { folder: FOLDER };
let isDone = false;
const NAMES = LIST.names;
finish(FILE, LIMIT, NAMES);
`,
    after: `const LIMIT = 5;

let isDone = false;

prepare();
const FOLDER = getFolder();
const FILE = { folder: FOLDER };
const NAMES = LIST.names;
finish(FILE, LIMIT, NAMES);
`,
  },
  {
    behavior: "in a test file the cases stand above the helpers, with the stand-ins they need",
    fileName: "example.test.ts",
    before: `const getStore = () => new FakeStore();
class FakeStore {}
let folder: string;
beforeEach(() => {
  folder = "";
});
const CASES = [1, 2];
describe("store", () => {
  it.each(CASES)("opens", () => getStore());
});
`,
    after: `const CASES = [1, 2];

let folder: string;
beforeEach(() => {
  folder = "";
});

class FakeStore {}

describe("store", () => {
  it.each(CASES)("opens", () => getStore());
});

function getStore() {
return new FakeStore();
}
`,
  },
  {
    behavior: "an exported value stands with the code that runs while loading",
    fileName: "plugin.ts",
    before: `function getRules() {}
export default { rules: getRules() };
const NAME = "plugin";
`,
    after: `const NAME = "plugin";

export default { rules: getRules() };

function getRules() {}
`,
  },
];

const EXAMPLES = [...MODULE_FUNCTION_EXAMPLES, ...MODULE_ORDER_EXAMPLES];

/** Oxlint fixes a file once per run: the first turns arrow functions into functions, the second sorts. */
const RUN_COUNT = 2;

let folder = "";

beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), "feldspur-module-order-"));
  mkdirSync(join(folder, "src"));
  for (const { fileName, before } of EXAMPLES) writeFileSync(join(folder, "src", fileName), before);
  writeFileSync(
    join(folder, "lint.json"),
    JSON.stringify({
      jsPlugins: [{ name: "feldspur", specifier: join(dirname(fileURLToPath(import.meta.url)), "feldspur.mjs") }],
      rules: { "feldspur/module-functions": "error", "feldspur/module-order": "error" },
    }),
  );
  for (let i = 0; i < RUN_COUNT; i++) runLintFix();
}, 60_000);

afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("vp lint --fix", () => {
  it.each(EXAMPLES)("$behavior ($fileName)", ({ fileName, after }) => {
    expect(readFileSync(join(folder, "src", fileName), "utf8")).toBe(after);
  });

  it("changes nothing in a module that is in order", () => {
    // When: run once more
    runLintFix();
    // Then: every file is as it was
    for (const { fileName, after } of EXAMPLES) expect(readFileSync(join(folder, "src", fileName), "utf8")).toBe(after);
  }, 60_000);
});

function runLintFix() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
  try {
    execFileSync(
      join(root, "node_modules/.bin/vp"),
      ["lint", "--fix", "-c", join(folder, "lint.json"), join(folder, "src")],
      { cwd: root, encoding: "utf8", stdio: "pipe", shell: process.platform === "win32" },
    );
  } catch {
    // Exits with an error as long as something is left to report; the tests compare the files.
  }
}
