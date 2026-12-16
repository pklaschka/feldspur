import { Trans, useLingui } from "@lingui/react/macro";
import { toMilliseconds, toPlainTimeString } from "@feldspur/core/time";
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useRef } from "react";
import type { AnchorView, DeviceView, SessionView } from "../../../shared/api.ts";
import { useCommand, useCommandInfo } from "../../commands/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { formatDurationDigitsWithDays, formatDurationWithUnit, formatSecondsDigits } from "../../i18n/index.ts";
import { findAnchoredDevice, getDeviceClockState } from "../../platform/index.ts";
import { Button, Icon, IconButton, Kbd } from "../../ui/index.ts";
import { findAnchorRefinement } from "./anchorRefinement.ts";
import { timeline, type TaskPanelFlow } from "./store.ts";
import { findAnchorPlainDateTimeMs, hasOtherAnchorForSameDevice } from "./anchors.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { useOpenAnchor } from "./useOpenAnchor.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./AnchorCard.module.css";

/** Properties of `AnchorCard`. */
export interface AnchorCardProps {
  /** Id of the card; the marks on the axis open it as its buttons. */
  id: string;
  sessionView: SessionView;
  /** Called after the anchor was deleted, whose marks held the focus before the card took it. */
  onDeleted: () => void;
}

/**
 * The card of a set anchor (“Anker: A-01 = V-02”): a small sheet that floats at the anchor's mark on the time axis
 * and says which two files it ties at which moment, how it was found and how exactly, and what follows for the device's clock; “Anker
 * löschen” (Entf) removes it, which the message that follows can undo. Shows the anchor the address names
 * (`?anchor=`), so the menu of a device's clock can lead here as well; Esc, its close button and a click elsewhere
 * close it and take the anchor out of the address. An anchor that is gone (deleted, undone elsewhere) closes it too.
 */
export function AnchorCard({ id, sessionView, onDeleted }: AnchorCardProps) {
  const card = useRef<HTMLDialogElement>(null);
  const showErrorToast = useErrorToast();
  const { anchor, closeAnchor } = useOpenAnchor(sessionView, card);
  const hasAnchor = anchor !== null;
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  useCommand(
    TIMELINE_COMMANDS.removeAnchor,
    () => {
      // A second press while the first runs would delete an anchor that is about to be gone, and fail. The button
      // stays as it is meanwhile: disabled, it would drop the focus.
      if (!anchor || sessionChangeMutation.isPending) return;
      sessionChangeMutation.mutate((platform) => platform.removeAnchor(anchor.id), {
        onSuccess: onDeleted,
        // The card stays open, and with it the focus.
        onError: showErrorToast,
      });
    },
    hasAnchor,
  );
  const headingId = `${id}-heading`;
  return (
    <dialog
      id={id}
      ref={card}
      popover="auto"
      tabIndex={-1}
      aria-labelledby={headingId}
      className={styles.anchorCard}
      onToggle={(event) => {
        if (event.newState === "open") card.current?.focus();
        else if (hasAnchor) closeAnchor();
      }}
    >
      {anchor && (
        <AnchorCardBody anchor={anchor} sessionView={sessionView} headingId={headingId} onClose={closeAnchor} />
      )}
    </dialog>
  );
}

/** What the card says about its anchor, with the button that closes the card and the one that deletes the anchor. */
function AnchorCardBody(props: {
  anchor: AnchorView;
  sessionView: SessionView;
  headingId: string;
  onClose: () => void;
}) {
  const { t } = useLingui();
  const { anchor, sessionView, headingId, onClose } = props;
  return (
    <>
      <div className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          <Icon name="anchor" />
          <AnchorTitle anchor={anchor} sessionView={sessionView} />
        </h2>
        <IconButton
          icon="close"
          variant="ghost"
          size="sm"
          label={t({ comment: "Name of the button that closes the card of an anchor", message: "Schließen" })}
          onClick={onClose}
        />
      </div>
      <AnchorMomentSentence anchor={anchor} sessionView={sessionView} />
      {anchor.note && <p className={styles.note}>{anchor.note}</p>}
      <AnchoredClockSentence device={findAnchoredDevice(anchor, sessionView)} sessionView={sessionView} />
      <div className={styles.actions}>
        {findAnchorRefinement(anchor, sessionView, null) && (
          <AnchorFlowButtons anchorId={anchor.id} onClose={onClose} />
        )}
        <DeleteAnchorButton />
      </div>
      <p className={styles.hint}>
        {hasOtherAnchorForSameDevice(anchor, sessionView) ? (
          <Trans comment="Below “Anker löschen” on the card of an anchor whose device has further anchors: what deleting does">
            Die anderen Anker halten die Uhr abgeglichen. Löschen lässt sich rückgängig machen.
          </Trans>
        ) : (
          <Trans comment="Below “Anker löschen” on the card of an anchor: what deleting does">
            Ohne Anker gilt die Uhr wieder als nicht abgeglichen. Löschen lässt sich rückgängig machen.
          </Trans>
        )}
      </p>
    </>
  );
}

