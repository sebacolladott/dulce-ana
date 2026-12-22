import {registerOrders,validOrder} from "./preorders.js";
import { randomUUID } from "node:crypto";
import { assert, localDate, text } from "./domain.js";
import {
  lineAmount,
  roundQuantity,
  tracksStock,
  validQuantity,
} from "./catalog.js";
import { paymentAmount, paymentMethods } from "./payments.js";

export const accountPayment = "Cuenta corriente";
export const operationKinds = [
  "preorder",
  "priceChange",
  "supplier",
  "purchase",
  "stockMovement",
  "recipe",
  "production",
  "cashMovement",
  "accountEntry",
];
const timestamp = () => new Date().toISOString();
const value = (amount) =>
  Number.isSafeInteger(amount) && amount >= 0 && amount <= 10000000000;

export function createOperations(
  app,
  { get, all, put, transaction, openShift },
) {
  registerOrders(app,{get,all,put,transaction,openShift});
  function product(id) {
    const result = get("product", id);
    assert(result, "Producto inexistente.");
    return result;
  }

  function logPrice(previous, next, source) {
    if (!previous || (previous.price === next.price && previous.unitCost === next.unitCost)) return;
    put("priceChange", {
      id: randomUUID(), productId: next.id, at: timestamp(), source,
      oldPrice: previous.price, price: next.price,
      oldCost: previous.unitCost ?? null, cost: next.unitCost ?? null,
    });
  }

  app.post("/api/operations/prices", (req, res) => {
    const changes = req.body?.changes;
    assert(Array.isArray(changes) && changes.length && changes.length <= 1000 &&
      new Set(changes.map(c => c?.id)).size === changes.length, "Seleccioná entre 1 y 1000 productos distintos.");
    res.json(transaction(() => {
      const ids = new Set(changes.map(c => c?.id));
      assert(!all("sale").some(s => s.status === "pending" ||
        (s.fiscalRequested?.number && s.lines.some(l => ids.has(l.stockProductId || l.id)))),
        "Hay comprobantes pendientes. Resolvelos antes de actualizar precios.");
      for (const change of changes) {
        assert(typeof change?.id === "string" && value(change.price) && change.price > 0, "Precio inválido.");
        const old = product(change.id);
        assert(old.price === change.oldPrice && (old.unitCost ?? null) === change.oldCost &&
          old.category === change.category && old.name === change.name && (old.unit ?? "unit") === change.unit,
          "Cambió el catálogo. Actualizá la vista y revisá los precios.");
        const next = {...old, price: change.price};
        logPrice(old, next, "Lote");
        put("product", next);
      }
      return {count: changes.length};
    }));
  });

  function move(
    productId,
    qty,
    type,
    reference,
    reason = "",
    unitCost,
    id = randomUUID(),
  ) {
    const item = product(productId);
    const stock = roundQuantity(item.stock + qty);
    assert(
      validQuantity(qty, item.unit) &&
        qty !== 0 &&
        stock >= 0 &&
        validQuantity(stock, item.unit),
      `Cantidad o stock insuficiente: ${item.name}.`,
    );
    const record = {
      id,
      productId,
      unit: item.unit ?? "unit",
      qty,
      before: item.stock,
      after: stock,
      type,
      ...(type === "merma" && item.unitCost !== undefined && { unitCost: item.unitCost }),
      reference,
      reason,
      at: timestamp(),
    };
    if (unitCost !== undefined) {
      const previous = {...item};
      item.unitCost =
        item.unitCost === undefined
          ? unitCost
          : Math.round((item.unitCost * item.stock + unitCost * qty) / stock);
      assert(value(item.unitCost), "Costo unitario fuera de rango.");
      logPrice(previous, item, type);
    }
    put("product", { ...item, stock });
    put("stockMovement", record);
    return record;
  }

  function saleStock(sale, delta, type) {
    if (sale.environment === "homologation") return;
    for (const line of sale.lines) {
      if (line.manual || line.stockTracked === false) continue;
      const qty = line.creditQty ?? line.qty;
      if (qty) move(line.stockProductId || line.id, delta * qty, type, sale.id);
    }
  }

  function post(path, kind, handler) {
    app.post(path, (req, res) => {
      const body = req.body || {};
      const id = body.id ?? randomUUID();
      assert(
        typeof id === "string" && /^[a-zA-Z0-9-]{10,80}$/.test(id),
        "Identificador inválido.",
      );
      res.json(
        transaction(() => {
          const previous = get(kind, id);
          if (previous) {
            if (kind === "cashMovement" || kind === "accountEntry")
              assert(
                previous.terminalId === req.panTerminal,
                "Movimiento de otra terminal.",
              );
            return previous;
          }
          const record = handler(body, req, id);
          put(kind, record);
          return record;
        }),
      );
    });
  }

  function inventoryLines(lines, withCost = false) {
    assert(
      Array.isArray(lines) &&
        lines.length > 0 &&
        lines.length <= 100 &&
        new Set(lines.map((line) => line?.productId)).size === lines.length,
      "Agregá productos únicos.",
    );
    return lines.map(({ productId, qty, unitCost }) => {
      const item = product(productId);
      assert(
        tracksStock(item, get("config", "main")),
        `Activá el stock de ${item.name}.`,
      );
      assert(
        validQuantity(qty, item.unit) && qty > 0 && qty <= 100000,
        `Cantidad inválida: ${item.name}.`,
      );
      assert(!withCost || value(unitCost), "Costo inválido.");
      return { productId, qty, ...(withCost && { unitCost }) };
    });
  }

  function recordProductChange(previous, next) {
    logPrice(previous, next, "Edición");
    const before =
      previous?.unit === next.unit || (!previous?.unit && next.unit === "unit")
        ? (previous?.stock ?? 0)
        : 0;
    const qty = roundQuantity(next.stock - before);
    if (qty)
      put("stockMovement", {
        id: randomUUID(),
        productId: next.id,
        unit: next.unit,
        qty,
        before,
        after: next.stock,
        type: previous ? "ajuste" : "apertura",
        reference: next.id,
        reason: previous ? "Edición del producto" : "Stock inicial",
        at: timestamp(),
      });
  }

  app.get("/api/operations", (_req, res) =>
    res.json(
      Object.fromEntries(operationKinds.map((kind) => [kind, all(kind)])),
    ),
  );

  app.post("/api/operations/scale", (req, res) => {
    const { weightPrefix, amountPrefix, weightDecimals, amountDecimals } =
      req.body || {};
    const prefix = (value) => value === "" || /^2\d$/.test(value);
    assert(
      typeof weightPrefix === "string" &&
        typeof amountPrefix === "string" &&
        prefix(weightPrefix) &&
        prefix(amountPrefix) &&
        (!weightPrefix || weightPrefix !== amountPrefix) &&
        Number.isInteger(weightDecimals) &&
        weightDecimals >= 0 &&
        weightDecimals <= 3 &&
        Number.isInteger(amountDecimals) &&
        amountDecimals >= 0 &&
        amountDecimals <= 2,
      "Formato de balanza inválido.",
    );
    const scale = {
      weightPrefix,
      amountPrefix,
      weightDecimals,
      amountDecimals,
    };
    put("config", { ...get("config", "main"), scale });
    res.json(scale);
  });

  app.post("/api/operations/suppliers", (req, res) => {
    const name = text(req.body?.name);
    assert(name, "Ingresá el nombre del proveedor.");
    const id = req.body.id || randomUUID();
    assert(
      typeof id === "string" && /^[a-zA-Z0-9-]{10,80}$/.test(id),
      "Identificador de proveedor inválido.",
    );
    const supplier = { id, name, contact: text(req.body.contact, 160) };
    put("supplier", supplier);
    res.json(supplier);
  });

  post("/api/operations/purchases", "purchase", (body, _req, id) => {
    const supplier = get("supplier", body.supplierId);
    assert(supplier, "Elegí un proveedor.");
    const lines = inventoryLines(body.lines, true);
    for (const line of lines)
      move(line.productId, line.qty, "compra", id, "", line.unitCost);
    const total = lines.reduce(
      (sum, line) => sum + lineAmount(line.unitCost, line.qty),
      0,
    );
    assert(Number.isSafeInteger(total), "Total fuera de rango.");
    return {
      id,
      at: timestamp(),
      supplierId: supplier.id,
      document: text(body.document),
      lines,
      total,
    };
  });

  post("/api/operations/adjustments", "stockMovement", (body, _req, id) => {
    const item = product(body.productId);
    assert(
      tracksStock(item, get("config", "main")),
      "Activá el control de stock del producto.",
    );
    const reason = text(body.reason);
    assert(
      reason && ["ajuste", "merma"].includes(body.type),
      "Indicá el motivo del movimiento.",
    );
    assert(
      validQuantity(body.qty, item.unit) &&
        body.qty !== 0 &&
        Math.abs(body.qty) <= 100000 &&
        (body.type !== "merma" || body.qty < 0),
      "Cantidad inválida.",
    );
    return move(item.id, body.qty, body.type, id, reason, undefined, id);
  });

  app.post("/api/operations/recipes", (req, res) => {
    const { productId, qty } = req.body || {};
    const output = inventoryLines([{ productId, qty }])[0];
    const ingredients = inventoryLines(req.body.ingredients);
    assert(
      !ingredients.some((line) => line.productId === productId),
      "El producto final no puede ser su propio ingrediente.",
    );
    const record = { id: productId, ...output, ingredients, at: timestamp() };
    put("recipe", record);
    res.json(record);
  });

  post("/api/operations/production", "production", (body, _req, id) => {
    const recipe = get("recipe", body.productId);
    assert(
      recipe &&
        Number.isInteger(body.batches) &&
        body.batches >= 1 &&
        body.batches <= 1000,
      "Elegí una receta y una cantidad válida de tandas.",
    );
    const multiply = ({ productId, qty }) => ({
      productId,
      qty: roundQuantity(qty * body.batches),
    });
    const ingredients = inventoryLines(recipe.ingredients.map(multiply));
    const [output] = inventoryLines([multiply(recipe)]);
    let totalCost = 0;
    let knownCost = true;
    for (const line of ingredients) {
      const item = product(line.productId);
      knownCost &&= item.unitCost !== undefined;
      totalCost += lineAmount(item.unitCost ?? 0, line.qty);
      move(line.productId, -line.qty, "consumo", id);
    }
    assert(Number.isSafeInteger(totalCost), "Costo de tanda fuera de rango.");
    const unitCost = knownCost ? Math.round(totalCost / output.qty) : undefined;
    move(output.productId, output.qty, "producción", id, "", unitCost);
    return {
      id,
      at: timestamp(),
      ...output,
      batches: body.batches,
      ingredients,
      totalCost: knownCost ? totalCost : null,
    };
  });

  post("/api/shifts/movements", "cashMovement", (body, req, id) => {
    const shift = openShift(req.panTerminal);
    assert(
      shift && body.shiftId === shift.id,
      "La caja cambió o está cerrada.",
    );
    const reason = text(body.reason);
    assert(
      reason &&
        ["retiro", "gasto", "ingreso"].includes(body.type) &&
        value(body.amount) &&
        body.amount > 0,
      "Completá el movimiento de caja.",
    );
    const amount = body.type === "ingreso" ? body.amount : -body.amount;
    return {
      id,
      at: timestamp(),
      shiftId: shift.id,
      terminalId: req.panTerminal,
      type: body.type,
      reason,
      amount,
    };
  });

  function accountBalance(customerId) {
    const charged = all("sale")
      .filter(
        (s) =>
          s.customer?.id === customerId &&
          s.payment === accountPayment &&
          ["internal", "refunded"].includes(s.status),
      )
      .reduce((sum, sale) => sum + sale.total, 0);
    return (
      charged -
      all("accountEntry")
        .filter((item) => item.customerId === customerId)
        .reduce((sum, item) => sum + item.amount, 0)
    );
  }

  app.get("/api/operations/accounts/:id", (req, res) => {
    assert(get("customer", req.params.id), "Cliente inexistente.");
    const customerId = req.params.id;
    const sales = all("sale").filter(
      (s) =>
        s.customer?.id === customerId &&
        s.payment === accountPayment &&
        ["internal", "refunded"].includes(s.status),
    );
    const payments = all("accountEntry").filter(
      (item) => item.customerId === customerId,
    );
    const refunds = new Map(
      sales.filter((s) => s.parentId).map((s) => [s.parentId, -s.total]),
    );
    let paid = payments.reduce((sum, item) => sum + item.amount, 0);
    let overdue = 0;
    const today = localDate();
    const charges = sales
      .sort(
        (a, b) =>
          (a.dueDate || a.date).localeCompare(b.dueDate || b.date) ||
          a.createdAt.localeCompare(b.createdAt),
      )
      .map((sale) => {
        const due = sale.parentId
          ? 0
          : sale.total - (refunds.get(sale.id) ?? 0);
        const applied = Math.min(paid, due);
        paid -= applied;
        const remaining = due - applied;
        if (sale.dueDate && sale.dueDate < today) overdue += remaining;
        return {
          id: sale.id,
          amount: sale.total,
          dueDate: sale.dueDate,
          at: sale.createdAt,
          remaining,
        };
      });
    res.json({
      balance: accountBalance(customerId),
      overdue,
      charges,
      payments,
    });
  });

  post("/api/operations/account-payments", "accountEntry", (body, req, id) => {
    const shift = openShift(req.panTerminal);
    assert(
      shift && body.shiftId === shift.id,
      "Abrí la caja de esta terminal.",
    );
    assert(
      get("customer", body.customerId) &&
        value(body.amount) &&
        body.amount > 0 &&
        body.amount <= accountBalance(body.customerId) &&
        paymentMethods.includes(body.method),
      "Pago inválido o superior al saldo.",
    );
    return {
      id,
      at: timestamp(),
      customerId: body.customerId,
      shiftId: shift.id,
      terminalId: req.panTerminal,
      amount: body.amount,
      method: body.method,
      reason: text(body.reason),
    };
  });

  function reconcile(shift, sales = all("sale")) {
    const relevant = sales.filter(
      (s) =>
        s.shiftId === shift.id &&
        s.affectsCash !== false &&
        ["internal", "authorized", "refunded"].includes(s.status) &&
        s.environment !== "homologation",
    );
    const adjustments = sales.flatMap((sale) =>
      (sale.mercadoPago?.adjustments ?? [])
        .filter((item) => item.shiftId === shift.id)
        .map((item) => ({ ...item, method: sale.payment, channel: sale.mercadoPago.channel })),
    );
    const reconciledAmount = (sale) => sale.total + (sale.mercadoPago?.previouslyReconciled ?? 0);
    const partialFor = (key, value) =>
      adjustments.filter((item) => item[key] === value).reduce((sum, item) => sum + item.cents, 0);
    const moves = all("cashMovement").filter(
      (item) => item.shiftId === shift.id,
    );
    const payments = all("accountEntry").filter(
      (item) => item.shiftId === shift.id,
    );
    return {
      moves,
      mercadoPago: Object.fromEntries(["qr", "point"].map((channel) => [
        channel,
        relevant.filter((sale) => sale.mercadoPago?.channel === channel)
          .reduce((summary, sale) => ({
            gross: summary.gross + Math.max(sale.total, 0),
            refunds: summary.refunds + Math.max(-reconciledAmount(sale), 0),
            net: summary.net + reconciledAmount(sale),
          }), { gross: 0, refunds: partialFor("channel", channel), net: -partialFor("channel", channel) }),
      ])),
      expected: Object.fromEntries(
        paymentMethods.map((method) => [
          method,
          relevant.reduce((sum, sale) => sum + paymentAmount(sale, method) +
            (sale.payment === method ? sale.mercadoPago?.previouslyReconciled ?? 0 : 0), 0) -
            partialFor("method", method) +
            payments
              .filter((item) => item.method === method)
              .reduce((sum, item) => sum + item.amount, 0) +
            (method === "Efectivo"
              ? shift.opening +
                moves.reduce((sum, item) => sum + item.amount, 0)
              : 0),
        ]),
      ),
    };
  }

  app.get("/api/shifts/summary", (req, res) => {
    const shift = openShift(req.panTerminal);
    res.json(shift ? { shiftId: shift.id, ...reconcile(shift) } : null);
  });

  return { saleStock, reconcile, recordProductChange };
}

