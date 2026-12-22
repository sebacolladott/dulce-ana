export const can = (data, permission) =>
  !data?.auth?.enabled ||
  data.auth.permissions.includes("*") ||
  data.auth.permissions.includes(permission);
export const canPage = (data, page) =>
  page === "settings" ||
  can(data, "admin") ||
  (data?.auth?.user?.role === "waiter"
    ? page === "cafe"
    : [
        "overview",
        "pos",
        "invoices",
        "cash",
        "customers",
        "cafe",
        "accounts",
      ].includes(page));
export const roleNames = {
  admin: "Administrador",
  cashier: "Cajero",
  waiter: "Mozo",
};