/**
 * “Anhören” and “Fein abgleichen” on the card of an anchor between two recordings: each closes the card and opens
 * its flow in the task panel (`AnchorCheckFlow`, `AnchorRefinementFlow`).
 */
function AnchorFlowButtons({ anchorId, onClose }: { anchorId: string; onClose: () => void }) {
  const startFlow = (flow: TaskPanelFlow) => {
    onClose();
    timeline.send({ type: "startFlow", flow });
  };
  return (
    <>
      <Button size="sm" icon="headphones" onClick={() => startFlow({ kind: "anchorCheck", anchorId })}>
        <Trans comment="Button on the card of an anchor between two recordings: lets the two sound together in the task panel, as the anchor lays them">
          Anhören
        </Trans>
      </Button>
      <Button size="sm" onClick={() => startFlow({ kind: "anchorRefinement", anchorId })}>
        <Trans comment="Button on the card of an anchor between two recordings: opens its fine alignment in the task panel">
          Fein abgleichen
        </Trans>
      </Button>
    </>
  );
}

/**
 * “Anker löschen” with its key written on it, as the design shows it. A plain button over the command rather than a
 * `CommandButton`, whose tooltip would say the key a second time.
 */
function DeleteAnchorButton() {
  const command = useCommandInfo(TIMELINE_COMMANDS.removeAnchor);
  return (
    <Button
      size="sm"
      className={styles.deleteButton}
      onClick={command.run}
      disabled={!command.active}
      aria-keyshortcuts={command.ariaKeys}
    >
      {command.label}
      {command.keys && <Kbd>{command.keys}</Kbd>}
    </Button>
  );
}

/** The card's title: the short labels of the two files the anchor ties (“Anker: A-01 = V-02”). */
function AnchorTitle({ anchor, sessionView }: { anchor: AnchorView; sessionView: SessionView }) {
  const findLabel = (sourceId: string) => sessionView.sources.find((source) => source.id === sourceId)?.label ?? "?";
  const firstLabel = findLabel(anchor.a.sourceId);
  const secondLabel = findLabel(anchor.b.sourceId);
  return (
    <Trans comment="Title of the card of an anchor; {firstLabel}, {secondLabel}: short labels of the two files it ties, like A-01 and V-02">
      Anker: {firstLabel} = {secondLabel}
    </Trans>
  );
}

/** Below this an anchor's precision is written in seconds with decimals; from it on as minutes and seconds. */
const MINUTE_DURATION_MS = toMilliseconds({ minutes: 1 });

/**
 * How exactly the two points of an anchor meet, with its unit, as the design writes it: “0,1 s”, “30 s”; from a
 * minute on (a time of day typed to the minute) “1:00 Min.”.
 *
 * @param uncertaintyMs The anchor's ± in milliseconds (`AnchorView.uncertaintyMs`).
 */
function formatAnchorPrecision(uncertaintyMs: number, i18n: I18n): string {
  if (uncertaintyMs >= MINUTE_DURATION_MS) return formatDurationWithUnit(uncertaintyMs, i18n);
  const precisionSeconds = formatSecondsDigits(uncertaintyMs, i18n.locale, { maximumFractionDigits: 2 });
  return i18n._(
    msg({
      comment: "How exactly the two points of an anchor meet, below a minute; {precisionSeconds}: seconds like 0,1",
      // A space that does not break: “0,1” and “s” stay on one line.
      message: `${precisionSeconds} s`,
    }),
  );
}

