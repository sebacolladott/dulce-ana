import { pricePromotions } from "../../backend/promotions";
import {
  lineAmount,
  roundQuantity,
  tracksStock,
  unitInfo,
  validQuantity,
} from "@catalog";
import { scannedProduct } from "@/lib/scale-barcode";
import { matchesSearch } from "@/lib/filters";
import { useLocation, useNavigate } from "react-router";
import { useSaleDrafts } from "@/hooks/useSaleDrafts";
import { useTheme } from "@/hooks/useTheme";
import { canPage } from "@/lib/permissions";
import { uuid } from "@/lib/uuid";
import { toast } from "sonner";
import { useEffect, useState, useRef } from "react";
import { amountCents } from "@/register-input";
import { useTicketPrinter } from "@/hooks/useTicketPrinter";
import {
  featureStorageKey,
  isEssentialFeature,
  isFeatureEnabled,
  readHiddenFeatures,
} from "@/lib/features";
import { currency, day, nav, operationTabs } from "@/lib/display";
import { paymentAmount } from "@/lib/payments";
import { request } from "@/lib/api";
export default function useAppController() {
  const location = useLocation();
  const navigate = useNavigate();
  const requestedPage = location.pathname.replace(/^\/|\/$/g, "");
  const [data, setData] = useState(null),
    salesFilterState = useState({}),
    [search, setSearch] = useState(""),
    [category, setCategory] = useState("Todos"),
    [modal, setModal] = useState(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [settingsTab, setSettingsTab] = useState("negocio");
  const [posView, setPosView] = useState("register");
  const [theme, setTheme] = useTheme();
  const [featurePreferences, setFeaturePreferences] = useState(null);
  const user = data?.auth?.user;
  const scope =
    data &&
    "pan-sale-drafts:" +
      JSON.stringify([
        data.network?.serverUrl || "local",
        data.terminalId ?? "legacy",
        user?.id ?? "local",
        data.epoch ?? "",
      ]);
  const drafts = useSaleDrafts(scope);
  const {
    id: saleKey,
    cart,
    customer,
    payment,
    mode,
    discount,
    received,
    submission,
  } = drafts.active;
  const setCart = drafts.set("cart");
  const setCustomer = drafts.set("customer");
  const setPayment = drafts.set("payment");
  const setMode = drafts.set("mode");
  const setDiscount = drafts.set("discount");
  const setReceived = drafts.set("received");
  useEffect(() => {
    if (data) drafts.reconcile(data.sales);
  }, [data, scope]);
  const featureKey = featureStorageKey(user?.id);
  const isFeatureRequired = (id) => isEssentialFeature(id, user?.role);
  const hiddenFeatures =
    featurePreferences?.key === featureKey
      ? featurePreferences.hidden
      : readHiddenFeatures(featureKey);
  const operationTabsVisible = operationTabs.filter(
    ([id]) => !hiddenFeatures.has(id),
  );
  const canOpenPage = (id) =>
    nav.some(([name]) => name === id) &&
    canPage(data, id) &&
    isFeatureEnabled(id, user?.role, hiddenFeatures) &&
    (id !== "operations" || operationTabsVisible.length > 0);
  const homePage =
    nav.find(([id]) => id !== "settings" && canOpenPage(id))?.[0] ?? "settings";
  const page = canOpenPage(requestedPage) ? requestedPage : homePage;
  const notify = (message, error = false) =>
    (error ? toast.error : toast.success)(message);
  const { print, printNode } = useTicketPrinter({
    request,
    notify,
    preferences: data?.printing,
  });
  const refreshing = useRef(false);
  async function refresh() {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      const next = await request("/state");
      setData(next);
      setError("");
    } catch (e) {
      setError(e.message);
      if ([401, 502, 503].includes(e.status)) setData(null);
    } finally {
      refreshing.current = false;
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    const timer = setInterval(refresh, 3000);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  async function run(fn) {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      notify(e.message, true);
    } finally {
      setBusy(false);
    }
  }
  function setFeatureEnabled(id, enabled) {
    if (isFeatureRequired(id)) return;
    const hidden = new Set(
      [...hiddenFeatures].filter((feature) => !isFeatureRequired(feature)),
    );
    if (enabled) hidden.delete(id);
    else hidden.add(id);
    try {
      localStorage.setItem(featureKey, JSON.stringify([...hidden]));
      setFeaturePreferences({ key: featureKey, hidden });
    } catch {
      notify("No se pudieron guardar las preferencias en este equipo.", true);
    }
  }
  const go = (p) => {
    if (!canOpenPage(p)) return;
    if (requestedPage !== p) navigate("/" + p);
    setSearch("");
  };
  const newKey = () => drafts.set("id")(uuid());
  async function save(e, endpoint, convert) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget));
    await run(async () => {
      await request(endpoint, convert ? convert(v) : v);
      await refresh();
      setModal(null);
      notify("Cambios guardados.");
    });
  }
  async function backup() {
    await run(async () => {
      const b = await request("/export");
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(b, null, 2)], {
          type: "application/json",
        }),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = `pan-respaldo-${day()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify("Respaldo exportado.");
    });
  }
  useEffect(() => {
    const handle = (e) => {
      if (e.isComposing || e.repeat || busy) return;
      if (modal) {
        if (
          (e.key === "F9" ||
            ((e.key === "Enter" || e.code === "NumpadEnter") &&
              e.target?.matches?.("[data-cash-received]"))) &&
          modal.kind === "checkout"
        ) {
          e.preventDefault();
          document
            .querySelector("[data-confirm-checkout]:not(:disabled)")
            ?.click();
        }
        return;
      }
      if (e.altKey && /^[1-8]$/.test(e.key)) {
        const target = nav[Number(e.key) - 1][0];
        if (!canOpenPage(target)) return;
        e.preventDefault();
        go(target);
        return;
      }
      if (e.key === "F2" && canOpenPage("pos")) {
        e.preventDefault();
        go("pos");
        setTimeout(
          () =>
            document
              .querySelector("[data-register-entry], [data-pos-scan]")
              ?.focus(),
          0,
        );
      }
      if (page === "pos" && e.key === "F9") {
        e.preventDefault();
        document.querySelector("[data-checkout]:not(:disabled)")?.click();
      }
      if (page === "pos" && e.key === "F4") {
        e.preventDefault();
        document.querySelector("[data-customer-select]")?.focus();
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [modal, busy, page, data, featurePreferences, location.pathname]);
  useEffect(() => {
    if (!modal) {
      if (page === "pos")
        document
          .querySelector("[data-register-entry], [data-pos-scan]")
          ?.focus();
      return;
    }
  }, [modal?.kind, page, posView]);
  if (!data)
    return {
      data,
      error,
      refresh,
    };
  const terminalShifts = data.shifts.filter(
    (s) =>
      data.terminalId === undefined ||
      (s.terminalId ?? "legacy") === data.terminalId,
  );
  const shift = terminalShifts.find((s) => !s.closedAt),
    real = data.sales.filter(
      (s) =>
        ["internal", "authorized", "refunded"].includes(s.status) &&
        s.environment !== "homologation",
    ),
    today = real.filter((s) => s.date === day()),
    revenue = today.reduce((a, s) => a + s.total, 0),
    low = data.products.filter(
      (p) => tracksStock(p, data.config) && p.stock <= 5,
    ),
    current = real.filter(
      (s) => s.shiftId === shift?.id && s.affectsCash !== false,
    ),
    cash =
      data.cashSummary?.expected?.Efectivo ??
      (shift?.opening || 0) +
        current.reduce((a, s) => a + paymentAmount(s, "Efectivo"), 0);
  const selected = data.customers.find((c) => c.id === customer),
    type =
      data.config.regime === "responsable"
        ? [1, 6].includes(selected?.vatId)
          ? 1
          : 6
        : 11;
  const lines = cart.map((l) =>
      l.manual
        ? l
        : {
            ...(data.products.find((p) => p.id === l.id) ?? {
              id: l.id,
              name: "Producto no disponible",
              price: 0,
              unavailable: true,
            }),
            qty: l.qty,
            scalePrice: l.scalePrice,
          },
    ),
    subtotal = lines.reduce((a, p) => a + lineAmount(p.price, p.qty), 0);
  const pricing = pricePromotions(lines, data.config.promotions, discount);
  const total = [...pricing.amounts.values()].reduce(
    (sum, value) => sum + value,
    0,
  );
  const products = data.products.filter(
    (p) =>
      (category === "Todos" || p.category === category) &&
      matchesSearch(search, p.name, p.sku, p.barcode, p.category),
  );
  function addCombo(rule) {
    const next = [...cart];
    for (const item of rule.items) {
      const product = data.products.find((p) => p.id === item.id);
      const index = next.findIndex((line) => line.id === item.id);
      const previous = next[index];
      const qty = roundQuantity((previous?.qty ?? 0) + item.qty);
      if (
        !product ||
        previous?.scalePrice !== undefined ||
        !validQuantity(qty, product.unit) ||
        qty > 100000 ||
        (tracksStock(product, data.config) && qty > product.stock)
      ) {
        notify(
          "Revisá la disponibilidad y las cantidades de los productos de la promoción.",
          true,
        );
        return;
      }
      const line = { id: item.id, qty };
      if (index === -1) next.push(line);
      else next[index] = line;
    }
    setCart(next);
    newKey();
  }
  function scanCode(code, quantity) {
    try {
      const result = scannedProduct(
        data.products,
        code,
        data.config.scale,
        quantity,
      );
      return add(result.product, result.quantity, result.amount);
    } catch (error) {
      notify(error.message, true);
      return false;
    }
  }
  function add(p, count, scaleAmount) {
    if (count == null && unitInfo(p.unit).step < 1) {
      setModal({ kind: "product-quantity", item: p });
      return true;
    }
    count ??= 1;
    const l = cart.find((line) => line.id === p.id);
    const next = roundQuantity((l?.qty || 0) + count);
    if (!validQuantity(count, p.unit) || count <= 0 || next > 100000) {
      notify("Cantidad inválida para esta unidad de venta.", true);
      return false;
    }
    if (tracksStock(p, data.config) && next > p.stock) {
      notify("Stock insuficiente para esa cantidad.", true);
      return false;
    }
    const priceFromLabel =
      scaleAmount !== undefined || l?.scalePrice !== undefined;
    const previousAmount = l ? lineAmount(p.price, l.qty) : 0;
    const nextAmount = lineAmount(p.price, next);
    if (
      (l?.scalePrice !== undefined && l.scalePrice !== p.price) ||
      (priceFromLabel &&
        nextAmount !==
          previousAmount + (scaleAmount ?? lineAmount(p.price, count)))
    ) {
      notify(
        "El importe de la etiqueta no coincide con la línea. Quitá el producto o cobrá la etiqueta por separado.",
        true,
      );
      return false;
    }
    const scale = priceFromLabel
      ? { scalePrice: p.price, scaleExpectedTotal: nextAmount }
      : {};
    setCart(
      l
        ? cart.map((l) =>
            l.id === p.id
              ? {
                  ...l,
                  qty: next,
                  ...scale,
                }
              : l,
          )
        : [
            ...cart,
            {
              id: p.id,
              qty: count,
              ...scale,
            },
          ],
    );
    newKey();
    return true;
  }
  function setLineQuantity(id, count) {
    const product = data.products.find((p) => p.id === id);
    const original = cart.find((line) => line.id === id);
    if (count && original?.scalePrice !== undefined && count !== original.qty) {
      notify(
        "Quitá este producto y escaneá de nuevo su etiqueta de importe.",
        true,
      );
      return false;
    }
    if (!validQuantity(count, product?.unit) || count < 0 || count > 100000) {
      notify("Cantidad inválida para esta unidad de venta.", true);
      return false;
    }
    if (
      count &&
      product &&
      tracksStock(product, data.config) &&
      count > product.stock
    ) {
      notify("Stock insuficiente para esa cantidad.", true);
      return false;
    }
    setCart(
      cart.flatMap((line) =>
        line.id !== id ? [line] : count ? [{ ...line, qty: count }] : [],
      ),
    );
    newKey();
    return true;
  }
  function quantity(id, delta) {
    const line = cart.find((item) => item.id === id);
    if (line) setLineQuantity(id, Math.max(0, roundQuantity(line.qty + delta)));
  }
  function openCheckout(cash = false) {
    if (drafts.active.sharing || drafts.active.claiming) {
      notify("Completá primero la transferencia de esta venta.", true);
      return;
    }
    if (data.mercadoPago?.pending) {
      setModal({ kind: "mercado-pago", order: data.mercadoPago.pending });
      return;
    }
    if (submission) {
      setModal({ kind: "recover-sale" });
      return;
    }
    if (lines.some((line) => line.unavailable)) {
      notify(
        "Quitá los productos que ya no están disponibles para continuar.",
        true,
      );
      return;
    }
    if (cash) setPayment("Efectivo");
    setReceived(String(total / 100));
    setModal({
      kind: "checkout",
      shiftId: shift?.id,
      pricingQuote: { total, applied: pricing.applied },
    });
  }
  function lastTicket() {
    const ownShifts = new Set(terminalShifts.map((s) => s.id));
    const sale = data.sales.find(
      (s) =>
        ownShifts.has(s.shiftId) &&
        ["internal", "authorized"].includes(s.status),
    );
    if (!sale) return notify("Todavía no hay tickets para reimprimir.", true);
    setModal({
      kind: "receipt",
      sale,
    });
  }
  async function checkout(mixed, dueDate) {
    await run(async () => {
      const body = {
        id: saleKey,
        shiftId: modal.shiftId,
        items: cart,
        customerId: customer,
        payment,
        mode,
        type,
        discount,
        dueDate,
        pricingQuote: modal.pricingQuote,
        payments: mixed?.payments,
        received: mixed
          ? mixed.received
          : payment === "Efectivo"
            ? (amountCents(received) ?? 0)
            : undefined,
      };
      await submitCheckout(body);
    });
  }

  async function submitCheckout(body) {
    if (!drafts.submit(body))
      throw Error(
        "No se pudo guardar el cobro antes de enviarlo. Liberá espacio en este equipo y reintentá.",
      );
    let s;
    try {
      s = await request("/sales", body);
    } catch (error) {
      if (
        (error.status === 400 && !submission) ||
        error.code === "SALE_SHIFT_CHANGED"
      ) {
        drafts.fail(body.id);
        if (submission) setModal(null);
      } else {
        setModal({ kind: "recover-sale" });
      }
      throw error;
    }
    if (s.mercadoPagoOrder) {
      const order = s.mercadoPagoOrder;
      if (order.sale) await completeCheckout(order.sale);
      else {
        setModal({ kind: "mercado-pago", order });
        if (order.state !== "pending") failCheckout(order.id);
        await refresh();
      }
      return;
    }
    await completeCheckout(s);
  }

  function failCheckout(id) {
    drafts.fail(id);
    if (saleKey === id) newKey();
  }

  async function completeCheckout(s) {
    if (s.fiscalRequested) {
      try {
        s = await request(`/sales/${s.id}/fiscalize`, {});
      } catch {
        // The accredited payment remains available in Comprobantes.
      }
    }
    await refresh();
    setModal({
      kind: "receipt",
      sale: s,
    });
    drafts.finish(s.id);
    if (
      !s.fiscalRequested &&
      data.printing?.autoPrint &&
      ["internal", "authorized"].includes(s.status)
    )
      print(s, s.ticket || data.ticket, false, {
        automatic: true,
      });
    notify(
      s.fiscalRequested
        ? "Pago acreditado. Factura pendiente en Comprobantes."
        : s.status === "pending"
          ? "Emisión pendiente. Consultá su estado antes de repetir."
          : s.status === "rejected"
            ? "ARCA rechazó el comprobante."
            : "Operación guardada.",
      Boolean(s.fiscalRequested) ||
        !["internal", "authorized"].includes(s.status),
    );
  }
  async function cancelSale(id) {
    await run(async () => {
      const s = await request(`/sales/${id}/cancel`, {
        reason: "Anulación manual",
      });
      await refresh();
      setModal(null);
      notify("Venta interna anulada.");
    });
  }
  async function refundSale(id, consultOnly = false) {
    await run(async () => {
      const s = await request(`/sales/${id}/refund`, {
        reason: "Devolución manual",
        consultOnly,
      });
      await refresh();
      if (s.partial) {
        setModal(null);
        notify(
          s.refunded
            ? `Reintegros conciliados por ${currency(s.refunded)}.`
            : "Mercado Pago todavía no confirmó reintegros para esta venta.",
        );
        return;
      }
      setModal({
        kind: "receipt",
        sale: s,
      });
      notify(`Devolución registrada por ${currency(Math.abs(s.total))}.`);
    });
  }
  async function issueFiscalNote(e, selection) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.currentTarget));
    await run(async () => {
      const sale = await request(`/sales/${modal.sale.id}/${modal.operation}`, {
        ...selection,
        id: modal.requestId,
        reason: values.reason,
        restock: values.restock === "on",
        affectsCash: values.affectsCash === "on",
        payment: values.payment,
        vat: values.vat === undefined ? undefined : Number(values.vat),
      });
      await refresh();
      setModal({
        kind: "receipt",
        sale,
      });
      if (data.printing?.autoPrint && sale.status === "authorized")
        print(sale, sale.ticket || data.ticket, false, {
          automatic: true,
        });
      notify(
        sale.status === "authorized"
          ? "Nota fiscal autorizada."
          : sale.status === "rejected"
            ? "ARCA rechazó la nota."
            : "Resultado pendiente: consultá ARCA.",
        sale.status !== "authorized",
      );
    });
  }
  return {
    data,
    setData,
    page,
    canOpenPage,
    homePage,
    hiddenFeatures,
    setFeatureEnabled,
    isFeatureRequired,
    operationTabsVisible,
    search,
    setSearch,
    category,
    setCategory,
    cart,
    setCart,
    customer,
    setCustomer,
    payment,
    setPayment,
    mode,
    setMode,
    discount,
    setDiscount,
    modal,
    setModal,
    busy,
    setBusy,
    error,
    setError,
    salesFilterState,
    settingsTab,
    setSettingsTab,
    theme,
    setTheme,
    posView,
    setPosView,
    received,
    setReceived,
    notify,
    print,
    printNode,
    refresh,
    run,
    go,
    newKey,
    save,
    backup,
    shift,
    terminalShifts,
    real,
    today,
    revenue,
    low,
    current,
    cash,
    selected,
    type,
    lines,
    subtotal,
    pricing,
    addCombo,
    total,
    products,
    add,
    scanCode,
    quantity,
    setLineQuantity,
    openCheckout,
    lastTicket,
    checkout,
    completeCheckout,
    failCheckout,
    parkedSales: drafts.parked,
    draftStorageError: drafts.storageError,
    saleSubmission: submission,
    sharingDraft: Boolean(drafts.active.sharing),
    claimingDraft: Boolean(drafts.active.claiming),
    activeDraftId: drafts.active.id,
    parkSale: () =>
      run(async () => {
        const active = drafts.active;
        const draft =
          active.wasShared && !active.sharing
            ? { ...active, id: uuid() }
            : active;
        if (
          !draft.cart.length ||
          draft.submission ||
          draft.claiming ||
          !drafts.markSharing(draft.id)
        )
          return;
        try {
          await request("/shared-drafts", draft);
        } catch (error) {
          if (error.status === 400) drafts.set("sharing")(false);
          throw error;
        }
        drafts.finish(draft.id);
        await refresh();
      }),
    claimSharedSale: (id) =>
      run(async () => {
        const draft = await request(`/shared-drafts/${id}/claim`, {});
        if (!drafts.importShared(draft))
          throw Error(
            "No se pudo guardar el borrador. Podés volver a retomarlo en esta terminal.",
          );
        await request(`/shared-drafts/${id}/delivered`, {});
        drafts.set("claiming")(false);
        await refresh();
      }),
    resumeSale: drafts.resume,
    retryCheckout: () => run(() => submitCheckout(submission)),
    cancelSale,
    refundSale,
    issueFiscalNote,
  };
}
