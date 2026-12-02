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

/** Meldung im Raumbereich, wenn die Adresse einen Raum nennt, den es nicht gibt. */
function NotFound() {
  const { t } = useLingui();
  return (
    <Placeholder
      title={t({
        comment: "Überschrift, wenn es die Adresse (Einsatz oder Raum) nicht gibt",
        message: "Nicht gefunden",
      })}
    >
      <Trans>Diese Stelle gibt es nicht.</Trans>
    </Placeholder>
  );
}

// Außerhalb eines Einsatzes gibt es keine Leiste; dort ist die ganze Fläche der Hauptbereich (`main`). Im Einsatz
// stellt `Frame` ihn, deshalb tragen `Pending` und `NotFound` selbst keinen.
const rootRoute = createRootRoute({
  component: Outlet,
  errorComponent: function Failed({ error }) {
    const { t } = useLingui();
    return (
      <main className="mx-auto max-w-xl px-6 py-16">
        <h1 className="sr-only">
          {t({
            comment: "Überschrift der Seite, die statt der App erscheint, wenn sie nicht laden konnte",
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

// Ein unbekannter Raum in der Adresse lässt die Leiste stehen: Die Meldung erscheint dort, wo sonst der Raum steht.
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

/** Baut den Router der App; ohne Angabe liegt der Ort im Hash der Adresse, Tests geben einen Verlauf im Speicher. */
export function createAppRouter(history: RouterHistory = createHashHistory()) {
  // Die Ladeanzeige gilt für jede Route, auch wenn erst ihre Komponente auf Daten wartet.
  return createRouter({ routeTree, history, defaultPreload: false, defaultPendingComponent: Pending });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
