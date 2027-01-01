/**
 * The answers of the main process the gallery shows in the room “Vorschau” (`renderer/gallery/preview-fixture*.json`):
 * they must be what `getSessionPreview` answers today, and hold what the designs show.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  ONE_DEVICE_SESSION_PREVIEW,
  PARALLEL_VIDEOS_SESSION_PREVIEW,
  SESSION_PREVIEW,
  SESSION_PREVIEW_BY_EPISODES,
  SESSION_PREVIEW_STAND_INS,
  SILENT_RECORDING_SESSION_PREVIEW,
  UNDATED_SESSION_PREVIEW,
} from "../../../../src/renderer/gallery/preview/preview-fixture.ts";
import { createSessionPreviewFixtures } from "../../../../../../scripts/gallery-preview-fixture.ts";

const currentFixtures = createSessionPreviewFixtures();

describe("The preview in the gallery", () => {
  it.each`
    fileName                                   | sessionPreview
    ${"preview-fixture.json"}                  | ${SESSION_PREVIEW}
    ${"preview-fixture-by-episodes.json"}      | ${SESSION_PREVIEW_BY_EPISODES}
    ${"preview-fixture-undated.json"}          | ${UNDATED_SESSION_PREVIEW}
    ${"preview-fixture-one-device.json"}       | ${ONE_DEVICE_SESSION_PREVIEW}
    ${"preview-fixture-silent-recording.json"} | ${SILENT_RECORDING_SESSION_PREVIEW}
    ${"preview-fixture-parallel-videos.json"}  | ${PARALLEL_VIDEOS_SESSION_PREVIEW}
  `(
    "$fileName is up to date (otherwise: vpx --import ./scripts/raw-imports.mjs --import ./scripts/electron-stand-in.mjs scripts/gallery-preview-fixture.ts)",
    ({ fileName, sessionPreview }) => {
      expect(sessionPreview).toEqual(currentFixtures[fileName as string]);
    },
  );

  it("runs as long as in the designs, 09:57 to 13:42", () => {
    const { shots, durationMs } = SESSION_PREVIEW.montagePreview;
    expect(durationMs).toBe(Temporal.Duration.from({ hours: 3, minutes: 45 }).total("milliseconds"));
    expect(shots[0]!.startPlainDateTimeMs).toBe(Date.UTC(2026, 8, 14, 9, 57));
  });

  it("names the days with the time span of the session only where it runs past midnight", () => {
    const getSessionRange = ({ bodyHtml }: { bodyHtml: string }) =>
      /id="session-range"[^>]*>([^<]*)</.exec(bodyHtml)![1];
    expect(getSessionRange(SESSION_PREVIEW)).toBe("09:57 – 13:42\u00a0Uhr");
    expect(getSessionRange(PARALLEL_VIDEOS_SESSION_PREVIEW)).toBe("14.09.\u00a023:30 – 15.09.\u00a000:30\u00a0Uhr");
  });

  it("writes diary lines without “Volltext:”, and still names short forms and margin notes", () => {
    expect(SESSION_PREVIEW.bodyHtml).not.toContain("Volltext:");
    expect(SESSION_PREVIEW.bodyHtml).toContain("Kurzform: Erste Runde");
    expect(SESSION_PREVIEW.bodyHtml).toContain("Randnotiz: Standplan besorgen!");
  });

  it("answers the room with the cut it asks for", async () => {
    const { getSessionPreview } = SESSION_PREVIEW_STAND_INS;
    expect(await getSessionPreview("session-1", "realtime")).toBe(SESSION_PREVIEW);
    expect(await getSessionPreview("session-1", "episodes")).toBe(SESSION_PREVIEW_BY_EPISODES);
  });
});
