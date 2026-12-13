import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { AnchorRow, DeviceRow, ProposalRow, SessionView } from "../../../shared/api.ts";
import type { Platform } from "../../platform/index.ts";
import { MenuButton, MenuItem, MenuSeparator } from "../../ui/index.ts";
import { timeline } from "./store.ts";

/** Properties of `DeviceClockMenu`. */
export interface DeviceClockMenuProps {
  device: DeviceRow;
  /** The suggestion that waits for the device and can be discarded here; `null`: none. */
  proposal: ProposalRow | null;
  /** The set anchor that gives the device's clock its offset, whose card the menu leads to; `null`: none. */
  anchor: AnchorRow | null;
  /** Whether the anchor ties two recordings, so it can be finely aligned (`findAnchorRefinement`). */
  canRefineAnchor: boolean;
  /** Makes a change to the device's clock; the caller reports what fails. */
  onChange: (call: (platform: Platform) => Promise<SessionView>) => void;
  /** Turns the device's row into the fields for typing the offset. */
  onEditOffset: () => void;
}

/**
 * The button “⋯” at the end of a device's row in the table of clocks with its menu: type the offset by hand, discard
 * the suggestion that waits for the device, and make this device the reference clock, which works out all others
 * anew. Where anchors or a time said aloud give the offset, they come before a typed one, so typing is not offered.
 * A device with an anchor leads to the anchor's card on the time axis (`AnchorCard`), where it can be looked at and
 * deleted, and, where the anchor ties two recordings, to its fine alignment in the task panel. Listening to a set
 * anchor joins with the next step of stage 4.
 */
export function DeviceClockMenu(props: DeviceClockMenuProps) {
  const { device, proposal, anchor, canRefineAnchor, onChange, onEditOffset } = props;
  const { t } = useLingui();
  const { label } = device;
  const hasOffset = device.offsetMs !== null;
  const isOffsetGiven = device.offsetBasis === "anchor" || device.offsetBasis === "spoken";
  return (
    <MenuButton
      iconOnly
      variant="ghost"
      size="sm"
      align="end"
      label={t({
        comment:
          "Name of the button with three dots at the end of a device's row in the table of clocks; {label}: the device's name",
        message: `Mehr zur Uhr von ${label}`,
      })}
    >
      {/* lingui-set comment="Entry in a device's menu in the table of clocks in the room “Zeitachse”" */}
      {anchor && <AnchorMenuItems anchor={anchor} canRefineAnchor={canRefineAnchor} />}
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
        <MenuItem onSelect={() => onChange((platform) => platform.rejectAnchor(proposal.anchorId))}>
          {t`Vorschlag verwerfen`}
        </MenuItem>
      )}
      <MenuSeparator />
      <MenuItem
        detail={t({
          comment: "Next to “Als Referenzuhr nehmen” in a device's menu: what choosing it does to the other clocks",
          message: "rechnet alle neu",
        })}
        onSelect={() => onChange((platform) => platform.setReference(device.id))}
      >{t`Als Referenzuhr nehmen`}</MenuItem>
      {/* lingui-reset */}
    </MenuButton>
  );
}

/**
 * The entries for the anchor that gives the device's clock its offset: its card on the time axis, and its fine
 * alignment where the anchor ties two recordings.
 */
function AnchorMenuItems({ anchor, canRefineAnchor }: { anchor: AnchorRow; canRefineAnchor: boolean }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  return (
    <>
      {/* lingui-set comment="Entry in a device's menu in the table of clocks in the room “Zeitachse”" */}
      <MenuItem
        onSelect={() =>
          void navigate({ to: ".", search: (previous) => ({ ...previous, anchor: anchor.id }), replace: true })
        }
      >{t`Anker ansehen oder löschen…`}</MenuItem>
      {canRefineAnchor && (
        <MenuItem
          onSelect={() => timeline.send({ type: "startFlow", flow: { kind: "anchorRefinement", anchorId: anchor.id } })}
        >{t`Fein abgleichen…`}</MenuItem>
      )}
      {/* lingui-reset */}
    </>
  );
}
