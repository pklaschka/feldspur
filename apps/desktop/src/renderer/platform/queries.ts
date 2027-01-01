/**
 * Project state from the main process in the TanStack Query cache. For the UI, the main process is the server: it holds
 * the truth (project file) and sends a finished new view after every change.
 *
 * That is why nothing here goes stale on its own (`staleTime: Infinity`) and nothing is refetched in the background. A
 * change inserts its reply directly (`setProject`); Query keeps unchanged parts of the old view (structural sharing),
 * so only what really changed re-renders.
 */
import type { MontageMode } from "@feldspur/core/montage";
import { toMilliseconds } from "@feldspur/core/time";
import { infiniteQueryOptions, MutationCache, notifyManager, QueryClient, queryOptions } from "@tanstack/react-query";
import type { ProjectInfo, ProjectOriginals, ResearcherView, SessionView } from "../../shared/api/index.ts";
import type { Platform } from "./platform.ts";

const HISTORY_KEY = ["history"] as const;

const PROJECT_KEY = ["project"] as const;
/** First part of the key of everything that belongs to one session. */
export const SESSION_KEY = "session";

/** Key of the project's figures; what is asked again with them (undo, redo) is nested under it. */
export const OVERVIEW_KEY = ["overview"] as const;

const RESEARCHERS_KEY = [...OVERVIEW_KEY, "researchers"] as const;

const ORIGINALS_KEY = [...OVERVIEW_KEY, "originals"] as const;

/** This many steps of the change log per call; the next page starts before the oldest step already there. */
const LOG_PAGE = 50;

/**
 * Third part of the keys of what compares a session's last export with the session and the project's defaults
 * (`export.ts`).
 */
const EXPORT_COMPARISON = "exportComparison";

/** How long the peaks of a part that is no longer shown are kept, for coming back to it without decoding again. */
const UNUSED_PEAKS_KEPT_DURATION_MS = toMilliseconds({ minutes: 5 });

/** One cache per window (and per test). */
export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    // Every change goes through a mutation, and every change may be a new undo step: afterwards the history is
    // requested again. It is the one thing that is refetched, because no reply carries it.
    mutationCache: new MutationCache({
      onSuccess: () => void client.invalidateQueries({ queryKey: HISTORY_KEY }),
    }),
    defaultOptions: {
      queries: { staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnWindowFocus: false },
    },
  });
  return client;
}

/** The open project with the list of its sessions; `null` while none is open. */
export function getProjectQuery(platform: Platform) {
  return queryOptions({ queryKey: PROJECT_KEY, queryFn: () => platform.getCurrentProject() });
}

/**
 * Inserts the project returned by a changing call (open, create, change session). If it is another project file than
 * before, everything else in the cache belonged to the old one and goes.
 */
export function setProject(client: QueryClient, project: ProjectInfo | null): void {
  const before = client.getQueryData<ProjectInfo | null>(PROJECT_KEY);
  if (before && before.path !== project?.path) {
    client.removeQueries({ predicate: (query) => query.queryKey[0] !== PROJECT_KEY[0] });
  }
  client.setQueryData(PROJECT_KEY, project);
  // The overview counts what the sessions contain; a changed project is counted again.
  void client.invalidateQueries({ queryKey: OVERVIEW_KEY });
  // Names, dataset details and defaults belong to what is exported, and undo may have changed any of them.
  void invalidateExportComparisons(client);
}

/**
 * Key figures of all sessions for the project overview. The main process counts them on request; nothing pushes them,
 * so whoever shows them asks again each time (`staleTime: 0`) and meanwhile shows the last count.
 */
export function getProjectOverviewQuery(platform: Platform) {
  return queryOptions({ queryKey: OVERVIEW_KEY, queryFn: () => platform.getProjectOverview(), staleTime: 0 });
}

/**
 * The researchers of the project with the devices they carried. Its key is nested under that of the overview, so undo
 * and redo, which count the project again, also ask for them again.
 */
export function getResearchersQuery(platform: Platform) {
  return queryOptions({ queryKey: RESEARCHERS_KEY, queryFn: () => platform.getResearchers(), staleTime: 0 });
}

/**
 * Inserts the researchers returned by a changing call. The sessions' views name who carried a device and the overview
 * names the dataset's creators, so both are asked for again.
 */
