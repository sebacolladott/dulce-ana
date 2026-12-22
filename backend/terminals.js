export const legacyTerminal = "legacy";
export const validTerminal = (value) =>
  typeof value === "string" && /^[a-zA-Z0-9-]{10,80}$/.test(value);

export const shiftTerminal = (shift) => shift.terminalId ?? legacyTerminal;