/**
 * The sentence that says when the anchor's moment is, how the anchor was found and how exactly its two points meet
 * (“auf 0,1 s genau”); without the time while neither file has a position on the axis.
 */
function AnchorMomentSentence({ anchor, sessionView }: { anchor: AnchorView; sessionView: SessionView }) {
  const { i18n } = useLingui();
  const anchorPlainDateTimeMs = findAnchorPlainDateTimeMs(anchor, sessionView);
  const anchorPrecision = formatAnchorPrecision(anchor.uncertaintyMs, i18n);
  if (anchorPlainDateTimeMs === null) return <AnchorKindSentence anchor={anchor} anchorPrecision={anchorPrecision} />;
  const plainTimeString = toPlainTimeString(anchorPlainDateTimeMs);
  return (
    <p>
      {/* lingui-set comment="On the card of an anchor: when its moment is, how the anchor was found and how exactly; {plainTimeString}: time of day, hh:mm:ss, set bold; {anchorPrecision}: a short length with its unit, like 0,1 s" */}
      {anchor.kind === "audio-correlation" ? (
        <Trans>
          Derselbe Moment um <b>{plainTimeString}</b>, über die Tonspur gefunden, auf {anchorPrecision} genau.
        </Trans>
      ) : anchor.kind === "clap" ? (
        <Trans>
          Derselbe Moment um <b>{plainTimeString}</b>, am Klatschen erkannt, auf {anchorPrecision} genau.
        </Trans>
      ) : (
        <Trans>
          Derselbe Moment um <b>{plainTimeString}</b>, von Hand gezeigt, auf {anchorPrecision} genau.
        </Trans>
      )}
      {/* lingui-reset */}
    </p>
  );
}

/**
 * How the anchor was found, by its kind, and how exactly its two points meet, for an anchor whose moment has no time
 * on the axis yet.
 *
 * @param props.anchorPrecision How exactly the points meet, with its unit (`formatAnchorPrecision`).
 */
function AnchorKindSentence({ anchor, anchorPrecision }: { anchor: AnchorView; anchorPrecision: string }) {
  return (
    <p>
      {/* lingui-set comment="On the card of an anchor whose files have no position on the time axis yet: how the anchor was found and how exactly; {anchorPrecision}: a short length with its unit, like 0,1 s" */}
      {anchor.kind === "audio-correlation" ? (
        <Trans>Derselbe Moment in beiden Dateien, über die Tonspur gefunden, auf {anchorPrecision} genau.</Trans>
      ) : anchor.kind === "clap" ? (
        <Trans>Derselbe Moment in beiden Dateien, am Klatschen erkannt, auf {anchorPrecision} genau.</Trans>
      ) : (
        <Trans>Derselbe Moment in beiden Dateien, von Hand gezeigt, auf {anchorPrecision} genau.</Trans>
      )}
      {/* lingui-reset */}
    </p>
  );
}

/**
 * What follows from the anchor for the clock of the device it sets, with whole days in front as in the table of
 * clocks; nothing when that device is not known or its clock is not synced.
 */
function AnchoredClockSentence({ device, sessionView }: { device: DeviceView | null; sessionView: SessionView }) {
  const { i18n } = useLingui();
  if (!device) return null;
  const { kind, aheadOfReferenceMs } = getDeviceClockState(device, sessionView);
  if (kind !== "synced" || aheadOfReferenceMs === null) return null;
  const deviceLabel = device.label;
  const clockOffsetDigits = formatDurationDigitsWithDays(aheadOfReferenceMs, i18n.locale);
  return (
    <p className={styles.consequence}>
      {/* lingui-set comment="On the card of an anchor: what follows for the device's clock; {deviceLabel}: name of the device; {clockOffsetDigits}: how far its clock is off, m:ss, with whole days in front" */}
      {aheadOfReferenceMs === 0 ? (
        <Trans>Daraus folgt: {deviceLabel} geht richtig.</Trans>
      ) : aheadOfReferenceMs < 0 ? (
        <Trans>
          Daraus folgt: {deviceLabel} geht {clockOffsetDigits} nach.
        </Trans>
      ) : (
        <Trans>
          Daraus folgt: {deviceLabel} geht {clockOffsetDigits} vor.
        </Trans>
      )}
      {/* lingui-reset */}
    </p>
  );
}
