import { CustomInternalTicket } from "./CustomInternalTicket";
import { formatQuantity } from "@catalog";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  documentNames,
  vatNames,
  issuerNames,
  fiscalAmounts,
  qrUrl,
} from "@/fiscal";
const money = (c) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
  }).format((c || 0) / 100);
const date = (s) =>
  s
    ? /^\d{8}$/.test(s)
      ? `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}`
      : s.split("-").reverse().join("/")
    : "—";
export function Ticket({ sale: s, settings, example = false, qr: readyQr }) {
  const t = settings ||
    s.ticket || {
      width: 80,
      fontSize: 12,
      footer: "¡Gracias por tu compra!",
      showCustomer: true,
    };
  const fiscal = s.status === "authorized" && !!s.cae;
  const amounts = fiscal ? fiscalAmounts(s) : null;
  const isA = [1, 2, 3].includes(s.type);
  const [qr, setQr] = useState(readyQr || null);
  useEffect(() => {
    let alive = true;
    if (readyQr) {
      setQr(readyQr);
      return;
    }
    const url = example && fiscal ? "MUESTRA SIN VALIDEZ FISCAL" : qrUrl(s);
    if (url)
      QRCode.toDataURL(url, {
        width: 360,
        margin: 4,
        errorCorrectionLevel: "M",
      })
        .then((v) => {
          if (alive) setQr(v);
        })
        .catch(() => {
          if (alive) setQr(null);
        });
    return () => {
      alive = false;
    };
  }, [s.id, s.cae, readyQr]);
  if (
    !fiscal &&
    t.layout &&
    ["internal", "refunded", "cancelled"].includes(s.status)
  ) {
    return (
      <CustomInternalTicket
        sale={s}
        ticket={t}
        example={example}
        money={money}
        date={date}
      />
    );
  }
  return (
    <article
      className="box-border max-w-full shrink-0 bg-white p-[4mm] text-center font-ticket font-bold leading-[1.45] text-black wrap-anywhere shadow-sm [print-color-adjust:exact] [-webkit-print-color-adjust:exact] print:m-0 print:max-w-none print:p-[3mm] print:shadow-none [&_h2]:mb-2 [&_h2]:font-ticket [&_h2]:text-[1.35em] [&_h2]:font-bold [&_p]:my-2 [&_p]:text-[1em] [&_p]:leading-[inherit] [&_p]:font-bold [&_p]:text-black [&_hr]:my-2.5 [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-dashed [&_hr]:border-black [&_strong]:font-bold [&_b]:font-bold [&_small]:font-bold [&_small]:text-[.85em]"
      style={{
        width: `${t.width}mm`,
        fontSize: `${t.fontSize}px`,
      }}
      data-thermal-ticket
    >
      {t.logo && (
        <img
          className="mx-auto mb-2 max-h-[70px] max-w-[65%] object-contain"
          src={t.logo}
          alt="Logo del negocio"
        />
      )}
      <h2 className="font-heading text-xl font-bold tracking-tight">
        {t.title || s.config.name}
      </h2>
      {t.title && t.title !== s.config.name && <p>{s.config.name}</p>}
      <p>
        {s.config.address}
        {s.config.cuit && (
          <>
            <br />
            CUIT: {s.config.cuit}
          </>
        )}
      </p>
      {fiscal && (
        <p>
          {issuerNames[s.config.regime]}
          <br />
          Ingresos Brutos: {s.config.grossIncome || "DATO PENDIENTE"}
          <br />
          Inicio de actividades: {date(s.config.startDate)}
        </p>
      )}
      {t.contact && <p>{t.contact}</p>}
      {t.header && <p className="whitespace-pre-wrap">{t.header}</p>}
      {s.cafeOrderNumber && (
        <p className="text-center">
          Cafetería #{s.cafeOrderNumber} · {s.cafeLabel}
          {s.cafeDinerName && <> · {s.cafeDinerName}</>}
        </p>
      )}
      <hr />
      <strong className="font-semibold">
        {example
          ? fiscal
            ? `MUESTRA · ${documentNames[s.type]?.toUpperCase()}`
            : "TICKET DE PRUEBA"
          : fiscal
            ? documentNames[s.type]?.toUpperCase()
            : s.status === "refunded"
              ? "DEVOLUCIÓN INTERNA"
              : s.status === "cancelled"
                ? "VENTA INTERNA ANULADA"
                : s.status === "internal"
                  ? "TICKET DE VENTA"
                  : "COMPROBANTE NO AUTORIZADO"}
      </strong>
      {fiscal && <p>ORIGINAL · CÓD. {String(s.type).padStart(3, "0")}</p>}
      <p>
        {s.number
          ? `${String(s.config.pos).padStart(5, "0")}-${String(s.number).padStart(8, "0")}`
          : s.id.slice(0, 8)}
        <br />
        Fecha:{" "}
        {s.date ? date(s.date) : new Date(s.createdAt).toLocaleString("es-AR")}
      </p>
      {(t.showCustomer || fiscal) && (
        <p>
          Cliente: {s.customer.name}
          {s.customer.doc !== "0" && (
            <>
              <br />
              {s.customer.docType === 80 ? "CUIT" : "DNI"}: {s.customer.doc}
            </>
          )}
          {fiscal && (
            <>
              <br />
              {vatNames[s.customer.vatId]}
              <br />
              {s.customer.address || "DOMICILIO PENDIENTE"}
            </>
          )}
        </p>
      )}
      {s.associated && (
        <p>
          Comprobante asociado:
          <br />
          {documentNames[s.associated.type]}{" "}
          {String(s.associated.pos).padStart(5, "0")}-
          {String(s.associated.number).padStart(8, "0")}
          <br />
          Fecha: {date(s.associated.date)}
          <br />
          Motivo: {s.reason}
        </p>
      )}
      <hr />
      {s.lines.map((l) => (
        <div
          className="my-2.5 break-inside-avoid text-left [&>div:last-child]:mt-1 [&>div:last-child]:flex [&>div:last-child]:justify-between [&>div:last-child]:gap-2 [&_b]:shrink-0"
          key={l.id}
        >
          <div>
            {l.name}
            {t.showSku && l.sku && (
              <small className="text-xs"> · {l.sku}</small>
            )}
          </div>
          <div>
            <span>
              {formatQuantity(l.qty, l.unit)} ×{" "}
              {money(fiscal && isA ? Math.round(l.net / l.qty) : l.price)}
            </span>
            <b>{money(fiscal && isA ? l.net : l.total)}</b>
          </div>
          {fiscal && isA && (
            <small className="text-xs">
              IVA {l.vat}%: {money(l.tax)} · importe neto
            </small>
          )}
        </div>
      ))}
      <hr />
      {!!s.discount && <p>Descuento aplicado: {s.discount}%</p>}
      {fiscal && (
        <>
          <div className="my-1 flex break-inside-avoid justify-between gap-2 [&>span:last-child]:shrink-0">
            <span>{isA ? "Neto gravado" : "Precio sin impuestos"}</span>
            <span>{money(amounts.net)}</span>
          </div>
          {![11, 12, 13].includes(s.type) && (
            <div className="my-1 flex break-inside-avoid justify-between gap-2 [&>span:last-child]:shrink-0">
              <span>IVA</span>
              <span>{money(amounts.tax)}</span>
            </div>
          )}
        </>
      )}
      <div className="my-3 flex break-inside-avoid justify-between gap-2 text-[1.3em]">
        <b>{s.kind === "credit" ? "TOTAL A ACREDITAR" : "TOTAL"}</b>
        <b>{money(s.kind === "credit" ? Math.abs(s.total) : s.total)}</b>
      </div>
      <p>
        {s.affectsCash === false
          ? "Ajuste fiscal sin movimiento de caja"
          : `${s.kind === "credit" || s.status === "refunded" ? "Reintegro" : "Condición de venta"}: ${s.payment}`}
      </p>
      {s.affectsCash !== false &&
        s.payments?.map(({ method, amount }) => (
          <div key={method} className="my-1 flex justify-between gap-2">
            <span>{method}</span>
            <b>{money(Math.abs(amount))}</b>
          </div>
        ))}
      {s.received !== undefined && (
        <>
          <div className="my-1 flex break-inside-avoid justify-between gap-2 [&>span:last-child]:shrink-0">
            <span>Recibido</span>
            <span>{money(s.received)}</span>
          </div>
          <div className="my-1 flex break-inside-avoid justify-between gap-2 [&>span:last-child]:shrink-0">
            <b>Vuelto</b>
            <b>{money(s.change)}</b>
          </div>
        </>
      )}
      {fiscal && [6, 7, 8].includes(s.type) && (
        <div className="mt-3 border-t border-dashed border-black pt-2 text-left text-[.85em]">
          <p>Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)</p>
          <div className="my-1 flex break-inside-avoid justify-between gap-2 [&>span:last-child]:shrink-0">
            <span>IVA Contenido</span>
            <span>{money(amounts.tax)}</span>
          </div>
          <div className="my-1 flex break-inside-avoid justify-between gap-2 [&>span:last-child]:shrink-0">
            <span>Otros Impuestos Nacionales Indirectos</span>
            <span>{money(0)}</span>
          </div>
        </div>
      )}
      {fiscal && isA && s.customer.vatId === 6 && (
        <p className="border border-dashed border-black p-2 text-[.8em]!">
          El crédito fiscal discriminado en el presente comprobante solo podrá
          ser computado a efectos del Procedimiento permanente de transición al
          Régimen General.
        </p>
      )}
      {fiscal && (
        <>
          <p>
            <b>CAE: {s.cae}</b>
            <br />
            Vencimiento CAE: {date(s.caeExpiry)}
          </p>
          {qr ? (
            <img
              className="mx-auto my-2.5 block size-[36mm] [image-rendering:pixelated]"
              src={qr}
              alt="QR de verificación ARCA"
            />
          ) : (
            <p>
              QR no disponible. Volvé a abrir el comprobante antes de imprimir.
            </p>
          )}
          <p>
            {example
              ? "EJEMPLO · SIN VALIDEZ FISCAL"
              : "Comprobante autorizado"}
            <br />
            ARCA
          </p>
        </>
      )}
      {(example || s.environment === "homologation" || !fiscal) && (
        <p className="border border-dashed border-black p-2 text-[.8em]!">
          {example
            ? fiscal
              ? "MUESTRA · SIN VALIDEZ FISCAL"
              : "MUESTRA · TICKET NO FISCAL"
            : s.environment === "homologation"
              ? "HOMOLOGACIÓN · SIN VALIDEZ FISCAL"
              : s.status === "pending" || s.status === "rejected"
                ? "COMPROBANTE NO AUTORIZADO"
                : "TICKET NO FISCAL"}
        </p>
      )}
      {fiscal &&
        (!s.config.grossIncome ||
          !s.config.startDate ||
          !s.customer.address) && (
          <p className="border border-dashed border-black p-2 text-[.8em]!">
            Registro anterior incompleto. Faltan datos fiscales del comprobante.
          </p>
        )}
      {t.footer && <p className="whitespace-pre-wrap">{t.footer}</p>}
    </article>
  );
}
