// @vitest-environment happy-dom
/**
 * The UI's error texts (`apps/desktop/src/renderer/errors`): every registered error has a text, the message shows it
 * with its values, and details appear only where they help.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createBugError, FeldspurError, restoreFromWire, toWire, type ErrorKind } from "@feldspur/core/errors";
import { getShownError, ErrorNote } from "../src/renderer/errors/index.ts";
import { TEXT_CODES } from "../src/renderer/errors/texts.ts";
import { I18nRoot, setLocale } from "../src/renderer/i18n/index.ts";
import { i18n } from "../src/renderer/i18n/locale.ts";
import {
  createQueryClient,
  createMockPlatform,
  PlatformProvider,
  type Platform,
} from "../src/renderer/platform/index.ts";
import { reviveError, addErrorRevival } from "../src/renderer/platform/bridge.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** What `show` mounted; unmounted after each test, so that a later change of language meets no stale tree. */
const roots: Root[] = [];

beforeEach(() => setLocale("de"));
afterEach(() => act(() => roots.splice(0).forEach((root) => root.unmount())));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("texts for the codes", () => {
  it("has a text for every registered error and none too many", () => {
    const defined = getDefinedCodes();
    expect(defined.length).toBeGreaterThan(100);
    expect([...TEXT_CODES].sort()).toEqual(defined);
  });

  it.each`
    code                                            | values                          | title                                               | note
    ${"main/session.dateFormat"}                    | ${{ given: "12.3." }}           | ${"Datum bitte als JJJJ-MM-TT, nicht „12.3.“."}     | ${null}
    ${"main/ipc/sessions.deleteWhileImport"}        | ${{}}                           | ${"In diesen Einsatz wird gerade eingesammelt."}    | ${"Bitte warten oder abbrechen, dann löschen."}
    ${"main/page-images.hasDiaryEntries"}           | ${{ label: "F3", count: 1 }}    | ${"F3 hat einen Tagebucheintrag."}                  | ${"Bitte erst die Einträge löschen, dann als Foto behandeln."}
    ${"main/page-images.hasDiaryEntries"}           | ${{ label: "F3", count: 4 }}    | ${"F3 hat 4 Tagebucheinträge."}                     | ${"Bitte erst die Einträge löschen, dann als Foto behandeln."}
    ${"main/page-images.framedPhotoInStack"}        | ${{ label: "F-003", count: 1 }} | ${"Auf F-003 ist ein Tagebucheintrag umrahmt."}     | ${"Im Stapel wären die Rahmen auf der Zeitachse nicht mehr zu sehen. Bitte das Foto für sich lassen oder erst die Einträge löschen."}
    ${"main/page-images.framedImageAsFurtherImage"} | ${{ label: "T-03", count: 1 }}  | ${"Auf T-03 ist ein Tagebucheintrag umrahmt."}      | ${"Als weiteres Bild einer Seite wären die Rahmen auf der Zeitachse nicht mehr zu sehen. Bitte das Bild als eigene Seite lassen oder erst die Einträge löschen."}
    ${"main/page-images.framedImageAsFurtherImage"} | ${{ label: "T-03", count: 2 }}  | ${"Auf T-03 sind 2 Tagebucheinträge umrahmt."}      | ${"Als weiteres Bild einer Seite wären die Rahmen auf der Zeitachse nicht mehr zu sehen. Bitte das Bild als eigene Seite lassen oder erst die Einträge löschen."}
    ${"media/write-check.fileOpenElsewhere"}        | ${{ file: "Tag.docx" }}         | ${/^„Tag.docx“ ist noch in einem anderen Programm/} | ${"Bitte dort schließen und erneut ausgeben."}
  `("$code with $values reads as “$title”", ({ code, values, title, note }) => {
    const shown = getShownError(createFailure(code, "state", values), i18n);
    expect(shown.title).toMatch(title);
    expect(shown.hint).toBe(note);
  });

  it.each`
    scenario                 | error
    ${"bug() from a module"} | ${createBugError("main/context", "Unknown context item")}
    ${"a foreign Error"}     | ${new TypeError("x is not a function")}
    ${"an unknown code"}     | ${createFailure("main/comes-later.new", "state")}
  `("$scenario gets the general text, never the text for development", ({ error }) => {
    const shown = getShownError(error, i18n);
    expect(shown.title).toBe("Das hat nicht geklappt, und Feldspur hat nicht damit gerechnet.");
    expect(shown.title + shown.hint).not.toMatch(/Kontextstück|not a function|kommt-spaeter/);
  });

  it("follows the UI language", () => {
    setLocale("en");
    expect(getShownError(new Error("x"), i18n).title).toBe("That did not work, and Feldspur did not expect it.");
  });
});

