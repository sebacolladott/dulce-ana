import { Save } from "lucide-react";
import { Field } from "@/components/shared";
import { PasswordInput } from "@/components/ui/password-input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { Download, Upload, RefreshCw, CheckCircle2 } from "lucide-react";
export default function ArcaSetup({
  data,
  request,
  refresh,
  notify,
  busy,
  run,
}) {
  const [path, setPath] = useState("existing"),
    [environment, setEnvironment] = useState(data.arca.environment),
    [certificate, setCertificate] = useState(""),
    [privateKey, setPrivateKey] = useState(""),
    [password, setPassword] = useState(""),
    [csr, setCsr] = useState(data.arca.csr || ""),
    [production, setProduction] = useState(false);
  async function readFile(e, set) {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      if (f.size > 50000)
        throw new Error("El archivo debe pesar menos de 50 KB.");
      set(await f.text());
    } catch (err) {
      notify(err.message, true);
      e.target.value = "";
    }
  }
  function download(value) {
    const url = URL.createObjectURL(
      new Blob([value], {
        type: "application/pkcs10",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `pan-${data.config.cuit}.csr`;
    a.click();
    URL.revokeObjectURL(url);
  }
  const verified = data.arca.verification?.verifiedAt;
  return (
    <section className="min-w-0 overflow-hidden pan-panel [&>[data-settings-body]]:grid [&>[data-settings-body]]:gap-4 @4xl:[&>[data-settings-body]]:grid-cols-[1fr_1.5fr]">
      <div
        className="pan-panel-body [&_h3]:mb-2 [&_p]:mb-3 [&_p]:text-xs [&_p]:leading-relaxed [&_p]:text-muted-foreground"
        data-settings-body
      >
        <div
          className={`col-span-full flex items-center gap-3 rounded-lg p-3 [&_strong]:block [&_strong]:text-xs [&_small]:mt-1 [&_small]:block [&_small]:text-[10px] ${verified ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-warning text-warning-foreground"}`}
        >
          <CheckCircle2 size={19} />
          <div>
            <strong className="font-semibold">
              {verified
                ? "Conexión verificada"
                : data.arca.configured
                  ? "Certificado cargado · falta verificar"
                  : "Todavía no conectado"}
            </strong>
            <small className="text-xs">
              {verified
                ? `Última prueba: ${new Date(verified).toLocaleString("es-AR")}`
                : "Tu clave fiscal no se solicita ni se guarda en Dulce Ana."}
            </small>
          </div>
        </div>
        <div className="flex gap-3 border-t border-border pt-3 [&>span]:grid [&>span]:size-7 [&>span]:shrink-0 [&>span]:place-items-center [&>span]:rounded-full [&>span]:bg-secondary [&>span]:text-xs [&>div]:min-w-0 [&>div]:flex-1 @4xl:[&:nth-child(3)]:col-start-2 @4xl:[&:nth-child(3)]:row-span-2 @4xl:[&:nth-child(3)]:row-start-2">
          <span>1</span>
          <div>
            <h3 className="pan-section-title">Datos y ambiente</h3>
            <p>
              {data.config.cuit
                ? `CUIT ${data.config.cuit} · Punto ${data.config.pos}`
                : "Completá y guardá primero el CUIT y punto de venta en Datos del negocio."}
            </p>
            <Field label="Ambiente de ARCA">
              <NativeSelect
                value={environment}
                onChange={(e) => {
                  setEnvironment(e.target.value);
                  setProduction(false);
                }}
              >
                <option value="homologation">
                  Homologación · pruebas sin validez fiscal
                </option>
                <option value="production">Producción · facturas reales</option>
              </NativeSelect>
            </Field>
          </div>
        </div>
        <div className="flex gap-3 border-t border-border pt-3 [&>span]:grid [&>span]:size-7 [&>span]:shrink-0 [&>span]:place-items-center [&>span]:rounded-full [&>span]:bg-secondary [&>span]:text-xs [&>div]:min-w-0 [&>div]:flex-1 @4xl:[&:nth-child(3)]:col-start-2 @4xl:[&:nth-child(3)]:row-span-2 @4xl:[&:nth-child(3)]:row-start-2">
          <span>2</span>
          <div>
            <h3 className="pan-section-title">Tu certificado digital</h3>
            <div className="my-3 flex flex-wrap gap-2 [&>button]:text-xs">
              <Button
                onClick={() => {
                  setPath("existing");
                  setCertificate("");
                  setPrivateKey("");
                }}
                aria-pressed={path === "existing"}
                variant={path === "existing" ? "default" : "outline"}
              >
                Ya tengo certificado
              </Button>
              <Button
                onClick={() => {
                  setPath("new");
                  setCertificate("");
                  setPrivateKey("");
                }}
                aria-pressed={path === "new"}
                variant={path === "new" ? "default" : "outline"}
              >
                Necesito uno nuevo
              </Button>
            </div>
            {path === "new" && (
              <div className="my-3 rounded-lg border border-border bg-muted/40 p-3 [&_button]:mb-3 [&_button]:text-xs">
                <p>
                  Dulce Ana genera la clave privada en este equipo y una solicitud
                  para presentar en ARCA.
                </p>
                <Button
                  disabled={busy || !data.config.cuit}
                  onClick={() =>
                    run(async () => {
                      const r = await request("/arca/csr", {});
                      setCsr(r.csr);
                      download(r.csr);
                      notify(
                        "Solicitud descargada. La clave privada quedó en este equipo.",
                      );
                    })
                  }
                  variant="outline"
                >
                  <Download size={16} />
                  {csr
                    ? "Descargar solicitud nuevamente"
                    : "Generar y descargar solicitud"}
                </Button>
                <p>
                  Entrá con tu clave fiscal al portal de ARCA.{" "}
                  {environment === "production"
                    ? "En Administrador de Certificados Digitales, cargá la solicitud y descargá el certificado. Luego asociá el servicio wsfe desde Administrador de Relaciones."
                    : "En WSASS, cargá la solicitud, descargá el certificado y autorizá el servicio wsfe."}
                </p>
                <a
                  className="h-auto p-0 text-xs text-primary hover:text-primary/80"
                  href="https://www.arca.gob.ar/ws/documentacion/wsaa.asp"
                  target="_blank"
                  rel="noreferrer"
                >
                  Ver instrucciones oficiales de ARCA ↗
                </a>
              </div>
            )}
            <Label className="mb-3 block text-left [&>span]:mb-1.5 [&>span]:block [&>span]:text-xs [&>span]:font-medium [&>span]:text-muted-foreground [&_input]:text-xs [&_small]:mt-2 [&_small]:block [&_small]:text-[10px] [&_small]:text-muted-foreground">
              <span>
                Certificado de{" "}
                {environment === "production" ? "producción" : "homologación"}{" "}
                (.crt o .pem)
              </span>
              <Input
                key={`cert-${path}`}
                type="file"
                accept=".crt,.pem,.cer"
                onChange={(e) => readFile(e, setCertificate)}
              />
              <small className="text-xs">
                {certificate
                  ? "Archivo leído. Se validará antes de guardar."
                  : "Seleccioná el archivo que descargaste de ARCA."}
              </small>
            </Label>
            {path === "existing" && (
              <>
                <Field label="Clave privada (.key o .pem)">
                  <Input
                    key={`key-${path}`}
                    type="file"
                    accept=".key,.pem"
                    onChange={(e) => readFile(e, setPrivateKey)}
                  />
                </Field>
                <Field label="Contraseña de la clave privada (solo si tiene)">
                  <PasswordInput
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </Field>
              </>
            )}
            {environment === "production" && (
              <Label className="my-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <Checkbox
                  checked={production}
                  onCheckedChange={(checked) => setProduction(checked)}
                />
                Entiendo que producción autoriza comprobantes reales.
              </Label>
            )}
            <Button
              disabled={
                busy ||
                !certificate ||
                (path === "existing" && !privateKey) ||
                (environment === "production" && !production)
              }
              onClick={() =>
                run(async () => {
                  await request("/arca/credentials", {
                    certificate,
                    privateKey: path === "existing" ? privateKey : undefined,
                    password,
                    environment,
                  });
                  setPassword("");
                  setPrivateKey("");
                  setCertificate("");
                  await refresh();
                  notify("Certificado guardado. Ahora probá la conexión.");
                })
              }
              data-primary-action
              variant="default"
            >
              <Upload size={16} />
              <Save aria-hidden="true" /> Guardar conexión
            </Button>
            <small className="mt-3 block text-[10px] leading-relaxed text-muted-foreground">
              Los archivos quedan en este equipo. Se validan vencimiento y
              correspondencia entre certificado y clave.
            </small>
          </div>
        </div>
        <div className="flex gap-3 border-t border-border pt-3 [&>span]:grid [&>span]:size-7 [&>span]:shrink-0 [&>span]:place-items-center [&>span]:rounded-full [&>span]:bg-secondary [&>span]:text-xs [&>div]:min-w-0 [&>div]:flex-1 @4xl:[&:nth-child(3)]:col-start-2 @4xl:[&:nth-child(3)]:row-span-2 @4xl:[&:nth-child(3)]:row-start-2">
          <span>3</span>
          <div>
            <h3 className="pan-section-title">Verificar con ARCA</h3>
            <p>
              Comprobamos el acceso y el punto de venta habilitado. No se emite
              ninguna factura.
            </p>
            {data.arca.expiresAt && (
              <p>
                Certificado vigente hasta{" "}
                {new Date(data.arca.expiresAt).toLocaleDateString("es-AR")}.
              </p>
            )}
            <Button
              disabled={busy || !data.arca.configured}
              onClick={() =>
                run(async () => {
                  try {
                    const r = await request("/arca/check", {});
                    notify(r.message);
                  } finally {
                    await refresh();
                  }
                })
              }
              variant="outline"
            >
              <RefreshCw size={16} />
              Probar conexión guardada
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
