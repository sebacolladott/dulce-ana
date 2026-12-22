import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("compras, producción, mermas, saldos y arqueo se respaldan juntos", async () => {
  const directory = await mkdtemp(join(tmpdir(), "pan-operations-"));
  const child = spawn(process.execPath, [process.env.PAN_TEST_BUNDLE ? "runtime/server.cjs" : "index.js"], {
    env: { ...process.env, PAN_PORT: "0", PAN_DATA_DIR: directory },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    const address = await new Promise((resolve, reject) => {
      child.stdout.once("data", (chunk) =>
        resolve(chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]),
      );
      child.once("exit", (code) =>
        reject(new Error(`Servidor finalizó: ${code}`)),
      );
      child.once("error", reject);
    });
    assert.ok(address);
    async function api(endpoint, body, status = 200) {
      const response = await fetch(address + "/api" + endpoint, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Pan-Client": "desktop",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const payload = await response.json();
      assert.equal(response.status, status, JSON.stringify(payload));
      return payload;
    }

    const flour = await api("/products", {
      name: "Harina",
      sku: "10",
      unit: "kg",
      stock: 0,
      price: 1000,
      vat: 21,
    });
    const bread = await api("/products", {
      name: "Pan",
      sku: "20",
      stock: 0,
      price: 600,
      vat: 21,
    });
    const supplier = await api("/operations/suppliers", { name: "Molino" });
    const purchase = {
      id: "purchase-unique",
      supplierId: supplier.id,
      lines: [{ productId: flour.id, qty: 2.5, unitCost: 900 }],
    };
    assert.equal((await api("/operations/purchases", purchase)).total, 2250);
    await api("/operations/purchases", purchase);

    await api("/operations/recipes", {
      productId: bread.id,
      qty: 4,
      ingredients: [{ productId: flour.id, qty: 1.5 }],
    });
    await api(
      "/operations/production",
      { id: "produce-fail", productId: bread.id, batches: 2 },
      400,
    );
    const batch = await api("/operations/production", {
      id: "produce-once",
      productId: bread.id,
      batches: 1,
    });
    assert.equal(batch.totalCost, 1350);
    await api("/operations/adjustments", {
      id: "waste-unique",
      productId: bread.id,
      qty: -1,
      type: "merma",
      reason: "Prueba",
    });
    const products = (await api("/state")).products;
    assert.equal(products.find((p) => p.id === bread.id).unitCost, 338);
    assert.equal(products.find((p) => p.id === bread.id).stock, 3);
    assert.equal(products.find((p) => p.id === flour.id).stock, 1);

    const scale = {
      weightPrefix: "21",
      amountPrefix: "22",
      weightDecimals: 3,
      amountDecimals: 2,
    };
    await api("/operations/scale", scale);
    assert.deepEqual((await api("/state")).config.scale, scale);

    const customer = await api("/customers", {
      name: "Cliente prueba",
      docType: 96,
      doc: "12345678",
      vatId: 5,
    });
    const shift = await api("/shifts/open", { opening: 1000 });
    const saleBody = {
      id: "sale-on-account-01",
      shiftId: shift.id,
      items: [{ id: bread.id, qty: 2 }],
      customerId: customer.id,
      payment: "Cuenta corriente",
      mode: "internal",
      type: 11,
      dueDate: "2090-01-01",
    };
    const sale = await api("/sales", saleBody);
    assert.equal(sale.affectsCash, false);
    assert.equal(
      (await api("/operations/accounts/" + customer.id)).balance,
      1200,
    );
    const partial = {
      id: "payment-unique",
      customerId: customer.id,
      shiftId: shift.id,
      method: "Transferencia",
      amount: 200,
    };
    await api("/operations/account-payments", partial);
    await api("/operations/account-payments", partial);
    assert.equal(
      (await api("/operations/accounts/" + customer.id)).charges[0].remaining,
      1000,
    );
    await api("/sales/" + sale.id + "/refund", {
      items: [{ id: bread.id, qty: 1 }],
    });
    assert.equal(
      (await api("/operations/accounts/" + customer.id)).balance,
      400,
    );

    await api("/shifts/movements", {
      id: "expense-unique",
      shiftId: shift.id,
      amount: 100,
      reason: "Bolsas",
      type: "gasto",
    });
    const closed = await api("/shifts/close", {
      shiftId: shift.id,
      counted: 900,
      countedByMethod: { Transferencia: 180 },
    });
    assert.equal(closed.expected, 900);
    assert.equal(closed.expectedByMethod.Transferencia, 200);
    assert.equal(closed.countedByMethod.Transferencia, 180);

    const records = await api("/operations");
    assert.deepEqual(records.stockMovement.map((row) => row.type).reverse(), [
      "compra",
      "consumo",
      "producción",
      "merma",
      "venta",
      "devolución",
    ]);
    const catalog = (await api("/state")).products;
    const changes = catalog.slice(0,2).map(p=>({
      id:p.id, oldPrice:p.price, oldCost:p.unitCost??null, category:p.category,
      name:p.name, unit:p.unit??"unit", price:p.price+125
    }));
    const update = "/operations/prices";
    await api(update,{changes:[changes[0],{...changes[1],oldPrice:0}]},400);
    await api(update,{changes:[changes[0],changes[0]]},400);
    assert.equal((await api(update,{changes})).count,2);
    await api(update,{changes},400);
    const history = (await api("/operations")).priceChange;
    assert.equal(history.filter(r=>r.source==="Lote").length,2);
    assert.ok(history.some(r=>r.cost===900));
    const path="/operations/orders";
    const order={action:"create",id:"order-unique-01",customer:"Ana",contact:"123",detail:"Pan",total:725,deposit:225,due:"2090-01-01T10:00"};
    await api(path,order,400);
    const first=await api("/shifts/open",{opening:0});
    order.shiftId=first.id;
    await api(path,{...order,deposit:726},400);
    await api(path,{...order,due:"2090-02-30T10:00"},400);
    await api(path,order);
    await api(path,order);
    const cancelled={...order,id:"order-unique-02",deposit:0};
    await api(path,cancelled);
    await api(path,{...cancelled,version:0,action:"deposit",deposit:100});
    await api(path,{...cancelled,version:1,action:"cancelled"},400);
    await api(path,{...cancelled,version:1,action:"cancelled",confirmDeposit:true});
    assert.equal((await api("/shifts/close",{shiftId:first.id,counted:225})).expected,225);
    const second=await api("/shifts/open",{opening:0});
    const progress={id:order.id,action:"preparing",version:0};
    await api(path,progress);
    await api(path,progress,400);
    await api(path,{...progress,action:"ready",version:1});
    const delivery={id:order.id,action:"delivered",version:2,shiftId:second.id,confirmDeposit:true,saleId:sale.id};
    await api(path,delivery,400);
    const other={...order,id:"order-unique-03",shiftId:second.id,deposit:0};
    await api(path,other);
    await api(path,{...progress,id:other.id});
    await api(path,{...progress,id:other.id,action:"ready",version:1});
    const paid=await api("/sales",{id:"order-sale-01",shiftId:second.id,items:[{id:bread.id,qty:1}],payment:"Efectivo",mode:"internal",type:11});
    delivery.saleId=paid.id;
    await api(path,{...delivery,confirmDeposit:false},400);
    await api(path,delivery);
    await api(path,{...delivery,id:other.id},400);
    await api(path,delivery,400);
    assert.equal((await api("/shifts/close",{shiftId:second.id,counted:500})).expected,500);
    const exported = await api("/export");
    const preview = await api("/backups/preview", { backup: exported });
    assert.equal(preview.counts.stockMovement, 7);
    assert.equal(preview.counts.accountEntry, 1);
    assert.equal(preview.counts.purchase, 1);
    await api("/backups/restore", { token: preview.token, confirm: "RESTAURAR" });
    assert.equal((await api("/operations/accounts/" + customer.id)).balance, 400);
    assert.equal((await api("/operations")).stockMovement.length, 7);
    assert.equal((await api("/operations")).preorder.find(o=>o.id===order.id).saleId,paid.id);
    assert.deepEqual((await api("/operations")).priceChange.length,history.length);
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const done = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      await done;
    }
    await rm(directory, { recursive: true, force: true });
  }
});



