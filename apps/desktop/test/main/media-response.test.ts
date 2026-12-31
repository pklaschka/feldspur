/**
 * Serving original files to the UI (`apps/desktop/src/main/material/media-response.ts`): allowed file types and ranges, so audio
 * and video can be seeked.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";
import {
  createFileResponse,
  createUnreadableOriginalResponse,
  guessMediaType,
  parseRange,
} from "../../src/main/material/media-response.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-media-"));
const file = join(folder, "x.m4a");
writeFileSync(file, Buffer.from("0123456789"));
afterAll(() => rmSync(folder, { recursive: true, force: true }));

describe("Serving originals", () => {
  it.each`
    file                  | type
    ${"C0001.MP4"}        | ${"video/mp4"}
    ${"ZOOM0001.m4a"}     | ${"audio/mp4"}
    ${"Tagebuch.jpg"}     | ${"image/jpeg"}
    ${"projekt.feldspur"} | ${null}
  `("$file is served as $type", ({ file, type }) => {
    expect(guessMediaType(file)).toBe(type);
  });

  it("does not serve unknown types (415)", () => {
    expect(createFileResponse(file, "notizen.txt", null).status).toBe(415);
  });

  it("fails the request for an original that is not there, without a text the browser could take for the file", () => {
    const unreadableResponse = createUnreadableOriginalResponse();
    expect(unreadableResponse.type).toBe("error");
    expect(unreadableResponse.body).toBeNull();
  });

  it.each`
    header          | range        | scenario
    ${null}         | ${null}      | ${"without range: whole file"}
    ${"bytes=2-5"}  | ${[2, 5]}    | ${"from–to"}
    ${"bytes=7-"}   | ${[7, 9]}    | ${"from position to end"}
    ${"bytes=-3"}   | ${[7, 9]}    | ${"the last 3 bytes"}
    ${"bytes=5-99"} | ${[5, 9]}    | ${"beyond the end, truncated"}
    ${"bytes=12-"}  | ${"invalid"} | ${"Beginn hinter dem Ende"}
    ${"items=1-2"}  | ${"invalid"} | ${"andere Einheit"}
  `("range $header for 10 bytes: $scenario", ({ header, range }) => {
    expect(parseRange(header, 10)).toEqual(range);
  });

  it("serves ranges with 206", async () => {
    // When: bytes 2–5 are requested, then 206 with exactly this range
    const result = createFileResponse(file, "x.m4a", "bytes=2-5");
    expect(result.status).toBe(206);
    expect(result.headers.get("Content-Range")).toBe("bytes 2-5/10");
    expect(await result.text()).toBe("2345");
    // When: without a range, then 200 and the whole file
    const all = createFileResponse(file, "x.m4a", null);
    expect(all.status).toBe(200);
    expect(all.headers.get("Accept-Ranges")).toBe("bytes");
    expect(await all.text()).toBe("0123456789");
    // When: beyond the end, then 416
    expect(createFileResponse(file, "x.m4a", "bytes=20-").status).toBe(416);
  });
});
