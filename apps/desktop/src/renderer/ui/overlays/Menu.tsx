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
import {
  createContext,
  use,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type ToggleEvent,
} from "react";
import { flushSync } from "react-dom";
import { useCommandInfo, type Command } from "../../commands/index.ts";
import { Button, type ButtonProps, IconButton } from "../buttons/index.ts";
import { Icon, type IconName } from "../Icon.tsx";
import { Kbd } from "../textParts/index.ts";
import { cx } from "../cx.ts";
import styles from "./Menu.module.css";
import { getInvokerProps } from "./invoker.ts";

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
  /**
   * A sentence below the entries that says what one of them means before it is chosen (“Löschen nimmt den Einsatz aus
   * dem Projekt. …”). It is no entry: the keyboard passes it, and screen readers hear it as the menu's description.
   */
  note?: ReactNode;
}

/** Properties of `MenuItem`. */
export interface MenuItemProps {
  icon?: IconName;
  /** Key of the action, shown at the right edge. */
  keys?: readonly string[];
  /** Value for `aria-keyshortcuts` belonging to `keys`. */
  ariaKeys?: string;
  /** What is set now, in a word at the right edge (“TB”, “UTC+2”); read as part of the entry's name. */
  detail?: ReactNode;
  /** For an option that is on or off; the entry then shows a check mark instead of an icon. */
  checked?: boolean;
  /** For an entry that removes something: it is shown in the color of a warning. */
  isDestructive?: boolean;
  disabled?: boolean;
  /** What the entry does. The menu closes first, so a dialog opened here gets focus back to the menu's button. */
  onSelect: () => void;
  children: ReactNode;
}

/** Closes the menu an entry sits in. */
const MenuContext = createContext<() => void>(() => {});

/** Edges of its button a menu's list can line up with, each with its class in `Menu.module.css`. */
const ALIGNS = {
  /** The list starts where the button starts: the place of `.menu` itself. */
  start: undefined,
  /** The list ends where the button ends, for a button at the right edge of the window. */
  end: styles.end,
} as const satisfies Record<string, string | undefined>;

/** The ends of the list the keyboard can enter it at, each with the index of its item (`Array.prototype.at`). */
const LIST_END_INDICES = {
  /** The first item: Enter, Space and ↓ on the button. */
  first: 0,
  /** The last item: ↑ on the button. */
  last: -1,
} as const satisfies Record<string, number>;

/** An end of the list the keyboard can enter it at. */
type ListEnd = keyof typeof LIST_END_INDICES;

/** A button with a menu of actions. */
export function MenuButton(props: MenuButtonProps) {
  const menuId = useId();
  const triggerId = useId();
  const noteId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const { onTriggerKeyDown, onMenuToggle } = useKeyboardMenuEntry(menuRef, isExpanded);

  const triggerProps = {
    id: triggerId,
    variant: props.variant,
    size: props.size,
    disabled: props.disabled,
    className: props.className,
    "aria-haspopup": "menu" as const,
    "aria-expanded": isExpanded,
    onKeyDown: onTriggerKeyDown,
    ...getInvokerProps(menuId, "toggle-popover"),
  };
  const menuList = (
    <div
      id={menuId}
      ref={menuRef}
      popover="auto"
      className={cx(styles.menu, ALIGNS[props.align ?? "start"])}
      // Before the list goes, not after: the browser returns focus to the button while closing, and a screen reader
      // that reads the button then must not hear “expanded” (= „erweitert“) any more.
      onBeforeToggle={(event) => flushSync(() => setIsExpanded(event.newState === "open"))}
      onToggle={onMenuToggle}
    >
      {/* eslint-disable-next-line jsx-a11y/interactive-supports-focus -- the focus goes to the entries (roving focus), not to the menu around them */}
      <div
        role="menu"
        aria-labelledby={triggerId}
        aria-describedby={props.note ? noteId : undefined}
        onKeyDown={handleMenuKeyDown}
      >
        <MenuContext value={() => menuRef.current?.hidePopover()}>{props.children}</MenuContext>
      </div>
      {/* Outside the list: a menu holds entries only. */}
      {props.note && (
        <p id={noteId} className={styles.note}>
          {props.note}
        </p>
      )}
    </div>
  );

  // The list comes directly after its button, so the browser adds no `aria-details` between them.
  if (props.iconOnly)
    return <IconButton {...triggerProps} icon={props.icon ?? "more"} label={props.label} popup={menuList} />;
  return (
    <>
      <Button {...triggerProps} icon={props.icon} iconEnd="chevron">
        <span className={styles.current}>{props.label}</span>
      </Button>
      {menuList}
    </>
  );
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
      data-destructive={props.isDestructive || undefined}
      onClick={() => {
        close();
        props.onSelect();
      }}
      // Pointer and keyboard mark the same entry: hovering focuses it.
      onPointerMove={(event) => event.currentTarget.focus({ preventScroll: true })}
    >
      {/* A fixed slot keeps the texts aligned whether or not an entry has an icon; without any it goes (styles). */}
      <span className={styles.slot} aria-hidden="true">
        {props.checked ? <Icon name="check" /> : !checkable && props.icon && <Icon name={props.icon} />}
      </span>
      <span className={styles.text}>{props.children}</span>
      {props.detail && <small className={styles.detail}>{props.detail}</small>}
      {props.keys && (
        // The key is told to screen readers by `aria-keyshortcuts`.
        <span aria-hidden="true">
          <Kbd keys={props.keys} />
        </span>
      )}
    </button>
  );
}

