/** Says outside the overview that the export of all sessions has ended; the overview itself shows the dialog on it. */
import { useLingui } from "@lingui/react/macro";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import type { ProjectExportOutcome } from "../../shared/api.ts";
import { showToast } from "../ui/index.ts";
import { getProjectExportOutcomeTitle } from "./projectExportTexts.ts";
import { useProjectExportOutcome } from "./useProjectExport.ts";

const OVERVIEW_PATHNAME = "/overview";

/**
 * Shows a message when an export of all sessions ends while another page than the overview is open, with “Ansehen”,
 * which leads to the overview and so to the dialog. The message goes once the overview shows that dialog or the result
 * is forgotten (the dialog was closed, another export started). Call it once, in the frame.
 */
export function useProjectExportMessage(): void {
  const { t, i18n } = useLingui();
  const navigate = useNavigate();
  const isOnOverview = useLocation({ select: ({ pathname }) => pathname === OVERVIEW_PATHNAME });
  const { projectExportOutcome } = useProjectExportOutcome();
  // The result already told, in the overview or by a message: each is told once.
  const toldOutcomeRef = useRef<ProjectExportOutcome | null>(null);
  const outcomeTitle = projectExportOutcome && i18n._(getProjectExportOutcomeTitle(projectExportOutcome));
  const showLabel = t({
    comment: "Button of a message on how an export ended: leads to the overview, where a dialog says more",
    message: "Ansehen",
  });
  // Takes the message about the result away again; `null` while none stands.
  const dismissMessageRef = useRef<(() => void) | null>(null);
  // Syncs the messages with how the last export of all sessions ended.
  useEffect(() => {
    // Its “Ansehen” would lead nowhere new: the dialog is open already, or there is nothing left to show.
    if (!projectExportOutcome || isOnOverview) {
      dismissMessageRef.current?.();
      dismissMessageRef.current = null;
    }
    if (!projectExportOutcome || projectExportOutcome === toldOutcomeRef.current) return;
    toldOutcomeRef.current = projectExportOutcome;
    if (isOnOverview || !outcomeTitle) return;
    dismissMessageRef.current = showToast({
      tone: projectExportOutcome.isComplete ? "good" : "bad",
      text: `${outcomeTitle}.`,
      action: { label: showLabel, run: () => void navigate({ to: OVERVIEW_PATHNAME }) },
      persistent: true,
    });
  }, [projectExportOutcome, isOnOverview, outcomeTitle, showLabel, navigate]);
}
