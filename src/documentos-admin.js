import { escapar as e } from './sitio-datos.js';
import { validarDocumento, dineroDocumento as dinero } from './documentos-datos.js';

const fechaHoy=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const campo=(nombre,titulo,tipo='text')=>`<label>${titulo}<input name="${nombre}" type="${tipo}" ${['cliente','fecha'].includes(nombre)?'required':''}></label>`;

export function crearDocumentosAdmin({raiz,cliente,esAdmin,obtenerProductos,obtenerConfiguracion}) {
  let id=null,items=[],historial=[],sucio=false,ocupado=false,emisor=null;
  raiz.innerHTML=`<section class="panel documentos-panel"><span class="eyebrow">GESTIÓN / DOCUMENTOS</span><h2>Cotizaciones y guías internas</h2><p>Prepara un documento, guárdalo y descarga su PDF. Las guías son internas: no reemplazan un documento tributario del SII.</p><div class="acciones"><button type="button" class="secundario" data-doc="nuevo">Nuevo documento</button><button type="button" class="secundario" data-doc="historial">Actualizar historial</button></div><p class="ayuda" id="doc-estado" role="status"></p><form id="doc-form"><div class="form-grid"><label>Tipo<select name="tipo"><option value="cotizacion">Cotización</option><option value="guia">Guía de despacho interna</option></select></label>${campo('fecha','Fecha','date')}${campo('cliente','Nombre o razón social del cliente')}${campo('rut','RUT del cliente (opcional)')}${campo('correo','Correo del cliente','email')}${campo('telefono','Teléfono del cliente')}${campo('direccion','Dirección / destino')}${campo('referencia','Referencia del cliente (opcional)')}${campo('transporte','Transporte / responsable (opcional)')}</div><h3>Ítems del documento</h3><p class="ayuda">Al elegir un producto se copia su precio actual. Puedes editar el precio para esta cotización sin cambiar el catálogo. No se descuenta stock.</p><div class="doc-agregar"><label>Producto del catálogo<select id="doc-producto"><option value="">Selecciona un producto</option></select></label><button class="secundario" type="button" data-doc="producto">Agregar producto</button><button class="secundario" type="button" data-doc="manual">Agregar servicio / ítem manual</button></div><div id="doc-items"></div><label id="doc-iva"><input type="checkbox" name="agregar_iva"> Agregar IVA 19% a los precios ingresados (solo si son valores netos)</label><p id="doc-total" class="doc-total" aria-live="polite"></p><label>Observaciones / condiciones / vigencia<textarea name="observaciones" rows="4" maxlength="2500"></textarea></label><div class="acciones doc-acciones"><button class="primario" type="submit">Guardar documento</button><button class="secundario" type="button" data-doc="pdf">Descargar PDF</button></div><p class="ayuda">El PDF usa el nombre, dirección y contacto de Configuración del sitio al crear el documento. Sin guardar se descarga como borrador. Referencias internas, sin numeración fiscal.</p></form><h3>Historial privado</h3><div id="doc-historial"></div></section>`;
  const $=s=>raiz.querySelector(s),form=$('#doc-form');
  form.querySelector('.form-grid').insertAdjacentHTML('beforeend',`${campo('giro','Giro del cliente (opcional)')}${campo('comuna','Comuna')}${campo('ciudad','Ciudad')}`);
  form.insertAdjacentHTML('afterbegin',`<details class="doc-emisor"><summary>Datos del negocio que aparecerán en el PDF</summary><div class="form-grid">${campo('emisor_nombre','Nombre / razón social del emisor')}${campo('emisor_rut','RUT del emisor (opcional)')}${campo('emisor_giro','Giro del negocio (opcional)')}${campo('emisor_direccion','Dirección del negocio')}${campo('emisor_correo','Correo del negocio','email')}${campo('emisor_telefono','Teléfono del negocio')}${campo('emisor_logo','Logo: URL HTTPS de imagen','url')}</div><p class="ayuda">Se completan con la configuración del sitio. Puedes ajustarlos para este documento. Si el logo no carga, se utiliza la marca textual.</p></details>`);
  function llenarEmisor(valor) {const c=obtenerConfiguracion()||{};const datos=valor||{nombre:c.nombre_negocio||'Carrasco Equipamiento',direccion:c.direccion,telefono:c.telefono,correo:c.correo,logo:c.logo};for(const k of ['nombre','rut','giro','direccion','correo','telefono','logo'])form.elements['emisor_'+k].value=datos[k]||'';}
  const estado=(t,error=false)=>{$('#doc-estado').textContent=t;$('#doc-estado').className=error?'error':'ayuda';};
  function datos() {
    const v=Object.fromEntries(new FormData(form));
    const emisorFormulario=Object.fromEntries(['nombre','rut','giro','direccion','correo','telefono','logo'].map(k=>[k,v['emisor_'+k]]));
    return validarDocumento({...v,agregar_iva:form.elements.agregar_iva.checked,items,emisor:emisorFormulario});
  }
  function totales() {
    const guia=form.elements.tipo.value==='guia';$('#doc-iva').hidden=guia;
    raiz.querySelectorAll('[data-precio]').forEach(n=>n.hidden=guia);
    try {const d=datos();$('#doc-total').textContent=guia?`${d.items.reduce((a,i)=>a+i.cantidad,0)} unidades · Sin valores en el PDF`:`${d.agregar_iva?'Neto: '+dinero(d.subtotal)+' · IVA: '+dinero(d.iva)+' · ':''}Total: ${dinero(d.total)}`;} catch {$('#doc-total').textContent='Completa cliente e ítems para calcular el resumen.';}
  }
  function pintarItems() {
    $('#doc-items').innerHTML=items.map((i,n)=>`<div class="doc-item"><label>Código (opcional)<input data-item="${n}" data-campo="codigo" value="${e(i.codigo||'')}" maxlength="40"></label><label>Descripción<input data-item="${n}" data-campo="descripcion" value="${e(i.descripcion)}" maxlength="700" required></label><label>Cantidad<input type="number" min="1" max="100000" step="1" data-item="${n}" data-campo="cantidad" value="${e(i.cantidad)}" required></label><label data-precio>Precio unitario CLP<input type="number" min="0" max="1000000000" step="1" data-item="${n}" data-campo="precio" value="${e(i.precio)}" required></label><button type="button" class="eliminar" data-quitar-item="${n}" aria-label="Quitar ítem ${n+1}">Quitar</button></div>`).join('');totales();
  }
  function reset() {form.reset();llenarEmisor();form.elements.fecha.value=fechaHoy();id=null;emisor=null;items=[];sucio=false;pintarItems();estado('Nuevo documento. Aún no está guardado.');}
  async function cargar() {
    const {data,error}=await cliente.from('documentos_internos').select('*').order('updated_at',{ascending:false}).limit(100);
    if(!esAdmin()) return;
    if(error) throw error;
    historial=data;
    $('#doc-historial').innerHTML=data.map(d=>`<article class="cms-pagina-fila"><div><strong>${e(d.tipo==='guia'?'Guía interna':'Cotización')} · ${e(d.datos.cliente)}</strong><small>${e(d.datos.fecha)} · ${e(d.id.slice(0,8).toUpperCase())}</small></div><button class="secundario" type="button" data-abrir-doc="${e(d.id)}">Abrir</button></article>`).join('')||'<p class="ayuda">Todavía no has guardado documentos.</p>';
  }
  async function operar(fn) {
    if(ocupado||!esAdmin()) return;ocupado=true;
    raiz.querySelectorAll('button').forEach(b=>b.disabled=true);
    try {await fn();}catch(error){if(esAdmin()) estado(error.code==='42P01'||error.code==='PGRST205'?'Falta crear la tabla de documentos. Ejecuta supabase/documentos-internos.sql en SQL Editor.':error.message||'No se pudo completar la operación.',true);}
    finally {ocupado=false;raiz.querySelectorAll('button').forEach(b=>b.disabled=false);}
  }
  form.addEventListener('input',event=>{
    sucio=true;const t=event.target;
    if(t.dataset.item!==undefined) items[Number(t.dataset.item)][t.dataset.campo]=t.value;
    totales();
  });
  form.addEventListener('change',()=>{sucio=true;totales();});
  form.addEventListener('submit',event=>{event.preventDefault();void operar(async()=>{
    const d=datos(),nuevo=id||crypto.randomUUID(),fila={id:nuevo,tipo:d.tipo,datos:d,updated_at:new Date().toISOString()};
    const {error}=await cliente.from('documentos_internos').upsert(fila);
    if(error) throw error;if(!esAdmin()) return;
    id=nuevo;emisor=d.emisor;sucio=false;estado(`Guardado · Referencia interna ${id.slice(0,8).toUpperCase()}`);await cargar();
  });});
  raiz.addEventListener('click',event=>{
    const b=event.target.closest('button');if(!b||ocupado||!esAdmin()) return;
    if(b.dataset.quitarItem!==undefined){items.splice(Number(b.dataset.quitarItem),1);sucio=true;pintarItems();return;}
    if(b.dataset.abrirDoc){
      if(sucio&&!confirm('Hay cambios sin guardar. ¿Descartarlos y abrir otro documento?')) return;
      const fila=historial.find(d=>d.id===b.dataset.abrirDoc);if(!fila) return;
      try {const d=validarDocumento(fila.datos);reset();id=fila.id;emisor=d.emisor;llenarEmisor(d.emisor);items=d.items;Object.entries(d).forEach(([k,v])=>{if(form.elements[k]&&typeof v!=='object') {if(k==='agregar_iva') form.elements[k].checked=v;else form.elements[k].value=v;}});pintarItems();estado(`Documento guardado · ${id.slice(0,8).toUpperCase()}`);}catch(error){estado(error.message,true);}return;
    }
    if(b.dataset.doc==='nuevo'){if(!sucio||confirm('¿Descartar los cambios sin guardar?')) reset();}
    if(b.dataset.doc==='historial') void operar(cargar);
    if(b.dataset.doc==='manual'){if(items.length>=100)return estado('Máximo 100 ítems.',true);items.push({descripcion:'',cantidad:1,precio:0,producto_id:null});sucio=true;pintarItems();}
    if(b.dataset.doc==='producto'){
      const p=obtenerProductos().find(p=>p.id===$('#doc-producto').value);
      if(!p)return estado('Selecciona un producto del catálogo.',true);
      if(items.length>=100)return estado('Máximo 100 ítems.',true);
      items.push({producto_id:p.id,descripcion:[p.nombre,p.vehiculo,p.ano].filter(Boolean).join(' · '),cantidad:1,precio:Number(p.precio)});sucio=true;pintarItems();
    }
    if(b.dataset.doc==='pdf') void operar(async()=>{
      if(!form.reportValidity())return;
      const d=datos(),ref=id&&!sucio?id.slice(0,8).toUpperCase():'BORRADOR';
      const {descargarPDFDocumento}=await import('./documentos-pdf.js');if(!esAdmin())return;
      await descargarPDFDocumento(d,ref);estado('PDF generado. Revisa tus descargas.');
    });
  });
  window.addEventListener('beforeunload',event=>{if(sucio&&esAdmin()){event.preventDefault();event.returnValue='';}});
  reset();
  return {
    async abrir(){if(!esAdmin())return;if(!id&&!sucio)llenarEmisor();$('#doc-producto').innerHTML='<option value="">Selecciona un producto</option>'+obtenerProductos().map(p=>`<option value="${e(p.id)}">${e(p.nombre)} · ${e(p.vehiculo)} · ${e(dinero(p.precio))}</option>`).join('');await operar(cargar);},
    cerrarSesion(){reset();historial=[];$('#doc-historial').textContent='';$('#doc-producto').innerHTML='<option value="">Selecciona un producto</option>';},
  };
}
