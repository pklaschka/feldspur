/**
 * Room “Material”: what the session holds, device by device, with collecting, the menus on devices and files and the
 * originals (check, search, choose a file). What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { Trans } from "@lingui/react/macro";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import {
  getCollectedQuery,
  keepOtherDay,
  getSessionViewQuery,
  setCollected,
  usePlatform,
} from "../../platform/index.ts";
import { CommandButton } from "../../ui/index.ts";
import { useCollect } from "./collect.ts";
import { Collected } from "./Collected.tsx";
import { Collecting } from "./Collecting.tsx";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { FileDialogs } from "./FileDialogs.tsx";
import { DeviceCard } from "./DeviceCard.tsx";
import { getDeviceGroups } from "./devices.ts";
import { useEndLostDrag } from "./drag.ts";
import { DropZone } from "./DropZone.tsx";
import { Empty } from "./Empty.tsx";
import { getFileRowId } from "./FileRow.tsx";
import { useScrollToNewFile } from "./useScrollToNewFile.ts";
import { getChosenSources, getLargeViewDialogOfChosenFile } from "./fileTasks.ts";
import { countFilterMatches } from "./filter.ts";
import { Filters } from "./Filters.tsx";
import { useFileCheck } from "./file-check.ts";
import { FileCheckNote } from "./FileCheckNote.tsx";
import { RunningFileCheck } from "./RunningFileCheck.tsx";
import { SelectionBar } from "./SelectionBar.tsx";
import { material } from "./store.ts";
import { useSessionChangeMutation } from "../../files/index.ts";
import styles from "./Room.module.css";

/**
 * The room “Material” of a session: every device with its files in a table (length, position on the timeline, time
 * evidence, state of the original), with filters above. Files and folders are collected by dropping them anywhere in
 * the room or through the buttons “Dateien einsammeln…” and “Ordner einsammeln…”; while Feldspur reads them, the room
 * shows the progress, and afterwards what still needs a look. “Originale prüfen” reads every original again; while some
 * are not at their place or changed, a note says so and offers “Originale suchen…”. When the address names a file
 * (`?source=`, from the search or “Zeigen”), its row is marked and scrolled into view, and its device shows all its
 * files. A session without files invites to collect. While files are chosen (the boxes in the rows), a bar with what
 * can be done to all of them lies over the filters (`SelectionBar`); a single one is shown large with F. Reads the session's view itself; the route has
 * loaded it.
 */
export function MaterialRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { data: sessionView } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  const { data: collected } = useQuery(getCollectedQuery(sessionId));
  const { collectingRun, startCollecting, pickAndCollect, cancelCollecting } = useCollect();
  // While collecting runs, the commands rest: their buttons are disabled.
  useCommand(MATERIAL_COMMANDS.collectFiles, () => pickAndCollect(sessionId, "files"), !collectingRun);
  useCommand(MATERIAL_COMMANDS.collectFolders, () => pickAndCollect(sessionId, "folders"), !collectingRun);
  const fileCheck = useFileCheck(sessionId);
  useCommand(MATERIAL_COMMANDS.checkOriginals, fileCheck.startCheck, !fileCheck.isBusy);
  useCommand(MATERIAL_COMMANDS.searchOriginals, fileCheck.startSearch, !fileCheck.isBusy);
  const collectingRunHere = collectingRun?.sessionId === sessionId ? collectingRun : null;
  const isEmpty = sessionView.sources.length === 0;
  // Files that left the session in the meantime (undo, another step) are no longer chosen.
  const chosenIds = material.useValue((state) => state.chosenIds);
  const chosenFiles = getChosenSources(sessionView, chosenIds);
  const isChoosing = chosenFiles.length > 0;
  useShowFileLargeCommand(chosenFiles);
  return (
    <DropZone isBusy={collectingRun !== null} onDrop={(paths) => startCollecting(sessionId, paths)}>
      <div className={styles.room} data-empty={(isEmpty && !collectingRunHere) || undefined}>
        {isChoosing && (
          <div className={styles.selectionBarPlace}>
            <SelectionBar sources={chosenFiles} sessionView={sessionView} />
          </div>
        )}
        {!isEmpty && <ListToolbar sources={sessionView.sources} isCovered={isChoosing} />}
        {collectingRunHere && <Collecting collectingRun={collectingRunHere} onCancel={cancelCollecting} />}
        {collected && (
          <Collected
            collected={collected}
            sessionPlainDateString={sessionView.session.date}
            sources={sessionView.sources}
            onClose={() => setCollected(queryClient, sessionId, null)}
            onKeepDay={(otherDay) => keepOtherDay(queryClient, sessionId, otherDay.plainDateString)}
            onRetry={(paths) => startCollecting(sessionId, paths)}
            onMoveDay={(otherDay) =>
              material.send({
                type: "openFileDialog",
                dialog: { kind: "sessionMoveDialog", sourceIds: otherDay.sourceIds, startOnNew: true },
              })
            }
          />
        )}
        {fileCheck.activeRun && <RunningFileCheck activeRun={fileCheck.activeRun} />}
        {!isEmpty && (
          <FileCheckNote
            sources={sessionView.sources}
            outcome={fileCheck.outcome}
            onDismiss={fileCheck.dismissOutcome}
            isBusy={fileCheck.isBusy}
          />
        )}
        {isEmpty ? !collectingRunHere && <Empty sessionId={sessionId} /> : <DeviceCards sessionView={sessionView} />}
      </div>
    </DropZone>
  );
}

