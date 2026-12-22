export const ticketBlocks = {
  logo: "Logo",
  business: "Nombre del negocio",
  issuer: "Domicilio y CUIT",
  contact: "Datos de contacto",
  header: "Mensaje de cabecera",
  cafe: "Referencia de cafetería",
  document: "Título del ticket",
  reference: "Número y fecha",
  customer: "Cliente",
  items: "Productos",
  discount: "Descuento",
  total: "Total",
  payment: "Medios de pago",
  change: "Recibido y vuelto",
  footer: "Mensaje al pie",
};

export const customTicketBlockIds = Array.from(
  { length: 6 },
  (_, i) => `text-${i + 1}`,
);

export const ticketFonts = {
  mono: { name: "Monoespaciada", family: '"Courier New", monospace' },
  sans: { name: "Sans serif", family: "Arial, sans-serif" },
  serif: { name: "Serif", family: "Georgia, serif" },
};

export function defaultTicketLayout(ticket) {
  return {
    font: "mono",
    padding: 4,
    spacing: 6,
    blocks: Object.keys(ticketBlocks).map((id) => ({
      id,
      visible: id !== "customer" || ticket.showCustomer,
      label: "",
      align: ["items", "change"].includes(id) ? "left" : "center",
      bold: true,
      separator: ["document", "items", "total"].includes(id),
      scale: ["business", "total"].includes(id) ? "large" : "normal",
    })),
  };
}
