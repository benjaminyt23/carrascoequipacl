-- Ejecutar completo DESPUÉS de documentos-internos.sql. No necesita reemplazos.
-- Conserva documentos y productos. Agrega números internos globales desde 0.
begin;
lock table public.documentos_internos in access exclusive mode;
alter table public.documentos_internos add column if not exists numero bigint;

-- Asigna números a documentos anteriores en orden de creación, sin tocar su JSON.
with base as (select coalesce(max(numero)+1,0) as primero from public.documentos_internos),
pendientes as (select id,row_number() over(order by created_at,id)-1 as posicion from public.documentos_internos where numero is null)
update public.documentos_internos d set numero=base.primero+pendientes.posicion
from pendientes,base where d.id=pendientes.id;
alter table public.documentos_internos alter column numero set not null;
create unique index if not exists documentos_numero_unico on public.documentos_internos(numero);

-- Contador transaccional: el navegador no puede leerlo ni cambiarlo.
create table if not exists public.contador_documentos (
  id integer primary key check(id=1),
  siguiente bigint not null check(siguiente>=0)
);
alter table public.contador_documentos enable row level security;
revoke all on public.contador_documentos from public,anon,authenticated;
insert into public.contador_documentos(id,siguiente)
select 1,coalesce(max(numero)+1,0) from public.documentos_internos
on conflict(id) do update set siguiente=greatest(public.contador_documentos.siguiente,excluded.siguiente);

create or replace function public.asignar_numero_documento()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
  if TG_OP='UPDATE' then
    NEW.numero:=OLD.numero;
  else
    -- Conserva el número si un cliente anterior reintenta un upsert del mismo ID.
    select d.numero into NEW.numero from public.documentos_internos d where d.id=NEW.id;
    if NEW.numero is null then
      update public.contador_documentos set siguiente=siguiente+1 where id=1
      returning siguiente-1 into NEW.numero;
      if NEW.numero is null then raise exception 'Contador de documentos no configurado'; end if;
    end if;
  end if;
  return NEW;
end;
$$;
revoke all on function public.asignar_numero_documento() from public,anon,authenticated;
drop trigger if exists documentos_numero_automatico on public.documentos_internos;
create trigger documentos_numero_automatico before insert or update on public.documentos_internos
for each row execute function public.asignar_numero_documento();

-- Emisor privado de documentos; no cambia la marca ni el contacto de la web.
create table if not exists public.configuracion_documentos (
  id integer primary key check(id=1),
  datos jsonb not null check(jsonb_typeof(datos)='object')
);
alter table public.configuracion_documentos enable row level security;
revoke all on public.configuracion_documentos from public,anon,authenticated;
grant select,insert,update on public.configuracion_documentos to authenticated;
drop policy if exists "emisor documentos admin" on public.configuracion_documentos;
create policy "emisor documentos admin" on public.configuracion_documentos for all to authenticated
using(exists(select 1 from public.administradores where user_id=(select auth.uid())))
with check(exists(select 1 from public.administradores where user_id=(select auth.uid())));
drop policy if exists "emisor documentos barrera" on public.configuracion_documentos;
create policy "emisor documentos barrera" on public.configuracion_documentos as restrictive for all to authenticated
using(exists(select 1 from public.administradores where user_id=(select auth.uid())))
with check(exists(select 1 from public.administradores where user_id=(select auth.uid())));
insert into public.configuracion_documentos(id,datos) values(1,
  '{"nombre":"MARIBEL ANDREA CHAVARRIA CABRERA","giro":"COMPRA Y VENTA E INSTALACIONES DE ALARMAS Y ACCESORIOS DE AUTO","direccion":"BALMACEDA 3275 - LA SERENA"}'::jsonb)
on conflict(id) do nothing;
commit;
