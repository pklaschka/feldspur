/**
 * The place in the app as an address (TanStack Router): `/` is the start, `/einsatz/<session>/<room>` a room of a
 * session. Back, forward and jumping to an exact spot go through it; there is no separate place store.
 *
 * Electron loads the UI as a file (`loadFile`), which is why the address sits after the `#` (hash history). Tests pass
 * an in-memory history (`createMemoryHistory`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
  type RouterHistory,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { ErrorNote } from "../errors/index.ts";
import { resetRoomStores } from "../platform/index.ts";
import { Start } from "../project/index.ts";
import { Placeholder } from "../ui/index.ts";
import { Frame } from "./Frame.tsx";
import { Pending } from "./Pending.tsx";
import { roomById } from "./rooms.ts";

/** Message in the room area when the address names a room that does not exist. */
function NotFound() {
  const { t } = useLingui();
  return (
    <Placeholder
      title={t({
        comment: "Heading when the address (session or room) does not exist",
        message: "Nicht gefunden",
      })}
    >
      <Trans>Diese Stelle gibt es nicht.</Trans>
    </Placeholder>
  );
}

// Outside a session there is no bar; there the whole area is the main region (`main`). Inside a session `Frame`
// provides it, which is why `Pending` and `NotFound` carry none themselves.
const rootRoute = createRootRoute({
  component: Outlet,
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
  component: () => (
    <main>
      <Start />
    </main>
  ),
  pendingComponent: () => (
    <main>
      <Pending />
    </main>
  ),
});

const sessionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/einsatz/$sessionId",
  component: function Session() {
    const { sessionId } = sessionRoute.useParams();
    // Selection, open interactions and playback position belong to the session: clear them on switching and leaving.
    useEffect(() => resetRoomStores, [sessionId]);
    return (
      <Frame sessionId={sessionId}>
        <Outlet />
      </Frame>
    );
  },
});

// A session without a room in the address opens the first room.
const sessionIndexRoute = createRoute({
  getParentRoute: () => sessionRoute,
  path: "/",
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/einsatz/$sessionId/$room", params: { ...params, room: "material" } });
  },
});

// An unknown room in the address leaves the bar standing: the message appears where the room would otherwise be.
const roomRoute = createRoute({
  getParentRoute: () => sessionRoute,
  path: "$room",
  component: function Room() {
    const { sessionId, room } = roomRoute.useParams();
    const Component = roomById(room)?.Component;
    return Component ? <Component sessionId={sessionId} /> : <NotFound />;
  },
});

const routeTree = rootRoute.addChildren([startRoute, sessionRoute.addChildren([sessionIndexRoute, roomRoute])]);

/** Builds the app's router; by default the place is in the address hash, tests pass an in-memory history. */
export function createAppRouter(history: RouterHistory = createHashHistory()) {
  // The loading indicator applies to every route, even if only its component is waiting for data.
  return createRouter({ routeTree, history, defaultPreload: false, defaultPendingComponent: Pending });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
