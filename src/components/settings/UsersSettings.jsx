import { IconLabel } from "@/components/IconLabel";
import { History, Users } from "lucide-react";
import FilteredList from "@/components/FilteredList";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Field } from "@/components/shared";
import { useApp } from "@/app/AppContext";
import { request, setSession } from "@/lib/api";
import { roleNames } from "@/lib/permissions";
import { date } from "@/lib/display";
const empty = {
  name: "",
  username: "",
  role: "cashier",
  active: true,
  pin: "",
};
export default function UsersSettings() {
  const { data, run, busy, notify } = useApp();
  const [list, setList] = useState(null),
    [form, setForm] = useState(empty),
    [error, setError] = useState("");
  const initial = !data.auth?.enabled;
  async function load() {
    setList(await request("/users"));
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
  }, []);
  return (
    <div className="space-y-4">
      <section className="space-y-4 pan-panel pan-panel-body">
        <h3 className="pan-section-title">Acceso y roles</h3>
        {initial && (
          <p className="rounded-lg bg-warning text-warning-foreground p-3 text-sm">
            Creá el primer administrador para activar el acceso con PIN.
            Después, todas las computadoras deberán iniciar sesión. Hacelo desde
            la PC servidor.
          </p>
        )}
        <div className="grid gap-3 text-sm sm:grid-cols-3">
          <p>
            <strong>Administrador</strong>
            <br />
            Acceso completo: usuarios, configuración, catálogo, descuentos,
            devoluciones y respaldos.
          </p>
          <p>
            <strong>Cajero</strong>
            <br />
            Ventas, cobros, caja, clientes, pedidos y reservas. Sin descuentos
            ni devoluciones.
          </p>
          <p>
            <strong>Mozo</strong>
            <br />
            Pedidos, preparación y reservas. Sin cobros, caja, historial de
            ventas ni cancelación de pedidos.
          </p>
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <form
          className="grid items-end gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              if (initial) {
                const result = await request("/auth/setup", form);
                setSession(result.token);
                window.location.reload();
                return;
              }
              await request("/users", form);
              await load();
              setForm(empty);
              notify(
                "Usuario guardado. Sus sesiones anteriores quedaron cerradas.",
              );
            });
          }}
        >
          <Field label="Nombre">
            <Input
              maxLength={80}
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field
            label="Usuario"
            description="Entre 3 y 40 caracteres: letras, números, punto, guion o guion bajo."
          >
            <Input
              autoComplete="off"
              pattern="[a-zA-Z0-9._-]{3,40}"
              minLength={3}
              maxLength={40}
              required
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
          </Field>
          <Field
            label={
              form.id
                ? "Nuevo PIN (vacío para conservar)"
                : "PIN de 6 a 12 dígitos"
            }
          >
            <PasswordInput
              inputMode="numeric"
              autoComplete="new-password"
              pattern="[0-9]{6,12}"
              minLength={6}
              maxLength={12}
              required={!form.id}
              value={form.pin}
              onChange={(e) => setForm({ ...form, pin: e.target.value })}
            />
          </Field>
          {!initial && (
            <Field label="Rol">
              <NativeSelect
                value={form.role}
                onChange={(e) => setForm({ ...form, role: e.target.value })}
              >
                {Object.entries(roleNames).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          )}
          {!initial && (
            <Label className="flex gap-2 text-sm">
              <Switch
                checked={form.active}
                onCheckedChange={(checked) =>
                  setForm({ ...form, active: checked })
                }
              />
              Usuario activo
            </Label>
          )}
          <div className="settings-actions">
            <Button disabled={busy}>
              {initial
                ? "Crear administrador y activar acceso"
                : form.id
                  ? "Guardar cambios"
                  : "Crear usuario"}
            </Button>
            {form.id && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setForm(empty)}
              >
                Cancelar edición
              </Button>
            )}
          </div>
        </form>
      </section>
      {!initial && (
        <section className="space-y-3 pan-panel pan-panel-body">
          <h3 className="pan-section-title">
            <IconLabel icon={Users}>Usuarios del negocio</IconLabel>
          </h3>
          <FilteredList
            items={list?.users ?? []}
            search="Buscar usuario"
            fields={(u) => [u.name, u.username]}
            facets={[
              {
                label: "Todos los roles",
                get: (u) => u.role,
                options: Object.entries(roleNames),
              },
              {
                label: "Todos los estados",
                get: (u) => u.active,
                options: [
                  ["true", "Activos"],
                  ["false", "Desactivados"],
                ],
              },
            ]}
          >
            {(results) => (
              <div>
                {results.map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between gap-3 rounded-lg border p-3"
                  >
                    <div>
                      <strong>{u.name}</strong>
                      <p className="text-xs text-muted-foreground">
                        {u.username} · {roleNames[u.role]} ·{" "}
                        {u.active ? "Activo" : "Desactivado"}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => setForm({ ...u, pin: "" })}
                    >
                      Editar
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </FilteredList>
          <p className="text-xs text-muted-foreground">
            Siempre debe quedar un administrador activo. Cambiar un PIN, rol o
            estado cierra las sesiones de ese usuario. Los PIN se guardan como
            hashes; no se pueden consultar.
          </p>
        </section>
      )}
      <section className="space-y-3 pan-panel pan-panel-body">
        <div className="flex items-center justify-between">
          <h3 className="pan-section-title">
            <IconLabel icon={History}>Actividad reciente</IconLabel>
          </h3>
          <Button size="sm" variant="outline" onClick={() => run(load)}>
            Actualizar
          </Button>
        </div>
        <FilteredList
          items={list?.audit ?? []}
          search="Buscar actividad"
          fields={(e) => [e.actor?.name || "Sistema", e.action, e.target]}
          dateField={(e) => e.at}
        >
          {(results) => (
            <div className="max-h-80 space-y-2 overflow-auto">
              {results.map((e) => (
                <article key={e.id} className="border-b py-2 text-xs">
                  <strong>{e.actor?.name || "Sistema"}</strong> · {date(e.at)}
                  <p className="break-all">
                    {e.action} {e.target}
                  </p>
                </article>
              ))}
              {!list?.audit.length && (
                <p className="text-sm text-muted-foreground">
                  Los cambios se registran al activar usuarios.
                </p>
              )}
            </div>
          )}
        </FilteredList>
      </section>
    </div>
  );
}
