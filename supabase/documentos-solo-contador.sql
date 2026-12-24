-- Ejecuta este archivo completo. No borra documentos anteriores ni productos.
-- Desde esta versión solo se reserva un número; los PDF se generan localmente.
begin;
do $$ declare t text; begin
  foreach t in array array['documentos_internos','configuracion_documentos'] loop
    if to_regclass('public.'||t) is not null then
      execute format('lock table public.%I in access exclusive mode',t);
    end if;
  end loop;
end $$;
create table if not exists public.contador_documentos (
  id integer primary key check(id=1),
  siguiente bigint not null check(siguiente>=1)
);
alter table public.contador_documentos enable row level security;
revoke all on public.contador_documentos from public,anon,authenticated;

-- Continúa la serie existente, sin reutilizar números de documentos anteriores.
do $$
declare inicio bigint:=1; t text;
begin
  if exists(select 1 from information_schema.columns where table_schema='public' and table_name='documentos_internos' and column_name='numero') then
    select greatest(coalesce(max(numero)+1,1),1) into inicio from public.documentos_internos;
  end if;
  insert into public.contador_documentos(id,siguiente) values(1,inicio)
  on conflict(id) do update set siguiente=greatest(public.contador_documentos.siguiente,excluded.siguiente,1);

  -- Bloquea también las pestañas antiguas que todavía intenten guardar documentos.
  foreach t in array array['documentos_internos','configuracion_documentos'] loop
    if to_regclass('public.'||t) is null then continue;end if;
    execute format('revoke insert,update,delete,truncate on public.%I from public,anon,authenticated',t);
    execute format('drop policy if exists "solo pdf no insertar" on public.%I',t);
    execute format('create policy "solo pdf no insertar" on public.%I as restrictive for insert to anon,authenticated with check(false)',t);
    execute format('drop policy if exists "solo pdf no editar" on public.%I',t);
    execute format('create policy "solo pdf no editar" on public.%I as restrictive for update to anon,authenticated using(false) with check(false)',t);
    execute format('drop policy if exists "solo pdf no eliminar" on public.%I',t);
    execute format('create policy "solo pdf no eliminar" on public.%I as restrictive for delete to anon,authenticated using(false)',t);
  end loop;
end $$;

create or replace function public.reservar_numero_documento()
returns text language plpgsql security definer set search_path=''
as $$
declare numero bigint;
begin
  if auth.uid() is null or not exists(select 1 from public.administradores where user_id=auth.uid()) then
    raise exception 'Solo administradores pueden reservar números.' using errcode='42501';
  end if;
  update public.contador_documentos set siguiente=siguiente+1 where id=1
  returning siguiente-1 into numero;
  if numero is null then raise exception 'Contador de documentos no configurado.';end if;
  return numero::text;
end;
$$;
revoke all on function public.reservar_numero_documento() from public,anon;
grant execute on function public.reservar_numero_documento() to authenticated;
notify pgrst,'reload schema';
commit;
