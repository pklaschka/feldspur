import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type {
  AnchorView,
  DeviceClockState,
  DeviceView,
  ProposalView,
  SessionView,
} from "../../../../../../shared/api/index.ts";
import type { Platform } from "../../../../../platform/index.ts";
import { MenuButton, MenuItem, MenuSeparator } from "../../../../../ui/index.ts";
import { timeline } from "../../../store.ts";

/** Properties of `DeviceClockMenu`. */
export interface DeviceClockMenuProps {
  device: DeviceView;
  /** The state of the device's clock; a clock without a sync gets “Anker setzen…” and “Uhr stimmt”. */
  deviceClockState: DeviceClockState;
  /** The suggestion that waits for the device and can be discarded here; `null`: none. */
  proposal: ProposalView | null;
  /** The set anchor that gives the device's clock its offset, whose card the menu leads to; `null`: none. */
  anchor: AnchorView | null;
  /**
   * The short label of the recording the anchor measures the device's clock against, such as “A-01”. `null` unless
   * the anchor ties two recordings (`findAnchorRefinement`): only then can it be listened to and finely aligned.
   */
  referenceRecordingLabel: string | null;
  /** Makes a change to the device's clock; the caller reports what fails. */
  onChange: (call: (platform: Platform) => Promise<SessionView>) => void;
  /** Accepts the suggestion as the device's anchor. */
  onAcceptProposal: (proposal: ProposalView) => void;
  /** Turns the device's row into the fields for typing the offset. */
  onEditOffset: () => void;
}

/**
 * The button “⋯” at the end of a device's row in the table of clocks with its menu: what the row's buttons do (accept
 * or listen to a suggestion, set an anchor, “Uhr stimmt”), so a narrow task panel that shows only the main button
 * loses nothing; type the offset by hand, discard the suggestion that waits for the device, and make this device the
 * reference clock, which recalculates all others. Where anchors or a time said aloud give the offset, they come before
 * a typed one, so typing is not offered. A device with an anchor leads to the anchor's card on the time axis
 * (`AnchorCard`), where it can be looked at and deleted, and, where the anchor ties two recordings, to listening to it
 * and to its fine alignment in the task panel.
 */
export function DeviceClockMenu(props: DeviceClockMenuProps) {
  const { device, deviceClockState, proposal, anchor, referenceRecordingLabel, onChange, onEditOffset } = props;
  const { t } = useLingui();
  const deviceLabel = device.label;
  const hasOffset = device.offsetMs !== null;
  const isOffsetGiven = device.offsetBasis === "anchor" || device.offsetBasis === "spoken";
  // “Uhr stimmt” and a typed offset both stand by hand; an anchor set later comes first (Zuri's test, 20.12.2026).
  const isOffsetByHand = device.offsetBasis === "manual" && !device.isReference;
  return (
    <MenuButton
      iconOnly
      variant="ghost"
      size="sm"
      align="end"
      label={t({
        comment:
          "Name of the button with three dots at the end of a device's row in the table of clocks; {deviceLabel}: the device's name",
        message: `Mehr zur Uhr von ${deviceLabel}`,
      })}
    >
      {proposal && <ProposalMenuItems proposal={proposal} onAccept={() => props.onAcceptProposal(proposal)} />}
      {deviceClockState.kind === "unsynced" && (
        <UnsyncedMenuItems
          device={device}
          onClockRight={() => onChange((platform) => platform.setDeviceOffset(device.id, 0))}
        />
      )}
      {isOffsetByHand && <ByHandMenuItems device={device} />}
      {(proposal || deviceClockState.kind === "unsynced" || isOffsetByHand) && <MenuSeparator />}
      {/* lingui-set comment="Entry in a device's menu in the table of clocks in the room “Zeitachse”" */}
      {anchor && <AnchorMenuItems anchor={anchor} referenceRecordingLabel={referenceRecordingLabel} />}
      <MenuItem
        disabled={isOffsetGiven}
        detail={
          isOffsetGiven
            ? t({
                comment: "Next to the disabled entry “Abweichung von Hand ändern”: why it is not offered",
                message: "Anker gehen vor",
              })
            : undefined
        }
        onSelect={onEditOffset}
      >
        {hasOffset ? t`Abweichung von Hand ändern` : t`Abweichung von Hand eintragen`}
      </MenuItem>
      {proposal && (
        <MenuItem onSelect={() => onChange((platform) => platform.removeAnchor(proposal.anchorId))}>
          {t`Vorschlag verwerfen`}
        </MenuItem>
      )}
      <MenuSeparator />
      <MenuItem
        detail={t({
          comment: "Next to “Als Referenzuhr nehmen” in a device's menu: what choosing it does to the other clocks",
          message: "rechnet alle neu",
        })}
        onSelect={() => onChange((platform) => platform.setAsReferenceClock(device.id))}
      >{t`Als Referenzuhr nehmen`}</MenuItem>
      {/* lingui-reset */}
    </MenuButton>
  );
}

