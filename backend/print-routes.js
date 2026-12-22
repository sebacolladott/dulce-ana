import { assert } from "./domain.js";
import { printingSettings, printDestination } from "./print-routing.js";
export function registerPrinting(app, { get, put, listPrinters, printBitmap }) {
  app.get("/api/printers", async (req, res) => res.json(await listPrinters()));
  app.post("/api/printing", async (req, res) => {
    const value = printingSettings(req.body, await listPrinters());
    put("printing", value);
    res.json(value);
  });
  app.post("/api/print", async (req, res) => {
    const b = req.body;
    assert(
      typeof b.id === "string" && /^[a-zA-Z0-9-]{10,100}$/.test(b.id),
      "Trabajo de impresión inválido.",
    );
    const existing = get("printJob", b.id);
    if (existing) {
      assert(
        existing.status === "queued",
        "El trabajo ya se envió o quedó incierto. Revisá la cola antes de reimprimir.",
      );
      return res.json(existing);
    }
    const destination = printDestination(b, get("printing", "main"), get);
    if (b.saleId) {
      const sale = get("sale", b.saleId);
      assert(
        sale &&
          ["internal", "authorized", "refunded", "cancelled"].includes(
            sale.status,
          ),
        "El comprobante todavía no se puede imprimir.",
      );
    }
    const job = {
      id: b.id,
      saleId: b.saleId || null,
      status: "sending",
      createdAt: new Date().toISOString(),
      printer: destination.printer,
      station: b.station || null,
      orderId: b.orderId || null,
      lineIds: b.lineIds || [],
    };
    put("printJob", job);
    try {
      await printBitmap({
        image: b.image,
        width: destination.width,
        printer: destination.printer,
      });
      job.status = "queued";
      put("printJob", job);
      res.json(job);
    } catch (e) {
      job.status = "uncertain";
      put("printJob", job);
      throw e;
    }
  });
}
