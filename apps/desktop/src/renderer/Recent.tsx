/**
 * Zuletzt geöffnete Projekte: Liste auf dem Startbildschirm und Projektmenü in der Seitenleiste.
 *
 * Beide bindet `apps/desktop/src/renderer/App.tsx` ein. Die Liste selbst führt der Hauptprozess
 * (`apps/desktop/src/main/recent.ts`); hier wird sie nur über `recentProjects` geholt und über `forgetRecent` gekürzt.
 */
import { DropdownMenu } from "radix-ui";
import { useEffect, useState } from "react";
import type { RecentProject } from "../shared/api.ts";
import { cx } from "./ui.tsx";

const api = window.feldspur;

/** Holt die Liste beim Einbinden und erneut, sobald sich `reload` ändert (das Menü: bei jedem Auf- und Zuklappen). */
function useRecent(reload: unknown): [RecentProject[], (l: RecentProject[]) => void] {
  const [list, setList] = useState<RecentProject[]>([]);
  useEffect(() => {
    let live = true;
    void api.recentProjects().then((l) => live && setList(l));
    return () => {
      live = false;
    };
  }, [reload]);
  return [list, setList];
}

/** Wann zuletzt geöffnet: heute mit Uhrzeit, sonst nur das Datum. */
const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  return sameDay
    ? `heute ${d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`
    : d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
};

/** Ordner, in dem die Projektdatei liegt (Pfad ohne Dateinamen); Windows- und Unix-Pfade. */
export function folderOf(path: string) {
  const cut = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
  return cut > 0 ? path.slice(0, cut) : cut === 0 ? path.slice(0, 1) : path;
}

/**
 * Pfad, der links gekürzt wird: Bei gleichnamigen Projekten unterscheidet sich meist erst das Ende des Ordnerpfads,
 * also soll das sichtbar bleiben („…/Otter/Tag 2“ statt „/Users/name/Dokumente/…“).
 */
function FolderPath({ path, className }: { path: string; className?: string }) {
  return (
    <span dir="rtl" className={cx("block truncate text-left", className)}>
      <bdi dir="ltr">{path}</bdi>
    </span>
  );
}

/** Liste für den Startbildschirm (noch kein Projekt offen). Fehlende Dateien bleiben stehen, durchgestrichen. */
export function RecentList({ onOpen }: { onOpen: (path: string) => void }) {
  const [list, setList] = useRecent(null);
  if (!list.length) return null;
  return (
    <section className="mt-6" aria-label="Zuletzt geöffnet">
      <div className="mb-1.5 text-[0.78rem] font-semibold text-muted">Zuletzt geöffnet</div>
      <ul className="-mx-2">
        {list.map((r) => (
          <li key={r.path} className="group flex items-center gap-1">
            <button
              className={cx(
                "min-w-0 flex-1 cursor-pointer rounded-lg px-2 py-1.5 text-left hover:bg-sunken disabled:cursor-default disabled:hover:bg-transparent",
              )}
              disabled={r.missing}
              onClick={() => onOpen(r.path)}
              title={r.path}
            >
              <span className={cx("block truncate", r.missing ? "text-muted line-through" : "font-medium")}>
                {r.name}
              </span>
              <span className="block truncate text-[0.8rem] text-muted">
                {r.missing ? "Datei nicht gefunden · " : `${when(r.openedAt)} · `}
                {r.path}
              </span>
            </button>
            <button
              className="grid size-7 flex-none cursor-pointer place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-sunken hover:text-ink focus-visible:opacity-100"
              aria-label={`${r.name} aus der Liste entfernen`}
              title="Aus der Liste entfernen (die Datei bleibt)"
              onClick={() => void api.forgetRecent(r.path).then(setList)}
            >
              ×
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const ITEM =
  "flex cursor-pointer items-center gap-2 rounded px-2.5 py-1.5 text-[0.9rem] outline-none data-[disabled]:cursor-default data-[disabled]:text-muted data-[highlighted]:bg-accent-soft";

/**
 * Projektname in der Seitenleiste als Menü: anderes Projekt öffnen, zuletzt geöffnete, neues, Änderungsprotokoll,
 * Sicherungen.
 */
export function ProjectMenu({
  name,
  path,
  open,
  onOpenChange,
  onOpenRecent,
  onOpenOther,
  onNew,
  onChangeLog,
  onBackups,
}: {
  name: string;
  path: string;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onOpenRecent: (path: string) => void;
  onOpenOther: () => void;
  onNew: () => void;
  onChangeLog: () => void;
  onBackups: () => void;
}) {
  // Bei jedem Aufklappen neu holen; das offene Projekt selbst steht nicht in der Auswahl.
  const [list] = useRecent(open);
  const others = list.filter((r) => r.path !== path);
  return (
    <DropdownMenu.Root open={open} onOpenChange={onOpenChange}>
      {/* Als Knopf mit Rahmen und Doppelpfeil erkennbar: hier wechselt man das Projekt (früher nur „Name ▾“). */}
      <DropdownMenu.Trigger
        data-testid="project-menu"
        className="mt-2.5 flex w-full cursor-pointer items-center gap-2 rounded-lg border border-rail-muted/35 px-2.5 py-1.5 text-left outline-none hover:border-rail-muted/60 hover:bg-rail-hover focus-visible:border-rail-ink data-[state=open]:bg-rail-hover"
        title={`${path}\nProjekt wechseln (${navigator.platform.toLowerCase().includes("mac") ? "⌘" : "Strg+"}O)`}
      >
        <span className="grid min-w-0 flex-1 leading-tight">
          <span className="text-[0.72rem] tracking-wide text-rail-muted uppercase">Projekt</span>
          <span className="truncate text-[0.92rem] text-rail-ink">{name}</span>
        </span>
        <svg
          aria-hidden
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          className="flex-none text-rail-muted"
        >
          <path d="M3.5 4.5 6 2l2.5 2.5M3.5 7.5 6 10l2.5-2.5" />
        </svg>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-50 max-w-[26rem] min-w-64 rounded-lg border border-line bg-panel p-1 shadow-lg"
        >
          <DropdownMenu.Label className="px-2.5 pt-1 pb-0.5 text-[0.78rem] font-semibold text-muted">
            Zuletzt geöffnet
          </DropdownMenu.Label>
          {!others.length && <div className="px-2.5 py-1.5 text-[0.9rem] text-muted">Noch keine anderen Projekte.</div>}
          {others.map((r) => (
            <DropdownMenu.Item
              key={r.path}
              className={ITEM}
              disabled={r.missing}
              onSelect={() => onOpenRecent(r.path)}
              title={r.path}
            >
              {/* Ordner sichtbar, weil gleichnamige Projektdateien in verschiedenen Ordnern liegen können. */}
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-3">
                  <span className={cx("min-w-0 flex-1 truncate", r.missing && "line-through")}>{r.name}</span>
                  <span className="flex-none text-[0.78rem] text-muted">
                    {r.missing ? "nicht gefunden" : when(r.openedAt)}
                  </span>
                </span>
                <FolderPath path={folderOf(r.path)} className="text-[0.78rem] text-muted" />
              </span>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item className={ITEM} onSelect={onOpenOther}>
            Anderes Projekt öffnen…
          </DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} onSelect={onNew}>
            Neues Projekt…
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item className={ITEM} onSelect={onChangeLog}>
            Änderungsprotokoll…
          </DropdownMenu.Item>
          <DropdownMenu.Item className={ITEM} onSelect={onBackups} data-testid="menu-backups">
            Sicherungen…
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
