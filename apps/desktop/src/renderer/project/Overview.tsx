/**
 * Overview of the project: its sessions, and the way to a new one. A project without sessions shows the form for the
 * first one instead (`FirstSession`). The field calendar and the key figures follow in the next step of stage 2 (#251).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { formatDate } from "../i18n/index.ts";
import { CommandButton, Sheet } from "../ui/index.ts";
import { SESSION_COMMANDS } from "./commands.ts";
import { FirstSession, type RoomOutlook } from "./NewSession.tsx";
import { useProject } from "./useProject.ts";

/**
 * Overview of the open project.
 *
 * @param props.rooms The rooms of a session in their order; an empty project shows them as an outlook.
 */
export function Overview(props: { rooms: readonly RoomOutlook[] }) {
  const { i18n, t } = useLingui();
  const { project } = useProject();
  if (!project) return null;
  if (!project.sessions.length) return <FirstSession rooms={props.rooms} />;
  return (
    <div className="mx-auto max-w-[64rem] px-6 py-5">
      <Sheet
        heading={t({ comment: "Heading of the list of sessions on the project overview", message: "Einsätze" })}
        actions={<CommandButton size="sm" icon="plus" command={SESSION_COMMANDS.newSession} />}
      >
        <ul className="-mx-2">
          {project.sessions.map((session) => (
            <li key={session.id} className="border-t border-line first:border-t-0">
              <Link
                to="/session/$sessionId/$room"
                params={{ sessionId: session.id, room: "material" }}
                className="flex items-baseline gap-4 rounded-md px-2 py-2.5 transition-colors duration-(--motion-fast) ease-(--ease-out) hover:bg-panel-2"
              >
                <span className="w-24 flex-none font-serif text-[15px] text-muted italic tabular-nums">
                  {formatDate(session.date, i18n.locale)}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">{session.title}</span>
                {session.place && <span className="min-w-0 flex-initial truncate text-ink-2">{session.place}</span>}
              </Link>
            </li>
          ))}
        </ul>
      </Sheet>
      <p className="mt-3 px-1 text-[13px] text-muted">
        <Trans>Der Feldkalender und die Kennwerte für den Methodenteil entstehen hier als Nächstes.</Trans>
      </p>
    </div>
  );
}
