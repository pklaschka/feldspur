/**
 * Read finished automatic transcripts (e.g. Whisper, WhisperX, MacWhisper, noScribe):
 * SubRip (.srt), WebVTT (.vtt), Whisper JSON (.json) and Whisper TSV (.tsv).
 * Each line keeps its position in the recording; the time of day follows from the alignment as for a transcription.
 *
 * Context: “Mitschreiben” (transcribe) step. The main process lets the user choose a file, reads it and calls
 * `parseTranscript` (`apps/desktop/src/main/transcript.ts`). Only text is split here: no file access, no
 * access to the project.
 */
import { defineErrors, type ErrorsOf, input } from "@feldspur/core/errors";

const E = defineErrors("media/transcript-import", {
  noSegments: input(),
  unknownFormat: input(),
  noTimedLines: input(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type TranscriptImportErrors = ErrorsOf<typeof E>;

/** A line read in, not yet related to a source. */
export interface ImportedTranscriptLine {
  /** Start of the line in ms from the start of the recording. */
  atMediaMs: number;
  /** Speaker, empty if the file names none. */
  speaker: string;
  text: string;
}

// Hours at most three digits: bounded repetitions, so long digit sequences are not checked quadratically.
const TIME = /(?:(\d{1,3}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;

function parseTimestamp(text: string): number | null {
  const match = TIME.exec(text);
  if (!match) return null;
  const [hours, minutes, seconds, fraction] = [
    Number(match[1] ?? 0),
    Number(match[2]),
    Number(match[3]),
    match[4]!.padEnd(3, "0"),
  ];
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + Number(fraction);
}

/** “SPEAKER_00” (diarization) → “S1”; “[Interviewer]:”, “<v Anna>” and “Anna:” stay as names. */
function toSpeakerName(raw: string): string {
  const trimmed = raw.trim();
  const match = /^SPEAKER[_ ]?(\d+)$/i.exec(trimmed);
  return match ? `S${Number(match[1]) + 1}` : trimmed;
}

/** Split off the speaker at the start of the line: “[SPEAKER_01]: …”, “SPEAKER_01: …”, “<v Anna>…”, “(B1) …”. */
function splitSpeaker(text: string): { speaker: string; text: string } {
  const trimmed = text.trim();
  let match = /^<v(?:\.[^\s>]*)?\s+([^\s>][^>]*)>([\s\S]*?)(?:<\/v>)?$/.exec(trimmed);
  if (match) return { speaker: toSpeakerName(match[1]!), text: match[2]!.trim() };
  match = /^\[([^\]]{1,40})\]:?\s*([\s\S]*)$/.exec(trimmed);
  if (match) return { speaker: toSpeakerName(match[1]!), text: match[2]!.trim() };
  match = /^(SPEAKER[_ ]?\d+)\s*:\s*([\s\S]*)$/i.exec(trimmed);
  if (match) return { speaker: toSpeakerName(match[1]!), text: match[2]!.trim() };
  return { speaker: "", text: trimmed };
}

/** Remove markup from subtitles (`<i>`, `<b>`, `<c.colour>` …), whitespace to a single space. */
const clean = (text: string) =>
  text
    .replace(/<\/?(?:i|b|u|c|v)[^<>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** SRT and VTT: blocks with “start --> end” and text. */
function parseCues(text: string): ImportedTranscriptLine[] {
  const out: ImportedTranscriptLine[] = [];
  for (const block of text.replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.split("\n");
    const arrowIndex = lines.findIndex((line) => line.includes("-->"));
    if (arrowIndex < 0) continue;
    const at = parseTimestamp(lines[arrowIndex]!.split("-->")[0]!);
    if (at === null) continue;
    const body = lines.slice(arrowIndex + 1).join("\n");
    const speakerAndText = splitSpeaker(body);
    const cleaned = clean(speakerAndText.text);
    if (cleaned) out.push({ atMediaMs: at, speaker: speakerAndText.speaker, text: cleaned });
  }
  return out;
}

interface WhisperSegment {
  start?: number;
  text?: string;
  speaker?: string;
}

/** Whisper/WhisperX JSON: { segments: [{ start (s), text, speaker? }] } or an array directly. */
function parseJson(text: string): ImportedTranscriptLine[] {
  const data = JSON.parse(text) as { segments?: WhisperSegment[] } | WhisperSegment[];
  const segs = Array.isArray(data) ? data : (data.segments ?? []);
  if (!Array.isArray(segs) || !segs.length) throw E.noSegments();
  return segs.flatMap((segment) => {
    if (typeof segment.start !== "number" || typeof segment.text !== "string") return [];
    const speakerAndText = segment.speaker
      ? { speaker: toSpeakerName(segment.speaker), text: segment.text }
      : splitSpeaker(segment.text);
    const cleaned = clean(speakerAndText.text);
    return cleaned
      ? [{ atMediaMs: Math.round(segment.start * 1000), speaker: speakerAndText.speaker, text: cleaned }]
      : [];
  });
}

/** Whisper TSV: “start	end	text” in milliseconds, with header line. */
function parseTsv(text: string): ImportedTranscriptLine[] {
  return text
    .replace(/\r/g, "")
    .split("\n")
    .flatMap((line) => {
      const [start, , ...rest] = line.split("\t");
      if (!start || !/^\d+$/.test(start)) return [];
      const speakerAndText = splitSpeaker(rest.join("\t"));
      const cleaned = clean(speakerAndText.text);
      return cleaned ? [{ atMediaMs: Number(start), speaker: speakerAndText.speaker, text: cleaned }] : [];
    });
}

/** Formats of a transcript file by their extension, each with what splits its content into lines. */
const TRANSCRIPT_IMPORT_FORMATS = {
  /** SubRip. */
  srt: parseCues,
  /** WebVTT. */
  vtt: parseCues,
  /** Whisper or WhisperX JSON. */
  json: parseJson,
  /** Table with start, end and text, as Whisper writes it. */
  tsv: parseTsv,
} as const satisfies Record<string, (text: string) => ImportedTranscriptLine[]>;

/** Format of a transcript file: a key of `TRANSCRIPT_IMPORT_FORMATS`, which is also its extension. */
export type TranscriptImportFormat = keyof typeof TRANSCRIPT_IMPORT_FORMATS;

/** Extensions for the file dialog. */
export const TRANSCRIPT_EXTENSIONS = Object.keys(TRANSCRIPT_IMPORT_FORMATS);

const isTranscriptImportFormat = (extension: string): extension is TranscriptImportFormat =>
  Object.hasOwn(TRANSCRIPT_IMPORT_FORMATS, extension);

/**
 * The format of a transcript file, from the extension of `fileName`; with another extension, content with “-->” counts
 * as WebVTT if it says so at its start, otherwise as SubRip.
 */
function getTranscriptImportFormat(body: string, fileName: string): TranscriptImportFormat {
  const extension = fileName.toLowerCase().split(".").pop() ?? "";
  if (isTranscriptImportFormat(extension)) return extension;
  if (body.includes("-->")) return body.startsWith("WEBVTT") ? "vtt" : "srt";
  throw E.unknownFormat();
}

/**
 * Splits the content of a transcript file into lines, sorted by their position, and says which format it has
 * (`getTranscriptImportFormat`). A line whose speaker the file does not name has an empty `speaker`. Throws with a
 * message for the UI if the format is unknown or no line has a time.
 */
export function parseTranscript(
  text: string,
  fileName: string,
): { format: TranscriptImportFormat; transcriptLines: ImportedTranscriptLine[] } {
  const body = text.replace(/^\uFEFF/, "");
  const format = getTranscriptImportFormat(body, fileName);
  const transcriptLines = TRANSCRIPT_IMPORT_FORMATS[format](body);
  if (!transcriptLines.length) throw E.noTimedLines();
  return { format, transcriptLines: transcriptLines.sort((a, b) => a.atMediaMs - b.atMediaMs) };
}
