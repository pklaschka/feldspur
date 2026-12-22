/**
 * Read finished transcripts from Whisper and related tools
 * (`packages/media/src/transcript-import.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import { parseTranscript } from "../src/transcript-import.ts";

// Invented examples in the formats that Whisper and related tools write.
describe("reading automatic transcripts", () => {
  it("reads SRT, speakers from diarization become S1, S2 …", () => {
    const srt = `1
00:00:01,500 --> 00:00:04,000
[SPEAKER_00]: Guten Morgen, ist hier noch frei?

2
00:01:02,040 --> 00:01:05,000
[SPEAKER_01]: Ja, gleich neben dem Käsestand.
`;
    expect(parseTranscript(srt, "a.srt").transcriptLines).toEqual([
      { atMediaMs: 1500, speaker: "S1", text: "Guten Morgen, ist hier noch frei?" },
      { atMediaMs: 62_040, speaker: "S2", text: "Ja, gleich neben dem Käsestand." },
    ]);
  });

  it("reads WebVTT with voice tags and hours", () => {
    const vtt = `WEBVTT

00:00.250 --> 00:02.000
<v Interviewer>Wie lange stehen Sie schon hier?</v>

01:02:03.500 --> 01:02:05.000
Seit sieben.
`;
    expect(parseTranscript(vtt, "a.vtt").transcriptLines).toEqual([
      { atMediaMs: 250, speaker: "Interviewer", text: "Wie lange stehen Sie schon hier?" },
      { atMediaMs: 3_723_500, speaker: "", text: "Seit sieben." },
    ]);
  });

  it("reads Whisper JSON and WhisperX with speaker field", () => {
    const json = JSON.stringify({
      text: "…",
      segments: [
        { id: 0, start: 0.0, end: 2.1, text: " Erstes Segment." },
        { id: 1, start: 2.1, end: 4, text: " Zweites.", speaker: "SPEAKER_02" },
      ],
    });
    expect(parseTranscript(json, "a.json").transcriptLines).toEqual([
      { atMediaMs: 0, speaker: "", text: "Erstes Segment." },
      { atMediaMs: 2100, speaker: "S3", text: "Zweites." },
    ]);
  });

  it("reads Whisper TSV with times in milliseconds", () => {
    const tsv = "start\tend\ttext\n0\t1800\tHallo.\n1800\t4000\tNoch was.\n";
    expect(parseTranscript(tsv, "a.tsv").transcriptLines.map((transcriptLine) => transcriptLine.atMediaMs)).toEqual([
      0, 1800,
    ]);
  });

  it.each`
    fileName      | body                                              | format
    ${"a.srt"}    | ${"1\n00:00:01,000 --> 00:00:02,000\nJa."}        | ${"srt"}
    ${"A.VTT"}    | ${"WEBVTT\n\n00:01.000 --> 00:02.000\nJa."}       | ${"vtt"}
    ${"a.json"}   | ${'[{"start":1,"text":"Ja."}]'}                   | ${"json"}
    ${"a.tsv"}    | ${"1000\t2000\tJa."}                              | ${"tsv"}
    ${"a.txt"}    | ${"\uFEFFWEBVTT\n\n00:01.000 --> 00:02.000\nJa."} | ${"vtt"}
    ${"untitled"} | ${"1\n00:00:01,000 --> 00:00:02,000\nJa."}        | ${"srt"}
  `("says that $fileName is $format", ({ fileName, body, format }) => {
    expect(parseTranscript(body, fileName)).toEqual({
      format,
      transcriptLines: [{ atMediaMs: 1000, speaker: "", text: "Ja." }],
    });
  });

  it("reports an unknown format and an empty file", () => {
    expect(() => parseTranscript("nur Text", "a.txt")).toThrow("media/transcript-import.unknownFormat");
    expect(() => parseTranscript("WEBVTT\n\n", "a.vtt")).toThrow("media/transcript-import.noTimedLines");
  });
});
