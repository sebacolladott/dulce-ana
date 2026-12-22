import { build } from "esbuild";
import { copyFile, cp, mkdir, rm } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { createHash } from "node:crypto";

import path from "node:path";

const output = process.env.PAN_BUILD_DIR || "runtime";
await mkdir(output, { recursive: true });
await build({
  entryPoints: ["index.js"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node24",
  outfile: path.join(output, "server.cjs"),
});

const nodeName = process.platform === "win32" ? "node.exe" : "node";
const nodeDestination = path.join(output, nodeName);
try {
  await copyFile(process.execPath, nodeDestination);
} catch (error) {
  if (error.code !== "EBUSY" || await hashFile(process.execPath) !== await hashFile(nodeDestination)) {
    throw error;
  }
}

async function hashFile(file) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest("hex");
}
await copyFile("print.ps1", path.join(output, "print.ps1"));
const web = path.join(output, "web");
await rm(web, { recursive: true, force: true });
await cp("../dist", web, { recursive: true });
