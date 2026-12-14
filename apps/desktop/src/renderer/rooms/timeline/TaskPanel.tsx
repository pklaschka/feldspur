import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { ErrorNote } from "../../errors/index.ts";
import { IconButton, LinkButton, Segmented } from "../../ui/index.ts";
import { AnalysisSearch } from "./AnalysisSearch.tsx";
import { AnchorCheckFlow } from "./AnchorCheckFlow.tsx";
import { AnchorFlow } from "./AnchorFlow.tsx";
import { AnchorRefinementFlow } from "./AnchorRefinementFlow.tsx";
import { ClearProposalsButton } from "./ClearProposalsButton.tsx";
import { DeviceClockHelp } from "./DeviceClockHelp.tsx";
import { DeviceClockTable, type DeviceClockTableProps } from "./DeviceClockTable.tsx";
import { ProposalCheckFlow } from "./ProposalCheckFlow.tsx";
import { timeline } from "./store.ts";
import { TaskPanelFlowHeader } from "./TaskPanelFlowHeader.tsx";
import { useAnalysis } from "./useAnalysis.ts";
import { useAnchorCheck } from "./useAnchorCheck.ts";
import { useAnchorFlowDevice } from "./useAnchorFlowDevice.ts";
import { useAnchorRefinement } from "./useAnchorRefinement.ts";
import { useProposalCheck } from "./useProposalCheck.ts";
import styles from "./TaskPanel.module.css";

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

const setJustSyncedDevices = (deviceIds: readonly string[]) =>
  timeline.send({ type: "setJustSyncedDevices", deviceIds });

/**
 * The task panel below the tracks: a sheet whose head offers the room's tasks as tabs (“Uhren”, “Tagebuch”, “Zu
 * entscheiden”), “Vorschläge aus den Tonspuren suchen” (`AnalysisSearch`), “Wie funktioniert das?” and a button that
 * folds the sheet to its head. Below the head a sentence says what the task is about, then what went wrong in the
 * last search, if anything, then the task itself: for “Uhren” the table of clocks. The count on “Uhren” is the
 * number of clocks that still wait for a sync. While a suggestion is listened to (“Anhören” in its row), the pane
 * `ProposalCheckFlow` takes the place of the task and the head says “Zur Kontrolle anhören”; “Uhren” leads back. A
 * set anchor is listened to in the same place (`AnchorCheckFlow`, from the anchor's card or its device's menu). While
 * an anchor is set (“Anker setzen” in a row), `AnchorFlow` takes the place of head and task, and so does
 * `AnchorRefinementFlow` while an anchor is finely aligned (“Fein abgleichen”).
 */
export function TaskPanel({ view }: { view: SessionView }) {
  const { t } = useLingui();
  const justSyncedDeviceIds = timeline.useValue((state) => state.justSyncedDeviceIds);
  const anchorFlowDevice = useAnchorFlowDevice(view);
  const anchorRefinement = useAnchorRefinement(view);
  // Leaving the room ends a flow: coming back shows the task, nothing sounds.
  // It forgets the clocks that were just synced as well.
  useEffect(
    () => () => {
      timeline.send({ type: "endFlow" });
      setJustSyncedDevices([]);
    },
    [],
  );
  // Still known after the flow closed: the device's row takes the focus as the table comes back.
  const [lastAnchorFlowDeviceId, setLastAnchorFlowDeviceId] = useState<string | null>(null);
  if (anchorFlowDevice && anchorFlowDevice.id !== lastAnchorFlowDeviceId)
    setLastAnchorFlowDeviceId(anchorFlowDevice.id);
  return (
    <section
      className={styles.taskPanel}
      aria-label={t({
        comment: "Name of the region below the time axis in which the room's tasks are worked through",
        message: "Arbeitsbereich",
      })}
    >
      {anchorRefinement ? (
        <AnchorRefinementFlow
          key={anchorRefinement.anchorId}
          view={view}
          anchorRefinement={anchorRefinement}
          onClose={(isRefined) => {
            if (isRefined) setJustSyncedDevices([anchorRefinement.device.id]);
            setLastAnchorFlowDeviceId(anchorRefinement.device.id);
            timeline.send({ type: "endFlow" });
          }}
        />
      ) : anchorFlowDevice ? (
        <AnchorFlow
          key={anchorFlowDevice.id}
          view={view}
          device={anchorFlowDevice}
          onClose={(isAnchorSet) => {
            if (isAnchorSet) setJustSyncedDevices([anchorFlowDevice.id]);
            timeline.send({ type: "endFlow" });
          }}
        />
      ) : (
        <TaskWithHeader
          view={view}
          justSyncedDeviceIds={justSyncedDeviceIds}
          onDevicesSynced={setJustSyncedDevices}
          lastAnchorFlowDeviceId={lastAnchorFlowDeviceId}
        />
      )}
    </section>
  );
}

