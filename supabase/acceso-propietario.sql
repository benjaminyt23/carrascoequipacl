-- Ejecuta en SQL Editor con tu cuenta propietaria del proyecto.
-- PRIMERO: sustituye REEMPLAZA-CON-TU-UUID por el User UID de Authentication > Users.
-- Conserva productos, páginas, fotos y las políticas de lectura existentes.
-- Autoriza SOLO a ese usuario: revoca los permisos de los demás administradores.
begin;

do $$
declare
  propietario uuid := 'REEMPLAZA-CON-TU-UUID';
begin
  if not exists(select 1 from auth.users where id=propietario) then
    raise exception 'Primero crea tu usuario en Authentication > Users y copia su UID.';
  end if;
  insert into public.administradores(user_id) values(propietario) on conflict do nothing;
  delete from public.administradores where user_id<>propietario;
end $$;

alter table public.administradores enable row level security;
revoke all on public.administradores from public, anon, authenticated;
grant select on public.administradores to authenticated;

-- No se pueden crear administradores desde la web, aunque exista otra política permisiva.
drop policy if exists "acceso no alta administradores" on public.administradores;
create policy "acceso no alta administradores" on public.administradores
as restrictive for insert to anon, authenticated with check(false);
drop policy if exists "acceso no modificar administradores" on public.administradores;
create policy "acceso no modificar administradores" on public.administradores
as restrictive for update to anon, authenticated using(false) with check(false);
drop policy if exists "acceso no borrar administradores" on public.administradores;
create policy "acceso no borrar administradores" on public.administradores
as restrictive for delete to anon, authenticated using(false);

create or replace function public.acceso_es_propietario()
returns boolean language sql stable security definer set search_path=''
as $$ select exists(select 1 from public.administradores where user_id=(select auth.uid())); $$;
revoke all on function public.acceso_es_propietario() from public;
grant execute on function public.acceso_es_propietario() to anon, authenticated;

-- Estas barreras se combinan con las políticas actuales: no habilitan nuevos permisos.
-- FOR SELECT no se modifica, para mantener el catálogo y la web públicos.
do $$
declare t text;
begin
  foreach t in array array['productos','configuracion_sitio','bloques_sitio','menu_sitio','paginas','bloques_pagina','paginas_publicadas'] loop
    if to_regclass('public.'||t) is null then continue; end if;
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke truncate on public.%I from public, anon, authenticated',t);
    execute format('drop policy if exists "acceso propietario insertar" on public.%I',t);
    execute format('create policy "acceso propietario insertar" on public.%I as restrictive for insert to anon, authenticated with check(public.acceso_es_propietario())',t);
    execute format('drop policy if exists "acceso propietario editar" on public.%I',t);
    execute format('create policy "acceso propietario editar" on public.%I as restrictive for update to anon, authenticated using(public.acceso_es_propietario()) with check(public.acceso_es_propietario())',t);
    execute format('drop policy if exists "acceso propietario eliminar" on public.%I',t);
    execute format('create policy "acceso propietario eliminar" on public.%I as restrictive for delete to anon, authenticated using(public.acceso_es_propietario())',t);
  end loop;
end $$;

-- También cubre las fotos del bucket productos sin modificar otros buckets.
drop policy if exists "acceso propietario subir fotos" on storage.objects;
create policy "acceso propietario subir fotos" on storage.objects as restrictive
for insert to anon, authenticated with check(bucket_id<>'productos' or public.acceso_es_propietario());
drop policy if exists "acceso propietario editar fotos" on storage.objects;
create policy "acceso propietario editar fotos" on storage.objects as restrictive
for update to anon, authenticated using(bucket_id<>'productos' or public.acceso_es_propietario())
with check(bucket_id<>'productos' or public.acceso_es_propietario());
drop policy if exists "acceso propietario borrar fotos" on storage.objects;
create policy "acceso propietario borrar fotos" on storage.objects as restrictive
for delete to anon, authenticated using(bucket_id<>'productos' or public.acceso_es_propietario());

commit;
