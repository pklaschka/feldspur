/**
 * The UI's own lint rules (`scripts/lint/feldspur.mjs`): module boundaries as a pure function, plus a
 * run of `vp lint` over small example files that shows that every rule really fires in Oxlint and that
 * the justified exception for long files and functions applies.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { boundaryProblem, moduleOf } from "./feldspur.mjs";

const R = "/repo/apps/desktop/src/renderer";

describe("Modulgrenzen", () => {
  it.each`
    datei                             | modul
    ${`${R}/rooms/material/Room.tsx`} | ${"rooms/material"}
    ${`${R}/shell/App.tsx`}           | ${"shell"}
    ${`${R}/main.tsx`}                | ${""}
  `("$datei belongs to “$modul”", ({ datei, modul }) => {
    expect(moduleOf(datei)?.name).toBe(modul);
  });

  it("does not know files outside the UI", () => {
    expect(moduleOf("/repo/packages/core/src/time.ts")).toBeNull();
  });

  it.each`
    fall                                                | datei                             | importiert                      | meldung
    ${"room imports building block via the door"}       | ${`${R}/rooms/material/Room.tsx`} | ${"../../ui/index.ts"}          | ${null}
    ${"room imports its own file"}                      | ${`${R}/rooms/material/Room.tsx`} | ${"./store.ts"}                 | ${null}
    ${"Raum bindet anderen Raum"}                       | ${`${R}/rooms/material/Room.tsx`} | ${"../timeline/index.ts"}       | ${/Räume kennen einander nicht/}
    ${"room imports building block past the door"}      | ${`${R}/rooms/material/Room.tsx`} | ${"../../ui/Placeholder.tsx"}   | ${/an seiner Tür vorbei/}
    ${"building block imports the seam to the outside"} | ${`${R}/ui/Button.tsx`}           | ${"../platform/index.ts"}       | ${/nur in eine Richtung/}
    ${"room imports the shell"}                         | ${`${R}/rooms/material/Room.tsx`} | ${"../../shell/index.ts"}       | ${/nur in eine Richtung/}
    ${"shell imports room via the door"}                | ${`${R}/shell/rooms.ts`}          | ${"../rooms/material/index.ts"} | ${null}
    ${"entry point imports shell via the door"}         | ${`${R}/main.tsx`}                | ${"./shell/index.ts"}           | ${null}
    ${"entry point reaches into the shell"}             | ${`${R}/main.tsx`}                | ${"./shell/App.tsx"}            | ${/an seiner Tür vorbei/}
    ${"room imports error message via the door"}        | ${`${R}/rooms/material/Room.tsx`} | ${"../../errors/index.ts"}      | ${null}
    ${"Baustein bindet Fehlermeldung"}                  | ${`${R}/ui/Button.tsx`}           | ${"../errors/index.ts"}         | ${/nur in eine Richtung/}
    ${"package from outside"}                           | ${`${R}/ui/Button.tsx`}           | ${"react"}                      | ${null}
    ${"shared types of the app"}                        | ${`${R}/platform/platform.ts`}    | ${"../../shared/api.ts"}        | ${null}
  `("$fall", ({ datei, importiert, meldung }) => {
    const problem = boundaryProblem(datei, importiert);
    if (meldung === null) expect(problem).toBeNull();
    else expect(problem).toMatch(meldung);
  });
});

describe("Lauf in Oxlint", () => {
  const plugin = join(dirname(fileURLToPath(import.meta.url)), "feldspur.mjs");
  const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
  let dir: string;
  let output: string;

  const long = (n: number) => Array.from({ length: n }, (_, i) => `  void ${i};`).join("\n");
  const big = Array.from({ length: 7 }, (_, i) => `export const a${i} = () => {\n${long(50)}\n};\n`).join("");

  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), "feldspur-lint-"));
    const files: Record<string, string> = {
      "rooms/a/quer.ts": `import "../b/index.ts";\n`,
      "rooms/b/index.ts": `export {};\n`,
      "ui/bruecke.ts": `export const api = window.feldspur;\n`,
      "ui/datum.ts": `export const jetzt = new Date();\nexport const lauf = Date.now();\n`,
      "ui/farbe.ts": `export const rot = "#ff0000";\nexport const issue = "#251";\n`,
      "ui/text.tsx": `export const A = () => <p title="Fester Titel">Fester Text</p>;\nexport const B = () => <Trans>In Ordnung</Trans>;\nexport const C = (p: { name: string }) => <p title={p.name}>{p.name} · 12</p>;\n`,
      "ui/tasten.ts": `import "@tanstack/hotkeys";\nimport "zustand";\ndeclare const store: { setState(v: unknown): void };\nstore.setState({});\n`,
      "commands/binding.ts": `import "@tanstack/hotkeys";\n`,
      "rooms/a/store.ts": `import "zustand";\nimport "immer";\n`,
      "gallery/zustand.tsx": `import "../rooms/b/index.ts";\nexport const Z = () => <p>Entwicklertext</p>;\n`,
      "ui/galerie.ts": `import "../gallery/index.ts";\n`,
      "gallery/index.ts": `export {};\n`,
      "ui/fehler.ts": `export function a() {\n  throw new Error("Satz");\n}\nexport class B extends Error {}\ndeclare const E: { x(): Error };\nexport function c() {\n  throw E.x();\n}\n`,
      "ui/kanal.ts": `declare const ipcMain: { handle(c: string, f: () => void): void };\nipcMain.handle("a", () => {});\n`,
      "ui/export.ts": `/** Head of the file. */\nimport "react";\n\nexport const undocumented = 1;\n// only a line comment\nexport function alsoUndocumented() {}\n/** Documented. */\nexport const documented = 2;\n/** Documented. */\nexport interface Documented {}\nexport type { Documented as Forwarded };\n`,
      "ui/lang.ts": `export function lang() {\n${long(61)}\n}\n`,
      "ui/lang-begruendet.ts": `// long-function: a table that reads better in one piece\nexport function table() {\n${long(61)}\n}\n`,
      "ui/datei.ts": big,
      "ui/datei-begruendet.ts": `// long-file: example data that belongs together
${big}`,
    };
    for (const [name, text] of Object.entries(files)) {
      const path = join(dir, "apps/desktop/src/renderer", name);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
    }
    const rules = [
      "module-boundaries",
      "no-bridge",
      "no-date",
      "max-lines",
      "max-function-lines",
      "no-raw-color",
      "no-fixed-text",
      "library-homes",
      "no-plain-error",
      "ipc-through-handle",
      "export-docs",
    ];
    writeFileSync(
      join(dir, "lint.json"),
      JSON.stringify({
        jsPlugins: [{ name: "feldspur", specifier: plugin }],
        rules: Object.fromEntries(rules.map((r) => [`feldspur/${r}`, "error"])),
      }),
    );
    try {
      output = execFileSync(join(root, "node_modules/.bin/vp"), ["lint", "-c", join(dir, "lint.json"), dir], {
        cwd: root,
        encoding: "utf8",
        shell: process.platform === "win32",
      });
    } catch (e) {
      const failed = e as { stdout?: string; stderr?: string };
      output = `${failed.stdout ?? ""}${failed.stderr ?? ""}`;
    }
  }, 60_000);

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  const hits = (file: string, rule: string) =>
    output.split("\n").filter((l) => l.includes(`${file}:`) && l.includes(`feldspur(${rule})`)).length;

  it.each`
    datei                    | regel                   | treffer
    ${"quer.ts"}             | ${"module-boundaries"}  | ${1}
    ${"bruecke.ts"}          | ${"no-bridge"}          | ${1}
    ${"datum.ts"}            | ${"no-date"}            | ${1}
    ${"farbe.ts"}            | ${"no-raw-color"}       | ${1}
    ${"text.tsx"}            | ${"no-fixed-text"}      | ${2}
    ${"tasten.ts"}           | ${"library-homes"}      | ${3}
    ${"binding.ts"}          | ${"library-homes"}      | ${0}
    ${"store.ts"}            | ${"library-homes"}      | ${0}
    ${"zustand.tsx"}         | ${"module-boundaries"}  | ${0}
    ${"zustand.tsx"}         | ${"no-fixed-text"}      | ${0}
    ${"galerie.ts"}          | ${"module-boundaries"}  | ${1}
    ${"fehler.ts"}           | ${"no-plain-error"}     | ${2}
    ${"kanal.ts"}            | ${"ipc-through-handle"} | ${1}
    ${"export.ts"}           | ${"export-docs"}        | ${2}
    ${"lang.ts"}             | ${"max-function-lines"} | ${1}
    ${"lang-begruendet.ts"}  | ${"max-function-lines"} | ${0}
    ${"datei.ts"}            | ${"max-lines"}          | ${1}
    ${"datei-begruendet.ts"} | ${"max-lines"}          | ${0}
  `("$datei: $regel fires $treffer times", ({ datei, regel, treffer }) => {
    expect(hits(datei, regel), output).toBe(treffer);
  });
});
