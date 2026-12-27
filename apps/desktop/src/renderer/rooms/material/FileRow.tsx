/**
 * One file in a device's table (`DeviceCard.tsx`), and the words for what the row says: where the position comes from
 * (“Zeitbeleg”) and how the original stands.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { memo } from "react";
import { flushSync } from "react-dom";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { formatDurationDigits } from "../../i18n/index.ts";
import { hasOpenConflict } from "../../session/index.ts";
import { Badge, Checkbox, Icon, LinkButton, NoValue, getCutTextTooltipProps, type BadgeTone } from "../../ui/index.ts";
import { getPlacementBasisText } from "./placementBasisText.ts";
import { endChosenDrag, startChosenDrag } from "./drag.ts";
import { FileMenu } from "./FileMenu.tsx";
import {
  canShowPicturePreview,
  FileNameWithPicturePreview,
  hidePicturePreview,
  showPicturePreview,
} from "./FileNameWithPicturePreview.tsx";
import { OtherEvidence } from "./OtherEvidence.tsx";
import { needsRelink, useRelink } from "./relink.ts";
import styles from "./FileRow.module.css";
import { material } from "./store.ts";
import { UntimedLinks } from "./UntimedLinks.tsx";

/** Properties of `FileRow`. */
export interface FileRowProps {
  source: SourceView;
  /** A further image of the page in the row above. */
  isNested: boolean;
  /** The address points at this file (a hit of the search, “Zeigen” after undo). */
  isCurrent: boolean;
  /** Short label of the file this one continues or belongs to; empty when it hangs on none. */
  linkedFileLabel: string;
  /** The session the file belongs to; the file's menu reads from it what the file can hang on. */
  sessionView: SessionView;
  /** The file is among the chosen ones. */
  isChosen: boolean;
  /** The row is one of those that fold away while files of other devices are dragged (`DeviceCard`). */
  isFoldedAway: boolean;
  /**
   * The file was clicked to be chosen, or no longer (its box or anywhere else in the row); `extendRange` (Shift) asks
   * for everything from the file chosen last up to this one.
   */
  onToggleChosen: (sourceId: string, extendRange: boolean) => void;
}

/**
 * How an original stands, in words, and whether that is worth a badge. The quick check knows no more than this; the
 * full check with checksums is the button “Originale prüfen”.
 */
const ORIGINAL_STATE = {
  // lingui-set comment="Column “Original” of the files' table: how the original file stands"
  /** There, and size and checksum are those from collecting. */
  ok: { text: msg`unverändert`, tone: undefined },
  /** There with the right size; the checksum has not been computed again. */
  unchecked: { text: msg`da, noch nicht geprüft`, tone: undefined },
  /** There, but no longer the file that was collected. */
  changed: { text: msg`verändert`, tone: "warn" },
  /** Not at its place; often only the disk is not attached. */
  missing: { text: msg`fehlt`, tone: "bad" },
  /** At its place, but Feldspur may not read it. */
  unreadable: { text: msg`nicht lesbar`, tone: "bad" },
  // lingui-reset
} as const satisfies Record<SourceView["file"], { text: MessageDescriptor; tone: BadgeTone | undefined }>;

/**
 * One row of a device's table of files: a box to choose it, short label, file name (for a photo or an image scan with
 * a larger preview while the pointer rests on it or the keyboard is on the box, `FileNameWithPicturePreview`), length,
 * position on the timeline, what that position rests on, how the original stands, and the file's menu (`FileMenu`). A
 * file without a time of day and one whose time evidence is in conflict say so with a badge; the one without a time
 * also offers what to do about it (`UntimedLinks`). Use it inside the `<tbody>` of the table in `DeviceCard`; the
 * columns are fixed there.
 */
