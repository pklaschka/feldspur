/**
 * Above the change log (`ChangeLog.tsx`): which steps it shows. Chips for the session (“Alle Einsätze” or one session)
 * and a search field, as in the design (`projekt-protokoll`); both are kept in the address (`?session=…&query=…`), so
 * Back returns to them.
 */
import type { FieldSession } from "@feldspur/core";
import { useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { formatDate } from "../../i18n/index.ts";
import { FilterChips, Icon, TextInput } from "../../ui/index.ts";
import styles from "./ChangeLogFilter.module.css";

/** What narrows the change log, as the address carries it after the `?`. Both optional: without them, every step. */
export interface ChangeLogSearch {
  /** Id of the session whose steps are shown. */
  session?: string;
  /** Text the shown steps contain. */
  query?: string;
}

/** Value of the choice “Alle Einsätze”; every other value is the id of a session. */
const ALL_SESSIONS = "all";

/**
 * The chips that choose the session and the search field above the change log, in a `<search>`. Changing either
 * replaces the address, so the log follows and typing adds no steps to Back.
 *
 * The search follows every key, and every key asks the main process for a page (`getChangeLogSteps`, which names the
 * measured cost): a page takes about 15 ms, a search through 5,000 steps that finds nothing about 0.4 s. That carries
 * live searching to logs of some thousand steps; beyond, the search belongs into the log as an index there, not into
 * a delay here.
 *
 * @param props.search The filter as the address has it now.
 * @param props.sessions The sessions of the project, one choice each.
 */
export function ChangeLogFilter(props: { search: ChangeLogSearch; sessions: readonly FieldSession[] }) {
  const { i18n, t } = useLingui();
  const navigate = useNavigate();
  const setSearch = (searchChange: ChangeLogSearch) =>
    void navigate({
      to: "/project/log",
      search: getChangeLogSearch({ ...props.search, ...searchChange }),
      replace: true,
    });
  return (
    <search className={styles.changeLogFilter}>
      <FilterChips
        className={styles.sessionChips}
        label={t({ comment: "Change log: name of the choice of session whose steps are shown", message: "Einsatz" })}
        value={props.search.session ?? ALL_SESSIONS}
        onChange={(chosenSessionKey) =>
          setSearch({ session: chosenSessionKey === ALL_SESSIONS ? undefined : chosenSessionKey })
        }
        chips={[
          {
            value: ALL_SESSIONS,
            label: t({ comment: "Change log: choice that shows the steps of every session", message: "Alle Einsätze" }),
          },
          ...props.sessions.map((session) => ({
            value: session.id,
            label: session.isDateUnknown
              ? session.title
              : `${formatDate(session.date, i18n.locale, { isShort: true })} ${session.title}`,
          })),
        ]}
      />
      <label className={styles.queryField}>
        <Icon name="search" />
        <TextInput
          type="search"
          aria-label={t({ comment: "Change log: name of the search field", message: "Im Protokoll suchen" })}
          placeholder={t({ comment: "Change log: placeholder of the search field", message: "Im Protokoll suchen" })}
          autoComplete="off"
          spellCheck={false}
          value={props.search.query ?? ""}
          onChange={(event) => setSearch({ query: event.target.value })}
        />
      </label>
    </search>
  );
}

/** The filter of the change log in the raw values after the `?`; whatever does not fit is dropped. */
export function getChangeLogSearch(search: Record<string, unknown>): ChangeLogSearch {
  return {
    ...(typeof search.session === "string" && search.session ? { session: search.session } : undefined),
    ...(typeof search.query === "string" && search.query ? { query: search.query } : undefined),
  };
}
