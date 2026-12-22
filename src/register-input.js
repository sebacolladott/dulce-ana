// Decode the physical keypad independently of Num Lock and keyboard locale.
export function registerKey(event) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing)
    return null;
  const digit = /^Numpad([0-9])$/.exec(event.code || "");
  if (digit) return { type: "insert", value: digit[1] };
  if (
    ["NumpadDecimal", "NumpadComma"].includes(event.code) ||
    event.key === "Decimal" ||
    event.key === "Separator"
  )
    return { type: "insert", value: "." };
  if (event.code === "NumpadEnter" || event.key === "Enter")
    return { type: "enter" };
  if (event.code === "NumpadMultiply" || event.key === "*")
    return { type: "quantity" };
  if (event.code === "NumpadAdd") return { type: "add" };
  if (event.code === "NumpadDivide") return { type: "mode" };
  if (event.key === "Backspace") return { type: "backspace" };
  if (/^[0-9.,]$/.test(event.key))
    return { type: "insert", value: event.key === "," ? "." : event.key };
  return null;
}
export function editEntry(
  value,
  action,
  start = value.length,
  end = start,
  mode = "amount",
) {
  let next = value;
  if (action.type === "backspace")
    next =
      value.slice(0, start === end ? Math.max(0, start - 1) : start) +
      value.slice(end);
  else if (action.type === "insert")
    next = value.slice(0, start) + action.value + value.slice(end);
  else return value;
  if (next.length > (mode === "amount" ? 30 : 50)) return value;
  if (mode === "amount" && !/^\d*(?:[.,]\d{0,2})?$/.test(next)) return value;
  return next;
}
export function amountCents(value) {
  const normalized = String(value).trim().replace(",", ".");
  if (!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(normalized)) return null;
  const cents = Math.round(Number(normalized) * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}