export const FileRow = memo(function FileRow(props: FileRowProps) {
  const { source } = props;
  const { label: fileLabel, sourceKind } = source;
  return (
    <tr
      id={getFileRowId(source.id)}
      className={styles.fileRow}
      aria-current={props.isCurrent ? "true" : undefined}
      data-chosen={props.isChosen || undefined}
      data-folded-away={props.isFoldedAway || undefined}
      // Every row can be dragged onto another device: a chosen one takes all chosen files with it, any other goes
      // alone.
      draggable
      onDragStart={(event) => {
        // The picture under the pointer counts the chosen files, so the row must be the only chosen one before it is
        // taken.
        if (!props.isChosen) flushSync(() => material.send({ type: "chooseOnly", id: source.id }));
        startChosenDrag(event);
      }}
      onDragEnd={endChosenDrag}
      // Shift with a click would mark the text of the rows in between; it chooses a range instead.
      onMouseDown={(event) => {
        if (event.shiftKey) event.preventDefault();
      }}
      onClick={(event) => {
        // A click anywhere in the row chooses the file, or no longer, Shift a range; controls keep their own click.
        if ((event.target as Element).closest("button, a, input, label")) return;
        props.onToggleChosen(source.id, event.shiftKey);
      }}
    >
      <ChooseCell source={source} isChosen={props.isChosen} onToggleChosen={props.onToggleChosen} />
      <th scope="row" className={styles.fileLabel} data-kind={sourceKind} data-nested={props.isNested || undefined}>
        {fileLabel}
      </th>
      <FileNameCell source={source} onToggleChosen={(extendRange) => props.onToggleChosen(source.id, extendRange)} />
      <td data-align="end">
        <Duration durationMs={source.durationMs} />
      </td>
      <td className={styles.placement}>
        <PlacementCell source={source} />
      </td>
      <td>
        <BasisCell source={source} linkedFileLabel={props.linkedFileLabel} sessionView={props.sessionView} />
      </td>
      <td>
        <OriginalState source={source} sessionId={props.sessionView.session.id} />
      </td>
      <td data-align="end" className={styles.menuCell}>
        <FileMenu source={source} sessionView={props.sessionView} linkedFileLabel={props.linkedFileLabel} />
      </td>
    </tr>
  );
});

/** Id of a file's row in the document, so the room can scroll it into view. */
export function getFileRowId(sourceId: string) {
  return `file-${sourceId}`;
}

/**
 * The column with the box that chooses the file. While the keyboard is on the box of a photo or an image scan, the
 * image is shown larger, as it is while the pointer rests on the name (`FileNameWithPicturePreview`).
 */
function ChooseCell(props: Pick<FileRowProps, "source" | "isChosen" | "onToggleChosen">) {
  const { source } = props;
  const fileLabel = source.label;
  return (
    <td
      className={styles.chooseCell}
      onFocus={(event) => {
        if (canShowPicturePreview(source) && event.target.matches(":focus-visible")) showPicturePreview(source.id);
      }}
      onBlur={() => hidePicturePreview(source.id)}
    >
      <Checkbox
        labelHidden
        checked={props.isChosen}
        onChange={(_chosen, extendRange) => props.onToggleChosen(source.id, extendRange)}
      >
        <Trans comment="Name of the box that chooses a file for a step on several; {fileLabel}: the file's short label">
          {fileLabel} auswählen
        </Trans>
      </Checkbox>
    </td>
  );
}

/**
 * The column “Datei”: the file's name, cut where it is too long. The name of a photo or an image scan shows the image
 * larger while the pointer rests on it (`FileNameWithPicturePreview`); every other name has the whole name as its
 * tooltip.
 */
function FileNameCell(props: { source: SourceView; onToggleChosen: (extendRange: boolean) => void }) {
  const { source } = props;
  if (!canShowPicturePreview(source)) {
    return (
      <td className={styles.fileName} {...getCutTextTooltipProps(source.fileName)}>
        {source.fileName}
      </td>
    );
  }
  return (
    <td>
      <FileNameWithPicturePreview source={source} onToggleChosen={props.onToggleChosen} />
    </td>
  );
}

/**
 * The column “Zeitbeleg”: what the file's position rests on, whether the device's clock was corrected for it, how
 * many further pieces of evidence it has (`OtherEvidence`), and a badge when its evidence is in conflict. A file
 * without a time of day offers what to do about it instead.
 */
