import assert from "node:assert/strict";
import test from "node:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMercadoPago } from "./mercado-pago.js";

function setup(directory) {
  const records = new Map();
  const requests = [];
  let stock = 5;
  let status = "created";
  let refunds = [];
  let offline = false;
  let paidAmount = "25.00";
  const get = (kind, id) => records.get(kind + "/" + id);
  const all = (kind) =>
    [...records]
      .filter(([key]) => key.startsWith(kind + "/"))
      .map(([, value]) => value);
  const put = (kind, item) =>
    records.set(kind + "/" + item.id, structuredClone(item));
  let original;
  const service = createMercadoPago({
    get,
    directory,
    all,
    put,
    transaction: (work) => work(),
    operations: {
      saleStock: (_, change) => {
        stock += change;
      },
    },
    fetchOrder: async (url, options) => {
      const body = options.body ? JSON.parse(options.body) : null;
      requests.push({
        url,
        body,
        method: options.method,
        key: options.headers["X-Idempotency-Key"],
      });
      if (body) original = body;
      if (offline) throw new Error("network");
      if (url.endsWith("/refund")) {
        status = "refunded";
        return Response.json({});
      }
      if (url.endsWith("/cancel")) {
        status = "canceled";
        return new Response(null, { status: 202 });
      }
      return Response.json({
        id: "ORD-test",
        type: original.type,
        external_reference: original.external_reference,
        currency: "ARS",
        status,
        status_detail:
          refunds.length && status === "processed"
            ? "partially_refunded"
            : status,
        type_response:
          original.type === "qr" ? { qr_data: "dynamic-order-123" } : undefined,
        transactions: {
          refunds,
          payments: [
            {
              id: "PAY-test",
              amount: paidAmount,
              status,
              status_detail: "accredited",
              payment_method: { type: "debit_card" },
            },
          ],
        },
      });
    },
  });
  return {
    service,
    requests,
    get,
    stock: () => stock,
    setStatus: (value) => {
      status = value;
    },
    setOffline: (value) => {
      offline = value;
    },
    setRefunds: (value) => {
      refunds = value;
    },
    setAmount: (value) => {
      paidAmount = value;
    },
  };
}

process.env.MP_ACCESS_TOKEN = "mock-token";
process.env.MP_QR_POS_ID = "QR001";
process.env.MP_POINT_TERMINAL_ID = "POINT001";
const sale = {
  id: "test-sale-123",
  total: 2500,
  lines: [],
  status: "internal",
};

test("QR dinámico usa el importe calculado y registra una sola venta acreditada", async () => {
  const t = setup();
  const order = await t.service.start("qr", sale, "terminal-a");
  assert.equal(order.qr, "dynamic-order-123");
  assert.deepEqual(t.requests[0].body.config.qr, {
    external_pos_id: "QR001",
    mode: "dynamic",
  });
  assert.equal(t.requests[0].body.total_amount, "25.00");
  assert.equal(t.get("sale", sale.id), undefined);
  assert.equal(t.stock(), 4);
  assert.throws(() => t.service.resume(sale.id, "terminal-b"), /no encontrado/);
  t.setStatus("processed");
  t.setAmount("24.99");
  assert.equal(
    (await t.service.resume(sale.id, "terminal-a")).state,
    "pending",
  );
  assert.equal(t.get("sale", sale.id), undefined);
  t.setAmount("25.00");
  const paid = await t.service.resume(sale.id, "terminal-a");
  assert.equal(paid.sale.payment, "Transferencia");
  assert.equal(paid.sale.mercadoPago.paymentId, "PAY-test");
  assert.deepEqual(await t.service.resume(sale.id, "terminal-a"), paid);
  assert.equal(t.stock(), 4);
  assert.equal(t.requests.length, 3);
});

test("Point conserva la misma clave al reintentar una creación ambigua", async () => {
  const t = setup();
  t.setOffline(true);
  assert.equal(
    (await t.service.start("point", sale, "terminal-a")).state,
    "pending",
  );
  t.setOffline(false);
  const order = await t.service.resume(sale.id, "terminal-a");
  assert.equal(order.providerStatus, "created");
  assert.deepEqual(t.requests[0].body, t.requests[1].body);
  assert.equal(t.requests[0].key, t.requests[1].key);
  assert.equal(t.requests[1].body.config.point.terminal_id, "POINT001");
  t.setStatus("processed");
  assert.equal(
    (await t.service.resume(sale.id, "terminal-a")).sale.payment,
    "Débito",
  );
});

test("Point libera stock después de confirmar la cancelación, no al solicitarla", async () => {
  const t = setup();
  await t.service.start("point", sale, "terminal-a");
  assert.equal(t.stock(), 4);
  const canceled = await t.service.resume(sale.id, "terminal-a", "cancel");
  assert.deepEqual(
    t.requests.slice(1).map(({ method }) => method),
    ["GET", "POST", "GET"],
  );
  assert.equal(canceled.state, "failed");
  assert.equal(t.stock(), 5);
  assert.equal(t.get("sale", sale.id), undefined);
  await t.service.resume(sale.id, "terminal-a");
  assert.equal(t.stock(), 5);
});

