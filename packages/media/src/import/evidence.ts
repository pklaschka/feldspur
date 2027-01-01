/**
 * Turn read metadata and file names into time evidence (pure, without I/O).
 *
 * Context: “Einsammeln” (collect) step. `packages/media/src/import/probe.ts` reads the metadata from the file, this file
 * interprets them, `packages/media/src/import/import.ts` combines both per file (`inspectFile`, `rereadSource`). Afterwards
 * `packages/media/src/import/clip-times.ts` sharpens the evidence across all clips of a device. The final position of a
 * source on the timeline is decided only by time resolution in the core (`packages/core/src/resolve.ts`).
 */
import {
  createPlainDateTimeMs,
  isValidPlainDateTime,
  parseTimeFromFilename,
  parseYearlessTimeFromFilename,
  type SourceKind,
  type TimeEvidence,
} from "@feldspur/core";
import type { ImageExif, MediaProbe } from "./probe.ts";
import { toMilliseconds, type PlainDateTimeMs } from "@feldspur/core/time";

/** Time evidence (`TimeEvidence`) before storing: still without id and without source. */
export type EvidenceDraft = Omit<TimeEvidence, "id" | "sourceId" | "enabled" | "isDateUnknown">;

export interface ParsedStamp {
  /** Wall-clock time as written, in ms (as if it were UTC, like `PlainDateTimeMs` in the core). */
  plainDateTimeMs: PlainDateTimeMs;
  /** The moment (`…EpochMs`, ms since 1970-01-01 00:00 UTC), if a zone was given. */
  epochMs: number | null;
  /** Zone as written (“Z”, “+02:00”, “+0200”); null = none. */
  zone: string | null;
}

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?\s*(Z|[+-]\d{2}:?\d{2})?$/;

/**
 * Read timestamps: "2026-09-14T10:18:47.000000Z", "2026-09-14T10:15:00+0200", "2026:09:14 10:12:34" (EXIF).
 * null for unreadable text, invalid date or placeholder date.
 */
export function parseStamp(text: string): ParsedStamp | null {
  const norm = text.trim().replace(/^(\d{4}):(\d{2}):(\d{2})/, "$1-$2-$3");
  const match = ISO_RE.exec(norm);
  if (!match) return null;
  const [year, month, day, hour, minute, second] = match.slice(1, 7).map(Number) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  if (!isValidPlainDateTime(year, month, day, hour, minute, second)) return null;
  // Placeholder dates of old devices (1904, 1970, 2000-01-01) are not a time.
  if (year < 2000 || (year === 2000 && month === 1 && day === 1)) return null;
  const millisecond = match[7] ? Number(match[7].slice(0, 3).padEnd(3, "0")) : 0;
  const plainDateTimeMs = createPlainDateTimeMs(year, month, day, hour, minute, second, millisecond);
  const zone = match[8] ?? null;
  let epochMs: number | null = null;
  if (zone === "Z") epochMs = plainDateTimeMs;
  else if (zone) {
    const sign = zone.startsWith("-") ? -1 : 1;
    const digits = zone.replace(/[^0-9]/g, "");
    epochMs =
      plainDateTimeMs -
      sign * toMilliseconds({ hours: Number(digits.slice(0, 2)), minutes: Number(digits.slice(2, 4)) });
  }
  return { plainDateTimeMs, epochMs, zone };
}

/**
 * Time evidence from audio/video metadata.
 *
 * Order of the fields: Apple recording date (with real local-time zone), camera XML (Panasonic and others),
 * BWF fields from recorders, then the general creation_time.
 * Assumption: the value denotes the start of recording. Whether a device writes the end into creation_time instead
 * (many Android phones) can only be recognized by comparing with file name and length or with the device's other clips:
 * see clip-times.ts.
 */
export function getEvidenceFromMediaTags(probe: MediaProbe): EvidenceDraft[] {
  const tags = probe.tags;
  const out: EvidenceDraft[] = [];
  const apple = tags["com.apple.quicktime.creationdate"];
  const appleStamp = apple ? parseStamp(apple) : null;
  if (apple && appleStamp) {
    out.push({
      evidenceKind: "metadata",
      clock: "device",
      atMediaMs: 0,
      plainDateTimeMs: appleStamp.plainDateTimeMs,
      epochMs: null, // already plainDateTimeMs time with zone, no conversion needed
      uncertaintyMs: toMilliseconds({ seconds: 1 }),
      detail: "Metadaten (Aufnahmebeginn, Apple)",
      raw: `com.apple.quicktime.creationdate=${apple}`,
    });
  }
  const xml = findCameraXmlStart(tags);
  if (xml && out.length === 0) {
    const zoneText = xml.stamp.zone && xml.stamp.zone !== "Z" ? `, Zeitzone der Kamera ${xml.stamp.zone}` : "";
    out.push({
      evidenceKind: "metadata",
      clock: "device",
      atMediaMs: 0,
      plainDateTimeMs: xml.stamp.plainDateTimeMs,
      // As with creation_time: the device setting “Zeitstempel sind UTC” decides which reading applies.
      epochMs: xml.stamp.epochMs,
      uncertaintyMs: toMilliseconds({ seconds: 1 }),
      detail: `Metadaten (Aufnahmebeginn, Kamera-XML${zoneText})`,
      raw: `${xml.key}: ${xml.field}=${xml.text}`,
    });
  }
  // BWF (WAV from recorders): ffprobe shows origination_date/-time as "date" and
  // a time-only "creation_time"; some tools keep the original names.
  const bwfDate =
    tags["origination_date"] ?? (/^\d{4}[-:/]\d{2}[-:/]\d{2}$/.test(tags["date"] ?? "") ? tags["date"] : undefined);
  const bwfTime =
    tags["origination_time"] ??
    (/^\d{2}[:.-]\d{2}[:.-]\d{2}$/.test(tags["creation_time"] ?? "") ? tags["creation_time"] : undefined);
  if (bwfDate && bwfTime) {
    const stamp = parseStamp(`${bwfDate.replace(/[:/]/g, "-")}T${bwfTime.replace(/[-.]/g, ":")}`);
    if (stamp) {
      out.push({
        evidenceKind: "metadata",
        clock: "device",
        atMediaMs: 0,
        plainDateTimeMs: stamp.plainDateTimeMs,
        epochMs: null,
        uncertaintyMs: toMilliseconds({ seconds: 1 }),
        detail: "Metadaten (BWF Aufnahmebeginn)",
        raw: `origination_date=${bwfDate} origination_time=${bwfTime}`,
      });
    }
  }
  // Only if none of the fields before yielded evidence.
  const creationTime = tags["creation_time"];
  const ctStamp = creationTime ? parseStamp(creationTime) : null;
  if (creationTime && ctStamp && out.length === 0) {
    out.push({
      evidenceKind: "metadata",
      clock: "device",
      atMediaMs: 0,
      // Many devices write local time with "Z". Read as written; true UTC
      // is converted via the device setting “Zeitstempel sind UTC”.
      plainDateTimeMs: ctStamp.plainDateTimeMs,
      epochMs: ctStamp.epochMs,
      uncertaintyMs: toMilliseconds({ seconds: 1 }),
      detail: "Metadaten (Aufnahmebeginn)",
      raw: `creation_time=${creationTime}`,
    });
  }
  return out;
}

