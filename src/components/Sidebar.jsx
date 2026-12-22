import PanMark from "@/components/PanMark";
import { Store } from "lucide-react";
import { nav } from "@/lib/display";
import { useApp } from "@/app/AppContext";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";

const navigationGroups = [
  { label: "Operación", pages: ["overview", "pos", "cafe", "cash"] },
  {
    label: "Gestión",
    pages: ["invoices", "products", "customers", "operations", "accounts"],
  },
];

export default function AppSidebar() {
  const { go, data, page, canOpenPage, homePage } = useApp();
  const { setOpenMobile } = useSidebar();
  function navigate(id) {
    go(id);
    setOpenMobile(false);
  }

  const pointOfSale = String(data.config.pos).padStart(5, "0");

  function menuItem([id, label, Icon]) {
    const index = nav.findIndex(([item]) => item === id) + 1;
    const shortcut = index <= 8 ? `Alt+${index}` : undefined;
    return (
      <SidebarMenuItem key={id}>
        <SidebarMenuButton
          type="button"
          isActive={page === id}
          aria-current={page === id ? "page" : undefined}
          aria-label={label}
          aria-keyshortcuts={shortcut}
          tooltip={shortcut ? `${label} · ${shortcut}` : label}
          onClick={() => navigate(id)}
        >
          <Icon aria-hidden="true" />
          <span className="group-data-[collapsible=icon]:hidden">{label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    );
  }

  return (
    <Sidebar collapsible="icon" className="border-sidebar-border">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              type="button"
              aria-label="Inicio de Dulce Ana"
              tooltip="Inicio de Dulce Ana"
              onClick={() => navigate(homePage)}
            >
              <PanMark className="size-8 group-data-[collapsible=icon]:size-7" />
              <span className="font-heading text-xl font-extrabold group-data-[collapsible=icon]:hidden">
                Dulce Ana
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <nav
        aria-label="Navegación principal"
        className="flex min-h-0 flex-1 flex-col"
      >
        <SidebarContent>
          {navigationGroups.map(({ label, pages }) => {
            const items = pages
              .filter(canOpenPage)
              .map((id) => nav.find(([pageId]) => pageId === id));
            if (!items.length) return null;
            return (
              <SidebarGroup key={label}>
                <SidebarGroupLabel>{label}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu className="gap-1">
                    {items.map(menuItem)}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            );
          })}
        </SidebarContent>

        <SidebarFooter className="border-t border-sidebar-border">
          {canOpenPage("settings") && (
            <SidebarMenu>
              {menuItem(nav.find(([id]) => id === "settings"))}
            </SidebarMenu>
          )}
          <div
            className="flex items-center gap-2 rounded-md border border-sidebar-border p-2 group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-1 group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:p-0"
            title={`${data.config.name} · Punto de venta ${pointOfSale}`}
          >
            <Store
              size={17}
              className="shrink-0 text-primary"
              aria-hidden="true"
            />
            <div className="min-w-0 group-data-[collapsible=icon]:text-center">
              <strong className="block truncate text-xs group-data-[collapsible=icon]:hidden">
                {data.config.name}
              </strong>
              <p className="text-xs text-muted-foreground group-data-[collapsible=icon]:text-[8px]">
                <span className="group-data-[collapsible=icon]:sr-only">
                  Punto de venta{" "}
                </span>
                {pointOfSale}
              </p>
            </div>
          </div>
        </SidebarFooter>
      </nav>

      <SidebarRail />
    </Sidebar>
  );
}
