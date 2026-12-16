/**
 * Room “Material”: what the session holds, device by device, with collecting, the menus on devices and files and the
 * originals (check, search, choose a file). What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { formatErrorLine } from "../../errors/index.ts";
import {
  getCollectedQuery,
  keepOtherDay,
  getSessionViewQuery,
  setCollected,
  usePlatform,
} from "../../platform/index.ts";
import { CommandButton, showToast } from "../../ui/index.ts";
import { useCollect } from "./collect.ts";
import { Collected } from "./Collected.tsx";
import { Collecting } from "./Collecting.tsx";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { FileDialogs } from "./FileDialogs.tsx";
import { DeviceCard } from "./DeviceCard.tsx";
import { getDeviceGroups } from "./devices.ts";
import { DropZone } from "./DropZone.tsx";
import { Empty } from "./Empty.tsx";
import { getFileRowId } from "./FileRow.tsx";
import { useScrollToNewFile } from "./useScrollToNewFile.ts";
import { getChosenSources } from "./fileTasks.ts";
import { filterCounts } from "./filter.ts";
import { Filters } from "./Filters.tsx";
import { useFileCheck } from "./file-check.ts";
import { FileCheckNote } from "./FileCheckNote.tsx";
import { RunningFileCheck } from "./RunningFileCheck.tsx";
import { SelectionBar } from "./SelectionBar.tsx";
import { material } from "./store.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./Room.module.css";

/**
 * The room “Material” of a session: every device with its files in a table (length, position on the timeline, time
 * evidence, state of the original), with filters above. Files and folders are collected by dropping them anywhere in
 * the room or through the buttons “Dateien einsammeln…” and “Ordner einsammeln…”; while Feldspur reads them, the room shows
 * the progress, and afterwards what still needs a look. “Originale prüfen” reads every original again; while some are
 * not at their place or changed, a note says so and offers “Originale suchen…”. When the address names a file (`?source=`, from the search
 * or “Zeigen”), its row is marked and scrolled into view, and its device shows all its files. A session without
 * files invites to collect. While files are chosen (the boxes in the rows), a bar with what can be done to all of
 * them lies over the filters (`SelectionBar`). Reads the session's view itself; the route has loaded it.
 */
