/**
 * States of what is shown above the page: dialog, menu and the short message with “Rückgängig” (undo). Each is shown
 * open, as the check and the screenshots need it. Sample texts are made up.
 */
import { useEffect, useRef, useState } from "react";
import { defineCommands, useCommand } from "../../commands/index.ts";
import {
  Button,
  Checkbox,
  CommandMenuItem,
  Dialog,
  ExplanationPopover,
  Field,
  getInvokerProps,
  getSharedTooltipProps,
  LinkButton,
  MenuButton,
  MenuItem,
  MenuSeparator,
  showToast,
  TextInput,
  ToastRegion,
} from "../../ui/index.ts";
import { MagnifiedPicture } from "../MagnifiedPicture.tsx";
import { Column, StageRow, Spacer, Stage, ToastPlace } from "../stage/index.ts";
import type { GalleryState } from "../galleryState.ts";

// Developer page: the names are not in the catalog, so they are given as plain descriptors.
const COMMANDS = defineCommands("gallery/overlays", {
  undo: { label: { id: "gallery.overlays.undo", message: "Rückgängig" }, keys: ["Mod+Z"] },
  redo: { label: { id: "gallery.overlays.redo", message: "Wiederholen" }, keys: ["Mod+Shift+Z"] },
});

/** The states of dialog, menu and message, in the order of the overview. */
export const UI_OVERLAYS: readonly GalleryState[] = [
  { id: "ui-dialog", group: "ui", title: "Dialog: form", render: () => <FormDialog /> },
  {
    id: "ui-dialog-question",
    group: "ui",
    title: "Dialog: question that must be answered",
    render: () => <QuestionDialog />,
  },
  { id: "ui-menu", group: "ui", title: "Menu: commands, options, icon only", render: () => <Menus /> },
  {
    id: "ui-explanation-popover",
    group: "ui",
    title: "Explanation at its link",
    render: () => <Explanation />,
  },
  {
    id: "ui-shared-tooltip",
    group: "ui",
    title: "Shared tooltip at a mark",
    render: () => <MarkWithSharedTooltip />,
  },
  { id: "ui-toast", group: "ui", title: "Message with undo", render: () => <Toasts /> },
  { id: "ui-magnifier", group: "ui", title: "Magnifier over a photo", render: () => <MagnifiedPicture /> },
];

const EXPLANATION_ID = "gallery-explanation";

function Explanation() {
  const linkRef = useRef<HTMLButtonElement>(null);
  // Syncs the sheet of the platform with the state: it is shown open.
  useEffect(() => document.getElementById(EXPLANATION_ID)?.showPopover({ source: linkRef.current! }), []);
  return (
    <Stage title="Erklärung am Link">
      <Spacer height={96} />
      <StageRow label="Opens on load; Esc, the cross, the link or a click beside it close">
        <LinkButton ref={linkRef} {...getInvokerProps(EXPLANATION_ID, "toggle-popover")}>
          Welche Formate gehen?
        </LinkButton>
        <ExplanationPopover id={EXPLANATION_ID} heading="Unterstützte Formate">
          <p>SRT, VTT, JSON und TSV</p>
        </ExplanationPopover>
      </StageRow>
    </Stage>
  );
}

function MarkWithSharedTooltip() {
  const markRef = useRef<HTMLButtonElement>(null);
  // Syncs the focus of the browser with the state: the tooltip shows as it does for the keyboard.
  useEffect(() => markRef.current?.focus({ focusVisible: true }), []);
  return (
    <Stage title="Gemeinsamer Tooltip">
      <StageRow label="Shown for the keyboard; the pointer shows it after a moment">
        <LinkButton ref={markRef} {...getSharedTooltipProps("Heft_Seite_12_Ausschnitt.jpg")}>
          Seite 12
        </LinkButton>
      </StageRow>
    </Stage>
  );
}

function FormDialog() {
  const [open, setOpen] = useState(true);
  return (
    <Stage title="Dialog: Formular">
      <StageRow label="Opens on load; Esc, the cross or a click beside it close">
        <Button onClick={() => setOpen(true)}>Neuer Einsatz …</Button>
      </StageRow>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Neuer Einsatz"
        description="Ein Einsatz ist ein Tag im Feld. Titel und Datum lassen sich später ändern."
        actions={
          <>
            <Button onClick={() => setOpen(false)}>Abbrechen</Button>
            <Button variant="primary" onClick={() => setOpen(false)}>
              Einsatz anlegen
            </Button>
          </>
        }
      >
        <Field label="Titel">
          <TextInput data-autofocus defaultValue="Wochenmarkt, zweiter Besuch" />
        </Field>
        <Field label="Datum" hint="Tag, Monat, Jahr">
          <TextInput defaultValue="14.09.2026" />
        </Field>
      </Dialog>
    </Stage>
  );
}

