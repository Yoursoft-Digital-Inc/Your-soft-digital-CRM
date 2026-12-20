// Strict TypeScript ratchet (#143). Runs `tsc -p tsconfig.strict.json` (strict +
// noImplicitAny over all of src) and fails on any error in a file that is not
// listed in scripts/strict-debt.json. New and already-clean files must stay
// strict; when a listed file becomes clean, the script asks for it to be removed
// so the list only shrinks.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const debt = new Set(JSON.parse(readFileSync(path.join(root, "scripts/strict-debt.json"), "utf8")));

const run = spawnSync(process.execPath, [path.join(root, "node_modules/typescript/bin/tsc"), "--noEmit", "-p", "tsconfig.strict.json"], {
  cwd: root,
  encoding: "utf8",
  maxBuffer: 64 * 1024 * 1024,
});
const lines = `${run.stdout}${run.stderr}`.split("\n").filter((line) => /^src\/.+\(\d+,\d+\): error TS/.test(line));
const filesWithErrors = new Set(lines.map((line) => line.slice(0, line.indexOf("("))));

const newErrors = lines.filter((line) => !debt.has(line.slice(0, line.indexOf("("))));
const nowClean = [...debt].filter((file) => !filesWithErrors.has(file));

if (newErrors.length) {
  console.error(`Strict TypeScript errors outside scripts/strict-debt.json (${newErrors.length}):`);
  console.error(newErrors.join("\n"));
}
if (nowClean.length) {
  console.error(`These files are now strict-clean; remove them from scripts/strict-debt.json:\n${nowClean.join("\n")}`);
}
if (newErrors.length || nowClean.length) process.exit(1);
console.log(`Strict check passed. ${debt.size} files still on the debt list (${lines.length} errors).`);
