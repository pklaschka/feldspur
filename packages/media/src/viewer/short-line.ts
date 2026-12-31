/**
 * The short form of a line of the session transcript, as the app's preview shows it (design `vorschau`: “V-02” at
 * every transcript line, “F-010 Foto IMG_0230.jpg”, “T-02 · 2 notiert 10:56 Uhr, bezieht sich auf 10:41 – 10:56 Uhr”,
 * “Episode 1 · 10:02 – 10:58 Uhr”, “Ende Episode 1 · Zwischenzeit bis 11:40 Uhr”). The exported viewer keeps the full
 * wording of the session transcript; what the short form leaves out (list of sources, person, where the time comes
 * from) stays within reach as `details`.
 *
 * Built from the line's origin and the session's sources, not by taking the full wording apart: only the two time
 * texts that exist as text alone are read back (`getDiaryTimesText`).
 */
import { toPlainTimeString, type Id, type Source } from "@feldspur/core";
import { CLOCK_WORD_ON_SCREEN, toLineTextWithClockWord, toTextWithClockWord } from "../documents/clock-word.ts";
import type { SessionTranscript, SessionTranscriptEntry } from "../documents/session-transcript.ts";

/** A line of the session transcript in its short form. */
export interface ShortLine {
  /** The short label at the front, with what it names; `null`: the line has none (episode, gap). */
  shortLabel: { text: string; sourceKind: ShortLabelKind } | null;
  /** What stands behind the label in a few words, “Foto IMG_0230.jpg”; empty at a transcript line. */
  title: string;
  /** What the short form leaves out, in the wording of the session transcript; empty: nothing is left out. */
  details: string;
  /** The text of the line that stays as it is (a diary entry's without “Volltext: ”). */
  body: string;
}

/** What a short label names: a recording (“A-01”, “V-02”), a photo (“F-010”) or a diary entry (“T-02 · 2”). */
type ShortLabelKind = Extract<Source["sourceKind"], "audio" | "video" | "photo" | "diary">;

/**
 * The short form of a line.
 *
 * @param diaryEntryLabelById The label of each diary entry as the app writes it (“T-02 · 2”), by the entry's id.
 * @returns `null` for a line that stays in its full wording: a sync signal, a diary entry without a label.
 */
export function getShortLine(
  sessionTranscript: SessionTranscript,
  entry: SessionTranscriptEntry,
  diaryEntryLabelById: ReadonlyMap<Id, string>,
): ShortLine | null {
  const { origin } = entry;
  const lineText = toLineTextWithClockWord(entry, "screen");
  if (entry.kind === "card")
    return {
      shortLabel: null,
      title: getGapTitle(sessionTranscript, entry),
      details: [entry.head, toTextWithClockWord(entry.plainTimeString, "screen"), lineText].filter(Boolean).join(" · "),
      body: "",
    };
  // The viewer writes “Ende: Ende der Montage”; the text alone says it.
  if (entry.kind === "end") return { shortLabel: null, title: lineText, details: "", body: "" };
  if (entry.kind === "episode" && origin?.kind === "episode")
    return {
      shortLabel: null,
      title: `${toMinuteString(origin.plainDateTimeMs)} – ${toMinuteString(origin.endPlainDateTimeMs)}${CLOCK_WORD_ON_SCREEN}`,
      details: lineText,
      body: "",
    };
  if (entry.kind === "diary" && origin?.kind === "diary") {
    const diaryEntryLabel = diaryEntryLabelById.get(origin.id);
    return diaryEntryLabel
      ? {
          shortLabel: { text: diaryEntryLabel, sourceKind: "diary" },
          title: getDiaryTimesText(entry.plainTimeString),
          details: entry.head,
          body: omitFullTextLabel(lineText),
        }
      : null;
  }
  const source =
    origin && origin.kind !== "episode"
      ? sessionTranscript.timelineInput.sources.find(({ id }) => id === origin.id)
      : undefined;
  if (!source || (source.sourceKind !== "audio" && source.sourceKind !== "video" && source.sourceKind !== "photo"))
    return null;
  const shortLabel = { text: source.label, sourceKind: source.sourceKind };
  if (entry.kind === "line") {
    const deviceLabel = sessionTranscript.timelineInput.devices.find((device) => device.id === source.deviceId)?.label;
    return {
      shortLabel,
      title: "",
      details: `Mitschrift aus ${[source.label, deviceLabel].filter(Boolean).join(" · ")}, ${source.fileName}`,
      body: lineText,
    };
  }
  if (entry.kind === "photo") {
    // The first line of the text names file, person and where the time comes from; photo stack and description follow.
    const [fileAndTimeBasis = "", ...furtherLines] = lineText.split("\n");
    return {
      shortLabel,
      title: `Foto ${source.fileName}`,
      details: fileAndTimeBasis,
      body: furtherLines.join("\n"),
    };
  }
  if (entry.kind === "start") {
    // That the recording cannot be heard from its beginning must be read without the tooltip.
    const { montageOmissionText = "" } = entry;
    return {
      shortLabel,
      title: `${source.sourceKind === "video" ? "Video" : "Ton"} ${source.fileName} beginnt`,
      details: montageOmissionText ? lineText.replace(` ${montageOmissionText}`, "") : lineText,
      body: montageOmissionText,
    };
  }
  return null;
}

