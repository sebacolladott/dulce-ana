import assert from "node:assert/strict";
import test from "node:test";
import {
  emptySaleDraft,
  parkSale,
  readSaleDrafts,
  removeCompletedDrafts,
  resumeSale,
} from "./lib/sale-drafts.js";

const first = {
  ...emptySaleDraft("venta-1"),
  cart: [{ id: "pan", qty: 2 }],
  discount: 10,
  customer: "cliente-a",
  payment: "Débito",
};
const second = {
  ...emptySaleDraft("venta-2"),
  cart: [{ id: "torta", qty: 1 }],
};

test("pausar y alternar ventas conserva ambos carritos y sus condiciones", () => {
  const book = parkSale({ active: first, parked: [] }, second);
  assert.equal(book.parked[0].id, first.id);
  const changed = resumeSale(book, first.id);
  assert.equal(changed.active.discount, 10);
  assert.equal(changed.active.customer, "cliente-a");
  assert.equal(changed.active.payment, "Débito");
  assert.deepEqual(changed.parked[0].cart, second.cart);
  assert.deepEqual(resumeSale(changed, second.id).active.cart, second.cart);
});

test("la recuperación conserva el identificador original del cobro enviado", () => {
  const submission = {
    id: first.id,
    items: first.cart,
    payment: first.payment,
  };
  const active = { ...first, submission };
  const storage = {
    getItem: () => JSON.stringify({ active, parked: [second] }),
  };
  const book = readSaleDrafts(storage, "test", emptySaleDraft("new"));
  assert.deepEqual(book.active.submission, submission);
  assert.equal(parkSale(book, emptySaleDraft("new")), book);
  assert.equal(resumeSale(book, second.id), book);
  const finished = removeCompletedDrafts(
    book,
    new Set([first.id]),
    emptySaleDraft("new"),
  );
  assert.equal(finished.active.id, "new");
  assert.deepEqual(finished.parked, [second]);
});

test("un borrador guardado en espera se recupera al reabrir en el mismo equipo", () => {
  const original = parkSale({ active: first, parked: [] }, second);
  const storage = { getItem: () => JSON.stringify(original) };
  const restored = readSaleDrafts(storage, "test", emptySaleDraft("new"));
  assert.deepEqual(restored.active, second);
  assert.deepEqual(restored.parked, original.parked);
  assert.equal(
    removeCompletedDrafts(restored, new Set([first.id]), emptySaleDraft("new"))
      .parked.length,
    0,
  );
});
