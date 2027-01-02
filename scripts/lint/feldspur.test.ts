/**
 * The UI's own lint rules (`scripts/lint/feldspur.mjs`): module boundaries as a pure function, plus a
 * run of `vp lint` over small example files that shows that every rule really fires in Oxlint and that
 * the justified exception for long files and functions applies.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { boundaryProblem, classesOf, moduleOf } from "./feldspur.mjs";
import { modelImportProblem, runsEverywhere, sharedImportProblem } from "./import-levels.mjs";

const RENDERER = "/repo/apps/desktop/src/renderer";
const TIMELINE = `${RENDERER}/rooms/timeline`;
const MAIN = "/repo/apps/desktop/src/main";
const MEDIA = "/repo/packages/media/src";

describe("Module boundaries", () => {
  it.each`
    file                                     | module
    ${`${RENDERER}/rooms/material/Room.tsx`} | ${"rooms/material"}
    ${`${RENDERER}/shell/App.tsx`}           | ${"shell"}
    ${`${RENDERER}/main.tsx`}                | ${""}
  `("$file belongs to “$module”", ({ file, module }) => {
    expect(moduleOf(file)?.name).toBe(module);
  });

  it("does not know files outside the UI", () => {
    expect(moduleOf("/repo/packages/core/src/time.ts")).toBeNull();
  });

  it.each`
    scenario                                            | file                                       | imported                        | message
    ${"room imports building block via the door"}       | ${`${RENDERER}/rooms/material/Room.tsx`}   | ${"../../ui/index.ts"}          | ${null}
    ${"room imports its own file"}                      | ${`${RENDERER}/rooms/material/Room.tsx`}   | ${"./store.ts"}                 | ${null}
    ${"room imports another room"}                      | ${`${RENDERER}/rooms/material/Room.tsx`}   | ${"../timeline/index.ts"}       | ${/Rooms do not know each other/}
    ${"room imports building block past the door"}      | ${`${RENDERER}/rooms/material/Room.tsx`}   | ${"../../ui/Placeholder.tsx"}   | ${/imported past its door/}
    ${"building block imports the seam to the outside"} | ${`${RENDERER}/ui/Button.tsx`}             | ${"../platform/index.ts"}       | ${/run in one direction only/}
    ${"room imports the shell"}                         | ${`${RENDERER}/rooms/material/Room.tsx`}   | ${"../../shell/index.ts"}       | ${/run in one direction only/}
    ${"shell imports room via the door"}                | ${`${RENDERER}/shell/rooms.ts`}            | ${"../rooms/material/index.ts"} | ${null}
    ${"entry point imports shell via the door"}         | ${`${RENDERER}/main.tsx`}                  | ${"./shell/index.ts"}           | ${null}
    ${"entry point reaches into the shell"}             | ${`${RENDERER}/main.tsx`}                  | ${"./shell/App.tsx"}            | ${/imported past its door/}
    ${"room imports error message via the door"}        | ${`${RENDERER}/rooms/material/Room.tsx`}   | ${"../../errors/index.ts"}      | ${null}
    ${"building block imports error message"}           | ${`${RENDERER}/ui/Button.tsx`}             | ${"../errors/index.ts"}         | ${/run in one direction only/}
    ${"room imports what rooms share about a file"}     | ${`${RENDERER}/rooms/material/Room.tsx`}   | ${"../../files/index.ts"}       | ${null}
    ${"shared file dialog imports a room"}              | ${`${RENDERER}/files/TimeEntry.tsx`}       | ${"../rooms/material/index.ts"} | ${/run in one direction only/}
    ${"room imports what rooms show of a session"}      | ${`${RENDERER}/rooms/timeline/Room.tsx`}   | ${"../../session/index.ts"}     | ${null}
    ${"room imports what the montage shows"}            | ${`${RENDERER}/rooms/preview/Room.tsx`}    | ${"../../montage/index.ts"}     | ${null}
    ${"montage part imports a session part"}            | ${`${RENDERER}/montage/overlayFrameAt.ts`} | ${"../session/index.ts"}        | ${/run in one direction only/}
    ${"shared session part uses a file task"}           | ${`${RENDERER}/session/sounds.ts`}         | ${"../files/index.ts"}          | ${null}
    ${"shared file dialog imports a session part"}      | ${`${RENDERER}/files/TimeEntry.tsx`}       | ${"../session/index.ts"}        | ${/run in one direction only/}
    ${"shared session part imports a room"}             | ${`${RENDERER}/session/Minimap.tsx`}       | ${"../rooms/timeline/index.ts"} | ${/run in one direction only/}
    ${"package from outside"}                           | ${`${RENDERER}/ui/Button.tsx`}             | ${"react"}                      | ${null}
    ${"shared types of the app"}                        | ${`${RENDERER}/platform/platform.ts`}      | ${"../../shared/api/index.ts"}  | ${null}
  `("$scenario", ({ file, imported, message }) => {
    const problem = boundaryProblem(file, imported);
    if (message === null) expect(problem).toBeNull();
    else expect(problem).toMatch(message);
  });
});

describe("Doors of nested folders", () => {
  it.each`
    scenario                                       | file                                | imported                         | message
    ${"folder imports its own file"}               | ${`${TIMELINE}/axis/Axis.tsx`}      | ${"./scale.ts"}                  | ${null}
    ${"room imports a subfolder via its door"}     | ${`${TIMELINE}/Room.tsx`}           | ${"./axis/index.ts"}             | ${null}
    ${"room imports a subfolder past its door"}    | ${`${TIMELINE}/Room.tsx`}           | ${"./axis/Axis.tsx"}             | ${/`rooms\/timeline\/axis` is imported past its door/}
    ${"room reaches a folder inside a folder"}     | ${`${TIMELINE}/Room.tsx`}           | ${"./axis/tracks/index.ts"}      | ${/`rooms\/timeline\/axis` is imported past its door/}
    ${"folder imports its neighbour via the door"} | ${`${TIMELINE}/axis/Axis.tsx`}      | ${"../playback/index.ts"}        | ${null}
    ${"folder imports its neighbour past it"}      | ${`${TIMELINE}/axis/Axis.tsx`}      | ${"../playback/clock.ts"}        | ${/`rooms\/timeline\/playback` is imported past/}
    ${"subfolder imports a file of the room"}      | ${`${TIMELINE}/axis/tracks/a.ts`}   | ${"../../store.ts"}              | ${null}
    ${"subfolder imports the door of its room"}    | ${`${TIMELINE}/axis/Axis.tsx`}      | ${"../index.ts"}                 | ${/through its own door/}
    ${"file imports the door of its own folder"}   | ${`${TIMELINE}/axis/Axis.tsx`}      | ${"./index.ts"}                  | ${/through its own door/}
    ${"main process imports a folder past it"}     | ${`${MAIN}/ipc.ts`}                 | ${"./export/scopes/sessions.ts"} | ${/`export` is imported past its door/}
    ${"main process imports via the door"}         | ${`${MAIN}/ipc.ts`}                 | ${"./export/index.ts"}           | ${null}
    ${"main process imports shared types past it"} | ${`${MAIN}/ipc.ts`}                 | ${"../shared/api/session.ts"}    | ${/`api` is imported past its door/}
    ${"package imports a folder past its door"}    | ${`${MEDIA}/montage/stills.ts`}     | ${"../import/probe.ts"}          | ${/`import` is imported past its door/}
    ${"package folder imports a file at the top"}  | ${`${MEDIA}/montage/stills.ts`}     | ${"../process.ts"}               | ${null}
    ${"shared file has a door of its own"}         | ${`${MEDIA}/export/export.ts`}      | ${"../montage/index.shared.ts"}  | ${null}
    ${"shared file is imported past its door"}     | ${`${MEDIA}/export/export.ts`}      | ${"../montage/layout.shared.ts"} | ${/import `montage\/index\.shared\.ts`/}
    ${"file imports the shared door of its own"}   | ${`${MEDIA}/montage/stills.ts`}     | ${"./index.shared.ts"}           | ${/through its own door/}
    ${"stylesheets have no door"}                  | ${`${TIMELINE}/Room.tsx`}           | ${"./axis/Axis.module.css"}      | ${null}
    ${"tests import what they test"}               | ${"/repo/packages/media/test/a.ts"} | ${"./fixtures/index.ts"}         | ${null}
  `("$scenario", ({ file, imported, message }) => {
    const problem = boundaryProblem(file, imported);
    if (message === null) expect(problem).toBeNull();
    else expect(problem).toMatch(message);
  });
});

describe("Lower levels", () => {
  it.each`
    scenario                              | source                    | isTypeOnly | isAllowed
    ${"another shared file"}              | ${"./layout.shared.ts"}   | ${false}   | ${true}
    ${"the shared door of a folder"}      | ${"../a/index.shared.ts"} | ${false}   | ${true}
    ${"one of the core's pure files"}     | ${"@feldspur/core/time"}  | ${false}   | ${true}
    ${"the whole core, which needs Node"} | ${"@feldspur/core"}       | ${false}   | ${false}
    ${"a type from the whole core"}       | ${"@feldspur/core"}       | ${true}    | ${true}
    ${"a file of one place"}              | ${"./export.ts"}          | ${false}   | ${false}
    ${"Node"}                             | ${"node:path"}            | ${false}   | ${false}
  `("a shared file may load $scenario: $isAllowed", ({ source, isTypeOnly, isAllowed }) => {
    expect(sharedImportProblem(source, join(MEDIA, "montage", source), { isTypeOnly }) === null).toBe(isAllowed);
  });

  it("the app's shared folder holds only shared files, whatever their names", () => {
    const shared = "/repo/apps/desktop/src/shared";
    expect(runsEverywhere(`${shared}/citation.ts`)).toBe(true);
    expect(runsEverywhere(`${MAIN}/citation.ts`)).toBe(false);
    expect(sharedImportProblem("./citation.ts", `${shared}/citation.ts`, { isTypeOnly: false })).toBeNull();
    expect(sharedImportProblem("../main/state.ts", `${MAIN}/state.ts`, { isTypeOnly: false })).toMatch(/only shared/);
  });

  it.each`
    scenario                        | source                         | target                              | isTypeOnly | isAllowed
    ${"another model"}              | ${"../../model/index.ts"}      | ${`${RENDERER}/model/index.ts`}     | ${false}   | ${true}
    ${"a file of its own"}          | ${"./anchors.ts"}              | ${`${TIMELINE}/model/anchors.ts`}   | ${false}   | ${true}
    ${"types of the app"}           | ${"../../shared/api/index.ts"} | ${`${MAIN}/../shared/api/index.ts`} | ${true}    | ${true}
    ${"the core"}                   | ${"@feldspur/core/time"}       | ${""}                               | ${false}   | ${true}
    ${"a type of a package's root"} | ${"@feldspur/media"}           | ${""}                               | ${true}    | ${true}
    ${"code of a package's root"}   | ${"@feldspur/media"}           | ${""}                               | ${false}   | ${false}
    ${"what works with it"}         | ${"../store.ts"}               | ${`${TIMELINE}/store.ts`}           | ${false}   | ${false}
    ${"a folder above the app"}     | ${"../store.ts"}               | ${`/shared${TIMELINE}/store.ts`}    | ${false}   | ${false}
    ${"a library for state"}        | ${"zustand"}                   | ${""}                               | ${false}   | ${false}
  `("a model may use $scenario: $isAllowed", ({ source, target, isTypeOnly, isAllowed }) => {
    expect(modelImportProblem(source, target, { isTypeOnly }) === null).toBe(isAllowed);
  });
});

describe("Classes of a stylesheet", () => {
  it("finds every class in a selector, nested ones too, and nothing in values, strings or comments", () => {
    const css = `
      /* .inComment */
      @layer ui {
        .button {
          margin: 0.5rem;
          background: url("icon.png");
          &[data-size="sm.all"] { gap: .25rem; }
          & .label:hover, &.pressed { color: red; }
          @media (width > 30.5em) { .wide { inset: 0; } }
        }
      }`;
    expect([...classesOf(css)].sort()).toEqual(["button", "label", "pressed", "wide"]);
  });
});

describe("Run in Oxlint", () => {
  const plugin = join(dirname(fileURLToPath(import.meta.url)), "feldspur.mjs");
  const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
  let folder: string;
  let output: string;

  const createLongBody = (lineCount: number) =>
    Array.from({ length: lineCount }, (_, lineIndex) => `  void ${lineIndex};`).join("\n");
  const big = Array.from(
    { length: 7 },
    (_, functionIndex) => `export const a${functionIndex} = () => {\n${createLongBody(50)}\n};\n`,
  ).join("");

  /** Empty modules `file-01.ts`, `file-02.ts` … in a folder. */
  const createFiles = (subfolder: string, fileCount: number) =>
    Object.fromEntries(
      Array.from({ length: fileCount }, (_, fileIndex) => [
        `${subfolder}/file-${String(fileIndex + 1).padStart(2, "0")}.ts`,
        `export {};\n`,
      ]),
    );

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-lint-"));
    const files: Record<string, string> = {
      "rooms/a/across.ts": `import "../b/index.ts";\n`,
      "rooms/b/index.ts": `export {};\n`,
      // Reported: the first import. Allowed: the second, which gives its reason.
      "rooms/a/nested.ts": `import "./inner/file.ts";\n// door: the door would bring Node along\nimport "./inner/other.ts";\n`,
      // Reported all the same: the reason only opens doors, one room still must not import another.
      "rooms/a/excused.ts": `// door: the other room has what is needed\nimport "../b/file.ts";\n`,
      // Reported: both questions about the session's data, the second through a helper of the file. Allowed: the one that
      // gives its reason, the one with a text, the one that keeps a memory, the type guard and the one that only draws.
      "rooms/a/questions.ts": `import { msg } from "@lingui/core/macro";
import type { SourceView } from "../../../shared/api/index.ts";
const SEEN = new Map<string, boolean>();
export function isPhoto(source: SourceView) { return source.sourceKind === "photo"; }
export function countPhotos(sources: readonly SourceView[]) { return sources.filter(isPhoto).length; }
// not-model: only this list asks
export function isFirst(source: SourceView) { return source.label === "A-01"; }
export function getKindText(source: SourceView) { return source.sourceKind === "photo" ? msg\`Foto\` : msg\`Datei\`; }
export function wasSeen(source: SourceView) { return SEEN.get(source.id) ?? false; }
export function isSource(value: unknown): value is SourceView { return typeof value === "object"; }
export function getWidth(pixels: number) { return pixels * 2; }
`,
      "rooms/a/model/question.ts": `import type { SourceView } from "../../../../shared/api/index.ts";
export function isPhoto(source: SourceView) { return source.sourceKind === "photo"; }
`,
      // Reported: the question. Allowed: how something is written.
      "i18n/clock.ts": `export function isClockRight(offsetMs: number) { return offsetMs === 0; }
export function formatOffset(offsetMs: number) { return String(offsetMs); }
`,
      // Reported: the whole store for a few labels. Allowed: the labels, and a whole store for something else.
      "rooms/a/labels.ts": `import type { ProjectStore } from "@feldspur/core";
export function formatLabels(store: ProjectStore, ids: string[]) { return ids.map((id) => store.getSource(id).label).join(); }
export function formatLabelTexts(labels: string[]) { return labels.join(); }
export function getLabels(store: ProjectStore, ids: string[]) { return ids.map((id) => store.getSource(id).label); }
`,
      // One more than the limit of 30, the stylesheet and the file Oxlint does not check included; one file reports.
      ...createFiles("many", 29),
      "many/A.module.css": "",
      "many/notes.txt": "",
      // A reason in the README silences the recommendation, but not the hard limit.
      "many/README.md": "<!-- many-files: They all belong together. -->\n",
      ...createFiles("justified", 21),
      "justified/README.md": "# Justified\n\n<!-- many-files: They all belong together. -->\n",
      ...createFiles("unexplained", 21),
      "unexplained/README.md": "<!-- many-files: -->\n",
      // Just at the limit; the files of the subfolder and hidden ones do not count.
      ...createFiles("enough", 30),
      "enough/.hidden": "",
      "enough/deeper/one-more.ts": `export {};\n`,
      "ui/bridge.ts": `export const api = window.feldspur;\n`,
      "ui/date.ts": `export const now = new Date();\nexport const elapsed = Date.now();\n`,
      "ui/color.ts": `export const red = "#ff0000";\nexport const issue = "#251";\n`,
      "ui/motion.ts": `export const slow = "opacity 150ms ease";\nexport const curve = "cubic-bezier(0.2,0,0,1)";\nexport const fine = "opacity var(--motion) var(--ease-out)";\n`,
      "ui/union.ts": `type A = "a" | "b";\nconst LIST = ["a", "b"] as const;\ntype B = (typeof LIST)[number];\nconst TABLE = { a: 1, b: 2 } as const;\ntype E = keyof typeof TABLE;\nconst ROWS = [{ id: "a" }] as const;\ntype F = (typeof ROWS)[number]["id"];\n// union: mirrors the values of the platform\ntype C = "c" | "d";\ntype D = "e" | number;\ntype G = keyof typeof TABLE | "c";\nexport const use = (a: A, b: B, c: C, d: D, e: E, f: F, g: G) => [a, b, c, d, e, f, g];\nexport const inPlace = (side: "before" | "after" | null, size: "s" | number) => [side, size];\nexport const picked = (props: Pick<Props, "tone" | "mirrored">) => props;\nexport interface Props {\n  /** The look. */\n  tone: "good" | "bad";\n  // union: mirrors the values of the platform\n  mirrored: "x" | "y";\n}\n`,
      "ui/Loose.tsx": `export const A = () => <p className="flex gap-2" />;\n`,
      "ui/text.tsx": `export const A = () => <p title="Fixed title">Fixed text</p>;\nexport const B = () => <Trans>Fine</Trans>;\nexport const C = (p: { name: string }) => <p title={p.name}>{p.name} · 12</p>;\n`,
      "ui/keys.ts": `import "@tanstack/hotkeys";\nimport "zustand";\ndeclare const store: { setState(v: unknown): void };\nstore.setState({});\n`,
      "commands/binding.ts": `import "@tanstack/hotkeys";\n`,
      "rooms/a/store.ts": `import "zustand";\nimport "immer";\n`,
      "gallery/state.tsx": `import "../rooms/b/index.ts";\nexport const Z = () => <p>Developer text</p>;\n`,
      "ui/gallery.ts": `import "../gallery/index.ts";\n`,
      "gallery/index.ts": `export {};\n`,
      "ui/error.ts": `export function a() {\n  throw new Error("Sentence");\n}\nexport class B extends Error {}\ndeclare const E: { x(): Error };\nexport function c() {\n  throw E.x();\n}\n`,
      "ui/channel.ts": `declare const ipcMain: { handle(c: string, f: () => void): void };\nipcMain.handle("a", () => {});\n`,
      "ui/export.ts": `/** Head of the file. */\nimport "react";\n\nexport const undocumented = 1;\n// only a line comment\nexport function alsoUndocumented() {}\n/** Documented. */\nexport const documented = 2;\n/** Documented. */\nexport interface Documented {}\nexport type { Documented as Forwarded };\n`,
      "ui/german.ts": `// Wenn: something happens\n// When: it is fine\nexport const größe = 1;\nexport const size = 2;\n`,
      "ui/long.ts": `export function long() {\n${createLongBody(61)}\n}\n`,
      "ui/LongWithJsxComments.tsx": `export function LongWithJsxComments() {\n${createLongBody(54)}\n  return (\n    <>\n      {/* only a comment */}\n      {/* another comment */}\n    </>\n  );\n}\n`,
      "ui/long-justified.ts": `// long-function: a table that reads better in one piece\nexport function table() {\n${createLongBody(61)}\n}\n`,
      "ui/Styled.tsx": `import styles from "./Styled.module.css";\nexport const A = (p: { k: "a" }) => <p className={styles.styled}><b className={styles.missing} /><i className={styles[p.k]} /></p>;\n`,
      "ui/Styled.module.css": `@layer ui {\n  .styled {\n    & .unused {\n      margin: 0;\n    }\n  }\n}\n`,
      "ui/Fine.tsx": `import styles from "./Fine.module.css";\nexport const A = () => <p className={styles.fine} />;\n`,
      "ui/Fine.module.css": `.fine {\n  margin: 0;\n}\n`,
      // Reported: the class of the file inside the dialog. Allowed: on the dialog itself, and another class inside it.
      "ui/Asking.tsx": `import styles from "./Asking.module.css";
export const A = () => <Dialog><p className={styles.asking} /></Dialog>;
export const B = () => <Dialog className={styles.asking}><p className={styles.dialogContent} /></Dialog>;
`,
      "ui/Asking.module.css": "@layer ui { .asking { margin: 0; } .dialogContent { margin: 0; } }",
      "ui/Flags.tsx": `export const A = (p: { on: boolean }) => <p data-hidden="" data-on={p.on ? "" : undefined} data-x={p.on || undefined} data-y />;\n`,
      "ui/keys-named.ts": `declare const RUN: string[];\ndeclare const RUN_KEY: string[];\ndeclare const runKey: () => string[];\ndeclare const query: { queryKey: string[] };\nexport const a = { mutationKey: RUN };\nexport const b = { mutationKey: RUN_KEY, queryKey: runKey() };\nexport const c = { queryKey: query.queryKey };\n`,
      "ui/Borrowed.tsx": `import styles from "./Fine.module.css";\nexport const A = () => <p className={styles.fine} />;\n`,
      // Reported: the alias, the variable, the constant, the type, its member, the function, the parameter and the key
      // of an own object. Allowed: names of other packages, settings of tools, a member taken out of an object under
      // another name, “direction”.
      "folders.ts": `import { mkdirSync, readdirSync } from "node:fs";
import { rootDir } from "./tool.ts";
import { base as baseDir } from "./tool.ts";
const sessionDir = rootDir;
const EXPORT_DIRS = [baseDir];
type BackupDirState = { dir: string; direction: number };
function findDir(outDir: string, { dir: folder }: BackupDirState) {
  mkdirSync(folder);
  return { exportDir: readdirSync(outDir), sessionDir };
}
/** Doc. */
export const settings = { outDir: "out", projectDir: "stage", findDir, EXPORT_DIRS };
`,
      // Reported: the seven names with “Ui”, “Pdf”, “Utc” or “Js” (one finding per name, also for two in one). Allowed:
      // the capitals, the lowercase start of a name (`pdfPages`, `utcOffset`) and words that merely contain the letters
      // (`equilibrium`, `Uint8Buffer`, `toJson`).
      // Reported: the step, the point number, the alias and the result of `pick`. Allowed: names that say what the
      // number measures, a reason above it, numbers beside other types and the values of a table (`Record<…, 1 | -1>`).
      "ui/number-cases.ts": `/** Doc. */
export const move = (itemStep: 1 | -1, size: 1 | 2) => [itemStep, size];
/** Doc. */
export interface Mark {
  /** Doc. */
  pointNumber: 1 | 2 | null;
  /** Doc. */
  rotationDegrees: 0 | 90 | 180 | 270;
  // number: the zoom steps the user picks from
  zoom: 1 | 2 | 4;
}
type Group = 0 | 1 | 2;
/** Doc. */
export const pick = (group: Group): 1 | 2 => (group === 0 ? 1 : 2);
/** Doc. */
export function countPages(label: string): 1 | 2 | null {
  return label ? 1 : null;
}
/** Doc. */
export const loose = (value: 1 | string) => value;
/** Doc. */
export const SIGN_BY_DIRECTION = { ahead: 1, behind: -1 } as const satisfies Record<string, 1 | -1>;
`,
      "ui/ui-case.ts": `/** Doc. */\nexport const rememberUiLocale = 1;\n/** Doc. */\nexport const isShownInUi = 2;\n/** Doc. */\nexport const rememberUILocale = 3;\n/** Doc. */\nexport const equilibrium = 4;\n/** Doc. */\nexport const Uint8Buffer = 5;\n/** Doc. */\nexport const isPdf = 6;\n/** Doc. */\nexport const PdfPage = 7;\n/** Doc. */\nexport const formatUtcOffset = 8;\n/** Doc. */\nexport const loadPdfJs = 9;\n/** Doc. */\nexport const isPDF = 10;\n/** Doc. */\nexport const pdfPages = 11;\n/** Doc. */\nexport const utcOffset = 12;\n/** Doc. */\nexport const toJson = 13;\n/** Doc. */\nexport const loadPDFJS = 14;\n/** Doc. */\nexport const isPdfjsWarning = 15;\n`,
      // Allowed: comparator (a, b), for counter i, coordinates { x, y }, `_`, `t` from useLingui, the error table E,
      // a type parameter and a library name imported as it is. Reported: s, the reducer's a and b, n, k, e, v and q.
      "ui/names.ts": `import { useLingui } from "@lingui/react/macro";
import { z } from "zod";
import * as q from "node:path";
declare const defineErrors: (module: string, errors: object) => object;
declare const list: { id: string; x: number; y: number }[];
const E = defineErrors("ui/names", {});
export const sorted = list.toSorted((a, b) => a.id.localeCompare(b.id));
export const compareIds = (a: string, b: string) => a.localeCompare(b);
export const ids = list.map((s) => s.id);
export const total = list.reduce((a, b) => a + b.x, 0);
export const sums = list.map(({ x, y }) => x + y);
export const indexes = list.map((_, index) => index);
export const getFirst = <T,>(items: T[]) => items[0];
export function count(n: number) {
  let found = 0;
  for (let i = 0; i < n; i++) found += i;
  for (const k of ids) found += k.length;
  try {
    found++;
  } catch (e) {
    void e;
  }
  return found;
}
export function useTitle() {
  const { t } = useLingui();
  return t;
}
export type Handler = (v: string) => void;
export const used = [E, z, q];
`,
      // Reported: the plain number, the list, the product with a unit, the unit under another name, the field, the
      // fallback and the default of a parameter. Allowed: a Temporal duration, zero, a multiple of another span, a
      // step of one unit and a number that is no span.
      "ui/durations.ts": `import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
/** Doc. */
export const STAY_DURATION_MS = 2000;
/** Doc. */
export const SPAN_DURATIONS_MS: readonly number[] = [10_000, 30_000];
/** Doc. */
export const SKIP_DURATION_MS = 5 * SECOND_DURATION_MS;
/** Doc. */
export const STEP_DURATION_MS = SECOND_DURATION_MS;
/** Doc. */
export const options = { waitDurationMs: 500, startMs: 0, sampleRate: 3000 };
/** Doc. */
export const PAUSE_DURATION_MS = toMilliseconds({ seconds: 2 });
/** Doc. */
export const BOTH_PAUSES_DURATION_MS = 2 * PAUSE_DURATION_MS;
/** Doc. */
export function getEndMs(startMs: number, givenDurationMs?: number, marginDurationMs = 40) {
  const durationMs = givenDurationMs ?? 1500;
  const endMs = startMs + durationMs + marginDurationMs - 1;
  return endMs;
}
`,
      // Reported: the first effect, the one whose comment is separated from it, and the effect event with a body.
      // Allowed: a comment right above, and an effect event that passes on a function by its name.
      "ui/effects.ts": `import { useEffect, useEffectEvent, useLayoutEffect } from "react";
/** Doc. */
export function useTitle(title: string, onShown: () => void) {
  const reportShown = useEffectEvent(onShown);
  const showTitle = useEffectEvent(() => void (document.title = title));
  useEffect(() => showTitle(), [title]);
  // Syncs nothing yet.

  useLayoutEffect(() => {}, []);
  // Syncs the caller with the title being shown.
  useEffect(() => reportShown(), []);
}
`,
      // Reported: `signal`, `kind` and `rows` in props, `state` in the parameter and the export `Settings`. Allowed: a
      // qualified name, a name read beside its owner (`device.name`, `device.rows`), the field that tells the cases of a
      // union apart, also where it picks one of them, and a reason above.
      "ui/generic.ts": `/** Doc. */
export interface Device {
  name: string;
  signal: AbortSignal;
  abortSignal: AbortSignal;
  rows: string[];
  // generic: the field of the exchange format is called this
  offset: number;
}
/** Doc. */
export type Material = { kind: "photo" } | { kind: "clip" };
/** Doc. */
export const showMaterial = <Kind extends string>(props: { material: Extract<Material, { kind: Kind }> }) => props;
/** Doc. */
export interface DeviceProps {
  kind: string;
  deviceKind: string;
  rows: string[];
}
/** Doc. */
export const describeDevice = ({ state }: { state: string }) => state;
/** Doc. */
export type Settings = string;
// generic: the name the library looks for
export const config = {};
`,
      // Reported: the file's name, the constant, the parameter, the renamed field and the type. Allowed: words that
      // merely contain the letters, a field taken over by its name and a reason above.
      "ui/open-points.ts": `/** Doc. */
export const SESSION_SPAN = 1;
/** Doc. */
export const getLength = (timeSpan: number, { length: share }: { length: number }) => timeSpan + share;
/** Doc. */
export type DiaryHeft = string;
/** Doc. */
export const wingspanAndShared = 2;
// retired: the attribute of the table cell is called this
export const rowSpan = 3;
`,
      // Reported: “hears”, “hear of” over a line break, “lies”, “stands”, “anew”, “foot” and “the medium”. Allowed:
      // English idioms, a sound that is heard, and quoted words.
      "comments.ts": `/** Hears every change of the zoom. */
export const first = 1;
// They hear
// of it at once.
export const second = 2;
/* The file lies in the folder. */
export const third = 3;
/**
 * The button
 * stands at the left.
 */
export const fourth = 4;
// Draws the picture anew.
export const fifth = 5;
// At the foot of the dialog.
export const sixth = 6;
// Plays the medium.
export const seventh = 7;
// UTC stands for the time zone. A stand-in for the player.
export const eighth = 8;
// The sound is heard, a click lays out the page, of medium size.
export const ninth = 9;
// The German “steht” is not “stands” or \`lies\`.
export const tenth = 10;
`,
      // Reported: the text, the macro, the value and the text beside an element. Allowed: arrangement, children,
      // elements out of an expression, a fitting element, text for screen readers only and a reason above.
      "ui/Semantic.tsx": `import { Trans } from "@lingui/react/macro";
export const A = (p: { name: string; children: string; list: string[] }) => (
  <div>
    <span>Text</span>
    <span><Trans>Text</Trans></span>
    <span>{p.name}</span>
    <div><b />, {p.name}</div>
    <div>{p.children}</div>
    <div>{p.list.map((name) => <b key={name} />)}</div>
    <strong>{p.name}</strong>
    <span data-visually-hidden>{p.name}</span>
    {/* plain: only cuts the name off at the edge */}
    <span>{p.name}</span>
  </div>
);
`,
      // Reported: the helper above the exports, the export above the main one and the helper above the one that uses it.
      // Allowed: what is in its place, and two functions that use each other.
      "ui/RowOrder.tsx": `const LABELS = ["a"].map(toLabel);
function toLabel(word: string) {
  return word.trim();
}
/** Doc. */
export function hasTitle() {
  return LABELS.length > 0;
}
/** Doc. */
export function RowOrder() {
  const getInner = () => countDown(1);
  return getInner() + getFooter();
}
function getFooterWord() {
  return "";
}
function getFooter() {
  return getFooterWord();
}
function countDown(count: number): number {
  return count > 0 ? countOn(count - 1) : 0;
}
function countOn(count: number): number {
  return countDown(count);
}
`,
      // Reported: both constants that hold a function. Allowed: functions inside a function, in \`memo\`, as a callback, in
      // a table and in a variable.
      "ui/constant-functions.ts": `import { memo } from "react";
const TABLE = { getWidth: () => 1 };
const WIDTHS = [1].map((width) => width * 2);
let onChanged = () => {};
/** Doc. */
export const Row = memo(function Row() {
  const getInner = () => TABLE.getWidth();
  return getInner();
});
/** Doc. */
export const onNextChange = (listener: () => void) => void (onChanged = listener);
const getWidths: () => number[] = () => WIDTHS;
`,
      // The words of a control. Reported: a second span with text, a span without a class, one that is not directly in
      // the control. Allowed: the one span with a class, also behind a condition, and beside an element that fits.
      "ui/SemanticControl.tsx": `import styles from "./SemanticControl.module.css";
export const A = (p: { name: string; count: number }) => (
  <div>
    <button type="button"><b /><span className={styles.name}>{p.name}</span></button>
    <label><input />{p.name && <span className={styles.name}>{p.name}</span>}<small>{p.count}</small></label>
    <button type="button"><span className={styles.name}>{p.name}</span><span className={styles.name}>{p.count}</span></button>
    <button type="button"><span>{p.name}</span></button>
    <button type="button"><span><b /><span className={styles.name}>{p.name}</span></span></button>
    <p><b /><span className={styles.name}>{p.name}</span></p>
  </div>
);
`,
      "ui/SemanticControl.module.css": "@layer ui { .name { color: inherit; } }",
      // What only looks like text. Reported: a constant that holds a text, the macro \`Select\` of Lingui. Allowed: a
      // constant that holds elements, slots for controls, a space, a control of the same name as a macro.
      "ui/SemanticSlots.tsx": `import { Select } from "./Select.tsx";
export const A = (p: { actions: string; controls: string; name: string }) => {
  const content = <b>{p.name}</b>;
  const text = p.name;
  return (
    <div>
      <div>{content}</div>
      <div>{text}</div>
      <div>{p.actions && <i />}{p.actions}</div>
      <div>{p.controls}</div>
      <span><b />{" "}<i /></span>
      <div><Select /></div>
    </div>
  );
};
`,
      // Reported: both sides of the circle, also the one that needs only a type. Allowed: the way into a third folder,
      // and a shared file that a folder needs and that needs nothing back.
      "files/loopA/index.ts": `export { a } from "./loop-there.ts";\n`,
      "files/loopA/loop-there.ts": `import { b } from "../loopB/index.ts";\nimport { c } from "../loopC/index.ts";\n/** Doc. */\nexport const a = [b, c];\n`,
      "files/loopA/index.shared.ts": `export { word } from "./word.shared.ts";\n`,
      "files/loopA/word.shared.ts": `/** Doc. */\nexport const word = "word";\n`,
      "files/loopB/index.ts": `export { b } from "./loop-back.ts";\n`,
      "files/loopB/loop-back.ts": `import type { a } from "../loopA/index.ts";\n/** Doc. */\nexport const b = (value: typeof a) => value;\n`,
      "files/loopC/index.ts": `export { c } from "./loop-end.ts";\n`,
      "files/loopC/loop-end.ts": `import { word } from "../loopA/index.shared.ts";\n/** Doc. */\nexport const c = word;\n`,
      // Reported: the imports of Node, also the later one, and the global. Allowed: the types, a property of the same name.
      "files/everywhere.shared.ts": `import { join } from "node:path";
import type { Stats } from "node:fs";
/** Doc. */
export const getPlace = (stats: Stats, options: { window: string }) => [join("a"), stats, options.window, process.cwd()];
/** Doc. */
export const readLater = async (stats: import("node:fs").Stats) => [stats, await import("node:fs")];
`,
      // Reported: the import from the main process. Allowed: its type, a neighbour in the folder.
      "../shared/place.ts": `import { getOpenProject } from "../main/open-project.ts";
import type { OpenProject } from "../main/open-project.ts";
import { word } from "./word.ts";
/** Doc. */
export const place = (project: OpenProject) => [getOpenProject(), project, word];
`,
      // Reported: the hook, the type from the store beside the model, also named in place, and the global.
      "files/model/idea.ts": `import { useState } from "react";
import type { Store } from "../store.ts";
import { word } from "./word.ts";
/** Doc. */
export const idea = (store: Store) => [useState, store, word];
/** Doc. */
export const width = (store: import("../store.ts").Store) => [store, window.innerWidth];
`,
      "ui/SemanticMacro.tsx": `import { Select } from "@lingui/react/macro";
export const A = (p: { name: string }) => <div><Select value={p.name} other="" /></div>;
`,
      "ui/file.ts": big,
      "ui/file-justified.ts": `// long-file: example data that belongs together
${big}`,
    };
    for (const [name, text] of Object.entries(files)) {
      const path = join(folder, "apps/desktop/src/renderer", name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }
    const rules = [
      "model-functions",
      "format-values",
      "movable-function",
      "module-boundaries",
      "no-folder-circles",
      "shared-files",
      "model-files",
      "no-bridge",
      "no-date",
      "max-lines",
      "max-function-lines",
      "no-raw-color",
      "no-raw-motion",
      "no-fixed-text",
      "library-homes",
      "css-module-classes",
      "enum-from-list",
      "data-flags",
      "no-plain-error",
      "ipc-through-handle",
      "export-docs",
      "english-code",
      "key-names",
      "no-single-letter-names",
      "uppercase-abbreviations",
      "folder-not-dir",
      "no-number-enum",
      "duration-with-unit",
      "effect-comment",
      "generic-names",
      "retired-words",
      "comment-words",
      "semantic-elements",
      "module-functions",
      "module-order",
    ];
    const folderLimits = {
      "feldspur/max-folder-files": ["error", 30],
      "feldspur/recommended-folder-files": ["warn", 20],
    };
    writeFileSync(
      join(folder, "lint.json"),
      JSON.stringify({
        jsPlugins: [{ name: "feldspur", specifier: plugin }],
        rules: { ...Object.fromEntries(rules.map((rule) => [`feldspur/${rule}`, "error"])), ...folderLimits },
      }),
    );
    try {
      // JSON, not the default text: the text format depends on whether Vitest runs under an agent (`AI_AGENT`,
      // `CLAUDECODE`); without one, Oxlint draws each finding over several lines, with the file apart from the rule.
      output = execFileSync(
        join(root, "node_modules/.bin/vp"),
        ["lint", "-c", join(folder, "lint.json"), "--format", "json", folder],
        {
          cwd: root,
          encoding: "utf8",
          shell: process.platform === "win32",
        },
      );
    } catch (thrown) {
      const failed = thrown as { stdout?: string; stderr?: string };
      output = `${failed.stdout ?? ""}${failed.stderr ?? ""}`;
    }
  }, 60_000);

  afterAll(() => rmSync(folder, { recursive: true, force: true }));

  /** The findings Oxlint reports, by the file's name and the rule. */
  const findHits = (file: string, rule: string) =>
    (JSON.parse(output) as { diagnostics: { code: string; filename: string }[] }).diagnostics.filter(
      (diagnostic) => basename(diagnostic.filename) === file && diagnostic.code === `feldspur(${rule})`,
    ).length;

  it.each`
    file                         | rule                          | hits
    ${"across.ts"}               | ${"module-boundaries"}        | ${1}
    ${"nested.ts"}               | ${"module-boundaries"}        | ${1}
    ${"excused.ts"}              | ${"module-boundaries"}        | ${1}
    ${"loop-there.ts"}           | ${"no-folder-circles"}        | ${1}
    ${"loop-back.ts"}            | ${"no-folder-circles"}        | ${1}
    ${"loop-end.ts"}             | ${"no-folder-circles"}        | ${0}
    ${"everywhere.shared.ts"}    | ${"shared-files"}             | ${3}
    ${"place.ts"}                | ${"shared-files"}             | ${1}
    ${"idea.ts"}                 | ${"model-files"}              | ${4}
    ${"questions.ts"}            | ${"model-functions"}          | ${2}
    ${"question.ts"}             | ${"model-functions"}          | ${0}
    ${"clock.ts"}                | ${"model-functions"}          | ${1}
    ${"labels.ts"}               | ${"format-values"}            | ${1}
    ${"questions.ts"}            | ${"movable-function"}         | ${6}
    ${"question.ts"}             | ${"movable-function"}         | ${1}
    ${"file-01.ts"}              | ${"max-folder-files"}         | ${1}
    ${"file-02.ts"}              | ${"max-folder-files"}         | ${0}
    ${"file-01.ts"}              | ${"recommended-folder-files"} | ${2}
    ${"one-more.ts"}             | ${"recommended-folder-files"} | ${0}
    ${"bridge.ts"}               | ${"no-bridge"}                | ${1}
    ${"date.ts"}                 | ${"no-date"}                  | ${1}
    ${"color.ts"}                | ${"no-raw-color"}             | ${1}
    ${"motion.ts"}               | ${"no-raw-motion"}            | ${2}
    ${"text.tsx"}                | ${"no-fixed-text"}            | ${2}
    ${"keys.ts"}                 | ${"library-homes"}            | ${3}
    ${"binding.ts"}              | ${"library-homes"}            | ${0}
    ${"store.ts"}                | ${"library-homes"}            | ${0}
    ${"state.tsx"}               | ${"module-boundaries"}        | ${0}
    ${"state.tsx"}               | ${"no-fixed-text"}            | ${0}
    ${"Styled.tsx"}              | ${"css-module-classes"}       | ${3}
    ${"Fine.tsx"}                | ${"css-module-classes"}       | ${0}
    ${"Asking.tsx"}              | ${"css-module-classes"}       | ${1}
    ${"Borrowed.tsx"}            | ${"css-module-classes"}       | ${1}
    ${"Loose.tsx"}               | ${"css-module-classes"}       | ${1}
    ${"union.ts"}                | ${"enum-from-list"}           | ${5}
    ${"Flags.tsx"}               | ${"data-flags"}               | ${2}
    ${"gallery.ts"}              | ${"module-boundaries"}        | ${1}
    ${"error.ts"}                | ${"no-plain-error"}           | ${2}
    ${"channel.ts"}              | ${"ipc-through-handle"}       | ${1}
    ${"export.ts"}               | ${"export-docs"}              | ${2}
    ${"german.ts"}               | ${"english-code"}             | ${2}
    ${"keys-named.ts"}           | ${"key-names"}                | ${1}
    ${"names.ts"}                | ${"no-single-letter-names"}   | ${8}
    ${"ui-case.ts"}              | ${"uppercase-abbreviations"}  | ${7}
    ${"folders.ts"}              | ${"folder-not-dir"}           | ${8}
    ${"number-cases.ts"}         | ${"no-number-enum"}           | ${4}
    ${"durations.ts"}            | ${"duration-with-unit"}       | ${7}
    ${"effects.ts"}              | ${"effect-comment"}           | ${3}
    ${"generic.ts"}              | ${"generic-names"}            | ${5}
    ${"open-points.ts"}          | ${"retired-words"}            | ${5}
    ${"comments.ts"}             | ${"comment-words"}            | ${7}
    ${"RowOrder.tsx"}            | ${"module-order"}             | ${3}
    ${"constant-functions.ts"}   | ${"module-functions"}         | ${2}
    ${"constant-functions.ts"}   | ${"module-order"}             | ${0}
    ${"Semantic.tsx"}            | ${"semantic-elements"}        | ${4}
    ${"SemanticControl.tsx"}     | ${"semantic-elements"}        | ${5}
    ${"SemanticSlots.tsx"}       | ${"semantic-elements"}        | ${1}
    ${"SemanticMacro.tsx"}       | ${"semantic-elements"}        | ${1}
    ${"long.ts"}                 | ${"max-function-lines"}       | ${1}
    ${"long-justified.ts"}       | ${"max-function-lines"}       | ${0}
    ${"LongWithJsxComments.tsx"} | ${"max-function-lines"}       | ${0}
    ${"file.ts"}                 | ${"max-lines"}                | ${1}
    ${"file-justified.ts"}       | ${"max-lines"}                | ${0}
  `("$file: $rule fires $hits times", ({ file, rule, hits: expected }) => {
    expect(findHits(file, rule), output).toBe(expected);
  });
});
