import { toCSSVars } from "../../../ui/index.ts";
import styles from "./Spacer.module.css";

/**
 * Empty room below a state, so that what it opens (a menu, a list of suggestions) has space and stays inside the
 * picture.
 *
 * @param props.height The room in pixels.
 */
export function Spacer(props: { height: number }) {
  return <div className={styles.spacer} style={toCSSVars({ height: props.height })} />;
}
