import { assert, text } from "./domain.js";

export function registerSharedDrafts(
  app,
  { get, all, put, transaction, epoch },
) {
  const kind = "sharedSaleDraft";
  const active = (record) => record && record.epoch === epoch();
  const publicDraft = ({
    id,
    draft,
    parkedAt,
    terminalName,
    userName,
    claimedBy,
  }) => ({
    ...draft,
    id,
    parkedAt,
    terminalName,
    userName,
    claimed: !!claimedBy,
  });
  const list = (terminal) =>
    all(kind)
      .filter(
        (record) =>
          active(record) &&
          !record.delivered &&
          (!record.claimedBy || record.claimedBy === terminal) &&
          !get("sale", record.id),
      )
      .map(publicDraft);

  app.post("/api/shared-drafts", (req, res) => {
    const body = req.body;
    assert(
      typeof body.id === "string" && /^[a-zA-Z0-9-]{10,80}$/.test(body.id),
      "Borrador inválido.",
    );
    assert(
      Array.isArray(body.cart) &&
        body.cart.length > 0 &&
        body.cart.length <= 500 &&
        body.cart.every(
          (line) =>
            line &&
            typeof line.id === "string" &&
            Number.isFinite(line.qty) &&
            line.qty > 0,
        ),
      "El carrito está vacío o tiene líneas inválidas.",
    );
    assert(
      JSON.stringify(body.cart).length <= 180000,
      "El carrito es demasiado grande para compartir.",
    );
    const existing = get(kind, body.id);
    if (active(existing)) {
      assert(
        existing.source === req.panTerminal,
        "Otra terminal ya compartió este borrador.",
      );
      return res.json({ id: existing.id });
    }
    assert(!get("sale", body.id), "Esta venta ya está registrada.");
    const terminal = all("shift").find(
      (shift) => shift.terminalId === req.panTerminal && !shift.closedAt,
    );
    const record = {
      id: body.id,
      source: req.panTerminal,
      epoch: epoch(),
      terminalName:
        terminal?.terminalName || `Terminal ${req.panTerminal.slice(0, 8)}`,
      userName: req.user?.name || "Usuario local",
      parkedAt: new Date().toISOString(),
      draft: {
        cart: body.cart,
        customer: text(body.customer, 80),
        payment: text(body.payment, 80) || "Efectivo",
        mode: body.mode === "fiscal" ? "fiscal" : "internal",
        discount:
          Number.isInteger(body.discount) &&
          body.discount >= 0 &&
          body.discount <= 99
            ? body.discount
            : 0,
        received: text(body.received, 32),
        submission: null,
      },
    };
    put(kind, record);
    res.json({ id: record.id });
  });

  app.post("/api/shared-drafts/:id/claim", (req, res) => {
    const draft = transaction(() => {
      const record = get(kind, req.params.id);
      assert(
        active(record) &&
          (!record.delivered || record.claimedBy === req.panTerminal) &&
          !get("sale", record.id),
        "La venta ya fue retomada.",
      );
      assert(
        !record.claimedBy || record.claimedBy === req.panTerminal,
        "Otra terminal está retomando esta venta.",
      );
      const next = { ...record, claimedBy: req.panTerminal };
      put(kind, next);
      return publicDraft(next);
    });
    res.json(draft);
  });

  app.post("/api/shared-drafts/:id/delivered", (req, res) => {
    const record = get(kind, req.params.id);
    assert(
      active(record) && record.claimedBy === req.panTerminal,
      "Otra terminal retomó esta venta.",
    );
    if (!record.delivered) put(kind, { ...record, delivered: true });
    res.json({ ok: true });
  });

  const permits = (id, terminal) => {
    const record = get(kind, id);
    return (
      !active(record) || (record.delivered && record.claimedBy === terminal)
    );
  };
  return { list, permits };
}
