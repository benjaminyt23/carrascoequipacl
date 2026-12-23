import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('Solo el propietario escribe, incluso con políticas antiguas abiertas; el catálogo sigue público',async()=>{
  const db=new PGlite();
  const propietario='00000000-0000-4000-8000-000000000001';
  const otro='00000000-0000-4000-8000-000000000002';
  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid; $$;
      grant usage on schema public,auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;
      insert into auth.users values('${propietario}'),('${otro}');
      create table public.administradores(user_id uuid primary key references auth.users);
      insert into public.administradores values('${otro}');
      alter table public.administradores enable row level security;
      create policy self on public.administradores for select to authenticated using(user_id=auth.uid());
      create schema storage; create table storage.objects(id integer primary key,bucket_id text);
      grant usage on schema storage to anon,authenticated;
      grant all on storage.objects to anon,authenticated;
      alter table storage.objects enable row level security;
      create policy antigua on storage.objects for all to anon,authenticated using(true) with check(true);`);
    const tablas=['productos','configuracion_sitio','bloques_sitio','menu_sitio','paginas','bloques_pagina','paginas_publicadas'];
    for(const t of tablas) await db.exec(`create table public.${t}(id integer primary key,valor text); insert into public.${t} values(1,'Conservado'); grant all on public.${t} to anon,authenticated; alter table public.${t} enable row level security; create policy antigua on public.${t} for all to anon,authenticated using(true) with check(true);`);
    const sql=(await readFile(new URL('../supabase/acceso-propietario.sql',import.meta.url),'utf8')).replaceAll('REEMPLAZA-CON-TU-UUID',propietario);
    await db.exec(sql); await db.exec(sql);
    assert.deepEqual((await db.query('select user_id from public.administradores')).rows,[{user_id:propietario}]);
    async function rol(nombre,usuario='') {
      await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[usuario]);await db.exec('set role '+nombre);
    }
    for(const [nombre,uid] of [['anon',''],['authenticated',otro]]) {
      await rol(nombre,uid);
      for(const t of tablas) {
        assert.equal((await db.query(`select valor from public.${t}`)).rows[0].valor,'Conservado');
        await assert.rejects(db.exec(`insert into public.${t} values(2,'No permitido')`));
        assert.equal((await db.query(`update public.${t} set valor='No permitido' returning id`)).rows.length,0);
        assert.equal((await db.query(`delete from public.${t} returning id`)).rows.length,0);
        await assert.rejects(db.exec(`truncate public.${t}`));
      }
      await assert.rejects(db.exec(`insert into public.administradores values('${otro}')`));
      await assert.rejects(db.exec("insert into storage.objects values(1,'productos')"));
    }
    await rol('authenticated',propietario);
    await db.exec("update public.productos set valor='Editado por propietario'; insert into storage.objects values(1,'productos');");
    assert.equal((await db.query('select valor from public.productos')).rows[0].valor,'Editado por propietario');
    // Los permisos de otros buckets no se modifican.
    await rol('authenticated',otro);
    await db.exec("insert into storage.objects values(2,'otro-bucket')");
  } finally {await db.close();}
});
