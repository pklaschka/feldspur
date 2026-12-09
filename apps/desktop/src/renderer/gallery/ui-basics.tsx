/**
 * States of the basic building blocks from `ui` (stage 1 of the implementation plan, #251): button, key, tooltip, badge,
 * sheet, note, switch and segmented choice. Sample texts are made up, in the words of the design mock.
 */
import { useEffect, useRef, useState } from "react";
import { defineCommands, useCommand } from "../commands/index.ts";
import {
  Badge,
  Caption,
  LinkButton,
  Button,
  CommandButton,
  CommandIconButton,
  Icon,
  ICON_NAMES,
  IconButton,
  Kbd,
  Note,
  Segmented,
  Sheet,
  Switch,
  Tooltip,
  tooltipFor,
} from "../ui/index.ts";
import { Row, Stage } from "./stage.tsx";
import type { GalleryState } from "./states.tsx";

// Developer page: the names are not in the catalog, so they are given as plain descriptors.
const COMMANDS = defineCommands("gallery", {
  undo: { label: { id: "gallery.undo", message: "Rückgängig" }, keys: ["Mod+Z"] },
  redo: { label: { id: "gallery.redo", message: "Wiederholen" }, keys: ["Mod+Shift+Z"] },
  next: { label: { id: "gallery.next", message: "Weiter zur Zeitachse" }, keys: [] },
});

// long-function: a list of example states, one row per kind; it reads best in one piece
function Buttons() {
  useCommand(COMMANDS.undo, () => {});
  useCommand(COMMANDS.next, () => {});
  return (
    <Stage title="Knopf">
      <Row label="Variants">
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
      </Row>
      <Row label="Small, as in rows and bars">
        <Button size="sm" variant="primary">
          Übernehmen
        </Button>
        <Button size="sm" icon="headphones">
          Anhören
        </Button>
        <Button size="sm" variant="ghost">
          Wie funktioniert das?
        </Button>
      </Row>
      <Row label="Pressed and disabled">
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
      </Row>
      <Row label="Icon only (name as tooltip)">
        <IconButton icon="more" label="Weitere Aktionen" />
        <IconButton icon="help" label="Hilfe" variant="default" />
        <IconButton icon="close" label="Schließen" size="sm" />
        <IconButton icon="play" label="Abspielen" keys="Leertaste" variant="default" />
      </Row>
      <Row label="From a command (name, key, active or not)">
        <CommandIconButton command={COMMANDS.undo} icon="undo" />
        <CommandIconButton command={COMMANDS.redo} icon="redo" />
        <CommandButton command={COMMANDS.undo} icon="undo" />
        <CommandButton command={COMMANDS.next} variant="primary" iconEnd="arrow" />
      </Row>
      <Row label="With a tooltip that adds something">
        <Button icon="undo" tooltip="Nimmt „Quelle entfernt“ zurück">
          Rückgängig
        </Button>
      </Row>
    </Stage>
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
      <Row label="Open, below its control">
        <span ref={tooltip}>
          <button
            ref={button}
            type="button"
            className="h-8 rounded-lg border border-line-2 bg-panel px-3"
            {...tooltipFor("gallery-tooltip", true)}
          >
            Abweichung
          </button>
          <Tooltip id="gallery-tooltip" describes>
            Um so viel geht die Uhr des Geräts vor oder nach. <Kbd>F2</Kbd>
          </Tooltip>
        </span>
      </Row>
    </Stage>
  );
}

