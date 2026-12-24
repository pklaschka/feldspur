// @vitest-environment happy-dom
/**
 * “Erweiterte Tonspurkontrolle” (advanced audio track control) of the exported HTML file
 * (`packages/media/src/viewer/runtime.ts`): which video it takes for its own. In the app's DOM stand-in, because the
 * viewer's script runs in a browser.
 */
import { ProjectStore } from "@feldspur/core";
import { createSessionTranscript, getViewerParts } from "@feldspur/media";
import { runViewer } from "@feldspur/media/viewer-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Mp4AudioInfo, Mp4AudioTrack } from "../../../packages/media/src/viewer/mp4-audio.ts";
import { stubHighlights } from "./stand-in-highlights.ts";

const AUDIO_TRACK: Mp4AudioTrack = {
  index: 0,
  trackId: 2,
  title: "Mischung aller Geräte",
  codec: "mp4a.40.2",
  config: null,
  sampleRate: 48_000,
  channels: 2,
  offsets: new Float64Array(),
  sizes: new Uint32Array(),
  times: new Float64Array(),
  durations: new Float64Array(),
};

/** The page of an exported HTML file in the document, from a session without material. */
function getPageHtml(): string {
  const store = ProjectStore.open(":memory:");
  const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
  const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "realtime" });
  store.close();
  return getViewerParts(sessionTranscript, { mediaFileName: "Wochenmarkt.mp4", stills: new Map() }).body;
}

/** Starts the script of the page for a montage of one minute with two audio tracks and grants access to such a video. */
async function grantVideo(comment: string, durationSeconds = 60): Promise<boolean> {
  document.body.innerHTML = getPageHtml();
  const viewerDataElement = document.getElementById("feldspur-daten")!;
  const viewerData = JSON.parse(viewerDataElement.textContent) as Record<string, unknown>;
  Object.assign(viewerData, {
    montageId: "FS-AAAA-BBBB-CCCC",
    durationMs: 60_000,
    audio: ["Mischung aller Geräte", "Audiorekorder"],
  });
  viewerDataElement.textContent = JSON.stringify(viewerData);
  const info: Mp4AudioInfo = { durationSeconds, trackCount: 3, comment, audio: [AUDIO_TRACK, AUDIO_TRACK] };
  runViewer(() => Promise.resolve(info));
  const { grant } = (window as unknown as { feldspur: { grant: (file: File, handle: null) => Promise<boolean> } })
    .feldspur;
  return grant(new File([], "Markt.mp4"), null);
}

beforeEach(() => {
  stubHighlights();
  vi.stubGlobal("AudioDecoder", { isConfigSupported: () => Promise.resolve({ supported: true }) });
  vi.stubGlobal(
    "AudioContext",
    class {
      destination = {};
      createGain = () => ({ gain: { value: 1 }, connect: () => {} });
      close = () => Promise.resolve();
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("Viewer: which video “Erweiterte Tonspurkontrolle” takes", () => {
  it.each`
    video                               | comment                                                                | seconds | isTaken
    ${"its own"}                        | ${"Feldspur-Montage, Montage-ID FS-AAAA-BBBB. Quellen: Ton.wav."}      | ${60}   | ${true}
    ${"one re-encoded without comment"} | ${""}                                                                  | ${60}   | ${true}
    ${"one with a comment of its own"}  | ${"Verkleinert für den Vortrag"}                                       | ${60}   | ${true}
    ${"one of another session"}         | ${"Feldspur-Montage, Montage-ID FS-DDDD-EEEE. Quellen: Ton.wav."}      | ${60}   | ${false}
    ${"one that only cites its ID"}     | ${"Feldspur-Montage, Montage-ID FS-DDDD-EEEE. Quellen: FS-AAAA-BBBB."} | ${60}   | ${false}
    ${"one from before the ID"}         | ${"Feldspur-Montage. Quellen: Ton.wav."}                               | ${60}   | ${false}
    ${"one of another length"}          | ${""}                                                                  | ${90}   | ${false}
  `("$video: $isTaken", async ({ comment, seconds, isTaken }) => {
    expect(await grantVideo(comment, seconds)).toBe(isTaken);
    expect(document.getElementById("track-control-error")!.hidden).toBe(isTaken);
  });

  it("says of a video of another session by which montage ID it differs", async () => {
    // When
    await grantVideo("Feldspur-Montage, Montage-ID FS-DDDD-EEEE. Quellen: Ton.wav.");
    // Then
    const getText = (id: string) => document.getElementById(id)!.textContent;
    expect(getText("track-control-error-heading")).toBe("Das ist ein anderes Video.");
    expect(getText("track-control-chosen-file")).toBe("Markt.mp4 · 0:01:00 · 2 Tonspuren · Montage-ID FS-DDDD-EEEE");
    expect(getText("track-control-expected-file")).toBe(
      "Wochenmarkt.mp4 · 0:01:00 · 2 Tonspuren · Montage-ID FS-AAAA-BBBB",
    );
  });
});
