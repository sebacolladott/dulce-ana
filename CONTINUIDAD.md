# Continuidad y recuperación de Dulce Ana

## Responsables y objetivos

Designar un administrador responsable y un reemplazo con cuenta propia. Antes de habilitar el uso diario, acordar la pérdida máxima de datos tolerada (RPO) y el tiempo de recuperación aceptable (RTO). Dulce Ana no garantiza esos tiempos: hay que medirlos con el equipo y las copias reales.

Configuración propuesta: copia automática cada 1 hora durante la operación, conservación de 30 copias principales y segunda ubicación en otro disco o equipo. La frecuencia existente no se cambia automáticamente. Si se utiliza la frecuencia de 24 horas, la pérdida potencial desde la última copia puede alcanzar ese intervalo; si una copia falla o el servidor está apagado, puede ser mayor. Consultar la fecha de la última copia confirmada, no solo la frecuencia configurada.

## Preparación

1. Actualizar servidor y terminales a la misma versión.
2. En Respaldos, seleccionar una carpeta principal local y una secundaria independiente. Una carpeta diferente en el mismo disco no protege ante falla del disco.
3. Crear una copia, actualizar la vista y comprobar que la segunda copia terminó sin errores. Llevar periódicamente otra copia a un medio desconectado.
4. Ejecutar Probar recuperación en Continuidad y recuperación semanalmente y después de cambios importantes. Registrar fecha, archivo, resultado, responsable y duración.
5. Para recuperar también usuarios, claves y configuración del equipo, detener el servidor y copiar la carpeta completa de datos, no solo pan.sqlite. Conservar archivos de credenciales y .env junto a la base. Si .env apunta a certificados externos, incluir esos archivos por separado. Proteger estas copias porque contienen credenciales.
6. Preparar una PC de reemplazo y probar allí el procedimiento sin conexión a ARCA de producción ni impresoras reales. Un simulacro exitoso del JSON no reemplaza esta prueba del equipo completo.

## Caída del servicio o pérdida de red

- Mantener abierta la app Dulce Ana en el equipo principal mientras las demás terminales estén conectadas.
- Las terminales esperan la reconexión. No desactivar el modo cliente ni comenzar a registrar operaciones en otra base para continuar la misma caja.
- Si una venta perdió su respuesta, revisar Comprobantes y los pendientes antes de volver a cobrar. Un comprobante pendiente se consulta; no se vuelve a emitir a ciegas.
- Revisar papel y cola de Windows antes de reimprimir. Un trabajo sin confirmar puede haber llegado a la impresora.
- Si el servicio no vuelve, conservar la carpeta de datos y backend.log. No borrar la base, los archivos WAL o SHM, ni reinstalar eliminando datos como primer intento.

## Restaurar un respaldo comercial

1. Preservar los archivos actuales y resolver cualquier operación fiscal pendiente.
2. Cerrar la caja y hacer que todas las terminales dejen de operar.
3. Desde la PC servidor, revisar la copia en Respaldos; verificar negocio, fecha y cantidades. Usar la copia más reciente verificada.
4. Confirmar RESTAURAR. Dulce Ana crea una copia de seguridad previa y cambia los datos dentro de una transacción. No admite perder o modificar facturas de producción autorizadas conocidas por la base actual.
5. Recargar todas las terminales. Revisar últimos comprobantes, stock, caja, pedidos, numeración y conexión antes de reabrir el servicio.
6. Si el resultado no es el esperado, conservar ambas copias y revisar la copia anterior a restaurar. No encadenar restauraciones sin comprobar el resultado.

## Base dañada o pérdida del servidor

La comprobación de integridad detiene el arranque; no hay una sustitución automática por una copia antigua. Con el servidor detenido, preservar íntegramente la carpeta dañada en otra ubicación. Un administrador debe recuperar la copia completa más reciente en una PC de reemplazo aislada, o instalar una base nueva e importar el respaldo comercial revisado. En una base nueva, Dulce Ana no puede detectar comprobantes que no estaban en el respaldo: reconciliar las operaciones posteriores antes de volver a emitir.

Los JSON comerciales no incluyen cuentas de usuario, PIN, certificados, clave LAN ni preferencias de impresora. Reconfigurarlos y verificar el punto de venta antes de volver a operar. Si se usa una copia completa, mantener una sola PC como servidor activo y confirmar qué terminales se conectan a ella. No tener dos servidores operando sobre copias divergentes de la misma caja.

## Después del incidente

Registrar causa, momento de interrupción, última copia utilizable, operaciones revisadas, pérdida de datos observada y tiempo de recuperación. Crear una nueva copia y repetir el simulacro. Ajustar frecuencia, medios, responsables y procedimiento con lo aprendido. Revisar espacio disponible de la segunda carpeta: allí no se borran copias automáticamente.
