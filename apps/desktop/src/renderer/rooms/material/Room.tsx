/**
 * Room “Material”: what the session holds, device by device, with collecting, the menus on devices and files and the
 * originals (check, search, choose a file). What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { Trans } from "@lingui/react/macro";
import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import type { PickKind, SessionView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { collectedQuery, dismissCollected, sessionViewQuery, usePlatform } from "../../platform/index.ts";
import { CommandButton } from "../../ui/index.ts";
import { useCollect } from "./collect.ts";
import { Collected } from "./Collected.tsx";
import { Collecting } from "./Collecting.tsx";
import { MATERIAL_COMMANDS } from "./commands.ts";
import { FileDesks } from "./FileDesks.tsx";
import { DeviceCard } from "./DeviceCard.tsx";
import { deviceGroups } from "./devices.ts";
import { DropZone } from "./DropZone.tsx";
import { Empty } from "./Empty.tsx";
import { fileRowId } from "./FileRow.tsx";
import { filterCounts } from "./filter.ts";
import { Filters } from "./Filters.tsx";
import { useOriginals } from "./originals.ts";
import { OriginalsNote } from "./OriginalsNote.tsx";
import { OriginalsRunning } from "./OriginalsRunning.tsx";
import { material } from "./store.ts";
import styles from "./Room.module.css";

/**
 * The room “Material” of a session: every device with its files in a table (length, position on the timeline, time
 * evidence, state of the original), with filters above. Files and folders are collected by dropping them anywhere in
 * the room or through the buttons “Dateien einsammeln…” and “Ordner einsammeln…”; while Feldspur reads them, the room shows
 * the progress, and afterwards what still needs a look. “Originale prüfen” reads every original again; while some are
 * not at their place or changed, a note says so and offers “Originale suchen…”. When the address names a file (`?source=`, from the search
 * or “Zeigen”), its row is marked and scrolled into view, and its device shows all its files. A session without
 * files invites to collect. Reads the session's view itself; the route has loaded it.
 */
export function MaterialRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: view } = useSuspenseQuery(sessionViewQuery(platform, sessionId));
  const { data: collected } = useQuery(collectedQuery(sessionId));
  const { running, start, cancel } = useCollect();
  const pick = async (what: PickKind) => start(sessionId, await platform.pickFiles(what));
  // While a collection runs, the commands rest: their buttons are disabled.
  useCommand(MATERIAL_COMMANDS.collectFiles, () => void pick("files"), !running);
  useCommand(MATERIAL_COMMANDS.collectFolders, () => void pick("folders"), !running);
  const originals = useOriginals(sessionId);
  useCommand(MATERIAL_COMMANDS.checkOriginals, originals.check, !originals.run);
  useCommand(MATERIAL_COMMANDS.searchOriginals, originals.search, !originals.run);
  const here = running?.sessionId === sessionId ? running : null;
  const empty = view.rows.length === 0;
  return (
    <DropZone busy={running !== null} onDrop={(paths) => start(sessionId, paths)}>
      <div className={styles.room} data-empty={(empty && !here) || undefined}>
        {!empty && (
          <div className={styles.tools}>
            <Filters counts={filterCounts(view.rows)} />
            <span className={styles.collect}>
              <CommandButton command={MATERIAL_COMMANDS.checkOriginals} icon="shield" />
              <CommandButton command={MATERIAL_COMMANDS.collectFolders} icon="folder" />
              <CommandButton command={MATERIAL_COMMANDS.collectFiles} icon="plus" />
            </span>
          </div>
        )}
        {here && <Collecting running={here} onCancel={cancel} />}
        {collected && <Collected collected={collected} onClose={() => dismissCollected(client, sessionId)} />}
        {originals.run && <OriginalsRunning run={originals.run} />}
        {!empty && (
          <OriginalsNote
            rows={view.rows}
            outcome={originals.outcome}
            onDismiss={originals.dismiss}
            busy={!!originals.run}
          />
        )}
        {empty ? !here && <Empty /> : <Devices view={view} />}
      </div>
    </DropZone>
  );
}

/** The devices of the session, narrowed by the filter; follows the file the address points at. */
function Devices({ view }: { view: SessionView }) {
  const filter = material.useValue((state) => state.filter);
  const unfolded = material.useValue((state) => state.unfolded);
  const { source } = useSearch({ strict: false });
  const pointedAt = view.rows.find((row) => row.id === source);
  // The file the address points at must not be folded away.
  const open = pointedAt?.deviceId ? [...unfolded, pointedAt.deviceId] : unfolded;
  const groups = deviceGroups(view, pointedAt ? "all" : filter, open);
  useEffect(() => {
    if (pointedAt) document.getElementById(fileRowId(pointedAt.id))?.scrollIntoView({ block: "center" });
  }, [pointedAt]);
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
        <DeviceCard key={group.device?.id ?? "loose"} group={group} view={view} currentId={pointedAt?.id} />
      ))}
      <FileDesks view={view} />
    </>
  );
}
