/**
 * States of the basic building blocks from `ui`: button, key, tooltip, badge, sheet, note and icons; switch and
 * segmented choice are in `ui-choices.tsx`. Sample texts are made up, in the words of the design mock.
 */
import { useEffect, useRef } from "react";
import { defineCommands, useCommand } from "../../commands/index.ts";
import {
  Badge,
  Caption,
  LineClampedText,
  LinkButton,
  MiddleTruncatedText,
  Button,
  CommandButton,
  CommandIconButton,
  Icon,
  ICON_NAMES,
  IconButton,
  Kbd,
  Note,
  OneTimeHint,
  Sheet,
  Tooltip,
  getTooltipProps,
} from "../../ui/index.ts";
import { Column, StageRow, Stage, Tile, Tiles } from "../stage/index.ts";
import type { GalleryState } from "../galleryState.ts";

// Developer page: the names are not in the catalog, so they are given as plain descriptors.
const COMMANDS = defineCommands("gallery", {
  undo: { label: { id: "gallery.undo", message: "Rückgängig" }, keys: ["Mod+Z"] },
  redo: { label: { id: "gallery.redo", message: "Wiederholen" }, keys: ["Mod+Shift+Z"] },
  next: { label: { id: "gallery.next", message: "Weiter zur Zeitachse" }, keys: [] },
});

/** The states of the basic building blocks, in the order of the overview. */
export const UI_BASICS: readonly GalleryState[] = [
  { id: "ui-button", group: "ui", title: "Button", render: () => <Buttons /> },
  { id: "ui-tooltip", group: "ui", title: "Tooltip, open", render: () => <OpenTooltip /> },
  { id: "ui-badge", group: "ui", title: "Badge, key and caption", render: () => <Badges /> },
  { id: "ui-sheet", group: "ui", title: "Sheet", render: () => <Sheets /> },
  { id: "ui-note", group: "ui", title: "Note in place", render: () => <Notes /> },
  {
    id: "ui-one-time-hint",
    group: "ui",
    title: "One-time hint: a tip with “Verstanden”, after which it never shows again",
    render: () => <OneTimeHints />,
  },
  { id: "ui-icon", group: "ui", title: "Icons", render: () => <Icons /> },
  {
    id: "ui-middle-truncated-text",
    group: "ui",
    title: "Text cut in its middle: start and end of a name stay readable where its place is too narrow",
    render: () => <MiddleTruncatedTexts />,
  },
  {
    id: "ui-line-clamped-text",
    group: "ui",
    title: "Text cut after a number of lines: one that is cut after two with “…”, and one that fits",
    render: () => <LineClampedTexts />,
  },
];

/** Buttons of every kind, one row per kind. */
function Buttons() {
  return (
    <Stage title="Knopf">
      <StageRow label="Variants">
        <Button variant="primary" iconEnd="arrow">
          Alles da? Weiter zur Zeitachse
        </Button>
        <Button>Uhr stimmt</Button>
        <Button icon="anchor">Anker setzen</Button>
        <Button variant="ghost" icon="pen">
          Einsatzdaten
        </Button>
        <Button variant="attention" icon="list">
          10 offen
        </Button>
      </StageRow>
      <StageRow label="Small, as in rows and bars">
        <Button size="sm" variant="primary">
          Übernehmen
        </Button>
        <Button size="sm" icon="headphones">
          Anhören
        </Button>
        <Button size="sm" variant="ghost">
          Wie funktioniert das?
        </Button>
      </StageRow>
      <StageRow label="Pressed and disabled">
        <Button pressed icon="headphones">
          Zusammen anhören
        </Button>
        <Button variant="ghost" pressed>
          Solo
        </Button>
        <Button disabled>Uhr stimmt</Button>
        <Button variant="primary" disabled>
          Ausgeben
        </Button>
      </StageRow>
      <StageRow label="Icon only (name as tooltip)">
        <IconButton icon="more" label="Weitere Aktionen" />
        <IconButton icon="help" label="Hilfe" variant="default" />
        <IconButton icon="close" label="Schließen" size="sm" />
        <IconButton icon="play" label="Abspielen" keys={["Leertaste"]} variant="default" />
      </StageRow>
      <CommandButtonRow />
      <StageRow label="With a tooltip that adds something">
        <Button icon="undo" tooltip="Nimmt „Quelle entfernt“ zurück">
          Rückgängig
        </Button>
      </StageRow>
    </Stage>
  );
}

