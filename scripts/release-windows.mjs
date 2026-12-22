import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

function httpsUrl(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new Error(
      "El canal y la descarga deben usar URLs HTTPS sin credenciales.",
    );
  }
  return url;
}

const [manifestLocation, installerLocation, publicKeyFile] =
  process.argv.slice(2);
if (!manifestLocation || !installerLocation || !publicKeyFile) {
  throw new Error(
    "Uso: npm run release:windows -- <URL de latest.json> <URL del instalador> <archivo de clave pública>",
  );
}
if (process.platform !== "win32" || process.arch !== "x64") {
  throw new Error("Este comando genera el instalador de Dulce Ana para Windows x64.");
}
const endpoint = httpsUrl(manifestLocation);
const installerUrl = httpsUrl(installerLocation);
if (!process.env.TAURI_SIGNING_PRIVATE_KEY) {
  throw new Error("Definí TAURI_SIGNING_PRIVATE_KEY antes de compilar.");
}
const pubkey = (await readFile(publicKeyFile, "utf8")).trim();
if (!pubkey) throw new Error("El archivo de clave pública está vacío.");

const app = JSON.parse(await readFile("src-tauri/tauri.conf.json", "utf8"));
const installer = `${app.productName}_${app.version}_x64-setup.exe`;
const configDirectory = await mkdtemp(path.join(tmpdir(), "pan-updater-"));
try {
  const override = path.join(configDirectory, "updater.json");
  await writeFile(
    override,
    JSON.stringify({
      bundle: { createUpdaterArtifacts: true },
      plugins: { updater: { pubkey, endpoints: [endpoint.href] } },
    }),
  );
  const cli = path.resolve("node_modules/@tauri-apps/cli/tauri.js");
  await new Promise((resolve, reject) => {
    const build = spawn(
      process.execPath,
      [
        cli,
        "build",
        "--target",
        "x86_64-pc-windows-msvc",
        "--bundles",
        "nsis",
        "--config",
        override,
      ],
      {
        stdio: "inherit",
        env: {
          ...process.env,
          CARGO_TARGET_DIR: path.resolve("src-tauri/target"),
        },
      },
    );
    build.once("error", reject);
    build.once("exit", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`Compilación terminada con código ${code}.`)),
    );
  });
  const output = path.join(
    "src-tauri",
    "target",
    "x86_64-pc-windows-msvc",
    "release",
    "bundle",
    "nsis",
  );
  const signature = (
    await readFile(path.join(output, installer + ".sig"), "utf8")
  ).trim();
  const manifest = {
    version: app.version,
    pub_date: new Date().toISOString(),
    platforms: { "windows-x86_64": { signature, url: installerUrl.href } },
  };
  await writeFile(
    path.join(output, "latest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  console.log(`Publicá ${installer} y latest.json desde ${output}.`);
} finally {
  await rm(configDirectory, { recursive: true });
}
