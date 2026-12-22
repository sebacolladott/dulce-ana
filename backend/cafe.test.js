import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { createCafe } from "./cafe.js";
const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
test("cafetería: mesas, comandas, variantes, cuenta dividida, stock y reservas", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pan-cafe-")),
    port = await freePort();
  let child;
  const start = async () => {
    child = spawn(
      process.execPath,
      [process.env.PAN_TEST_BUNDLE ? "runtime/server.cjs" : "index.js"],
      {
        env: { ...process.env, PAN_PORT: String(port), PAN_DATA_DIR: dir },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    await new Promise((resolve, reject) => {
      child.stdout.once("data", resolve);
      child.once("error", reject);
      child.once("exit", (code) => reject(Error(`Exit ${code}`)));
    });
  };
  const stop = () =>
    new Promise((resolve) => {
      child.once("exit", resolve);
      child.kill();
    });
  const api = async (route, body, status = 200) => {
    const r = await fetch(`http://127.0.0.1:${port}/api${route}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Pan-Client": "desktop",
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const value = await r.json();
    assert.equal(r.status, status, JSON.stringify(value));
    return value;
  };
  const sale = (id, order, items) => ({
    id,
    mode: "internal",
    payment: "Efectivo",
    type: 11,
    cafeOrderId: order.id,
    cafeVersion: order.version,
    cafeItems: items,
  });
  try {
    await start();
    const product = await api("/products", {
      name: "Café",
      sku: "CAFE",
      price: 2000,
      stock: 5,
      vat: 21,
    });
    await api("/shifts/open", { opening: 0 });
    await api("/cafe/tables", { id: "table-1", name: "Mesa 1", seats: 2 });
    await api("/cafe/tables", { id: "table-2", name: "Mesa 2", seats: 4 });
    const floorElement = {
      id: "layout-table",
      kind: "table",
      tableId: "table-1",
      x: 20,
      y: 30,
      width: 120,
      height: 80,
      round: true,
    };
    const floor = await api("/cafe/floor", {
      version: 0,
      elements: [
        floorElement,
        { id: "wall-1", kind: "wall", x: 0, y: 0, width: 1000, height: 10 },
      ],
    });
    assert.equal(floor.version, 1);
    await api("/cafe/floor", { version: 0, elements: [] }, 400);
    await api(
      "/cafe/floor",
      { version: 1, elements: [{ ...floorElement, x: 990 }] },
      400,
    );
    await api(
      "/cafe/floor",
      {
        version: 1,
        elements: [floorElement, { ...floorElement, id: "duplicate-table" }],
      },
      400,
    );
    await api(
      "/cafe/floor",
      { version: 1, elements: [{ ...floorElement, tableId: "missing-table" }] },
      400,
    );
    assert.equal((await api("/state")).cafe.floor.elements.length, 2);
    const freshTable = {
      id: "floor-new-table",
      name: "Mesa 3",
      area: "Terraza",
      seats: 4,
    };
    const newElement = {
      ...floorElement,
      id: "new-floor-element",
      tableId: freshTable.id,
      room: "Terraza",
    };
    await api(
      "/cafe/floor",
      {
        version: 1,
        rooms: ["Salón", "Terraza"],
        newTables: [freshTable],
        elements: [{ ...newElement, x: 999 }],
      },
      400,
    );
    assert.equal(
      (await api("/state")).cafe.tables.some((t) => t.id === freshTable.id),
      false,
    );
    await api("/cafe/floor", {
      version: 1,
      rooms: ["Salón", "Terraza"],
      newTables: [freshTable],
      elements: [...floor.elements, newElement],
    });
    assert.equal(
      (await api("/state")).cafe.tables.find((t) => t.id === freshTable.id)
        .area,
      "Terraza",
    );
    await api(
      "/cafe/floor",
      {
        version: 2,
        newTables: [{ ...freshTable, id: "duplicate-floor-table" }],
        elements: [],
      },
      400,
    );
    assert.equal((await api("/state")).cafe.floor.version, 2);
    await api("/cafe/tables", { ...freshTable, area: "Patio" });
    const moved = (await api("/state")).cafe;
    assert.equal(moved.tables.find((table) => table.id === freshTable.id).area, "Patio");
    assert.equal(moved.floor.elements.find((element) => element.tableId === freshTable.id).room, "Patio");
    assert.equal(moved.floor.version, 3);


    await api("/cafe/menu", {
      id: product.id,
      station: "kitchen",
      available: true,
    });
    await api("/cafe/extras", {
      id: "extra-1",
      name: "Leche vegetal",
      price: 200,
    });
    let order = await api("/cafe/orders", {
      id: "cafe-order-1",
      kind: "table",
      tableId: "table-1",
      guests: 2,
      name: "Prueba",
    });
    await api(
      "/cafe/orders",
      { id: "cafe-order-2", kind: "table", tableId: "table-1", guests: 2 },
      400,
    );
    await api(
      "/cafe/tables",
      { id: "table-1", name: "Mesa 1", seats: 2, active: false },
      400,
    );
    order = await api(`/cafe/orders/${order.id}`, {
      version: order.version,
      action: "add",
      lineId: "line-1",
      productId: product.id,
      qty: 2,
      extras: ["extra-1"],
      note: "Sin azúcar",
      price: 1,
    });
    assert.equal(order.lines[0].price, 2200);
    assert.equal(order.lines[0].station, "kitchen");
    await api(`/cafe/orders/${order.id}`, { version: 1, action: "send" }, 400);
    order = await api(`/cafe/orders/${order.id}`, {
      version: order.version,
      action: "add",
      lineId: "line-2",
      productId: product.id,
      qty: 1,
    });
    assert.equal((await api("/state")).products[0].stock, 5);
    order = await api(`/cafe/orders/${order.id}`, {
      version: order.version,
      action: "send",
    });
    order = await api(`/cafe/orders/${order.id}`, {
      version: order.version,
      action: "stage",
      lineId: "line-1",
      stage: "preparing",
    });
    order = await api(`/cafe/orders/${order.id}`, {
      version: order.version,
      action: "stage",
      lineId: "line-1",
      stage: "ready",
    });
    order = await api(`/cafe/orders/${order.id}`, {
      version: order.version,
      action: "move",
      tableId: "table-2",
    });
    await api("/products", { ...product, price: 3000 });
    const first = await api("/sales", {
      ...sale("cafe-payment-first", order, [{ id: "line-1", qty: 1 }]),
      discount: 10,
    });
    assert.equal(first.total, 1980);
    assert.equal(first.lines[0].stockProductId, product.id);
    await api(
      "/sales",
      sale("cafe-payment-first", order, [{ id: "line-1", qty: 1 }]),
    );
    order = (await api("/state")).cafe.orders.find((o) => o.id === order.id);
    assert.equal(order.status, "open");
    assert.equal(order.balance, 4200);
    assert.equal(order.lines[0].remaining, 1);
    await api(
      `/cafe/orders/${order.id}`,
      {
        version: order.version,
        action: "cancel-line",
        lineId: "line-1",
        reason: "No",
      },
      400,
    );
    await api(
      "/sales",
      sale("cafe-duplicate-lines", order, [
        { id: "line-1", qty: 1 },
        { id: "line-1", qty: 1 },
      ]),
      400,
    );
    const second = await api(
      "/sales",
      {
        ...sale("cafe-payment-second", order, [
          { id: "line-1", qty: 1 },
          { id: "line-2", qty: 1 },
        ]),
        payment: "Mixto",
        payments: [{ method: "Efectivo", amount: 1000 },
          { method: "Transferencia", amount: 3200 }],
        received: 1500,
      },
    );
    assert.equal(second.total, 4200);
    assert.equal(second.change, 500);
    assert.equal(second.payments[1].amount, 3200);
    assert.notEqual(second.lines[0].id, second.lines[1].id);
    let state = await api("/state");
    order = state.cafe.orders.find((o) => o.id === order.id);
    assert.equal(order.status, "paid");
    assert.equal(state.products[0].stock, 2);
    await api(
      "/sales",
      sale("cafe-payment-again", order, [{ id: "line-2", qty: 1 }]),
      400,
    );
    await api(`/cafe/orders/${order.id}`, {
      version: order.version,
      action: "stage",
      lineId: "line-1",
      stage: "served",
    });
    await api(`/sales/${second.id}/refund`, { reason: "Prueba de variantes" });
    assert.equal((await api("/state")).products[0].stock, 4);
    await api(`/sales/${first.id}/cancel`, { reason: "Prueba" });
    assert.equal((await api("/state")).products[0].stock, 5);
    assert.equal((await api("/state")).cafe.orders[0].status, "paid");
    let race = await api("/cafe/orders", {
      id: "cafe-race-order",
      kind: "takeaway",
      guests: 1,
    });
    race = await api(`/cafe/orders/${race.id}`, {
      version: race.version,
      action: "add",
      lineId: "race-line",
      productId: product.id,
      qty: 1,
    });
    const results = await Promise.all(
      ["cafe-race-sale-1", "cafe-race-sale-2"].map((id) =>
        fetch(`http://127.0.0.1:${port}/api/sales`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Pan-Client": "desktop",
          },
          body: JSON.stringify(sale(id, race, [{ id: "race-line", qty: 1 }])),
        }),
      ),
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
    const at = new Date(Date.now() + 86400000).toISOString();
    await api("/cafe/reservations", {
      id: "reservation-1",
      name: "Reserva",
      guests: 2,
      tableId: "table-1",
      at,
    });
    await api(
      "/cafe/reservations",
      {
        id: "reservation-2",
        name: "Conflicto",
        guests: 2,
        tableId: "table-1",
        at,
      },
      400,
    );
    await api("/cafe/orders", {
      id: "reservation-order",
      kind: "table",
      tableId: "table-1",
      guests: 2,
      reservationId: "reservation-1",
    });
    assert.equal((await api("/state")).cafe.reservations[0].status, "seated");
    await api(
      "/cafe/orders",
      {
        id: "reservation-order-duplicate",
        kind: "takeaway",
        guests: 2,
        reservationId: "reservation-1",
      },
      400,
    );
    await api(
      "/cafe/orders",
      { id: "delivery-invalid", kind: "delivery", guests: 1 },
      400,
    );
    let excess = await api("/cafe/orders", {
      id: "excess-order",
      kind: "takeaway",
      guests: 1,
    });
    for (const id of ["excess-a", "excess-b"])
      excess = await api(`/cafe/orders/${excess.id}`, {
        version: excess.version,
        action: "add",
        lineId: id,
        productId: product.id,
        qty: 3,
      });
    await api(
      "/sales",
      sale("excess-stock-sale", excess, [
        { id: "excess-a", qty: 3 },
        { id: "excess-b", qty: 3 },
      ]),
      400,
    );
    assert.equal((await api("/state")).products[0].stock, 4);
    excess = await api(`/cafe/orders/${excess.id}`, {
      version: excess.version,
      action: "send",
    });
    excess = await api(`/cafe/orders/${excess.id}`, {
      version: excess.version,
      action: "cancel",
      reason: "Pedido duplicado",
    });
    assert.equal(excess.lines[0].stage, "cancelled");
    assert.ok(excess.lines[0].sentAt);
    excess = await api(`/cafe/orders/${excess.id}`, {
      version: excess.version,
      action: "ack-cancel",
      lineId: "excess-a",
    });
    assert.equal(excess.lines[0].cancelAcknowledged, true);
    const backup = await api("/export");
    assert.equal(backup.cafe.orders.length, 4);
    assert.equal(backup.cafe.floor.elements[0].round, true);
    await stop();
    await start();
    assert.equal((await api("/state")).cafe.orders.length, 4);
    assert.equal((await api("/state")).cafe.floor.version, 3);
  } finally {
    if (child && child.exitCode === null) await stop();
    await rm(dir, { recursive: true, force: true });
  }
});
test("cafetería reserva cantidades de pagos pendientes y no cuenta homologación como cobro", () => {
  const records = {
    cafeOrder: [
      {
        id: "o",
        status: "open",
        version: 1,
        lines: [{ id: "l", qty: 3, price: 100, stage: "queued" }],
      },
    ],
    sale: [
      {
        id: "trial",
        cafeOrderId: "o",
        environment: "homologation",
        status: "authorized",
        lines: [{ cafeLineId: "l", qty: 3 }],
      },
      {
        id: "pending",
        cafeOrderId: "o",
        environment: "production",
        status: "pending",
        lines: [{ cafeLineId: "l", qty: 1 }],
      },
    ],
  };
  const cafe = createCafe(
    { post() {} },
    {
      all: (k) => records[k] || [],
      get: (k, id) => records[k]?.find((r) => r.id === id),
      put() {},
      transaction: (fn) => fn(),
      isEmitting: () => false,
    },
  );
  let order = cafe.state().orders[0];
  assert.equal(order.status, "payment_pending");
  assert.equal(order.lines[0].paid, 0);
  assert.equal(order.lines[0].pending, 1);
  assert.equal(order.lines[0].remaining, 2);
  assert.throws(
    () =>
      cafe.checkout(
        { cafeOrderId: "o", cafeVersion: 1, cafeItems: [{ id: "l", qty: 2 }] },
        {},
      ),
    /pendiente/,
  );
  records.sale[1].status = "rejected";
  order = cafe.state().orders[0];
  assert.equal(order.status, "open");
  assert.equal(order.lines[0].remaining, 3);
});
