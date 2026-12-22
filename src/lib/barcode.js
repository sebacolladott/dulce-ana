const left = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];
const parity = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

function checkDigit(digits) {
  const sum = [...digits].reduce(
    (total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1),
    0,
  );
  return (10 - (sum % 10)) % 10;
}

export function generateBarcode(products) {
  const used = new Set(products.flatMap(({ sku, barcode }) => [sku, barcode]));
  let code;
  do {
    const digits =
      "20" +
      [...crypto.getRandomValues(new Uint8Array(10))]
        .map((value) => value % 10)
        .join("");
    code = digits + checkDigit(digits);
  } while (used.has(code));
  return code;
}

const invert = (pattern) =>
  pattern.replace(/[01]/g, (bit) => (bit === "1" ? "0" : "1"));

export function barcodePattern(code) {
  if (
    !/^\d{13}$/.test(code) ||
    checkDigit(code.slice(0, 12)) !== Number(code[12])
  )
    return null;
  const digits = [...code].map(Number);
  const first = digits
    .slice(1, 7)
    .map((digit, index) => {
      const pattern = left[digit];
      return parity[digits[0]][index] === "L"
        ? pattern
        : [...invert(pattern)].reverse().join("");
    })
    .join("");
  const second = digits
    .slice(7)
    .map((digit) => invert(left[digit]))
    .join("");
  return "101" + first + "01010" + second + "101";
}

export function barcodeLabel(code) {
  const pattern = barcodePattern(code);
  if (!pattern) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 345;
  canvas.height = 118;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "black";
  [...pattern].forEach((bit, index) => {
    if (bit === "1") ctx.fillRect(33 + 3 * index, 8, 3, 75);
  });
  ctx.font = "18px monospace";
  ctx.textAlign = "center";
  ctx.fillText(code, canvas.width / 2, 105);
  return canvas.toDataURL("image/png");
}

export async function printBarcodeLabel(source, onOpen, copies = 1) {
  if (!Number.isInteger(copies) || copies < 1 || copies > 100)
    throw new Error("Elegí entre 1 y 100 etiquetas.");
  if (
    document.body.classList.contains("pan-printing-barcode") ||
    document.getElementById("ticket-print-root")
  ) {
    throw new Error("Hay otra impresión en curso.");
  }
  const sheet = document.createElement("div");
  sheet.className = "barcode-print-sheet";
  if (copies > 1) sheet.classList.add("barcode-print-sheet--batch");
  const images = Array.from({ length: copies }, () => {
    const image = new Image();
    image.src = source;
    sheet.append(image);
    return image;
  });

  const cleanup = () => {
    sheet.remove();
    document.body.classList.remove("pan-printing-barcode");
  };
  document.body.classList.add("pan-printing-barcode");
  document.body.append(sheet);

  try {
    await Promise.all(images.map((image) => image.decode()));
    window.addEventListener("afterprint", cleanup, { once: true });
    onOpen();
    window.print();
  } catch {
    window.removeEventListener("afterprint", cleanup);
    cleanup();
    throw new Error("No se pudo abrir la impresión de la etiqueta.");
  }
}
