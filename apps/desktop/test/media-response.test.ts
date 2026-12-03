/**
 * Serving original files to the UI (`apps/desktop/src/main/media-response.ts`): allowed file types and ranges, so audio
 * and video can be seeked.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vite-plus/test";
import { fileResponse, mediaType, parseRange } from "../src/main/media-response.ts";

const dir = mkdtempSync(join(tmpdir(), "feldspur-media-"));
const file = join(dir, "x.m4a");
writeFileSync(file, Buffer.from("0123456789"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("Originale ausliefern", () => {
  it.each`
    datei                 | typ
    ${"C0001.MP4"}        | ${"video/mp4"}
    ${"ZOOM0001.m4a"}     | ${"audio/mp4"}
    ${"Tagebuch.jpg"}     | ${"image/jpeg"}
    ${"projekt.feldspur"} | ${null}
  `("$datei is served as $typ", ({ datei, typ }) => {
    expect(mediaType(datei)).toBe(typ);
  });

  it("does not serve unknown types (415)", () => {
    expect(fileResponse(file, "notizen.txt", null).status).toBe(415);
  });

  it.each`
    kopf            | bereich      | fall
    ${null}         | ${null}      | ${"ohne Range: ganze Datei"}
    ${"bytes=2-5"}  | ${[2, 5]}    | ${"von–bis"}
    ${"bytes=7-"}   | ${[7, 9]}    | ${"ab Stelle bis Ende"}
    ${"bytes=-3"}   | ${[7, 9]}    | ${"die letzten 3 Bytes"}
    ${"bytes=5-99"} | ${[5, 9]}    | ${"über das Ende hinaus, gekürzt"}
    ${"bytes=12-"}  | ${"invalid"} | ${"Beginn hinter dem Ende"}
    ${"items=1-2"}  | ${"invalid"} | ${"andere Einheit"}
  `("range $kopf for 10 bytes: $fall", ({ kopf, bereich }) => {
    expect(parseRange(kopf, 10)).toEqual(bereich);
  });

  it("serves ranges with 206", async () => {
    // When: bytes 2–5 are requested, then 206 with exactly this range
    const r = fileResponse(file, "x.m4a", "bytes=2-5");
    expect(r.status).toBe(206);
    expect(r.headers.get("Content-Range")).toBe("bytes 2-5/10");
    expect(await r.text()).toBe("2345");
    // When: without a range, then 200 and the whole file
    const all = fileResponse(file, "x.m4a", null);
    expect(all.status).toBe(200);
    expect(all.headers.get("Accept-Ranges")).toBe("bytes");
    expect(await all.text()).toBe("0123456789");
    // When: beyond the end, then 416
    expect(fileResponse(file, "x.m4a", "bytes=20-").status).toBe(416);
  });
});
