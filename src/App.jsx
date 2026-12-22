import { Navigate, Route, Routes } from "react-router";
import LicenseGate from "@/components/LicenseGate";
import AuthBoundary from "@/components/AuthBoundary";
import { lazy, Suspense } from "react";

import { Button } from "@/components/ui/button";
import { Toaster } from "sonner";
import { AppProvider, useApp } from "@/app/AppContext";
import LoadingView from "@/views/LoadingView";
import OverviewView from "@/views/OverviewView";
import PosView from "@/views/PosView";
import ProductsView from "@/views/ProductsView";
import CustomersView from "@/views/CustomersView";
import InvoicesView from "@/views/InvoicesView";
import OperationsView from "@/views/OperationsView";
import AccountsView from "@/views/AccountsView";
import CashView from "@/views/CashView";
import { useDesktopUpdates } from "@/components/settings/DesktopUpdates";
import SettingsView from "@/views/SettingsView";
import AppSidebar from "@/components/Sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import Topbar from "@/components/Topbar";
import PageHeading from "@/components/PageHeading";
import OperationDialog from "@/components/OperationDialog";
const CafeView = lazy(() => import("@/views/CafeView"));
const views = {
  overview: OverviewView,
  pos: PosView,
  products: ProductsView,
  customers: CustomersView,
  invoices: InvoicesView,
  operations: OperationsView,
  accounts: AccountsView,
  cash: CashView,
  settings: SettingsView,
  cafe: CafeView,
};

function AppLayout() {
  const { data, page, canOpenPage, error, refresh, modal, printNode } =
    useApp();
  const updates = useDesktopUpdates();
  if (!data) return <LoadingView />;
  return (
    <TooltipProvider delay={250}>
      <SidebarProvider className="min-h-dvh bg-muted/40 text-foreground print:hidden">
        <AppSidebar />
        <SidebarInset className="min-w-0 bg-transparent">
          <Topbar updates={updates} />
          <div className="w-full min-w-0 p-4 md:p-5">
            <PageHeading />
            {error && (
              <div className="my-3 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs leading-relaxed text-destructive">
                No se pudieron actualizar los datos: {error}
                <Button onClick={refresh} variant="outline">
                  Reintentar
                </Button>
              </div>
            )}
            <Suspense fallback={<p>Cargando sección…</p>}>
              <Routes>
                {Object.entries(views)
                  .filter(([id]) => canOpenPage(id))
                  .map(([id, View]) => (
                    <Route
                      key={id}
                      path={`/${id}`}
                      element={<View updates={updates} />}
                    />
                  ))}
                <Route
                  path="*"
                  element={<Navigate to={`/${page}`} replace />}
                />
              </Routes>
            </Suspense>
            {modal && <OperationDialog />}
            {printNode}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  );
}
export default function App() {
  return (
    <>
      <AuthBoundary>
        <LicenseGate>
          <AppProvider>
            <AppLayout />
          </AppProvider>
        </LicenseGate>
      </AuthBoundary>
      <Toaster
        position="top-right"
        richColors
        closeButton
        toastOptions={{ closeButtonAriaLabel: "Cerrar aviso" }}
        duration={5000}
        containerAriaLabel="Avisos"
        className="pan-toaster print:hidden"
      />
    </>
  );
}