export function setResearchers(client: QueryClient, researchers: ResearcherView[]): void {
  client.setQueryData(RESEARCHERS_KEY, researchers);
  // Only the views: notes such as how collecting ended are under the same key and only live in the cache.
  invalidateOtherSessionViews(client, null);
  // The overview offers the researchers at the devices as creators of the dataset.
  void client.invalidateQueries({ queryKey: OVERVIEW_KEY, exact: true });
}

/**
 * Marks the cached views of every session but one as out of date; they are fetched again when next shown. For steps
 * that reach beyond the open session: files moved into another one, and undo or redo, which span the project.
 *
 * @param exceptSessionId The session whose view the step's reply already brought; `null` if none.
 */
export function invalidateOtherSessionViews(client: QueryClient, exceptSessionId: string | null): void {
  void client.invalidateQueries({
    predicate: ({ queryKey }) =>
      queryKey[0] === SESSION_KEY && queryKey[2] === "view" && queryKey[1] !== exceptSessionId,
  });
}

/**
 * The state of the originals of the whole project (page “Originaldateien”). Its key is nested under that of the
 * overview, so undo and redo, which recount the project, also ask for it again; nothing else invalidates it except a
 * change to the originals.
 */
export function getProjectOriginalsQuery(platform: Platform) {
  return queryOptions({ queryKey: ORIGINALS_KEY, queryFn: () => platform.getProjectOriginals(), staleTime: 0 });
}

/**
 * Inserts the originals of the project returned by a call. A relinked or newly taken original changes what the
 * sessions show in their room “Material”, so their views are asked for again.
 */
export function setProjectOriginals(client: QueryClient, originals: ProjectOriginals): void {
  client.setQueryData(ORIGINALS_KEY, originals);
  invalidateOtherSessionViews(client, null);
}

/** After a change to one session's originals elsewhere (its room), the page asks for the whole project again. */
export function invalidateProjectOriginals(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: ORIGINALS_KEY });
}

/**
 * Backups of the open project, newest first. Feldspur writes them by itself, so they are fetched again every time they
 * are shown.
 */
export function getBackupsQuery(platform: Platform) {
  return queryOptions({ queryKey: ["backups"], queryFn: () => platform.getBackups(), staleTime: 0 });
}

/**
 * The project's change log, newest steps first, page by page. Its key is nested under that of the history, so it is
 * fetched again after every change, like the history.
 *
 * @param filter Only the steps of one session, only those that contain a text; each filter has its own pages.
 */
export function getChangeLogQuery(platform: Platform, filter: { sessionId?: string; query?: string } = {}) {
  return infiniteQueryOptions({
    queryKey: [...HISTORY_KEY, "log", filter],
    queryFn: ({ pageParam }) => platform.changeLog({ limit: LOG_PAGE, before: pageParam, ...filter }),
    initialPageParam: undefined as number | undefined,
    getNextPageParam: (last) => (last.length === LOG_PAGE ? last.at(-1)?.stepNumber : undefined),
    staleTime: 0,
  });
}

/** Recently opened projects, newest first; for the start page and the project menu in the bar. */
export function getRecentProjectsQuery(platform: Platform) {
  return queryOptions({ queryKey: ["recent"], queryFn: () => platform.getRecentProjects() });
}

/** Version and release date of the running app (and the DOI of this version once looked up). */
export function getCitationQuery(platform: Platform) {
  return queryOptions({ queryKey: ["citation"], queryFn: () => platform.getCitationInfo() });
}

/**
 * The steps undo and redo would hit next, as the main process labels them (`null`: none), and a counter that rises
 * with every new step. The history belongs to the project, not to a session.
 */
export function getHistoryQuery(platform: Platform) {
  return queryOptions({ queryKey: HISTORY_KEY, queryFn: () => platform.getHistoryState() });
}

/**
 * Fetches the history again, for a step whose mutation is not answered yet (a chosen export folder, `exportRun.ts`).
 */
export function invalidateHistory(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: HISTORY_KEY });
}

/** First three parts of the key of everything that compares a session's last export with its state now. */
export function getExportComparisonKey(sessionId: string) {
  return [SESSION_KEY, sessionId, EXPORT_COMPARISON] as const;
}

