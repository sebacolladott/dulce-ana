import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import forge from "node-forge";
import { defaultTicket } from "./tickets.js";

test("venta compartida exclusiva, plantilla por terminal y factura recuperada sin recobrar", async () => {
  const directory = await mkdtemp(join(tmpdir(), "pan-shared-fiscal-"));
  const keys = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 86400000);
  cert.setSubject([{ name: "commonName", value: "PAN SIMULATION" }]);
  cert.setIssuer(cert.subject.attributes);
  cert.sign(keys.privateKey);
  const certificate = join(directory, "certificate.pem");
  const key = join(directory, "key.pem");
  await writeFile(certificate, forge.pki.certificateToPem(cert));
  await writeFile(key, forge.pki.privateKeyToPem(keys.privateKey));
  const mock = `
    let order, fiscalDate, invoiceNumber = 0, charges = 0, invoices = 0;
    globalThis.fetch = async (url, options) => {
      if (url.startsWith("https://api.mercadopago.com/")) {
        if (options.method === "POST") {
          if (++charges > 1) throw Error("duplicate charge");
          order = JSON.parse(options.body);
        }
        const status=options.method==="POST"?"created":"processed";
        return Response.json({id:"ORD-fiscal",type:order.type,external_reference:order.external_reference,
          status,currency:"ARS",transactions:{payments:[{id:"PAY-fiscal",status,status_detail:"accredited",amount:order.total_amount}]}});
      }
      let inner;
      if (url.includes("LoginCms")) {
        const ta="<loginTicketResponse><header><expirationTime>"+new Date(Date.now()+3600000).toISOString()+"</expirationTime></header><credentials><token>T</token><sign>S</sign></credentials></loginTicketResponse>";
        inner="<loginCmsResponse><loginCmsReturn><![CDATA["+ta+"]]></loginCmsReturn></loginCmsResponse>";
      } else if (options.body.includes("FECompUltimoAutorizado")) {
        inner="<FECompUltimoAutorizadoResponse><FECompUltimoAutorizadoResult><CbteNro>"+invoiceNumber+"</CbteNro></FECompUltimoAutorizadoResult></FECompUltimoAutorizadoResponse>";
      } else if (options.body.includes("FECompConsultar")) {
        if (invoices!==1) throw Error("duplicate invoice");
        inner="<FECompConsultarResponse><FECompConsultarResult><ResultGet><ImpTotal>25.00</ImpTotal><DocNro>12345678</DocNro><DocTipo>96</DocTipo><CbteFch>"+fiscalDate+"</CbteFch><CbteDesde>1</CbteDesde><Resultado>A</Resultado><CodAutorizacion>12345678901234</CodAutorizacion><FchVto>20991231</FchVto></ResultGet></FECompConsultarResult></FECompConsultarResponse>";
      } else {
        invoices++;
        fiscalDate=options.body.split("<CbteFch>")[1].split("</CbteFch>")[0];
        invoiceNumber=1;
        throw Error("respuesta ARCA perdida después de autorizar");
      }
      return new Response("<soap:Envelope xmlns:soap='http://schemas.xmlsoap.org/soap/envelope/'><soap:Body>"+inner+"</soap:Body></soap:Envelope>");
    };
    await import("./index.js");
  `;
  const child = spawn(process.execPath, ["--input-type=module", "-e", mock], {
    env: {
      ...process.env,
      PAN_PORT: "0",
      PAN_DATA_DIR: directory,
      PAN_MANAGED_BACKEND: "1",
      MP_ACCESS_TOKEN: "mock",
      MP_QR_ACCESS_TOKEN: "",
      MP_QR_POS_ID: "POS01",
      ARCA_ENV: "production",
      ARCA_CERT_PATH: certificate,
      ARCA_KEY_PATH: key,
      ARCA_KEY_PASSWORD: "",
    },
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exited = once(child, "exit");
  try {
    const [chunk] = await Promise.race([
      once(child.stdout, "data"),
      exited.then(() => {
        throw Error("Pan se cerró antes de arrancar");
      }),
    ]);
    const url = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
    assert.ok(url);
    const a = "terminal-aa",
      b = "terminal-bb";
    async function api(terminal, path, body, status = 200) {
      const response = await fetch(url + "/api" + path, {
        method: body ? "POST" : "GET",
        headers: {
          "X-Pan-Terminal": terminal,
          "X-Pan-Client": "desktop",
          "Content-Type": "application/json",
        },
        ...(body && { body: JSON.stringify(body) }),
      });
      const result = await response.json();
      assert.equal(response.status, status, JSON.stringify(result));
      return result;
    }
    await api(a, "/config", {
      name: "Pan",
      cuit: "20123456786",
      pos: 1,
      address: "Calle 1",
      regime: "monotributo",
      grossIncome: "12345",
      startDate: "2026-01-01",
      simpleTaxesOnly: true,
    });
    const product = await api(a, "/products", {
      name: "Pan",
      sku: "PAN",
      price: 2500,
      stock: 4,
      vat: 21,
    });
    const customer = await api(a, "/customers", {
      name: "Cliente",
      docType: 96,
      doc: "12345678",
      vatId: 5,
      address: "Calle 2",
    });
    await api(a, "/shifts/open", { opening: 0, terminalName: "Caja Uno" });
    await api(b, "/shifts/open", { opening: 0, terminalName: "Caja Dos" });
    const id = "shared-test-sale";
    const cart = [{ id: product.id, qty: 1 }];
    await api(a, "/shared-drafts", {
      id,
      cart,
      customer: customer.id,
      mode: "fiscal",
      payment: "Mercado Pago QR",
    });
    assert.equal(
      (await api(b, "/state")).sharedDrafts[0].terminalName,
      "Caja Uno",
    );
    await api(b, `/shared-drafts/${id}/claim`, {});
    await api(a, `/shared-drafts/${id}/claim`, {}, 400);
    await api(b, `/shared-drafts/${id}/delivered`, {});
    assert.equal((await api(b, `/shared-drafts/${id}/claim`, {})).id, id);
    const body = {
      id,
      items: cart,
      customerId: customer.id,
      mode: "fiscal",
      payment: "Mercado Pago QR",
      type: 11,
    };
    await api(a, "/sales", body, 400);
    await api(b, "/ticket-presets", {
      id: "preset-test-id",
      name: "Caja dos",
      terminal: b,
      operation: "counter",
      design: { ...defaultTicket, title: "Plantilla de caja dos" },
    });
    await api(b, "/sales", body);
    const paid = (await api(b, `/mercado-pago/${id}/status`, {})).sale;
    assert.equal(paid.status, "internal");
    assert.ok(paid.fiscalRequested);
    assert.equal(paid.ticket.title, "Plantilla de caja dos");
    const uncertain = await api(b, `/sales/${id}/fiscalize`, {});
    assert.equal(uncertain.fiscalRequested.number, 1);
    const recovered = await api(b, `/sales/${id}/fiscalize`, {});
    assert.equal(recovered.status, "authorized");
    assert.equal(recovered.number, 1);
    assert.equal(recovered.fiscalRequested, undefined);
    const state = await api(b, "/state");
    assert.equal(state.sales.length, 1);
    assert.equal(state.products[0].stock, 3);
    assert.equal(state.cashSummary.mercadoPago.qr.net, 2500);
    await api(a, "/cafe/tables", {
      id: "table-a",
      name: "Mesa 1",
      area: "Terraza",
      seats: 2,
      gridSlot: 4,
    });
    await api(
      a,
      "/cafe/tables",
      { id: "table-b", name: "Mesa 2", area: "Terraza", seats: 2, gridSlot: 4 },
      400,
    );
    assert.equal((await api(a, "/state")).cafe.tables[0].gridSlot, 4);
  } finally {
    child.stdin.end("shutdown\n");
    await exited;
    await rm(directory, { recursive: true, force: true });
  }
});
