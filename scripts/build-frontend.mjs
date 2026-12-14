import { spawn } from "node:child_process";
import { resolve } from "node:path";

const root = process.cwd();
const tsc = resolve(root, "node_modules/typescript/bin/tsc");
const vite = resolve(root, "node_modules/vite/bin/vite.js");

function run(script, args = []) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: root,
      stdio: "inherit",
    });

    child.once("error", reject);
    child.once("close", (code) => resolveRun(code ?? 1));
  });
}

try {
  const typecheckCode = await run(tsc);
  process.exitCode =
    typecheckCode === 0 ? await run(vite, ["build"]) : typecheckCode;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
}