/** Buttons that take name, key and whether they are active from a command; “Wiederholen” rests, having no handler. */
function CommandButtonRow() {
  useCommand(COMMANDS.undo, () => {});
  useCommand(COMMANDS.next, () => {});
  return (
    <StageRow label="From a command (name, key, active or not)">
      <CommandIconButton command={COMMANDS.undo} icon="undo" />
      <CommandIconButton command={COMMANDS.redo} icon="redo" />
      <CommandButton command={COMMANDS.undo} icon="undo" />
      <CommandButton command={COMMANDS.next} variant="primary" iconEnd="arrow" />
    </StageRow>
  );
}

/** A tooltip shown open, as it appears after half a second of hovering or on keyboard focus. */
function OpenTooltip() {
  const button = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  // Opening a popover is a step outside React: the check run cannot hover.
  useEffect(() => {
    const hint = tooltip.current?.querySelector<HTMLElement>("[popover]");
    hint?.showPopover({ source: button.current! });
    return () => hint?.hidePopover();
  }, []);
  return (
    <Stage title="Tooltip">
      <StageRow label="Open, below its control">
        <span ref={tooltip}>
          <Button ref={button} {...getTooltipProps("gallery-tooltip", true)}>
            Abweichung
          </Button>
          <Tooltip id="gallery-tooltip" describes>
            Um so viel geht die Uhr des Geräts vor oder nach. <Kbd>F2</Kbd>
          </Tooltip>
        </span>
      </StageRow>
    </Stage>
  );
}

function Badges() {
  return (
    <Stage title="Marke">
      <StageRow label="Tones">
        <Badge>4 Einträge</Badge>
        <Badge tone="accent">gewählt</Badge>
        <Badge tone="warn">3 Scanseiten offen</Badge>
        <Badge tone="good">Referenzuhr</Badge>
        <Badge tone="bad">nicht lesbar</Badge>
        <Badge tone="strong" icon="anchor">
          A-01 = V-02 bei 10:36:10
        </Badge>
      </StageRow>
      <StageRow label="With an icon">
        <Badge tone="warn" icon="warning">
          Lage unsicher
        </Badge>
        <Badge tone="good" icon="check">
          belegt
        </Badge>
        <Badge icon="lock">immer dabei</Badge>
      </StageRow>
      <StageRow label="Key">
        <Kbd keys={["Strg", "K"]} />
        <Kbd>Leertaste</Kbd>
        <Kbd keys={["⇧", "⌘", "Z"]} />
        <Kbd>F1</Kbd>
      </StageRow>
      <StageRow label="LinkButton">
        <LinkButton>Handbuch im Browser öffnen</LinkButton>
      </StageRow>
      <StageRow label="Caption">
        <Caption>Einsätze</Caption>
        <Caption>Erschienen</Caption>
      </StageRow>
    </Stage>
  );
}

function Sheets() {
  return (
    <Stage title="Blatt">
      <Sheet
        heading="Vorgaben für die Ausgabe"
        description="Gelten für jeden Einsatz dieses Projekts. Im Raum Ausgabe siehst du dieselben Einstellungen und kannst sie dort ändern."
        actions={<Button size="sm">Ändern…</Button>}
      >
        <p>Jeder Einsatz bekommt im Ausgabeordner einen Unterordner mit Datum und Namen.</p>
      </Sheet>
      <Sheet>
        <p>Ein Blatt ohne Überschrift: eine Papierfläche auf dem salbeigrünen Grund.</p>
      </Sheet>
      <Sheet quiet heading="Alle Einsätze auf einmal">
        <Column>
          <p>Mit diesen Vorgaben gibst du in der Übersicht alle Einsätze in einem Zug aus.</p>
          <div>
            <Button iconEnd="arrow">Zur Übersicht</Button>
          </div>
        </Column>
      </Sheet>
    </Stage>
  );
}

