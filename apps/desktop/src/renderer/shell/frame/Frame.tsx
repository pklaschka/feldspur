/**
 * Frame of an open project: the bar on the left, next to it a header and the main area. The bar stays, whatever is
 * shown next to it; each page brings its own header (`SessionHead` with the rooms' tabs, `PageHead` for the rest).
 */
import { useLingui } from "@lingui/react/macro";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { use, useEffect, useRef, useState, type ReactNode } from "react";
import type { ProjectInfo } from "../../../shared/api/index.ts";
import { useCommand } from "../../commands/index.ts";
import { UnsavedChangesBandContext } from "../../errors/index.ts";
import { SessionActionsProvider, useProjectExportMessage } from "../../project/index.ts";
import { Resizer } from "../../ui/index.ts";
import { NAV_COMMANDS } from "../commands.ts";
import { History } from "../History.tsx";
import { leaveFocusedField } from "./leaveFocusedField.ts";
import { RAIL_WIDTH, getStoredRailWidth, storeRailWidth } from "./place.ts";
import { useReportedPlace } from "./useReportedPlace.ts";
import { Rail } from "./Rail.tsx";
import { Search } from "../search/index.ts";
import { UnsavedChangesBand } from "./UnsavedChangesBand.tsx";
import { UnsavedChangesContext, useUnsavedChanges } from "./useUnsavedChanges.ts";
import styles from "./Frame.module.css";

/** The id of the main area, where the skip link moves focus. */
const MAIN_AREA_ID = "shell-main";

/**
 * The frame around every page of an open project: the bar on the left with the project and its sessions (`Rail`), the
 * handle that resizes it, and next to it the page the address names. It also holds what belongs to the whole project
 * window: the skip link “Zum Inhalt springen”, the message when an export of all sessions has ended, undo and redo, the
 * search (Ctrl+K), the session dialogs and the changes the project file did not take, which each page shows in its band
 * „Nicht gespeichert“. It remembers the last place per project, so reopening the project leads back there.
 */
export function Frame(props: { project: ProjectInfo; children: ReactNode }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const [railWidth, setRailWidth] = useState(getStoredRailWidth);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  useCommand(NAV_COMMANDS.search, () => setIsSearchOpen(true));
  // Reopening the project leads back to where work stopped.
  useReportedPlace(props.project);
  useProjectExportMessage();
  const unsavedChanges = useUnsavedChanges(props.project.path);
  return (
    <UnsavedChangesContext value={unsavedChanges}>
      <UnsavedChangesBandContext value>
        <SessionActionsProvider project={props.project}>
          <div className={styles.frame}>
            <button
              type="button"
              className={styles.skipLink}
              onClick={() => document.getElementById(MAIN_AREA_ID)?.focus()}
            >
              {t({
                comment:
                  "First stop of the Tab key: skips the bar and the header and moves focus to the page's content",
                message: "Zum Inhalt springen",
              })}
            </button>
            <Rail
              project={props.project}
              width={railWidth}
              onOverview={() => {
                const returnFocus = leaveFocusedField();
                void navigate({ to: "/overview" }).then(returnFocus);
              }}
              edge={
                <Resizer
                  label={t({
                    comment: "Name of the handle that resizes the bar on the left",
                    message: "Breite der Leiste",
                  })}
                  panel="start"
                  value={railWidth}
                  min={RAIL_WIDTH.min}
                  max={RAIL_WIDTH.max}
                  initial={RAIL_WIDTH.initial}
                  onChange={(changedRailWidth) => {
                    setRailWidth(changedRailWidth);
                    storeRailWidth(changedRailWidth);
                  }}
                />
              }
            />
            <div className={styles.page}>{props.children}</div>
            <History />
            <Search project={props.project} open={isSearchOpen} onClose={() => setIsSearchOpen(false)} />
          </div>
        </SessionActionsProvider>
      </UnsavedChangesBandContext>
    </UnsavedChangesContext>
  );
}

/**
 * A page inside the frame: its header, below it the band „Nicht gespeichert“ when there is something to say, and the
 * main area, which scrolls on its own.
 *
 * @param props.header The page's header (`SessionHead` or `PageHead`); it carries the page's `h1`.
 * @param props.label Name of the main area for screen readers, such as the open room.
 * @param props.doesContentFillHeight The content is exactly as high as the main area and scrolls in areas of its own.
 *   Otherwise the main area scrolls and always keeps room for its scrollbar, so the content never jumps sideways.
 */
export function AppPage(props: {
  header: ReactNode;
  label: string;
  doesContentFillHeight?: boolean;
  children: ReactNode;
}) {
  const mainAreaRef = useRef<HTMLElement>(null);
  const pathname = useLocation({ select: (location) => location.pathname });
  const unsavedChanges = use(UnsavedChangesContext);
  // A change of place has one fixed landing spot: if focus was inside what just went away (a room left with its key),
  // it moves to the main area instead of falling back to the top of the window.
  useEffect(() => {
    if (!document.activeElement || document.activeElement === document.body) mainAreaRef.current?.focus();
  }, [pathname]);
  return (
    <>
      {props.header}
      {unsavedChanges && (
        <UnsavedChangesBand unsavedChanges={unsavedChanges} onClosed={() => mainAreaRef.current?.focus()} />
      )}
      <main
        ref={mainAreaRef}
        id={MAIN_AREA_ID}
        tabIndex={-1}
        aria-label={props.label}
        className={styles.mainArea}
        data-content-fills-height={props.doesContentFillHeight || undefined}
      >
        {props.children}
      </main>
    </>
  );
}
