import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { SECOND_DURATION_MS, toMilliseconds } from "@feldspur/core/time";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import type { DeviceView, SessionView } from "../../../../../../shared/api/index.ts";
import { formatDurationDigitsWithDays } from "../../../../../i18n/index.ts";
import type { Platform } from "../../../../../platform/index.ts";
import { Button, Kbd, Segmented, TextInput } from "../../../../../ui/index.ts";
import { DeviceClockName } from "./DeviceClockName.tsx";
import {
  OFFSET_SIGN_BY_DIRECTION,
  parseTypedOffsetDurationMs,
  splitAheadOfReferenceMs,
  type OffsetDirection,
} from "./deviceClockOffset.ts";
import styles from "./DeviceClockOffsetRow.module.css";

/** Properties of `DeviceClockOffsetRow`. */
export interface DeviceClockOffsetRowProps {
  device: DeviceView;
  /** Makes the change to the device's clock; the caller reports what fails. */
  onChange: (call: (platform: Platform) => Promise<SessionView>) => void;
  /** Turns the row back into a plain one, after “Festhalten” as after “Abbrechen”. */
  onClose: () => void;
}

/** Properties of `OffsetFields`. */
interface OffsetFieldsProps {
  device: DeviceView;
  text: string;
  direction: OffsetDirection;
  isInvalid: boolean;
  /** Id of the cell with the sentence that explains the field. */
  hintId: string;
  onTextChange: (text: string) => void;
  onDirectionChange: (direction: OffsetDirection) => void;
  /** Enter in the field: keep the entry (does nothing while it is no offset). */
  onKeep: () => void;
  /** Esc in the field: give the entry up. */
  onCancel: () => void;
}

/**
 * A device's row in the table of clocks while its offset is typed by hand: a field for the offset (“1:03”, also
 * “1:02:03”, “103” or “1 T 0:12”) with the choice “geht vor” or “geht nach” next to it, a sentence that says what
 * the entry would do, and “Festhalten” and “Abbrechen”. Enter in the field keeps the entry, Esc gives it up. Whole
 * days go to the correction of the clock's date, the rest is the offset; both in one step. An emptied field takes
 * both away again. The field has the focus as the row opens; the caller gives it back to the row's menu afterwards.
 */
export function DeviceClockOffsetRow({ device, onChange, onClose }: DeviceClockOffsetRowProps) {
  const { i18n } = useLingui();
  const hintId = useId();
  const aheadOfReferenceMs = getAheadOfReferenceMs(device);
  const [text, setText] = useState(
    aheadOfReferenceMs === null ? "" : formatDurationDigitsWithDays(aheadOfReferenceMs, i18n.locale),
  );
  const [direction, setDirection] = useState<OffsetDirection>((aheadOfReferenceMs ?? 0) < 0 ? "behind" : "ahead");
  const isEmpty = text.trim() === "";
  const typedDurationMs = parseTypedOffsetDurationMs(text);
  const typedAheadOfReferenceMs =
    typedDurationMs === null ? null : OFFSET_SIGN_BY_DIRECTION[direction] * typedDurationMs;
  const isInvalid = !isEmpty && typedAheadOfReferenceMs === null;
  const keepOffset = () => {
    if (isInvalid) return;
    if (typedAheadOfReferenceMs !== null) {
      const { offsetMs, dateShiftDays } = splitAheadOfReferenceMs(typedAheadOfReferenceMs);
      onChange((platform) => platform.setDeviceOffset(device.id, offsetMs, dateShiftDays));
    } else if (aheadOfReferenceMs !== null) {
      // The field showed the days as well, so an emptied field takes back the correction of the date too.
      onChange((platform) => platform.setDeviceOffset(device.id, null, 0));
    }
    onClose();
  };
  return (
    <tr className={styles.deviceClockOffsetRow}>
      <DeviceClockName device={device} />
      <td>
        <OffsetFields
          device={device}
          text={text}
          direction={direction}
          isInvalid={isInvalid}
          hintId={hintId}
          onTextChange={setText}
          onDirectionChange={setDirection}
          onKeep={keepOffset}
          onCancel={onClose}
        />
      </td>
      <td id={hintId} className={styles.hint} data-invalid={isInvalid || undefined}>
        <OffsetHint device={device} typedAheadOfReferenceMs={typedAheadOfReferenceMs} isEmpty={isEmpty} />
      </td>
      <td>
        <span className={styles.actions}>
          <Button size="sm" variant="primary" disabled={isInvalid} onClick={keepOffset}>
            <Trans comment="Button that keeps the offset typed for a device's clock; the key Enter does the same">
              Festhalten
            </Trans>
            <Kbd>
              <Trans comment="Name of the Enter key, shown on the button it presses">Enter</Trans>
            </Kbd>
          </Button>
          <Button size="sm" onClick={onClose}>
            <Trans comment="Button that gives up typing a clock's offset">Abbrechen</Trans>
          </Button>
        </span>
      </td>
    </tr>
  );
}

