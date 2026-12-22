import { useState, useRef } from "react";
import { Pointer, ShoppingBasket, ArrowUp } from "lucide-react";
import { currency } from "@/lib/display";
import { Calculator, PackageSearch } from "lucide-react";
import PosShortcuts from "@/components/pos/PosShortcuts";
import ProductPicker from "@/components/pos/ProductPicker";
import SaleDrafts from "@/components/pos/SaleDrafts";
import SaleCart from "@/components/pos/SaleCart";
import { Button } from "@/components/ui/button";
import RegisterKeypad from "@/components/pos/RegisterKeypad";
import { useApp } from "@/app/AppContext";
export default function PosView() {
  const { data } = useApp();
  return <Terminal key={data.terminalId} />;
}
function Terminal() {
  const {
    posView,
    setPosView,
    data,
    total,
    scanCode,
    setCart,
    cart,
    newKey,
    setModal,
    openCheckout,
    lastTicket,
    shift,
    busy,
    notify,
  } = useApp();
  const terminal = data.terminalId ?? "legacy";
  const pinKey = "pan.shortcuts." + terminal;
  const touchKey = "pan.touch." + terminal;
  const [touch, setTouch] = useState(() => {
    try {
      return (
        (localStorage.getItem(touchKey) ??
          String(window.matchMedia("(pointer: coarse)").matches)) === "true"
      );
    } catch {
      return false;
    }
  });
  const [pins, setPins] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(pinKey));
      return Array.isArray(saved)
        ? saved.filter((v) => typeof v === "string")
        : [];
    } catch {
      return [];
    }
  });
  const valid = new Set([
    ...data.products.map((p) => "product:" + p.id),
    ...(data.config.promotions ?? [])
      .filter((p) => p.enabled !== false)
      .map((p) => "promo:" + p.id),
  ]);
  const active = pins.filter((k) => valid.has(k));
  function save(next) {
    if (next.length > 24)
      return notify(
        "Podés fijar hasta 24 accesos. Quitá uno para continuar.",
        true,
      );
    try {
      localStorage.setItem(pinKey, JSON.stringify(next));
      setPins(next);
    } catch {
      notify("No se pudieron guardar los accesos.", true);
    }
  }
  const tools = useRef(null);
  const basket = useRef(null);
  return (
    <div className="pan-pos" data-touch={touch}>
      <div className="pan-pos-grid">
        <SaleDrafts />
        {data.mercadoPago?.pending && (
          <div className="pan-panel pan-panel-body flex flex-wrap items-center justify-between gap-3 col-span-full">
            <p className="text-sm">
              Hay un cobro Mercado Pago pendiente en esta terminal.
            </p>
            <Button onClick={() => openCheckout()}>Retomar cobro</Button>
          </div>
        )}
        <section className="min-w-0" ref={tools}>
          <div className="pan-pos-modes">
            <Button
              onClick={() => setPosView("register")}
              aria-pressed={posView === "register"}
              variant={posView === "register" ? "default" : "outline"}
            >
              <Calculator aria-hidden="true" /> Teclado
            </Button>
            <Button
              onClick={() => setPosView("catalog")}
              aria-pressed={posView === "catalog"}
              variant={posView === "catalog" ? "default" : "outline"}
            >
              <PackageSearch aria-hidden="true" /> Catálogo
            </Button>
            <Button
              aria-pressed={touch}
              variant={touch ? "default" : "outline"}
              onClick={() => {
                setTouch(!touch);
                try {
                  localStorage.setItem(touchKey, String(!touch));
                } catch {
                  notify("El modo táctil se aplicó solo a esta sesión.", true);
                }
              }}
            >
              <Pointer />
              Táctil
            </Button>
          </div>
          <PosShortcuts pins={active} save={save} />
          {posView === "register" ? (
            <RegisterKeypad
              touch={touch}
              total={total}
              onCode={scanCode}
              onManual={(l) => {
                setCart([...cart, l]);
                newKey();
              }}
              onUndo={() => {
                setCart(cart.slice(0, -1));
                newKey();
              }}
              onCancel={() =>
                setModal({
                  kind: "cancel-sale",
                })
              }
              onSubtotal={() => openCheckout()}
              onCash={() => openCheckout(true)}
              onOpenCash={
                !shift && !busy
                  ? () => setModal({ kind: "open-cash" })
                  : undefined
              }
              onReprint={lastTicket}
              hasLines={!!cart.length}
              canCheckout={!!cart.length && !!shift && !busy}
              notify={notify}
            />
          ) : (
            <ProductPicker pins={active} save={save} />
          )}
        </section>
        <SaleCart basket={basket} />
      </div>
      <nav className="pan-pos-jump" aria-label="Navegación de venta">
        <Button
          variant="outline"
          onClick={() => tools.current.scrollIntoView({ block: "start" })}
        >
          <ArrowUp />
          {posView === "catalog" ? "Catálogo" : "Teclado"}
        </Button>
        <Button
          onClick={() => basket.current.scrollIntoView({ block: "start" })}
        >
          <ShoppingBasket />
          Venta ({cart.length}) · {currency(total)}
        </Button>
      </nav>
    </div>
  );
}
