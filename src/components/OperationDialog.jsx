import RecoverSaleDialog from "@/components/dialogs/RecoverSaleDialog";
import MercadoPagoDialog from "@/components/dialogs/MercadoPagoDialog";
import OpenCashDialog from "@/components/dialogs/OpenCashDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
} from "@/components/ui/dialog";
import { X } from "lucide-react";
import { useApp } from "@/app/AppContext";
import ProductQuantityDialog from "@/components/dialogs/ProductQuantityDialog";
import ProductDialog from "@/components/dialogs/ProductDialog";
import CustomerDialog from "@/components/dialogs/CustomerDialog";
import CheckoutDialog from "@/components/dialogs/CheckoutDialog";
import CancelSaleDialog from "@/components/dialogs/CancelSaleDialog";
import AdjustSaleDialog from "@/components/dialogs/AdjustSaleDialog";
import FiscalNoteDialog from "@/components/dialogs/FiscalNoteDialog";
import CloseCashDialog from "@/components/dialogs/CloseCashDialog";
import ReceiptDialog from "@/components/dialogs/ReceiptDialog";
import HelpDialog from "@/components/dialogs/HelpDialog";
export default function OperationDialog() {
  const { busy, setModal, modal } = useApp();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) setModal(null);
      }}
    >
      <DialogContent
        data-pos-dialog={
          ["checkout", "product-quantity", "cancel-sale", "open-cash"].includes(
            modal.kind,
          ) || undefined
        }
        data-operation-dialog
        showCloseButton={false}
        finalFocus={() =>
          document.querySelector(
            "[data-register-entry], [data-pos-scan], [data-pos-search], [data-cafe-search]",
          ) || true
        }
        className={
          modal.kind === "receipt"
            ? "flex flex-col overflow-hidden sm:max-w-xl"
            : modal.kind === "product"
              ? "flex flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl sm:p-0"
              : "gap-4 sm:max-w-lg"
        }
        initialFocus={() => {
          const dialog = document.querySelector("[data-operation-dialog]");
          const target =
            dialog?.querySelector(
              "input:not(:disabled),textarea:not(:disabled)",
            ) ||
            dialog?.querySelector("[data-primary-action]:not(:disabled)") ||
            dialog?.querySelector("button:not(:disabled)");
          if (target instanceof HTMLInputElement) target.select();
          return target || true;
        }}
      >
        {modal.kind !== "product" && (
          <DialogDescription className="sr-only">
            Escape vuelve a la pantalla anterior.
          </DialogDescription>
        )}
        <Button
          className="absolute top-3 right-3 z-10 size-9 text-muted-foreground sm:top-4 sm:right-4"
          disabled={busy}
          aria-label="Cerrar"
          onClick={() => setModal(null)}
          variant="ghost"
        >
          <X size={20} />
        </Button>
        {modal.kind === "product-quantity" && <ProductQuantityDialog />}
        {modal.kind === "product" && <ProductDialog />}
        {modal.kind === "customer" && <CustomerDialog />}
        {modal.kind === "recover-sale" && <RecoverSaleDialog />}
        {modal.kind === "mercado-pago" && (
          <MercadoPagoDialog key={modal.order.id} />
        )}
        {modal.kind === "checkout" && <CheckoutDialog />}
        {modal.kind === "cancel-sale" && <CancelSaleDialog />}
        {modal.kind === "adjust-sale" && <AdjustSaleDialog />}
        {modal.kind === "fiscal-note" && <FiscalNoteDialog />}
        {modal.kind === "open-cash" && <OpenCashDialog />}
        {modal.kind === "close" && <CloseCashDialog />}
        {modal.kind === "receipt" && <ReceiptDialog />}
        {modal.kind === "help" && <HelpDialog />}
      </DialogContent>
    </Dialog>
  );
}
