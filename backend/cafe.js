import { randomUUID } from "node:crypto";
import { assignDiners, dinerBalances } from "./cafe-accounts.js";
import { assert, text, calculate } from "./domain.js";
const activePayment = (s) =>
  s.environment !== "homologation" &&
  ["internal", "authorized", "cancelled", "pending"].includes(s.status);
const stages = ["draft", "queued", "preparing", "ready", "served", "cancelled"];
export function createCafe(app, { get, all, put, transaction, isEmitting, pendingSales = () => [] }) {
  const now = () => new Date().toISOString();
  const validId = (id) =>
    typeof id === "string" && /^[a-zA-Z0-9-]{1,80}$/.test(id);
  const cafeSales = () => [...all("sale"), ...pendingSales()];
  function orderView(order, sourceSales = cafeSales()) {
    const sales = sourceSales.filter(
      (s) => s.cafeOrderId === order.id && activePayment(s),
    );
    const lines = order.lines.map((line) => {
      let paid = 0,
        pending = 0;
      for (const sale of sales)
        for (const item of sale.lines.filter((l) => l.cafeLineId === line.id)) {
          if (sale.status === "pending") pending += item.qty;
          else paid += item.qty;
        }
      return {
        ...line,
        paid,
        pending,
        dinerRemaining: dinerBalances(line, order.diners, sales),
        remaining:
          line.stage === "cancelled"
            ? 0
            : Math.max(0, line.qty - paid - pending),
      };
    });
    const live = lines.filter((l) => l.stage !== "cancelled");
    const pending = sales.some((s) => s.status === "pending");
    const status =
      order.status === "merged"
        ? "merged"
        : order.status === "cancelled"
          ? "cancelled"
          : pending
            ? "payment_pending"
            : live.length && live.every((l) => l.paid >= l.qty)
              ? "paid"
              : "open";
    return {
      ...order,
      lines,
      status,
      total: live.reduce((a, l) => a + l.price * l.qty, 0),
      balance: lines.reduce((a, l) => a + l.remaining * l.price, 0),
      saleIds: sales.map((s) => s.id),
      refunded: sourceSales.filter((sale) => sale.status === "refunded" && sales.some((original) => original.id === sale.parentId))
        .reduce((sum, sale) => sum + Math.abs(sale.total), 0) +
        sales.filter((sale) => !sale.refundId).reduce((sum, sale) => sum +
          (sale.mercadoPago?.adjustments ?? []).reduce((amount, item) => amount + item.cents, 0), 0),
    };
  }
  const orders = () => {
    const sales = cafeSales();
    return all("cafeOrder").map((order) => orderView(order, sales));
  };
  const state = () => ({
    floor: get("cafeFloor", "main") || { id: "main", version: 0, elements: [] },
    tables: all("cafeTable"),
    orders: orders(),
    menu: all("cafeMenu"),
    extras: all("cafeExtra"),
    reservations: all("cafeReservation"),
  });
  const tableFree = (id, orderId) =>
    !orders().some(
      (o) =>
        o.id !== orderId &&
        o.tableId === id &&
        ["open", "payment_pending"].includes(o.status),
    );
  function tableCheck(id, orderId) {
    const table = get("cafeTable", id);
    assert(table && table.active !== false, "Mesa no disponible.");
    assert(tableFree(id, orderId), "La mesa ya tiene un pedido abierto.");
    return table;
  }
  function mutable(id, version) {
    assert(!isEmitting(), "Esperá a que termine el cobro en curso.");
    const order = get("cafeOrder", id);
    assert(order, "Pedido no encontrado.");
    assert(
      order.version === Number(version),
      "El pedido cambió en otra computadora. Actualizá antes de continuar.",
    );
    return order;
  }
  function save(order, event) {
    order.version++;
    order.updatedAt = now();
    order.history.push({ at: now(), event });
    put("cafeOrder", order);
    return orderView(order);
  }
  app.post("/api/cafe/floor", (req, res) => {
    const b = req.body,
      current = get("cafeFloor", "main");
    assert(
      b.version === (current?.version || 0),
      "El plano cambió en otra PC. Cerrá el editor y volvé a abrirlo para cargar la última versión.",
    );
    assert(
      Array.isArray(b.elements) && b.elements.length <= 250,
      "El plano admite hasta 250 elementos.",
    );
    assert(
      Array.isArray(b.newTables || []) && (b.newTables || []).length <= 250,
      "Mesas nuevas inválidas.",
    );
    const newTables = (b.newTables || []).map((t) => ({
      id: t.id,
      name: text(t.name, 50),
      area: text(t.area, 50) || "Salón",
      seats: t.seats,
      active: true,
    }));
    const knownIds = new Set(all("cafeTable").map((t) => t.id));
    const knownNames = new Set(all("cafeTable").map((t) => t.name));
    for (const t of newTables) {
      assert(
        validId(t.id) &&
          !knownIds.has(t.id) &&
          t.name &&
          !knownNames.has(t.name),
        "Ya existe una mesa con ese nombre o identificador. Revisá las mesas nuevas.",
      );
      assert(
        Number.isInteger(t.seats) && t.seats >= 1 && t.seats <= 100,
        "Cantidad de lugares inválida.",
      );
      knownIds.add(t.id);
      knownNames.add(t.name);
    }
    assert(
      Array.isArray(b.rooms || []) && (b.rooms || []).length <= 30,
      "Se admiten hasta 30 salas.",
    );
    const rooms = [
      ...new Set((b.rooms || []).map((r) => text(r, 50)).filter(Boolean)),
    ];
    const ids = new Set(),
      tables = new Set();
    const elements = b.elements.map((e) => {
      assert(validId(e.id) && !ids.has(e.id), "Elemento duplicado o inválido.");
      ids.add(e.id);
      assert(
        ["table", "wall", "bar", "door", "zone"].includes(e.kind),
        "Tipo de elemento inválido.",
      );
      assert(
        [e.x, e.y, e.width, e.height].every(Number.isFinite) &&
          e.x >= 0 &&
          e.y >= 0 &&
          e.width >= 10 &&
          e.height >= 10 &&
          e.x + e.width <= 1000 &&
          e.y + e.height <= 650,
        "El elemento debe quedar dentro del plano.",
      );
      if (e.kind === "table") {
        assert(
          knownIds.has(e.tableId) && !tables.has(e.tableId),
          "Mesa inexistente o repetida en el plano.",
        );
        tables.add(e.tableId);
      }
      return {
        id: e.id,
        kind: e.kind,
        x: e.x,
        y: e.y,
        width: e.width,
        height: e.height,
        label: text(e.label, 50),
        round: e.round === true,
        room:
          text(e.room, 50) ||
          (e.kind === "table"
            ? (
                get("cafeTable", e.tableId) ||
                newTables.find((t) => t.id === e.tableId)
              )?.area
            : "General") ||
          "Salón",
        ...(e.kind === "table" ? { tableId: e.tableId } : {}),
      };
    });
    const floor = {
      id: "main",
      version: (current?.version || 0) + 1,
      elements,
      rooms,
    };
    assert(
      newTables.every((t) => tables.has(t.id)),
      "Las mesas nuevas deben estar ubicadas en el plano.",
    );
    transaction(() => {
      for (const t of newTables) put("cafeTable", t);
      put("cafeFloor", floor);
    });
    res.json(floor);
  });
  app.post("/api/cafe/tables", (req, res) => {
    const b = req.body;
    assert(validId(b.id) && text(b.name), "Nombre de mesa inválido.");
    assert(
      Number.isInteger(b.seats) && b.seats > 0 && b.seats <= 100,
      "Cantidad de lugares inválida.",
    );
    assert(
      !all("cafeTable").some((t) => t.id !== b.id && t.name === text(b.name)),
      "Ya existe una mesa con ese nombre.",
    );
    if (b.active === false)
      assert(tableFree(b.id), "No podés desactivar una mesa ocupada.");
    const floor = get("cafeFloor", "main");
    const roomsByTable = new Map((floor?.elements ?? []).filter((element)=>element.kind==="table").map((element)=>[element.tableId,element.room]));
    const gridSlot = b.gridSlot === "" || b.gridSlot == null ? undefined : Number(b.gridSlot);
    const area = text(b.area, 50) || "Salón";
    assert(gridSlot === undefined || (Number.isInteger(gridSlot) && gridSlot >= 1 && gridSlot <= 120), "La casilla debe estar entre 1 y 120.");
    assert(gridSlot === undefined || !all("cafeTable").some((table) => table.id !== b.id && (roomsByTable.get(table.id)||table.area) === area && table.gridSlot === gridSlot), "Esa casilla ya está ocupada en el sector.");
    const table = {
      id: b.id,
      name: text(b.name, 50),
      area,
      ...(gridSlot !== undefined && {gridSlot}),
      seats: b.seats,
      active: b.active !== false,
    };
    const moved = floor?.elements.some(
      (element) => element.kind === "table" && element.tableId === table.id &&
        element.room && element.room !== table.area,
    );
    transaction(() => {
      put("cafeTable", table);
      if (moved) {
        put("cafeFloor", {
          ...floor,
          version: floor.version + 1,
          elements: floor.elements.map((element) =>
            element.kind === "table" && element.tableId === table.id
              ? { ...element, room: table.area }
              : element,
          ),
        });
      }
    });
    res.json(table);
  });
  app.post("/api/cafe/menu", (req, res) => {
    const b = req.body;
    assert(get("product", b.id), "Producto no encontrado.");
    assert(["bar", "kitchen"].includes(b.station), "Sector inválido.");
    const item = {
      id: b.id,
      station: b.station,
      available: b.available !== false,
    };
    put("cafeMenu", item);
    res.json(item);
  });
  app.post("/api/cafe/extras", (req, res) => {
    const b = req.body;
    assert(validId(b.id) && text(b.name), "Nombre inválido.");
    assert(
      Number.isSafeInteger(b.price) && b.price >= 0 && b.price <= 10000000,
      "Precio inválido.",
    );
    const extra = {
      id: b.id,
      name: text(b.name, 60),
      price: b.price,
      active: b.active !== false,
    };
    put("cafeExtra", extra);
    res.json(extra);
  });
  app.post("/api/cafe/orders", (req, res) => {
    assert(!isEmitting(), "Esperá a que termine el cobro.");
    const b = req.body;
    assert(validId(b.id), "Identificador inválido.");
    const existing = get("cafeOrder", b.id);
    if (existing) return res.json(orderView(existing));
    assert(
      ["table", "takeaway", "delivery"].includes(b.kind),
      "Tipo de pedido inválido.",
    );
    assert(
      Number.isInteger(b.guests) && b.guests >= 1 && b.guests <= 100,
      "Cantidad de personas inválida.",
    );
    let reservation = b.reservationId
      ? get("cafeReservation", b.reservationId)
      : null;
    if (b.reservationId)
      assert(
        reservation?.status === "reserved",
        "La reserva ya fue atendida o cancelada.",
      );
    if (b.kind === "table") tableCheck(b.tableId);
    if (b.kind === "delivery")
      assert(
        text(b.address) && text(b.phone),
        "Ingresá dirección y teléfono para delivery.",
      );
    const order = {
      id: b.id,
      number:
        all("cafeOrder").reduce((n, o) => Math.max(n, o.number || 0), 0) + 1,
      kind: b.kind,
      tableId: b.kind === "table" ? b.tableId : null,
      name: text(b.name, 80) || "Pedido",
      guests: b.guests,
      waiter: text(b.waiter, 60),
      phone: text(b.phone, 50),
      address: text(b.address, 200),
      notes: text(b.notes, 300),
      status: "open",
      version: 1,
      createdAt: now(),
      updatedAt: now(),
      lines: [],
      history: [{ at: now(), event: "Pedido abierto" }],
    };
    transaction(() => {
      put("cafeOrder", order);
      if (reservation)
        put("cafeReservation", {
          ...reservation,
          status: "seated",
          orderId: order.id,
        });
    });
    res.json(orderView(order));
  });
  app.post("/api/cafe/orders/:id", (req, res) => {
    const b = req.body,
      order = mutable(req.params.id, b.version),
      view = orderView(order);
    assert(
      view.status !== "merged",
      "La cuenta fue unida a otro pedido. Abrí la cuenta de destino.",
    );
    if (b.action === "merge") {
      assert(b.sourceId !== order.id, "Elegí otra cuenta para unir.");
      const source = mutable(b.sourceId, b.sourceVersion);
      const sourceView = orderView(source);
      assert(
        view.status === "open" && sourceView.status === "open",
        "Solo se unen cuentas abiertas.",
      );
      assert(
        !all("sale").some((s) => [order.id, source.id].includes(s.cafeOrderId)),
        "No se pueden unir cuentas con comprobantes registrados. Cobrá el saldo por separado.",
      );
      assert(
        order.lines.length + source.lines.length <= 200 &&
          order.guests + source.guests <= 100,
        "La cuenta unida excede 200 líneas o 100 comensales.",
      );
      assert(source.lines.length > 0, "La cuenta de origen no tiene consumos.");
      assert(
        !source.lines.some((l) => order.lines.some((t) => t.id === l.id)),
        "Hay identificadores de producto repetidos entre las cuentas.",
      );
      if (order.diners?.length || source.diners?.length) {
        for (const current of [order, source])
          if (!current.diners?.length) {
            current.diners = [
              { id: randomUUID(), name: `Cuenta #${current.number}` },
            ];
            current.lines = current.lines.map((l) => ({
              ...l,
              diners: { [current.diners[0].id]: l.qty },
            }));
          }
        const ids = new Set(order.diners.map((d) => d.id));
        const remap = Object.fromEntries(
          source.diners.map((d) => [d.id, ids.has(d.id) ? randomUUID() : d.id]),
        );
        source.lines = source.lines.map((l) => ({
          ...l,
          diners: Object.fromEntries(
            Object.entries(l.diners || {}).map(([id, q]) => [remap[id], q]),
          ),
        }));
        order.diners.push(
          ...source.diners.map((d) => ({ ...d, id: remap[d.id] })),
        );
        assert(order.diners.length <= 100, "Se admiten hasta 100 comensales.");
      }
      order.lines.push(
        ...source.lines.map((l) => ({
          ...l,
          originOrderId: l.originOrderId || source.id,
          originOrderNumber: l.originOrderNumber || source.number,
          note: [l.note, source.notes ? `Cuenta #${source.number}: ${source.notes}` : ""].filter(Boolean).join(" · "),
        })),
      );
      order.guests += source.guests;
      order.mergedFrom = [
        ...(order.mergedFrom || []),
        {
          id: source.id,
          number: source.number,
          at: now(),
          notes: source.notes,
        },
      ];
      source.lines = [];
      source.status = "merged";
      source.mergedInto = order.id;
      source.diners = [];
      let result;
      transaction(() => {
        save(source, `Cuenta unida a #${order.number}`);
        result = save(order, `Se agregó la cuenta #${source.number}`);
      });
      return res.json(result);
    }
    assert(
      view.status !== "cancelled" || b.action === "ack-cancel",
      "El pedido está cancelado.",
    );
    if (b.action === "ack-cancel") {
      const line = order.lines.find((l) => l.id === b.lineId);
      assert(
        line &&
          line.stage === "cancelled" &&
          line.sentAt &&
          !line.cancelAcknowledged,
        "Cancelación ya confirmada o no enviada.",
      );
      line.cancelAcknowledged = true;
    } else if (b.action === "stage") {
      const line = order.lines.find((l) => l.id === b.lineId);
      assert(line && stages.includes(b.stage), "Línea o estado inválido.");
      const next = { queued: "preparing", preparing: "ready", ready: "served" };
      assert(
        next[line.stage] === b.stage,
        "La comanda cambió. Revisá su estado.",
      );
      if (b.stage === "preparing") line.preparingAt = now();
      if (b.stage === "ready") line.readyAt = now();
      line.stage = b.stage;
      line.stageAt = now();
    } else {
      assert(
        view.status === "open" ||
          (b.action === "send" && view.status === "paid"),
        "El pedido está cobrado o tiene un pago pendiente.",
      );
      if (b.action === "assign-diners") {
        assignDiners(
          order,
          b,
          all("sale").filter(
            (s) => s.cafeOrderId === order.id && activePayment(s),
          ),
        );
      } else if (b.action === "add") {
        assert(
          validId(b.lineId) && !order.lines.some((l) => l.id === b.lineId),
          "La línea ya está registrada.",
        );
        assert(order.lines.length < 200, "El pedido admite hasta 200 líneas.");
        const product = get("product", b.productId),
          menu = get("cafeMenu", b.productId);
        assert(
          product && menu?.available !== false,
          "Producto no disponible en la carta.",
        );
        assert(
          Number.isInteger(b.qty) && b.qty > 0 && b.qty <= 1000,
          "Cantidad inválida.",
        );
        assert(
          Array.isArray(b.extras || []) &&
            (b.extras || []).length <= 10 &&
            new Set(b.extras || []).size === (b.extras || []).length,
          "Adicionales inválidos.",
        );
        const extras = (b.extras || []).map((id) => {
          const e = get("cafeExtra", id);
          assert(e && e.active, "Adicional no disponible.");
          return { id: e.id, name: e.name, price: e.price };
        });
        order.lines.push({
          id: b.lineId,
          productId: product.id,
          name: product.name,
          sku: product.sku,
          price: product.price + extras.reduce((n, e) => n + e.price, 0),
          vat: product.vat,
          qty: b.qty,
          ...(order.diners?.length
            ? { diners: { [order.diners[0].id]: b.qty } }
            : {}),
          extras,
          note: text(b.note, 200),
          station: menu?.station || "bar",
          stage: "draft",
          createdAt: now(),
        });
      } else if (b.action === "send") {
        const lines = order.lines.filter((l) => l.stage === "draft");
        assert(lines.length, "No hay productos nuevos para enviar.");
        for (const line of lines) {
          line.stage = "queued";
          line.sentAt = now();
          line.stageAt = now();
        }
      } else if (b.action === "cancel-line") {
        const line = order.lines.find((l) => l.id === b.lineId),
          current = view.lines.find((l) => l.id === b.lineId);
        assert(
          line &&
            line.stage !== "cancelled" &&
            !current.paid &&
            !current.pending,
          "No se puede quitar una línea cobrada. Registrá la devolución desde Comprobantes.",
        );
        assert(text(b.reason), "Indicá el motivo.");
        line.stage = "cancelled";
        line.cancelReason = text(b.reason, 200);
        line.stageAt = now();
      } else if (b.action === "move") {
        assert(order.kind === "table", "Solo se trasladan pedidos de mesas.");
        tableCheck(b.tableId, order.id);
        order.tableId = b.tableId;
      } else if (b.action === "details") {
        order.name = text(b.name, 80) || order.name;
        order.waiter = text(b.waiter, 60);
        order.notes = text(b.notes, 300);
        order.address = text(b.address, 200);
        order.phone = text(b.phone, 50);
        if (order.kind === "delivery")
          assert(
            order.address && order.phone,
            "Completá dirección y teléfono.",
          );
      } else if (b.action === "cancel") {
        assert(
          !view.lines.some((l) => l.paid || l.pending),
          "El pedido tiene cobros. Devolvelos desde Comprobantes.",
        );
        assert(text(b.reason), "Indicá el motivo.");
        order.status = "cancelled";
        order.cancelReason = text(b.reason, 200);
        for (const line of order.lines) {
          if (line.stage !== "cancelled") {
            line.stage = "cancelled";
            line.cancelReason = order.cancelReason;
            line.stageAt = now();
          }
        }
      } else throw Error("Acción inválida.");
    }
    res.json(
      save(order, `${b.action}${b.reason ? ": " + text(b.reason, 200) : ""}`),
    );
  });
  app.post("/api/cafe/reservations", (req, res) => {
    const b = req.body;
    assert(validId(b.id), "Identificador inválido.");
    const existing = get("cafeReservation", b.id);
    if (b.action === "cancel") {
      assert(existing?.status === "reserved", "Reserva no disponible.");
      put("cafeReservation", { ...existing, status: "cancelled" });
      return res.json({ ok: true });
    }
    assert(!existing, "La reserva ya existe.");
    assert(
      text(b.name) &&
        Number.isInteger(b.guests) &&
        b.guests > 0 &&
        b.guests <= 100,
      "Nombre o cantidad inválidos.",
    );
    assert(
      Number.isFinite(Date.parse(b.at)) &&
        Date.parse(b.at) >= Date.now() - 60000,
      "Elegí una fecha futura.",
    );
    if (b.tableId) {
      const table = get("cafeTable", b.tableId);
      assert(
        table && table.active !== false && table.seats >= b.guests,
        "Mesa no disponible para esa cantidad.",
      );
      assert(
        !all("cafeReservation").some(
          (r) =>
            r.status === "reserved" &&
            r.tableId === b.tableId &&
            Math.abs(Date.parse(r.at) - Date.parse(b.at)) < 90 * 60000,
        ),
        "La mesa ya tiene una reserva en ese horario (margen de 90 minutos).",
      );
    }
    const item = {
      id: b.id,
      name: text(b.name, 80),
      phone: text(b.phone, 50),
      guests: b.guests,
      at: new Date(b.at).toISOString(),
      tableId: b.tableId || null,
      notes: text(b.notes, 200),
      status: "reserved",
    };
    put("cafeReservation", item);
    res.json(item);
  });
  function checkout(body, config) {
    const order = mutable(body.cafeOrderId, body.cafeVersion),
      view = orderView(order);
    assert(
      view.status === "open",
      "El pedido está cerrado o tiene un cobro pendiente.",
    );
    assert(
      Array.isArray(body.cafeItems) &&
        body.cafeItems.length > 0 &&
        new Set(body.cafeItems.map((l) => l.id)).size === body.cafeItems.length,
      "Seleccioná productos únicos para cobrar.",
    );
    const diner = order.diners?.length
      ? order.diners.find((d) => d.id === body.cafeDinerId)
      : null;
    assert(!order.diners?.length || diner, "Elegí el comensal que va a pagar.");
    assert(!body.cafeDinerId || diner, "Comensal inexistente.");
    const selected = body.cafeItems.map((item) => {
      const line = view.lines.find((l) => l.id === item.id);
      assert(
        line &&
          Number.isInteger(item.qty) &&
          item.qty > 0 &&
          item.qty <= line.remaining &&
          (!diner || item.qty <= (line.dinerRemaining[diner.id] || 0)),
        "La cantidad a cobrar ya no está disponible. Actualizá el pedido.",
      );
      return { ...line, qty: item.qty };
    });
    const products = selected.map((line) => {
      const product = get("product", line.productId);
      assert(product, "Producto no encontrado.");
      return {
        ...product,
        id: line.id,
        name:
          line.name +
          (line.extras.length
            ? " · " + line.extras.map((e) => e.name).join(", ")
            : ""),
        price: line.price,
        vat: line.vat,
      };
    });
    const lines = calculate(
      selected.map((l) => ({ id: l.id, qty: l.qty })),
      products,
      body.discount || 0,
      config.controlStock !== false,
    ).map((l) => ({
      ...l,
      stockProductId: selected.find((x) => x.id === l.id).productId,
      cafeLineId: l.id,
    }));
    return {
      lines,
      cafeOrderId: order.id,
      cafeOrderNumber: order.number,
      cafeDinerId: diner?.id,
      cafeDinerName: diner?.name,
      cafeLabel:
        order.kind === "table"
          ? get("cafeTable", order.tableId)?.name
          : order.kind === "delivery"
            ? "Delivery"
            : "Para llevar",
    };
  }
  return { state, checkout };
}
