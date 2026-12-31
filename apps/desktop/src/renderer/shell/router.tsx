/**
 * The place in the app as an address (TanStack Router). Back, forward and jumping to an exact jump target go through
 * it; there is no separate place store.
 *
 * - `/`: the start, as long as no project is open; with a project it leads on to where work stopped.
 * - `/overview`: overview of the project.
 * - `/project/<part>`: a part of “Projekt und Datensatz” (dataset details, researchers, defaults for the
 *   export, backups, change log, original files).
 * - `/session/<session>/<room>`: a room of a session.
 * - `/session/<session>/timeline/<task>`: the room “Zeitachse” with one of its tasks (`clocks`, `diary`, `decisions`)
 *   in the task panel; the room has a route of its own, since its tasks are parts of its address.
 *
 * Everything but the start sits in the frame (`Frame.tsx`) with the bar on the left.
 *
 * This file only says which address leads to which page and what is fetched beforehand. What a page shows is in
 * `pages/`, one file per address; what belongs to the project itself is in the module `project`.
 *
 * Electron loads the UI as a file (`loadFile`), which is why the address sits after the `#` (hash history). Tests pass
 * an in-memory history (`createMemoryHistory`).
 */
import { toMilliseconds } from "@feldspur/core/time";
import {
  createHashHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  type RouterHistory,
} from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import {
  Backups,
  ChangeLog,
  DatasetPart,
  getChangeLogSearch,
  Originals,
  ProjectExportDefaultsPart,
  Researchers,
} from "../project/index.ts";
import {
  DecisionsTask,
  DeviceClockTask,
  DiaryTask,
  getLastOpenTimelineTaskId,
  parseDecisionsTaskSearch,
  parseDiaryTaskSearch,
  TIMELINE_TASK_PATHS,
} from "../rooms/timeline/index.ts";
import { getProjectQuery, getRecentProjectsQuery, getSessionViewQuery, type Platform } from "../platform/index.ts";
import { FramePage } from "./pages/FramePage.tsx";
import { OverviewPage } from "./pages/OverviewPage.tsx";
import { ProjectPage, ProjectPartNotFound } from "./pages/ProjectPage.tsx";
import { Failed, NotFoundPage, PendingPage, Root } from "./pages/Root.tsx";
import { RoomFailed, RoomPage } from "./pages/RoomPage.tsx";
import { SessionPage } from "./pages/SessionPage.tsx";
import { StartPage } from "./pages/StartPage.tsx";
import { Pending } from "./Pending.tsx";
import { FIRST_ROOM, findRoom } from "./rooms.ts";
import { parseJumpTargetSearch } from "./jumpTarget.ts";

/** What the routes' loaders need from outside: the cache and the interface to the main process. */
interface RouterContext {
  queryClient: QueryClient;
  platform: Platform;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}

/** A project answers within a few milliseconds; only a wait longer than this shows “Lädt …”. */
const PENDING_DELAY_DURATION_MS = toMilliseconds({ milliseconds: 200 });

/**
 * For the two routes right below the root: the project is fetched before the route is drawn, not by the first
 * component that asks for it. A component that waits shows its placeholder at once, and React then holds it for a
 * moment even if the answer is already there; this way a start that takes a few milliseconds shows no “Lädt …” at all.
 */
const WITH_PROJECT = {
  loader: ({ context }: { context: RouterContext }) =>
    context.queryClient.ensureQueryData(getProjectQuery(context.platform)),
  pendingMs: PENDING_DELAY_DURATION_MS,
  pendingComponent: PendingPage,
};

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: Root,
  errorComponent: Failed,
  notFoundComponent: NotFoundPage,
});

const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  ...WITH_PROJECT,
  // The start page lists the recent projects; fetched here for the same reason as the project.
  loader: async ({ context }) => {
    const [project] = await Promise.all([
      context.queryClient.ensureQueryData(getProjectQuery(context.platform)),
      context.queryClient.ensureQueryData(getRecentProjectsQuery(context.platform)),
    ]);
    return project;
  },
  component: StartPage,
});

const frameRoute = createRoute({ getParentRoute: () => rootRoute, id: "frame", ...WITH_PROJECT, component: FramePage });

const overviewRoute = createRoute({ getParentRoute: () => frameRoute, path: "/overview", component: OverviewPage });

const projectRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: "/project",
  component: ProjectPage,
  notFoundComponent: ProjectPartNotFound,
});

// “Projekt und Datensatz” without a part in the address opens the dataset details.
const projectIndexRoute = createRoute({
  getParentRoute: () => projectRoute,
  path: "/",
  beforeLoad: () => {
    throw redirect({ to: "/project/dataset" });
  },
});

