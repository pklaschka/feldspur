/** Door of `project-lifecycle`: opening, closing and switching projects, with everything that begins and ends with one. */
export {
  type ProjectLifecycleErrors,
  autoBackup,
  closeStore,
  getLastFailedPath,
  openStore,
  reportExternalOpenError,
  takePendingExternalOpenError,
} from "./project-lifecycle.ts";
export { openProjectFromOutside, setProjectSaving, switchProject } from "./project-switch.ts";
