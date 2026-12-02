/**
 * Die eigenen Lint-Regeln der Oberfläche (`scripts/lint/feldspur.mjs`): Modulgrenzen als reine Funktion, dazu ein
 * Lauf von `vp lint` über kleine Beispieldateien, der zeigt, dass jede Regel in Oxlint wirklich anschlägt und dass
 * die begründete Ausnahme für lange Dateien und Funktionen gilt.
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
  `("$datei gehört zu „$modul“", ({ datei, modul }) => {
    expect(moduleOf(datei)?.name).toBe(modul);
  });

  it("kennt Dateien außerhalb der Oberfläche nicht", () => {
    expect(moduleOf("/repo/packages/core/src/time.ts")).toBeNull();
  });

  it.each`
    fall                                        | datei                             | importiert                      | meldung
    ${"Raum bindet Baustein über die Tür"}      | ${`${R}/rooms/material/Room.tsx`} | ${"../../ui/index.ts"}          | ${null}
    ${"Raum bindet eigene Datei"}               | ${`${R}/rooms/material/Room.tsx`} | ${"./store.ts"}                 | ${null}
    ${"Raum bindet anderen Raum"}               | ${`${R}/rooms/material/Room.tsx`} | ${"../timeline/index.ts"}       | ${/Räume kennen einander nicht/}
    ${"Raum bindet Baustein an der Tür vorbei"} | ${`${R}/rooms/material/Room.tsx`} | ${"../../ui/Placeholder.tsx"}   | ${/an seiner Tür vorbei/}
    ${"Baustein bindet die Naht nach außen"}    | ${`${R}/ui/Button.tsx`}           | ${"../platform/index.ts"}       | ${/nur in eine Richtung/}
    ${"Raum bindet den Rahmen"}                 | ${`${R}/rooms/material/Room.tsx`} | ${"../../shell/index.ts"}       | ${/nur in eine Richtung/}
    ${"Rahmen bindet Raum über die Tür"}        | ${`${R}/shell/rooms.ts`}          | ${"../rooms/material/index.ts"} | ${null}
    ${"Einstieg bindet Rahmen über die Tür"}    | ${`${R}/main.tsx`}                | ${"./shell/index.ts"}           | ${null}
    ${"Einstieg greift in den Rahmen"}          | ${`${R}/main.tsx`}                | ${"./shell/App.tsx"}            | ${/an seiner Tür vorbei/}
    ${"Raum bindet Fehlermeldung über die Tür"} | ${`${R}/rooms/material/Room.tsx`} | ${"../../errors/index.ts"}      | ${null}
    ${"Baustein bindet Fehlermeldung"}          | ${`${R}/ui/Button.tsx`}           | ${"../errors/index.ts"}         | ${/nur in eine Richtung/}
    ${"Paket von außen"}                        | ${`${R}/ui/Button.tsx`}           | ${"react"}                      | ${null}
    ${"gemeinsame Typen der App"}               | ${`${R}/platform/platform.ts`}    | ${"../../shared/api.ts"}        | ${null}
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
      "ui/export.ts": `/** Kopf der Datei. */\nimport "react";\n\nexport const ohne = 1;\n// nur eine Zeile\nexport function auchOhne() {}\n/** Beschrieben. */\nexport const mit = 2;\n/** Beschrieben. */\nexport interface Mit {}\nexport type { Mit as Weiter };\n`,
      "ui/lang.ts": `export function lang() {\n${long(61)}\n}\n`,
      "ui/lang-begruendet.ts": `// lange-funktion: eine Tabelle, die am Stück lesbarer ist\nexport function tabelle() {\n${long(61)}\n}\n`,
      "ui/datei.ts": big,
      "ui/datei-begruendet.ts": `// lange-datei: Beispieldaten, die zusammengehören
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
  `("$datei: $regel schlägt $treffer-mal an", ({ datei, regel, treffer }) => {
    expect(hits(datei, regel), output).toBe(treffer);
  });
});
