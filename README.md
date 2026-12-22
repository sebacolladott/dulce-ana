# Dulce Ana · Facturación y punto de venta

Aplicación local React + Tauri, servicio Node y base SQLite. Soporta catálogo, clientes, ventas internas, descuentos, stock, apertura/cierre de caja y solicitudes de CAE A/B/C por WSAA + WSFEv1.

## Ejecutar

### Desarrollo

Con Node 24 o posterior, ejecutá `npm ci` y `npm --prefix backend ci` en `pan/`. Iniciá Dulce Ana con `npm run tauri dev`. La ventana inicia el servicio de datos integrado. `npm test` usa datos temporales.

### Distribución en Windows

Generá el instalador de Dulce Ana con `npm run tauri build -- --bundles nsis`. Incluye la interfaz y el servicio de datos. Dulce Ana conserva los datos en `%APPDATA%/com.usuario.pan/` y cierra el servicio al salir. Si venís de una instalación con arranque programado, deshabilitá la tarea **Pan Servidor** antes de abrir la app.

Para compartir datos con otras PCs, activá **Configuración → Red local** y dejá Dulce Ana abierta en el equipo principal.

### Cobrar con Mercado Pago QR dinámico y Point

En el equipo principal, abrí **Configuración → Mercado Pago**. Activá cada medio que quieras usar, ingresá el Access Token de producción y guardá el formulario correspondiente.

- **QR dinámico**. Ingresá el `external_id` de la caja creada en Mercado Pago.
- **Point**. Configurá el lector en modo PDV e ingresá el identificador completo que devuelve Mercado Pago al listar terminales.

Los cambios se aplican al guardar. Si ya configuraste Mercado Pago por `.env`, esos valores siguen funcionando hasta que guardes cambios desde Configuración.

Con la caja abierta y el modo **Venta interna**, elegí el medio en **Punto de venta** o al cobrar un pedido en **Cafetería** y confirmá el inicio del cobro. Dulce Ana muestra un QR por venta o envía el importe al lector. Si cerrás el diálogo, usá **Retomar cobro**. La venta se registra al verificar la acreditación. En el arqueo, el total por medio conserva su clasificación y el detalle Mercado Pago muestra cobros, reintegros y neto por canal. El cierre también incluye estos importes en el CSV.

Los cobros integrados se usan con un solo medio de pago. Para emitir una factura tras acreditar el pago, ARCA debe estar en producción. Si la factura queda pendiente, abrí Comprobantes y elegí Resolver factura. Para reintegrar un cobro, abrí **Comprobantes → Reintegrar con Mercado Pago**. Dulce Ana verifica la devolución total antes de registrarla en la caja abierta. Probá con credenciales de prueba en una instalación o carpeta de datos separada.

### Actualizaciones remotas de escritorio

En una instalación con canal configurado, Dulce Ana consulta al arrancar y permite consultar manualmente desde **Configuración → Actualizaciones**. La instalación requiere confirmación y el paquete se verifica con la clave pública incluida en la app.

