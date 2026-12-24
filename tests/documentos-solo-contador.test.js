import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { solicitarNumeroDocumento } from '../src/documentos-datos.js';
import { generarPDFDocumento } from '../src/documentos-pdf.js';

test('La reserva solo llama al contador, sin enviar datos de clientes o documentos',async()=>{
  const llamadas=[];
  const cliente={rpc:async(...args)=>{llamadas.push(args);return{data:'12',error:null};},from:()=>{throw new Error('No se deben consultar ni guardar documentos.');}};
  assert.equal(await solicitarNumeroDocumento(cliente),'12');
  assert.deepEqual(llamadas,[['reservar_numero_documento']]);
  await assert.rejects(solicitarNumeroDocumento({rpc:async()=>({data:null,error:null})}),/válido/);
  let reservas=0;
  const pdf=await generarPDFDocumento({tipo:'cotizacion',cliente:'Prueba local',fecha:'2026-12-23',items:[{descripcion:'Accesorio',precio:10000,cantidad:1}]},async()=>{reservas++;return '12';});
  assert.equal(reservas,1);assert.match(pdf.output(),/REF\. INTERNA/);
  await assert.rejects(generarPDFDocumento({tipo:'cotizacion'},async()=>{reservas++;return '13';}));
  assert.equal(reservas,1);
});

async function preparar(db){
  await db.exec(`create role anon;create role authenticated;create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid; $$;
    grant usage on schema public,auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
    create table public.administradores(user_id uuid primary key);alter table public.administradores enable row level security;
    grant select on public.administradores to authenticated;create policy self on public.administradores for select to authenticated using(user_id=auth.uid());
    insert into public.administradores values('00000000-0000-4000-8000-000000000001');`);
}
async function rol(db,nombre,uid=''){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role '+nombre);}
const admin='00000000-0000-4000-8000-000000000001';
const leer=nombre=>readFile(new URL('../supabase/'+nombre,import.meta.url),'utf8');

test('Contador nuevo comienza en 1 y solo administradores pueden reservarlo',async()=>{
  const db=new PGlite();try{
    await preparar(db);await db.exec(await leer('documentos-solo-contador.sql'));
    await rol(db,'anon');await assert.rejects(db.exec('select public.reservar_numero_documento()'));
    await rol(db,'authenticated','00000000-0000-4000-8000-000000000002');await assert.rejects(db.exec('select public.reservar_numero_documento()'));
    await rol(db,'authenticated',admin);
    assert.equal((await db.query('select public.reservar_numero_documento() n')).rows[0].n,'1');
    assert.equal((await db.query('select public.reservar_numero_documento() n')).rows[0].n,'2');
    await assert.rejects(db.exec('select * from public.contador_documentos'));
    await rol(db,'postgres');
    assert.equal((await db.query("select to_regclass('public.documentos_internos') t")).rows[0].t,null);
  }finally{await db.close();}
});

test('Continúa la serie sin guardar documentos, bloquea clientes antiguos y conserva los datos anteriores',async()=>{
  const db=new PGlite();try{
    await preparar(db);await db.exec(await leer('documentos-internos.sql'));await db.exec(await leer('numeracion-documentos.sql'));
    await rol(db,'authenticated',admin);
    await db.query("insert into public.documentos_internos(id,tipo,datos) values($1,'cotizacion',$2)",[crypto.randomUUID(),'{"cliente":"Anterior conservado"}']);
    await rol(db,'postgres');
    const anteriores=(await db.query('select * from public.documentos_internos')).rows;
    const sql=await leer('documentos-solo-contador.sql');await db.exec(sql);await db.exec(sql);
    await rol(db,'authenticated',admin);
    assert.equal((await db.query('select public.reservar_numero_documento() n')).rows[0].n,'1');
    assert.equal((await db.query('select public.reservar_numero_documento() n')).rows[0].n,'2');
    await assert.rejects(db.query("insert into public.documentos_internos(id,tipo,datos) values($1,'guia','{}')",[crypto.randomUUID()]));
    await assert.rejects(db.exec("update public.documentos_internos set datos='{}'"));
    await assert.rejects(db.exec("update public.configuracion_documentos set datos='{}'"));
    await rol(db,'postgres');
    assert.deepEqual((await db.query('select * from public.documentos_internos')).rows,anteriores);
    await db.exec(sql);await rol(db,'authenticated',admin);
    assert.equal((await db.query('select public.reservar_numero_documento() n')).rows[0].n,'3');
  }finally{await db.close();}
});
