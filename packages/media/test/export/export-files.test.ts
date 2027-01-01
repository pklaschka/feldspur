/**
 * The files of an export by kind (`packages/media/src/export/export-files.shared.ts`, `export-plan.ts`): which name belongs to which
 * row of the list in the room “Ausgabe”, and which rows the settings choose.
 */
import { ProjectExportDefaults, ProjectStore } from "@feldspur/core";
import { describe, expect, it } from "vite-plus/test";
import { planExportFiles } from "../../src/export/export-plan.ts";
import { EXPORT_FILE_KINDS, getExportFileKind } from "../../src/export/export-files.shared.ts";

describe("kinds of the files of an export", () => {
  it.each`
    fileName                                          | exportFileKind
    ${"2026-09-14_Testmarkt.docx"}                    | ${"sessionTranscript"}
    ${"2026-09-14_Testmarkt_Variablen.xlsx"}          | ${"documentVariables"}
    ${"2026-09-14_Testmarkt_Begleitprotokoll.csv"}    | ${"companionLog"}
    ${"2026-09-14_Testmarkt_Episoden.mp4"}            | ${"montageVideo"}
    ${"2026-09-14_Testmarkt.html"}                    | ${"viewer"}
    ${"LIESMICH.html"}                                | ${"readme"}
    ${"2026-09-14_Testmarkt_Aenderungsprotokoll.csv"} | ${"changeLog"}
    ${"manifest-sha256.txt"}                          | ${"checksumList"}
    ${"ro-crate-metadata.json"}                       | ${"roCrate"}
    ${"Originale/"}                                   | ${"originals"}
    ${"Originale/Kamera/V-01_C0001.MP4"}              | ${"originals"}
    ${"Marktstudie.feldspur"}                         | ${"originals"}
    ${"2026-09-14_Testmarkt_Resolve.fcpxml"}          | ${"editList"}
    ${"eigene-notiz.txt"}                             | ${null}
  `("$fileName is $exportFileKind", ({ fileName, exportFileKind }) => {
    expect(getExportFileKind(fileName)).toBe(exportFileKind);
  });
});

describe("plan of the next export", () => {
  const getChosenExportFileKinds = (patch: Partial<ProjectExportDefaults> = {}) => {
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14" }).id;
    const plannedExportFiles = planExportFiles(store, sessionId, {
      exportSettings: ProjectExportDefaults.parse(patch),
      lastExport: null,
      sessionExportFolder: null,
    });
    store.close();
    // Every kind has its row, in the order of the list
    expect(plannedExportFiles.map((plannedFile) => plannedFile.exportFileKind)).toEqual(Object.keys(EXPORT_FILE_KINDS));
    return plannedExportFiles
      .filter((plannedFile) => plannedFile.isChosen)
      .map((plannedFile) => plannedFile.exportFileKind);
  };

  it("contains by default everything except metadata, originals and edit list", () => {
    expect(getChosenExportFileKinds()).toEqual([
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
    expect(getChosenExportFileKinds({ video: false, readme: false, changeLog: false, manifest: false })).toEqual([
      "sessionTranscript",
      "documentVariables",
      "companionLog",
    ]);
  });
});
