// Runs the unit tests (src/**/*.test.ts): bundled with esbuild, executed by node:test.
import { build } from "esbuild";
import { readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const tests = readdirSync(join(root, "src"), { recursive: true })
  .filter(f => f.endsWith(".test.ts"))
  .map(f => join(root, "src", f));
const outdir = join(tmpdir(), "windows-mail-dock-tests");
await build({ entryPoints: tests, outdir, bundle: true, platform: "node", format: "esm", outExtension: { ".js": ".mjs" }, logLevel: "warning" });
const files = readdirSync(outdir, { recursive: true }).filter(f => f.endsWith(".test.mjs")).map(f => join(outdir, f));
process.exit(spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" }).status ?? 1);
