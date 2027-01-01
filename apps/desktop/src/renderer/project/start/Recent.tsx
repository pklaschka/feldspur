/**
 * “Zuletzt geöffnet” on the start page: the recently opened projects, newest first. One click opens a project; an entry
 * can be taken off the list (the file stays). A project whose file is gone stays listed and says so, so nobody wonders
 * where it went. The list itself is kept by the main process (`apps/desktop/src/main/project/recent.ts`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef } from "react";
import type { RecentProject } from "../../../shared/api/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { formatDate, toIntlLocale } from "../../i18n/index.ts";
import { getRecentProjectsQuery, usePlatform } from "../../platform/index.ts";
import { getShowInFolderLabel } from "../../commands/index.ts";
import { announce, Icon, IconButton, Sheet } from "../../ui/index.ts";
import { type FindRoomPlaceLabel, LastPlaceSentence } from "./LastPlaceSentence.tsx";
import styles from "./Recent.module.css";

/** Each row's main element (button, or the row itself when the file is gone); focus moves between them. */
const PROJECT_ROW_SELECTOR = "[data-project-row]";

/**
 * “Zuletzt geöffnet” on the start page: the recently opened projects, newest first, each with its name, folder and
 * when it was last opened. A click opens a project; an entry can be shown in the file manager or taken off the list (the
 * file stays). A project
 * whose file is gone stays listed and says so. While no project has been opened yet, the sheet explains instead what
 * a project and a session are.
 *
 * @param props.onOpen Opens the project at this path.
 * @param props.findRoomPlaceLabel The name of a session's room as a place, for where work stopped (“zuletzt: …”).
 */
export function Recent(props: { onOpen: (path: string) => void; findRoomPlaceLabel: FindRoomPlaceLabel }) {
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { data: recentProjects } = useSuspenseQuery(getRecentProjectsQuery(platform));
  const recentListRef = useRef<HTMLUListElement>(null);
  const forgetRecentProjectMutation = useMutation({
    mutationFn: (recentProject: RecentProject) => platform.forgetRecent(recentProject.path),
    onSuccess: (remainingProjects, recentProject) => {
      queryClient.setQueryData(getRecentProjectsQuery(platform).queryKey, remainingProjects);
      const projectName = recentProject.name;
      announce(
        t({
          comment: "Announced after a project was taken off the recent list; {projectName}: name of the project",
          message: `„${projectName}“ steht nicht mehr in der Liste. Die Datei bleibt.`,
        }),
      );
    },
    // The row stays; without a message the click would seem to have done nothing.
    onError: showErrorToast,
  });
  const forgetProject = (recentProject: RecentProject, projectIndex: number) => {
    // The row's button goes with the row; focus moves to a neighbour first, so it does not fall back to the page.
    const projectRows = [...(recentListRef.current?.querySelectorAll<HTMLElement>(PROJECT_ROW_SELECTOR) ?? [])];
    (projectRows[projectIndex + 1] ?? projectRows[projectIndex - 1] ?? recentListRef.current)?.focus();
    forgetRecentProjectMutation.mutate(recentProject);
  };
  const listHeading = t({
    comment: "Heading above the list of recently opened projects",
    message: "Zuletzt geöffnet",
  });
  if (recentProjects.length === 0) {
    return (
      <Sheet heading={t`Noch kein Projekt geöffnet.`}>
        <p className={styles.explanation}>
          {t`Ein Projekt ist eine Datei, die alle Einsätze einer Forschung zusammenhält. Ein Einsatz ist ein Aufenthalt im Feld mit allem, was dabei entstanden ist. Deine Aufnahmen bleiben, wo sie liegen.`}
        </p>
      </Sheet>
    );
  }
  return (
    <Sheet heading={listHeading} className={styles.recent}>
      <ul ref={recentListRef} tabIndex={-1} aria-label={listHeading} className={styles.projectList}>
        {recentProjects.map((recentProject, projectIndex) => (
          <RecentProjectRow
            key={recentProject.path}
            recentProject={recentProject}
            onOpen={() => props.onOpen(recentProject.path)}
            findRoomPlaceLabel={props.findRoomPlaceLabel}
            onForget={() => forgetProject(recentProject, projectIndex)}
          />
        ))}
      </ul>
    </Sheet>
  );
}

/**
 * A point in time as short display text: the time of day if it is today, otherwise the calendar day. The list of recent
 * projects uses it to show when each was last opened.
 *
 * @param instantString Point in time as ISO text with offset, as the main process stores it.
 * @param locale UI language (`i18n.locale`).
 * @param timeZone Time zone that decides what “today” is; the computer's own unless a test sets one.
 * @returns `isToday` with the time of day (“14:02”) if that was today, otherwise the calendar day; `null` if
 *   `instantString` cannot be read.
 */
