/**
 * What “Vorschläge aus den Tonspuren suchen” says when it had nothing to compare: why, and what helps. The search
 * itself (`packages/media/src/analysis/sync.ts`) names the reason as a value.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { AnchorSearchIssue, SessionView } from "../../../../../shared/api/index.ts";
import { formatLabelList } from "../../../../i18n/index.ts";

/**
 * The sentence for the message at the edge of the window.
 *
 * @param sessionView The session's view the search answered with; it knows the labels of recordings and devices.
 */
// long-function: one sentence per reason, side by side so their wording stays alike.
export function getAnchorSearchIssueMessage(
  anchorSearchIssue: AnchorSearchIssue,
  sessionView: SessionView,
  locale: string,
): MessageDescriptor {
  const formatRecordingLabels = (sourceIds: readonly string[]) =>
    formatLabelList(
      sessionView.sources.filter((source) => sourceIds.includes(source.id)).map((source) => source.label),
      locale,
    );
  switch (anchorSearchIssue.issueKind) {
    case "referenceUntimed": {
      const recordingCount = anchorSearchIssue.sourceIds.length;
      const recordingLabels = formatRecordingLabels(anchorSearchIssue.sourceIds);
      return msg({
        comment:
          "Message after searching the audio tracks: nothing was compared, because the recordings of the reference clock have no time of day; {recordingLabels}: their short labels, like A-01",
        message: plural(recordingCount, {
          one: `${recordingLabels} hat noch keine Uhrzeit. Trag eine ungefähre ein, dann kann Feldspur vergleichen.`,
          other: `${recordingLabels} haben noch keine Uhrzeit. Trag ungefähre ein, dann kann Feldspur vergleichen.`,
        }),
      });
    }
    case "placedByHand": {
      const recordingCount = anchorSearchIssue.sourceIds.length;
      const recordingLabels = formatRecordingLabels(anchorSearchIssue.sourceIds);
      return msg({
        comment:
          "Message after searching the audio tracks: nothing was compared, because what is left lies at a time the researcher typed; {recordingLabels}: short labels of those recordings, like V-02",
        message: plural(recordingCount, {
          one: `Nichts zu vergleichen: ${recordingLabels} liegt nach deiner Uhrzeit. Genauer geht es mit einem Anker von Hand.`,
          other: `Nichts zu vergleichen: ${recordingLabels} liegen nach deinen Uhrzeiten. Genauer geht es mit Ankern von Hand.`,
        }),
      });
    }
    case "referenceWithoutSound": {
      const deviceLabel =
        sessionView.allDevices.find((device) => device.id === anchorSearchIssue.deviceId)?.label ?? "";
      return msg({
        comment:
          "Message after searching the audio tracks: nothing was compared, because the device with the reference clock has no recording with sound; {deviceLabel}: its name",
        message: `Nichts zu vergleichen: ${deviceLabel} ist die Referenzuhr und hat keine Aufnahme mit Ton. Wähle ein Gerät mit Ton als Referenzuhr, oder setz Anker von Hand.`,
      });
    }
    case "noSound":
      return msg({
        comment: "Message after searching the audio tracks: no recording has a sound track that can be read",
        message: "Nichts zu vergleichen: Keine Aufnahme hat eine lesbare Tonspur. Setz Anker von Hand.",
      });
    case "oneDeviceWithSound":
      return msg({
        comment:
          "Message after searching the audio tracks: all recordings with sound come from one device, so there is nothing to compare them with",
        message: "Nichts zu vergleichen: Nur ein Gerät hat Aufnahmen mit Ton. Setz für andere Uhren Anker von Hand.",
      });
    case "noReferenceClock":
      return msg({
        comment:
          "Message after searching the audio tracks: nothing was compared, because no device is the reference clock. “Als Referenzuhr nehmen” is the entry in the menu of a device's row",
        message:
          "Nichts zu vergleichen: Keine Uhr ist die Referenzuhr. Wähl im Menü eines Geräts „Als Referenzuhr nehmen“.",
      });
    case "everyClockAnchored":
      return msg({
        comment:
          "Message after searching the audio tracks: nothing was compared, because every clock is synced by an anchor; what to do to search again",
        message:
          "Nichts zu vergleichen: Jede Uhr mit Ton hat schon einen Anker. Lösch einen Anker, um seine Uhr neu zu suchen.",
      });
  }
}
