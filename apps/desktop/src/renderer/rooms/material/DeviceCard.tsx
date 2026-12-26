/**
 * One device of the session as a sheet: its head (name, clock, what it holds) and the table of its files
 * (`FileRow`). A long row of photos is folded; the line below the table unfolds it.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { useErrorToast } from "../../errors/index.ts";
import { Checkbox, DeviceClockStatus, Icon, LinkButton, Sheet, Table } from "../../ui/index.ts";
import type { DeviceGroup } from "./devices.ts";
import { DeviceMenu } from "./DeviceMenu.tsx";
import { DeviceName } from "./DeviceName.tsx";
import { DeviceTally } from "./DeviceTally.tsx";
import { formatFileCount } from "./fileCountText.ts";
import { FileRow } from "./FileRow.tsx";
import { FoldLabel } from "./FoldLabel.tsx";
import { getDeviceClockState, SOURCE_KIND_ICON } from "../../platform/index.ts";
import { material } from "./store.ts";
import { useDropTarget } from "./useDropTarget.ts";
import { useSessionChangeMutation } from "../../files/index.ts";
import styles from "./DeviceCard.module.css";

/** Properties of `DeviceCard`. */
export interface DeviceCardProps extends FileChoiceProps {
  group: DeviceGroup;
  /** The session the device belongs to: its anchors and suggestions say how the device's clock stands. */
  sessionView: SessionView;
  /** Id of the file the address points at; its row is marked. */
  currentSourceId: string | undefined;
  /** The chosen files that could be dropped on this device; empty when it holds them all already, or none is chosen. */
  droppableSources: readonly SourceView[];
  /**
   * The chosen files are being dragged and none of them is this device's: its files fold away for as long as the drag
   * runs, so that every device is within reach of the pointer.
   */
  isFoldedWhileDragging: boolean;
  /** The chosen files were dropped on this device. */
  onDropChosen: (deviceId: string) => void;
}

/** What a list of files needs to know about the chosen ones. */
interface FileChoiceProps {
  /** Ids of the chosen files. */
  chosenIds: ReadonlySet<string>;
  /**
   * A file was clicked to be chosen or let go; `extendRange` (Shift) asks for everything from the file chosen last up
   * to this one.
   */
  onToggleChosen: (sourceId: string, extendRange: boolean) => void;
}

/** Properties of `FileTable`. */
interface FileTableProps extends FileChoiceProps {
  group: DeviceGroup;
  sessionView: SessionView;
  deviceLabel: string;
  currentSourceId: string | undefined;
}

/**
 * A device of the session with its files: the head, one line as in the design (`material`), names the device, says how its clock stands (“Referenzuhr”, “geht
 * 2:47 vor · 1 Anker”, “Uhr nicht abgeglichen”) and counts what it holds; below it a table lists the files with
 * length, position, time evidence and the state of the original. From five photos on, a device's photos are folded
 * down to those that need a look; a link below the table shows them all. Each row has a box that chooses its file,
 * and the box above them chooses all files shown; the chosen files can be dropped on another device, whose head
 * then says what letting go does. While they are dragged, a device that holds none of them folds its files down to one
 * line (`isFoldedWhileDragging`) and unfolds them when the drag ends. The button “⋯” opens the device's menu
 * (`DeviceMenu`); “Umbenennen” turns the name into a field. Files that belong to no device come as a group of their
 * own (`group.device` is `null`), without a menu.
 */
