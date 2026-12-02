/**
 * Der Ort in der App als Adresse (TanStack Router): `/` ist der Start, `/einsatz/<Einsatz>/<Raum>` ein Raum eines
 * Einsatzes. Zurück, Vor und der Sprung auf eine genaue Stelle laufen darüber; einen eigenen Ortsspeicher gibt es
 * nicht.
 *
 * Electron lädt die Oberfläche als Datei (`loadFile`), deshalb steht die Adresse hinter dem `#` (Hash-Verlauf).
 * Tests übergeben einen Verlauf im Speicher (`createMemoryHistory`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
  Outlet,
  redirect,
  type RouterHistory,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { APP_NAME } from "../i18n/index.ts";
import { resetRoomStores } from "../platform/index.ts";
import { Start } from "../project/index.ts";
import { Placeholder } from "../ui/index.ts";
import { Frame } from "./Frame.tsx";
import { roomById } from "./rooms.ts";

const rootRoute = createRootRoute({
  component: Outlet,
  pendingComponent: function Pending() {
    return (
      <Placeholder title={APP_NAME}>
        <Trans>Lädt …</Trans>
      </Placeholder>
    );
  },
  errorComponent: function Failed({ error }) {
    const { t } = useLingui();
    return (
      <Placeholder title={t`Das hat nicht geklappt`}>
        {error instanceof Error ? error.message : String(error)}
      </Placeholder>
    );
  },
  notFoundComponent: function NotFound() {
    const { t } = useLingui();
    return (
      <Placeholder title={t`Nicht gefunden`}>
        <Trans>Diese Stelle gibt es nicht.</Trans>
      </Placeholder>
    );
  },
});

const startRoute = createRoute({ getParentRoute: () => rootRoute, path: "/", component: Start });

const sessionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/einsatz/$sessionId",
  component: function Session() {
    const { sessionId } = sessionRoute.useParams();
    // Auswahl, offene Abläufe und Abspielposition gehören zum Einsatz: beim Wechsel und beim Verlassen leeren.
    useEffect(() => resetRoomStores, [sessionId]);
    return (
      <Frame sessionId={sessionId}>
        <Outlet />
      </Frame>
    );
  },
});

// Ein Einsatz ohne Raum in der Adresse öffnet den ersten Raum.
const sessionIndexRoute = createRoute({
  getParentRoute: () => sessionRoute,
  path: "/",
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/einsatz/$sessionId/$room", params: { ...params, room: "material" } });
  },
});

const roomRoute = createRoute({
  getParentRoute: () => sessionRoute,
  path: "$room",
  beforeLoad: ({ params }) => {
    if (!roomById(params.room)) throw notFound();
  },
  component: function Room() {
    const { sessionId, room } = roomRoute.useParams();
    const Component = roomById(room)!.Component;
    return <Component sessionId={sessionId} />;
  },
});

const routeTree = rootRoute.addChildren([startRoute, sessionRoute.addChildren([sessionIndexRoute, roomRoute])]);

export function createAppRouter(history: RouterHistory = createHashHistory()) {
  return createRouter({ routeTree, history, defaultPreload: false });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
