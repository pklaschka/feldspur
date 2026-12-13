import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { toMilliseconds } from "@feldspur/core/time";
import { useId, useState, type ReactNode } from "react";
import type { DeviceRow, SessionView } from "../../../shared/api.ts";
import { formatOffsetDigits } from "../../i18n/index.ts";
import type { Platform } from "../../platform/index.ts";
import { Button, Kbd, Segmented, TextInput } from "../../ui/index.ts";
import { ClockDevice } from "./ClockDevice.tsx";
import {
  OFFSET_SIGN_BY_DIRECTION,
  parseTypedOffsetDurationMs,
  splitTotalOffsetMs,
  type OffsetDirection,
} from "./clockOffset.ts";
import styles from "./ClockOffsetRow.module.css";

/** Properties of `ClockOffsetRow`. */
export interface ClockOffsetRowProps {
  device: DeviceRow;
  /** Makes the change to the device's clock; the caller reports what fails. */
  onChange: (call: (platform: Platform) => Promise<SessionView>) => void;
  /** Turns the row back into a plain one, after “Festhalten” as after “Abbrechen”. */
  onClose: () => void;
}

/** The whole offset of a device as it is typed: its offset and the days by which its clock's date was corrected. */
function getTotalOffsetMs(device: DeviceRow): number | null {
  if (device.offsetMs === null && device.dateShiftDays === 0) return null;
  return (device.offsetMs ?? 0) - toMilliseconds({ hours: 24 * device.dateShiftDays });
}

/**
 * A device's row in the table of clocks while its offset is typed by hand: a field for the offset (“1:03”, also
 * “1:02:03”, “103” or “1 T 0:12”) with the choice “geht vor” or “geht nach” next to it, a sentence that says what
 * the entry would do, and “Festhalten” and “Abbrechen”. Enter in the field keeps the entry, Esc gives it up. Whole
 * days go to the correction of the clock's date, the rest is the offset; both in one step. An emptied field takes a
 * typed offset away again.
 */
// long-function: one small form spread over the cells of a table row; its parts share what is typed
export function ClockOffsetRow({ device, onChange, onClose }: ClockOffsetRowProps) {
  const { i18n, t } = useLingui();
  const hintId = useId();
  const { label } = device;
  const totalOffsetMs = getTotalOffsetMs(device);
  const [text, setText] = useState(totalOffsetMs === null ? "" : formatOffsetDigits(totalOffsetMs, i18n.locale));
  const [direction, setDirection] = useState<OffsetDirection>((totalOffsetMs ?? 0) < 0 ? "behind" : "ahead");
  const isEmpty = text.trim() === "";
  const typedDurationMs = parseTypedOffsetDurationMs(text);
  const typedTotalOffsetMs = typedDurationMs === null ? null : OFFSET_SIGN_BY_DIRECTION[direction] * typedDurationMs;
  const isInvalid = !isEmpty && typedTotalOffsetMs === null;
  const keepOffset = () => {
    if (isInvalid) return;
    if (typedTotalOffsetMs !== null) {
      const { offsetMs, dateShiftDays } = splitTotalOffsetMs(typedTotalOffsetMs);
      onChange((platform) => platform.setDeviceOffset(device.id, offsetMs, dateShiftDays));
    } else if (device.offsetBasis === "manual") {
      onChange((platform) => platform.setDeviceOffset(device.id, null));
    }
    onClose();
  };
  return (
    <tr className={styles.clockOffsetRow}>
      <ClockDevice device={device} />
      <td>
        <span className={styles.fields}>
          <TextInput
            className={styles.offsetInput}
            autoFocus
            inputMode="numeric"
            value={text}
            aria-invalid={isInvalid || undefined}
            aria-describedby={hintId}
            aria-label={t({
              comment: "Name of the field for typing how far a device's clock is off; {label}: the device's name",
              message: `Abweichung der Uhr von ${label}`,
            })}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") keepOffset();
              if (event.key === "Escape") onClose();
            }}
          />
          <Segmented
            size="sm"
            label={t({
              comment: "Name of the choice next to the offset field: which way the clock is off",
              message: "Richtung der Abweichung",
            })}
            value={direction}
            onChange={setDirection}
            options={[
              { value: "ahead", label: t({ comment: "Choice: the clock runs ahead", message: "geht vor" }) },
              { value: "behind", label: t({ comment: "Choice: the clock runs behind", message: "geht nach" }) },
            ]}
          />
        </span>
      </td>
      <td id={hintId} className={styles.hint} data-invalid={isInvalid || undefined}>
        <OffsetHint device={device} typedTotalOffsetMs={typedTotalOffsetMs} isEmpty={isEmpty} />
      </td>
      <td>
        <span className={styles.actions}>
          <Button size="sm" variant="primary" disabled={isInvalid} onClick={keepOffset}>
            <Trans comment="Button that keeps the offset typed for a device's clock; the key Enter does the same">
              Festhalten
            </Trans>
            <Kbd>{t({ comment: "Name of the Enter key, shown on the button it presses", message: "Enter" })}</Kbd>
          </Button>
          <Button size="sm" onClick={onClose}>
            <Trans comment="Button that gives up typing a clock's offset">Abbrechen</Trans>
          </Button>
        </span>
      </td>
    </tr>
  );
}

/**
 * The sentence next to the offset field: how to write an offset while there is none to read, what an emptied field
 * does, or how far the device's files would move.
 */
function OffsetHint(props: { device: DeviceRow; typedTotalOffsetMs: number | null; isEmpty: boolean }): ReactNode {
  const { i18n } = useLingui();
  const { device, typedTotalOffsetMs } = props;
  if (props.isEmpty && device.offsetBasis === "manual") {
    return <Trans comment="Hint at the emptied offset field of a clock">Leer: Die Abweichung von Hand entfällt.</Trans>;
  }
  if (typedTotalOffsetMs === null) {
    return (
      <Trans comment="Hint at the offset field of a clock: how to write an offset; T stands for days (Tage)">
        Minuten:Sekunden, auch 1:02:03, ohne Doppelpunkt (103) oder mit Tagen (1 T 0:12).
      </Trans>
    );
  }
  // A clock that runs ahead shows later times than it was: what it recorded moves earlier by the difference.
  const moveDurationMs = (getTotalOffsetMs(device) ?? 0) - typedTotalOffsetMs;
  const move = formatOffsetDigits(moveDurationMs, i18n.locale);
  const count = device.sourceCount;
  return (
    <>
      {moveDurationMs < 0 && (
        <Plural
          comment="Hint at the offset field: what keeping the entry does; #: number of the device's files; {move}: how far, m:ss"
          value={count}
          one={`Die Datei rückt dann ${move} früher.`}
          other={`Die # Dateien rücken dann ${move} früher.`}
        />
      )}
      {moveDurationMs > 0 && (
        <Plural
          comment="Hint at the offset field: what keeping the entry does; #: number of the device's files; {move}: how far, m:ss"
          value={count}
          one={`Die Datei rückt dann ${move} später.`}
          other={`Die # Dateien rücken dann ${move} später.`}
        />
      )}{" "}
      <Trans comment="Hint at the offset field of a clock, after what the entry does">
        Ohne Anker gilt die Zahl als deine Angabe.
      </Trans>
    </>
  );
}
