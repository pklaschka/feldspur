/**
 * States of the building blocks from `ui` that choose between ways: switch and segmented choice. Sample texts are made
 * up, in the words of the design mock.
 */
import { useState } from "react";
import { Segmented, SegmentedLink, SegmentedNav, Switch } from "../ui/index.ts";
import { Column, Row, Stage } from "./stage/index.ts";
import type { GalleryState } from "./states.tsx";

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
          options={["360p", "540p", "720p", "1080p"].map((resolution) => ({ value: resolution, label: resolution }))}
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
      <SegmentedNavRows />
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
        <Column width="small">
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
        </Column>
      </Row>
    </>
  );
}

/** Rows of the segmented navigation: links to places, as the tasks of the time axis use them. */
function SegmentedNavRows() {
  return (
    <>
      <Row label="As links to places, one of them shown">
        <SegmentedNav label="Aufgabe">
          <SegmentedLink href="#clocks" label="Uhren" count={2} />
          <SegmentedLink href="#diary" label="Tagebuch" count={3} aria-current="page" />
          <SegmentedLink href="#decisions" label="Zu entscheiden" count={2} />
        </SegmentedNav>
      </Row>
      <Row label="As links, none marked while something else stands in their place">
        <SegmentedNav label="Aufgabe, beim Anhören">
          <SegmentedLink href="#clocks" label="Uhren" count={2} aria-current="page" isCurrent={false} />
          <SegmentedLink href="#diary" label="Tagebuch" count={3} />
          <SegmentedLink href="#decisions" label="Zu entscheiden" count={2} />
        </SegmentedNav>
      </Row>
    </>
  );
}

/** The states of switch and segmented choice. */
export const UI_CHOICES: readonly GalleryState[] = [
  { id: "ui-switch", group: "ui", title: "Switch and segmented choice", render: () => <Switches /> },
];
