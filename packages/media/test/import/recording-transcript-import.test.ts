/**
 * Read finished transcripts from Whisper and related tools
 * (`packages/media/src/import/recording-transcript-import.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import {
  decodeRecordingTranscriptFile,
  parseRecordingTranscript,
} from "../../src/import/recording-transcript-import.ts";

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
    expect(parseRecordingTranscript(srt, "a.srt").transcriptLines).toEqual([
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
    expect(parseRecordingTranscript(vtt, "a.vtt").transcriptLines).toEqual([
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
    expect(parseRecordingTranscript(json, "a.json").transcriptLines).toEqual([
      { atMediaMs: 0, speaker: "", text: "Erstes Segment." },
      { atMediaMs: 2100, speaker: "S3", text: "Zweites." },
    ]);
  });

  it("reads Whisper TSV with times in milliseconds", () => {
    const tsv = "start\tend\ttext\n0\t1800\tHallo.\n1800\t4000\tNoch was.\n";
    expect(
      parseRecordingTranscript(tsv, "a.tsv").transcriptLines.map((transcriptLine) => transcriptLine.atMediaMs),
    ).toEqual([0, 1800]);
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
    expect(parseRecordingTranscript(body, fileName)).toEqual({
      format,
      transcriptLines: [{ atMediaMs: 1000, speaker: "", text: "Ja." }],
      untimedTranscriptLineCount: 0,
    });
  });

  /** The lines of a file as “time speaker: text”, to compare them at a glance. */
  const getTranscriptLineTexts = (body: string, fileName: string) =>
    parseRecordingTranscript(body, fileName).transcriptLines.map(
      ({ atMediaMs, speaker, text }) => `${atMediaMs} ${speaker}: ${text}`,
    );

  it.each`
    problem                                              | fileName    | body                                                                                                           | transcriptLineTexts
    ${"written on Windows"}                              | ${"a.srt"}  | ${"1\r\n00:00:01,000 --> 00:00:02,000\r\nJa.\r\nNein.\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,000\r\nDoch."}     | ${["1000 : Ja. Nein.", "3000 : Doch."]}
    ${"written on an old Mac"}                           | ${"a.srt"}  | ${"1\r00:00:01,000 --> 00:00:02,000\rJa.\r\r2\r00:00:03,000 --> 00:00:04,000\rDoch."}                          | ${["1000 : Ja.", "3000 : Doch."]}
    ${"without an empty line between two cues"}          | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\nJa.\n2\n00:00:03,000 --> 00:00:04,000\nDoch."}                            | ${["1000 : Ja.", "3000 : Doch."]}
    ${"with a space in the empty line between two cues"} | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\nJa.\n \n2\n00:00:03,000 --> 00:00:04,000\nDoch."}                         | ${["1000 : Ja.", "3000 : Doch."]}
    ${"with an empty line inside a cue"}                 | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\nJa.\n\nNein.\n\n2\n00:00:03,000 --> 00:00:04,000\nDoch."}                 | ${["1000 : Ja. Nein.", "3000 : Doch."]}
    ${"without a fraction of the second"}                | ${"a.srt"}  | ${"1\n00:01:02 --> 00:01:04\nJa."}                                                                             | ${["62000 : Ja."]}
    ${"with an arrow in the spoken text"}                | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\nHier --> dort."}                                                          | ${["1000 : Hier --> dort."]}
    ${"with a note and a named cue"}                     | ${"a.vtt"}  | ${"WEBVTT\n\nNOTE geprüft\n\nerster\n00:01.000 --> 00:02.000\nJa.\n\nzweiter\n00:03.000 --> 00:04.000\nDoch."} | ${["1000 : Ja.", "3000 : Doch."]}
    ${"with two voices in a cue"}                        | ${"a.vtt"}  | ${"WEBVTT\n\n00:01.000 --> 00:02.000\n<v Anna>Ja.</v>\n<v Ben>Nein.</v>"}                                      | ${["1000 Anna: Ja.", "1000 Ben: Nein."]}
    ${"with markup and entities"}                        | ${"a.vtt"}  | ${"WEBVTT\n\n00:01.000 --> 00:02.000\n<c.gelb>Obst</c> <00:01.500>&amp;&nbsp;Gemüse"}                          | ${["1000 : Obst & Gemüse"]}
    ${"with a font color"}                               | ${"a.srt"}  | ${'1\n00:00:01,000 --> 00:00:02,000\n<font color="#ff0000">Ja.</font>'}                                        | ${["1000 : Ja."]}
    ${"with a sound in brackets"}                        | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\n[Musik]\n\n2\n00:00:03,000 --> 00:00:04,000\n[lacht] Doch."}              | ${["1000 : [Musik]", "3000 : [lacht] Doch."]}
    ${"with other values between the segments"}          | ${"a.json"} | ${'[null,{"start":"1","text":"a"},{"start":-0.02,"text":"Ja.","speaker":null}]'}                               | ${["0 : Ja."]}
  `("reads a file $problem", ({ fileName, body, transcriptLineTexts }) => {
    expect(getTranscriptLineTexts(body, fileName)).toEqual(transcriptLineTexts);
  });

  it.each`
    problem                                               | fileName    | body                                                                                                                             | transcriptLineTexts                            | count
    ${"a letter in the time"}                             | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\nJa.\n\n2\n00:0O:O3,000 --> 00:00:04,000\nNein.\n\n3\n00:00:05,000 --> 00:00:06,000\nDoch."} | ${["1000 : Ja.", "5000 : Doch."]}              | ${1}
    ${"no arrow between the times"}                       | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\nJa.\n\n2\n00:00:03,000 - 00:00:04,000\nNein."}                                              | ${["1000 : Ja."]}                              | ${1}
    ${"no start, without an empty line before the cue"}   | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\nJa.\n2\n--> 00:00:04,000\nNein."}                                                           | ${["1000 : Ja."]}                              | ${1}
    ${"a time that is none in a named cue"}               | ${"a.vtt"}  | ${"WEBVTT\n\nerster\n00:01.000 --> 00:02.000\nJa.\n\nzweiter\n3 s --> 4 s\nNein."}                                               | ${["1000 : Ja."]}                              | ${1}
    ${"a broken time but no text"}                        | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\nJa.\n\n2\n--> 00:00:04,000\n"}                                                              | ${["1000 : Ja."]}                              | ${0}
    ${"spoken arrows and numbers"}                        | ${"a.srt"}  | ${"1\n00:00:01,000 --> 00:00:02,000\nVon 3 --> 4.\n\n2\n00:00:03,000 --> 00:00:04,000\nUm 12:30."}                               | ${["1000 : Von 3 --> 4.", "3000 : Um 12:30."]} | ${0}
    ${"a segment whose start is a text, one without any"} | ${"a.json"} | ${'[{"start":1,"text":"Ja."},{"start":"2","text":"Nein."},{"text":"Doch."},{"text":" "}]'}                                       | ${["1000 : Ja."]}                              | ${2}
    ${"a header, a row without start and a broken row"}   | ${"a.tsv"}  | ${"start\tend\ttext\n1000\t2000\tJa.\n\t4000\tNein.\nund weiter\n"}                                                              | ${["1000 : Ja."]}                              | ${2}
  `(
    "counts the lines without a readable time in a file with $problem",
    ({ fileName, body, transcriptLineTexts, count }) => {
      expect(getTranscriptLineTexts(body, fileName)).toEqual(transcriptLineTexts);
      expect(parseRecordingTranscript(body, fileName).untimedTranscriptLineCount).toBe(count);
    },
  );

  it.each`
    content                      | code
    ${'{"segments":[{"start":1'} | ${"jsonUnreadable"}
    ${""}                        | ${"jsonUnreadable"}
    ${"null"}                    | ${"noSegments"}
    ${'{"segments":{}}'}         | ${"noSegments"}
  `("reports the JSON file “$content” as $code", ({ content, code }) => {
    expect(() => parseRecordingTranscript(content, "a.json")).toThrow(`media/recording-transcript-import.${code}`);
  });

  it.each`
    encoding          | bytes
    ${"UTF-8"}        | ${Buffer.from("Käse – „süß“")}
    ${"UTF-8 (BOM)"}  | ${Buffer.from("\uFEFFKäse – „süß“")}
    ${"UTF-16LE"}     | ${Buffer.from("\uFEFFKäse – „süß“", "utf16le")}
    ${"UTF-16BE"}     | ${Buffer.from("\uFEFFKäse – „süß“", "utf16le").swap16()}
    ${"Windows-1252"} | ${Buffer.from("K\xe4se \x96 \x84s\xfc\xdf\x93", "latin1")}
  `("reads umlauts, dash and quotation marks in $encoding", ({ bytes }) => {
    expect(decodeRecordingTranscriptFile(bytes)).toBe("Käse – „süß“");
  });

  it("reports an unknown format and an empty file", () => {
    expect(() => parseRecordingTranscript("nur Text", "a.txt")).toThrow(
      "media/recording-transcript-import.unknownFormat",
    );
    expect(() => parseRecordingTranscript("WEBVTT\n\n", "a.vtt")).toThrow(
      "media/recording-transcript-import.noTimedLines",
    );
  });
});
