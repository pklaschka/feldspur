/**
 * What the help menu opens: the “Alle Tasten” (all keys) sheet, the dialog “Feldspur zitieren” (cite Feldspur) and the
 * handbook. Mounted once at the root, so the commands apply on every page, the start page included, and the dialogs outlive the menu that opened
 * them.
 */
import { useParams } from "@tanstack/react-router";
import { useState } from "react";
import { useCommand } from "../commands/index.ts";
import { usePlatform } from "../platform/index.ts";
import { Citation } from "./Citation.tsx";
import { HELP_COMMANDS } from "./commands.ts";
import { getHandbookUrl } from "./help.ts";
import { KeySheet } from "./KeySheet.tsx";

/**
 * Makes the three help commands work everywhere in the app: “Handbuch im Browser öffnen” (at the section of the open
 * room), “Alle Tasten” (F1) and “Feldspur zitieren”. It draws the key sheet or the citation dialog while one of them
 * is open, otherwise nothing. Mount it exactly once at the root, so the commands also apply on the start page and the
 * dialogs stay open when the help menu that opened them closes.
 */
export function Help() {
  const platform = usePlatform();
  const { room } = useParams({ strict: false });
  const [open, setOpen] = useState<"keys" | "cite" | null>(null);
  useCommand(HELP_COMMANDS.keys, () => setOpen("keys"));
  useCommand(HELP_COMMANDS.cite, () => setOpen("cite"));
  // The main process only opens addresses of the handbook, of doi.org and of Zenodo.
  useCommand(HELP_COMMANDS.handbook, () => void platform.openCitationLink(getHandbookUrl(room)));
  return (
    <>
      <KeySheet open={open === "keys"} onClose={() => setOpen(null)} />
      <Citation open={open === "cite"} onClose={() => setOpen(null)} />
    </>
  );
}