/**
 * The line above the list (design: `material`): the filters as chips and, beside them at the end of the same line,
 * the buttons that check the originals and collect. While files are chosen, the bar of chosen files lies over it
 * (`isCovered`); it keeps its place, unseen and out of reach, so the list below does not move (`Room.module.css`).
 */
function ListToolbar(props: { sources: SessionView["sources"]; isCovered: boolean }) {
  return (
    <div className={styles.listToolbar} data-covered={props.isCovered || undefined} inert={props.isCovered}>
      <Filters counts={countFilterMatches(props.sources)} />
      <span className={styles.collectButtons}>
        <CommandButton command={MATERIAL_COMMANDS.checkOriginals} size="sm" icon="shield" />
        <CommandButton command={MATERIAL_COMMANDS.collectFolders} size="sm" icon="folder" />
        <CommandButton command={MATERIAL_COMMANDS.collectFiles} size="sm" icon="plus" />
      </span>
    </div>
  );
}

/**
 * The devices of the session, narrowed by the filter; follows the file the address points at and files that are new.
 */
function DeviceCards({ sessionView }: { sessionView: SessionView }) {
  const showErrorToast = useErrorToast();
  const filter = material.useValue((state) => state.filter);
  const unfoldedDeviceIds = material.useValue((state) => state.unfoldedDeviceIds);
  const { source: addressedSourceId } = useSearch({ strict: false });
  const pointedSource = sessionView.sources.find((candidate) => candidate.id === addressedSourceId);
  // The file the address points at must not be folded away.
  const shownDeviceIds = pointedSource?.deviceId ? [...unfoldedDeviceIds, pointedSource.deviceId] : unfoldedDeviceIds;
  const deviceGroups = getDeviceGroups(sessionView, pointedSource ? "all" : filter, shownDeviceIds);
  const chosenIds = new Set(material.useValue((state) => state.chosenIds));
  // A range reaches over the files as they are shown, across devices.
  const shownSourceIds = deviceGroups.flatMap((group) => group.shownFiles.map(({ source }) => source.id));
  const toggleChosen = (sourceId: string, extendRange: boolean) =>
    material.send(
      extendRange
        ? { type: "chooseRangeTo", id: sourceId, order: shownSourceIds }
        : { type: "toggleChosen", id: sourceId },
    );
  const chosenFiles = getChosenSources(sessionView, [...chosenIds]);
  const chosenFileIds = chosenFiles.map((source) => source.id);
  const isDraggingChosen = material.useValue((state) => state.isDraggingChosen);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const moveChosenTo = (deviceId: string) =>
    sessionChangeMutation.mutate((platform) => platform.moveSources(chosenFileIds, deviceId), {
      onSuccess: () => material.send({ type: "chooseNone" }),
      onError: showErrorToast,
    });
  useEndLostDrag();
  useScrollToNewFile(sessionView.session.id, shownSourceIds, sessionView.sources);
  useScrollToPointedFile(pointedSource?.id);
  return (
    <>
      {deviceGroups.length === 0 && (
        <p className={styles.noFileFound}>
          <Trans comment="Shown instead of the list when the chosen filter lets no file through">
            Zu diesem Filter passt gerade keine Datei.
          </Trans>
        </p>
      )}
      {deviceGroups.map((group) => (
        <DeviceCard
          key={group.device?.id ?? "loose"}
          group={group}
          sessionView={sessionView}
          currentSourceId={pointedSource?.id}
          chosenIds={chosenIds}
          onToggleChosen={toggleChosen}
          // A device that holds every chosen file already is no place to drop them.
          droppableSources={chosenFiles.some((source) => source.deviceId !== group.device?.id) ? chosenFiles : []}
          isFoldedWhileDragging={
            isDraggingChosen && chosenFiles.every((source) => source.deviceId !== (group.device?.id ?? null))
          }
          onDropChosen={moveChosenTo}
        />
      ))}
      <FileDialogs sessionView={sessionView} />
    </>
  );
}

/** Attaches the key F: it shows the chosen file large, while exactly one with a picture or video is chosen. */
function useShowFileLargeCommand(chosenFiles: readonly SourceView[]) {
  const largeViewDialog = getLargeViewDialogOfChosenFile(chosenFiles);
  useCommand(
    MATERIAL_COMMANDS.showFileLarge,
    () => largeViewDialog && material.send({ type: "openFileDialog", dialog: largeViewDialog }),
    largeViewDialog !== null,
  );
}

/** Rolls the file the address points at into the middle of the list. */
function useScrollToPointedFile(pointedSourceId: string | undefined) {
  // Syncs the scroll position with the file the address points at.
  useEffect(() => {
    if (pointedSourceId) document.getElementById(getFileRowId(pointedSourceId))?.scrollIntoView({ block: "center" });
    // Only when the address points somewhere new: every change brings a new view, and the list must not jump back.
  }, [pointedSourceId]);
}
