import { Trans, useLingui } from "@lingui/react/macro";
import { useId } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { IconButton, LinkButton, Segmented } from "../../ui/index.ts";
import { AnalysisSearch, type AnalysisSearchProps } from "./AnalysisSearch.tsx";
import { DeviceClockHelp } from "./DeviceClockHelp.tsx";
import { DeviceClockTable } from "./DeviceClockTable.tsx";
import { timeline } from "./store.ts";
import { useAnalysis } from "./useAnalysis.ts";
import styles from "./TaskPanel.module.css";

/**
 * The tasks of the room, in the order they are worked through. Only the clocks are built so far; the diary and what
 * is left to decide follow with stage 5 and are shown but cannot be chosen yet. Stage 5 removes this constant and
 * turns the tabs into child routes with an `<Outlet />` (see “Arbeitsbereich und Uhren” in this room's README).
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
 * The task panel below the tracks: a sheet whose head offers the room's tasks as tabs (“Uhren”, “Tagebuch”, “Zu
 * entscheiden”), “Vorschläge aus den Tonspuren suchen” (`AnalysisSearch`), “Wie funktioniert das?” and a button that
 * folds the sheet to its head. Below the head a sentence says what the task is about, then what went wrong in the
 * last search, if anything, then the task itself: for “Uhren” the table of clocks. The count on “Uhren” is the
 * number of clocks that still wait for a sync.
 */
export function TaskPanel({ view }: { view: SessionView }) {
  const { t } = useLingui();
  const bodyId = useId();
  const isCollapsed = timeline.useValue((state) => state.isTaskPanelCollapsed);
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
      className={styles.taskPanel}
      aria-label={t({
        comment: "Name of the region below the time axis in which the room's tasks are worked through",
        message: "Arbeitsbereich",
      })}
    >
      <TaskPanelHead
        openClockCount={openClockCount}
        isCollapsed={isCollapsed}
        bodyId={bodyId}
        analysisSearchProps={analysisSearchProps}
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
        <DeviceClockTable view={view} />
      </div>
    </section>
  );
}

/**
 * The head line of the task panel: the tasks as tabs, the search for suggestions, “Wie funktioniert das?” with its
 * explanation, and the button that folds the area to this line.
 */
function TaskPanelHead(props: {
  openClockCount: number;
  isCollapsed: boolean;
  bodyId: string;
  analysisSearchProps: AnalysisSearchProps;
}) {
  const { t } = useLingui();
  const helpId = useId();
  const { openClockCount, isCollapsed, bodyId } = props;
  return (
    <header className={styles.head}>
      <Segmented
        label={t({ comment: "Name of the tabs in the task panel of the room “Zeitachse”", message: "Aufgabe" })}
        value="clocks"
        onChange={() => {}}
        options={[
          /* lingui-set comment="Tab in the task panel of the room “Zeitachse”: one of its tasks" */
          { value: "clocks", label: t`Uhren`, count: openClockCount, disabled: !TASKS.clocks },
          { value: "diary", label: t`Tagebuch`, disabled: !TASKS.diary },
          { value: "decisions", label: t`Zu entscheiden`, disabled: !TASKS.decisions },
          /* lingui-reset */
        ]}
      />
      <AnalysisSearch {...props.analysisSearchProps} />
      <LinkButton
        className={styles.helpLink}
        aria-haspopup="dialog"
        {...{ commandfor: helpId, command: "toggle-popover" }}
      >
        <Trans comment="Link in the head of the task panel that opens a short explanation of the task at hand">
          Wie funktioniert das?
        </Trans>
      </LinkButton>
      <DeviceClockHelp id={helpId} />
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
                comment: "Name of the button that unfolds the task panel again",
                message: "Arbeitsbereich ausklappen",
              })
            : t({
                comment: "Name of the button that folds the task panel to its head",
                message: "Arbeitsbereich einklappen",
              })
        }
        onClick={() => timeline.send({ type: "toggleTaskPanel" })}
      />
    </header>
  );
}
