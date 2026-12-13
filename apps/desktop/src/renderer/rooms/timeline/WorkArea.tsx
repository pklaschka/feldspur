import { Trans, useLingui } from "@lingui/react/macro";
import { useId, type ReactNode } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { IconButton, LinkButton, Segmented } from "../../ui/index.ts";
import { AnalysisSearch, type AnalysisSearchProps } from "./AnalysisSearch.tsx";
import { ClearProposalsButton } from "./ClearProposalsButton.tsx";
import { ClockHelp } from "./ClockHelp.tsx";
import { ClockTable } from "./ClockTable.tsx";
import { timeline } from "./store.ts";
import { useAnalysis } from "./useAnalysis.ts";
import styles from "./WorkArea.module.css";

/**
 * The tasks of the room, in the order they are worked through. Only the clocks are built so far; the diary and what
 * is left to decide follow with stage 5 and are shown but cannot be chosen yet.
 */
const TASKS = {
  /** Sync the clocks of the devices. */
  clocks: true,
  /** Put the diary's entries in their places (stage 5). */
  diary: false,
  /** Contradictions and files without a time (stage 5). */
  decisions: false,
} as const satisfies Record<string, boolean>;

/**
 * The work area below the tracks: a sheet whose head offers the room's tasks as tabs (“Uhren”, “Tagebuch”, “Zu
 * entscheiden”), “Vorschläge aus den Tonspuren suchen” (`AnalysisSearch`), “Wie funktioniert das?” and a button that
 * folds the sheet to its head. Below the head a sentence says what the task is about, then what went wrong in the
 * last search, if anything, then the task itself: for “Uhren” the table of clocks. The count on “Uhren” is the
 * number of clocks that still wait for a sync.
 */
export function WorkArea({ view }: { view: SessionView }) {
  const { t } = useLingui();
  const bodyId = useId();
  const isCollapsed = timeline.useValue((state) => state.isWorkAreaCollapsed);
  const analysis = useAnalysis(view.session.id);
  const analysisSearchProps = {
    sessionId: view.session.id,
    currentRun: analysis.currentRun,
    onStart: analysis.start,
    onCancel: analysis.cancel,
  };
  const openClockCount = view.devices.filter((device) => !device.isReference && device.offsetMs === null).length;
  return (
    <section
      className={styles.workArea}
      aria-label={t({
        comment: "Name of the region below the time axis in which the room's tasks are worked through",
        message: "Arbeitsbereich",
      })}
    >
      <WorkAreaHead
        openClockCount={openClockCount}
        isCollapsed={isCollapsed}
        bodyId={bodyId}
        analysisSearchProps={analysisSearchProps}
        clearProposalsButton={<ClearProposalsButton view={view} />}
      />
      <div id={bodyId} hidden={isCollapsed}>
        <p className={styles.lead}>
          <Trans comment="Above the table of clocks: what the task “Uhren” is about. The first sentence is set bold.">
            <b>Zuerst die Uhren.</b> Jedes Gerät braucht einen Anker oder „Uhr stimmt“. Wo es Ton gibt, schlägt Feldspur
            den Anker vor.
          </Trans>
        </p>
        {analysis.error != null && (
          <div className={styles.searchError}>
            <ErrorNote error={analysis.error} />
            <LinkButton onClick={analysis.dismissError}>
              <Trans comment="Link in a note: takes the note away, nothing else changes">Ausblenden</Trans>
            </LinkButton>
          </div>
        )}
        <ClockTable view={view} />
      </div>
    </section>
  );
}

/**
 * The head line of the work area: the tasks as tabs, the search for suggestions, “Wie funktioniert das?” with its
 * explanation, and the button that folds the area to this line.
 */
function WorkAreaHead(props: {
  openClockCount: number;
  isCollapsed: boolean;
  bodyId: string;
  analysisSearchProps: AnalysisSearchProps;
  /** “Alle eindeutigen übernehmen”, in front of the search. */
  clearProposalsButton: ReactNode;
}) {
  const { t } = useLingui();
  const helpId = useId();
  const { openClockCount, isCollapsed, bodyId } = props;
  return (
    <div className={styles.head}>
      <Segmented
        label={t({ comment: "Name of the tabs in the work area of the room “Zeitachse”", message: "Aufgabe" })}
        value="clocks"
        onChange={() => {}}
        options={[
          /* lingui-set comment="Tab in the work area of the room “Zeitachse”: one of its tasks" */
          { value: "clocks", label: t`Uhren`, count: openClockCount, disabled: !TASKS.clocks },
          { value: "diary", label: t`Tagebuch`, disabled: !TASKS.diary },
          { value: "decisions", label: t`Zu entscheiden`, disabled: !TASKS.decisions },
          /* lingui-reset */
        ]}
      />
      <span className={styles.tools}>
        {props.clearProposalsButton}
        <AnalysisSearch {...props.analysisSearchProps} />
      </span>
      <LinkButton
        className={styles.helpLink}
        aria-haspopup="dialog"
        {...{ commandfor: helpId, command: "toggle-popover" }}
      >
        <Trans comment="Link in the head of the work area that opens a short explanation of the task at hand">
          Wie funktioniert das?
        </Trans>
      </LinkButton>
      <ClockHelp id={helpId} />
      <IconButton
        icon="chevron"
        variant="ghost"
        size="sm"
        className={styles.collapseButton}
        aria-expanded={!isCollapsed}
        aria-controls={bodyId}
        label={
          isCollapsed
            ? t({
                comment: "Name of the button that unfolds the work area again",
                message: "Arbeitsbereich ausklappen",
              })
            : t({
                comment: "Name of the button that folds the work area to its head",
                message: "Arbeitsbereich einklappen",
              })
        }
        onClick={() => timeline.send({ type: "toggleWorkArea" })}
      />
    </div>
  );
}