/**
 * The text of a diary line or a context item without the word “Volltext: ”: the full text is what one expects, so only
 * what differs is said (“Kurzform: …”, “nur Scan”, “Randnotiz: …”). Every entry and margin note begins its own line
 * with its form.
 */
export function omitFullTextLabel(body: string): string {
  return body.replace(/^Volltext: /, "").replace(/^(Randnotiz: )Volltext: /gm, "$1");
}

/**
 * “notiert 10:56 Uhr, bezieht sich auf 10:41 – 10:56 Uhr” from the time text of a diary line (“10:56 (notiert, bezieht
 * sich auf ca. 10:41–10:56)”); the text as it is where it reads otherwise.
 */
function getDiaryTimesText(plainTimeString: string): string {
  const match = /^(\S+) \(notiert, bezieht sich auf ca\. (\S+)–(\S+)\)$/.exec(plainTimeString);
  return match
    ? `notiert ${match[1]}${CLOCK_WORD_ON_SCREEN}, bezieht sich auf ${match[2]} – ${match[3]}${CLOCK_WORD_ON_SCREEN}`
    : toTextWithClockWord(plainTimeString, "screen");
}

/**
 * “Ende Episode 1 · Zwischenzeit bis 11:40 Uhr” for the line of a gap: which episode ended, and until when nothing
 * follows. Before the first episode and after the last there is nothing to end or to wait for, so the words differ.
 */
function getGapTitle({ plan }: SessionTranscript, entry: SessionTranscriptEntry): string {
  const segmentIndex = plan.segments.findIndex(
    (segment) => segment.kind === "card" && segment.montageStartMs === entry.montageMs,
  );
  const gapSegment = plan.segments[segmentIndex];
  if (!gapSegment || gapSegment.endPlainDateTimeMs <= gapSegment.startPlainDateTimeMs) return entry.head;
  const episodeBefore = plan.segments.slice(0, segmentIndex).findLast((segment) => segment.kind === "episode");
  const hasEpisodeAfter = plan.segments.slice(segmentIndex + 1).some((segment) => segment.kind === "episode");
  // “Leerlauf”: the session forms no episodes, the line then says only that a recording ran on.
  const gapWord =
    entry.head === "Leerlauf" ? entry.head : !episodeBefore ? "Vorlauf" : hasEpisodeAfter ? "Zwischenzeit" : "Nachlauf";
  const until = `${gapWord} bis ${toMinuteString(gapSegment.endPlainDateTimeMs)}${CLOCK_WORD_ON_SCREEN}`;
  return episodeBefore?.kind === "episode" && entry.head !== "Leerlauf"
    ? `Ende Episode ${episodeBefore.episode.index} · ${until}`
    : until;
}

/** A time of day to the minute, “10:41”. */
function toMinuteString(plainDateTimeMs: number) {
  return toPlainTimeString(plainDateTimeMs, { smallestUnit: "minute" });
}
