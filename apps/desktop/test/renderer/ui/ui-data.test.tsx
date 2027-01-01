// @vitest-environment happy-dom
/**
 * The building blocks for lists and layout (`apps/desktop/src/renderer/ui`): what a table and a scrolling list tell a
 * screen reader, how the handle of a side panel answers to keys and dragging, and when a place “settles”.
 */
import { useRef } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { Resizer, ScrollList, Table, useSettle } from "../../../src/renderer/ui/index.ts";
import { interact, mount } from "./ui-render.tsx";

let mounted: Awaited<ReturnType<typeof mount>> | undefined;

afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
});

describe("Table", () => {
  const rows = (
    <tbody>
      <tr>
        <th scope="row">Zoom H5</th>
        <td data-align="end">37</td>
      </tr>
    </tbody>
  );

  it("is a table with a caption; it is no region as long as it does not scroll", async () => {
    const host = await show(<Table caption="Geräte dieses Einsatzes">{rows}</Table>);
    expect(host.querySelector("table > caption")?.textContent).toBe("Geräte dieses Einsatzes");
    expect(host.querySelector("[role=region]")).toBeNull();
    expect(host.querySelector("[tabindex]")).toBeNull();
  });

  it("with a fixed height it is a region named by its caption, and no stop for the keyboard while everything fits", async () => {
    const host = await show(
      <Table caption="Dateien vom Zoom H5" captionHidden maxHeight="11rem">
        {rows}
      </Table>,
    );
    const region = host.querySelector<HTMLElement>("[role=region]")!;
    expect(region.hasAttribute("tabindex")).toBe(false);
    expect(document.getElementById(region.getAttribute("aria-labelledby")!)?.textContent).toBe("Dateien vom Zoom H5");
    expect(host.querySelector("caption")?.hasAttribute("data-visually-hidden")).toBe(true);
  });
});

describe("Scrolling list", () => {
  it("is a named group, and no stop for the keyboard while everything fits", async () => {
    const host = await show(
      <ScrollList label="Gefundene Dateien" maxHeight="12rem">
        <ul />
      </ScrollList>,
    );
    const list = host.querySelector<HTMLElement>("[role=group]")!;
    expect(list.getAttribute("aria-label")).toBe("Gefundene Dateien");
    expect(list.hasAttribute("tabindex")).toBe(false);
  });

  it("is a stop for the keyboard as soon as it scrolls, so the keyboard can scroll it", async () => {
    // Given: a list whose content is higher than the list itself
    const heights = vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(400);
    const host = await show(
      <ScrollList label="Gefundene Dateien" maxHeight="12rem">
        <ul />
      </ScrollList>,
    );
    expect(host.querySelector<HTMLElement>("[role=group]")!.tabIndex).toBe(0);
    heights.mockRestore();
  });
});

