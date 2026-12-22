import { assert, text } from "./domain.js";
import {
  customTicketBlockIds,
  ticketBlocks,
  ticketFonts,
} from "./ticket-layout.js";

export const defaultTicket = {
  id: "main",
  width: 80,
  fontSize: 12,
  title: "",
  header: "",
  footer: "¡Gracias por tu compra!",
  contact: "",
  logo: "",
  showCustomer: true,
  showSku: false,
};

function validateLayout(layout) {
  assert(
    layout && Object.hasOwn(ticketFonts, layout.font),
    "Tipografía inválida.",
  );
  assert(
    Number.isInteger(layout.padding) &&
      layout.padding >= 2 &&
      layout.padding <= 8,
    "Margen inválido.",
  );
  assert(
    Number.isInteger(layout.spacing) &&
      layout.spacing >= 0 &&
      layout.spacing <= 16,
    "Espaciado inválido.",
  );
  const { blocks } = layout;
  assert(
    Array.isArray(blocks) &&
      blocks.length <=
        Object.keys(ticketBlocks).length + customTicketBlockIds.length,
    "Faltan bloques del ticket.",
  );
  const seen = new Set();
  const validBlocks = blocks.map((block) => {
    const custom = customTicketBlockIds.includes(block?.id);
    assert(
      block &&
        (custom || Object.hasOwn(ticketBlocks, block.id)) &&
        !seen.has(block.id),
      "Bloque de ticket inválido o repetido.",
    );
    assert(
      ["left", "center", "right"].includes(block.align) &&
        ["small", "normal", "large"].includes(block.scale),
      "Estilo de bloque inválido.",
    );
    seen.add(block.id);
    return {
      id: block.id,
      visible: block.visible === true,
      label: text(block.label, 80),
      align: block.align,
      scale: block.scale,
      bold: block.bold === true,
      separator: block.separator === true,
      ...(custom && { body: text(block.body, 300) }),
    };
  });
  assert(
    Object.keys(ticketBlocks).every((id) => seen.has(id)),
    "Faltan bloques del ticket.",
  );
  return {
    font: layout.font,
    padding: layout.padding,
    spacing: layout.spacing,
    blocks: validBlocks,
  };
}

export function validateTicket(b, profile = b.id) {
  assert([58, 80].includes(b.width), "Elegí papel de 58 u 80 mm.");
  assert(
    [10, 11, 12, 13, 14].includes(b.fontSize),
    "Tamaño de letra inválido.",
  );
  assert(
    !b.logo ||
      (typeof b.logo === "string" &&
        b.logo.length <= 220000 &&
        /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(b.logo)),
    "El logo debe ser PNG o JPG y pesar menos de 160 KB.",
  );
  const layout =
    profile !== "fiscal" && b.layout !== undefined
      ? validateLayout(b.layout)
      : undefined;
  return {
    ...defaultTicket,
    width: b.width,
    fontSize: b.fontSize,
    title: text(b.title, 80),
    header: text(b.header, 300),
    footer: text(b.footer, 300),
    contact: text(b.contact, 150),
    logo: b.logo || "",
    showCustomer: !!b.showCustomer,
    showSku: !!b.showSku,
    ...(layout && { layout }),
  };
}
