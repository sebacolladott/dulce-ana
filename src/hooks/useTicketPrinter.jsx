import CafeSlip from "@/components/cafe/CafeSlip";
import { uuid } from "@/lib/uuid";
import { Ticket } from "@/components/tickets/Ticket";
import QRCode from "qrcode";
import { qrUrl } from "@/fiscal";
import { toPng } from "html-to-image";
import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
export function useTicketPrinter({ request, notify, preferences }) {
  const [jobs, setJobs] = useState([]);
  const job = jobs[0];
  const finish = () => setJobs((list) => list.slice(1));
  useEffect(() => {
    if (!job) return;
    let cancelled = false;
    const done = () => {
      if (!job.direct) finish();
    };
    window.addEventListener("afterprint", done);
    (async () => {
      try {
        await document.fonts.ready;
        await Promise.all(
          [...document.querySelectorAll("#ticket-print-root img")].map((img) =>
            img.decode(),
          ),
        );
        await new Promise(requestAnimationFrame);
        if (cancelled) return;
        if (job.direct) {
          const node = document.querySelector(
            "#ticket-print-root [data-thermal-ticket]",
          );
          const image = await toPng(node, {
            pixelRatio: 4,
            backgroundColor: "white",
            skipFonts: true,
            style: {
              maxWidth: "none",
              boxShadow: "none",
              color: "#000",
            },
          });
          if (cancelled) return;
          await request("/print", {
            id: job.printId,
            saleId: job.example ? undefined : job.sale.id,
            station: job.cafeDoc?.station,
            orderId: job.cafeDoc?.station ? job.cafeDoc.order.id : undefined,
            lineIds: job.cafeDoc?.station
              ? job.cafeDoc.order.lines.map((l) => l.id)
              : undefined,
            image,
            width: job.settings.width,
          });
          notify(
            job.cafeDoc?.station
              ? `Comanda de ${job.cafeDoc.station === "bar" ? "barra" : "cocina"} enviada a la cola.`
              : "Ticket enviado a la cola de impresión.",
          );
          finish();
        } else window.print();
      } catch (e) {
        if (!cancelled) {
          notify(
            (job.cafeDoc?.station
              ? `Comanda de ${job.cafeDoc.station === "bar" ? "barra" : "cocina"}: `
              : "") +
              "La operación está guardada. No se confirmó la impresión; revisá la cola antes de reimprimir: " +
              e.message,
            true,
          );
          finish();
        }
      }
    })();
    return () => {
      cancelled = true;
      window.removeEventListener("afterprint", done);
    };
  }, [job]);
  async function print(sale, settings, example = false, options = {}) {
    try {
      if (
        !example &&
        !["internal", "authorized", "refunded", "cancelled"].includes(
          sale.status,
        )
      )
        throw Error("El comprobante aún no está autorizado.");
      const url =
          example && sale.status === "authorized"
            ? "MUESTRA SIN VALIDEZ FISCAL"
            : qrUrl(sale),
        qr = url
          ? await QRCode.toDataURL(url, {
              width: 360,
              margin: 4,
              errorCorrectionLevel: "M",
            })
          : null;
      const destination = options.cafeDoc?.station
        ? preferences?.stations?.[options.cafeDoc.station]
        : null;
      if (options.cafeDoc?.station && !destination?.printer && !options.dialog)
        throw Error(
          "Configurá la impresora del sector en Configuración → Impresión.",
        );
      setJobs((list) => [
        ...list,
        {
          sale,
          cafeDoc: options.cafeDoc,
          settings: destination
            ? { ...settings, width: destination.width }
            : settings,
          example,
          qr,
          id: uuid(),
          printId: options.cafeDoc?.automatic
            ? `comanda-${sale.id}-${options.cafeDoc.order.version}-${options.cafeDoc.station}-${(options.cafeDoc.epoch || "initial").slice(0, 8)}`
            : options.automatic
              ? "auto-" + sale.id
              : uuid(),
          direct:
            !!(destination?.printer || preferences?.printer) && !options.dialog,
        },
      ]);
    } catch (e) {
      notify(e.message, true);
    }
  }
  return {
    print,
    printNode: job
      ? createPortal(
          <div
            id="ticket-print-root"
            className="fixed -left-[10000px] top-0 pointer-events-none print:static print:pointer-events-auto print:m-0 print:p-0"
          >
            {job.cafeDoc ? (
              <CafeSlip
                document={job.cafeDoc}
                config={job.sale.config}
                settings={job.settings}
              />
            ) : (
              <Ticket {...job} />
            )}
          </div>,
          document.body,
        )
      : null,
  };
}
