import { Trans, useLingui } from "@lingui/react/macro";
import { useId, type ReactNode } from "react";
import { IconButton, LinkButton, Segmented } from "../../ui/index.ts";
import { DeviceClockHelp } from "./DeviceClockHelp.tsx";
import { StereoPairCheckHeader } from "./StereoPairCheck.tsx";
import { timeline } from "./store.ts";
import styles from "./TaskPanelHeader.module.css";
import { getInvokerProps } from "../../ui/index.ts";

/**
 * The tasks of the room, in the order they are worked through, each with whether its tab can be chosen. Only the
 * clocks have a view; the tabs of the two other tasks show where they stand and cannot be chosen.
 */
const TASKS = {
  /** Sync the clocks of the devices. */
  clocks: true,
  /** Put the diary's entries in their places; not built, so its tab cannot be chosen. */
  diary: false,
  /** Contradictions and files without a time; not built, so its tab cannot be chosen. */
  decisions: false,
} as const satisfies Record<string, boolean>;

/** Properties of `TaskPanelHeader`. */
export interface TaskPanelHeaderProps {
  /** The number of clocks that still wait for a sync, on the tab “Uhren”; none is written once all are synced. */
  openClockCount: number;
  /** Whether the task panel is folded to this line; the folding button says so. */
  isCollapsed: boolean;
  /** Id of the body of the task panel, which the folding button controls. */
  bodyId: string;
  /**
   * “Alle eindeutigen übernehmen” and the search (`TaskPanelTools`), or, once every clock is synced, the summary
   * “Die Zeitachse steht.” (`TimelineDoneSummary`).
   */
  tools: ReactNode;
  /**
   * While a suggestion or a set anchor is listened to: goes back to the table of clocks. Then no tab is chosen, the
   * tools give way to the title “Zur Kontrolle anhören” (`StereoPairCheckHeader`), and “Uhren” leads back. `null`
   * while the task itself is shown.
   */
  onShowClocks: (() => void) | null;
}

/**
 * The head line of the task panel (`TaskPanel`): the room's tasks as tabs (“Uhren” with the number of clocks that
 * wait for a sync; “Tagebuch” and “Zu entscheiden”, which cannot be chosen), the tools it is given (“Alle eindeutigen
 * übernehmen” while two clear suggestions wait, the search for suggestions), “Wie funktioniert das?” with its
 * explanation, and the button that folds the task panel to this line. While a suggestion or a set anchor is listened
 * to, no tab is chosen, the title “Zur Kontrolle anhören” stands in place of the tools, and help and folding follow
 * right after its quiet word, as in the design.
 */
export function TaskPanelHeader(props: TaskPanelHeaderProps) {
  const { t } = useLingui();
  const helpId = useId();
  const { openClockCount, isCollapsed, bodyId, onShowClocks } = props;
  return (
    <header className={styles.taskPanelHeader} data-listening={onShowClocks !== null || undefined}>
      <Segmented
        label={t({ comment: "Name of the tabs in the task panel of the room “Zeitachse”", message: "Aufgabe" })}
        value={onShowClocks ? null : "clocks"}
        onChange={() => onShowClocks?.()}
        options={[
          /* lingui-set comment="Tab in the task panel of the room “Zeitachse”: one of its tasks" */
          { value: "clocks", label: t`Uhren`, count: openClockCount || undefined, disabled: !TASKS.clocks },
          { value: "diary", label: t`Tagebuch`, disabled: !TASKS.diary },
          { value: "decisions", label: t`Zu entscheiden`, disabled: !TASKS.decisions },
          /* lingui-reset */
        ]}
      />
      {onShowClocks ? <StereoPairCheckHeader /> : props.tools}
      <div className={styles.end}>
        <LinkButton className={styles.helpLink} aria-haspopup="dialog" {...getInvokerProps(helpId, "toggle-popover")}>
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
      </div>
    </header>
  );
}
