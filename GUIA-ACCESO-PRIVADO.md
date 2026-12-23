# Tu cuenta privada de administración

La URL `/admin` es accesible, pero solo una cuenta autenticada y autorizada puede editar. Ocultar la URL no protege los datos. La protección real es Auth más RLS en Supabase.

## Configuración necesaria en Supabase

1. Abre tu proyecto en Supabase. Debe estar activo para poder iniciar sesión.
2. En **Authentication > Users**, busca tu usuario por correo. Si no existe, elige **Add user > Create new user**, introduce tu correo y una contraseña exclusiva. Completa la confirmación del correo si corresponde. No compartas esa contraseña.
3. Copia el **User UID** de tu cuenta (identificador largo con guiones).
4. Abre `supabase/acceso-propietario.sql` en VS Code. Sustituye `REEMPLAZA-CON-TU-UUID` por ese UID, conservando las comillas.
5. Copia el archivo completo en **SQL Editor > New query** y pulsa **Run**. El script comprueba que el usuario exista antes de cambiar permisos. Autoriza solamente esa cuenta y retira a los demás de `administradores`; no elimina sus cuentas de Auth ni productos, páginas o fotos. Las políticas de lectura pública se conservan. No ejecutes este archivo con el UUID de otra persona.
6. Desactiva **Allow new users to sign up** en la configuración de Authentication si no necesitas registros públicos. Un registro por sí solo nunca debe otorgar administración.
7. Revisa también quién tiene acceso a tu organización/proyecto Supabase y al repositorio. Los propietarios del proyecto y las claves `service_role` tienen acceso privilegiado, independiente del panel. No uses esas claves en Vite ni las compartas.

No necesitas variables nuevas en Vercel. Mantén `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`; la clave pública no reemplaza Auth/RLS.

## Uso y prueba

- Reinicia `npm run dev` y abre `/admin`. Las sesiones permanentes antiguas ya no se reutilizan: entra con tu correo y contraseña.
- Abre `/admin` en una ventana de incógnito: debe aparecer el login, sin herramientas de edición.
- Con tu cuenta autorizada, comprueba que puedes editar y guardar un borrador.
- Con otra cuenta que no esté autorizada, el panel debe rechazar el acceso. Las consultas de escritura también quedan bloqueadas por RLS.
- Usa **Cerrar sesión** al terminar. La sesión nueva se guarda por pestaña, no permanentemente en localStorage. Los navegadores pueden restaurar pestañas y duplicarlas con su sesión; el cierre de sesión es la manera fiable de salir en un computador compartido.
- El catálogo público debe seguir leyendo productos sin iniciar sesión.

Los cambios locales no configuran tu cuenta en el servidor. Esta configuración del Dashboard y el SQL son necesarios; nunca se solicita tu contraseña desde el código del proyecto.