/**
 * The entries for the anchor that gives the device's clock its offset: its card on the time axis, and, where the
 * anchor ties two recordings, listening to the two together and its fine alignment.
 */
function AnchorMenuItems(props: { anchor: AnchorView; referenceRecordingLabel: string | null }) {
  const { anchor, referenceRecordingLabel } = props;
  const { t } = useLingui();
  const navigate = useNavigate();
  return (
    <>
      {/* lingui-set comment="Entry in a device's menu in the table of clocks in the room “Zeitachse”" */}
      {referenceRecordingLabel !== null && (
        <>
          <MenuItem
            onSelect={() => timeline.send({ type: "startFlow", flow: { kind: "anchorCheck", anchorId: anchor.id } })}
          >
            {t({
              comment:
                "Entry in a device's menu in the table of clocks: lets the device's recording sound together with the recording its anchor ties it to; {referenceRecordingLabel}: short label of that recording, like A-01",
              message: `Mit ${referenceRecordingLabel} anhören`,
            })}
          </MenuItem>
          <MenuItem
            onSelect={() =>
              timeline.send({ type: "startFlow", flow: { kind: "anchorRefinement", anchorId: anchor.id } })
            }
          >{t`Fein abgleichen…`}</MenuItem>
        </>
      )}
      <MenuItem
        onSelect={() =>
          void navigate({ to: ".", search: (previous) => ({ ...previous, anchor: anchor.id }), replace: true })
        }
      >{t`Anker ansehen oder löschen…`}</MenuItem>
      {/* lingui-reset */}
    </>
  );
}

/** The entries for a suggestion that waits: accept it, or let its two recordings sound together first. */
function ProposalMenuItems(props: { proposal: ProposalView; onAccept: () => void }) {
  const { t } = useLingui();
  const referenceRecordingLabel = props.proposal.referenceLabel;
  return (
    <>
      <MenuItem onSelect={props.onAccept}>
        {t({
          comment:
            "Entry in a device's menu in the table of clocks: accepts the suggested offset of the clock as an anchor",
          message: "Vorschlag übernehmen",
        })}
      </MenuItem>
      <MenuItem
        onSelect={() =>
          timeline.send({ type: "startFlow", flow: { kind: "proposalCheck", anchorId: props.proposal.anchorId } })
        }
      >
        {t({
          comment:
            "Entry in a device's menu in the table of clocks: lets the suggestion's two recordings sound together; {referenceRecordingLabel}: short label of the other recording, like A-01",
          message: `Mit ${referenceRecordingLabel} anhören`,
        })}
      </MenuItem>
    </>
  );
}

/**
 * The entry for a clock whose offset stands by hand (“Uhr stimmt” or typed): set an anchor all the same. The anchor then
 * gives the offset, the one by hand steps back; the detail says so before choosing.
 */
function ByHandMenuItems(props: { device: DeviceView }) {
  const { t } = useLingui();
  return (
    <MenuItem
      icon="anchor"
      detail={t({
        comment:
          "Next to “Anker setzen…” in the menu of a device whose offset was given by hand: the anchor will replace that offset",
        message: "ersetzt die Angabe von Hand",
      })}
      onSelect={() => timeline.send({ type: "startFlow", flow: { kind: "anchor", deviceId: props.device.id } })}
    >
      {t({
        comment: "Entry in a device's menu in the table of clocks in the room “Zeitachse”",
        message: "Anker setzen…",
      })}
    </MenuItem>
  );
}

/** The entries for a clock without a sync and without a suggestion: set an anchor by hand, or say the clock was right. */
function UnsyncedMenuItems(props: { device: DeviceView; onClockRight: () => void }) {
  const { t } = useLingui();
  return (
    <>
      {/* lingui-set comment="Entry in a device's menu in the table of clocks in the room “Zeitachse”" */}
      <MenuItem
        icon="anchor"
        onSelect={() => timeline.send({ type: "startFlow", flow: { kind: "anchor", deviceId: props.device.id } })}
      >{t`Anker setzen…`}</MenuItem>
      <MenuItem onSelect={props.onClockRight}>{t`Uhr stimmt`}</MenuItem>
      {/* lingui-reset */}
    </>
  );
}
