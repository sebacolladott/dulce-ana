import { stageNames } from "./shared";
import { currency } from "@/lib/display";
export default function CafeSlip({ document, config, settings }) {
  const { order, kind, label, station, automatic } = document,
    kitchen = kind === "kitchen";
  const lines = order.lines.filter(
    (l) =>
      l.stage !== "cancelled" &&
      (kitchen || l.remaining > 0) &&
      (!station || (l.station === station && l.stage !== "draft")),
  );
  return (
    <article
      data-thermal-ticket
      className="bg-white p-[3mm] font-ticket text-black font-bold leading-tight [&_p]:my-2"
      style={{
        width: `${settings?.width || 80}mm`,
        fontSize: `${settings?.fontSize || 12}px`,
      }}
    >
      <h2 className="text-center text-lg font-bold">{config.name}</h2>
      <h3 className="my-3 border-y border-black py-2 text-center text-base font-bold">
        {kitchen
          ? `COMANDA${automatic ? "" : " · COPIA"}${station ? " · " + (station === "bar" ? "BARRA" : "COCINA") : ""}`
          : "PRECUENTA · NO ACREDITA PAGO"}
      </h3>
      <p>
        #{order.number} · {label}
      </p>
      <p>
        {order.name} · {order.guests} personas
      </p>
      {order.waiter && <p>Responsable: {order.waiter}</p>}
      <p>{new Date().toLocaleString("es-AR")}</p>
      {order.address && (
        <p>
          {order.address} · {order.phone}
        </p>
      )}
      {order.notes && <p className="border border-black p-2">{order.notes}</p>}
      {lines.map((l) => (
        <section
          key={l.id}
          className="border-b border-dashed border-black py-3"
        >
          <p>
            {kitchen ? l.qty : l.remaining} × {l.name}
          </p>
          {l.extras.length > 0 && (
            <p>+ {l.extras.map((e) => e.name).join(", ")}</p>
          )}
          {l.note && <p>*** {l.note} ***</p>}
          {kitchen ? (
            <p>
              {l.station === "bar" ? "BARRA" : "COCINA"} · {stageNames[l.stage]}
            </p>
          ) : (
            <p className="text-right">{currency(l.price * l.remaining)}</p>
          )}
        </section>
      ))}
      {!kitchen && (
        <p className="text-lg">PENDIENTE: {currency(order.balance)}</p>
      )}
      <p className="mt-4 text-center">
        {kitchen
          ? "Control de preparación · verificar estado antes de preparar"
          : "Documento informativo · no es factura ni recibo"}
      </p>
    </article>
  );
}
