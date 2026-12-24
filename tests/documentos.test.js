import test from 'node:test';
import assert from 'node:assert/strict';
import { validarDocumento } from '../src/documentos-datos.js';
import { generarPDFDocumento } from '../src/documentos-pdf.js';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const base={tipo:'cotizacion',fecha:'2026-12-23',cliente:'Cliente de prueba',items:[{descripcion:'Antivuelco L200',cantidad:2,precio:250000}]};
test('Documentos: importes CLP, IVA explícito y guía sin impuestos, sin modificar productos',()=>{
  const d=validarDocumento(base);assert.equal(d.total,500000);assert.equal(d.iva,0);
  assert.equal(validarDocumento({...base,agregar_iva:true}).total,595000);
  const guia=validarDocumento({...base,tipo:'guia',agregar_iva:true});assert.equal(guia.iva,0);
  assert.equal(base.items[0].precio,250000);
  for(const cambio of [{cliente:''},{items:[]},{items:[{descripcion:'X',cantidad:0,precio:10}]},{items:[{descripcion:'X',cantidad:1,precio:-1}]}]) assert.throws(()=>validarDocumento({...base,...cambio}));
});

test('Diseño comercial conserva emisor, localidad y códigos opcionales sin depender del SQL',async()=>{
  const entrada={...base,giro:'Servicios automotrices',comuna:'La Serena',ciudad:'La Serena',emisor:{nombre:'Carrasco Equipamiento',rut:'RUT de ejemplo',giro:'Accesorios automotrices',logo:'javascript:alert(1)'},items:[{...base.items[0],codigo:'ACC-001'}]};
  const d=validarDocumento(entrada);assert.equal(d.emisor.rut,'RUT de ejemplo');assert.equal(d.comuna,'La Serena');assert.equal(d.items[0].codigo,'ACC-001');
  const pdf=(await generarPDFDocumento(d,'DEMO')).output();assert.ok(pdf.includes('ACC-001'));assert.ok(pdf.includes('MONTO NETO')===false);assert.ok(!pdf.includes('Timbre'));
});
test('PDF largo pagina sin perder ítems; guía omite importes',async()=>{
  const items=Array.from({length:55},(_,n)=>({descripcion:`Accesorio ${n+1}: descripción con instalación para Mitsubishi L200 y compatibilidad indicada.`,cantidad:1,precio:1234567}));
  const pdf=await generarPDFDocumento({...base,items},'PRUEBA');
  assert.ok(pdf.getNumberOfPages()>2);
  const contenido=pdf.output();assert.ok(contenido.startsWith('%PDF-'));assert.ok(contenido.includes('Accesorio 55'));
  const guia=(await generarPDFDocumento({...base,tipo:'guia'},'GUIA-PRUEBA')).output();
  assert.ok(!guia.includes('TOTAL:'));assert.ok(!guia.includes('Unitario:'));
});
test('Historial Supabase solo administradores: anónimos y otras cuentas no acceden a clientes',async()=>{
  const db=new PGlite();const admin='00000000-0000-4000-8000-000000000001';
  try {
    await db.exec(`create role anon;create role authenticated;create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid; $$;
    grant usage on schema public,auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;
    create table public.administradores(user_id uuid primary key);alter table public.administradores enable row level security;
    grant select on public.administradores to authenticated;create policy self on public.administradores for select to authenticated using(user_id=auth.uid());
    insert into public.administradores values('${admin}');`);
    const sql=await readFile(new URL('../supabase/documentos-internos.sql',import.meta.url),'utf8');await db.exec(sql);await db.exec(sql);
    await db.exec(`select set_config('request.jwt.claim.sub','${admin}',false);set role authenticated;`);
    const id=crypto.randomUUID();await db.query('insert into public.documentos_internos(id,tipo,datos) values($1,$2,$3)',[id,'cotizacion',JSON.stringify(base)]);
    assert.equal((await db.query('select * from public.documentos_internos')).rows.length,1);
    await db.exec("reset role;select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);set role authenticated;");
    assert.equal((await db.query('select * from public.documentos_internos')).rows.length,0);
    await assert.rejects(db.query('insert into public.documentos_internos(id,tipo,datos) values($1,$2,$3)',[crypto.randomUUID(),'guia','{}']));
    assert.equal((await db.query('update public.documentos_internos set datos=\'{}\' returning id')).rows.length,0);
    await db.exec('reset role;set role anon;');await assert.rejects(db.exec('select * from public.documentos_internos'));
  } finally {await db.close();}
});