export function MaterialRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: sessionView } = useSuspenseQuery(getSessionViewQuery(platform, sessionId));
  const { data: collected } = useQuery(getCollectedQuery(sessionId));
  const { running, start, pick, cancel } = useCollect();
  // While collecting runs, the commands rest: their buttons are disabled.
  useCommand(MATERIAL_COMMANDS.collectFiles, () => pick(sessionId, "files"), !running);
  useCommand(MATERIAL_COMMANDS.collectFolders, () => pick(sessionId, "folders"), !running);
  const fileCheck = useFileCheck(sessionId);
  useCommand(MATERIAL_COMMANDS.checkOriginals, fileCheck.startCheck, !fileCheck.isBusy);
  useCommand(MATERIAL_COMMANDS.searchOriginals, fileCheck.startSearch, !fileCheck.isBusy);
  const runningHere = running?.sessionId === sessionId ? running : null;
  const isEmpty = sessionView.sources.length === 0;
  // Files that left the session in the meantime (undo, another step) are no longer chosen.
  const chosenIds = material.useValue((state) => state.chosenIds);
  const chosenFiles = getChosenSources(sessionView, chosenIds);
  const isChoosing = chosenFiles.length > 0;
  return (
    <DropZone busy={running !== null} onDrop={(paths) => start(sessionId, paths)}>
      <div className={styles.room} data-empty={(isEmpty && !runningHere) || undefined}>
        {isChoosing && (
          <div className={styles.selectionBarPlace}>
            <SelectionBar sources={chosenFiles} sessionView={sessionView} />
          </div>
        )}
        {!isEmpty && <ListToolbar sources={sessionView.sources} isCovered={isChoosing} />}
        {runningHere && <Collecting running={runningHere} onCancel={cancel} />}
        {collected && (
          <Collected
            collected={collected}
            sessionDate={sessionView.session.date}
            presentIds={new Set(sessionView.sources.map((source) => source.id))}
            onClose={() => setCollected(client, sessionId, null)}
            onKeepDay={(day) => keepOtherDay(client, sessionId, day.plainDateString)}
            onRetry={(paths) => start(sessionId, paths)}
            onMoveDay={(day) =>
              material.send({
                type: "openFileDialog",
                dialog: { kind: "sessionMoveDialog", sourceIds: day.sourceIds, startOnNew: true },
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
            busy={fileCheck.isBusy}
          />
        )}
        {isEmpty ? !runningHere && <Empty /> : <Devices sessionView={sessionView} />}
      </div>
    </DropZone>
  );
}

/**
 * The line above the list: the filters, and the buttons that check the originals and collect. While files are chosen,
 * the bar of chosen files lies over it (`isCovered`); it keeps its place, unseen and out of reach, so the list below
 * does not move (`Room.module.css`).
 */
function ListToolbar(props: { sources: SessionView["sources"]; isCovered: boolean }) {
  return (
    <div className={styles.tools} data-covered={props.isCovered || undefined} inert={props.isCovered}>
      <Filters counts={filterCounts(props.sources)} />
      <span className={styles.collect}>
        <CommandButton command={MATERIAL_COMMANDS.checkOriginals} icon="shield" />
        <CommandButton command={MATERIAL_COMMANDS.collectFolders} icon="folder" />
        <CommandButton command={MATERIAL_COMMANDS.collectFiles} icon="plus" />
      </span>
    </div>
  );
}

/** The devices of the session, narrowed by the filter; follows the file the address points at and files that are new. */
function Devices({ sessionView }: { sessionView: SessionView }) {
  const { i18n } = useLingui();
  const filter = material.useValue((state) => state.filter);
  const unfoldedDeviceIds = material.useValue((state) => state.unfoldedDeviceIds);
  const { source } = useSearch({ strict: false });
  const pointedAt = sessionView.sources.find((candidate) => candidate.id === source);
  // The file the address points at must not be folded away.
  const shownDeviceIds = pointedAt?.deviceId ? [...unfoldedDeviceIds, pointedAt.deviceId] : unfoldedDeviceIds;
  const groups = getDeviceGroups(sessionView, pointedAt ? "all" : filter, shownDeviceIds);
  const chosenIds = new Set(material.useValue((state) => state.chosenIds));
  // A range reaches over the files as they are shown, across devices.
  const shownOrder = groups.flatMap((group) => group.shown.map(({ source }) => source.id));
  const toggleChosen = (id: string, extendRange: boolean) =>
    material.send(extendRange ? { type: "chooseRangeTo", id, order: shownOrder } : { type: "toggleChosen", id });
  const chosenFiles = getChosenSources(sessionView, [...chosenIds]);
  const chosenFileIds = chosenFiles.map((source) => source.id);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const moveChosenTo = (deviceId: string) =>
    sessionChangeMutation.mutate((platform) => platform.moveSources(chosenFileIds, deviceId), {
      onSuccess: () => material.send({ type: "chooseNone" }),
      onError: (error) => showToast({ tone: "bad", text: formatErrorLine(error, i18n) }),
    });
  useScrollToNewFile(sessionView.session.id, shownOrder, sessionView.sources);
  useScrollToPointedFile(pointedAt?.id);
  return (
    <>
      {groups.length === 0 && (
        <p className={styles.none}>
          <Trans comment="Shown instead of the list when the chosen filter lets no file through">
            Zu diesem Filter passt gerade keine Datei.
          </Trans>
        </p>
      )}
      {groups.map((group) => (
        <DeviceCard
          key={group.device?.id ?? "loose"}
          group={group}
          sessionView={sessionView}
          currentId={pointedAt?.id}
          chosenIds={chosenIds}
          onToggleChosen={toggleChosen}
          // A device that holds every chosen file already is no place to drop them.
          dropCount={chosenFiles.some((source) => source.deviceId !== group.device?.id) ? chosenFiles.length : 0}
          onDropChosen={moveChosenTo}
        />
      ))}
      <FileDialogs sessionView={sessionView} />
    </>
  );
}

/** Rolls the file the address points at into the middle of the list. */
function useScrollToPointedFile(pointedId: string | undefined) {
  useEffect(() => {
    if (pointedId) document.getElementById(getFileRowId(pointedId))?.scrollIntoView({ block: "center" });
    // Only when the address points somewhere new: every change brings a new view, and the list must not jump back.
  }, [pointedId]);
}
