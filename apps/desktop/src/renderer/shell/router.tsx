/**
 * The place in the app as an address (TanStack Router). Back, forward and jumping to an exact spot go through it; there
 * is no separate place store.
 *
 * - `/`: the start, as long as no project is open; with a project it leads on to where work stopped.
 * - `/overview`, `/project`: overview of the project and “Projekt und Datensatz”.
 * - `/session/<session>/<room>`: a room of a session.
 *
 * Everything but the start sits in the frame (`Frame.tsx`) with the bar on the left.
 *
 * Electron loads the UI as a file (`loadFile`), which is why the address sits after the `#` (hash history). Tests pass
 * an in-memory history (`createMemoryHistory`).
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import {
  createHashHistory,
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Navigate,
  Outlet,
  redirect,
  useNavigate,
  useParams,
  type RouterHistory,
} from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ErrorNote } from "../errors/index.ts";
import { formatDate } from "../i18n/index.ts";
import { projectQuery, recentProjectsQuery, resetRoomStores, type Platform } from "../platform/index.ts";
import { Overview, ProjectSettings, readProjectPart, Start, useProject } from "../project/index.ts";
import { Placeholder } from "../ui/index.ts";
import { Frame, Page } from "./Frame.tsx";
import { Help } from "./Help.tsx";
import { Messages } from "./Messages.tsx";
import { StrayDrop } from "./StrayDrop.tsx";
import { PageHead } from "./PageHead.tsx";
import { Pending } from "./Pending.tsx";
import { startPlace } from "./place.ts";
import { roomById, ROOMS } from "./rooms.ts";
import { SessionHead } from "./SessionHead.tsx";
import { readSpot } from "./spot.ts";

/**
 * Message in the main area when the address names a session or room that does not exist. Inside the frame the header
 * already carries the `h1`.
 */
function NotFound(props: { heading?: "h1" | "h2" }) {
  const { t } = useLingui();
  return (
    <Placeholder
      heading={props.heading}
      title={t({
        comment: "Heading when the address (session or room) does not exist",
        message: "Nicht gefunden",
      })}
    >
      <Trans>Diese Stelle gibt es nicht.</Trans>
    </Placeholder>
  );
}

// Outside the frame the whole window is the main region (`main`). Inside it `Page` provides header and main region,
// which is why `Pending` and `NotFound` carry none themselves.
/** The loading indicator while the project is not there yet: no frame yet, so the whole window is the main area. */
function PendingPage() {
  return (
    <main>
      <Pending />
    </main>
  );
}

/** What the routes' loaders need from outside: the cache and the interface to the main process. */
interface RouterContext {
  queryClient: QueryClient;
  platform: Platform;
}

/** A project answers within a few milliseconds; only a wait longer than this shows “Lädt …”. */
const PENDING_AFTER_MS = 200;

/**
 * For the two routes right below the root: the project is fetched before the route is drawn, not by the first
 * component that asks for it. A component that waits shows its placeholder at once, and React then holds it for a
 * moment even if the answer is already there; this way a start that takes a few milliseconds shows no “Lädt …” at all.
 */
const WITH_PROJECT = {
  loader: ({ context }: { context: RouterContext }) =>
    context.queryClient.ensureQueryData(projectQuery(context.platform)),
  pendingMs: PENDING_AFTER_MS,
  pendingComponent: PendingPage,
};

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: () => (
    <>
      <Outlet />
      <Messages />
      <Help />
      <StrayDrop />
    </>
  ),
  errorComponent: function Failed({ error }) {
    const { t } = useLingui();
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="sr-only">
          {t({
            comment: "Heading of the page that appears instead of the app when it could not load",
            message: "Fehler",
          })}
        </h1>
        <ErrorNote error={error} />
      </main>
    );
  },
  notFoundComponent: () => (
    <main>
      <NotFound />
    </main>
  ),
});

const startRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  ...WITH_PROJECT,
  // The start page lists the recent projects; fetched here for the same reason as the project.
  loader: async ({ context }) => {
    const [project] = await Promise.all([
      context.queryClient.ensureQueryData(projectQuery(context.platform)),
      context.queryClient.ensureQueryData(recentProjectsQuery(context.platform)),
    ]);
    return project;
  },
  component: function StartPage() {
    const { project } = useProject();
    // With a project open there is nothing to choose here: on to where work stopped.
    if (project) return <Navigate {...startPlace(project)} replace />;
    return (
      <main>
        <Start />
      </main>
    );
  },
});

const frameRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "frame",
  ...WITH_PROJECT,
  component: function Framed() {
    const { project } = useProject();
    const navigate = useNavigate();
    const path = project?.path;
    // The project file the address on screen belongs to. After a switch the address still names a place in the old
    // project; until it has moved on to the new project's start, the frame shows the bar alone.
    const [settled, setSettled] = useState(path);
    useEffect(() => {
      if (settled === path) return;
      void navigate({ to: "/" }).then(() => setSettled(path));
    }, [navigate, path, settled]);
    if (!project) return <Navigate to="/" replace />;
    return <Frame project={project}>{settled === path && <Outlet />}</Frame>;
  },
});

const overviewRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: "/overview",
  component: function OverviewPage() {
    const { i18n, t } = useLingui();
    const { project } = useProject();
    if (!project) return null;
    const days = project.sessions.map((s) => s.date).toSorted();
    const first = formatDate(days[0] ?? "", i18n.locale);
    const last = formatDate(days.at(-1) ?? "", i18n.locale);
    const count = days.length;
    return (
      <Page
        label={t({ comment: "Name of the main area of the project overview", message: "Übersicht" })}
        head={
          <PageHead
            title={project.name}
            detail={
              count > 0 && (
                <>
                  <Plural value={count} one="# Einsatz" other="# Einsätze" />
                  {" · "}
                  {first === last ? (
                    first
                  ) : (
                    <Trans comment="Span of the project's sessions, first to last day: 07.09.2026 bis 19.09.2026">
                      {first} bis {last}
                    </Trans>
                  )}
                </>
              )
            }
          />
        }
      >
        <Overview rooms={ROOMS.map((room) => ({ name: i18n._(room.label), what: i18n._(room.what) }))} />
      </Page>
    );
  },
});

const projectRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: "/project",
  validateSearch: readProjectPart,
  component: function ProjectPage() {
    const { part } = projectRoute.useSearch();
    const { t } = useLingui();
    const { project } = useProject();
    const title = t({
      comment: "Heading of the page with the project's settings and the details of the dataset",
      message: "Projekt und Datensatz",
    });
    return (
      <Page label={title} head={<PageHead title={title} detail={project?.path} />}>
        <ProjectSettings part={part} />
      </Page>
    );
  },
});

const sessionRoute = createRoute({
  getParentRoute: () => frameRoute,
  path: "/session/$sessionId",
  component: function SessionPage() {
    const { i18n, t } = useLingui();
    const { sessionId } = sessionRoute.useParams();
    const { room = "" } = useParams({ strict: false });
    const { project } = useProject();
    // Selection, open interactions and playback position belong to the session: clear them on switching and leaving.
    useEffect(() => resetRoomStores, [sessionId]);
    const session = project?.sessions.find((s) => s.id === sessionId);
    const notFound = t({
      comment: "Heading when the address names a session that does not exist",
      message: "Nicht gefunden",
    });
    if (!session) {
      return (
        <Page label={notFound} head={<PageHead title={notFound} />}>
          <NotFound heading="h2" />
        </Page>
      );
    }
    const open = roomById(room);
    return (
      <Page label={open ? i18n._(open.label) : notFound} head={<SessionHead session={session} room={room} />}>
        <Outlet />
      </Page>
    );
  },
});

// A session without a room in the address opens the first room.
const sessionIndexRoute = createRoute({
  getParentRoute: () => sessionRoute,
  path: "/",
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/session/$sessionId/$room", params: { ...params, room: "material" } });
  },
});

// An unknown room and an error inside a room leave bar and header standing: the message appears where the room
// would otherwise be.
const roomRoute = createRoute({
  getParentRoute: () => sessionRoute,
  path: "$room",
  // A spot inside the room, as “Zeigen” and the search name it.
  validateSearch: readSpot,
  component: function Room() {
    const { sessionId, room } = roomRoute.useParams();
    const Component = roomById(room)?.Component;
    return Component ? <Component sessionId={sessionId} /> : <NotFound heading="h2" />;
  },
  errorComponent: ({ error }) => (
    <div className="mx-auto max-w-xl px-6 py-16">
      <ErrorNote error={error} />
    </div>
  ),
});

const routeTree = rootRoute.addChildren([
  startRoute,
  frameRoute.addChildren([overviewRoute, projectRoute, sessionRoute.addChildren([sessionIndexRoute, roomRoute])]),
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

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
