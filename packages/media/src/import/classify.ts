/**
 * Determine the source kind (`SourceKind`) and file name family from the file name (pure, without I/O).
 *
 * Context: “Einsammeln” (collect) step. `packages/media/src/import/import.ts` uses it to decide which files are skipped, how a
 * file is read (ffprobe or EXIF) and which device it probably belongs to.
 */
import type { SourceKind } from "@feldspur/core";

/** File extension (lower case, without dot) → source kind. Unknown extensions yield “other”. */
const EXT: Record<string, SourceKind> = {
  // Video
  mp4: "video",
  mov: "video",
  m4v: "video",
  mts: "video",
  m2ts: "video",
  avi: "video",
  mkv: "video",
  webm: "video",
  "3gp": "video",
  // Audio
  wav: "audio",
  mp3: "audio",
  m4a: "audio",
  aac: "audio",
  flac: "audio",
  ogg: "audio",
  opus: "audio",
  wma: "audio",
  amr: "audio",
  // Fotos
  jpg: "photo",
  jpeg: "photo",
  heic: "photo",
  heif: "photo",
  png: "photo",
  tif: "photo",
  tiff: "photo",
  dng: "photo",
  webp: "photo",
  // notes
  txt: "note",
  md: "note",
  rtf: "note",
  docx: "note",
  odt: "note",
  // GPS
  gpx: "gps",
  kml: "gps",
  geojson: "gps",
  // Scans: a PDF always counts as a diary
  pdf: "diary",
};

/**
 * Extensions the app window cannot show or play (handbook, “Formate”). Feldspur takes them over all the same and says
 * so; to look at them in Feldspur, the researcher converts them herself. Video inside MP4 or MOV is decided by the
 * codec (`isVideoCodecShownInApp`).
 */
const NOT_SHOWN_EXTENSIONS = new Set(["mts", "m2ts", "avi", "wma", "amr", "heic", "heif", "tif", "tiff", "dng"]);

/**
 * Video codecs (ffprobe `codec_name`) the app window plays. HEVC plays on macOS and Windows with the system's decoder,
 * which nearly every computer brings (Zuri, 13.12.2026: do not skip it); ProRes, MPEG-2, MPEG-4 Part 2 and the like
 * do not play at all.
 */
const SHOWN_VIDEO_CODECS = new Set(["h264", "hevc", "vp8", "vp9", "av1"]);

/**
 * What systems put behind the name of a copied file: “C0012 2.MP4” (macOS), “C0012 Kopie.MP4”, “C0012 - Kopie (2).MP4”
 * (Windows), “C0012 (1).MP4” (browsers). A number in brackets only counts behind a name that already holds a number, a
 * bare one only right behind a word that does: in “Interview 2.m4a” and “Tag 1 Interview 2.m4a” it belongs to the name.
 * The name alone cannot always tell: macOS calls a copy of “Tag 1 Interview.m4a” the same, and “Tag 1 2.m4a” can be a
 * second recording. The first then counts as a name of its own, the second as a copy.
 */
const COPY_MARK_PATTERN =
  /(?:(?: -)? (?:Kopie|copy)(?: \d{1,2}| \(\d{1,2}\))?|(?<=\d.*) \(\d{1,2}\)|(?<=\d\S*) \d{1,2})$/i;

/** Names that sound like a scanned or photographed diary page (“Scan”, “Seite 3”, “S012”). */
const DIARY_HINT = /tagebuch|diary|feldnotiz|fieldnote|notizbuch|scan|seite[\s_-]?\d|s\d{2,3}(?!\d)/i;

/**
 * First estimate of the source kind from the file name. An image counts as a
 * diary page if the name sounds like it and it has no camera EXIF data;
 * after import this can be switched in the source menu (“Als Tagebuchseite/Foto behandeln”, treat as diary page/photo).
 */
export function classify(fileName: string, options: { hasCameraExif?: boolean } = {}): SourceKind {
  const sourceKind = EXT[getExtension(fileName)] ?? "other";
  if (sourceKind === "photo" && !options.hasCameraExif && DIARY_HINT.test(fileName)) return "diary";
  return sourceKind;
}

/** Whether the app window can show or play a file of this name; false for the formats the handbook asks to convert. */
export function isShownInApp(fileName: string): boolean {
  return !NOT_SHOWN_EXTENSIONS.has(getExtension(fileName));
}

/** Whether the app window plays a video stream of this codec; true if ffprobe named none (nothing to judge by). */
export function isVideoCodecShownInApp(codec: string | undefined): boolean {
  return codec === undefined || SHOWN_VIDEO_CODECS.has(codec);
}

/** Extension in lower case without dot; empty if the name has none. */
export function getExtension(fileName: string): string {
  const match = /\.([^.\\/]+)$/.exec(fileName);
  return match ? match[1]!.toLowerCase() : "";
}

/** Files that are skipped when collecting (system files, sidecar files). */
export function isIgnored(fileName: string): boolean {
  return (
    /^(\.|~\$|Thumbs\.db$|desktop\.ini$)/i.test(fileName) || /\.(xml|thm|lrv|ctg|bdm|cpi|ds_store)$/i.test(fileName)
  );
}

/**
 * File name family: digit sequences become #. "C0012.MP4" → "C####.mp4".
 * Serves as a device guess when the metadata name no model. The mark of a copy is left out (`COPY_MARK_PATTERN`), so
 * that a copied file stays with its device.
 */
export function getFilenameFamily(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, "");
  const dot = base.lastIndexOf(".");
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const extension = dot > 0 ? base.slice(dot).toLowerCase() : "";
  return stem.replace(COPY_MARK_PATTERN, "").replace(/\d/g, "#") + extension;
}
