/**
 * The menu of a device in the room “Material” (“⋯” in the head of its sheet) and the dialogs its entries open.
 *
 * The entries are not commands: a command acts on what is chosen in the room, and a device is never chosen; each
 * entry belongs to the device whose menu it is in.
 */
import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { DeviceView, SessionView } from "../../../../shared/api/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { formatUTCOffset } from "../../../i18n/index.ts";
import { setSessionView, usePlatform } from "../../../platform/index.ts";
import { MenuButton, MenuItem, MenuSeparator, showToast } from "../../../ui/index.ts";
import { DeviceClock } from "./DeviceClock.tsx";
import { DeviceDate } from "./DeviceDate.tsx";
import { findPlainDateStringShownByClock } from "../model/index.ts";
import { DeviceMerge } from "./DeviceMerge.tsx";
import { DevicePerson } from "./DevicePerson.tsx";
import { useSessionChangeMutation } from "../../../files/index.ts";

/** The keys of the menu's dialogs, one per dialog; at most one dialog is open. */
const DEVICE_DIALOG_KEYS = {
  /** Who carried the device. */
  devicePersonDialog: "devicePersonDialog",
  /** The time zone of its clock and how its UTC timestamps are read. */
  deviceClockDialog: "deviceClockDialog",
  /** The day its clock stood on, if that was wrong. */
  deviceDateDialog: "deviceDateDialog",
  /** Putting its files under another device. */
  deviceMergeDialog: "deviceMergeDialog",
} as const satisfies Record<string, string>;

/** A dialog of the device's menu: a key of `DEVICE_DIALOG_KEYS`. */
type DeviceDialogKey = keyof typeof DEVICE_DIALOG_KEYS;

/**
 * The button “⋯” in the head of a device's sheet with its menu: rename, name who carried it, set the time zone of its
 * clock, merge it with another device, re-read its time evidence, remove its confirmations, and take it out of the
 * session. A diary and notes have no clock, so the entries on zone and time evidence are left out for them. Dialogs
 * the entries open are drawn here too. Removing does not ask first; the message that follows it
 * offers “Rückgängig”.
 *
 * @param props.sessionView The session the device belongs to: its other devices and its time zone.
 * @param props.onRename Called for “Umbenennen”; the caller turns the device's name into a field.
 */
export function DeviceMenu(props: { device: DeviceView; sessionView: SessionView; onRename: () => void }) {
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const { device, sessionView } = props;
  const { id: deviceId, label: deviceLabel } = device;
  const [shownDialog, setShownDialog] = useState<DeviceDialogKey | null>(null);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const changeSession = (sessionChange: Parameters<typeof sessionChangeMutation.mutate>[0]) =>
    sessionChangeMutation.mutate(sessionChange, { onError: showErrorToast });
  // A diary or notes have no clock of their own: nothing to set a zone for, no time evidence in the files.
  const hasOwnClock = device.sourceKind !== "diary" && device.sourceKind !== "note";
  return (
    <>
      <MenuButton
        iconOnly
        variant="ghost"
        size="sm"
        align="end"
        label={t({
          comment: "Name of the button with three dots in a device's head; {deviceLabel}: the device's name",
          message: `Mehr zu ${deviceLabel}`,
        })}
      >
        {/* lingui-set comment="Entry in a device's menu in the room “Material”" */}
        <MenuItem icon="pen" onSelect={props.onRename}>{t`Umbenennen`}</MenuItem>
        <MenuItem
          detail={device.personShort}
          onSelect={() => setShownDialog("devicePersonDialog")}
        >{t`Person zuordnen…`}</MenuItem>
        {hasOwnClock && (
          <DeviceClockMenuItems
            device={device}
            sessionView={sessionView}
            onShowDialog={setShownDialog}
            onSetAsReferenceClock={() => changeSession((platform) => platform.setAsReferenceClock(deviceId))}
          />
        )}
        <MenuSeparator />
        <MenuItem disabled={sessionView.allDevices.length < 2} onSelect={() => setShownDialog("deviceMergeDialog")}>
          {t`Mit anderem Gerät zusammenlegen…`}
        </MenuItem>
        {/* lingui-reset */}
        {hasOwnClock && <RereadMenuItem device={device} sessionId={sessionView.session.id} />}
        {device.checkedCount > 0 && (
          <ClearChecksMenuItem
            checkedCount={device.checkedCount}
            onSelect={() => changeSession((platform) => platform.clearDeviceChecks(deviceId))}
          />
        )}
        <MenuSeparator />
        <RemoveDeviceMenuItem onSelect={() => changeSession((platform) => platform.removeDevice(deviceId))} />
      </MenuButton>
      <DeviceDialogs
        device={device}
        sessionView={sessionView}
        shownDialog={shownDialog}
        onClose={() => setShownDialog(null)}
      />
    </>
  );
}

/**
 * The entries of a device's menu about its clock: its time zone, a wrong date, and taking it as the reference clock.
 * Only for a device with a clock of its own.
 */
