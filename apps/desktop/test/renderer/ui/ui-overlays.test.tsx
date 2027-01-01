// @vitest-environment happy-dom
/**
 * What is shown on top of the page (`apps/desktop/src/renderer/ui`): that a dialog is opened as a modal and tells when
 * it was left, how a menu answers to keys, and that a short message is listed, announced and taken away again. Placing,
 * top layer and focus return are the browser's; the state gallery checks them in Electron.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { attachHandler, defineCommands } from "../../../src/renderer/commands/index.ts";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import {
  Button,
  CommandMenuItem,
  Dialog,
  getCutTextTooltipProps,
  MenuButton,
  MenuItem,
  MenuSeparator,
  SharedTooltip,
  showToast,
  ToastRegion,
} from "../../../src/renderer/ui/index.ts";
import { interact, mount } from "./ui-render.tsx";

const COMMANDS = defineCommands("test/overlays", {
  undo: { label: { id: "test.overlays.undo", message: "Rückgängig" }, keys: ["Mod+Z"] },
  redo: { label: { id: "test.overlays.redo", message: "Wiederholen" }, keys: [] },
});

let mounted: Awaited<ReturnType<typeof mount>> | undefined;

beforeEach(() => setLocale("de"));
afterEach(() => {
  mounted?.unmount();
  mounted = undefined;
  document.querySelector("[data-announcer]")?.remove();
  vi.useRealTimers();
});

describe("Dialog", () => {
  const renderDialog = (open: boolean, onClose = () => {}, dismiss?: "any" | "esc" | "none") => (
    <Dialog
      open={open}
      onClose={onClose}
      dismiss={dismiss}
      title="Neuer Einsatz"
      description="Ein Einsatz ist ein Tag im Feld."
      actions={<Button data-autofocus>Abbrechen</Button>}
    />
  );

  it("is a modal named by its heading and described by its text", async () => {
    const host = await show(renderDialog(true));
    const element = host.querySelector("dialog")!;
    expect(element.open).toBe(true);
    expect(document.getElementById(element.getAttribute("aria-labelledby")!)?.textContent).toBe("Neuer Einsatz");
    expect(document.getElementById(element.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Ein Einsatz ist ein Tag im Feld.",
    );
    // And: the control the content marked gets the attribute the browser looks for when opening
    expect(host.querySelector("dialog button[autofocus]")?.hasAttribute("autofocus")).toBe(true);
    expect(host.querySelector("dialog h1")?.hasAttribute("autofocus")).toBe(false);
  });

  it("starts focus on its heading when the content marks no control, so the cross does not open its tooltip", async () => {
    const host = await show(<Dialog open onClose={() => {}} title="Alle Tastenkürzel" />);
    expect(host.querySelector("dialog h1")?.hasAttribute("autofocus")).toBe(true);
    expect(host.querySelectorAll("dialog [autofocus]")).toHaveLength(1);
  });

  it.each`
    dismiss      | closedby          | cross
    ${undefined} | ${"any"}          | ${true}
    ${"esc"}     | ${"closerequest"} | ${true}
    ${"none"}    | ${"none"}         | ${false}
  `("dismiss=$dismiss lets the browser close by “$closedby”, cross: $cross", async ({ dismiss, closedby, cross }) => {
    const host = await show(renderDialog(true, () => {}, dismiss));
    expect(host.querySelector("dialog")?.getAttribute("closedby")).toBe(closedby);
    expect(host.querySelector('button[aria-label="Schließen"]') !== null).toBe(cross);
  });

  it("reports when it was left, but not when the caller closes it", async () => {
    // Given: an open dialog
    const onClose = vi.fn();
    const host = await show(renderDialog(true, onClose));
    const element = host.querySelector("dialog")!;

    // When: the person leaves it (the browser closes and fires `close`), then the caller is told
    await interact(() => element.close());
    expect(onClose).toHaveBeenCalledTimes(1);
    await mounted!.update(renderDialog(false, onClose));

    // When: the caller opens and closes it by `open`, then nothing is reported
    await mounted!.update(renderDialog(true, onClose));
    expect(element.open).toBe(true);
    await mounted!.update(renderDialog(false, onClose));
    expect(element.open).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("Shared tooltip", () => {
  const FILE_NAME = "PXL_20260914_084112345_Drehkreuz_Eingang.mp4";

  // happy-dom knows neither popovers nor widths: both are stood in for, as the browser reports them.
  beforeEach(() => {
    vi.useFakeTimers();
    Object.assign(HTMLElement.prototype, {
      showPopover(this: HTMLElement) {
        this.dataset.shown = "";
      },
      hidePopover(this: HTMLElement) {
        delete this.dataset.shown;
      },
    });
    const matches = Element.prototype.matches;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: HTMLElement, selector: string) {
      if (selector === ":popover-open") return this.dataset.shown !== undefined;
      if (selector === ":focus-visible") return true;
      return matches.call(this, selector);
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
  });

  /** Shows a button around a file name that is cut or not, with the one tooltip of the window. */
  async function showFileName({ isCut }: { isCut: boolean }) {
    mounted = await mount(
      <>
        <button type="button">
          <span {...getCutTextTooltipProps(FILE_NAME)}>{FILE_NAME}</span>
        </button>
        <SharedTooltip />
      </>,
    );
    const { host } = mounted;
    const fileName = host.querySelector<HTMLElement>("[data-tooltip]")!;
    Object.defineProperties(fileName, { clientWidth: { value: 100 }, scrollWidth: { value: isCut ? 300 : 100 } });
    return {
      host,
      fileName,
      button: host.querySelector("button")!,
      getShownTooltip: () => host.querySelector("[data-shown]")?.textContent,
    };
  }

  const restPointerOn = (element: Element) =>
    interact(() => {
      element.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
      vi.runAllTimers();
    });

  it("shows a cut name whole where the pointer rests, and goes with it", async () => {
    const { fileName, getShownTooltip } = await showFileName({ isCut: true });
    await restPointerOn(fileName);
    expect(getShownTooltip()).toBe(FILE_NAME);
    await restPointerOn(document.body);
    expect(getShownTooltip()).toBeUndefined();
  });

  it("stays while its text is marked with the pointer, and goes with a press elsewhere", async () => {
    // Given: the tooltip of a name, the pointer on it, and the focus on a button
    const { host, button, fileName, getShownTooltip } = await showFileName({ isCut: true });
    await restPointerOn(fileName);
    await interact(() => button.focus());
    const tooltip = host.querySelector("[data-shown]")!;
    await restPointerOn(tooltip);

    // When: pressed on its text, which takes the focus from the button, and dragged beyond its edge
    await interact(() => {
      tooltip.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      button.blur();
    });
    await restPointerOn(document.body);
    // Then
    expect(getShownTooltip()).toBe(FILE_NAME);

    // When: let go beside it, then it goes like from any other place
    await interact(() => {
      document.body.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
      vi.runAllTimers();
    });
    expect(getShownTooltip()).toBeUndefined();

    // When: shown again and pressed elsewhere
    await restPointerOn(fileName);
    expect(getShownTooltip()).toBe(FILE_NAME);
    await interact(() => document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    // Then
    expect(getShownTooltip()).toBeUndefined();
  });

  it("waits as long as the built stylesheet says, which writes “500ms” as “.5s”", async () => {
    const { fileName, getShownTooltip } = await showFileName({ isCut: true });
    fileName.style.setProperty("--delay-interest", ".5s");
    await interact(() => {
      fileName.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }));
      vi.advanceTimersByTime(400);
    });
    expect(getShownTooltip()).toBeUndefined();
    await interact(() => vi.advanceTimersByTime(200));
    expect(getShownTooltip()).toBe(FILE_NAME);
  });

  it("shows it for the keyboard too, at the button the name stands in", async () => {
    const { button, getShownTooltip } = await showFileName({ isCut: true });
    await interact(() => button.focus());
    expect(getShownTooltip()).toBe(FILE_NAME);
    await interact(() => button.blur());
    expect(getShownTooltip()).toBeUndefined();
  });

  it.each`
    isCut
    ${true}
    ${false}
  `("shows the words of the row around the name, not the name again (cut: $isCut)", async ({ isCut }) => {
    // Given a row that names its file in full, with the name without its extension in it
    const { button, fileName, getShownTooltip } = await showFileName({ isCut });
    button.dataset.tooltip = "Rekorder/ZOOM0001.wav";
    // When the pointer rests on the name
    await restPointerOn(fileName);
    // Then the row's words are shown, as everywhere else on it
    expect(getShownTooltip()).toBe("Rekorder/ZOOM0001.wav");
  });

  it("stays away while the name is whole", async () => {
    const { fileName, getShownTooltip } = await showFileName({ isCut: false });
    await restPointerOn(fileName);
    expect(getShownTooltip()).toBeUndefined();
  });

  it("is not heard by a screen reader, which has the name already", async () => {
    const { host, fileName } = await showFileName({ isCut: true });
    await restPointerOn(fileName);
    expect(host.querySelector("[data-shown]")!.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("Menu", () => {
  const renderMenu = (onSelect = () => {}) => (
    <MenuButton label="Projekt">
      <CommandMenuItem command={COMMANDS.undo} />
      <CommandMenuItem command={COMMANDS.redo} />
      <MenuSeparator />
      <MenuItem onSelect={onSelect}>Sicherung anlegen …</MenuItem>
      <MenuItem checked onSelect={() => {}}>
        Sekunden anzeigen
      </MenuItem>
    </MenuButton>
  );
  /** The menu as the browser leaves it after its button opened it. */
  async function openMenu(host: HTMLElement) {
    const list = host.querySelector<HTMLElement>("[popover]")!;
    list.hidePopover = vi.fn();
    for (const type of ["beforetoggle", "toggle"]) {
      await interact(() =>
        list.dispatchEvent(Object.assign(new Event(type), { newState: "open", oldState: "closed" })),
      );
    }
    return list;
  }
  const getFocusedText = () => document.activeElement?.textContent;

  it("the button toggles the list and says what it opens", async () => {
    const host = await show(renderMenu());
    const trigger = host.querySelector("button")!;
    const list = host.querySelector("[popover]")!;
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    expect(trigger.getAttribute("commandfor")).toBe(list.id);
    expect(trigger.getAttribute("command")).toBe("toggle-popover");
    expect(trigger.nextElementSibling).toBe(list);
    expect(list.querySelector('[role="menu"]')?.getAttribute("aria-labelledby")).toBe(trigger.id);

    // When: the browser opens the list, then the button says so
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await openMenu(host);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("entries carry role, state and key; a command that does not apply is greyed out", async () => {
    const detach = attachHandler(COMMANDS.undo, () => {});
    const host = await show(renderMenu());
    const items = [...host.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]')];
    expect(items.map((item) => [item.getAttribute("role"), item.disabled])).toEqual([
      ["menuitem", false],
      ["menuitem", true],
      ["menuitem", false],
      ["menuitemcheckbox", false],
    ]);
    expect(items[0]!.getAttribute("aria-keyshortcuts")).toBeTruthy();
    expect(items[3]!.getAttribute("aria-checked")).toBe("true");
    expect(host.querySelector("hr")).not.toBeNull();
    await interact(detach);
  });

  it("arrow keys, Home, End and letters move through the entries that apply; Tab closes", async () => {
    // Given: an open menu in which “Wiederholen” does not apply
    const detach = attachHandler(COMMANDS.undo, () => {});
    const host = await show(renderMenu());
    const list = await openMenu(host);
    const trigger = host.querySelector("button")!;

    // When: ↓ on the button, then the first entry has focus
    await press(trigger, "ArrowDown");
    expect(getFocusedText()).toContain("Rückgängig");
    // When: ↓, then the entry that does not apply is skipped
    await press(document.activeElement!, "ArrowDown");
    expect(getFocusedText()).toBe("Sicherung anlegen …");
    // When: End, ↓ (wraps), ↑ (wraps back), Home
    await press(document.activeElement!, "End");
    expect(getFocusedText()).toBe("Sekunden anzeigen");
    await press(document.activeElement!, "ArrowDown");
    expect(getFocusedText()).toContain("Rückgängig");
    await press(document.activeElement!, "ArrowUp");
    expect(getFocusedText()).toBe("Sekunden anzeigen");
    await press(document.activeElement!, "Home");
    expect(getFocusedText()).toContain("Rückgängig");
    // When: “s” twice, then first “Sicherung …”, then “Sekunden …”
    await press(document.activeElement!, "s");
    expect(getFocusedText()).toBe("Sicherung anlegen …");
    await press(document.activeElement!, "s");
    expect(getFocusedText()).toBe("Sekunden anzeigen");
    // When: Tab, then the menu closes
    await press(document.activeElement!, "Tab");
    expect(list.hidePopover).toHaveBeenCalled();
    await interact(detach);
  });

  it("choosing an entry closes the menu and then does what the entry says", async () => {
    const order: string[] = [];
    const host = await show(renderMenu(() => order.push("selected")));
    const list = await openMenu(host);
    list.hidePopover = () => order.push("closed");
    await interact(() => host.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]')[2]!.click());
    expect(order).toEqual(["closed", "selected"]);
  });
});

describe("Messages after an action", () => {
  const getTexts = (host: HTMLElement) => [...host.querySelectorAll("[data-toast]")].map((toast) => toast.textContent);
  /** The region with the popover methods happy-dom lacks. */
  async function renderRegion() {
    const host = await show(<ToastRegion />);
    const element = host.querySelector<HTMLElement>('[role="region"]')!;
    element.showPopover = vi.fn();
    element.hidePopover = vi.fn();
    return { host, element };
  }

  it("appear in one named region, are announced, and offer their action", async () => {
    const { host, element } = await renderRegion();
    expect(element.getAttribute("aria-label")).toBe("Meldungen");
    expect(element.getAttribute("popover")).toBe("manual");

    // When: a message with “Rückgängig” is shown
    const undo = vi.fn();
    await interact(() => void showToast({ text: "Notiz gelöscht.", action: { label: "Rückgängig", run: undo } }));
    // Then: it is listed, the region opens, and screen readers hear the sentence and that there is an action
    expect(getTexts(host)).toEqual(["Notiz gelöscht.Rückgängig"]);
    expect(element.showPopover).toHaveBeenCalled();
    expect(document.querySelector("[data-announcer]")?.textContent).toBe("Notiz gelöscht. Aktion verfügbar");

    // When: “Rückgängig” is pressed, then the action runs and the message goes
    await interact(() => host.querySelector<HTMLButtonElement>("[data-toast] button")!.click());
    expect(undo).toHaveBeenCalledOnce();
    expect(getTexts(host)).toEqual([]);
  });

  it("say with an icon before the sentence what they tell: done unless told otherwise", async () => {
    const { host } = await renderRegion();
    // When: one message of each kind is shown
    await interact(() => {
      showToast({ text: "Gespeichert.", persistent: true });
      showToast({ tone: "bad", text: "Der Ordner fehlt.", persistent: true });
      showToast({ tone: "info", text: "Öffne zuerst ein Projekt.", persistent: true });
    });
    // Then: each starts with an icon, and the kind can be told from the message
    const toasts = [...host.querySelectorAll<HTMLElement>("[data-toast]")];
    expect(toasts.map((toast) => toast.dataset.tone)).toEqual(["good", "bad", "info"]);
    expect(toasts.map((toast) => toast.firstElementChild?.tagName)).toEqual(["svg", "svg", "svg"]);
    expect(new Set(toasts.map((toast) => toast.firstElementChild?.innerHTML)).size).toBe(3);
    await interact(() => {
      for (const close of host.querySelectorAll<HTMLButtonElement>('[aria-label="Meldung schließen"]')) close.click();
    });
  });

  it("go after a while, unless focus rests on them or they are meant to stay", async () => {
    vi.useFakeTimers();
    const { host } = await renderRegion();
    await interact(() => {
      showToast({ text: "Gespeichert." });
      showToast({ text: "Ordner kopiert.", persistent: true });
    });

    // When: focus rests on the first message, then it stays past its time
    const first = host.querySelector("[data-toast]")!;
    await interact(() => first.dispatchEvent(new FocusEvent("focusin", { bubbles: true })));
    await interact(() => vi.advanceTimersByTime(20_000));
    expect(getTexts(host)).toEqual(["Gespeichert.", "Ordner kopiert."]);

    // When: focus leaves and the time passes, then only the one meant to stay is left
    await interact(() => first.dispatchEvent(new FocusEvent("focusout", { bubbles: true })));
    await interact(() => vi.advanceTimersByTime(20_000));
    expect(getTexts(host)).toEqual(["Ordner kopiert."]);
    await interact(() => host.querySelector<HTMLButtonElement>('[aria-label="Meldung schließen"]')!.click());
    expect(getTexts(host)).toEqual([]);
  });

  it("never more than three at once, and none while a dialog is open", async () => {
    const { host } = await renderRegion();
    const closeCalls: Array<() => void> = [];
    await interact(() => {
      for (const text of ["eins", "zwei", "drei", "vier"]) closeCalls.push(showToast({ text, persistent: true }));
    });
    expect(getTexts(host)).toEqual(["zwei", "drei", "vier"]);

    // When: a dialog opens, then the messages wait; when it closes, they are back
    const dialog = document.body.appendChild(document.createElement("dialog"));
    await interact(() => {
      dialog.setAttribute("open", "");
      dialog.dispatchEvent(new Event("toggle"));
    });
    expect(getTexts(host)).toEqual([]);
    await interact(() => {
      dialog.remove();
      document.dispatchEvent(new Event("close"));
    });
    expect(getTexts(host)).toEqual(["zwei", "drei", "vier"]);
    await interact(() => closeCalls.forEach((dismiss) => dismiss()));
  });
});

async function show(element: Parameters<typeof mount>[0]) {
  return (mounted = await mount(element)).host;
}

function press(target: Element, key: string) {
  return interact(() => target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
}