describe("Resizer", () => {
  const renderResizer = (value: number, onChange: (width: number) => void, panel: "start" | "end" = "start") => (
    <Resizer
      label="Breite der Einsatzliste"
      panel={panel}
      value={value}
      min={160}
      max={420}
      initial={240}
      onChange={onChange}
    />
  );
  const press = (target: Element, key: string, shiftKey = false) =>
    interact(() =>
      target.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true })),
    );

  it("is a separator with a value that the keyboard can reach", async () => {
    const host = await show(renderResizer(240, () => {}));
    const handle = host.querySelector<HTMLElement>("[role=separator]")!;
    expect(handle.tabIndex).toBe(0);
    expect(handle.getAttribute("aria-label")).toBe("Breite der Einsatzliste");
    expect(["aria-valuenow", "aria-valuemin", "aria-valuemax"].map((name) => handle.getAttribute(name))).toEqual([
      "240",
      "160",
      "420",
    ]);
  });

  it.each`
    panel      | key             | shift    | from   | width        | scenario
    ${"start"} | ${"ArrowRight"} | ${false} | ${240} | ${256}       | ${"→ widens a panel on the left"}
    ${"start"} | ${"ArrowLeft"}  | ${true}  | ${240} | ${176}       | ${"Shift ← narrows in a larger step"}
    ${"end"}   | ${"ArrowLeft"}  | ${false} | ${240} | ${256}       | ${"← widens a panel on the right"}
    ${"start"} | ${"ArrowLeft"}  | ${true}  | ${200} | ${160}       | ${"never narrower than the smallest width"}
    ${"start"} | ${"Home"}       | ${false} | ${240} | ${160}       | ${"Home: narrowest"}
    ${"start"} | ${"End"}        | ${false} | ${240} | ${420}       | ${"End: widest"}
    ${"start"} | ${"End"}        | ${false} | ${420} | ${undefined} | ${"already widest: nothing is reported"}
    ${"start"} | ${"a"}          | ${false} | ${240} | ${undefined} | ${"other keys are not the handle's"}
  `("$scenario", async ({ panel, key, shift, from, width }) => {
    const onChange = vi.fn();
    const host = await show(renderResizer(from, onChange, panel));
    await press(host.querySelector("[role=separator]")!, key, shift);
    if (width === undefined) expect(onChange).not.toHaveBeenCalled();
    else expect(onChange).toHaveBeenCalledWith(width);
  });

  it("dragging follows the pointer from where it was pressed; a double click sets the width back", async () => {
    // Given: a handle at 300 px
    const onChange = vi.fn();
    const host = await show(renderResizer(300, onChange));
    const handle = host.querySelector<HTMLElement>("[role=separator]")!;
    handle.setPointerCapture = vi.fn();
    const movePointer = (type: string, clientX: number) =>
      interact(() =>
        handle.dispatchEvent(new MouseEvent(type, { clientX, button: 0, bubbles: true, cancelable: true })),
      );

    // When: pressed at 500 and moved to 540, then the panel is 40 px wider
    await movePointer("pointerdown", 500);
    await movePointer("pointermove", 540);
    expect(onChange).toHaveBeenLastCalledWith(340);
    // When: released, then moving does nothing more
    await movePointer("pointerup", 540);
    onChange.mockClear();
    await movePointer("pointermove", 600);
    expect(onChange).not.toHaveBeenCalled();
    // When: double click, then the width a fresh start has
    await movePointer("dblclick", 540);
    expect(onChange).toHaveBeenLastCalledWith(240);
  });
});

describe("“Settles”", () => {
  function Saved({ count }: { count: number }) {
    const place = useRef<HTMLParagraphElement>(null);
    useSettle(place, count);
    return <p ref={place}>Wochenmarkt</p>;
  }

  it("not when a place first appears, but every time its value changes", async () => {
    const host = await show(<Saved count={0} />);
    const place = host.querySelector("p")!;
    expect(/settle/.test(place.className)).toBe(false);
    await mounted!.update(<Saved count={0} />);
    expect(/settle/.test(place.className)).toBe(false);
    await mounted!.update(<Saved count={1} />);
    expect(/settle/.test(place.className)).toBe(true);
  });

  it("also as a place appears when asked to, and never for a value that turns to nothing", async () => {
    // Given
    function JustSynced({ offsetMs }: { offsetMs: number | null }) {
      const place = useRef<HTMLParagraphElement>(null);
      useSettle(place, offsetMs, true);
      return <p ref={place}>Handy</p>;
    }

    // When: the place appears with a value
    const host = await show(<JustSynced offsetMs={12_000} />);
    const place = host.querySelector("p")!;

    // Then
    expect(/settle/.test(place.className)).toBe(true);

    // When: the value turns to nothing after the place lost its settling
    place.className = "";
    await mounted!.update(<JustSynced offsetMs={null} />);

    // Then
    expect(/settle/.test(place.className)).toBe(false);
  });
});

async function show(element: Parameters<typeof mount>[0]) {
  return (mounted = await mount(element)).host;
}
