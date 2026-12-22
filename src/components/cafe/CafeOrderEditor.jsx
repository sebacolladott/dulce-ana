import { IconLabel } from "@/components/IconLabel";
import { PackagePlus, ReceiptText, Save } from "lucide-react";
import { matchesSearch } from "@/lib/filters";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import CafeAccounts from "./CafeAccounts";
import { sectorDocuments, stationNames } from "@/cafe-print";
import { can } from "@/lib/permissions";
import CafeSlip from "./CafeSlip";
import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { useApp } from "@/app/AppContext";
import { currency } from "@/lib/display";
import { uuid } from "@/lib/uuid";
import {
  panel,
  useCafeAction,
  orderLabel,
  stageNames,
  statusNames,
} from "./shared";
import CafeCheckout from "./CafeCheckout";
export default function CafeOrderEditor({ order, onBack }) {
  const { data, busy, print, setModal, modal, notify } = useApp(),
    act = useCafeAction();
  const [search, setSearch] = useState(""),
    [category, setCategory] = useState("Todas"),
    [product, setProduct] = useState(null),
    [cancel, setCancel] = useState(null),
    [editing, setEditing] = useState(null),
    [quantities, setQuantities] = useState({}),
    [checkout, setCheckout] = useState(false);
  const [accounts, setAccounts] = useState(null);
  const [selectedDiner, setSelectedDiner] = useState("");
  const dinerId = order.diners?.some((d) => d.id === selectedDiner)
    ? selectedDiner
    : order.diners?.[0]?.id || "";
  const available = (line) =>
    dinerId ? line.dinerRemaining?.[dinerId] || 0 : line.remaining;
  const [slipKind, setSlipKind] = useState(null);
  const [slipStation, setSlipStation] = useState("all");
  const editable = order.status === "open",
    selection = Object.fromEntries(
      order.lines.map((l) => [
        l.id,
        Math.min(available(l), quantities[l.id] ?? available(l)),
      ]),
    );
  const categories = [
    "Todas",
    ...new Set(data.products.map((p) => p.category)),
  ];
  const products = data.products.filter(
    (p) =>
      (category === "Todas" || p.category === category) &&
      matchesSearch(search, p.name, p.sku, p.barcode, p.category) &&
      data.cafe.menu.find((m) => m.id === p.id)?.available !== false,
  );
  const label = orderLabel(order, data.cafe.tables);
  const update = (body, after) =>
    act(`/cafe/orders/${order.id}`, { version: order.version, ...body }, after);
  function slip(kind) {
    setSlipKind(kind);
  }
  function printSectors(current, options = {}) {
    const documents = sectorDocuments(current, label, options);
    if (!documents.length)
      return notify(
        "No hay productos enviados para imprimir en este sector.",
        true,
      );
    if (
      !options.dialog &&
      documents.some((doc) => !data.printing?.stations?.[doc.station]?.printer)
    )
      return notify(
        "Configurá las impresoras de los sectores del pedido en Configuración → Impresión.",
        true,
      );
    for (const cafeDoc of documents)
      print(
        {
          id: current.id,
          status: "internal",
          config: data.config,
          lines: [],
          total: 0,
        },
        data.ticket,
        true,
        { cafeDoc: { ...cafeDoc, epoch: data.epoch }, dialog: options.dialog },
      );
  }
  const sectorPreview =
    slipKind === "kitchen"
      ? {
          ...order,
          lines: sectorDocuments(order, label, {
            station: slipStation === "all" ? undefined : slipStation,
          }).flatMap((d) => d.order.lines),
        }
      : order;
  useEffect(() => {
    const handle = (e) => {
      if (
        e.key === "F9" &&
        can(data, "pos") &&
        !busy &&
        !modal &&
        !checkout &&
        !product &&
        !cancel &&
        !editing &&
        !slipKind &&
        !accounts &&
        editable &&
        Object.values(selection).some((q) => q > 0)
      ) {
        e.preventDefault();
        setCheckout(true);
      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [
    busy,
    modal,
    checkout,
    product,
    cancel,
    editing,
    slipKind,
    accounts,
    editable,
    selection,
    data,
  ]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button variant="outline" onClick={onBack}>
            ← Volver
          </Button>
          <h2 className="mt-3 text-xl font-semibold">
            #{order.number} · {label} · {order.name}
          </h2>
          <p className="text-xs text-muted-foreground">
            {statusNames[order.status]} · {order.guests} personas ·{" "}
            {order.waiter || "Sin responsable"}
          </p>
          {order.address && (
            <p className="text-sm">
              {order.address} · {order.phone}
            </p>
          )}
          {order.notes && <p className="text-sm">{order.notes}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={!order.lines.length}
            onClick={() => slip("kitchen")}
          >
            Imprimir comanda
          </Button>
          <Button
            variant="outline"
            disabled={!order.lines.length || order.status === "payment_pending"}
            onClick={() => slip("bill")}
          >
            Precuenta
          </Button>
          {editable && (
            <Button variant="outline" onClick={() => setEditing({ ...order })}>
              Editar pedido
            </Button>
          )}
        </div>
      </div>
      {order.status === "merged" && (
        <p className="rounded-lg border bg-muted p-4">
          Esta cuenta se unió al pedido #
          {data.cafe.orders.find((o) => o.id === order.mergedInto)?.number}.
          Abrí ese pedido desde la lista.
        </p>
      )}
      {editable && can(data, "pos") && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy || !!order.saleIds.length}
            onClick={() => setAccounts("merge")}
          >
            Unir cuentas
          </Button>
          <Button
            variant="outline"
            disabled={busy || (!!order.saleIds.length && !order.diners?.length)}
            onClick={() => setAccounts("diners")}
          >
            Dividir por comensal
          </Button>
          {!!order.saleIds.length && (
            <p className="text-xs text-muted-foreground">
              La cuenta tiene cobros: no se puede unir ni reasignar lo ya
              cobrado.
            </p>
          )}
        </div>
      )}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
        <section className={panel}>
          <h3 className="font-semibold"><IconLabel icon={PackagePlus}>Agregar productos</IconLabel></h3>
          <Input
            data-cafe-search
            aria-label="Buscar producto de cafetería"
            placeholder="Nombre o código · Enter elige el primero"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && editable && products[0]) {
                e.preventDefault();
                setProduct(products[0]);
              }
            }}
            autoFocus
          />
          <NativeSelect
            aria-label="Categoría de cafetería"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </NativeSelect>
          <div className="grid max-h-[55dvh] gap-2 overflow-y-auto sm:grid-cols-2">
            {products.map((p) => (
              <Button
                key={p.id}
                variant="outline"
                className="h-auto min-h-20 flex-col items-start whitespace-normal p-3 text-left"
                disabled={busy || !editable}
                onClick={() => setProduct(p)}
              >
                <strong>{p.name}</strong>
                <span>{currency(p.price)}</span>
              </Button>
            ))}
          </div>
          {!products.length && (
            <p className="text-sm text-muted-foreground">
              Agregá productos desde Carta o cambiá la búsqueda.
            </p>
          )}
        </section>
        <section className={panel}>
          <div className="flex justify-between gap-3">
            <h3 className="font-semibold"><IconLabel icon={ReceiptText}>Cuenta del pedido</IconLabel></h3>
            {!!order.diners?.length && (
              <Field label="Comensal a cobrar">
                <NativeSelect
                  value={dinerId}
                  onChange={(e) => {
                    setSelectedDiner(e.target.value);
                    setQuantities({});
                  }}
                >
                  {order.diners.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ·{" "}
                      {currency(
                        order.lines.reduce(
                          (n, l) =>
                            n + l.price * (l.dinerRemaining?.[d.id] || 0),
                          0,
                        ),
                      )}{" "}
                      pendiente
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
            <strong>{currency(order.balance)}</strong>
          </div>
          {order.refunded > 0 && (
            <p className="rounded-lg border border-warning-border bg-warning px-3 py-2 text-sm text-warning-foreground">
              Reintegros registrados · {currency(order.refunded)}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            Elegí cantidades para dividir la cuenta por productos. Cada cobro
            genera su comprobante.
          </p>
          <div className="max-h-[max(120px,calc(100dvh-580px))] space-y-3 overflow-y-auto">
            {order.lines.map((l) => (
              <article
                key={l.id}
                className={`rounded-lg border border-border p-3 ${l.stage === "cancelled" ? "opacity-50" : ""}`}
              >
                <div className="flex justify-between gap-2">
                  <strong>
                    {l.qty} × {l.name}
                  </strong>
                  <span>{currency(l.price * l.qty)}</span>
                </div>
                {l.extras.length > 0 && (
                  <p className="text-xs">
                    {l.extras.map((x) => x.name).join(", ")}
                  </p>
                )}
                {l.note && (
                  <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
                    {l.note}
                  </p>
                )}
                <p className="my-2 text-xs text-muted-foreground">
                  {stageNames[l.stage]} · {l.paid} cobrado(s)
                  {l.pending > 0 ? ` · ${l.pending} pago pendiente` : ""}
                </p>
                {l.cancelReason && (
                  <p className="text-xs">Motivo: {l.cancelReason}</p>
                )}
                {l.remaining > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <Label className="flex items-center gap-2 text-xs">
                      Cobrar
                      <Input
                        className="w-20"
                        aria-label={`Cantidad a cobrar de ${l.name}`}
                        type="number"
                        min="0"
                        max={available(l)}
                        value={selection[l.id]}
                        onChange={(e) =>
                          setQuantities({
                            ...quantities,
                            [l.id]: Math.max(0, Number(e.target.value)),
                          })
                        }
                      />
                    </Label>
                    {editable &&
                      can(data, "cancelOrders") &&
                      !l.paid &&
                      !l.pending && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setCancel({ lineId: l.id })}
                        >
                          Quitar
                        </Button>
                      )}
                  </div>
                )}
              </article>
            ))}
          </div>
          {["open", "paid"].includes(order.status) && (
            <Button
              className="w-full"
              disabled={busy || !order.lines.some((l) => l.stage === "draft")}
              onClick={() => {
                const lineIds = order.lines
                  .filter((l) => l.stage === "draft")
                  .map((l) => l.id);
                update({ action: "send" }, (fresh) => {
                  if (data.printing?.autoComandas)
                    printSectors(fresh, { lineIds, automatic: true });
                });
              }}
            >
              Enviar nuevos a barra / cocina
            </Button>
          )}
          {editable && (
            <>
              <Button
                className="w-full"
                disabled={
                  !can(data, "pos") ||
                  busy ||
                  !Object.values(selection).some((q) => q > 0)
                }
                onClick={() => setCheckout(true)}
              >
                Cobrar selección ·{" "}
                {currency(
                  order.lines.reduce(
                    (n, l) => n + l.price * selection[l.id],
                    0,
                  ),
                )}
              </Button>
              <Button
                className="w-full"
                variant="outline"
                onClick={() =>
                  setQuantities(
                    Object.fromEntries(order.lines.map((l) => [l.id, 0])),
                  )
                }
              >
                Deseleccionar todo
              </Button>
              {order.kind === "table" && (
                <Field label="Trasladar a otra mesa">
                  <NativeSelect
                    value=""
                    disabled={busy}
                    onChange={(e) => {
                      if (e.target.value)
                        update({ action: "move", tableId: e.target.value });
                    }}
                  >
                    <option value="">Elegir mesa libre</option>
                    {data.cafe.tables
                      .filter(
                        (t) =>
                          t.active !== false &&
                          t.id !== order.tableId &&
                          !data.cafe.orders.some(
                            (o) =>
                              o.tableId === t.id &&
                              ["open", "payment_pending"].includes(o.status),
                          ),
                      )
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </NativeSelect>
                </Field>
              )}
              <Button
                variant="ghost"
                className="text-destructive"
                disabled={
                  !can(data, "cancelOrders") ||
                  busy ||
                  order.lines.some((l) => l.paid || l.pending)
                }
                onClick={() => setCancel({})}
              >
                Cancelar pedido
              </Button>
            </>
          )}
          {order.status === "payment_pending" && (
            <p className="text-sm text-amber-800 dark:text-amber-300">
              Consultá el pago pendiente en Comprobantes antes de continuar.
            </p>
          )}
          {order.saleIds.map((id) => {
            const sale = data.sales.find((s) => s.id === id);
            return (
              sale && (
                <Button
                  key={id}
                  variant="outline"
                  onClick={() => setModal({ kind: "receipt", sale })}
                >
                  Ver cobro · {currency(sale.total)}
                </Button>
              )
            );
          })}
        </section>
      </div>
      {product && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v && !busy) setProduct(null);
          }}
        >
          <DialogContent
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              document.querySelector("[data-cafe-search]")?.focus();
            }}
            className="max-h-[90dvh] overflow-y-auto"
          >
            <DialogTitle>{product.name}</DialogTitle>
            <DialogDescription>
              El precio y los adicionales se guardan en esta línea del pedido.
            </DialogDescription>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const v = new FormData(e.currentTarget);
                update(
                  {
                    action: "add",
                    lineId: uuid(),
                    productId: product.id,
                    qty: Number(v.get("qty")),
                    extras: v.getAll("extras"),
                    note: v.get("note"),
                  },
                  () => {
                    setProduct(null);
                    setSearch("");
                  },
                );
              }}
            >
              <Field label="Cantidad de producto">
                <Input
                  name="qty"
                  type="number"
                  min="1"
                  max="1000"
                  defaultValue="1"
                  required
                  autoFocus
                />
              </Field>
              {data.cafe.extras
                .filter((x) => x.active)
                .map((x) => (
                  <Label
                    key={x.id}
                    className="flex gap-3 rounded-lg border border-border p-3 text-sm"
                  >
                    <Checkbox name="extras" value={x.id} />
                    {x.name} · +{currency(x.price)}
                  </Label>
                ))}
              <Field label="Observaciones para cocina">
                <Textarea
                  name="note"
                  placeholder="Sin azúcar, bien caliente, alergias…"
                />
              </Field>
              <Button type="submit" className="w-full" disabled={busy}>
                Agregar al pedido
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {cancel && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v && !busy) setCancel(null);
          }}
        >
          <DialogContent>
            <DialogTitle>
              {cancel.lineId ? "Quitar producto" : "Cancelar pedido"}
            </DialogTitle>
            <DialogDescription>
              El motivo queda registrado. Avisá al sector si ya empezó a
              prepararlo.
            </DialogDescription>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                update(
                  {
                    action: cancel.lineId ? "cancel-line" : "cancel",
                    lineId: cancel.lineId,
                    reason: new FormData(e.currentTarget).get("reason"),
                  },
                  () => setCancel(null),
                );
              }}
            >
              <Field label="Motivo de cancelación">
                <Input name="reason" required autoFocus />
              </Field>
              <Button disabled={busy} type="submit">
                Confirmar cancelación
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {editing && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v && !busy) setEditing(null);
          }}
        >
          <DialogContent>
            <DialogTitle>Datos del pedido</DialogTitle>
            <DialogDescription>
              Nombre, responsable e indicaciones de atención.
            </DialogDescription>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                act(
                  `/cafe/orders/${order.id}`,
                  {
                    action: "details",
                    version: editing.version,
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                  },
                  () => setEditing(null),
                );
              }}
            >
              {[
                ["name", "Nombre"],
                ["waiter", "Responsable"],
                ["phone", "Teléfono"],
                ["address", "Dirección"],
                ["notes", "Indicaciones"],
              ].map(([key, label]) => (
                <Field key={key} label={label}>
                  <Input name={key} defaultValue={editing[key]} />
                </Field>
              ))}
              <Button disabled={busy}><Save aria-hidden="true" /> Guardar datos</Button>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {slipKind && (
        <Dialog
          open
          onOpenChange={(v) => {
            if (!v) setSlipKind(null);
          }}
        >
          <DialogContent
            onCloseAutoFocus={(e) => {
              e.preventDefault();
              document.querySelector("[data-cafe-search]")?.focus();
            }}
            className="max-h-[90dvh] overflow-y-auto"
          >
            <DialogTitle>
              {slipKind === "kitchen"
                ? "Comanda para preparación"
                : "Precuenta del pedido"}
            </DialogTitle>
            <DialogDescription>
              Vista previa. Este documento no registra un cobro.
            </DialogDescription>
            {slipKind === "kitchen" && (
              <Field label="Sector de la comanda">
                <NativeSelect
                  value={slipStation}
                  onChange={(e) => setSlipStation(e.target.value)}
                >
                  <option value="all">
                    Barra y cocina (una copia por sector)
                  </option>
                  {Object.entries(stationNames).map(([id, name]) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </NativeSelect>
                <p className="text-xs text-muted-foreground">
                  Solo productos enviados. No incluye borradores ni cancelados.
                  Las cancelaciones se avisan en Preparación.
                </p>
              </Field>
            )}
            {slipKind === "kitchen" && (
              <div className="space-y-1 text-xs">
                {(data.printing?.jobs || [])
                  .filter((j) => j.orderId === order.id)
                  .slice(0, 6)
                  .map((j) => (
                    <p
                      key={j.id}
                      className={
                        j.status === "uncertain"
                          ? "text-destructive"
                          : "text-muted-foreground"
                      }
                    >
                      {stationNames[j.station]} · {j.printer} ·{" "}
                      {new Date(j.createdAt).toLocaleTimeString("es-AR")} ·{" "}
                      {j.status === "queued"
                        ? "En cola de Windows"
                        : j.status === "sending"
                          ? "Enviando; si persiste, revisá la cola"
                          : "Sin confirmar: revisá la cola antes de reimprimir"}
                    </p>
                  ))}
              </div>
            )}
            <div className="flex justify-center rounded-lg bg-muted p-3">
              <CafeSlip
                document={{
                  kind: slipKind,
                  order: sectorPreview,
                  label,
                  station:
                    slipKind === "kitchen" && slipStation !== "all"
                      ? slipStation
                      : undefined,
                }}
                config={data.config}
                settings={data.ticket}
              />
            </div>
            <Button
              disabled={busy}
              onClick={() => {
                if (slipKind === "kitchen") {
                  printSectors(order, {
                    station: slipStation === "all" ? undefined : slipStation,
                  });
                  setSlipKind(null);
                  return;
                }
                print(
                  {
                    id: order.id,
                    status: "internal",
                    config: data.config,
                    lines: [],
                    total: 0,
                  },
                  data.ticket,
                  true,
                  { cafeDoc: { kind: slipKind, order, label } },
                );
                setSlipKind(null);
              }}
            >
              {slipKind === "kitchen"
                ? "Imprimir copia por sector"
                : "Imprimir documento"}
            </Button>
          </DialogContent>
        </Dialog>
      )}
      {accounts && (
        <CafeAccounts
          order={order}
          mode={accounts}
          onClose={() => {
            setAccounts(null);
            setQuantities({});
          }}
        />
      )}
      {checkout && (
        <CafeCheckout
          order={order}
          selection={selection}
          dinerId={dinerId}
          onClose={() => {
            setCheckout(false);
            setQuantities({});
          }}
        />
      )}
    </div>
  );
}
