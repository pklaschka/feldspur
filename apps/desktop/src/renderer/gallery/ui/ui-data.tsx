/**
 * States of the building blocks for lists and layout from `ui`: table,
 * scrolling list, the handle that resizes a side panel, the motion “settles”, and the line that unfolds details.
 * Sample data is made up.
 */
import { useEffect, useRef, useState } from "react";
import {
  Badge,
  Button,
  Disclosure,
  PathText,
  Progress,
  Resizer,
  ScrollList,
  Sheet,
  Table,
  useSettle,
} from "../../ui/index.ts";
import { Column, Pane, Place, StageRow, Split, Stage } from "../stage/index.ts";
import type { GalleryState } from "../galleryState.ts";

const DEVICES = [
  { name: "Pixel 9 (Zuri)", files: 214, clockOffset: "+00:00:02", state: "stimmt" },
  { name: "Zoom H5", files: 37, clockOffset: "−00:04:11", state: "zu prüfen" },
  { name: "Sony ZV-E10", files: 96, clockOffset: "+01:00:00", state: "zu prüfen" },
  { name: "Feldtagebuch", files: 12, clockOffset: "von Hand", state: "stimmt" },
] as const;

/**
 * The states of table, scrolling list, progress bar, resizer, “settles” and disclosure, in the order of the overview.
 */
export const UI_DATA: readonly GalleryState[] = [
  { id: "ui-table", group: "ui", title: "Table: chosen row, dense with fixed height", render: () => <Tables /> },
  {
    id: "ui-table-stacked",
    group: "ui",
    title: "Table in a narrow place: each row is a block; paths break between folders",
    render: () => <StackedTable />,
  },
  { id: "ui-scroll-list", group: "ui", title: "Scrolling list with fading edge", render: () => <Lists /> },
  { id: "ui-progress", group: "ui", title: "Progress bar: empty, part, full, running", render: () => <ProgressBars /> },
  { id: "ui-resizer", group: "ui", title: "Resizer and “settles”", render: () => <Panels /> },
  {
    id: "ui-disclosure",
    group: "ui",
    title: "Disclosure: folded with and without summary, unfolded",
    render: () => <Disclosures />,
  },
];

/** The same table where its place is wide enough for columns and where it is not. */
function StackedTable() {
  const folderTable = (
    <Table caption="Ordner mit Originaldateien" captionHidden stacksWhereNarrow>
      <thead>
        <tr>
          <th scope="col">Ordner</th>
          <th scope="col" data-align="end">
            Dateien
          </th>
          <th scope="col">Zustand</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row" data-stacked="line">
            <PathText path="/Volumes/Feld-SSD/Zoo/Forschungsprojekt Zoobesuche/2026-09-14_Gehege_Nord" />
          </th>
          <td data-align="end" data-column-label="Dateien">
            12
          </td>
          <td>unverändert</td>
        </tr>
        <tr>
          <th scope="row" data-stacked="line">
            <PathText path="~/Forschung/Zoo/Tagebuch" />
          </th>
          <td data-align="end" data-column-label="Dateien">
            6
          </td>
          <td>unverändert</td>
        </tr>
      </tbody>
    </Table>
  );
  return (
    <Stage title="Tabelle, schmal">
      <StageRow label="Wide enough for columns">
        <Pane>{folderTable}</Pane>
      </StageRow>
      <StageRow label="Too narrow: rows as blocks">
        <Column width="small">{folderTable}</Column>
      </StageRow>
    </Stage>
  );
}

