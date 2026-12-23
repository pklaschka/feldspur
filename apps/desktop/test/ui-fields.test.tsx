// @vitest-environment happy-dom
/**
 * The form controls of the UI (`apps/desktop/src/renderer/ui`): that a field connects label, hint and error with its
 * control, how the time-of-day field and the tag field react to keys, and that changes are announced to screen readers in
 * one place.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { setLocale } from "../src/renderer/i18n/index.ts";
import {
  announce,
  Checkbox,
  PlainTimeInput,
  Field,
  RadioGroup,
  Select,
  TagInput,
  TextInput,
} from "../src/renderer/ui/index.ts";
import { interact, mount } from "./ui-render.tsx";

let mounted: Awaited<ReturnType<typeof mount>> | undefined;
const show = async (element: Parameters<typeof mount>[0]) => (mounted = await mount(element)).host;

/** Types into a controlled input the way React notices it. */
async function type(input: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
  await interact(() => {
    setter.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const press = (input: HTMLElement, key: string, more: KeyboardEventInit = {}) =>
  interact(() => input.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more })));

beforeEach(() => setLocale("de"));
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  document.querySelector("[data-announcer]")?.remove();
});

describe("Field", () => {
  it("connects the label with its control", async () => {
    const host = await show(
      <Field label="Titel">
        <TextInput defaultValue="Zoo" />
      </Field>,
    );
    const input = host.querySelector("input")!;
    expect(host.querySelector("label")?.getAttribute("for")).toBe(input.id);
    expect(input.getAttribute("aria-invalid")).toBe("false");
    expect(input.hasAttribute("aria-describedby")).toBe(false);
  });

  it("with hint and error: the control is invalid and described by the error first, then the hint", async () => {
    const host = await show(
      <Field label="Datum" hint="Tag, Monat, Jahr" error="„12.3.“ ist kein Datum.">
        <Select>
          <option>…</option>
        </Select>
      </Field>,
    );
    const select = host.querySelector("select")!;
    expect(select.getAttribute("aria-invalid")).toBe("true");
    const described = select.getAttribute("aria-describedby")!.split(" ");
    expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
      "„12.3.“ ist kein Datum.",
      "Tag, Monat, Jahr",
    ]);
  });
});

describe("Field with an error that appears", () => {
  const renderField = (error?: string) => (
    <Field label="Datum" error={error}>
      <TextInput defaultValue="12.3." />
    </Field>
  );

  it("is announced a moment later, since focus is in the next field by then", async () => {
    vi.useFakeTimers();
    // Given: a field without an error
    await show(renderField());
    // When: the error appears, then it is announced after a moment, not at once
    await mounted!.update(renderField("„12.3.“ ist kein Datum."));
    expect(document.querySelector("[data-announcer]")).toBeNull();
    await interact(() => vi.advanceTimersByTime(500));
    expect(document.querySelector("[data-announcer]")?.textContent).toBe("„12.3.“ ist kein Datum.");
    vi.useRealTimers();
  });

  it("is not read out of turn when it was there from the start", async () => {
    vi.useFakeTimers();
    await show(renderField("„12.3.“ ist kein Datum."));
    await interact(() => vi.advanceTimersByTime(500));
    expect(document.querySelector("[data-announcer]")).toBeNull();
    vi.useRealTimers();
  });
});

describe("Checkbox and radio group", () => {
  it("a locked checkbox is on and cannot be changed", async () => {
    const onChange = vi.fn();
    const host = await show(
      <Checkbox checked={false} onChange={onChange} locked>
        Einsatztranskript
      </Checkbox>,
    );
    const input = host.querySelector("input")!;
    expect(input.checked).toBe(true);
    expect(input.disabled).toBe(true);
  });

  it("a checkbox locked off stays off, whatever it is told, and cannot be changed", async () => {
    const host = await show(
      <Checkbox checked onChange={vi.fn()} locked="off">
        Sommerfest
      </Checkbox>,
    );
    const input = host.querySelector("input")!;
    expect(input.checked).toBe(false);
    expect(input.disabled).toBe(true);
    expect(input.dataset.locked).toBe("true");
  });

  it("a radio group is a fieldset named by its legend and reports the chosen value", async () => {
    const onChange = vi.fn();
    const host = await show(
      <RadioGroup
        legend="Schnitt"
        value="realtime"
        onChange={onChange}
        options={[
          { value: "realtime", label: "Echtzeit" },
          { value: "episodes", label: "Nach Episoden" },
        ]}
      />,
    );
    expect(host.querySelector("fieldset > legend")?.textContent).toBe("Schnitt");
    await interact(() => host.querySelectorAll<HTMLInputElement>("input")[1]!.click());
    expect(onChange).toHaveBeenCalledWith("episodes");
  });
});

