import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceView } from "../../../../../../shared/api/index.ts";
import { AnchorPointPane, AnchorPointTime } from "./AnchorPointPane.tsx";
import { FilePicker } from "./FilePicker.tsx";
import { FramePicker } from "./framePicker/index.ts";
import type { ReferenceTimeOrigin } from "./ReferencePointPane.tsx";
import { isRecording } from "../../../../../model/index.ts";
import { type AnchorPoint, getDeviceClockPlainDateTimeMs } from "../../../model/index.ts";

/** Properties of `DeviceClockPointPane`. */
export interface DeviceClockPointPaneProps {
  deviceLabel: string;
  /** The device's files that are placed on the axis by its clock. */
  files: readonly SourceView[];
  deviceClockPoint: AnchorPoint;
  onChange: (deviceClockPoint: AnchorPoint) => void;
  /** Where the time of the moment comes from, as chosen in the second pane; the hint follows it. */
  referenceTimeOrigin: ReferenceTimeOrigin;
  /** The recording the shared playback plays in “Anker setzen”, `null` while there is none. */
  playedFileId: string | null;
  /** Called as the controls of a recording in this pane are used: from then on the shared playback plays it. */
  onClaimPlayback: (fileId: string) => void;
}

/**
 * What the file of the first point can be, each with the words above the time the device's clock showed there. A
 * diary scan counts as a photo: it, too, shows one moment.
 */
const DEVICE_CLOCK_TIME_LEADS = {
  /** A recording: the point is a place in it. */
  recording: msg({
    comment: "In “Anker setzen” above the time the device's clock showed at the point of a recording",
    message: "Die Aufnahme sagt",
  }),
  /** A photo: the point is the moment it was taken. */
  photo: msg({
    comment: "In “Anker setzen” above the time the device's clock showed when a photo was taken",
    message: "Das Foto sagt",
  }),
} as const satisfies Record<string, MessageDescriptor>;

/** What the file of the first point is: a recording or a photo. */
type DeviceClockFileKind = keyof typeof DEVICE_CLOCK_TIME_LEADS;

/**
 * The hint below the time in the first pane: what kind of point to look for, by where the time of the moment comes
 * from (the second pane) and whether the chosen file is a recording or a photo.
 */
const DEVICE_CLOCK_POINT_HINT = {
  recording: {
    recording: msg({
      comment: "Hint in the first pane of “Anker setzen” when the chosen file is a recording",
      message: "Such eine Stelle, deren Moment du in einer anderen Aufnahme wiederfindest.",
    }),
    photo: msg({
      comment: "Hint in the first pane of “Anker setzen” when the chosen file is a photo",
      message: "Wähl ein Foto, dessen Moment du in einer Aufnahme wiederfindest.",
    }),
  },
  observedTime: {
    recording: msg({
      comment:
        "Hint in the first pane of “Anker setzen” when the chosen file is a recording and the time is seen or heard in it (step 2: “Uhrzeit ist zu sehen oder zu hören”)",
      message: "Such die Stelle, an der eine Uhrzeit zu sehen ist oder angesagt wird.",
    }),
    photo: msg({
      comment:
        "Hint in the first pane of “Anker setzen” when the chosen file is a photo and the time is seen in it (step 2: “Uhrzeit ist zu sehen oder zu hören”)",
      message: "Wähl ein Foto, auf dem eine Uhrzeit zu sehen ist, etwa eine Uhr oder ein Bildschirm.",
    }),
  },
} as const satisfies Record<ReferenceTimeOrigin, Record<DeviceClockFileKind, MessageDescriptor>>;

/**
 * The first pane of “Anker setzen”: a point in a file of the device whose clock is to be synced. The `FilePicker` below
 * the picture chooses the file; beside it are the time the device's clock showed at the point and a hint about what
 * point to look for: one found again in a recording, or one at which a time can be seen or heard.
 */
export function DeviceClockPointPane(props: DeviceClockPointPaneProps) {
  const { deviceLabel, files, deviceClockPoint, onChange, referenceTimeOrigin, playedFileId } = props;
  const { t, i18n } = useLingui();
  const { source } = deviceClockPoint;
  const fileKind: DeviceClockFileKind = isRecording(source) ? "recording" : "photo";
  return (
    <AnchorPointPane
      anchorPointKind="deviceClock"
      heading={
        <Trans comment="Heading of the first pane of “Anker setzen”; {deviceLabel}: name of the device whose clock is synced">
          Eine Stelle in {deviceLabel}
        </Trans>
      }
      file={
        <>
          <FramePicker
            key={source.id}
            source={source}
            atMediaMs={deviceClockPoint.atMediaMs}
            onChange={(atMediaMs) => onChange({ source, atMediaMs })}
            isPlayedByPlayback={playedFileId === source.id}
            onClaimPlayback={() => props.onClaimPlayback(source.id)}
          />
          <FilePicker
            label={t({
              comment:
                "Name of the row of a device's files to choose from in “Anker setzen”; {deviceLabel}: name of the device",
              message: `Dateien von ${deviceLabel}`,
            })}
            files={files}
            selectedFileId={source.id}
            onSelect={(file) => onChange({ source: file, atMediaMs: 0 })}
          />
        </>
      }
      timeAtPoint={
        <>
          {i18n._(DEVICE_CLOCK_TIME_LEADS[fileKind])}
          <AnchorPointTime plainTimeString={toPlainTimeString(getDeviceClockPlainDateTimeMs(deviceClockPoint))} />
          {i18n._(DEVICE_CLOCK_POINT_HINT[referenceTimeOrigin][fileKind])}
        </>
      }
    />
  );
}
