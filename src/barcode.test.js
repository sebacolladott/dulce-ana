import { test } from "node:test";
import assert from "node:assert/strict";
import { barcodePattern, generateBarcode } from "./lib/barcode.js";
import { findProductCode } from "../backend/catalog.js";

test("EAN-13: checksum, bars and exact product lookup", () => {
  assert.equal(
    barcodePattern("4006381333931"),
    "10100011010100111010111101111010001001011001101010100001010000101000010111010010000101100110101",
  );
  assert.equal(barcodePattern("4006381333932"), null);
  const code = generateBarcode([]);
  assert.match(code, /^20\d{11}$/);
  assert.equal(barcodePattern(code).length, 95);
  const product = { sku: "PAN", barcode: code };
  assert.equal(findProductCode([product], code), product);
  assert.equal(findProductCode([product], "PAN"), product);
  assert.equal(findProductCode([product], code.slice(0, -1)), undefined);
});
