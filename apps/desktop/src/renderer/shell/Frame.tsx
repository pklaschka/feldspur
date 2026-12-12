/**
 * Frame of an open project: the bar on the left, next to it a header and the main area. The bar stays, whatever is
 * shown next to it; each page brings its own header (`SessionHead` with the rooms' tabs, `PageHead` for the rest).
 */
import { useLingui } from "@lingui/react/macro";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ProjectInfo } from "../../shared/api.ts";
import { useCommand } from "../commands/index.ts";
import { SessionActionsProvider } from "../project/index.ts";
import { Resizer } from "../ui/index.ts";
import { NAV_COMMANDS } from "./commands.ts";
import { History } from "./History.tsx";
import { RAIL_WIDTH, rememberPlace, getStoredRailWidth, storeRailWidth } from "./place.ts";
import { Rail } from "./Rail.tsx";
import { Search } from "./Search.tsx";
import styles from "./Frame.module.css";

/**
 * The frame around every page of an open project: the bar on the left with the project and its sessions (`Rail`), the
 * handle that resizes it, and next to it the page the address names. It also holds what belongs to the whole project
 * window: the skip link “Zum Inhalt springen”, undo and redo, the search (Ctrl+K) and the session dialogs. It
 * remembers the last place per project, so reopening the project leads back there.
 */
export function Frame(props: { project: ProjectInfo; children: ReactNode }) {
  const { t } = useLingui();
  const navigate = useNavigate();
  const router = useRouter();
  const [railWidth, setRailWidth] = useState(getStoredRailWidth);
  const [searching, setSearching] = useState(false);
  useCommand(NAV_COMMANDS.search, () => setSearching(true));
  // Reopening the project leads back to where work stopped. Remembered when a navigation has arrived, not on every
  // render: right after a switch of project the address still names a place in the old one.
  useEffect(
    () => router.subscribe("onResolved", (event) => rememberPlace(props.project, event.toLocation.pathname)),
    [router, props.project],
  );
  return (
    <SessionActionsProvider project={props.project}>
      <div className={styles.frame}>
        <button type="button" className={styles.skip} onClick={() => document.getElementById(MAIN_ID)?.focus()}>
          {t({
            comment: "First stop of the Tab key: skips the bar and the header and moves focus to the page's content",
            message: "Zum Inhalt springen",
          })}
        </button>
        <Rail
          project={props.project}
          width={railWidth}
          onOverview={() => void navigate({ to: "/overview" })}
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
              onChange={(width) => {
                setRailWidth(width);
                storeRailWidth(width);
              }}
            />
          }
        />
        <div className={styles.page}>{props.children}</div>
        <History />
        <Search project={props.project} open={searching} onClose={() => setSearching(false)} />
      </div>
    </SessionActionsProvider>
  );
}

const MAIN_ID = "shell-main";

/**
 * A page inside the frame: its header and below it the main area, which scrolls on its own.
 *
 * @param props.head The page's header (`SessionHead` or `PageHead`); it carries the page's `h1`.
 * @param props.label Name of the main area for screen readers, such as the open room.
 */
export function Page(props: { head: ReactNode; label: string; children: ReactNode }) {
  const main = useRef<HTMLElement>(null);
  const pathname = useLocation({ select: (location) => location.pathname });
  // A change of place has one fixed landing spot: if focus was inside what just went away (a room left with its key),
  // it moves to the main area instead of falling back to the top of the window.
  useEffect(() => {
    if (!document.activeElement || document.activeElement === document.body) main.current?.focus();
  }, [pathname]);
  return (
    <>
      {props.head}
      <main ref={main} id={MAIN_ID} tabIndex={-1} aria-label={props.label} className={styles.main}>
        {props.children}
      </main>
    </>
  );
}
