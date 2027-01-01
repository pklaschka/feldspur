/**
 * States of the form controls from `ui`: field with label, hint and error,
 * text, choice from a list, checkbox, radio buttons, time-of-day field and tag field. Sample texts are made up.
 */
import { useState } from "react";
import {
  Checkbox,
  PlainTimeInput,
  Field,
  FilterChips,
  RadioGroup,
  Select,
  Sheet,
  Slider,
  TagInput,
  TextArea,
  TextInput,
} from "../../ui/index.ts";
import { SOURCE_KIND_ICON } from "../../platform/index.ts";
import { Column, StageRow, Stage } from "../stage/index.ts";
import type { GalleryState } from "../galleryState.ts";

/** The states of the form controls, in the order of the overview. */
export const UI_FIELDS: readonly GalleryState[] = [
  { id: "ui-field", group: "ui", title: "Field: text, select, hint, error", render: () => <TextFields /> },
  { id: "ui-choice", group: "ui", title: "Checkbox, radio group and filter chips", render: () => <Choices /> },
  { id: "ui-slider", group: "ui", title: "Slider: one value on a stretch", render: () => <Sliders /> },
  { id: "ui-plain-time-tags", group: "ui", title: "Time field and tag field", render: () => <PlainTimeAndTags /> },
];

function TextFields() {
  const [title, setTitle] = useState("Wochenmarkt, zweiter Besuch");
  const [zone, setZone] = useState("Europe/Berlin");
  return (
    <Stage title="Feld">
      <Sheet heading="Einsatzdaten">
        <Column width="narrow">
          <Field label="Titel">
            <TextInput value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field label="Ort" hint="Steht in der Kopfzeile des Einsatztranskripts.">
            <TextInput placeholder="z. B. Marktplatz" />
          </Field>
          <Field label="Datum" error="„12.3.“ ist kein Datum. Schreib es als Tag, Monat und Jahr: 12.03.2026.">
            <TextInput defaultValue="12.3." />
          </Field>
          <Field label="Zeitzone">
            <Select value={zone} onChange={(event) => setZone(event.target.value)}>
              <option>Europe/Berlin</option>
              <option>Europe/Lisbon</option>
              <option>America/New_York</option>
            </Select>
          </Field>
          <Field label="Beschreibung" hint="Ein, zwei Sätze für das Begleitprotokoll.">
            <TextArea defaultValue="Zweiter Besuch am Samstag, diesmal mit zwei Kameras und dem Audiorekorder am Stand." />
          </Field>
          <Field label="Gesperrt">
            <TextInput disabled defaultValue="Wird aus dem Projekt übernommen" />
          </Field>
        </Column>
      </Sheet>
      <Sheet heading="Beschriftung links, wie in „Projekt und Datensatz“">
        <Column width="medium">
          <Field layout="row" label="Ordner" hint="Jeder Einsatz bekommt darin einen Unterordner mit Datum und Namen.">
            <TextInput defaultValue="~/Forschung/Stadtteilmärkte-Ausgabe" />
          </Field>
          <Field layout="row" label="Lizenz">
            <Select defaultValue="CC BY 4.0">
              <option>CC BY 4.0</option>
              <option>CC BY-SA 4.0</option>
              <option>Keine Angabe</option>
            </Select>
          </Field>
        </Column>
      </Sheet>
    </Stage>
  );
}

function Sliders() {
  const [zoom, setZoom] = useState(30);
  return (
    <Stage title="Regler">
      <StageRow label="Slider: with an icon, plain">
        <Slider label="Zeitachse vergrößern" icon="zoom" min={0} max={100} step={1} value={zoom} onChange={setZoom} />
        <Slider label="Lautstärke" min={0} max={100} step={5} value={zoom} onChange={setZoom} />
      </StageRow>
    </Stage>
  );
}

