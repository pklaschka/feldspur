/**
 * The note in the lead of the room “Vorschau” on files whose place on the time axis is only assumed (“9 Fotos liegen
 * noch unsicher”), with the way to where that is settled. Calm on purpose: a badge in the warning colour and a link,
 * no band, no icon, nothing read out when the room opens.
 */
import { Plural, Trans } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useId, type MouseEvent } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { Badge, getTooltipProps, Tooltip } from "../../ui/index.ts";
import { getDecisionsTaskAddress, getDeviceClockSyncAddress } from "./editAddress.ts";
import { findUncertainPlacements, type UncertainPlacements } from "./uncertainPlacements.ts";
import { useLeaveToEditFunction } from "./useLeaveToEditFunction.ts";
import styles from "./UncertainPlacementNote.module.css";

/**
 * Says how many files of the session lie uncertain, and offers the way to settle it: “Uhr abgleichen” leads to the
 * first such file in the task “Uhren” of the time axis when a device's unsynced clock is the reason, otherwise “Auf der
 * Zeitachse prüfen” leads to the task “Zu entscheiden”. Before leaving, the place seen is written into the room's
 * address, so the way back finds it. Shows nothing, and takes no room, when every file lies certain.
 */
export function UncertainPlacementNote(props: { sessionView: SessionView }) {
  const uncertainPlacements = findUncertainPlacements(props.sessionView);
  const leaveToEdit = useLeaveToEditFunction();
  const tooltipId = useId();
  if (!uncertainPlacements) return null;
  const sessionId = props.sessionView.session.id;
  const { firstSourceIdWaitingForDeviceClock } = uncertainPlacements;
  const leaveOnClick = (address: Parameters<typeof leaveToEdit>[0]) => (event: MouseEvent) => {
    // The link keeps its address for whoever reads or copies it; the click goes the way that notes the place first.
    event.preventDefault();
    leaveToEdit(address);
  };
  return (
    <span className={styles.uncertainPlacementNote}>
      <Badge tone="warn">
        <UncertainCountSentence uncertainPlacements={uncertainPlacements} />
      </Badge>
      {firstSourceIdWaitingForDeviceClock !== null ? (
        <>
          <Link
            className={styles.wayToSettle}
            {...getDeviceClockSyncAddress(sessionId, firstSourceIdWaitingForDeviceClock)}
            onClick={leaveOnClick(getDeviceClockSyncAddress(sessionId, firstSourceIdWaitingForDeviceClock))}
            {...getTooltipProps(tooltipId, true)}
          >
            <Trans comment="Link in the room “Vorschau” behind “9 Fotos liegen noch unsicher”: leads to the time axis, where the device's clock is synced">
              Uhr abgleichen
            </Trans>
          </Link>
          <Tooltip id={tooltipId} describes>
            <UnsyncedClockReason uncertainPlacements={uncertainPlacements} />
          </Tooltip>
        </>
      ) : (
        <Link
          className={styles.wayToSettle}
          {...getDecisionsTaskAddress(sessionId)}
          onClick={leaveOnClick(getDecisionsTaskAddress(sessionId))}
        >
          <Trans comment="Link in the room “Vorschau” behind “3 Dateien liegen noch unsicher”, when no device clock is the reason: leads to the task “Zu entscheiden” of the time axis">
            Auf der Zeitachse prüfen
          </Trans>
        </Link>
      )}
    </span>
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
        one="# Foto liegt noch unsicher"
        other="# Fotos liegen noch unsicher"
      />
    );
  if (fileKind === "recordings")
    return (
      <Plural
        comment="Badge in the room “Vorschau”: this many recordings (sound or video) have a place on the time axis that Feldspur only assumes"
        value={count}
        one="# Aufnahme liegt noch unsicher"
        other="# Aufnahmen liegen noch unsicher"
      />
    );
  return (
    <Plural
      comment="Badge in the room “Vorschau”: this many files of several kinds have a place on the time axis that Feldspur only assumes"
      value={count}
      one="# Datei liegt noch unsicher"
      other="# Dateien liegen noch unsicher"
    />
  );
}

/** Why the files lie uncertain, as the tooltip of “Uhr abgleichen”: the clock of one device, or of several. */
function UnsyncedClockReason({ uncertainPlacements }: { uncertainPlacements: UncertainPlacements }) {
  const { count, fileKind, unsyncedDevices } = uncertainPlacements;
  const deviceCount = unsyncedDevices.length;
  const deviceName = unsyncedDevices[0]?.label ?? "";
  if (deviceCount > 1) {
    if (fileKind === "photos")
      return (
        <Plural
          comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceCount}: number of devices whose clock is not synced, always more than one"
          value={count}
          one={`Das Foto liegt unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
          other={`Die Fotos liegen unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
        />
      );
    if (fileKind === "recordings")
      return (
        <Plural
          comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceCount}: number of devices whose clock is not synced, always more than one"
          value={count}
          one={`Die Aufnahme liegt unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
          other={`Die Aufnahmen liegen unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
        />
      );
    return (
      <Plural
        comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceCount}: number of devices whose clock is not synced, always more than one"
        value={count}
        one={`Die Datei liegt unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
        other={`Die Dateien liegen unsicher, weil ${deviceCount} Uhren nicht abgeglichen sind`}
      />
    );
  }
  if (fileKind === "photos")
    return (
      <Plural
        comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceName}: name of the device whose clock is not synced, such as “Fotos Marktstand”"
        value={count}
        one={`Das Foto liegt unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
        other={`Die Fotos liegen unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
      />
    );
  if (fileKind === "recordings")
    return (
      <Plural
        comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceName}: name of the device whose clock is not synced, such as “Kamera Stativ”"
        value={count}
        one={`Die Aufnahme liegt unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
        other={`Die Aufnahmen liegen unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
      />
    );
  return (
    <Plural
      comment="Tooltip of “Uhr abgleichen” in the room “Vorschau”; {deviceName}: name of the device whose clock is not synced"
      value={count}
      one={`Die Datei liegt unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
      other={`Die Dateien liegen unsicher, weil die Uhr von ${deviceName} nicht abgeglichen ist`}
    />
  );
}
