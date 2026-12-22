/**
 * Read finished automatic transcripts (e.g. Whisper, WhisperX, MacWhisper, noScribe):
 * SubRip (.srt), WebVTT (.vtt), Whisper JSON (.json) and Whisper TSV (.tsv).
 * Each line keeps its position in the recording; the time of day follows from the alignment as for a transcription.
 *
 * Context: “Mitschreiben” (transcribe) step. The main process lets the user choose a file, reads it and calls
 * `decodeTranscriptFile` and `parseTranscript` (`apps/desktop/src/main/transcript.ts`). Only the content is taken apart
 * here: no file access, no access to the project.
 */
import { defineErrors, type ErrorsOf, input } from "@feldspur/core/errors";

const E = defineErrors("media/transcript-import", {
  jsonUnreadable: input(),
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

/**
 * The text of a transcript file. Subtitle programs write more than UTF-8: with a byte order mark the file says that it
 * is UTF-16; bytes that are no valid UTF-8 come from an older Windows program (Windows-1252), whose umlauts would
 * otherwise be lost.
 */
export function decodeTranscriptFile(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** The lines of a text, whichever line ends it was written with (Windows, Unix, old Mac). */
const splitTextLines = (text: string) => text.split(/\r\n?|\n/);

// Hours at most three digits: bounded repetitions, so long digit sequences are not checked quadratically. Some programs
// leave out the fraction of the second.
const TIME = /(?:(\d{1,3}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?/;

/** The first time in a text (“00:01:02,040”, “01:02.5”, “00:01:02”), in ms; `null` without one. */
function parseTimestamp(text: string): number | null {
  const match = TIME.exec(text);
  if (!match) return null;
  const [hours, minutes, seconds, fraction] = [
    Number(match[1] ?? 0),
    Number(match[2]),
    Number(match[3]),
    (match[4] ?? "").padEnd(3, "0"),
  ];
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + Number(fraction);
}

/** A speaker as diarization names them: “SPEAKER_00”, “Speaker 1”. */
const DIARIZED_SPEAKER = /^SPEAKER[_ ]?(\d+)$/i;

/** “SPEAKER_00” (diarization) → “S1”; other names (“Interviewer”, “Anna”) stay as they are. */
function toSpeakerName(raw: string): string {
  const trimmed = raw.trim();
  const match = DIARIZED_SPEAKER.exec(trimmed);
  return match ? `S${Number(match[1]) + 1}` : trimmed;
}

/**
 * Split off the speaker at the start of the line: “[SPEAKER_01]: …”, “[Interviewer]: …”, “SPEAKER_01: …”,
 * “<v Anna>…”. A bracket without a colon names a speaker only if diarization wrote it: “[Musik]” and “[lacht] Ja.” say
 * what is heard and stay in the text.
 */
function splitSpeaker(text: string): { speaker: string; text: string } {
  const trimmed = text.trim();
  let match = /^<v(?:\.[^\s>]*)?\s+([^\s>][^>]*)>([\s\S]*?)(?:<\/v>)?$/.exec(trimmed);
  if (match) return { speaker: toSpeakerName(match[1]!), text: match[2]!.trim() };
  match = /^\[([^\]]{1,40})\](:?)\s*([\s\S]*)$/.exec(trimmed);
  if (match && (match[2] || DIARIZED_SPEAKER.test(match[1]!.trim())))
    return { speaker: toSpeakerName(match[1]!), text: match[3]!.trim() };
  match = /^(SPEAKER[_ ]?\d+)\s*:\s*([\s\S]*)$/i.exec(trimmed);
  if (match) return { speaker: toSpeakerName(match[1]!), text: match[2]!.trim() };
  return { speaker: "", text: trimmed };
}

/** Characters subtitles have to write as entities, and what they stand for. */
const SUBTITLE_ENTITIES = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&nbsp;": " ",
  "&lrm;": "",
  "&rlm;": "",
} as const satisfies Record<string, string>;

/**
 * Remove markup from subtitles (`<i>`, `<font …>`, `<c.colour>`, `<00:01.000>` …), write entities as the characters
 * they stand for, whitespace to a single space.
 */
const clean = (text: string) =>
  text
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/?(?:i|b|u|c|v|font|lang|ruby|rt)(?:[\s.][^<>]*)?>|<[\d:.]+>/gi, "")
    .replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g, (entity) => SUBTITLE_ENTITIES[entity as keyof typeof SUBTITLE_ENTITIES])
    .replace(/\s+/g, " ")
    .trim();

/** A line with speaker and clean text; none if there is no text. */
function getImportedTranscriptLines(
  atMediaMs: number,
  speakerAndText: { speaker: string; text: string },
): ImportedTranscriptLine[] {
  const cleaned = clean(speakerAndText.text);
  return cleaned ? [{ atMediaMs: Math.max(0, atMediaMs), speaker: speakerAndText.speaker, text: cleaned }] : [];
}

/** Where a cue begins, if the line is its “start --> end”; an arrow without a time before it is spoken text. */
function findCueStartMediaMs(textLine: string): number | null {
  const arrowIndex = textLine.indexOf("-->");
  return arrowIndex < 0 ? null : parseTimestamp(textLine.slice(0, arrowIndex));
}

/**
 * SRT and VTT: cues of a line “start --> end” and their text. The text reaches to the next cue, without the number in
 * front of that one, so a missing empty line between two cues runs nothing together. A cue in which several people
 * speak (“<v Anna>… <v Ben>…”) becomes a line for each.
 *
 * @param getCueTextLines Which of the lines up to the next cue belong to the cue.
 */
function parseCues(
  text: string,
  getCueTextLines: (textLines: string[]) => string[] = (textLines) => textLines,
): ImportedTranscriptLine[] {
  const textLines = splitTextLines(text);
  const cues = textLines.flatMap((textLine, textLineIndex) => {
    const atMediaMs = findCueStartMediaMs(textLine);
    return atMediaMs === null ? [] : [{ atMediaMs, textLineIndex }];
  });
  return cues.flatMap(({ atMediaMs, textLineIndex }, cueIndex) => {
    const nextCue = cues[cueIndex + 1];
    const cueTextLines = textLines.slice(textLineIndex + 1, nextCue?.textLineIndex);
    if (nextCue && /^\s*\d+\s*$/.test(cueTextLines.at(-1) ?? "")) cueTextLines.pop();
    return getCueTextLines(cueTextLines)
      .join("\n")
      .split(/(?=<v[\s.])/)
      .flatMap((spokenText) => getImportedTranscriptLines(atMediaMs, splitSpeaker(spokenText)));
  });
}

/** VTT: an empty line ends a cue; what follows it may be a note, a style or the name of the next cue. */
const parseVtt = (text: string) =>
  parseCues(text, (textLines) => {
    const emptyTextLineIndex = textLines.findIndex((textLine) => !textLine.trim());
    return emptyTextLineIndex < 0 ? textLines : textLines.slice(0, emptyTextLineIndex);
  });

/** SRT: an empty line inside a cue is part of its text, since a file has nothing but cues. */
const parseSrt = (text: string) => parseCues(text);

/** A segment as Whisper writes it; what the file really holds is checked field by field. */
interface WhisperSegment {
  start?: unknown;
  text?: unknown;
  speaker?: unknown;
}

/** Reads JSON; content that is none (such as a file cut off while it was written) fails as `jsonUnreadable`. */
function parseJsonText(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (thrown) {
    throw E.jsonUnreadable({}, { cause: thrown });
  }
}

/** Whisper/WhisperX JSON: { segments: [{ start (s), text, speaker? }] } or an array directly. */
function parseJson(text: string): ImportedTranscriptLine[] {
  const content = parseJsonText(text) as { segments?: unknown } | unknown[] | null;
  const segments = Array.isArray(content) ? content : content?.segments;
  if (!Array.isArray(segments) || !segments.length) throw E.noSegments();
  return (segments as (WhisperSegment | null)[]).flatMap((segment) => {
    if (typeof segment?.start !== "number" || typeof segment.text !== "string") return [];
    const speakerAndText =
      typeof segment.speaker === "string" && segment.speaker
        ? { speaker: toSpeakerName(segment.speaker), text: segment.text }
        : splitSpeaker(segment.text);
    return getImportedTranscriptLines(Math.round(segment.start * 1000), speakerAndText);
  });
}

/** Whisper TSV: “start	end	text” in milliseconds, with header line. */
function parseTsv(text: string): ImportedTranscriptLine[] {
  return splitTextLines(text).flatMap((row) => {
    const [start, , ...rest] = row.split("\t");
    if (!start || !/^\d+$/.test(start)) return [];
    return getImportedTranscriptLines(Number(start), splitSpeaker(rest.join("\t")));
  });
}

/** Formats of a transcript file by their extension, each with what splits its content into lines. */
const TRANSCRIPT_IMPORT_FORMATS = {
  /** SubRip. */
  srt: parseSrt,
  /** WebVTT. */
  vtt: parseVtt,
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
 * (`getTranscriptImportFormat`). A line whose speaker the file does not name has an empty `speaker`.
 *
 * @throws `unknownFormat`; `jsonUnreadable` or `noSegments` for a JSON file; `noTimedLines` if no line has a time.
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
