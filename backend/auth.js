import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { assert, text } from "./domain.js";
export const actorContext = new AsyncLocalStorage();
export const roles = {
  admin: { label: "Administrador", permissions: ["*"] },
  cashier: {
    label: "Cajero",
    permissions: [
      "pos",
      "cash",
      "customers",
      "orders",
      "kitchen",
      "reservations",
      "receipts",
      "print",
      "cancelOrders",
    ],
  },
  waiter: { label: "Mozo", permissions: ["orders", "kitchen", "reservations", "print"] },
};
const publicUser = (u) =>
  u
    ? {
        id: u.id,
        name: u.name,
        username: u.username,
        role: u.role,
        active: u.active,
      }
    : null;
const hash = (v) => createHash("sha256").update(v).digest("hex");
function pinFields(pin) {
  assert(
    typeof pin === "string" && /^\d{6,12}$/.test(pin),
    "El PIN debe tener entre 6 y 12 dígitos.",
  );
  const salt = randomBytes(16).toString("hex");
  return { salt, pinHash: scryptSync(pin, salt, 32).toString("hex") };
}
export function createAuth({ get, all, put, isClient }) {
  const sessions = new Map(),
    attempts = new Map();
  const enabled = () => all("user").length > 0;
  function user(req) {
    const token = String(req.headers.authorization || "").replace(
      /^Bearer /,
      "",
    );
    const s = sessions.get(hash(token));
    if (!s) return null;
    const u = get("user", s.userId);
    if (s.expires < Date.now() || !u?.active || u.revision !== s.revision) {
      sessions.delete(hash(token));
      return null;
    }
    return u;
  }
  function session(u) {
    const token = randomBytes(32).toString("hex");
    sessions.set(hash(token), {
      userId: u.id,
      revision: u.revision,
      expires: Date.now() + 8 * 3600000,
    });
    for (const [key, s] of sessions)
      if (s.expires < Date.now()) sessions.delete(key);
    return { token, user: publicUser(u) };
  }
  const can = (req, p) =>
    !enabled() ||
    req.user?.role === "admin" ||
    roles[req.user?.role]?.permissions.includes(p);
  function audit(req, action, target) {
    put("audit", {
      id: randomUUID(),
      at: new Date().toISOString(),
      actor: publicUser(req.user),
      action,
      target: text(target, 150),
      remote: !!req.panRemote,
    });
  }
  function middleware(req, res, next) {
    if (!req.path.toLowerCase().startsWith("/api")) return next();
    if (
      isClient() &&
      !["/api/client", "/api/backups"].some((p) =>
        req.path.toLowerCase().startsWith(p),
      )
    )
      return next();
    // Desktop connection is a local machine preference, not access to server business data.
    if (isClient()) return next();
    req.user = user(req);
    const p = req.path.replace(/\/$/, "").toLowerCase();
    if (["/api/auth/status", "/api/auth/login", "/api/auth/setup"].includes(p))
      return next();
    if (enabled() && !req.user)
      return res.status(401).json({
        error: "Iniciá sesión para continuar.",
        code: "AUTH_REQUIRED",
        network: { client: !!req.panRemote },
      });
    let permission = "admin";
    if (p === "/api/state" || p === "/api/auth/logout") permission = "read";
    else if (p === "/api/sales" || p.startsWith("/api/mercado-pago/") || p === "/api/shared-drafts" || p.startsWith("/api/shared-drafts/")) permission = "pos";
    else if (/^\/api\/sales\/[^/]+\/(?:reconcile|fiscalize)$/.test(p))
      permission = "receipts";
    else if (p.startsWith("/api/shifts/")) permission = "cash";
    else if (p === "/api/customers" || p.startsWith("/api/operations/accounts/") || p === "/api/operations/account-payments") permission = "customers";
    else if (p === "/api/print" || p === "/api/printers") permission = "print";
    else if (p === "/api/cafe/orders") permission = "orders";
    else if (p.startsWith("/api/cafe/orders/"))
      permission = ["merge", "assign-diners"].includes(req.body?.action) ? "pos" : ["cancel", "cancel-line"].includes(req.body?.action)
        ? "cancelOrders"
        : ["stage", "ack-cancel"].includes(req.body?.action)
          ? "kitchen"
          : "orders";
    else if (p === "/api/cafe/reservations") permission = "reservations";
    if (permission !== "read" && !can(req, permission))
      return res
        .status(403)
        .json({ error: "Tu usuario no tiene permiso para esta operación." });
    if (
      p === "/api/sales" &&
      Number(req.body?.discount) > 0 &&
      !can(req, "admin")
    )
      return res
        .status(403)
        .json({ error: "Solo un administrador puede aplicar descuentos." });
    if (req.method === "POST" && req.user && !/^\/api\/mercado-pago\/[^/]+\/status$/.test(p)) {
      const json = res.json.bind(res);
      res.json = (value) => {
        if (res.statusCode < 400)
          audit(
            req,
            p + (req.body?.action ? ":" + text(req.body.action, 30) : ""),
            value?.id || req.body?.id || "",
          );
        return json(value);
      };
    }
    actorContext.run(req.user ? publicUser(req.user) : null, next);
  }
  function routes(app) {
    app.get("/api/auth/status", (req, res) =>
      res.json({
        enabled: enabled(),
        user: publicUser(user(req)),
        setupAllowed: !req.panRemote && !isClient(),
        roles,
      }),
    );
    app.post("/api/auth/setup", (req, res) => {
      assert(
        !enabled() && !req.panRemote && !isClient(),
        "El administrador inicial se crea únicamente en la PC servidor y una sola vez.",
      );
      const name = text(req.body.name, 80),
        username = text(req.body.username, 40).toLowerCase();
      assert(
        name && /^[a-z0-9._-]{3,40}$/.test(username),
        "Completá nombre y usuario (3 a 40 letras, números, punto o guion).",
      );
      const u = {
        id: randomUUID(),
        name,
        username,
        role: "admin",
        active: true,
        revision: 1,
        ...pinFields(req.body.pin),
      };
      put("user", u);
      req.user = u;
      audit(req, "Administrador inicial", u.id);
      res.json(session(u));
    });
    app.post("/api/auth/login", (req, res) => {
      const username = text(req.body.username, 40).toLowerCase(),
        key = req.socket.remoteAddress || "local";
      const throttle = attempts.get(key) || { count: 0, until: 0 };
      if (throttle.until > Date.now())
        return res
          .status(429)
          .json({ error: "Demasiados intentos. Esperá 5 minutos." });
      const u = all("user").find((u) => u.username === username),
        now = Date.now();
      if (u?.lockedUntil > now)
        return res
          .status(429)
          .json({ error: "Demasiados intentos. Esperá 5 minutos." });
      const pin = typeof req.body.pin === "string" ? req.body.pin : "";
      const valid =
        /^\d{6,12}$/.test(pin) &&
        u?.active &&
        timingSafeEqual(
          Buffer.from(u.pinHash, "hex"),
          scryptSync(pin, u.salt, 32),
        );
      if (!valid) {
        const count = throttle.count + 1;
        attempts.set(key, {
          count: count >= 10 ? 0 : count,
          until: count >= 10 ? now + 300000 : 0,
        });
        if (u) {
          const failures = (u.failures || 0) + 1;
          put("user", {
            ...u,
            failures: failures >= 5 ? 0 : failures,
            lockedUntil: failures >= 5 ? now + 300000 : 0,
          });
        }
        return res.status(401).json({ error: "Usuario o PIN incorrectos." });
      }
      put("user", { ...u, failures: 0, lockedUntil: 0 });
      attempts.delete(key);
      req.user = u;
      audit(req, "Inicio de sesión", u.id);
      res.json(session(u));
    });
    app.post("/api/auth/logout", (req, res) => {
      sessions.delete(
        hash(String(req.headers.authorization || "").replace(/^Bearer /, "")),
      );
      res.json({ ok: true });
    });
    app.get("/api/users", (req, res) =>
      res.json({
        users: all("user").map(publicUser),
        roles,
        audit: all("audit").slice(0, 200),
      }),
    );
    app.post("/api/users", (req, res) => {
      assert(enabled(), "Creá primero el administrador inicial.");
      const b = req.body,
        old = b.id ? get("user", b.id) : null;
      assert(!b.id || old, "Usuario inexistente.");
      const name = text(b.name, 80),
        username = text(b.username, 40).toLowerCase();
      assert(
        name && /^[a-z0-9._-]{3,40}$/.test(username),
        "Nombre o usuario inválido.",
      );
      assert(Object.hasOwn(roles, b.role), "Rol inválido.");
      assert(
        !all("user").some((u) => u.id !== old?.id && u.username === username),
        "Ese usuario ya existe.",
      );
      assert(
        !(
          old?.role === "admin" &&
          old.active &&
          (b.role !== "admin" || b.active === false)
        ) ||
          all("user").some(
            (u) => u.id !== old.id && u.role === "admin" && u.active,
          ),
        "Debe quedar al menos un administrador activo.",
      );
      const u = {
        ...old,
        id: old?.id || randomUUID(),
        name,
        username,
        role: b.role,
        active: b.active !== false,
        revision: (old?.revision || 0) + 1,
        ...(!old || b.pin ? pinFields(b.pin) : {}),
        failures: 0,
        lockedUntil: 0,
      };
      put("user", u);
      res.json(publicUser(u));
    });
  }
  function state(req, value) {
    const auth = {
      enabled: enabled(),
      user: publicUser(req.user),
      permissions: !enabled() ? ["*"] : roles[req.user.role].permissions,
    };
    if (req.user?.role === "waiter")
      return {
        ...value,
        auth,
        sales: [],
        cashSummary: null,
        products: value.products?.map(({ unitCost: _unitCost, ...product }) => product),
        shifts: [],
        customers: [],
        printing: { stations: value.printing?.stations || {}, jobs: (value.printing?.jobs || []).filter(j=>j.station), autoComandas: !!value.printing?.autoComandas },
        arca: { configured: false, environment: "homologation" },
      };
    if (req.user?.role === "cashier")
      return {
        ...value,
        auth,
        products: value.products?.map(({ unitCost: _unitCost, ...product }) => product),
        arca: {
          configured: value.arca.configured,
          environment: value.arca.environment,
        },
      };
    return { ...value, auth };
  }
  return { middleware, routes, state, enabled, can };
}