export function formatTimeOrDate(instantString: string, locale: string, timeZone = Temporal.Now.timeZoneId()) {
  try {
    const zonedDateTime = Temporal.Instant.from(instantString).toZonedDateTimeISO(timeZone);
    if (!zonedDateTime.toPlainDate().equals(Temporal.Now.plainDateISO(timeZone))) {
      return { isToday: false, text: formatDate(zonedDateTime.toPlainDate().toString(), locale) };
    }
    const plainTimeText = zonedDateTime
      .toPlainTime()
      .toLocaleString(toIntlLocale(locale), { hour: "2-digit", minute: "2-digit" });
    return { isToday: true, text: plainTimeText };
  } catch {
    return null;
  }
}

/**
 * One project: name, folder, where work stopped and when it was last opened; at the end the buttons that show its file
 * in the file manager (not for a project whose file is gone) and take it off the list.
 */
function RecentProjectRow(props: {
  recentProject: RecentProject;
  onOpen: () => void;
  onForget: () => void;
  findRoomPlaceLabel: FindRoomPlaceLabel;
}) {
  const { t } = useLingui();
  const { name: projectName, folder, missing, openedAt, lastPlace } = props.recentProject;
  const rowContent = (
    <>
      <Icon name="file" />
      <span className={styles.projectLabels}>
        <strong className={styles.projectName} data-missing={missing || undefined}>
          {projectName}
        </strong>
        {/* Cut on the left: projects of the same name differ at the end of their folder's path. */}
        <code dir="rtl" className={styles.projectFolder}>
          <bdi dir="ltr">{folder}</bdi>
        </code>
        {lastPlace && (
          <small className={styles.lastPlace}>
            <LastPlaceSentence lastPlace={lastPlace} findRoomPlaceLabel={props.findRoomPlaceLabel} />
          </small>
        )}
      </span>
      <small className={styles.openedWhen}>
        <OpenedWhen openedAt={openedAt} isMissing={missing} />
      </small>
    </>
  );
  return (
    <li className={styles.projectEntry}>
      {missing ? (
        <div data-project-row tabIndex={-1} className={styles.projectRow}>
          {rowContent}
        </div>
      ) : (
        <button type="button" data-project-row className={styles.projectRow} onClick={props.onOpen}>
          {rowContent}
        </button>
      )}
      {!missing && <ShowProjectInFolderButton recentProject={props.recentProject} />}
      <IconButton
        icon="close"
        size="sm"
        label={t({
          comment:
            "Button at a recent project; {projectName}: name of the project. Only the list entry goes, not the file",
          message: `„${projectName}“ aus der Liste nehmen`,
        })}
        onClick={props.onForget}
      />
    </li>
  );
}

/**
 * The button of a row that shows the project's file in the file manager. If the file is gone, a message says so, and the
 * list is read again, so the row says it too.
 */
function ShowProjectInFolderButton({ recentProject }: { recentProject: RecentProject }) {
  const { i18n } = useLingui();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const showInFolderMutation = useMutation({
    mutationFn: () => platform.showInFolder(recentProject.path),
    onError: (error) => {
      showErrorToast(error);
      void queryClient.invalidateQueries({ queryKey: getRecentProjectsQuery(platform).queryKey });
    },
  });
  return (
    <IconButton
      icon="folder"
      size="sm"
      label={i18n._(getShowInFolderLabel())}
      detail={recentProject.name}
      onClick={() => showInFolderMutation.mutate()}
    />
  );
}

/**
 * When a recent project was last opened: the time of day if that was today (“heute, 14:02 Uhr”), otherwise the day;
 * that its file is gone instead, when it is.
 */
function OpenedWhen(props: { openedAt: string; isMissing: boolean }) {
  const { i18n } = useLingui();
  if (props.isMissing)
    return <Trans comment="Recent projects: this project's file is no longer where it was">Datei nicht gefunden</Trans>;
  const openedTimeOrDate = formatTimeOrDate(props.openedAt, i18n.locale);
  if (!openedTimeOrDate) return null;
  const openedText = openedTimeOrDate.text;
  return openedTimeOrDate.isToday ? (
    <Trans comment="Recent projects: opened today at {openedText} (time of day, hh:mm)">
      heute, <time dateTime={props.openedAt}>{openedText}</time> Uhr
    </Trans>
  ) : (
    <time dateTime={props.openedAt}>{openedText}</time>
  );
}
