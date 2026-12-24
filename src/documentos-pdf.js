import { validarDocumento, dineroDocumento as dinero } from './documentos-datos.js';

// El logo es opcional: solo imágenes HTTPS, sin enviar credenciales al proveedor.
async function leerLogo(url) {
  if(!url) return null;
  try {
    const u=new URL(url);if(u.protocol!=='https:'||u.username||u.password)return null;
    const respuesta=await fetch(u.href,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(5000)});
    const tipo=respuesta.headers.get('content-type')||'';
    if(!respuesta.ok||!/^image\/(png|jpeg|webp)(;|$)/i.test(tipo)||Number(respuesta.headers.get('content-length'))>5242880)return null;
    const lector=respuesta.body.getReader();let total=0;const partes=[];
    while(true){const r=await lector.read();if(r.done)break;total+=r.value.length;if(total>5242880){await lector.cancel();return null;}partes.push(r.value);}
    const bytes=new Uint8Array(total);let offset=0;for(const p of partes){bytes.set(p,offset);offset+=p.length;}return bytes;
  } catch {return null;}
}

export async function generarPDFDocumento(datos,referencia='BORRADOR') {
  const d=validarDocumento(datos),guia=d.tipo==='guia';
  const {jsPDF}=await import('jspdf');
  const pdf=new jsPDF({unit:'mm',format:'a4'}),logo=await leerLogo(d.emisor.logo);
  const rojo=[204,34,45],tinta=[29,33,40],gris=[101,107,116];
  const limpiar=t=>String(t??'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/[^\u0020-\u00ff€]/g,'');
  const fecha=d.fecha.split('-').reverse().join('/');
  let y=0,tablaAbierta=false;
  function fuente(size=8,bold=false,color=tinta){pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(...color);}
  function lineas(t,ancho,size=8,bold=false){fuente(size,bold);return pdf.splitTextToSize(limpiar(t),ancho);}
  function texto(t,x,alto,ancho,size=8,bold=false,color=tinta){
    const filas=lineas(t,ancho,size,bold);fuente(size,bold,color);pdf.text(filas,x,alto);return alto+filas.length*size*.43;
  }
  function rect(x,alto,w,h,relleno=false){pdf.setDrawColor(172,177,184);pdf.setLineWidth(.25);if(relleno)pdf.setFillColor(247,248,250);pdf.rect(x,alto,w,h,relleno?'FD':'S');}
  function importe(valor,x,alto,ancho){const t=dinero(valor);fuente(7.5);const size=Math.min(7.5,7.5*ancho/pdf.getTextWidth(t));fuente(size);pdf.text(t,x,alto,{align:'right'});}
  function cabecera(continuacion=false){
    pdf.setDrawColor(197,201,207);pdf.setLineWidth(.25);pdf.rect(10,10,190,275);
    let colocado=false;
    if(logo)try{const info=pdf.getImageProperties(logo);const escala=Math.min(27/info.width,22/info.height);pdf.addImage(logo,info.fileType,15,18,info.width*escala,info.height*escala);colocado=true;}catch{/* Si no carga el logo, se usa la marca textual. */}
    if(!colocado){fuente(22,true,rojo);pdf.text('CE',15,29);fuente(5.7,true);pdf.text('CARRASCO',15,34);pdf.text('EQUIPAMIENTO',15,37);}
    let base=texto(d.emisor.nombre,46,20,84,9.5,true,rojo)+1;
    for(const t of [d.emisor.giro,d.emisor.direccion,d.emisor.correo,d.emisor.telefono])if(t)base=texto(t,46,base,84,7.5)+1;
    pdf.setDrawColor(...rojo);pdf.setLineWidth(.65);pdf.rect(137,14,59,43);
    if(d.emisor.rut)texto(`R.U.T.: ${d.emisor.rut}`,141,20,51,8.5,true,rojo);
    fuente(11,true,rojo);pdf.text(guia?'GUÍA DE DESPACHO\nINTERNA':'COTIZACIÓN',166.5,d.emisor.rut?31:27,{align:'center'});
    fuente(8,true,rojo);pdf.text('REF. INTERNA',166.5,44,{align:'center'});
    fuente(8.5,true,rojo);pdf.text(limpiar(referencia).slice(0,35),166.5,51,{align:'center'});
    y=Math.max(64,base+6);
    fuente(8);pdf.text(`Fecha de emisión: ${fecha}`,196,y-2,{align:'right'});
    if(continuacion){fuente(8,true);pdf.text('DETALLE · CONTINUACIÓN',14,y+4);y+=10;}
  }
  function nuevaPagina(conTabla=false){pdf.addPage();cabecera(true);tablaAbierta=false;if(conTabla)cabeceraTabla();}
  function espacio(alto,conTabla=false){if(y+alto>274)nuevaPagina(conTabla);}
  function fichaCliente(){
    const campos=[['SEÑOR(ES)',d.cliente],['R.U.T.',d.rut],['GIRO',d.giro],['DIRECCIÓN / DESTINO',d.direccion],['COMUNA / CIUDAD',[d.comuna,d.ciudad].filter(Boolean).join(' / ')],['CONTACTO',[d.correo,d.telefono].filter(Boolean).join(' · ')],['REFERENCIA',d.referencia],['TRANSPORTE',d.transporte]].filter(([,v])=>v);
    const inicio=y;const alto=campos.reduce((a,[,v])=>a+Math.max(5,lineas(v,132,8).length*3.8),0)+7;
    rect(13,inicio,184,alto);y+=5;
    for(const [label,v] of campos){fuente(7,true,gris);pdf.text(`${label}:`,16,y);const n=lineas(v,132,8);fuente(8);pdf.text(n,61,y);y+=Math.max(5,n.length*3.8);}
    y=inicio+alto+5;
  }
  const columnas=guia?[13,35,171,197]:[13,35,126,146,171,197];
  function cabeceraTabla(){
    espacio(12);rect(13,y,184,9,true);const labels=guia?['Código','Descripción','Cantidad']:['Código','Descripción','Cantidad','Precio unit.','Valor'];
    labels.forEach((t,n)=>{fuente(7.5,true);pdf.text(t,(columnas[n]+columnas[n+1])/2,y+5.8,{align:'center'});if(n)pdf.line(columnas[n],y,columnas[n],y+9);});y+=9;tablaAbierta=true;
  }
  function filaItem(i){
    const columnasTexto=[lineas(i.codigo||'-',18,7.5),lineas(i.descripcion,guia?132:87,8)];
    const alto=Math.max(10,Math.max(...columnasTexto.map(a=>a.length))*3.8+5);
    espacio(alto,true);if(!tablaAbierta)cabeceraTabla();rect(13,y,184,alto);
    columnas.slice(1,-1).forEach(x=>pdf.line(x,y,x,y+alto));
    fuente(7.5);pdf.text(columnasTexto[0],16,y+5);fuente(8);pdf.text(columnasTexto[1],38,y+5);
    fuente(7.5);pdf.text(String(i.cantidad),guia?184:136,y+5,{align:'center'});
    if(!guia){importe(i.precio,169,y+5,21);importe(i.subtotal,195,y+5,22);}
    y+=alto;
  }
  cabecera();fichaCliente();cabeceraTabla();d.items.forEach(filaItem);
  // Espacio de tabla para documentos breves, sin agregar ítems ficticios.
  if(d.items.length<5&&y<157){const alto=157-y;rect(13,y,184,alto);columnas.slice(1,-1).forEach(x=>pdf.line(x,y,x,y+alto));y=157;}
  y+=5;espacio(guia?30:39);
  if(!guia){
    const inicio=y;const filas=d.agregar_iva?[['MONTO NETO',d.subtotal],['I.V.A. 19%',d.iva],['TOTAL',d.total]]:[['TOTAL',d.total]];
    const alto=filas.length*9+5;rect(124,inicio,73,alto,true);
    filas.forEach(([label,valor],n)=>{fuente(8,n===filas.length-1,n===filas.length-1?rojo:tinta);pdf.text(label,128,inicio+8+n*9);pdf.text(dinero(valor),193,inicio+8+n*9,{align:'right'});});
    texto(d.agregar_iva?'Valores netos. IVA agregado al total.':'Valores según precios ingresados.\nSin desglose de IVA.',15,inicio+5,100,7.5,false,gris);y=inicio+alto+7;
  }
  if(d.observaciones){
    let restantes=lineas(d.observaciones,176,8);
    while(restantes.length){espacio(18);const n=Math.min(restantes.length,Math.floor((274-y-12)/3.8));if(n<1){nuevaPagina();continue;}rect(13,y,184,12+n*3.8);fuente(7,true,gris);pdf.text('OBSERVACIONES / CONDICIONES',16,y+5);fuente(8);pdf.text(restantes.splice(0,n),16,y+10);y+=14+n*3.8;}
  }
  if(guia){espacio(28);rect(13,y,184,25);fuente(8);pdf.text('Nombre de quien recibe: ______________________________________',17,y+8);pdf.text('RUT: __________________     Firma: __________________     Fecha: ______________',17,y+18);}
  const paginas=pdf.getNumberOfPages();
  for(let n=1;n<=paginas;n++){
    pdf.setPage(n);fuente(7,false,gris);pdf.text('Documento interno. No es un documento tributario electrónico ni tiene folio SII.',13,290);
    pdf.text(`${referencia} · Página ${n} de ${paginas}`,13,294);
  }
  return pdf;
}
export async function descargarPDFDocumento(datos,referencia) {
  const pdf=await generarPDFDocumento(datos,referencia);
  pdf.save(`${datos.tipo}-${String(referencia||'borrador').replace(/[^a-z0-9_-]/gi,'-')}.pdf`);
}