// The parts of “Projekt und Datensatz”, in the order of `PROJECT_PART_LABEL` in `project/ProjectSettings.tsx`.
const datasetRoute = createRoute({ getParentRoute: () => projectRoute, path: "dataset", component: DatasetPart });
const researchersRoute = createRoute({
  getParentRoute: () => projectRoute,
  path: "researchers",
  component: Researchers,
});
const exportRoute = createRoute({
  getParentRoute: () => projectRoute,
  path: "export",
  component: ProjectExportDefaultsPart,
});
const backupsRoute = createRoute({ getParentRoute: () => projectRoute, path: "backups", component: Backups });
const logRoute = createRoute({
  getParentRoute: () => projectRoute,
  path: "log",
  // Which steps the log shows: one session, a search.
  validateSearch: getChangeLogSearch,
  component: ChangeLog,
});
const originalsRoute = createRoute({ getParentRoute: () => projectRoute, path: "originals", component: Originals });

const sessionRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: "/session/$sessionId",
  component: SessionPage,
});

// A session without a room in the address opens the first room.
const sessionIndexRoute = createRoute({
  getParentRoute: () => sessionRoute,
  path: "/",
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/session/$sessionId/$room", params: { ...params, room: FIRST_ROOM } });
  },
});

const roomRoute = createRoute({
  getParentRoute: () => sessionRoute,
  path: "$room",
  // A jump target inside the room, as “Zeigen” and the search name it.
  validateSearch: parseJumpTargetSearch,
  // Every room shows the session's view; fetched here so the room draws at once (no placeholder flashes). An address
  // without a room behind it asks for nothing: it only says that the place does not exist.
  loader: ({ context, params }) =>
    findRoom(params.room) &&
    context.queryClient.ensureQueryData(getSessionViewQuery(context.platform, params.sessionId)),
  component: RoomPage,
  errorComponent: RoomFailed,
});

// The room “Zeitachse” with its tasks as child routes; a static path goes before `$room`, so this route takes the room.
const timelineRoute = createRoute({
  getParentRoute: () => sessionRoute,
  path: "timeline",
  // A jump target inside the room, as for every room.
  validateSearch: parseJumpTargetSearch,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(getSessionViewQuery(context.platform, params.sessionId)),
  component: RoomPage,
  errorComponent: RoomFailed,
});

// The room without a task in the address (its tab in the head) shows the task open last, at first “Uhren”, keeping the
// jump target.
const timelineIndexRoute = createRoute({
  getParentRoute: () => timelineRoute,
  path: "/",
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: TIMELINE_TASK_PATHS[getLastOpenTimelineTaskId()], params, search });
  },
});

// The tasks of the room, in the order of `TIMELINE_TASK_PATHS` in `rooms/timeline/taskPaths.ts`.
const clocksRoute = createRoute({ getParentRoute: () => timelineRoute, path: "clocks", component: DeviceClockTask });
const diaryRoute = createRoute({
  getParentRoute: () => timelineRoute,
  path: "diary",
  // Which scan page is shown, and where “Zurück zum Abtippen” leads.
  validateSearch: parseDiaryTaskSearch,
  component: DiaryTask,
});
const decisionsRoute = createRoute({
  getParentRoute: () => timelineRoute,
  path: "decisions",
  // Which points the list shows.
  validateSearch: parseDecisionsTaskSearch,
  component: DecisionsTask,
});

const routeTree = rootRoute.addChildren([
  startRoute,
  frameRoute.addChildren([
    overviewRoute,
    projectRoute.addChildren([
      projectIndexRoute,
      datasetRoute,
      researchersRoute,
      exportRoute,
      backupsRoute,
      logRoute,
      originalsRoute,
    ]),
    sessionRoute.addChildren([
      sessionIndexRoute,
      timelineRoute.addChildren([timelineIndexRoute, clocksRoute, diaryRoute, decisionsRoute]),
      roomRoute,
    ]),
  ]),
]);

/**
 * Builds the app's router.
 *
 * @param context Cache and interface to the main process, for the loader that fetches the project.
 * @param history Where the place is kept; by default in the address hash, tests pass an in-memory history.
 */
export function createAppRouter(context: RouterContext, history: RouterHistory = createHashHistory()) {
  // “Lädt …” goes as soon as the data is there (`defaultPendingMinMs: 0`); the router's default would hold it for
  // half a second.
  return createRouter({
    routeTree,
    history,
    context,
    defaultPreload: false,
    defaultPendingComponent: Pending,
    defaultPendingMinMs: 0,
  });
}
