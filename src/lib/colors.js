export const defaultColor = "#28664a";
export const normalizeColor = (value) =>
  /^#[0-9a-f]{6}$/i.test(value || "") ? value.toLowerCase() : defaultColor;
const rgb = (color) =>
  [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
export function mix(color, target, amount) {
  return (
    "#" +
    rgb(color)
      .map((v, i) =>
        Math.round(v + (rgb(target)[i] - v) * amount)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
const luminance = (color) =>
  rgb(color)
    .map((v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    })
    .reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) =>
  (Math.max(luminance(a), luminance(b)) + 0.05) /
  (Math.min(luminance(a), luminance(b)) + 0.05);
export function colorTokens(value, dark) {
  const base = normalizeColor(value),
    background = dark ? mix(base, "#101114", 0.94) : "#ffffff";
  let primary = base;
  for (let i = 0; i < 30 && contrast(primary, background) < 4.5; i++)
    primary = mix(primary, dark ? "#ffffff" : "#000000", 0.1);
  const foreground = dark ? "#edf0f5" : "#25312c";
  const secondary = dark
    ? mix(base, "#22262b", 0.86)
    : mix(base, "#ffffff", 0.93);
  const whiteContrast = contrast(primary, "#ffffff");
  const darkContrast = contrast(primary, "#101114");
  const primaryForeground =
    whiteContrast >= darkContrast && whiteContrast >= 4.5
      ? "#ffffff"
      : darkContrast >= 4.5
        ? "#101114"
        : "#000000";
  const buttonForeground = dark ? "#ffffff" : primaryForeground;
  let button = dark ? mix(base, "#414a56", 0.65) : primary;
  while (contrast(button, buttonForeground) < 5.5 && dark)
    button = mix(button, "#000000", 0.08);
  const hoverTarget = buttonForeground === "#ffffff" ? "#000000" : "#ffffff";
  return {
    background,
    foreground,
    primary,
    "primary-foreground": primaryForeground,
    "button-primary": button,
    "button-primary-foreground": buttonForeground,
    "button-primary-hover": mix(button, hoverTarget, 0.1),
    secondary,
    "secondary-foreground": foreground,
    muted: dark ? mix(base, "#1e2228", 0.94) : mix(base, "#ffffff", 0.96),
    "muted-foreground": dark ? "#adb7c2" : "#606b66",
    accent: secondary,
    "accent-foreground": foreground,
    border: dark ? mix(base, "#46505c", 0.85) : mix(base, "#ffffff", 0.81),
    input: dark ? "#53606b" : mix(base, "#ffffff", 0.65),
    ring: primary,
  };
}
