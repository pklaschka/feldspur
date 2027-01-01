/**
 * Choice of the video encoder for the montage video (`pickEncoder` in `packages/media/src/montage/montage-encoder.ts`, issue
 * #252),
 * with simulated answers from ffmpeg.
 */
import { pickEncoder } from "../../src/montage/montage-encoder.ts";
import { describe, expect, it } from "vite-plus/test";
import type { MontageQuality } from "../../src/montage/layout.shared.ts";
import { DEFAULT_FORMAT } from "../../src/montage/layout.shared.ts";

describe("Choosing the encoder for the montage video (issue #252)", () => {
  it("renders with VideoToolbox for quality instead of a fixed bit rate", async () => {
    // Given: a Mac with Apple Silicon, bundled ffmpeg (VideoToolbox, otherwise only MPEG-4)
    const encoder = await pickEncoder(createEncoderList("h264_videotoolbox", "mpeg4"), createEncoderCheckRejecting());
    // Then: constant quality, no bit rate
    expect(encoder).toEqual(["-c:v", "h264_videotoolbox", "-q:v", "55"]);
  });

  it("falls back to the bit rate where VideoToolbox knows no quality level", async () => {
    // Given: an Intel Mac, ffmpeg rejects -q:v for VideoToolbox
    const encoder = await pickEncoder(
      createEncoderList("h264_videotoolbox", "mpeg4"),
      createEncoderCheckRejecting("-q:v"),
    );
    // Then: the same encoder with a bit rate that also carries busy images
    expect(encoder).toEqual(["-c:v", "h264_videotoolbox", "-b:v", "8000k"]);
  });

  it("on Windows takes the quality mode only if the computer's encoder supports it", async () => {
    expect(await pickEncoder(createEncoderList("h264_mf", "mpeg4"), createEncoderCheckRejecting())).toEqual([
      "-c:v",
      "h264_mf",
      "-rate_control",
      "quality",
      "-quality",
      "40",
    ]);
    expect(
      await pickEncoder(createEncoderList("h264_mf", "mpeg4"), createEncoderCheckRejecting("-rate_control")),
    ).toEqual(["-c:v", "h264_mf", "-b:v", "8000k"]);
  });

  it("caps OpenH264 at the bit rate and keeps it from exhausting it on calm images", async () => {
    // Given: the bundled ffmpeg on Linux
    const encoder = await pickEncoder(createEncoderList("libopenh264", "mpeg4"), createEncoderCheckRejecting());
    expect(encoder).toEqual(["-c:v", "libopenh264", "-b:v", "8000k", "-qmin", "26"]);
  });

  it("prefers libx264 where available, and falls back to MPEG-4 without H.264", async () => {
    expect(
      await pickEncoder(createEncoderList("libx264", "h264_videotoolbox", "mpeg4"), createEncoderCheckRejecting()),
    ).toEqual(["-c:v", "libx264", "-preset", "veryfast", "-crf", "23"]);
    expect(await pickEncoder(createEncoderList("mpeg4"), createEncoderCheckRejecting())).toEqual([
      "-c:v",
      "mpeg4",
      "-q:v",
      "4",
    ]);
  });

  it("stays with H.264 with bit rate if no test frame succeeds", async () => {
    // Given: an ffmpeg that renders nothing at all right now
    const encoder = await pickEncoder(createEncoderList("h264_videotoolbox", "mpeg4"), () => Promise.resolve(false));
    // Then: no fallback to MPEG-4; if it keeps failing, the segment reports the actual error
    expect(encoder).toEqual(["-c:v", "h264_videotoolbox", "-b:v", "8000k"]);
  });
});

describe("Quality levels of the montage video", () => {
  it.each`
    encoder                | rejected    | small                                  | high
    ${"libx264"}           | ${[]}       | ${"-preset veryfast -crf 28"}          | ${"-preset veryfast -crf 19"}
    ${"h264_videotoolbox"} | ${[]}       | ${"-q:v 45"}                           | ${"-q:v 65"}
    ${"h264_videotoolbox"} | ${["-q:v"]} | ${"-b:v 4000k"}                        | ${"-b:v 12800k"}
    ${"h264_mf"}           | ${[]}       | ${"-rate_control quality -quality 30"} | ${"-rate_control quality -quality 50"}
    ${"libopenh264"}       | ${[]}       | ${"-b:v 4000k -qmin 30"}               | ${"-b:v 12800k -qmin 22"}
    ${"mpeg4"}             | ${[]}       | ${"-q:v 6"}                            | ${"-q:v 3"}
  `(
    "$encoder gets “$small” for low and “$high” for high quality",
    async ({
      encoder,
      rejected,
      small,
      high,
    }: {
      encoder: string;
      rejected: string[];
      small: string;
      high: string;
    }) => {
      const pickInQuality = (quality: MontageQuality) =>
        pickEncoder(createEncoderList(encoder), createEncoderCheckRejecting(...rejected), {
          ...DEFAULT_FORMAT,
          quality,
        });
      expect(await pickInQuality("small")).toEqual(["-c:v", encoder, ...small.split(" ")]);
      expect(await pickInQuality("high")).toEqual(["-c:v", encoder, ...high.split(" ")]);
    },
  );
});

/** Output of `ffmpeg -encoders` with these video encoders. */
function createEncoderList(...names: string[]) {
  return ["Encoders:", " ------", ...names.map((name) => ` V....D ${name}              ${name} (codec h264)`)].join(
    "\n",
  );
}
/** A computer on which the encoders accept everything except argument lists with one of these words. */
function createEncoderCheckRejecting(...words: string[]) {
  return (encoderArgs: string[]) => Promise.resolve(!words.some((word) => encoderArgs.includes(word)));
}