/**
 * Professional cameras (Panasonic “Semi-Pro”/P2, similarly Sony and Canon) put an XML with recording data into the
 * file. It states the start of recording explicitly as the start and with the camera's time zone
 * (`<Shoot><StartDate>`).
 */
export function findCameraXmlStart(
  tags: Record<string, string>,
): { key: string; field: string; text: string; stamp: ParsedStamp } | null {
  for (const [key, value] of Object.entries(tags)) {
    if (!value.includes("<") || !/StartDate|CreationDate/.test(value)) continue;
    const shoot = /<Shoot>[\s\S]*?<StartDate>([^<]+)<\/StartDate>/.exec(value);
    const access = /<CreationDate>([^<]+)<\/CreationDate>/.exec(value);
    for (const [field, match] of [
      ["StartDate", shoot],
      ["CreationDate", access],
    ] as const) {
      const stamp = match ? parseStamp(match[1]!) : null;
      if (match && stamp) return { key, field, text: match[1]!.trim(), stamp };
    }
  }
  return null;
}

/**
 * Time evidence of a photo from EXIF (DateTimeOriginal, exact to 50 ms with SubSec). Read as the camera's local time; a
 * zone (OffsetTime) only appears in the raw text.
 */
export function getEvidenceFromExif(exif: ImageExif | null): EvidenceDraft[] {
  if (!exif?.dateTimeOriginal) return [];
  const stamp = parseStamp(exif.dateTimeOriginal);
  if (!stamp) return [];
  const subSecondMs = exif.subSec ? Number(`0.${exif.subSec.replace(/\D/g, "")}`) * 1000 : 0;
  return [
    {
      evidenceKind: "metadata",
      clock: "device",
      atMediaMs: 0,
      plainDateTimeMs: stamp.plainDateTimeMs + Math.round(subSecondMs),
      epochMs: null,
      uncertaintyMs: exif.subSec ? 50 : 1000,
      detail: "EXIF",
      raw: `DateTimeOriginal=${exif.dateTimeOriginal}${exif.subSec ? ` SubSec=${exif.subSec}` : ""}${exif.offsetTime ? ` Offset=${exif.offsetTime}` : ""}`,
    },
  ];
}

/**
 * Time evidence from a time of day in the file name (patterns in `packages/core/src/filename.ts`); empty if the name
 * carries none.
 *
 * @param metadataPlainDateTimeMs The time in the file's metadata, for a name without a year (“21. Sept. um 11-42”);
 *   without it such a name yields nothing.
 */
export function getEvidenceFromFilename(
  fileName: string,
  {
    customPattern,
    metadataPlainDateTimeMs,
  }: { customPattern?: string; metadataPlainDateTimeMs?: PlainDateTimeMs } = {},
): EvidenceDraft[] {
  const datedFilenameTime = parseTimeFromFilename(fileName, customPattern);
  const filenameTime =
    datedFilenameTime ??
    (metadataPlainDateTimeMs === undefined ? null : parseYearlessTimeFromFilename(fileName, metadataPlainDateTimeMs));
  if (!filenameTime) return [];
  const timeOriginNote = filenameTime.utc ? " (UTC)" : datedFilenameTime ? "" : " (Jahr aus den Metadaten)";
  return [
    {
      evidenceKind: "filename",
      clock: "device",
      atMediaMs: 0,
      plainDateTimeMs: filenameTime.plainDateTimeMs,
      // Pixel names carry UTC: converted like metadata marked as UTC.
      epochMs: filenameTime.utc ? filenameTime.plainDateTimeMs : null,
      uncertaintyMs: filenameTime.uncertaintyMs,
      detail: `Dateiname „${filenameTime.matched}“${timeOriginNote}`,
      raw: fileName,
    },
  ];
}

/** Which evidence makes sense for a source kind. For diary scans the scan time is not a noted-at time. */
export function isEvidenceUsefulFor(sourceKind: SourceKind): boolean {
  return sourceKind !== "diary" && sourceKind !== "note";
}
