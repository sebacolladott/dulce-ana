import { operationKinds, validOperationRecord } from "./operations.js";
import {units, validQuantity} from "./catalog.js";
import {validateDiners} from "./cafe-accounts.js";
import { createHash } from "node:crypto";
import { validPaymentSplit } from "./payments.js";
import { legacyTerminal, shiftTerminal, validTerminal } from "./terminals.js";
import { assert } from "./domain.js";
import { validatePreset } from "./ticket-presets.js";
import { defaultTicket, validateTicket } from "./tickets.js";
export const backupKinds = [
  "config",
  "ticket",
  "ticketPreset",
  "product",
  "customer",
  "sale",
  "shift",
  "cafeTable",
  "cafeOrder",
  "cafeMenu",
  "cafeExtra",
  "cafeReservation",
  "cafeFloor",
  ...operationKinds,
];
export const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const object = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const integer = (value) => Number.isSafeInteger(value);
const string = (value) => typeof value === "string";
const array = (value) => Array.isArray(value);
export function readBackup(input) {
  assert(object(input), "Archivo de respaldo inválido.");
  assert(
    Buffer.byteLength(JSON.stringify(input)) <= 50 * 1024 * 1024,
    "El respaldo supera 50 MB.",
  );
  let payload;
  if (input.format === "pan-backup") {
    assert(input.version === 3, "Versión de respaldo no compatible.");
    assert(
      input.checksum === digest(input.payload),
      "El respaldo está incompleto o fue modificado (suma de verificación incorrecta).",
    );
    payload = input.payload;
  } else {
    assert(
      [1, 2].includes(input.version) &&
        object(input.config) &&
        ["products", "customers", "sales", "shifts"].every((k) =>
          array(input[k]),
        ),
      "No es un respaldo de Dulce Ana compatible.",
    );
    const records = [];
    const add = (kind, items) => {
      assert(array(items), "Lista inválida: " + kind);
      for (const body of [...items].reverse())
        records.push({ kind, id: body?.id, body });
    };
    add("config", [{ ...input.config, id: "main" }]);
    add(
      "ticket",
      ["internal", "fiscal"].map((id) => ({
        ...defaultTicket,
        ...(input.ticketDesigns?.[id] || input.ticket),
        id,
      })),
    );
    add("ticketPreset", input.ticketPresets || []);
    for (const [kind, key] of [
      ["product", "products"],
      ["customer", "customers"],
      ["sale", "sales"],
      ["shift", "shifts"],
    ])
      add(kind, input[key]);
    if (input.operations) for (const kind of operationKinds) add(kind, input.operations[kind] || []);
    if (input.cafe) {
      for (const [kind, key] of [
        ["cafeTable", "tables"],
        ["cafeOrder", "orders"],
        ["cafeMenu", "menu"],
        ["cafeExtra", "extras"],
        ["cafeReservation", "reservations"],
      ])
        add(kind, input.cafe[key] || []);
      if (input.cafe.floor) add("cafeFloor", [input.cafe.floor]);
    }
    payload = { createdAt: input.exportedAt, records };
  }
  assert(
    object(payload) &&
      array(payload.records) &&
      payload.records.length <= 200000,
    "Contenido de respaldo inválido.",
  );
  assert(
    string(payload.createdAt) && Number.isFinite(Date.parse(payload.createdAt)),
    "Fecha de respaldo inválida.",
  );
  const keys = new Set();
  const records = payload.records.map((row) => {
    assert(
      object(row) &&
        backupKinds.includes(row.kind) &&
        string(row.id) &&
        row.id.length > 0 &&
        row.id.length <= 150 &&
        object(row.body) &&
        row.body.id === row.id,
      "Registro inválido o no permitido.",
    );
    const key = row.kind + ":" + row.id;
    assert(!keys.has(key), "Hay registros duplicados.");
    keys.add(key);
    const b = row.body,
      k = row.kind;
    const need = (ok) =>
      assert(ok, "Datos inválidos en " + k + " (" + row.id + ").");
    if (k === "config")
      need(
        row.id === "main" &&
          string(b.name) &&
          b.name.trim() &&
          ["monotributo", "responsable", "exento"].includes(b.regime) &&
          integer(b.pos) &&
          b.pos > 0 &&
          b.pos <= 99998,
      );
    if (k === "ticket") {
      need(["main", "internal", "fiscal"].includes(row.id));
      validateTicket(b, row.id);
    }
    if (k === "ticketPreset") validatePreset(b);
    if (operationKinds.includes(k)) need(validOperationRecord(k, b));
    if (k === "product")
      need(
        string(b.name) &&
          string(b.sku) &&
          integer(b.price) &&
          b.price > 0 &&
          (b.unitCost === undefined || (integer(b.unitCost) && b.unitCost >= 0 && b.unitCost <= 10000000000)) &&
          (b.unit === undefined || Object.hasOwn(units, b.unit)) &&
          (b.stockTracked === undefined || typeof b.stockTracked === "boolean") &&
          (b.barcode === undefined || string(b.barcode)) &&
          (b.barcodeLocked === undefined ||
            (typeof b.barcodeLocked === "boolean" && (!b.barcodeLocked || Boolean(b.barcode)))) &&
          validQuantity(b.stock, b.unit) &&
          b.stock >= 0 &&
          [0, 10.5, 21, 27].includes(b.vat),
      );
    if (k === "customer")
      need(
        string(b.name) &&
          string(b.doc) &&
          [80, 96].includes(b.docType) &&
          [1, 4, 5, 6, 13].includes(b.vatId),
      );
    if (k === "shift")
      need(
        string(b.openedAt) &&
          (b.terminalId === undefined || b.terminalId === legacyTerminal || validTerminal(b.terminalId)) &&
          integer(b.opening) &&
          b.opening >= 0 &&
          (!b.closedAt ||
            (string(b.closedAt) && integer(b.counted) && integer(b.expected))),
      );
    if (k === "sale") {
      if (b.mercadoPago?.adjustments !== undefined) {
        const adjustments = b.mercadoPago.adjustments;
        need(array(adjustments) && b.status === "internal" &&
          adjustments.every((item) => object(item) && string(item.id) &&
            string(item.shiftId) && integer(item.cents) && item.cents > 0) &&
          new Set(adjustments.map((item) => item.id)).size === adjustments.length &&
          adjustments.reduce((sum, item) => sum + item.cents, 0) <= b.total);
      }
      if (b.mercadoPago?.previouslyReconciled !== undefined)
        need(b.status === "refunded" && integer(b.mercadoPago.previouslyReconciled) &&
          b.mercadoPago.previouslyReconciled >= 0 && b.mercadoPago.previouslyReconciled <= -b.total);

      need(
        [
          "internal",
          "authorized",
          "pending",
          "rejected",
          "refunded",
          "cancelled",
        ].includes(b.status) &&
          ["local", "production", "homologation"].includes(b.environment) &&
          integer(b.total) &&
          (b.payments === undefined ? b.payment !== 'Mixto' : b.payment === 'Mixto' && validPaymentSplit(b.payments, b.total)) &&
          string(b.shiftId) &&
          string(b.date) &&
          array(b.lines) &&
          b.lines.length > 0 &&
          object(b.customer) &&
          string(b.customer.name) &&
          object(b.config),
      );
      for (const l of b.lines)
        need(
          object(l) &&
            string(l.id) &&
            string(l.name) &&
            validQuantity(l.qty, l.unit) &&
            l.qty > 0 &&
            integer(l.price) &&
            integer(l.total) &&
            integer(l.net) &&
            integer(l.tax),
        );
      need(
        (b.kind === "credit"
          ? -Math.abs(b.lines.reduce((n, l) => n + l.total, 0))
          : b.lines.reduce((n, l) => n + l.total, 0)) === b.total,
      );
    }
    if (k === "cafeTable")
      need(string(b.name) && string(b.area) && integer(b.seats) && b.seats > 0);
    if (k === "cafeOrder") {
      need(
        ["table", "takeaway", "delivery"].includes(b.kind) &&
          ["open", "cancelled", "paid", "payment_pending", "merged"].includes(b.status) &&
          integer(b.number) &&
          integer(b.version) &&
          array(b.lines) &&
          array(b.history),
      );
      if(b.diners?.length) validateDiners(b.diners,b.lines);
      const ids = new Set();
      for (const l of b.lines) {
        need(
          object(l) &&
            string(l.id) &&
            !ids.has(l.id) &&
            string(l.productId) &&
            string(l.name) &&
            integer(l.price) &&
            l.price > 0 &&
            integer(l.qty) &&
            l.qty > 0 &&
            array(l.extras) &&
            [
              "draft",
              "queued",
              "preparing",
              "ready",
              "served",
              "cancelled",
            ].includes(l.stage),
        );
        ids.add(l.id);
        for (const e of l.extras)
          need(object(e) && string(e.name) && integer(e.price));
      }
    }
    if (k === "cafeMenu") need(["bar", "kitchen"].includes(b.station));
    if (k === "cafeExtra")
      need(string(b.name) && integer(b.price) && b.price >= 0);
    if (k === "cafeReservation")
      need(
        string(b.name) &&
          string(b.at) &&
          integer(b.guests) &&
          ["reserved", "seated", "cancelled"].includes(b.status),
      );
    if (k === "cafeFloor") {
      need(
        row.id === "main" &&
          integer(b.version) &&
          array(b.elements) &&
          b.elements.length <= 250 &&
          (!b.rooms || (array(b.rooms) && b.rooms.every(string))),
      );
      const ids = new Set(),
        tables = new Set();
      for (const e of b.elements) {
        need(
          object(e) &&
            string(e.id) &&
            !ids.has(e.id) &&
            ["wall", "bar", "door", "zone", "table"].includes(e.kind) &&
            [e.x, e.y, e.width, e.height].every(Number.isFinite) &&
            e.x >= 0 &&
            e.y >= 0 &&
            e.width >= 10 &&
            e.height >= 10 &&
            e.x + e.width <= 1000 &&
            e.y + e.height <= 650,
        );
        ids.add(e.id);
        if (e.kind === "table") {
          need(string(e.tableId) && !tables.has(e.tableId));
          tables.add(e.tableId);
        }
      }
    }
    return { kind: k, id: row.id, body: b };
  });
  assert(
    keys.has("config:main") &&
      keys.has("ticket:internal") &&
      keys.has("ticket:fiscal"),
    "Falta la configuración o los diseños de tickets.",
  );
  const rows = (k) => records.filter((r) => r.kind === k).map((r) => r.body);
  const ref = (k, id) =>
    assert(keys.has(k + ":" + id), "Referencia inexistente: " + k + " / " + id);
  for (const movement of rows("stockMovement")) ref("product", movement.productId);
  for (const purchase of rows("purchase")) {
    ref("supplier", purchase.supplierId);
    for (const line of purchase.lines) ref("product", line.productId);
  }
  for (const kind of ["recipe", "production"]) for (const operation of rows(kind)) {
    ref("product", operation.productId);
    for (const line of operation.ingredients) ref("product", line.productId);
  }
  for (const kind of ["cashMovement", "accountEntry"]) for (const operation of rows(kind)) {
    ref("shift", operation.shiftId);
    if (kind === "accountEntry") ref("customer", operation.customerId);
  }
  const linkedSales = new Set();
  const cashById = new Map(rows("cashMovement").map(m => [m.id,m]));
  for (const order of rows("preorder")) {
    if (order.saleId) {
      ref("sale",order.saleId);
      assert(!linkedSales.has(order.saleId),"Venta asociada a más de un pedido.");
      linkedSales.add(order.saleId);
    }
    for (const [id,amount] of [[order.depositId,order.deposit],[order.settlementId,-order.deposit]]) {
      if (!id) continue;
      const move = cashById.get(id);
      assert(move?.orderId===order.id && move.amount===amount,"Movimiento de seña incorrecto.");
    }
  }
  const openShifts = rows("shift").filter((shift) => !shift.closedAt);
  assert(new Set(openShifts.map(shiftTerminal)).size === openShifts.length,
    "Hay más de una caja abierta para la misma terminal.");
  for (const s of rows("sale")) {
    ref("shift", s.shiftId);
    if (s.parentId) ref("sale", s.parentId);
    if (s.cafeOrderId) ref("cafeOrder", s.cafeOrderId);
    for (const l of s.lines)
      if (!l.manual && l.stockTracked !== false)
        ref("product", l.stockProductId || l.id);
  }
  for (const o of rows("cafeOrder")) {
    if(o.mergedInto) ref("cafeOrder",o.mergedInto);
    if (o.kind === "table") ref("cafeTable", o.tableId);
    for (const l of o.lines) ref("product", l.productId);
  }
  for (const m of rows("cafeMenu")) ref("product", m.id);
  for (const r of rows("cafeReservation")) {
    if (r.tableId) ref("cafeTable", r.tableId);
    if (r.orderId) ref("cafeOrder", r.orderId);
  }
  for (const f of rows("cafeFloor"))
    for (const e of f.elements)
      if (e.kind === "table") ref("cafeTable", e.tableId);
  return { createdAt: payload.createdAt, records };
}
export function backupSummary(payload) {
  const rows = payload.records,
    config = rows.find((r) => r.kind === "config")?.body;
  return {
    createdAt: payload.createdAt,
    business: config?.name,
    cuit: config?.cuit || "",
    counts: Object.fromEntries(
      backupKinds.map((k) => [k, rows.filter((r) => r.kind === k).length]),
    ),
    pending: rows.filter(
      (r) => r.kind === "sale" && r.body.status === "pending",
    ).length,
  };
}

