/**
 * The part “Forschende” of “Projekt und Datensatz”: who was in the field and which devices they carried. The people
 * belong to the project; a device names its researcher in the room “Material”.
 *
 * The list comes from the main process (`apps/desktop/src/main/project/researchers.ts`).
 */
import { plural } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { ResearcherView } from "../../../shared/api/index.ts";
import { ErrorNote } from "../../errors/index.ts";
import { SOURCE_KIND_ICON } from "../../platform/index.ts";
import { Badge, Button, MenuButton, MenuItem, Sheet, Table } from "../../ui/index.ts";
import { ResearcherDialog } from "./ResearcherDialog.tsx";
import { useResearchers } from "./useResearchers.ts";
import { WithAside } from "../WithAside.tsx";
import styles from "./Researchers.module.css";

/** What the dialog is open for: a new person, or the one to change; `null` while it is closed. */
type ResearcherDialogState = { researcher?: ResearcherView } | null;

/**
 * The part “Forschende” of “Projekt und Datensatz”: the researchers of the open project as a table (short label, name
 * with remark, ORCID iD, the devices they carried), the button “Person hinzufügen” and, per row, a menu that changes
 * or removes the person. Removing is undone with the message that follows it. Beside the table a box says where the
 * names show up. Takes no props: it reads the researchers itself.
 */
export function Researchers() {
  const { researchers, error, removeResearcherMutation } = useResearchers();
  const [researcherDialogState, setResearcherDialogState] = useState<ResearcherDialogState>(null);
  const shownError = error ?? removeResearcherMutation.error;
  // A section of the page “Projekt und Datensatz” without a name of its own: the sheet inside is the named region
  // “Forschende”, a second region with the same name would only repeat it.
  return (
    <section className={styles.researchers}>
      {/* Above the sheet, not inside it: a message is a box of its own. */}
      {shownError && <ErrorNote error={shownError} />}
      <WithAside
        asideLayout="belowTable"
        aside={<WhereNamesShowNote />}
        note={
          <Trans>
            Personen, die in den Aufnahmen sprechen, gehören nicht hierher. Ihre Kürzel vergibst du beim Mitschreiben.
          </Trans>
        }
      >
        <Sheet
          heading={<Trans comment="Heading of the list of researchers of a project">Forschende</Trans>}
          description={<Trans>Wer im Feld war und welches Gerät geführt hat.</Trans>}
          actions={
            <Button variant="primary" icon="plus" onClick={() => setResearcherDialogState({})}>
              <Trans comment="Button that opens the dialog to add a researcher">Person hinzufügen</Trans>
            </Button>
          }
        >
          {researchers && (
            <ResearcherList
              researchers={researchers}
              onEdit={(researcher) => setResearcherDialogState({ researcher })}
              onRemove={(researcherId) => removeResearcherMutation.mutate(researcherId)}
            />
          )}
          <p className={styles.deviceAssignmentHint}>
            <Trans>Ein Gerät ordnest du im Raum „Material“ zu, über die drei Punkte am Gerät.</Trans>
          </p>
        </Sheet>
      </WithAside>
      <ResearcherDialog
        open={researcherDialogState !== null}
        researcher={researcherDialogState?.researcher}
        onClose={() => setResearcherDialogState(null)}
      />
    </section>
  );
}

/** The researchers as a table, or a sentence when there are none yet. */
function ResearcherList(props: {
  researchers: ResearcherView[];
  onEdit: (researcher: ResearcherView) => void;
  onRemove: (researcherId: string) => void;
}) {
  const { t } = useLingui();
  if (props.researchers.length === 0) {
    return (
      <p className={styles.absentValue}>
        <Trans>
          Noch niemand eingetragen. Feldspur kommt auch ohne Namen aus; mit ihnen steht an jedem Gerät, wer es geführt
          hat.
        </Trans>
      </p>
    );
  }
  return (
    <Table
      hasCenteredRows
      stacksWhereNarrow
      captionHidden
      caption={t({ comment: "Researchers: name of the table for screen readers", message: "Forschende des Projekts" })}
    >
      <ResearcherListHeader />
      <tbody>
        {props.researchers.map((researcher) => (
          <ResearcherRow
            key={researcher.id}
            researcher={researcher}
            onEdit={() => props.onEdit(researcher)}
            onRemove={() => props.onRemove(researcher.id)}
          />
        ))}
      </tbody>
    </Table>
  );
}

/** The head of the table: one name per column; the column of the menus is named for screen readers only. */
function ResearcherListHeader() {
  return (
    <thead>
      <tr>
        <th>
          <Trans comment="Researchers: column with the short label, such as “TB”">Kürzel</Trans>
        </th>
        <th>
          <Trans comment="Researchers: column with the full name">Name</Trans>
        </th>
        <th>
          <Trans comment="Researchers: column with the ORCID iD">ORCID iD</Trans>
        </th>
        <th>
          <Trans comment="Researchers: column with the devices the person carried">Geräte in diesem Projekt</Trans>
        </th>
        <th>
          <span data-visually-hidden>
            <Trans comment="Researchers: column with the menu of a row; read by screen readers only">Aktionen</Trans>
          </span>
        </th>
      </tr>
    </thead>
  );
}