function Choices() {
  const [viewer, setViewer] = useState(true);
  const [crate, setCrate] = useState(false);
  const [cut, setCut] = useState("realtime");
  const [session, setSession] = useState("all");
  return (
    <Stage title="Kästchen und Auswahl">
      <StageRow label="Filter chips: one chosen, wrapping in a narrow column" column>
        <Column width="narrow">
          <FilterChips
            label="Einsatz"
            value={session}
            onChange={setSession}
            chips={[
              { value: "all", label: "Alle Einsätze" },
              { value: "s1", label: "14.09. Wochenmarkt" },
              { value: "s2", label: "10.09. Vorstandssitzung" },
              { value: "s3", label: "21.09. Nachgespräch im Elefantenhaus" },
            ]}
          />
        </Column>
      </StageRow>
      <TonedFilterChips />
      <StageRow label="Checkbox: on, off, always on, always off, not available" column>
        <Checkbox checked={viewer} onChange={setViewer}>
          Viewer
        </Checkbox>
        <Checkbox checked={crate} onChange={setCrate}>
          Metadaten für Archive (RO-Crate)
        </Checkbox>
        <Checkbox checked onChange={() => {}} locked>
          Einsatztranskript und Begleitprotokoll
        </Checkbox>
        <Checkbox checked={false} onChange={() => {}} locked>
          Einsatz ohne Material
        </Checkbox>
        <Checkbox checked={false} onChange={() => {}} disabled>
          Schnittliste für DaVinci Resolve
        </Checkbox>
      </StageRow>
      <RadioGroup
        legend="Schnitt des Montagevideos"
        value={cut}
        onChange={setCut}
        choices={[
          { value: "realtime", label: "Echtzeit", description: "Das Video läuft so lang wie der Einsatz." },
          {
            value: "episodes",
            label: "Nach Episoden",
            description: "Zwischenzeiten ohne Material fallen weg.",
          },
        ]}
      />
      <CardChoices />
    </Stage>
  );
}

/** Filter chips for every kind of file and two with a tone, as above the files in the room “Material”. */
function TonedFilterChips() {
  const [fileFilter, setFileFilter] = useState("all");
  return (
    <StageRow
      label="Filter chips for kinds of files, and with tones: a state that waits for a look, one that failed"
      column
    >
      <FilterChips
        label="Dateien filtern"
        value={fileFilter}
        onChange={setFileFilter}
        chips={[
          { value: "all", label: "Alle 24" },
          { value: "video", label: "Video 4", sourceKind: "video", icon: SOURCE_KIND_ICON.video },
          { value: "audio", label: "Ton 2", sourceKind: "audio", icon: SOURCE_KIND_ICON.audio },
          { value: "photo", label: "Fotos 14", sourceKind: "photo", icon: SOURCE_KIND_ICON.photo },
          { value: "diary", label: "Tagebuch 3", sourceKind: "diary", icon: SOURCE_KIND_ICON.diary },
          { value: "other", label: "Weiteres 1", sourceKind: "other", icon: SOURCE_KIND_ICON.other },
          { value: "untimed", label: "ohne Uhrzeit 1", tone: "warn" },
          { value: "originalMissing", label: "Original fehlt 2", tone: "bad" },
        ]}
      />
    </StageRow>
  );
}

/** `RadioGroup` with `appearance="cards"`: each choice framed, the chosen one tinted. */
function CardChoices() {
  const [cut, setCut] = useState("realtime");
  return (
    <RadioGroup
      appearance="cards"
      legend="Welche Uhrzeit gilt? (as cards)"
      value={cut}
      onChange={setCut}
      choices={[
        {
          value: "realtime",
          label: "Dateiname: Beginn 10:24:12",
          description: "dann bleibt V-03, wo es jetzt liegt",
        },
        {
          value: "episodes",
          label: "Metadaten: Beginn 10:31:40",
          description: "dann rückt V-03 um 7:28 Min. nach hinten",
        },
      ]}
    />
  );
}

function PlainTimeAndTags() {
  const [noted, setNoted] = useState("10:36");
  const [exact, setExact] = useState("10:36:04");
  const [wrong, setWrong] = useState("25:00");
  const [tags, setTags] = useState<string[]>(["Wochenmarkt", "Stadtteil", "teilnehmende Beobachtung"]);
  const [none, setNone] = useState<string[]>([]);
  return (
    <Stage title="Uhrzeit und Schlagworte">
      <StageRow label="Time field: minutes, with seconds, not a time">
        <Field label="Notiert um">
          <PlainTimeInput value={noted} onChange={setNoted} />
        </Field>
        <Field label="Im Video zu sehen">
          <PlainTimeInput seconds value={exact} onChange={setExact} />
        </Field>
        <Field label="Uhr des Geräts" error="Diese Uhrzeit gibt es nicht.">
          <PlainTimeInput value={wrong} onChange={setWrong} />
        </Field>
      </StageRow>
      <Column width="narrow">
        <Field label="Schlagworte" hint="Enter oder Komma schließt ein Schlagwort ab.">
          <TagInput value={tags} onChange={setTags} />
        </Field>
        <Field label="Schlagworte, noch leer">
          <TagInput value={none} onChange={setNone} placeholder="wie im Projekt: Wochenmarkt, Stadtteil" />
        </Field>
      </Column>
    </Stage>
  );
}
