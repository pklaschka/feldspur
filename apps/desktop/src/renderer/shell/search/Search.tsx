/**
 * The search (Ctrl+K): transcript, notes, diary, sources and episodes of the open session or of all sessions. One field
 * with the hits below it; ↑ ↓ walk through them while focus stays in the field, Enter leads to the jump target in the
 * room where it is worked on, Alt+Enter shows it in the preview, Tab changes between the open session and all.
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
import type { ProjectInfo } from "../../../shared/api/index.ts";
import { getSessionViewQuery, usePlatform } from "../../platform/index.ts";
import { announce, Dialog, hasModifierKey, Icon, Kbd, Segmented } from "../../ui/index.ts";
import {
  indexSession,
  searchSessions,
  toJumpTargetSearch,
  toPreviewSearch,
  toSearchMark,
  type SearchWords,
} from "./search.ts";
import { HitList, getListedHits, getOptionId, SearchStatus, type ListedHit } from "./SearchResults.tsx";
import { getRoomPlace, getRoomPlaceAddress } from "./jumpTarget.ts";
import styles from "./Search.module.css";

declare module "@tanstack/react-router" {
  /** What a navigation can carry besides the address, in the router's `state`. */
  interface HistoryState {
    /**
     * When a hit was opened. It makes every opening a navigation of its own: the router drops one to the address that
     * is open already, and the same hit chosen again would lead nowhere.
     */
    searchHitOpenedAtEpochMs?: number;
  }
}

/** More hits than this nobody reads through; the line below the list says how to narrow the search. */
const SHOWN_HIT_LIMIT = 60;

/** The id of the key hint about Tab, by which the field names it as its description; the app has one search dialog. */
const SEARCH_SCOPE_HINT_ID = "search-scope-hint";

/** Where the search looks, with the label of the choice next to the field. */
const SEARCH_SCOPES = {
  /** Only in the session that is open; chosen first inside a session. */
  session: msg({ comment: "Search: only in the open session", message: "Dieser Einsatz" }),
  /** In all sessions of the project, the open one first; the only choice outside a session. */
  all: msg({ comment: "Search: in all sessions of the project", message: "Alle Einsätze" }),
} as const satisfies Record<string, MessageDescriptor>;

/** Where the search looks: the keys of `SEARCH_SCOPES`. */
type SearchScope = keyof typeof SEARCH_SCOPES;

/**
 * The search dialog (Ctrl+K): one field that searches transcript lines, notes, diary entries, sources and episodes, in
 * the open session or in all sessions, with the hits listed below it. ↑ ↓ choose a hit while focus stays in the field,
 * Enter leads to the jump target in the room where it is worked on, Alt+Enter shows it in the preview. Tab in the field
 * changes between “Dieser Einsatz” and “Alle Einsätze”. The caller holds `open`; the field starts empty every time the
 * dialog opens.
 */
