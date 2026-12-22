import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { createCafe } from "./cafe.js";
import { validateDiners } from "./cafe-accounts.js";

test("unir cuentas y dividir por comensal: estados, pagos, conflictos y cantidades", async () => {
  const records = new Map();
  const get = (k, id) => structuredClone(records.get(k + id));
  const all = (k) =>
    [...records.entries()]
      .filter(([key]) => key.startsWith(k + ":"))
      .map(([, v]) => structuredClone(v));
  const read = (k, id) => get(k + ":", id);
  const put = (k, v) => records.set(k + ":" + v.id, structuredClone(v));
  const transaction = (fn) => {
    const snapshot = structuredClone(records);
    try {
      return fn();
    } catch (e) {
      records.clear();
      for (const [k, v] of snapshot) records.set(k, v);
      throw e;
    }
  };
  const app = express();
  app.use(express.json());
  const cafe = createCafe(app, {
    get: read,
    all,
    put,
    transaction,
    isEmitting: () => false,
  });
  app.use((err, req, res, next) =>
    res.status(400).json({ error: err.message }),
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const call = async (route, body, status = 200) => {
    const r = await fetch(
      `http://127.0.0.1:${server.address().port}/api/cafe${route}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    const value = await r.json();
    assert.equal(r.status, status, JSON.stringify(value));
    return value;
  };
  const view = (id) => cafe.state().orders.find((o) => o.id === id);
  try {
    put("product", {
      id: "coffee",
      name: "Café",
      price: 101,
      stock: 50,
      vat: 21,
    });
    await call("/tables", { id: "table-a", name: "Mesa A", seats: 2 });
    await call("/tables", { id: "table-b", name: "Mesa B", seats: 2 });
    let a = await call("/orders", {
      id: "order-a",
      kind: "table",
      tableId: "table-a",
      guests: 2,
    });
    let b = await call("/orders", {
      id: "order-b",
      kind: "table",
      tableId: "table-b",
      guests: 1,
      notes: "Sin sal",
    });
    a = await call("/orders/order-a", {
      version: a.version,
      action: "add",
      lineId: "line-a",
      productId: "coffee",
      qty: 2,
    });
    b = await call("/orders/order-b", {
      version: b.version,
      action: "add",
      lineId: "line-b",
      productId: "coffee",
      qty: 1,
    });
    b = await call("/orders/order-b", { version: b.version, action: "send" });
    await call(
      "/orders/order-a",
      { version: a.version, action: "merge", sourceId: b.id, sourceVersion: 1 },
      400,
    );
    assert.equal(view(b.id).lines.length, 1);
    a = await call("/orders/order-a", {
      version: a.version,
      action: "merge",
      sourceId: b.id,
      sourceVersion: b.version,
    });
    assert.equal(a.guests, 3);
    assert.equal(a.lines[1].stage, "queued");
    assert.equal(view(b.id).status, "merged");
    assert.equal(view(b.id).balance, 0);
    await call("/orders", {
      id: "order-c",
      kind: "table",
      tableId: "table-b",
      guests: 1,
    });
    await call(
      "/orders/order-b",
      {
        version: view(b.id).version,
        action: "add",
        lineId: "bad",
        productId: "coffee",
        qty: 1,
      },
      400,
    );
    const diners = [
      { id: "ana", name: "Ana" },
      { id: "luis", name: "Luis" },
    ];
    const allocations = [
      { lineId: "line-a", quantities: { ana: 1, luis: 1 } },
      { lineId: "line-b", quantities: { ana: 0, luis: 1 } },
    ];
    await call(
      "/orders/order-a",
      {
        version: a.version,
        action: "assign-diners",
        diners,
        allocations: [
          { lineId: "line-a", quantities: { ana: 3 } },
          { lineId: "line-b", quantities: { luis: 1 } },
        ],
      },
      400,
    );
    a = await call("/orders/order-a", {
      version: a.version,
      action: "assign-diners",
      diners,
      allocations,
    });
    validateDiners(
      read("cafeOrder", a.id).diners,
      read("cafeOrder", a.id).lines,
    );
    assert.equal(a.lines[0].dinerRemaining.ana, 1);
    const checkout = {
      cafeOrderId: a.id,
      cafeVersion: a.version,
      cafeDinerId: "ana",
      cafeItems: [{ id: "line-a", qty: 1 }],
    };
    assert.throws(() =>
      cafe.checkout(
        { ...checkout, cafeDinerId: "missing" },
        { controlStock: true },
      ),
    );
    assert.throws(() =>
      cafe.checkout(
        { ...checkout, cafeItems: [{ id: "line-a", qty: 2 }] },
        { controlStock: true },
      ),
    );
    const paid = cafe.checkout(checkout, { controlStock: true });
    assert.equal(paid.cafeDinerName, "Ana");
    assert.equal(paid.lines[0].total, 101);
    put("sale", {
      id: "paid-a",
      ...paid,
      status: "internal",
      environment: "local",
    });
    assert.equal(view(a.id).lines[0].dinerRemaining.ana, 0);
    assert.equal(view(a.id).balance, 202);
    assert.throws(() => cafe.checkout(checkout, { controlStock: true }));
    await call(
      "/orders/order-a",
      {
        version: a.version,
        action: "assign-diners",
        diners,
        allocations: [
          { lineId: "line-a", quantities: { ana: 0, luis: 2 } },
          { lineId: "line-b", quantities: { luis: 1 } },
        ],
      },
      400,
    );
    const pending = cafe.checkout(
      {
        ...checkout,
        cafeDinerId: "luis",
        cafeItems: [{ id: "line-b", qty: 1 }],
      },
      { controlStock: true },
    );
    put("sale", {
      id: "pending-b",
      ...pending,
      status: "pending",
      environment: "production",
    });
    assert.equal(view(a.id).status, "payment_pending");
    assert.throws(() =>
      cafe.checkout(
        { ...checkout, cafeDinerId: "luis" },
        { controlStock: true },
      ),
    );
    put("sale", {
      id: "pending-b",
      ...pending,
      status: "rejected",
      environment: "production",
    });
    assert.equal(view(a.id).status, "open");
    assert.equal(view(a.id).lines[1].dinerRemaining.luis, 1);
    await call(
      "/orders/order-a",
      {
        version: a.version,
        action: "merge",
        sourceId: "order-c",
        sourceVersion: 1,
      },
      400,
    );
  } finally {
    await new Promise((r) => server.close(r));
  }
});
