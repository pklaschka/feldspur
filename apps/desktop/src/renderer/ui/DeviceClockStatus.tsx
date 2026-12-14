import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatDurationDigitsWithDays } from "../i18n/index.ts";
import type { DeviceClockState } from "../../shared/api.ts";
import { Badge } from "./Badge.tsx";
import { Icon } from "./Icon.tsx";
import styles from "./DeviceClockStatus.module.css";

/** Properties of `DeviceClockStatus`. */
export interface DeviceClockStatusProps {
  /** How the clock stands; `getDeviceClockState()` in `platform` reads it off the session. */
  deviceClockState: DeviceClockState;
  /** Puts the anchor sign in front of the number of anchors (“⚓ 1 Anker”) instead of a dot (“· 1 Anker”). */
  showAnchorIcon?: boolean;
}

/**
 * How a device's clock stands, in the head of a device (room “Material”) and of its track (room “Zeitachse”):
 * “Referenzuhr”, the known offset with the number of anchors (“geht 2:47 vor · 1 Anker”), a suggested offset, or that
 * the clock is not synced yet. Shows nothing for a device that needs no sync (a diary, notes). One component for both
 * rooms, so the words and their translations exist once.
 */
export function DeviceClockStatus({ deviceClockState, showAnchorIcon = false }: DeviceClockStatusProps) {
  const { i18n } = useLingui();
  const { kind, anchors } = deviceClockState;
  const aheadOfReferenceMs = deviceClockState.aheadOfReferenceMs ?? 0;
  const offset = formatDurationDigitsWithDays(aheadOfReferenceMs, i18n.locale);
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
        {aheadOfReferenceMs < 0 ? (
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
    <span className={styles.deviceClockStatus}>
      {aheadOfReferenceMs === 0 ? (
        <Trans comment="A device's clock shows the same time as the reference clock">geht richtig</Trans>
      ) : aheadOfReferenceMs < 0 ? (
        <Trans comment="A device's clock runs behind the reference clock by {offset} (m:ss)">geht {offset} nach</Trans>
      ) : (
        <Trans comment="A device's clock runs ahead of the reference clock by {offset} (m:ss)">geht {offset} vor</Trans>
      )}
      {anchors > 0 && (
        <span className={styles.anchors}>
          {showAnchorIcon ? <Icon name="anchor" /> : "·"}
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
