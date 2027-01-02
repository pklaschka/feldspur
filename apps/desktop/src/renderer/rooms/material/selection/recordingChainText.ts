/** The messages after several recordings were chained or separated. */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SourceView } from "../../../../shared/api/index.ts";
import { NOTIFYING_STEP } from "../../../../shared/steps.ts";
import type { UndoMessageText } from "../../../platform/index.ts";
import type { RecordingsToChain } from "../model/index.ts";

/** Up to this many recordings are all listed; for more, only the first and the last. */
const NAMED_RECORDINGS_LIMIT = 4;

/** The message after recordings were chained: how many, which ones in their order, and what they were ordered by. */
export function getRecordingsChainedText(recordingsToChain: RecordingsToChain, i18n: I18n): UndoMessageText {
  const { recordingsInOrder, isOrderedByStartTime } = recordingsToChain;
  const recordingCount = recordingsInOrder.length;
  const recordingLabels = formatRecordingLabels(recordingsInOrder, i18n);
  return {
    stepName: NOTIFYING_STEP.recordingsChained,
    lead: i18n._(
      msg({
        comment:
          "First sentence of the message after several recordings were chained, each now continuing the one before; {recordingLabels}: their short labels in order, “A-01, A-02” or “A-01 bis A-08”",
        message: plural(recordingCount, {
          one: `Eine Aufnahme als Folgeaufnahme markiert: ${recordingLabels}.`,
          other: `# Aufnahmen als Folgeaufnahmen markiert: ${recordingLabels}.`,
        }),
      }),
    ),
    text: i18n._(getRecordingOrderText(isOrderedByStartTime)),
  };
}

/**
 * The message after recordings of a chain were separated: how many, which ones, and how many of them no longer have a
 * time of day.
 *
 * @param separatedRecordings The recordings as they are after the change, in the order of their former chain.
 */
export function getRecordingsSeparatedText(separatedRecordings: readonly SourceView[], i18n: I18n): UndoMessageText {
  const recordingCount = separatedRecordings.length;
  const recordingLabels = formatRecordingLabels(separatedRecordings, i18n);
  const untimedCount = separatedRecordings.filter((recording) => recording.startPlainDateTimeMs === null).length;
  return {
    stepName: NOTIFYING_STEP.recordingsSeparated,
    lead: i18n._(
      msg({
        comment:
          "First sentence of the message after chained recordings were separated again; {recordingLabels}: their short labels in order, “A-01, A-02” or “A-01 bis A-08”",
        message: plural(recordingCount, {
          one: `Eine Aufnahme nicht mehr als Folgeaufnahme markiert: ${recordingLabels}.`,
          other: `# Aufnahmen nicht mehr als Folgeaufnahmen markiert: ${recordingLabels}.`,
        }),
      }),
    ),
    text:
      untimedCount === 0
        ? ""
        : i18n._(
            msg({
              comment:
                "Second sentence of the message after chained recordings were separated: some of them got their time of day only from the chain",
              message: plural(untimedCount, {
                one: "Eine davon hat jetzt keine Uhrzeit.",
                other: "# davon haben jetzt keine Uhrzeit.",
              }),
            }),
          ),
  };
}

/**
 * The second sentence after chaining: that each recording continues the one before it, and what they were ordered by.
 */
function getRecordingOrderText(isOrderedByStartTime: boolean): MessageDescriptor {
  // lingui-set comment="Second sentence of the message after several recordings were chained: what put them in order"
  if (isOrderedByStartTime) return msg`Jede setzt jetzt die davor fort, geordnet nach der Uhrzeit.`;
  return msg`Jede setzt jetzt die davor fort, geordnet nach dem Dateinamen.`;
  // lingui-reset
}

/** Lists the short labels of recordings: a few as “A-01, A-02, A-03”, more as “A-01 bis A-08”. */
function formatRecordingLabels(recordings: readonly SourceView[], i18n: I18n): string {
  const labels = recordings.map((recording) => recording.label);
  if (labels.length <= NAMED_RECORDINGS_LIMIT) return labels.join(", ");
  const [firstLabel, lastLabel] = [labels[0]!, labels.at(-1)!];
  return i18n._(
    msg({
      comment: "{firstLabel}, {lastLabel}: short labels of the first and the last of several files, “A-01 bis A-08”",
      message: `${firstLabel} bis ${lastLabel}`,
    }),
  );
}
