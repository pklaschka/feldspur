/**
 * States of the building blocks from `ui` that choose between ways: switch and segmented choice. Sample texts are made
 * up, in the words of the design mock.
 */
import { useState } from "react";
import { Segmented, SegmentedLink, SegmentedNav, Switch } from "../../ui/index.ts";
import { Column, StageRow, Stage } from "../stage/index.ts";
import type { GalleryState } from "../galleryState.ts";

/** The states of switch and segmented choice. */
export const UI_CHOICES: readonly GalleryState[] = [
  { id: "ui-switch", group: "ui", title: "Switch and segmented choice", render: () => <Switches /> },
];

function Switches() {
  const [tracks, setTracks] = useState(true);
  const [episodes, setEpisodes] = useState(false);
  return (
    <Stage title="Umschalter">
      <StageRow label="Switch: on, off, locked" column>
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
      </StageRow>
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
      <StageRow label="Segmented choice">
        <Segmented
          label="Auflösung"
          value={resolution}
          onChange={setResolution}
          choices={["360p", "540p", "720p", "1080p"].map((resolution) => ({ value: resolution, label: resolution }))}
        />
      </StageRow>
      <StageRow label="With counts">
        <Segmented
          label="Aufgabe"
          value={task}
          onChange={setTask}
          choices={[
            { value: "clocks", label: "Uhren", count: 2 },
            { value: "diary", label: "Tagebuch", count: 3 },
            { value: "decide", label: "Zu entscheiden", count: 2 },
          ]}
        />
      </StageRow>
      <SegmentedNavRows />
      <StageRow label="Small, with a choice that is not available">
        <Segmented
          size="sm"
          label="Seiten"
          value={side}
          onChange={setSide}
          choices={[
            { value: "both", label: "Beide Seiten" },
            { value: "left", label: "Links" },
            { value: "right", label: "Rechts", disabled: true },
          ]}
        />
      </StageRow>
      <StageRow label="Full width" column>
        <Column width="small">
          <Segmented
            fill
            label="Qualität"
            value="balanced"
            onChange={() => {}}
            choices={[
              { value: "small", label: "Klein" },
              { value: "balanced", label: "Ausgewogen" },
              { value: "high", label: "Hoch" },
            ]}
          />
        </Column>
      </StageRow>
    </>
  );
}

/** Rows of the segmented navigation: links to places, as the tasks of the time axis use them. */
function SegmentedNavRows() {
  return (
    <>
      <StageRow label="As links to places, one of them shown">
        <SegmentedNav label="Aufgabe">
          <SegmentedLink href="#clocks" label="Uhren" count={2} />
          <SegmentedLink href="#diary" label="Tagebuch" count={3} aria-current="page" />
          <SegmentedLink href="#decisions" label="Zu entscheiden" count={2} />
        </SegmentedNav>
      </StageRow>
      <StageRow label="As links, none marked while something else stands in their place">
        <SegmentedNav label="Aufgabe, beim Anhören">
          <SegmentedLink href="#clocks" label="Uhren" count={2} aria-current="page" isCurrent={false} />
          <SegmentedLink href="#diary" label="Tagebuch" count={3} />
          <SegmentedLink href="#decisions" label="Zu entscheiden" count={2} />
        </SegmentedNav>
      </StageRow>
    </>
  );
}
