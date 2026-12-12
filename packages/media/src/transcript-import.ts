/**
 * Read finished automatic transcripts (e.g. Whisper, WhisperX, MacWhisper, noScribe):
 * SubRip (.srt), WebVTT (.vtt), Whisper JSON (.json) and Whisper TSV (.tsv).
 * Each line keeps its position in the recording; the time of day follows from the alignment as for a transcription.
 *
 * Context: “Mitschreiben” (transcribe) step. The main process lets the user choose a file, reads it and calls
 * `parseTranscript` (`apps/desktop/src/main/ipc/review.ts`). Only text is split here: no file access, no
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
export interface ImportedLine {
  /** Start of the line in ms from the start of the recording. */
  atMs: number;
  /** Speaker, empty if the file names none. */
  speaker: string;
  text: string;
}

// Hours at most three digits: bounded repetitions, so long digit sequences are not checked quadratically.
const TIME = /(?:(\d{1,3}):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;

function stamp(s: string): number | null {
  const match = TIME.exec(s);
  if (!match) return null;
  const [h, mi, se, frac] = [Number(match[1] ?? 0), Number(match[2]), Number(match[3]), match[4]!.padEnd(3, "0")];
  return ((h * 60 + mi) * 60 + se) * 1000 + Number(frac);
}

/** “SPEAKER_00” (diarization) → “S1”; “[Interviewer]:”, “<v Anna>” and “Anna:” stay as names. */
function speakerName(raw: string): string {
  const t = raw.trim();
  const match = /^SPEAKER[_ ]?(\d+)$/i.exec(t);
  return match ? `S${Number(match[1]) + 1}` : t;
}

/** Split off the speaker at the start of the line: “[SPEAKER_01]: …”, “SPEAKER_01: …”, “<v Anna>…”, “(B1) …”. */
function splitSpeaker(text: string): { speaker: string; text: string } {
  const t = text.trim();
  let match = /^<v(?:\.[^\s>]*)?\s+([^\s>][^>]*)>([\s\S]*?)(?:<\/v>)?$/.exec(t);
  if (match) return { speaker: speakerName(match[1]!), text: match[2]!.trim() };
  match = /^\[([^\]]{1,40})\]:?\s*([\s\S]*)$/.exec(t);
  if (match) return { speaker: speakerName(match[1]!), text: match[2]!.trim() };
  match = /^(SPEAKER[_ ]?\d+)\s*:\s*([\s\S]*)$/i.exec(t);
  if (match) return { speaker: speakerName(match[1]!), text: match[2]!.trim() };
  return { speaker: "", text: t };
}

/** Remove markup from subtitles (`<i>`, `<b>`, `<c.colour>` …), whitespace to a single space. */
const clean = (s: string) =>
  s
    .replace(/<\/?(?:i|b|u|c|v)[^<>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** SRT and VTT: blocks with “start --> end” and text. */
function parseCues(text: string): ImportedLine[] {
  const out: ImportedLine[] = [];
  for (const block of text.replace(/\r/g, "").split(/\n{2,}/)) {
    const lines = block.split("\n");
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const at = stamp(lines[i]!.split("-->")[0]!);
    if (at === null) continue;
    const body = lines.slice(i + 1).join("\n");
    const sp = splitSpeaker(body);
    const t = clean(sp.text);
    if (t) out.push({ atMs: at, speaker: sp.speaker, text: t });
  }
  return out;
}

interface WhisperSegment {
  start?: number;
  text?: string;
  speaker?: string;
}

/** Whisper/WhisperX JSON: { segments: [{ start (s), text, speaker? }] } or an array directly. */
function parseJson(text: string): ImportedLine[] {
  const data = JSON.parse(text) as { segments?: WhisperSegment[] } | WhisperSegment[];
  const segs = Array.isArray(data) ? data : (data.segments ?? []);
  if (!Array.isArray(segs) || !segs.length) throw E.noSegments();
  return segs.flatMap((s) => {
    if (typeof s.start !== "number" || typeof s.text !== "string") return [];
    const sp = s.speaker ? { speaker: speakerName(s.speaker), text: s.text } : splitSpeaker(s.text);
    const t = clean(sp.text);
    return t ? [{ atMs: Math.round(s.start * 1000), speaker: sp.speaker, text: t }] : [];
  });
}

/** Whisper TSV: “start	end	text” in milliseconds, with header line. */
function parseTsv(text: string): ImportedLine[] {
  return text
    .replace(/\r/g, "")
    .split("\n")
    .flatMap((line) => {
      const [start, , ...rest] = line.split("\t");
      if (!start || !/^\d+$/.test(start)) return [];
      const sp = splitSpeaker(rest.join("\t"));
      const t = clean(sp.text);
      return t ? [{ atMs: Number(start), speaker: sp.speaker, text: t }] : [];
    });
}

/**
 * Splits the content of a transcript file into lines, sorted by their position. The format follows from the extension
 * of `fileName`; with an unknown extension everything with “-->” counts as SRT/VTT. Throws with a message for the
 * UI if the format is unknown or no line has a time.
 */
export function parseTranscript(text: string, fileName: string): ImportedLine[] {
  const ext = fileName.toLowerCase().split(".").pop();
  const body = text.replace(/^﻿/, "");
  let lines: ImportedLine[];
  if (ext === "json") lines = parseJson(body);
  else if (ext === "tsv") lines = parseTsv(body);
  else if (ext === "srt" || ext === "vtt" || body.includes("-->")) lines = parseCues(body);
  else throw E.unknownFormat();
  if (!lines.length) throw E.noTimedLines();
  return lines.sort((a, b) => a.atMs - b.atMs);
}

/** Extensions for the file dialog. */
export const TRANSCRIPT_EXTENSIONS = ["srt", "vtt", "json", "tsv"];
