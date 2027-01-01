/** The blocks of a montage ID after its prefix: `FS-53SQ-NM6H-MSXX` → `53SQ`, `NM6H`, `MSXX`. */
export function getMontageIdBlocks(montageId: string) {
  return montageId.split("-").slice(1);
}
