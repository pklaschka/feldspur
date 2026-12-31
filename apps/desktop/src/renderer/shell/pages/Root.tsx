/**
 * What the root route draws: the open route with what belongs to the whole window, and the two pages that stand in for
 * the app when it could not load or while the project is not there yet. Outside the frame the whole window is the main
 * region (`main`); inside it `AppPage` provides header and main region.
 */
import { useLingui } from "@lingui/react/macro";
import { Outlet } from "@tanstack/react-router";
import { ErrorNote } from "../../errors/index.ts";
import { MessagePage, SharedTooltip } from "../../ui/index.ts";
import { Help } from "../help/index.ts";
import { Messages } from "../Messages.tsx";
import { Pending } from "../Pending.tsx";
import { StrayDrop } from "../StrayDrop.tsx";
import { NotFound } from "./NotFound.tsx";

/** The open route and, once for the whole window: the short messages, the help dialogs, the catch for stray
 * drops and the tooltip that cut names and marks share. */
export function Root() {
  return (
    <>
      <Outlet />
      <Messages />
      <Help />
      <StrayDrop />
      <SharedTooltip />
    </>
  );
}

/** Appears instead of the app when it could not load. */
export function Failed(props: { error: unknown }) {
  const { t } = useLingui();
  return (
    <MessagePage as="main">
      <h1 data-visually-hidden>
        {t({
          comment: "Heading of the page that appears instead of the app when it could not load",
          message: "Fehler",
        })}
      </h1>
      <ErrorNote error={props.error} />
    </MessagePage>
  );
}

/** An address that names nothing at all, outside the frame. */
export function NotFoundPage() {
  return (
    <main>
      <NotFound />
    </main>
  );
}

/** The loading indicator while the project is not there yet: no frame yet, so the whole window is the main area. */
export function PendingPage() {
  return (
    <main>
      <Pending />
    </main>
  );
}