/**
 * Marks as out of date how the last exports of all sessions compare with the project, for steps that reach beyond one
 * session: changed defaults, details of the project, undo and redo, a finished export.
 *
 * @returns Settles once those that are shown right now have been fetched again, even if fetching one fails.
 */
export function invalidateExportComparisons(client: QueryClient): Promise<void> {
  return client.invalidateQueries({
    predicate: ({ queryKey }) => queryKey[0] === SESSION_KEY && queryKey[2] === EXPORT_COMPARISON,
  });
}

/**
 * Inserts the view of a session returned by a changing call (undo, redo, any edit in a room). A step that places a
 * recording can move the date of a session that follows its material; then the project's list of sessions takes the
 * new date too and is sorted again, so the bar, the header and the overview show it.
 *
 * @param sessionId The session the view belongs to.
 */
export function setSessionView(client: QueryClient, sessionId: string, sessionView: SessionView): void;
/**
 * Inserts the view of a session and runs `onShown` in the same moment in which the components are told: they learn of
 * a new answer a moment later, and what stood in for it (a draft, a text on its way) must neither go before nor stay
 * behind.
 *
 * @param sessionId The session the view belongs to.
 * @returns Resolves once `onShown` has run.
 */
export function setSessionView(
  client: QueryClient,
  sessionId: string,
  sessionView: SessionView,
  onShown: () => void,
): Promise<void>;
/**
 * Both forms in one. Without `onShown` there is no promise: mutations return this call from their `onSuccess` and would
 * wait for it.
 */
export function setSessionView(
  client: QueryClient,
  sessionId: string,
  sessionView: SessionView,
  onShown?: () => void,
): void | Promise<void> {
  if (!onShown) return insertSessionView(client, sessionId, sessionView);
  return new Promise((resolve) =>
    notifyManager.batch(() => {
      insertSessionView(client, sessionId, sessionView);
      notifyManager.schedule(() => {
        onShown();
        resolve();
      });
    }),
  );
}

/**
 * Marks the cached view of a session as out of date, so it is asked for again at once where it is shown. For what
 * changes outside the app and so without a step of its own: whether the originals are at their place (a drive
 * unplugged, a folder renamed), noticed when a picture or video does not load. Only the view: the notes under the
 * same key live in the cache alone.
 */
export function invalidateSessionView(client: QueryClient, sessionId: string): void {
  void client.invalidateQueries({ queryKey: getSessionViewKey(sessionId), exact: true });
}

/**
 * Forgets everything the cache holds for a deleted session: its view, its envelopes, and the notes that live only in
 * the cache (how collecting and the check of the originals ended, why the analysis failed). The broad prefix is meant
 * here, unlike for invalidating (`invalidateOtherSessionViews`): nothing under it outlives the session, and undo
 * brings the session back with a fresh view and without notes about runs before the deletion.
 */
export function removeSessionQueries(client: QueryClient, sessionId: string): void {
  client.removeQueries({ queryKey: [SESSION_KEY, sessionId] });
}

/**
 * The envelopes of a session's analysed sound tracks, by the id of their source: how loud each recording is over its
 * length, about four values per second. Only the audio analysis writes them, and it says so (`invalidateEnvelopes`);
 * the number of analysed tracks is part of the key as well, because undo and redo can bring tracks back or take them
 * away. Without any analysed track there is nothing to ask for.
 *
 * @param analyzedCount How many sound tracks the session's view counts as analysed.
 */
export function getEnvelopesQuery(platform: Platform, sessionId: string, analyzedCount: number) {
  return queryOptions({
    queryKey: [...getEnvelopesKey(sessionId), analyzedCount],
    queryFn: () => platform.getEnvelopes(sessionId),
    enabled: analyzedCount > 0,
    staleTime: Infinity,
  });
}

/**
 * The envelope of one recording whose sound track is not analysed, read from the file. Never stale: a file's sound does
 * not change. Not asked for again on its own when it fails: a file that cannot be read stays so.
 */
export function getReadEnvelopeQuery(platform: Platform, sourceId: string) {
  return queryOptions({
    queryKey: ["readEnvelope", sourceId],
    queryFn: () => platform.readEnvelope(sourceId),
    staleTime: Infinity,
    retry: false,
  });
}

/**
 * Marks a session's envelopes as out of date, after an audio analysis: it may have analysed a track again (a newer kind
 * of analysis) without the number of analysed tracks changing.
 */
