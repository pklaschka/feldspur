/**
 * Which H.264 encoder the montage video (`montage-video.ts`) is made with: the candidates per system, and the search
 * for the first one that works on this computer.
 */
import { roundToMultiple } from "@feldspur/core/round";
import { type MontageQuality } from "@feldspur/core/montage";
import { PROBE_TIMEOUT_MS, runTool } from "../process.ts";
import { getPictureScale } from "./montage-size.ts";
import { log } from "../log.ts";
import { DEFAULT_FORMAT, getWidthFor, type MontageFormat } from "./layout.shared.ts";

/** What a quality level asks of each encoder. */
interface EncoderQuality {
  /** libx264 `-crf`: lower is better. */
  crf: string;
  /** VideoToolbox `-q:v`: higher is better. */
  videoToolboxQuality: string;
  /** Media Foundation `-quality`: higher is better. */
  mediaFoundationQuality: string;
  /** Share of `MAX_VIDEO_KBPS` for encoders that need an upper limit. */
  maxKbpsFactor: number;
  /** OpenH264 `-qmin`: lower is better. */
  openH264MinQuantizer: string;
  /** MPEG-4 `-q:v`: lower is better. */
  mpeg4Quantizer: string;
}

/**
 * Upper limit of the image bit rate (kbit/s) at 1280 × 720 and 25 frames/s, where an encoder needs one. It only applies
 * to very busy images (moving water, leaves in the wind); with 3000 kbit/s such images broke into blocks (issue #252).
 * In other formats it grows or shrinks like the image (`getMaxVideoKbps`).
 */
const MAX_VIDEO_KBPS = 8000;

/**
 * The quality levels of the montage video per encoder. The balanced one is measured for all of them on calm, medium and
 * very busy images (issue #252). The other two are measured with libx264 and OpenH264; for VideoToolbox and Media
 * Foundation they are starting values that nobody has compared on such a computer yet.
 */
const ENCODER_QUALITIES = {
  small: {
    crf: "28",
    videoToolboxQuality: "45",
    mediaFoundationQuality: "30",
    maxKbpsFactor: 0.5,
    openH264MinQuantizer: "30",
    mpeg4Quantizer: "6",
  },
  balanced: {
    crf: "23",
    videoToolboxQuality: "55",
    mediaFoundationQuality: "40",
    maxKbpsFactor: 1,
    openH264MinQuantizer: "26",
    mpeg4Quantizer: "4",
  },
  high: {
    crf: "19",
    videoToolboxQuality: "65",
    mediaFoundationQuality: "50",
    maxKbpsFactor: 1.6,
    openH264MinQuantizer: "22",
    mpeg4Quantizer: "3",
  },
} as const satisfies Record<MontageQuality, EncoderQuality>;

const encoderCache = new Map<string, Promise<string[]>>();
/**
 * Encoder arguments for the image in format `format`, determined once per program run and format: a hardware encoder
 * can reject one size that it accepts in another, and the quality and the upper bit rate limit depend on the format.
 */
export function findVideoEncoder(format: MontageFormat = DEFAULT_FORMAT): Promise<string[]> {
  const key = `${format.height}p${format.fps}-${format.quality}`;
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
  return (
    known.find((enc) => enc.includes("-b:v")) ??
    known.at(-1) ?? ["-c:v", "mpeg4", "-q:v", ENCODER_QUALITIES[format.quality].mpeg4Quantizer]
  );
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
 * How much quality they aim for is the format's quality level (`ENCODER_QUALITIES`). The values of the balanced level
 * are aligned with libx264 at CRF 23: similar quality at similar size.
 */
function getEncoderCandidates(format: MontageFormat): (readonly [codec: string, ...args: string[]])[] {
  const max = `${getMaxVideoKbps(format)}k`;
  const encoderQuality = ENCODER_QUALITIES[format.quality];
  return [
    ["libx264", "-preset", "veryfast", "-crf", encoderQuality.crf],
    ["h264_videotoolbox", "-q:v", encoderQuality.videoToolboxQuality],
    ["h264_videotoolbox", "-b:v", max],
    ["h264_mf", "-rate_control", "quality", "-quality", encoderQuality.mediaFoundationQuality],
    ["h264_mf", "-b:v", max],
    ["libopenh264", "-b:v", max, "-qmin", encoderQuality.openH264MinQuantizer],
    ["mpeg4", "-q:v", encoderQuality.mpeg4Quantizer],
  ];
}

/**
 * Upper limit of the image bit rate in format `format`, rounded to 100 kbit/s; `MAX_VIDEO_KBPS` in the default format.
 */
function getMaxVideoKbps(format: MontageFormat): number {
  const { maxKbpsFactor } = ENCODER_QUALITIES[format.quality];
  return roundToMultiple(MAX_VIDEO_KBPS * maxKbpsFactor * getPictureScale(format), 100);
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