/**
 * The head of the task panel with the task below it, or, while a suggestion or a set anchor is listened to, with
 * the pane `ProposalCheckFlow` or `AnchorCheckFlow` in the task's place.
 */
function TaskWithHeader(props: {
  view: SessionView;
  justSyncedDeviceIds: readonly string[];
  /** Notes which devices' clocks were just synced by accepting their suggestions. */
  onDevicesSynced: (deviceIds: readonly string[]) => void;
  /**
   * The device “Anker setzen” or “Feinabgleich” was last open for here, whether the anchor was set or not; its row
   * takes the focus if the focus went with that flow. Those flows take the place of this component, so a pane listened
   * to since it came back is newer and goes first.
   */
  lastAnchorFlowDeviceId: string | null;
}) {
  const { view, justSyncedDeviceIds, onDevicesSynced, lastAnchorFlowDeviceId } = props;
  const bodyId = useId();
  const isCollapsed = timeline.useValue((state) => state.isTaskPanelCollapsed);
  const analysis = useAnalysis(view.session.id);
  const openClockCount = view.devices.filter((device) => !device.isReference && device.offsetMs === null).length;
  // The suggestion or the set anchor that is listened to takes the place of the task.
  const proposalCheck = useProposalCheck(view, (deviceId) => onDevicesSynced([deviceId]));
  const anchorCheck = useAnchorCheck(view);
  const { listenedProposal } = proposalCheck;
  const { checkedAnchor } = anchorCheck;
  // The device of the pane that was open last, whichever of the two it was: its row takes the focus as the table comes
  // back, if the focus went with the pane. Kept apart from the store: still known once what the pane was about is gone.
  const listenedDeviceId = listenedProposal?.proposal.deviceId ?? checkedAnchor?.anchorRefinement.device.id ?? null;
  const [lastListenedDeviceId, setLastListenedDeviceId] = useState<string | null>(null);
  if (listenedDeviceId !== null && listenedDeviceId !== lastListenedDeviceId) setLastListenedDeviceId(listenedDeviceId);
  const showClocks = listenedProposal ? () => proposalCheck.close(false) : checkedAnchor ? anchorCheck.close : null;
  return (
    <>
      <TaskPanelHeader
        openClockCount={openClockCount}
        isCollapsed={isCollapsed}
        bodyId={bodyId}
        onShowClocks={showClocks}
        tools={<TaskPanelTools view={view} analysis={analysis} onProposalsAccepted={onDevicesSynced} />}
      />
      <div id={bodyId} hidden={isCollapsed}>
        {listenedProposal ? (
          <ProposalCheckFlow
            key={listenedProposal.proposal.anchorId}
            view={view}
            {...listenedProposal}
            onClose={(outcome) => proposalCheck.close(outcome === "accepted")}
          />
        ) : checkedAnchor ? (
          <AnchorCheckFlow
            key={checkedAnchor.anchorRefinement.anchorId}
            checkedAnchor={checkedAnchor}
            onClose={anchorCheck.close}
          />
        ) : (
          <DeviceClockTask
            view={view}
            analysis={analysis}
            justSyncedDeviceIds={justSyncedDeviceIds}
            onProposalsAccepted={onDevicesSynced}
            initialFocusDeviceId={lastListenedDeviceId ?? lastAnchorFlowDeviceId}
          />
        )}
      </div>
    </>
  );
}

/**
 * The task “Uhren” in the body of the task panel: a sentence that says what it is about, what went wrong in the last
 * search for suggestions, if anything, and the table of clocks.
 */
