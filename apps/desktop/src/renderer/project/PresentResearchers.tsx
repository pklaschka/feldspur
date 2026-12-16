/**
 * The field “Dabei waren” in a session's details: the researchers of the project who were present at the session, as
 * chips with their short label (“TA · Testperson A”), and “Person hinzufügen”, a menu with the researchers not yet
 * noted. Every change is saved at once as one step of the history; the list belongs to the researchers
 * (`ResearcherView.presentSessionIds`), so “Forschende” and the session see the same.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { ResearcherView } from "../../shared/api.ts";
import { ErrorNote } from "../errors/index.ts";
import { FieldGroup, Icon, MenuButton, MenuItem } from "../ui/index.ts";
import { useResearchers } from "./useResearchers.ts";
import styles from "./PresentResearchers.module.css";

/**
 * The field “Dabei waren” for one session: who of the project's researchers was present, each with a button that takes
 * them off, and the menu “Person hinzufügen” with the others. Reads and changes the researchers itself; every change
 * is one undo step.
 *
 * @param props.sessionId The session whose details are open.
 */
export function PresentResearchers(props: { sessionId: string }) {
  const { t } = useLingui();
  const { researchers = [], presenceMutation } = useResearchers();
  const present = researchers.filter((researcher) => researcher.presentSessionIds.includes(props.sessionId));
  const absent = researchers.filter((researcher) => !researcher.presentSessionIds.includes(props.sessionId));
  const setPresent = (researcherId: string, isPresent: boolean) =>
    presenceMutation.mutate({ researcherId, sessionId: props.sessionId, present: isPresent });
  return (
    <FieldGroup
      layout="row"
      label={t({
        comment: "Session details: label of the researchers who were present at the session",
        message: "Dabei waren",
      })}
    >
      <div className={styles.presentResearchers}>
        {present.length > 0 && (
          <ul className={styles.people}>
            {present.map(({ id, name, short }) => (
              <PresentResearcher
                key={id}
                name={name}
                short={short}
                disabled={presenceMutation.isPending}
                onRemove={() => setPresent(id, false)}
              />
            ))}
          </ul>
        )}
        <AddPresentMenu
          absent={absent}
          anyResearcher={researchers.length > 0}
          disabled={presenceMutation.isPending}
          onAdd={(researcherId) => setPresent(researcherId, true)}
        />
      </div>
      {presenceMutation.error && <ErrorNote error={presenceMutation.error} />}
    </FieldGroup>
  );
}

/** One researcher who was present, as a chip: “TA · Testperson A”, and the cross that takes them off. */
function PresentResearcher(props: { name: string; short: string; disabled: boolean; onRemove: () => void }) {
  const { t } = useLingui();
  const { name, short } = props;
  return (
    <li className={styles.person}>
      <span>
        <Trans comment="Session details: a researcher who was present; {short}: short label such as “TA”, {name}: name">
          {short} · {name}
        </Trans>
      </span>
      <button
        type="button"
        aria-label={t({
          comment: "Session details: button at a researcher who was present; {name}: the researcher's name",
          message: `${name} austragen`,
        })}
        disabled={props.disabled}
        onClick={props.onRemove}
      >
        <Icon name="close" />
      </button>
    </li>
  );
}

/** “Person hinzufügen”: a menu with the researchers not yet noted as present; says why when nobody is left. */
function AddPresentMenu(props: {
  absent: readonly Pick<ResearcherView, "id" | "name" | "short">[];
  /** Whether the project has researchers at all. */
  anyResearcher: boolean;
  disabled: boolean;
  onAdd: (researcherId: string) => void;
}) {
  const { t } = useLingui();
  return (
    <MenuButton
      size="sm"
      variant="ghost"
      icon="plus"
      disabled={props.disabled}
      label={t({
        comment: "Session details: button that opens the list of the project's researchers to note one as present",
        message: "Person hinzufügen",
      })}
    >
      {props.absent.map(({ id, name, short }) => (
        <MenuItem key={id} detail={short} onSelect={() => props.onAdd(id)}>
          {name}
        </MenuItem>
      ))}
      {props.absent.length === 0 && (
        <MenuItem disabled onSelect={() => {}}>
          {props.anyResearcher ? (
            <Trans comment="Session details: menu entry when every researcher is already noted as present">
              Alle Forschenden sind eingetragen
            </Trans>
          ) : (
            <Trans comment="Session details: menu entry when the project has no researchers yet">
              Noch keine Forschenden im Projekt
            </Trans>
          )}
        </MenuItem>
      )}
    </MenuButton>
  );
}
