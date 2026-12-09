import esbuild from "esbuild";
import { mkdir, readdir, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const testsDir = path.join(root, "tests");
const outdir = path.join(root, "dist-tests");

await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

const entries = (await readdir(testsDir, { withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name.endsWith(".test.ts"))
  .map((entry) => path.join(testsDir, entry.name));

await esbuild.build({
  entryPoints: entries,
  outdir,
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "es2018",
  sourcemap: "inline",
  alias: {
    obsidian: path.join(testsDir, "mocks", "obsidian.ts"),
  },
  logLevel: "info",
});
