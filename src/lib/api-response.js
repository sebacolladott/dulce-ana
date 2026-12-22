export async function parseApiResponse(response) {
  let value;
  try {
    value = await response.json();
  } catch {
    const error = new Error(
      response.status === 404
        ? "El servicio abierto es una versión anterior o no reconoce esta función. Reiniciá Pan; en desarrollo, reiniciá npm run dev."
        : response.status === 403
          ? "El servidor rechazó el acceso. Verificá la dirección y la configuración de red."
          : "La dirección respondió sin datos JSON. Verificá que corresponda al servidor de Pan y reinicialo.",
    );
    error.status = response.status;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(value?.error || "Error del servidor");
    error.status = response.status;
    error.code = value?.code;
    throw error;
  }
  return value;
}
