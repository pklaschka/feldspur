// @vitest-environment happy-dom
/**
 * Fehlertexte der Oberfläche (`apps/desktop/src/renderer/errors`): Zu jedem angemeldeten Fehler gibt es einen Text,
 * die Meldung zeigt ihn mit seinen Werten, und Einzelheiten erscheinen nur, wo sie weiterhelfen.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { bug, FeldspurError, fromWire, toWire, type ErrorKind } from "@feldspur/core/errors";
import { describeError, ErrorNote } from "../src/renderer/errors/index.ts";
import { TEXT_CODES } from "../src/renderer/errors/texts.ts";
import { I18nRoot, setLocale } from "../src/renderer/i18n/index.ts";
import { i18n } from "../src/renderer/i18n/locale.ts";
import { createQueryClient, fakePlatform, PlatformProvider, type Platform } from "../src/renderer/platform/index.ts";
import { reviveError, withErrors } from "../src/renderer/platform/bridge.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** Alle Kennungen aus den `defineErrors`-Aufrufen im Code der App. */
function definedCodes(): string[] {
  const codes: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.tsx?$/.test(entry.name)) {
        const text = readFileSync(path, "utf8");
        for (const block of text.matchAll(/defineErrors\(\s*"([^"]+)",\s*\{([\s\S]*?)\n\}\);/g)) {
          for (const name of block[2]!.matchAll(/^\s{2}(\w+):/gm)) codes.push(`${block[1]}.${name[1]}`);
        }
      }
    }
  };
  for (const dir of ["packages/core/src", "packages/media/src", "apps/desktop/src"]) walk(join(root, dir));
  return codes.sort();
}

/** Hängt die Meldung zu einem Fehler ein und gibt ihr Element zurück. */
async function show(error: unknown, calls: Partial<Platform> = {}) {
  const host = document.createElement("div");
  const tree: ReactNode = (
    <PlatformProvider platform={fakePlatform(calls)} queryClient={createQueryClient()}>
      <I18nRoot>
        <ErrorNote error={error} />
      </I18nRoot>
    </PlatformProvider>
  );
  await act(async () => createRoot(host).render(tree));
  return host;
}

const failure = (code: string, kind: ErrorKind, params: Record<string, string | number> = {}) =>
  fromWire({ code, origin: code.split(".")[0]!, kind, params, message: `${code} roh`, channel: "session:update" });

beforeEach(() => setLocale("de"));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("Texte zu den Kennungen", () => {
  it("hat zu jedem angemeldeten Fehler einen Text und keinen zu viel", () => {
    const defined = definedCodes();
    expect(defined.length).toBeGreaterThan(100);
    expect([...TEXT_CODES].sort()).toEqual(defined);
  });

  it.each`
    kennung                                  | werte                        | titel                                               | hinweis
    ${"main/session.dateFormat"}             | ${{ given: "12.3." }}        | ${"Datum bitte als JJJJ-MM-TT, nicht „12.3.“."}     | ${null}
    ${"main/ipc/sessions.deleteWhileImport"} | ${{}}                        | ${"In diesen Einsatz wird gerade eingesammelt."}    | ${"Bitte warten oder abbrechen, dann löschen."}
    ${"main/sources.hasDiaryEntries"}        | ${{ label: "F3", count: 1 }} | ${"F3 hat einen Tagebucheintrag."}                  | ${"Bitte erst die Einträge löschen, dann als Foto behandeln."}
    ${"main/sources.hasDiaryEntries"}        | ${{ label: "F3", count: 4 }} | ${"F3 hat 4 Tagebucheinträge."}                     | ${"Bitte erst die Einträge löschen, dann als Foto behandeln."}
    ${"media/write-check.fileOpenElsewhere"} | ${{ file: "Tag.docx" }}      | ${/^„Tag.docx“ ist noch in einem anderen Programm/} | ${"Bitte dort schließen und erneut ausgeben."}
  `("$kennung mit $werte liest sich als „$titel“", ({ kennung, werte, titel, hinweis }) => {
    const shown = describeError(failure(kennung, "state", werte), i18n);
    expect(shown.title).toMatch(titel);
    expect(shown.hint).toBe(hinweis);
  });

  it.each`
    fall                         | fehler
    ${"bug() aus einem Modul"}   | ${bug("main/context", "Unbekanntes Kontextstück")}
    ${"ein fremder Error"}       | ${new TypeError("x is not a function")}
    ${"eine unbekannte Kennung"} | ${failure("main/kommt-spaeter.neu", "state")}
  `("$fall bekommt den allgemeinen Text, nie den Text für die Entwicklung", ({ fehler }) => {
    const shown = describeError(fehler, i18n);
    expect(shown.title).toBe("Das hat nicht geklappt, und Feldspur hat nicht damit gerechnet.");
    expect(shown.title + shown.hint).not.toMatch(/Kontextstück|not a function|kommt-spaeter/);
  });

  it("folgt der Sprache der Oberfläche", () => {
    setLocale("en");
    expect(describeError(new Error("x"), i18n).title).toBe("That did not work, and Feldspur did not expect it.");
  });
});

