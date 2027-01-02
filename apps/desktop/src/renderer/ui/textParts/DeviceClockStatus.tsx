import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatDurationDigitsWithDays, isClockRight } from "../../i18n/index.ts";
import type { DeviceClockState } from "../../../shared/api/index.ts";
import { Badge } from "./Badge.tsx";
import { Icon } from "../Icon.tsx";
import styles from "./DeviceClockStatus.module.css";

/** Properties of `DeviceClockStatus`. */
export interface DeviceClockStatusProps {
  /** The state of the clock; `getDeviceClockState()` in `model` derives it from the session. */
  deviceClockState: DeviceClockState;
  /** Puts the anchor sign in front of the number of anchors (“⚓ 1 Anker”) instead of a dot (“· 1 Anker”). */
  showAnchorIcon?: boolean;
}

/**
 * The state of a device's clock, in the head of a device (room “Material”) and of its track (room “Zeitachse”):
 * “Referenzuhr”, the known offset with the number of anchors (“geht 2:47 vor · 1 Anker”), a suggested offset, or that
 * the clock is not synced yet. Shows nothing for a device that needs no sync (a diary, notes). One component for both
 * rooms, so the words and their translations exist once.
 */
export function DeviceClockStatus({ deviceClockState, showAnchorIcon }: DeviceClockStatusProps) {
  const { i18n } = useLingui();
  const { kind, anchorCount } = deviceClockState;
  const aheadOfReferenceMs = deviceClockState.aheadOfReferenceMs ?? 0;
  const clockOffsetDigits = formatDurationDigitsWithDays(aheadOfReferenceMs, i18n.locale);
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
  if (kind === "proposed") return <ProposedOffsetBadge aheadOfReferenceMs={aheadOfReferenceMs} />;
  return (
    <span className={styles.deviceClockStatus}>
      {isClockRight(aheadOfReferenceMs) ? (
        <Trans comment="A device's clock shows the same time as the reference clock">geht richtig</Trans>
      ) : aheadOfReferenceMs < 0 ? (
        <Trans comment="A device's clock runs behind the reference clock by {clockOffsetDigits} (m:ss)">
          geht {clockOffsetDigits} nach
        </Trans>
      ) : (
        <Trans comment="A device's clock runs ahead of the reference clock by {clockOffsetDigits} (m:ss)">
          geht {clockOffsetDigits} vor
        </Trans>
      )}
      {anchorCount > 0 && (
        // plain: holds the anchor and the number close together within the wider gaps of the line
        <span className={styles.anchors}>
          {/* The dot and the number are one run of text, so the space between them is written here. */}
          {showAnchorIcon ? <Icon name="anchor" /> : "· "}
          <Plural
            comment="How many anchors tie a device's recordings to other recordings"
            value={anchorCount}
            one="# Anker"
            other="# Anker"
          />
        </span>
      )}
    </span>
  );
}

/** The badge of a clock offset the audio analysis suggests: “Vorschlag: 2:47 vor”. */
function ProposedOffsetBadge({ aheadOfReferenceMs }: { aheadOfReferenceMs: number }) {
  const { i18n } = useLingui();
  const clockOffsetDigits = formatDurationDigitsWithDays(aheadOfReferenceMs, i18n.locale);
  return (
    <Badge tone="warn">
      {isClockRight(aheadOfReferenceMs) ? (
        <Trans comment="Badge: the audio analysis suggests the device's clock shows the same time as the reference clock">
          Vorschlag: geht richtig
        </Trans>
      ) : aheadOfReferenceMs < 0 ? (
        <Trans comment="Badge: the audio analysis suggests the device's clock runs behind by {clockOffsetDigits} (m:ss)">
          Vorschlag: {clockOffsetDigits} nach
        </Trans>
      ) : (
        <Trans comment="Badge: the audio analysis suggests the device's clock runs ahead by {clockOffsetDigits} (m:ss)">
          Vorschlag: {clockOffsetDigits} vor
        </Trans>
      )}
    </Badge>
  );
}
