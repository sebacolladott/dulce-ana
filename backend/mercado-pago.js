import { createHash, randomUUID } from "node:crypto";
import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assert } from "./domain.js";

const methods = {
  qr: "Transferencia",
  credit_card: "Crédito",
  debit_card: "Débito",
  prepaid_card: "Débito",
};
const failedStates = new Set(["canceled", "expired", "failed", "refunded"]);
const rejectedCreate = new Set([400, 401, 403, 404, 422]);
const kind = "mercadoPagoOrder";

export function createMercadoPago({
  get,
  all,
  put,
  transaction,
  operations,
  directory,
  isClient = () => false,
  fetchOrder = fetch,
}) {
  const inherited = {
    qr: {
      token: process.env.MP_QR_ACCESS_TOKEN || process.env.MP_ACCESS_TOKEN,
      target: process.env.MP_QR_POS_ID,
    },
    point: {
      token: process.env.MP_POINT_ACCESS_TOKEN || process.env.MP_ACCESS_TOKEN,
      target: process.env.MP_POINT_TERMINAL_ID,
    },
  };
  const configPath = directory && join(directory, "mercado-pago.local.json");
  let saved = {};
  let settingsError = "";
  if (configPath) {
    try {
      const config = JSON.parse(readFileSync(configPath, "utf8"));
      if (!config || typeof config !== "object" || Array.isArray(config))
        throw Error();
      for (const channel of Object.keys(inherited)) {
        if (!Object.hasOwn(config, channel)) continue;
        const entry = config[channel];
        if (
          typeof entry?.enabled !== "boolean" ||
          typeof entry.target !== "string" ||
          typeof entry.token !== "string"
        ) {
          settingsError =
            "Hay datos de Mercado Pago inválidos. Revisá y guardá la configuración.";
          saved[channel] = { enabled: false, target: "", token: "" };
        } else saved[channel] = entry;
      }
    } catch (error) {
      if (error.code !== "ENOENT") {
        settingsError =
          "No se pudo leer la configuración de Mercado Pago. Volvé a ingresar las credenciales y guardalas.";
        saved = Object.fromEntries(
          Object.keys(inherited).map((channel) => [
            channel,
            { enabled: false, target: "", token: "" },
          ]),
        );
      }
    }
  }
  const configFor = (channel) => {
    const defaults = inherited[channel];
    return (
      saved[channel] ?? {
        ...defaults,
        enabled: Boolean(defaults.token && defaults.target),
      }
    );
  };
  const configured = (channel) => {
    const config = configFor(channel);
    return Boolean(config.enabled && config.token && config.target);
  };
  const fingerprint = (channel) =>
    createHash("sha256").update(configFor(channel).token).digest("hex");
  const pending = (terminal) =>
    all(kind).find(
      (order) =>
        order.state === "pending" &&
        (terminal === undefined || order.terminal === terminal),
    );
  function settings() {
    const channels = Object.fromEntries(
      Object.keys(inherited).map((channel) => {
        const { enabled, target, token } = configFor(channel);
        return [
          channel,
          { enabled, target: target || "", hasToken: Boolean(token) },
        ];
      }),
    );
    return { ...channels, error: settingsError };
  }

  function configure({ channel, enabled, target, token }) {
    assert(
      configPath && Object.hasOwn(inherited, channel),
      "Medio de pago inválido.",
    );
    assert(
      typeof enabled === "boolean" &&
        typeof target === "string" &&
        typeof token === "string",
      "Configuración de Mercado Pago inválida.",
    );
    target = target.trim();
    token = token.trim() || configFor(channel).token || "";
    assert(
      !target || /^[A-Za-z0-9_.-]{1,120}$/.test(target),
      "Ingresá el identificador completo de Mercado Pago.",
    );
    assert(
      !token || /^[A-Za-z0-9_-]{12,512}$/.test(token),
      "Access Token inválido.",
    );
    assert(
      !enabled || (target && token),
      "Completá el identificador y el Access Token para activar el medio.",
    );
    const unsettled = all(kind).filter(
      (order) => order.state === "pending" && order.channel === channel,
    );
    if (unsettled.length) {
      const restoring =
        !configured(channel) &&
        enabled &&
        unsettled.every(
          (order) =>
            order.target === target &&
            order.credential ===
              createHash("sha256").update(token).digest("hex"),
        );
      assert(
        restoring,
        "Resolvé los cobros pendientes de este medio antes de modificarlo. Si se perdió la configuración, restaurá la credencial y el identificador originales.",
      );
    }
    const next = { ...saved, [channel]: { enabled, target, token } };
    const temporary = configPath + "." + randomUUID() + ".tmp";
    try {
      writeFileSync(temporary, JSON.stringify(next), {
        mode: 0o600,
        flag: "wx",
      });
      renameSync(temporary, configPath);
    } catch {
      rmSync(temporary, { force: true });
      throw new Error(
        "No se pudo guardar la configuración local de Mercado Pago.",
      );
    }
    saved = next;
    settingsError = "";
    return settings();
  }
  const view = (order) => ({
    id: order.id,
    channel: order.channel,
    state: order.state,
    providerStatus: order.providerStatus,
    qr: order.state === "pending" ? order.qr : undefined,
    total: order.sale.total,
    message: order.message,
    ...(order.state === "paid" && { sale: get("sale", order.id) }),
  });
  const state = (terminal) => {
    const order = pending(terminal);
    return {
      qr: configured("qr"),
      point: configured("point"),
      pending: order ? view(order) : null,
    };
  };

  async function request(
    channel,
    path,
    { method = "GET", key, body, atTerminal } = {},
  ) {
    assert(
      configFor(channel).token,
      "Configurá Mercado Pago en el equipo principal de Dulce Ana.",
    );
    const response = await fetchOrder(
      "https://api.mercadopago.com/v1/orders" + path,
      {
        method,
        headers: {
          Authorization: "Bearer " + configFor(channel).token,
          ...(body && { "Content-Type": "application/json" }),
          ...(key && { "X-Idempotency-Key": key }),
          ...(atTerminal && { "x-allow-cancelable-status": "at_terminal" }),
        },
        ...(body && { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(9000),
        redirect: "error",
      },
    );
    if (!response.ok) {
      const error = new Error(
        "Mercado Pago respondió HTTP " + response.status + ".",
      );
      error.status = response.status;
      throw error;
    }
    return response.status === 202 ? {} : response.json();
  }

  function release(order, providerStatus, message) {
    const next = { ...order, state: "failed", providerStatus, message };
    transaction(() => {
      operations.saleStock(order.sale, 1, "liberación de cobro Mercado Pago");
      put(kind, next);
    });
    return next;
  }

  function applyResponse(order, result) {
    assert(
      typeof result.id === "string" &&
        result.id &&
        (!order.remoteId || order.remoteId === result.id) &&
        result.type === order.channel &&
        result.external_reference === order.reference &&
        (!result.currency || result.currency === "ARS"),
      "Mercado Pago devolvió una orden que no coincide con el cobro.",
    );
    const next = {
      ...order,
      remoteId: result.id,
      providerStatus: result.status,
      qr: result.type_response?.qr_data || order.qr,
    };
    if (failedStates.has(result.status)) {
      return release(
        next,
        result.status,
        "Mercado Pago confirmó que el cobro no se completó.",
      );
    }
    if (result.status === "processed") {
      const payments = result.transactions?.payments;
      const payment = payments?.[0];
      const method =
        methods[order.channel === "qr" ? "qr" : payment?.payment_method?.type];
      if (
        result.status_detail === "partially_refunded" ||
        payments?.length !== 1 ||
        payment.status !== "processed" ||
        payment.status_detail !== "accredited" ||
        Math.round(Number(payment.amount) * 100) !== order.sale.total ||
        !payment.id ||
        !method
      ) {
        next.message =
          "El pago requiere revisión en Mercado Pago. Dulce Ana todavía no registró la venta.";
        put(kind, next);
        return next;
      }
      const sale = {
        ...order.sale,
        payment: method,
        mercadoPago: {
          channel: order.channel,
          orderId: result.id,
          paymentId: payment.id,
        },
      };
      next.state = "paid";
      transaction(() => {
        put("sale", sale);
        put(kind, next);
      });
      return next;
    }
    next.message =
      result.status === "action_required"
        ? "Revisá el resultado en la terminal Point."
        : undefined;
    put(kind, next);
    return next;
  }

  const inFlight = new Map();
  async function sync(order, action, fresh = false) {
    if (order.state !== "pending") return view(order);
    if (inFlight.has(order.id)) {
      const result = await inFlight.get(order.id);
      if (action !== "cancel" || result.state !== "pending") return result;
      return sync(get(kind, order.id), action);
    }
    const task = (async () => {
      try {
        const { channel, sale } = order;
        if (!configured(channel) || order.credential !== fingerprint(channel)) {
          return {
            ...view(order),
            message:
              "Restaurá la credencial original de Mercado Pago para recuperar este cobro.",
          };
        }
        const path = order.remoteId
          ? "/" + encodeURIComponent(order.remoteId)
          : "";
        let result;
        if (!path) {
          const amount = (sale.total / 100).toFixed(2);
          result = await request(channel, "", {
            method: "POST",
            key: order.reference,
            body: {
              type: channel,
              external_reference: order.reference,
              expiration_time: "PT15M",
              transactions: { payments: [{ amount }] },
              ...(channel === "qr"
                ? {
                    total_amount: amount,
                    description: "Venta Dulce Ana",
                    config: {
                      qr: { external_pos_id: order.target, mode: "dynamic" },
                    },
                  }
                : { config: { point: { terminal_id: order.target } } }),
            },
          });
        } else result = await request(channel, path);
        const updated = applyResponse(order, result);
        if (action !== "cancel" || updated.state !== "pending")
          return view(updated);
        const cancelable =
          updated.providerStatus === "created" ||
          (channel === "point" && updated.providerStatus === "at_terminal");
        if (!cancelable)
          return {
            ...view(updated),
            message: "Mercado Pago todavía no permite cancelar este cobro.",
          };
        const orderPath = "/" + encodeURIComponent(updated.remoteId);
        try {
          await request(channel, orderPath + "/cancel", {
            method: "POST",
            key: "cancel-" + order.reference,
            atTerminal: updated.providerStatus === "at_terminal",
          });
        } catch {
          // El pago puede haberse acreditado durante el intento de cancelar.
        }
        return view(applyResponse(updated, await request(channel, orderPath)));
      } catch (error) {
        if (fresh && rejectedCreate.has(error.status))
          return view(
            release(
              order,
              "rejected",
              error.message + " Revisá la configuración del cobro.",
            ),
          );
        return {
          ...view(order),
          message:
            "No se pudo verificar el cobro. Consultá de nuevo antes de repetirlo.",
        };
      }
    })();
    inFlight.set(order.id, task);
    try {
      return await task;
    } finally {
      inFlight.delete(order.id);
    }
  }

  async function refund(sale, { consultOnly = false } = {}) {
    const { channel, orderId, paymentId } = sale.mercadoPago;
    const path = "/" + encodeURIComponent(orderId);
    const verify = (result) => {
      assert(
        result.id === orderId &&
          result.type === channel &&
          (!result.currency || result.currency === "ARS") &&
          result.transactions?.payments?.some(
            (payment) =>
              payment.id === paymentId &&
              Math.round(Number(payment.amount) * 100) === sale.total,
          ),
        "La orden de Mercado Pago no coincide con el comprobante.",
      );
    };
    let result = await request(channel, path);
    verify(result);
    if (
      result.status_detail === "partially_refunded" ||
      (consultOnly && result.status !== "refunded")
    ) {
      const refunds = new Map();
      for (const item of result.transactions?.refunds ?? []) {
        if (item.status !== "processed" || item.transaction_id !== paymentId)
          continue;
        const cents = Math.round(Number(item.amount) * 100);
        assert(
          typeof item.id === "string" &&
            item.id &&
            Number.isSafeInteger(cents) &&
            cents > 0,
          "Mercado Pago devolvió un reintegro con datos inválidos.",
        );
        refunds.set(item.id, { id: item.id, cents });
      }
      return { complete: false, refunds: [...refunds.values()] };
    }
    if (result.status !== "refunded") {
      assert(
        result.status === "processed" &&
          result.status_detail !== "partially_refunded",
        "El pago no está en condiciones de recibir un reintegro total.",
      );
      try {
        await request(channel, path + "/refund", {
          method: "POST",
          key: createHash("sha256")
            .update("pan-refund:" + orderId)
            .digest("hex"),
        });
      } catch {
        // Consultar la misma orden también recupera respuestas perdidas.
      }
      result = await request(channel, path);
      verify(result);
    }
    assert(
      result.status === "refunded" &&
        result.transactions.payments.some(
          (payment) =>
            payment.id === paymentId && payment.status === "refunded",
        ),
      "Mercado Pago todavía no confirmó el reintegro total. Volvé a consultar esta venta.",
    );
    return { complete: true };
  }

  function start(channel, sale, terminal) {
    assert(
      configured(channel),
      "Configurá Mercado Pago en el equipo principal de Dulce Ana.",
    );
    assert(
      !pending(terminal),
      "Hay un cobro Mercado Pago pendiente en esta terminal.",
    );
    const order = {
      id: sale.id,
      channel,
      sale,
      terminal,
      target: configFor(channel).target,
      reference: randomUUID(),
      credential: fingerprint(channel),
      state: "pending",
    };
    transaction(() => {
      operations.saleStock(sale, -1, "reserva por cobro Mercado Pago");
      put(kind, order);
    });
    return sync(order, "status", true);
  }

  function resume(id, terminal, action = "status") {
    const order = get(kind, id);
    assert(
      order && order.terminal === terminal,
      "Cobro Mercado Pago no encontrado en esta terminal.",
    );
    return sync(order, action);
  }

  let reconciliation;
  let interval;
  async function reconcilePending() {
    if (isClient()) return;
    if (reconciliation) return reconciliation;
    const knownOrders = all(kind).filter(
      (order) =>
        order.state === "pending" &&
        order.remoteId &&
        configured(order.channel),
    );
    reconciliation = Promise.allSettled(
      knownOrders.map((order) => sync(order, "status")),
    );
    try {
      await reconciliation;
    } finally {
      reconciliation = undefined;
    }
  }
  function startPolling() {
    if (interval) return;
    const poll = () =>
      void reconcilePending().catch(() => {
        console.error(
          "No se pudieron consultar los cobros pendientes de Mercado Pago.",
        );
      });
    poll();
    interval = setInterval(poll, 15000);
    interval.unref();
  }
  async function stopPolling() {
    clearInterval(interval);
    interval = undefined;
    await reconciliation;
  }

  return {
    state,
    reconcilePending,
    startPolling,
    stopPolling,
    pendingSales: () =>
      all(kind)
        .filter((order) => order.state === "pending")
        .map(({ sale }) => ({ ...sale, status: "pending" })),
    settings,
    configure,
    start,
    resume,
    refund,
    pending,
    find: (id) => get(kind, id),
  };
}
