# Cotizaciones y guías: solo PDF y contador

## Qué se guarda

La versión actual **no guarda clientes, cotizaciones, guías, ítems ni PDF en Supabase**. El formulario existe solamente en la memoria de la pestaña. No usa localStorage ni sessionStorage para guardar documentos. El PDF se genera en tu navegador y se descarga a tu dispositivo.

En Supabase solo se actualiza `contador_documentos.siguiente` mediante la función privada `reservar_numero_documento()`. La llamada no envía datos del cliente, productos, importes ni el contenido del PDF. Solo administradores autenticados pueden reservar números.

El catálogo y la configuración pública del sitio siguen funcionando como antes. El documento puede copiar un producto y su precio actual sin modificar el catálogo ni descontar stock.

## SQL que debes ejecutar ahora

1. Abre **supabase/documentos-solo-contador.sql**.
2. Copia el archivo completo en **Supabase > SQL Editor > New query**.
3. Pulsa **Run**. No reemplaces ningún UUID ni otro dato.

No necesitas ejecutar nuevamente los SQL antiguos de documentos. La migración nueva conserva los documentos que ya existían, pero bloquea nuevas escrituras en `documentos_internos` y `configuracion_documentos`, incluso desde pestañas de versiones anteriores. No borra esos registros ni cambia las políticas de productos o páginas. El panel ya no muestra historial.

Si ya había números utilizados, el contador continúa desde el siguiente. En una instalación nueva comienza en **1**, después **2**, **3**… Volver a ejecutar este SQL no reinicia la serie. Solo es necesario mantener la tabla `administradores` que ya usa tu proyecto.

## Cómo usarlo

1. Entra a `/admin` y abre **Cotizaciones y documentos**.
2. Elige cotización o guía interna, completa fecha y cliente.
3. Agrega productos del catálogo o ítems manuales; ajusta cantidades y precios.
4. Completa destino, contacto, observaciones o condiciones cuando corresponda.
5. Marca **Agregar IVA 19%** solo si los precios ingresados son netos. Por defecto no se suma de nuevo.
6. Pulsa **Generar y descargar PDF** y comprueba tus descargas.

No hay botón Guardar ni historial. Una descarga repetida del mismo formulario, sin cambios, conserva su número. Modificar el documento o pulsar **Nuevo documento** hace que se reserve un número nuevo en la siguiente descarga.

Al cerrar o actualizar la pestaña se pierde el formulario. El navegador muestra un aviso si hay cambios pendientes de descargar. Conserva los PDF descargados: no hay una copia del documento en el panel para recuperarlo.

Los números reservados no se reutilizan. Si cancelas la descarga, se cierra la pestaña o falla la conexión después de reservar un número, puede quedar un salto en la serie. No se guardan identificadores de clientes ni documentos para hacer seguimiento de esas reservas.

## Emisor y diseño

El emisor predeterminado sigue siendo **MARIBEL ANDREA CHAVARRIA CABRERA**, giro **COMPRA Y VENTA E INSTALACIONES DE ALARMAS Y ACCESORIOS DE AUTO**, dirección **BALMACEDA 3275 - LA SERENA**. El teléfono, correo y logo se completan desde la configuración pública del sitio cuando estén disponibles.

Puedes ajustar los campos del emisor para ese PDF; no se guardan en Supabase. El RUT del emisor es opcional. El logo usa una URL HTTPS PNG/JPEG/WEBP de hasta 5 MB; si no carga se muestra la marca textual CE. El PDF mantiene recuadros, tabla, totales y condiciones. No incluye el texto ni la numeración de página que se retiraron del pie.

Las guías siguen siendo documentos internos; no se conectan al SII ni se emiten DTE. No se envían mensajes, correos ni archivos automáticamente.

## Comprobaciones

Las pruebas verifican que la llamada al servidor no envíe contenido del documento, que el contador solo permita administradores, que no se guarden documentos nuevos y que los datos anteriores permanezcan intactos. También se verifican cálculos y generación de PDF. Las pruebas usan bases locales temporales.

Para verlo localmente: `npm run dev`, entra a `/admin` y genera una cotización de prueba. Al abrir la sección ya no se consultan las tablas del historial ni la configuración privada del emisor.

## Archivos de esta versión

- `src/documentos-admin.js`: formulario local y descarga, sin historial ni guardado.
- `src/documentos-datos.js`: cálculos, emisor y llamada al contador sin datos del documento.
- `src/documentos-pdf.js`: PDF cargado con el administrador, sin descarga tardía del módulo al pulsar el botón.
- `supabase/documentos-solo-contador.sql`: contador privado, RPC y bloqueo de escrituras antiguas.
- `tests/documentos-solo-contador.test.js`: privacidad y permisos del nuevo flujo.

Los SQL de versiones anteriores se conservan como referencia. No hay dependencias ni variables de entorno nuevas.