/** A menu entry for a command: name, key and whether it currently applies come from `commands`. */
export function CommandMenuItem(props: { command: Command; icon?: IconName }) {
  const commandInfo = useCommandInfo(props.command);
  return (
    <MenuItem
      icon={props.icon}
      keys={commandInfo.keyParts}
      ariaKeys={commandInfo.ariaKeys}
      disabled={!commandInfo.active}
      onSelect={commandInfo.run}
    >
      {commandInfo.label}
    </MenuItem>
  );
}

/** A line between groups of entries. */
export function MenuSeparator() {
  return <hr className={styles.separator} />;
}

/**
 * Entering a menu with the keyboard: Enter, Space and ↓ on its button open it with the focus on the first entry, ↑ on
 * the last; an arrow on the button of an open menu moves the focus there. A click leaves the focus on the button.
 *
 * @param menuRef The popover that holds the list.
 * @param isExpanded Whether the menu is open.
 * @returns `onTriggerKeyDown` for the button and `onMenuToggle` for the popover.
 */
function useKeyboardMenuEntry(menuRef: RefObject<HTMLDivElement | null>, isExpanded: boolean) {
  // Set when the keyboard opens the menu: only then focus goes into the list.
  const enterAtRef = useRef<ListEnd | undefined>(undefined);
  const focusEdge = (edge: ListEnd) => getEnabledItems(menuRef.current).at(LIST_END_INDICES[edge])?.focus();
  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" || event.key === " ") enterAtRef.current = "first";
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const edge = event.key === "ArrowDown" ? "first" : "last";
    if (isExpanded) return focusEdge(edge);
    enterAtRef.current = edge;
    // The button's own toggle stays the only way the menu opens.
    event.currentTarget.click();
  };
  const onMenuToggle = (event: ToggleEvent<HTMLDivElement>) => {
    if (event.newState === "open" && enterAtRef.current) focusEdge(enterAtRef.current);
    enterAtRef.current = undefined;
  };
  return { onTriggerKeyDown, onMenuToggle };
}

/**
 * The keys inside an open menu: Tab leaves it (closing returns focus to the button, from where Tab then moves on), the
 * arrows, Home, End and a letter move the focus between its entries.
 */
function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key === "Tab") return event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const menuItems = getEnabledItems(event.currentTarget);
  const targetItem = findTargetItem(event.key, menuItems, menuItems.indexOf(document.activeElement as HTMLElement));
  if (!targetItem) return;
  event.preventDefault();
  targetItem.focus();
}

/** The entries of a menu that can be chosen, in their order. */
function getEnabledItems(menuElement: HTMLElement | null): HTMLElement[] {
  return menuElement ? [...menuElement.querySelectorAll<HTMLElement>('[role^="menuitem"]:not(:disabled)')] : [];
}

/** Which entry a key leads to from the focused one; `undefined` when the key is not one of the menu's. */
function findTargetItem(key: string, menuItems: HTMLElement[], focusedIndex: number): HTMLElement | undefined {
  if (key === "ArrowDown") return menuItems[(focusedIndex + 1) % menuItems.length];
  if (key === "ArrowUp") return menuItems[(focusedIndex - 1 + menuItems.length) % menuItems.length];
  if (key === "Home") return menuItems[0];
  if (key === "End") return menuItems.at(-1);
  if (key.length !== 1 || key === " ") return undefined;
  // A letter: the next entry that starts with it, searching on from the focused one.
  const searchOrder = [...menuItems.slice(focusedIndex + 1), ...menuItems.slice(0, focusedIndex + 1)];
  return searchOrder.find((menuItem) =>
    menuItem.textContent.trim().toLocaleLowerCase().startsWith(key.toLocaleLowerCase()),
  );
}