function DeviceClockTask(props: DeviceClockTableProps & { analysis: ReturnType<typeof useAnalysis> }) {
  const { view, analysis, justSyncedDeviceIds, onProposalsAccepted, initialFocusDeviceId } = props;
  return (
    <>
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
      <DeviceClockTable
        view={view}
        justSyncedDeviceIds={justSyncedDeviceIds}
        onProposalsAccepted={onProposalsAccepted}
        initialFocusDeviceId={initialFocusDeviceId}
      />
    </>
  );
}

/**
 * The head line of the task panel: the tasks as tabs, “Alle eindeutigen übernehmen” while two clear suggestions wait,
 * the search for suggestions, “Wie funktioniert das?” with its explanation, and the button that folds the area to
 * this line.
 */
function TaskPanelHeader(props: {
  openClockCount: number;
  isCollapsed: boolean;
  bodyId: string;
  /** “Alle eindeutigen übernehmen” and the search (`TaskPanelTools`). */
  tools: ReactNode;
  /**
   * While a suggestion or a set anchor is listened to: goes back to the table of clocks. Then no tab is chosen, the
   * tools give way to the title “Zur Kontrolle anhören” (`ProposalCheckFlowHeader`), and “Uhren” leads back. `null`
   * while the task itself is shown.
   */
  onShowClocks: (() => void) | null;
}) {
  const { t } = useLingui();
  const helpId = useId();
  const { openClockCount, isCollapsed, bodyId, onShowClocks } = props;
  return (
    <div className={styles.head}>
      <Segmented
        label={t({ comment: "Name of the tabs in the task panel of the room “Zeitachse”", message: "Aufgabe" })}
        value={onShowClocks ? null : "clocks"}
        onChange={() => onShowClocks?.()}
        options={[
          /* lingui-set comment="Tab in the task panel of the room “Zeitachse”: one of its tasks" */
          { value: "clocks", label: t`Uhren`, count: openClockCount, disabled: !TASKS.clocks },
          { value: "diary", label: t`Tagebuch`, disabled: !TASKS.diary },
          { value: "decisions", label: t`Zu entscheiden`, disabled: !TASKS.decisions },
          /* lingui-reset */
        ]}
      />
      {onShowClocks ? <ProposalCheckFlowHeader /> : props.tools}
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
    </div>
  );
}

/** The title of the flows in which a suggestion or a set anchor is listened to (`ProposalCheckFlow`, `AnchorCheckFlow`). */
function ProposalCheckFlowHeader() {
  return (
    <TaskPanelFlowHeader
      title={
        <Trans comment="Title in the head of the task panel while the two recordings of a suggestion or of a set anchor sound together">
          Zur Kontrolle anhören
        </Trans>
      }
      hint={
        <Trans comment="Next to the title “Zur Kontrolle anhören”: the red line is the playhead of the time axis">
          2 Aufnahmen an der roten Linie
        </Trans>
      }
    />
  );
}

/**
 * The tools in the head of the task panel: “Alle eindeutigen übernehmen” while two clear suggestions wait, and the
 * search for suggestions. They push help and folding to the right end of the head.
 */
function TaskPanelTools(props: {
  view: SessionView;
  /** The search for suggestions: its current run and how to start and cancel it. */
  analysis: ReturnType<typeof useAnalysis>;
  /** Notes which devices' suggestions “Alle eindeutigen übernehmen” just accepted. */
  onProposalsAccepted: (deviceIds: readonly string[]) => void;
}) {
  const { view, analysis } = props;
  const toolsRef = useRef<HTMLSpanElement>(null);
  // “Alle eindeutigen übernehmen” goes away once it has done its work; the focus on it moves on to the search's button
  // (or “Abbrechen” while a search runs), the last one among the tools.
  const focusSearch = () => [...(toolsRef.current?.querySelectorAll("button") ?? [])].at(-1)?.focus();
  return (
    <span ref={toolsRef} className={styles.tools}>
      <ClearProposalsButton view={view} onProposalsAccepted={props.onProposalsAccepted} onFocusLeaving={focusSearch} />
      <AnalysisSearch
        sessionId={view.session.id}
        currentRun={analysis.currentRun}
        onStart={analysis.start}
        onCancel={analysis.cancel}
      />
    </span>
  );
}
