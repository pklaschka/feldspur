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
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { formatDurationDigits } from "../../i18n/index.ts";
import { Badge, Checkbox, Icon, LinkButton } from "../../ui/index.ts";
import { endChosenDrag, startChosenDrag } from "./drag.ts";
import { FileMenu } from "./FileMenu.tsx";
import { needsRelink, useRelink } from "./relink.ts";
import styles from "./FileRow.module.css";
import { material } from "./store.ts";
import { UntimedLinks } from "./UntimedLinks.tsx";

/**
 * What a file's position rests on, in words. `other` is the short label of the file it hangs on (“follows”, “part”);
 * the other kinds do not use it.
 */
const BASIS_TEXT = {
  // lingui-set comment="Column “Zeitbeleg” of the files' table: what the file's place on the timeline rests on"
  metadata: () => msg`Metadaten der Datei`,
  filename: () => msg`Dateiname`,
  spoken: () => msg`Angesagte Uhrzeit`,
  anchor: () => msg`Anker`,
  manual: () => msg`Von Hand eingetragen`,
  checked: () => msg`Von dir geprüft`,
  diary: () => msg`Randnotiz im Tagebuch`,
  // lingui-reset
  follows: (other) =>
    msg({
      comment: "Column “Zeitbeleg”: this recording continues another one; {other}: its short label, e.g. V-04",
      message: `setzt ${other} fort`,
    }),
  part: (other) =>
    msg({
      comment: "Column “Zeitbeleg”: this image shows the same page as another one; {other}: its short label",
      message: `weiteres Bild zu ${other}`,
    }),
} as const satisfies Record<NonNullable<SourceRow["basisKind"]>, (other: string) => MessageDescriptor>;

/** Time evidence read from the device's own clock: only there does a corrected clock change the position. */
const FROM_DEVICE_CLOCK: ReadonlySet<SourceRow["basisKind"]> = new Set(["metadata", "filename"]);

/**
 * How an original stands, in words, and whether that is worth a badge. The quick check knows no more than this; the
 * full check with checksums is the button “Originale prüfen”.
 */
const FILE_STATE = {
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
} as const satisfies Record<SourceRow["file"], { text: MessageDescriptor; tone: "warn" | "bad" | undefined }>;

/** Properties of `FileRow`. */
export interface FileRowProps {
  row: SourceRow;
  /** A further image of the page in the row above. */
  nested: boolean;
  /** The address points at this file (a hit of the search, “Zeigen” after undo). */
  current: boolean;
  /** Short label of the file this one continues or belongs to; empty when it hangs on none. */
  other: string;
  /** The session the file belongs to; the file's menu reads from it what the file can hang on. */
  view: SessionView;
  /** The file is among the chosen ones. */
  isChosen: boolean;
  /**
   * The file was clicked to be chosen or let go (its box or anywhere else in the row); `extendRange` (Shift) asks for
   * everything from the file chosen last up to this one.
   */
  onToggleChosen: (id: string, extendRange: boolean) => void;
}

/** Id of a file's row in the document, so the room can scroll it into view. */
export const getFileRowId = (sourceId: string) => `file-${sourceId}`;

/**
 * One row of a device's table of files: a box to choose it, short label, file name, length, position on the timeline, what that position
 * rests on, how the original stands, and the file's menu (`FileMenu`). A file without a time of day and one whose
 * time evidence is in conflict say so with a badge; the one without a time also offers what to do about it
 * (`UntimedLinks`). Use it inside the `<tbody>` of the table in `DeviceCard`; the columns are fixed there.
 */
