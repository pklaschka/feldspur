/**
 * One device of the session as a sheet: its head (name, clock, what it holds) and the table of its files
 * (`FileRow`). A long row of photos is folded; the line below the table unfolds it.
 */
import { formatFileCount } from "../../../i18n/index.ts";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { Checkbox, DeviceClockStatus, Icon, LinkButton, Sheet, Table } from "../../../ui/index.ts";
import { type DeviceGroup, type ListedFile, splitFilesAtFold } from "../model/index.ts";
import { DeviceMenu } from "./DeviceMenu.tsx";
import { DeviceName } from "./DeviceName.tsx";
import { DeviceTally } from "./DeviceTally.tsx";
import { FileRow } from "../fileRows/index.ts";
import { FoldLabel } from "./FoldLabel.tsx";
import { SOURCE_KIND_ICON } from "../../../platform/index.ts";
import { material } from "../store.ts";
import { DEVICE_CARD_MARK } from "../drag.ts";
import { useDropTarget } from "./useDropTarget.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import { getDeviceClockState } from "../../../model/index.ts";
import styles from "./DeviceCard.module.css";

/** Properties of `DeviceCard`. */
export interface DeviceCardProps extends FileChoiceProps {
  group: DeviceGroup;
  /** The session the device belongs to: its anchors and suggestions say what state the device's clock is in. */
  sessionView: SessionView;
  /** Id of the file the address points at; its row is marked. */
  currentSourceId: string | undefined;
  /** The chosen files that could be dropped on this device; empty when it holds them all already, or none is chosen. */
  droppableSources: readonly SourceView[];
  /**
   * The chosen files are being dragged: all but the device's first files fold away for as long as the drag runs, also
   * where the dragged ones are its own, so that every device is within reach of the pointer.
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
   * A file was clicked to be chosen, or no longer; `extendRange` (Shift) asks for everything from the file chosen last
   * up to this one.
   */
  onToggleChosen: (sourceId: string, extendRange: boolean) => void;
}

/** Properties of `FileTable`. */
interface FileTableProps extends FileChoiceProps {
  /** The files with a row, in their order. */
  tableFiles: readonly ListedFile[];
  /** The files that are only counted while files are dragged (`splitFilesAtFold`); empty otherwise. */
  filesBelowFold: readonly ListedFile[];
  sessionView: SessionView;
  deviceLabel: string;
  currentSourceId: string | undefined;
}

/**
 * A device of the session with its files. The head, one line, names the device, says what state its clock is in
 * (`DeviceClockStatus`) and what it holds; the button “⋯” opens the device's menu (`DeviceMenu`), whose “Umbenennen”
 * turns the name into a field. Below it a table lists the files (`FileRow`); a long row of photos is folded down to
 * those that need a look, and a link shows them all. The chosen files can be dropped on another device, whose head then
 * says what letting go does; while they are dragged, every device keeps only its first files in view
 * (`isFoldedWhileDragging`), whose names show whether the dragged ones belong to them. Files that belong to no
 * device come as a group of their own (`group.device` is `null`), without a menu.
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
      sectionProps={{ ...DEVICE_CARD_MARK, ...dropTarget.targetProps, "aria-label": deviceLabel }}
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
          draggedSourcesOverDevice={dropTarget.isOver ? props.droppableSources : []}
        />
        {device && (
          <div className={styles.deviceActions}>
            <DeviceMenu device={device} sessionView={sessionView} onRename={() => setIsRenaming(true)} />
          </div>
        )}
      </header>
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
 * A device's table of files and the line that unfolds its photos. While `isFoldedWhileDragging`, all but the first
 * files fold away, a line below counts them, and nothing here can be pressed; all of it comes back when the drag ends
 * (`DeviceCard.module.css`). The rows stay in the document, also a dragged one that folds away: otherwise its drag
 * would never end. A device with only a few files stays as it is.
 */
