import { version } from "../../package.json";
import { uuid } from "./uuid";
import { parseApiResponse } from "./api-response";
const API = window.__TAURI_INTERNALS__
  ? `http://127.0.0.1:${import.meta.env.DEV ? 38473 : 38475}/api`
  : "/api";
export const setAccessKey = (key) =>
  sessionStorage.setItem("pan-network-key", key.trim());
export const setSession = (token) =>
  token
    ? sessionStorage.setItem("pan-session", token)
    : sessionStorage.removeItem("pan-session");
const terminalKey = "pan-terminal-id";
const terminalId = localStorage.getItem(terminalKey) || uuid();
localStorage.setItem(terminalKey, terminalId);

let dataEpoch;
export async function request(endpoint, body) {
  let r;
  try {
    r = await fetch(API + endpoint, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pan-Client": "desktop",
        "X-Pan-Terminal": terminalId,
        ...(["/state", "/server-status"].includes(endpoint) && {
          "X-Pan-Version": version,
        }),
        Authorization:
          "Bearer " + (sessionStorage.getItem("pan-session") || ""),
        "X-Pan-Epoch": dataEpoch || "",
        "X-Pan-Key": sessionStorage.getItem("pan-network-key") || "",
      },
      signal: AbortSignal.timeout(body === undefined ? 10000 : 120000),
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    const error = new Error(
      body === undefined
        ? "No se pudo contactar al servidor. Dulce Ana volverá a comprobar la conexión."
        : "No se confirmó la respuesta del servidor. Revisá la operación al reconectar antes de repetirla.",
    );
    error.status = 503;
    throw error;
  }
  if (r.status === 401) {
    const problem = await r
      .clone()
      .json()
      .catch(() => null);
    if (problem?.code === "AUTH_REQUIRED")
      window.dispatchEvent(new Event("pan-auth-required"));
  }
  const value = await parseApiResponse(r);
  if (endpoint === "/state") {
    if (dataEpoch !== undefined && dataEpoch !== (value.epoch || "")) {
      window.location.reload();
      throw new Error("Se restauraron los datos. Recargando Dulce Ana…");
    }
    dataEpoch = value.epoch || "";
  }
  return value;
}

export const isLocalApp =
  Boolean(window.__TAURI_INTERNALS__) ||
  ["localhost", "127.0.0.1"].includes(window.location.hostname);
