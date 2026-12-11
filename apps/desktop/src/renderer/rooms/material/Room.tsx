/**
 * Room “Material”: what the session holds, device by device. Collecting, the menus on devices and files and the
 * originals follow in the next steps of stage 3 (#251). What the old UI did well here in the small is listed in
 * `docs/redesign/bestandsliste.md`.
 */
import { Trans } from "@lingui/react/macro";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { sessionViewQuery, usePlatform } from "../../platform/index.ts";
import { DeviceCard } from "./DeviceCard.tsx";
import { deviceGroups } from "./devices.ts";
import { fileRowId } from "./FileRow.tsx";
import { filterCounts } from "./filter.ts";
import { Filters } from "./Filters.tsx";
import { material } from "./store.ts";
import styles from "./Room.module.css";

/**
 * The room “Material” of a session: every device with its files in a table (length, position on the timeline, time
 * evidence, state of the original), with filters above. When the address names a file (`?source=`, from the search
 * or “Zeigen”), its row is marked and scrolled into view, and its device shows all its files. A session without
 * files says so. Reads the session's view itself; the route has loaded it.
 */
export function MaterialRoom({ sessionId }: { sessionId: string }) {
  const platform = usePlatform();
  const { data: view } = useSuspenseQuery(sessionViewQuery(platform, sessionId));
  const filter = material.useValue((state) => state.filter);
  const unfolded = material.useValue((state) => state.unfolded);
  const { source } = useSearch({ strict: false });
  const pointedAt = view.rows.find((row) => row.id === source);
  // The file the address points at must not be folded away.
  const open = pointedAt?.deviceId ? [...unfolded, pointedAt.deviceId] : unfolded;
  const groups = deviceGroups(view, pointedAt ? "all" : filter, open);
  const pointedId = pointedAt?.id;
  useEffect(() => {
    if (pointedId) document.getElementById(fileRowId(pointedId))?.scrollIntoView({ block: "center" });
    // Only when the address points somewhere new: every change brings a new view, and the list must not jump back.
  }, [pointedId]);

  if (view.rows.length === 0) {
    return (
      <p className={styles.empty}>
        <Trans>In diesem Einsatz ist noch nichts eingesammelt.</Trans>
      </p>
    );
  }
  return (
    <div className={styles.room}>
      <div className={styles.tools}>
        <Filters counts={filterCounts(view.rows)} />
      </div>
      {groups.length === 0 && (
        <p className={styles.empty}>
          <Trans comment="Shown instead of the list when the chosen filter lets no file through">
            Zu diesem Filter passt gerade keine Datei.
          </Trans>
        </p>
      )}
      {groups.map((group) => (
        <DeviceCard key={group.device?.id ?? "loose"} group={group} view={view} currentId={pointedAt?.id} />
      ))}
    </div>
  );
}