function Notes() {
  return (
    <Stage title="Hinweis (an Ort und Stelle)">
      <Note title="Zuerst die Uhren.">
        Jedes Gerät braucht einen Anker oder „Uhr stimmt“. Wo es Ton gibt, schlägt Feldspur den Anker vor.
      </Note>
      <Note
        tone="warn"
        title="3 Originale liegen nicht mehr an ihrem Platz."
        actions={<Button size="sm">Suchen…</Button>}
      >
        Ohne sie lässt sich das Montagevideo nicht schneiden.
      </Note>
      <Note tone="bad" title="2 Dateien ließen sich nicht lesen.">
        Sie sind nicht eingesammelt. Die anderen 38 sind da.
      </Note>
      <Note tone="good" title="Der Ordner steht.">
        Alles Gewählte liegt in ~/Forschung/Stadtteilmärkte-Ausgabe.
      </Note>
      <Note tone="warn">Ein Hinweis ohne eigene Überschrift, nur ein Satz.</Note>
    </Stage>
  );
}

function OneTimeHints() {
  return (
    <Stage title="Einmaliger Hinweis">
      <OneTimeHint shown onDismiss={() => {}}>
        Schneller geht es mit der Tastatur: <Kbd keys={["Strg", "Enter"]} /> hält fest und geht zum nächsten Punkt.{" "}
        <Kbd>N</Kbd> springt weiter, ohne festzuhalten.
      </OneTimeHint>
    </Stage>
  );
}

function Icons() {
  return (
    <Stage title="Zeichen">
      <Tiles>
        {ICON_NAMES.map((name) => (
          <Tile key={name} label={name}>
            <Icon name={name} />
          </Tile>
        ))}
      </Tiles>
    </Stage>
  );
}

/** A sentence longer than two lines of its place, cut after two, and a short one that fits. */
function LineClampedTexts() {
  const longSentence =
    "Am Drehkreuz Nord stauen sich die Besucher bis zum Kassenhaus, weil nur eines der drei Drehkreuze läuft und die Aufsicht jede Karte einzeln prüft.";
  const shortSentence = "Am Drehkreuz Nord ist es ruhig.";
  return (
    <Stage title="Nach Zeilen gekürzter Text">
      <StageRow label="Cut after two lines">
        <Column width="small">
          <LineClampedText maxLineCount={2}>{longSentence}</LineClampedText>
        </Column>
      </StageRow>
      <StageRow label="Fits">
        <Column width="small">
          <LineClampedText maxLineCount={2}>{shortSentence}</LineClampedText>
        </Column>
      </StageRow>
    </Stage>
  );
}

/** A long file name and a long name without an extension, in a place too narrow for them and in one they fit in. */
function MiddleTruncatedTexts() {
  const fileName = "PXL_20260914_084112345_Drehkreuz_Eingang_Nord_2412.mp4";
  const deviceName = "Rekorder am Eingang Nord, zweites Gerät von links";
  return (
    <Stage title="In der Mitte gekürzter Text">
      <StageRow label="Too narrow">
        <Column width="small">
          <MiddleTruncatedText text={fileName} isFileName />
          <MiddleTruncatedText text={deviceName} />
        </Column>
      </StageRow>
      <StageRow label="Wide enough">
        <Column>
          <MiddleTruncatedText text={fileName} isFileName />
          <MiddleTruncatedText text={deviceName} />
        </Column>
      </StageRow>
    </Stage>
  );
}
