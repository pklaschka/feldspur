/**
 * The session's id in the files of an export (`packages/media/src/export/export-identity.ts`): both Office files carry it, and
 * a folder tells by them which session it was exported from.
 */
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createSessionTranscriptDocx } from "../../src/export/documents/docx.ts";
import { getExportSessionIds, getSessionProperty } from "../../src/export/export-identity.ts";
import { createSessionTranscript } from "../../src/session-transcript/session-transcript.ts";
import { createXlsx } from "../../src/export/documents/xlsx.ts";

describe("which session an export comes from", () => {
  const BASE_NAME = "2026-09-14_Wochenmarkt";
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-identity-"));
  });
  afterEach(() => rmSync(folder, { recursive: true, force: true }));

  it("stands in the session transcript, without anything about the persons", async () => {
    // Given
    const store = ProjectStore.open(":memory:");
    const sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14" }).id;
    const docx = await createSessionTranscriptDocx(createSessionTranscript(store, sessionId), {
      isMontageVideoIncluded: true,
      mediaFileName: "Wochenmarkt.mp4",
      stills: new Map(),
    });
    store.close();
    // When
    writeFileSync(join(folder, `${BASE_NAME}.docx`), docx);
    // Then
    expect(getExportSessionIds(folder, BASE_NAME)).toEqual(new Set([sessionId]));
  });

  it("stands in the document variables", () => {
    writeFileSync(
      join(folder, `${BASE_NAME}_Variablen.xlsx`),
      createXlsx([["Ort"]], "Tabelle1", [getSessionProperty("s-1")]),
    );
    expect(getExportSessionIds(folder, BASE_NAME)).toEqual(new Set(["s-1"]));
  });

  it("names both sessions if the files come from different ones", () => {
    // Given: document variables of one session, and a document of another under the same name
    const createFile = (sessionId: string) => createXlsx([["Ort"]], "Tabelle1", [getSessionProperty(sessionId)]);
    writeFileSync(join(folder, `${BASE_NAME}_Variablen.xlsx`), createFile("s-1"));
    writeFileSync(join(folder, `${BASE_NAME}.docx`), createFile("s-2"));
    // Then
    expect(getExportSessionIds(folder, BASE_NAME)).toEqual(new Set(["s-1", "s-2"]));
  });

  it("is unknown for files of an export up to v0.5.0 and for files with other names", () => {
    // Given: a file without the property, and one with it that belongs to something else
    writeFileSync(join(folder, `${BASE_NAME}_Variablen.xlsx`), createXlsx([["Ort"]]));
    const otherPath = join(folder, "Notizen.docx");
    writeFileSync(otherPath, createXlsx([["Ort"]], "Tabelle1", [getSessionProperty("s-1")]));
    copyFileSync(otherPath, join(folder, "Notizen_Variablen.xlsx"));
    // Then
    expect(getExportSessionIds(folder, BASE_NAME)).toEqual(new Set());
  });
});