function Tables() {
  const chosen = "Zoom H5";
  return (
    <Stage title="Tabelle" wide>
      <Sheet>
        <Table caption="Geräte dieses Einsatzes und ihre Uhren">
          <thead>
            <tr>
              <th scope="col">Gerät</th>
              <th scope="col" data-align="end">
                Dateien
              </th>
              <th scope="col" data-align="end">
                Abweichung
              </th>
              <th scope="col">Stand</th>
            </tr>
          </thead>
          <tbody>
            {DEVICES.map((device) => (
              <tr key={device.name} aria-current={device.name === chosen ? "true" : undefined}>
                <th scope="row">{device.name}</th>
                <td data-align="end">{device.files}</td>
                <td data-align="end">{device.clockOffset}</td>
                <td>
                  <Badge tone={device.state === "stimmt" ? "good" : "warn"}>{device.state}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Sheet>
      <Sheet heading="Dicht und in fester Höhe: der Kopf bleibt stehen">
        <Table caption="Dateien vom Zoom H5" captionHidden dense maxHeight="11rem">
          <thead>
            <tr>
              <th scope="col">Datei</th>
              <th scope="col" data-align="end">
                Beginn
              </th>
              <th scope="col" data-align="end">
                Dauer
              </th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: 14 }, (_, rowIndex) => (
              <tr key={rowIndex}>
                <th scope="row">ZOOM{String(rowIndex + 1).padStart(4, "0")}.WAV</th>
                <td data-align="end">{`10:${String(rowIndex * 4 + 2).padStart(2, "0")}:15`}</td>
                <td data-align="end">{`03:${String((rowIndex * 7) % 60).padStart(2, "0")}`}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Sheet>
    </Stage>
  );
}

function Lists() {
  const files = Array.from({ length: 24 }, (_, fileIndex) => `PXL_20260914_10${String(fileIndex + 10)}07.mp4`);
  return (
    <Stage title="Rollende Liste">
      <StageRow label="More follows: the lower edge fades" column>
        <Column>
          <Sheet>
            <ScrollList label="Gefundene Dateien" maxHeight="12rem">
              <ul>
                {files.map((file) => (
                  <li key={file}>{file}</li>
                ))}
              </ul>
            </ScrollList>
          </Sheet>
        </Column>
      </StageRow>
      <StageRow label="Fits without scrolling: no fading" column>
        <Column>
          <Sheet>
            <ScrollList label="Gefundene Notizen" maxHeight="12rem">
              <ul>
                <li>Tagebuch-S12.jpg</li>
                <li>Tagebuch-S13.jpg</li>
              </ul>
            </ScrollList>
          </Sheet>
        </Column>
      </StageRow>
    </Stage>
  );
}

function Panels() {
  const [width, setWidth] = useState(240);
  const [saved, setSaved] = useState(0);
  const settled = useRef<HTMLParagraphElement>(null);
  useSettle(settled, saved);
  return (
    <Stage title="Griff zum Ziehen und „setzt sich“" wide>
      <StageRow label="Resizer: drag, ← → (Shift: larger steps), Home, End, double click sets back" column>
        <Split>
          <Pane width={width}>Einsätze ({width} px)</Pane>
          <Resizer
            label="Breite der Einsatzliste"
            panel="start"
            value={width}
            min={160}
            max={420}
            initial={240}
            onChange={setWidth}
          />
          <Pane>Arbeitsfläche</Pane>
        </Split>
      </StageRow>
      <StageRow label="Settles: the place lies sage green for a moment after “Speichern”">
        <Button onClick={() => setSaved(saved + 1)}>Speichern</Button>
        <Place ref={settled}>Wochenmarkt, zweiter Besuch · 14.09.2026</Place>
      </StageRow>
    </Stage>
  );
}

function ProgressBars() {
  return (
    <Stage title="Fortschritt">
      <Column>
        <Progress label="Einsammeln" value={0} />
        <Progress label="Einsammeln" value={0.62} />
        <Progress label="Einsammeln" value={1} />
        <Progress label="Dateien suchen" />
      </Column>
    </Stage>
  );
}

function Disclosures() {
  const unfolded = useRef<HTMLDivElement>(null);
  // The second one shows what unfolds, as after a press on its line.
  useEffect(() => {
    unfolded.current!.querySelector("details")!.open = true;
  }, []);
  return (
    <Stage title="Aufklappen">
      <Column>
        <Disclosure label="Lautstärke im Montagevideo" summary="automatisch">
          Gleicht laute und leise Aufnahmen einander an.
        </Disclosure>
        <div ref={unfolded}>
          <Disclosure label="Datei und Prüfsumme" summary="Original unverändert">
            C0002.MP4 · 1,2 GB
          </Disclosure>
        </div>
        <Disclosure label="Ohne Zusammenfassung">Nur der Inhalt.</Disclosure>
      </Column>
    </Stage>
  );
}