function DeviceClockMenuItems(props: {
  device: DeviceView;
  sessionView: SessionView;
  onShowDialog: (deviceDialogKey: DeviceDialogKey) => void;
  onSetAsReferenceClock: () => void;
}) {
  const { t } = useLingui();
  const { device, sessionView } = props;
  return (
    <>
      {/* lingui-set comment="Entry in a device's menu in the room “Material”" */}
      <MenuItem
        detail={device.timeZone ? formatUTCOffset(device.timeZone, sessionView.session.date) : undefined}
        onSelect={() => props.onShowDialog("deviceClockDialog")}
      >{t`Zeitzone der Geräteuhr…`}</MenuItem>
      <MenuItem
        disabled={findPlainDateStringShownByClock(device, sessionView) === null}
        detail={device.dateShiftDays ? t`berichtigt` : undefined}
        onSelect={() => props.onShowDialog("deviceDateDialog")}
      >{t`Datum der Geräteuhr war falsch…`}</MenuItem>
      {/* lingui-reset */}
      <MenuItem
        disabled={device.isReference}
        detail={
          device.isReference
            ? t({
                comment: "Next to “Als Referenzuhr nehmen” on the device that is the reference clock",
                message: "ist sie schon",
              })
            : undefined
        }
        onSelect={props.onSetAsReferenceClock}
      >
        {t({ comment: "Entry in a device's menu in the room “Material”", message: "Als Referenzuhr nehmen" })}
      </MenuItem>
    </>
  );
}

/** “Zeitbelege neu lesen”: reads the time evidence of the device's files again, with a message on what came of it. */
function RereadMenuItem(props: { device: DeviceView; sessionId: string }) {
  const { t } = useLingui();
  const rereadMutation = useRereadMutation(props.device, props.sessionId);
  return (
    <MenuItem disabled={rereadMutation.isPending} onSelect={() => rereadMutation.mutate()}>
      {t({ comment: "Entry in a device's menu in the room “Material”", message: "Zeitbelege neu lesen" })}
    </MenuItem>
  );
}

/** “Bestätigungen entfernen”: takes the mark “geprüft” off the device's files, with how many carry it. */
function ClearChecksMenuItem(props: { checkedCount: number; onSelect: () => void }) {
  const { t } = useLingui();
  const { checkedCount } = props;
  return (
    <MenuItem onSelect={props.onSelect}>
      {t({
        comment:
          "Entry in a device's menu: removes the mark “geprüft” from its files; {checkedCount}: how many files carry it",
        message: plural(checkedCount, {
          one: "Bestätigung entfernen (# Datei)",
          other: "Bestätigungen entfernen (# Dateien)",
        }),
      })}
    </MenuItem>
  );
}

/** “Gerät aus dem Einsatz nehmen”: takes the device and its files out of the session; the originals stay. */
function RemoveDeviceMenuItem(props: { onSelect: () => void }) {
  const { t } = useLingui();
  return (
    <MenuItem onSelect={props.onSelect}>
      {t({
        comment: "Entry in a device's menu: removes the device and its files from the session; the originals stay",
        message: "Gerät aus dem Einsatz nehmen",
      })}
    </MenuItem>
  );
}

/** The dialogs the device's menu opens; the one named by `shownDialog` is open. */
function DeviceDialogs(props: {
  device: DeviceView;
  sessionView: SessionView;
  shownDialog: DeviceDialogKey | null;
  onClose: () => void;
}) {
  const { device, sessionView } = props;
  return (
    <>
      <DevicePerson
        device={device}
        sessionId={sessionView.session.id}
        open={props.shownDialog === "devicePersonDialog"}
        onClose={props.onClose}
      />
      <DeviceClock
        device={device}
        session={sessionView.session}
        open={props.shownDialog === "deviceClockDialog"}
        onClose={props.onClose}
      />
      <DeviceDate
        device={device}
        sessionView={sessionView}
        open={props.shownDialog === "deviceDateDialog"}
        onClose={props.onClose}
      />
      <DeviceMerge
        device={device}
        sessionView={sessionView}
        open={props.shownDialog === "deviceMergeDialog"}
        onClose={props.onClose}
      />
    </>
  );
}

/** Re-reading the time evidence of a device from its original files, with a message on what came of it. */
function useRereadMutation(device: DeviceView, sessionId: string) {
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const platform = usePlatform();
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => platform.rereadDevice(device.id),
    onSuccess: ({ sessionView, changed, missing }) => {
      setSessionView(client, sessionId, sessionView);
      const missingCount = missing.length;
      const missingLabelsText = missing.join(", ");
      // A change announces itself with “Rückgängig” (a notifying step); said here is only what that message leaves out.
      if (missingCount > 0) {
        showToast({
          tone: "bad",
          text: t({
            comment:
              "Message after re-reading time evidence; {missingCount}: how many original files were not found, {missingLabelsText}: their short names",
            message: `${plural(missingCount, { one: "Ein Original", other: "# Originale" })} nicht gefunden: ${missingLabelsText}. Ihre Zeitbelege bleiben, wie sie sind.`,
          }),
        });
      } else if (changed === 0) {
        showToast({
          tone: "info",
          text: t({
            comment: "Message after re-reading time evidence of a device when nothing differs",
            message: "Die Zeitbelege stimmen schon mit den Dateien überein.",
          }),
        });
      }
    },
    onError: showErrorToast,
  });
}