describe("Einzelheiten für die Entwicklung", () => {
  it.each`
    art          | einzelheiten
    ${"input"}   | ${false}
    ${"state"}   | ${false}
    ${"busy"}    | ${false}
    ${"missing"} | ${false}
    ${"outside"} | ${true}
    ${"bug"}     | ${true}
  `("Art $art: Einzelheiten $einzelheiten", ({ art, einzelheiten }) => {
    expect(describeError(failure("main/state.noProject", art), i18n).details !== null).toBe(einzelheiten);
  });

  it("nennen Kennung, Modul, Kanal, Werte und den rohen Text", () => {
    const shown = describeError(
      failure("main/state.cannotOpen", "outside", { file: "Zoo.feldspur", problem: "" }),
      i18n,
    );
    expect(shown.details).toContain("code: main/state.cannotOpen");
    expect(shown.details).toContain("origin: main/state");
    expect(shown.details).toContain("channel: session:update");
    expect(shown.details).toContain('params: {"file":"Zoo.feldspur","problem":""}');
    expect(shown.details).toContain("message: main/state.cannotOpen roh");
  });

  it("zeigen die ganze Ursachenkette, Glied für Glied", () => {
    const disk = Object.assign(new Error("ENOSPC: no space left on device"), { code: "ENOSPC" });
    const error = fromWire(
      toWire(
        new FeldspurError({
          code: "main/state.cannotOpen",
          origin: "main/state",
          kind: "outside",
          params: { file: "Zoo.feldspur", problem: "" },
          cause: new Error("ffmpeg beendet mit 1", { cause: disk }),
        }),
      ),
    );
    const details = describeError(error, i18n).details!;
    expect(details).toMatch(/cause: Error: ffmpeg beendet mit 1\n(.*\n)*cause: Error \[ENOSPC\]: ENOSPC: no space/);
  });
});

describe("Sammelfehler", () => {
  const collected = () =>
    fromWire({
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

  it("nennt, wie viele von wie vielen, und jeden Einzelfehler mit eigenem Satz", () => {
    const shown = describeError(collected(), i18n);
    expect(shown.title).toBe("2 von 40 Dateien ließen sich nicht einsammeln.");
    expect(shown.parts.map((p) => p.title)).toEqual([
      "ZOOM0007.WAV: Die Datei ließ sich nicht lesen.",
      "Kamera 2: Der Ordner ließ sich nicht öffnen.",
    ]);
    expect(shown.details).toContain("--- Einzelfehler 1 von 2 ---");
    expect(shown.details).toContain("cause: Error [EACCES]: EACCES: permission denied");
  });

  it("zählt richtig in der Einzahl und auf Englisch", () => {
    const one = fromWire({ ...toWire(collected()), params: { count: 1, total: 3 } });
    expect(describeError(one, i18n).title).toBe("Eine von 3 Dateien ließ sich nicht einsammeln.");
    setLocale("en");
    expect(describeError(one, i18n).title).toBe("One of 3 files could not be collected.");
  });

  it("zeigt die Einzelfehler als Liste unter dem Satz", async () => {
    const host = await show(collected());
    const items = [...host.querySelectorAll("li")].map((li) => li.getAttribute("data-error-code"));
    expect(items).toEqual(["media/import.fileUnreadable", "media/import.folderUnreadable"]);
  });
});

describe("Meldung", () => {
  it("zeigt bei einer Eingabe nur den Satz", async () => {
    const host = await show(failure("main/session.titleEmpty", "input"));
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Der Titel darf nicht leer sein.");
    expect(host.querySelector("details")).toBeNull();
  });

  it("bietet bei Unerwartetem die Einzelheiten zum Kopieren an", async () => {
    const copyText = vi.fn(async () => {});
    const host = await show(bug("main/context", "Unbekanntes Kontextstück: k-17"), { copyText });
    // Wenn: jemand die Einzelheiten kopiert
    const copy = [...host.querySelectorAll("button")].find((b) => b.textContent === "Einzelheiten kopieren")!;
    await act(async () => copy.click());
    // Dann: landet der Block für die Entwicklung in der Zwischenablage, und die Meldung bestätigt es
    expect(copyText).toHaveBeenCalledWith(expect.stringContaining("origin: main/context"));
    expect(copyText).toHaveBeenCalledWith(expect.stringContaining("Unbekanntes Kontextstück: k-17"));
    expect(host.querySelector("[role=status]")?.textContent).toBe("Kopiert");
  });
});

describe("Brücke", () => {
  it("macht aus dem, was ein Aufruf wirft, wieder den Fehler aus dem Hauptprozess", async () => {
    const wire = {
      code: "main/state.noProject",
      origin: "main/state",
      kind: "state" as const,
      params: {},
      message: "main/state.noProject",
    };
    const api = withErrors(
      fakePlatform({
        currentProject: () =>
          Promise.reject(new Error(`Error invoking remote method: Error: feldspur-error:${JSON.stringify(wire)}`)),
        pathForFile: () => {
          throw new Error("kein Pfad");
        },
      }),
    );
    await expect(api.currentProject()).rejects.toMatchObject({ code: "main/state.noProject", kind: "state" });
    // Fremdes, auch sofort Geworfenes, wird ein unerwarteter Fehler aus der Brücke
    expect(() => api.pathForFile(new File([], "a"))).toThrow(
      expect.objectContaining({ code: "unexpected", origin: "renderer/platform" }),
    );
    expect(reviveError("kaputt")).toMatchObject({ code: "unexpected", kind: "bug" });
  });
});