export function validOperationRecord(kind, item) {
  const string = (input) => typeof input === "string" && Boolean(input.trim());
  const date = (input) =>
    typeof input === "string" && Number.isFinite(Date.parse(input));
  const validLines = (lines, costs = false) =>
    Array.isArray(lines) &&
    lines.length > 0 &&
    lines.length <= 100 &&
    new Set(lines.map((line) => line?.productId)).size === lines.length &&
    lines.every(
      (line) =>
        line &&
        string(line.productId) &&
        Number.isFinite(line.qty) &&
        line.qty > 0 &&
        line.qty <= 100000 &&
        (!costs || value(line.unitCost)),
    );

  if (kind === "supplier")
    return string(item.name) && typeof item.contact === "string";
  if (!date(item.at)) return false;
  if (kind === "preorder") return validOrder(item);
  if (kind === "priceChange")
    return string(item.productId) && string(item.source) &&
      [item.price, item.oldPrice].every(n => value(n) && n > 0) &&
      [item.cost, item.oldCost].every(n => n === null || value(n));
  if (kind === "stockMovement")
    return (
      string(item.productId) &&
      string(item.type) &&
      validQuantity(item.qty, item.unit) &&
      item.qty !== 0 &&
      validQuantity(item.before, item.unit) &&
      item.before >= 0 &&
      validQuantity(item.after, item.unit) &&
      item.after >= 0 &&
      roundQuantity(item.before + item.qty) === item.after
    );
  if (kind === "purchase")
    return (
      string(item.supplierId) &&
      validLines(item.lines, true) &&
      Number.isSafeInteger(item.total) &&
      item.total >= 0
    );
  if (kind === "recipe" || kind === "production")
    return (
      validLines([item]) &&
      validLines(item.ingredients) &&
      !item.ingredients.some((line) => line.productId === item.productId) &&
      (kind === "recipe"
        ? item.id === item.productId
        : Number.isInteger(item.batches) &&
          item.batches > 0 &&
          item.batches <= 1000 &&
          (item.totalCost === null ||
            (Number.isSafeInteger(item.totalCost) && item.totalCost >= 0)))
    );
  if (!string(item.shiftId) || !string(item.terminalId)) return false;
  if (kind === "cashMovement")
    return (
      ["ingreso", "retiro", "gasto"].includes(item.type) &&
      string(item.reason) &&
      value(Math.abs(item.amount)) &&
      (item.type === "ingreso" ? item.amount > 0 : item.amount < 0)
    );
  return (
    kind === "accountEntry" &&
    string(item.customerId) &&
    value(item.amount) &&
    item.amount > 0 &&
    paymentMethods.includes(item.method)
  );
}



