import { shadcnThemes } from "./shadcn-themes.js";
import { normalizeColor, colorTokens } from "./colors.js";
const choices = ["light", "dark", "system"];
export const normalizeTheme = (value) =>
  choices.includes(value) ? value : "light";
export const resolveTheme = (preference, systemDark) =>
  preference === "dark" || (preference === "system" && systemDark)
    ? "dark"
    : "light";
export function readTheme() {
  try {
    return normalizeTheme(localStorage.getItem("pan-theme"));
  } catch {
    return "light";
  }
}
function readColor() {
  try {
    return normalizeColor(localStorage.getItem("pan-color"));
  } catch {
    return normalizeColor(null);
  }
}
const palettes = new Map(
  shadcnThemes.map((theme) => [theme.name, theme.cssVars]),
);
function readPalette() {
  try {
    const value = localStorage.getItem("pan-palette");
    return palettes.has(value) ? value : "";
  } catch {
    return "";
  }
}

let palette = readPalette();
let color = readColor();
const appliedTokens = new Set();
let preference = readTheme();
const listeners = new Set();
let media;
export function applyTheme() {
  const dark =
    resolveTheme(
      preference,
      media?.matches ??
        window.matchMedia("(prefers-color-scheme: dark)").matches,
    ) === "dark";
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  const mode = dark ? "dark" : "light";
  const tokens = palette
    ? { ...palettes.get("zinc")[mode], ...palettes.get(palette)[mode] }
    : colorTokens(color, dark);
  if (palette) {
    tokens["button-primary"] = tokens.primary;
    tokens["button-primary-foreground"] = tokens["primary-foreground"];
    tokens["button-primary-hover"] =
      `color-mix(in oklab, ${tokens.primary} 85%, ${tokens.background})`;
  }

  const style = document.documentElement.style;
  for (const property of appliedTokens) style.removeProperty(property);
  appliedTokens.clear();
  for (const [key, value] of Object.entries(tokens)) {
    const property =
      key === "radius"
        ? "--radius"
        : /^(card|popover|sidebar)(-|$)/.test(key)
          ? `--pan-${key}`
          : `--color-${key}`;
    style.setProperty(property, value);
    appliedTokens.add(property);
  }
}
export function initializeTheme() {
  media = window.matchMedia("(prefers-color-scheme: dark)");
  applyTheme();
  media.addEventListener("change", applyTheme);
  window.addEventListener("storage", (event) => {
    if (
      event.key === "pan-theme" ||
      event.key === "pan-color" ||
      event.key === "pan-palette" ||
      event.key === null
    ) {
      preference = readTheme();
      color = readColor();
      palette = readPalette();
      applyTheme();
      listeners.forEach((fn) => fn());
    }
  });
}
export function setTheme(value) {
  preference = normalizeTheme(value);
  try {
    localStorage.setItem("pan-theme", preference);
  } catch {
    /* Keep session preference when storage is unavailable. */
  }
  applyTheme();
  listeners.forEach((fn) => fn());
}
export const getTheme = () => preference;
export const subscribeTheme = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getPalette = () => palette;
export function setPalette(value) {
  palette = palettes.has(value) ? value : "";
  try {
    localStorage.setItem("pan-palette", palette);
  } catch {
    /* Keep the session preference when storage is unavailable. */
  }
  applyTheme();
  listeners.forEach((fn) => fn());
}

export const getColor = () => color;
export function setColor(value) {
  color = normalizeColor(value);
  palette = "";
  try {
    localStorage.setItem("pan-color", color);
    localStorage.removeItem("pan-palette");
  } catch {
    /* Use the color for this session if storage is unavailable. */
  }
  applyTheme();
  listeners.forEach((fn) => fn());
}
