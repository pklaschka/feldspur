/**
 * The search (Ctrl+K): transcript, notes, diary, sources and episodes of the open session or of all sessions. One field
 * with the hits below it; ↑ ↓ walk through them while focus stays in the field, Enter leads to the spot in the room
 * where it is worked on, Alt+Enter shows it in the preview.
 *
 * Built as a combobox with a list (ARIA: `combobox`, `listbox`, `aria-activedescendant`) in a native dialog. What
 * matches is decided in `search.ts`, the list is drawn in `SearchResults.tsx`.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueries } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useDeferredValue, useId, useState, type KeyboardEvent } from "react";
import type { ProjectInfo } from "../../shared/api.ts";
import { sessionViewQuery, usePlatform } from "../platform/index.ts";
import { Dialog, Icon, Kbd, Segmented } from "../ui/index.ts";
import { indexSession, searchSessions, spotOf, type SearchWords } from "./search.ts";
import { HitList, listHits, optionId, SearchStatus, type ListedHit } from "./SearchResults.tsx";
import { roomOf } from "./spot.ts";

/** More hits than this nobody reads through; the line below the list says how to narrow the search. */
const LIMIT = 60;

/** Where the search looks, with the label of the choice next to the field. */
const SCOPES = {
  /** Only in the session that is open; chosen first inside a session. */
  session: msg({ comment: "Search: only in the open session", message: "Dieser Einsatz" }),
  /** In all sessions of the project, the open one first; the only choice outside a session. */
  all: msg({ comment: "Search: in all sessions of the project", message: "Alle Einsätze" }),
} as const satisfies Record<string, MessageDescriptor>;

/** Where the search looks: the keys of `SCOPES`. */
type Scope = keyof typeof SCOPES;

/**
 * The search dialog (Ctrl+K): one field that searches transcript lines, notes, diary entries, sources and episodes,
 * in the open session or in all sessions, with the hits listed below it. ↑ ↓ choose a hit while focus stays in the
 * field, Enter leads to the spot in the room where it is worked on, Alt+Enter shows it in the preview. The caller
 * holds `open`; the field starts empty every time the dialog opens.
 */
