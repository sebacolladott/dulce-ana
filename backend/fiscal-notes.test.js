import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";
import forge from "node-forge";
import { localDate } from "./domain.js";
import { creditBalance, creditLines } from "./fiscal-notes.js";

function mockArca(date) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const body = options?.body || "";
    if (!url.includes("afip.gov.ar")) return original(url, options);
    let response;
    if (url.includes("LoginCms")) {
      const expiry = new Date(Date.now() + 3600000).toISOString();
      const ticket = `<loginTicketResponse><header><expirationTime>${expiry}</expirationTime></header><credentials><token>TEST</token><sign>TEST</sign></credentials></loginTicketResponse>`;
      response = `<loginCmsResponse><loginCmsReturn><![CDATA[${ticket}]]></loginCmsReturn></loginCmsResponse>`;
    } else if (body.includes("FECompUltimoAutorizado")) {
      response =
        "<FECompUltimoAutorizadoResponse><FECompUltimoAutorizadoResult><CbteNro>4</CbteNro></FECompUltimoAutorizadoResult></FECompUltimoAutorizadoResponse>";
    } else if (body.includes("FECompConsultar")) {
      if (!body.includes("<CbteTipo>3</CbteTipo>"))
        throw Error("Tipo de consulta inválido.");
      response = `<FECompConsultarResponse><FECompConsultarResult><ResultGet><ImpTotal>2.84</ImpTotal><DocNro>20123456786</DocNro><DocTipo>80</DocTipo><CbteFch>${date}</CbteFch><Resultado>A</Resultado><CodAutorizacion>12345678901234</CodAutorizacion><FchVto>20990101</FchVto></ResultGet></FECompConsultarResult></FECompConsultarResponse>`;
    } else {
      if (
        !body.includes(
          "<CbtesAsoc><CbteAsoc><Tipo>1</Tipo><PtoVta>1</PtoVta><Nro>10</Nro>",
        )
      )
        throw Error("Falta la factura asociada.");
      if (body.includes("<ImpTotal>2.84</ImpTotal>"))
        throw Error("Respuesta perdida");
      if (
        body.includes("<ImpTotal>6.05</ImpTotal>") &&
        ![
          "<CbteTipo>2</CbteTipo>",
          "<ImpNeto>5.00</ImpNeto>",
          "<ImpIVA>1.05</ImpIVA>",
        ].every((field) => body.includes(field))
      )
        throw Error("XML de nota de débito incorrecto.");
      const detail = body.includes("<ImpTotal>1.23</ImpTotal>")
        ? "<Resultado>R</Resultado>"
        : "<Resultado>A</Resultado><CAE>12345678901234</CAE><CAEFchVto>20990101</CAEFchVto>";
      response = `<FECAESolicitarResponse><FECAESolicitarResult><FeDetResp><FECAEDetResponse>${detail}</FECAEDetResponse></FeDetResp></FECAESolicitarResult></FECAESolicitarResponse>`;
    }
    return new Response(`<Envelope><Body>${response}</Body></Envelope>`);
  };
}

