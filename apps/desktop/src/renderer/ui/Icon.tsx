/**
 * Line icons of the UI: one stroke width, round ends, drawn on a 24 grid (DESIGN.md, “Shapes”). The same drawings as in
 * the design mock. An icon never stands alone as the only carrier of meaning: next to it is a word, or the control
 * around it carries the name (`IconButton`).
 */
import type { ReactNode } from "react";
import { cx } from "./cx.ts";
import styles from "./Icon.module.css";

/** Properties of `Icon`. */
interface IconProps {
  // generic: always read beside the element, `<Icon name="close" />`
  name: IconName;
  /**
   * For an icon beside a text that may wrap, both in a flex row with `align-items: baseline`: the icon stands in the
   * middle of the text's first line, whatever size the type has.
   */
  isCenteredOnFirstLine?: boolean;
  className?: string;
}

const PATHS = {
  video: (
    <>
      <path d="M3 7h11v10H3z" />
      <path d="m14 10 6-3v10l-6-3" />
    </>
  ),
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </>
  ),
  book: (
    <>
      <path d="M5 4h13v16H5z" />
      <path d="M9 4v16M12 8h3M12 12h3" />
    </>
  ),
  undo: (
    <>
      <path d="M4 9h10a5 5 0 0 1 0 10H8" />
      <path d="m8 5-4 4 4 4" />
    </>
  ),
  redo: (
    <>
      <path d="M20 9H10a5 5 0 0 0 0 10h6" />
      <path d="m16 5 4 4-4 4" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m20 20-4.5-4.5" />
    </>
  ),
  zoom: (
    <>
      <circle cx="11" cy="11" r="6" />
      <path d="m20 20-4.5-4.5M11 8v6M8 11h6" />
    </>
  ),
  check: <path d="m5 12 5 5 9-10" />,
  play: <path d="M7 5v14l12-7z" />,
  pause: <path d="M9 6v12M15 6v12" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </>
  ),
  folder: <path d="M3 6h6l2 3h10v10H3z" />,
  file: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v4l3 2" />
    </>
  ),
  pen: <path d="m4 20 1-4L16 5l3 3L8 19z" />,
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  chevron: <path d="m8 10 4 4 4-4" />,
  grip: <path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" />,
  anchor: (
    <>
      <circle cx="12" cy="5" r="2" />
      <path d="M12 7v13M5 13a7 7 0 0 0 14 0M9 11h6" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  warning: (
    <>
      <path d="M12 4 3 19h18z" />
      <path d="M12 10v4M12 16.5h.01" />
    </>
  ),
  headphones: (
    <>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <rect x="3" y="14" width="4" height="6" rx="1.5" />
      <rect x="17" y="14" width="4" height="6" rx="1.5" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  /** Not in the design mock: for the icon buttons that remove something at once (a transcript line). */
  trash: (
    <>
      <path d="M4 7h16M10 4h4M6 7l1 13h10l1-13" />
      <path d="M10 11v5M14 11v5" />
    </>
  ),
  enlarge: <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />,
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5H4v12h4" />
    </>
  ),
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M9 3v4M15 3v4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2" />
    </>
  ),
  shield: <path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z" />,
  rotate: <path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5" />,
  /** An eye: looking at something (the viewer). */
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  /** A clock with an arrow running back: the history of changes. */
  history: (
    <>
      <path d="M4 12a8 8 0 1 0 3-6.2L4 8" />
      <path d="M4 4v4h4M12 8v4l3 2" />
    </>
  ),
  /** A box: a package of metadata for archives. */
  box: (
    <>
      <path d="M4 8 12 4l8 4v8l-8 4-8-4z" />
      <path d="m4 8 8 4 8-4M12 12v8" />
    </>
  ),
  lock: (
    <>
      <rect x="6" y="11" width="12" height="9" rx="2" />
      <path d="M9 11V8a3 3 0 0 1 6 0v3" />
    </>
  ),
  /** Two people: the researchers of a project. */
  people: (
    <>
      <circle cx="9" cy="9" r="3.5" />
      <path d="M3 20a6 6 0 0 1 12 0M16 6a3 3 0 0 1 0 6M17 14a5 5 0 0 1 4 6" />
    </>
  ),
  /** A disk: the backups of a project. */
  disk: (
    <>
      <path d="M5 4h11l3 3v13H5z" />
      <path d="M8 4v5h7V4M8 20v-6h8v6" />
    </>
  ),
} satisfies Record<string, ReactNode>;

/** Name of a line icon. */
export type IconName = keyof typeof PATHS;

/** All icon names, for the state gallery. */
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

/**
 * A line icon in the color of the text around it. Decorative by design (`aria-hidden`): the word next to it or the name
 * of the control says what is meant.
 */
export function Icon(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx(styles.icon, props.className)}
      data-centered-on-first-line={props.isCenteredOnFirstLine || undefined}
      // The box is then lower than wide: “slice” fits the drawing to the width instead of shrinking it to the height.
      preserveAspectRatio={props.isCenteredOnFirstLine ? "xMidYMid slice" : undefined}
    >
      {PATHS[props.name]}
    </svg>
  );
}