function Badges() {
  return (
    <Stage title="Marke">
      <Row label="Tones">
        <Badge>4 Einträge</Badge>
        <Badge tone="accent">gewählt</Badge>
        <Badge tone="warn">3 Scanseiten offen</Badge>
        <Badge tone="good">Referenzuhr</Badge>
        <Badge tone="bad">nicht lesbar</Badge>
        <Badge tone="strong" icon="anchor">
          A-01 = V-02 bei 10:36:10
        </Badge>
      </Row>
      <Row label="With an icon">
        <Badge tone="warn" icon="warning">
          Lage unsicher
        </Badge>
        <Badge tone="good" icon="check">
          belegt
        </Badge>
        <Badge icon="lock">immer dabei</Badge>
      </Row>
      <Row label="Key">
        <Kbd>Strg+K</Kbd>
        <Kbd>Leertaste</Kbd>
        <Kbd>⇧⌘Z</Kbd>
        <Kbd>F1</Kbd>
      </Row>
      <Row label="LinkButton">
        <LinkButton>Handbuch im Browser öffnen</LinkButton>
      </Row>
      <Row label="Caption">
        <Caption>Einsätze</Caption>
        <Caption>Erschienen</Caption>
      </Row>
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
        <p className="mb-3 text-ink-2">Mit diesen Vorgaben gibst du in der Übersicht alle Einsätze in einem Zug aus.</p>
        <Button iconEnd="arrow">Zur Übersicht</Button>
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

function Switches() {
  const [tracks, setTracks] = useState(true);
  const [episodes, setEpisodes] = useState(false);
  return (
    <Stage title="Umschalter">
      <Row label="Switch: on, off, locked" column>
        <Switch checked={tracks} onChange={setTracks}>
          Zusätzlich eine Tonspur je Gerät
        </Switch>
        <Switch checked={episodes} onChange={setEpisodes}>
          Nach Episoden schneiden, Zwischenzeiten weglassen
        </Switch>
        <Switch checked onChange={() => {}} disabled>
          Episoden zeigen
        </Switch>
        <Switch checked={false} onChange={() => {}} disabled>
          Kontext daneben
        </Switch>
      </Row>
      <SegmentedRows />
    </Stage>
  );
}

function SegmentedRows() {
  const [resolution, setResolution] = useState("720p");
  const [task, setTask] = useState("clocks");
  const [side, setSide] = useState("both");
  return (
    <>
      <Row label="Segmented choice">
        <Segmented
          label="Auflösung"
          value={resolution}
          onChange={setResolution}
          options={["360p", "540p", "720p", "1080p"].map((value) => ({ value, label: value }))}
        />
      </Row>
      <Row label="With counts">
        <Segmented
          label="Aufgabe"
          value={task}
          onChange={setTask}
          options={[
            { value: "clocks", label: "Uhren", count: 2 },
            { value: "diary", label: "Tagebuch", count: 3 },
            { value: "decide", label: "Zu entscheiden", count: 2 },
          ]}
        />
      </Row>
      <Row label="Small, with a choice that is not available">
        <Segmented
          size="sm"
          label="Seiten"
          value={side}
          onChange={setSide}
          options={[
            { value: "both", label: "Beide Seiten" },
            { value: "left", label: "Links" },
            { value: "right", label: "Rechts", disabled: true },
          ]}
        />
      </Row>
      <Row label="Full width" column>
        <div className="w-80">
          <Segmented
            fill
            label="Qualität"
            value="balanced"
            onChange={() => {}}
            options={[
              { value: "small", label: "Klein" },
              { value: "balanced", label: "Ausgewogen" },
              { value: "high", label: "Hoch" },
            ]}
          />
        </div>
      </Row>
    </>
  );
}

function Icons() {
  return (
    <Stage title="Zeichen">
      <ul className="grid grid-cols-6 gap-3">
        {ICON_NAMES.map((name) => (
          <li key={name} className="flex flex-col items-center gap-1 rounded-lg border border-line bg-panel py-3">
            <Icon name={name} className="size-5" />
            <span className="text-[0.8rem] text-ink-2">{name}</span>
          </li>
        ))}
      </ul>
    </Stage>
  );
}

/** The states of the basic building blocks, in the order of the overview. */
export const UI_BASICS: readonly GalleryState[] = [
  { id: "ui-button", group: "ui", title: "Button", render: () => <Buttons /> },
  { id: "ui-tooltip", group: "ui", title: "Tooltip, open", render: () => <OpenTooltip /> },
  { id: "ui-badge", group: "ui", title: "Badge, key and caption", render: () => <Badges /> },
  { id: "ui-sheet", group: "ui", title: "Sheet", render: () => <Sheets /> },
  { id: "ui-note", group: "ui", title: "Note in place", render: () => <Notes /> },
  { id: "ui-switch", group: "ui", title: "Switch and segmented choice", render: () => <Switches /> },
  { id: "ui-icon", group: "ui", title: "Icons", render: () => <Icons /> },
];