describe("details for development", () => {
  it.each`
    kind         | details
    ${"input"}   | ${false}
    ${"state"}   | ${false}
    ${"busy"}    | ${false}
    ${"missing"} | ${false}
    ${"outside"} | ${true}
    ${"bug"}     | ${true}
  `("kind $kind: details $details", ({ kind, details }) => {
    expect(getShownError(createFailure("main/open-project.noProject", kind), i18n).details !== null).toBe(details);
  });

  it("name code, module, channel, values and the raw text", () => {
    const shown = getShownError(
      createFailure("main/project-lifecycle.cannotOpen", "outside", { file: "Zoo.feldspur", problem: "empty" }),
      i18n,
    );
    expect(shown.details).toContain("code: main/project-lifecycle.cannotOpen");
    expect(shown.details).toContain("origin: main/project-lifecycle");
    expect(shown.details).toContain("channel: session:update");
    expect(shown.details).toContain('params: {"file":"Zoo.feldspur","problem":"empty"}');
    expect(shown.details).toContain("message: main/project-lifecycle.cannotOpen roh");
  });

  it.each`
    problemValues                                                       | hint
    ${{ problem: "truncated", sizeBytes: 100, expectedSizeBytes: 200 }} | ${"Die Datei ist unvollständig. Vermutlich wurde eine Kopie oder Übertragung abgebrochen."}
    ${{ problem: "readOnly" }}                                          | ${"Die Datei oder ihr Ordner ist schreibgeschützt. Heb den Schreibschutz auf und versuch es dann erneut."}
    ${{ problem: "newerVersion" }}                                      | ${"Die Projektdatei stammt aus einer neueren Feldspur-Version."}
  `(
    "word the problem of a project file the main process names as $problemValues.problem",
    ({ problemValues, hint }) => {
      const shown = getShownError(
        createFailure("main/project-lifecycle.cannotOpen", "outside", { file: "Zoo.feldspur", ...problemValues }),
        i18n,
      );
      expect([shown.title, shown.hint]).toEqual(["„Zoo.feldspur“ lässt sich nicht öffnen.", hint]);
    },
  );

  it("show the whole cause chain, link by link", () => {
    const disk = Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
    const error = restoreFromWire(
      toWire(
        new FeldspurError({
          code: "main/project-lifecycle.cannotOpen",
          origin: "main/project-lifecycle",
          kind: "outside",
          params: { file: "Zoo.feldspur", problem: "empty" },
          cause: new Error("ffmpeg exited with 1", { cause: disk }),
        }),
      ),
    );
    const details = getShownError(error, i18n).details!;
    expect(details).toMatch(/cause: Error: ffmpeg exited with 1\n(.*\n)*cause: Error \[ENOSPC\]: ENOSPC: no space/);
  });
});

describe("Aggregate errors", () => {
  const createCollectedError = () =>
    restoreFromWire({
      code: "main/ipc/sessions.filesSkipped",
      origin: "main/ipc/sessions",
      kind: "outside",
      params: { count: 2, total: 40 },
      message: "main/ipc/sessions.filesSkipped roh",
      errors: [
        {
          code: "media/import.fileUnreadable",
          origin: "media/import",
          kind: "outside",
          params: { fileName: "ZOOM0007.WAV" },
          message: "media/import.fileUnreadable roh",
          cause: { name: "Error", message: "EACCES: permission denied", code: "EACCES" },
        },
        {
          code: "media/import.folderUnreadable",
          origin: "media/import",
          kind: "outside",
          params: { folderName: "Kamera 2" },
          message: "media/import.folderUnreadable roh",
        },
      ],
    });

  it("names how many out of how many, and each individual error with its own sentence", () => {
    const shown = getShownError(createCollectedError(), i18n);
    expect(shown.title).toBe("2 von 40 Dateien ließen sich nicht einsammeln.");
    expect(shown.individualErrors.map((part) => part.title)).toEqual([
      "ZOOM0007.WAV: Die Datei ließ sich nicht lesen.",
      "Kamera 2: Der Ordner ließ sich nicht öffnen.",
    ]);
    expect(shown.details).toContain("--- Einzelfehler 1 von 2 ---");
    expect(shown.details).toContain("cause: Error [EACCES]: EACCES: permission denied");
  });

  it("counts correctly in the singular and in English", () => {
    const one = restoreFromWire({ ...toWire(createCollectedError()), params: { count: 1, total: 3 } });
    expect(getShownError(one, i18n).title).toBe("Eine von 3 Dateien ließ sich nicht einsammeln.");
    setLocale("en");
    expect(getShownError(one, i18n).title).toBe("One of 3 files could not be collected.");
  });

  it("shows the individual errors as a list below the sentence", async () => {
    const host = await show(createCollectedError());
    const items = [...host.querySelectorAll("li")].map((li) => li.getAttribute("data-error-code"));
    expect(items).toEqual(["media/import.fileUnreadable", "media/import.folderUnreadable"]);
  });
});

