/**
 * One device of the session as a sheet: its head (name, clock, what it holds) and the table of its files
 * (`FileRow`). A long row of photos is folded; the line below the table unfolds it.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { formatDurationShort, KIND_COUNT } from "../../i18n/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { Checkbox, DeviceClockStatus, Icon, LinkButton, Sheet, Table } from "../../ui/index.ts";
import { getDeviceTally, type DeviceGroup } from "./devices.ts";
import { DeviceMenu } from "./DeviceMenu.tsx";
import { DeviceName } from "./DeviceName.tsx";
import { FileRow } from "./FileRow.tsx";
import { getDeviceClockState, KIND_ICON } from "../../platform/index.ts";
import { material } from "./store.ts";
import { useDropTarget } from "./useDropTarget.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./DeviceCard.module.css";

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

/** Properties of `DeviceCard`. */
export interface DeviceCardProps extends FileChoiceProps {
  group: DeviceGroup;
  /** The session the device belongs to: its anchors and suggestions say how the device's clock stands. */
  sessionView: SessionView;
  /** Id of the file the address points at; its row is marked. */
  currentSourceId: string | undefined;
  /** How many chosen files could be dropped on this device; 0 when it holds them all already, or none is chosen. */
  droppableCount: number;
  /** The chosen files were dropped on this device. */
  onDropChosen: (deviceId: string) => void;
}

/**
 * A device of the session with its files: the head names the device, says how its clock stands (“Referenzuhr”, “geht
 * 2:47 vor · 1 Anker”, “Uhr nicht abgeglichen”) and counts what it holds; below it a table lists the files with
 * length, position, time evidence and the state of the original. From five photos on, a device's photos are folded
 * down to those that need a look; a link below the table shows them all. Each row has a box that chooses its file,
 * and the box above them chooses all files shown; the chosen files can be dropped on another device, whose head
 * then says what letting go does. The button “⋯” opens the device's menu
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
    disabled: !device || props.droppableCount === 0,
    onDrop: () => device && props.onDropChosen(device.id),
  });
  return (
    <Sheet
      flush
      sectionProps={dropTarget.targetProps}
      className={styles.deviceCard}
      heading={
        <span className={styles.deviceName} data-kind={device?.kind ?? "other"}>
          <Icon name={KIND_ICON[device?.kind ?? "other"]} />
          <DeviceName name={deviceLabel} renaming={isRenaming} onDone={finishRenaming} />
        </span>
      }
      actions={device && <DeviceMenu device={device} sessionView={sessionView} onRename={() => setIsRenaming(true)} />}
      description={
        dropTarget.isOver ? (
          <DropNote draggedCount={props.droppableCount} />
        ) : (
          <DeviceFacts device={device} ownSources={ownSources} sessionView={sessionView} />
        )
      }
    >
      {group.shownFiles.length > 0 && (
        <FileTable
          group={group}
          sessionView={sessionView}
          deviceLabel={deviceLabel}
          currentSourceId={props.currentSourceId}
          chosenIds={props.chosenIds}
          onToggleChosen={props.onToggleChosen}
        />
      )}
      {device && (group.foldedCount > 0 || group.isUnfolded) && <FoldLine group={group} deviceId={device.id} />}
    </Sheet>
  );
}

/** In a device's head while the chosen files hover over it: what letting go does. */
function DropNote({ draggedCount }: { draggedCount: number }) {
  return (
    <strong className={styles.dropNote}>
      <Plural
        comment="In a device's head while chosen files are dragged over it; #: how many"
        value={draggedCount}
        one="Loslassen legt # Datei zu diesem Gerät. Sie bekommt seine Uhr."
        other="Loslassen legt # Dateien zu diesem Gerät. Sie bekommen seine Uhr."
      />
    </strong>
  );
}

/** Below a device's name: how its clock stands, what it holds, and who carried it. */
function DeviceFacts(props: {
  device: DeviceGroup["device"];
  ownSources: readonly SourceView[];
  sessionView: SessionView;
}) {
  const { device } = props;
  const researcherLabel = device?.personShort || device?.personName;
  return (
    <span className={styles.deviceFacts}>
      {device && <DeviceClockStatus deviceClockState={getDeviceClockState(device, props.sessionView)} />}
      <DeviceTally sources={props.ownSources} />
      {researcherLabel && (
        <span>
          <Trans comment="In a device's head; {researcherLabel}: initials or name of the researcher who carried the device">
            geführt von {researcherLabel}
          </Trans>
        </span>
      )}
    </span>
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

/** Properties of `FileTable`. */
interface FileTableProps extends FileChoiceProps {
  group: DeviceGroup;
  sessionView: SessionView;
  deviceLabel: string;
  currentSourceId: string | undefined;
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
            linkedFileLabel={getSourceLabel(source.continuesSourceId ?? source.partOf)}
            sessionView={props.sessionView}
            isChosen={props.chosenIds.has(source.id)}
            onToggleChosen={props.onToggleChosen}
          />
        ))}
      </tbody>
    </Table>
  );
}

/** What a device holds: its files per kind and the summed length of its recordings. */
function DeviceTally(props: { sources: readonly SourceView[] }) {
  const { i18n } = useLingui();
  const { kinds, durationMs } = getDeviceTally(props.sources);
  return (
    <>
      {kinds.map(({ kind, count }) => (
        <span key={kind}>{i18n._(KIND_COUNT[kind](count))}</span>
      ))}
      {durationMs > 0 && <span>{formatDurationShort(durationMs, i18n.locale)}</span>}
    </>
  );
}

/** The link below a folded table: how many files it would show, or that it folds them again. */
function FoldLabel(props: { group: DeviceGroup }) {
  const { files, foldedCount, isUnfolded } = props.group;
  if (isUnfolded)
    return <Trans comment="Link below a device's table: folds the long row of photos again">Weniger zeigen</Trans>;
  // Everything left out is a photo; when the table shows none of them, the link can say so.
  const photoCount = files.filter((file) => file.source.kind === "photo").length;
  return foldedCount === photoCount ? (
    <Plural
      comment="Link below a device's table: shows the device's photos, which the list leaves out by default"
      value={foldedCount}
      one="# Foto zeigen"
      other="# Fotos zeigen"
    />
  ) : (
    <Plural
      comment="Link below a device's table: shows the files the list leaves out by default"
      value={foldedCount}
      one="# weitere zeigen"
      other="# weitere zeigen"
    />
  );
}
