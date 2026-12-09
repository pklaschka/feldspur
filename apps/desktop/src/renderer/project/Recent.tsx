/**
 * “Zuletzt geöffnet” on the start page: the recently opened projects, newest first. One click opens a project; an entry
 * can be taken off the list (the file stays). A project whose file is gone stays listed and says so, so nobody wonders
 * where it went. The list itself is kept by the main process (`apps/desktop/src/main/recent.ts`).
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useRef } from "react";
import type { RecentProject } from "../../shared/api.ts";
import { errorLine } from "../errors/index.ts";
import { formatDate, intlLocale } from "../i18n/index.ts";
import { recentProjectsQuery, usePlatform } from "../platform/index.ts";
import { announce, Icon, IconButton, Sheet, showToast } from "../ui/index.ts";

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
export function timeOrDayOf(iso: string, locale: string, zone = Temporal.Now.timeZoneId()) {
  try {
    const at = Temporal.Instant.from(iso).toZonedDateTimeISO(zone);
    if (!at.toPlainDate().equals(Temporal.Now.plainDateISO(zone))) {
      return { today: false, text: formatDate(at.toPlainDate().toString(), locale) };
    }
    const time = at.toPlainTime().toLocaleString(intlLocale(locale), { hour: "2-digit", minute: "2-digit" });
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
 */
export function Recent(props: { onOpen: (path: string) => void }) {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: recent } = useSuspenseQuery(recentProjectsQuery(platform));
  const list = useRef<HTMLUListElement>(null);
  const forget = useMutation({
    mutationFn: (entry: RecentProject) => platform.forgetRecent(entry.path),
    onSuccess: (rest, entry) => {
      client.setQueryData(recentProjectsQuery(platform).queryKey, rest);
      const { name } = entry;
      announce(
        t({
          comment: "Announced after a project was taken off the recent list; {name}: name of the project",
          message: `„${name}“ steht nicht mehr in der Liste. Die Datei bleibt.`,
        }),
      );
    },
    // The row stays; without a message the click would seem to have done nothing.
    onError: (error) => showToast({ text: errorLine(error, i18n) }),
  });
  const onForget = (entry: RecentProject, index: number) => {
    // The row's button goes with the row; focus moves to a neighbour first, so it does not fall back to the page.
    const rows = [...(list.current?.querySelectorAll<HTMLElement>(ROW_SELECTOR) ?? [])];
    (rows[index + 1] ?? rows[index - 1] ?? list.current)?.focus();
    forget.mutate(entry);
  };
  const heading = t({ comment: "Heading above the list of recently opened projects", message: "Zuletzt geöffnet" });
  if (recent.length === 0) {
    return (
      <Sheet heading={t`Noch kein Projekt geöffnet.`}>
        <p className="max-w-[60ch] text-ink-2">
          {t`Ein Projekt ist eine Datei, die alle Einsätze einer Forschung zusammenhält. Ein Einsatz ist ein Aufenthalt im Feld mit allem, was dabei entstanden ist. Deine Aufnahmen bleiben, wo sie liegen.`}
        </p>
      </Sheet>
    );
  }
  return (
    <Sheet heading={heading} className="px-3 pb-2">
      <ul ref={list} tabIndex={-1} aria-label={heading} className="outline-none">
        {recent.map((entry, index) => (
          <Row
            key={entry.path}
            entry={entry}
            onOpen={() => props.onOpen(entry.path)}
            onForget={() => onForget(entry, index)}
          />
        ))}
      </ul>
    </Sheet>
  );
}

/** One project: name, folder and when it was last opened; at the end the button that takes it off the list. */
function Row(props: { entry: RecentProject; onOpen: () => void; onForget: () => void }) {
  const { i18n, t } = useLingui();
  const { name, folder, missing, openedAt } = props.entry;
  const opened = timeOrDayOf(openedAt, i18n.locale);
  const time = opened?.text ?? "";
  const when = missing
    ? t({ comment: "Recent projects: this project's file is no longer where it was", message: "Datei nicht gefunden" })
    : opened?.today
      ? t({ comment: "Recent projects: opened today at {time} (time of day, hh:mm)", message: `heute, ${time}` })
      : time;
  const body = (
    <>
      <Icon name="file" className="flex-none text-muted" />
      <span className="min-w-0 flex-1">
        <span className={`block truncate ${missing ? "text-muted" : "font-semibold"}`}>{name}</span>
        {/* Cut on the left: projects of the same name differ at the end of their folder's path. */}
        <span dir="rtl" className="block truncate text-left text-[13px] text-muted">
          <bdi dir="ltr">{folder}</bdi>
        </span>
      </span>
      <span className="flex-none text-[13px] text-muted tabular-nums">{when}</span>
    </>
  );
  const row = "flex min-w-0 flex-1 items-center gap-3 rounded-lg px-2 py-2 text-left";
  return (
    <li className="flex items-center gap-1 border-t border-line first:border-t-0">
      {missing ? (
        <div data-row tabIndex={-1} className={row}>
          {body}
        </div>
      ) : (
        <button type="button" data-row className={`${row} hover:bg-sunken`} onClick={props.onOpen}>
          {body}
        </button>
      )}
      <IconButton
        icon="close"
        size="sm"
        label={t({
          comment: "Button at a recent project; {name}: name of the project. Only the list entry goes, not the file",
          message: `„${name}“ aus der Liste nehmen`,
        })}
        onClick={props.onForget}
      />
    </li>
  );
}