describe("Message", () => {
  it("shows only the sentence for an input error", async () => {
    const host = await show(createFailure("main/session.titleEmpty", "input"));
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Der Titel darf nicht leer sein.");
    expect(host.querySelector("details")).toBeNull();
  });

  it("offers the details for copying when something unexpected happens", async () => {
    const copyText = vi.fn(async () => {});
    const host = await show(createBugError("main/context", "Unknown context item: k-17"), { copyText });
    // When: someone copies the details
    const copyButton = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "Einzelheiten kopieren",
    )!;
    await act(async () => copyButton.click());
    // Then: the block for development lands on the clipboard, and the message confirms it
    expect(copyText).toHaveBeenCalledWith(expect.stringContaining("origin: main/context"));
    expect(copyText).toHaveBeenCalledWith(expect.stringContaining("Unknown context item: k-17"));
    // And: “Kopiert” is shown next to the button and is announced to screen readers
    expect(host.querySelector("details")?.textContent).toContain("Kopiert");
    expect(document.querySelector("[data-announcer]")?.textContent).toBe("Kopiert");
  });
});

describe("bridge", () => {
  it("turns what a call throws back into the error from the main process", async () => {
    const wire = {
      code: "main/open-project.noProject",
      origin: "main/open-project",
      kind: "state" as const,
      params: {},
      message: "main/open-project.noProject",
    };
    const api = addErrorRevival(
      createMockPlatform({
        getCurrentProject: () =>
          Promise.reject(new Error(`Error invoking remote method: Error: feldspur-error:${JSON.stringify(wire)}`)),
        getPathForFile: () => {
          throw new Error("no path");
        },
      }),
    );
    await expect(api.getCurrentProject()).rejects.toMatchObject({ code: "main/open-project.noProject", kind: "state" });
    // Anything foreign, even if thrown immediately, becomes an unexpected error from the bridge
    expect(() => api.getPathForFile(new File([], "a"))).toThrow(
      expect.objectContaining({ code: "unexpected", origin: "renderer/platform" }),
    );
    expect(reviveError("kaputt")).toMatchObject({ code: "unexpected", kind: "bug" });
  });
});

/** All codes from the `defineErrors` calls in the app's code. */
function getDefinedCodes(): string[] {
  const codes: string[] = [];
  const walk = (folder: string) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.tsx?$/.test(entry.name)) {
        const text = readFileSync(path, "utf8");
        for (const block of text.matchAll(/defineErrors\(\s*"([^"]+)",\s*\{([\s\S]*?)\n\}\);/g)) {
          for (const name of block[2]!.matchAll(/^\s{2}(\w+):/gm)) codes.push(`${block[1]}.${name[1]}`);
        }
      }
    }
  };
  for (const folder of ["packages/core/src", "packages/media/src", "apps/desktop/src"]) walk(join(root, folder));
  return codes.sort();
}

/** Mounts the message for an error and returns its element. */
async function show(error: unknown, calls: Partial<Platform> = {}) {
  const host = document.createElement("div");
  const tree: ReactNode = (
    <PlatformProvider platform={createMockPlatform(calls)} queryClient={createQueryClient()}>
      <I18nRoot>
        <ErrorNote error={error} />
      </I18nRoot>
    </PlatformProvider>
  );
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(tree));
  return host;
}

function createFailure(code: string, kind: ErrorKind, params: Record<string, string | number> = {}) {
  return restoreFromWire({
    code,
    origin: code.split(".")[0]!,
    kind,
    params,
    message: `${code} roh`,
    channel: "session:update",
  });
}
