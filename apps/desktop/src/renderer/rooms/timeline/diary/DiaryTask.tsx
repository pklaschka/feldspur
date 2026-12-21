/**
 * The task “Tagebuch” in the task panel (`/session/<session>/timeline/diary`): putting the entries of the field diary
 * in their places, scan page by scan page (design `zeitachse-tagebuch`).
 */
import { Trans } from "@lingui/react/macro";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { Button } from "../../../ui/index.ts";
import { TaskLead } from "../TaskLead.tsx";
import { TaskPanelHeader } from "../TaskPanelHeader.tsx";
import { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import { useTaskSessionView } from "../useTaskSessionView.ts";
import { DiaryHelp } from "./DiaryHelp.tsx";
import { getDiaryReturnRoom, type DiaryTaskSearch } from "./diaryTaskSearch.ts";
import { getContinuationDiaryEntryFrameBox, type DiaryEntryFrameBox } from "./diaryEntryFrameEdit.ts";
import { PageNumberingSheet } from "./PageNumberingSheet.tsx";
import { ScanPageDiaryEntryList } from "./ScanPageDiaryEntryList.tsx";
import { ScanPageList } from "./ScanPageList.tsx";
import {
  findNeighbourScanPage,
  findScanPageOfDiaryEntryFrame,
  getDiaryEntriesAtPlace,
  getDiaryEntriesWithoutScan,
  getScanGroups,
  getScanPagesOfScan,
  hasFollowingScansOfDevice,
  type DiaryPlace,
} from "./scanPages.ts";
import { ScanPageWorkspace, type ScanPageWorkspaceProps } from "./ScanPageWorkspace.tsx";
import { useDiaryEntryCreateMutation } from "./useDiaryEntryCreateMutation.ts";
import { useDiaryPlace } from "./useDiaryPlace.ts";
import { useExtraFrame } from "./useExtraFrame.ts";
import styles from "./DiaryTask.module.css";

/**
 * The task “Tagebuch”, the content of the task panel at `/session/<session>/timeline/diary` (a child route of the
 * room): the head with the tabs, the sentence on what the task is about (“Dann das Tagebuch.”), “+ Eintrag ohne Scan”
 * and “Wie funktioniert das?” (coming from typing up, `?returnTo=transcription`: “Du kommst vom Abtippen.” and “←
 * Zurück zum Abtippen”); below it three columns, the scan pages of the session (`ScanPageList`), the scan page shown
 * with the frames of its entries (`ScanPageWorkspace`) and those entries with the card of the selected one
 * (`ScanPageDiaryEntryList`). Which scan page is shown and which entry is selected stands in the address
 * (`useDiaryPlace`). Not folded: the work is the panel itself. Reads the session's view itself; the room's route has
 * loaded it.
 */
export function DiaryTask() {
  const sessionView = useTaskSessionView();
  const diaryPlace = useDiaryPlace(sessionView);
  const selectedDiaryEntryLabel =
    sessionView.diaryEntries.find((diaryEntry) => diaryEntry.id === diaryPlace.selectedDiaryEntryId)?.label ?? null;
  const createMutation = useDiaryEntryCreateMutation(sessionView.session.id);
  // The entry that was just created: its card takes the focus once, in its field “Notiert um”.
  const [freshDiaryEntryId, setFreshDiaryEntryId] = useState<string | null>(null);
  const createDiaryEntryWithoutScan = () =>
    createMutation.mutate((platform) => platform.createDiaryEntryWithoutScan(sessionView.session.id), {
      onSuccess: ({ diaryEntryId }) => {
        setFreshDiaryEntryId(diaryEntryId);
        diaryPlace.showDiaryEntryWithoutScan(diaryEntryId);
      },
    });
  return (
    <>
      <TaskPanelHeader
        sessionView={sessionView}
        help={DiaryHelp}
        tools={
          <div className={styles.headerTools}>
            <DiaryTaskLead selectedDiaryEntryLabel={selectedDiaryEntryLabel} />
            <Button size="sm" icon="plus" className={styles.withoutScanButton} onClick={createDiaryEntryWithoutScan}>
              <Trans comment="Button in the head of the task “Tagebuch”: creates a diary entry that has no frame on a scan, to be typed up later">
                Eintrag ohne Scan
              </Trans>
            </Button>
          </div>
        }
      />
      <DiaryTaskBody
        sessionView={sessionView}
        diaryPlace={diaryPlace}
        createMutation={createMutation}
        freshDiaryEntryId={freshDiaryEntryId}
        onFreshDiaryEntryChange={setFreshDiaryEntryId}
      />
    </>
  );
}

/**
 * The sentence in the head of the task, and the way back where someone came from typing up
 * (`?returnTo=transcription`): “Du kommst vom Abtippen. Rück den Rahmen von T-02 · 2 zurecht, dein Text bleibt.” and
 * the main button “← Zurück zum Abtippen”, which opens the room the address names at the selected entry. Otherwise
 * “Dann das Tagebuch. …”.
 */
function DiaryTaskLead({ selectedDiaryEntryLabel }: { selectedDiaryEntryLabel: string | null }) {
  const navigate = useNavigate();
  const search: DiaryTaskSearch & { diaryEntry?: string } = useSearch({ strict: false });
  const { sessionId = "" } = useParams({ strict: false });
  if (!search.returnTo) {
    return (
      <TaskLead placement="inHeader">
        <Trans comment="In the head of the task panel, after the tabs: what the task “Tagebuch” is about. The first sentence is set bold.">
          <b>Dann das Tagebuch.</b> Rahmen und Uhrzeit je Eintrag. Abgetippt wird später.
        </Trans>
      </TaskLead>
    );
  }
  const returnRoom = getDiaryReturnRoom(search.returnTo);
  const diaryEntry = search.diaryEntry;
  return (
    <>
      <TaskLead placement="inHeader">
        {selectedDiaryEntryLabel === null ? (
          <Trans comment="In the head of the task “Tagebuch” after coming from typing up a diary entry in the room “Transkription”. The first sentence is set bold.">
            <b>Du kommst vom Abtippen.</b> Rück den Rahmen zurecht, dein Text bleibt.
          </Trans>
        ) : (
          <Trans comment="In the head of the task “Tagebuch” after coming from typing up a diary entry in the room “Transkription”; {selectedDiaryEntryLabel}: the entry's short label, such as T-02 · 2. The first sentence is set bold.">
            <b>Du kommst vom Abtippen.</b> Rück den Rahmen von {selectedDiaryEntryLabel} zurecht, dein Text bleibt.
          </Trans>
        )}
      </TaskLead>
      <Button
        size="sm"
        variant="primary"
        icon="back"
        className={styles.returnButton}
        onClick={() =>
          void navigate({
            to: "/session/$sessionId/$room",
            params: { sessionId, room: returnRoom },
            search: diaryEntry === undefined ? {} : { diaryEntry: diaryEntry },
          })
        }
      >
        <Trans comment="Main button in the head of the task “Tagebuch” after coming from typing up: leads back to the room “Transkription”, to the entry being typed up">
          Zurück zum Abtippen
        </Trans>
      </Button>
    </>
  );
}

/** Properties of `DiaryTaskBody`. */
interface DiaryTaskBodyProps {
  sessionView: SessionView;
  diaryPlace: ReturnType<typeof useDiaryPlace>;
  /** The mutation that creates entries, shared with “+ Eintrag ohne Scan” in the head, so its failure shows here. */
  createMutation: ReturnType<typeof useDiaryEntryCreateMutation>;
  freshDiaryEntryId: string | null;
  onFreshDiaryEntryChange: (diaryEntryId: string | null) => void;
}

/**
 * The three columns of the task “Tagebuch” and what a handling in one does to the others: a frame drawn on the scan
 * becomes a new entry that is selected and takes the focus; “Ja, Rahmen auf S. 4 fortsetzen” puts a frame at the top
 * of the next scan page and shows it; after “Weiteren Rahmen ziehen” the next frame drawn belongs to that entry
 * (`useExtraFrame`); deleting an entry leaves its scan page shown. A session without a diary says so.
 */
// long-function: the handlers that tie the three columns together read as one piece
function DiaryTaskBody(props: DiaryTaskBodyProps) {
  const { sessionView, diaryPlace, createMutation } = props;
  const { place, selectedDiaryEntryId } = diaryPlace;
  const changeMutation = useSessionChangeMutation(sessionView.session.id);
  // The link “Seitenzählung…” while its sheet is open below it; `null` while it is closed.
  const [pageNumberingLink, setPageNumberingLink] = useState<HTMLElement | null>(null);
  // The magnifier stays on from one scan page to the next, until it is switched off.
  const [isMagnifierOn, setMagnifierOn] = useState(false);
  const diaryEntries = place ? getDiaryEntriesAtPlace(sessionView, place) : [];
  const extraFrame = useExtraFrame(place ?? { kind: "withoutScan" }, diaryEntries);
  if (!place) {
    return (
      <div className={styles.diaryTask}>
        <p className={styles.emptyNote}>
          <Trans comment="In the task “Tagebuch” of a session that has no diary scan and no diary entry yet">
            Dieser Einsatz hat noch keinen Scan eines Tagebuchs. Sammle die Scans im Material ein, oder leg oben einen
            Eintrag ohne Scan an.
          </Trans>
        </p>
        {createMutation.isError && <ErrorNote error={createMutation.error} />}
      </div>
    );
  }
  const drawDiaryEntryFrame = (
    scanPlace: Extract<DiaryPlace, { kind: "scanPage" }>,
    fileDiaryEntryFrameBox: DiaryEntryFrameBox,
  ) => {
    const { extraFrameDiaryEntry } = extraFrame;
    if (extraFrameDiaryEntry) {
      const { sourceId, scanPageIndex } = scanPlace.scanPage;
      changeMutation.mutate(
        (platform) =>
          platform.addDiaryEntryFrame(extraFrameDiaryEntry.id, sourceId, { ...fileDiaryEntryFrameBox, scanPageIndex }),
        {
          onSuccess: () => diaryPlace.selectDiaryEntry(extraFrameDiaryEntry.id),
        },
      );
      // One frame per “Weiteren Rahmen ziehen”: the frame after it is a new entry again.
      return extraFrame.stopExtraFrame();
    }
    createMutation.mutate(
      (platform) =>
        platform.createDiaryEntry(scanPlace.scan.id, {
          ...fileDiaryEntryFrameBox,
          scanPageIndex: scanPlace.scanPage.scanPageIndex,
        }),
      {
        onSuccess: ({ diaryEntryId }) => {
          props.onFreshDiaryEntryChange(diaryEntryId);
          diaryPlace.selectDiaryEntry(diaryEntryId);
        },
      },
    );
  };
  const continueDiaryEntry = (diaryEntry: DiaryEntryView) => {
    const { continuation } = diaryEntry;
    const lastFrame = diaryEntry.frames.at(-1);
    const lastScanPage = lastFrame && findScanPageOfDiaryEntryFrame(sessionView, lastFrame);
    const nextScanPage =
      continuation &&
      findScanPageOfDiaryEntryFrame(sessionView, {
        sourceId: continuation.nextSourceId,
        scanPageIndex: continuation.nextScanPageIndex,
      });
    if (!lastFrame || !lastScanPage || !nextScanPage) return;
    const fileDiaryEntryFrameBox = getContinuationDiaryEntryFrameBox(lastFrame, lastScanPage, nextScanPage);
    changeMutation.mutate(
      (platform) =>
        platform.addDiaryEntryFrame(diaryEntry.id, nextScanPage.sourceId, {
          ...fileDiaryEntryFrameBox,
          scanPageIndex: nextScanPage.scanPageIndex,
        }),
      // The next scan page is shown with the entry still selected: its new frame carries the handles to adjust it.
      { onSuccess: () => diaryPlace.showScanPage(nextScanPage, diaryEntry.id) },
    );
  };
  const failedMutation = [changeMutation, createMutation].find((mutation) => mutation.isError);
  return (
    <div className={styles.diaryTask}>
      <ScanPageList
        timedDiaryEntryIds={
          new Set(sessionView.diaryEntries.filter(({ kind }) => kind === "timed").map((diaryEntry) => diaryEntry.id))
        }
        scanGroups={getScanGroups(sessionView)}
        diaryEntryWithoutScanCount={getDiaryEntriesWithoutScan(sessionView).length}
        place={place}
        onShowScanPage={(scanPage) => diaryPlace.showScanPage(scanPage)}
        onShowDiaryEntriesWithoutScan={() => {
          const firstDiaryEntryWithoutScan = getDiaryEntriesWithoutScan(sessionView)[0];
          if (firstDiaryEntryWithoutScan) diaryPlace.showDiaryEntryWithoutScan(firstDiaryEntryWithoutScan.id);
        }}
      />
      {place.kind === "scanPage" ? (
        <ScanPageWorkspace
          // Zoom and the half of a double page shown belong to one scan page: each starts with the whole page.
          key={`${place.scan.id}#${place.scanPage.scanPageIndex}`}
          place={place}
          diaryEntries={diaryEntries}
          selectedDiaryEntryId={selectedDiaryEntryId}
          onSelectDiaryEntry={diaryPlace.selectDiaryEntry}
          onShowNeighbour={getNeighbourHandlers(sessionView, place, diaryPlace.showScanPage)}
          onDrawDiaryEntryFrame={(fileDiaryEntryFrameBox) => drawDiaryEntryFrame(place, fileDiaryEntryFrameBox)}
          extraFrameDiaryEntry={extraFrame.extraFrameDiaryEntry}
          onStopExtraFrame={extraFrame.stopExtraFrame}
          onChange={(change) => changeMutation.mutateAsync(change).catch(() => undefined)}
          onOpenPageNumbering={setPageNumberingLink}
          isMagnifierOn={isMagnifierOn}
          onToggleMagnifier={() => setMagnifierOn(!isMagnifierOn)}
        />
      ) : (
        <p className={styles.note}>
          <Trans comment="In the place of the scan in the task “Tagebuch” while the diary entries without a scan are shown">
            Diese Einträge haben keinen Rahmen auf einem Scan. Trag rechts ein, wann sie notiert wurden; den Text tippst
            du später in der Transkription.
          </Trans>
        </p>
      )}
      {pageNumberingLink && place.kind === "scanPage" && (
        <PageNumberingSheet
          key={place.scan.id}
          scan={place.scan}
          scanPages={getScanPagesOfScan(sessionView, place.scan.id)}
          link={pageNumberingLink}
          hasFollowingScans={hasFollowingScansOfDevice(sessionView, place.scan)}
          onChange={(change) => changeMutation.mutate(change)}
          onClose={() => setPageNumberingLink(null)}
        />
      )}
      <ScanPageDiaryEntryList
        sessionView={sessionView}
        place={place}
        diaryEntries={diaryEntries}
        selectedDiaryEntryId={selectedDiaryEntryId}
        freshDiaryEntryId={props.freshDiaryEntryId}
        onFreshDiaryEntryFocused={() => props.onFreshDiaryEntryChange(null)}
        onSelectDiaryEntry={diaryPlace.selectDiaryEntry}
        onContinueDiaryEntry={continueDiaryEntry}
        extraFrameDiaryEntryId={extraFrame.extraFrameDiaryEntry?.id ?? null}
        onDrawExtraFrame={(diaryEntry) =>
          extraFrame.extraFrameDiaryEntry?.id === diaryEntry.id
            ? extraFrame.stopExtraFrame()
            : extraFrame.startExtraFrame(diaryEntry)
        }
        onDeleteDiaryEntry={(diaryEntry) =>
          changeMutation.mutate((platform) => platform.deleteDiaryEntry(diaryEntry.id), {
            onSuccess: () => diaryPlace.selectDiaryEntry(null),
          })
        }
        onMarkScanPageEmpty={(hasNoDiaryEntry) => {
          if (place.kind !== "scanPage") return;
          const { sourceId, scanPageIndex } = place.scanPage;
          changeMutation.mutate((platform) =>
            platform.setScanPageHasNoDiaryEntry(sourceId, scanPageIndex, hasNoDiaryEntry),
          );
        }}
        errorNote={failedMutation && <ErrorNote error={failedMutation.error} />}
      />
    </div>
  );
}

/** What ‹ and › above a scan page do: show the scan page before or after it, where there is one. */
function getNeighbourHandlers(
  sessionView: SessionView,
  place: Extract<DiaryPlace, { kind: "scanPage" }>,
  showScanPage: ReturnType<typeof useDiaryPlace>["showScanPage"],
): ScanPageWorkspaceProps["onShowNeighbour"] {
  const previousScanPage = findNeighbourScanPage(sessionView, place.scanPage, "previous");
  const nextScanPage = findNeighbourScanPage(sessionView, place.scanPage, "next");
  return {
    previous: previousScanPage ? () => showScanPage(previousScanPage) : undefined,
    next: nextScanPage ? () => showScanPage(nextScanPage) : undefined,
  };
}
