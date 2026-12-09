/**
 * Start of the app while no project is open: what Feldspur is for, the ways into a project and the projects opened
 * recently. If a project cannot be opened, the page says why and offers the way out (a backup, opened as a copy).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import iconUrl from "../../../../../packaging/icon.svg?url";
import { handbookAt } from "../../shared/handbook.ts";
import { useCommand } from "../commands/index.ts";
import { ErrorNote } from "../errors/index.ts";
import { APP_NAME } from "../i18n/index.ts";
import { usePlatform } from "../platform/index.ts";
import { CommandButton } from "../ui/index.ts";
import { PROJECT_COMMANDS } from "./commands.ts";
import { Recent } from "./Recent.tsx";
import { useProject } from "./useProject.ts";

/** Where the handbook begins for someone who has no project yet. */
const HANDBOOK_FIRST_STEPS = handbookAt("sec-erste-schritte");

const LINK = "rounded text-accent underline underline-offset-2 hover:no-underline";

/**
 * The start page, shown while no project is open: what Feldspur is for in one sentence, the two ways in (“Neues
 * Projekt…” and “Projekt öffnen…”), the recently opened projects and, at the foot, the way out when a project does
 * not open (“Sicherung als Kopie öffnen…”, the handbook). If opening a project just failed, the page says why. Takes no
 * props.
 */
export function Start() {
  const { t } = useLingui();
  const platform = usePlatform();
  const { open, create, openRecent, openBackup, error } = useProject();
  useCommand(PROJECT_COMMANDS.newProject, create);
  useCommand(PROJECT_COMMANDS.openProject, open);
  useCommand(PROJECT_COMMANDS.openBackup, openBackup);
  return (
    <div className="grid min-h-screen place-items-center bg-bg px-6 py-10 text-ink">
      <div className="flex w-full max-w-[720px] flex-col gap-5">
        <div>
          <div className="flex items-center gap-3">
            <img src={iconUrl} alt="" className="size-11" />
            <h1 className="font-serif text-[30px] leading-tight font-semibold">{APP_NAME}</h1>
          </div>
          <p className="mt-2.5 max-w-[56ch] text-[16px] text-ink-2">
            <Trans>Legt Video, Ton, Fotos und Feldtagebuch eines Einsatzes auf eine gemeinsame Zeitachse.</Trans>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CommandButton command={PROJECT_COMMANDS.newProject} variant="primary" className="h-[38px] px-4" />
          <CommandButton command={PROJECT_COMMANDS.openProject} className="h-[38px] px-4" />
        </div>
        {error && <ErrorNote error={error} />}
        <Recent onOpen={openRecent} />
        <p className="text-[13px] text-muted">
          <Trans comment="Start page, followed by the links “Sicherung als Kopie öffnen…” and “Handbuch”">
            Lässt sich ein Projekt nicht öffnen?
          </Trans>{" "}
          <button type="button" className={LINK} onClick={openBackup}>
            {t(PROJECT_COMMANDS.openBackup.label)}
          </button>
          <span aria-hidden> · </span>
          <button type="button" className={LINK} onClick={() => void platform.openCitationLink(HANDBOOK_FIRST_STEPS)}>
            {t({
              comment: "Link on the start page: opens the handbook at “Erste Schritte” in the system's browser",
              message: "Handbuch im Browser öffnen",
            })}
          </button>
        </p>
      </div>
    </div>
  );
}
