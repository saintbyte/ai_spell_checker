import { spawn } from "node:child_process";
import { readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

await import("./build.mjs");

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outdir = path.join(root, "dist-tests");

const files = (await readdir(outdir))
  .filter((name) => name.endsWith(".test.js"))
  .map((name) => path.join(outdir, name));

if (files.length === 0) {
  throw new Error("no test files were built");
}

await new Promise((resolve, reject) => {
  const child = spawn(process.execPath, ["--test", ...files], {
    stdio: "inherit",
  });
  child.on("error", reject);
  child.on("exit", (code) => {
    if (code === 0) {
      resolve(undefined);
    } else {
      reject(new Error(`tests failed with exit code ${code}`));
    }
  });
});
