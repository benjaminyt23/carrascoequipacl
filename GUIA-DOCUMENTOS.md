# Editar web y documentos internos

El administrador tiene dos áreas: **Editar web**, que conserva productos y el constructor de páginas, y **Cotizaciones y documentos**. Ambas requieren tu usuario administrador. El botón Cerrar sesión sigue disponible en las dos áreas.

## Un único paso en Supabase

Abre `supabase/documentos-internos.sql`, copia todo en **Supabase > SQL Editor > New query** y pulsa **Run**. No tienes que reemplazar ningún UUID. Es necesario tener la tabla `administradores` configurada como antes.

Se crea `documentos_internos` con `id`, `tipo`, `datos`, `created_at` y `updated_at`. Los datos del cliente, emisor e ítems se guardan en JSON. Sus políticas RLS permiten acceder solo a administradores autenticados. No modifica productos, stock, imágenes, páginas ni las políticas existentes. No se agregan variables de entorno.

## Crear y descargar

1. Entra a `/admin` con tu cuenta y selecciona **Cotizaciones y documentos**.
2. Elige **Cotización** o **Guía de despacho interna**.
3. Completa fecha y cliente; agrega RUT, contacto, destino y transporte cuando corresponda.
4. Elige productos y pulsa **Agregar producto**. Se copian descripción y precio actual de Supabase. Puedes modificar el precio para el documento sin modificar el producto original. Para trabajos especiales usa **Agregar servicio / ítem manual**. Los servicios manuales no se crean en el catálogo.
5. Ajusta cantidades enteras. Agrega condiciones, vigencia u observaciones. La cotización muestra total en CLP. Solo marca **Agregar IVA 19%** si ingresaste precios netos; por defecto no se vuelve a sumar IVA.
6. Pulsa **Guardar documento**, después **Descargar PDF**. Sin guardar, o con modificaciones pendientes, el PDF se identifica como **BORRADOR**. La guía muestra cantidades, destino y espacio para firma; omite importes.
7. En **Historial privado**, usa **Abrir** para editar o descargar otra copia. La lista muestra los últimos 100 documentos actualizados; la base conserva los anteriores. No existe eliminación en esta primera versión.

El emisor se completa desde Configuración del sitio al preparar un documento nuevo. Abre **Datos del negocio que aparecerán en el PDF** para revisar nombre, RUT, giro, dirección, correo, teléfono y URL del logo. Los cambios se aplican a ese documento; no modifican la web. El logo admite imágenes HTTPS PNG/JPEG/WEBP de hasta 5 MB cuyo servidor permita la descarga desde el navegador (CORS). Si no carga, aparece una marca textual CE. No se recorta el logo: conserva sus proporciones.

Al guardar queda una copia del emisor y sus datos; editar después la configuración del sitio no altera automáticamente documentos anteriores. Se guarda la URL del logo, no sus bytes: si se elimina la imagen externa, no podrá reproducirse al volver a descargar el PDF. El cliente puede tener giro, comuna y ciudad. Cada ítem tiene código opcional editable; no se completa automáticamente con el SKU interno del catálogo.

El PDF usa un diseño comercial blanco con marco, identificación del negocio a la izquierda, recuadro rojo de documento y referencia a la derecha, ficha del cliente, tabla de código/descripción/cantidad/precio/valor, totales alineados y condiciones. Las páginas adicionales repiten la identificación y los títulos de la tabla. No incluye timbres electrónicos ni números del SII.

Cada documento tiene un UUID y una referencia interna abreviada, no un folio fiscal. Los PDF se generan en el navegador al descargarlos; no se guardan archivos PDF en Supabase Storage ni en GitHub. El historial guarda los datos para volver a generarlos. No se crean enlaces públicos a los datos de clientes.

**Son documentos internos. Las guías no son DTE, no están conectadas al SII y no reemplazan documentos tributarios oficiales.** No se envían correos, mensajes ni documentos automáticamente. Tampoco se descuenta stock.

## Probarlo

Ejecuta `npm run dev`. En una cotización de prueba agrega dos unidades de $10.000: total $20.000 sin desglose, o $23.800 al agregar IVA. Guarda, descarga, abre otro documento y vuelve al anterior desde el historial. Prueba también la guía interna. Abre `/admin` en incógnito para comprobar que requiere iniciar sesión.

Las pruebas automáticas verifican los cálculos, los PDF de varias páginas y que visitantes u otras cuentas no puedan leer ni escribir documentos. Estas pruebas usan una base local temporal y no tus clientes reales.

## Archivos

- `src/documentos-admin.js`: formulario e historial.
- `src/documentos-datos.js`: validaciones y cálculos.
- `src/documentos-pdf.js`: diseño y descarga del PDF.
- `src/sitio-admin.js`: separación de áreas.
- `src/identidad.css`: diseño adaptable del formulario.
- `supabase/documentos-internos.sql`: tabla privada y RLS.
- `tests/documentos.test.js`: cálculos, PDF y permisos.
- `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`: dependencia jsPDF y configuración de instalación.
- `.gitignore`: excluye PDF e imágenes temporales de las comprobaciones.

Se instaló `jspdf`, que se carga al generar el PDF, sin añadirlo a la carga inicial del catálogo público. No se habilitaron scripts de instalación de core-js; no son necesarios para generar estos documentos.
