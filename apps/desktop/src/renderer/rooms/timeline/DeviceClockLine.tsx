import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatOffsetDigits } from "../../i18n/index.ts";
import type { DeviceClockState } from "../../platform/index.ts";
import { Badge, Icon } from "../../ui/index.ts";
import styles from "./DeviceClockLine.module.css";

/**
 * The line below a device's name in the head of its track: how its clock stands. “Referenzuhr”, the known offset
 * with the number of anchors (“geht 2:47 vor ⚓ 1 Anker”), a suggested offset, or that the clock is not synced yet.
 * Shows nothing for a device that needs no sync.
 */
export function DeviceClockLine({ state }: { state: DeviceClockState }) {
  const { i18n } = useLingui();
  const { kind, anchors } = state;
  const offsetMs = state.offsetMs ?? 0;
  const offset = formatOffsetDigits(offsetMs, i18n.locale);
  if (kind === "none") return null;
  if (kind === "reference") {
    return (
      <Badge tone="good">
        <Trans comment="Badge on the device all other clocks are measured against">Referenzuhr</Trans>
      </Badge>
    );
  }
  if (kind === "unsynced") {
    return (
      <Badge tone="warn">
        <Trans comment="Badge on a device whose clock has not been compared with the reference clock yet">
          Uhr nicht abgeglichen
        </Trans>
      </Badge>
    );
  }
  if (kind === "proposed") {
    return (
      <Badge tone="warn">
        {offsetMs < 0 ? (
          <Trans comment="Badge: the audio analysis suggests the device's clock runs behind by {offset} (m:ss)">
            Vorschlag: {offset} nach
          </Trans>
        ) : (
          <Trans comment="Badge: the audio analysis suggests the device's clock runs ahead by {offset} (m:ss)">
            Vorschlag: {offset} vor
          </Trans>
        )}
      </Badge>
    );
  }
  return (
    <span className={styles.deviceClockLine}>
      {offsetMs === 0 ? (
        <Trans comment="A device's clock shows the same time as the reference clock">geht richtig</Trans>
      ) : offsetMs < 0 ? (
        <Trans comment="A device's clock runs behind the reference clock by {offset} (m:ss)">geht {offset} nach</Trans>
      ) : (
        <Trans comment="A device's clock runs ahead of the reference clock by {offset} (m:ss)">geht {offset} vor</Trans>
      )}
      {anchors > 0 && (
        <span className={styles.anchors}>
          <Icon name="anchor" />
          <Plural
            comment="How many anchors tie a device's recordings to other recordings"
            value={anchors}
            one="# Anker"
            other="# Anker"
          />
        </span>
      )}
    </span>
  );
}
