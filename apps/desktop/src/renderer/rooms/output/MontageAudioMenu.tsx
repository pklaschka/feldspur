import { Trans, useLingui } from "@lingui/react/macro";
import type { ExportDefaults } from "../../../shared/api.ts";
import { MenuButton, MenuItem } from "../../ui/index.ts";

/**
 * The menu behind “Ton ändern” in the video settings: two entries that can be ticked, “Ton aller Geräte mischen”
 * (off: only the main source is heard) and “Zusätzlich eine Tonspur je Gerät”. A choice saves at once.
 */
export function MontageAudioMenu(props: {
  exportDefaults: Pick<ExportDefaults, "mixAudio" | "deviceTracks">;
  onChangeExportDefaults: (patch: Partial<ExportDefaults>) => void;
}) {
  const { t } = useLingui();
  const { mixAudio, deviceTracks } = props.exportDefaults;
  return (
    <MenuButton
      label={t({
        comment: "Room “Ausgabe”, video settings: opens the menu with the two sound settings",
        message: "Ton ändern",
      })}
      variant="ghost"
      size="sm"
    >
      <MenuItem checked={mixAudio} onSelect={() => props.onChangeExportDefaults({ mixAudio: !mixAudio })}>
        <Trans comment="Room “Ausgabe”, menu “Ton ändern”: entry that can be ticked">Ton aller Geräte mischen</Trans>
      </MenuItem>
      <MenuItem checked={deviceTracks} onSelect={() => props.onChangeExportDefaults({ deviceTracks: !deviceTracks })}>
        <Trans comment="Room “Ausgabe”, menu “Ton ändern”: entry that can be ticked">
          Zusätzlich eine Tonspur je Gerät
        </Trans>
      </MenuItem>
    </MenuButton>
  );
}