export const FileRow = memo(function FileRow(props: FileRowProps) {
  const { row } = props;
  const { label } = row;
  return (
    <tr
      id={getFileRowId(row.id)}
      className={styles.fileRow}
      aria-current={props.current ? "true" : undefined}
      data-chosen={props.isChosen || undefined}
      // Every row can be dragged onto another device: a chosen one takes all chosen files with it, any other goes alone.
      draggable
      onDragStart={(event) => {
        // The picture under the pointer counts the chosen files, so the row must be the only chosen one before it is
        // taken.
        if (!props.isChosen) flushSync(() => material.send({ type: "chooseOnly", id: row.id }));
        startChosenDrag(event);
      }}
      onDragEnd={endChosenDrag}
      // Shift with a click would mark the text of the rows in between; it chooses a range instead.
      onMouseDown={(event) => {
        if (event.shiftKey) event.preventDefault();
      }}
      onClick={(event) => {
        // A click anywhere in the row chooses the file or lets it go, Shift a range; controls keep their own click.
        if ((event.target as Element).closest("button, a, input, label")) return;
        props.onToggleChosen(row.id, event.shiftKey);
      }}
    >
      <td className={styles.choose}>
        <Checkbox
          labelHidden
          checked={props.isChosen}
          onChange={(_chosen, extendRange) => props.onToggleChosen(row.id, extendRange)}
        >
          <Trans comment="Name of the box that chooses a file for a step on several; {label}: the file's short label">
            {label} auswählen
          </Trans>
        </Checkbox>
      </td>
      <th scope="row" className={styles.label} data-kind={row.kind} data-nested={props.nested || undefined}>
        {row.label}
      </th>
      <td className={styles.name} title={row.fileName}>
        {row.fileName}
      </td>
      <td data-align="end">{row.durationMs === null ? <NoValue /> : formatDurationDigits(row.durationMs)}</td>
      <td className={styles.placement}>
        <Placement row={row} />
      </td>
      <td>
        <Basis row={row} other={props.other} view={props.view} />
      </td>
      <td>
        <OriginalState row={row} sessionId={props.view.session.id} />
      </td>
      <td data-align="end" className={styles.more}>
        <FileMenu row={row} view={props.view} other={props.other} />
      </td>
    </tr>
  );
});

/**
 * The column “Zeitbeleg”: what the file's position rests on, whether the device's clock was corrected for it, and a
 * badge when its evidence is in conflict. A file without a time of day offers what to do about it instead.
 */
function Basis(props: { row: SourceRow; other: string; view: SessionView }) {
  const { i18n } = useLingui();
  const { row } = props;
  return (
    <>
      {row.startPlainDateTimeMs === null && row.status !== "context" && (
        <span className={styles.untimed}>
          <UntimedLinks row={row} view={props.view} />
        </span>
      )}
      {row.basisKind && i18n._(BASIS_TEXT[row.basisKind](props.other))}
      {row.correctionMs !== 0 && FROM_DEVICE_CLOCK.has(row.basisKind) && (
        <Trans comment="Column “Zeitbeleg”, after the kind of evidence: the device's clock offset was applied">
          , Uhr korrigiert
        </Trans>
      )}{" "}
      {(row.conflict.state === "open" || row.conflict.state === "stale") && (
        <Badge tone="bad">
          <Trans comment="Badge on a file whose pieces of time evidence contradict each other">Widerspruch</Trans>
        </Badge>
      )}
    </>
  );
}

/** The column “Original”: how the original file stands, as a badge when that needs a look. */
function OriginalState(props: { row: SourceRow; sessionId: string }) {
  const { i18n } = useLingui();
  const { file } = props.row;
  const originalState = FILE_STATE[file];
  if (needsRelink(props.row)) {
    return (
      <RelinkableState
        row={props.row}
        sessionId={props.sessionId}
        text={i18n._(originalState.text)}
        tone={originalState.tone}
      />
    );
  }
  if (originalState.tone) return <Badge tone={originalState.tone}>{i18n._(originalState.text)}</Badge>;
  return (
    <span className={styles.original}>
      {file === "ok" && <Icon name="check" />}
      {i18n._(originalState.text)}
    </span>
  );
}

/** Where the file lies on the timeline: a time of day, a span, or why it has none. */
function Placement(props: { row: SourceRow }) {
  const { status, startPlainDateTimeMs, endPlainDateTimeMs } = props.row;
  if (status === "context") {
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
  if (endPlainDateTimeMs === null || endPlainDateTimeMs === startPlainDateTimeMs)
    return toPlainTimeString(startPlainDateTimeMs);
  const [from, to] = [toPlainTimeString(startPlainDateTimeMs), toPlainTimeString(endPlainDateTimeMs)];
  return (
    <Trans comment="A span on the timeline; {from}, {to}: times of day as hh:mm:ss">
      {from} – {to}
    </Trans>
  );
}

/**
 * The state of an original that is not at its place, and beside it the way to choose the file. Only such rows draw it,
 * so only they carry the call.
 */
function RelinkableState(props: { row: SourceRow; sessionId: string; text: string; tone: "warn" | "bad" | undefined }) {
  const { t } = useLingui();
  const { relink, isPending } = useRelink(props.sessionId);
  const fileLabel = props.row.label;
  return (
    <span className={styles.relink}>
      <Badge tone={props.tone}>{props.text}</Badge>
      <LinkButton
        disabled={isPending}
        onClick={() => relink(props.row)}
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

/** A dash where a column has nothing to say; screen readers hear an empty cell. */
function NoValue() {
  return <span aria-hidden="true">–</span>;
}
