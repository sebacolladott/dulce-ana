import {
  CalendarDays,
  LayoutDashboard,
  ShoppingBasket,
  Package,
  Users,
  ReceiptText,
  Wallet,
  Settings,
  ShieldCheck,
  Printer,
  Store,
  Server,
  Network,
  QrCode,
  Coffee,
  DatabaseBackup,
  Sun,
  Download,
  Scale,
  Boxes,
  BookOpen,
  SlidersHorizontal,
  Factory,
  History,
  ScanBarcode,
  Truck,
} from "lucide-react";
import { documentNames } from "@/fiscal";
const currency = (c) =>
  new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
  }).format((c || 0) / 100);
const date = (s) =>
  new Date(s).toLocaleString("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  });
const day = (d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(d);
const nav = [
  ["overview", "Resumen", LayoutDashboard],
  ["pos", "Punto de venta", ShoppingBasket],
  ["invoices", "Comprobantes", ReceiptText],
  ["products", "Productos", Package],
  ["customers", "Clientes", Users],
  ["cash", "Caja", Wallet],
  ["settings", "Configuración", Settings],
  ["cafe", "Cafetería", Coffee],
  ["operations", "Operaciones del negocio", Boxes],
  ["accounts", "Cuentas corrientes", BookOpen],
];
export const operationTabs = [
  ["preorders", "Pedidos y señas", CalendarDays],
  ["purchase", "Compras y proveedores", Truck],
  ["stock", "Inventario y mermas", History],
  ["production", "Recetas y producción", Factory],
  ["cost", "Costos y márgenes", ReceiptText],
  ["labels", "Etiquetas y balanza", ScanBarcode],
];
const settingsTabs = [
  ["features", "Funciones", SlidersHorizontal],
  ["negocio", "Datos del negocio", Store],
  ["appearance", "Apariencia", Sun],
  ["connection", "Conexión y facturación", ShieldCheck],
  ["printing", "Impresión", Printer],
  ["tickets", "Diseñá tus tickets", ReceiptText],
  ["server", "Servidor", Server],
  ["network", "Red local", Network],
  ["mercado-pago", "Mercado Pago", QrCode],
  ["backups", "Respaldos y restauración", DatabaseBackup],
  ["continuity", "Continuidad y recuperación", ShieldCheck],
  ["users", "Usuarios y permisos", Users],
  ["updates", "Actualizaciones", Download],
  ["legal", "Acerca de Dulce Ana y legal", Scale],
];
const labels = {
  internal: "Venta interna",
  authorized: "Autorizado",
  pending: "Pendiente",
  rejected: "Rechazado",
  refunded: "Devolución",
  cancelled: "Anulada",
};
const types = documentNames;
const conditions = {
  1: "Responsable inscripto",
  4: "IVA exento",
  5: "Consumidor final",
  6: "Monotributista",
  13: "Monotributista social",
};
export { currency, date, day, nav, settingsTabs, labels, types, conditions };


