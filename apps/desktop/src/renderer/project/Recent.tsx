/**
 * “Zuletzt geöffnet” on the start page: the recently opened projects, newest first. One click opens a project; an entry
 * can be taken off the list (the file stays). A project whose file is gone stays listed and says so, so nobody wonders
 * where it went. The list itself is kept by the main process (`apps/desktop/src/main/recent.ts`).
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef } from "react";
import type { RecentProject } from "../../shared/api.ts";
import { useErrorToast } from "../errors/index.ts";
import { formatDate, toIntlLocale } from "../i18n/index.ts";
import { getRecentProjectsQuery, usePlatform } from "../platform/index.ts";
import { announce, Icon, IconButton, Sheet } from "../ui/index.ts";
import { type FindRoomPlaceLabel, LastPlaceSentence } from "./LastPlaceSentence.tsx";
import styles from "./Recent.module.css";

/** Each row's main element (button, or the row itself when the file is gone); focus moves between them. */
const ROW_SELECTOR = "[data-row]";

/**
 * A point in time as short display text: the time of day if it lies today, otherwise the calendar day. The list of
 * recent projects shows with it when each was last opened.
 *
 * @param iso Point in time as ISO text with offset, as the main process stores it.
 * @param locale UI language (`i18n.locale`).
 * @param zone Time zone that decides what “today” is; the computer's own unless a test sets one.
 * @returns `today` with the time of day (“14:02”) if that was today, otherwise the calendar day; `null` if `iso`
 *   cannot be read.
 */
export function formatTimeOrDay(iso: string, locale: string, zone = Temporal.Now.timeZoneId()) {
  try {
    const at = Temporal.Instant.from(iso).toZonedDateTimeISO(zone);
    if (!at.toPlainDate().equals(Temporal.Now.plainDateISO(zone))) {
      return { today: false, text: formatDate(at.toPlainDate().toString(), locale) };
    }
    const time = at.toPlainTime().toLocaleString(toIntlLocale(locale), { hour: "2-digit", minute: "2-digit" });
    return { today: true, text: time };
  } catch {
    return null;
  }
}

/**
 * “Zuletzt geöffnet” on the start page: the recently opened projects, newest first, each with its name, folder and
 * when it was last opened. A click opens a project; an entry can be taken off the list (the file stays). A project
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
  const forgetMutation = useMutation({
    mutationFn: (recentProject: RecentProject) => platform.forgetRecent(recentProject.path),
    onSuccess: (remainingProjects, recentProject) => {
      queryClient.setQueryData(getRecentProjectsQuery(platform).queryKey, remainingProjects);
      const projectName = recentProject.name;
      announce(
        t({
          comment:
            "Announced after a project was taken off the recent recentListRef; {projectName}: name of the project",
          message: `„${projectName}“ steht nicht mehr in der Liste. Die Datei bleibt.`,
        }),
      );
    },
    // The row stays; without a message the click would seem to have done nothing.
    onError: showErrorToast,
  });
  const onForget = (recentProject: RecentProject, projectIndex: number) => {
    // The row's button goes with the row; focus moves to a neighbour first, so it does not fall back to the page.
    const projectRows = [...(recentListRef.current?.querySelectorAll<HTMLElement>(ROW_SELECTOR) ?? [])];
    (projectRows[projectIndex + 1] ?? projectRows[projectIndex - 1] ?? recentListRef.current)?.focus();
    forgetMutation.mutate(recentProject);
  };
  const heading = t({
    comment: "Heading above the recentListRef of recently opened projects",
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
    <Sheet heading={heading} className={styles.recent}>
      <ul ref={recentListRef} tabIndex={-1} aria-label={heading} className={styles.list}>
        {recentProjects.map((recentProject, projectIndex) => (
          <RecentProjectRow
            key={recentProject.path}
            recentProject={recentProject}
            onOpen={() => props.onOpen(recentProject.path)}
            findRoomPlaceLabel={props.findRoomPlaceLabel}
            onForget={() => onForget(recentProject, projectIndex)}
          />
        ))}
      </ul>
    </Sheet>
  );
}

/**
 * One project: name, folder, where work stopped and when it was last opened; at the end the button that takes it off
 * the list.
 */
function RecentProjectRow(props: {
  recentProject: RecentProject;
  onOpen: () => void;
  onForget: () => void;
  findRoomPlaceLabel: FindRoomPlaceLabel;
}) {
  const { t } = useLingui();
  const { name: projectName, folder, missing, openedAt, lastPlace } = props.recentProject;
  const body = (
    <>
      <Icon name="file" />
      <span className={styles.names}>
        <span className={styles.name} data-missing={missing || undefined}>
          {projectName}
        </span>
        {/* Cut on the left: projects of the same name differ at the end of their folder's path. */}
        <span dir="rtl" className={styles.folder}>
          <bdi dir="ltr">{folder}</bdi>
        </span>
        {lastPlace && (
          <span className={styles.lastPlace}>
            <LastPlaceSentence lastPlace={lastPlace} findRoomPlaceLabel={props.findRoomPlaceLabel} />
          </span>
        )}
      </span>
      <span className={styles.when}>
        <OpenedWhen openedAt={openedAt} missing={missing} />
      </span>
    </>
  );
  return (
    <li className={styles.entry}>
      {missing ? (
        <div data-row tabIndex={-1} className={styles.row}>
          {body}
        </div>
      ) : (
        <button type="button" data-row className={styles.row} onClick={props.onOpen}>
          {body}
        </button>
      )}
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
 * When a recent project was last opened: the time of day if that was today (“heute, 14:02”), otherwise the day; that
 * its file is gone instead, when it is.
 */
function OpenedWhen(props: { openedAt: string; missing: boolean }) {
  const { i18n, t } = useLingui();
  if (props.missing)
    return t({
      comment: "Recent projects: this project's file is no longer where it was",
      message: "Datei nicht gefunden",
    });
  const opened = formatTimeOrDay(props.openedAt, i18n.locale);
  const openedText = opened?.text ?? "";
  return opened?.today
    ? t({
        comment: "Recent projects: opened today at {openedText} (time of day, hh:mm)",
        message: `heute, ${openedText}`,
      })
    : openedText;
}
