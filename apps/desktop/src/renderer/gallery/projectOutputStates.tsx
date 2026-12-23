/**
 * States of the gallery for what the project as a whole says about its exports: the page “Vorgaben für die Ausgabe”.
 */
import { createOutputStandIns } from "../platform/index.ts";
import { showApp } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import type { GalleryState } from "./states.tsx";

const DEFAULTS_PAGE = "/project/output";

/** The output folder of the design, in the home folder of a made-up person. */
const OUTPUT_DIR = "/Users/testperson/Forschung/Stadtteilmärkte-Ausgabe";

/** The states of the page “Vorgaben für die Ausgabe” and of the dialogs on exporting all sessions. */
export const PROJECT_OUTPUT_STATES: readonly GalleryState[] = [
  {
    id: "output-defaults",
    design: "projekt-vorgaben",
    group: "project",
    title: "Defaults for the export: as a project is created, with an output folder",
    render: showApp(DEFAULTS_PAGE, createOutputStandIns({ exportDefaults: { outputDir: OUTPUT_DIR } })),
  },
  {
    id: "output-defaults-no-folder",
    group: "project",
    title: "Defaults for the export: no output folder yet, no montage video",
    render: showApp(
      DEFAULTS_PAGE,
      createOutputStandIns({ exportDefaults: { outputDir: null, video: false, viewer: false, realtime: false } }),
    ),
  },
  {
    id: "output-defaults-failed",
    group: "project",
    title: "Defaults for the export: they cannot be read",
    render: showApp(DEFAULTS_PAGE, {
      ...createOutputStandIns(),
      getExportDefaults: () => Promise.reject(createFailure("main/state.cannotOpen", "outside")),
    }),
  },
];
