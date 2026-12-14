import { spawn } from "node:child_process";
import { delimiter, dirname, join } from "node:path";

const env = { ...process.env };
const pathEntries = [dirname(process.execPath)];

// Prefer rustup's toolchain shims on Windows so this project uses the installed
// MSVC toolchain instead of a separate GNU Rust installation earlier on PATH.
if (process.platform === "win32" && env.USERPROFILE) {
  pathEntries.push(join(env.USERPROFILE, ".cargo", "bin"));
}
env.PATH = [...pathEntries, env.PATH].filter(Boolean).join(delimiter);

const cli = join(
  process.cwd(),
  "node_modules",
  "@tauri-apps",
  "cli",
  "tauri.js",
);
const child = spawn(process.execPath, [cli, ...process.argv.slice(2)], {
  env,
  stdio: "inherit",
});

child.on("error", (error) => {
  console.error(error);
  process.exitCode = 1;
});
child.on("close", (code) => {
  process.exitCode = code ?? 1;
});
