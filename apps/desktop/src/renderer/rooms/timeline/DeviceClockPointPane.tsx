import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceView } from "../../../shared/api.ts";
import { AnchorPointPane, AnchorPointTime } from "./AnchorPointPane.tsx";
import { getDeviceClockPlainDateTimeMs, isRecording, type AnchorPoint } from "./anchorPoints.ts";
import { FilePicker } from "./FilePicker.tsx";
import { FramePicker } from "./FramePicker.tsx";

/** Properties of `DeviceClockPointPane`. */
export interface DeviceClockPointPaneProps {
  deviceLabel: string;
  /** The device's files that lie on the axis by its clock. */
  files: readonly SourceView[];
  deviceClockPoint: AnchorPoint;
  onChange: (deviceClockPoint: AnchorPoint) => void;
}

/**
 * The first pane of “Anker setzen”: a point in a file of the device whose clock is to be synced. The `FilePicker` below the
 * picture chooses the file; beside it stands what the device's clock showed at the point.
 */
export function DeviceClockPointPane({ deviceLabel, files, deviceClockPoint, onChange }: DeviceClockPointPaneProps) {
  const { t } = useLingui();
  const { source } = deviceClockPoint;
  return (
    <AnchorPointPane
      stepNumber={1}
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
        isRecording(source) ? (
          <>
            <Trans comment="In “Anker setzen” above the time the device's clock showed at the point of a recording">
              Die Aufnahme sagt
            </Trans>
            <AnchorPointTime plainTimeString={toPlainTimeString(getDeviceClockPlainDateTimeMs(deviceClockPoint))} />
            <Trans comment="Hint in the first pane of “Anker setzen” when the chosen file is a recording">
              Such eine Stelle, deren Moment du in einer anderen Aufnahme wiederfindest.
            </Trans>
          </>
        ) : (
          <>
            <Trans comment="In “Anker setzen” above the time the device's clock showed when a photo was taken">
              Das Foto sagt
            </Trans>
            <AnchorPointTime plainTimeString={toPlainTimeString(getDeviceClockPlainDateTimeMs(deviceClockPoint))} />
            <Trans comment="Hint in the first pane of “Anker setzen” when the chosen file is a photo">
              Wähl ein Foto, dessen Moment du in einer Aufnahme wiederfindest.
            </Trans>
          </>
        )
      }
    />
  );
}
