/**
 * Menu: a button that opens a short list of actions (“Projekt”, “⋯” on a row). Built on the platform (Modern Web
 * Guidance, “menu” and “viewport-aware-dropdowns”): the list is a `popover="auto"` that the button toggles with
 * `commandfor`; the browser closes it on Esc or a click elsewhere, returns focus to the button and places the list at
 * the button, flipping it where there is no room.
 *
 * The arrow keys are handled here, because Electron 45 does not have `focusgroup` yet: ↓ and ↑ walk through the
 * entries, Home and End jump, a letter jumps to the next entry starting with it, Tab leaves and closes. With
 * `focusgroup` in the platform, `onKeyDown` and the roles in this file go.
 *
 * No submenus: a menu that needs them is a dialog or a room of its own.
 */
import { createContext, use, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { useCommandInfo, type Command } from "../commands/index.ts";
import { Button, IconButton, type ButtonProps } from "./Button.tsx";
import { Icon, type IconName } from "./Icon.tsx";
import { Kbd } from "./Kbd.tsx";
import { cx } from "./cx.ts";
import styles from "./Menu.module.css";

/** Closes the menu an entry sits in. */
const MenuContext = createContext<() => void>(() => {});

const getEnabledItems = (menu: HTMLElement | null): HTMLElement[] =>
  menu ? [...menu.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)')] : [];

/** Which entry a key leads to from the focused one; `undefined` when the key is not one of the menu's. */
function findTarget(key: string, items: HTMLElement[], current: number): HTMLElement | undefined {
  if (key === "ArrowDown") return items[(current + 1) % items.length];
  if (key === "ArrowUp") return items[(current - 1 + items.length) % items.length];
  if (key === "Home") return items[0];
  if (key === "End") return items.at(-1);
  if (key.length !== 1 || key === " ") return undefined;
  // A letter: the next entry that starts with it, searching on from the focused one.
  const order = [...items.slice(current + 1), ...items.slice(0, current + 1)];
  return order.find((item) => item.textContent.trim().toLocaleLowerCase().startsWith(key.toLocaleLowerCase()));
}

/** Edges of its button a menu's list can line up with, each with its class in `Menu.module.css`. */
const ALIGNS = {
  /** The list starts where the button starts: the place of `.menu` itself. */
  start: undefined,
  /** The list ends where the button ends, for a button at the right edge of the window. */
  end: styles.end,
} as const satisfies Record<string, string | undefined>;

/** The ends of the list the keyboard can enter it at, each with the index of its item (`Array.prototype.at`). */
const LIST_END_INDEXES = {
  /** The first item: Enter, Space and ↓ on the button. */
  first: 0,
  /** The last item: ↑ on the button. */
  last: -1,
} as const satisfies Record<string, number>;

/** An end of the list the keyboard can enter it at. */
type ListEnd = keyof typeof LIST_END_INDEXES;

/** Properties of `MenuButton`. */
export interface MenuButtonProps {
  /** Name of the button; with `iconOnly` it is read by screen readers and shown as a tooltip. */
  label: string;
  icon?: IconName;
  /** Only the icon, such as “⋯” at the end of a row. */
  iconOnly?: boolean;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  /** Edge of the button the list lines up with; `end` for a button at the right edge of the window. */
  align?: keyof typeof ALIGNS;
  disabled?: boolean;
  /** Classes for the button, such as its width in a narrow bar. */
  className?: string;
  /** `MenuItem`, `CommandMenuItem` and `MenuSeparator`. */
  children: ReactNode;
}

/** A button with a menu of actions. */
// long-function: opening, keys and markup of one small widget share the refs; apart they would pass them around
export function MenuButton(props: MenuButtonProps) {
  const menuId = useId();
  const triggerId = useId();
  const menu = useRef<HTMLDivElement>(null);
  // Set when the keyboard opens the menu: only then focus goes into the list, a click leaves it on the button.
  const enterAt = useRef<ListEnd | undefined>(undefined);
  const [expanded, setExpanded] = useState(false);

  const focusEdge = (edge: ListEnd) => getEnabledItems(menu.current).at(LIST_END_INDEXES[edge])?.focus();
  const onTriggerKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") enterAt.current = "first";
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const edge = event.key === "ArrowDown" ? "first" : "last";
    if (expanded) return focusEdge(edge);
    enterAt.current = edge;
    // The button's own toggle stays the only way the menu opens.
    event.currentTarget.click();
  };
  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    // Tab leaves the menu: closing returns focus to the button, from where Tab then moves on.
    if (event.key === "Tab") return menu.current?.hidePopover();
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const items = getEnabledItems(menu.current);
    const target = findTarget(event.key, items, items.indexOf(document.activeElement as HTMLElement));
    if (!target) return;
    event.preventDefault();
    target.focus();
  };

  const trigger = {
    id: triggerId,
    variant: props.variant,
    size: props.size,
    disabled: props.disabled,
    className: props.className,
    "aria-haspopup": "menu" as const,
    "aria-expanded": expanded,
    onKeyDown: onTriggerKey,
    commandfor: menuId,
    command: "toggle-popover",
  };
  const list = (
    <div
      id={menuId}
      ref={menu}
      popover="auto"
      className={cx(styles.menu, ALIGNS[props.align ?? "start"])}
      // Before the list goes, not after: the browser returns focus to the button while closing, and a screen reader
      // that reads the button then must not hear “expanded” (= „erweitert“) any more.
      onBeforeToggle={(event) => flushSync(() => setExpanded(event.newState === "open"))}
      onToggle={(event) => {
        const isOpen = event.newState === "open";
        if (isOpen && enterAt.current) focusEdge(enterAt.current);
        enterAt.current = undefined;
      }}
    >
      <div role="menu" aria-labelledby={triggerId} onKeyDown={onMenuKey}>
        <MenuContext value={() => menu.current?.hidePopover()}>{props.children}</MenuContext>
      </div>
    </div>
  );

  // The list stands directly after its button, so the browser adds no `aria-details` between them.
  if (props.iconOnly) return <IconButton {...trigger} icon={props.icon ?? "more"} label={props.label} popup={list} />;
  return (
    <>
      <Button {...trigger} icon={props.icon} iconEnd="chevron">
        <span className={styles.current}>{props.label}</span>
      </Button>
      {list}
    </>
  );
}

