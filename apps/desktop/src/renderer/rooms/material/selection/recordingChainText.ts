/**
 * The messages with “Rückgängig” after several recordings were chained or separated again. Pure functions; the catalog
 * is passed in.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SourceView } from "../../../../shared/api/index.ts";
import { NOTIFYING_STEP } from "../../../../shared/steps.ts";
import type { UndoMessageText } from "../../../platform/index.ts";
import type { RecordingsToChain } from "../model/index.ts";

/** Up to so many recordings are named one by one; of more only the first and the last. */
const NAMED_RECORDINGS_LIMIT = 4;

/** What to say after recordings were chained: how many, which in their order, and what put them in order. */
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
          one: `Eine Aufnahme aneinandergehängt: ${recordingLabels}.`,
          other: `# Aufnahmen aneinandergehängt: ${recordingLabels}.`,
        }),
      }),
    ),
    text: i18n._(getRecordingOrderText(isOrderedByStartTime)),
  };
}

/**
 * What to say after recordings of a chain were separated: how many, which, and how many of them have no time of day
 * now.
 *
 * @param separatedRecordings The recordings in the order of their former chain, as they are after the step.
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
          one: `Eine Aufnahme voneinander gelöst: ${recordingLabels}.`,
          other: `# Aufnahmen voneinander gelöst: ${recordingLabels}.`,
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

/** The second sentence after chaining: what each recording does now, and what put them in order. */
function getRecordingOrderText(isOrderedByStartTime: boolean): MessageDescriptor {
  // lingui-set comment="Second sentence of the message after several recordings were chained: what put them in order"
  if (isOrderedByStartTime) return msg`Jede setzt jetzt die davor fort, geordnet nach der Uhrzeit.`;
  return msg`Jede setzt jetzt die davor fort, geordnet nach dem Dateinamen.`;
  // lingui-reset
}

/** The short labels of recordings: all of a few (“A-01, A-02, A-03”), of more the ends (“A-01 bis A-08”). */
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
