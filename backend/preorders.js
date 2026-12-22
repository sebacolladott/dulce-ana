import { randomUUID } from "node:crypto";
import { assert, text, localDate } from "./domain.js";
import { paymentAmount } from "./payments.js";

const stages = { pending: "preparing", preparing: "ready", ready: "delivered" };
function validDue(due) {
  if (
    typeof due !== "string" ||
    !/^\d{4}-\d\d-\d\dT([01]\d|2[0-3]):[0-5]\d$/.test(due)
  )
    return false;
  const time = Date.parse(due + "Z");
  return (
    Number.isFinite(time) && new Date(time).toISOString().slice(0, 16) === due
  );
}
export function validOrder(o) {
  const nonempty = (s) => typeof s === "string" && !!s.trim();
  return (
    nonempty(o.customer) &&
    nonempty(o.detail) &&
    typeof o.contact === "string" &&
    validDue(o.due) &&
    Number.isSafeInteger(o.total) &&
    o.total > 0 &&
    o.total <= 10000000000 &&
    Number.isSafeInteger(o.deposit) &&
    o.deposit >= 0 &&
    o.deposit <= o.total &&
    Number.isSafeInteger(o.version) &&
    o.version >= 0 &&
    (Object.hasOwn(stages, o.status) ||
      ["cancelled", "delivered"].includes(o.status)) &&
    (o.status === "delivered" ? nonempty(o.saleId) : o.saleId === undefined) &&
    (o.deposit ? nonempty(o.depositId) : o.depositId === undefined) &&
    (o.deposit && !Object.hasOwn(stages, o.status)
      ? nonempty(o.settlementId)
      : o.settlementId === undefined)
  );
}
export function registerOrders(app, { get, put, all, transaction, openShift }) {
  function movement(req, order, reason, amount) {
    const shift = openShift(req.panTerminal);
    assert(
      shift && shift.id === req.body.shiftId,
      "Abrí la caja y revisá el turno actual.",
    );
    const id = randomUUID();
    put("cashMovement", {
      id,
      at: new Date().toISOString(),
      shiftId: shift.id,
      terminalId: req.panTerminal,
      type: amount > 0 ? "ingreso" : "retiro",
      reason: reason + " · " + order.customer + " · " + order.id.slice(-6),
      amount,
      orderId: order.id,
      appliedDeposit: order.status === "delivered",
    });
    return id;
  }
  app.post("/api/operations/orders", (req, res) => {
    const b = req.body ?? {};
    assert(
      typeof b.id === "string" && /^[a-zA-Z0-9-]{10,80}$/.test(b.id),
      "Identificador de pedido inválido.",
    );
    res.json(
      transaction(() => {
        const previous = get("preorder", b.id);
        if (b.action === "create") {
          const fields = {
            customer: text(b.customer),
            contact: text(b.contact, 80),
            detail: text(b.detail, 1000),
            due: b.due,
            total: b.total,
            deposit: b.deposit,
          };
          if (previous) {
            assert(
              Object.entries(fields).every(([k, v]) => previous[k] === v),
              "El pedido ya existe. Actualizá la agenda.",
            );
            return previous;
          }
          const order = {
            id: b.id,
            ...fields,
            at: new Date().toISOString(),
            status: "pending",
            version: 0,
          };
          assert(
            validDue(order.due) && order.due.slice(0, 10) >= localDate(),
            "Revisá la fecha de entrega.",
          );
          assert(
            Number.isSafeInteger(order.deposit) &&
              order.deposit >= 0 &&
              order.deposit <= order.total,
            "La seña debe estar entre cero y el total.",
          );
          if (order.deposit)
            order.depositId = movement(req, order, "Seña", order.deposit);
          assert(
            validOrder(order),
            "Revisá cliente, detalle e importes del pedido.",
          );
          put("preorder", order);
          return order;
        }
        assert(
          previous &&
            Object.hasOwn(stages, previous.status) &&
            previous.version === b.version,
          "El pedido cambió. Actualizá la agenda.",
        );
        const order = {
          ...previous,
          version: previous.version + 1,
          updatedAt: new Date().toISOString(),
        };
        if (b.action === "deposit") {
          assert(
            !order.deposit &&
              Number.isSafeInteger(b.deposit) &&
              b.deposit > 0 &&
              b.deposit <= order.total,
            "Seña inválida o ya registrada.",
          );
          order.deposit = b.deposit;
          order.depositId = movement(req, order, "Seña", order.deposit);
        } else {
          assert(
            b.action === "cancelled" || b.action === stages[previous.status],
            "Estado de pedido inválido.",
          );
          order.status = b.action;
          if (order.status === "delivered") {
            const sale = typeof b.saleId === "string" && get("sale", b.saleId);
            const shift = openShift(req.panTerminal);
            assert(
              shift &&
                shift.id === b.shiftId &&
                sale &&
                sale.shiftId === shift.id &&
                sale.createdAt >= order.at &&
                ["authorized", "internal"].includes(sale.status) &&
                sale.environment !== "homologation" &&
                !sale.parentId &&
                !sale.refundId &&
                !sale.cafeOrderId &&
                sale.affectsCash !== false &&
                sale.total === order.total &&
                paymentAmount(sale, "Efectivo") >= order.deposit &&
                !all("sale").some(
                  (s) =>
                    s.parentId === sale.id &&
                    s.kind === "credit" &&
                    s.status !== "rejected",
                ) &&
                !all("preorder").some((o) => o.saleId === sale.id),
              "Elegí una venta disponible de esta caja por el total, con la seña incluida en efectivo.",
            );
            order.saleId = sale.id;
          }
          if (
            order.deposit &&
            ["cancelled", "delivered"].includes(order.status)
          ) {
            assert(
              b.confirmDeposit === true,
              "Confirmá el destino de la seña.",
            );
            order.settlementId = movement(
              req,
              order,
              order.status === "delivered"
                ? "Aplicación de seña"
                : "Devolución de seña",
              -order.deposit,
            );
          }
        }
        assert(validOrder(order), "Pedido inválido.");
        put("preorder", order);
        return order;
      }),
    );
  });
}
