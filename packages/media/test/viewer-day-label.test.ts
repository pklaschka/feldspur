/**
 * The day above the times of the session transcript in the viewer (`src/viewer/session-transcript-entry-html.ts`): a
 * session that runs past midnight names it at the first line of each day. With a project in memory, without media
 * files.
 */
import { ProjectStore } from "@feldspur/core";
import { describe, expect, it } from "vite-plus/test";
import { createSessionTranscript } from "../src/session-transcript/session-transcript.ts";
import { getViewerParts } from "../src/viewer/html.ts";

describe("the day in the session transcript", () => {
  it.each`
    app      | where
    ${true}  | ${"the app's preview"}
    ${false} | ${"the exported file"}
  `("stands at the first line of each day when the session runs past midnight, in $where", ({ app }) => {
    const bodyHtml = getBodyHtml(Date.UTC(2026, 8, 14, 23, 45), app as boolean);
    expect(getDayTexts(bodyHtml)).toEqual(["14.09.", "15.09."]);
    // And: the button that jumps there says it, too
    expect(bodyHtml).toContain('aria-label="Zu 15.09. 00:15:00\u00a0Uhr springen"');
  });

  it("is left out while nobody knows the session's date, in the timeline and the facts too", () => {
    // Given: a recording past midnight that is placed only by a time of day typed before the day was known
    const bodyHtml = getBodyHtml(Date.UTC(2026, 8, 14, 23, 45), true, { isDateUnknown: true });
    // Then
    expect(getDayTexts(bodyHtml)).toEqual([]);
    expect(bodyHtml).toContain("23:45 – 00:25");
    expect(bodyHtml).not.toContain("14.09.");
  });

  it("is left out of a session on a single day", () => {
    expect(getDayTexts(getBodyHtml(Date.UTC(2026, 8, 14, 10, 0), true))).toEqual([]);
  });
});

/** The session transcript of a recording of 40 minutes from this moment on, with one line said after 30, as HTML. */
function getBodyHtml(startPlainDateTimeMs: number, app: boolean, { isDateUnknown = false } = {}): string {
  const store = ProjectStore.open(":memory:");
  const sessionId = store.addSession({
    title: "Nacht",
    date: "2026-09-14",
    isDateFollowingMaterial: isDateUnknown,
    isDateUnknown,
  }).id;
  const device = store.addDevice({ sessionId, label: "Rekorder" });
  const recording = store.addSource({
    sessionId,
    deviceId: device.id,
    originalPath: "/x",
    sizeBytes: 1,
    metadata: {},
    sourceKind: "audio",
    fileName: "REC.m4a",
    sha256: "1".padStart(64, "0"),
    durationMs: 40 * 60_000,
  });
  store.addEvidence({
    evidenceKind: "metadata",
    clock: "device",
    uncertaintyMs: 1000,
    detail: "Metadaten",
    sourceId: recording.id,
    plainDateTimeMs: startPlainDateTimeMs,
    isDateUnknown,
  });
  store.addTranscriptLine({ sourceId: recording.id, atMediaMs: 30 * 60_000, speaker: "B1", text: "Gute Nacht." });
  const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "realtime" });
  store.close();
  return getViewerParts(sessionTranscript, { mediaFileName: "x.mp4", stills: new Map(), app }).body;
}

function getDayTexts(bodyHtml: string) {
  return [...bodyHtml.matchAll(/<span class="line-day">([^<]*)<\/span>/g)].map(([, dayText]) => dayText);
}