describe("Time field", () => {
  it("masks what is typed and steps with the arrow keys", async () => {
    // Given: a time-of-day field whose value the test holds
    let value = "";
    const onChange = vi.fn((next: string) => (value = next));
    const render = () => <PlainTimeInput aria-label="Notiert um" value={value} onChange={onChange} />;
    const host = await show(render());
    const input = host.querySelector("input")!;

    // When: “1030” is typed, then the field reports “10:30”
    await type(input, "1030");
    expect(onChange).toHaveBeenLastCalledWith("10:30");
    await mounted!.update(render());

    // When: ↑ is pressed, then one minute on; with Shift ↓ ten minutes back
    await press(input, "ArrowUp");
    expect(onChange).toHaveBeenLastCalledWith("10:31");
    await mounted!.update(render());
    await press(input, "ArrowDown", { shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith("10:21");
  });

  it.each`
    value      | committed  | invalid
    ${"10"}    | ${"10:00"} | ${null}
    ${""}      | ${""}      | ${null}
    ${"25:00"} | ${null}    | ${"true"}
  `("on leaving with “$value”: commits $committed, invalid=$invalid", async ({ value, committed, invalid }) => {
    const onCommit = vi.fn();
    const host = await show(
      <PlainTimeInput aria-label="Notiert um" value={value} onChange={() => {}} onCommit={onCommit} />,
    );
    const input = host.querySelector("input")!;
    expect(input.getAttribute("aria-invalid")).toBe(invalid);
    await interact(() => input.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    if (committed === null) expect(onCommit).not.toHaveBeenCalled();
    else expect(onCommit).toHaveBeenCalledWith(committed);
  });
});

describe("Time field and Enter", () => {
  it("inside a form completes and reports the time, as leaving the field would", async () => {
    const onChange = vi.fn();
    const onCommit = vi.fn();
    const host = await show(
      <form onSubmit={(event) => event.preventDefault()}>
        <PlainTimeInput aria-label="Notiert um" value="930" onChange={onChange} onCommit={onCommit} />
      </form>,
    );
    await press(host.querySelector("input")!, "Enter");
    expect(onChange).toHaveBeenLastCalledWith("09:30");
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("09:30");
  });

  it("on its own keeps focus, and leaving afterwards does not report the same time twice", async () => {
    // Given: a time-of-day field outside a form that holds its value, focused
    let value = "930";
    const onCommit = vi.fn();
    const render = () => (
      <PlainTimeInput aria-label="Notiert um" value={value} onChange={(next) => (value = next)} onCommit={onCommit} />
    );
    const host = await show(render());
    const input = host.querySelector("input")!;
    input.focus();
    // When: Enter is pressed
    await press(input, "Enter");
    await mounted!.update(render());
    // Then: the time is reported and the field still has focus
    expect(onCommit).toHaveBeenCalledExactlyOnceWith("09:30");
    expect(document.activeElement).toBe(input);
    // And: leaving the field reports nothing again
    await interact(() => input.blur());
    expect(onCommit).toHaveBeenCalledTimes(1);
  });
});

describe("Tag field", () => {
  /** A tag field whose value the test holds, as a form would. */
  async function renderTagField(start: string[]) {
    let tags = start;
    const onChange = vi.fn((next: string[]) => (tags = next));
    const render = () => <TagInput aria-label="Schlagworte" value={tags} onChange={onChange} />;
    const host = await show(render());
    const sync = () => mounted!.update(render());
    return { host, input: host.querySelector("input")!, onChange, sync, tags: () => tags };
  }
  const getMarks = (host: HTMLElement) =>
    [...host.querySelectorAll("span:has(> button)")].map((mark) => mark.textContent);

  it("counts what is being typed, and Enter turns it into a mark", async () => {
    const field = await renderTagField(["Markt"]);

    // When: a word is typed, then it already counts but is no mark yet
    await type(field.input, "Stadtteil");
    await field.sync();
    expect(field.tags()).toEqual(["Markt", "Stadtteil"]);
    expect(getMarks(field.host)).toEqual(["Markt"]);

    // When: Enter is pressed, then it becomes a mark and the field is empty again
    await press(field.input, "Enter");
    await field.sync();
    expect(getMarks(field.host)).toEqual(["Markt", "Stadtteil"]);
    expect(field.input.value).toBe("");
    expect(document.querySelector("[data-announcer]")?.textContent).toBe("Stadtteil hinzugefügt");
  });

  it("a comma finishes an entry, pasted lists are split, doubles are left out", async () => {
    const field = await renderTagField(["Markt"]);
    await type(field.input, "Stadtteil; markt, teilnehmende  Beobachtung,Ha");
    await field.sync();
    expect(getMarks(field.host)).toEqual(["Markt", "Stadtteil", "teilnehmende Beobachtung"]);
    expect(field.input.value).toBe("Ha");
    expect(field.tags()).toEqual(["Markt", "Stadtteil", "teilnehmende Beobachtung", "Ha"]);
  });

  it("typing an entry that is already the last mark leaves that mark standing", async () => {
    // Given: “Markt” as the only mark
    const field = await renderTagField(["Markt"]);
    // When: “Markt” is typed again, then the mark stays and nothing is added
    await type(field.input, "Markt");
    await field.sync();
    expect(getMarks(field.host)).toEqual(["Markt"]);
    expect(field.tags()).toEqual(["Markt"]);
    // When: Enter, then the field says it is already there
    await press(field.input, "Enter");
    await field.sync();
    expect(getMarks(field.host)).toEqual(["Markt"]);
    expect(document.querySelector("[data-announcer]")?.textContent).toBe("Schon eingetragen");
  });

  it("Backspace in the empty field removes the last mark, the cross on a mark that one", async () => {
    const field = await renderTagField(["Markt", "Stadtteil", "Zoo"]);
    await press(field.input, "Backspace");
    await field.sync();
    expect(field.tags()).toEqual(["Markt", "Stadtteil"]);

    const remove = field.host.querySelector<HTMLButtonElement>("span > button")!;
    expect(remove.getAttribute("aria-label")).toBe("Markt entfernen");
    await interact(() => remove.click());
    expect(field.tags()).toEqual(["Stadtteil"]);
    expect(document.querySelector("[data-announcer]")?.textContent).toBe("Markt entfernt");
  });
});

describe("Announcements for screen readers", () => {
  it("go through ariaNotify where the platform has it", () => {
    const notify = vi.fn();
    (document as unknown as { ariaNotify?: unknown }).ariaNotify = notify;
    try {
      announce("Gespeichert");
      announce("Die Datei ließ sich nicht lesen.", "high");
      expect(notify.mock.calls).toEqual([
        ["Gespeichert", { priority: "normal" }],
        ["Die Datei ließ sich nicht lesen.", { priority: "high" }],
      ]);
      expect(document.querySelector("[data-announcer]")).toBeNull();
    } finally {
      delete (document as unknown as { ariaNotify?: unknown }).ariaNotify;
    }
  });

  it("otherwise go into one live region, assertive for what is urgent", () => {
    announce("Gespeichert");
    const region = document.querySelector("[data-announcer]")!;
    expect(region.getAttribute("aria-live")).toBe("polite");
    announce("Fehler", "high");
    expect(document.querySelectorAll("[data-announcer]")).toHaveLength(1);
    expect(region.getAttribute("aria-live")).toBe("assertive");
    expect(region.textContent).toBe("Fehler");
  });
});
