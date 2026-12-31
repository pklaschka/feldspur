/**
 * The formats of the files Feldspur collects, as the sheet behind “Welche Formate gehen?” lists them
 * (`MaterialFormatsHelp.tsx`). What decides is `packages/media/src/import/classify.ts`, which runs in the main process only;
 * `apps/desktop/test/renderer/rooms/material/material-formats.test.ts` holds both together. File types read the same in every language.
 */

/** Formats Feldspur collects and shows or plays in its window, by what they hold. */
export const SHOWN_MATERIAL_FORMATS = {
  video: ["MP4", "MOV", "M4V", "MKV", "WebM", "3GP"],
  audio: ["WAV", "MP3", "M4A", "AAC", "FLAC", "OGG", "Opus"],
  image: ["JPEG", "PNG", "WebP", "PDF"],
  note: ["TXT", "MD", "RTF", "DOCX", "ODT"],
  gps: ["GPX", "KML", "GeoJSON"],
} as const satisfies Record<string, readonly string[]>;

/** Formats Feldspur collects and exports, but cannot show or play. */
export const NOT_SHOWN_MATERIAL_FORMATS = ["MTS", "M2TS", "AVI", "WMA", "AMR", "HEIC", "HEIF", "TIFF", "DNG"] as const;

/** Video codecs the window plays; the names people know them by. */
export const SHOWN_VIDEO_CODEC_NAMES = ["H.264", "HEVC", "VP8", "VP9", "AV1"] as const;
