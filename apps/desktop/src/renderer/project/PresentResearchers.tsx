/**
 * The field “Forschende im Feld” in a session's details: the researchers of the project who were present at the session, as
 * chips with their short label (“TA · Testperson A”), and “Person hinzufügen”, a menu with the researchers not yet
 * noted. Every change is saved at once as one step of the history; the list belongs to the researchers
 * (`ResearcherView.presentSessionIds`), so “Forschende” and the session see the same.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { ErrorNote } from "../errors/index.ts";
import { FieldGroup, Icon } from "../ui/index.ts";
import { AddPersonMenu } from "./AddPersonMenu.tsx";
import { useResearchers } from "./useResearchers.ts";
import styles from "./PresentResearchers.module.css";

/**
 * The field “Forschende im Feld” for one session: who of the project's researchers was present, each with a button that takes
 * them off, and the menu “Person hinzufügen” with the others. Reads and changes the researchers itself; every change
 * is one undo step.
 *
 * @param props.sessionId The session whose details are open.
 */
export function PresentResearchers(props: { sessionId: string }) {
  const { t } = useLingui();
  const { researchers: readResearchers, presenceMutation } = useResearchers();
  const researchers = readResearchers ?? [];
  const presentResearchers = researchers.filter((researcher) => researcher.presentSessionIds.includes(props.sessionId));
  const absentResearchers = researchers.filter((researcher) => !researcher.presentSessionIds.includes(props.sessionId));
  const setPresence = (researcherId: string, isPresent: boolean) =>
    presenceMutation.mutate({ researcherId, sessionId: props.sessionId, present: isPresent });
  return (
    <FieldGroup
      layout="row"
      label={t({
        comment: "Session details: label of the researchers who were present at the session",
        message: "Forschende im Feld",
      })}
    >
      <div className={styles.presentResearchers}>
        {presentResearchers.length > 0 && (
          <ul className={styles.presentResearcherChips}>
            {presentResearchers.map(({ id, name, short }) => (
              <PresentResearcher
                key={id}
                researcherName={name}
                researcherShortLabel={short}
                disabled={presenceMutation.isPending}
                onRemove={() => setPresence(id, false)}
              />
            ))}
          </ul>
        )}
        <AddPersonMenu
          label={t({
            comment: "Session details: button that opens the list of the project's researchers to note one as present",
            message: "Person hinzufügen",
          })}
          researchers={absentResearchers}
          hasAnyResearcher={researchers.length > 0}
          disabled={presenceMutation.isPending}
          onChoose={(researcher) => setPresence(researcher.id, true)}
        />
      </div>
      {presenceMutation.error && <ErrorNote error={presenceMutation.error} />}
    </FieldGroup>
  );
}

/** One researcher who was present, as a chip: “TA · Testperson A”, and the cross that takes them off. */
function PresentResearcher(props: {
  researcherName: string;
  researcherShortLabel: string;
  disabled: boolean;
  onRemove: () => void;
}) {
  const { t } = useLingui();
  const { researcherName, researcherShortLabel } = props;
  return (
    <li className={styles.presentResearcherChip}>
      <span>
        <Trans comment="Session details: a researcher who was present; {researcherShortLabel}: short label such as “TA”, {researcherName}: name">
          {researcherShortLabel} · {researcherName}
        </Trans>
      </span>
      <button
        type="button"
        aria-label={t({
          comment: "Session details: button at a researcher who was present; {researcherName}: the researcher's name",
          message: `${researcherName} austragen`,
        })}
        disabled={props.disabled}
        onClick={props.onRemove}
      >
        <Icon iconName="close" />
      </button>
    </li>
  );
}