function QuestionDialog() {
  const [open, setOpen] = useState(true);
  const [files, setFiles] = useState(false);
  return (
    <Stage title="Dialog: Rückfrage">
      <StageRow label="A step that must be answered: only the buttons close, focus starts on the safe answer">
        <Button onClick={() => setOpen(true)}>Einsatz löschen …</Button>
      </StageRow>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        size="sm"
        dismiss="none"
        title="„Wochenmarkt, zweiter Besuch“ löschen?"
        description="Der Einsatz verschwindet mit 41 Dateien, 12 Notizen und seiner Mitschrift aus dem Projekt. Die Originale auf der Platte bleiben."
        actions={
          <>
            <Button data-autofocus onClick={() => setOpen(false)}>
              Behalten
            </Button>
            <Button variant="attention" onClick={() => setOpen(false)}>
              Einsatz löschen
            </Button>
          </>
        }
      >
        <Checkbox checked={files} onChange={setFiles}>
          Auch die Ausgabe dieses Einsatzes löschen
        </Checkbox>
      </Dialog>
    </Stage>
  );
}

function Menus() {
  const [seconds, setSeconds] = useState(true);
  useCommand(COMMANDS.undo, () => {});
  // The first menu is shown open: its own button opens it, as a click would.
  useEffect(() => {
    const trigger = document.querySelector<HTMLButtonElement>("[data-open-on-load] button");
    if (trigger?.getAttribute("aria-expanded") === "false") trigger.click();
  }, []);
  return (
    <Stage title="Menü">
      <StageRow label="Opens on load; ↓ ↑ Home End and letters move, Esc and Tab close">
        <span data-open-on-load>
          <MenuButton label="Projekt">
            <CommandMenuItem command={COMMANDS.undo} icon="undo" />
            <CommandMenuItem command={COMMANDS.redo} icon="redo" />
            <MenuSeparator />
            <MenuItem icon="folder" onSelect={() => {}}>
              Projektordner zeigen
            </MenuItem>
            <MenuItem icon="copy" onSelect={() => {}}>
              Sicherung anlegen …
            </MenuItem>
            <MenuItem checked={seconds} onSelect={() => setSeconds(!seconds)}>
              Sekunden anzeigen
            </MenuItem>
            <MenuSeparator />
            <MenuItem disabled onSelect={() => {}}>
              Projekt schließen
            </MenuItem>
          </MenuButton>
        </span>
      </StageRow>
      <Spacer height={256} />
      <StageRow label="Icon only, at the right edge: the list lines up with the end of the button">
        <Column end>
          <MenuButton iconOnly label="Weitere Aktionen" align="end">
            <MenuItem icon="pen" onSelect={() => {}}>
              Umbenennen …
            </MenuItem>
            <MenuItem onSelect={() => {}}>Aus dem Einsatz entfernen</MenuItem>
          </MenuButton>
        </Column>
      </StageRow>
    </Stage>
  );
}

function Toasts() {
  // Shown on load and kept, so the check sees them; in the app a message goes after a while.
  useEffect(() => {
    const first = showToast({
      tone: "bad",
      text: "Das Projekt ließ sich nicht öffnen: Der Ordner fehlt.",
      persistent: true,
    });
    const second = showToast({
      text: "3 Dateien aus dem Einsatz entfernt.",
      action: { label: "Rückgängig", run: () => {} },
      persistent: true,
    });
    const third = showToast({
      tone: "info",
      text: "Rückgängig gemacht: Notiz gelöscht",
      action: { label: "Wiederholen", run: () => {} },
      secondary: { label: "Zeigen", run: () => {} },
      persistent: true,
    });
    return () => {
      first();
      second();
      third();
    };
  }, []);
  return (
    <Stage title="Hinweis mit Rückgängig">
      <StageRow label="After an action, at the upper edge, with an icon for what it tells (failed, done, hint); goes after a while unless pointer or focus rest on it">
        <Button onClick={() => showToast({ text: "Notiz gelöscht.", action: { label: "Rückgängig", run: () => {} } })}>
          Notiz löschen
        </Button>
      </StageRow>
      <ToastPlace />
      <ToastRegion />
    </Stage>
  );
}