function BasisCell(props: { source: SourceView; linkedFileLabel: string; sessionView: SessionView }) {
  const { i18n } = useLingui();
  const { source } = props;
  const basisText = getPlacementBasisText(source, props.linkedFileLabel);
  return (
    <>
      {source.startPlainDateTimeMs === null && source.placementStatus !== "context" && (
        <span className={styles.untimed}>
          <UntimedLinks source={source} sessionView={props.sessionView} />
        </span>
      )}
      {basisText && i18n._(basisText)}
      {/* Only a file that lies by its device's clock moves with the clock's offset, as the main process says. */}
      {source.placementClock === "device" && source.correctionMs !== 0 && (
        <Trans comment="Column “Zeitbeleg”, after the kind of evidence: the device's clock offset was applied">
          , Uhr korrigiert
        </Trans>
      )}
      <OtherEvidence source={source} linkedFileLabel={props.linkedFileLabel} />{" "}
      {hasOpenConflict(source) && (
        <Badge tone="bad">
          <Trans comment="Badge on a file whose pieces of time evidence contradict each other">Widerspruch</Trans>
        </Badge>
      )}
    </>
  );
}

/** The column “Original”: how the original file stands, as a badge when that needs a look. */
function OriginalState(props: { source: SourceView; sessionId: string }) {
  const { i18n } = useLingui();
  const { file } = props.source;
  const originalState = ORIGINAL_STATE[file];
  if (needsRelink(props.source)) {
    return (
      <RelinkableState
        source={props.source}
        sessionId={props.sessionId}
        stateText={i18n._(originalState.text)}
        stateTone={originalState.tone}
      />
    );
  }
  if (originalState.tone) return <Badge tone={originalState.tone}>{i18n._(originalState.text)}</Badge>;
  return (
    <p className={styles.originalState}>
      {file === "ok" && <Icon name="check" />}
      {i18n._(originalState.text)}
    </p>
  );
}

/** Where the file lies on the timeline: a time of day, a range, or why it has none. */
function PlacementCell(props: { source: SourceView }) {
  const { placementStatus, startPlainDateTimeMs, endPlainDateTimeMs } = props.source;
  if (placementStatus === "context") {
    return (
      <Badge>
        <Trans comment="Badge on a file kept without a time of day on purpose, beside the chronology">Kontext</Trans>
      </Badge>
    );
  }
  if (startPlainDateTimeMs === null) {
    return (
      <Badge tone="warn">
        <Trans comment="Badge on a file for which no time of day is known">ohne Uhrzeit</Trans>
      </Badge>
    );
  }
  const startPlainTimeString = toPlainTimeString(startPlainDateTimeMs);
  if (endPlainDateTimeMs === null || endPlainDateTimeMs === startPlainDateTimeMs)
    return <time dateTime={startPlainTimeString}>{startPlainTimeString}</time>;
  const endPlainTimeString = toPlainTimeString(endPlainDateTimeMs);
  return (
    <Trans comment="A range on the timeline; {startPlainTimeString}, {endPlainTimeString}: times of day as hh:mm:ss">
      <time dateTime={startPlainTimeString}>{startPlainTimeString}</time> –{" "}
      <time dateTime={endPlainTimeString}>{endPlainTimeString}</time>
    </Trans>
  );
}

/**
 * The state of an original that is not at its place, and beside it the way to choose the file. Only such rows draw it,
 * so only they carry the call.
 */
function RelinkableState(props: {
  source: SourceView;
  sessionId: string;
  stateText: string;
  stateTone: BadgeTone | undefined;
}) {
  const { t } = useLingui();
  const { relink, isPending } = useRelink(props.sessionId);
  const fileLabel = props.source.label;
  return (
    <span className={styles.relinkableState}>
      <Badge tone={props.stateTone}>{props.stateText}</Badge>
      <LinkButton
        disabled={isPending}
        onClick={() => relink(props.source)}
        aria-label={t({
          comment: "Name of the link “Datei wählen…” for screen readers; {fileLabel}: the file's short label",
          message: `Originaldatei für ${fileLabel} wählen…`,
        })}
      >
        <Trans comment="Link beside the state of an original that is missing or changed: choose the file in the system's dialog">
          Datei wählen…
        </Trans>
      </LinkButton>
    </span>
  );
}

/** The column “Dauer”: how long a recording is; a dash for a photo or a scan. */
function Duration({ durationMs }: { durationMs: number | null }) {
  if (durationMs !== null) return formatDurationDigits(durationMs);
  return (
    <NoValue>
      <Trans comment="Read out by screen readers in place of a dash, in the column “Dauer” of a photo or a scan">
        keine Dauer
      </Trans>
    </NoValue>
  );
}
