/**
 * The note in the lead of the room “Vorschau” on files whose place on the time axis is only assumed (“9 Fotos liegen
 * noch unsicher”), with the way to where that is settled. Calm on purpose: a badge in the warning color and a link,
 * no band, no icon, nothing read out when the room opens.
 */
import { Plural, Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useId, type ReactNode } from "react";
import type { SessionView } from "../../../../shared/api/index.ts";
import { Badge, getTooltipProps, Tooltip } from "../../../ui/index.ts";
import { getDecisionsTaskAddress, getDeviceClockSyncAddress } from "../editAddress.ts";
import { findUncertainPlacements, type UncertainPlacements } from "./uncertainPlacements.ts";
import { UnsyncedClockReason } from "./UnsyncedClockReason.tsx";
import { useLeaveToEditFunction } from "../useLeaveToEditFunction.ts";
import styles from "./UncertainPlacementNote.module.css";

/**
 * Says how many files of the session lie uncertain, and offers the way to settle it: “Uhr abgleichen” leads to the
 * first such file in the task “Uhren” of the time axis when a device's unsynced clock is the reason, otherwise “Auf der
 * Zeitachse prüfen” leads to the task “Zu entscheiden”. Before leaving, the place seen is written into the room's
 * address, so the way back finds it. Shows nothing, and takes no room, when every file lies certain.
 */
export function UncertainPlacementNote(props: { sessionView: SessionView }) {
  const uncertainPlacements = findUncertainPlacements(props.sessionView);
  const tooltipId = useId();
  if (!uncertainPlacements) return null;
  const sessionId = props.sessionView.session.id;
  const { firstSourceIdWaitingForDeviceClock } = uncertainPlacements;
  return (
    <span className={styles.uncertainPlacementNote}>
      <Badge tone="warn">
        <UncertainCountSentence uncertainPlacements={uncertainPlacements} />
      </Badge>
      {firstSourceIdWaitingForDeviceClock !== null ? (
        <>
          <LeaveToEditLink
            address={getDeviceClockSyncAddress(sessionId, firstSourceIdWaitingForDeviceClock)}
            tooltipId={tooltipId}
          >
            <Trans comment="Link in the room “Vorschau” behind “9 Fotos liegen noch unsicher”: leads to the time axis, where the device's clock is synced">
              Uhr abgleichen
            </Trans>
          </LeaveToEditLink>
          <Tooltip id={tooltipId} describes>
            <UnsyncedClockReason uncertainPlacements={uncertainPlacements} />
          </Tooltip>
        </>
      ) : (
        <LeaveToEditLink address={getDecisionsTaskAddress(sessionId)}>
          <Trans comment="Link in the room “Vorschau” behind “3 Dateien liegen noch unsicher”, when no device clock is the reason: leads to the task “Zu entscheiden” of the time axis">
            Auf der Zeitachse prüfen
          </Trans>
        </LeaveToEditLink>
      )}
    </span>
  );
}

/**
 * A link out of the room that notes the place seen before it leads away (`useLeaveToEditFunction`). It keeps its
 * address for whoever reads or copies it; only the click goes the way that notes the place first.
 *
 * @param props.tooltipId The tooltip that says more, if there is one.
 */
function LeaveToEditLink(props: {
  address: ReturnType<typeof getDeviceClockSyncAddress> | ReturnType<typeof getDecisionsTaskAddress>;
  tooltipId?: string;
  children: ReactNode;
}) {
  const leaveToEdit = useLeaveToEditFunction();
  return (
    <Link
      className={styles.wayToSettle}
      {...props.address}
      onClick={(event) => {
        event.preventDefault();
        leaveToEdit(props.address);
      }}
      {...(props.tooltipId && getTooltipProps(props.tooltipId, true))}
    >
      {props.children}
    </Link>
  );
}

/** “9 Fotos liegen noch unsicher”: the count, worded by what the files are. */
function UncertainCountSentence({ uncertainPlacements }: { uncertainPlacements: UncertainPlacements }) {
  const { count, fileKind } = uncertainPlacements;
  if (fileKind === "photos")
    return (
      <Plural
        comment="Badge in the room “Vorschau”: this many photos have a place on the time axis that Feldspur only assumes"
        value={count}
        one="Ein Foto liegt noch unsicher"
        other="# Fotos liegen noch unsicher"
      />
    );
  if (fileKind === "recordings")
    return (
      <Plural
        comment="Badge in the room “Vorschau”: this many recordings (sound or video) have a place on the time axis that Feldspur only assumes"
        value={count}
        one="Eine Aufnahme liegt noch unsicher"
        other="# Aufnahmen liegen noch unsicher"
      />
    );
  return (
    <Plural
      comment="Badge in the room “Vorschau”: this many files of several kinds have a place on the time axis that Feldspur only assumes"
      value={count}
      one="Eine Datei liegt noch unsicher"
      other="# Dateien liegen noch unsicher"
    />
  );
}
