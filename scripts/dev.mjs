import { spawn, spawnSync } from "node:child_process";
import path from "node:path";

const hasProxy = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy"]
  .some((name) => Boolean(process.env[name]));
const supportsEnvProxy = spawnSync(process.execPath, ["--use-env-proxy", "-e", ""], {
  stdio: "ignore",
}).status === 0;
const nodeFlags = hasProxy && supportsEnvProxy ? ["--use-env-proxy"] : [];
const nextCli = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [...nodeFlags, nextCli, "dev", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: process.env,
});

child.on("error", (error) => {
  console.error("Could not start the Next.js development server.", error.message);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