1. Generá una clave de firma fuera del proyecto con `npm run tauri -- signer generate --write-keys <ruta-privada>`. Guardá la clave privada y su contraseña en secretos del entorno de publicación. Conservá esa misma clave para futuras versiones.
2. Elegí una URL HTTPS estable para `latest.json` y la URL HTTPS del instalador versionado. Podés usar archivos de GitHub Releases o un alojamiento HTTPS propio.
3. En `pan/`, con `TAURI_SIGNING_PRIVATE_KEY` y, si corresponde, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` definidos, ejecutá `npm run release:windows -- <URL-latest.json> <URL-instalador> <ruta-clave-publica>`. El comando genera el instalador firmado y `latest.json` para Windows x64. La URL del instalador debe apuntar al archivo que publicarás, aunque el alojamiento le cambie el nombre.
4. Publicá primero el instalador y después `latest.json`. Instalá una vez en cada terminal la primera compilación con el canal configurado. Para publicar otra versión, incrementá la versión, reutilizá el mismo canal HTTPS y la misma clave y repetí el proceso.

El instalador generado con `npm run tauri build` permite instalación manual.

## Configurar ARCA desde la app (sin código)

1. Completar razón social, CUIT, condición fiscal y punto de venta en Configuración. El punto debe estar habilitado para Web Services.
2. En **Conectar ARCA**, elegir homologación o producción. Los certificados de los dos ambientes son diferentes.
3. Si ya tenés certificado: seleccionar el archivo .crt/.pem y su clave privada .key/.pem. Si necesitás uno: elegir **Necesito uno nuevo**, generar y descargar la solicitud CSR, presentarla en ARCA y cargar el certificado recibido. La clave generada permanece en este equipo.
4. Autorizar el servicio `wsfe` desde WSASS (homologación) o Administrador de Relaciones (producción), siguiendo las instrucciones oficiales enlazadas. Pulsar **Guardar conexión** y **Probar conexión guardada**. No hace falta editar archivos ni reiniciar. La comprobación autentica mediante WSAA y consulta el punto de venta habilitado.
5. Abrir caja, cargar productos/clientes y hacer pruebas. Homologación nunca modifica stock ni importes de caja. Los comprobantes de prueba no tienen validez fiscal.

El servidor independiente guarda la base y la configuración local en `%APPDATA%/com.usuario.pan/`. En desarrollo, se usa `data/`. Las credenciales cargadas se guardan cifradas; la clave de cifrado también reside en el equipo y depende de la protección de la cuenta de Windows. No se incluyen en el respaldo JSON. La clave fiscal de ARCA nunca se solicita. Las configuraciones antiguas mediante `.env` siguen funcionando cuando no existe una conexión guardada desde la app.

La aplicación arranca en homologación. Elegir producción y guardar sus certificados permite solicitar autorizaciones reales: usar solo después de validar homologación y completar los requisitos fiscales del negocio. **La integración real aún no fue validada con certificados del titular.**

## Teclado de caja y tickets

- **Punto de venta → Teclado de caja**: ingresar importe libre o código/PLU, agregar línea, corregir la última y cancelar la venta en curso. Para multiplicar: ingresar cantidad, pulsar ×, ingresar precio/código y Agregar. También acepta Enter y el lector de códigos que actúa como teclado.
- **Efectivo** abre el cobro con importe recibido, botones de importes rápidos y vuelto calculado. La venta se guarda únicamente al confirmar. Las ventas libres llevan descripción e IVA y no alteran stock de catálogo.
- **Configuración → Diseñá tus tickets**: elegir 58/80 mm, letra, nombre comercial, contacto, logo PNG/JPG, cabecera, pie y datos visibles. Guardar diseño para aplicarlo a ventas futuras. Cada operación conserva su diseño para reimpresión.
- **Imprimir ticket** desde el comprobante, **Último ticket** desde la caja o **Imprimir prueba** desde el editor. Elegir la impresora térmica instalada o Guardar como PDF en el diálogo del sistema; configurar papel coincidente, escala 100% y desactivar encabezados/pies. La salida física depende del controlador de la impresora y aún no fue verificada con hardware.
- El teclado está inspirado en el controlador mostrado; no se comunica con un SAM4S ni reemplaza un controlador fiscal homologado.

Documentación de referencia: [WSAA](https://www.arca.gob.ar/ws/documentacion/wsaa.asp), [WSFEv1](https://www.arca.gob.ar/ws/documentacion/ws-factura-electronica.asp), [manual oficial](https://www.afip.gob.ar/fe/ayuda/documentos/wsfev1-RG-4291.pdf). El PDF servido al momento de la consulta lleva revisión 4.8 fechada 01/12/2026, posterior a la fecha del desarrollo; verificar la versión aplicable al homologar.

## Venta por peso, stock y códigos de barras

- En Productos, elegí una unidad como **Kilogramo** y cargá el precio y el stock en esa unidad. Al agregar el producto en Punto de venta, ingresá la cantidad (por ejemplo, **0,350 kg**). También podés editarla desde el carrito.
- Elegí **Vender sin controlar stock** para que un producto se pueda cobrar con existencias en cero. Esta opción se configura por producto y deja intacto el stock que ya tenía registrado.
- Desde la ficha del producto, escaneá un código existente o generá un **EAN-13 de uso interno** y descargá su etiqueta PNG o imprimila desde la ficha. Podés bloquear el código para que quede de solo lectura al guardar el producto; desbloquealo desde la misma ficha para cambiarlo. El código de barras y el PLU identifican el mismo producto.
- En Punto de venta, usá el campo de escaneo del catálogo o **Escanear / PLU** en el teclado de caja. Configurá el lector como teclado con sufijo **Enter**. Un producto por peso abre el campo de cantidad después del escaneo.

## Compras, inventario y clientes a cuenta

- **Operaciones del negocio** reúne proveedores, compras, ajustes, mermas, recetas, tandas y costos. En una compra se registra el costo unitario por producto. La producción descuenta insumos y suma el rendimiento de la receta, todo en la misma operación. El historial empieza a registrar movimientos desde esta versión.
- **Costos y márgenes** muestra el precio final y un margen estimado con el costo unitario informado o calculado. Para tandas, el costo incluye los ingredientes con costo registrado.
- En **Etiquetas y balanza** se imprimen hasta 100 copias de un EAN-13 y se configura el formato de balanza. Dulce Ana reconoce dos dígitos de prefijo, cinco de PLU, cinco de peso o importe y un verificador. Para códigos de importe, Dulce Ana deduce la cantidad usando el precio vigente del catálogo y verifica que el importe coincida antes del cobro.
- En el punto de venta, seleccioná un cliente y **Cuenta corriente** como medio en una venta interna de mostrador. Indicá el vencimiento. Desde **Cuentas corrientes** podés consultar el saldo y registrar pagos parciales en una caja abierta.
- **Caja** permite entradas, retiros y gastos en efectivo. Al cerrar, podés comparar importes esperados y contados por medio de pago y descargar el arqueo como CSV.
- Actualizá la app y su servidor a la misma versión para habilitar estas funciones. Los nuevos registros se incluyen en los respaldos comerciales.

## Cajas por terminal y pagos mixtos

- Abrí **Caja** en cada terminal, elegí un nombre como Mostrador o Barra e ingresá el efectivo inicial. Cada una tiene su propio arqueo, movimientos y cierres. Una terminal se reconoce por el perfil del navegador o de la app instalada. Conservá ese perfil durante la jornada.
- Al actualizar desde la caja compartida, usá **Continuar esa caja en esta terminal** en el puesto que mantendrá el efectivo anterior. Los comprobantes y el saldo quedan vinculados a esa misma jornada.
- En Punto de venta o Cafetería, elegí **Mixto** y distribuí el total entre al menos dos medios. Dulce Ana emite un comprobante con el desglose y calcula el vuelto sobre la parte en efectivo. Las devoluciones y los reintegros fiscales de un cobro mixto se reparten entre los medios originales, hasta el saldo de cada uno.
- Actualizá el servidor y todas las terminales juntas. Las copias de seguridad conservan los turnos por terminal y el detalle de los pagos.

## Notas fiscales desde Comprobantes

- En una factura ARCA autorizada, **NC** permite acreditar todo el saldo o seleccionar cantidades o importes por línea. Los créditos por cantidad pueden reponer stock cuando ARCA los autoriza; los créditos por importe conservan las existencias. Dulce Ana limita el acumulado al saldo original de cada línea y conserva sus importes de IVA.
- **ND** registra un cargo con el motivo y el importe final. Para facturas A/B, elegí una alícuota de la factura asociada. Para C, el comprobante no discrimina IVA.
- Con la caja abierta, elegí si corresponde registrar un reintegro o un cobro y seleccioná el medio usado. Si la nota solo corrige el comprobante, desactivá el movimiento. Homologación tiene efectos exclusivamente de prueba.
- Si el resultado queda pendiente, usá **Consultar ARCA** en la nota. Dulce Ana mantiene el bloqueo de nuevas emisiones hasta resolverlo.

## Alcance y límites

- Bienes, pesos argentinos, cantidades enteras o fraccionarias (hasta tres decimales) según la unidad de venta; IVA 0%, 10,5%, 21% y 27%. Precios finales con IVA incluido. Los cálculos internos usan centavos y el servidor recalcula los importes.
- Monotributista/exento: C. Responsable inscripto: A para receptores RI/monotributistas, B para consumidores/exentos. En esta versión toda emisión fiscal requiere cliente identificado, independientemente del importe.
- Los tickets fiscales incluyen datos del emisor/receptor, CAE, vencimiento y QR. La integración real y el formato entregado deben validarse durante homologación.
- Se conservaron e integraron las anulaciones/devoluciones internas agregadas por Copilot. Anulación: solo ventas internas sin devolución y con su caja original abierta. Devolución: un registro total o parcial por venta interna, con movimiento negativo en la caja abierta y reposición de stock; no cambia cierres históricos. Las facturas autorizadas no se anulan localmente. Incluye notas de crédito fiscales totales y parciales, y notas de débito A/B/C asociadas al comprobante original. Todavía no incluye servicios, moneda extranjera, ni percepciones. La restauración de respaldos se incorporó en 0.7.0.
- Ante timeout o resultado incierto, la venta queda pendiente y bloquea nuevas emisiones. **Consultar ARCA** verifica número, importe, receptor y fecha antes de registrar autorización. Si ARCA no encuentra el comprobante o hay diferencias, requiere revisión manual; no se reemite automáticamente.
- Reservas de stock y registros son transaccionales; los rechazos explícitos liberan stock. Las solicitudes usan una clave idempotente para no repetir una venta recibida.
- Usar un punto de venta dedicado. No emitir simultáneamente desde otro sistema con el mismo punto y tipo; WSFEv1 no ofrece una clave de idempotencia externa.
- Servicio local en loopback y servidor LAN opcional con clave, validación de Host/Origin y direcciones privadas IPv4. La seguridad de los datos locales depende de la cuenta de Windows. No publicar el puerto LAN en Internet.
- El servidor de la app instalada escucha en el puerto local 38475; desarrollo/web usa 38473. Los tickets WSAA se almacenan cifrados usando una clave derivada de la clave privada para poder reutilizarlos tras reiniciar. No se exportan en el respaldo JSON.
- Respaldo JSON desde Configuración; para respaldo completo de SQLite, detener el servidor y copiar la carpeta de datos. No borrar la base para resolver incidencias fiscales.

## Validación realizada

Ocho pruebas automáticas: IVA/redondeo, stock, idempotencia, persistencia, caja, devoluciones entre jornadas, líneas duplicadas, importes libres/vuelto, configuración de tickets, CSR y correspondencia de certificado/clave, cifrado y exclusión de secretos del estado público, además de WSAA/WSFE simulados. Compilación frontend y ejecutable Windows, instalador 0.2.0 generado. Revisión visual del teclado, subtotal, vuelto, asistente y personalización de 58 mm. Conexión real con ARCA e impresión física pendientes de validar con credenciales e impresora del titular.

## Ajustes de caja y conexión (12/11/2026)

Se corrigió el error que impedía abrir Conexión y facturación. La caja prioriza el teclado físico; el teclado en pantalla puede desplegarse. El listado de líneas conserva su desplazamiento y los controles de cobro quedan visibles en escritorio.

- F2: abrir caja y enfocar importe o búsqueda. F4: elegir cliente.
- Enter: agregar línea. Asterisco: fijar cantidad. F6: alternar importe y código.
- Ctrl+Retroceso: quitar última línea. F9: revisar cobro; dentro del diálogo, confirmar.
- Esc: cerrar diálogo y volver a la venta. Tab/Mayús+Tab: recorrer controles del diálogo.
- Alt+1 a Alt+7: cambiar sección, en el orden del menú.

La impresión directa genera el ticket a 4× (384 píxeles por pulgada de diseño) y utiliza remuestreo de alta calidad en Windows. La resolución física depende de la impresora. PDF/otra impresora conserva la impresión del texto desde el navegador.

## Diseños independientes y shadcn/ui

En Configuración → Diseñá tus tickets hay dos perfiles: **Tickets internos** y **Facturas ARCA**. Cada uno guarda ancho, letra, logo, nombre comercial, contacto, cabecera, pie y códigos visibles. En ARCA el cliente y los datos fiscales permanecen visibles; las notas de crédito usan el perfil ARCA. Cada venta conserva su diseño para reimpresiones y devoluciones internas.

Al actualizar, el diseño compartido anterior se copia automáticamente a ambos perfiles sin cambiar comprobantes existentes. El respaldo incluye `ticketDesigns.internal` y `ticketDesigns.fiscal`; `ticket` se mantiene como alias del diseño interno para compatibilidad. Los borradores se conservan al cambiar entre las dos pestañas y cada perfil se guarda por separado.

La interfaz utiliza componentes shadcn/ui, Radix y Tailwind v4, siguiendo la [instalación oficial para Vite](https://ui.shadcn.com/docs/installation/vite). Configuración: `components.json`, alias `@/` y entrada `src/ui.css`, con Tailwind Preflight, tema y metadatos del papel. Las flechas cambian de perfil al enfocar las pestañas.

Validación: pruebas de migración del diseño anterior, aislamiento de perfiles, rechazo de perfiles inválidos, persistencia tras reinicio, respaldo y diseño histórico de ventas. Revisión visual de ambos perfiles y conservación de borradores al navegar por teclado. Las vistas fiscales de muestra no registran ventas ni enlazan a un comprobante real.
## Numpad e impresión reforzada (0.2.2)

- En modo caja se reconocen las teclas físicas Numpad0–9, decimal (punto/coma), Enter, multiplicación, suma y división, incluso si Num Lock entrega teclas de navegación. Si el foco quedó en un botón, los dígitos vuelven al importe; otros campos de edición mantienen su entrada normal.
- Enter agrega la línea. Con entrada vacía y una venta cargada, Enter abre el cobro. En efectivo recibido, Enter confirma la operación (igual que F9). El importe recibido acepta punto o coma y hasta dos decimales.
- `+` agrega, `*` fija cantidad y `/` alterna importe/código. La tecla 000 se admite como la secuencia de ceros enviada por el dispositivo. No se requiere configurar un modelo particular de teclado.
- Todo el texto del ticket usa negro puro y negrita para reforzar los trazos sobre papel térmico. Aplica a internos, ARCA y reimpresiones, sin modificar datos guardados.
- Verificación: 11 pruebas automáticas, incluidos Num Lock, decimal, operadores, triple cero, edición y centavos. Prueba de interfaz con eventos Numpad1/2/Decimal/5/Enter, ingreso desde botón enfocado y vuelto. El teclado físico del usuario y la nueva salida sobre papel requieren comprobación en su equipo.

## Vistas y Tailwind + shadcn/ui (0.3.0)

- `src/App.jsx` compone la navegación y las siete vistas de `src/views/`.
- `src/components/pos`, `settings`, `tickets` y `dialogs` separan caja, configuración, comprobantes y formularios. Los controles compartidos están en `src/components/ui`.
- `src/hooks/useAppController.js` concentra estado y operaciones; `useTicketPrinter.jsx` encapsula impresión. El contexto se declara en `src/app/AppContext.jsx` y los auxiliares en `src/lib`.
- Se eliminaron `App.css` y `Enhancements.css`. La presentación usa utilidades Tailwind; `ui.css` solo contiene la entrada de Tailwind, el tema y `@page` para el papel. El tamaño configurable del ticket se aplica en tiempo de renderizado.
- Diálogos shadcn/Radix con manejo de foco y navegación por teclado. La caja conserva sus controles de cobro visibles en escritorio.
- Validación: `npm run lint`, 11 pruebas con `npm test`, compilación frontend y revisión de navegación, diálogos, perfiles de tickets y numpad. La integración ARCA real y la salida física siguen requiriendo credenciales e impresora del titular.


## Stock opcional y servidor local (0.4.0)

En Configuración → Datos del negocio, **Controlar stock al vender** permite elegir:
- Activado (valor inicial): exige existencias y descuenta unidades.
- Desactivado: permite vender productos con stock cero y no modifica el inventario.

Cada línea guarda si descontó stock. Una devolución, anulación o nota de crédito respeta la operación original aunque luego se cambie la opción. Los comprobantes anteriores mantienen su comportamiento. Los accesos ARCA y Mi negocio de la barra lateral abren sus configuraciones.

Para compartir el negocio entre computadoras:
1. Iniciá el servidor independiente y abrí Dulce Ana en la PC que conservará la base. En **Configuración → Red local**, activá el servidor. El puerto inicial es 38477 y se puede cambiar.
2. En las otras PCs de la misma red, abrí en el navegador una de las direcciones privadas mostradas (preferí la del Wi-Fi/Ethernet usado por esas PCs). Ingresá la clave mostrada en el servidor. No es necesario instalar Dulce Ana en los clientes ni copiar la base.
3. Mantené el servidor de Dulce Ana en ejecución y la PC servidor encendida. Las terminales comparten productos, clientes y comprobantes; cada una abre y arquea su propia caja.
4. Si Windows bloquea el acceso, habilitá el puerto elegido solo en el perfil de red privada del firewall. Reservá la IP del servidor en el router. No se modifican automáticamente reglas del firewall.

La configuración de red se conserva al reiniciar. Renovar la clave invalida el acceso de las otras sesiones; desactivar cierra el servidor LAN. La clave se conserva solo en la sesión de cada pestaña cliente y no se exporta en el respaldo. Los certificados ARCA y la administración de red se gestionan en la PC servidor. La impresión directa usa la impresora de esa PC; PDF/otra impresora usa el diálogo del cliente.

La conexión LAN usa HTTP y está pensada para una red privada de confianza, sin exposición a Internet. La clave es compartida y habilita operaciones sobre los datos del negocio; no reemplaza usuarios y permisos. El servidor serializa las emisiones y recalcula stock/importes; el navegador no accede al archivo SQLite.

Validación: 12 pruebas automáticas, incluida venta simultánea con stock limitado, ventas sin stock, devolución/anulación tras cambiar la opción, autenticación LAN, rechazo de origen/host no permitido, rotación de clave y persistencia tras reinicio. Prueba de interfaz con una sesión por loopback y otra por IP LAN: venta sin stock visible en ambas. Pendiente prueba desde una segunda PC física y con su firewall real.

## Apps instaladas como clientes (0.5.0)

Instalá esta versión en las computadoras que usarán Dulce Ana. En la principal, activá **Configuración → Red local → Activar servidor local**. En las otras apps, abrí **Red local → Conectar esta app a otra PC**, ingresá la dirección HTTP/IP y la clave de la principal y pulsá **Conectar app al servidor**. El navegador sigue siendo una alternativa.

La app cliente guarda la conexión y la recupera al reiniciar. Todas sus operaciones y la impresión directa van al servidor; PDF/otra impresora abre el diálogo de ese cliente. Las computadoras comparten una sola caja. La PC principal debe estar encendida con Dulce Ana abierta.

Los datos locales del cliente permanecen separados y no se migran ni se mezclan. **Volver a los datos de esta PC** desconecta el cliente. Cambiar de modo descarta el borrador de venta; no modifica operaciones guardadas. No se permite conectar como cliente mientras esta PC publica un servidor o tiene operaciones locales pendientes. Primero desactivá su servidor local y resolvé sus pendientes.

Si el servidor deja de responder, la app informa el problema y conserva su destino: nunca cambia automáticamente a la base local. Desde la pantalla de conexión se puede corregir la dirección/clave o volver explícitamente a los datos locales. Ante un resultado incierto de venta, revisá Comprobantes al reconectar antes de iniciar otra operación.

La dirección y clave del cliente se guardan en su base local (protegida por la cuenta de Windows), no se devuelven en el estado público ni se incluyen en el respaldo exportado. La configuración de cada cliente solo es accesible desde su servicio loopback. El servidor permanece limitado a red privada HTTP de confianza. Desde 0.8.0 hay usuarios individuales y permisos por rol.

Validación: 17 pruebas, incluyendo dos servicios con bases separadas, venta registrada solo en el servidor, persistencia de conexión al reiniciar, clave incorrecta, caída del servidor sin usar datos locales, regreso a la base local y rechazo de destinos no admitidos.

## Cafetería general (0.6.0)

El acceso **Cafetería** (Alt+8) agrega vistas separadas con menú vertical: Salón y mesas, Pedidos, Barra y cocina, Carta y adicionales, Reservas y Resumen. Configuración también usa navegación vertical. Los componentes se encuentran en `src/components/cafe` y usan Tailwind y shadcn/ui.

1. Cargá productos y precios en el catálogo compartido. En Carta elegí disponibilidad y destino (barra o cocina); agregá variantes como leche vegetal o extra de café.
2. Administrá mesas por sector y cantidad de lugares. Abrí un pedido desde una mesa libre o elegí Para llevar / Delivery. Se pueden registrar responsable, contacto, dirección y observaciones.
3. Buscá productos y pulsá Enter para elegir el primero. Agregá cantidades, adicionales y notas; enviá los productos nuevos a preparación. Barra y cocina permiten avanzar de pendiente a preparando, listo y entregado. También se pueden enviar pedidos ya cobrados. Las cancelaciones enviadas quedan visibles hasta confirmarlas en cocina.
4. Abrí la precuenta o la comanda para revisar e imprimir. La precuenta muestra únicamente lo que queda por pagar y no acredita un cobro.
5. Seleccioná cantidades para cobrar toda la cuenta o dividirla por productos. F9 abre el cobro; el diálogo admite numpad, importe exacto y vuelto. Cada pago genera un comprobante interno o fiscal mediante el flujo existente. Las pruebas de homologación no saldan el pedido. La mesa se libera al completar los cobros.
6. Registrá reservas con fecha, personas y mesa opcional; al recibirlas se crea el pedido. Las reservas de una misma mesa tienen un margen de 90 minutos.

Los pedidos se guardan en el servidor y se comparten también con otras apps instaladas. Cada modificación comprueba la versión del pedido para evitar sobrescribir cambios de otra computadora. Los cobros pendientes bloquean modificaciones hasta resolverlos en Comprobantes. El stock se descuenta al cobrar, según la opción global; abrir o enviar un pedido no descuenta ni reserva stock. Los precios y adicionales quedan fijados al agregar la línea. Las devoluciones y anulaciones se realizan desde Comprobantes y no reabren automáticamente una mesa ya atendida.

El resumen distingue cobros del día y saldos abiertos, e incluye devoluciones. El respaldo exporta mesas, pedidos, carta, adicionales y reservas. Cada cobro se registra en la caja de la terminal desde la que se confirma.

Alcance: servicio de mesas, mostrador, retiro y delivery con datos de contacto. No incluye recetas ni inventario por ingrediente, compras a proveedores, rutas de repartidores ni integración con plataformas de delivery. Los adicionales no tienen stock propio. La división de cuenta es por cantidades de productos, con un comprobante por cobro. Cada cobro admite combinar varios medios.

Validación: 19 pruebas automáticas, lint y build. Se cubren conflictos entre terminales, mesas ocupadas, reservas, cobros parciales, pagos simultáneos, idempotencia, variantes del mismo producto, stock insuficiente agregado, devoluciones, persistencia, cancelaciones de cocina y pedidos desde un cliente instalado. Revisión visual con datos temporales de mesas, pedidos, cocina, precuenta, reservas, carta, resumen y cobro con numpad/F9. Impresión física, emisión fiscal real y segunda PC física requieren comprobación en el entorno del negocio.

## Salón y mesas

En **Cafetería → Salón y mesas**, las mesas se muestran en casillas agrupadas por sector. Los filtros permiten ver mesas libres, ocupadas o con pago pendiente y la búsqueda encuentra una mesa por nombre o sector. Tocá una mesa libre para abrir un pedido o una ocupada para entrar a su cuenta.

Desde **Administrar mesas** podés crear mesas, cambiar su sector y capacidad o desactivarlas si están libres. Las salas de los planos anteriores se usan para agrupar las mesas existentes en el tablero.

## Respaldos y restauración (0.7.0)

En **Configuración → Respaldos y restauración**, desde Dulce Ana en la **PC servidor**:

- **Crear respaldo ahora** guarda una copia local. En el historial, **Descargar** permite llevar el JSON a otro disco o equipo.
- Las copias automáticas están habilitadas inicialmente cada 24 horas. Se puede elegir cada 1, 6 o 24 horas, carpeta absoluta de destino y conservación de 7 a 90 copias (30 por defecto). Se ejecutan mientras Dulce Ana está abierta; si estaban pendientes al cerrar, se realizan al volver a abrir. Las apps conectadas como clientes no respaldan su base local inactiva.
- La carpeta inicial es `backups` dentro de la carpeta de datos de Dulce Ana. Las copias manuales y previas a restaurar no se eliminan por retención. El historial muestra las 200 copias más recientes; las demás permanecen en disco. Cambiar la carpeta no mueve los archivos anteriores.
- **Revisar y restaurar** permite elegir una copia guardada. También se puede seleccionar un archivo JSON nuevo o una exportación anterior de Dulce Ana (versiones 1/2). El máximo es 50 MB. La revisión presenta negocio, fecha y cantidad de registros actuales y de la copia.
- Para confirmar hay que escribir **RESTAURAR**. Se exige caja cerrada y ausencia de operaciones/comprobantes pendientes. Si alguien modifica datos después de la revisión, se exige revisarlos de nuevo. Si la copia previa no se puede guardar, no se restaura.
- La restauración reemplaza los datos del negocio en una transacción SQLite. Si una escritura falla, se revierte la transacción. La copia anterior queda en el historial como **Antes de restaurar**, y puede revisarse/restaurarse con las mismas condiciones.
- Una copia no puede eliminar ni modificar comprobantes fiscales de producción ya autorizados en la base actual. En ese caso se necesita una copia más reciente. Restaurar no modifica lo registrado en ARCA. Una copia proveniente de otra PC puede contener pendientes: se conservan para su conciliación.
- Las terminales se recargan cuando detectan la restauración. Las solicitudes enviadas desde una sesión anterior se rechazan; los borradores sin guardar se descartan. Detené la operación de las otras terminales antes de restaurar.

Se respaldan configuración comercial, diseños de tickets, productos, clientes, ventas, cajas, mesas, pedidos, carta, adicionales, reservas y planos. **No se incluyen certificados/claves de ARCA, claves LAN, conexión del cliente ni configuración de impresoras.** Esas configuraciones se conservan en esta PC; en una nueva PC deben configurarse nuevamente. Se invalida la verificación guardada de ARCA para que se vuelva a comprobar la conexión.

Los JSON no están cifrados y contienen datos comerciales y de clientes. La suma SHA-256 detecta corrupción accidental; no prueba quién creó el archivo. Guardá copias fuera del disco del servidor y usá archivos de origen conocido. No hay carga a la nube ni servicio de copias cuando Dulce Ana está cerrada. No es una copia integral del sistema operativo ni un reparador de archivos SQLite dañados.

Validación: 21 pruebas automáticas con bases temporales. Incluyen restauración, recuperación de la copia previa, importación del formato anterior, checksum, referencias y tipos inválidos, conflicto tras revisión, caja abierta, bloqueo de terminales antiguas, acceso LAN denegado, retención automática, clientes excluidos, protección fiscal y rollback por fallo de escritura. Revisión visual completa de creación/revisión/confirmación/restauración e historial posterior. No se restauraron datos del negocio del usuario.


## Usuarios y permisos (0.8.0)

En la PC servidor, abrí Configuración → Usuarios y permisos o **Activar usuarios**. Creá el primer administrador con usuario y PIN de 6 a 12 dígitos. A partir de ese momento todas las terminales deben iniciar sesión. Actualizá todas las instalaciones para mostrar la nueva pantalla de acceso.

- **Administrador:** acceso completo, alta y edición de usuarios, restablecimiento de PIN, roles y desactivación; configuración, catálogo, descuentos, devoluciones y respaldos.
- **Cajero:** ventas y cobros, caja, clientes, comprobantes, pedidos, preparación y reservas. No administra usuarios, configuración, catálogo, descuentos ni devoluciones.
- **Mozo:** pedidos, preparación, reservas e impresión de comandas. No cobra, cancela pedidos ni consulta caja o historial de ventas.

Los permisos se comprueban en el servidor, también desde navegadores y apps instaladas conectadas. Cada sesión dura hasta ocho horas y se cierra al reiniciar el servidor, cerrar sesión o cambiar el PIN, rol o estado del usuario. El PIN se guarda con scrypt y sal aleatoria; nunca se devuelve al cliente. Los intentos incorrectos repetidos bloquean temporalmente el acceso. Debe quedar al menos un administrador activo. Otro administrador puede restablecer un PIN olvidado; no existe un PIN maestro de recuperación.

Las operaciones guardan el usuario responsable y se muestran las últimas 200 acciones en Usuarios y permisos. Los respaldos comerciales JSON no exportan cuentas, hashes de PIN, sesiones ni auditoría; restaurar conserva las cuentas existentes. Para trasladar toda la instalación, detené el servidor y respaldá la carpeta de datos completa. Las preferencias de conexión de una terminal cliente se gestionan localmente bajo su cuenta de Windows. La red continúa siendo HTTP para redes privadas de confianza.


## Impresión por sector (0.9.0)

En Configuración → Impresión, buscá las impresoras y asigná las de **Barra** y **Cocina**, con papel de 58 u 80 mm para cada una. Pueden compartir impresora: se enviarán dos comandas separadas. Las impresoras deben estar instaladas en Windows en la PC servidor, incluidas las conectadas por red. La impresora de comprobantes y precuentas sigue siendo independiente. Estas preferencias pertenecen al equipo y no se exportan en respaldos comerciales.

En Cafetería → Carta, asigná cada producto a su sector (Barra por defecto). Activá **Imprimir nuevos productos al enviarlos a barra / cocina** para imprimir al usar **Enviar nuevos a barra / cocina**. Solo se incluyen las líneas recién enviadas, con sus cantidades, adicionales e indicaciones; cada sector recibe exclusivamente sus productos. El sector queda registrado al agregar el producto al pedido.

Desde la comanda del pedido podés elegir Barra, Cocina o ambos y **Imprimir copia por sector**. La copia incluye los productos enviados no cancelados de ese sector y lleva la leyenda COPIA. No vuelve a enviar borradores. Las cancelaciones siguen notificándose en la pantalla Preparación, no generan automáticamente un papel de anulación.

Los trabajos se procesan uno por uno y el servidor elige el destino configurado. Si falta una impresora no se utiliza la de caja como sustituto. El historial reciente de impresión del pedido distingue trabajos en cola, enviando y sin confirmar. Una respuesta de Windows confirma entrada a la cola, no salida física del papel. Ante error, revisá la cola antes de generar una copia. Mantené abierta la terminal hasta completar el envío; las tareas de renderizado pendientes del navegador no sobreviven a su cierre. Actualizá servidor y terminales a la misma versión.

Validación: separación de sectores, lotes nuevos, exclusión de borradores y cancelados, conservación de indicaciones y adicionales, elección de impresora en servidor, papel por sector, repetición de trabajos y fallo de impresora. La salida física debe verificarse con las impresoras del negocio.


## Unir cuentas y dividir por comensal (0.10.0)

Dentro de un pedido abierto, **Unir cuentas** permite incorporar otra cuenta abierta a la actual. Se conservan cantidades, precios, adicionales, notas y estados de preparación. La cuenta de destino conserva su mesa; la de origen queda libre y el pedido anterior se consulta en el filtro **Cuentas unidas**. Se registra el origen de los productos. Solo se unen cuentas sin comprobantes registrados, con un máximo conjunto de 200 líneas y 100 personas. Una versión desactualizada desde otra PC se rechaza sin hacer una unión parcial.

**Dividir por comensal** permite nombrar personas y asignar a cada una cantidades enteras de cada producto. La suma debe coincidir con la cantidad pedida. Podés cambiar de persona en el selector y usar **Asignar lo restante a esta persona**. Al guardar aparece **Comensal a cobrar** en el pedido, con el saldo individual. Cada cobro utiliza el circuito habitual de caja y comprobantes, e identifica al comensal en el ticket. Los productos nuevos se asignan inicialmente a la primera persona y pueden repartirse desde el mismo diálogo.

Administradores y cajeros pueden unir y dividir cuentas. El mozo sigue gestionando pedidos. Las cantidades pagadas no pueden reasignarse ni cobrarse nuevamente. No se puede iniciar una división si ya hubo pagos sin comensal; resolvé ese saldo con la selección de cantidades habitual. Una factura pendiente bloquea nuevos cobros; un rechazo libera las cantidades. Homologación no paga la cuenta. La división es por consumo y unidades enteras, no por porcentajes ni fracciones de un producto compartido.

La distribución, los nombres y las uniones quedan en el servidor y en los respaldos comerciales. Actualizá todas las terminales para usar la nueva división.


## Apariencia y colores (0.10.1)

Configuración → Apariencia permite elegir Claro, Oscuro o Sistema con vistas previas y navegación mediante Tab y flechas. Sistema sigue los cambios de tema del equipo. Se corrigió la aplicación de las variables de color y la preferencia se aplica también al iniciar sesión.

El color de la app admite seis paletas y un color personalizado con selector o código hexadecimal. Botones, resaltados y superficies se adaptan al color elegido; la tonalidad se ajusta para conservar contraste en ambos temas. Restablecer verde recupera el color original. Las preferencias se guardan en este dispositivo y se sincronizan entre pestañas del mismo origen. Los tickets mantienen blanco y negro.


## Continuidad y recuperación (0.11.0)

En Configuración → Continuidad y recuperación se muestra la comprobación de integridad del último inicio, cierres inesperados, facturas pendientes, impresiones sin confirmar y estado de las copias. Un aviso en la barra superior lleva a esta vista cuando se detecta una interrupción o un fallo de respaldo. Marcar el aviso como revisado solo reconoce el aviso; no resuelve ni reenvía operaciones.

La app instalada supervisa el proceso local y permite hasta cinco reinicios automáticos por apertura, con espera progresiva. Guarda salida del servicio en `backend.log` dentro de la carpeta de datos. Al cerrar, solicita un cierre ordenado y espera hasta cinco segundos antes de terminar el proceso. Un cierre forzado durante una operación queda registrado para revisión al volver a iniciar. La reconexión consulta el estado; no reenvía ventas. En desarrollo sigue aplicándose el supervisor del comando utilizado, no el de la app instalada.

SQLite usa WAL y synchronous=FULL. Se ejecuta quick_check al iniciar; si falla, se detiene el arranque sin borrar o reemplazar la base. Los trabajos de impresión que estaban enviándose pasan a sin confirmar. Las facturas pendientes conservan su estado para consulta, sin emisión automática.

En Respaldos se puede configurar una segunda carpeta en otro disco o equipo. La copia principal se guarda primero; la secundaria se realiza fuera del hilo de atención de la app, con verificación de bytes y un límite de espera de 15 segundos. Un fallo de esa copia no elimina la principal. Las copias secundarias no tienen limpieza automática. Es necesario actualizar el panel para ver su resultado. Usá una carpeta local para la copia principal y un medio independiente para la secundaria.

**Probar recuperación de la última copia** valida integridad y estructura, reconstruye sus registros en SQLite en memoria y comprueba que coincidan. No toca la base activa, no imprime y no contacta a ARCA. Esto prueba el respaldo comercial, no las credenciales, usuarios, impresoras ni una recuperación completa del equipo.

Procedimiento operativo detallado: [CONTINUIDAD.md](CONTINUIDAD.md).


## 0.12.0 · Campos y formularios

- Controles compartidos con Tailwind y shadcn: Field, Label, Checkbox, Switch e InputGroup, además de Input, Textarea y NativeSelect.
- Etiquetas vinculadas a sus campos, indicadores de obligatoriedad, ayudas asociadas y estados de foco, error, deshabilitado y solo lectura.
- Búsquedas con icono y limpieza que devuelve el foco al campo; Enter para agregar productos conserva su comportamiento.
- Importes con moneda visible; se conservan los nombres de formulario, la validación nativa y los manejadores del teclado numérico de cobro.
- Claves con botón para mostrar/ocultar; observaciones de cocina y reservas admiten varias líneas.
- Preferencias con interruptores y selecciones con casillas Radix; los formularios siguen enviando los valores esperados por el servidor.

Validación: 29 pruebas, ESLint y compilación. Comprobación visual en una base temporal: guardar configuración con Switch/Checkbox, crear producto con centavos, limpiar búsqueda y mostrar/ocultar el campo de clave.
