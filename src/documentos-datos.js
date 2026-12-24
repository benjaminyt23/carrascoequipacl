export const dineroDocumento=n=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
const texto=(v,max=500)=>String(v??'').trim().slice(0,max);
export async function solicitarNumeroDocumento(cliente) {
  // No envía cliente, ítems, importes ni contenido del PDF.
  const {data,error}=await cliente.rpc('reservar_numero_documento');
  if(error)throw error;
  if(!/^[1-9]\d*$/.test(String(data)))throw new Error('Supabase no devolvió un número de documento válido.');
  return String(data);
}
export function mensajeErrorDocumentos(error) {
  const mensaje=String(error?.message||'');
  if(error?.code==='PGRST202'||/reservar_numero_documento|Contador de documentos no configurado/.test(mensaje)) return 'Falta activar el contador. Ejecuta únicamente supabase/documentos-solo-contador.sql en SQL Editor; no se guardará el documento.';
  if(['42703','PGRST204'].includes(error?.code)&&/numero/i.test(mensaje)) return 'La numeración todavía no está activada en Supabase: falta la columna numero. Ejecuta únicamente supabase/numeracion-documentos.sql, completo, en SQL Editor.';
  if(['42P01','PGRST205'].includes(error?.code)&&/configuracion_documentos/i.test(mensaje)) return 'Falta la configuración privada del emisor en Supabase. La crea supabase/numeracion-documentos.sql. No necesitas repetir documentos-internos.sql.';
  if(['42P01','PGRST205'].includes(error?.code)&&/documentos_internos/i.test(mensaje)) return 'Todavía no existe el historial de documentos. Ejecuta documentos-internos.sql y después numeracion-documentos.sql en SQL Editor.';
  if(error?.code==='42501') return 'Tu cuenta no tiene permiso para esta operación. Vuelve a iniciar sesión con tu cuenta administradora.';
  return mensaje||'No se pudo completar la operación. Comprueba tu conexión y vuelve a intentarlo.';
}
export const EMISOR_DOCUMENTOS={nombre:'MARIBEL ANDREA CHAVARRIA CABRERA',rut:'14.607.066-3',correo:'antoniocarrasco490@gmail.com',giro:'COMPRA Y VENTA E INSTALACIONES DE ALARMAS Y ACCESORIOS DE AUTO',direccion:'BALMACEDA 3275 - LA SERENA'};
export function validarEmisor(datos={}) {
  const nombre=texto(datos.nombre,180);
  const normalizado=nombre.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
  // Corrige las copias antiguas que usaban la marca pública como razón social.
  const antiguo=!nombre||['CARRASCOEQUIPAMIENTO','CARRASCOEQUIPA','CARRASCOEQUIPAACCESORIOS'].includes(normalizado);
  const maribel=antiguo||normalizado==='MARIBELANDREACHAVARRIACABRERA';
  return {nombre:antiguo?EMISOR_DOCUMENTOS.nombre:nombre,rut:texto(datos.rut,30),giro:antiguo?EMISOR_DOCUMENTOS.giro:texto(datos.giro,180)||(maribel?EMISOR_DOCUMENTOS.giro:''),logo:texto(datos.logo,2000),direccion:antiguo?EMISOR_DOCUMENTOS.direccion:texto(datos.direccion,300)||(maribel?EMISOR_DOCUMENTOS.direccion:''),telefono:texto(datos.telefono,60),correo:texto(datos.correo,180)};
}
export function emisorPredeterminado(sitio={},guardado={}) {return validarEmisor({telefono:sitio.telefono,correo:sitio.correo,logo:sitio.logo,...EMISOR_DOCUMENTOS,...guardado});}
export function referenciaDocumento(numero,borrador=false) {
  if(numero===null||numero===undefined||!/^(0|[1-9]\d*)$/.test(String(numero))) return 'BORRADOR';
  return String(numero)+(borrador?' · BORRADOR':'');
}
export function validarDocumento(datos) {
  if(!['cotizacion','guia'].includes(datos.tipo)) throw new Error('Selecciona el tipo de documento.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(datos.fecha)||!Number.isFinite(Date.parse(datos.fecha))||new Date(datos.fecha).toISOString().slice(0,10)!==datos.fecha) throw new Error('Completa una fecha válida.');
  const cliente=texto(datos.cliente,180);
  if(!cliente) throw new Error('Completa el nombre del cliente.');
  if(!Array.isArray(datos.items)||!datos.items.length||datos.items.length>100) throw new Error('Agrega entre 1 y 100 ítems.');
  const items=datos.items.map(i=>{
    const descripcion=texto(i.descripcion,700),cantidad=Number(i.cantidad),precio=Number(i.precio);
    if(!descripcion||!Number.isInteger(cantidad)||cantidad<1||cantidad>100000||!Number.isSafeInteger(precio)||precio<0||precio>1000000000) throw new Error('Revisa descripción, cantidad entera y precio de cada ítem.');
    return {producto_id:i.producto_id||null,codigo:texto(i.codigo,40),descripcion,cantidad,precio,subtotal:cantidad*precio};
  });
  const subtotal=items.reduce((a,i)=>a+i.subtotal,0);
  if(!Number.isSafeInteger(subtotal)||subtotal>1000000000000) throw new Error('El total excede el máximo permitido.');
  const iva=datos.tipo==='cotizacion'&&datos.agregar_iva===true?Math.round(subtotal*.19):0;
  return {tipo:datos.tipo,fecha:datos.fecha,cliente,rut:texto(datos.rut,30),giro:texto(datos.giro,180),comuna:texto(datos.comuna,100),ciudad:texto(datos.ciudad,100),correo:texto(datos.correo,180),telefono:texto(datos.telefono,60),direccion:texto(datos.direccion,300),referencia:texto(datos.referencia,100),transporte:texto(datos.transporte,180),observaciones:texto(datos.observaciones,2500),items,agregar_iva:datos.tipo==='cotizacion'&&datos.agregar_iva===true,subtotal,iva,total:subtotal+iva,
    emisor:validarEmisor(datos.emisor)};
}
