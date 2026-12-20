import { Trans, useLingui } from "@lingui/react/macro";
import type { DeviceView, SessionView } from "../../../../shared/api.ts";
import { isRecording } from "../../../files/index.ts";
import { formatDurationDigits } from "../../../i18n/index.ts";
import { Button, LinkButton, Note } from "../../../ui/index.ts";
import type { SessionChange } from "../useSessionChangeMutation.ts";
import type { LikelyCause } from "./conflictChoices.ts";
import { formatFileCount, formatPointTime } from "./pointText.ts";
import styles from "./LikelyCauseNote.module.css";

/** Properties of `LikelyCauseNote`. */
export interface LikelyCauseNoteProps {
  cause: LikelyCause;
  /** The device of the file; the fix holds for all its files. */
  device: DeviceView;
  sessionView: SessionView;
  /** Makes the change that fixes the cause for the device. */
  onFix: (change: SessionChange) => void;
  /** Leads to the task “Uhren”, where a cause without a button here is set right. */
  onShowClocks: () => void;
  isPending: boolean;
}

/**
 * “Wahrscheinliche Ursache” in the sidebar of a contradiction: what the numbers suggest, and the button that sets it
 * right for the whole device, with what that covers said beforehand. Where only the device's clock can set it right,
 * a link leads to “Uhren”.
 */
export function LikelyCauseNote({ cause, device, sessionView, onFix, onShowClocks, isPending }: LikelyCauseNoteProps) {
  const { i18n } = useLingui();
  const deviceLabel = device.label;
  if (cause.kind === "stampIsEnd") {
    const startText = formatPointTime(cause.startPlainDateTimeMs);
    const endText = formatPointTime(cause.endPlainDateTimeMs);
    const durationText = formatDurationDigits(cause.durationMs);
    const recordings = sessionView.sources.filter((source) => source.deviceId === device.id && isRecording(source));
    const recordingCountText = formatFileCount(recordings, i18n);
    return (
      <Note tone="warn" className={styles.likelyCauseNote}>
        <p>
          <Trans comment="Sidebar of a contradiction: the probable cause; {startText}, {endText}: times like 10:24:12; {durationText}: a length like 7:28">
            <b>Wahrscheinliche Ursache:</b> Die Metadaten nennen das Ende der Aufnahme. {startText} plus {durationText}{" "}
            Länge ergibt {endText}.
          </Trans>
        </p>
        <Button
          size="sm"
          disabled={isPending}
          onClick={() => onFix((platform) => platform.setDeviceStampMeaning(device.id, "end"))}
        >
          <Trans comment="Button in the sidebar of a contradiction: from now on the metadata of this device's recordings count as their end; {deviceLabel}: name of the device">
            Bei {deviceLabel} immer als Ende lesen
          </Trans>
        </Button>
        <p className={styles.reach}>
          <Trans comment="Below the button that fixes the probable cause of a contradiction: what it covers; {recordingCountText}: a count like “1 Video”">
            Gilt für {recordingCountText} in diesem Einsatz und für alle, die du später von diesem Gerät einsammelst.
          </Trans>
        </p>
      </Note>
    );
  }
  if (cause.kind === "utc") {
    const readsAsUtc = device.timestampsAreUtc;
    return (
      <Note tone="warn" className={styles.likelyCauseNote}>
        <p>
          {readsAsUtc ? (
            <Trans comment="Sidebar of a contradiction: the probable cause">
              <b>Wahrscheinliche Ursache:</b> Als Ortszeit gelesen passen die Zeitstempel dieses Geräts zusammen.
              Feldspur rechnet sie bisher aus UTC um.
            </Trans>
          ) : (
            <Trans comment="Sidebar of a contradiction: the probable cause">
              <b>Wahrscheinliche Ursache:</b> Aus UTC umgerechnet passen die Zeitstempel dieses Geräts zusammen.
              Feldspur liest sie bisher als Ortszeit.
            </Trans>
          )}
        </p>
        <Button
          size="sm"
          disabled={isPending}
          onClick={() => onFix((platform) => platform.setDeviceUtc(device.id, !readsAsUtc))}
        >
          {readsAsUtc ? (
            <Trans comment="Button in the sidebar of a contradiction: read this device's timestamps as local time; {deviceLabel}: name of the device">
              Bei {deviceLabel} als Ortszeit lesen
            </Trans>
          ) : (
            <Trans comment="Button in the sidebar of a contradiction: convert this device's timestamps from UTC; {deviceLabel}: name of the device">
              Bei {deviceLabel} aus UTC umrechnen
            </Trans>
          )}
        </Button>
        <p className={styles.reach}>
          <Trans comment="Below the button that fixes the probable cause of a contradiction: what it covers">
            Gilt für alle Dateien dieses Geräts mit einem solchen Zeitstempel.
          </Trans>
        </p>
      </Note>
    );
  }
  return (
    <Note tone="warn" className={styles.likelyCauseNote}>
      <p>
        {cause.kind === "hours" ? (
          <Trans comment="Sidebar of a contradiction: the probable cause">
            <b>Wahrscheinliche Ursache:</b> Der Abstand ist ein glatter Betrag von Stunden oder Viertelstunden. Das
            spricht für Zeitzone oder Sommerzeit der Geräteuhr.
          </Trans>
        ) : (
          <Trans comment="Sidebar of a contradiction: the probable cause">
            <b>Wahrscheinliche Ursache:</b> Eine Uhrzeit, die du kennst, steht gegen die abgeglichene Uhr des Geräts.
            Das spricht dafür, dass der Abgleich der Uhr nicht stimmt.
          </Trans>
        )}
      </p>
      <LinkButton onClick={onShowClocks}>
        <Trans comment="Link in the sidebar of a contradiction: leads to the task “Uhren”">Zu den Uhren</Trans>
      </LinkButton>
    </Note>
  );
}
