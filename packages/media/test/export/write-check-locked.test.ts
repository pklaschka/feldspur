/**
 * Pre-check of the session's export folder (`packages/media/src/export/writing/write-check.ts`) with a locked file. A file of its own,
 * because the mock of `node:fs/promises` applies to all tests of a file.
 */
import { describe, expect, it, vi } from "vite-plus/test";

// Locked file (Windows: Word has it open) simulated via mock, so the test also runs as root.
vi.mock("node:fs/promises", async (orig) => ({
  ...(await orig<typeof import("node:fs/promises")>()),
  open: vi.fn(async (path: string) => {
    throw Object.assign(new Error(`EBUSY: resource busy or locked, open '${path}'`), { code: "EBUSY", path });
  }),
}));

describe("ensureWritable with a locked file", () => {
  it("reports it with its own code and the file's name", async () => {
    const { ensureWritable } = await import("../../src/export/writing/write-check.ts");
    await expect(ensureWritable(["/ziel/Tag.docx"])).rejects.toMatchObject({
      code: "media/write-check.fileOpenElsewhere",
      params: { file: "Tag.docx" },
    });
  });
});
