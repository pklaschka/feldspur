/**
 * The answers of the main process the gallery shows in the room “Vorschau” (`renderer/gallery/preview-fixture*.json`):
 * they must be what `getSessionPreview` answers today, and hold what the designs show.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  ONE_DEVICE_SESSION_PREVIEW,
  SESSION_PREVIEW,
  SESSION_PREVIEW_SKIPPING_GAPS,
  SESSION_PREVIEW_STAND_INS,
  UNDATED_SESSION_PREVIEW,
} from "../src/renderer/gallery/previewFixture.ts";
import { createSessionPreviewFixtures } from "../../../scripts/gallery-preview-fixture.ts";

const currentFixtures = createSessionPreviewFixtures();

describe("The preview in the gallery", () => {
  it.each`
    fileName                                | sessionPreview
    ${"preview-fixture.json"}               | ${SESSION_PREVIEW}
    ${"preview-fixture-skipping-gaps.json"} | ${SESSION_PREVIEW_SKIPPING_GAPS}
    ${"preview-fixture-undated.json"}       | ${UNDATED_SESSION_PREVIEW}
    ${"preview-fixture-one-device.json"}    | ${ONE_DEVICE_SESSION_PREVIEW}
  `("$fileName is up to date (otherwise: vpx scripts/gallery-preview-fixture.ts)", ({ fileName, sessionPreview }) => {
    expect(sessionPreview).toEqual(currentFixtures[fileName as string]);
  });

  it("runs as long as in the designs, 09:57 to 13:42", () => {
    const { shots, durationMs } = SESSION_PREVIEW.montagePreview;
    expect(durationMs).toBe(Temporal.Duration.from({ hours: 3, minutes: 45 }).total("milliseconds"));
    expect(shots[0]!.startPlainDateTimeMs).toBe(Date.UTC(2026, 8, 14, 9, 57));
  });

  it("answers the room with the cut it asks for", async () => {
    const { getSessionPreview } = SESSION_PREVIEW_STAND_INS;
    expect(await getSessionPreview("session-1", false)).toBe(SESSION_PREVIEW);
    expect(await getSessionPreview("session-1", true)).toBe(SESSION_PREVIEW_SKIPPING_GAPS);
  });
});