/** Properties of `MenuItem`. */
export interface MenuItemProps {
  icon?: IconName;
  /** Key of the action, shown at the right edge. */
  keys?: string;
  /** Value for `aria-keyshortcuts` belonging to `keys`. */
  ariaKeys?: string;
  /** What is set now, in a word at the right edge (“TB”, “UTC+2”); read as part of the entry's name. */
  detail?: ReactNode;
  /** For an option that is on or off; the entry then shows a check mark instead of an icon. */
  checked?: boolean;
  disabled?: boolean;
  /** What the entry does. The menu closes first, so a dialog opened here gets focus back to the menu's button. */
  onSelect: () => void;
  children: ReactNode;
}

/** One action in a menu. */
export function MenuItem(props: MenuItemProps) {
  const close = use(MenuContext);
  const checkable = props.checked !== undefined;
  return (
    <button
      type="button"
      role={checkable ? "menuitemcheckbox" : "menuitem"}
      aria-checked={checkable ? props.checked : undefined}
      aria-keyshortcuts={props.ariaKeys}
      tabIndex={-1}
      disabled={props.disabled}
      className={styles.item}
      onClick={() => {
        close();
        props.onSelect();
      }}
      // Pointer and keyboard mark the same entry: hovering focuses it.
      onPointerMove={(event) => event.currentTarget.focus({ preventScroll: true })}
    >
      {/* A fixed slot keeps the texts aligned whether or not an entry has an icon. */}
      <span className={styles.slot} aria-hidden="true">
        {props.checked ? <Icon name="check" /> : !checkable && props.icon && <Icon name={props.icon} />}
      </span>
      <span className={styles.text}>{props.children}</span>
      {props.detail && <span className={styles.detail}>{props.detail}</span>}
      {props.keys && (
        // The key is told to screen readers by `aria-keyshortcuts`.
        <span aria-hidden="true">
          <Kbd>{props.keys}</Kbd>
        </span>
      )}
    </button>
  );
}

/** A menu entry for a command: name, key and whether it currently applies come from `commands`. */
export function CommandMenuItem(props: { command: Command; icon?: IconName }) {
  const info = useCommandInfo(props.command);
  return (
    <MenuItem icon={props.icon} keys={info.keys} ariaKeys={info.ariaKeys} disabled={!info.active} onSelect={info.run}>
      {info.label}
    </MenuItem>
  );
}

/**
 * Entries that belong together under a small heading, such as the choice of a language.
 *
 * @param props.label The heading; it also names the group for screen readers.
 */
export function MenuGroup(props: { label: string; children: ReactNode }) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId}>
      <div id={labelId} className={styles.label}>
        {props.label}
      </div>
      {props.children}
    </div>
  );
}

/** A line between groups of entries. */
export function MenuSeparator() {
  return <hr className={styles.separator} />;
}
