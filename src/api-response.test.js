import test from "node:test";
import assert from "node:assert/strict";
import { parseApiResponse } from "./lib/api-response.js";
test("HTML de un servidor anterior informa que hay que reiniciar", async () => {
  await assert.rejects(
    parseApiResponse(new Response("<html>Not found</html>", { status: 404 })),
    (e) => e.status === 404 && /versión anterior/.test(e.message),
  );
});
test("HTML con estado 200 nunca se trata como datos válidos", async () => {
  await assert.rejects(
    parseApiResponse(new Response("<html>App</html>", { status: 200 })),
    /sin datos JSON/,
  );
});
test("respuestas JSON conservan datos y errores de autenticación", async () => {
  assert.deepEqual(await parseApiResponse(Response.json({ ok: true })), {
    ok: true,
  });
  await assert.rejects(
    parseApiResponse(
      Response.json({ error: "Clave requerida" }, { status: 401 }),
    ),
    (e) => e.status === 401 && e.message === "Clave requerida",
  );
});
