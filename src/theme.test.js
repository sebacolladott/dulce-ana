import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTheme, resolveTheme } from "./lib/theme.js";
test("apariencia: tema explícito y seguimiento del sistema", () => {
  assert.equal(normalizeTheme(null), "light");
  assert.equal(normalizeTheme("other"), "light");
  assert.equal(normalizeTheme("system"), "system");
  assert.equal(resolveTheme("light", true), "light");
  assert.equal(resolveTheme("dark", false), "dark");
  assert.equal(resolveTheme("system", true), "dark");
  assert.equal(resolveTheme("system", false), "light");
});

import { colorTokens, contrast, normalizeColor } from "./lib/colors.js";
test("colores personalizados: contraste en ambos temas y validación", () => {
  assert.equal(normalizeColor("bad"), "#28664a");
  for (const color of [
    "#000000",
    "#ffffff",
    "#ffff00",
    "#2563eb",
    "#7c3aed",
    "#28664a",
    "#747474",
    "#7b8595",
    "#fcffb8",
  ])
    for (const dark of [false, true]) {
      const t = colorTokens(color, dark);
      assert.ok(contrast(t.primary, t.background) >= 4.5);
      assert.ok(contrast(t.primary, t["primary-foreground"]) >= 4.5);
      if (dark) assert.equal(t["button-primary-foreground"], "#ffffff");
      const buttonContrast = dark ? 5.5 : 4.5;
      for (const state of ["button-primary", "button-primary-hover"])
        assert.ok(
          contrast(t[state], t["button-primary-foreground"]) >= buttonContrast,
        );
      assert.ok(contrast(t.muted, t["muted-foreground"]) >= 4.5);
    }
});
