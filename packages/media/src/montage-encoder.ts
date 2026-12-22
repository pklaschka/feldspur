/**
 * Which H.264 encoder the montage video (`montage-video.ts`) is made with: the candidates per system, and the search for
 * the first one that works on this computer.
 */
import { DEFAULT_FORMAT, type MontageFormat, getWidthFor } from "./layout.ts";
import { PROBE_TIMEOUT_MS, runTool } from "./process.ts";
import { getPictureScale } from "./montage-size.ts";
import { log } from "./log.ts";

/**
 * Upper limit of the image bit rate (kbit/s) at 1280 × 720 and 25 frames/s, where an encoder needs one. It only applies
 * to very busy images (moving water, leaves in the wind); with 3000 kbit/s such images broke into blocks (issue #252).
 * In other formats it grows or shrinks like the image (`getMaxVideoKbps`).
 */
const MAX_VIDEO_KBPS = 8000;

/**
 * Upper limit of the image bit rate in format `format`, rounded to 100 kbit/s; `MAX_VIDEO_KBPS` in the default format.
 */
function getMaxVideoKbps(format: MontageFormat): number {
  return Math.round((MAX_VIDEO_KBPS * getPictureScale(format)) / 100) * 100;
}

/**
 * H.264 encoders in the order Feldspur tries them; the first one this ffmpeg knows and with which a test frame succeeds
 * is used. All aim for constant quality: calm images become small, busy ones get what they need. A fixed bit rate
 * cannot do that; it is only the fallback where the encoder can do nothing else.
 *
 * - libx264 (development): CRF.
 * - VideoToolbox (macOS): `-q:v` exists only on Apple Silicon with the hardware encoder; on Intel Macs ffmpeg rejects
 *   it, there the bit rate applies.
 * - Media Foundation (Windows): quality mode if the computer's encoder supports it, otherwise the bit rate.
 * - OpenH264 (Linux): knows no fixed quality; `-qmin` keeps it from exhausting the bit rate on calm images, the bit
 *   rate caps busy images.
 *
 * The levels are aligned with libx264 at CRF 23 (measured on calm, medium and very busy images, see issue #252):
 * similar quality at similar size. The encoders' computing time does not change because of it.
 */
function getEncoderCandidates(format: MontageFormat): (readonly [codec: string, ...args: string[]])[] {
  const max = `${getMaxVideoKbps(format)}k`;
  return [
    ["libx264", "-preset", "veryfast", "-crf", "23"],
    ["h264_videotoolbox", "-q:v", "55"],
    ["h264_videotoolbox", "-b:v", max],
    ["h264_mf", "-rate_control", "quality", "-quality", "40"],
    ["h264_mf", "-b:v", max],
    ["libopenh264", "-b:v", max, "-qmin", "26"],
    ["mpeg4", "-q:v", "4"],
  ];
}

/** Render a few frames at montage size and discard them: does the encoder accept these settings? */
async function isEncoderWorking(enc: string[], format: MontageFormat): Promise<boolean> {
  try {
    const frames = [
      "-f",
      "lavfi",
      "-i",
      `color=s=${getWidthFor(format.height)}x${format.height}:r=${format.fps}:d=0.2`,
      "-pix_fmt",
      "yuv420p",
    ];
    await runTool("ffmpeg", ["-hide_banner", "-loglevel", "error", ...frames, ...enc, "-f", "null", "-"], {
      timeoutMs: PROBE_TIMEOUT_MS,
    });
    return true;
  } catch (error) {
    log(
      "montage",
      `encoder ${enc.slice(1).join(" ")} does not work here: ${error instanceof Error ? error.message : String(error)}`,
    );
    return false;
  }
}

/**
 * The first entry from `encoders(format)` this ffmpeg knows (`listing` is the output of `ffmpeg -encoders`) and with
 * which a test frame in this format succeeds.
 */
export async function pickEncoder(
  listing: string,
  works: (enc: string[], format: MontageFormat) => Promise<boolean> = isEncoderWorking,
  format: MontageFormat = DEFAULT_FORMAT,
): Promise<string[]> {
  const has = (codec: string) => new RegExp(`^\\s*V\\S*\\s+${codec}\\s`, "m").test(listing);
  const known = getEncoderCandidates(format)
    .filter(([codec]) => has(codec))
    .map(([codec, ...args]) => ["-c:v", codec, ...args]);
  for (const enc of known) if (await works(enc, format)) return enc;
  // Nothing succeeds (e.g. an ffmpeg that does not run at all): stay with H.264 at a bit rate that every encoder
  // accepts, instead of falling back to MPEG-4. The segment then reports the actual error.
  return known.find((enc) => enc.includes("-b:v")) ?? known.at(-1) ?? ["-c:v", "mpeg4", "-q:v", "4"];
}

const encoderCache = new Map<string, Promise<string[]>>();
/**
 * Encoder arguments for the image in format `format`, determined once per program run and format: a hardware encoder
 * can reject one size that it accepts in another, and the upper bit rate limit depends on the format.
 */
export function findVideoEncoder(format: MontageFormat = DEFAULT_FORMAT): Promise<string[]> {
  const key = `${format.height}p${format.fps}`;
  let got = encoderCache.get(key);
  if (!got) {
    got = runTool("ffmpeg", ["-hide_banner", "-encoders"], { timeoutMs: PROBE_TIMEOUT_MS })
      .then((listing) => pickEncoder(listing, isEncoderWorking, format))
      .catch((error: unknown) => {
        // If ffmpeg could not be asked, try again next time instead of keeping the error.
        encoderCache.delete(key);
        throw error;
      });
    encoderCache.set(key, got);
  }
  return got;
}