/** The field for the offset and the choice “geht vor” or “geht nach” beside it, in the cell “Abweichung”. */
function OffsetFields(props: OffsetFieldsProps) {
  const { t } = useLingui();
  const deviceLabel = props.device.label;
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    // The key belongs to the field: nothing around it (a key binding, a dialog) gets it as well.
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Enter") props.onKeep();
    else props.onCancel();
  };
  return (
    <span className={styles.fields}>
      <TextInput
        className={styles.offsetInput}
        // The row turns into fields because the person chose to type: the field is where they continue.
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the field appears because the person chose to type here
        autoFocus
        inputMode="numeric"
        value={props.text}
        aria-invalid={props.isInvalid || undefined}
        aria-describedby={props.hintId}
        aria-label={t({
          comment: "Name of the field for typing how far a device's clock is off; {deviceLabel}: the device's name",
          message: `Abweichung der Uhr von ${deviceLabel}`,
        })}
        onChange={(event) => props.onTextChange(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <Segmented
        size="sm"
        label={t({
          comment: "Name of the choice next to the offset field: which way the clock is off",
          message: "Richtung der Abweichung",
        })}
        value={props.direction}
        onChange={props.onDirectionChange}
        choices={[
          { value: "ahead", label: t({ comment: "Choice: the clock runs ahead", message: "geht vor" }) },
          { value: "behind", label: t({ comment: "Choice: the clock runs behind", message: "geht nach" }) },
        ]}
      />
    </span>
  );
}

/**
 * The sentence next to the offset field: how to write an offset while there is none to read, what an emptied field
 * does, or how far the device's files would move.
 */
function OffsetHint(props: {
  device: DeviceView;
  typedAheadOfReferenceMs: number | null;
  isEmpty: boolean;
}): ReactNode {
  const { i18n } = useLingui();
  const { device, typedAheadOfReferenceMs } = props;
  const aheadOfReferenceMs = getAheadOfReferenceMs(device);
  if (props.isEmpty && aheadOfReferenceMs !== null) {
    return device.dateShiftDays === 0 ? (
      <Trans comment="Hint at the emptied offset field of a clock">Leer: Die Abweichung von Hand entfällt.</Trans>
    ) : (
      <Trans comment="Hint at the emptied offset field of a clock whose date was corrected by whole days">
        Leer: Die Abweichung von Hand und die Korrektur des Datums entfallen.
      </Trans>
    );
  }
  if (typedAheadOfReferenceMs === null) {
    return (
      <Trans comment="Hint at the offset field of a clock: how to write an offset; T stands for days (Tage)">
        Minuten:Sekunden, auch 1:02:03, ohne Doppelpunkt (103) oder mit Tagen (1 T 0:12).
      </Trans>
    );
  }
  // A clock that runs ahead shows later times than it was: what it recorded moves earlier by the difference.
  const placementChangeDurationMs = (aheadOfReferenceMs ?? 0) - typedAheadOfReferenceMs;
  // Whole seconds, as the sentence writes them: a fraction alone moves nothing one could read.
  const placementChangeSeconds = Math.round(placementChangeDurationMs / SECOND_DURATION_MS);
  const placementChangeDuration = formatDurationDigitsWithDays(placementChangeDurationMs, i18n.locale);
  // A plain name, so that the plural's placeholder reads {sourceCount} for translators and not {0}.
  const { sourceCount } = device;
  return (
    <>
      {placementChangeSeconds < 0 && (
        <Plural
          comment="Hint at the offset field: what keeping the entry does; #: number of the device's files; {placementChangeDuration}: how far, m:ss"
          value={sourceCount}
          one={`Die Datei rückt dann ${placementChangeDuration} früher.`}
          other={`Die # Dateien rücken dann ${placementChangeDuration} früher.`}
        />
      )}
      {placementChangeSeconds > 0 && (
        <Plural
          comment="Hint at the offset field: what keeping the entry does; #: number of the device's files; {placementChangeDuration}: how far, m:ss"
          value={sourceCount}
          one={`Die Datei rückt dann ${placementChangeDuration} später.`}
          other={`Die # Dateien rücken dann ${placementChangeDuration} später.`}
        />
      )}{" "}
      <Trans comment="Hint at the offset field of a clock, after what the entry does">
        Ohne Anker gilt die Zahl als deine Angabe.
      </Trans>
    </>
  );
}

/**
 * The whole offset of a device as the field shows it: its offset and the days by which its clock's date was
 * corrected; `null` while neither is set.
 */
function getAheadOfReferenceMs(device: DeviceView): number | null {
  if (device.offsetMs === null && device.dateShiftDays === 0) return null;
  return (device.offsetMs ?? 0) - toMilliseconds({ days: device.dateShiftDays });
}
