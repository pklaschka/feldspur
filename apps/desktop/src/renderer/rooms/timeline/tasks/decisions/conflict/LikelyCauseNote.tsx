import { Trans, useLingui } from "@lingui/react/macro";
import type { DeviceView, SessionView } from "../../../../../../shared/api/index.ts";
import { formatDurationDigits, formatFileCount } from "../../../../../i18n/index.ts";
import { Button, LinkButton, Note } from "../../../../../ui/index.ts";
import type { SessionChange } from "../../../useSessionChangeMutation.ts";
import type { LikelyCause } from "../../../model/index.ts";
import { toPlainTimeStringWithSeconds } from "../decisionPointText.ts";
import { isRecording } from "../../../../../model/index.ts";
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
export function LikelyCauseNote(props: LikelyCauseNoteProps) {
  const { cause } = props;
  return (
    <Note tone="warn" className={styles.likelyCauseNote}>
      {cause.kind === "stampIsEnd" ? (
        <StampIsEndCause {...props} cause={cause} />
      ) : cause.kind === "utc" ? (
        <UTCCause {...props} />
      ) : (
        <ClockCause isHoursShift={cause.kind === "hours"} onShowClocks={props.onShowClocks} />
      )}
    </Note>
  );
}

/** The metadata name the end of the recording; the button reads them so for the whole device. */
function StampIsEndCause(props: LikelyCauseNoteProps & { cause: Extract<LikelyCause, { kind: "stampIsEnd" }> }) {
  const { cause, device, sessionView, onFix, isPending } = props;
  const { i18n } = useLingui();
  const deviceLabel = device.label;
  const startText = toPlainTimeStringWithSeconds(cause.startPlainDateTimeMs);
  const endText = toPlainTimeStringWithSeconds(cause.endPlainDateTimeMs);
  const durationText = formatDurationDigits(cause.durationMs);
  const recordings = sessionView.sources.filter((source) => source.deviceId === device.id && isRecording(source));
  const recordingCountText = formatFileCount(recordings, i18n);
  return (
    <>
      <p>
        <Trans comment="Sidebar of a contradiction: the probable cause; {startText}, {endText}: times like 10:24:12; {durationText}: a length like 7:28">
          <b>Wahrscheinliche Ursache:</b> Die Metadaten nennen das Ende der Aufnahme.{" "}
          <time dateTime={startText}>{startText}</time> plus {durationText} Länge ergibt genau{" "}
          <time dateTime={endText}>{endText}</time>.
        </Trans>
      </p>
      <Button
        size="sm"
        className={styles.fixButton}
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
    </>
  );
}

/** The device's timestamps fit in the other reading (UTC or local time); the button switches the reading. */
function UTCCause({ device, onFix, isPending }: LikelyCauseNoteProps) {
  const deviceLabel = device.label;
  const readsAsUTC = device.timestampsAreUTC;
  return (
    <>
      <p>
        {readsAsUTC ? (
          <Trans comment="Sidebar of a contradiction: the probable cause">
            <b>Wahrscheinliche Ursache:</b> Als Ortszeit gelesen passen die Zeitstempel dieses Geräts zusammen. Feldspur
            rechnet sie bisher aus UTC um.
          </Trans>
        ) : (
          <Trans comment="Sidebar of a contradiction: the probable cause">
            <b>Wahrscheinliche Ursache:</b> Aus UTC umgerechnet passen die Zeitstempel dieses Geräts zusammen. Feldspur
            liest sie bisher als Ortszeit.
          </Trans>
        )}
      </p>
      <Button
        size="sm"
        className={styles.fixButton}
        disabled={isPending}
        onClick={() => onFix((platform) => platform.setDeviceUTC(device.id, !readsAsUTC))}
      >
        {readsAsUTC ? (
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
    </>
  );
}

/** A cause only the device's clock sets right: an even shift of hours, or a synced clock against a known time. */
function ClockCause({ isHoursShift, onShowClocks }: { isHoursShift: boolean; onShowClocks: () => void }) {
  return (
    <>
      <p>
        {isHoursShift ? (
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
    </>
  );
}
