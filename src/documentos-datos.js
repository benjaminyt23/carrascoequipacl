export const dineroDocumento=n=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
const texto=(v,max=500)=>String(v??'').trim().slice(0,max);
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
    emisor:{nombre:texto(datos.emisor?.nombre,180)||'Carrasco Equipamiento',rut:texto(datos.emisor?.rut,30),giro:texto(datos.emisor?.giro,180),logo:texto(datos.emisor?.logo,2000),direccion:texto(datos.emisor?.direccion,300),telefono:texto(datos.emisor?.telefono,60),correo:texto(datos.emisor?.correo,180)}};
}
