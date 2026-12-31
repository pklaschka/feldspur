/**
 * Runs the walks through the built desktop app (`test/e2e/*.e2e.ts`) one after the other, each in a process of its own, and
 * stops at the first that fails. Every file named `*.e2e.ts` in this folder takes part; a new walk needs no entry
 * anywhere.
 *
 *   vp run e2e                           (builds the app first; Linux without a display: xvfb-run -a …)
 *   FELDSPUR_E2E_SHARD=2/2 …             only the second of two parts of the walks (the CI spreads them over two jobs)
 */
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";

/** The walk that runs first: it shows soonest whether the app starts at all. */
const FIRST_WALK = "smoke.e2e.ts";

const shard = getShard();
const walks = getWalks().filter((_, position) => position % shard.count === shard.index - 1);
for (const walk of walks) {
  console.log(`\n▶ ${walk}`);
  execFileSync("vpx", [`test/e2e/${walk}`], { stdio: "inherit", shell: process.platform === "win32" });
}
const part = shard.count > 1 ? ` (part ${shard.index} of ${shard.count})` : "";
console.log(`\ne2e ok: ${walks.length} walks${part}`);

/** The part of the walks this run takes: `index` of `count` parts, counted from 1. Without the variable, all. */
function getShard(): { index: number; count: number } {
  const value = process.env.FELDSPUR_E2E_SHARD;
  if (!value) return { index: 1, count: 1 };
  const [index, count] = value.split("/").map(Number);
  if (!Number.isInteger(index) || !Number.isInteger(count) || index! < 1 || index! > count!)
    throw new Error(`FELDSPUR_E2E_SHARD is “${value}”, expected for example 2/2`);
  return { index: index!, count: count! };
}

/** All walks in this folder, the smoke test first, the others by name. */
function getWalks(): string[] {
  const found = readdirSync(import.meta.dirname)
    .filter((name) => name.endsWith(".e2e.ts"))
    .sort();
  if (!found.includes(FIRST_WALK)) throw new Error(`${FIRST_WALK} is missing in ${import.meta.dirname}`);
  return [FIRST_WALK, ...found.filter((name) => name !== FIRST_WALK)];
}
