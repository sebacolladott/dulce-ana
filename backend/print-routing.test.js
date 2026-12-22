import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import { registerPrinting } from "./print-routes.js";
import { printingSettings } from "./print-routing.js";
import { sectorDocuments } from "../src/cafe-print.js";
const printers = [
  { name: "Caja" },
  { name: "Barra" },
  { name: "Cocina" },
  { name: "PDF", virtual: true },
];
const config = {
  printer: "Caja",
  autoPrint: true,
  autoComandas: true,
  stations: {
    bar: { printer: "Barra", width: 58 },
    kitchen: { printer: "Cocina", width: 80 },
  },
};
const order = {
  id: "order-test",
  version: 3,
  lines: [
    {
      id: "coffee",
      station: "bar",
      stage: "queued",
      qty: 2,
      note: "Sin azúcar",
      extras: [{ name: "Leche vegetal" }],
    },
    { id: "toast", station: "kitchen", stage: "queued", qty: 1 },
    { id: "old", station: "bar", stage: "served", qty: 1 },
    { id: "draft", station: "kitchen", stage: "draft" },
    { id: "cancelled", station: "bar", stage: "cancelled" },
  ],
};
test("comandas: separar sectores, conservar notas y adicionales, imprimir solamente nuevos", () => {
  const docs = sectorDocuments(order, "Mesa 2", {
    lineIds: ["coffee", "toast"],
    automatic: true,
  });
  assert.equal(docs.length, 2);
  assert.deepEqual(
    docs.map((d) => d.order.lines.map((l) => l.id)),
    [["coffee"], ["toast"]],
  );
  assert.equal(docs[0].order.lines[0].extras[0].name, "Leche vegetal");
  assert.equal(docs[0].order.lines[0].note, "Sin azúcar");
  assert.equal(docs[0].automatic, true);
  assert.deepEqual(
    sectorDocuments(order, "Mesa 2", { station: "bar" })[0].order.lines.map(
      (l) => l.id,
    ),
    ["coffee", "old"],
  );
  assert.deepEqual(sectorDocuments(order, "Mesa 2", { lineIds: [] }), []);
  assert.deepEqual(
    printingSettings(config, printers).stations,
    config.stations,
  );
  for (const value of [
    { ...config, stations: {} },
    {
      ...config,
      stations: { ...config.stations, bar: { printer: "PDF", width: 80 } },
    },
    {
      ...config,
      stations: { ...config.stations, bar: { printer: "Barra", width: 99 } },
    },
  ])
    assert.throws(() => printingSettings(value, printers));
});
test("impresión: destino del servidor, idempotencia, fallos y aislamiento de sectores", async () => {
  const records = new Map([
      ["printingmain", config],
      ["cafeOrderorder-test", order],
    ]),
    calls = [];
  const app = express();
  app.use(express.json());
  registerPrinting(app, {
    get: (k, id) => records.get(k + id),
    put: (k, v) => records.set(k + v.id, { ...v }),
    listPrinters: async () => printers,
    printBitmap: async (job) => {
      calls.push(job);
      if (job.image === "fail") throw Error("Impresora desconectada");
    },
  });
  app.use((err, req, res, next) =>
    res.status(400).json({ error: err.message }),
  );
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  async function call(body) {
    const r = await fetch(
      `http://127.0.0.1:${server.address().port}/api/print`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    return { status: r.status, body: await r.json() };
  }
  try {
    const first = {
      id: "print-bar-0001",
      orderId: order.id,
      station: "bar",
      lineIds: ["coffee"],
      width: 80,
      printer: "Caja",
      image: "ok",
    };
    assert.equal((await call(first)).status, 200);
    assert.deepEqual(calls[0], { printer: "Barra", width: 58, image: "ok" });
    assert.equal((await call(first)).status, 200);
    assert.equal(calls.length, 1);
    for (const lineIds of [
      ["toast"],
      ["draft"],
      ["cancelled"],
      [],
      ["coffee", "coffee"],
    ])
      assert.equal(
        (await call({ ...first, id: "invalid-print-0001", lineIds })).status,
        400,
      );
    assert.equal(
      (await call({ ...first, id: "invalid-print-0001", station: "unknown" }))
        .status,
      400,
    );
    const failed = {
      ...first,
      id: "print-kitchen-0001",
      station: "kitchen",
      lineIds: ["toast"],
      image: "fail",
    };
    assert.equal((await call(failed)).status, 400);
    assert.equal(records.get("printJob" + failed.id).status, "uncertain");
    assert.equal((await call(failed)).status, 400);
    assert.equal(calls.length, 2);
    assert.equal(
      (await call({ ...failed, id: "print-kitchen-copy", image: "ok" })).status,
      200,
    );
    assert.equal(calls[2].printer, "Cocina");
    records.set("printingmain", { printer: "Caja" });
    assert.equal(
      (await call({ ...first, id: "missing-sector-printer" })).status,
      400,
    );
    assert.equal(calls.length, 3);
  } finally {
    await new Promise((r) => server.close(r));
  }
});
