import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { useRef } from "react";
import type { AnchorRow, DeviceRow, SessionView } from "../../../shared/api.ts";
import { useCommand, useCommandInfo } from "../../commands/index.ts";
import { formatOffsetDigits } from "../../i18n/index.ts";
import { CommandButton, Icon, IconButton, Kbd } from "../../ui/index.ts";
import { findAnchoredDevice, findAnchorPlainDateTimeMs } from "./anchors.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { useOpenAnchor } from "./useOpenAnchor.ts";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./AnchorCard.module.css";

/** Properties of `AnchorCard`. */
export interface AnchorCardProps {
  /** Id of the card; the marks on the axis open it as its buttons. */
  id: string;
  view: SessionView;
  /** Called after the anchor was deleted, whose marks held the focus before the card took it. */
  onDeleted: () => void;
}

/**
 * The card of a set anchor (“Anker: A-01 = V-02”): a small sheet that floats at the anchor's mark on the time axis
 * and says which two files it ties at which moment, how it was found and what follows for the device's clock; “Anker
 * löschen” (Entf) removes it, which the message that follows can undo. Shows the anchor the address names
 * (`?anchor=`), so the menu of a device's clock can lead here as well; Esc, its close button and a click elsewhere
 * close it and take the anchor out of the address. An anchor that is gone (deleted, undone elsewhere) closes it too.
 */
export function AnchorCard({ id, view, onDeleted }: AnchorCardProps) {
  const card = useRef<HTMLDivElement>(null);
  const { anchor, closeAnchor } = useOpenAnchor(view, card);
  const hasAnchor = anchor !== null;
  const sessionChange = useSessionChange(view.session.id);
  useCommand(
    TIMELINE_COMMANDS.deleteAnchor,
    () => {
      if (!anchor) return;
      sessionChange.mutate((platform) => platform.rejectAnchor(anchor.id), { onSuccess: onDeleted });
    },
    hasAnchor,
  );
  const headingId = `${id}-heading`;
  return (
    <div
      id={id}
      ref={card}
      popover="auto"
      role="dialog"
      tabIndex={-1}
      aria-labelledby={headingId}
      className={styles.anchorCard}
      onToggle={(event) => {
        if (event.newState === "open") card.current?.focus();
        else if (hasAnchor) closeAnchor();
      }}
    >
      {anchor && <AnchorCardBody anchor={anchor} view={view} headingId={headingId} onClose={closeAnchor} />}
    </div>
  );
}

/** What the card says about its anchor, with the button that closes the card and the one that deletes the anchor. */
function AnchorCardBody(props: { anchor: AnchorRow; view: SessionView; headingId: string; onClose: () => void }) {
  const { t } = useLingui();
  const { anchor, view, headingId, onClose } = props;
  return (
    <>
      <div className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          <Icon name="anchor" />
          <AnchorTitle anchor={anchor} view={view} />
        </h2>
        <IconButton
          icon="close"
          variant="ghost"
          size="sm"
          label={t({ comment: "Name of the button that closes the card of an anchor", message: "Schließen" })}
          onClick={onClose}
        />
      </div>
      <AnchorMomentSentence anchor={anchor} view={view} />
      {anchor.note && <p className={styles.note}>{anchor.note}</p>}
      <AnchoredClockSentence device={findAnchoredDevice(anchor, view)} />
      <div className={styles.actions}>
        <DeleteAnchorButton />
      </div>
      <p className={styles.hint}>
        <Trans comment="Below “Anker löschen” on the card of an anchor: what deleting does">
          Ohne Anker gilt die Uhr wieder als nicht abgeglichen. Löschen lässt sich rückgängig machen.
        </Trans>
      </p>
    </>
  );
}

/** “Anker löschen” with its key written on it, as the design shows it. */
function DeleteAnchorButton() {
  const { label, keys } = useCommandInfo(TIMELINE_COMMANDS.deleteAnchor);
  return (
    <CommandButton size="sm" className={styles.deleteButton} command={TIMELINE_COMMANDS.deleteAnchor}>
      {label}
      {keys && <Kbd>{keys}</Kbd>}
    </CommandButton>
  );
}

/** The card's title: the short labels of the two files the anchor ties (“Anker: A-01 = V-02”). */
function AnchorTitle({ anchor, view }: { anchor: AnchorRow; view: SessionView }) {
  const findLabel = (sourceId: string) => view.rows.find((row) => row.id === sourceId)?.label ?? "?";
  const firstLabel = findLabel(anchor.a.sourceId);
  const secondLabel = findLabel(anchor.b.sourceId);
  return (
    <Trans comment="Title of the card of an anchor; {firstLabel}, {secondLabel}: short labels of the two files it ties, like A-01 and V-02">
      Anker: {firstLabel} = {secondLabel}
    </Trans>
  );
}

/** The sentence that says when the anchor's moment is and how the anchor was found, by its kind. */
function AnchorMomentSentence({ anchor, view }: { anchor: AnchorRow; view: SessionView }) {
  const anchorPlainDateTimeMs = findAnchorPlainDateTimeMs(anchor, view);
  const plainTimeString = anchorPlainDateTimeMs === null ? "?" : toPlainTimeString(anchorPlainDateTimeMs);
  return (
    <p>
      {/* lingui-set comment="On the card of an anchor: when its moment is and how the anchor was found; {plainTimeString}: time of day, hh:mm:ss, set bold" */}
      {anchor.kind === "audio-correlation" ? (
        <Trans>
          Derselbe Moment um <b>{plainTimeString}</b>, über die Tonspur gefunden.
        </Trans>
      ) : anchor.kind === "clap" ? (
        <Trans>
          Derselbe Moment um <b>{plainTimeString}</b>, am Klatschen erkannt.
        </Trans>
      ) : (
        <Trans>
          Derselbe Moment um <b>{plainTimeString}</b>, von Hand gezeigt.
        </Trans>
      )}
      {/* lingui-reset */}
    </p>
  );
}

/** What follows from the anchor for the clock of the device it sets; nothing when that device is not known. */
function AnchoredClockSentence({ device }: { device: DeviceRow | null }) {
  const { i18n } = useLingui();
  if (device?.offsetMs == null) return null;
  const deviceLabel = device.label;
  const offset = formatOffsetDigits(device.offsetMs, i18n.locale);
  return (
    <p className={styles.consequence}>
      {/* lingui-set comment="On the card of an anchor: what follows for the device's clock; {deviceLabel}: name of the device; {offset}: how far its clock is off, m:ss" */}
      {device.offsetMs === 0 ? (
        <Trans>Daraus folgt: {deviceLabel} geht richtig.</Trans>
      ) : device.offsetMs < 0 ? (
        <Trans>
          Daraus folgt: {deviceLabel} geht {offset} nach.
        </Trans>
      ) : (
        <Trans>
          Daraus folgt: {deviceLabel} geht {offset} vor.
        </Trans>
      )}
      {/* lingui-reset */}
    </p>
  );
}
