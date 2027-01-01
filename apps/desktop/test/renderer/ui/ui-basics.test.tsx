// @vitest-environment happy-dom
/**
 * The basic building blocks of the UI (`apps/desktop/src/renderer/ui`): what a button, a switch and a segmented choice
 * tell the keyboard and a screen reader, and that a button for a command follows the command. How they look is shown
 * by the state gallery.
 */
import { msg } from "@lingui/core/macro";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { attachHandler, defineCommands } from "../../../src/renderer/commands/index.ts";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import {
  Badge,
  Button,
  CommandButton,
  CommandIconButton,
  IconButton,
  LineClampedText,
  MiddleTruncatedText,
  Note,
  Segmented,
  Sheet,
  Switch,
} from "../../../src/renderer/ui/index.ts";
import { interact, mount } from "./ui-render.tsx";

const COMMANDS = defineCommands("test/ui", {
  undo: { label: msg`Rückgängig`, keys: ["Mod+Z"] },
  plain: { label: msg`Uhr stimmt`, keys: [] },
});

let mounted: Awaited<ReturnType<typeof mount>> | undefined;

beforeEach(() => setLocale("de"));
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
});

describe("MiddleTruncatedText", () => {
  it("holds the whole text once for screen readers and draws what is seen over it", async () => {
    const host = await show(<MiddleTruncatedText text="C0003.MP4" />);
    expect(host.textContent).toBe("C0003.MP4");
    // happy-dom measures no text, so everything fits; where it is cut is tested in truncate-middle.test.ts.
    expect(host.querySelector<HTMLElement>("[data-seen-text]")!.dataset.seenText).toBe("C0003.MP4");
  });

  it("stays empty for an empty text, such as a device without a name", async () => {
    const host = await show(<MiddleTruncatedText text="" />);
    expect(host.textContent).toBe("");
  });

  it("carries its whole text for the shared tooltip, which shows it only while it is cut, and has no `title`", async () => {
    const host = await show(<MiddleTruncatedText text="V-2" />);
    const shownText = host.querySelector<HTMLElement>("[data-tooltip]")!;
    expect(shownText.dataset.tooltip).toBe("V-2");
    expect(shownText.hasAttribute("data-tooltip-only-when-cut")).toBe(true);
    expect(host.querySelector("[title]")).toBeNull();
  });
});

describe("LineClampedText", () => {
  it("keeps the whole text in the page and hands the number of lines to its stylesheet", async () => {
    const host = await show(<LineClampedText maxLineCount={3}>Aushang am Eingang Nord</LineClampedText>);
    // happy-dom lays out no lines; that the third line ends in “…” shows in the gallery (`ui-line-clamped-text`).
    const text = host.querySelector<HTMLElement>("span")!;
    expect(text.textContent).toBe("Aushang am Eingang Nord");
    expect(text.style.getPropertyValue("--max-line-count")).toBe("3");
  });

  it("is a paragraph where the caller says so, with the caller's class beside its own", async () => {
    const host = await show(
      <LineClampedText isParagraph maxLineCount={2} className="description">
        Aushang
      </LineClampedText>,
    );
    const paragraph = host.querySelector("p")!;
    expect(paragraph.classList.contains("description")).toBe(true);
    expect(paragraph.classList).toHaveLength(2);
  });
});

