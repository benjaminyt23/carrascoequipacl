-- Nuevo archivo: ejecutar completo en SQL Editor. No modifica tablas existentes.
begin;
create table if not exists public.documentos_internos (
  id uuid primary key,
  tipo text not null check(tipo in ('cotizacion','guia')),
  datos jsonb not null check(jsonb_typeof(datos)='object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.documentos_internos enable row level security;
revoke all on public.documentos_internos from public,anon,authenticated;
grant select,insert,update on public.documentos_internos to authenticated;
drop policy if exists "documentos acceso admin" on public.documentos_internos;
create policy "documentos acceso admin" on public.documentos_internos for all to authenticated
using(exists(select 1 from public.administradores where user_id=(select auth.uid())))
with check(exists(select 1 from public.administradores where user_id=(select auth.uid())));
-- Una política permisiva agregada por error tampoco autoriza a terceros.
drop policy if exists "documentos barrera admin" on public.documentos_internos;
create policy "documentos barrera admin" on public.documentos_internos as restrictive for all to authenticated
using(exists(select 1 from public.administradores where user_id=(select auth.uid())))
with check(exists(select 1 from public.administradores where user_id=(select auth.uid())));
commit;