export function DeviceCard(props: DeviceCardProps) {
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const { group, sessionView } = props;
  const { device } = group;
  const ownSources = sessionView.sources.filter((source) => source.deviceId === (device?.id ?? null));
  const deviceLabel =
    device?.label ?? t({ comment: "Heading of the group of files that belong to no device", message: "Ohne Gerät" });
  const [isRenaming, setIsRenaming] = useState(false);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const finishRenaming = (newDeviceName: string | null) => {
    setIsRenaming(false);
    if (!device || !newDeviceName) return;
    // The field is gone and the old name is back; without a message the new one would seem lost.
    sessionChangeMutation.mutate((platform) => platform.renameDevice(device.id, newDeviceName), {
      onError: showErrorToast,
    });
  };
  const dropTarget = useDropTarget({
    disabled: !device || props.droppableSources.length === 0,
    onDrop: () => device && props.onDropChosen(device.id),
  });
  return (
    <Sheet
      flush
      // The sheet is named by its device; the head below is the room's own, in one line as in the design.
      sectionProps={{ ...dropTarget.targetProps, "aria-label": deviceLabel }}
      className={styles.deviceCard}
    >
      <header className={styles.deviceHeader}>
        <h2 className={styles.deviceName} data-kind={device?.sourceKind ?? "other"}>
          <Icon name={SOURCE_KIND_ICON[device?.sourceKind ?? "other"]} />
          <DeviceName deviceLabel={deviceLabel} renaming={isRenaming} onDone={finishRenaming} />
        </h2>
        <DeviceFacts
          device={device}
          ownSources={ownSources}
          sessionView={sessionView}
          hoveringSources={dropTarget.isOver ? props.droppableSources : []}
        />
        {device && (
          <div className={styles.deviceActions}>
            <DeviceMenu device={device} sessionView={sessionView} onRename={() => setIsRenaming(true)} />
          </div>
        )}
      </header>
      {props.isFoldedWhileDragging && ownSources.length > 0 && <FoldedWhileDraggingLine ownSources={ownSources} />}
      <DeviceFiles
        group={group}
        sessionView={sessionView}
        deviceLabel={deviceLabel}
        currentSourceId={props.currentSourceId}
        chosenIds={props.chosenIds}
        onToggleChosen={props.onToggleChosen}
        isFoldedWhileDragging={props.isFoldedWhileDragging}
      />
    </Sheet>
  );
}

/**
 * A device's table of files and the line that unfolds its photos. While `isFoldedWhileDragging`, both fold away to
 * nothing, out of reach, and come back when the drag ends (`DeviceCard.module.css`); they stay in the document, so a
 * dragged row never loses its place.
 */
function DeviceFiles(props: FileTableProps & { isFoldedWhileDragging: boolean }) {
  const { group, isFoldedWhileDragging, ...fileTableProps } = props;
  const { device } = group;
  return (
    <div
      className={styles.deviceFiles}
      data-folded-while-dragging={isFoldedWhileDragging || undefined}
      inert={isFoldedWhileDragging}
    >
      {group.shownFiles.length > 0 && <FileTable group={group} {...fileTableProps} />}
      {device && (group.foldedCount > 0 || group.isUnfolded) && <FoldLine group={group} deviceId={device.id} />}
    </div>
  );
}

/**
 * The line that stands in for a device's files while a drag has folded them away, in the words of the design (“4
 * Videos zeigen”). Nothing can press it during a drag; the files come back by themselves when the drag ends.
 */
function FoldedWhileDraggingLine({ ownSources }: { ownSources: readonly SourceView[] }) {
  const { i18n } = useLingui();
  const fileCountText = formatFileCount(ownSources, i18n);
  return (
    <p className={styles.foldedWhileDraggingLine}>
      <Trans comment="Stands in for a device's files while they are folded away during a drag; {fileCountText}: their count with their kind in the language of the UI, e.g. “4 Videos” or “6 Dateien”">
        {fileCountText} zeigen
      </Trans>
    </p>
  );
}

/**
 * Beside a device's name: how its clock stands, what it holds, and who carried it. While chosen files hover over the
 * device (`hoveringSources`), the clock stays and the rest gives way to what letting go does.
 */
function DeviceFacts(props: {
  device: DeviceGroup["device"];
  ownSources: readonly SourceView[];
  sessionView: SessionView;
  hoveringSources: readonly SourceView[];
}) {
  const { device } = props;
  const researcherLabel = device?.personShort || device?.personName;
  const deviceClockStatus = device && (
    <DeviceClockStatus deviceClockState={getDeviceClockState(device, props.sessionView)} />
  );
  if (props.hoveringSources.length > 0) {
    return (
      <p className={styles.deviceFacts} data-drop-note>
        {deviceClockStatus}
        <DropNote draggedSources={props.hoveringSources} />
      </p>
    );
  }
  return (
    <p className={styles.deviceFacts}>
      {deviceClockStatus}
      <DeviceTally sources={props.ownSources} />
      {researcherLabel && (
        // plain: one of several facts in a line; the CSS sets a dot between them
        <span>
          <Trans comment="In a device's head; {researcherLabel}: initials or name of the researcher who carried the device">
            geführt von {researcherLabel}
          </Trans>
        </span>
      )}
    </p>
  );
}

/**
 * In a device's head while the chosen files hover over it: what letting go does, naming the files by their kind where
 * they share one (“die 3 Fotos”).
 */
