/**
 * Sheet (= „Blatt“, DESIGN.md “Cards / Containers”): a paper surface on the sage ground, on which one works and
 * reads. No sheet inside a sheet; what needs structure inside gets a heading or a line.
 */
import { useId, type ComponentProps, type ReactNode } from "react";
import { cx } from "../cx.ts";
import styles from "./Sheet.module.css";

/** Properties of `Sheet`. */
export interface SheetProps {
  /** Heading of the sheet; the sheet is then a named region. */
  heading?: ReactNode;
  /** One or two sentences below the heading on what the sheet is for. */
  description?: ReactNode;
  /** Controls at the top right, next to the heading. */
  actions?: ReactNode;
  /** Explanatory box: sits on the second paper tone and casts no shadow; its heading is small and in capitals. */
  quiet?: boolean;
  /**
   * The content runs to the sheet's edges, such as a table whose lines reach from side to side. The head keeps its
   * room; the content brings its own.
   */
  flush?: boolean;
  /**
   * Handlers and `data-` attributes for the sheet's own element, for a sheet that is more than a surface: one that
   * takes a drop, for example.
   */
  sectionProps?: Omit<ComponentProps<"section">, "className" | "children" | "aria-labelledby">;
  className?: string;
  children?: ReactNode;
}

/** A paper surface with an optional heading. */
export function Sheet(props: SheetProps) {
  const headingId = useId();
  return (
    <section
      {...props.sectionProps}
      aria-labelledby={props.heading ? headingId : undefined}
      data-quiet={props.quiet || undefined}
      data-flush={props.flush || undefined}
      className={cx(styles.sheet, props.className)}
    >
      {(props.heading || props.actions) && (
        <header className={styles.header}>
          <div className={styles.titles}>
            {props.heading && (
              <h2 id={headingId} className={styles.heading}>
                {props.heading}
              </h2>
            )}
            {props.description && <p className={styles.description}>{props.description}</p>}
          </div>
          {props.actions && <div className={styles.actions}>{props.actions}</div>}
        </header>
      )}
      {props.children}
    </section>
  );
}
