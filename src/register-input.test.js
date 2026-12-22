import test from "node:test";
import assert from "node:assert/strict";
import { registerKey, editEntry, amountCents } from "./register-input.js";

test("numpad reconoce dígitos con Num Lock encendido y apagado", () => {
  const navigation = [
    "Insert",
    "End",
    "ArrowDown",
    "PageDown",
    "ArrowLeft",
    "Clear",
    "ArrowRight",
    "Home",
    "ArrowUp",
    "PageUp",
  ];
  for (let i = 0; i < 10; i++)
    for (const key of [String(i), navigation[i]])
      assert.deepEqual(registerKey({ key, code: `Numpad${i}` }), {
        type: "insert",
        value: String(i),
      });
  for (const key of [".", ",", "Delete"])
    assert.deepEqual(registerKey({ key, code: "NumpadDecimal" }), {
      type: "insert",
      value: ".",
    });
  assert.equal(registerKey({ key: "1", code: "Numpad1", ctrlKey: true }), null);
  assert.equal(registerKey({ key: "ArrowLeft", code: "ArrowLeft" }), null);
});
test("numpad admite Enter, operadores y tecla de triple cero", () => {
  assert.deepEqual(registerKey({ key: "Enter", code: "NumpadEnter" }), {
    type: "enter",
  });
  for (const [code, type] of [
    ["NumpadAdd", "add"],
    ["NumpadMultiply", "quantity"],
    ["NumpadDivide", "mode"],
  ])
    assert.equal(registerKey({ key: "Unidentified", code }).type, type);
  let entry = "12";
  for (let i = 0; i < 3; i++)
    entry = editEntry(entry, registerKey({ key: "0", code: "Numpad0" }));
  assert.equal(entry, "12000");
});
test("edición decimal, selección y cobro mantienen centavos válidos", () => {
  assert.equal(editEntry("1250", { type: "insert", value: "2" }, 0, 4), "2");
  assert.equal(editEntry("12.5", { type: "insert", value: "." }), "12.5");
  assert.equal(editEntry("12,5", { type: "insert", value: "." }), "12,5");
  assert.equal(editEntry("12.50", { type: "insert", value: "0" }), "12.50");
  assert.equal(editEntry("123", { type: "backspace" }, 1, 3), "1");
  assert.equal(editEntry("12", { type: "insert", value: "0" }, 1, 1), "102");
  assert.equal(amountCents("12,50"), 1250);
  assert.equal(amountCents("12.50"), 1250);
  assert.equal(amountCents(".5"), 50);
  for (const value of ["", "1.2.3", "1e3", "Infinity", "1.234", "-1"])
    assert.equal(amountCents(value), null);
});
