import { Trans } from "@lingui/react/macro";
import type { DeviceRow, SessionView } from "../../../shared/api.ts";
import type { DeviceClockState } from "../../platform/index.ts";
import { Badge, Icon } from "../../ui/index.ts";
import { DeviceClockLine } from "./DeviceClockLine.tsx";
import styles from "./ClockBasis.module.css";

/**
 * The cell “Abgleich” of a device in the table of clocks: what its clock's offset follows from. The reference clock
 * says that the others are measured against it; a synced clock names its anchors (each a mark with its two points)
 * or that the offset was typed or comes from a time said aloud; a clock without a sync says so, with the suggested
 * offset where the sound tracks gave one.
 */
export function ClockBasis(props: { device: DeviceRow; view: SessionView; state: DeviceClockState }) {
  const { device, view, state } = props;
  if (state.kind === "reference") {
    return (
      <span className={styles.clockBasis}>
        <Badge tone="good">
          <Trans comment="Badge on the device all other clocks are measured against">Referenzuhr</Trans>
        </Badge>
        <Trans comment="Next to the badge “Referenzuhr” in the table of clocks">
          Alle anderen Uhren werden an ihr gemessen.
        </Trans>
      </span>
    );
  }
  if (state.kind === "proposed") {
    return (
      <span className={styles.clockBasis}>
        <DeviceClockLine state={state} />
      </span>
    );
  }
  if (state.kind !== "synced") {
    return (
      <span className={styles.clockBasis}>
        <Badge tone="warn">
          <Trans comment="Badge in the table of clocks on a device whose clock is not synced yet">
            nicht abgeglichen
          </Trans>
        </Badge>
        {device.kind === "photo" && (
          <Trans comment="In the table of clocks next to “nicht abgeglichen” for a device that records no sound">
            Kein Ton, also kein Vorschlag
          </Trans>
        )}
      </span>
    );
  }
  const ownSourceIds = new Set(view.rows.filter((row) => row.deviceId === device.id).map((row) => row.id));
  const anchors = view.anchors.filter(
    (anchor) => ownSourceIds.has(anchor.a.sourceId) || ownSourceIds.has(anchor.b.sourceId),
  );
  return (
    <span className={styles.clockBasis}>
      {anchors.map((anchor) => (
        <span key={anchor.id} className={styles.anchor}>
          <Icon name="anchor" />
          {anchor.description}
        </span>
      ))}
      {device.offsetBasis === "manual" && (
        <Trans comment="In the table of clocks: the offset of this clock was typed by hand">von Hand</Trans>
      )}
      {device.offsetBasis === "spoken" && (
        <Trans comment="In the table of clocks: the offset follows from a time of day said aloud in a recording">
          aus einer angesagten Uhrzeit
        </Trans>
      )}
    </span>
  );
}