export function invalidateEnvelopes(client: QueryClient, sessionId: string): void {
  void client.invalidateQueries({ queryKey: getEnvelopesKey(sessionId) });
  // The preview's timeline draws the waveforms from the same envelopes.
  invalidateSessionPreview(client, sessionId);
}

/**
 * What the room “Vorschau” shows of a session: the viewer and the montage for playing from the originals. It holds
 * what the whole session looks like, including things that change elsewhere (names of researchers, details of the
 * dataset), so it is fetched again each time it is shown (`staleTime: 0`) with the last answer shown meanwhile.
 * `contentKey` tells whether anything changed.
 *
 * @param montageMode In real time or cut by episodes; each has its own answer.
 */
export function getSessionPreviewQuery(platform: Platform, sessionId: string, montageMode: MontageMode) {
  return queryOptions({
    queryKey: [...getSessionPreviewKey(sessionId), montageMode],
    queryFn: () => platform.getSessionPreview(sessionId, montageMode),
    staleTime: 0,
    // The other cut of the same session stays until this one is there. Never another session's preview: it would be
    // shown under this session's name, and what is seen in it would be remembered for this session.
    placeholderData: (previousSessionPreview, previousQuery) =>
      previousQuery?.queryKey[1] === sessionId ? previousSessionPreview : undefined,
  });
}

/**
 * The waveform peaks of a part of a recording, for drawing its waveform. Never stale: a file's sound does not change.
 * But dropped some minutes after they were last shown: whoever moves through a long recording asks for hundreds.
 *
 * @param fromMediaMs, toMediaMs The part, in ms from the start of the file.
 * @param bucketCount Into how many peaks the part is divided.
 */
export function getWaveformPeaksQuery(
  platform: Platform,
  sourceId: string,
  { fromMediaMs, toMediaMs, bucketCount }: { fromMediaMs: number; toMediaMs: number; bucketCount: number },
) {
  return queryOptions({
    queryKey: ["waveformPeaks", sourceId, fromMediaMs, toMediaMs, bucketCount],
    queryFn: () => platform.getWaveformPeaks(sourceId, fromMediaMs, toMediaMs, bucketCount),
    staleTime: Infinity,
    gcTime: UNUSED_PEAKS_KEPT_DURATION_MS,
  });
}

/** The whole of one session as the UI shows it: sources, transcript, diary, notes, episodes. */
export function getSessionViewQuery(platform: Platform, sessionId: string) {
  return queryOptions({ queryKey: getSessionViewKey(sessionId), queryFn: () => platform.getSession(sessionId) });
}

/** Puts the view into the cache and brings along what depends on it: comparisons, preview, the list of sessions. */
function insertSessionView(client: QueryClient, sessionId: string, sessionView: SessionView): void {
  client.setQueryData(getSessionViewKey(sessionId), sessionView);
  // Any change of the session can make its last export stale, or current again after undo.
  void client.invalidateQueries({ queryKey: getExportComparisonKey(sessionId) });
  invalidateSessionPreview(client, sessionId);
  const project = client.getQueryData<ProjectInfo | null>(PROJECT_KEY);
  const listedSession = project?.sessions.find((session) => session.id === sessionView.session.id);
  if (!project || !listedSession) return;
  const { date, isDateUnknown } = sessionView.session;
  if (listedSession.date === date && listedSession.isDateUnknown === isDateUnknown) return;
  setProject(client, {
    ...project,
    // In the order of their dates, as the main process lists them.
    sessions: project.sessions
      .map((session) => (session === listedSession ? sessionView.session : session))
      .toSorted((a, b) => a.date.localeCompare(b.date)),
  });
}

function getSessionViewKey(sessionId: string) {
  return [SESSION_KEY, sessionId, "view"] as const;
}

function getEnvelopesKey(sessionId: string) {
  return [SESSION_KEY, sessionId, "envelopes"] as const;
}

/** Marks a session's preview as out of date, with and without skipped gaps; a shown one is asked for again at once. */
function invalidateSessionPreview(client: QueryClient, sessionId: string): void {
  void client.invalidateQueries({ queryKey: getSessionPreviewKey(sessionId) });
}

function getSessionPreviewKey(sessionId: string) {
  return [SESSION_KEY, sessionId, "preview"] as const;
}
