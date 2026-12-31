/**
 * The application menu in the main process (`apps/desktop/src/main/window/menu.ts`): what the UI sends becomes Electron's
 * menu, and choosing an entry reports the command back.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import type { AppMenu } from "../../../src/shared/api/index.ts";

type Item = {
  label?: string;
  role?: string;
  type?: string;
  accelerator?: string;
  enabled?: boolean;
  click?: () => void;
};

const built = vi.hoisted(() => ({ template: [] as unknown[], sent: [] as unknown[][], zoom: [] as number[] }));

const MENUS: AppMenu[] = [
  {
    label: "Bearbeiten",
    role: "editMenu",
    entries: [
      { kind: "command", id: "app.undo", label: "Rückgängig", accelerator: "CmdOrCtrl+Z", enabled: true },
      { kind: "command", id: "app.cite", label: "Feldspur zitieren", enabled: false },
      { kind: "separator" },
      { kind: "role", role: "copy", label: "Kopieren" },
      { kind: "role", role: "resetZoom", label: "Originalgröße" },
    ],
  },
];

vi.mock("electron", () => ({
  app: { isPackaged: true },
  Menu: {
    buildFromTemplate: (template: unknown[]) => template,
    setApplicationMenu: (menu: unknown[]) => (built.template = menu),
  },
}));
vi.mock("../../../src/main/window/main-window.ts", () => ({
  getMainWindow: () => ({
    webContents: {
      send: (...args: unknown[]) => built.sent.push(args),
      setZoomLevel: (level: number) => built.zoom.push(level),
    },
  }),
}));

const { getMenuTemplate, setAppMenu } = await import("../../../src/main/window/menu.ts");

describe("application menu", () => {
  const actions = { runCommand: vi.fn(), resetZoom: vi.fn() };

  it("shows a command with its key and state, but leaves the key to the window", () => {
    const [undo, cite] = getItems(getMenuTemplate(MENUS, actions, false));
    expect(undo).toMatchObject({
      label: "Rückgängig",
      accelerator: "CmdOrCtrl+Z",
      registerAccelerator: false,
      enabled: true,
    });
    expect(cite).toMatchObject({ label: "Feldspur zitieren", accelerator: undefined, enabled: false });
  });

  it("choosing a command reports its id", () => {
    getItems(getMenuTemplate(MENUS, actions, false))[0]!.click?.();
    expect(actions.runCommand).toHaveBeenCalledWith("app.undo");
  });

  it("hands roles to the system under the UI's name", () => {
    const [, , line, copy] = getItems(getMenuTemplate(MENUS, actions, false));
    expect(line).toEqual({ type: "separator" });
    expect(copy).toEqual({ role: "copy", label: "Kopieren" });
  });

  it("resets the zoom itself, without the key that opens the overview", () => {
    const reset = getItems(getMenuTemplate(MENUS, actions, false))[4]!;
    expect(reset.role).toBeUndefined();
    expect(reset.accelerator).toBeUndefined();
    reset.click?.();
    expect(actions.resetZoom).toHaveBeenCalledOnce();
  });

  it("drops what it does not know: the window's message is not trusted", () => {
    const strange = [
      {
        label: "X",
        role: "fileMenu",
        entries: [{ kind: "role", role: "toggleDevTools", label: "Tools" }, { kind: "other" }],
      },
    ] as unknown as AppMenu[];
    const [menu] = getMenuTemplate(strange, actions, false) as { role?: string; submenu: Item[] }[];
    expect(menu?.role).toBeUndefined();
    expect(menu?.submenu).toEqual([]);
  });

  it("adds reload and developer tools only outside the packaged app", () => {
    expect(getMenuTemplate(MENUS, actions, false)).toHaveLength(1);
    const development = getMenuTemplate(MENUS, actions, true).at(-1) as { submenu: Item[] };
    expect(development.submenu.map((item) => item.role)).toEqual(["reload", "toggleDevTools"]);
  });

  it("sets the menu and sends the chosen command and the zoom to the window", () => {
    setAppMenu(MENUS);
    const [undo, , , , reset] = getItems(built.template);
    undo!.click?.();
    reset!.click?.();
    expect(built.sent).toEqual([["menu:command", "app.undo"]]);
    expect(built.zoom).toEqual([0]);
  });
});

function getItems(template: unknown[], menu = 0) {
  return (template[menu] as { submenu: Item[] }).submenu;
}