function DropNote({ draggedSources }: { draggedSources: readonly SourceView[] }) {
  const { i18n } = useLingui();
  const fileCountText = formatFileCount(draggedSources, i18n);
  const draggedCount = draggedSources.length;
  return (
    <strong className={styles.dropNote}>
      <Plural
        comment="In a device's head while chosen files are dragged over it; {fileCountText}: their count with their kind in the language of the UI, e.g. “3 Fotos” or “3 Dateien”"
        value={draggedCount}
        one="Loslassen legt die Datei zu diesem Gerät. Sie bekommt seine Uhr."
        other={`Loslassen legt die ${fileCountText} zu diesem Gerät. Sie bekommen seine Uhr.`}
      />
    </strong>
  );
}

/** The line below a folded table that shows all files of the device, or folds them again. */
function FoldLine(props: { group: DeviceGroup; deviceId: string }) {
  const { group } = props;
  return (
    <p className={styles.foldLine}>
      <LinkButton
        aria-expanded={group.isUnfolded}
        onClick={() => material.send({ type: "setUnfolded", deviceId: props.deviceId, isUnfolded: !group.isUnfolded })}
      >
        <FoldLabel group={group} />
      </LinkButton>
    </p>
  );
}

/** The table of a device's files; the columns have the same width in every device. */
function FileTable(props: FileTableProps) {
  const { t } = useLingui();
  const { deviceLabel } = props;
  const getSourceLabel = (sourceId: string | null) =>
    props.sessionView.sources.find((source) => source.id === sourceId)?.label ?? "";
  const shownSourceIds = props.group.shownFiles.map(({ source }) => source.id);
  const chosenCount = shownSourceIds.filter((sourceId) => props.chosenIds.has(sourceId)).length;
  return (
    <Table
      className={styles.fileTable}
      captionHidden
      dense
      caption={t({
        comment: "Name of a device's table of files for screen readers; {deviceLabel}: the device",
        message: `Dateien von ${deviceLabel}`,
      })}
    >
      <colgroup>
        <col className={styles.chooseColumn} />
        <col className={styles.labelColumn} />
        <col />
        <col className={styles.lengthColumn} />
        <col className={styles.placementColumn} />
        <col className={styles.evidenceColumn} />
        <col className={styles.originalColumn} />
        <col className={styles.menuColumn} />
      </colgroup>
      <FileTableHeader deviceLabel={deviceLabel} shownSourceIds={shownSourceIds} chosenCount={chosenCount} />
      <tbody>
        {props.group.shownFiles.map(({ source, isNested }) => (
          <FileRow
            key={source.id}
            source={source}
            isNested={isNested}
            isCurrent={source.id === props.currentSourceId}
            linkedFileLabel={getSourceLabel(source.continuesSourceId ?? source.mainImageId)}
            sessionView={props.sessionView}
            isChosen={props.chosenIds.has(source.id)}
            onToggleChosen={props.onToggleChosen}
          />
        ))}
      </tbody>
    </Table>
  );
}

/**
 * The head row of a device's table: the box that chooses all files shown, and the names of the columns.
 *
 * @param props.shownSourceIds The files the table shows.
 * @param props.chosenCount How many of them are chosen.
 */
function FileTableHeader(props: { deviceLabel: string; shownSourceIds: readonly string[]; chosenCount: number }) {
  const { t } = useLingui();
  const { deviceLabel, shownSourceIds, chosenCount } = props;
  return (
    <thead>
      <tr>
        <th scope="col" className={styles.chooseAll}>
          <Checkbox
            labelHidden
            checked={chosenCount === shownSourceIds.length}
            indeterminate={chosenCount > 0 && chosenCount < shownSourceIds.length}
            onChange={(isChosen) => material.send({ type: "chooseAll", ids: shownSourceIds, isChosen })}
          >
            <Trans comment="Name of the box above a device's files that chooses all of them; {deviceLabel}: the device">
              Alle Dateien von {deviceLabel} auswählen
            </Trans>
          </Checkbox>
        </th>
        {/* lingui-set comment="Column heading in the table of a device's files" */}
        <th scope="col">{t`Kurzzeichen`}</th>
        <th scope="col">{t`Datei`}</th>
        <th scope="col" data-align="end">
          {t`Länge`}
        </th>
        <th scope="col">{t`Lage`}</th>
        <th scope="col">{t`Zeitbeleg`}</th>
        <th scope="col">{t`Original`}</th>
        {/* lingui-reset */}
        <th scope="col">
          <span data-visually-hidden>
            <Trans comment="Column of the files' table with the menu of each file; read by screen readers only">
              Aktionen
            </Trans>
          </span>
        </th>
      </tr>
    </thead>
  );
}
