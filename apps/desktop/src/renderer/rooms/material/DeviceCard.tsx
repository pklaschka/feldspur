/**
 * One device of the session as a sheet: its head (name, clock, what it holds) and the table of its files
 * (`FileRow`). A long row of photos is folded; the line below the table unfolds it.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { SessionView, SourceRow } from "../../../shared/api.ts";
import { formatDurationShort } from "../../i18n/index.ts";
import { errorLine } from "../../errors/index.ts";
import { Icon, LinkButton, Sheet, showToast, Table } from "../../ui/index.ts";
import { ClockBadge } from "./ClockBadge.tsx";
import { clockState, deviceTally, type DeviceGroup } from "./devices.ts";
import { DeviceMenu } from "./DeviceMenu.tsx";
import { DeviceName } from "./DeviceName.tsx";
import { FileRow } from "./FileRow.tsx";
import { KIND_ICON } from "../../platform/index.ts";
import { KIND_COUNT } from "./kinds.ts";
import { material } from "./store.ts";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./DeviceCard.module.css";

/** Properties of `DeviceCard`. */
export interface DeviceCardProps {
  group: DeviceGroup;
  /** The session the device belongs to: its anchors and suggestions say how the device's clock stands. */
  view: SessionView;
  /** Id of the file the address points at; its row is marked. */
  currentId: string | undefined;
}

/**
 * A device of the session with its files: the head names the device, says how its clock stands (“Referenzuhr”, “geht
 * 2:47 vor · 1 Anker”, “Uhr nicht abgeglichen”) and counts what it holds; below it a table lists the files with
 * length, position, time evidence and the state of the original. From five photos on, a device's photos are folded
 * down to those that need a look; a link below the table shows them all. The button “⋯” opens the device's menu
 * (`DeviceMenu`); “Umbenennen” turns the name into a field. Files that belong to no device come as a group of their
 * own (`group.device` is `null`), without a menu.
 */
export function DeviceCard(props: DeviceCardProps) {
  const { i18n, t } = useLingui();
  const { group, view } = props;
  const { device } = group;
  const own = view.rows.filter((row) => row.deviceId === (device?.id ?? null));
  const name =
    device?.label ?? t({ comment: "Heading of the group of files that belong to no device", message: "Ohne Gerät" });
  const person = device?.personShort || device?.personName;
  const [renaming, setRenaming] = useState(false);
  const change = useSessionChange(view.session.id);
  const rename = (next: string | null) => {
    setRenaming(false);
    if (!device || !next) return;
    // The field is gone and the old name is back; without a message the new one would seem lost.
    change.mutate((platform) => platform.renameDevice(device.id, next), {
      onError: (error) => showToast({ text: errorLine(error, i18n) }),
    });
  };
  return (
    <Sheet
      flush
      className={styles.deviceCard}
      heading={
        <span className={styles.name} data-kind={device?.kind ?? "other"}>
          <Icon name={KIND_ICON[device?.kind ?? "other"]} />
          <DeviceName name={name} renaming={renaming} onDone={rename} />
        </span>
      }
      actions={device && <DeviceMenu device={device} view={view} onRename={() => setRenaming(true)} />}
      description={
        <span className={styles.facts}>
          {device && <ClockBadge state={clockState(device, view)} />}
          <Tally rows={own} />
          {person && (
            <span>
              <Trans comment="In a device's head; {person}: initials or name of the researcher who carried the device">
                geführt von {person}
              </Trans>
            </span>
          )}
        </span>
      }
    >
      {group.shown.length > 0 && <Files group={group} view={view} name={name} currentId={props.currentId} />}
      {device && (group.folded > 0 || group.unfolded) && (
        <p className={styles.more}>
          <LinkButton
            aria-expanded={group.unfolded}
            onClick={() => material.send({ type: "fold", deviceId: device.id, unfolded: !group.unfolded })}
          >
            <FoldLabel group={group} />
          </LinkButton>
        </p>
      )}
    </Sheet>
  );
}

/** The table of a device's files; the columns have the same width in every device. */
function Files(props: { group: DeviceGroup; view: SessionView; name: string; currentId: string | undefined }) {
  const { t } = useLingui();
  const { name } = props;
  const labelOf = (id: string | null) => props.view.rows.find((row) => row.id === id)?.label ?? "";
  return (
    <Table
      className={styles.files}
      captionHidden
      dense
      caption={t({
        comment: "Name of a device's table of files for screen readers; {name}: the device",
        message: `Dateien von ${name}`,
      })}
    >
      <colgroup>
        <col className={styles.labelColumn} />
        <col />
        <col className={styles.lengthColumn} />
        <col className={styles.placementColumn} />
        <col className={styles.evidenceColumn} />
        <col className={styles.originalColumn} />
        <col className={styles.moreColumn} />
      </colgroup>
      <thead>
        <tr>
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
      <tbody>
        {props.group.shown.map(({ row, nested }) => (
          <FileRow
            key={row.id}
            row={row}
            nested={nested}
            current={row.id === props.currentId}
            other={labelOf(row.follows ?? row.partOf)}
            view={props.view}
          />
        ))}
      </tbody>
    </Table>
  );
}

/** What a device holds: its files per kind and the summed length of its recordings. */
function Tally(props: { rows: readonly SourceRow[] }) {
  const { i18n } = useLingui();
  const { kinds, durationMs } = deviceTally(props.rows);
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
  const { files, folded, unfolded } = props.group;
  if (unfolded)
    return <Trans comment="Link below a device's table: folds the long row of photos again">Weniger zeigen</Trans>;
  // Everything left out is a photo; when the table shows none of them, the link can say so.
  const photos = files.filter((file) => file.row.kind === "photo").length;
  return folded === photos ? (
    <Plural
      comment="Link below a device's table: shows the device's photos, which the list leaves out by default"
      value={folded}
      one="# Foto zeigen"
      other="# Fotos zeigen"
    />
  ) : (
    <Plural
      comment="Link below a device's table: shows the files the list leaves out by default"
      value={folded}
      one="# weitere zeigen"
      other="# weitere zeigen"
    />
  );
}