test("notas fiscales: crédito por unidades e importe, rechazo, conciliación, stock y débito en caja", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pan-fiscal-notes-"));
  const { privateKey, publicKey } = forge.pki.rsa.generateKeyPair(2048);
  const cert = forge.pki.createCertificate();
  cert.publicKey = publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 86400000);
  cert.setSubject([{ name: "commonName", value: "TEST LOCAL" }]);
  cert.setIssuer(cert.subject.attributes);
  cert.sign(privateKey, forge.md.sha256.create());
  const certPath = path.join(dir, "cert.pem");
  const keyPath = path.join(dir, "key.pem");
  const preload = path.join(dir, "mock.mjs");
  const date = localDate();
  try {
    await Promise.all([
      writeFile(certPath, forge.pki.certificateToPem(cert)),
      writeFile(keyPath, forge.pki.privateKeyToPem(privateKey)),
      writeFile(
        preload,
        `(${mockArca.toString()})(${JSON.stringify(date.replaceAll("-", ""))});`,
      ),
    ]);
    const config = {
      id: "main",
      cuit: "20123456786",
      pos: 1,
      name: "Emisor",
      address: "Domicilio",
      grossIncome: "123",
      startDate: "2020-01-01",
      simpleTaxesOnly: true,
      regime: "responsable",
    };
    const seed = new DatabaseSync(path.join(dir, "pan.sqlite"));
    seed.exec(
      "CREATE TABLE records (kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(kind,id))",
    );
    const write = (kind, record) =>
      seed
        .prepare("INSERT INTO records VALUES (?,?,?)")
        .run(kind, record.id, JSON.stringify(record));
    write("config", config);
    write("shift", {
      id: "shift-one",
      opening: 0,
      openedAt: new Date().toISOString(),
    });
    write("product", {
      id: "product-one",
      name: "Pan",
      sku: "PAN",
      price: 371,
      vat: 21,
      stock: 7,
    });
    write("sale", {
      id: "original-invoice",
      status: "authorized",
      environment: "production",
      shiftId: "shift-one",
      date,
      createdAt: new Date().toISOString(),
      discount: 10,
      type: 1,
      number: 10,
      customer: {
        id: "buyer",
        name: "Cliente",
        docType: 80,
        doc: "20123456786",
        vatId: 1,
      },
      lines: [
        {
          id: "product-one",
          name: "Pan",
          price: 371,
          vat: 21,
          qty: 3,
          total: 1001,
          net: 827,
          tax: 174,
        },
      ],
      total: 1001,
      payment: "Mixto",
      payments: [{ method: "Efectivo", amount: 601 }, { method: "Transferencia", amount: 400 }],
      config,
    });
    seed.close();

    const server = spawn(
      process.execPath,
      [
        "--import",
        pathToFileURL(preload).href,
        process.env.PAN_TEST_BUNDLE
          ? path.join(process.env.PAN_BUILD_DIR || "runtime", "server.cjs")
          : "index.js",
      ],
      {
        env: {
          ...process.env,
          PAN_DATA_DIR: dir,
          PAN_PORT: "0",
          PAN_MANAGED_BACKEND: "1",
          ARCA_ENV: "production",
          ARCA_CERT_PATH: certPath,
          ARCA_KEY_PATH: keyPath,
          ARCA_KEY_PASSWORD: "",
        },
        stdio: ["pipe", "pipe", "inherit"],
      },
    );
    const exited = once(server, "close");
    try {
      const [output] = await Promise.race([
        once(server.stdout, "data"),
        exited,
      ]);
      const base = String(output).match(/http:\/\/127\.0\.0\.1:\d+/)?.[0];
      assert.ok(base, String(output));
      const api = async (route, body, status = 200) => {
        const response = await fetch(base + "/api" + route, {
          method: body === undefined ? "GET" : "POST",
          headers: {
            "X-Pan-Client": "desktop",
            "Content-Type": "application/json",
          },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        const data = await response.json();
        assert.equal(response.status, status, JSON.stringify(data));
        return data;
      };
      const issue = (kind, values, status) =>
        api(
          "/sales/original-invoice/" + kind,
          { reason: "Ajuste", ...values },
          status,
        );
      const first = {
        id: "credit-first",
        items: [{ index: 0, qty: 1 }],
        restock: true,
      };
      const authorized = await issue("credit", first);
      assert.equal(authorized.total, -334);
      assert.equal(authorized.status, "authorized");
      assert.equal(authorized.type, 3);
      assert.deepEqual(authorized.payments, [{ method: "Efectivo", amount: -201 }, { method: "Transferencia", amount: -133 }]);
      assert.equal((await issue("credit", first)).id, authorized.id);
      assert.equal((await api("/state")).products[0].stock, 8);

      assert.equal(
        (
          await issue("credit", {
            id: "credit-rejected",
            items: [{ index: 0, amount: 123 }],
          })
        ).status,
        "rejected",
      );
      await issue(
        "credit",
        { id: "credit-invalid", items: [{ index: 0, qty: 3 }] },
        400,
      );
      await issue(
        "credit",
        { id: "credit-over-limit", items: [{ index: 0, amount: 668 }] },
        400,
      );
      await issue(
        "credit",
        {
          id: "credit-with-stock",
          items: [{ index: 0, amount: 100 }],
          restock: true,
        },
        400,
      );
      const discount = await issue("credit", {
        id: "credit-discount",
        items: [{ index: 0, amount: 100 }],
        affectsCash: false,
      });
      assert.equal(discount.status, "authorized");
      assert.equal(discount.lines[0].creditQty, 0);

      await issue(
        "credit",
        {
          id: "credit-stale-preview",
          items: [{ index: 0, qty: 1 }],
          expectedTotal: 334,
        },
        400,
      );
      const pending = await issue("credit", {
        id: "credit-pending",
        items: [{ index: 0, qty: 1 }],
        restock: true,
      });
      assert.equal(pending.status, "pending");
      assert.equal(pending.total, -284);
      assert.deepEqual(pending.payments, [{ method: "Efectivo", amount: -170 }, { method: "Transferencia", amount: -114 }]);
      await issue("debit", { id: "debit-blocked", amount: 605, vat: 21 }, 400);
      assert.equal((await api("/state")).products[0].stock, 8);
      assert.equal(
        (await api("/sales/credit-pending/reconcile", {})).status,
        "authorized",
      );
      assert.equal((await api("/state")).products[0].stock, 9);
      const last = await issue("credit", {
        id: "credit-final",
        items: [{ index: 0, qty: 1 }],
        restock: true,
      });
      assert.equal(last.total, -283);
      assert.equal(last.status, "authorized");
      assert.equal(
        [authorized, discount, pending, last].reduce(
          (sum, note) => sum + note.lines[0].net,
          0,
        ),
        827,
      );
      await issue(
        "credit",
        { id: "credit-exhausted", items: [{ index: 0, amount: 1 }] },
        400,
      );

      const debit = await issue("debit", {
        id: "debit-fiscal",
        amount: 605,
        vat: 21,
      });
      assert.equal(debit.status, "authorized");
      assert.equal(debit.type, 2);
      assert.equal(debit.total, 605);
      assert.equal(debit.affectsCash, false);
      assert.equal(
        (
          await issue("debit", {
            id: "debit-paid",
            amount: 121,
            vat: 21,
            affectsCash: true,
          })
        ).status,
        "authorized",
      );
      const state = await api("/state");
      assert.deepEqual(
        state.sales.find((sale) => sale.id === "original-invoice")
          .creditBalance,
        [{ qty: 0, total: 0, net: 0 }],
      );
      assert.equal(state.products[0].stock, 10);
      assert.equal(
        (await api("/shifts/close", { counted: 181 })).expected,
        181,
      );
      const { name } = await api("/backups/create", {});
      const { token } = await api("/backups/preview", { name });
      await api("/backups/restore", { token, confirm: "RESTAURAR" });
      const restored = await api("/state");
      assert.deepEqual(restored.sales.find((sale) => sale.id === "original-invoice").creditBalance,
        [{ qty: 0, total: 0, net: 0 }]);
      assert.equal(restored.sales.find((sale) => sale.id === debit.id).kind, "debit");
    } finally {
      server.stdin.end();
      await exited;
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("una nota de crédito total anterior conserva bloqueado el saldo original", () => {
  const lines = [{ id: "product", qty: 2, total: 200, net: 165 }];
  const invoice = { creditId: "legacy-credit", lines };
  const legacy = { id: invoice.creditId, status: "authorized", lines };
  const exhausted = [{ qty: 0, total: 0, net: 0 }];
  assert.deepEqual(creditBalance(invoice, [legacy]), exhausted);
  assert.deepEqual(creditBalance(invoice, []), exhausted);
  assert.throws(() => creditLines(invoice, [legacy], { items: [{ index: 0, qty: 1 }] }),
    /acreditó por completo/);
});