export function Search(props: { project: ProjectInfo; open: boolean; onClose: () => void }) {
  const { t } = useLingui();
  return (
    <Dialog
      className={styles.search}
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
 * The inside of the open search dialog: the field with the choice where to search, the hits, the line that says how
 * many there are, and the key hints. It holds the query, where to search and the active hit.
 */
function SearchBody(props: { project: ProjectInfo; onClose: () => void }) {
  const { t } = useLingui();
  const { sessionId: openSessionId } = useParams({ strict: false });
  const listId = useId();
  const canSearchOpenSession = Boolean(openSessionId);
  const [typedQuery, setTypedQuery] = useState("");
  const [activeHitIndex, setActiveHitIndex] = useState(0);
  const [searchScope, setSearchScope] = useState<SearchScope>(openSessionId ? "session" : "all");
  // Typing stays fluent in a long transcript: the list follows a moment later.
  const searchedQuery = useDeferredValue(typedQuery);
  const { searchedSessions, searchResult, listedHits } = useSearchHits(
    props.project,
    openSessionId,
    searchScope,
    searchedQuery,
  );
  const openHit = useOpenHit(props.onClose, searchedQuery);
  const handleKeyDown = (event: KeyboardEvent) =>
    handleHitKey(event, listedHits, activeHitIndex, setActiveHitIndex, openHit);
  // A new query or another scope starts the list over at its first hit.
  const startOverWith =
    <Changed,>(setChanged: (changed: Changed) => void) =>
    (changed: Changed) => {
      setChanged(changed);
      setActiveHitIndex(0);
    };
  return (
    <>
      <SearchField
        listId={listId}
        activeOptionId={listedHits.length ? getOptionId(listId, activeHitIndex) : undefined}
        typedQuery={typedQuery}
        onTypedQueryChange={startOverWith(setTypedQuery)}
        searchScope={searchScope}
        onSearchScopeChange={startOverWith(setSearchScope)}
        canSearchOpenSession={canSearchOpenSession}
        onKeyDown={handleKeyDown}
      />
      <HitList
        id={listId}
        label={t({ comment: "Name of the list of search results", message: "Treffer" })}
        hitGroups={searchResult.groups}
        listedHits={listedHits}
        sessions={props.project.sessions}
        searchedQuery={searchedQuery}
        activeHitIndex={activeHitIndex}
        onActiveHitIndexChange={setActiveHitIndex}
        onPick={(listedHit) => openHit(listedHit, false)}
      />
      <SearchStatus
        searchedQuery={searchedQuery}
        hitCount={searchResult.total}
        shownCount={listedHits.length}
        sessionCount={searchedSessions.length}
      />
      <KeyHints hasHits={listedHits.length > 0} canSearchOpenSession={canSearchOpenSession} />
    </>
  );
}

/**
 * The search field with the choice where to search and the key that closes the dialog. The field is a combobox that
 * controls the list of hits and names its active option. While a session is open, Tab in the field changes where to
 * search and says so to screen readers; the key hint at the bottom of the dialog, which tells of it, describes the
 * field.
 *
 * @param props.onKeyDown Called for every other key in the field.
 * @param props.activeOptionId The id of the active hit's option; `undefined` while there are no hits.
 * @param props.canSearchOpenSession Whether a session is open; without one only “Alle Einsätze” can be chosen.
 */
function SearchField(props: {
  listId: string;
  activeOptionId: string | undefined;
  typedQuery: string;
  onTypedQueryChange: (typedQuery: string) => void;
  searchScope: SearchScope;
  onSearchScopeChange: (searchScope: SearchScope) => void;
  canSearchOpenSession: boolean;
  onKeyDown: (event: KeyboardEvent) => void;
}) {
  const { t, i18n } = useLingui();
  const handleKeyDown = (event: KeyboardEvent) => {
    if (!props.canSearchOpenSession || !isSearchScopeKey(event)) return props.onKeyDown(event);
    event.preventDefault();
    const otherSearchScope = props.searchScope === "session" ? "all" : "session";
    props.onSearchScopeChange(otherSearchScope);
    announce(i18n._(SEARCH_SCOPES[otherSearchScope]));
  };
  return (
    <search>
      <Icon name="search" />
      <input
        data-autofocus
        role="combobox"
        aria-label={t({ comment: "Name of the search field", message: "Suchen" })}
        aria-expanded={props.activeOptionId !== undefined}
        aria-controls={props.listId}
        aria-autocomplete="list"
        aria-activedescendant={props.activeOptionId}
        aria-describedby={props.canSearchOpenSession ? SEARCH_SCOPE_HINT_ID : undefined}
        placeholder={t({
          comment: "Placeholder of the search field: what can be found",
          message: "Wort, Name oder Uhrzeit",
        })}
        value={props.typedQuery}
        onChange={(event) => props.onTypedQueryChange(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <Segmented
        size="sm"
        label={t({ comment: "Search: name of the choice where to search", message: "Suchen in" })}
        value={props.searchScope}
        onChange={props.onSearchScopeChange}
        choices={(Object.keys(SEARCH_SCOPES) as SearchScope[]).map((searchScope) => ({
          value: searchScope,
          label: i18n._(SEARCH_SCOPES[searchScope]),
          disabled: searchScope === "session" && !props.canSearchOpenSession,
        }))}
      />
      <Kbd>{t({ comment: "Label of the Escape key, as printed on the keyboard", message: "Esc" })}</Kbd>
    </search>
  );
}

/**
 * What the keys do, at the bottom of the dialog; the keys for hits only while there are some, the one for where to
 * search only while a session is open.
 */
function KeyHints(props: { hasHits: boolean; canSearchOpenSession: boolean }) {
  const { t } = useLingui();
  return (
    <ul className={styles.keys}>
      {props.hasHits && (
        <>
          <li>
            <Kbd>↑</Kbd> <Kbd>↓</Kbd> <Trans comment="Search, key hint after the arrow keys">wählen</Trans>
          </li>
          <li>
            <Kbd>{t({ comment: "Label of the Enter key, as printed on the keyboard", message: "Enter" })}</Kbd>{" "}
            <Trans comment="Search, key hint after “Enter”">springt an die Stelle</Trans>
          </li>
          <li>
            <Kbd
              keys={[
                t({ comment: "Label of the Alt key, as printed on the keyboard", message: "Alt" }),
                t({ comment: "Label of the Enter key, as printed on the keyboard", message: "Enter" }),
              ]}
            />{" "}
            <Trans comment="Search, key hint after “Alt Enter”">zeigt sie in der Vorschau</Trans>
          </li>
        </>
      )}
      {props.canSearchOpenSession && (
        <li id={SEARCH_SCOPE_HINT_ID}>
          <Kbd>{t({ comment: "Label of the Tab key, as printed on the keyboard", message: "Tab" })}</Kbd>{" "}
          <Trans comment="Search, key hint after “Tab”: changes between “Dieser Einsatz” and “Alle Einsätze”">
            wechselt, wo gesucht wird
          </Trans>
        </li>
      )}
      <li className={styles.plainTimeHint}>
        <Trans comment="Search, at the bottom of the dialog: how to search by time of day">
          Eine Uhrzeit wie 10:15 zeigt alles aus dieser Minute.
        </Trans>
      </li>
    </ul>
  );
}

/**
 * Opens a hit: closes the dialog and goes to the jump target in the room where it is worked on, or with `inPreview` to
 * its session time in the preview. Does nothing without a hit. The room “Transkription” gets the hit itself along, to
 * point it out and to mark the words found.
 *
 * @param searchedQuery The query the listed hits belong to.
 */
function useOpenHit(onClose: () => void, searchedQuery: string) {
  const navigate = useNavigate();
  return (listedHit: ListedHit | undefined, inPreview: boolean) => {
    if (!listedHit) return;
    onClose();
    const { sessionId, hit } = listedHit;
    const roomPlaceAddress = inPreview
      ? getRoomPlaceAddress(sessionId, { room: "preview" }, toPreviewSearch(hit))
      : getRoomPlaceAddress(sessionId, getRoomPlace(hit.kind), toJumpTargetSearch(hit));
    void navigate({
      ...roomPlaceAddress,
      state: {
        searchHitOpenedAtEpochMs: Date.now(),
        searchMark: inPreview ? undefined : toSearchMark(hit, searchedQuery),
      },
    });
  };
}

/**
 * The hits for a query: the sessions searched (the open one first, or only it), each indexed once per view, and the
 * hits found in them, numbered through all groups.
 *
 * @param openSessionId The session that is open, if any.
 */
function useSearchHits(
  project: ProjectInfo,
  openSessionId: string | undefined,
  searchScope: SearchScope,
  searchedQuery: string,
) {
  const platform = usePlatform();
  const searchWords = useSearchWords();
  const allSessions = project.sessions;
  // The open session first: what is nearest to the work at hand stands at the top.
  const searchedSessions =
    searchScope === "session"
      ? allSessions.filter((session) => session.id === openSessionId)
      : [...allSessions].sort((a, b) => +(b.id === openSessionId) - +(a.id === openSessionId));
  // One index per session, built once per view (`indexSession`). The React Compiler keeps `combine` and the search
  // below as they are while their inputs stay the same, so marking another hit with the pointer searches nothing again.
  const sessionSearchIndices = useQueries({
    queries: searchedSessions.map((session) => getSessionViewQuery(platform, session.id)),
    combine: (sessionViewQueries) =>
      sessionViewQueries.map((sessionViewQuery) =>
        sessionViewQuery.data ? indexSession(sessionViewQuery.data, searchWords) : null,
      ),
  });
  const searchResult = searchSessions(
    searchedSessions.map((session, sessionIndex) => ({
      id: session.id,
      index: sessionSearchIndices[sessionIndex] ?? null,
    })),
    searchedQuery,
    SHOWN_HIT_LIMIT,
  );
  return { searchedSessions, searchResult, listedHits: getListedHits(searchResult.groups) };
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
    episode: (episodeNumber) =>
      t({
        comment: "Search: short name of an episode; {episodeNumber}: its number",
        message: `Episode ${episodeNumber}`,
      }),
  };
}

/**
 * Whether a key in the search field changes where to search: Tab alone. Shift+Tab still leaves the field, and Esc the
 * dialog, so the keyboard is never held in it.
 */
function isSearchScopeKey(event: KeyboardEvent) {
  return event.key === "Tab" && !hasModifierKey(event) && !event.nativeEvent.isComposing;
}

/**
 * The keys in the search field: ↑ ↓ move the active hit, Enter opens it, Alt+Enter opens it in the preview. Focus
 * stays in the field all along.
 */
function handleHitKey(
  event: KeyboardEvent,
  listedHits: readonly ListedHit[],
  activeHitIndex: number,
  setActiveHitIndex: (activeHitIndex: number) => void,
  openHit: (listedHit: ListedHit | undefined, inPreview: boolean) => void,
) {
  // While an input method composes a character, its keys are not ours.
  if (event.nativeEvent.isComposing) return;
  const hitStep = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
  if (hitStep) {
    event.preventDefault();
    setActiveHitIndex(Math.max(0, Math.min(listedHits.length - 1, activeHitIndex + hitStep)));
  } else if (event.key === "Enter") {
    event.preventDefault();
    openHit(listedHits[activeHitIndex], event.altKey);
  }
}