function DeviceFiles(
  props: Omit<FileTableProps, "tableFiles" | "filesBelowFold"> & {
    group: DeviceGroup;
    isFoldedWhileDragging: boolean;
  },
) {
  const { group, isFoldedWhileDragging, ...fileTableProps } = props;
  const { device, shownFiles } = group;
  const { filesAboveFold, filesBelowFold } = isFoldedWhileDragging
    ? splitFilesAtFold(group)
    : { filesAboveFold: shownFiles, filesBelowFold: [] };
  // All rows stay in the table, those below the fold clipped; folded photos get one where they fill up the first files.
  const tableFiles = shownFiles.length > filesAboveFold.length ? shownFiles : filesAboveFold;
  const isFolded = filesBelowFold.length > 0;
  const deviceFilesRef = useRef<HTMLDivElement>(null);
  useFoldedHeight(deviceFilesRef, isFolded);
  return (
    <>
      <div
        ref={deviceFilesRef}
        className={styles.deviceFiles}
        data-folded-while-dragging={isFolded || undefined}
        inert={isFoldedWhileDragging}
      >
        {tableFiles.length > 0 && (
          <FileTable tableFiles={tableFiles} filesBelowFold={filesBelowFold} {...fileTableProps} />
        )}
        {device && (group.foldedCount > 0 || group.isUnfolded) && <FoldLine group={group} deviceId={device.id} />}
      </div>
      {isFolded && <FilesBelowFoldLine filesBelowFold={filesBelowFold} />}
    </>
  );
}

/**
 * The line below a device's first files while a drag has folded the others away: how many more there are (“noch 4
 * Videos”). The files come back by themselves when the drag ends.
 */
function FilesBelowFoldLine({ filesBelowFold }: { filesBelowFold: readonly ListedFile[] }) {
  const { i18n } = useLingui();
  const fileCountText = formatFileCount(
    filesBelowFold.map(({ source }) => source),
    i18n,
  );
  return (
    <p className={styles.filesBelowFoldLine}>
      <Trans comment="Below the first files of a device while its others are folded away during a drag; {fileCountText}: their count with their kind in the language of the UI, e.g. “4 Videos” or “6 Dateien”">
        noch {fileCountText}
      </Trans>
    </p>
  );
}

/**
 * Beside a device's name: the state of its clock, what it holds, and who carried it. While chosen files hover over the
 * device (`draggedSourcesOverDevice`), the clock stays and the rest gives way to what letting go does.
 */
function DeviceFacts(props: {
  device: DeviceGroup["device"];
  ownSources: readonly SourceView[];
  sessionView: SessionView;
  draggedSourcesOverDevice: readonly SourceView[];
}) {
  const { device } = props;
  const researcherLabel = device?.personShort || device?.personName;
  const deviceClockStatus = device && (
    <DeviceClockStatus deviceClockState={getDeviceClockState(device, props.sessionView)} />
  );
  if (props.draggedSourcesOverDevice.length > 0) {
    return (
      <p className={styles.deviceFacts} data-drop-note>
        {deviceClockStatus}
        <DropNote draggedSources={props.draggedSourcesOverDevice} />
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
  const shownSourceIds = props.tableFiles.map(({ source }) => source.id);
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
        {props.tableFiles.map((listedFile) => (
          <FileRow
            key={listedFile.source.id}
            source={listedFile.source}
            isNested={listedFile.isNested}
            isFoldedAway={props.filesBelowFold.includes(listedFile)}
            isCurrent={listedFile.source.id === props.currentSourceId}
            linkedFileLabel={getSourceLabel(listedFile.source.continuesSourceId ?? listedFile.source.mainImageId)}
            sessionView={props.sessionView}
            isChosen={props.chosenIds.has(listedFile.source.id)}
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

/**
 * Gives the box around a device's files the height down to the last row that stays in view while the others are folded
 * away (`--folded-height`). Measured, since a row is higher where its cells wrap.
 */
function useFoldedHeight(deviceFilesRef: RefObject<HTMLDivElement | null>, isFolded: boolean): void {
  // Syncs the height the styles fold the box to with its rows, before the browser draws the first folded frame.
  useLayoutEffect(() => {
    const deviceFiles = deviceFilesRef.current;
    const lastRowInView = [...(deviceFiles?.querySelectorAll("tbody > tr:not([data-folded-away])") ?? [])].at(-1);
    if (!isFolded || !deviceFiles || !lastRowInView) return;
    const foldedHeightPx = lastRowInView.getBoundingClientRect().bottom - deviceFiles.getBoundingClientRect().top;
    deviceFiles.style.setProperty("--folded-height", `${foldedHeightPx}px`);
    return () => void deviceFiles.style.removeProperty("--folded-height");
  }, [deviceFilesRef, isFolded]);
}