test("Configuración guarda ambos medios sin volver a exponer los tokens", async () => {
  const folder = await mkdtemp(join(tmpdir(), "pan-mp-settings-"));
  try {
    const { service } = setup(folder);
    const qr = {
      channel: "qr",
      enabled: true,
      target: "CAJA002",
      token: "APP_USR-mock-12345",
    };
    const saved = service.configure(qr);
    assert.deepEqual(saved.qr, {
      enabled: true,
      target: "CAJA002",
      hasToken: true,
    });
    assert.doesNotMatch(JSON.stringify(saved), /APP_USR/);
    service.configure({
      channel: "point",
      enabled: true,
      target: "POINT002",
      token: "APP_USR-mock-67890",
    });
    await service.start("qr", sale, "terminal-a");
    assert.throws(
      () => service.configure({ ...qr, enabled: false }),
      /cobros pendientes/,
    );
    service.configure({
      channel: "point",
      enabled: false,
      target: "POINT002",
      token: "",
    });
    const restored = setup(folder).service;
    assert.equal(restored.state("terminal-a").point, false);
    assert.deepEqual(restored.settings().point, {
      enabled: false,
      target: "POINT002",
      hasToken: true,
    });
    assert.deepEqual(restored.settings().qr, saved.qr);
    assert.throws(() => restored.configure({ ...qr, target: "" }), /Completá/);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("reintegra una orden acreditada y verifica el pago original", async () => {
  const { service, setStatus, requests } = setup();
  await service.start("point", sale, "terminal-a");
  setStatus("processed");
  const { sale: paid } = await service.resume(sale.id, "terminal-a");
  await assert.rejects(
    service.refund({ ...paid, total: paid.total + 1 }),
    /no coincide/,
  );
  await service.refund(paid);
  await service.refund(paid);
  assert.equal(requests.filter(({ url }) => url.endsWith("/refund")).length, 1);
});

test("reconcilia órdenes conocidas en segundo plano y no recrea solicitudes inciertas", async () => {
  const known = setup();
  await known.service.start("qr", sale, "terminal-a");
  known.setStatus("processed");
  await known.service.reconcilePending();
  assert.equal(known.get("sale", sale.id).payment, "Transferencia");
  assert.equal(known.service.state("terminal-a").pending, null);
  await known.service.reconcilePending();
  assert.equal(known.requests.length, 2);

  const uncertain = setup();
  uncertain.setOffline(true);
  await uncertain.service.start("qr", sale, "terminal-a");
  uncertain.setOffline(false);
  await uncertain.service.reconcilePending();
  assert.equal(uncertain.requests.length, 1);
  assert.ok(uncertain.service.state("terminal-a").pending);
});

test("una configuración dañada se puede reparar sin impedir el arranque", async () => {
  const folder = await mkdtemp(join(tmpdir(), "pan-mp-repair-"));
  try {
    await writeFile(join(folder, "mercado-pago.local.json"), "{incompleto");
    const { service } = setup(folder);
    assert.match(service.settings().error, /No se pudo leer/);
    assert.equal(service.state("terminal-a").qr, false);
    const settings = service.configure({
      channel: "qr",
      enabled: true,
      target: "CAJA",
      token: "APP_USR-mock-repair",
    });
    assert.equal(settings.error, "");
    assert.equal(setup(folder).service.state("terminal-a").qr, true);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

test("cancelar tras una respuesta perdida recupera y cancela la misma orden", async () => {
  const t = setup();
  t.setOffline(true);
  await t.service.start("qr", sale, "terminal-a");
  t.setOffline(false);
  const result = await t.service.resume(sale.id, "terminal-a", "cancel");
  assert.equal(result.state, "failed");
  assert.equal(t.requests[0].key, t.requests[1].key);
  assert.match(t.requests[2].url, /cancel$/);
  assert.equal(t.stock(), 5);
});

test("consultar reintegros parciales ignora pendientes y no solicita otro cobro", async () => {
  const t = setup();
  await t.service.start("qr", sale, "terminal-a");
  t.setStatus("processed");
  const { sale: paid } = await t.service.resume(sale.id, "terminal-a");
  t.setRefunds([
    {
      id: "REF-1",
      transaction_id: "PAY-test",
      amount: "10.00",
      status: "processed",
    },
    {
      id: "REF-2",
      transaction_id: "PAY-test",
      amount: "5.00",
      status: "processing",
    },
    {
      id: "REF-3",
      transaction_id: "OTHER",
      amount: "5.00",
      status: "processed",
    },
  ]);
  assert.deepEqual(await t.service.refund(paid, { consultOnly: true }), {
    complete: false,
    refunds: [{ id: "REF-1", cents: 1000 }],
  });
  assert.equal(
    t.requests.filter(({ url }) => url.endsWith("/refund")).length,
    0,
  );
});
