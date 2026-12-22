import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import LicenseGate from "@/components/LicenseGate";
import { readAcceptance } from "@/lib/legal";

function ContinueToPan() {
  const [error, setError] = useState("");
  useEffect(() => {
    invoke("license_window_ready", { accepted: true }).catch(() =>
      setError(
        "No se pudo abrir Dulce Ana. Cerrá esta ventana y volvé a abrir la app.",
      ),
    );
  }, []);
  return error ? (
    <p role="alert" className="p-6 text-destructive">
      {error}
    </p>
  ) : null;
}

export default function LicenseWindow() {
  useEffect(() => {
    if (!readAcceptance()) {
      invoke("license_window_ready", { accepted: false }).catch(console.error);
    }
  }, []);

  return (
    <LicenseGate>
      <ContinueToPan />
    </LicenseGate>
  );
}
