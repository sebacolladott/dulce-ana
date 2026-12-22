import { formatQuantity } from "@catalog";
import { ticketFonts } from "../../../backend/ticket-layout";

const scales = { small: ".85em", normal: "1em", large: "1.35em" };

export function CustomInternalTicket({ sale, ticket, example, money, date }) {
  const { layout } = ticket;
  const row = (left, right) => (
    <div className="flex justify-between gap-2">
      <span>{left}</span>
      <span className="shrink-0">{right}</span>
    </div>
  );
  const title = example
    ? "TICKET DE PRUEBA"
    : {
        refunded: "DEVOLUCIÓN INTERNA",
        cancelled: "VENTA INTERNA ANULADA",
        internal: "TICKET DE VENTA",
      }[sale.status] || "COMPROBANTE NO AUTORIZADO";
  const content = {
    logo: () =>
      ticket.logo && (
        <img
          src={ticket.logo}
          alt="Logo del negocio"
          className="inline-block max-h-[70px] max-w-[65%] object-contain"
        />
      ),
    business: (label) => label || ticket.title || sale.config.name,
    issuer: () =>
      (sale.config.address || sale.config.cuit) && (
        <>
          {sale.config.address}
          {sale.config.address && sale.config.cuit && <br />}
          {sale.config.cuit && `CUIT: ${sale.config.cuit}`}
        </>
      ),
    contact: () => ticket.contact,
    header: () => ticket.header,
    cafe: () =>
      sale.cafeOrderNumber && (
        <>
          Cafetería #{sale.cafeOrderNumber} · {sale.cafeLabel}
          {sale.cafeDinerName && ` · ${sale.cafeDinerName}`}
        </>
      ),
    document: (label) => label || title,
    reference: () => (
      <>
        {sale.number
          ? `${String(sale.config.pos).padStart(5, "0")}-${String(sale.number).padStart(8, "0")}`
          : sale.id.slice(0, 8)}
        <br />
        Fecha:{" "}
        {sale.date
          ? date(sale.date)
          : new Date(sale.createdAt).toLocaleString("es-AR")}
      </>
    ),
    customer: (label) =>
      sale.customer && (
        <>
          {label || "Cliente"}: {sale.customer.name}
          {sale.customer.doc && sale.customer.doc !== "0" && (
            <>
              <br />
              {sale.customer.docType === 80 ? "CUIT" : "DNI"}:{" "}
              {sale.customer.doc}
            </>
          )}
        </>
      ),
    items: () =>
      sale.lines.map((line, index) => (
        <div key={index} className="break-inside-avoid py-0.5">
          <div>
            {line.name}
            {ticket.showSku && line.sku && ` · ${line.sku}`}
          </div>
          {row(
            `${formatQuantity(line.qty, line.unit)} × ${money(line.price)}`,
            money(line.total),
          )}
        </div>
      )),
    discount: (label) =>
      sale.discount
        ? `${label || "Descuento aplicado"}: ${sale.discount}%`
        : null,
    total: (label) => row(label || "TOTAL", money(sale.total)),
    payment: (label) => (
      <>
        {label ||
          (sale.status === "refunded" ? "Reintegro" : "Condición de venta")}
        : {sale.payment}
        {sale.payments?.map(({ method, amount }) => (
          <div key={method}>{row(method, money(Math.abs(amount)))}</div>
        ))}
      </>
    ),
    change: () =>
      sale.received !== undefined && (
        <>
          {row("Recibido", money(sale.received))}
          {row("Vuelto", money(sale.change))}
        </>
      ),
    footer: () => ticket.footer,
  };

  return (
    <article
      className="box-border max-w-full shrink-0 bg-white leading-[1.4] break-words text-black shadow-sm [print-color-adjust:exact] print:max-w-none print:shadow-none"
      style={{
        width: `${ticket.width}mm`,
        padding: `${layout.padding}mm`,
        fontSize: `${ticket.fontSize}px`,
        fontFamily: ticketFonts[layout.font]?.family,
      }}
      data-thermal-ticket
    >
      <div className="flex flex-col" style={{ gap: `${layout.spacing}px` }}>
        {layout.blocks.map(
          ({ id, visible, label, align, bold, separator, scale, body }) => {
            if (!visible) return null;
            const value = body ?? content[id]?.(label);
            if (!value || (Array.isArray(value) && !value.length)) return null;
            const heading =
              label &&
              ![
                "business",
                "document",
                "customer",
                "discount",
                "total",
                "payment",
              ].includes(id);
            return (
              <section
                key={id}
                className={
                  separator
                    ? "border-t border-dashed border-black pt-2"
                    : undefined
                }
                style={{
                  textAlign: align,
                  fontWeight: bold ? 700 : 400,
                  fontSize: scales[scale],
                }}
              >
                {heading && <div>{label}</div>}
                <div className="whitespace-pre-wrap">{value}</div>
              </section>
            );
          },
        )}
      </div>
      <p className="mt-3 border border-dashed border-black p-2 text-center text-[.85em] font-bold">
        {example ? "MUESTRA · TICKET NO FISCAL" : "TICKET NO FISCAL"}
      </p>
    </article>
  );
}
