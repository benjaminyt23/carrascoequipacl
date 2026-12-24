import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { emisorPredeterminado, referenciaDocumento, mensajeErrorDocumentos, validarEmisor, validarDocumento, EMISOR_DOCUMENTOS } from '../src/documentos-datos.js';

test('Emisor antiguo de documentos y configuración pasa a Maribel sin perder contactos ni alterar otras razones sociales',()=>{
  const anterior={nombre:'CARRASCO EQUIPAMIENTO',telefono:'+56946162090',correo:'contacto@example.com',rut:'RUT conservado',logo:'https://example.com/logo.png'};
  const corregido=validarEmisor(anterior);
  assert.equal(corregido.nombre,EMISOR_DOCUMENTOS.nombre);assert.equal(corregido.giro,EMISOR_DOCUMENTOS.giro);assert.equal(corregido.direccion,EMISOR_DOCUMENTOS.direccion);
  for(const k of ['telefono','correo','rut','logo'])assert.equal(corregido[k],anterior[k]);
  assert.equal(anterior.nombre,'CARRASCO EQUIPAMIENTO');
  assert.equal(emisorPredeterminado({},anterior).nombre,EMISOR_DOCUMENTOS.nombre);
  const distinto={nombre:'Otra razón social',giro:'Otro giro',direccion:'Otra dirección'};
  const validado=validarEmisor(distinto);for(const k of Object.keys(distinto))assert.equal(validado[k],distinto[k]);
  const documento={tipo:'cotizacion',fecha:'2026-12-23',cliente:'Cliente de prueba',emisor:anterior,items:[{descripcion:'Producto',cantidad:1,precio:50000}]};
  assert.equal(validarDocumento(documento).emisor.nombre,EMISOR_DOCUMENTOS.nombre);
  assert.equal(validarEmisor(corregido).nombre,EMISOR_DOCUMENTOS.nombre);
});

test('Solo pide el SQL pendiente y distingue permisos y errores ajenos a la numeración',()=>{
  const mensaje=mensajeErrorDocumentos({code:'42703',message:'column documentos_internos.numero does not exist'});
  assert.match(mensaje,/únicamente supabase\/numeracion-documentos.sql/);
  assert.ok(!mensaje.includes('después de documentos-internos'));
  assert.match(mensajeErrorDocumentos({code:'PGRST205',message:"Could not find the table public.configuracion_documentos"}),/configuración privada/);
  assert.match(mensajeErrorDocumentos({code:'42501',message:'permission denied'}),/cuenta administradora/);
  assert.equal(mensajeErrorDocumentos({code:'42703',message:'column otra_columna does not exist'}),'column otra_columna does not exist');
});

test('Referencia conserva el cero; emisor documental no modifica el nombre público',()=>{
  assert.equal(referenciaDocumento(0),'0');assert.equal(referenciaDocumento(1),'1');
  assert.equal(referenciaDocumento(0,true),'0 · BORRADOR');assert.equal(referenciaDocumento(null),'BORRADOR');
  const sitio={nombre_negocio:'Carrasco Equipamiento',telefono:'+56946162090'};
  const emisor=emisorPredeterminado(sitio);assert.equal(emisor.nombre,'MARIBEL ANDREA CHAVARRIA CABRERA');
  assert.equal(emisor.direccion,'BALMACEDA 3275 - LA SERENA');assert.equal(emisor.telefono,sitio.telefono);
  assert.equal(sitio.nombre_negocio,'Carrasco Equipamiento');
  assert.equal(emisorPredeterminado(sitio,{nombre:'Nombre personalizado'}).nombre,'Nombre personalizado');
});

test('Migración numera por fecha desde 0, preserva documentos y evita renumerar ediciones y reintentos',async()=>{
  const db=new PGlite(),admin='00000000-0000-4000-8000-000000000001';
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid; $$;
      grant usage on schema public,auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
      create table public.administradores(user_id uuid primary key);alter table public.administradores enable row level security;
      grant select on public.administradores to authenticated;create policy self on public.administradores for select to authenticated using(user_id=auth.uid());
      insert into public.administradores values('${admin}');`);
    await db.exec(await readFile(new URL('../supabase/documentos-internos.sql',import.meta.url),'utf8'));
    const viejo=crypto.randomUUID(),reciente=crypto.randomUUID();
    await db.query("insert into public.documentos_internos(id,tipo,datos,created_at) values($1,'cotizacion',$2,'2026-01-01'),($3,'guia',$4,'2026-02-01')",[viejo,'{"cliente":"Cliente anterior"}',reciente,'{"cliente":"Cliente reciente"}']);
    const antes=(await db.query('select id,datos from public.documentos_internos order by id')).rows;
    const sql=await readFile(new URL('../supabase/numeracion-documentos.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);
    assert.deepEqual((await db.query('select id,datos from public.documentos_internos order by id')).rows,antes);
    assert.deepEqual((await db.query('select numero from public.documentos_internos order by created_at')).rows.map(r=>Number(r.numero)),[0,1]);
    await db.exec(`select set_config('request.jwt.claim.sub','${admin}',false);set role authenticated;`);
    const nuevo=crypto.randomUUID();
    let r=await db.query("insert into public.documentos_internos(id,tipo,datos,numero) values($1,'cotizacion','{}',999) returning numero",[nuevo]);assert.equal(Number(r.rows[0].numero),2);
    r=await db.query('update public.documentos_internos set numero=900 where id=$1 returning numero',[nuevo]);assert.equal(Number(r.rows[0].numero),2);
    await db.query("insert into public.documentos_internos(id,tipo,datos) values($1,'cotizacion','{}') on conflict(id) do update set datos=excluded.datos",[nuevo]);
    r=await db.query("insert into public.documentos_internos(id,tipo,datos) values($1,'guia','{}') returning numero",[crypto.randomUUID()]);assert.equal(Number(r.rows[0].numero),3);
    await assert.rejects(db.exec('select * from public.contador_documentos'));
    assert.equal((await db.query('select datos from public.configuracion_documentos')).rows[0].datos.nombre,'MARIBEL ANDREA CHAVARRIA CABRERA');
    await db.exec("update public.configuracion_documentos set datos=jsonb_set(datos,'{telefono}','\"Teléfono actualizado\"');reset role;");
    await db.exec(sql);assert.equal((await db.query('select datos from public.configuracion_documentos')).rows[0].datos.telefono,'Teléfono actualizado');
    await db.exec("select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);set role authenticated;");
    assert.equal((await db.query('select * from public.configuracion_documentos')).rows.length,0);
    await assert.rejects(db.query("insert into public.documentos_internos(id,tipo,datos) values($1,'guia','{}')",[crypto.randomUUID()]));
    await db.exec('reset role;set role anon;');await assert.rejects(db.exec('select * from public.configuracion_documentos'));
  } finally {await db.close();}
});
