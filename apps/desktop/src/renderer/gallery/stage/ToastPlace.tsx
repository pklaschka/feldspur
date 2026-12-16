import styles from "./ToastPlace.module.css";

/**
 * The place of the messages (`ToastRegion`), as the main area of the frame gives it in the app: an empty line that
 * names itself `--toast-place`, so the messages stand below what lies above it and cover nothing.
 */
export function ToastPlace() {
  return <div className={styles.toastPlace} />;
}