describe("Button", () => {
  it("is a plain button that does not submit a form", async () => {
    const host = await show(<Button>Uhr stimmt</Button>);
    expect(host.querySelector("button")?.getAttribute("type")).toBe("button");
  });

  it.each`
    pressed      | attribute
    ${true}      | ${"true"}
    ${false}     | ${"false"}
    ${undefined} | ${null}
  `("pressed=$pressed is announced as aria-pressed=$attribute", async ({ pressed, attribute }) => {
    const host = await show(<Button pressed={pressed}>Solo</Button>);
    expect(host.querySelector("button")?.getAttribute("aria-pressed")).toBe(attribute);
  });

  it("with a tooltip that adds something is described by it", async () => {
    const host = await show(<Button tooltip="Nimmt „Quelle entfernt“ zurück">Rückgängig</Button>);
    const button = host.querySelector("button")!;
    const tooltip = host.querySelector("[popover='hint']")!;
    expect(tooltip.getAttribute("role")).toBe("tooltip");
    expect(button.getAttribute("aria-describedby")).toBe(tooltip.id);
    expect(button.getAttribute("interestfor")).toBe(tooltip.id);
  });

  it("with only an icon carries its name, and the tooltip repeating it stays hidden from screen readers", async () => {
    const host = await show(<IconButton icon="more" label="Weitere Aktionen" />);
    const button = host.querySelector("button")!;
    expect(button.getAttribute("aria-label")).toBe("Weitere Aktionen");
    expect(button.hasAttribute("aria-describedby")).toBe(false);
    // And: the browser would read a plain hint as description; an empty one says there is none
    expect(button.getAttribute("aria-description")).toBe("");
    const tooltip = host.querySelector("[popover='hint']")!;
    expect(tooltip.textContent).toBe("Weitere Aktionen");
    expect(tooltip.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("Button for a command", () => {
  it("is greyed out while nobody has attached a handler", async () => {
    const host = await show(<CommandButton command={COMMANDS.undo} />);
    const button = host.querySelector("button")!;
    expect(button.textContent).toBe("Rückgängig");
    expect(button.disabled).toBe(true);
  });

  it("runs the attached handler on click and names its key", async () => {
    // Given: a component has attached what “Rückgängig” (undo) does
    const handler = vi.fn();
    const detach = attachHandler(COMMANDS.undo, handler);
    const host = await show(<CommandIconButton command={COMMANDS.undo} icon="undo" />);
    const button = host.querySelector("button")!;

    // When: the button is clicked
    await interact(() => button.click());

    // Then: the handler ran once, and the button says which key does the same
    expect(handler).toHaveBeenCalledTimes(1);
    expect(button.getAttribute("aria-label")).toBe("Rückgängig");
    expect(button.getAttribute("aria-keyshortcuts")).toBeTruthy();
    expect(host.querySelector("kbd")?.textContent).toMatch(/Z$/);

    // When: the handler is detached, then the button is greyed out again
    await interact(detach);
    expect(button.disabled).toBe(true);
  });

  it("shows no tooltip for a command without a key", async () => {
    const host = await show(<CommandButton command={COMMANDS.plain} />);
    expect(host.querySelector("[popover]")).toBeNull();
  });
});

describe("Switch", () => {
  it("is a checkbox with the role switch and reports the new state", async () => {
    const onChange = vi.fn();
    const host = await show(
      <Switch checked={false} onChange={onChange}>
        Episoden zeigen
      </Switch>,
    );
    const input = host.querySelector("input")!;
    expect(input.getAttribute("role")).toBe("switch");
    expect(host.querySelector("label")?.textContent).toBe("Episoden zeigen");
    await interact(() => input.click());
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("Segmented choice", () => {
  const options = [
    { value: "clocks", label: "Uhren", count: 2 },
    { value: "diary", label: "Tagebuch" },
    { value: "decide", label: "Zu entscheiden", disabled: true },
  ] as const;

  it("is a named group of radio buttons with exactly one chosen", async () => {
    const host = await show(<Segmented label="Aufgabe" value="diary" onChange={() => {}} choices={options} />);
    const group = host.querySelector("[role='radiogroup']")!;
    expect(group.getAttribute("aria-label")).toBe("Aufgabe");
    const radios = [...host.querySelectorAll<HTMLInputElement>("input[type='radio']")];
    expect(radios.map((radio) => radio.checked)).toEqual([false, true, false]);
    expect(new Set(radios.map((radio) => radio.name)).size).toBe(1);
    expect(radios[2]!.disabled).toBe(true);
  });

  it("reports the value of the choice that was clicked", async () => {
    const onChange = vi.fn();
    const host = await show(<Segmented label="Aufgabe" value="diary" onChange={onChange} choices={options} />);
    await interact(() => host.querySelector<HTMLInputElement>("input[type='radio']")!.click());
    expect(onChange).toHaveBeenCalledWith("clocks");
  });
});

describe("Sheet, note and badge", () => {
  it("a sheet with a heading is a region named by it", async () => {
    const host = await show(<Sheet heading="Vorgaben für die Ausgabe">…</Sheet>);
    const section = host.querySelector("section")!;
    expect(document.getElementById(section.getAttribute("aria-labelledby")!)?.textContent).toBe(
      "Vorgaben für die Ausgabe",
    );
  });

  it("a sheet without a heading is not a named region", async () => {
    const host = await show(<Sheet>…</Sheet>);
    expect(host.querySelector("section")?.hasAttribute("aria-labelledby")).toBe(false);
  });

  it.each`
    role         | announced
    ${undefined} | ${null}
    ${"status"}  | ${"status"}
    ${"alert"}   | ${"alert"}
  `("a note announces itself only when told to (role=$role)", async ({ role, announced }) => {
    const host = await show(<Note role={role}>Gespeichert</Note>);
    expect(host.firstElementChild?.getAttribute("role")).toBe(announced);
  });

  it("a note centres its icon on the first line, whatever stands beside it", async () => {
    // The icon itself is a child of the note's flex row and is marked for centring; its style sheet does the rest (the
    // gallery shows it).
    const host = await show(<Note tone="good">Alle Originale sind da.</Note>);
    const icon = host.querySelector("svg")!;
    expect(icon.parentElement).toBe(host.firstElementChild);
    expect(icon.hasAttribute("data-centered-on-first-line")).toBe(true);
  });

  it("a badge says its state in words; its icon is decoration", async () => {
    const host = await show(
      <Badge tone="warn" icon="warning">
        Lage unsicher
      </Badge>,
    );
    expect(host.textContent).toBe("Lage unsicher");
    expect(host.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});

async function show(element: Parameters<typeof mount>[0]) {
  return (mounted = await mount(element)).host;
}