/** One researcher as a row of the table; the name is the row's header. */
function ResearcherRow(props: { researcher: ResearcherView; onEdit: () => void; onRemove: () => void }) {
  const { t } = useLingui();
  const { researcher } = props;
  return (
    <tr>
      <td>
        <b className={styles.shortLabel}>{researcher.short}</b>
      </td>
      <th scope="row" data-stacked="rest" className={styles.researcherCell}>
        <strong className={styles.researcherName}>{researcher.name}</strong>
        <ResearcherRemark researcher={researcher} />
      </th>
      <td
        className={researcher.orcid ? styles.orcid : styles.absentValue}
        data-stacked="line"
        data-column-label={t({
          comment: "Researchers: in front of a person's ORCID iD where the list is narrow and has no column heads",
          message: "ORCID iD",
        })}
      >
        {researcher.orcid || (
          <Trans comment="Researchers: stands where a person has no ORCID iD">nicht eingetragen</Trans>
        )}
      </td>
      <td data-stacked="rest">
        <CarriedDevices devices={researcher.devices} />
      </td>
      <td data-align="end">
        <ResearcherMenu {...props} />
      </td>
    </tr>
  );
}

/** The line below a name: that the dataset names the person as a creator, and the remark entered for them. */
function ResearcherRemark(props: { researcher: ResearcherView }) {
  const { creator, note } = props.researcher;
  if (!creator && !note) return null;
  return (
    <small className={styles.remark}>
      {creator && (
        <Trans comment="Researchers: marks a person the dataset names as a creator">Urheber*in des Datensatzes</Trans>
      )}
      {creator && note && " · "}
      {note}
    </small>
  );
}

/** The devices a researcher carried as badges, or a few words when there are none. */
function CarriedDevices(props: { devices: ResearcherView["devices"] }) {
  const { t } = useLingui();
  if (props.devices.length === 0) {
    return (
      <p className={styles.absentValue}>
        <Trans comment="Researchers: stands where a person carried no device">kein Gerät zugeordnet</Trans>
      </p>
    );
  }
  return (
    <ul className={styles.carriedDevices}>
      {props.devices.map(({ label: deviceLabel, sourceKind, sessions }) => {
        const sessionCount = sessions.length;
        return (
          <li key={`${sourceKind} ${deviceLabel}`}>
            <Badge icon={SOURCE_KIND_ICON[sourceKind]}>
              {sessionCount === 1
                ? deviceLabel
                : t({
                    comment:
                      "Researchers: a device that was carried in several sessions; {deviceLabel}: its name, {sessionCount}: how many sessions (2 or more)",
                    message: `${deviceLabel} · ${plural(sessionCount, { one: "# Einsatz", other: "# Einsätze" })}`,
                  })}
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}

/** The menu at the end of a row (“Mehr zu …”): changes the person or removes them. */
function ResearcherMenu(props: { researcher: ResearcherView; onEdit: () => void; onRemove: () => void }) {
  const { t } = useLingui();
  const researcherName = props.researcher.name;
  return (
    <MenuButton
      iconOnly
      variant="ghost"
      size="sm"
      align="end"
      label={t({
        comment:
          "Name of the button with three dots at the end of a researcher's row; {researcherName}: the person's name",
        message: `Mehr zu ${researcherName}`,
      })}
    >
      <MenuItem icon="pen" onSelect={props.onEdit}>
        {t({
          comment: "Entry in a researcher's menu: opens the dialog that changes the person",
          message: "Bearbeiten…",
        })}
      </MenuItem>
      <MenuItem onSelect={props.onRemove}>
        {t({ comment: "Entry in a researcher's menu: removes the person from the project", message: "Entfernen" })}
      </MenuItem>
    </MenuButton>
  );
}

/** The box beside the list: where the names entered here show up. */
function WhereNamesShowNote() {
  return (
    <Sheet
      quiet
      heading={<Trans comment="Heading of the note on where researchers' names appear">Wo die Namen auftauchen</Trans>}
    >
      <div className={styles.whereNamesShow}>
        <p>
          <Trans>Im Einsatztranskript und im Begleitprotokoll steht zu jedem Gerät, wer es geführt hat.</Trans>
        </p>
        <p>
          <Trans>Das Kürzel steht im Raum „Material“ an jedem Gerät, das die Person geführt hat.</Trans>
        </p>
        <p>
          <Trans>
            In den Angaben zum Datensatz gelten alle, die ein Gerät geführt haben, als Urheber*innen, solange du dort
            niemanden einträgst.
          </Trans>
        </p>
      </div>
    </Sheet>
  );
}
