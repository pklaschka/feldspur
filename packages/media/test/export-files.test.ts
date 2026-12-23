/**
 * The files of an export by kind (`packages/media/src/export-files.ts`, `export-plan.ts`): which name belongs to which
 * row of the list in the room “Ausgabe”, and which rows the settings choose.
 */
import { ExportDefaults, ProjectStore } from "@feldspur/core";
import { describe, expect, it } from "vite-plus/test";
import { EXPORT_FILE_KINDS, getExportFileKind } from "../src/export-files.ts";
import { planExportFiles } from "../src/export-plan.ts";

describe("kinds of the files of an export", () => {
  it.each`
    fileName                                                  | kind
    ${"Feldtag_2026-09-14_Testmarkt.docx"}                    | ${"sessionTranscript"}
    ${"Feldtag_2026-09-14_Testmarkt_Variablen.xlsx"}          | ${"documentVariables"}
    ${"Feldtag_2026-09-14_Testmarkt_Begleitprotokoll.csv"}    | ${"companionLog"}
    ${"Feldtag_2026-09-14_Testmarkt_Episoden.mp4"}            | ${"montageVideo"}
    ${"Feldtag_2026-09-14_Testmarkt.html"}                    | ${"viewer"}
    ${"LIESMICH.html"}                                        | ${"readme"}
    ${"Feldtag_2026-09-14_Testmarkt_Aenderungsprotokoll.csv"} | ${"changeLog"}
    ${"manifest-sha256.txt"}                                  | ${"checksumList"}
    ${"ro-crate-metadata.json"}                               | ${"roCrate"}
    ${"Originale/"}                                           | ${"originals"}
    ${"Originale/Kamera/V-01_C0001.MP4"}                      | ${"originals"}
    ${"Marktstudie.feldspur"}                                 | ${"originals"}
    ${"Feldtag_2026-09-14_Testmarkt_Resolve.fcpxml"}          | ${"editList"}
    ${"eigene-notiz.txt"}                                     | ${null}
  `("$fileName is $kind", ({ fileName, kind }) => {
    expect(getExportFileKind(fileName)).toBe(kind);
  });
});

describe("plan of the next export", () => {
  const getChosenKinds = (patch: Partial<ExportDefaults> = {}) => {
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14" }).id;
    const plannedExportFiles = planExportFiles(store, sessionId, {
      settings: ExportDefaults.parse(patch),
      lastExport: null,
      sessionOutputDir: null,
    });
    store.close();
    // Every kind has its row, in the order of the list
    expect(plannedExportFiles.map((plannedFile) => plannedFile.kind)).toEqual(Object.keys(EXPORT_FILE_KINDS));
    return plannedExportFiles.filter((plannedFile) => plannedFile.isChosen).map((plannedFile) => plannedFile.kind);
  };

  it("contains by default everything except metadata, originals and edit list", () => {
    expect(getChosenKinds()).toEqual([
      "sessionTranscript",
      "documentVariables",
      "companionLog",
      "montageVideo",
      "viewer",
      "readme",
      "changeLog",
      "checksumList",
    ]);
  });

  it("leaves out the viewer together with the montage video", () => {
    expect(getChosenKinds({ video: false, readme: false, changeLog: false, manifest: false })).toEqual([
      "sessionTranscript",
      "documentVariables",
      "companionLog",
    ]);
  });
});
