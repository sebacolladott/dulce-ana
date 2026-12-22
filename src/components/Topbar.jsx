import { request, setSession } from "@/lib/api";
import Notifications from "@/components/Notifications";
import { roleNames } from "@/lib/permissions";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { CircleHelp, ChevronRight } from "lucide-react";
import { nav } from "@/lib/display";
import { useApp } from "@/app/AppContext";
export default function Topbar({ updates }) {
  const { data, page, shift, setModal, run } = useApp();
  const user = data.auth?.user;
  const initials = user?.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toLocaleUpperCase("es");
  return (
    <header className="flex h-13 items-center justify-between border-b border-border bg-background px-4 md:px-6">
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <SidebarTrigger />
        Mi negocio <ChevronRight size={14} />
        <strong className="font-semibold">
          {nav.find((n) => n[0] === page)?.[1]}
        </strong>
      </div>
      <div className="flex items-center gap-4">
        <Badge status={shift ? "authorized" : "pending"}>
          {shift ? "Caja abierta" : "Caja cerrada"}
        </Badge>
        <span className="hidden h-5 border-r border-border sm:block" />
        <Button
          className="size-8 shrink-0 p-1 text-muted-foreground"
          title="Ayuda"
          onClick={() =>
            setModal({
              kind: "help",
            })
          }
          variant="ghost"
        >
          <CircleHelp size={19} />
        </Button>
        <Notifications updates={updates} />
        {user && (
          <div className="flex items-center gap-2 text-xs">
            <Avatar size="sm" aria-hidden="true">
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
            <span>
              {user.name} · {roleNames[user.role]}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                run(async () => {
                  await request("/auth/logout", {});
                  setSession("");
                  window.location.reload();
                })
              }
            >
              Cerrar sesión
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