export function Search(props: { project: ProjectInfo; open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  return (
    <Dialog
      bare
      size="lg"
      open={props.open}
      onClose={props.onClose}
      title={t({ comment: "Name of the search dialog", message: "Suchen" })}
    >
      {props.open && <SearchBody project={props.project} onClose={props.onClose} />}
    </Dialog>
  );
}

/**
 * The words the findable entries need, from the catalog, with the language they are in: `indexSession` keeps a
 * session's index for as long as that language stays the same.
 */
function useSearchWords(): SearchWords {
  const { t, i18n } = useLingui();
  return {
    language: i18n.locale,
    untyped: t({
      comment: "Search: in place of the text of a diary entry not typed yet",
      message: "(noch nicht abgetippt)",
    }),
    done: t({ comment: "Search: appended to a work note that is ticked off", message: "erledigt" }),
    diary: t({ comment: "Search: short name of a diary entry whose page is unknown", message: "Tagebuch" }),
    episode: (index) =>
      t({ comment: "Search: short name of an episode; {index}: its number", message: `Episode ${index}` }),
  };
}

// long-function: field, scope, list and key hints share the query, the active hit and the list's id
function SearchBody(props: { project: ProjectInfo; onClose: () => void }) {
  const { t, i18n } = useLingui();
  const platform = usePlatform();
  const navigate = useNavigate();
  const { sessionId: openId } = useParams({ strict: false });
  const listId = useId();
  const words = useSearchWords();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [scope, setScope] = useState<Scope>(openId ? "session" : "all");
  // The open session first: what is nearest to the work at hand stands at the top.
  const all = props.project.sessions;
  const sessions =
    scope === "session"
      ? all.filter((s) => s.id === openId)
      : [...all].sort((a, b) => +(b.id === openId) - +(a.id === openId));
  // One index per session, built once per view (`indexSession`). The React Compiler keeps `combine` and the search
  // below as they are while their inputs stay the same, so marking another hit with the pointer searches nothing again.
  const indexes = useQueries({
    queries: sessions.map((s) => sessionViewQuery(platform, s.id)),
    combine: (results) => results.map((result) => (result.data ? indexSession(result.data, words) : null)),
  });
  // Typing stays fluent in a long transcript: the list follows a moment later.
  const asked = useDeferredValue(query);
  const found = searchSessions(
    sessions.map((s, i) => ({ id: s.id, index: indexes[i] ?? null })),
    asked,
    LIMIT,
  );
  const listed = listHits(found.groups);

  const pick = (entry: ListedHit | undefined, inPreview: boolean) => {
    if (!entry) return;
    props.onClose();
    void navigate({
      to: "/session/$sessionId/$room",
      params: { sessionId: entry.sessionId, room: inPreview ? "preview" : roomOf(entry.hit.kind) },
      search: spotOf(entry.hit),
    });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    // While an input method composes a character, its keys are not ours.
    if (event.nativeEvent.isComposing) return;
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step) {
      event.preventDefault();
      setActive(Math.max(0, Math.min(listed.length - 1, active + step)));
    } else if (event.key === "Enter") {
      event.preventDefault();
      pick(listed[active], event.altKey);
    }
  };
  const start = (next: () => void) => {
    next();
    setActive(0);
  };

  return (
    <>
      <search className="flex flex-none items-center gap-3 border-b border-line px-4 py-2.5">
        <Icon name="search" className="flex-none text-muted" />
        <input
          data-autofocus
          role="combobox"
          aria-label={t({ comment: "Name of the search field", message: "Suchen" })}
          aria-expanded={listed.length > 0}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={listed.length ? optionId(listId, active) : undefined}
          className="h-9 min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-muted"
          placeholder={t({
            comment: "Placeholder of the search field: what can be found",
            message: "Wort, Name oder Uhrzeit",
          })}
          value={query}
          onChange={(event) => start(() => setQuery(event.target.value))}
          onKeyDown={onKeyDown}
        />
        <Segmented
          size="sm"
          label={t({ comment: "Search: name of the choice where to search", message: "Suchen in" })}
          value={scope}
          onChange={(next) => start(() => setScope(next))}
          options={(Object.keys(SCOPES) as Scope[]).map((value) => ({
            value,
            label: i18n._(SCOPES[value]),
            disabled: value === "session" && !openId,
          }))}
        />
        <Kbd>{t({ comment: "Label of the Escape key, as printed on the keyboard", message: "Esc" })}</Kbd>
      </search>
      <HitList
        id={listId}
        label={t({ comment: "Name of the list of search results", message: "Treffer" })}
        groups={found.groups}
        listed={listed}
        sessions={all}
        query={asked}
        active={active}
        onActive={setActive}
        onPick={(entry) => pick(entry, false)}
      />
      <SearchStatus query={asked} total={found.total} shown={listed.length} sessionCount={sessions.length} />
      <KeyHints withHits={listed.length > 0} />
    </>
  );
}

/** What the keys do, at the foot of the dialog; the keys for hits only while there are some. */
function KeyHints(props: { withHits: boolean }) {
  const { t } = useLingui();
  return (
    <p className="flex flex-none flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-panel-2 px-4 py-2 text-[13px] text-muted">
      {props.withHits && (
        <>
          <span>
            <Kbd>↑</Kbd> <Kbd>↓</Kbd> <Trans comment="Search, key hint after the arrow keys">wählen</Trans>
          </span>
          <span>
            <Kbd>{t({ comment: "Label of the Enter key, as printed on the keyboard", message: "Enter" })}</Kbd>{" "}
            <Trans comment="Search, key hint after “Enter”">springt an die Stelle</Trans>
          </span>
          <span>
            <Kbd>{t({ comment: "Labels of the keys Alt and Enter pressed together", message: "Alt Enter" })}</Kbd>{" "}
            <Trans comment="Search, key hint after “Alt Enter”">zeigt sie in der Vorschau</Trans>
          </span>
        </>
      )}
      <span className="ml-auto">
        <Trans comment="Search, at the foot of the dialog: how to search by time of day">
          Eine Uhrzeit wie 10:15 zeigt alles aus dieser Minute.
        </Trans>
      </span>
    </p>
  );
}
